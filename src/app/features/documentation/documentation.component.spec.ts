import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { TranslocoService, TranslocoTestingModule } from '@jsverse/transloco';
import { BehaviorSubject } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { DocumentationComponent } from './documentation.component';

describe('DocumentationComponent', () => {
  let fixture: ComponentFixture<DocumentationComponent>;
  let http: HttpTestingController;
  let params: BehaviorSubject<ReturnType<typeof convertToParamMap>>;
  const index = {
    en: [
      { file: 'About.md', menu: 'About' },
      { file: 'Configuration.md', menu: 'Configuration' },
      { file: 'About_Me.md', menu: 'About Me' },
    ],
    es: [
      { file: 'Sobre_Sumaq_Yachay.md', menu: 'Sobre Sumaq Yachay' },
      { file: 'Configuracion.md', menu: 'Configuración' },
      { file: 'Sobre_Mi.md', menu: 'Sobre mí' },
    ],
  };

  beforeEach(async () => {
    params = new BehaviorSubject(convertToParamMap({ manual: '001' }));
    await TestBed.configureTestingModule({
      imports: [DocumentationComponent, TranslocoTestingModule.forRoot({
        langs: { en: {}, es: {} },
        translocoConfig: { availableLangs: ['en', 'es'], defaultLang: 'en' },
      })],
      providers: [
        provideHttpClient(), provideHttpClientTesting(), provideRouter([]),
        { provide: ActivatedRoute, useValue: { paramMap: params } },
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(DocumentationComponent);
    fixture.detectChanges();
  });

  afterEach(() => http.verify());

  it('renders the selected page and sanitizes unsafe Markdown HTML', () => {
    http.expectOne('docs/manuals.json').flush(index);
    http.expectOne('docs/en/manual/Configuration.md')
      .flush('# Configuration\n\n<img src="missing" onerror="alert(1)">');
    fixture.detectChanges();
    const article: HTMLElement = fixture.nativeElement.querySelector('article');
    expect(article.querySelector('h1')?.textContent).toBe('Configuration');
    expect(article.querySelector('img')?.hasAttribute('onerror')).toBe(false);
    expect(fixture.nativeElement.querySelector('[aria-current="page"]').textContent.trim())
      .toBe('Configuration');
  });

  it('keeps the numeric topic when changing language and cancels stale content', () => {
    http.expectOne('docs/manuals.json').flush(index);
    const previous = http.expectOne('docs/en/manual/Configuration.md');
    TestBed.inject(TranslocoService).setActiveLang('es');
    expect(previous.cancelled).toBe(true);
    http.expectOne('docs/manuals.json').flush(index);
    http.expectOne('docs/es/manual/Configuracion.md').flush('# Configuración');
    expect(fixture.componentInstance.state().selected?.route).toBe('001');
    expect(fixture.componentInstance.state().language).toBe('es');
  });

  it('opens the author page from the menu and keeps it selected when changing language', () => {
    http.expectOne('docs/manuals.json').flush(index);
    http.expectOne('docs/en/manual/Configuration.md').flush('# Configuration');
    fixture.detectChanges();
    const links: HTMLAnchorElement[] = Array.from(fixture.nativeElement.querySelectorAll('nav a'));
    expect(links.map((link) => link.textContent?.trim())).toEqual([
      'About', 'Configuration', 'About Me',
    ]);
    expect(links[2].getAttribute('href')).toBe('/documentation/002');

    params.next(convertToParamMap({ manual: '002' }));
    http.expectOne('docs/manuals.json').flush(index);
    http.expectOne('docs/en/manual/About_Me.md').flush('# Hello');
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[aria-current="page"]').textContent.trim()).toBe('About Me');
    expect(fixture.nativeElement.querySelector('article h1').textContent).toBe('Hello');

    TestBed.inject(TranslocoService).setActiveLang('es');
    http.expectOne('docs/manuals.json').flush(index);
    http.expectOne('docs/es/manual/Sobre_Mi.md').flush('# Hola');
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[aria-current="page"]').textContent.trim()).toBe('Sobre mí');
    expect(fixture.nativeElement.querySelector('article h1').textContent).toBe('Hola');
  });

  it('retries failed document loads', () => {
    http.expectOne('docs/manuals.json').flush(index);
    http.expectOne('docs/en/manual/Configuration.md')
      .flush('Unavailable', { status: 503, statusText: 'Unavailable' });
    expect(fixture.componentInstance.state().error).toBe(true);
    fixture.componentInstance.retry();
    http.expectOne('docs/manuals.json').flush(index);
    http.expectOne('docs/en/manual/Configuration.md').flush('# Configuration');
    expect(fixture.componentInstance.state().error).toBe(false);
  });

  it('handles a missing topic and an empty index without requesting a document', () => {
    http.expectOne('docs/manuals.json').flush({ en: [{ file: 'About.md', menu: 'About' }], es: [] });
    expect(fixture.componentInstance.state().missing).toBe(true);
    TestBed.inject(TranslocoService).setActiveLang('es');
    http.expectOne('docs/manuals.json').flush({ en: [{ file: 'About.md', menu: 'About' }], es: [] });
    expect(fixture.componentInstance.state().entries).toEqual([]);
    expect(fixture.componentInstance.state().missing).toBe(false);
  });
});