namespace BharatRent.Models.Entities;

public sealed class PriorityRequest
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid PropertyId { get; set; }
    public Guid TenantId { get; set; }
    public string Status { get; set; } = "Active";
    public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;
    public DateTime ExpiresAtUtc { get; set; }
    public DateTime? ReminderSentAtUtc { get; set; }
    public DateTime? TenantContactConsentAtUtc { get; set; }
}
