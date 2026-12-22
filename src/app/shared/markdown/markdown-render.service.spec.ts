// @vitest-environment jsdom

import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { MarkdownRenderService } from './markdown-render.service';

describe('MarkdownRenderService', () => {
  beforeEach(() => {
    TestBed.resetTestingModule();
  });
  it('renders Markdown while escaping raw HTML and preserving safe links', () => {
    const service = TestBed.inject(MarkdownRenderService);
    const html = service.render(
      '# Heading\n\n**bold**\n\n<script>alert(1)</script>\n\n[link](https://example.com)',
    );

    expect(html).toContain('<h1>Heading</h1>');
    expect(html).toContain('<strong>bold</strong>');
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(html).toContain('href="https://example.com/"');
    expect(html).not.toContain('<script>');
  });

  it('renders image syntax as a link and drops unsafe URLs', () => {
    const service = TestBed.inject(MarkdownRenderService);
    const html = service.render(
      '![cover](https://example.com/cover.jpg)\n\n[bad](javascript:alert(1))',
    );

    expect(html).toContain('<a href="https://example.com/cover.jpg"');
    expect(html).not.toContain('<img');
    expect(html).not.toContain('javascript:');
  });

  it('creates a compact plain-text preview', () => {
    const service = TestBed.inject(MarkdownRenderService);

    expect(service.plainText('# Title\n\n- **first**\n- second')).toBe('Title first second');
  });
});
