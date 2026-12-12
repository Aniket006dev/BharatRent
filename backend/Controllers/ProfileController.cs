using System.Security.Claims;
using BharatRent.Models.DTOs;
using BharatRent.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace BharatRent.Controllers;

[ApiController]
[Authorize]
[Route("api/profile")]
public sealed class ProfileController(ProfileService profileService) : ControllerBase
{
    [HttpGet]
    public async Task<ActionResult<UserResponse>> Get(CancellationToken cancellationToken)
    {
        var user = await profileService.GetAsync(CurrentUserId(), cancellationToken);
        return user is null ? NotFound() : Ok(user);
    }

    /// <summary>Updates the signed-in user's name and phone number.</summary>
    [HttpPut]
    public async Task<ActionResult<UserResponse>> Update(
        UpdateProfileRequest request,
        CancellationToken cancellationToken)
    {
        var user = await profileService.UpdateAsync(CurrentUserId(), request, cancellationToken);
        return Ok(user);
    }

    [HttpPost("photo")]
    [RequestSizeLimit(5 * 1024 * 1024 + 128 * 1024)]
    public async Task<ActionResult<UserResponse>> UploadPhoto(
        [FromForm] IFormFile photo,
        CancellationToken cancellationToken)
    {
        var user = await profileService.UploadPhotoAsync(CurrentUserId(), photo, cancellationToken);
        return Ok(user);
    }

    [Authorize(Roles = "Landlord")]
    [HttpPut("view-alerts")]
    public async Task<ActionResult<UserResponse>> SetViewAlerts(
        ViewAlertPreferenceRequest request,
        CancellationToken cancellationToken)
    {
        var user = await profileService.SetViewAlertsAsync(
            CurrentUserId(),
            request.Enabled,
            cancellationToken);
        return Ok(user);
    }

    private string CurrentUserId() => User.FindFirstValue(ClaimTypes.NameIdentifier)!;
}
