using System.Net;
using System.Net.Mail;
using System.Net.Sockets;
using System.Security.Authentication;
using Microsoft.AspNetCore.WebUtilities;

namespace BharatRent.Services;

public sealed class EmailService(IConfiguration configuration, ILogger<EmailService> logger)
{
    public Task<bool> SendVerificationAsync(
        string email,
        string name,
        string token,
        CancellationToken cancellationToken)
    {
        if (!TryBuildLink("verify-email", email, token, out var link))
        {
            return Task.FromResult(false);
        }

        return SendAsync(
            email,
            "Verify your BharatRent email",
            $"Hello {name},\n\nVerify your email address using this link:\n{link}\n\n" +
            "This link expires in 24 hours. If you did not create this account, you can ignore this email.",
            cancellationToken);
    }

    public Task<bool> SendPasswordResetAsync(
        string email,
        string name,
        string token,
        CancellationToken cancellationToken)
    {
        if (!TryBuildLink("reset-password", email, token, out var link))
        {
            return Task.FromResult(false);
        }

        return SendAsync(
            email,
            "Reset your BharatRent password",
            $"Hello {name},\n\nReset your password using this link:\n{link}\n\n" +
            "This link expires in one hour. If you did not request a reset, you can ignore this email.",
            cancellationToken);
    }

    public Task<bool> SendBookingRequestAsync(
        string landlordEmail,
        string tenantName,
        string? tenantEmail,
        string? tenantPhoneNumber,
        string propertyTitle,
        DateOnly checkIn,
        DateOnly checkOut,
        CancellationToken cancellationToken) =>
        SendAsync(
            landlordEmail,
            "New BharatRent booking request",
            $"{tenantName} requested {propertyTitle} from {checkIn:yyyy-MM-dd} to {checkOut:yyyy-MM-dd}." +
            (string.IsNullOrWhiteSpace(tenantEmail) ? string.Empty : $"\nEmail: {tenantEmail}") +
            (string.IsNullOrWhiteSpace(tenantPhoneNumber) ? string.Empty : $"\nContact: {tenantPhoneNumber}") +
            "\nLog in to BharatRent to review the request.",
            cancellationToken);

    public Task<bool> SendPriorityRequestAsync(
        string landlordEmail,
        string tenantName,
        string? tenantEmail,
        string? tenantPhoneNumber,
        string propertyTitle,
        CancellationToken cancellationToken) =>
        SendAsync(
            landlordEmail,
            "New BharatRent priority interest",
            $"{tenantName} added a priority request for {propertyTitle}." +
            (string.IsNullOrWhiteSpace(tenantEmail) ? string.Empty : $"\nEmail: {tenantEmail}") +
            (string.IsNullOrWhiteSpace(tenantPhoneNumber) ? string.Empty : $"\nContact: {tenantPhoneNumber}") +
            "\nThis does not reserve or lock the listing. " +
            "Log in to BharatRent to review the interest.",
            cancellationToken);

    public Task<bool> SendPriorityReminderAsync(
        string tenantEmail,
        string propertyTitle,
        DateTime expiresAtUtc,
        CancellationToken cancellationToken) =>
        SendAsync(
            tenantEmail,
            "Your BharatRent priority request is expiring",
            $"Your priority request for {propertyTitle} expires on " +
            $"{expiresAtUtc:yyyy-MM-dd HH:mm} UTC. It does not reserve the listing.",
            cancellationToken);

    public Task<bool> SendHighViewsAlertAsync(
        string landlordEmail,
        string propertyTitle,
        int viewCount,
        CancellationToken cancellationToken) =>
        SendAsync(
            landlordEmail,
            "Your BharatRent listing is getting noticed",
            $"{propertyTitle} has received {viewCount} listing views. " +
            "Review your listing insights in the landlord dashboard.",
            cancellationToken);

    public Task<bool> SendBookingAcceptedAsync(
        string email,
        string propertyTitle,
        string tenantName,
        string? tenantEmail,
        string? tenantPhoneNumber,
        DateOnly checkIn,
        DateOnly checkOut,
        CancellationToken cancellationToken) =>
        SendAsync(
            email,
            "BharatRent booking confirmed",
            $"The booking for {propertyTitle} from {checkIn:yyyy-MM-dd} to {checkOut:yyyy-MM-dd} is confirmed." +
            (string.IsNullOrWhiteSpace(tenantEmail) && string.IsNullOrWhiteSpace(tenantPhoneNumber)
                ? string.Empty
                : $"\nTenant: {tenantName}" +
                    (string.IsNullOrWhiteSpace(tenantEmail) ? string.Empty : $"\nEmail: {tenantEmail}") +
                    (string.IsNullOrWhiteSpace(tenantPhoneNumber) ? string.Empty : $"\nContact: {tenantPhoneNumber}")) +
            "\nLog in to BharatRent to view the booking details.",
            cancellationToken);

    public Task<bool> SendBookingStatusAsync(
        string email,
        string propertyTitle,
        string status,
        DateOnly checkIn,
        DateOnly checkOut,
        CancellationToken cancellationToken) =>
        SendAsync(
            email,
            $"BharatRent booking {status.ToLowerInvariant()}",
            $"Your booking request for {propertyTitle}, from {checkIn:yyyy-MM-dd} to {checkOut:yyyy-MM-dd}, " +
            $"is now {status.ToLowerInvariant()}. Log in to BharatRent for details.",
            cancellationToken);

    private bool TryBuildLink(string route, string email, string token, out string link)
    {
        var frontendUrl = configuration["Email:FrontendUrl"]?.TrimEnd('/');
        if (string.IsNullOrWhiteSpace(frontendUrl))
        {
            logger.LogError("Email:FrontendUrl is not configured; authentication email was not sent.");
            link = string.Empty;
            return false;
        }

        link = $"{frontendUrl}/{route}?email={WebUtility.UrlEncode(email)}&token={WebUtility.UrlEncode(token)}";
        return true;
    }

    private async Task<bool> SendAsync(
        string to,
        string subject,
        string body,
        CancellationToken cancellationToken)
    {
        var host = configuration["Email:SmtpHost"];
        var fromEmail = configuration["Email:FromEmail"];
        var port = configuration.GetValue<int?>("Email:SmtpPort");
        if (string.IsNullOrWhiteSpace(host) ||
            string.IsNullOrWhiteSpace(fromEmail) ||
            port is null or < 1 or > 65535)
        {
            logger.LogError("SMTP settings are incomplete; an email was not sent.");
            return false;
        }

        var username = configuration["Email:Username"];
        var password = configuration["Email:Password"];
        if (string.IsNullOrWhiteSpace(username) != string.IsNullOrWhiteSpace(password))
        {
            logger.LogError("SMTP username and password must either both be set or both be empty.");
            return false;
        }

        try
        {
            using var message = new MailMessage
            {
                From = new MailAddress(fromEmail, configuration["Email:FromName"] ?? "BharatRent"),
                Subject = subject,
                Body = body
            };
            message.To.Add(new MailAddress(to));

            using var client = new SmtpClient(host, port.Value)
            {
                EnableSsl = configuration.GetValue("Email:EnableSsl", true),
                DeliveryMethod = SmtpDeliveryMethod.Network,
                Timeout = 20000
            };
            if (!string.IsNullOrWhiteSpace(username))
            {
                client.Credentials = new NetworkCredential(username, password);
            }

            await client.SendMailAsync(message, cancellationToken);
            return true;
        }
        catch (SmtpException exception)
        {
            logger.LogError(exception, "SMTP could not deliver an email.");
            return false;
        }
        catch (IOException exception)
        {
            logger.LogError(exception, "Network I/O failed while sending an email.");
            return false;
        }
        catch (SocketException exception)
        {
            logger.LogError(exception, "SMTP host could not be reached.");
            return false;
        }
        catch (AuthenticationException exception)
        {
            logger.LogError(exception, "SMTP TLS authentication failed.");
            return false;
        }
        catch (FormatException exception)
        {
            logger.LogError(exception, "Email configuration or recipient address is invalid.");
            return false;
        }
    }
}
