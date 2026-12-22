import { LocalDBService } from '../../../../shared/local-db/local-db.service';
import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DOMAIN_API } from '../../../../core/infrastructure/persistence-api.port';
import { QuestionDriveMapper } from '../model/questions-drive.mapper';
import { QuestionRaw, QuestionRecord } from '../model/questions-model';
import { QuestionDriveRepository } from './questions-drive-repository';

const question: QuestionRecord = {
  id: 'question-1',
  bookId: 'book-1',
  bookRow: 8,
  itemRow: 24,
  question: 'Which concept?',
  answer: 'Entropy',
  type: 'multiple-choice',
  options: [{ id: 'a', text: 'Entropy', isCorrect: true }],
  sourceDomain: 'CONCEPTS',
  sourceRowId: 'concept-1',
  sourceTerm: 'Entropy',
  bookName: 'Book One',
  page: '42',
  difficulty: 'easy',
  aiGenerated: false,
  tags: ['#physics', '#energy'],
  contributor: 'reader@example.com',
  syncStatus: 'pending',
};

describe('QuestionDriveRepository', () => {
  const api = {
    getDomainPaginated: vi.fn(),
    addDomainItem: vi.fn(),
    updateDomainItem: vi.fn(),
    deleteDomainItem: vi.fn(),
  };
  let repository: QuestionDriveRepository;

  beforeEach(() => {
    vi.resetAllMocks();
    TestBed.configureTestingModule({ providers: [{ provide: DOMAIN_API, useValue: api }, { provide: LocalDBService, useValue: { indexedDB: { books: { get: async () => ({ name: question.book ?? '', author: question.author ?? '' }) } } } }] });
    repository = TestBed.inject(QuestionDriveRepository);
  });

  it('reads QUESTIONS with the owning book row', async () => {
    const raw: QuestionRaw = {
      ...new QuestionDriveMapper().toRaw(question),
      options: JSON.stringify(question.options),
    };
    api.getDomainPaginated.mockResolvedValue({ data: { rows: [raw] } });

    const result = await repository.getDomain(8, 1);

    expect(api.getDomainPaginated).toHaveBeenCalledWith(8, 'QUESTIONS', 1, 50);
    expect(result[0]).toMatchObject({ bookRow: 8, itemRow: 24 });
  });

  it('creates from the full raw record and maps the generated ID', async () => {
    api.addDomainItem.mockResolvedValue('drive-question-id');

    const created = await repository.addDomainItem(question);

    expect(api.addDomainItem).toHaveBeenCalledWith(8, 'book-1', 'QUESTIONS', expect.objectContaining({
      id: 'question-1',
      book: '',
      author: '',
      bookId: 'book-1',
      bookRow: 8,
      itemRow: 24,
      question: 'Which concept?',
      answer: 'Entropy',
      type: 'multiple-choice',
      options: '[{"id":"a","text":"Entropy","isCorrect":true}]',
      sourceDomain: 'CONCEPTS',
      sourceRowId: 'concept-1',
      sourceTerm: 'Entropy',
      bookName: 'Book One',
      page: '42',
      difficulty: 'easy',
      aiGenerated: false,
      tags: '#physics|#energy',
      contributor: 'reader@example.com',
      syncStatus: 'synced',
      created: expect.any(String),
      updated: expect.any(String),
    }));
    expect(created).toMatchObject({ id: 'drive-question-id', syncStatus: 'synced' });
  });

  it('updates while retaining both row identifiers and the question ID', async () => {
    api.updateDomainItem.mockResolvedValue(undefined);

    await repository.updateDomainItem(question);

    expect(api.updateDomainItem).toHaveBeenCalledWith(
      8,
      'book-1',
      'QUESTIONS',
      expect.objectContaining({ bookRow: 8, itemRow: 24, id: 'question-1' }),
    );
  });

  it('deletes with bookRow and itemRow as distinct identifiers', async () => {
    api.deleteDomainItem.mockResolvedValue(undefined);

    await repository.deleteDomainItem(question);

    expect(api.deleteDomainItem).toHaveBeenCalledWith(8, 'book-1', 'QUESTIONS', 'question-1', 24);
  });
});
