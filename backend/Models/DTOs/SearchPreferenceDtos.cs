using System.ComponentModel.DataAnnotations;

namespace BharatRent.Models.DTOs;

public sealed record SaveSearchPreferenceRequest
{
    [Required, StringLength(100, MinimumLength = 2)]
    public required string City { get; init; }

    [StringLength(50)]
    public string? PropertyType { get; init; }

    [Range(1, 100000000)]
    public decimal? MaxMonthlyRent { get; init; }

    [StringLength(500)]
    public string? Needs { get; init; }
}

public sealed record SearchPreferenceResponse(
    string City,
    string? PropertyType,
    decimal? MaxMonthlyRent,
    string Needs,
    DateTimeOffset UpdatedAtUtc);

public sealed record PriorityRequestResponse(
    string Id,
    string PropertyId,
    string Status,
    int Position,
    DateTimeOffset ExpiresAtUtc,
    bool IsNewRequest,
    bool EmailSent);

public sealed record CreatePriorityRequestRequest(bool ShareContactWithLandlord);

public sealed record ViewAlertPreferenceRequest(bool Enabled);
