interface Picked {
  name: string;
  mimeType?: string;
  bytes: Uint8Array;
}

const stored = new Map<string, Uint8Array>();
/** The member's own files, which the app reads where they are and must leave there. */
const documents = new Map<string, Uint8Array>();
let count = 0;

function store(bytes: Uint8Array): string {
  const uri = `file:///cache/${count++}`;
  stored.set(uri, bytes);
  return uri;
}

class File {
  constructor(private readonly uri: string) {}
  async bytes() {
    const bytes = stored.get(this.uri) ?? documents.get(this.uri);
    if (!bytes) throw new Error('No such file');
    return bytes;
  }
  delete() {
    if (!stored.delete(this.uri)) throw new Error('No such file');
  }
}

const getDocumentAsync = jest.fn();
const manipulate = jest.fn();
const release = jest.fn();

// Stand in for the native modules behind an attached file.
export const mockDocumentPicker = { getDocumentAsync };
export const mockFileSystem = { File };
export const mockImageManipulator = { SaveFormat: { JPEG: 'jpeg' }, ImageManipulator: { manipulate } };

export const deviceFiles = {
  picker: getDocumentAsync,
  manipulate,
  release,
  /** The files left in the app's cache. */
  left: () => [...stored.keys()],
  reset: () => {
    stored.clear();
    documents.clear();
    for (const mock of [getDocumentAsync, manipulate, release]) mock.mockReset();
  },
  /** What the member chooses next, or null for going back. */
  pick: (file: Picked | null) =>
    getDocumentAsync.mockImplementationOnce(async () => {
      if (!file) return { canceled: true, assets: null };
      const { bytes, ...asset } = file;
      const uri = `content://documents/${count++}`;
      documents.set(uri, bytes);
      return { canceled: false, assets: [{ ...asset, uri, size: bytes.length, lastModified: 0 }] };
    }),
  /** How large a picture becomes when its longer side is bounded. */
  shrinksTo: (sizeFor: (longSide: number) => number) =>
    manipulate.mockImplementation((_uri: string, { maxWidth }: { maxWidth: number }) => ({
      release,
      renderAsync: async () => ({
        release,
        saveAsync: async () => ({ uri: store(new Uint8Array(sizeFor(maxWidth))) }),
      }),
    })),
};
