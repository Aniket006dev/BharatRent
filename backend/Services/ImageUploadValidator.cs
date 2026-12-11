using BharatRent.Middleware;

namespace BharatRent.Services;

internal static class ImageUploadValidator
{
    private const long MaximumImageSize = 5 * 1024 * 1024;
    private static readonly HashSet<string> ImageExtensions = new(StringComparer.OrdinalIgnoreCase)
    {
        ".jpg",
        ".jpeg",
        ".png",
        ".webp"
    };

    public static async Task ValidateAsync(IFormFile image, CancellationToken cancellationToken)
    {
        if (image.Length is <= 0 or > MaximumImageSize)
        {
            throw new ApiException(StatusCodes.Status400BadRequest, "Choose an image smaller than 5 MB.");
        }

        var extension = Path.GetExtension(image.FileName);
        if (!ImageExtensions.Contains(extension))
        {
            throw new ApiException(StatusCodes.Status400BadRequest, "Use a JPG, PNG, or WebP image.");
        }

        await using var stream = image.OpenReadStream();
        var header = new byte[12];
        var length = await stream.ReadAsync(header.AsMemory(), cancellationToken);
        var valid = extension.ToLowerInvariant() switch
        {
            ".jpg" or ".jpeg" => length >= 3 &&
                header[0] == 0xFF && header[1] == 0xD8 && header[2] == 0xFF,
            ".png" => length >= 8 &&
                header[0] == 0x89 && header[1] == 0x50 && header[2] == 0x4E && header[3] == 0x47,
            ".webp" => length >= 12 &&
                header[0] == 'R' && header[1] == 'I' && header[2] == 'F' && header[3] == 'F' &&
                header[8] == 'W' && header[9] == 'E' && header[10] == 'B' && header[11] == 'P',
            _ => false
        };
        if (!valid)
        {
            throw new ApiException(StatusCodes.Status400BadRequest, "The uploaded file is not a supported image.");
        }
    }
}
