import { InjectionToken } from '@angular/core';
import { environment } from '../../../../environments/environment';

export const USE_BACKEND_DOMAIN_API = new InjectionToken<boolean>('USE_BACKEND_DOMAIN_API', {
  providedIn: 'root',
  factory: () => !!environment.backendApiUrl,
});
