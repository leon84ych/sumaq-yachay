import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { DocumentationService } from './documentation.service';

describe('DocumentationService', () => {
  let service: DocumentationService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(DocumentationService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('uses menu labels in configured order independently of ASCII filenames', () => {
    service.entries('es').subscribe((entries) => {
      expect(entries.map((entry) => entry.title)).toEqual(['Catálogo', 'Configuración', 'Acerca de']);
      expect(entries.map((entry) => entry.file)).toEqual(['Z.md', '10_Configuracion.md', 'A.md']);
      expect(entries.map((entry) => entry.route)).toEqual(['000', '001', '002']);
    });
    http.expectOne('docs/manuals.json').flush({
      en: [{ file: 'About.md', menu: 'About' }],
      es: [
        { file: 'Z.md', menu: 'Catálogo' },
        { file: '10_Configuracion.md', menu: 'Configuración' },
        { file: 'A.md', menu: 'Acerca de' },
      ],
    });
  });

  it('reports invalid filenames or missing menu labels', () => {
    for (const entry of [
      { file: '../invalid.md', menu: 'Invalid' },
      { file: 'Configuración.md', menu: 'Configuración' },
      { file: 'Valid.md', menu: ' ' },
    ]) {
      service.entries('es').subscribe({
        next: () => { throw new Error('Expected invalid entry error'); },
        error: (error) => expect(error.message).toContain('Invalid manual entry'),
      });
      http.expectOne('docs/manuals.json').flush({ en: [], es: [entry] });
    }
  });

  it('loads public Markdown and renders headings, lists, and links', () => {
    service.document('en', 'Configuration.md').subscribe((html) => {
      expect(html).toContain('<h1>Configuration</h1>');
      expect(html).toContain('<li>Open settings</li>');
      expect(html).toContain('<a href="https://example.com">Source</a>');
    });
    http.expectOne('docs/en/manual/Configuration.md')
      .flush('# Configuration\n\n- Open settings\n\n[Source](https://example.com)');
  });

  it('propagates unavailable documents to the viewer error state', () => {
    service.document('es', 'Acerca_de.md').subscribe({
      next: () => { throw new Error('Expected request failure'); },
      error: (error) => expect(error.status).toBe(404),
    });
    http.expectOne('docs/es/manual/Acerca_de.md')
      .flush('Missing', { status: 404, statusText: 'Not Found' });
  });
});