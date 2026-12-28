import { ForumError } from '@/models/types';

// Route params come from deep links, so an id can be anything.
export function requireId(id: number): number {
  if (!Number.isInteger(id) || id <= 0) throw new ForumError('not_found', `Invalid id: ${id}`);
  return id;
}
