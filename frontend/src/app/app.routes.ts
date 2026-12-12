import { Routes } from '@angular/router';
import { HomeComponent } from './features/home/home.component';
import { PropertySearchComponent } from './features/properties/property-search.component';
import { PropertyDetailComponent } from './features/properties/property-detail.component';
import { AuthPageComponent } from './features/auth/auth-page.component';
import { DashboardComponent } from './features/dashboard/dashboard.component';
import { EmailActionComponent } from './features/auth/email-action.component';
import { ConfirmedTenantComponent } from './features/dashboard/confirmed-tenant.component';
import { authGuard } from './core/auth.guard';

export const routes: Routes = [
  { path: '', component: HomeComponent },
  { path: 'explore', component: PropertySearchComponent },
  { path: 'properties/:id', component: PropertyDetailComponent },
  { path: 'login', component: AuthPageComponent },
  { path: 'register', component: AuthPageComponent },
  { path: 'verify-email', component: EmailActionComponent },
  { path: 'forgot-password', component: EmailActionComponent },
  { path: 'resend-verification', component: EmailActionComponent },
  { path: 'reset-password', component: EmailActionComponent },
  { path: 'dashboard', component: DashboardComponent, canActivate: [authGuard] },
  { path: 'bookings/:id/tenant', component: ConfirmedTenantComponent, canActivate: [authGuard] },
  { path: '**', redirectTo: '' }
];
