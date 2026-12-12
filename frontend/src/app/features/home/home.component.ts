import { DecimalPipe } from '@angular/common';
import { Component, computed, DestroyRef, inject, OnDestroy, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { interval, of, switchMap, timer } from 'rxjs';
import { AuthService } from '../../core/auth.service';
import { LanguageService } from '../../core/language.service';
import { Property } from '../../core/models';
import { PropertyFilters, PropertyService } from '../../core/property.service';
import { getErrorMessage } from '../../shared/error-message';

@Component({
  selector: 'app-home',
  imports: [DecimalPipe, RouterLink],
  template: `
    <div class="home-page" [attr.lang]="language()">
      <section class="hero">
        <div class="hero-copy">
          <div class="hero-topline">
            <p class="eyebrow">{{ text('A better way to find your next place', 'अपना अगला ठिकाना, आसान तरीके से') }}</p>
            <button class="language-toggle" type="button" (click)="toggleLanguage()"
              [attr.aria-label]="language() === 'en' ? 'Switch to Hindi' : 'Switch to English'">
              {{ language() === 'en' ? 'हिंदी' : 'English' }} <span aria-hidden="true">↗</span>
            </button>
          </div>
          <h1>{{ text('Find a place', 'अपनी जगह खोजें') }}<br><em>{{ text('to feel at home.', 'अपने अंदाज़ में।') }}</em></h1>
          <p class="hero-description">
            {{ text(
              'A good place changes how a city feels. Find a rental that fits your everyday, not just your budget.',
              'सही ठिकाना शहर को अपना बना देता है। अपने रोज़मर्रा और बजट के मुताबिक किराये का घर खोजें।'
            ) }}
          </p>
          <div class="hero-actions">
            <a class="button button-primary" routerLink="/" fragment="all-listings">
              {{ text('Explore stays', 'ठिकाने देखें') }} <span aria-hidden="true">↗</span>
            </a>
            <a class="host-link" routerLink="/register">{{ text('Have a place to rent?', 'किराये के लिए जगह है?') }} <span aria-hidden="true">↗</span></a>
          </div>
          <p class="hero-note">{{ text('Thoughtful homes, across the places we call home.', 'अपने शहरों में, अपनेपन वाले घर।') }}</p>
        </div>

        <section class="featured-carousel" [attr.aria-label]="text('Featured rental listings', 'चुनिंदा किराये के घर')">
          @if (featuredLoading()) {
            <div class="featured-empty" role="status">{{ text('Finding homes around you…', 'आपके आस-पास घर खोज रहे हैं…') }}</div>
          } @else if (activeListing(); as property) {
            <div class="featured-slide" [class.slide-fading]="carouselFading()">
              @if (property.imageUrl) {
                <img class="featured-image" [src]="property.imageUrl" [alt]="property.title">
              } @else {
                <div class="featured-fallback" aria-hidden="true"><span>⌂</span></div>
              }
              <div class="featured-shade"></div>
              <div class="featured-copy">
                <p class="featured-kicker">{{ listingContext(property) }}</p>
                <h2>{{ property.title }}</h2>
                <p class="featured-address">{{ property.city }}, {{ property.state }} <span>·</span> {{ property.propertyType }}</p>
                <div class="featured-bottom">
                  <div class="featured-price">
                    <small>{{ text('A place to call yours', 'आपका अपना ठिकाना') }}</small>
                    @if (property.monthlyRent > 0) {
                      <strong>₹{{ property.monthlyRent | number }}<span> / {{ text('month', 'माह') }}</span></strong>
                    } @else {
                      <strong>₹{{ property.dailyRent | number }}<span> / {{ text('night', 'रात') }}</span></strong>
                    }
                  </div>
                  <a class="featured-view-link" [routerLink]="['/properties', property.id]">
                    {{ text('See this place', 'यह जगह देखें') }} <span aria-hidden="true">↗</span>
                  </a>
                </div>
              </div>
            </div>
            <div class="carousel-rail">
              <div class="carousel-position"><span>{{ carouselIndex() + 1 }}</span><i></i>{{ featuredListings().length }}</div>
              <div class="carousel-progress" role="progressbar"
                [attr.aria-label]="text('Featured listing', 'चुनिंदा लिस्टिंग')"
                [attr.aria-valuenow]="carouselIndex() + 1"
                [attr.aria-valuemin]="1"
                [attr.aria-valuemax]="featuredListings().length">
                <span [style.width.%]="carouselProgress()"></span>
              </div>
              <div class="carousel-controls">
                <button type="button" [disabled]="featuredListings().length < 2"
                  (click)="moveCarousel(-1)" [attr.aria-label]="text('Previous listing', 'पिछली लिस्टिंग')">←</button>
                <button type="button" [disabled]="featuredListings().length < 2"
                  (click)="moveCarousel(1)" [attr.aria-label]="text('Next listing', 'अगली लिस्टिंग')">→</button>
              </div>
            </div>
          } @else {
            <div class="featured-empty featured-unavailable">
              @if (featuredError()) {
                <p role="alert">{{ featuredError() }}</p>
              } @else {
                <p>{{ text('No available homes found nearby yet.', 'आस-पास अभी कोई उपलब्ध घर नहीं मिला।') }}</p>
              }
              <a routerLink="/" fragment="all-listings">{{ text('Explore all stays', 'सभी ठिकाने देखें') }} <span aria-hidden="true">↗</span></a>
            </div>
          }
        </section>
      </section>

      <section id="all-listings" class="home-listings">
        <div class="home-listings-heading">
          <div>
            <p class="eyebrow">{{ text('The places, not just the search', 'सीधे घर देखें, सिर्फ़ खोज नहीं') }}</p>
            <h2>{{ text('Find your next place', 'अपना अगला ठिकाना खोजें') }}</h2>
            <p class="home-listings-location">
              {{ text('Available homes in', 'यहाँ उपलब्ध घर') }}
              <strong>{{ locationName() || text('cities across India', 'भारत के शहरों में') }}</strong>
              <span>·</span> {{ listingsTotal() }} {{ text('listings', 'लिस्टिंग') }}
            </p>
          </div>
          <a class="advanced-search-link" routerLink="/explore">
            {{ text('More filters', 'और फ़िल्टर') }} <span aria-hidden="true">↗</span>
          </a>
        </div>
        @if (listingsError()) {
          <p class="notice notice-error" role="alert">{{ listingsError() }}</p>
        }
        @if (listingsLoading()) {
          <div class="home-listing-grid" role="status" [attr.aria-label]="text('Loading available homes', 'उपलब्ध घर लोड हो रहे हैं')">
            @for (placeholder of listingPlaceholders; track placeholder) {
              <div class="listing-skeleton"><span></span><i></i><i></i></div>
            }
          </div>
        } @else if (allListings().length) {
          <div class="home-listing-grid">
            @for (property of allListings(); track property.id) {
              <a class="property-card home-property-card" [routerLink]="['/properties', property.id]">
                <div class="property-photo">
                  @if (property.imageUrl) {
                    <img [src]="property.imageUrl" [alt]="property.title" loading="lazy">
                  } @else {
                    <div class="property-art"><span>⌂</span></div>
                  }
                  <span class="photo-tag">{{ property.propertyType }}</span>
                  @if (property.isTrending) {
                    <span class="home-trending-label"><span></span>{{ text('Popular nearby', 'पास में लोकप्रिय') }}</span>
                  }
                </div>
                <div class="property-info">
                  <div class="property-title-row">
                    <h2>{{ property.title }}</h2><span class="property-arrow">↗</span>
                  </div>
                  <p class="property-location"><span aria-hidden="true">⌖</span>{{ property.city }}, {{ property.state }}</p>
                  <div class="property-price">
                    @if (property.monthlyRent > 0) {
                      <strong>₹{{ property.monthlyRent | number }}</strong><span> / {{ text('month', 'माह') }}</span>
                    } @else {
                      <strong>₹{{ property.dailyRent | number }}</strong><span> / {{ text('night', 'रात') }}</span>
                    }
                  </div>
                </div>
              </a>
            }
          </div>
          @if (hasMoreListings()) {
            <div class="listing-load-more">
              <button class="button button-primary" type="button" [disabled]="loadingMoreListings()"
                (click)="loadMoreListings()">
                {{ loadingMoreListings() ? text('Loading…', 'लोड हो रहा है…') : text('Load more homes', 'और घर देखें') }}
                @if (!loadingMoreListings()) { <span aria-hidden="true">↓</span> }
              </button>
            </div>
          }
        } @else if (!listingsError()) {
          <div class="home-listings-empty">
            <p>{{ text('No available homes to show here just yet.', 'अभी यहाँ कोई उपलब्ध घर नहीं है।') }}</p>
            <a routerLink="/explore">{{ text('Try a different city or filters', 'दूसरा शहर या फ़िल्टर आज़माएँ') }} ↗</a>
          </div>
        }
      </section>

      <section class="market-strip" aria-label="BharatRent features">
        <div class="market-strip-intro">
          <p class="eyebrow">{{ text('Made for the way India rents', 'भारत के किराये के तौर-तरीकों के लिए') }}</p>
          <h2>{{ text('Room for every kind of move.', 'हर नए कदम के लिए जगह।') }}</h2>
        </div>
        <div class="market-feature">
          <span class="market-feature-icon" aria-hidden="true">⌖</span>
          <div><strong>{{ text('Search locally', 'अपने इलाके में खोजें') }}</strong><p>{{ text('City, locality and home type', 'शहर, इलाका और घर का प्रकार') }}</p></div>
        </div>
        <div class="market-feature">
          <span class="market-feature-icon" aria-hidden="true">₹</span>
          <div><strong>{{ text('Know your rent', 'किराया साफ़-साफ़ जानें') }}</strong><p>{{ text('Monthly or per-night pricing', 'मासिक या प्रति रात किराया') }}</p></div>
        </div>
        <div class="market-feature">
          <span class="market-feature-icon" aria-hidden="true">↗</span>
          <div><strong>{{ text('Move with clarity', 'आगे बढ़ें, पूरी जानकारी के साथ') }}</strong><p>{{ text('Send a request, no upfront payment', 'अनुरोध भेजें, पहले कोई भुगतान नहीं') }}</p></div>
        </div>
      </section>

      <section class="how-section section-wrap">
        <div class="section-heading">
          <div><p class="eyebrow">{{ text('A simpler way to settle in', 'नए शहर में बसने का आसान तरीका') }}</p>
            <h2>{{ text('From first search', 'पहली खोज से') }}<br>{{ text('to feeling at home.', 'अपनेपन तक।') }}</h2></div>
          <p class="section-aside">{{ text('A few thoughtful steps keep your search focused and your next move in your hands.',
            'कुछ आसान कदमों में अपनी खोज को सही दिशा दें और अगला फैसला अपने हाथ में रखें।') }}</p>
        </div>
        <div class="journey-grid">
          <article class="journey-card">
            <span class="journey-number">01</span>
            <span class="journey-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><circle cx="10.8" cy="10.8" r="6.8"></circle><path d="m16 16 4.5 4.5M8 10h5m-2.5-2.5v5"></path></svg></span>
            <h3>{{ text('Find your fit', 'अपनी पसंद खोजें') }}</h3>
            <p>{{ text('Filter by city, home type, budget and the details that matter to you.',
              'शहर, घर के प्रकार, बजट और अपनी ज़रूरतों के अनुसार फ़िल्टर करें।') }}</p>
            <span class="journey-connector" aria-hidden="true">→</span>
          </article>
          <article class="journey-card">
            <span class="journey-number">02</span>
            <span class="journey-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M4 20V5h16v15M4 13h16M7 9h4v4H7zM8 20v-3m8 3v-3"></path></svg></span>
            <h3>{{ text('Compare the details', 'जानकारी की तुलना करें') }}</h3>
            <p>{{ text('See rent, amenities and availability before deciding what feels right.',
              'फैसला लेने से पहले किराया, सुविधाएँ और उपलब्धता देखें।') }}</p>
            <span class="journey-connector" aria-hidden="true">→</span>
          </article>
          <article class="journey-card">
            <span class="journey-number">03</span>
            <span class="journey-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M5 12.5 10 17l9-10"></path><circle cx="12" cy="12" r="9"></circle></svg></span>
            <h3>{{ text('Make the next move', 'अगला कदम बढ़ाएँ') }}</h3>
            <p>{{ text('Send a booking request when you are ready. No payment is taken upfront.',
              'तैयार होने पर बुकिंग अनुरोध भेजें। पहले कोई भुगतान नहीं लिया जाता।') }}</p>
          </article>
        </div>
      </section>

      <section class="home-types section-wrap">
        <div class="section-heading">
          <div><p class="eyebrow">{{ text('Made for every move', 'हर ज़रूरत के लिए') }}</p>
            <h2>{{ text('Start with what', 'शुरुआत करें') }}<br>{{ text('you need.', 'अपनी ज़रूरत से।') }}</h2></div>
          <p class="section-aside">{{ text('From your first apartment to a few nights in a new city, find a stay that fits your journey.',
            'पहले अपार्टमेंट से नए शहर में कुछ रातों के प्रवास तक—अपनी यात्रा के मुताबिक ठिकाना चुनें।') }}</p>
        </div>
        <div class="type-grid">
          <a class="type-card type-long" routerLink="/explore">
            <span class="type-index">01 / {{ text('LONG TERM', 'लंबी अवधि') }}</span><span class="type-icon">⌂</span>
            <h3>{{ text('A home for', 'लंबे समय के लिए') }}<br>{{ text('the long run.', 'अपना घर।') }}</h3>
            <span class="type-link">{{ text('Explore monthly rentals', 'मासिक किराये देखें') }} ↗</span>
          </a>
          <a class="type-card type-short" routerLink="/explore">
            <span class="type-index">02 / {{ text('SHORT STAY', 'छोटा प्रवास') }}</span><span class="type-icon">☼</span>
            <h3>{{ text('A good place', 'ठहरने की') }}<br>{{ text('to land.', 'सही जगह।') }}</h3>
            <span class="type-link">{{ text('Find a short stay', 'छोटा प्रवास खोजें') }} ↗</span>
          </a>
          <a class="type-card type-shared" routerLink="/explore">
            <span class="type-index">03 / {{ text('SHARED LIVING', 'साझा आवास') }}</span><span class="type-icon">⌘</span>
            <h3>{{ text('Room to grow,', 'साथ में आगे बढ़ने') }}<br>{{ text('together.', 'की जगह।') }}</h3>
            <span class="type-link">{{ text('See rooms & PGs', 'कमरे और PG देखें') }} ↗</span>
          </a>
        </div>
      </section>

      <section class="host-band">
        <div><p class="eyebrow">{{ text('Have a place to share?', 'क्या आपके पास किराये के लिए जगह है?') }}</p>
          <h2>{{ text('Good tenants.', 'अच्छे किरायेदार।') }}<br>{{ text('Thoughtful tools.', 'काम के टूल।') }}</h2></div>
        <p>{{ text('Bring your listing, enquiries and bookings together. Create a landlord account to get started.',
          'अपनी लिस्टिंग, पूछताछ और बुकिंग एक जगह संभालें। शुरुआत के लिए मकान-मालिक अकाउंट बनाएँ।') }}</p>
        <a class="button button-light" routerLink="/register">{{ text('List your property', 'अपनी प्रॉपर्टी जोड़ें') }} <span>↗</span></a>
      </section>
    </div>
  `
})
export class HomeComponent implements OnInit, OnDestroy {
  private readonly auth = inject(AuthService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly languageService = inject(LanguageService);
  private readonly propertyService = inject(PropertyService);
  private homeCity = '';
  protected readonly language = this.languageService.language;
  protected readonly listingPlaceholders = [1, 2, 3, 4];
  protected readonly allListings = signal<Property[]>([]);
  protected readonly listingsTotal = signal(0);
  protected readonly listingsPage = signal(1);
  protected readonly listingsLoading = signal(true);
  protected readonly listingsError = signal('');
  protected readonly loadingMoreListings = signal(false);
  protected readonly hasMoreListings = computed(() => this.allListings().length < this.listingsTotal());
  protected readonly featuredListings = signal<Property[]>([]);
  protected readonly carouselIndex = signal(0);
  protected readonly carouselFading = signal(false);
  protected readonly featuredLoading = signal(true);
  protected readonly featuredError = signal('');
  protected readonly locationName = signal('');
  protected readonly activeListing = computed(() =>
    this.featuredListings()[this.carouselIndex()] ?? null
  );
  protected readonly carouselProgress = computed(() =>
    this.featuredListings().length === 0
      ? 0
      : ((this.carouselIndex() + 1) / this.featuredListings().length) * 100
  );

  ngOnInit(): void {
    this.loadHomeListings();
    interval(6500)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.moveCarousel(1));
  }

  protected text(english: string, hindi: string): string {
    return this.language() === 'hi' ? hindi : english;
  }

  protected listingContext(property: Property): string {
    const city = this.locationName();
    if (city) {
      return property.isTrending
        ? `${this.text('Trending near', 'आपके पास ट्रेंडिंग')} ${city}`
        : `${this.text('Available near', 'आपके पास उपलब्ध')} ${city}`;
    }

    return property.isTrending
      ? this.text('Trending across India', 'पूरे भारत में ट्रेंडिंग')
      : this.text('Available across India', 'पूरे भारत में उपलब्ध');
  }

  private loadHomeListings(): void {
    const isTenant = this.auth.user()?.roles.includes('Tenant') ?? false;
    const preference$ = isTenant ? this.propertyService.getSearchPreference() : of(null);

    preference$.pipe(
      switchMap((preference) => {
        const city = preference?.city.trim() ?? '';
        this.homeCity = city;
        this.locationName.set(city);
        const filters: PropertyFilters = { city: city || undefined };
        this.loadFeaturedListings(filters);
        return this.propertyService.search({
          ...filters,
          page: 1,
          pageSize: 12
        });
      }),
      takeUntilDestroyed(this.destroyRef)
    ).subscribe({
      next: (result) => {
        this.allListings.set(result.items);
        this.listingsTotal.set(result.total);
        this.listingsPage.set(result.page);
        this.listingsLoading.set(false);
      },
      error: (error: unknown) => {
        const message = getErrorMessage(error);
        this.listingsError.set(message);
        this.listingsLoading.set(false);
      }
    });
  }

  private loadFeaturedListings(filters: PropertyFilters): void {
    this.propertyService.search({ ...filters, page: 1, pageSize: 50 })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (result) => {
          const listings = [...result.items].sort((left, right) =>
            Number(right.isTrending) - Number(left.isTrending) || right.viewCount - left.viewCount
          );
          const trendingListings = listings.filter((listing) => listing.isTrending);
          this.featuredListings.set((trendingListings.length > 0 ? trendingListings : listings).slice(0, 8));
          this.featuredLoading.set(false);
        },
        error: (error: unknown) => {
          this.featuredError.set(getErrorMessage(error));
          this.featuredLoading.set(false);
        }
      });
  }

  protected loadMoreListings(): void {
    if (this.loadingMoreListings() || !this.hasMoreListings()) {
      return;
    }

    const nextPage = this.listingsPage() + 1;
    this.loadingMoreListings.set(true);
    this.listingsError.set('');
    this.propertyService.search({
      city: this.homeCity || undefined,
      page: nextPage,
      pageSize: 12
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (result) => {
        this.allListings.update((listings) => [...listings, ...result.items]);
        this.listingsPage.set(result.page);
        this.listingsTotal.set(result.total);
        this.loadingMoreListings.set(false);
      },
      error: (error: unknown) => {
        this.listingsError.set(getErrorMessage(error));
        this.loadingMoreListings.set(false);
      }
    });
  }

  protected moveCarousel(direction: -1 | 1): void {
    const count = this.featuredListings().length;
    if (count < 2 || this.carouselFading()) {
      return;
    }

    this.carouselFading.set(true);
    timer(220).pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      this.carouselIndex.update((index) => (index + direction + count) % count);
      this.carouselFading.set(false);
    });
  }

  protected toggleLanguage(): void {
    this.languageService.toggle();
  }

  ngOnDestroy(): void {
    this.languageService.reset();
  }

}
