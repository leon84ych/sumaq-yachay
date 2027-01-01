/** Accepts only a page such as `8` or an ascending range such as `6-12`. */
export function parsePageRange(
  page: string | undefined,
): { start: number; end?: number } | undefined {
  const match = page?.trim().match(/^([1-9]\d*)(?:-([1-9]\d*))?$/);
  if (!match) return undefined;
  const start = Number(match[1]);
  const end = match[2] ? Number(match[2]) : undefined;
  return end === undefined || end >= start ? { start, end } : undefined;
}
