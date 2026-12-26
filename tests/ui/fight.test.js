const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./load.js');

const sim = load(['util.js', 'pages/fight-sim.js'], ['timingArgs', 'samplesOf', 'labelStep', 'effectOf'], { SMALLEST_GAIN: .05, D: { base: {} }, state: {} });
/* objetos de outro contexto não são iguais para o assert estrito */
const plain = value => JSON.parse(JSON.stringify(value));

test('only the times that the player gave go to the simulation', () => {
  const timing = {
    'skill:2:1': { mode: 'cycle', start: 0, up: 4, every: 10 }, 'skill:3:1': { mode: 'never', start: 0, up: 8, every: 6 },
    'slot:Charm 1': { mode: 'always', start: 5, up: 0, every: 0 }, buffOnslaught: { mode: 'cycle', start: 0, up: 3, every: 0 },
    buffAdrenaline: { mode: 'cycle', start: 0, up: 0, every: 0 }, usePowerCharges: { mode: 'always', start: 5, up: 0, every: 0 }
  };
  assert.deepEqual(plain(sim.timingArgs(timing, { buffOnslaught: true, buffAdrenaline: true })), {
    'skill:2:1': { start: 0, up: 4, every: 10 }, 'skill:3:1': { up: 0 }, 'slot:Charm 1': { start: 5 }, buffOnslaught: { start: 0, up: 3 }
  });
});

test('the chart keeps the average of the fight and shows the drop', () => {
  const fight = { seconds: 20, average: 140, segments: [[0, 4, 200], [4, 10, 100], [10, 14, 200], [14, 20, 100]].map(([from, to, dps]) => ({ from, to, dps })) };
  const points = sim.samplesOf(fight), mean = points.reduce((sum, p) => sum + p.dps, 0) / points.length;
  assert.equal(points.length, 100);
  assert.ok(Math.abs(mean - 140) < 1e-6);
  assert.deepEqual([points[19].dps, points[20].dps, points[50].dps].map(Math.round), [200, 100, 200]);
  // numa luta longa, um efeito menor que o passo entra na média do pedaço
  const long = sim.samplesOf({ seconds: 600, segments: [{ from: 0, to: 1, dps: 500 }, { from: 1, to: 600, dps: 100 }] });
  assert.equal(long.length, 120); assert.equal(Math.round(long[0].dps), 180);
  assert.equal(sim.labelStep(20, .2), 25);
});

test('the effect of an assumption is the change of the whole fight', () => {
  assert.equal(Math.round(sim.effectOf({ average: 200 }, 'never', 150).gain), -25);
  assert.equal(sim.effectOf({ average: 200 }, 'always', 200).same, true);
});
