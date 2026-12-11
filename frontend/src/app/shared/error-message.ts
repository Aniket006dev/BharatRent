import { HttpErrorResponse } from '@angular/common/http';

export function getErrorMessage(error: unknown): string {
  if (error instanceof HttpErrorResponse) {
    if (typeof error.error?.message === 'string') {
      return error.error.message;
    }
    if (typeof error.error?.detail === 'string') {
      return error.error.detail;
    }
    const validationErrors = error.error?.errors;
    if (validationErrors && typeof validationErrors === 'object') {
      for (const messages of Object.values(validationErrors as Record<string, unknown>)) {
        if (Array.isArray(messages)) {
          const message = messages.find((item): item is string => typeof item === 'string');
          if (message) {
            return message;
          }
        }
      }
    }
    if (typeof error.error?.title === 'string') {
      return error.error.title;
    }
    if (error.status === 0) {
      return 'Could not reach BharatRent API. Start the backend and try again.';
    }
    return `Request failed (${error.status}). Please try again.`;
  }
  return 'Something went wrong. Please try again.';
}
