import { parseForumLink } from '@/api';
import { FORUM_ADDRESS } from '@/api/urls';
import { queryId } from '@/parsers/html';

/**
 * The route for an address that another app has sent. Other screens take the forum's own links as
 * params, so only these five can be reached from outside.
 */
export function routeForIncomingLink(address: string): string {
  if (!FORUM_ADDRESS.test(address)) return '/';
  const link = parseForumLink(address);
  switch (link?.kind) {
    case 'topic': {
      // Without an offset the screen asks the forum for the post's page, so zero is passed on only
      // when the link itself tells it.
      const tellsOffset = link.offset > 0 || (link.postId && queryId(address, 'st') !== null);
      const params = [
        ...(tellsOffset ? [`offset=${link.offset}`] : []),
        ...(link.postId ? [`post=${link.postId}`] : []),
      ];
      return `/topic/${link.id}${params.length > 0 ? `?${params.join('&')}` : ''}`;
    }
    case 'forum':
      return `/forum/${link.id}`;
    case 'category':
      return `/category/${link.id}`;
    case 'profile':
      return `/user/${link.id}`;
    case 'home':
      return '/';
    default:
      // Encoded twice because expo-router decodes a param once more when a screen reads it.
      return `/?link=${encodeURIComponent(encodeURIComponent(address))}`;
  }
}
