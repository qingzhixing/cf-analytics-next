import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const source = readFileSync(new URL('../src/library-modal.js', import.meta.url), 'utf8');
const content = readFileSync(new URL('../content.js', import.meta.url), 'utf8');

test('library modal is exposed as a dialog with an accessible name', function () {
  assert.match(source, /modal\.setAttribute\('role', 'dialog'\)/);
  assert.match(source, /modal\.setAttribute\('aria-modal', 'true'\)/);
  assert.match(source, /modal\.setAttribute\('aria-labelledby', 'cf-library-title'\)/);
  assert.match(source, /heading\.id = 'cf-library-title'/);
  assert.match(source, /modal\.setAttribute\('tabindex', '-1'\)/);
});

test('library modal traps keyboard focus and closes on Escape', function () {
  assert.match(source, /function onKeyDown\(event\)/);
  assert.match(source, /event\.key === 'Escape'/);
  assert.match(source, /event\.key !== 'Tab'/);
  assert.match(source, /focusables\(modal\)/);
  assert.match(source, /document\.addEventListener\('keydown', onKeyDown\)/);
  assert.match(source, /document\.removeEventListener\('keydown', onKeyDown\)/);
});

test('library modal restores focus to the opener when it closes', function () {
  assert.match(source, /lastFocused = document\.activeElement;/);
  assert.match(source, /document\.contains\(lastFocused\)/);
  assert.match(source, /lastFocused\.focus\(\)/);
  assert.match(source, /const initialFocus = modal\.querySelector\('\[data-cf-library-add\]'\)/);
});

test('library cards and close button are addressable for keyboard users', function () {
  assert.match(source, /row\.setAttribute\('role', 'listitem'\)/);
  assert.match(source, /list\.setAttribute\('role', 'list'\)/);
  assert.match(source, /closeBtn\.setAttribute\('data-cf-library-close', ''\)/);
  assert.match(source, /addBtn\.type = 'button'/);
  assert.match(source, /closeBtn\.type = 'button'/);
  assert.match(content, /CFLibraryModal/);
});
