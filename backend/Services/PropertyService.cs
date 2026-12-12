using BharatRent.Data;
using BharatRent.Middleware;
using BharatRent.Models.DTOs;
using BharatRent.Models.Entities;
using Microsoft.EntityFrameworkCore;

namespace BharatRent.Services;

public sealed class PropertyService(
    BharatRentDbContext database,
    IWebHostEnvironment environment,
    CloudinaryService cloudinaryService,
    EmailService emailService)
{
    private const int ViewAlertThreshold = 50;

    public async Task<PropertyPageResponse> SearchAsync(
        string? city,
        string? type,
        decimal? minRent,
        decimal? maxRent,
        string? needs,
        int page,
        int pageSize,
        CancellationToken cancellationToken)
    {
        if (minRent < 0 || maxRent < 0 || (minRent.HasValue && maxRent.HasValue && minRent > maxRent))
        {
            throw new ApiException(StatusCodes.Status400BadRequest, "Enter a valid rent range.");
        }
        if (needs?.Length > 500)
        {
            throw new ApiException(StatusCodes.Status400BadRequest, "Search needs must be 500 characters or fewer.");
        }

        page = Math.Max(page, 1);
        pageSize = Math.Clamp(pageSize, 1, 50);
        var now = DateTime.UtcNow;
        var query = database.Properties.AsNoTracking()
            .Where(property =>
                property.Status == "Available" &&
                !database.Bookings.Any(booking =>
                    booking.PropertyId == property.Id &&
                    booking.Status == "Confirmed" &&
                    booking.CheckInUtc <= now &&
                    booking.CheckOutUtc > now));

        if (!string.IsNullOrWhiteSpace(city))
        {
            var cityFilter = city.Trim();
            query = query.Where(property => property.City.Contains(cityFilter));
        }
        if (!string.IsNullOrWhiteSpace(type))
        {
            var propertyType = type.Trim();
            query = query.Where(property => property.PropertyType == propertyType);
        }
        if (minRent.HasValue)
        {
            var minimum = minRent.Value;
            query = query.Where(property =>
                (property.MonthlyRent > 0 ? property.MonthlyRent : property.DailyRent * 30m) >= minimum);
        }
        if (maxRent.HasValue)
        {
            var maximum = maxRent.Value;
            query = query.Where(property =>
                (property.MonthlyRent > 0 ? property.MonthlyRent : property.DailyRent * 30m) <= maximum);
        }
        if (!string.IsNullOrWhiteSpace(needs))
        {
            foreach (var term in needs.Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries)
                .Where(term => term.Length > 0))
            {
                var need = term;
                query = query.Where(property =>
                    property.Title.Contains(need) ||
                    property.Description.Contains(need) ||
                    property.AmenitiesCsv.Contains(need));
            }
        }

        var total = await query.LongCountAsync(cancellationToken);
        var items = await query
            .OrderByDescending(property => property.CreatedAtUtc)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .ToListAsync(cancellationToken);
        var responses = await ToResponsesAsync(items, cancellationToken);
        return new PropertyPageResponse(responses, page, pageSize, total);
    }

    public async Task<PropertyResponse?> GetAsync(
        string id,
        string? viewerId,
        bool isTenant,
        CancellationToken cancellationToken)
    {
        if (!Guid.TryParse(id, out var propertyId))
        {
            return null;
        }

        var property = await database.Properties.AsNoTracking()
            .FirstOrDefaultAsync(item => item.Id == propertyId, cancellationToken);
        if (property is null)
        {
            return null;
        }

        var viewerIsOwner = Guid.TryParse(viewerId, out var viewerGuid) &&
            viewerGuid == property.LandlordId;
        if (!viewerIsOwner && property.Status != "Available")
        {
            return null;
        }

        var occupied = await IsOccupiedAsync(propertyId, cancellationToken);
        if (isTenant && !viewerIsOwner && !occupied)
        {
            var incremented = await database.Properties
                .Where(item => item.Id == propertyId && item.Status == "Available")
                .ExecuteUpdateAsync(
                    update => update.SetProperty(item => item.ViewCount, item => item.ViewCount + 1),
                    cancellationToken);
            if (incremented == 0)
            {
                return null;
            }
            property.ViewCount++;
            await SendViewAlertIfNeededAsync(property, cancellationToken);
        }

        var responses = await ToResponsesAsync([property], cancellationToken);
        return responses[0];
    }

    public async Task<PropertyAvailabilityResponse?> GetAvailabilityAsync(
        string id,
        CancellationToken cancellationToken)
    {
        if (!Guid.TryParse(id, out var propertyId) ||
            !await database.Properties.AsNoTracking().AnyAsync(
                property => property.Id == propertyId && property.Status == "Available",
                cancellationToken))
        {
            return null;
        }

        var now = DateTime.UtcNow;
        var ranges = await database.Bookings.AsNoTracking()
            .Where(booking =>
                booking.PropertyId == propertyId &&
                (booking.Status == "Confirmed" || booking.Status == "Pending") &&
                booking.CheckOutUtc > now)
            .OrderBy(booking => booking.CheckInUtc)
            .Select(booking => new { booking.CheckInUtc, booking.CheckOutUtc })
            .ToListAsync(cancellationToken);

        return new PropertyAvailabilityResponse(
            propertyId.ToString(),
            ranges.Select(range => new PropertyUnavailableRange(
                DateOnly.FromDateTime(range.CheckInUtc),
                DateOnly.FromDateTime(range.CheckOutUtc))).ToList());
    }

    public async Task<IReadOnlyList<PropertyResponse>> GetMineAsync(
        string landlordId,
        CancellationToken cancellationToken)
    {
        var landlordGuid = ParseUserId(landlordId);
        var items = await database.Properties.AsNoTracking()
            .Where(property => property.LandlordId == landlordGuid)
            .OrderByDescending(property => property.CreatedAtUtc)
            .ToListAsync(cancellationToken);
        return await ToResponsesAsync(items, cancellationToken, includeLandlordSuggestions: true);
    }

    public async Task<PropertyResponse> CreateAsync(
        string landlordId,
        SavePropertyRequest request,
        CancellationToken cancellationToken)
    {
        ValidateRequest(request);
        var property = MapRequest(request, ParseUserId(landlordId));
        var image = await SaveImageAsync(request.Image, cancellationToken);
        property.ImageUrl = image?.SecureUrl;
        property.ImagePublicId = image?.PublicId;
        database.Properties.Add(property);
        try
        {
            await database.SaveChangesAsync(cancellationToken);
        }
        catch (Exception exception) when (exception is DbUpdateException or OperationCanceledException)
        {
            if (image is not null)
            {
                await cloudinaryService.DeleteImageAsync(image.PublicId, CancellationToken.None);
            }

            throw;
        }

        return (await ToResponsesAsync([property], cancellationToken, includeLandlordSuggestions: true))[0];
    }

    public async Task<PropertyResponse?> UpdateAsync(
        string id,
        string landlordId,
        SavePropertyRequest request,
        CancellationToken cancellationToken)
    {
        ValidateRequest(request);
        if (!Guid.TryParse(id, out var propertyId))
        {
            return null;
        }

        var landlordGuid = ParseUserId(landlordId);
        var property = await database.Properties.FirstOrDefaultAsync(
            item => item.Id == propertyId && item.LandlordId == landlordGuid,
            cancellationToken);
        if (property is null)
        {
            return null;
        }

        var oldImage = property.ImageUrl;
        var oldImagePublicId = property.ImagePublicId;
        var image = await SaveImageAsync(request.Image, cancellationToken);
        ApplyRequest(property, request);
        property.ImageUrl = image is not null
            ? image.SecureUrl
            : request.RemoveImage ? null : oldImage;
        property.ImagePublicId = image is not null
            ? image.PublicId
            : request.RemoveImage ? null : oldImagePublicId;

        try
        {
            await database.SaveChangesAsync(cancellationToken);
        }
        catch (Exception exception) when (exception is DbUpdateException or OperationCanceledException)
        {
            if (image is not null)
            {
                await cloudinaryService.DeleteImageAsync(image.PublicId, CancellationToken.None);
            }

            throw;
        }

        if (request.Image is not null || request.RemoveImage)
        {
            await DeleteImageAsync(oldImage, oldImagePublicId, cancellationToken);
        }

        return (await ToResponsesAsync([property], cancellationToken, includeLandlordSuggestions: true))[0];
    }

    public async Task<ListingInsightsResponse?> GetInsightsAsync(
        string id,
        string landlordId,
        CancellationToken cancellationToken)
    {
        if (!Guid.TryParse(id, out var propertyId))
        {
            return null;
        }

        var landlordGuid = ParseUserId(landlordId);
        var property = await database.Properties.AsNoTracking()
            .FirstOrDefaultAsync(
                item => item.Id == propertyId && item.LandlordId == landlordGuid,
                cancellationToken);
        if (property is null)
        {
            return null;
        }

        var response = (await ToResponsesAsync(
            [property],
            cancellationToken,
            includeLandlordSuggestions: true))[0];
        var pendingBookings = await database.Bookings.AsNoTracking()
            .CountAsync(
                booking => booking.PropertyId == propertyId && booking.Status == "Pending",
                cancellationToken);
        var confirmedBookings = await database.Bookings.AsNoTracking()
            .AnyAsync(
                booking => booking.PropertyId == propertyId && booking.Status == "Confirmed",
                cancellationToken);
        var activePriorityRequests = await database.PriorityRequests.AsNoTracking()
            .Where(request =>
                request.PropertyId == propertyId &&
                request.Status == "Active" &&
                request.ExpiresAtUtc > DateTime.UtcNow)
            .OrderBy(request => request.CreatedAtUtc)
            .Select(request => new
            {
                request.TenantId,
                request.CreatedAtUtc,
                request.ExpiresAtUtc
            })
            .ToListAsync(cancellationToken);
        var priorityTenantIds = activePriorityRequests.Select(request => request.TenantId).Distinct().ToArray();
        var priorityTenants = await database.Users.AsNoTracking()
            .Where(tenant => priorityTenantIds.Contains(tenant.Id))
            .Select(tenant => new { tenant.Id, tenant.FullName })
            .ToDictionaryAsync(tenant => tenant.Id, cancellationToken);
        var suggestion = confirmedBookings
            ? "This listing has a confirmed booking."
            : response.PricingSuggestion ?? "There is not enough recent marketplace data for a suggestion.";

        return new ListingInsightsResponse(
            property.Id.ToString(),
            property.ViewCount,
            response.ActiveSearchCount,
            response.ActivePriorityRequestCount,
            pendingBookings,
            response.LocalAverageMonthlyRent,
            response.PricingSuggestion is null ? null : response.LocalAverageMonthlyRent,
            suggestion,
            activePriorityRequests
                .Where(request => priorityTenants.ContainsKey(request.TenantId))
                .Select(request => new PriorityRequestSummary(
                    priorityTenants[request.TenantId].FullName,
                    new DateTimeOffset(DateTime.SpecifyKind(request.CreatedAtUtc, DateTimeKind.Utc)),
                    new DateTimeOffset(DateTime.SpecifyKind(request.ExpiresAtUtc, DateTimeKind.Utc))))
                .ToList());
    }

    public async Task<bool> DeleteAsync(string id, string landlordId, CancellationToken cancellationToken)
    {
        if (!Guid.TryParse(id, out var propertyId))
        {
            return false;
        }

        var landlordGuid = ParseUserId(landlordId);
        var property = await database.Properties.FirstOrDefaultAsync(
            item => item.Id == propertyId && item.LandlordId == landlordGuid,
            cancellationToken);
        if (property is null || property.Status == "Inactive")
        {
            return false;
        }

        property.Status = "Inactive";
        await database.SaveChangesAsync(cancellationToken);
        return true;
    }

    private static void ValidateRequest(SavePropertyRequest request)
    {
        if (request.MonthlyRent <= 0 && request.DailyRent <= 0)
        {
            throw new ApiException(StatusCodes.Status400BadRequest, "Enter a monthly rent, a daily rent, or both.");
        }
        if (request.AvailableFrom == default)
        {
            throw new ApiException(StatusCodes.Status400BadRequest, "Choose an availability date.");
        }
    }

    private static Property MapRequest(SavePropertyRequest request, Guid landlordId)
    {
        var property = new Property { LandlordId = landlordId };
        ApplyRequest(property, request);
        return property;
    }

    private static void ApplyRequest(Property property, SavePropertyRequest request)
    {
        property.Title = request.Title.Trim();
        property.Description = request.Description.Trim();
        property.PropertyType = request.PropertyType.Trim();
        property.Address = request.Address.Trim();
        property.City = request.City.Trim();
        property.State = request.State.Trim();
        property.PinCode = request.PinCode.Trim();
        property.MonthlyRent = request.MonthlyRent;
        property.DailyRent = request.DailyRent;
        property.SecurityDeposit = request.SecurityDeposit;
        property.MaxOccupancy = request.MaxOccupancy;
        property.AvailableFromUtc = request.AvailableFrom.ToDateTime(TimeOnly.MinValue, DateTimeKind.Utc);
        property.Amenities = (request.Amenities ?? string.Empty)
            .Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries)
            .Where(item => item.Length <= 40)
            .Distinct(StringComparer.OrdinalIgnoreCase)
            .Take(20)
            .ToList();
    }

    private async Task<CloudinaryImage?> SaveImageAsync(IFormFile? image, CancellationToken cancellationToken)
    {
        if (image is null)
        {
            return null;
        }
        await ImageUploadValidator.ValidateAsync(image, cancellationToken);
        return await cloudinaryService.UploadImageAsync(image, cancellationToken);
    }

    private async Task DeleteImageAsync(
        string? imageUrl,
        string? imagePublicId,
        CancellationToken cancellationToken)
    {
        if (!string.IsNullOrWhiteSpace(imagePublicId))
        {
            await cloudinaryService.DeleteImageAsync(imagePublicId, cancellationToken);
            return;
        }

        const string prefix = "/api/uploads/";
        if (imageUrl?.StartsWith(prefix, StringComparison.Ordinal) != true)
        {
            return;
        }

        var fileName = Path.GetFileName(imageUrl[prefix.Length..]);
        var path = Path.Combine(environment.ContentRootPath, "wwwroot", "uploads", fileName);
        if (File.Exists(path))
        {
            File.Delete(path);
        }
    }

    private static Guid ParseUserId(string userId) =>
        Guid.TryParse(userId, out var id)
            ? id
            : throw new ApiException(StatusCodes.Status401Unauthorized, "Your account could not be found.");

    private async Task<IReadOnlyList<PropertyResponse>> ToResponsesAsync(
        IReadOnlyList<Property> properties,
        CancellationToken cancellationToken,
        bool includeLandlordSuggestions = false)
    {
        if (properties.Count == 0)
        {
            return [];
        }

        var now = DateTime.UtcNow;
        var propertyIds = properties.Select(property => property.Id).ToArray();
        var landlordIds = properties.Select(property => property.LandlordId).Distinct().ToArray();
        var cities = properties.Select(property => property.City).Distinct().ToArray();
        var types = properties.Select(property => property.PropertyType).Distinct().ToArray();
        var landlords = await database.Users.AsNoTracking()
            .Where(user => landlordIds.Contains(user.Id))
            .Select(user => new { user.Id, user.FullName, user.ProfileImageUrl })
            .ToDictionaryAsync(user => user.Id, cancellationToken);
        var preferences = await database.TenantSearchPreferences.AsNoTracking()
            .Where(preference => preference.UpdatedAtUtc >= now.AddDays(-30))
            .ToListAsync(cancellationToken);
        var priorityCounts = await database.PriorityRequests.AsNoTracking()
            .Where(request =>
                propertyIds.Contains(request.PropertyId) &&
                request.Status == "Active" &&
                request.ExpiresAtUtc > now)
            .GroupBy(request => request.PropertyId)
            .Select(group => new { PropertyId = group.Key, Count = group.Count() })
            .ToDictionaryAsync(item => item.PropertyId, item => item.Count, cancellationToken);
        var comparables = await database.Properties.AsNoTracking()
            .Where(item =>
                item.Status == "Available" &&
                item.MonthlyRent > 0 &&
                cities.Contains(item.City) &&
                types.Contains(item.PropertyType))
            .Select(item => new { item.Id, item.City, item.PropertyType, item.MonthlyRent })
            .ToListAsync(cancellationToken);
        var bookingCounts = await database.Bookings.AsNoTracking()
            .Where(booking =>
                propertyIds.Contains(booking.PropertyId) &&
                (booking.Status == "Pending" || booking.Status == "Confirmed"))
            .GroupBy(booking => booking.PropertyId)
            .Select(group => new
            {
                PropertyId = group.Key,
                Pending = group.Count(booking => booking.Status == "Pending"),
                Confirmed = group.Count(booking => booking.Status == "Confirmed")
            })
            .ToDictionaryAsync(item => item.PropertyId, cancellationToken);
        var occupiedPropertyIds = (await database.Bookings.AsNoTracking()
            .Where(booking =>
                propertyIds.Contains(booking.PropertyId) &&
                booking.Status == "Confirmed" &&
                booking.CheckInUtc <= now &&
                booking.CheckOutUtc > now)
            .Select(booking => booking.PropertyId)
            .Distinct()
            .ToListAsync(cancellationToken))
            .ToHashSet();

        return properties.Select(property =>
        {
            var landlord = landlords[property.LandlordId];
            var matches = preferences.Count(preference =>
                string.Equals(preference.City, property.City, StringComparison.OrdinalIgnoreCase) &&
                (string.IsNullOrWhiteSpace(preference.PropertyType) ||
                    string.Equals(preference.PropertyType, property.PropertyType, StringComparison.OrdinalIgnoreCase)) &&
                (preference.MaxMonthlyRent is null ||
                    GetEffectiveMonthlyRent(property) <= preference.MaxMonthlyRent.Value));
            var activePriorityCount = priorityCounts.GetValueOrDefault(property.Id);
            var nearbyRents = comparables
                .Where(item =>
                    item.Id != property.Id &&
                    string.Equals(item.City, property.City, StringComparison.OrdinalIgnoreCase) &&
                    string.Equals(item.PropertyType, property.PropertyType, StringComparison.OrdinalIgnoreCase))
                .Select(item => item.MonthlyRent)
                .ToArray();
            decimal? averageRent = nearbyRents.Length >= 3 ? Math.Round(nearbyRents.Average(), 0) : null;
            var pendingCount = bookingCounts.TryGetValue(property.Id, out var counts) ? counts.Pending : 0;
            var confirmedCount = counts?.Confirmed ?? 0;
            var pricingSuggestion = includeLandlordSuggestions ? BuildPricingSuggestion(
                property,
                matches,
                averageRent,
                nearbyRents.Length,
                pendingCount,
                confirmedCount,
                now) : null;

            return new PropertyResponse(
                property.Id.ToString(),
                property.LandlordId.ToString(),
                landlord.FullName,
                landlord.ProfileImageUrl,
                property.Title,
                property.Description,
                property.PropertyType,
                property.Address,
                property.City,
                property.State,
                property.PinCode,
                property.ImageUrl,
                property.MonthlyRent,
                property.DailyRent,
                property.SecurityDeposit,
                property.MaxOccupancy,
                DateOnly.FromDateTime(property.AvailableFromUtc),
                occupiedPropertyIds.Contains(property.Id) ? "Occupied" : property.Status,
                property.Amenities,
                property.ViewCount,
                matches,
                activePriorityCount,
                property.ViewCount >= 25 || activePriorityCount >= 3,
                averageRent,
                pricingSuggestion);
        }).ToList();
    }

    private Task<bool> IsOccupiedAsync(Guid propertyId, CancellationToken cancellationToken)
    {
        var now = DateTime.UtcNow;
        return database.Bookings.AsNoTracking().AnyAsync(
            booking =>
                booking.PropertyId == propertyId &&
                booking.Status == "Confirmed" &&
                booking.CheckInUtc <= now &&
                booking.CheckOutUtc > now,
            cancellationToken);
    }

    private async Task SendViewAlertIfNeededAsync(
        Property property,
        CancellationToken cancellationToken)
    {
        var alertThreshold = property.ViewCount / ViewAlertThreshold * ViewAlertThreshold;
        if (alertThreshold <= property.LastViewAlertCount)
        {
            return;
        }

        var landlord = await database.Users.AsNoTracking()
            .FirstOrDefaultAsync(
                user => user.Id == property.LandlordId && user.ViewAlertsSubscribed,
                cancellationToken);
        if (landlord is null)
        {
            return;
        }

        var previousAlertCount = property.LastViewAlertCount;
        var claimed = await database.Properties
            .Where(item => item.Id == property.Id && item.LastViewAlertCount < alertThreshold)
            .ExecuteUpdateAsync(
                update => update.SetProperty(item => item.LastViewAlertCount, alertThreshold),
                cancellationToken);
        if (claimed > 0)
        {
            var emailSent = await emailService.SendHighViewsAlertAsync(
                landlord.Email,
                property.Title,
                alertThreshold,
                cancellationToken);
            if (!emailSent)
            {
                await database.Properties
                    .Where(item =>
                        item.Id == property.Id &&
                        item.LastViewAlertCount == alertThreshold)
                    .ExecuteUpdateAsync(
                        update => update.SetProperty(item => item.LastViewAlertCount, previousAlertCount),
                        cancellationToken);
            }
        }
    }

    private static string? BuildPricingSuggestion(
        Property property,
        int activeSearchCount,
        decimal? averageRent,
        int comparableCount,
        int pendingBookingCount,
        int confirmedBookingCount,
        DateTime now)
    {
        if (confirmedBookingCount > 0 || property.CreatedAtUtc > now.AddDays(-14))
        {
            return null;
        }
        if (activeSearchCount == 0)
        {
            return "No recent saved searches match this city, property type, and budget. Consider adjusting the rent or listing details.";
        }
        if (averageRent.HasValue &&
            comparableCount >= 3 &&
            property.MonthlyRent > averageRent.Value * 1.1m)
        {
            return $"The listed rent is above the local marketplace average of ₹{averageRent.Value:N0}. Consider reviewing the price.";
        }
        if (property.ViewCount >= 20 && pendingBookingCount == 0)
        {
            return "People are viewing this listing but have not sent a booking request. Review the price, photos, and description.";
        }

        return null;
    }

    private static decimal GetEffectiveMonthlyRent(Property property) =>
        property.MonthlyRent > 0 ? property.MonthlyRent : property.DailyRent * 30m;
}
