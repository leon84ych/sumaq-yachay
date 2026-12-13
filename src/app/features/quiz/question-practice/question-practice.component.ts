import { CommonModule } from '@angular/common';
import { Component, computed, inject, signal, viewChild } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { StudySearchService } from '../../../core/services/search/study-search.service';
import { QuestionHistoryComponent } from '../question-history/question-history.component';
import { QuestionQuizComponent } from '../question-quiz/question-quiz.component';

@Component({
  selector: 'app-question-practice',
  imports: [CommonModule, TranslocoPipe, QuestionQuizComponent, QuestionHistoryComponent],
  templateUrl: './question-practice.component.html',
  styleUrl: './question-practice.component.css',
})
export class QuestionPracticeComponent {
  readonly searchQuery = inject(StudySearchService).query;
  readonly activeTab = signal<'quiz' | 'history'>('quiz');
  private readonly quizView = viewChild(QuestionQuizComponent);

  readonly questions = computed(() => this.quizView()?.questions() ?? []);
  readonly isLoading = computed(() => this.quizView()?.isLoading() ?? false);

  onSearchInput(query: string): void {
    this.searchQuery.set(query);
  }

  selectTab(tab: 'quiz' | 'history'): void {
    this.activeTab.set(tab);
  }
}
