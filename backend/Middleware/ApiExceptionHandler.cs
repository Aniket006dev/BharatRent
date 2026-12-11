using Microsoft.AspNetCore.Diagnostics;
using Microsoft.AspNetCore.Mvc;

namespace BharatRent.Middleware;

public sealed class ApiExceptionHandler(ILogger<ApiExceptionHandler> logger) : IExceptionHandler
{
    public async ValueTask<bool> TryHandleAsync(
        HttpContext httpContext,
        Exception exception,
        CancellationToken cancellationToken)
    {
        if (exception is not ApiException apiException)
        {
            logger.LogError(exception, "Unhandled API error.");
            return false;
        }

        logger.LogWarning(exception, "Request rejected with status {StatusCode}.", apiException.StatusCode);
        httpContext.Response.StatusCode = apiException.StatusCode;
        await httpContext.Response.WriteAsJsonAsync(new ProblemDetails
        {
            Status = apiException.StatusCode,
            Title = "Request failed",
            Detail = apiException.Message,
            Instance = httpContext.Request.Path
        }, cancellationToken);
        return true;
    }
}
