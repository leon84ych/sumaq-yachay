import { DOCUMENT } from '@angular/common';
import { inject, Injectable, SecurityContext } from '@angular/core';
import { DomSanitizer } from '@angular/platform-browser';
import { Marked, Renderer } from 'marked';

@Injectable({ providedIn: 'root' })
export class MarkdownRenderService {
  private readonly document = inject(DOCUMENT);
  private readonly sanitizer = inject(DomSanitizer);
  private readonly parser: Marked;

  constructor() {
    const renderer = new Renderer();
    renderer.html = ({ text }) => this.escapeHtml(text);
    renderer.image = ({ href, text, title }) => this.renderLink(href, text || href, title);
    const service = this;
    renderer.link = function ({ href, title, tokens }) {
      return service.renderLink(href, this.parser.parseInline(tokens), title ?? null);
    };
    this.parser = new Marked({
      renderer,
      async: false,
      breaks: true,
      gfm: true,
    });
  }

  render(markdown: string): string {
    const html = this.parser.parse(markdown ?? '', { async: false }) as string;
    return this.sanitizer.sanitize(SecurityContext.HTML, html) ?? '';
  }

  plainText(markdown: string): string {
    const container = this.document.createElement('div');
    container.innerHTML = this.render(markdown);
    container
      .querySelectorAll('h1,h2,h3,h4,h5,h6,p,li,blockquote,pre,td,th')
      .forEach((element) => element.append(this.document.createTextNode(' ')));
    return (container.textContent ?? '').replace(/\s+/g, ' ').trim();
  }

  private renderLink(href: string, label: string, title: string | null): string {
    const safeHref = this.safeHref(href);
    if (!safeHref) return label;
    const titleAttribute = title ? ` title="${this.escapeAttribute(title)}"` : '';
    const external = /^https?:/i.test(safeHref) ? ' target="_blank" rel="noopener noreferrer"' : '';
    return `<a href="${this.escapeAttribute(safeHref)}"${titleAttribute}${external}>${label}</a>`;
  }

  private safeHref(value: string): string | null {
    try {
      const url = new URL(value, this.document.baseURI);
      return ['http:', 'https:', 'mailto:'].includes(url.protocol) ? url.toString() : null;
    } catch {
      return null;
    }
  }

  private escapeHtml(value: string): string {
    return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
  }

  private escapeAttribute(value: string): string {
    return this.escapeHtml(value).replaceAll('"', '&quot;');
  }
}
