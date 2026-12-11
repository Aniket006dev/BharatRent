using BharatRent.Data;
using BharatRent.Middleware;
using BharatRent.Models.DTOs;
using BharatRent.Models.Entities;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.AspNetCore.WebUtilities;
using MySqlConnector;
using System.Security.Cryptography;
using System.Text;

namespace BharatRent.Services;

public sealed class AuthService(
    BharatRentDbContext database,
    IPasswordHasher<User> passwordHasher,
    TokenService tokenService,
    EmailService emailService)
{
    private static readonly HashSet<string> AllowedRoles = new(StringComparer.Ordinal)
    {
        "Tenant",
        "Landlord"
    };

    public async Task<RegistrationResponse> RegisterAsync(
        RegisterRequest request,
        CancellationToken cancellationToken)
    {
        var roles = request.Roles.Distinct(StringComparer.Ordinal).ToList();
        if (roles.Count == 0 || roles.Any(role => !AllowedRoles.Contains(role)))
        {
            throw new ApiException(StatusCodes.Status400BadRequest, "Choose Tenant, Landlord, or both roles.");
        }

        var user = new User
        {
            FullName = request.FullName.Trim(),
            Email = request.Email.Trim().ToLowerInvariant(),
            PhoneNumber = request.PhoneNumber.Trim(),
            Roles = roles
        };
        user.PasswordHash = passwordHasher.HashPassword(user, request.Password);
        var verificationToken = CreateToken();
        user.EmailVerificationTokenHash = HashToken(verificationToken);
        user.EmailVerificationExpiresUtc = DateTime.UtcNow.AddHours(24);

        try
        {
            database.Users.Add(user);
            await database.SaveChangesAsync(cancellationToken);
        }
        catch (DbUpdateException exception) when (exception.GetBaseException() is MySqlException { Number: 1062 })
        {
            throw new ApiException(StatusCodes.Status409Conflict, "An account with this email already exists.");
        }

        var emailSent = await emailService.SendVerificationAsync(
            user.Email,
            user.FullName,
            verificationToken,
            cancellationToken);
        return new RegistrationResponse(
            emailSent
                ? "Your account was created. Check your email to verify it before logging in."
                : "Your account was created, but the verification email could not be sent. Please request a new verification email.",
            emailSent);
    }

    public async Task<AuthResponse?> LoginAsync(LoginRequest request, CancellationToken cancellationToken)
    {
        var email = request.Email.Trim().ToLowerInvariant();
        var user = await database.Users.AsNoTracking()
            .FirstOrDefaultAsync(candidate => candidate.Email == email, cancellationToken);
        if (user is null ||
            passwordHasher.VerifyHashedPassword(user, user.PasswordHash, request.Password) ==
            PasswordVerificationResult.Failed)
        {
            return null;
        }

        if (!user.EmailVerified)
        {
            throw new ApiException(StatusCodes.Status403Forbidden, "Verify your email address before logging in.");
        }

        return CreateResponse(user);
    }

    public async Task<bool> VerifyEmailAsync(VerifyEmailRequest request, CancellationToken cancellationToken)
    {
        var email = request.Email.Trim().ToLowerInvariant();
        var tokenHash = HashToken(request.Token);
        var now = DateTime.UtcNow;
        var affected = await database.Users
            .Where(candidate =>
            candidate.Email == email &&
            candidate.EmailVerificationTokenHash == tokenHash &&
            candidate.EmailVerificationExpiresUtc > now)
            .ExecuteUpdateAsync(update => update
                .SetProperty(candidate => candidate.EmailVerified, true)
                .SetProperty(candidate => candidate.EmailVerificationTokenHash, (string?)null)
                .SetProperty(candidate => candidate.EmailVerificationExpiresUtc, (DateTime?)null),
                cancellationToken);
        return affected == 1;
    }

    public async Task ResendVerificationAsync(EmailRequest request, CancellationToken cancellationToken)
    {
        var email = request.Email.Trim().ToLowerInvariant();
        var user = await database.Users.FirstOrDefaultAsync(
            candidate => candidate.Email == email && !candidate.EmailVerified,
            cancellationToken);
        if (user is null)
        {
            return;
        }

        var token = CreateToken();
        user.EmailVerificationTokenHash = HashToken(token);
        user.EmailVerificationExpiresUtc = DateTime.UtcNow.AddHours(24);
        await database.SaveChangesAsync(cancellationToken);
        await emailService.SendVerificationAsync(user.Email, user.FullName, token, cancellationToken);
    }

    public async Task RequestPasswordResetAsync(EmailRequest request, CancellationToken cancellationToken)
    {
        var email = request.Email.Trim().ToLowerInvariant();
        var user = await database.Users.FirstOrDefaultAsync(
            candidate => candidate.Email == email && candidate.EmailVerified,
            cancellationToken);
        if (user is null)
        {
            return;
        }

        var token = CreateToken();
        user.PasswordResetTokenHash = HashToken(token);
        user.PasswordResetExpiresUtc = DateTime.UtcNow.AddHours(1);
        await database.SaveChangesAsync(cancellationToken);
        await emailService.SendPasswordResetAsync(user.Email, user.FullName, token, cancellationToken);
    }

    public async Task<bool> ResetPasswordAsync(
        ResetPasswordRequest request,
        CancellationToken cancellationToken)
    {
        var email = request.Email.Trim().ToLowerInvariant();
        var tokenHash = HashToken(request.Token);
        var now = DateTime.UtcNow;
        var user = await database.Users.AsNoTracking().FirstOrDefaultAsync(candidate =>
            candidate.Email == email &&
            candidate.EmailVerified &&
            candidate.PasswordResetTokenHash == tokenHash &&
            candidate.PasswordResetExpiresUtc > now,
            cancellationToken);
        if (user is null)
        {
            return false;
        }

        var passwordHash = passwordHasher.HashPassword(user, request.Password);
        var affected = await database.Users
            .Where(candidate =>
                candidate.Id == user.Id &&
                candidate.EmailVerified &&
                candidate.PasswordResetTokenHash == tokenHash &&
                candidate.PasswordResetExpiresUtc > now)
            .ExecuteUpdateAsync(update => update
                .SetProperty(candidate => candidate.PasswordHash, passwordHash)
                .SetProperty(candidate => candidate.PasswordResetTokenHash, (string?)null)
                .SetProperty(candidate => candidate.PasswordResetExpiresUtc, (DateTime?)null),
                cancellationToken);
        return affected == 1;
    }

    public async Task<UserResponse?> GetUserAsync(string userId, CancellationToken cancellationToken)
    {
        if (!Guid.TryParse(userId, out var id))
        {
            return null;
        }

        var user = await database.Users.AsNoTracking()
            .FirstOrDefaultAsync(candidate => candidate.Id == id, cancellationToken);
        return user is null ? null : ToResponse(user);
    }

    private AuthResponse CreateResponse(User user) => new(tokenService.CreateToken(user), ToResponse(user));

    private static UserResponse ToResponse(User user) =>
        new(
            user.Id.ToString(),
            user.FullName,
            user.Email,
            user.PhoneNumber,
            user.Roles,
            user.EmailVerified,
            user.ProfileImageUrl,
            user.ViewAlertsSubscribed);

    private static string CreateToken() => WebEncoders.Base64UrlEncode(RandomNumberGenerator.GetBytes(32));

    private static string HashToken(string token) =>
        Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(token)));
}
