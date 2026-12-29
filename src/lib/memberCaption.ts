import type { PostAuthor } from '@/models/types';

export function memberCaption({ title, group }: Pick<PostAuthor, 'title' | 'group'>): string {
  return [...new Set([title, group].filter(Boolean))].join(' · ');
}
