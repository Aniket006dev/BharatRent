import { DecimalPipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { forkJoin } from 'rxjs';
import { Booking, ListingInsights, Property, PropertyUnavailableRange } from '../../core/models';
import { AuthService } from '../../core/auth.service';
import { PropertyService } from '../../core/property.service';
import { getErrorMessage } from '../../shared/error-message';

@Component({
  selector: 'app-property-detail',
  imports: [DecimalPipe, ReactiveFormsModule, RouterLink],
  template: `
    <section class="detail-page">
      <a class="back-link" routerLink="/">← Back to homes</a>
      @if (error()) { <p class="notice notice-error" role="alert">{{ error() }}</p> }
      @if (property(); as place) {
        <div class="detail-gallery">
          @if (place.imageUrl) {
            <button class="detail-gallery-main" type="button" (click)="galleryOpen.set(true)"
              [attr.aria-label]="'View larger image of ' + place.title">
              <img [src]="place.imageUrl" [alt]="place.title">
              <span class="gallery-expand" aria-hidden="true">⤢</span>
            </button>
            <button class="gallery-thumbnail" type="button" (click)="galleryOpen.set(true)"
              aria-label="Open listing photo">
              <img [src]="place.imageUrl" [alt]="place.title + ' thumbnail'">
            </button>
          } @else {
            <div class="detail-gallery-main detail-art"><span>⌂</span></div>
          }
          <div class="detail-gallery-caption">
            <span class="photo-tag">{{ place.propertyType }}</span>
            <span class="status-pill" [class.status-occupied]="place.status === 'Occupied'"
              [class.status-muted]="place.status !== 'Available' && place.status !== 'Occupied'">
              {{ place.status }}
            </span>
          </div>
        </div>
        <div class="detail-layout">
          <article class="detail-copy">
            <p class="eyebrow">{{ place.city }}, {{ place.state }} · {{ place.pinCode }}</p>
            <h1>{{ place.title }}</h1>
            <p class="detail-address">{{ place.address }}</p>
            <div class="detail-owner">
              @if (place.landlordProfileImageUrl) {
                <img [src]="place.landlordProfileImageUrl" [alt]="place.landlordName">
              } @else {
                <span aria-hidden="true">{{ place.landlordName.charAt(0) }}</span>
              }
              <div><small>Hosted by</small><strong>{{ place.landlordName }}</strong></div>
              @if (place.isTrending) { <span class="detail-trending">Popular</span> }
            </div>
            <div class="detail-stats">
              @if (place.monthlyRent > 0) {
                <div><small>Monthly rent</small><strong>₹{{ place.monthlyRent | number }}</strong></div>
              }
              @if (place.dailyRent) {
                <div><small>Per night</small><strong>₹{{ place.dailyRent | number }}</strong></div>
              }
              <div><small>Security deposit</small><strong>₹{{ place.securityDeposit | number }}</strong></div>
              <div><small>Maximum guests</small><strong>{{ place.maxOccupancy }}</strong></div>
              <div><small>Available from</small><strong>{{ formatDateOnly(place.availableFrom) }}</strong></div>
            </div>
            <section class="detail-description">
              <p class="eyebrow">THE PLACE</p>
              <h2>About this home</h2><p class="description">{{ place.description }}</p>
            </section>
            @if (place.amenities?.length) {
              <section class="detail-amenities">
                <p class="eyebrow">THOUGHTFUL DETAILS</p>
                <h2>What this place offers</h2>
                <div class="amenities">
                  @for (amenity of place.amenities ?? []; track amenity) { <span>{{ amenity }}</span> }
                </div>
              </section>
            }
            @if (place.status === 'Occupied') {
              <p class="notice notice-occupied" role="status">This home is currently occupied and cannot be requested for overlapping dates.</p>
            }
          </article>

          @if (isOwner()) {
            <aside class="booking-card landlord-management-panel">
              <p class="eyebrow">YOUR LISTING</p>
              <h2>Performance & activity</h2>
              @if (ownerLoading()) {
                <p class="booking-hint" role="status">Loading listing activity…</p>
              } @else if (insights(); as data) {
                <div class="owner-listing-stats">
                  <div><strong>{{ data.viewCount }}</strong><span>Views</span></div>
                  <div><strong>{{ data.pendingBookingCount }}</strong><span>Pending requests</span></div>
                  <div><strong>{{ data.activePriorityRequestCount }}</strong><span>Priority requests</span></div>
                  <div><strong>{{ confirmedBookingCount() }}</strong><span>Confirmed stays</span></div>
                </div>
                <p class="booking-hint">{{ data.suggestion }}</p>
                @if (data.priorityRequests.length) {
                  <h3>Priority interest</h3>
                  @for (request of data.priorityRequests; track request.requestedAt) {
                    <article class="priority-summary">
                      <strong>{{ request.tenantName }}</strong>
                      <span>Expires {{ formatDateOnly(request.expiresAt) }}</span>
                    </article>
                  }
                }
              }
              @if (ownerError()) { <p class="notice notice-error" role="alert">{{ ownerError() }}</p> }
              <h3>Booking activity</h3>
              @if (propertyBookings().length) {
                @for (booking of propertyBookings(); track booking.id) {
                  <article class="detail-booking-row">
                    <div>
                      <strong>{{ booking.tenantName }}</strong>
                      <p>{{ booking.checkInDate }} — {{ booking.checkOutDate }}</p>
                    </div>
                    <span class="status-pill" [class.status-pending]="booking.status === 'Pending'"
                      [class.status-muted]="booking.status !== 'Pending' && booking.status !== 'Confirmed'">
                      {{ booking.status }}
                    </span>
                    @if (booking.status === 'Pending') {
                      <div class="request-actions">
                        <button class="button button-small" type="button" [disabled]="changingBooking()"
                          (click)="respond(booking.id, 'accept')">Accept</button>
                        <button class="text-button" type="button" [disabled]="changingBooking()"
                          (click)="respond(booking.id, 'reject')">Decline</button>
                      </div>
                    }
                    @if (booking.status === 'Confirmed') {
                      <a class="text-button" [routerLink]="['/bookings', booking.id, 'tenant']">
                        Confirmed tenant details ↗
                      </a>
                    }
                  </article>
                }
              } @else {
                <p class="booking-hint">No booking requests yet.</p>
              }
              <a class="text-button" routerLink="/dashboard">Open landlord dashboard ↗</a>
            </aside>
          } @else if (isTenant()) {
            <aside class="booking-card tenant-booking-card">
              <p class="eyebrow">MAKE IT YOURS</p>
              <h2>Request a stay</h2>
              @if (place.status === 'Occupied') {
                <p class="booking-hint">This home is occupied right now. Booking requests are unavailable.</p>
              } @else {
                <div class="booking-price">
                  @if (place.monthlyRent > 0) {
                    <strong>₹{{ place.monthlyRent | number }}</strong><span> / month</span>
                  } @else {
                    <strong>₹{{ place.dailyRent | number }}</strong><span> / night</span>
                  }
                  <small>Security deposit ₹{{ place.securityDeposit | number }}</small>
                </div>
                <form [formGroup]="bookingForm" (ngSubmit)="book(place)" class="detail-booking-form">
                  <label>Move-in date<input type="date" [min]="minimumCheckInFor(place)" formControlName="checkInDate"></label>
                  @if (bookingForm.controls.checkInDate.value && !isSelectedRangeAvailable()) {
                    <p class="field-error" role="alert">Those dates overlap an existing booking. Choose another move-in date.</p>
                  }
                  @if (availabilityError()) { <p class="field-error" role="alert">{{ availabilityError() }}</p> }
                  @if (!availabilityError() && unavailableRanges().length) {
                    <div class="date-conflicts" aria-label="Dates with existing bookings">
                      <strong>Unavailable dates</strong>
                      @for (range of unavailableRanges(); track range.checkInDate + range.checkOutDate) {
                        <span>{{ formatDateOnly(range.checkInDate) }} – {{ formatDateOnly(range.checkOutDate) }}</span>
                      }
                    </div>
                  }
                  <label>Stay duration
                    <select formControlName="rentalDurationMonths">
                      <option [ngValue]="1">1 month</option>
                      <option [ngValue]="3">3 months</option>
                      <option [ngValue]="6">6 months</option>
                      <option [ngValue]="12">1 year</option>
                      <option [ngValue]="24">2 years</option>
                      <option [ngValue]="36">3 years</option>
                      <option [ngValue]="60">5 years</option>
                    </select>
                  </label>
                  <label class="role-option">
                    <input type="checkbox" formControlName="shareContactWithLandlord">
                    I consent to share my contact details with the landlord if my request is confirmed.
                  </label>
                  <button class="button button-primary"
                    [disabled]="bookingForm.invalid || bookingLoading() || !isSelectedRangeAvailable()" type="submit">
                    {{ bookingLoading() ? 'Sending request…' : 'Request to book' }} <span>↗</span>
                  </button>
                </form>
                @if (message()) { <p class="notice notice-success" role="status">{{ message() }}</p> }
                <div class="priority-request">
                  <p class="eyebrow">PRIORITY INTEREST</p>
                  <p class="booking-hint">Join the seven-day waitlist. This does not reserve the listing.</p>
                  <label class="role-option">
                    <input type="checkbox" [checked]="priorityShareContact()" (change)="setPriorityContactSharing($event)">
                    Share my contact details if a stay is confirmed.
                  </label>
                  <button class="button button-small" type="button" [disabled]="priorityRequestLoading()"
                    (click)="requestPriority()">
                    {{ priorityRequestLoading() ? 'Joining…' : 'Join priority waitlist' }}
                  </button>
                  @if (priorityMessage()) { <p class="notice notice-success" role="status">{{ priorityMessage() }}</p> }
                  @if (priorityError()) { <p class="notice notice-error" role="alert">{{ priorityError() }}</p> }
                </div>
              }
            </aside>
          } @else {
            <aside class="booking-card guest-booking-card">
              <p class="eyebrow">RENT THIS PLACE</p>
              <h2>Find a home that fits</h2>
              <p class="booking-hint">Sign in with a tenant account to request this stay.</p>
              <a class="button button-primary" routerLink="/login"
                [queryParams]="{ returnUrl: '/properties/' + place.id }">
                Log in to request this stay <span>↗</span>
              </a>
            </aside>
          }
        </div>
        @if (galleryOpen() && place.imageUrl) {
          <div class="gallery-lightbox" role="dialog" aria-modal="true" aria-label="Property photo">
            <button class="gallery-close" type="button" (click)="galleryOpen.set(false)" aria-label="Close photo">×</button>
            <img [src]="place.imageUrl" [alt]="place.title">
            <p>{{ place.title }} · {{ place.city }}, {{ place.state }}</p>
          </div>
        }
      } @else if (!error()) { <p class="empty-state">Loading place details…</p> }
    </section>
  `
})
export class PropertyDetailComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly service = inject(PropertyService);
  private readonly formBuilder = inject(FormBuilder);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly auth = inject(AuthService);
  protected readonly property = signal<Property | null>(null);
  protected readonly error = signal('');
  protected readonly ownerError = signal('');
  protected readonly availabilityError = signal('');
  protected readonly unavailableRanges = signal<PropertyUnavailableRange[]>([]);
  protected readonly message = signal('');
  protected readonly priorityMessage = signal('');
  protected readonly priorityError = signal('');
  protected readonly priorityShareContact = signal(false);
  protected readonly bookingLoading = signal(false);
  protected readonly priorityRequestLoading = signal(false);
  protected readonly galleryOpen = signal(false);
  protected readonly ownerLoading = signal(false);
  protected readonly ownerBookings = signal<Booking[]>([]);
  protected readonly insights = signal<ListingInsights | null>(null);
  protected readonly changingBooking = signal(false);
  protected readonly minimumCheckIn = getIndianDateString();
  protected readonly isOwner = computed(() => {
    const property = this.property();
    const user = this.auth.user();
    return Boolean(property && user?.roles.includes('Landlord') && property.landlordId === user.id);
  });
  protected readonly isTenant = computed(() => this.auth.user()?.roles.includes('Tenant') ?? false);
  protected readonly propertyBookings = computed(() =>
    this.ownerBookings().filter((booking) => booking.propertyId === this.property()?.id)
  );
  protected readonly confirmedBookingCount = computed(() =>
    this.propertyBookings().filter((booking) => booking.status === 'Confirmed').length
  );
  protected readonly minimumCheckInFor = (property: Property) =>
    property.availableFrom > this.minimumCheckIn ? property.availableFrom : this.minimumCheckIn;
  protected readonly formatDateOnly = formatDateOnly;
  protected readonly isSelectedRangeAvailable = () => {
    const checkIn = this.bookingForm.controls.checkInDate.value;
    if (!checkIn) {
      return true;
    }

    const checkOut = addMonthsToDateOnly(
      checkIn,
      Number(this.bookingForm.controls.rentalDurationMonths.value)
    );
    return this.unavailableRanges().every((range) =>
      checkIn >= range.checkOutDate || checkOut <= range.checkInDate
    );
  };
  protected readonly bookingForm = this.formBuilder.nonNullable.group({
    checkInDate: ['', Validators.required],
    rentalDurationMonths: [12, Validators.required],
    shareContactWithLandlord: false
  });

  ngOnInit(): void {
    const id = this.route.snapshot.paramMap.get('id');
    if (!id) {
      this.error.set('This place could not be found.');
      return;
    }
    this.loadProperty(id);
  }

  protected book(place: Property): void {
    const user = this.auth.user();
    if (!user) {
      this.error.set('Please log in as a tenant to request a stay.');
      return;
    }
    if (!user.roles.includes('Tenant')) {
      this.error.set('Only tenant accounts can request a stay.');
      return;
    }
    if (place.status === 'Occupied') {
      this.error.set('This listing is currently occupied.');
      return;
    }
    if (!this.isSelectedRangeAvailable()) {
      this.error.set('Those dates overlap an existing confirmed stay.');
      return;
    }
    const { checkInDate, rentalDurationMonths, shareContactWithLandlord } =
      this.bookingForm.getRawValue();
    this.bookingLoading.set(true);
    this.error.set('');
    this.service.createBooking(
      place.id,
      checkInDate,
      rentalDurationMonths,
      shareContactWithLandlord
    ).subscribe({
      next: () => {
        this.message.set('Your request has been sent to the landlord.');
        this.bookingLoading.set(false);
      },
      error: (error: unknown) => {
        this.error.set(this.getRequestErrorMessage(error));
        this.bookingLoading.set(false);
      }
    });
  }

  protected requestPriority(): void {
    const place = this.property();
    if (!place) {
      return;
    }

    this.priorityRequestLoading.set(true);
    this.priorityMessage.set('');
    this.priorityError.set('');
    this.service.createPriorityRequest(
      place.id,
      this.priorityShareContact()
    ).subscribe({
      next: (request) => {
        this.priorityRequestLoading.set(false);
        const notificationStatus = request.isNewRequest
          ? request.emailSent ? [] : ['Email notification could not be sent']
          : [];
        this.priorityMessage.set(
          `${request.isNewRequest ? `You are #${request.position} on the priority waitlist.` : 'Your priority request is already active.'} ` +
          `It expires in seven days and does not reserve the listing.` +
          (notificationStatus.length ? ` ${notificationStatus.join('; ')}.` : '')
        );
        if (request.isNewRequest) {
          this.property.update((current) => current
            ? { ...current, activePriorityRequestCount: current.activePriorityRequestCount + 1 }
            : current);
        }
      },
      error: (error: unknown) => {
        this.priorityRequestLoading.set(false);
        this.priorityError.set(this.getRequestErrorMessage(error));
      }
    });
  }

  protected setPriorityContactSharing(event: Event): void {
    this.priorityShareContact.set((event.target as HTMLInputElement).checked);
  }

  protected respond(bookingId: string, action: 'accept' | 'reject'): void {
    const property = this.property();
    if (!property || !this.isOwner()) {
      return;
    }

    this.ownerError.set('');
    this.changingBooking.set(true);
    this.service.updateBookingStatus(bookingId, action).subscribe({
      next: () => {
        this.changingBooking.set(false);
        this.loadOwnerActivity(property.id);
        this.loadProperty(property.id);
      },
      error: (error: unknown) => {
        this.ownerError.set(getErrorMessage(error));
        this.changingBooking.set(false);
      }
    });
  }

  private loadProperty(id: string): void {
    this.service.get(id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (place) => {
        this.property.set(place);
        if (place.landlordId === this.auth.user()?.id &&
          this.auth.user()?.roles.includes('Landlord')) {
          this.loadOwnerActivity(place.id);
        }
        if (this.isTenant() && place.status !== 'Occupied') {
          this.loadAvailability(place.id);
        }
      },
      error: (error: unknown) => this.error.set(getErrorMessage(error))
    });
  }

  private loadOwnerActivity(propertyId: string): void {
    this.ownerLoading.set(true);
    this.ownerError.set('');
    forkJoin({
      insights: this.service.getListingInsights(propertyId),
      bookings: this.service.getBookings()
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (result) => {
        this.insights.set(result.insights);
        this.ownerBookings.set(result.bookings);
        this.ownerLoading.set(false);
      },
      error: (error: unknown) => {
        this.ownerError.set(getErrorMessage(error));
        this.ownerLoading.set(false);
      }
    });
  }

  private loadAvailability(propertyId: string): void {
    this.availabilityError.set('');
    this.service.getPropertyAvailability(propertyId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (availability) => {
          if (!Array.isArray(availability.unavailableRanges)) {
            this.availabilityError.set('Unavailable dates could not be loaded.');
            return;
          }
          this.unavailableRanges.set(availability.unavailableRanges);
        },
        error: (error: unknown) => this.availabilityError.set(getErrorMessage(error))
      });
  }

  private getRequestErrorMessage(error: unknown): string {
    if (error instanceof HttpErrorResponse && error.status === 401) {
      this.auth.logout();
      return 'Your session has expired. Log in again to continue your request.';
    }

    return getErrorMessage(error);
  }
}

function getIndianDateString(): string {
  const indiaDate = new Date(Date.now() + 330 * 60 * 1000);
  const year = indiaDate.getUTCFullYear();
  const month = String(indiaDate.getUTCMonth() + 1).padStart(2, '0');
  const day = String(indiaDate.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function formatDateOnly(value: string): string {
  const [year, month, day] = value.slice(0, 10).split('-');
  return year && month && day ? `${day}/${month}/${year}` : value;
}

function addMonthsToDateOnly(value: string, months: number): string {
  const [yearText, monthText, dayText] = value.split('-');
  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);
  const targetMonthIndex = month - 1 + months;
  const targetYear = year + Math.floor(targetMonthIndex / 12);
  const targetMonth = targetMonthIndex % 12;
  const lastDay = new Date(Date.UTC(targetYear, targetMonth + 1, 0)).getUTCDate();
  return `${targetYear}-${String(targetMonth + 1).padStart(2, '0')}-${String(Math.min(day, lastDay)).padStart(2, '0')}`;
}
