using BharatRent.Middleware;
using CloudinaryDotNet;
using CloudinaryDotNet.Actions;

namespace BharatRent.Services;

public sealed record CloudinaryImage(string SecureUrl, string PublicId);
public sealed record CloudinaryPrivateFile(string PublicId, string ResourceType, string Format);

public sealed class CloudinaryService(IConfiguration configuration, ILogger<CloudinaryService> logger)
{
    public async Task<CloudinaryImage> UploadImageAsync(
        IFormFile image,
        CancellationToken cancellationToken) =>
        await UploadImageAsync(image, "bharatrent/properties", cancellationToken);

    public Task<CloudinaryImage> UploadProfileImageAsync(
        IFormFile image,
        CancellationToken cancellationToken) =>
        UploadImageAsync(image, "bharatrent/profiles", cancellationToken);

    public async Task<CloudinaryPrivateFile> UploadPrivateDocumentAsync(
        IFormFile document,
        Guid bookingId,
        CancellationToken cancellationToken)
    {
        var client = CreateClient();
        await using var stream = document.OpenReadStream();
        var result = await client.UploadAsync(new RawUploadParams
        {
            File = new FileDescription(Path.GetFileName(document.FileName), stream),
            Folder = $"bharatrent/private-bookings/{bookingId:N}",
            PublicId = Guid.NewGuid().ToString("N"),
            Type = "authenticated",
            Backup = false,
            DiscardOriginalFilename = true
        }, type: "raw", cancellationToken: cancellationToken);

        if (result.Error is not null || string.IsNullOrWhiteSpace(result.PublicId))
        {
            logger.LogError("Cloudinary rejected a private document upload: {Error}", result.Error?.Message);
            throw new ApiException(StatusCodes.Status502BadGateway, "The document could not be uploaded.");
        }

        return new CloudinaryPrivateFile(
            result.PublicId,
            result.ResourceType,
            string.IsNullOrWhiteSpace(result.Format)
                ? Path.GetExtension(document.FileName).TrimStart('.')
                : result.Format);
    }

    public string CreatePrivateDownloadUrl(CloudinaryPrivateFile file, string fileName)
    {
        var expiresAt = DateTimeOffset.UtcNow.AddMinutes(5).ToUnixTimeSeconds();
        return CreateClient().DownloadPrivate(
            file.PublicId,
            attachment: true,
            format: file.Format,
            type: "authenticated",
            expiresAt: expiresAt,
            resourceType: file.ResourceType,
            transformation: null,
            targetFilename: Path.GetFileName(fileName));
    }

    public async Task<bool> DeletePrivateDocumentAsync(
        string publicId,
        CancellationToken cancellationToken)
    {
        try
        {
            cancellationToken.ThrowIfCancellationRequested();
            var result = await CreateClient().DestroyAsync(new DeletionParams(publicId)
            {
                ResourceType = ResourceType.Raw,
                Type = "authenticated"
            });
            if (result.Result == "ok" || result.Result == "not found")
            {
                return true;
            }

            logger.LogError("Cloudinary did not delete private document {PublicId}: {Result}", publicId, result.Result);
            return false;
        }
        catch (ApiException exception) when (exception.StatusCode == StatusCodes.Status503ServiceUnavailable)
        {
            logger.LogError("Cloudinary is not configured; private document {PublicId} was not deleted.", publicId);
            return false;
        }
    }

    private async Task<CloudinaryImage> UploadImageAsync(
        IFormFile image,
        string folder,
        CancellationToken cancellationToken)
    {
        var client = CreateClient();
        await using var stream = image.OpenReadStream();
        var result = await client.UploadAsync(new ImageUploadParams
        {
            File = new FileDescription(image.FileName, stream),
            Folder = configuration["Cloudinary:Folder"] is { Length: > 0 } configuredFolder &&
                folder == "bharatrent/properties"
                    ? configuredFolder.Trim()
                    : folder,
            PublicId = Guid.NewGuid().ToString("N"),
            Overwrite = false
        }, cancellationToken);

        if (result.Error is not null || result.SecureUrl is null || string.IsNullOrWhiteSpace(result.PublicId))
        {
            logger.LogError("Cloudinary rejected an image upload: {Error}", result.Error?.Message);
            throw new ApiException(StatusCodes.Status502BadGateway, "The image could not be uploaded.");
        }

        return new CloudinaryImage(result.SecureUrl.ToString(), result.PublicId);
    }

    public async Task<bool> DeleteImageAsync(string publicId, CancellationToken cancellationToken)
    {
        try
        {
            cancellationToken.ThrowIfCancellationRequested();
            var result = await CreateClient().DestroyAsync(new DeletionParams(publicId));
            if (result.Result == "ok" || result.Result == "not found")
            {
                return true;
            }

            logger.LogError("Cloudinary did not delete image {PublicId}: {Result}", publicId, result.Result);
            return false;
        }
        catch (ApiException exception) when (exception.StatusCode == StatusCodes.Status503ServiceUnavailable)
        {
            logger.LogError("Cloudinary is not configured; image {PublicId} was not deleted.", publicId);
            return false;
        }
    }

    private Cloudinary CreateClient()
    {
        var cloudName = configuration["Cloudinary:CloudName"]?.Trim();
        var apiKey = configuration["Cloudinary:ApiKey"]?.Trim();
        var apiSecret = configuration["Cloudinary:ApiSecret"]?.Trim();
        if (string.IsNullOrWhiteSpace(cloudName) ||
            string.IsNullOrWhiteSpace(apiKey) ||
            string.IsNullOrWhiteSpace(apiSecret))
        {
            throw new ApiException(
                StatusCodes.Status503ServiceUnavailable,
                "Image uploads are not configured. Add Cloudinary credentials to application secrets.");
        }

        var cloudinary = new Cloudinary(new Account(cloudName, apiKey, apiSecret));
        cloudinary.Api.Secure = true;
        return cloudinary;
    }
}
