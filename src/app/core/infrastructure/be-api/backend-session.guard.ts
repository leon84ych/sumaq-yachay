import { inject } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { CanActivateFn, Router } from '@angular/router';
import { TranslocoService } from '@jsverse/transloco';
import { GlobalMessageService } from '../../services/global-message.service';
import { BeAuthApiService } from './be-auth-api.service';

export const backendSessionGuard: CanActivateFn = async (route) => {
  const auth = inject(BeAuthApiService);
  const router = inject(Router);
  const messages = inject(GlobalMessageService);
  const translations = inject(TranslocoService);
  const redirect = () => router.parseUrl('/catalog');
  if (!auth.enabled) {
    messages.showError(translations.translate('BACKEND_ACCESS.UNAVAILABLE'));
    return redirect();
  }
  try {
    const user = await auth.refreshSession();
    if (!user) {
      messages.showError(translations.translate('BACKEND_ACCESS.AUTH'));
      return redirect();
    }
    if (route.data['adminOnly'] && user.role !== 'ADMIN') {
      messages.showError(translations.translate('BACKEND_ACCESS.FORBIDDEN'));
      return redirect();
    }
    return true;
  } catch (error) {
    console.error('Failed to verify backend session:', error);
    messages.showError(translations.translate(
      error instanceof HttpErrorResponse && error.status === 403
        ? 'BACKEND_ACCESS.FORBIDDEN'
        : 'BACKEND_ACCESS.ERROR',
    ));
    return redirect();
  }
};
