const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./load.js');

const note = { title: 'Socket it', why: 'reason', pt: { title: 'Engastar', why: 'motivo' }, source: null, patch: null, unchecked: true };
const screen = D => load(['util.js', 'strings.js', 'pages/gems.js'], ['notesPanel', 'measureName', 'measureText'], {
  D, PAGES: {}, tag: (icon, text) => text, panel: (title, body) => title + body, outLink: url => url
});

test('a note shows where it came from, and nothing takes its place when there is none', () => {
  const html = screen({ base: {}, notes: [note, { ...note, source: 'https://example.com/a', patch: '1.0', unchecked: false }] }).notesPanel();
  assert.ok(html.includes('motivo') && !html.includes('reason'));
  assert.equal(html.split('sem fonte').length, 2);
  assert.equal(html.split('não conferida nesta versão').length, 2);
  assert.ok(html.includes('https://example.com/a') && html.includes('versão 1.0'));
  assert.equal(screen({ base: {}, notes: [] }).notesPanel(), '');
});

test('the main number says what it counts', () => {
  assert.equal(screen({ base: { measure: 'use' }, notes: [] }).measureName(), 'Dano por uso');
  assert.equal(screen({ base: { measure: 'hit' }, notes: [] }).measureText(), '');
  assert.ok(screen({ base: { measure: 'totem', part: 'Slam' }, notes: [] }).measureText().endsWith('Parte medida: Slam.'));
});
