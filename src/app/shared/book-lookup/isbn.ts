export type IsbnKind = 'isbn10' | 'isbn13';

export interface NormalizedIsbn {
  value: string;
  kind: IsbnKind;
}

export function normalizeIsbn(value: unknown): string {
  if (value == null) return '';
  return String(value)
    .trim()
    .replace(/^(?:ISBN(?:-1[03])?:?)\s*/i, '')
    .replace(/[\s-]+/g, '')
    .toUpperCase();
}

export function parseIsbn(value: unknown): NormalizedIsbn | null {
  const normalized = normalizeIsbn(value);
  if (normalized.length === 10 && isValidIsbn10(normalized)) {
    return { value: normalized, kind: 'isbn10' };
  }
  if (normalized.length === 13 && isValidIsbn13(normalized)) {
    return { value: normalized, kind: 'isbn13' };
  }
  return null;
}

export function isValidIsbn10(value: string): boolean {
  if (!/^\d{9}[\dX]$/.test(value)) return false;
  const sum = [...value].reduce((total, character, index) => {
    const digit = character === 'X' ? 10 : Number(character);
    return total + digit * (10 - index);
  }, 0);
  return sum % 11 === 0;
}

export function isValidIsbn13(value: string): boolean {
  if (!/^\d{13}$/.test(value)) return false;
  const digits = [...value].map(Number);
  const checksum = digits
    .slice(0, 12)
    .reduce((total, digit, index) => total + digit * (index % 2 === 0 ? 1 : 3), 0);
  return (10 - (checksum % 10)) % 10 === digits[12];
}
