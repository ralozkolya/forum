import { routeForIncomingLink } from '@/lib/incomingLink';

export function redirectSystemPath({ path }: { path: string; initial: boolean }): string {
  try {
    return routeForIncomingLink(path);
  } catch {
    return '/';
  }
}
