using System.Security.Claims;
using BharatRent.Models.DTOs;
using BharatRent.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace BharatRent.Controllers;

[ApiController]
[Authorize(Roles = "Tenant")]
[Route("api/search-preferences")]
public sealed class SearchPreferencesController(SearchPreferenceService preferenceService) : ControllerBase
{
    [HttpGet("mine")]
    public async Task<ActionResult<SearchPreferenceResponse>> Get(CancellationToken cancellationToken)
    {
        var preference = await preferenceService.GetAsync(CurrentUserId(), cancellationToken);
        return preference is null ? NoContent() : Ok(preference);
    }

    [HttpPut("mine")]
    public async Task<ActionResult<SearchPreferenceResponse>> Save(
        SaveSearchPreferenceRequest request,
        CancellationToken cancellationToken)
    {
        var preference = await preferenceService.SaveAsync(CurrentUserId(), request, cancellationToken);
        return Ok(preference);
    }

    private string CurrentUserId() => User.FindFirstValue(ClaimTypes.NameIdentifier)!;
}
