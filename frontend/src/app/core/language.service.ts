import { Injectable, signal } from '@angular/core';

@Injectable({ providedIn: 'root' })
export class LanguageService {
  readonly language = signal<'en' | 'hi'>('en');

  toggle(): void {
    this.language.update((current) => current === 'en' ? 'hi' : 'en');
  }

  reset(): void {
    this.language.set('en');
  }
}
