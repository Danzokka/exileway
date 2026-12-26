const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync, readdirSync } = require('node:fs');
const { join } = require('node:path');
const { load } = require('./load.js');

const NOTHING = () => {}, UI = join(__dirname, '../../ui');

test('a choice made after switching the character does not bring the old one back', async () => {
  const sent = [], heard = {}, part = { classList: { add: NOTHING } };
  const old = { build: 'A', plan: 'p', otherBuilds: ['C'], mainSkills: {}, contrast: 'system' };
  const { wireLook } = load(['look-settings.js'], ['wireLook'], {
    CHOICES: { settings: old }, LOOK: {}, api: { choose: async change => { sent.push(change); } }, onSeg: (id, pick) => { heard[id] = pick; }, $: () => part, complain: assert.fail, go: assert.fail
  });
  wireLook(); await heard['set-contrast']('on');
  assert.deepEqual(JSON.parse(JSON.stringify(sent)), [{ contrast: 'on' }]);
});

test('no screen sends the whole copy of the choices', () => {
  const scripts = readdirSync(UI, { recursive: true }).filter(f => f.endsWith('.js')).map(f => readFileSync(join(UI, f), 'utf8')).join('\n');
  assert.ok(scripts.match(/api\.choose\(/g).length > 5);
  assert.doesNotMatch(scripts, /api\.choose\(\{ \.\.\./);
});
