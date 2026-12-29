import { forumAddress } from './auth';

const PARAMETERS = { ignore: ['topic'], report: ['f', 't', 'p', 'st'] };

/**
 * The address if it is the forum's link for this action and nothing more. Links can come from
 * outside the app, and the forum acts on some of them without asking.
 */
export function actionUrl(link: string, act: keyof typeof PARAMETERS): string | null {
  const url = forumAddress(link);
  if (!url) return null;
  const [first, ...rest] = url
    .slice(url.indexOf('?') + 1)
    .split('&')
    .filter((pair) => !/^s=[0-9a-f]*$/.test(pair));
  const allowed = new RegExp(`^(?:${PARAMETERS[act].join('|')})=\\d*$`);
  return first === `act=${act}` && rest.every((pair) => allowed.test(pair)) ? url : null;
}
