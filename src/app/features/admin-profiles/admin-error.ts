import { HttpErrorResponse } from '@angular/common/http';
import { backendErrorKey } from '../../core/infrastructure/be-api/be-feature-error';

export function adminErrorKey(error: unknown): string {
  if (error instanceof HttpErrorResponse && error.status === 409) {
    const code: unknown = error.error?.code;
    if (code === 'PROFILE_EXISTS') return 'ADMIN.PROFILE_EXISTS';
    if (code === 'USERNAME_UNAVAILABLE') return 'ADMIN.USERNAME_UNAVAILABLE';
  }
  return backendErrorKey(error);
}

export function isStatus(error: unknown, ...statuses: number[]): boolean {
  return error instanceof HttpErrorResponse && statuses.includes(error.status);
}
