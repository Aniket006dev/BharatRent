using BharatRent.Data;
using BharatRent.Models.DTOs;
using BharatRent.Models.Entities;
using Microsoft.EntityFrameworkCore;

namespace BharatRent.Services;

public sealed class SearchPreferenceService(BharatRentDbContext database)
{
    public async Task<SearchPreferenceResponse?> GetAsync(
        string userId,
        CancellationToken cancellationToken)
    {
        var id = ParseUserId(userId);
        var preference = await database.TenantSearchPreferences.AsNoTracking()
            .FirstOrDefaultAsync(item => item.UserId == id, cancellationToken);
        return preference is null ? null : ToResponse(preference);
    }

    public async Task<SearchPreferenceResponse> SaveAsync(
        string userId,
        SaveSearchPreferenceRequest request,
        CancellationToken cancellationToken)
    {
        var id = ParseUserId(userId);
        var preference = await database.TenantSearchPreferences
            .FirstOrDefaultAsync(item => item.UserId == id, cancellationToken);
        if (preference is null)
        {
            preference = new TenantSearchPreference { UserId = id };
            database.TenantSearchPreferences.Add(preference);
        }

        preference.City = request.City.Trim();
        preference.PropertyType = string.IsNullOrWhiteSpace(request.PropertyType)
            ? null
            : request.PropertyType.Trim();
        preference.MaxMonthlyRent = request.MaxMonthlyRent;
        preference.Needs = request.Needs?.Trim() ?? string.Empty;
        preference.UpdatedAtUtc = DateTime.UtcNow;
        await database.SaveChangesAsync(cancellationToken);
        return ToResponse(preference);
    }

    private static SearchPreferenceResponse ToResponse(TenantSearchPreference preference) =>
        new(
            preference.City,
            preference.PropertyType,
            preference.MaxMonthlyRent,
            preference.Needs,
            new DateTimeOffset(DateTime.SpecifyKind(preference.UpdatedAtUtc, DateTimeKind.Utc)));

    private static Guid ParseUserId(string userId) =>
        Guid.TryParse(userId, out var id)
            ? id
            : throw new InvalidOperationException("The authenticated account ID is invalid.");
}
