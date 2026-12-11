using System.ComponentModel.DataAnnotations;

namespace BharatRent.Models.DTOs;

public sealed record CreateBookingRequest
{
    [Required]
    public required string PropertyId { get; init; }

    [Range(1, 60)]
    public int? RentalDurationMonths { get; init; }

    public DateOnly CheckInDate { get; init; }
    public DateOnly CheckOutDate { get; init; }

    public bool ShareContactWithLandlord { get; init; }
}

public sealed record BookingResponse(
    string Id,
    string PropertyId,
    string PropertyTitle,
    string TenantId,
    string TenantName,
    DateOnly CheckInDate,
    DateOnly CheckOutDate,
    int? RentalDurationMonths,
    decimal TotalAmount,
    string Status,
    string? TenantEmail,
    string? TenantPhoneNumber,
    string? TenantProfileImageUrl,
    DateTimeOffset CreatedAt);
