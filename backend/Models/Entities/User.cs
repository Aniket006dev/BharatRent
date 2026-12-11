using System.ComponentModel.DataAnnotations.Schema;

namespace BharatRent.Models.Entities;

public sealed class User
{
    public Guid Id { get; set; } = Guid.NewGuid();

    public string FullName { get; set; } = string.Empty;
    public string Email { get; set; } = string.Empty;
    public string PhoneNumber { get; set; } = string.Empty;
    public string PasswordHash { get; set; } = string.Empty;
    public string RolesCsv { get; set; } = string.Empty;
    public bool EmailVerified { get; set; }
    public string? EmailVerificationTokenHash { get; set; }
    public DateTime? EmailVerificationExpiresUtc { get; set; }
    public string? PasswordResetTokenHash { get; set; }
    public DateTime? PasswordResetExpiresUtc { get; set; }
    public string? ProfileImageUrl { get; set; }
    public string? ProfileImagePublicId { get; set; }
    public bool ViewAlertsSubscribed { get; set; }

    [NotMapped]
    public List<string> Roles
    {
        get => string.IsNullOrEmpty(RolesCsv)
            ? []
            : RolesCsv.Split(',', StringSplitOptions.RemoveEmptyEntries).ToList();
        set => RolesCsv = string.Join(',', value);
    }

    public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;
}
