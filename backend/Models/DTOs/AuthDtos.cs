using System.ComponentModel.DataAnnotations;

namespace BharatRent.Models.DTOs;

/// <summary>Details required to register an unverified BharatRent account.</summary>
public sealed record RegisterRequest
{
    [Required, StringLength(120, MinimumLength = 2)]
    public required string FullName { get; init; }

    [Required, EmailAddress, StringLength(254)]
    public required string Email { get; init; }

    [Required, Phone, StringLength(30)]
    public required string PhoneNumber { get; init; }

    [Required, StringLength(100, MinimumLength = 10)]
    [RegularExpression(
        "^(?=.*[a-z])(?=.*[A-Z])(?=.*[0-9])(?=.*[^a-zA-Z0-9]).{10,100}$",
        ErrorMessage = "Use 10-100 characters with uppercase, lowercase, a number, and a symbol.")]
    public required string Password { get; init; }

    [Required, MinLength(1)]
    public required List<string> Roles { get; init; }
}

/// <summary>Credentials used to sign in to a verified account.</summary>
public sealed record LoginRequest
{
    [Required, EmailAddress]
    public required string Email { get; init; }

    [Required, StringLength(100)]
    public required string Password { get; init; }
}

/// <summary>An email address used to request an account email action.</summary>
public sealed record EmailRequest
{
    [Required, EmailAddress, StringLength(254)]
    public required string Email { get; init; }
}

/// <summary>A one-time token used to verify an email address.</summary>
public sealed record VerifyEmailRequest
{
    [Required, EmailAddress, StringLength(254)]
    public required string Email { get; init; }

    [Required]
    public required string Token { get; init; }
}

/// <summary>A one-time token and replacement password for account recovery.</summary>
public sealed record ResetPasswordRequest
{
    [Required, EmailAddress, StringLength(254)]
    public required string Email { get; init; }

    [Required]
    public required string Token { get; init; }

    [Required, StringLength(100, MinimumLength = 10)]
    [RegularExpression(
        "^(?=.*[a-z])(?=.*[A-Z])(?=.*[0-9])(?=.*[^a-zA-Z0-9]).{10,100}$",
        ErrorMessage = "Use 10-100 characters with uppercase, lowercase, a number, and a symbol.")]
    public required string Password { get; init; }
}

/// <summary>A user-facing account action message.</summary>
public sealed record MessageResponse(string Message);

/// <summary>The result of account registration and verification email delivery.</summary>
public sealed record RegistrationResponse(string Message, bool EmailSent);

/// <summary>A public account profile returned by the authentication API.</summary>
public sealed record UserResponse(
    string Id,
    string FullName,
    string Email,
    string PhoneNumber,
    IReadOnlyList<string> Roles,
    bool EmailVerified,
    string? ProfileImageUrl,
    bool ViewAlertsSubscribed);

/// <summary>Updates the signed-in user's editable personal profile fields.</summary>
public sealed record UpdateProfileRequest
{
    [Required, StringLength(120, MinimumLength = 2)]
    public required string FullName { get; init; }

    [Required, Phone, StringLength(30)]
    public required string PhoneNumber { get; init; }
}

/// <summary>A signed-in account and its JWT.</summary>
public sealed record AuthResponse(string Token, UserResponse User);
