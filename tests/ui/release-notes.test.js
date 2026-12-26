const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { load } = require('./load.js');

const sections = file => new Map(readFileSync(join(__dirname, '../..', file), 'utf8').split(/^## /m).slice(1).map(part => [part.slice(0, part.indexOf('\n')), part.match(/^- /gm)?.length]));

test('each version in the English changelog has the same items as the Portuguese one, newest included', () => {
  const pt = sections('CHANGELOG.md'), en = sections('CHANGELOG.en.md'), nameOf = version => version === 'Next version' ? 'Próxima versão' : version;
  assert.equal(nameOf([...en.keys()][0]), [...pt.keys()][0]);
  en.forEach((count, version) => assert.equal(count, pt.get(nameOf(version)), version));
});

test('the app shows the notes of its language, and old notes as they are', () => {
  const { releaseNotes, useLanguage } = load(['pages/settings.js'], ['releaseNotes', 'useLanguage'], { PAGES: {}, needChoices() {}, navigator: { language: 'pt-BR' } });
  const both = '- Novo\n\n## English\n\n- New\n';
  assert.deepEqual([releaseNotes(both), releaseNotes('- Antigo')], ['- Novo', '- Antigo']);
  useLanguage('en'); assert.deepEqual([releaseNotes(both), releaseNotes('- Antigo')], ['- New', '- Antigo']);
});
