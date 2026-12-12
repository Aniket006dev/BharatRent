import { Component, inject } from '@angular/core';
import { RouterLink, RouterOutlet } from '@angular/router';
import { AuthService } from './core/auth.service';
import { LanguageService } from './core/language.service';

@Component({
  selector: 'app-root',
  imports: [RouterLink, RouterOutlet],
  template: `
    <header class="site-header" [class.language-hi]="language() === 'hi'">
      <a class="brand" routerLink="/" aria-label="BharatRent home">
        <span class="brand-mark">b</span>
        <span>Bharat<span class="brand-light">Rent</span></span>
      </a>
      <nav class="main-nav" aria-label="Main navigation">
        <a routerLink="/" fragment="all-listings">{{ text('Explore stays', 'रहने की जगहें') }}</a>
        @if (auth.user()) {
          <a routerLink="/dashboard">{{ text('My account', 'मेरा अकाउंट') }}</a>
          <button class="nav-action" type="button" (click)="auth.logout()">{{ text('Sign out', 'लॉग आउट') }}</button>
        } @else {
          <a routerLink="/login">{{ text('Log in', 'लॉग इन') }}</a>
          <a class="nav-cta" routerLink="/register">{{ text('Get started', 'शुरू करें') }} <span aria-hidden="true">↗</span></a>
        }
      </nav>
    </header>
    <main>
      <router-outlet />
    </main>
    <footer class="site-footer" [class.language-hi]="language() === 'hi'">
      <a class="brand footer-brand" routerLink="/">
        <span class="brand-mark">b</span><span>Bharat<span class="brand-light">Rent</span></span>
      </a>
      <span>{{ text('Find a place to feel at home.', 'अपने घर जैसा ठिकाना खोजें।') }}</span>
      <span>{{ text('Built for renters across India.', 'भारत के किरायेदारों के लिए।') }}</span>
    </footer>
  `
})
export class App {
  protected readonly auth = inject(AuthService);
  protected readonly language = inject(LanguageService).language;

  protected text(english: string, hindi: string): string {
    return this.language() === 'hi' ? hindi : english;
  }
}
