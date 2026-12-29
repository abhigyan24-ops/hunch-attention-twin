// One place to set, or check, the version of every part of Hunch.
//   node tools/set-version.mjs 2.1.0          writes it everywhere
//   node tools/set-version.mjs --check 2.1.0  fails if any file disagrees
//   node tools/set-version.mjs --code 2.1.0   prints the Android versionCode
import { readFileSync, writeFileSync } from 'node:fs';

const [first, second] = process.argv.slice(2);
const mode = first?.startsWith('--') ? first.slice(2) : 'write';
const version = mode === 'write' ? first : second;
const match = /^(\d+)\.(\d+)\.(\d+)(?:-[a-z]+\.(\d+))?$/.exec(version ?? '');
if (!match || !['write', 'check', 'code'].includes(mode)) {
  console.error('Usage: node tools/set-version.mjs [--check|--code] <version, for example 2.1.0 or 2.1.0-beta.1>');
  process.exit(1);
}
const [, major, minor, patch, pre] = match;
const base = `${major}.${minor}.${patch}`;
// Android only installs an update whose code is higher. Pre-releases sort below the final release.
if (Number(minor) > 99 || Number(patch) > 99 || (pre !== undefined && !(Number(pre) >= 1 && Number(pre) <= 98))) {
  console.error('Minor and patch must be at most 99, and the pre-release number 1 to 98.');
  process.exit(1);
}
const code = major * 1_000_000 + minor * 10_000 + patch * 100 + Number(pre ?? 99);
if (mode === 'code') {
  console.log(code);
  process.exit(0);
}

const root = new URL('../', import.meta.url);
const stale = [];
// Each pattern captures the text before the value, so only the value is replaced.
function set(path, pattern, value) {
  const url = new URL(path, root);
  const text = readFileSync(url, 'utf8');
  if (!pattern.test(text)) throw new Error(`${path}: no version found`);
  const next = text.replace(pattern, (_, before) => before + value);
  if (next === text) return;
  stale.push(path);
  if (mode === 'write') writeFileSync(url, next);
}

const json = /^(\s*"version":\s*")[^"]*/m;
const lockRoot = /("packages":\s*\{\s*"":\s*\{[^}]*?"version":\s*")[^"]*/;
set('VERSION', /^()\S+/, version);
for (const [dir, value] of [['laptop', version], ['vscode-ext', base]]) {
  set(`${dir}/package.json`, json, value);
  set(`${dir}/package-lock.json`, json, value);
  set(`${dir}/package-lock.json`, lockRoot, value);
}
set('browser-ext/manifest.json', json, base);
set('engine/twin/api/app.py', /^(ENGINE_VERSION = ")[^"]*/m, version);
set('phone/app/build.gradle.kts', /(System\.getenv\("VERSION_NAME"\) \?: ")[^"]*/, version);
set('phone/app/build.gradle.kts', /(System\.getenv\("VERSION_CODE"\)\?\.toInt\(\) \?: )\d+/, String(code));

if (mode === 'write') console.log(`Set ${version} (Android code ${code}) in ${new Set(stale).size} files.`);
else if (stale.length) {
  for (const path of new Set(stale)) console.error(`::error file=${path}::does not match release version ${version}`);
  console.error(`Run: node tools/set-version.mjs ${version}`);
  process.exit(1);
} else console.log(`All version numbers match ${version}.`);
