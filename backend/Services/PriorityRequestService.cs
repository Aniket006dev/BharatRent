using BharatRent.Data;
using BharatRent.Middleware;
using BharatRent.Models.DTOs;
using BharatRent.Models.Entities;
using Microsoft.EntityFrameworkCore;

namespace BharatRent.Services;

public sealed class PriorityRequestService(
    BharatRentDbContext database,
    EmailService emailService)
{
    private static readonly TimeSpan RequestLifetime = TimeSpan.FromDays(7);
    private static readonly TimeSpan ReminderLeadTime = TimeSpan.FromDays(1);

    public async Task<PriorityRequestResponse> CreateAsync(
        string tenantId,
        string propertyId,
        CreatePriorityRequestRequest request,
        CancellationToken cancellationToken)
    {
        if (!Guid.TryParse(propertyId, out var propertyGuid))
        {
            throw new ApiException(StatusCodes.Status404NotFound, "This property is not available.");
        }

        var tenantGuid = ParseUserId(tenantId);
        var property = await database.Properties.AsNoTracking()
            .FirstOrDefaultAsync(
                item => item.Id == propertyGuid && item.Status == "Available",
                cancellationToken)
            ?? throw new ApiException(StatusCodes.Status404NotFound, "This property is not available.");
        if (property.LandlordId == tenantGuid)
        {
            throw new ApiException(StatusCodes.Status400BadRequest, "You cannot request priority access to your own listing.");
        }

        var now = DateTime.UtcNow;
        var priority = await database.PriorityRequests
            .FirstOrDefaultAsync(
                item => item.PropertyId == propertyGuid && item.TenantId == tenantGuid,
                cancellationToken);
        var isNewRequest = priority is null || priority.Status != "Active" || priority.ExpiresAtUtc <= now;
        if (priority is null)
        {
            priority = new PriorityRequest
            {
                PropertyId = propertyGuid,
                TenantId = tenantGuid
            };
            database.PriorityRequests.Add(priority);
        }

        if (isNewRequest)
        {
            priority.Status = "Active";
            priority.CreatedAtUtc = now;
            priority.ExpiresAtUtc = now.Add(RequestLifetime);
            priority.ReminderSentAtUtc = null;
            priority.TenantContactConsentAtUtc = request.ShareContactWithLandlord ? now : null;
            await database.SaveChangesAsync(cancellationToken);
        }
        else
        {
            var hasConsent = priority.TenantContactConsentAtUtc is not null;
            if (hasConsent != request.ShareContactWithLandlord)
            {
                priority.TenantContactConsentAtUtc = request.ShareContactWithLandlord ? now : null;
                await database.SaveChangesAsync(cancellationToken);
            }
        }

        var tenant = await database.Users.AsNoTracking()
            .FirstOrDefaultAsync(item => item.Id == tenantGuid, cancellationToken)
            ?? throw new ApiException(StatusCodes.Status401Unauthorized, "Your account could not be found.");
        var landlord = await database.Users.AsNoTracking()
            .FirstOrDefaultAsync(item => item.Id == property.LandlordId, cancellationToken)
            ?? throw new ApiException(StatusCodes.Status404NotFound, "The property owner could not be found.");

        var emailSent = false;
        if (isNewRequest)
        {
            emailSent = await emailService.SendPriorityRequestAsync(
                landlord.Email,
                tenant.FullName,
                priority.TenantContactConsentAtUtc is null ? null : tenant.Email,
                priority.TenantContactConsentAtUtc is null ? null : tenant.PhoneNumber,
                property.Title,
                cancellationToken);
        }

        var position = await database.PriorityRequests.AsNoTracking()
            .CountAsync(
                item => item.PropertyId == propertyGuid &&
                    item.Status == "Active" &&
                    item.ExpiresAtUtc > now &&
                    item.CreatedAtUtc <= priority.CreatedAtUtc,
                cancellationToken);

        return new PriorityRequestResponse(
            priority.Id.ToString(),
            propertyGuid.ToString(),
            priority.Status,
            position,
            new DateTimeOffset(DateTime.SpecifyKind(priority.ExpiresAtUtc, DateTimeKind.Utc)),
            isNewRequest,
            emailSent);
    }

    public async Task SendDueRemindersAsync(CancellationToken cancellationToken)
    {
        var now = DateTime.UtcNow;
        var reminders = await database.PriorityRequests
            .Where(item =>
                item.Status == "Active" &&
                item.ExpiresAtUtc > now &&
                item.ExpiresAtUtc <= now.Add(ReminderLeadTime) &&
                item.ReminderSentAtUtc == null)
            .ToListAsync(cancellationToken);
        foreach (var request in reminders)
        {
            var tenant = await database.Users.AsNoTracking()
                .FirstOrDefaultAsync(item => item.Id == request.TenantId, cancellationToken);
            var property = await database.Properties.AsNoTracking()
                .FirstOrDefaultAsync(item => item.Id == request.PropertyId, cancellationToken);
            if (tenant is null || property is null)
            {
                continue;
            }

            if (await emailService.SendPriorityReminderAsync(
                tenant.Email,
                property.Title,
                request.ExpiresAtUtc,
                cancellationToken))
            {
                request.ReminderSentAtUtc = now;
            }
        }

        var expired = await database.PriorityRequests
            .Where(item => item.Status == "Active" && item.ExpiresAtUtc <= now)
            .ToListAsync(cancellationToken);
        foreach (var request in expired)
        {
            request.Status = "Expired";
        }

        if (reminders.Count > 0 || expired.Count > 0)
        {
            await database.SaveChangesAsync(cancellationToken);
        }
    }

    private static Guid ParseUserId(string userId) =>
        Guid.TryParse(userId, out var id)
            ? id
            : throw new ApiException(StatusCodes.Status401Unauthorized, "Your account could not be found.");
}
