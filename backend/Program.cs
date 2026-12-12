using System.Text;
using BharatRent.Data;
using BharatRent.Middleware;
using BharatRent.Models.Entities;
using BharatRent.Services;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.Tokens;

var builder = WebApplication.CreateBuilder(args);
var mysqlConnectionString = builder.Configuration.GetConnectionString("DefaultConnection");
var jwtKey = builder.Configuration["Jwt:Key"];

if (string.IsNullOrWhiteSpace(mysqlConnectionString))
{
    throw new InvalidOperationException(
        "Configure ConnectionStrings:DefaultConnection with a MySQL connection string.");
}

if (string.IsNullOrWhiteSpace(jwtKey) || Encoding.UTF8.GetByteCount(jwtKey) < 32)
{
    throw new InvalidOperationException("Configure Jwt:Key with a secret of at least 32 bytes.");
}

builder.Services.AddControllers();
builder.Services.AddProblemDetails();
builder.Services.AddExceptionHandler<ApiExceptionHandler>();
builder.Services.AddCors(options => options.AddPolicy("Frontend", policy =>
{
    var origins = builder.Configuration.GetSection("AllowedOrigins").Get<string[]>()
        ?? ["http://localhost:4200"];
    policy.WithOrigins(origins).AllowAnyHeader().AllowAnyMethod();
}));

builder.Services.AddDbContext<BharatRentDbContext>(options =>
    options.UseMySql(mysqlConnectionString, ServerVersion.AutoDetect(mysqlConnectionString)));
builder.Services.AddScoped<IPasswordHasher<User>, PasswordHasher<User>>();
builder.Services.AddScoped<TokenService>();
builder.Services.AddScoped<EmailService>();
builder.Services.AddScoped<CloudinaryService>();
builder.Services.AddScoped<AuthService>();
builder.Services.AddScoped<PropertyService>();
builder.Services.AddScoped<BookingService>();
builder.Services.AddScoped<SearchPreferenceService>();
builder.Services.AddScoped<ProfileService>();
builder.Services.AddScoped<PriorityRequestService>();
builder.Services.AddScoped<BookingDocumentService>();
builder.Services.AddHostedService<PriorityRequestReminderService>();
builder.Services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
    .AddJwtBearer(options =>
    {
        options.TokenValidationParameters = new TokenValidationParameters
        {
            ValidateIssuer = true,
            ValidIssuer = builder.Configuration["Jwt:Issuer"],
            ValidateAudience = true,
            ValidAudience = builder.Configuration["Jwt:Audience"],
            ValidateLifetime = true,
            ValidateIssuerSigningKey = true,
            IssuerSigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(jwtKey)),
            RoleClaimType = System.Security.Claims.ClaimTypes.Role,
            ClockSkew = TimeSpan.FromSeconds(30)
        };
    });
builder.Services.AddAuthorization();

var app = builder.Build();

app.UseExceptionHandler();
app.UseStatusCodePages();
app.UseCors("Frontend");
var uploadsDirectory = Path.Combine(app.Environment.ContentRootPath, "wwwroot", "uploads");
if (Directory.Exists(uploadsDirectory))
{
    app.UseStaticFiles(new StaticFileOptions
    {
        FileProvider = new Microsoft.Extensions.FileProviders.PhysicalFileProvider(uploadsDirectory),
        RequestPath = "/api/uploads"
    });
}
app.UseAuthentication();
app.UseAuthorization();
app.MapControllers();

await using (var scope = app.Services.CreateAsyncScope())
{
    var database = scope.ServiceProvider.GetRequiredService<BharatRentDbContext>();
    await database.Database.EnsureCreatedAsync();
    await EnsureFeatureTablesAsync(database, app.Lifetime.ApplicationStopping);
    await EnsureSchemaColumnsAsync(database, app.Lifetime.ApplicationStopping);
}

app.Run();

static async Task EnsureSchemaColumnsAsync(
    BharatRentDbContext database,
    CancellationToken cancellationToken)
{
    var columns = new (string Table, string Column, string Type)[]
    {
        ("Users", "EmailVerified", "tinyint(1) NOT NULL DEFAULT 1"),
        ("Users", "EmailVerificationTokenHash", "varchar(64) NULL"),
        ("Users", "EmailVerificationExpiresUtc", "datetime(6) NULL"),
        ("Users", "PasswordResetTokenHash", "varchar(64) NULL"),
        ("Users", "PasswordResetExpiresUtc", "datetime(6) NULL"),
        ("Users", "ProfileImageUrl", "varchar(1000) NULL"),
        ("Users", "ProfileImagePublicId", "varchar(255) NULL"),
        ("Users", "ViewAlertsSubscribed", "tinyint(1) NOT NULL DEFAULT 0"),
        ("Properties", "ImagePublicId", "varchar(255) NULL"),
        ("Properties", "ViewCount", "int NOT NULL DEFAULT 0"),
        ("Properties", "LastViewAlertCount", "int NOT NULL DEFAULT 0"),
        ("Bookings", "RentalDurationMonths", "int NULL"),
        ("Bookings", "TenantContactConsentAtUtc", "datetime(6) NULL"),
        ("Bookings", "ConfirmedAtUtc", "datetime(6) NULL"),
        ("PriorityRequests", "TenantContactConsentAtUtc", "datetime(6) NULL")
    };
    var connection = database.Database.GetDbConnection();
    var closeConnection = connection.State != System.Data.ConnectionState.Open;
    if (closeConnection)
    {
        await connection.OpenAsync(cancellationToken);
    }

    try
    {
        foreach (var (table, column, columnType) in columns)
        {
            await using var command = connection.CreateCommand();
            command.CommandText = """
                SELECT COUNT(*)
                FROM information_schema.columns
                WHERE table_schema = DATABASE()
                  AND table_name = @table
                  AND column_name = @column
                """;
            var parameter = command.CreateParameter();
            parameter.ParameterName = "@table";
            parameter.Value = table;
            command.Parameters.Add(parameter);
            var columnParameter = command.CreateParameter();
            columnParameter.ParameterName = "@column";
            columnParameter.Value = column;
            command.Parameters.Add(columnParameter);
            var exists = Convert.ToInt32(await command.ExecuteScalarAsync(cancellationToken)) > 0;
            if (exists)
            {
                continue;
            }

            await using var alterCommand = connection.CreateCommand();
            alterCommand.CommandText = $"ALTER TABLE `{table}` ADD COLUMN `{column}` {columnType}";
            await alterCommand.ExecuteNonQueryAsync(cancellationToken);
        }
    }

    finally
    {
        if (closeConnection)
        {
            await connection.CloseAsync();
        }
    }
}

static async Task EnsureFeatureTablesAsync(
    BharatRentDbContext database,
    CancellationToken cancellationToken)
{
    var statements = new[]
    {
        """
        CREATE TABLE IF NOT EXISTS `TenantSearchPreferences` (
            `UserId` char(36) NOT NULL,
            `City` varchar(100) NOT NULL,
            `PropertyType` varchar(50) NULL,
            `MaxMonthlyRent` decimal(12,2) NULL,
            `Needs` text NOT NULL,
            `UpdatedAtUtc` datetime(6) NOT NULL,
            PRIMARY KEY (`UserId`),
            INDEX `IX_TenantSearchPreferences_City_UpdatedAtUtc` (`City`, `UpdatedAtUtc`)
        )
        """,
        """
        CREATE TABLE IF NOT EXISTS `PriorityRequests` (
            `Id` char(36) NOT NULL,
            `PropertyId` char(36) NOT NULL,
            `TenantId` char(36) NOT NULL,
            `Status` varchar(20) NOT NULL,
            `CreatedAtUtc` datetime(6) NOT NULL,
            `ExpiresAtUtc` datetime(6) NOT NULL,
            `ReminderSentAtUtc` datetime(6) NULL,
            `TenantContactConsentAtUtc` datetime(6) NULL,
            PRIMARY KEY (`Id`),
            UNIQUE KEY `IX_PriorityRequests_PropertyId_TenantId` (`PropertyId`, `TenantId`),
            INDEX `IX_PriorityRequests_PropertyId_Status_ExpiresAtUtc` (`PropertyId`, `Status`, `ExpiresAtUtc`)
        )
        """,
        """
        CREATE TABLE IF NOT EXISTS `BookingDocuments` (
            `Id` char(36) NOT NULL,
            `BookingId` char(36) NOT NULL,
            `UploadedByUserId` char(36) NOT NULL,
            `FileName` varchar(255) NOT NULL,
            `PublicId` varchar(255) NOT NULL,
            `ResourceType` varchar(16) NOT NULL,
            `Format` varchar(16) NOT NULL,
            `CreatedAtUtc` datetime(6) NOT NULL,
            PRIMARY KEY (`Id`),
            INDEX `IX_BookingDocuments_BookingId` (`BookingId`)
        )
        """
    };

    foreach (var statement in statements)
    {
        await database.Database.ExecuteSqlRawAsync(statement, cancellationToken);
    }
}
