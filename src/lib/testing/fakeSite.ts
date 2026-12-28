import { fixture } from '../../../fixtures/load';

interface FakeResponse {
  status?: number;
  headers?: Record<string, string>;
  html: string;
}

const FORBIDDEN = /view=getlastpost|view=getnewpost|act=Print|act=Search/i;

// Stands in for forum.ge: answers each URL with a saved page and records what was asked for.
export function installFakeSite(pages: Record<string, string | FakeResponse>) {
  const requested: string[] = [];
  const sentHeaders: Record<string, string>[] = [];
  const unexpected: string[] = [];
  const fake = async (input: string, init?: { headers?: Record<string, string> }) => {
    requested.push(input);
    sentHeaders.push(init?.headers ?? {});
    const page = pages[input];
    if (page === undefined) {
      unexpected.push(input);
      throw new Error(`No fixture for ${input}`);
    }
    const { status = 200, headers = {}, html } =
      typeof page === 'string' ? { html: fixture(page) } : page;
    return {
      ok: status >= 200 && status < 300,
      status,
      url: input,
      headers: { get: (name: string) => headers[name.toLowerCase()] ?? null },
      text: async () => html,
    };
  };
  globalThis.fetch = fake as unknown as typeof fetch;
  return {
    requested,
    sentHeaders,
    assertPolite() {
      expect(unexpected).toEqual([]);
      for (const url of requested) {
        expect(url.startsWith('https://forum.ge/')).toBe(true);
        expect(url).not.toMatch(FORBIDDEN);
      }
    },
  };
}
