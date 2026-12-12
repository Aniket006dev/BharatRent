import { DatePipe } from '@angular/common';
import { Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { ConfirmedTenantDetails } from '../../core/models';
import { PropertyService } from '../../core/property.service';
import { getErrorMessage } from '../../shared/error-message';

@Component({
  selector: 'app-confirmed-tenant',
  imports: [DatePipe, RouterLink],
  template: `
    <section class="tenant-details-page">
      <a class="back-link" routerLink="/dashboard">← Back to dashboard</a>
      <p class="eyebrow">PRIVATE BOOKING DETAILS</p>
      <h1>Confirmed tenant</h1>
      @if (error()) {
        <p class="notice notice-error" role="alert">{{ error() }}</p>
      } @else if (loading()) {
        <p class="empty-state" role="status">Loading confirmed tenant details…</p>
      } @else if (details(); as tenant) {
        <div class="tenant-details-layout">
          <article class="dashboard-panel tenant-contact-panel">
            <div class="tenant-profile">
              @if (tenant.tenantProfileImageUrl) {
                <img [src]="tenant.tenantProfileImageUrl" [alt]="tenant.tenantName">
              } @else {
                <span aria-hidden="true">{{ tenant.tenantName.charAt(0) }}</span>
              }
              <div>
                <p class="eyebrow">CONFIRMED TENANT</p>
                <h2>{{ tenant.tenantName }}</h2>
              </div>
            </div>
            <h3>Contact details</h3>
            @if (tenant.tenantEmail) {
              <p><span>Email</span><a [href]="'mailto:' + tenant.tenantEmail">{{ tenant.tenantEmail }}</a>
                @if (tenant.tenantEmailVerified) { <small>Verified</small> }
              </p>
            } @else {
              <p class="contact-private">Email not shared by the tenant.</p>
            }
            @if (tenant.tenantPhoneNumber) {
              <p><span>Phone</span><a [href]="'tel:' + tenant.tenantPhoneNumber">{{ tenant.tenantPhoneNumber }}</a></p>
            } @else {
              <p class="contact-private">Phone number not shared by the tenant.</p>
            }
          </article>
          <article class="dashboard-panel tenant-stay-panel">
            <p class="eyebrow">CONFIRMED STAY</p>
            <h2>{{ tenant.propertyTitle }}</h2>
            <p><span>Move-in</span><strong>{{ formatDateOnly(tenant.checkInDate) }}</strong></p>
            <p><span>Move-out</span><strong>{{ formatDateOnly(tenant.checkOutDate) }}</strong></p>
            @if (tenant.confirmedAt) {
              <p><span>Confirmed</span><strong>{{ tenant.confirmedAt | date:'dd/MM/yyyy' }}</strong></p>
            }
            <span class="status-pill">{{ tenant.status }}</span>
            <a class="text-button" [routerLink]="['/properties', tenant.propertyId]">View property ↗</a>
          </article>
        </div>
      }
    </section>
  `
})
export class ConfirmedTenantComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly propertyService = inject(PropertyService);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly details = signal<ConfirmedTenantDetails | null>(null);
  protected readonly loading = signal(true);
  protected readonly error = signal('');
  protected readonly formatDateOnly = formatDateOnly;

  ngOnInit(): void {
    const bookingId = this.route.snapshot.paramMap.get('id');
    if (!bookingId) {
      this.error.set('Confirmed booking details could not be found.');
      this.loading.set(false);
      return;
    }

    this.propertyService.getConfirmedTenantDetails(bookingId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (details) => {
          this.details.set(details);
          this.loading.set(false);
        },
        error: (error: unknown) => {
          this.error.set(getErrorMessage(error));
          this.loading.set(false);
        }
      });
  }
}

function formatDateOnly(value: string): string {
  const [year, month, day] = value.slice(0, 10).split('-');
  return year && month && day ? `${day}/${month}/${year}` : value;
}
