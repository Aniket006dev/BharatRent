using BharatRent.Data;
using BharatRent.Middleware;
using BharatRent.Models.DTOs;
using BharatRent.Models.Entities;
using Microsoft.EntityFrameworkCore;

namespace BharatRent.Services;

public sealed class BookingDocumentService(
    BharatRentDbContext database,
    CloudinaryService cloudinaryService)
{
    private const long MaximumDocumentSize = 5 * 1024 * 1024;
    private static readonly HashSet<string> AllowedExtensions = new(StringComparer.OrdinalIgnoreCase)
    {
        ".pdf",
        ".jpg",
        ".jpeg",
        ".png",
        ".webp"
    };

    public async Task<BookingDocumentResponse> UploadAsync(
        string bookingId,
        string tenantId,
        IFormFile document,
        CancellationToken cancellationToken)
    {
        var (booking, _) = await GetBookingForParticipantAsync(bookingId, tenantId, cancellationToken);
        if (booking.TenantId != ParseUserId(tenantId))
        {
            throw new ApiException(StatusCodes.Status403Forbidden, "Only the tenant can upload booking documents.");
        }
        if (booking.Status != "Confirmed")
        {
            throw new ApiException(
                StatusCodes.Status409Conflict,
                "Documents can be shared after the landlord accepts the booking.");
        }
        var existingCount = await database.BookingDocuments.CountAsync(
            item => item.BookingId == booking.Id,
            cancellationToken);
        if (existingCount >= 10)
        {
            throw new ApiException(
                StatusCodes.Status409Conflict,
                "A booking can have up to 10 private documents.");
        }

        var extension = Path.GetExtension(document.FileName);
        if (document.Length is <= 0 or > MaximumDocumentSize || !AllowedExtensions.Contains(extension))
        {
            throw new ApiException(
                StatusCodes.Status400BadRequest,
                "Upload a PDF, JPG, PNG, or WebP document smaller than 5 MB.");
        }

        await ValidateHeaderAsync(document, extension, cancellationToken);
        var fileName = Path.GetFileName(document.FileName);
        if (fileName.Length > 255)
        {
            throw new ApiException(StatusCodes.Status400BadRequest, "Use a shorter document file name.");
        }
        var asset = await cloudinaryService.UploadPrivateDocumentAsync(
            document,
            booking.Id,
            cancellationToken);
        var entity = new BookingDocument
        {
            BookingId = booking.Id,
            UploadedByUserId = booking.TenantId,
            FileName = fileName,
            PublicId = asset.PublicId,
            ResourceType = asset.ResourceType,
            Format = asset.Format
        };
        database.BookingDocuments.Add(entity);
        try
        {
            await database.SaveChangesAsync(cancellationToken);
        }
        catch (Exception exception) when (exception is DbUpdateException or OperationCanceledException)
        {
            await cloudinaryService.DeletePrivateDocumentAsync(asset.PublicId, CancellationToken.None);
            throw;
        }

        return ToResponse(entity);
    }

    public async Task<IReadOnlyList<BookingDocumentResponse>> GetForBookingAsync(
        string bookingId,
        string userId,
        CancellationToken cancellationToken)
    {
        var (booking, _) = await GetBookingForParticipantAsync(bookingId, userId, cancellationToken);
        if (booking.Status != "Confirmed")
        {
            throw new ApiException(
                StatusCodes.Status409Conflict,
                "Booking documents are available after the landlord accepts the booking.");
        }

        var documents = await database.BookingDocuments.AsNoTracking()
            .Where(item => item.BookingId == booking.Id)
            .OrderBy(item => item.CreatedAtUtc)
            .ToListAsync(cancellationToken);
        return documents.Select(ToResponse).ToList();
    }

    public async Task<string> GetDownloadUrlAsync(
        string bookingId,
        string documentId,
        string userId,
        CancellationToken cancellationToken)
    {
        var (booking, _) = await GetBookingForParticipantAsync(bookingId, userId, cancellationToken);
        if (booking.Status != "Confirmed")
        {
            throw new ApiException(StatusCodes.Status403Forbidden, "You cannot access this document.");
        }
        if (!Guid.TryParse(documentId, out var documentGuid))
        {
            throw new ApiException(StatusCodes.Status404NotFound, "Document not found.");
        }

        var document = await database.BookingDocuments.AsNoTracking()
            .FirstOrDefaultAsync(
                item => item.Id == documentGuid && item.BookingId == booking.Id,
                cancellationToken)
            ?? throw new ApiException(StatusCodes.Status404NotFound, "Document not found.");
        return cloudinaryService.CreatePrivateDownloadUrl(
            new CloudinaryPrivateFile(document.PublicId, document.ResourceType, document.Format),
            document.FileName);
    }

    public async Task DeleteAsync(
        string bookingId,
        string documentId,
        string tenantId,
        CancellationToken cancellationToken)
    {
        var (booking, _) = await GetBookingForParticipantAsync(bookingId, tenantId, cancellationToken);
        if (booking.TenantId != ParseUserId(tenantId))
        {
            throw new ApiException(StatusCodes.Status403Forbidden, "Only the tenant can remove a booking document.");
        }
        if (booking.Status != "Confirmed")
        {
            throw new ApiException(StatusCodes.Status409Conflict, "Documents are only available for confirmed bookings.");
        }
        if (!Guid.TryParse(documentId, out var documentGuid))
        {
            throw new ApiException(StatusCodes.Status404NotFound, "Document not found.");
        }

        var document = await database.BookingDocuments.FirstOrDefaultAsync(
            item => item.Id == documentGuid && item.BookingId == booking.Id,
            cancellationToken)
            ?? throw new ApiException(StatusCodes.Status404NotFound, "Document not found.");
        if (!await cloudinaryService.DeletePrivateDocumentAsync(document.PublicId, cancellationToken))
        {
            throw new ApiException(StatusCodes.Status502BadGateway, "The private document could not be removed from storage.");
        }

        database.BookingDocuments.Remove(document);
        await database.SaveChangesAsync(cancellationToken);
    }

    private async Task<(Booking Booking, Property Property)> GetBookingForParticipantAsync(
        string bookingId,
        string userId,
        CancellationToken cancellationToken)
    {
        if (!Guid.TryParse(bookingId, out var bookingGuid))
        {
            throw new ApiException(StatusCodes.Status404NotFound, "Booking not found.");
        }

        var userGuid = ParseUserId(userId);
        var booking = await database.Bookings.AsNoTracking()
            .FirstOrDefaultAsync(item => item.Id == bookingGuid, cancellationToken)
            ?? throw new ApiException(StatusCodes.Status404NotFound, "Booking not found.");
        var property = await database.Properties.AsNoTracking()
            .FirstOrDefaultAsync(item => item.Id == booking.PropertyId, cancellationToken)
            ?? throw new ApiException(StatusCodes.Status404NotFound, "Property not found.");
        if (booking.TenantId != userGuid && property.LandlordId != userGuid)
        {
            throw new ApiException(StatusCodes.Status403Forbidden, "You cannot access this booking.");
        }

        return (booking, property);
    }

    private async Task ValidateHeaderAsync(
        IFormFile document,
        string extension,
        CancellationToken cancellationToken)
    {
        await using var stream = document.OpenReadStream();
        var header = new byte[12];
        var length = await stream.ReadAsync(header.AsMemory(), cancellationToken);
        var valid = extension.ToLowerInvariant() switch
        {
            ".pdf" => length >= 5 &&
                header[0] == '%' && header[1] == 'P' && header[2] == 'D' && header[3] == 'F' && header[4] == '-',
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
            throw new ApiException(StatusCodes.Status400BadRequest, "The uploaded document has an unsupported file signature.");
        }
    }

    private BookingDocumentResponse ToResponse(BookingDocument document) =>
        new(
            document.Id.ToString(),
            document.FileName,
            new DateTimeOffset(DateTime.SpecifyKind(document.CreatedAtUtc, DateTimeKind.Utc)));

    private static Guid ParseUserId(string userId) =>
        Guid.TryParse(userId, out var id)
            ? id
            : throw new ApiException(StatusCodes.Status401Unauthorized, "Your account could not be found.");
}
