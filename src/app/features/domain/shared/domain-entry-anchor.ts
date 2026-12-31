export function domainEntryAnchor(domain: string, id: string): string {
  return `domain-entry-${encodeURIComponent(`${domain}|${id}`)}`;
}

/** Focuses the entry card containing the anchor, scrolls to it and highlights it. */
export function revealDomainEntry(anchor: HTMLElement): void {
  const target = anchor.closest('article') ?? anchor;
  target.tabIndex = -1;
  target.focus({ preventScroll: true });
  target.scrollIntoView?.({ behavior: 'smooth', block: 'center' });
  target.animate?.([{ outline: '3px solid var(--primary)' }, { outline: '0 solid transparent' }], {
    duration: 1400,
  });
}
