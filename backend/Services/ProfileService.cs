using BharatRent.Data;
using BharatRent.Middleware;
using BharatRent.Models.DTOs;
using BharatRent.Models.Entities;
using Microsoft.EntityFrameworkCore;

namespace BharatRent.Services;

public sealed class ProfileService(
    BharatRentDbContext database,
    CloudinaryService cloudinaryService)
{
    public async Task<UserResponse?> GetAsync(string userId, CancellationToken cancellationToken)
    {
        var id = ParseUserId(userId);
        var user = await database.Users.AsNoTracking()
            .FirstOrDefaultAsync(item => item.Id == id, cancellationToken);
        return user is null ? null : ToResponse(user);
    }

    public async Task<UserResponse> UpdateAsync(
        string userId,
        UpdateProfileRequest request,
        CancellationToken cancellationToken)
    {
        var id = ParseUserId(userId);
        var user = await database.Users.FirstOrDefaultAsync(item => item.Id == id, cancellationToken)
            ?? throw new ApiException(StatusCodes.Status404NotFound, "Your account could not be found.");
        user.FullName = request.FullName.Trim();
        user.PhoneNumber = request.PhoneNumber.Trim();
        await database.SaveChangesAsync(cancellationToken);
        return ToResponse(user);
    }

    public async Task<UserResponse> UploadPhotoAsync(
        string userId,
        IFormFile photo,
        CancellationToken cancellationToken)
    {
        await ImageUploadValidator.ValidateAsync(photo, cancellationToken);
        var id = ParseUserId(userId);
        var user = await database.Users.FirstOrDefaultAsync(item => item.Id == id, cancellationToken)
            ?? throw new ApiException(StatusCodes.Status404NotFound, "Your account could not be found.");
        var oldPublicId = user.ProfileImagePublicId;
        var image = await cloudinaryService.UploadProfileImageAsync(photo, cancellationToken);
        user.ProfileImageUrl = image.SecureUrl;
        user.ProfileImagePublicId = image.PublicId;
        try
        {
            await database.SaveChangesAsync(cancellationToken);
        }
        catch (Exception exception) when (exception is DbUpdateException or OperationCanceledException)
        {
            await cloudinaryService.DeleteImageAsync(image.PublicId, CancellationToken.None);
            throw;
        }

        if (!string.IsNullOrWhiteSpace(oldPublicId))
        {
            await cloudinaryService.DeleteImageAsync(oldPublicId, cancellationToken);
        }

        return ToResponse(user);
    }

    public async Task<UserResponse> SetViewAlertsAsync(
        string userId,
        bool enabled,
        CancellationToken cancellationToken)
    {
        var id = ParseUserId(userId);
        var user = await database.Users.FirstOrDefaultAsync(item => item.Id == id, cancellationToken)
            ?? throw new ApiException(StatusCodes.Status404NotFound, "Your account could not be found.");
        user.ViewAlertsSubscribed = enabled;
        await database.SaveChangesAsync(cancellationToken);
        return ToResponse(user);
    }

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

    private static Guid ParseUserId(string userId) =>
        Guid.TryParse(userId, out var id)
            ? id
            : throw new ApiException(StatusCodes.Status401Unauthorized, "Your account could not be found.");
}
