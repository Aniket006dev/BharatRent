import { Component, inject } from '@angular/core';
import { RouterLink, RouterOutlet } from '@angular/router';
import { AuthService } from './core/auth.service';

@Component({
  selector: 'app-root',
  imports: [RouterLink, RouterOutlet],
  template: `
    <header class="site-header">
      <a class="brand" routerLink="/" aria-label="BharatRent home">
        <span class="brand-mark">b</span>
        <span>Bharat<span class="brand-light">Rent</span></span>
      </a>
      <nav class="main-nav" aria-label="Main navigation">
        <a routerLink="/explore">Explore stays</a>
        @if (auth.user()) {
          <a routerLink="/dashboard">My account</a>
          <button class="nav-action" type="button" (click)="auth.logout()">Sign out</button>
        } @else {
          <a routerLink="/login">Log in</a>
          <a class="nav-cta" routerLink="/register">Get started <span aria-hidden="true">↗</span></a>
        }
      </nav>
    </header>
    <main>
      <router-outlet />
    </main>
    <footer class="site-footer">
      <a class="brand footer-brand" routerLink="/">
        <span class="brand-mark">b</span><span>Bharat<span class="brand-light">Rent</span></span>
      </a>
      <span>Find a place to feel at home.</span>
      <span>Built for renters across India.</span>
    </footer>
  `
})
export class App {
  protected readonly auth = inject(AuthService);
}
