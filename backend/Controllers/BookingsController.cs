using System.Security.Claims;
using BharatRent.Models.DTOs;
using BharatRent.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace BharatRent.Controllers;

[ApiController]
[Authorize]
[Route("api/bookings")]
public sealed class BookingsController(
    BookingService bookingService,
    BookingDocumentService documentService) : ControllerBase
{
    [Authorize(Roles = "Tenant")]
    [HttpPost]
    public async Task<ActionResult<BookingResponse>> Create(
        CreateBookingRequest request,
        CancellationToken cancellationToken)
    {
        var booking = await bookingService.CreateAsync(CurrentUserId(), request, cancellationToken);
        return CreatedAtAction(nameof(Get), new { id = booking.Id }, booking);
    }

    [HttpGet("mine")]
    public async Task<ActionResult<IReadOnlyList<BookingResponse>>> Mine(CancellationToken cancellationToken)
    {
        var bookings = await bookingService.GetMineAsync(
            CurrentUserId(),
            User.IsInRole("Landlord"),
            cancellationToken);
        return Ok(bookings);
    }

    [HttpGet("{id}")]
    public async Task<ActionResult<BookingResponse>> Get(string id, CancellationToken cancellationToken)
    {
        var booking = await bookingService.GetAsync(
            id,
            CurrentUserId(),
            User.IsInRole("Landlord"),
            cancellationToken);
        return booking is null ? NotFound() : Ok(booking);
    }

    /// <summary>Returns consented tenant contacts for a confirmed booking on the landlord's own listing.</summary>
    [Authorize(Roles = "Landlord")]
    [HttpGet("{id}/tenant-details")]
    public async Task<ActionResult<ConfirmedTenantDetailsResponse>> ConfirmedTenantDetails(
        string id,
        CancellationToken cancellationToken)
    {
        var details = await bookingService.GetConfirmedTenantDetailsAsync(
            id,
            CurrentUserId(),
            cancellationToken);
        return details is null ? NotFound() : Ok(details);
    }

    [HttpGet("{id}/documents")]
    public async Task<ActionResult<IReadOnlyList<BookingDocumentResponse>>> Documents(
        string id,
        CancellationToken cancellationToken)
    {
        var documents = await documentService.GetForBookingAsync(
            id,
            CurrentUserId(),
            cancellationToken);
        return Ok(documents);
    }

    [HttpGet("{id}/documents/{documentId}/download")]
    public async Task<ActionResult<BookingDocumentDownloadResponse>> DownloadDocument(
        string id,
        string documentId,
        CancellationToken cancellationToken)
    {
        var url = await documentService.GetDownloadUrlAsync(
            id,
            documentId,
            CurrentUserId(),
            cancellationToken);
        return Ok(new BookingDocumentDownloadResponse(url));
    }

    [Authorize(Roles = "Tenant")]
    [HttpPost("{id}/documents")]
    [RequestSizeLimit(5 * 1024 * 1024 + 128 * 1024)]
    public async Task<ActionResult<BookingDocumentResponse>> UploadDocument(
        string id,
        [FromForm] IFormFile document,
        CancellationToken cancellationToken)
    {
        var uploaded = await documentService.UploadAsync(
            id,
            CurrentUserId(),
            document,
            cancellationToken);
        return Ok(uploaded);
    }

    [Authorize(Roles = "Tenant")]
    [HttpDelete("{id}/documents/{documentId}")]
    public async Task<IActionResult> DeleteDocument(
        string id,
        string documentId,
        CancellationToken cancellationToken)
    {
        await documentService.DeleteAsync(id, documentId, CurrentUserId(), cancellationToken);
        return NoContent();
    }

    [Authorize(Roles = "Landlord")]
    [HttpPost("{id}/accept")]
    public Task<IActionResult> Accept(string id, CancellationToken cancellationToken) =>
        UpdateStatus(id, "accept", cancellationToken);

    [Authorize(Roles = "Landlord")]
    [HttpPost("{id}/reject")]
    public Task<IActionResult> Reject(string id, CancellationToken cancellationToken) =>
        UpdateStatus(id, "reject", cancellationToken);

    [Authorize(Roles = "Tenant")]
    [HttpPost("{id}/cancel")]
    public Task<IActionResult> Cancel(string id, CancellationToken cancellationToken) =>
        UpdateStatus(id, "cancel", cancellationToken);

    private async Task<IActionResult> UpdateStatus(string id, string action, CancellationToken cancellationToken)
    {
        await bookingService.UpdateStatusAsync(id, CurrentUserId(), action, cancellationToken);
        return NoContent();
    }

    private string CurrentUserId() => User.FindFirstValue(ClaimTypes.NameIdentifier)!;
}
