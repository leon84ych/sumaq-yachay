import { HttpErrorResponse } from '@angular/common/http';
import { backendErrorKey } from '../../../core/infrastructure/be-api/be-feature-error';

export function adminErrorKey(error: unknown): string {
  if (error instanceof HttpErrorResponse) {
    const code: unknown = error.error?.code;
    if (error.status === 409) {
      if (code === 'USERNAME_UNAVAILABLE') return 'ADMIN.USERNAME_UNAVAILABLE';
      if (code === 'VERSION_CONFLICT') return 'ADMIN.VERSION_CONFLICT';
    }
    if (error.status === 400 && code === 'MALFORMED_REQUEST') {
      return 'ADMIN.MALFORMED_REQUEST';
    }
  }
  return backendErrorKey(error);
}

export function isStatus(error: unknown, ...statuses: number[]): boolean {
  return error instanceof HttpErrorResponse && statuses.includes(error.status);
}

export function adminServerMessage(error: unknown): string {
  if (!(error instanceof HttpErrorResponse) || ![400, 409].includes(error.status)) return '';
  const message: unknown = error.error?.message;
  return typeof message === 'string' ? message : '';
}
