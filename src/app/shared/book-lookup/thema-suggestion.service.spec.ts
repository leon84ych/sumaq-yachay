import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { ThemaService } from '../thema/thema.service';
import { ThemaSuggestionService } from './thema-suggestion.service';

describe('ThemaSuggestionService', () => {
  it('returns the top three bilingual matches without selecting one', async () => {
    TestBed.configureTestingModule({
      providers: [
        {
          provide: ThemaService,
          useValue: {
            searchIndex: async () => [
              {
                code: 'FBA',
                label: 'Modern fiction',
                searchText: 'Ficcion moderna novel narrative',
              },
              { code: 'FB', label: 'Fiction', searchText: 'Ficción novel' },
              {
                code: 'FBC',
                label: 'Classic fiction',
                searchText: 'Clásicos clásica fiction narrative',
              },
              { code: 'PDZ', label: 'Teaching mathematics', searchText: 'Matemáticas educación' },
            ],
          },
        },
      ],
    });
    const service = TestBed.inject(ThemaSuggestionService);

    const suggestions = await service.suggest('A modern fiction novel about narrative traditions', [
      'Ficción',
    ]);

    expect(suggestions).toHaveLength(3);
    expect(suggestions.map((value) => value.code)).toEqual(
      expect.arrayContaining(['FBA', 'FB', 'FBC']),
    );
  });
});
