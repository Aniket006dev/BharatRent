import { HttpClient } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { Observable, tap } from 'rxjs';
import { API_URL } from './api';
import { AuthResponse, User } from './models';

export interface RegistrationResponse {
  message: string;
  emailSent: boolean;
}

export interface MessageResponse {
  message: string;
}

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  readonly user = signal<User | null>(this.readUser());

  login(email: string, password: string): Observable<AuthResponse> {
    return this.http.post<AuthResponse>(`${API_URL}/auth/login`, { email, password }).pipe(
      tap((response) => this.saveSession(response))
    );
  }

  register(data: {
    fullName: string;
    email: string;
    phoneNumber: string;
    password: string;
    roles: ('Tenant' | 'Landlord')[];
  }): Observable<RegistrationResponse> {
    return this.http.post<RegistrationResponse>(`${API_URL}/auth/register`, data);
  }

  verifyEmail(email: string, token: string): Observable<void> {
    return this.http.post<void>(`${API_URL}/auth/verify-email`, { email, token });
  }

  resendVerification(email: string): Observable<MessageResponse> {
    return this.http.post<MessageResponse>(`${API_URL}/auth/resend-verification`, { email });
  }

  requestPasswordReset(email: string): Observable<MessageResponse> {
    return this.http.post<MessageResponse>(`${API_URL}/auth/forgot-password`, { email });
  }

  resetPassword(email: string, token: string, password: string): Observable<void> {
    return this.http.post<void>(`${API_URL}/auth/reset-password`, { email, token, password });
  }

  uploadProfilePhoto(photo: File): Observable<User> {
    const formData = new FormData();
    formData.append('photo', photo);
    return this.http.post<User>(`${API_URL}/profile/photo`, formData).pipe(
      tap((user) => this.saveUser(user))
    );
  }

  setViewAlertsSubscribed(enabled: boolean): Observable<User> {
    return this.http.put<User>(`${API_URL}/profile/view-alerts`, { enabled }).pipe(
      tap((user) => this.saveUser(user))
    );
  }

  updateProfile(profile: Pick<User, 'fullName' | 'phoneNumber'>): Observable<User> {
    return this.http.put<User>(`${API_URL}/profile`, profile).pipe(
      tap((user) => this.saveUser(user))
    );
  }

  logout(): void {
    localStorage.removeItem('bharatrent.token');
    localStorage.removeItem('bharatrent.user');
    this.user.set(null);
  }

  private saveSession(response: AuthResponse): void {
    localStorage.setItem('bharatrent.token', response.token);
    localStorage.setItem('bharatrent.user', JSON.stringify(response.user));
    this.user.set(response.user);
  }

  private readUser(): User | null {
    const stored = localStorage.getItem('bharatrent.user');
    if (!stored) {
      return null;
    }

    try {
      const user = JSON.parse(stored) as Partial<User>;
      if (!user.id || !user.fullName || !Array.isArray(user.roles)) {
        throw new Error('Stored account data is outdated.');
      }
      const roles = user.roles.filter((role) => role === 'Tenant' || role === 'Landlord');
      if (roles.length === 0 || roles.length !== user.roles.length) {
        throw new Error('Stored account roles are invalid.');
      }
      return {
        id: user.id,
        fullName: user.fullName,
        email: user.email ?? '',
        phoneNumber: user.phoneNumber ?? '',
        emailVerified: user.emailVerified ?? true,
        roles,
        profileImageUrl: user.profileImageUrl ?? null,
        viewAlertsSubscribed: user.viewAlertsSubscribed ?? false
      };
    } catch {
      localStorage.removeItem('bharatrent.user');
      localStorage.removeItem('bharatrent.token');
      return null;
    }
  }

  private saveUser(user: User): void {
    localStorage.setItem('bharatrent.user', JSON.stringify(user));
    this.user.set(user);
  }
}
