import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => readFileSync(path.join(root, rel), 'utf8');
const html = read('index.html');
const script = read('script.js');
const css = read('style.css');
const manifest = JSON.parse(read('manifest.json'));

test('script.js parses as JavaScript', () => {
  const run = spawnSync(process.execPath, ['--check', 'script.js'], { cwd: root, encoding: 'utf8' });
  assert.equal(run.status, 0, run.stderr || run.stdout);
});

test('the entry page wires local assets without inline scripts', () => {
  assert.match(html, /<link rel="stylesheet" href="style\.css">/);
  assert.match(html, /<script src="script\.js"><\/script>/);
  assert.ok(!/<script(?![^>]*\bsrc=)/.test(html));
  assert.ok(html.includes('<link rel="manifest" href="manifest.json">'));
  assert.ok(html.includes('<div class="workbench">'));
});

test('runtime code uses no network or remote code loading primitives', () => {
  assert.ok(!/fetch\s*\(|XMLHttpRequest|EventSource|WebSocket|navigator\.sendBeacon|import\s*\(/.test(script));
  assert.ok(!/@import/.test(css));
  assert.ok(!/url\(\s*['"]?https?:/.test(css));
  assert.ok(!/<script[^>]+src=['"]https?:/.test(html));
});

test('cap warning and reminder constants implement the documented Stardance boundaries', () => {
  assert.match(script, /const CAP_MINUTES = 600;/);
  assert.match(script, /const REMIND_EVERY = 120;/);
  assert.match(script, /const WARN_AT_MS = 8 \* 60 \* 60 \* 1000;/);
  assert.match(script, /const DIAL_CIRCUMFERENCE = 653\.45;/);
});

test('midnight rollover banks only uncapped overflow into the new day', () => {
  assert.match(script, /const overflow = Math\.max\(0, \(state\.dayMinutes \|\| 0\) - CAP_MINUTES\);/);
  assert.match(script, /state\.dayMinutes = overflow;/);
  assert.match(script, /state\.devlogsToday = 0;/);
  assert.match(script, /state\.weekMinutes = 0;/);
});

test('milestones and compiled Markdown are written through text content rather than HTML', () => {
  assert.ok(!/\.innerHTML\s*=/.test(script));
  assert.match(script, /\$\("#template"\)\.textContent = md;/);
  assert.match(script, /txt\.textContent = item\.text;/);
  assert.match(script, /li\.textContent = `✓ Posted devlog · \$\{fmtWhen\(iso\)\}`;/);
});

test('the keyboard shortcuts and eight hour tab close guard are present', () => {
  assert.match(script, /document\.addEventListener\("keydown", \(e\) =>/);
  assert.match(script, /if \(e\.code === "Space"\)/);
  assert.match(script, /else if \(e\.key === "m" \|\| e\.key === "M"\)/);
  assert.match(script, /else if \(e\.key === "c" \|\| e\.key === "C"\)/);
  assert.match(script, /window\.addEventListener\("beforeunload", \(e\) =>/);
  assert.match(script, /state\.running && elapsedMs\(\) >= WARN_AT_MS/);
});

test('local persistence export and import stay inside the application storage key', () => {
  assert.match(script, /const KEY = "devlogtimer:v1";/);
  assert.match(script, /localStorage\.getItem\(KEY\)/);
  assert.match(script, /localStorage\.setItem\(KEY, JSON\.stringify\(state\)\)/);
  assert.match(script, /Object\.assign\(state, defaultState, imported\)/);
  assert.match(script, /JSON\.stringify\(state, null, 2\)/);
});

test('the progressive web app manifest points at local icons and standalone scope', () => {
  assert.equal(manifest.name, 'Devlog Timer');
  assert.equal(manifest.start_url, '.');
  assert.equal(manifest.scope, '.');
  assert.equal(manifest.display, 'standalone');
  assert.deepEqual(manifest.icons.map((icon) => icon.src), ['icon-192.png', 'icon-512.png']);
});

test('repository text files avoid Unicode dashes and machine-local paths', () => {
  const files = ['index.html', 'script.js', 'style.css', 'README.md', 'SECURITY.md', 'package.json', 'tests/static-integrity.test.mjs'];
  for (const rel of files) {
    const src = read(rel);
    assert.ok(!/[\u2013\u2014]/.test(src), `${rel} has an em dash or en dash`);
    assert.ok(!/\/Users\/|~\/Hub|\/private\/tmp/.test(src), `${rel} has a machine-local path`);
  }
});
