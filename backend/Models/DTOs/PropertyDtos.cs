using System.ComponentModel.DataAnnotations;
using Microsoft.AspNetCore.Http;

namespace BharatRent.Models.DTOs;

public sealed record SavePropertyRequest
{
    [Required, StringLength(120, MinimumLength = 3)]
    public required string Title { get; init; }

    [Required, StringLength(3000, MinimumLength = 10)]
    public required string Description { get; init; }

    [Required, StringLength(50)]
    public required string PropertyType { get; init; }

    [Required, StringLength(240)]
    public required string Address { get; init; }

    [Required, StringLength(100)]
    public required string City { get; init; }

    [Required, StringLength(100)]
    public required string State { get; init; }

    [Required, RegularExpression("^[0-9]{6}$")]
    public required string PinCode { get; init; }

    [Range(0, 100000000)]
    public decimal MonthlyRent { get; init; }

    [Range(0, 100000000)]
    public decimal DailyRent { get; init; }

    [Range(0, 100000000)]
    public decimal SecurityDeposit { get; init; }

    [Range(1, 100)]
    public int MaxOccupancy { get; init; } = 1;

    public DateOnly AvailableFrom { get; init; }

    [StringLength(500)]
    public string? Amenities { get; init; }

    public IFormFile? Image { get; init; }
    public bool RemoveImage { get; init; }
}

public sealed record PropertyResponse(
    string Id,
    string LandlordId,
    string LandlordName,
    string? LandlordProfileImageUrl,
    string Title,
    string Description,
    string PropertyType,
    string Address,
    string City,
    string State,
    string PinCode,
    string? ImageUrl,
    decimal MonthlyRent,
    decimal DailyRent,
    decimal SecurityDeposit,
    int MaxOccupancy,
    DateOnly AvailableFrom,
    string Status,
    IReadOnlyList<string> Amenities,
    int ViewCount,
    int ActiveSearchCount,
    int ActivePriorityRequestCount,
    bool IsTrending,
    decimal? LocalAverageMonthlyRent,
    string? PricingSuggestion);

public sealed record PropertyPageResponse(
    IReadOnlyList<PropertyResponse> Items,
    int Page,
    int PageSize,
    long Total);

/// <summary>A date range unavailable for another booking request.</summary>
public sealed record PropertyUnavailableRange(DateOnly CheckInDate, DateOnly CheckOutDate);

/// <summary>Confirmed or pending date ranges for a rental listing.</summary>
public sealed record PropertyAvailabilityResponse(
    string PropertyId,
    IReadOnlyList<PropertyUnavailableRange> UnavailableRanges);

/// <summary>Non-contact details for an active priority request shown to the listing owner.</summary>
public sealed record PriorityRequestSummary(
    string TenantName,
    DateTimeOffset RequestedAt,
    DateTimeOffset ExpiresAt);

public sealed record ListingInsightsResponse(
    string PropertyId,
    int ViewCount,
    int ActiveSearchCount,
    int ActivePriorityRequestCount,
    int PendingBookingCount,
    decimal? LocalAverageMonthlyRent,
    decimal? SuggestedMonthlyRent,
    string Suggestion,
    IReadOnlyList<PriorityRequestSummary> PriorityRequests);
