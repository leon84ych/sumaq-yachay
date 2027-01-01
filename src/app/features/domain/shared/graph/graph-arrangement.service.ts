import { Service, inject } from '@angular/core';
import { LocalDBService } from '../../../../shared/local-db/local-db.service';
import { NodePositions } from './graph-arrangement';

/** Keeps graph arrangements in IndexedDB only; they are never synchronized. */
@Service()
export class GraphArrangementService {
  private readonly table = inject(LocalDBService).indexedDB.graphArrangements;

  async load(key: string): Promise<NodePositions> {
    return (await this.table.get(key))?.positions ?? {};
  }

  async save(key: string, positions: NodePositions): Promise<void> {
    await this.table.put({ bookId: key, positions });
  }

  async clear(key: string): Promise<void> {
    await this.table.delete(key);
  }
}
