using System.Security.Claims;
using BharatRent.Models.DTOs;
using BharatRent.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace BharatRent.Controllers;

[ApiController]
[Route("api/properties")]
public sealed class PropertiesController(
    PropertyService propertyService,
    PriorityRequestService priorityRequestService) : ControllerBase
{
    [HttpGet]
    public async Task<ActionResult<PropertyPageResponse>> Search(
        [FromQuery] string? city,
        [FromQuery] string? type,
        [FromQuery] decimal? minRent,
        [FromQuery] decimal? maxRent,
        [FromQuery] string? needs,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 12,
        CancellationToken cancellationToken = default)
    {
        var result = await propertyService.SearchAsync(
            city, type, minRent, maxRent, needs, page, pageSize, cancellationToken);
        return Ok(result);
    }

    [HttpGet("{id}")]
    public async Task<ActionResult<PropertyResponse>> Get(string id, CancellationToken cancellationToken)
    {
        var property = await propertyService.GetAsync(
            id,
            User.FindFirstValue(ClaimTypes.NameIdentifier),
            User.IsInRole("Tenant"),
            cancellationToken);
        return property is null ? NotFound() : Ok(property);
    }

    /// <summary>Returns unavailable booking date ranges without exposing tenant information.</summary>
    [HttpGet("{id}/availability")]
    public async Task<ActionResult<PropertyAvailabilityResponse>> Availability(
        string id,
        CancellationToken cancellationToken)
    {
        var availability = await propertyService.GetAvailabilityAsync(id, cancellationToken);
        return availability is null ? NotFound() : Ok(availability);
    }

    [Authorize(Roles = "Landlord")]
    [HttpGet("{id}/insights")]
    public async Task<ActionResult<ListingInsightsResponse>> Insights(
        string id,
        CancellationToken cancellationToken)
    {
        var insights = await propertyService.GetInsightsAsync(
            id,
            CurrentUserId(),
            cancellationToken);
        return insights is null ? NotFound() : Ok(insights);
    }

    [Authorize(Roles = "Tenant")]
    [HttpPost("{id}/priority")]
    public async Task<ActionResult<PriorityRequestResponse>> RequestPriority(
        string id,
        CreatePriorityRequestRequest request,
        CancellationToken cancellationToken)
    {
        var result = await priorityRequestService.CreateAsync(
            CurrentUserId(),
            id,
            request,
            cancellationToken);
        return Ok(result);
    }

    [Authorize(Roles = "Landlord")]
    [HttpGet("mine")]
    public async Task<ActionResult<IReadOnlyList<PropertyResponse>>> Mine(CancellationToken cancellationToken)
    {
        var properties = await propertyService.GetMineAsync(CurrentUserId(), cancellationToken);
        return Ok(properties);
    }

    [Authorize(Roles = "Landlord")]
    [HttpPost]
    [RequestSizeLimit(5 * 1024 * 1024 + 128 * 1024)]
    public async Task<ActionResult<PropertyResponse>> Create(
        [FromForm] SavePropertyRequest request,
        CancellationToken cancellationToken)
    {
        var property = await propertyService.CreateAsync(CurrentUserId(), request, cancellationToken);
        return CreatedAtAction(nameof(Get), new { id = property.Id }, property);
    }

    [Authorize(Roles = "Landlord")]
    [HttpPut("{id}")]
    [RequestSizeLimit(5 * 1024 * 1024 + 128 * 1024)]
    public async Task<ActionResult<PropertyResponse>> Update(
        string id,
        [FromForm] SavePropertyRequest request,
        CancellationToken cancellationToken)
    {
        var property = await propertyService.UpdateAsync(id, CurrentUserId(), request, cancellationToken);
        return property is null ? NotFound() : Ok(property);
    }

    [Authorize(Roles = "Landlord")]
    [HttpDelete("{id}")]
    public async Task<IActionResult> Delete(string id, CancellationToken cancellationToken)
    {
        var deleted = await propertyService.DeleteAsync(id, CurrentUserId(), cancellationToken);
        return deleted ? NoContent() : NotFound();
    }

    private string CurrentUserId() => User.FindFirstValue(ClaimTypes.NameIdentifier)!;
}
