import { HttpInterceptorFn } from '@angular/common/http';
import { API_URL } from './api';

export const authInterceptor: HttpInterceptorFn = (request, next) => {
  if (!request.url.startsWith(`${API_URL}/`)) {
    return next(request);
  }
  const token = localStorage.getItem('bharatrent.token');
  if (!token) {
    return next(request);
  }

  return next(request.clone({ setHeaders: { Authorization: `Bearer ${token}` } }));
};
