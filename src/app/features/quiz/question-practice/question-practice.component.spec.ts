// @vitest-environment jsdom

import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { QuestionPracticeComponent } from './question-practice.component';

describe('QuestionPracticeComponent', () => {
  it('owns the shared tab and search state', () => {
    TestBed.configureTestingModule({ providers: [] });
    const component = TestBed.runInInjectionContext(() => new QuestionPracticeComponent());

    component.onSearchInput('Borges');
    component.selectTab('history');

    expect(component.searchQuery()).toBe('Borges');
    expect(component.activeTab()).toBe('history');
  });
});
