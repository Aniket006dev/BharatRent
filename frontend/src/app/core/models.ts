export interface User {
  id: string;
  fullName: string;
  email: string;
  phoneNumber: string;
  emailVerified: boolean;
  roles: ('Tenant' | 'Landlord')[];
  profileImageUrl: string | null;
  viewAlertsSubscribed: boolean;
}

export interface AuthResponse {
  token: string;
  user: User;
}

export interface Property {
  id: string;
  landlordId: string;
  landlordName: string;
  landlordProfileImageUrl: string | null;
  title: string;
  description: string;
  propertyType: string;
  address: string;
  city: string;
  state: string;
  pinCode: string;
  imageUrl: string | null;
  monthlyRent: number;
  dailyRent: number;
  securityDeposit: number;
  maxOccupancy: number;
  availableFrom: string;
  status: string;
  amenities?: string[] | null;
  viewCount: number;
  activeSearchCount: number;
  activePriorityRequestCount: number;
  isTrending: boolean;
  localAverageMonthlyRent: number | null;
  pricingSuggestion: string | null;
}

export interface PropertyPage {
  items: Property[];
  page: number;
  pageSize: number;
  total: number;
}

export interface PropertyUnavailableRange {
  checkInDate: string;
  checkOutDate: string;
}

export interface PropertyAvailability {
  propertyId: string;
  unavailableRanges: PropertyUnavailableRange[];
}

export interface Booking {
  id: string;
  propertyId: string;
  propertyTitle: string;
  tenantId: string;
  tenantName: string;
  checkInDate: string;
  checkOutDate: string;
  totalAmount: number;
  status: string;
  rentalDurationMonths: number | null;
  tenantEmail: string | null;
  tenantPhoneNumber: string | null;
  tenantProfileImageUrl: string | null;
  createdAt: string;
}

export interface ConfirmedTenantDetails {
  bookingId: string;
  propertyId: string;
  propertyTitle: string;
  tenantName: string;
  tenantProfileImageUrl: string | null;
  tenantEmail: string | null;
  tenantEmailVerified: boolean;
  tenantPhoneNumber: string | null;
  checkInDate: string;
  checkOutDate: string;
  confirmedAt: string | null;
  status: string;
}

export interface ListingInsights {
  propertyId: string;
  viewCount: number;
  activeSearchCount: number;
  activePriorityRequestCount: number;
  pendingBookingCount: number;
  localAverageMonthlyRent: number | null;
  suggestedMonthlyRent: number | null;
  suggestion: string;
  priorityRequests: {
    tenantName: string;
    requestedAt: string;
    expiresAt: string;
  }[];
}

export interface SearchPreference {
  city: string;
  propertyType: string | null;
  maxMonthlyRent: number | null;
  needs: string;
  updatedAtUtc: string;
}

export interface PriorityRequest {
  id: string;
  propertyId: string;
  status: string;
  position: number;
  expiresAtUtc: string;
  isNewRequest: boolean;
  emailSent: boolean;
}

export interface BookingDocument {
  id: string;
  fileName: string;
  uploadedAtUtc: string;
}

export interface BookingDocumentDownload {
  url: string;
}
