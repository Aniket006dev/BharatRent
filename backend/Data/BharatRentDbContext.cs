using BharatRent.Models.Entities;
using Microsoft.EntityFrameworkCore;

namespace BharatRent.Data;

public sealed class BharatRentDbContext(DbContextOptions<BharatRentDbContext> options)
    : DbContext(options)
{
    public DbSet<User> Users => Set<User>();
    public DbSet<Property> Properties => Set<Property>();
    public DbSet<Booking> Bookings => Set<Booking>();
    public DbSet<TenantSearchPreference> TenantSearchPreferences => Set<TenantSearchPreference>();
    public DbSet<PriorityRequest> PriorityRequests => Set<PriorityRequest>();
    public DbSet<BookingDocument> BookingDocuments => Set<BookingDocument>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        modelBuilder.Entity<User>(entity =>
        {
            entity.HasKey(user => user.Id);
            entity.Property(user => user.Email).HasMaxLength(254).IsRequired();
            entity.Property(user => user.RolesCsv).HasMaxLength(32).IsRequired();
            entity.Property(user => user.EmailVerificationTokenHash).HasMaxLength(64);
            entity.Property(user => user.PasswordResetTokenHash).HasMaxLength(64);
            entity.Property(user => user.ProfileImageUrl).HasMaxLength(1000);
            entity.Property(user => user.ProfileImagePublicId).HasMaxLength(255);
            entity.HasIndex(user => user.Email).IsUnique();
        });

        modelBuilder.Entity<Property>(entity =>
        {
            entity.HasKey(property => property.Id);
            entity.Property(property => property.City).HasMaxLength(100).IsRequired();
            entity.Property(property => property.PropertyType).HasMaxLength(50).IsRequired();
            entity.Property(property => property.Status).HasMaxLength(20).IsRequired();
            entity.Property(property => property.Description).HasColumnType("text");
            entity.Property(property => property.AmenitiesCsv).HasColumnType("text");
            entity.Property(property => property.ImagePublicId).HasMaxLength(255);
            entity.Property(property => property.ViewCount).HasDefaultValue(0);
            entity.Property(property => property.LastViewAlertCount).HasDefaultValue(0);
            entity.HasIndex(property => new { property.City, property.Status });
            entity.HasIndex(property => property.LandlordId);
            entity.HasOne<User>()
                .WithMany()
                .HasForeignKey(property => property.LandlordId)
                .OnDelete(DeleteBehavior.Restrict);
        });

        modelBuilder.Entity<Booking>(entity =>
        {
            entity.HasKey(booking => booking.Id);
            entity.Property(booking => booking.Status).HasMaxLength(20).IsRequired();
            entity.Property(booking => booking.RentalDurationMonths);
            entity.Property(booking => booking.ConfirmedAtUtc);
            entity.HasIndex(booking => new
            {
                booking.PropertyId,
                booking.Status,
                booking.CheckInUtc,
                booking.CheckOutUtc
            });
            entity.HasOne<Property>()
                .WithMany()
                .HasForeignKey(booking => booking.PropertyId)
                .OnDelete(DeleteBehavior.Restrict);
            entity.HasOne<User>()
                .WithMany()
                .HasForeignKey(booking => booking.TenantId)
                .OnDelete(DeleteBehavior.Restrict);
        });

        modelBuilder.Entity<TenantSearchPreference>(entity =>
        {
            entity.HasKey(preference => preference.UserId);
            entity.Property(preference => preference.City).HasMaxLength(100).IsRequired();
            entity.Property(preference => preference.PropertyType).HasMaxLength(50);
            entity.Property(preference => preference.Needs).HasColumnType("text");
            entity.Property(preference => preference.MaxMonthlyRent).HasPrecision(12, 2);
        });

        modelBuilder.Entity<PriorityRequest>(entity =>
        {
            entity.HasKey(request => request.Id);
            entity.Property(request => request.Status).HasMaxLength(20).IsRequired();
            entity.HasIndex(request => new { request.PropertyId, request.TenantId }).IsUnique();
            entity.HasIndex(request => new { request.PropertyId, request.Status, request.ExpiresAtUtc });
        });

        modelBuilder.Entity<BookingDocument>(entity =>
        {
            entity.HasKey(document => document.Id);
            entity.Property(document => document.FileName).HasMaxLength(255).IsRequired();
            entity.Property(document => document.PublicId).HasMaxLength(255).IsRequired();
            entity.Property(document => document.ResourceType).HasMaxLength(16).IsRequired();
            entity.Property(document => document.Format).HasMaxLength(16).IsRequired();
            entity.HasIndex(document => document.BookingId);
        });
    }
}
