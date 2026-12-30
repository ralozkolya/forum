import type { File } from 'expo-file-system';

/** Reads a file of the app's cache and deletes it. */
export async function withTemporaryFile<T>(file: File, read: (file: File) => Promise<T>): Promise<T> {
  try {
    return await read(file);
  } finally {
    try {
      file.delete();
    } catch {
      // Android clears the cache by itself.
    }
  }
}
