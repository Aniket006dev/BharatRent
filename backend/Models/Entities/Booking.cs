namespace BharatRent.Models.Entities;

public sealed class Booking
{
    public Guid Id { get; set; } = Guid.NewGuid();

    public Guid PropertyId { get; set; }

    public Guid TenantId { get; set; }

    public DateTime CheckInUtc { get; set; }
    public DateTime CheckOutUtc { get; set; }
    public decimal TotalAmount { get; set; }
    public int? RentalDurationMonths { get; set; }
    public DateTime? TenantContactConsentAtUtc { get; set; }
    public DateTime? ConfirmedAtUtc { get; set; }
    public string Status { get; set; } = "Pending";
    public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;
}
