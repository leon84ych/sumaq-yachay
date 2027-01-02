// @vitest-environment jsdom

import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import { LocalDBService } from '../../../shared/local-db/local-db.service';
import { ConfigService } from '../../../core/services/config/config.service';
import { GoogleAuthService } from '../../authentication/services/google-auth-service';
import { IndexRepository } from '../../domain/index/services/index-repository';
import { ConceptRepository } from '../../domain/concepts/services/concepts-repository';
import { QuestionRepository } from '../../domain/questions/services/questions-repository';
import { LearnFeedService, type LearnFeedEntry } from './learn-feed.service';
import { IndexRecord } from '../../domain/index/model/index-model';
import { AllDomainWriteSyncService } from '../../domain/shared/domain-repository/all-domain-write-sync.service';
import { USE_BACKEND_DOMAIN_API } from '../../../core/infrastructure/be-api/be-domain-mode';

describe('LearnFeedService', () => {
  let quoteRows: Record<string, unknown>[];
  let conceptRows: Record<string, unknown>[];
  let characterRows: Record<string, unknown>[];
  let characterRelationRows: Record<string, unknown>[];
  let conceptRelationRows: Record<string, unknown>[];
  let indexRows: Record<string, unknown>[];
  let questionRows: Record<string, unknown>[];
  let noteRows: Record<string, unknown>[];
  let remoteEnabled: boolean;
  let fetchIndex: ReturnType<typeof vi.fn>;
  let fetchConcept: ReturnType<typeof vi.fn>;
  let fetchQuestion: ReturnType<typeof vi.fn>;
  let updateDomainRow: Mock<
    (
      name: string,
      key: [string, string],
      changes: { lastSeen: Date; interval: number },
    ) => Promise<number>
  >;
  let saveDomain: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    TestBed.resetTestingModule();
    quoteRows = Array.from({ length: 21 }, (_, index) => ({
      id: `quote-${index + 1}`,
      bookId: 'book-001',
      bookRow: 1,
      itemRow: index + 2,
      quote: `Quote ${index + 1}`,
      analysis: `Analysis ${index + 1}`,
      tags: ['#sample'],
    }));
    conceptRows = [];
    characterRows = [];
    characterRelationRows = [];
    conceptRelationRows = [];
    indexRows = [];
    questionRows = [];
    noteRows = [];
    remoteEnabled = false;
    fetchIndex = vi.fn(async () => {
      indexRows.push({ id: 'remote', bookId: 'book-001', name: 'Remote entry', tags: [] });
      return [];
    });
    fetchQuestion = vi.fn();
    fetchConcept = vi.fn(async () => {
      conceptRows.push({ id: 'remote', bookId: 'book-001', term: 'Remote entry', tags: [] });
      return [];
    });
    updateDomainRow = vi.fn(async (_name, _key, _changes) => 1);
    saveDomain = vi.fn(async (_domain, record) => record);

    const emptyTable = { toArray: vi.fn().mockResolvedValue([]) };
    TestBed.configureTestingModule({
      providers: [
        { provide: USE_BACKEND_DOMAIN_API, useValue: false },
        LearnFeedService,
        { provide: AllDomainWriteSyncService, useValue: { save: saveDomain } },
        {
          provide: LocalDBService,
          useValue: {
            indexedDB: {
              books: {
                toArray: vi.fn().mockResolvedValue([
                  {
                    id: 'book-001',
                    row: 1,
                    name: 'Book One',
                    author: 'Author One',
                    studying: true,
                  },
                ]),
              },
              indexes: { toArray: vi.fn(async () => indexRows) },
              table: (name: string) => ({
                update: (key: [string, string], changes: { lastSeen: Date; interval: number }) =>
                  updateDomainRow(name, key, changes),
                where: () => ({
                  equals: () => ({
                    filter: (predicate: (row: Record<string, unknown>) => boolean) => ({
                      count: async () =>
                        name === 'concepts' ? conceptRows.filter(predicate).length : 0,
                    }),
                  }),
                }),
              }),
              bookEvents: emptyTable,
              concepts: { toArray: vi.fn().mockImplementation(async () => conceptRows) },
              quotes: { toArray: vi.fn().mockImplementation(async () => quoteRows) },
              passages: emptyTable,
              characters: { toArray: vi.fn().mockImplementation(async () => characterRows) },
              places: emptyTable,
              relations: {
                toArray: vi.fn().mockImplementation(async () => characterRelationRows),
              },
              associations: {
                toArray: vi.fn().mockImplementation(async () => conceptRelationRows),
              },
              glossary: emptyTable,
              notes: { toArray: vi.fn(async () => noteRows) },
              questions: { toArray: vi.fn(async () => questionRows) },
            },
          },
        },
        {
          provide: ConfigService,
          useValue: {
            isLocalSampleDataEnabled: () => false,
            getFeedMaxIntervalDays: () => 32,
          },
        },
        {
          provide: GoogleAuthService,
          useValue: { idToken: () => (remoteEnabled ? 'token' : null) },
        },
        { provide: IndexRepository, useValue: { getDomain: fetchIndex } },
        { provide: QuestionRepository, useValue: { getDomain: fetchQuestion } },
        { provide: ConceptRepository, useValue: { getDomain: fetchConcept } },
      ],
    });
  });

  it('loads random batches of twenty and skips IDs already shown', async () => {
    const service = TestBed.inject(LearnFeedService);
    const firstBatch = await service.loadRandomBatch(new Set());
    const secondBatch = await service.loadRandomBatch(new Set(firstBatch.map((entry) => entry.id)));

    expect(firstBatch).toHaveLength(20);
    expect(secondBatch).toHaveLength(1);
    expect(firstBatch[0]).toMatchObject({ bookName: 'Book One', bookAuthor: 'Author One' });
    expect(new Set([...firstBatch, ...secondBatch].map((entry) => entry.id)).size).toBe(21);
  });

  it('includes notes in the feed and searches their text and tags', async () => {
    quoteRows = [];
    noteRows = [
      {
        id: 'note-1',
        bookId: 'book-001',
        title: 'Thought',
        type: 'Idea',
        text: 'New insight',
        color: '#123456',
        tags: ['#memory'],
      },
    ];
    const service = TestBed.inject(LearnFeedService);
    const notes = await service.loadRandomBatch(new Set(), 20, '#memory');
    expect(notes).toHaveLength(1);
    expect(notes[0]).toMatchObject({
      domain: 'NOTES',
      title: 'Thought',
      body: 'New insight',
      note: 'Idea',
      accentColor: '#123456',
    });
    expect(await service.loadRandomBatch(new Set(), 20, 'insight')).toHaveLength(1);
  });

  it('limits the feed to the chapter only while its book is the single match', async () => {
    quoteRows = quoteRows.slice(0, 3).map((row, index) => ({ ...row, page: String(index + 1) }));
    const service = TestBed.inject(LearnFeedService);
    const chapterOf = (bookId: string) => ({
      record: { bookId } as IndexRecord,
      depth: 1,
      ranges: [{ start: 2, end: 2 }],
    });
    const matchedBookIds = new Set<string>();

    const limited = await service.loadRandomBatch(new Set(), 20, '', {
      chapter: chapterOf('book-001'),
      matchedBookIds,
    });
    expect(limited.map((entry) => entry.title)).toEqual(['Quote 2']);
    expect([...matchedBookIds]).toEqual(['book-001']);
    await expect(
      service.loadRandomBatch(new Set(), 20, '', { chapter: chapterOf('other-book') }),
    ).resolves.toHaveLength(3);
  });

  it('orders a single book batch by first page, leaving entries without one last', async () => {
    quoteRows = ['100', '', '8-30', 'p. 9', '2'].map((page, index) => ({
      ...quoteRows[index],
      page,
    }));
    const batch = await TestBed.inject(LearnFeedService).loadRandomBatch(new Set());

    expect(batch.map((entry) => entry.sourceRow['page'])).toEqual(['2', '8-30', 'p. 9', '100', '']);
  });

  it('records lastSeen for feed entries when they are shown', async () => {
    const entry: LearnFeedEntry = {
      id: 'quote-entry',
      domain: 'QUOTES' as const,
      bookName: 'Book One',
      bookAuthor: 'Author One',
      title: 'Quote',
      body: 'Analysis',
      tags: [],
      sourceRow: { id: 'quote-1', bookId: 'book-001' },
    };

    await TestBed.inject(LearnFeedService).markAsShown([entry]);

    const lastSeen = entry.sourceRow['lastSeen'];
    expect(lastSeen).toBeInstanceOf(Date);
    expect(entry.sourceRow['interval']).toBe(1);
    expect(saveDomain).not.toHaveBeenCalled();
  });

  it('doubles an overdue interval when the item was not reviewed since it was last shown', async () => {
    const entry: LearnFeedEntry = {
      id: 'quote-entry',
      domain: 'QUOTES',
      bookName: 'Book One',
      bookAuthor: 'Author One',
      title: 'Quote',
      body: 'Analysis',
      tags: [],
      sourceRow: {
        id: 'quote-1',
        bookId: 'book-001',
        interval: 4,
        lastSeen: new Date('2026-01-01T00:00:00.000Z'),
      },
    };

    await TestBed.inject(LearnFeedService).markAsShown([entry]);

    expect(entry.sourceRow['interval']).toBe(8);
    expect(saveDomain).not.toHaveBeenCalled();
  });

  it('does not auto-double an overdue interval after the item was reviewed', async () => {
    const lastSeen = new Date('2026-01-01T00:00:00.000Z');
    const entry: LearnFeedEntry = {
      id: 'quote-entry',
      domain: 'QUOTES',
      bookName: 'Book One',
      bookAuthor: 'Author One',
      title: 'Quote',
      body: 'Analysis',
      tags: [],
      sourceRow: {
        id: 'quote-1',
        bookId: 'book-001',
        interval: 4,
        lastSeen,
        lastReview: new Date('2026-01-02T00:00:00.000Z'),
      },
    };

    await TestBed.inject(LearnFeedService).markAsShown([entry]);

    expect(entry.sourceRow['interval']).toBe(4);
    expect(saveDomain).not.toHaveBeenCalled();
  });

  it('filters entries by book, domain, and tags before slicing the batch', async () => {
    quoteRows[0]['tags'] = ['#rare-tag'];
    const service = TestBed.inject(LearnFeedService);

    const byBook = await service.loadRandomBatch(new Set(), 50, 'book one');
    const byAuthor = await service.loadRandomBatch(new Set(), 50, 'author one');
    const byDomain = await service.loadRandomBatch(new Set(), 50, 'quotes');
    const byTag = await service.loadRandomBatch(new Set(), 50, 'rare-tag');
    const noMatches = await service.loadRandomBatch(new Set(), 50, 'missing');

    expect(byBook).toHaveLength(21);
    expect(byAuthor).toHaveLength(21);
    expect(byDomain).toHaveLength(21);
    expect(byTag).toHaveLength(1);
    expect(byTag[0].tags).toContain('#rare-tag');
    expect(noMatches).toHaveLength(0);
  });

  it('includes available relation domains in a batch and searches their full text', async () => {
    conceptRows = [
      { id: 'concept-1', bookId: 'book-001', term: 'Memory' },
      { id: 'concept-2', bookId: 'book-001', term: 'Identity' },
      { id: 'concept-1', bookId: 'another-book', term: 'Wrong name' },
    ];
    characterRows = [
      { id: 'character-1', bookId: 'book-001', name: 'Mara' },
      { id: 'character-2', bookId: 'book-001', name: 'Ilan' },
      { id: 'character-1', bookId: 'another-book', name: 'Wrong name' },
    ];
    characterRelationRows = [
      {
        id: 'character-relation-1',
        bookId: 'book-001',
        sourceCharacterId: 'character-1',
        targetCharacterId: 'character-2',
        relationType: 'childhood friends',
        description: 'Their shared history shapes the story.',
      },
    ];
    conceptRelationRows = [
      {
        id: 'concept-relation-1',
        bookId: 'book-001',
        sourceConceptId: 'concept-1',
        targetConceptId: 'concept-2',
        relationType: 'memory shapes identity',
        description: 'Past experience changes the characters’ sense of self.',
      },
    ];
    const service = TestBed.inject(LearnFeedService);

    const batch = await service.loadRandomBatch(new Set(), 20);
    const conceptRelation = batch.find((entry) => entry.domain === 'ASSOCIATIONS');
    const characterRelation = batch.find((entry) => entry.domain === 'RELATIONS');
    const byRelationType = await service.loadRandomBatch(new Set(), 50, 'memory shapes identity');

    expect(conceptRelation).toMatchObject({
      title: 'Memory -> Identity',
      body: 'memory shapes identity\n\nPast experience changes the characters’ sense of self.',
    });
    expect(characterRelation).toMatchObject({
      title: 'Mara -> Ilan',
      body: 'childhood friends\n\nTheir shared history shapes the story.',
    });
    expect(byRelationType.map((entry) => entry.domain)).toContain('ASSOCIATIONS');
  });

  it('excludes index and question entries from local batches and searches', async () => {
    indexRows = [{ id: 'index-1', bookId: 'book-001', name: 'Excluded item' }];
    questionRows = [{ id: 'question-1', bookId: 'book-001', question: 'Excluded item' }];
    const service = TestBed.inject(LearnFeedService);
    expect(await service.loadRandomBatch(new Set(), 100, 'Excluded item')).toEqual([]);
    expect(await service.loadRandomBatch(new Set(), 100)).toHaveLength(21);
  });

  it('never refreshes remote domains while loading the feed', async () => {
    quoteRows = [];
    conceptRows = [
      { id: 'local-concept', bookId: 'book-001', term: 'Local concept', definition: 'Cached' },
    ];
    remoteEnabled = true;
    const batch = await TestBed.inject(LearnFeedService).loadRandomBatch(new Set(), 1);
    expect(fetchConcept).not.toHaveBeenCalled();
    expect(fetchIndex).not.toHaveBeenCalled();
    expect(fetchQuestion).not.toHaveBeenCalled();
    expect(batch[0]).toMatchObject({ domain: 'CONCEPTS', title: 'Local concept' });
  });
});
