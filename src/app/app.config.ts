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
import { GASBookAPI } from './core/infrastructure/gas/gas-book-api.service';
import { GASDomainAPI } from './core/infrastructure/gas/gas-domain-api.service';
import { GoogleDriveBookApiService } from './core/infrastructure/google-drive/google-book-api.service';
import { GoogleDriveDomainApiService } from './core/infrastructure/google-drive/google-domain-api.service';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    { provide: ErrorHandler, useClass: GlobalErrorHandler },
    provideRouter(routes),
    provideHttpClient(
      withInterceptors([errorInterceptor]) 
    ),
    { provide: GASBookAPI, useClass: GoogleDriveBookApiService },
    { provide: GASDomainAPI, useClass: GoogleDriveDomainApiService },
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
