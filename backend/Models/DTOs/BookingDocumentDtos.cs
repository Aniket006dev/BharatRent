namespace BharatRent.Models.DTOs;

public sealed record BookingDocumentResponse(
    string Id,
    string FileName,
    DateTimeOffset UploadedAtUtc);

public sealed record BookingDocumentDownloadResponse(string Url);
