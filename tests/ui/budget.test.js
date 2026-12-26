const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./load.js');

const lab = load(['util.js', 'pages/lab.js'], ['pieceQuestion', 'budgetProblem'], {
  PAGES: {}, state: {}, ELEMENTS: () => [], rateItems: null, COINS: [['exalted', 'Exalted']], slotName: slot => slot,
  readNumber: text => text === '' ? 0 : Number(text)
});
const ask = (min, max) => lab.pieceQuestion('Ring 1', 'Loop', { min, max, coin: 'exalted' });

test('the price range goes to the question and to the search', () => {
  assert.match(ask('10', '50').text, /de 10 a 50 Exalted/);
  assert.match(ask('10', '50').body, /min_price 10, max_price 50, currency exalted/);
  assert.match(ask('', '50').text, /até 50 Exalted/);
  assert.match(ask('10', '').text, /a partir de 10 Exalted/);
  assert.equal(ask('', '').body, 'the Ring 1 slot, now with "Loop"');
});

test('a range that makes no sense is refused', () => {
  assert.equal(lab.budgetProblem({ min: '10', max: '50' }), '');
  assert.equal(lab.budgetProblem({ min: '10', max: '' }), '');
  assert.notEqual(lab.budgetProblem({ min: '50', max: '10' }), '');
  assert.notEqual(lab.budgetProblem({ min: 'dez', max: '' }), '');
});
