import { inject, Injectable } from '@angular/core';
import { liveQuery } from 'dexie';
import { LocalDBService } from '../../../../shared/local-db/local-db.service';

@Injectable({ providedIn: 'root' })
export class ConceptCategoryService {
  private readonly database = inject(LocalDBService).indexedDB;

  watch(
    bookId: string,
    update: (categories: string[]) => void,
    onError: (error: unknown) => void,
  ): { unsubscribe(): void } {
    let active = true;
    const subscription = liveQuery(async () => {
      const [concepts, categories] = await Promise.all([
        this.database.concepts.where('bookId').equals(bookId).toArray(),
        this.database.conceptCategories.where('bookId').equals(bookId).toArray(),
      ]);
      return [
        ...categories.map((category) => category.name),
        ...concepts.map((concept) => concept.category),
      ];
    }).subscribe({
      next: (values) =>
        void this.collect(bookId, values)
          .then((categories) => {
            if (active) update(categories);
          })
          .catch((error: unknown) => {
            if (active) onError(error);
          }),
      error: (error) => {
        if (active) onError(error);
      },
    });
    return {
      unsubscribe: () => {
        active = false;
        subscription.unsubscribe();
      },
    };
  }

  async remember(bookId: string, value: string): Promise<void> {
    await this.collect(bookId, [value]);
  }

  private async collect(bookId: string, values: (string | undefined)[]): Promise<string[]> {
    const table = this.database.conceptCategories;
    return this.database.transaction('rw', table, async () => {
      const stored = await table.where('bookId').equals(bookId).toArray();
      const names = new Map(stored.map((category) => [category.key, category.name]));
      const added: { bookId: string; key: string; name: string }[] = [];
      for (const value of values) {
        const name = typeof value === 'string' ? value.trim() : '';
        const key = name.toLocaleLowerCase();
        if (name && !names.has(key)) {
          names.set(key, name);
          added.push({ bookId, key, name });
        }
      }
      if (added.length) await table.bulkPut(added);
      return [...names.values()].sort((left, right) => left.localeCompare(right));
    });
  }
}
