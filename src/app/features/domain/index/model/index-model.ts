import type { DomainPageRaw } from '../../shared/model/domain-shared-model';
import { Domain } from "../../shared/model/domain-shared-model";

export const INDEX_MAX_NESTING_LEVEL = 5;

export interface IndexTreeItem {
  record: IndexRecord;
  depth: number;
}

/**
 * Raw representation of an index entry as returned by the Drive backend
 */
export interface IndexRaw extends DomainPageRaw {
  parentId?: string | null;
  name: string;
}


/**
 * Specific record model for domain index
 */
export interface IndexRecord extends Domain {
  parentId: string;
  name: string;
}


export type IndexRawValues = [
  string,   //id
  string,   //parentId
  string,   //name
  string,   //page
  string,   //tags
  string,   //syncStatus
  string,   //book
  string,   //author
];

export function indexDescendantIds(records: readonly IndexRecord[], rootId: string): string[] {
  const children = new Map<string, IndexRecord[]>();
  for (const record of records) {
    const parentId = record.parentId || '';
    children.set(parentId, [...(children.get(parentId) ?? []), record]);
  }

  const result: string[] = [];
  const visit = (parentId: string) => {
    for (const child of children.get(parentId) ?? []) {
      visit(child.id);
      result.push(child.id);
    }
  };
  visit(rootId);
  return result;
}

export function sortIndexHierarchy(records: readonly IndexRecord[]): IndexTreeItem[] {
  const byId = new Map(records.map(record => [record.id, record]));
  const children = new Map<string, IndexRecord[]>();
  for (const record of records) {
    const parentExists = !!record.parentId && byId.has(record.parentId);
    const parentId = parentExists ? record.parentId : '';
    children.set(parentId, [...(children.get(parentId) ?? []), record]);
  }
  for (const siblings of children.values()) {
    siblings.sort((left, right) =>
      left.itemRow - right.itemRow || left.id.localeCompare(right.id),
    );
  }

  const sorted: IndexTreeItem[] = [];
  const visiting = new Set<string>();
  const visited = new Set<string>();
  const visit = (record: IndexRecord, depth: number) => {
    if (visited.has(record.id) || visiting.has(record.id)) return;
    visiting.add(record.id);
    sorted.push({ record, depth: Math.min(depth, INDEX_MAX_NESTING_LEVEL) });
    for (const child of children.get(record.id) ?? []) visit(child, depth + 1);
    visiting.delete(record.id);
    visited.add(record.id);
  };
  for (const root of children.get('') ?? []) visit(root, 1);
  for (const record of records
    .filter(row => !visited.has(row.id))
    .sort((left, right) => left.itemRow - right.itemRow || left.id.localeCompare(right.id))) {
    visit(record, 1);
  }
  return sorted;
}

export function indexNodeDepth(records: readonly IndexRecord[], id: string): number {
  const byId = new Map(records.map(record => [record.id, record]));
  let current = byId.get(id);
  let depth = 1;
  const visited = new Set<string>([id]);
  while (current?.parentId) {
    if (visited.has(current.parentId)) return INDEX_MAX_NESTING_LEVEL + 1;
    visited.add(current.parentId);
    const parent = byId.get(current.parentId);
    if (!parent) break;
    depth++;
    current = parent;
  }
  return depth;
}

export function canReparentIndexNode(
  records: readonly IndexRecord[],
  nodeId: string,
  parentId: string,
): boolean {
  if (parentId === nodeId) return false;
  const descendants = new Set(indexDescendantIds(records, nodeId));
  if (descendants.has(parentId)) return false;
  const parentDepth = parentId ? indexNodeDepth(records, parentId) : 0;
  const subtreeHeight = maxIndexSubtreeHeight(records, nodeId);
  return parentDepth + subtreeHeight <= INDEX_MAX_NESTING_LEVEL;
}

function maxIndexSubtreeHeight(records: readonly IndexRecord[], rootId: string): number {
  const children = new Map<string, IndexRecord[]>();
  for (const record of records) {
    children.set(record.parentId || '', [...(children.get(record.parentId || '') ?? []), record]);
  }
  const visit = (id: string, ancestors: Set<string>): number => {
    if (ancestors.has(id)) return INDEX_MAX_NESTING_LEVEL + 1;
    const nextAncestors = new Set(ancestors).add(id);
    return 1 + Math.max(
      0,
      ...(children.get(id) ?? []).map(child => visit(child.id, nextAncestors)),
    );
  };
  return visit(rootId, new Set());
}