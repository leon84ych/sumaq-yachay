import { Component, computed, inject, input } from '@angular/core';
import { MarkdownRenderService } from './markdown-render.service';

@Component({
  selector: 'app-markdown-content',
  template: '<div class="markdown-content" [innerHTML]="html()"></div>',
  styles: ':host { display: block; min-width: 0; }',
  styleUrl: './markdown-content.component.css',
})
export class MarkdownContentComponent {
  readonly markdown = input('');
  private readonly markdownRender = inject(MarkdownRenderService);
  readonly html = computed(() => this.markdownRender.render(this.markdown()));
}
