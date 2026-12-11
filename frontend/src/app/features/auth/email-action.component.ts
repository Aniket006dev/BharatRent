import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth.service';
import { getErrorMessage } from '../../shared/error-message';

type EmailAction = 'verify-email' | 'forgot-password' | 'resend-verification' | 'reset-password';

@Component({
  selector: 'app-email-action',
  imports: [ReactiveFormsModule, RouterLink],
  template: `
    <section class="auth-page">
      <div class="auth-aside">
        <p class="eyebrow">BharatRent / Account security</p>
        <h1>Keep your account secure.</h1>
        <p>Verify your email address or securely recover access to your BharatRent account.</p>
        <span class="auth-aside-mark">⌂</span>
      </div>
      <div class="auth-form-wrap">
        <p class="eyebrow">ACCOUNT SUPPORT</p>
        <h2>{{ heading() }}</h2>
        @if (error()) { <p class="notice notice-error" role="alert">{{ error() }}</p> }
        @if (message()) { <p class="notice notice-success" role="status">{{ message() }}</p> }

        @if (mode() === 'verify-email') {
          @if (loading()) { <p class="empty-state" role="status">Verifying your email…</p> }
          @if (verified()) { <p><a routerLink="/login">Continue to log in</a></p> }
          @if (!verified() && !loading()) {
            <p class="auth-switch">You can request a fresh link if this one has expired.
              <a routerLink="/resend-verification">Resend verification email</a>
            </p>
          }
        } @else if (mode() === 'reset-password') {
          @if (!message()) {
            <form [formGroup]="passwordForm" (ngSubmit)="resetPassword()" class="auth-form">
              <label>Email address
                <input formControlName="email" type="email" autocomplete="email">
              </label>
              <label>New password
                <input formControlName="password" type="password" autocomplete="new-password">
                <span class="field-hint">At least 10 characters with uppercase, lowercase, a number, and a symbol.</span>
              </label>
              <label>Confirm new password
                <input formControlName="confirmPassword" type="password" autocomplete="new-password">
              </label>
              @if (passwordForm.controls.confirmPassword.touched && passwordMismatch()) {
                <span class="field-error">Passwords do not match.</span>
              }
              @if (passwordForm.controls.password.touched && passwordForm.controls.password.invalid) {
                <span class="field-error">Password does not meet the requirements.</span>
              }
              <button class="button button-primary auth-submit" type="submit"
                [disabled]="passwordForm.invalid || passwordMismatch() || loading()">
                {{ loading() ? 'Saving…' : 'Set new password' }} <span>↗</span>
              </button>
            </form>
          } @else {
            <p class="auth-switch"><a routerLink="/login">Continue to log in</a></p>
          }
        } @else {
          @if (!message()) {
            <p class="auth-switch">
              {{ mode() === 'forgot-password'
                ? 'Enter your email and we will send password reset instructions if an account exists.'
                : 'Enter the email address you used to register.' }}
            </p>
            <form [formGroup]="emailForm" (ngSubmit)="requestEmail()" class="auth-form">
              <label>Email address
                <input formControlName="email" type="email" autocomplete="email" placeholder="you@example.com">
                @if (emailForm.controls.email.touched && emailForm.controls.email.invalid) {
                  <span class="field-error">Enter a valid email address.</span>
                }
              </label>
              <button class="button button-primary auth-submit" type="submit"
                [disabled]="emailForm.invalid || loading()">
                {{ loading() ? 'Please wait…' : mode() === 'forgot-password' ? 'Send reset link' : 'Send verification link' }}
                <span>↗</span>
              </button>
            </form>
          }
          @if (mode() === 'forgot-password') {
            <p class="auth-switch"><a routerLink="/resend-verification">Resend verification email</a></p>
          } @else {
            <p class="auth-switch"><a routerLink="/forgot-password">Forgot your password?</a></p>
          }
        }

        <p class="auth-switch"><a routerLink="/login">Back to log in</a></p>
      </div>
    </section>
  `
})
export class EmailActionComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly auth = inject(AuthService);
  private readonly formBuilder = inject(FormBuilder);
  protected readonly mode = signal<EmailAction>('forgot-password');
  protected readonly loading = signal(false);
  protected readonly error = signal('');
  protected readonly message = signal('');
  protected readonly verified = signal(false);
  private token = '';
  protected readonly heading = computed(() => {
    switch (this.mode()) {
      case 'verify-email': return 'Verify your email';
      case 'reset-password': return 'Choose a new password';
      case 'resend-verification': return 'Resend verification link';
      default: return 'Reset your password';
    }
  });
  protected readonly emailForm = this.formBuilder.nonNullable.group({
    email: ['', [Validators.required, Validators.email, Validators.maxLength(254)]]
  });
  protected readonly passwordForm = this.formBuilder.nonNullable.group({
    email: ['', [Validators.required, Validators.email, Validators.maxLength(254)]],
    password: ['', [
      Validators.required,
      Validators.minLength(10),
      Validators.maxLength(100),
      Validators.pattern(/^(?=.*[a-z])(?=.*[A-Z])(?=.*[0-9])(?=.*[^a-zA-Z0-9]).{10,100}$/)
    ]],
    confirmPassword: ['', Validators.required]
  });
  protected readonly passwordMismatch = () =>
    this.passwordForm.controls.password.value !== this.passwordForm.controls.confirmPassword.value;

  ngOnInit(): void {
    const action = this.route.snapshot.url[0]?.path;
    if (action === 'verify-email' || action === 'forgot-password' ||
        action === 'resend-verification' || action === 'reset-password') {
      this.mode.set(action);
    }

    const email = this.route.snapshot.queryParamMap.get('email') ?? '';
    this.token = this.route.snapshot.queryParamMap.get('token') ?? '';
    this.emailForm.controls.email.setValue(email);
    this.passwordForm.controls.email.setValue(email);

    if (this.mode() === 'verify-email') {
      this.verifyEmail(email);
    } else if (this.mode() === 'reset-password' && !this.token) {
      this.error.set('This password reset link is invalid or has expired.');
    }
  }

  protected requestEmail(): void {
    if (this.emailForm.invalid) {
      this.emailForm.markAllAsTouched();
      return;
    }

    this.loading.set(true);
    this.error.set('');
    const email = this.emailForm.controls.email.value;
    const request = this.mode() === 'forgot-password'
      ? this.auth.requestPasswordReset(email)
      : this.auth.resendVerification(email);
    request.subscribe({
      next: (response) => {
        this.message.set(response.message);
        this.loading.set(false);
      },
      error: (error: unknown) => this.fail(error)
    });
  }

  protected resetPassword(): void {
    if (this.passwordForm.invalid || this.passwordMismatch() || !this.token) {
      this.passwordForm.markAllAsTouched();
      return;
    }

    this.loading.set(true);
    this.error.set('');
    const { email, password } = this.passwordForm.getRawValue();
    this.auth.resetPassword(email, this.token, password).subscribe({
      next: () => {
        this.message.set('Your password has been updated. You can now log in.');
        this.loading.set(false);
      },
      error: (error: unknown) => this.fail(error)
    });
  }

  private verifyEmail(email: string): void {
    if (!email || !this.token) {
      this.error.set('This verification link is invalid or has expired.');
      return;
    }

    this.loading.set(true);
    this.auth.verifyEmail(email, this.token).subscribe({
      next: () => {
        this.verified.set(true);
        this.message.set('Your email is verified. You can now log in.');
        this.loading.set(false);
      },
      error: (error: unknown) => this.fail(error)
    });
  }

  private fail(error: unknown): void {
    this.error.set(getErrorMessage(error));
    this.loading.set(false);
  }
}
