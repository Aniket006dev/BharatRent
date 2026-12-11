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
      <p class="eyebrow">Find your place</p>
      <h1>Spaces for the way<br>you <em>want to live.</em></h1>
      <p>Explore rentals and short stays across India.</p>
    </section>
    <section class="explore-layout">
      <form class="filters-card" [formGroup]="filters" (ngSubmit)="load()">
        <h2>Make it yours</h2>
        <label>City or locality<input formControlName="city" placeholder="e.g. Bengaluru"></label>
        <label>Property type
          <select formControlName="type">
            <option value="">All spaces</option><option>Apartment</option><option>Independent house</option>
            <option>Private room</option><option>Shared room</option><option>PG</option><option>Hostel</option><option>Studio apartment</option>
          </select>
        </label>
        <label>Minimum monthly rent (₹)<input formControlName="minRent" type="number" min="0"></label>
        <label>Maximum monthly rent (₹)<input formControlName="maxRent" type="number" min="0"></label>
        <label>Needs or features<input formControlName="needs" placeholder="Parking, furnished"></label>
        <button class="button button-primary filter-submit" type="submit">Show places <span>↗</span></button>
      </form>
      <div class="results-column">
        <div class="results-top"><span>{{ total() }} {{ total() === 1 ? 'place' : 'places' }} to explore</span><span class="results-caption">Good things take you places.</span></div>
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
                    @if (property.isTrending) { <span class="status-pill">Trending</span> }
                    @if (property.activePriorityRequestCount > 0) {
                      <span class="status-pill">{{ property.activePriorityRequestCount }} priority request(s)</span>
                    }
                  </div>
                </div>
                <div class="property-info">
                  <div class="property-title-row"><h2>{{ property.title }}</h2><span class="property-arrow">↗</span></div>
                  <p>{{ property.city }}, {{ property.state }}</p>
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

  ngOnInit(): void {
    const { city, type, maxRent, needs } = this.route.snapshot.queryParams;
    this.filters.patchValue({
      city: city ?? '',
      type: type ?? '',
      maxRent: maxRent ?? '',
      needs: needs ?? ''
    });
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
