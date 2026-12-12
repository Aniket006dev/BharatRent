import { Component, OnInit, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth.service';
import { getErrorMessage } from '../../shared/error-message';

@Component({
  selector: 'app-auth-page',
  imports: [ReactiveFormsModule, RouterLink],
  template: `
    <section class="auth-page">
      <div class="auth-aside">
        <p class="eyebrow">BharatRent / {{ isRegister() ? 'Create account' : 'Welcome back' }}</p>
        <h1>{{ isRegister() ? 'A new place to start.' : 'Good to have you back.' }}</h1>
        <p>Find your next home, keep your plans in one place, and make the move with a little more confidence.</p>
        <span class="auth-aside-mark">⌂</span>
      </div>
      <div class="auth-form-wrap">
        <p class="eyebrow">{{ isRegister() ? 'Let’s get to know you' : 'Your BharatRent account' }}</p>
        <h2>{{ isRegister() ? 'Create your account' : 'Log in' }}</h2>
        <p class="auth-switch">{{ isRegister() ? 'Already have an account?' : 'New to BharatRent?' }}
          <a [routerLink]="isRegister() ? '/login' : '/register'" queryParamsHandling="preserve">
            {{ isRegister() ? 'Log in' : 'Create an account' }}
          </a>
        </p>
        @if (error()) { <p class="notice notice-error" role="alert">{{ error() }}</p> }
        @if (success()) {
          <p class="notice notice-success" role="status">{{ success() }}
            <a routerLink="/resend-verification">Request another verification email</a>
          </p>
        } @else {
        <form [formGroup]="form" (ngSubmit)="submit()" class="auth-form">
          @if (isRegister()) {
            <label>Full name<input formControlName="fullName" autocomplete="name" placeholder="Your name"></label>
            <label>Phone number<input formControlName="phoneNumber" autocomplete="tel" placeholder="+91"></label>
            <fieldset class="role-options">
              <legend>I want to use BharatRent as</legend>
              <label class="role-option">
                <input type="checkbox" [checked]="tenantRole()" (change)="setRole('Tenant', $event)">
                A tenant — find and book a place
              </label>
              <label class="role-option">
                <input type="checkbox" [checked]="landlordRole()" (change)="setRole('Landlord', $event)">
                A landlord — list a property
              </label>
            </fieldset>
          }
          <label>Email address
            <input formControlName="email" type="email" autocomplete="email" placeholder="you@example.com">
            @if (form.controls.email.touched && form.controls.email.invalid) {
              <span class="field-error">Enter a valid email address.</span>
            }
          </label>
          <label>Password
            <input formControlName="password" type="password"
              [attr.autocomplete]="isRegister() ? 'new-password' : 'current-password'"
              [placeholder]="isRegister() ? 'At least 10 characters' : 'Your password'">
            @if (isRegister()) { <span class="field-hint">Use uppercase, lowercase, a number, and a symbol.</span> }
            @if (isRegister() && form.controls.password.touched && form.controls.password.invalid) {
              <span class="field-error">Password does not meet the requirements.</span>
            }
          </label>
          <button class="button button-primary auth-submit" type="submit"
            [disabled]="form.invalid || loading() || (isRegister() && !tenantRole() && !landlordRole())">
            {{ loading() ? 'Please wait…' : isRegister() ? 'Create account' : 'Log in' }} <span>↗</span>
          </button>
        </form>
        @if (!isRegister()) {
          <p class="auth-switch">
            <a routerLink="/forgot-password" queryParamsHandling="preserve">Forgot your password?</a>
          </p>
        }
        <p class="privacy-note">Your personal information stays private and is only shared when needed to manage your rental.</p>
        }
      </div>
    </section>
  `
})
export class AuthPageComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly auth = inject(AuthService);
  protected readonly isRegister = signal(false);
  protected readonly loading = signal(false);
  protected readonly error = signal('');
  protected readonly success = signal('');
  protected readonly tenantRole = signal(true);
  protected readonly landlordRole = signal(false);
  protected readonly form = inject(FormBuilder).nonNullable.group({
    fullName: ['', [Validators.required, Validators.minLength(2)]],
    phoneNumber: ['', [Validators.required, Validators.minLength(8)]],
    email: ['', [Validators.required, Validators.email, Validators.maxLength(254)]],
    password: ['', Validators.required]
  });

  ngOnInit(): void {
    this.route.url.subscribe((segments) => {
      const registering = segments[0]?.path === 'register';
      this.isRegister.set(registering);
      this.success.set('');
      this.error.set('');
      const nameControl = this.form.controls.fullName;
      const phoneControl = this.form.controls.phoneNumber;
      const passwordControl = this.form.controls.password;
      if (registering) {
        nameControl.setValidators([Validators.required, Validators.minLength(2)]);
        phoneControl.setValidators([Validators.required, Validators.minLength(8)]);
        passwordControl.setValidators([
          Validators.required,
          Validators.minLength(10),
          Validators.maxLength(100),
          Validators.pattern(/^(?=.*[a-z])(?=.*[A-Z])(?=.*[0-9])(?=.*[^a-zA-Z0-9]).{10,100}$/)
        ]);
      } else {
        nameControl.clearValidators();
        phoneControl.clearValidators();
        passwordControl.setValidators([Validators.required]);
      }
      nameControl.updateValueAndValidity();
      phoneControl.updateValueAndValidity();
      passwordControl.updateValueAndValidity();
    });
  }

  protected submit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.loading.set(true);
    this.error.set('');
    this.success.set('');
    const values = this.form.getRawValue();
    if (this.isRegister()) {
      this.auth.register({
        ...values,
        roles: [
          ...(this.tenantRole() ? (['Tenant'] as const) : []),
          ...(this.landlordRole() ? (['Landlord'] as const) : [])
        ]
      }).subscribe({
        next: (response) => {
          this.loading.set(false);
          this.success.set(response.message);
        },
        error: (error: unknown) => {
          this.error.set(getErrorMessage(error));
          this.loading.set(false);
        }
      });
      return;
    }

    this.auth.login(values.email, values.password).subscribe({
      next: () => {
        this.loading.set(false);
        const returnUrl = this.route.snapshot.queryParamMap.get('returnUrl');
        const destination = returnUrl?.startsWith('/') && !returnUrl.startsWith('//')
          ? returnUrl
          : '/dashboard';
        void this.router.navigateByUrl(destination);
      },
      error: (error: unknown) => {
        this.error.set(getErrorMessage(error));
        this.loading.set(false);
      }
    });
  }

  protected setRole(role: 'Tenant' | 'Landlord', event: Event): void {
    const selected = (event.target as HTMLInputElement).checked;
    if (role === 'Tenant') {
      this.tenantRole.set(selected);
    } else {
      this.landlordRole.set(selected);
    }
  }
}
