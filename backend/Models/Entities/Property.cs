using System.ComponentModel.DataAnnotations.Schema;

namespace BharatRent.Models.Entities;

public sealed class Property
{
    public Guid Id { get; set; } = Guid.NewGuid();

    public Guid LandlordId { get; set; }

    public string Title { get; set; } = string.Empty;
    public string Description { get; set; } = string.Empty;
    public string PropertyType { get; set; } = string.Empty;
    public string Address { get; set; } = string.Empty;
    public string City { get; set; } = string.Empty;
    public string State { get; set; } = string.Empty;
    public string PinCode { get; set; } = string.Empty;
    public string? ImageUrl { get; set; }
    public string? ImagePublicId { get; set; }
    public decimal MonthlyRent { get; set; }
    public decimal DailyRent { get; set; }
    public decimal SecurityDeposit { get; set; }
    public int MaxOccupancy { get; set; }
    public DateTime AvailableFromUtc { get; set; }
    public string Status { get; set; } = "Available";
    public string AmenitiesCsv { get; set; } = string.Empty;

    [NotMapped]
    public List<string> Amenities
    {
        get => string.IsNullOrEmpty(AmenitiesCsv)
            ? []
            : AmenitiesCsv.Split(',', StringSplitOptions.RemoveEmptyEntries).ToList();
        set => AmenitiesCsv = string.Join(',', value);
    }

    public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;
    public int BookingVersion { get; set; }
    public int ViewCount { get; set; }
    public int LastViewAlertCount { get; set; }
}
