import { DecimalPipe } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { PropertyService } from '../../core/property.service';
import { Property } from '../../core/models';
import { getErrorMessage } from '../../shared/error-message';

@Component({
  selector: 'app-property-search',
  imports: [DecimalPipe, ReactiveFormsModule, RouterLink],
  template: `
    <section class="page-heading explore-heading">
      <p class="eyebrow"><span class="eyebrow-dot"></span> A better move starts here</p>
      <h1>Come home to<br><em>somewhere good.</em></h1>
      <p>Thoughtful rentals for every chapter, across India.</p>
    </section>
    <section class="category-carousel" aria-label="Browse by property type">
      <div class="category-carousel-heading">
        <div><p class="eyebrow">Find your kind of place</p><h2>Explore stays</h2></div>
        <span class="carousel-hint">Swipe to explore <span aria-hidden="true">→</span></span>
      </div>
      <div class="category-track">
        @for (category of categories; track category.value) {
          <button class="category-chip" type="button"
            [class.category-chip-active]="filters.controls.type.value === category.value"
            [attr.aria-pressed]="filters.controls.type.value === category.value"
            (click)="selectType(category.value)">
            <span class="category-icon" aria-hidden="true">
              @switch (category.icon) {
                @case ('all') {
                  <svg viewBox="0 0 24 24"><rect x="4" y="4" width="6" height="6" rx="1"></rect><rect x="14" y="4" width="6" height="6" rx="1"></rect><rect x="4" y="14" width="6" height="6" rx="1"></rect><rect x="14" y="14" width="6" height="6" rx="1"></rect></svg>
                }
                @case ('apartment') {
                  <svg viewBox="0 0 24 24"><path d="M5 21V4h14v17M3 21h18M9 8h2m2 0h2m-6 4h2m2 0h2m-6 4h2m2 0h2M10 21v-3h4v3"></path></svg>
                }
                @case ('house') {
                  <svg viewBox="0 0 24 24"><path d="m3 11 9-7 9 7M5 10v11h14V10M9 21v-7h6v7"></path></svg>
                }
                @case ('room') {
                  <svg viewBox="0 0 24 24"><path d="M4 20V5h16v15M4 13h16M7 9h4v4H7zM8 20v-3m8 3v-3"></path></svg>
                }
                @case ('shared') {
                  <svg viewBox="0 0 24 24"><circle cx="9" cy="8" r="3"></circle><circle cx="17" cy="9" r="2.5"></circle><path d="M3.5 20v-2a5.5 5.5 0 0 1 11 0v2zm12-7a4 4 0 0 1 5 4v2h-4"></path></svg>
                }
                @case ('bed') {
                  <svg viewBox="0 0 24 24"><path d="M3 19V6m0 9h18v4M3 11h18v4m-2-4V8h-6v3m-2 0V8H5v3"></path></svg>
                }
              }
            </span>
            <span>{{ category.label }}</span>
          </button>
        }
      </div>
    </section>
    <section class="explore-layout">
      <form class="filters-card" [formGroup]="filters" (ngSubmit)="load()">
        <div class="filter-card-heading">
          <span class="filter-heading-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24"><path d="M4 6h16M7 12h10m-7 6h4"></path><circle cx="8" cy="6" r="1.5"></circle><circle cx="15" cy="12" r="1.5"></circle><circle cx="11" cy="18" r="1.5"></circle></svg>
          </span>
          <div><p class="eyebrow">Make it yours</p><h2>Filters</h2></div>
        </div>
        <label><span class="filter-label">City or locality</span><input formControlName="city" placeholder="e.g. Bengaluru"></label>
        <label><span class="filter-label">Property type</span>
          <select formControlName="type">
            <option value="">All spaces</option><option>Apartment</option><option>Independent house</option>
            <option>Private room</option><option>Shared room</option><option>PG</option><option>Hostel</option><option>Studio apartment</option>
          </select>
        </label>
        <div class="rent-filter-group">
          <p class="filter-label">Monthly rent <span>₹</span></p>
          <div class="rent-inputs">
            <label><span class="sr-only">Minimum monthly rent</span><input formControlName="minRent" type="number" min="0" placeholder="Min"></label>
            <span aria-hidden="true">—</span>
            <label><span class="sr-only">Maximum monthly rent</span><input formControlName="maxRent" type="number" min="0" placeholder="Max"></label>
          </div>
        </div>
        <label><span class="filter-label">Needs or features</span><input formControlName="needs" placeholder="Parking, furnished"></label>
        <button class="button button-primary filter-submit" type="submit">
          <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.8" cy="10.8" r="6.8"></circle><path d="m16 16 4.5 4.5"></path></svg>
          Show places <span>↗</span>
        </button>
      </form>
      <div class="results-column">
        <div class="results-top">
          <div><p class="eyebrow">Your next address</p><span><strong>{{ total() }}</strong> {{ total() === 1 ? 'place' : 'places' }} to explore</span></div>
          <span class="results-caption"><span class="live-dot"></span> Available listings only</span>
        </div>
        @if (error()) { <p class="notice notice-error" role="alert">{{ error() }}</p> }
        @if (loading()) { <p class="empty-state">Finding places for you…</p> }
        @else if (properties().length) {
          <div class="property-grid">
            @for (property of properties(); track property.id) {
              <a class="property-card" [routerLink]="['/properties', property.id]">
                <div class="property-photo">
                  @if (property.imageUrl) { <img [src]="property.imageUrl" [alt]="property.title" loading="lazy"> }
                  @else { <div class="property-art"><span>⌂</span></div> }
                  <span class="photo-tag">{{ property.propertyType }}</span>
                  <div class="property-badges">
                    <span class="status-pill live-pill"><span class="live-dot"></span> Available now</span>
                    @if (property.isTrending) { <span class="status-pill trending-pill">Popular nearby</span> }
                    @if (property.activePriorityRequestCount > 0) {
                      <span class="status-pill">{{ property.activePriorityRequestCount }} interested</span>
                    }
                  </div>
                </div>
                <div class="property-info">
                  <div class="property-title-row"><h2>{{ property.title }}</h2><span class="property-arrow">↗</span></div>
                  <p class="property-location"><span aria-hidden="true">⌖</span>{{ property.city }}, {{ property.state }}</p>
                  <div class="property-price">
                    @if (property.monthlyRent > 0) {
                      <strong>₹{{ property.monthlyRent | number }}</strong><span> / month</span>
                    } @else {
                      <strong>₹{{ property.dailyRent | number }}</strong><span> / night</span>
                    }
                  </div>
                </div>
              </a>
            }
          </div>
        } @else if (!error()) {
          <div class="empty-state"><span class="empty-icon">⌂</span><h2>No places found just yet.</h2><p>Try a different city or loosen your filters.</p></div>
        }
      </div>
    </section>
  `
})
export class PropertySearchComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly service = inject(PropertyService);
  protected readonly filters = inject(FormBuilder).nonNullable.group({
    city: '',
    type: '',
    minRent: '',
    maxRent: '',
    needs: ''
  });
  protected readonly properties = signal<Property[]>([]);
  protected readonly total = signal(0);
  protected readonly error = signal('');
  protected readonly loading = signal(false);
  protected readonly categories = [
    { label: 'All stays', value: '', icon: 'all' },
    { label: 'Apartments', value: 'Apartment', icon: 'apartment' },
    { label: 'Independent homes', value: 'Independent house', icon: 'house' },
    { label: 'Private rooms', value: 'Private room', icon: 'room' },
    { label: 'Shared rooms', value: 'Shared room', icon: 'shared' },
    { label: 'PG stays', value: 'PG', icon: 'bed' },
    { label: 'Hostels', value: 'Hostel', icon: 'bed' },
    { label: 'Studios', value: 'Studio apartment', icon: 'apartment' }
  ];

  ngOnInit(): void {
    const { city, type, minRent, maxRent, needs } = this.route.snapshot.queryParams;
    this.filters.patchValue({
      city: city ?? '',
      type: type ?? '',
      minRent: minRent ?? '',
      maxRent: maxRent ?? '',
      needs: needs ?? ''
    });
    this.load();
  }

  protected selectType(type: string): void {
    this.filters.controls.type.setValue(type);
    this.load();
  }

  protected load(): void {
    const form = this.filters.getRawValue();
    const minRent = form.minRent ? Number(form.minRent) : null;
    const maxRent = form.maxRent ? Number(form.maxRent) : null;
    if ((minRent !== null && minRent < 0) || (maxRent !== null && maxRent < 0) ||
        (minRent !== null && maxRent !== null && minRent > maxRent)) {
      this.error.set('Enter a valid minimum and maximum rent.');
      this.properties.set([]);
      this.total.set(0);
      return;
    }
    this.loading.set(true);
    this.error.set('');
    this.service.search({
      city: form.city,
      type: form.type,
      minRent,
      maxRent,
      needs: form.needs
    }).subscribe({
      next: (result) => {
        this.properties.set(result.items);
        this.total.set(result.total);
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.error.set(getErrorMessage(error));
        this.loading.set(false);
      }
    });
  }
}
