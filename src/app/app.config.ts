import {
  ApplicationConfig,
  ErrorHandler,
  Injector,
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
import { ConfigService } from './core/services/config/config.service';
import { BOOK_API, DOMAIN_API, BookApiPort, DomainApiPort } from './core/infrastructure/persistence-api.port';

function bookApiFactory(
  config: ConfigService,
  injector: Injector,
): BookApiPort {
  return config.isGoogleDriveProvider()
    ? Injector.create({ providers: [GoogleDriveBookApiService], parent: injector })
      .get(GoogleDriveBookApiService)
    : Injector.create({ providers: [GASBookAPI], parent: injector }).get(GASBookAPI);
}

function domainApiFactory(
  config: ConfigService,
  injector: Injector,
): DomainApiPort {
  return config.isGoogleDriveProvider()
    ? Injector.create({ providers: [GoogleDriveDomainApiService], parent: injector })
      .get(GoogleDriveDomainApiService)
    : Injector.create({ providers: [GASDomainAPI], parent: injector }).get(GASDomainAPI);
}

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    { provide: ErrorHandler, useClass: GlobalErrorHandler },
    provideRouter(routes),
    provideHttpClient(
      withInterceptors([errorInterceptor]) 
    ),
    { provide: BOOK_API, useFactory: bookApiFactory, deps: [ConfigService, Injector] },
    { provide: DOMAIN_API, useFactory: domainApiFactory, deps: [ConfigService, Injector] },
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
