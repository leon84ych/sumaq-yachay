import {
  ApplicationConfig,
  ErrorHandler,
  isDevMode,
  provideBrowserGlobalErrorListeners,
} from '@angular/core';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { provideRouter } from '@angular/router';
import { provideTransloco } from '@jsverse/transloco';

import { routes } from './app.routes';
import { GlobalErrorHandler } from './core/error/global-error.handler';
import { TranslocoHttpLoader } from './core/i18n/transloco-loader';
import { errorInterceptor } from './error/error.intereptor';
import { GoogleDriveBookApiService } from './core/infrastructure/google-drive/google-book-api.service';
import { GoogleDriveDomainApiService } from './core/infrastructure/google-drive/google-domain-api.service';
import { BOOK_API, DOMAIN_API } from './core/infrastructure/persistence-api.port';
import { environment } from '../environments/environment';
import { BeBookApiService } from './core/infrastructure/be-api/be-book-api.service';
import { BeDomainApiService } from './core/infrastructure/be-api/be-domain-api.service';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    { provide: ErrorHandler, useClass: GlobalErrorHandler },
    provideRouter(routes),
    provideHttpClient(withInterceptors([errorInterceptor])),
    GoogleDriveBookApiService,
    BeBookApiService,
    {
      provide: BOOK_API,
      useFactory: (backend: BeBookApiService, drive: GoogleDriveBookApiService) =>
        environment.backendApiUrl ? backend : drive,
      deps: [BeBookApiService, GoogleDriveBookApiService],
    },
    {
      provide: DOMAIN_API,
      useFactory: (backend: BeDomainApiService, drive: GoogleDriveDomainApiService) =>
        environment.backendApiUrl ? backend : drive,
      deps: [BeDomainApiService, GoogleDriveDomainApiService],
    },
    provideTransloco({
      config: {
        availableLangs: ['en', 'es'],
        defaultLang: 'en',
        fallbackLang: 'en',
        reRenderOnLangChange: true,
        prodMode: !isDevMode(),
      },
      loader: TranslocoHttpLoader,
    }),
  ],
};
