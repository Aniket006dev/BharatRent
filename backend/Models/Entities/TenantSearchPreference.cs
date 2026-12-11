namespace BharatRent.Models.Entities;

public sealed class TenantSearchPreference
{
    public Guid UserId { get; set; }
    public string City { get; set; } = string.Empty;
    public string? PropertyType { get; set; }
    public decimal? MaxMonthlyRent { get; set; }
    public string Needs { get; set; } = string.Empty;
    public DateTime UpdatedAtUtc { get; set; } = DateTime.UtcNow;
}
