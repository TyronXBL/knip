import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, rmSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import test from 'node:test';
import { join } from '../../src/util/path.ts';
import { exec } from '../helpers/exec.ts';
import { resolve } from '../helpers/resolve.ts';

const cwd = resolve('fixtures/infra/cache-module-resolution');

const runWarm = (change: (dir: string) => void) => {
  const cacheLocation = mkdtempSync(join(tmpdir(), 'knip-cache-'));
  const fixtureCopy = mkdtempSync(join(tmpdir(), 'knip-fixture-'));
  cpSync(cwd, fixtureCopy, { recursive: true, verbatimSymlinks: true });

  try {
    const command = `knip --no-progress --reporter compact --cache --cache-location ${cacheLocation}`;
    exec(command, { cwd: fixtureCopy });
    change(fixtureCopy);
    return exec(command, { cwd: fixtureCopy }).stdout;
  } finally {
    rmSync(cacheLocation, { recursive: true, force: true });
    rmSync(fixtureCopy, { recursive: true, force: true });
  }
};

const retarget = (link: string, target: string) => {
  unlinkSync(link);
  symlinkSync(target, link);
};

test('Cached path alias resolves to a new file that shadows a directory index', () => {
  const stdout = runWarm(dir => writeFileSync(join(dir, 'lib/util.js'), 'export const util = 2;\n'));
  assert.match(stdout, /^lib\/util\/index\.js: lib\/util\/index\.js$/m);
});

test('Cached path alias resolves to a new file with a preferred extension', () => {
  const stdout = runWarm(dir => writeFileSync(join(dir, 'lib/thing.js'), 'export const thing = 2;\n'));
  assert.match(stdout, /^lib\/thing\.ts: lib\/thing\.ts$/m);
});

test('Cached unresolved import resolves to a new file', () => {
  const stdout = runWarm(dir => writeFileSync(join(dir, 'lib/missing.js'), 'export const missing = 1;\n'));
  assert.doesNotMatch(stdout, /\.\/lib\/missing/);
});

test('Cached import follows a retargeted file symlink', { skip: process.platform === 'win32' }, () => {
  const stdout = runWarm(dir => retarget(join(dir, 'links/fruit.js'), '../fruits/banana.js'));
  assert.match(stdout, /^fruits\/apple\.js: fruits\/apple\.js$/m);
  assert.doesNotMatch(stdout, /fruits\/banana\.js/);
});

test('Cached import follows a retargeted directory symlink', { skip: process.platform === 'win32' }, () => {
  const stdout = runWarm(dir => retarget(join(dir, 'current'), './v2'));
  assert.match(stdout, /^v1\/pear\.js: v1\/pear\.js$/m);
  assert.doesNotMatch(stdout, /v2\/pear\.js/);
});
