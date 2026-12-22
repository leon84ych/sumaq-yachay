export function domainEntryAnchor(domain: string, id: string): string {
  return `domain-entry-${encodeURIComponent(`${domain}|${id}`)}`;
}
