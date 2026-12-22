import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TranslocoService, TranslocoTestingModule } from '@jsverse/transloco';
import en from '../../../../../../public/i18n/en.json';
import es from '../../../../../../public/i18n/es.json';
import { PassageRecord } from '../../passages/model/passages-model';
import { ReaderComponent } from './reader.component';

const passage: PassageRecord = {
  id: 'p1',
  bookId: 'book-1',
  bookRow: 7,
  itemRow: 3,
  title: 'A title',
  passageText: 'word '.repeat(450).trim(),
  book: 'Book One',
  author: 'Author One',
  page: '12',
  tags: ['#memory'],
  syncStatus: 'synced',
  contributor: 'admin@example.com',
};

describe('ReaderComponent', () => {
  let fixture: ComponentFixture<ReaderComponent>;
  let component: ReaderComponent;

  beforeEach(() => {
    document.body.style.overflow = '';
    TestBed.configureTestingModule({
      imports: [
        TranslocoTestingModule.forRoot({
          langs: { en, es },
          translocoConfig: {
            availableLangs: ['en', 'es'],
            defaultLang: 'en',
            reRenderOnLangChange: true,
          },
        }),
      ],
    });
    fixture = TestBed.createComponent(ReaderComponent);
    fixture.componentRef.setInput('entry', passage);
    fixture.componentRef.setInput('text', passage.passageText);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('renders the passage title, author, book, page and tags', () => {
    const text: string = fixture.nativeElement.textContent;

    expect(fixture.nativeElement.querySelector('h1').textContent).toBe('A title');
    expect(text).toContain('Author One');
    expect(text).toContain('Book One');
    expect(text).toContain('Page 12');
    expect(fixture.nativeElement.querySelectorAll('.passage-tag')).toHaveLength(1);
  });

  it('renders Markdown formatting in the reader', () => {
    fixture.componentRef.setInput(
      'text',
      '## Heading\n\n- first\n- second\n\n<script>alert(1)</script>',
    );
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.reader-text h2').textContent).toBe('Heading');
    expect(fixture.nativeElement.querySelectorAll('.reader-text li')).toHaveLength(2);
    expect(fixture.nativeElement.querySelector('.reader-text script')).toBeNull();
  });

  it('updates the page label when the language changes and hides missing pages', () => {
    TestBed.inject(TranslocoService).setActiveLang('es');
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Página 12');

    fixture.componentRef.setInput('entry', { ...passage, page: undefined });
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).not.toContain('Página');
  });

  it('locks body scrolling while open and restores it on destroy', () => {
    expect(document.body.style.overflow).toBe('hidden');

    fixture.destroy();

    expect(document.body.style.overflow).toBe('');
  });

  it('clamps the font size between 100% and 200%', () => {
    component.adjustReaderFontSize(-0.5);
    expect(component.readerFontSizePercent()).toBe(100);

    component.adjustReaderFontSize(5);
    expect(component.readerFontSizePercent()).toBe(200);
  });

  it('toggles justification and theme', () => {
    component.toggleReaderJustification();
    expect(component.readerJustified()).toBe(true);

    component.toggleReaderTheme();
    expect(component.readerTheme()).toBe('dark');
  });

  it('estimates reading time from 200 words per minute', () => {
    expect(component.estimateReadingMinutes(passage.passageText)).toBe(3);
    expect(component.estimateReadingMinutes('')).toBe(1);
  });

  it('copies the passage text and reports the status', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { clipboard: { writeText } });

    await component.copyText();

    expect(writeText).toHaveBeenCalledWith(passage.passageText);
    expect(component.copyStatus()).toBe('copied');
    vi.unstubAllGlobals();
  });

  it('reports a copy failure', async () => {
    vi.stubGlobal('navigator', {
      clipboard: { writeText: vi.fn().mockRejectedValue(new Error('denied')) },
    });

    await component.copyText();

    expect(component.copyStatus()).toBe('error');
    vi.unstubAllGlobals();
  });

  it('uses note text and localized note copy feedback', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    fixture.componentRef.setInput('text', 'A note');
    fixture.componentRef.setInput('copyLabelKey', 'DOMAINS.NOTES.COPY_TEXT');
    fixture.componentRef.setInput('copiedLabelKey', 'DOMAINS.NOTES.COPIED');
    fixture.componentRef.setInput('copyFailedLabelKey', 'DOMAINS.NOTES.COPY_FAILED');
    TestBed.inject(TranslocoService).setActiveLang('es');
    fixture.detectChanges();
    expect(
      fixture.nativeElement.querySelector('.reader-copy-button').getAttribute('aria-label'),
    ).toBe('Copiar nota');

    await component.copyText();
    fixture.detectChanges();
    expect(writeText).toHaveBeenCalledWith('A note');
    expect(fixture.nativeElement.querySelector('.reader-copy-feedback').textContent).toContain(
      'Nota copiada',
    );
    vi.unstubAllGlobals();
  });

  it('updates reading progress while scrolling', () => {
    const container = { scrollHeight: 1000, clientHeight: 500, scrollTop: 250 };

    component.updateReadingProgress({ target: container } as unknown as Event);

    expect(component.readingProgress()).toBe(50);
  });

  it('emits closeRequested on Escape and from the close button', () => {
    const closed = vi.fn();
    component.closeRequested.subscribe(closed);

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    fixture.nativeElement.querySelector('.reader-close-button').click();

    expect(closed).toHaveBeenCalledTimes(2);
  });
});
