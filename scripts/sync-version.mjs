// Copies the version in package.json to app.json and derives Android's version code from it.
// `npm version` runs it, so that one command bumps every place the version is written.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const readJson = (name) => JSON.parse(fs.readFileSync(path.join(ROOT, name), 'utf8'));

const { version } = readJson('package.json');
const match = /^(\d+)\.(\d{1,3})\.(\d{1,3})$/.exec(version);
if (!match) {
  console.error(`The version has to look like 1.2.3 with parts below 1000, got ${version}`);
  process.exit(1);
}
const [major, minor, patch] = match.slice(1).map(Number);

const config = readJson('app.json');
config.expo.version = version;
// Android refuses an update whose version code is lower than the installed one.
config.expo.android.versionCode = major * 1_000_000 + minor * 1_000 + patch;
fs.writeFileSync(path.join(ROOT, 'app.json'), `${JSON.stringify(config, null, 2)}\n`);
