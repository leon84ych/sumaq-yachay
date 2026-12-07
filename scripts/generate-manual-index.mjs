import { readFile, readdir } from 'node:fs/promises';

const docsDirectory = new URL('../public/docs/', import.meta.url);
const index = JSON.parse(await readFile(new URL('manuals.json', docsDirectory), 'utf8'));

for (const language of ['en', 'es']) {
  const entries = index[language];
  if (!Array.isArray(entries)) {
    throw new Error(`Manual index must contain an array for ${language}.`);
  }
  const files = (await readdir(new URL(`${language}/manual/`, docsDirectory), {
    withFileTypes: true,
  })).filter((file) => file.isFile() && file.name.endsWith('.md')).map((file) => file.name);
  const configured = new Set();
  for (const entry of entries) {
    if (
      !entry ||
      typeof entry.file !== 'string' ||
      !/^[A-Za-z0-9_-]+\.md$/.test(entry.file) ||
      typeof entry.menu !== 'string' ||
      !entry.menu.trim()
    ) {
      throw new Error(`Invalid manual entry for ${language}: ${JSON.stringify(entry)}`);
    }
    const { file } = entry;
    if (configured.has(file)) {
      throw new Error(`Duplicate manual for ${language}: ${file}`);
    }
    if (!files.includes(file)) {
      throw new Error(`Manual not found for ${language}: ${file}`);
    }
    configured.add(file);
  }
  const unlisted = files.filter((file) => !configured.has(file));
  if (unlisted.length) {
    throw new Error(`Manuals missing from the ${language} index: ${unlisted.join(', ')}`);
  }
}

console.log(`Validated ${index.en.length + index.es.length} manuals.`);
