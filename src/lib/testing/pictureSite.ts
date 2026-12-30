export const PICTURE_URI = 'data:image/gif;base64,R0lG';

interface PictureAnswer {
  status?: number;
  type?: string;
  /** The size that the headers announce. */
  length?: number | null;
  /** The size of what is sent. */
  size?: number;
  uri?: string;
}

interface FakeBlob {
  size: number;
  uri: string;
}

/** What Cloudflare answers with while its browser check is in force. */
export const CHALLENGED: PictureAnswer = { status: 403, type: 'text/html' };

class FakeFileReader {
  result: string | null = null;
  onload: (() => void) | null = null;

  readAsDataURL({ uri }: FakeBlob) {
    this.result = uri;
    void Promise.resolve().then(() => this.onload?.());
  }
}

// Stands in for the forum's picture files and for the file reader, which needs native code.
export function installPictureSite() {
  const requests: { url: string; init: RequestInit }[] = [];
  const site = {
    requests,
    answer: {} as PictureAnswer | Error,
    /** Holds the next answers back until released. */
    hold(): () => void {
      let release = () => {};
      gate = new Promise((resolve) => {
        release = resolve;
      });
      return release;
    },
  };
  let gate = Promise.resolve();
  const fake = async (url: string, init: RequestInit = {}) => {
    requests.push({ url, init });
    const { answer } = site;
    await gate;
    if (answer instanceof Error) throw answer;
    const { status = 200, type = 'image/gif', size = 4, length = size, uri = PICTURE_URI } = answer;
    const headers = new Map([['content-type', type]]);
    if (length !== null) headers.set('content-length', String(length));
    return {
      ok: status >= 200 && status < 300,
      status,
      url,
      headers: { get: (name: string) => headers.get(name) ?? null },
      blob: async (): Promise<FakeBlob> => ({ size, uri }),
    };
  };
  globalThis.fetch = fake as unknown as typeof fetch;
  globalThis.FileReader = FakeFileReader as unknown as typeof FileReader;
  return site;
}
