using Microsoft.Extensions.DependencyInjection;

namespace BharatRent.Services;

public sealed class PriorityRequestReminderService(
    IServiceScopeFactory scopeFactory,
    ILogger<PriorityRequestReminderService> logger) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        using var timer = new PeriodicTimer(TimeSpan.FromHours(1));
        do
        {
            await using var scope = scopeFactory.CreateAsyncScope();
            var service = scope.ServiceProvider.GetRequiredService<PriorityRequestService>();
            await service.SendDueRemindersAsync(stoppingToken);
            logger.LogInformation("Priority request reminders checked.");
        }
        while (await timer.WaitForNextTickAsync(stoppingToken));
    }
}
