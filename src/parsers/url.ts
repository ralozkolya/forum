export const SITE_ORIGIN = 'https://forum.ge';

const SITE_HOST = /^https?:\/\/(?:www\.)?forum\.ge(?=[/?#]|$)/i;

// Takes an already entity-decoded attribute value; null means "not a web address".
export function absoluteUrl(raw: string | undefined): string | null {
  const value = (raw ?? '').replace(/[\t\r\n]/g, '').trim().replace(/ /g, '%20');
  if (!value) return null;

  let url: string;
  if (value.startsWith('//')) url = `https:${value}`;
  else if (/^https?:\/\//i.test(value)) url = value;
  else if (/^[a-z][a-z0-9+.-]*:/i.test(value)) return null;
  else url = `${SITE_ORIGIN}/${value.replace(/^\/+/, '')}`;

  if (!SITE_HOST.test(url)) return url;
  return url
    .replace(SITE_HOST, SITE_ORIGIN)
    .replace(/([?&])s=[0-9a-f]{32}(?:&|(?=#|$))/i, '$1')
    .replace(/[?&](?=#|$)/, '');
}

export function secureUrl(raw: string | undefined): string | null {
  return absoluteUrl(raw)?.replace(/^http:/i, 'https:') ?? null;
}
