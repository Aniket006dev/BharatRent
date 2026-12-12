import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { API_URL } from './api';
import {
  Booking,
  BookingDocument,
  BookingDocumentDownload,
  ConfirmedTenantDetails,
  ListingInsights,
  PropertyAvailability,
  PriorityRequest,
  Property,
  PropertyPage,
  SearchPreference
} from './models';

export interface PropertyFilters {
  city?: string;
  type?: string;
  minRent?: number | null;
  maxRent?: number | null;
  needs?: string;
  page?: number;
  pageSize?: number;
}

@Injectable({ providedIn: 'root' })
export class PropertyService {
  private readonly http = inject(HttpClient);

  search(filters: PropertyFilters = {}): Observable<PropertyPage> {
    let params = new HttpParams();
    for (const [key, value] of Object.entries(filters)) {
      if (value !== undefined && value !== null && value !== '') {
        params = params.set(key, value.toString());
      }
    }
    return this.http.get<PropertyPage>(`${API_URL}/properties`, { params });
  }

  get(id: string): Observable<Property> {
    return this.http.get<Property>(`${API_URL}/properties/${id}`);
  }

  getListingInsights(id: string): Observable<ListingInsights> {
    return this.http.get<ListingInsights>(`${API_URL}/properties/${id}/insights`);
  }

  getPropertyAvailability(id: string): Observable<PropertyAvailability> {
    return this.http.get<PropertyAvailability>(`${API_URL}/properties/${id}/availability`);
  }

  getConfirmedTenantDetails(bookingId: string): Observable<ConfirmedTenantDetails> {
    return this.http.get<ConfirmedTenantDetails>(`${API_URL}/bookings/${bookingId}/tenant-details`);
  }

  createBooking(
    propertyId: string,
    checkInDate: string,
    rentalDurationMonths: number,
    shareContactWithLandlord: boolean
  ): Observable<Booking> {
    return this.http.post<Booking>(`${API_URL}/bookings`, {
      propertyId,
      checkInDate,
      rentalDurationMonths,
      shareContactWithLandlord
    });
  }

  createPriorityRequest(propertyId: string, shareContactWithLandlord: boolean): Observable<PriorityRequest> {
    return this.http.post<PriorityRequest>(`${API_URL}/properties/${propertyId}/priority`, {
      shareContactWithLandlord
    });
  }

  getSearchPreference(): Observable<SearchPreference | null> {
    return this.http.get<SearchPreference | null>(`${API_URL}/search-preferences/mine`);
  }

  saveSearchPreference(preference: Omit<SearchPreference, 'updatedAtUtc'>): Observable<SearchPreference> {
    return this.http.put<SearchPreference>(`${API_URL}/search-preferences/mine`, preference);
  }

  getBookingDocuments(bookingId: string): Observable<BookingDocument[]> {
    return this.http.get<BookingDocument[]>(`${API_URL}/bookings/${bookingId}/documents`);
  }

  getBookingDocumentDownloadUrl(
    bookingId: string,
    documentId: string
  ): Observable<BookingDocumentDownload> {
    return this.http.get<BookingDocumentDownload>(
      `${API_URL}/bookings/${bookingId}/documents/${documentId}/download`
    );
  }

  uploadBookingDocument(bookingId: string, document: File): Observable<BookingDocument> {
    const formData = new FormData();
    formData.append('document', document);
    return this.http.post<BookingDocument>(`${API_URL}/bookings/${bookingId}/documents`, formData);
  }

  deleteBookingDocument(bookingId: string, documentId: string): Observable<void> {
    return this.http.delete<void>(`${API_URL}/bookings/${bookingId}/documents/${documentId}`);
  }

  getBookings(): Observable<Booking[]> {
    return this.http.get<Booking[]>(`${API_URL}/bookings/mine`);
  }

  getMyListings(): Observable<Property[]> {
    return this.http.get<Property[]>(`${API_URL}/properties/mine`);
  }

  createProperty(property: FormData): Observable<Property> {
    return this.http.post<Property>(`${API_URL}/properties`, property);
  }

  updateProperty(id: string, property: FormData): Observable<Property> {
    return this.http.put<Property>(`${API_URL}/properties/${id}`, property);
  }

  deleteProperty(id: string): Observable<void> {
    return this.http.delete<void>(`${API_URL}/properties/${id}`);
  }

  updateBookingStatus(id: string, action: 'accept' | 'reject' | 'cancel'): Observable<void> {
    return this.http.post<void>(`${API_URL}/bookings/${id}/${action}`, {});
  }
}
