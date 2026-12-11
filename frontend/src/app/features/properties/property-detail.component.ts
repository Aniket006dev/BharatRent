import { DecimalPipe } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Property } from '../../core/models';
import { AuthService } from '../../core/auth.service';
import { PropertyService } from '../../core/property.service';
import { getErrorMessage } from '../../shared/error-message';

@Component({
  selector: 'app-property-detail',
  imports: [DecimalPipe, ReactiveFormsModule, RouterLink],
  template: `
    <section class="detail-page">
      <a class="back-link" routerLink="/explore">← Back to explore</a>
      @if (error()) { <p class="notice notice-error" role="alert">{{ error() }}</p> }
      @if (property(); as place) {
        <div class="detail-hero">
          @if (place.imageUrl) { <img [src]="place.imageUrl" [alt]="place.title"> }
          @else { <div class="property-art detail-art"><span>⌂</span></div> }
          <span class="photo-tag">{{ place.propertyType }}</span>
        </div>
        <div class="detail-layout">
          <article class="detail-copy">
            <p class="eyebrow">{{ place.city }}, {{ place.state }} · {{ place.pinCode }}</p>
            <h1>{{ place.title }}</h1>
            <p class="detail-address">{{ place.address }}</p>
            <p class="subtle-empty">
              {{ place.viewCount }} listing views · {{ place.activeSearchCount }} active tenant searches match this area and budget
            </p>
            @if (place.isTrending) { <span class="status-pill">Trending</span> }
            @if (place.activePriorityRequestCount > 0) {
              <p class="booking-hint">{{ place.activePriorityRequestCount }} active priority request(s); the listing is not reserved.</p>
            }
            <div class="detail-stats">
              @if (place.monthlyRent > 0) {
                <span><strong>₹{{ place.monthlyRent | number }}</strong> / month</span>
              }
              @if (place.dailyRent) { <span><strong>₹{{ place.dailyRent | number }}</strong> / night</span> }
              <span><strong>{{ place.maxOccupancy }}</strong> guests</span>
            </div>
            <h2>About this place</h2><p class="description">{{ place.description }}</p>
            @if (place.amenities.length) { <h2>What this place offers</h2><div class="amenities">
              @for (amenity of place.amenities; track amenity) { <span>{{ amenity }}</span> }
            </div> }
          </article>
          <aside class="booking-card">
            <p class="eyebrow">Make it yours</p>
            <h2>Request a stay</h2>
            <form [formGroup]="bookingForm" (ngSubmit)="book()">
              <label>Check in<input type="date" formControlName="checkInDate"></label>
              <label>Rental duration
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
                Share my email, phone number, and profile photo with the landlord for this booking request
              </label>
              <button class="button button-primary" [disabled]="bookingForm.invalid || bookingLoading()" type="submit">
                {{ bookingLoading() ? 'Sending request…' : 'Request to book' }} <span>↗</span>
              </button>
            </form>
            @if (message()) { <p class="notice notice-success" role="status">{{ message() }}</p> }
            @if (auth.user()?.roles?.includes('Tenant')) {
              <div class="priority-request">
                <p class="eyebrow">PRIORITY INTEREST</p>
                <p class="booking-hint">Join the seven-day waitlist. This does not lock or reserve the listing, and no payment is taken.</p>
                <label class="role-option">
                  <input type="checkbox" [checked]="priorityShareContact()"
                    (change)="setPriorityContactSharing($event)">
                  Share my email, phone number, and profile photo with the landlord for this request
                </label>
                <button class="button button-small" type="button" [disabled]="priorityRequestLoading()"
                  (click)="requestPriority()">
                  {{ priorityRequestLoading() ? 'Joining…' : 'Join priority waitlist' }}
                </button>
                @if (priorityMessage()) { <p class="notice notice-success" role="status">{{ priorityMessage() }}</p> }
                @if (priorityError()) { <p class="notice notice-error" role="alert">{{ priorityError() }}</p> }
              </div>
            }
            @if (!auth.user()) { <p class="booking-hint">You’ll need an account to request a stay. <a routerLink="/login">Log in</a>.</p> }
            <p class="booking-hint">No payment is taken when you send a booking request.</p>
          </aside>
        </div>
      } @else if (!error()) { <p class="empty-state">Loading place details…</p> }
    </section>
  `
})
export class PropertyDetailComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly service = inject(PropertyService);
  private readonly formBuilder = inject(FormBuilder);
  protected readonly auth = inject(AuthService);
  protected readonly property = signal<Property | null>(null);
  protected readonly error = signal('');
  protected readonly message = signal('');
  protected readonly priorityMessage = signal('');
  protected readonly priorityError = signal('');
  protected readonly priorityShareContact = signal(false);
  protected readonly bookingLoading = signal(false);
  protected readonly priorityRequestLoading = signal(false);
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
    this.service.get(id).subscribe({
      next: (place) => this.property.set(place),
      error: (error: unknown) => this.error.set(getErrorMessage(error))
    });
  }

  protected book(): void {
    const place = this.property();
    const user = this.auth.user();
    if (!place || !user) {
      this.error.set('Please log in as a tenant to request a stay.');
      return;
    }
    if (!user.roles.includes('Tenant')) {
      this.error.set('Only tenant accounts can request a stay.');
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
        this.error.set(getErrorMessage(error));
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
        this.priorityError.set(getErrorMessage(error));
      }
    });
  }

  protected setPriorityContactSharing(event: Event): void {
    this.priorityShareContact.set((event.target as HTMLInputElement).checked);
  }
}
