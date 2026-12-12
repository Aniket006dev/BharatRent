using System.Net;
using System.Net.Mail;
using System.Text;
using Google;
using Google.Apis.Auth.OAuth2;
using Google.Apis.Auth.OAuth2.Flows;
using Google.Apis.Auth.OAuth2.Responses;
using Google.Apis.Gmail.v1;
using Google.Apis.Services;
using Google.Apis.Gmail.v1.Data;

namespace BharatRent.Services;

public sealed class EmailService(
    IConfiguration configuration,
    ILogger<EmailService> logger)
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

    private bool TryBuildLink(
        string route,
        string email,
        string token,
        out string link)
    {
        var frontendUrl = configuration["Email:FrontendUrl"]?.TrimEnd('/');

        if (string.IsNullOrWhiteSpace(frontendUrl))
        {
            logger.LogError(
                "Email:FrontendUrl is not configured; authentication email was not sent.");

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
        var clientId = configuration["Google:ClientId"];
        var clientSecret = configuration["Google:ClientSecret"];
        var refreshToken = configuration["Google:RefreshToken"];
        var senderEmail = configuration["Google:SenderEmail"];

        if (string.IsNullOrWhiteSpace(clientId) ||
            string.IsNullOrWhiteSpace(clientSecret) ||
            string.IsNullOrWhiteSpace(refreshToken) ||
            string.IsNullOrWhiteSpace(senderEmail))
        {
            logger.LogError(
                "Google Gmail API configuration is incomplete; email was not sent.");

            return false;
        }

        try
        {
            var sender = new MailAddress(senderEmail);
            var recipient = new MailAddress(to);

            var flow = new GoogleAuthorizationCodeFlow(
                new GoogleAuthorizationCodeFlow.Initializer
                {
                    ClientSecrets = new ClientSecrets
                    {
                        ClientId = clientId,
                        ClientSecret = clientSecret
                    },
                    Scopes = [GmailService.Scope.GmailSend]
                });

            var credential = new UserCredential(
                flow,
                sender.Address,
                new TokenResponse
                {
                    RefreshToken = refreshToken
                });

            // Obtain a fresh access token using the stored refresh token.
            var refreshed = await credential.RefreshTokenAsync(
                cancellationToken);

            if (!refreshed)
            {
                logger.LogError(
                    "Google could not refresh the Gmail API access token.");

                return false;
            }

            using var gmailService = new GmailService(
                new BaseClientService.Initializer
                {
                    HttpClientInitializer = credential,
                    ApplicationName = "BharatRent"
                });

            var encodedSubject = Convert.ToBase64String(
                Encoding.UTF8.GetBytes(subject));

            var encodedBody = Convert.ToBase64String(
                Encoding.UTF8.GetBytes(body));

            var fromName = (configuration["Email:FromName"] ?? "BharatRent")
                .Replace("\r", string.Empty)
                .Replace("\n", string.Empty)
                .Replace("\"", "'");

            var mimeMessage =
                $"From: \"{fromName}\" <{sender.Address}>\r\n" +
                $"To: {recipient.Address}\r\n" +
                $"Subject: =?UTF-8?B?{encodedSubject}?=\r\n" +
                "MIME-Version: 1.0\r\n" +
                "Content-Type: text/plain; charset=UTF-8\r\n" +
                "Content-Transfer-Encoding: base64\r\n\r\n" +
                encodedBody;

            var gmailMessage = new Message
            {
                Raw = Base64UrlEncode(
                    Encoding.UTF8.GetBytes(mimeMessage))
            };

            await gmailService.Users.Messages.Send(
                    gmailMessage,
                    "me")
                .ExecuteAsync(cancellationToken);

            logger.LogInformation(
                "Email successfully submitted to Gmail for {Recipient}.",
                recipient.Address);

            return true;
        }
        catch (GoogleApiException exception)
        {
            logger.LogError(
                exception,
                "Gmail API rejected the email request.");

            return false;
        }
        catch (TokenResponseException exception)
        {
            logger.LogError(
                exception,
                "Google rejected or could not refresh the Gmail OAuth refresh token.");

            return false;
        }
        catch (HttpRequestException exception)
        {
            logger.LogError(
                exception,
                "Network error while communicating with Gmail API.");

            return false;
        }
        catch (FormatException exception)
        {
            logger.LogError(
                exception,
                "Invalid email address or email configuration.");

            return false;
        }
    }

    private static string Base64UrlEncode(byte[] input)
    {
        return Convert.ToBase64String(input)
            .Replace('+', '-')
            .Replace('/', '_')
            .TrimEnd('=');
    }
}