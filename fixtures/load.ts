import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.join(process.cwd(), 'fixtures');

export function fixture(name: string): string {
  return fs.readFileSync(path.join(ROOT, name), 'utf8');
}

export function idsIn(html: string, comment: RegExp): number[] {
  return [...html.matchAll(comment)].map((match) => Number(match[1]));
}
