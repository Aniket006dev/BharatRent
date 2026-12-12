using System.Data;
using BharatRent.Data;
using BharatRent.Middleware;
using BharatRent.Models.DTOs;
using BharatRent.Models.Entities;
using Microsoft.EntityFrameworkCore;

namespace BharatRent.Services;

public sealed class BookingService(
    BharatRentDbContext database,
    EmailService emailService)
{
    public async Task<BookingResponse> CreateAsync(
        string tenantId,
        CreateBookingRequest request,
        CancellationToken cancellationToken)
    {
        if (!Guid.TryParse(request.PropertyId, out var propertyId))
        {
            throw new ApiException(StatusCodes.Status404NotFound, "This property is not available.");
        }

        var tenantGuid = ParseUserId(tenantId);
        var checkOutDate = request.RentalDurationMonths is int durationMonths
            ? request.CheckInDate.AddMonths(durationMonths)
            : request.CheckOutDate;
        var checkIn = request.CheckInDate.ToDateTime(TimeOnly.MinValue, DateTimeKind.Utc);
        var checkOut = checkOutDate.ToDateTime(TimeOnly.MinValue, DateTimeKind.Utc);
        if (request.CheckInDate < DateOnly.FromDateTime(DateTime.UtcNow.AddMinutes(330)) ||
            checkOutDate <= request.CheckInDate)
        {
            throw new ApiException(
                StatusCodes.Status400BadRequest,
                "Choose today or a later check-in and a valid rental duration.");
        }

        await using var transaction = await database.Database.BeginTransactionAsync(
            IsolationLevel.ReadCommitted,
            cancellationToken);

        var property = await database.Properties.FirstOrDefaultAsync(
            item => item.Id == propertyId && item.Status == "Available",
            cancellationToken);
        if (property is null)
        {
            throw new ApiException(StatusCodes.Status404NotFound, "This property is not available.");
        }
        if (property.LandlordId == tenantGuid)
        {
            throw new ApiException(StatusCodes.Status400BadRequest, "You cannot book your own listing.");
        }
        if (property.AvailableFromUtc > checkIn || (property.DailyRent <= 0 && property.MonthlyRent <= 0))
        {
            throw new ApiException(StatusCodes.Status409Conflict, "This property is not available for those dates.");
        }

        await LockPropertyAsync(property, cancellationToken);
        if (await HasOverlapAsync(property.Id, checkIn, checkOut, null, cancellationToken))
        {
            throw new ApiException(
                StatusCodes.Status409Conflict,
                "The property already has a request or booking for those dates.");
        }

        var nights = checkOutDate.DayNumber - request.CheckInDate.DayNumber;
        var dailyRate = property.DailyRent > 0 ? property.DailyRent : property.MonthlyRent / 30m;
        var booking = new Booking
        {
            PropertyId = property.Id,
            TenantId = tenantGuid,
            CheckInUtc = checkIn,
            CheckOutUtc = checkOut,
            RentalDurationMonths = request.RentalDurationMonths,
            TenantContactConsentAtUtc = request.ShareContactWithLandlord ? DateTime.UtcNow : null,
            TotalAmount = request.RentalDurationMonths is int months && property.MonthlyRent > 0
                ? Math.Round(property.MonthlyRent * months, 2)
                : Math.Round(dailyRate * nights, 2),
            Status = "Pending"
        };
        database.Bookings.Add(booking);
        await database.SaveChangesAsync(cancellationToken);

        var tenant = await database.Users.AsNoTracking()
            .FirstOrDefaultAsync(user => user.Id == tenantGuid, cancellationToken)
            ?? throw new ApiException(StatusCodes.Status401Unauthorized, "Your account could not be found.");
        var landlord = await database.Users.AsNoTracking()
            .FirstOrDefaultAsync(user => user.Id == property.LandlordId, cancellationToken)
            ?? throw new ApiException(StatusCodes.Status404NotFound, "The property owner could not be found.");

        await transaction.CommitAsync(cancellationToken);
        await emailService.SendBookingRequestAsync(
            landlord.Email,
            tenant.FullName,
            null,
            null,
            property.Title,
            request.CheckInDate,
            checkOutDate,
            cancellationToken);
        return ToResponse(booking, property, tenant, includeTenantContacts: true);
    }

    public async Task<IReadOnlyList<BookingResponse>> GetMineAsync(
        string userId,
        bool isLandlord,
        CancellationToken cancellationToken)
    {
        var userGuid = ParseUserId(userId);
        var query = database.Bookings.AsNoTracking();
        if (isLandlord)
        {
            var listingIds = await database.Properties.AsNoTracking()
                .Where(property => property.LandlordId == userGuid)
                .Select(property => property.Id)
                .ToListAsync(cancellationToken);
            query = query.Where(booking =>
                booking.TenantId == userGuid || listingIds.Contains(booking.PropertyId));
        }
        else
        {
            query = query.Where(booking => booking.TenantId == userGuid);
        }

        var bookings = await query
            .OrderByDescending(booking => booking.CreatedAtUtc)
            .ToListAsync(cancellationToken);
        if (bookings.Count == 0)
        {
            return [];
        }

        var propertyIds = bookings.Select(booking => booking.PropertyId).Distinct().ToList();
        var tenantIds = bookings.Select(booking => booking.TenantId).Distinct().ToList();
        var properties = await database.Properties.AsNoTracking()
            .Where(property => propertyIds.Contains(property.Id))
            .ToListAsync(cancellationToken);
        var tenants = await database.Users.AsNoTracking()
            .Where(tenant => tenantIds.Contains(tenant.Id))
            .ToListAsync(cancellationToken);
        var propertyById = properties.ToDictionary(property => property.Id);
        var tenantById = tenants.ToDictionary(tenant => tenant.Id);

        return bookings
            .Where(booking => propertyById.ContainsKey(booking.PropertyId) &&
                tenantById.ContainsKey(booking.TenantId))
            .Select(booking =>
                ToResponse(
                    booking,
                    propertyById[booking.PropertyId],
                    tenantById[booking.TenantId],
                    includeTenantContacts: !isLandlord || booking.Status == "Confirmed"))
            .ToList();
    }

    public async Task<BookingResponse?> GetAsync(
        string id,
        string userId,
        bool isLandlord,
        CancellationToken cancellationToken)
    {
        if (!Guid.TryParse(id, out var bookingId))
        {
            return null;
        }

        var userGuid = ParseUserId(userId);
        var booking = await database.Bookings.AsNoTracking()
            .FirstOrDefaultAsync(item => item.Id == bookingId, cancellationToken);
        if (booking is null)
        {
            return null;
        }

        var property = await database.Properties.AsNoTracking()
            .FirstOrDefaultAsync(item => item.Id == booking.PropertyId, cancellationToken);
        if (property is null ||
            (booking.TenantId != userGuid && (!isLandlord || property.LandlordId != userGuid)))
        {
            return null;
        }

        var tenant = await database.Users.AsNoTracking()
            .FirstOrDefaultAsync(item => item.Id == booking.TenantId, cancellationToken);
        return tenant is null
            ? null
            : ToResponse(
                booking,
                property,
                tenant,
                includeTenantContacts: !isLandlord || booking.Status == "Confirmed");
    }

    public async Task<ConfirmedTenantDetailsResponse?> GetConfirmedTenantDetailsAsync(
        string id,
        string landlordId,
        CancellationToken cancellationToken)
    {
        if (!Guid.TryParse(id, out var bookingId))
        {
            return null;
        }

        var landlordGuid = ParseUserId(landlordId);
        var booking = await database.Bookings.AsNoTracking()
            .FirstOrDefaultAsync(
                item => item.Id == bookingId && item.Status == "Confirmed",
                cancellationToken);
        if (booking is null)
        {
            return null;
        }

        var property = await database.Properties.AsNoTracking()
            .FirstOrDefaultAsync(
                item => item.Id == booking.PropertyId && item.LandlordId == landlordGuid,
                cancellationToken);
        if (property is null)
        {
            return null;
        }

        var tenant = await database.Users.AsNoTracking()
            .FirstOrDefaultAsync(item => item.Id == booking.TenantId, cancellationToken);
        if (tenant is null)
        {
            return null;
        }

        var contactShared = booking.TenantContactConsentAtUtc is not null;
        return new ConfirmedTenantDetailsResponse(
            booking.Id.ToString(),
            property.Id.ToString(),
            property.Title,
            tenant.FullName,
            contactShared ? tenant.ProfileImageUrl : null,
            contactShared && !string.IsNullOrWhiteSpace(tenant.Email) ? tenant.Email : null,
            contactShared && tenant.EmailVerified,
            contactShared && !string.IsNullOrWhiteSpace(tenant.PhoneNumber) ? tenant.PhoneNumber : null,
            DateOnly.FromDateTime(booking.CheckInUtc),
            DateOnly.FromDateTime(booking.CheckOutUtc),
            booking.ConfirmedAtUtc is null
                ? null
                : new DateTimeOffset(DateTime.SpecifyKind(booking.ConfirmedAtUtc.Value, DateTimeKind.Utc)),
            booking.Status);
    }

    public async Task UpdateStatusAsync(
        string id,
        string userId,
        string action,
        CancellationToken cancellationToken)
    {
        if (action is not ("accept" or "reject" or "cancel"))
        {
            throw new ApiException(StatusCodes.Status400BadRequest, "Choose a valid booking action.");
        }
        if (!Guid.TryParse(id, out var bookingId))
        {
            throw new ApiException(StatusCodes.Status404NotFound, "Booking not found.");
        }

        var userGuid = ParseUserId(userId);
        await using var transaction = await database.Database.BeginTransactionAsync(
            IsolationLevel.ReadCommitted,
            cancellationToken);

        var booking = await database.Bookings.FirstOrDefaultAsync(
            item => item.Id == bookingId,
            cancellationToken)
            ?? throw new ApiException(StatusCodes.Status404NotFound, "Booking not found.");
        var property = await database.Properties.FirstOrDefaultAsync(
            item => item.Id == booking.PropertyId,
            cancellationToken)
            ?? throw new ApiException(StatusCodes.Status404NotFound, "Property not found.");

        var isTenantAction = action == "cancel";
        if ((isTenantAction && booking.TenantId != userGuid) ||
            (!isTenantAction && property.LandlordId != userGuid))
        {
            throw new ApiException(StatusCodes.Status403Forbidden, "You cannot update this booking.");
        }

        await LockPropertyAsync(property, cancellationToken);
        await database.Entry(booking).ReloadAsync(cancellationToken);
        await database.Entry(property).ReloadAsync(cancellationToken);
        var canCancel = action == "cancel" &&
            (booking.Status == "Pending" ||
                booking.Status == "Confirmed" && booking.CheckInUtc > DateTime.UtcNow);
        if (booking.Status != "Pending" && !canCancel)
        {
            throw new ApiException(
                StatusCodes.Status409Conflict,
                "This booking can no longer be updated.");
        }
        if (action == "accept" && property.Status != "Available")
        {
            throw new ApiException(StatusCodes.Status409Conflict, "This listing is no longer available.");
        }
        if (action == "accept" &&
            await HasOverlapAsync(
                property.Id,
                booking.CheckInUtc,
                booking.CheckOutUtc,
                booking.Id,
                cancellationToken))
        {
            throw new ApiException(
                StatusCodes.Status409Conflict,
                "Another pending request or confirmed booking overlaps these dates.");
        }

        booking.Status = action switch
        {
            "accept" => "Confirmed",
            "reject" => "Rejected",
            "cancel" => "Cancelled",
            _ => throw new InvalidOperationException("The booking action was validated earlier.")
        };
        if (action == "accept")
        {
            booking.ConfirmedAtUtc = DateTime.UtcNow;
        }
        await database.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);

        var tenant = await database.Users.AsNoTracking()
            .FirstOrDefaultAsync(user => user.Id == booking.TenantId, cancellationToken);
        var landlord = await database.Users.AsNoTracking()
            .FirstOrDefaultAsync(user => user.Id == property.LandlordId, cancellationToken);
        if (action == "accept" && tenant is not null && landlord is not null)
        {
            var phoneNumber = booking.TenantContactConsentAtUtc is null ? null : tenant.PhoneNumber;
            var emailAddress = booking.TenantContactConsentAtUtc is null ? null : tenant.Email;
            await emailService.SendBookingAcceptedAsync(
                tenant.Email,
                property.Title,
                tenant.FullName,
                emailAddress,
                phoneNumber,
                DateOnly.FromDateTime(booking.CheckInUtc),
                DateOnly.FromDateTime(booking.CheckOutUtc),
                cancellationToken);
            await emailService.SendBookingAcceptedAsync(
                landlord.Email,
                property.Title,
                tenant.FullName,
                emailAddress,
                phoneNumber,
                DateOnly.FromDateTime(booking.CheckInUtc),
                DateOnly.FromDateTime(booking.CheckOutUtc),
                cancellationToken);
        }
        else
        {
            var recipient = action == "cancel" ? landlord : tenant;
            if (recipient is not null)
            {
                await emailService.SendBookingStatusAsync(
                    recipient.Email,
                    property.Title,
                    booking.Status,
                    DateOnly.FromDateTime(booking.CheckInUtc),
                    DateOnly.FromDateTime(booking.CheckOutUtc),
                    cancellationToken);
            }
        }
    }

    private async Task LockPropertyAsync(Property property, CancellationToken cancellationToken)
    {
        await database.Properties
            .FromSqlInterpolated(
                $"SELECT * FROM `Properties` WHERE `Id` = {property.Id} FOR UPDATE")
            .SingleAsync(cancellationToken);
        property.BookingVersion++;
        await database.SaveChangesAsync(cancellationToken);
    }

    private Task<bool> HasOverlapAsync(
        Guid propertyId,
        DateTime checkIn,
        DateTime checkOut,
        Guid? excludedBookingId,
        CancellationToken cancellationToken)
    {
        var query = database.Bookings.AsNoTracking()
            .Where(booking =>
                booking.PropertyId == propertyId &&
                (booking.Status == "Pending" || booking.Status == "Confirmed") &&
                booking.CheckInUtc < checkOut &&
                booking.CheckOutUtc > checkIn);
        if (excludedBookingId.HasValue)
        {
            query = query.Where(booking => booking.Id != excludedBookingId.Value);
        }

        return query.AnyAsync(cancellationToken);
    }

    private static Guid ParseUserId(string userId) =>
        Guid.TryParse(userId, out var id)
            ? id
            : throw new ApiException(StatusCodes.Status401Unauthorized, "Your account could not be found.");

    private static BookingResponse ToResponse(
        Booking booking,
        Property property,
        User tenant,
        bool includeTenantContacts) => new(
        booking.Id.ToString(),
        booking.PropertyId.ToString(),
        property.Title,
        booking.TenantId.ToString(),
        tenant.FullName,
        DateOnly.FromDateTime(booking.CheckInUtc),
        DateOnly.FromDateTime(booking.CheckOutUtc),
        booking.RentalDurationMonths,
        booking.TotalAmount,
        booking.Status,
        includeTenantContacts && booking.TenantContactConsentAtUtc is not null &&
            !string.IsNullOrWhiteSpace(tenant.Email) ? tenant.Email : null,
        includeTenantContacts && booking.TenantContactConsentAtUtc is not null &&
            !string.IsNullOrWhiteSpace(tenant.PhoneNumber) ? tenant.PhoneNumber : null,
        includeTenantContacts && booking.TenantContactConsentAtUtc is not null ? tenant.ProfileImageUrl : null,
        new DateTimeOffset(DateTime.SpecifyKind(booking.CreatedAtUtc, DateTimeKind.Utc)));
}
