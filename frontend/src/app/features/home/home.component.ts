import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';

@Component({
  selector: 'app-home',
  imports: [ReactiveFormsModule, RouterLink],
  template: `
    <section class="hero">
      <div class="hero-copy">
        <p class="eyebrow"><span class="eyebrow-dot"></span> A better way to find your next place</p>
        <h1>Find a place<br>to <em>feel at home.</em></h1>
        <p class="hero-description">Long stays, short stays, a fresh start. Find spaces that fit your life, wherever it takes you.</p>
        @if (searchError()) { <p class="notice notice-error search-error" role="alert">{{ searchError() }}</p> }
        <form class="search-panel" [formGroup]="searchForm" (ngSubmit)="search()">
          <label class="search-field">
            <span>Where to?</span>
            <input formControlName="city" placeholder="City or neighbourhood" autocomplete="address-level2">
          </label>
          <label class="search-field">
            <span>I'm looking for</span>
            <select formControlName="type">
              <option value="">Any type</option>
              <option>Apartment</option>
              <option>Private room</option>
              <option>Shared room</option>
              <option>PG</option>
              <option>Hostel</option>
              <option>Studio apartment</option>
            </select>
          </label>
          <button class="button button-primary search-button" type="submit" aria-label="Search properties">Find a place <span>↗</span></button>
        </form>
        <p class="hero-note">Thoughtful rentals. Clear details. A little less guesswork.</p>
      </div>
      <div class="hero-art" aria-hidden="true">
        <div class="art-sun"></div>
        <div class="art-building building-back"><span></span><span></span><span></span><span></span></div>
        <div class="art-building building-front"><span></span><span></span><span></span><span></span><span></span><span></span></div>
        <div class="art-ground"></div>
        <div class="art-caption"><span class="caption-dot"></span><span>Make room for what’s next</span></div>
        <div class="art-stamp">A place<br>of your own</div>
      </div>
    </section>

    <section class="intro-strip">
      <span class="eyebrow">One nation. Many ways to call it home.</span>
      <p>From your first apartment to a few nights in a new city, finding a place should feel simple.</p>
      <a routerLink="/explore" class="text-link">Explore all stays <span>↗</span></a>
    </section>

    <section class="home-types section-wrap">
      <div class="section-heading">
        <div><p class="eyebrow">Made for every move</p><h2>Start with what<br>you need.</h2></div>
        <p class="section-aside">Browse the kind of stay that works for your journey. Your next chapter starts somewhere.</p>
      </div>
      <div class="type-grid">
        <a class="type-card type-long" routerLink="/explore">
          <span class="type-index">01 / LONG TERM</span><span class="type-icon">⌂</span>
          <h3>A home for<br>the long run.</h3><span class="type-link">Explore monthly rentals ↗</span>
        </a>
        <a class="type-card type-short" routerLink="/explore">
          <span class="type-index">02 / SHORT STAY</span><span class="type-icon">↗</span>
          <h3>A good place<br>to land.</h3><span class="type-link">Find a short stay ↗</span>
        </a>
        <a class="type-card type-shared" routerLink="/explore">
          <span class="type-index">03 / SHARED LIVING</span><span class="type-icon">⌘</span>
          <h3>Room to grow,<br>together.</h3><span class="type-link">See rooms & PGs ↗</span>
        </a>
      </div>
    </section>

    <section class="host-band">
      <div><p class="eyebrow">Have a place to share?</p><h2>Good tenants.<br>Thoughtful tools.</h2></div>
      <p>Bring your listing, enquiries and bookings together. Create a landlord account to get started.</p>
      <a class="button button-light" routerLink="/register">List your property <span>↗</span></a>
    </section>
  `
})
export class HomeComponent {
  private readonly router = inject(Router);
  protected readonly searchError = signal('');
  protected readonly searchForm = inject(FormBuilder).nonNullable.group({
    city: '',
    type: ''
  });

  protected search(): void {
    const { city, type } = this.searchForm.getRawValue();
    this.searchError.set('');
    void this.router.navigate(['/explore'], {
      queryParams: {
        city: city || null,
        type: type || null
      }
    });
  }
}
