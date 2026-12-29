import { HttpErrorResponse } from '@angular/common/http';

export function backendErrorKey(error: unknown): string {
  if (error instanceof HttpErrorResponse) {
    if (error.status === 401) return 'BACKEND_ACCESS.AUTH';
    if (error.status === 403) return 'BACKEND_ACCESS.FORBIDDEN';
    if (error.status === 404) return 'BACKEND_ACCESS.NOT_FOUND';
    if (error.status === 409 && error.error?.code === 'DUPLICATE_ISBN') {
      return 'MASTER.DUPLICATE_ISBN';
    }
    if (error.status === 400) return 'BACKEND_ACCESS.INVALID';
  }
  return 'BACKEND_ACCESS.ERROR';
}

export function backendFieldErrors(error: unknown): { field: string; message: string }[] {
  if (!(error instanceof HttpErrorResponse) || !error.error || typeof error.error !== 'object') {
    return [];
  }
  const fields: unknown = error.error.fields;
  if (!fields || typeof fields !== 'object' || Array.isArray(fields)) return [];
  return Object.entries(fields).map(([field, message]) => ({
    field,
    message: Array.isArray(message) ? message.join(', ') : String(message),
  }));
}
