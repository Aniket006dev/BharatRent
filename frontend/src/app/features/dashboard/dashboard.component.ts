import { DecimalPipe } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import {
  AbstractControl,
  FormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
  ValidatorFn,
  Validators
} from '@angular/forms';
import { RouterLink } from '@angular/router';
import { forkJoin, of } from 'rxjs';
import { AuthService } from '../../core/auth.service';
import { Booking, BookingDocument, Property } from '../../core/models';
import { PropertyService } from '../../core/property.service';
import { getErrorMessage } from '../../shared/error-message';

const requireAtLeastOneRent: ValidatorFn = (control: AbstractControl): ValidationErrors | null => {
  const monthlyRent = Number(control.get('monthlyRent')?.value ?? 0);
  const dailyRent = Number(control.get('dailyRent')?.value ?? 0);
  return monthlyRent > 0 || dailyRent > 0 ? null : { rentRequired: true };
};

@Component({
  selector: 'app-dashboard',
  imports: [DecimalPipe, ReactiveFormsModule, RouterLink],
  template: `
    <section class="dashboard-page">
      <div class="dashboard-heading">
        <div>
          <p class="eyebrow">YOUR BHARATRENT ACCOUNT</p>
          <h1>Welcome, {{ firstName() }}.</h1>
          <p>Manage your places and booking requests. Click your photo to change it.</p>
        </div>
        <label class="dashboard-avatar profile-photo-picker">
          @if (user()?.profileImageUrl) {
            <img [src]="user()?.profileImageUrl" [alt]="firstName() + ' profile photo'">
          } @else {
            {{ firstName().charAt(0) }}
          }
          <input type="file" accept="image/jpeg,image/png,image/webp"
            (change)="uploadProfilePhoto($event)" aria-label="Upload profile photo">
        </label>
      </div>
      @if (error()) { <p class="notice notice-error" role="alert">{{ error() }}</p> }
      @if (loading()) {
        <p class="empty-state" role="status">Loading your dashboard…</p>
      } @else {
        <section class="dashboard-panel profile-panel">
          <div class="panel-heading">
            <div><p class="eyebrow">YOUR PROFILE</p><h2>Personal details</h2></div>
            <strong class="profile-completion-value">{{ profileCompletion() }}% complete</strong>
          </div>
          <div class="profile-completion-track" role="progressbar"
            [attr.aria-valuenow]="profileCompletion()" aria-valuemin="0" aria-valuemax="100">
            <span [style.width.%]="profileCompletion()"></span>
          </div>
          <form [formGroup]="profileForm" (ngSubmit)="saveProfile()" class="property-form profile-form">
            <label>Full name
              <input formControlName="fullName" autocomplete="name" placeholder="Your full name">
              @if (profileForm.controls.fullName.invalid && profileForm.controls.fullName.touched) {
                <span class="field-error">Enter at least 2 characters.</span>
              }
            </label>
            <label>Email address
              <input [value]="user()?.email ?? ''" type="email" readonly>
              <span class="field-hint">{{ user()?.emailVerified ? 'Verified' : 'Not verified' }} · email cannot be changed here</span>
            </label>
            <label>Phone number
              <input formControlName="phoneNumber" autocomplete="tel" placeholder="+91 98765 43210">
              @if (profileForm.controls.phoneNumber.invalid && profileForm.controls.phoneNumber.touched) {
                <span class="field-error">Enter a valid phone number.</span>
              }
            </label>
            <button class="button button-primary" type="submit"
              [disabled]="profileSaving() || profileForm.invalid">
              {{ profileSaving() ? 'Saving…' : 'Save profile' }}
            </button>
            @if (profileForm.dirty && !profileSaving()) {
              <button class="text-button profile-cancel" type="button" (click)="cancelProfileEdit()">Cancel changes</button>
            }
          </form>
          @if (profileMessage()) { <p class="notice notice-success" role="status">{{ profileMessage() }}</p> }
        </section>

        <div class="dashboard-stats">
          @if (hasRole('Landlord')) {
            <article><span>Your listings</span><strong>{{ listings().length }}</strong></article>
            <article><span>Available</span><strong>{{ availableCount() }}</strong></article>
            <article><span>Occupied</span><strong>{{ occupiedCount() }}</strong></article>
            <article><span>Total views</span><strong>{{ totalViews() | number }}</strong></article>
            <article><span>Pending requests</span><strong>{{ pendingLandlordCount() }}</strong></article>
            <article><span>Priority requests</span><strong>{{ priorityRequestCount() }}</strong></article>
            <article><span>Confirmed stays</span><strong>{{ confirmedLandlordCount() }}</strong></article>
          }
          @if (hasRole('Tenant')) {
            <article><span>Your booking requests</span><strong>{{ tenantBookings().length }}</strong></article>
            <article><span>Upcoming stays</span><strong>{{ upcomingCount() }}</strong></article>
            <article><span>Confirmed bookings</span><strong>{{ confirmedTenantCount() }}</strong></article>
          }
        </div>

        @if (hasRole('Landlord')) {
          <div class="dashboard-columns">
            <section class="dashboard-panel">
              <div class="panel-heading"><div><p class="eyebrow">YOUR PLACES</p><h2>Property listings</h2></div></div>
              @if (listings().length) {
                <div class="listing-list">
                  @for (listing of listings(); track listing.id) {
                    <article class="listing-row">
                      @if (listing.imageUrl) {
                        <img class="listing-thumb" [src]="listing.imageUrl" [alt]="listing.title" loading="lazy">
                      } @else {
                        <span class="listing-icon">⌂</span>
                      }
                      <div><h3>{{ listing.title }}</h3><p>{{ listing.city }}, {{ listing.state }} · {{ listing.propertyType }}</p></div>
                      <span class="status-pill" [class.status-occupied]="listing.status === 'Occupied'"
                        [class.status-muted]="listing.status !== 'Available' && listing.status !== 'Occupied'">{{ listing.status }}</span>
                      <p class="listing-insight">
                        ₹{{ listing.monthlyRent | number }} / month · {{ listing.viewCount }} views ·
                        {{ listing.activeSearchCount }} matching searches ·
                        {{ listing.activePriorityRequestCount }} priority requests
                      </p>
                      @if (listing.pricingSuggestion) {
                        <p class="notice notice-error listing-insight">{{ listing.pricingSuggestion }}</p>
                      }
                      <div class="listing-actions">
                        <a class="text-button" [routerLink]="['/properties', listing.id]">View listing</a>
                        <button class="text-button" type="button" (click)="editListing(listing)">Edit</button>
                        @if (listing.status === 'Available') {
                          <button class="text-button" type="button" (click)="deleteListing(listing.id)">Remove</button>
                        }
                      </div>
                    </article>
                  }
                </div>
              } @else {
                <p class="subtle-empty">No listings yet. Add your first place to get started.</p>
              }
            </section>

            <section class="dashboard-panel request-panel">
              <div class="panel-heading"><div><p class="eyebrow">BOOKING ACTIVITY</p><h2>Recent requests</h2></div></div>
              @if (landlordBookings().length) {
                @for (booking of landlordBookings(); track booking.id) {
                  <article class="request-row">
                    <div>
                      <h3>{{ booking.propertyTitle }}</h3>
                      <p>
                        {{ booking.tenantName }} · {{ booking.checkInDate }} to {{ booking.checkOutDate }}
                        @if (booking.rentalDurationMonths) { · {{ booking.rentalDurationMonths }} months }
                      </p>
                      @if (booking.tenantProfileImageUrl) {
                        <img class="booking-avatar" [src]="booking.tenantProfileImageUrl" [alt]="booking.tenantName">
                      }
                      @if (booking.tenantEmail) { <p>Email: {{ booking.tenantEmail }}</p> }
                      @if (booking.tenantPhoneNumber) { <p>Phone: {{ booking.tenantPhoneNumber }}</p> }
                      <span class="status-pill" [class.status-muted]="booking.status !== 'Confirmed'">{{ booking.status }}</span>
                    </div>
                    @if (booking.status === 'Pending') {
                      <div class="request-actions">
                        <button type="button" class="button button-small" [disabled]="changingBooking() === booking.id"
                          (click)="respond(booking.id, 'accept')">Accept</button>
                        <button type="button" class="text-button" [disabled]="changingBooking() === booking.id"
                          (click)="respond(booking.id, 'reject')">Decline</button>
                      </div>
                    }
                    @if (booking.status === 'Confirmed') {
                      <a class="text-button" [routerLink]="['/bookings', booking.id, 'tenant']">
                        View confirmed tenant details
                      </a>
                      @for (document of documents()[booking.id] ?? []; track document.id) {
                        <button class="text-button" type="button"
                          (click)="openBookingDocument(booking.id, document.id)">
                          View tenant document: {{ document.fileName }}
                        </button>
                      }
                    }
                  </article>
                }
              } @else {
                <p class="subtle-empty">New booking requests will show up here.</p>
              }
            </section>
          </div>

          <section class="dashboard-panel">
            <div class="panel-heading">
              <div><p class="eyebrow">LISTING ALERTS</p><h2>High-view email alerts</h2></div>
            </div>
            <label class="role-option">
              <input type="checkbox" [checked]="user()?.viewAlertsSubscribed ?? false"
                (change)="setViewAlerts($event)">
              Email me when one of my listings reaches another 50 views
            </label>
          </section>

          <section class="dashboard-panel add-property-panel">
            <div class="panel-heading">
              <div>
                <p class="eyebrow">{{ editingId() ? 'UPDATE YOUR LISTING' : 'GROW YOUR LISTINGS' }}</p>
                <h2>{{ editingId() ? 'Edit property' : 'Add a place' }}</h2>
              </div>
              @if (editingId()) {
                <button class="text-button" type="button" (click)="cancelEdit()">Cancel edit</button>
              }
            </div>
            <form [formGroup]="propertyForm" (ngSubmit)="saveListing()" class="property-form">
              <label>Listing title<input formControlName="title" placeholder="A bright room near the city centre"></label>
              <label>Property type
                <select formControlName="propertyType">
                  <option>Apartment</option><option>Independent house</option><option>Private room</option>
                  <option>Shared room</option><option>PG</option><option>Hostel</option><option>Studio apartment</option>
                </select>
              </label>
              <label class="form-wide">Description<textarea formControlName="description" rows="3"
                placeholder="Tell people what makes your place comfortable."></textarea></label>
              <label>Address<input formControlName="address" placeholder="Street and area"></label>
              <label>City<input formControlName="city" placeholder="Bengaluru"></label>
              <label>State<input formControlName="state" placeholder="Karnataka"></label>
              <label>PIN code<input formControlName="pinCode" inputmode="numeric" placeholder="560001"></label>
              <label>Monthly rent (₹)<input formControlName="monthlyRent" type="number" min="0"></label>
              <label>Per night (₹)<input formControlName="dailyRent" type="number" min="0"></label>
              @if (propertyForm.hasError('rentRequired')) {
                <p class="field-error form-wide" role="alert">Enter a monthly rent, a daily rent, or both.</p>
              }
              <label>Security deposit (₹)<input formControlName="securityDeposit" type="number" min="0"></label>
              <label>Max guests<input formControlName="maxOccupancy" type="number" min="1"></label>
              <label>Available from<input formControlName="availableFrom" type="date"></label>
              <label class="form-wide">Amenities <span class="field-hint">Separate each amenity with a comma.</span>
                <input formControlName="amenities" placeholder="Wi-Fi, Furnished, Parking">
              </label>
              <label class="form-wide">Property photo (JPG, PNG, or WebP; up to 5 MB)
                <input type="file" accept="image/jpeg,image/png,image/webp" (change)="selectImage($event)">
              </label>
              @if (editingId() && currentImageUrl()) {
                <label class="form-wide role-option">
                  <input type="checkbox" [checked]="removeImage()" (change)="setRemoveImage($event)">
                  Remove the current photo
                </label>
              }
              @if (propertyForm.invalid && propertyForm.touched) {
                <p class="notice notice-error form-wide" role="alert">
                  Check the required fields, minimum lengths, six-digit PIN code, and enter at least one rent amount above ₹0.
                </p>
              }
              <button class="button button-primary" [disabled]="saving()" type="submit">
                {{ saving() ? 'Saving…' : editingId() ? 'Save changes' : 'Publish listing' }} <span>↗</span>
              </button>
            </form>
          </section>
        }

        @if (hasRole('Tenant')) {
          <section class="dashboard-panel">
            <div class="panel-heading">
              <div><p class="eyebrow">YOUR SEARCH</p><h2>Budget and needs</h2></div>
            </div>
            <p class="booking-hint">Your saved search helps landlords understand demand. Only aggregate counts are shown to landlords.</p>
            <form [formGroup]="searchPreferenceForm" (ngSubmit)="saveSearchPreference()" class="property-form">
              <label>City<input formControlName="city" placeholder="Bengaluru"></label>
              <label>Property type
                <select formControlName="propertyType">
                  <option value="">Any type</option><option>Apartment</option><option>Independent house</option>
                  <option>Private room</option><option>Shared room</option><option>PG</option><option>Hostel</option>
                  <option>Studio apartment</option>
                </select>
              </label>
              <label>Maximum monthly budget (₹)
                <input formControlName="maxMonthlyRent" type="number" min="1" placeholder="Optional">
              </label>
              <label>Needs <span class="field-hint">Comma-separated features, e.g. parking, furnished.</span>
                <input formControlName="needs" placeholder="Parking, furnished">
              </label>
              <button class="button button-primary" [disabled]="searchPreferenceSaving() || searchPreferenceForm.invalid"
                type="submit">
                {{ searchPreferenceSaving() ? 'Saving…' : 'Save my search' }}
              </button>
              <a class="text-button" routerLink="/explore" [queryParams]="searchPreferenceQuery()">
                Browse matching places ↗
              </a>
            </form>
          </section>

          <section class="dashboard-panel">
            <div class="panel-heading"><div><p class="eyebrow">YOUR TRIPS</p><h2>Booking requests</h2></div></div>
            @if (tenantBookings().length) {
              <div class="listing-list">
                @for (booking of tenantBookings(); track booking.id) {
                  <article class="listing-row booking-row">
                    <span class="listing-icon">↗</span>
                    <div>
                      <h3>{{ booking.propertyTitle }}</h3>
                      <p>
                        {{ booking.checkInDate }} — {{ booking.checkOutDate }}
                        @if (booking.rentalDurationMonths) { · {{ booking.rentalDurationMonths }} months }
                        · ₹{{ booking.totalAmount | number }}
                      </p>
                      @if (booking.tenantPhoneNumber) { <p>Shared phone: {{ booking.tenantPhoneNumber }}</p> }
                    </div>
                    <span class="status-pill" [class.status-muted]="booking.status !== 'Confirmed'">{{ booking.status }}</span>
                    @if (booking.status === 'Pending') {
                      <button class="text-button" type="button" [disabled]="changingBooking() === booking.id"
                        (click)="respond(booking.id, 'cancel')">Cancel request</button>
                    }
                    @if (booking.status === 'Confirmed' && booking.tenantId === user()?.id) {
                      <p class="booking-hint">Only you and the listing landlord can access these private files. They are never emailed.</p>
                      <label class="document-upload">
                        Upload private booking document
                        <input type="file" accept=".pdf,.jpg,.jpeg,.png,.webp"
                          (change)="uploadBookingDocument(booking.id, $event)">
                      </label>
                      @for (document of documents()[booking.id] ?? []; track document.id) {
                        <div class="document-link">
                          <button class="text-button" type="button"
                            (click)="openBookingDocument(booking.id, document.id)">
                            {{ document.fileName }}
                          </button>
                          <button class="text-button" type="button"
                            (click)="deleteBookingDocument(booking.id, document.id)">Remove</button>
                        </div>
                      }
                    }
                  </article>
                }
              </div>
            } @else {
              <p class="subtle-empty">You haven’t requested a stay yet. <a routerLink="/explore">Explore places →</a></p>
            }
          </section>
        }
      }
    </section>
  `
})
export class DashboardComponent implements OnInit {
  private readonly service = inject(PropertyService);
  private readonly formBuilder = inject(FormBuilder);
  protected readonly auth = inject(AuthService);
  protected readonly user = this.auth.user;
  protected readonly bookings = signal<Booking[]>([]);
  protected readonly listings = signal<Property[]>([]);
  protected readonly error = signal('');
  protected readonly loading = signal(true);
  protected readonly profileSaving = signal(false);
  protected readonly profileMessage = signal('');
  protected readonly saving = signal(false);
  protected readonly changingBooking = signal('');
  protected readonly searchPreferenceSaving = signal(false);
  protected readonly documents = signal<Record<string, BookingDocument[] | undefined>>({});
  protected readonly editingId = signal<string | null>(null);
  protected readonly currentImageUrl = signal<string | null>(null);
  protected readonly removeImage = signal(false);
  private selectedImage: File | null = null;
  protected readonly firstName = () => this.user()?.fullName.split(' ')[0] ?? 'there';
  protected readonly hasRole = (role: 'Tenant' | 'Landlord') => this.user()?.roles.includes(role) ?? false;
  protected readonly tenantBookings = () =>
    this.bookings().filter((booking) => booking.tenantId === this.user()?.id);
  protected readonly landlordBookings = () =>
    this.bookings().filter((booking) => booking.tenantId !== this.user()?.id);
  protected readonly availableCount = () => this.listings().filter((item) => item.status === 'Available').length;
  protected readonly occupiedCount = () => this.listings().filter((item) => item.status === 'Occupied').length;
  protected readonly totalViews = () => this.listings().reduce((total, item) => total + item.viewCount, 0);
  protected readonly priorityRequestCount = () =>
    this.listings().reduce((total, item) => total + item.activePriorityRequestCount, 0);
  protected readonly confirmedLandlordCount = () =>
    this.landlordBookings().filter((booking) => booking.status === 'Confirmed').length;
  protected readonly profileCompletion = () => {
    const user = this.user();
    if (!user) {
      return 0;
    }

    const completedFields = [
      user.fullName.trim().length > 1,
      user.phoneNumber.trim().length > 0,
      user.emailVerified,
      Boolean(user.profileImageUrl)
    ].filter(Boolean).length;
    return Math.round(completedFields / 4 * 100);
  };
  protected readonly pendingLandlordCount = () =>
    this.landlordBookings().filter((booking) => booking.status === 'Pending').length;
  protected readonly confirmedTenantCount = () =>
    this.tenantBookings().filter((booking) => booking.status === 'Confirmed').length;
  protected readonly upcomingCount = () =>
    this.tenantBookings().filter((booking) =>
      booking.status === 'Confirmed' && booking.checkInDate >= new Date().toISOString().slice(0, 10)
    ).length;
  protected readonly propertyForm = this.formBuilder.nonNullable.group({
    title: ['', [Validators.required, Validators.minLength(3)]],
    propertyType: 'Apartment',
    description: ['', [Validators.required, Validators.minLength(10)]],
    address: ['', Validators.required],
    city: ['', Validators.required],
    state: ['', Validators.required],
    pinCode: ['', [Validators.required, Validators.pattern(/^[0-9]{6}$/)]],
    monthlyRent: [0, Validators.min(0)],
    dailyRent: [0, Validators.min(0)],
    securityDeposit: [0, [Validators.required, Validators.min(0)]],
    maxOccupancy: [1, [Validators.required, Validators.min(1)]],
    availableFrom: [new Date().toISOString().slice(0, 10), Validators.required],
    amenities: ''
  }, { validators: requireAtLeastOneRent });
  protected readonly searchPreferenceForm = this.formBuilder.nonNullable.group({
    city: ['', Validators.required],
    propertyType: '',
    maxMonthlyRent: '',
    needs: ''
  });
  protected readonly profileForm = this.formBuilder.nonNullable.group({
    fullName: [this.user()?.fullName ?? '', [Validators.required, Validators.minLength(2), Validators.maxLength(120)]],
    phoneNumber: [this.user()?.phoneNumber ?? '', [Validators.required, Validators.pattern(/^[+0-9().\-\s]{7,30}$/)]]
  });

  ngOnInit(): void {
    this.profileForm.patchValue({
      fullName: this.user()?.fullName ?? '',
      phoneNumber: this.user()?.phoneNumber ?? ''
    });
    this.refresh();
  }

  protected saveProfile(): void {
    if (this.profileForm.invalid) {
      this.profileForm.markAllAsTouched();
      return;
    }

    this.profileSaving.set(true);
    this.profileMessage.set('');
    this.auth.updateProfile(this.profileForm.getRawValue()).subscribe({
      next: () => {
        this.profileSaving.set(false);
        this.profileMessage.set('Your profile has been updated.');
      },
      error: (error: unknown) => {
        this.error.set(getErrorMessage(error));
        this.profileSaving.set(false);
      }
    });
  }

  protected cancelProfileEdit(): void {
    this.profileForm.reset({
      fullName: this.user()?.fullName ?? '',
      phoneNumber: this.user()?.phoneNumber ?? ''
    });
  }

  protected respond(id: string, action: 'accept' | 'reject' | 'cancel'): void {
    this.error.set('');
    this.changingBooking.set(id);
    this.service.updateBookingStatus(id, action).subscribe({
      next: () => this.refresh(),
      error: (error: unknown) => {
        this.error.set(getErrorMessage(error));
        this.changingBooking.set('');
      }
    });
  }

  protected editListing(listing: Property): void {
    this.editingId.set(listing.id);
    this.currentImageUrl.set(listing.imageUrl);
    this.removeImage.set(false);
    this.selectedImage = null;
    this.propertyForm.reset({
      title: listing.title,
      propertyType: listing.propertyType,
      description: listing.description,
      address: listing.address,
      city: listing.city,
      state: listing.state,
      pinCode: listing.pinCode,
      monthlyRent: listing.monthlyRent,
      dailyRent: listing.dailyRent,
      securityDeposit: listing.securityDeposit,
      maxOccupancy: listing.maxOccupancy,
      availableFrom: listing.availableFrom,
      amenities: listing.amenities?.join(', ') ?? ''
    });
    document.querySelector('.add-property-panel')?.scrollIntoView({ behavior: 'smooth' });
  }

  protected cancelEdit(): void {
    this.editingId.set(null);
    this.currentImageUrl.set(null);
    this.removeImage.set(false);
    this.selectedImage = null;
    this.resetForm();
  }

  protected selectImage(event: Event): void {
    this.selectedImage = (event.target as HTMLInputElement).files?.[0] ?? null;
  }

  protected setRemoveImage(event: Event): void {
    this.removeImage.set((event.target as HTMLInputElement).checked);
  }

  protected uploadProfilePhoto(event: Event): void {
    const input = event.target as HTMLInputElement;
    const photo = input.files?.[0];
    if (!photo) {
      return;
    }

    this.error.set('');
    this.auth.uploadProfilePhoto(photo).subscribe({
      error: (error: unknown) => this.error.set(getErrorMessage(error))
    });
    input.value = '';
  }

  protected setViewAlerts(event: Event): void {
    const enabled = (event.target as HTMLInputElement).checked;
    this.auth.setViewAlertsSubscribed(enabled).subscribe({
      error: (error: unknown) => this.error.set(getErrorMessage(error))
    });
  }

  protected saveSearchPreference(): void {
    if (this.searchPreferenceForm.invalid) {
      this.searchPreferenceForm.markAllAsTouched();
      return;
    }

    const values = this.searchPreferenceForm.getRawValue();
    this.searchPreferenceSaving.set(true);
    this.service.saveSearchPreference({
      city: values.city,
      propertyType: values.propertyType || null,
      maxMonthlyRent: values.maxMonthlyRent ? Number(values.maxMonthlyRent) : null,
      needs: values.needs
    }).subscribe({
      next: () => this.searchPreferenceSaving.set(false),
      error: (error: unknown) => {
        this.error.set(getErrorMessage(error));
        this.searchPreferenceSaving.set(false);
      }
    });
  }

  protected searchPreferenceQuery(): Record<string, string> {
    const values = this.searchPreferenceForm.getRawValue();
    return {
      city: values.city,
      type: values.propertyType,
      maxRent: values.maxMonthlyRent,
      needs: values.needs
    };
  }

  protected uploadBookingDocument(bookingId: string, event: Event): void {
    const input = event.target as HTMLInputElement;
    const document = input.files?.[0];
    if (!document) {
      return;
    }

    this.error.set('');
    this.service.uploadBookingDocument(bookingId, document).subscribe({
      next: (uploaded) => {
        this.documents.update((current) => ({
          ...current,
          [bookingId]: [...(current[bookingId] ?? []), uploaded]
        }));
      },
      error: (error: unknown) => this.error.set(getErrorMessage(error))
    });
    input.value = '';
  }

  protected deleteBookingDocument(bookingId: string, documentId: string): void {
    if (!window.confirm('Remove this private booking document?')) {
      return;
    }

    this.service.deleteBookingDocument(bookingId, documentId).subscribe({
      next: () => this.documents.update((current) => ({
        ...current,
        [bookingId]: (current[bookingId] ?? []).filter((document) => document.id !== documentId)
      })),
      error: (error: unknown) => this.error.set(getErrorMessage(error))
    });
  }

  protected openBookingDocument(bookingId: string, documentId: string): void {
    const newTab = window.open('about:blank', '_blank');
    if (!newTab) {
      this.error.set('Allow pop-ups to open this private document.');
      return;
    }

    this.service.getBookingDocumentDownloadUrl(bookingId, documentId).subscribe({
      next: (result) => {
        if (!result.url.startsWith('https://')) {
          newTab.close();
          this.error.set('The document download link is invalid.');
          return;
        }
        newTab.location.href = result.url;
      },
      error: (error: unknown) => {
        newTab.close();
        this.error.set(getErrorMessage(error));
      }
    });
  }

  protected saveListing(): void {
    if (this.propertyForm.invalid) {
      this.propertyForm.markAllAsTouched();
      return;
    }

    const body = new FormData();
    for (const [key, value] of Object.entries(this.propertyForm.getRawValue())) {
      const formValue =
        key === 'monthlyRent' || key === 'dailyRent' ? (value ?? 0) : value;
      body.append(key, String(formValue));
    }
    if (this.selectedImage) {
      body.append('Image', this.selectedImage);
    }
    body.append('RemoveImage', String(this.removeImage()));

    this.saving.set(true);
    this.error.set('');
    const id = this.editingId();
    const request = id
      ? this.service.updateProperty(id, body)
      : this.service.createProperty(body);
    request.subscribe({
      next: () => {
        this.saving.set(false);
        this.cancelEdit();
        this.refresh();
      },
      error: (error: unknown) => {
        this.error.set(getErrorMessage(error));
        this.saving.set(false);
      }
    });
  }

  protected deleteListing(id: string): void {
    if (!window.confirm('Remove this property from public listings?')) {
      return;
    }
    this.error.set('');
    this.service.deleteProperty(id).subscribe({
      next: () => this.refresh(),
      error: (error: unknown) => this.error.set(getErrorMessage(error))
    });
  }

  private refresh(): void {
    this.loading.set(true);
    this.error.set('');
    const listingsRequest = this.hasRole('Landlord') ? this.service.getMyListings() : of([]);
    const preferencesRequest = this.hasRole('Tenant') ? this.service.getSearchPreference() : of(null);
    forkJoin({
      bookings: this.service.getBookings(),
      listings: listingsRequest,
      preference: preferencesRequest
    }).subscribe({
      next: (result) => {
        this.bookings.set(result.bookings);
        this.listings.set(result.listings);
        if (result.preference) {
          this.searchPreferenceForm.patchValue({
            city: result.preference.city,
            propertyType: result.preference.propertyType ?? '',
            maxMonthlyRent: result.preference.maxMonthlyRent?.toString() ?? '',
            needs: result.preference.needs
          });
        }
        this.loadBookingDocuments(result.bookings);
        this.loading.set(false);
        this.changingBooking.set('');
      },
      error: (error: unknown) => {
        this.error.set(getErrorMessage(error));
        this.loading.set(false);
        this.changingBooking.set('');
      }
    });
  }

  private loadBookingDocuments(bookings: Booking[]): void {
    const confirmedTenantBookings = bookings.filter(
      (booking) =>
        booking.status === 'Confirmed' &&
        (booking.tenantId === this.user()?.id || this.hasRole('Landlord'))
    );
    this.documents.set({});
    for (const booking of confirmedTenantBookings) {
      this.service.getBookingDocuments(booking.id).subscribe({
        next: (items) => this.documents.update((current) => ({ ...current, [booking.id]: items })),
        error: (error: unknown) => this.error.set(getErrorMessage(error))
      });
    }
  }

  private resetForm(): void {
    this.propertyForm.reset({
      propertyType: 'Apartment',
      monthlyRent: 0,
      dailyRent: 0,
      securityDeposit: 0,
      maxOccupancy: 1,
      availableFrom: new Date().toISOString().slice(0, 10),
      amenities: ''
    });
  }
}
