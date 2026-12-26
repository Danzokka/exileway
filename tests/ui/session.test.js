const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./load.js');

const { sessionsIn, mapsIn, mapTime, lasted } = load(['pages/session.js'], ['sessionsIn', 'mapsIn', 'mapTime', 'lasted'], { PAGES: {}, setInterval() {}, listen() {} });
const MIN = 6e4, at = time => `2026/12/24 ${time}:00`;
const areas = { MapA: { name: 'Alpha', kind: 'map' }, MapB: { name: 'Beta', kind: 'map' }, Den: { name: 'Den', kind: 'hideout' }, Town: { name: 'Town', kind: 'other' } };
const area = (time, id, seed = 1, level = 80) => ({ at: at(time), kind: 'area', id, level, seed });
const death = (time, name = 'Tester') => ({ at: at(time), kind: 'death', name });
const opened = (time, closed) => ({ at: at(time), kind: 'opened', closed: closed ? at(closed) : '' });
const read = (events, last, names = ['Tester']) => sessionsIn({ events, areas, names, last: at(last) });

test('time goes to where the player was, and going back to a map is the same map', () => {
  const [s, ...more] = read([opened('10:00'), area('10:01', 'Den'), area('10:06', 'MapA', 7), area('10:10', 'Den'), area('10:12', 'MapA', 7), area('10:15', 'MapA', 8), area('10:20', 'Town')], '10:30');
  assert.equal(more.length, 0);
  assert.deepEqual([s.maps.length, mapTime(s), s.hideout, s.other, s.time], [2, 12 * MIN, 7 * MIN, 11 * MIN, 30 * MIN]);
});

test('a quick return is the same session and the time away does not count', () => {
  const back = (closed, open) => read([opened('10:00'), area('10:00', 'MapA', 7), opened(open, closed), area(open, 'MapA', 7)], '11:00');
  const [s, ...more] = back('10:10', '10:15');
  assert.deepEqual([more.length, s.maps.length, mapTime(s), s.time], [0, 1, 55 * MIN, 55 * MIN]);
  const two = back('10:10', '10:20');
  assert.deepEqual([two.length, two[0].time, two[1].time], [2, 10 * MIN, 40 * MIN]);
});

test('a long silence ends the session even when the log does not say that the game closed', () => {
  const list = read([area('08:00', 'MapA', 7), area('08:10', 'Den'), area('13:00', 'MapB', 9)], '13:05');
  assert.deepEqual([...list.map(s => s.time)], [10 * MIN, 5 * MIN]);
});

test('only the deaths and levels of the player count, with the area where they happened', () => {
  const events = [area('10:00', 'MapB', 3, 81), death('10:02'), death('10:03', 'Friend'), { at: at('10:04'), kind: 'level', name: 'Friend', level: 95 }, { at: at('10:05'), kind: 'level', name: 'Tester', level: 91 }];
  const [s] = read(events, '10:06');
  assert.equal(s.deaths.length, 1);
  assert.deepEqual([s.deaths[0].name, s.deaths[0].level, s.maps[0].deaths, s.levels.length, s.levels[0].level], ['Beta', 81, 1, 1, 91]);
  assert.equal(read(events, '10:06', [])[0].deaths.length, 0);
});

test('a death knows the time in the area and the level of the character', () => {
  const reach = (time, level) => ({ at: at(time), kind: 'level', name: 'Tester', level });
  const events = [area('10:00', 'MapA', 3), death('10:02'), area('10:03', 'Den'), area('10:05', 'MapA', 3), reach('10:06', 91), death('10:07'), area('10:08', 'Town'), death('10:11')];
  const [s] = sessionsIn({ events, areas, names: ['Tester'], levels: { Tester: { level: 90, at: at('09:00') } }, last: at('10:12') });
  assert.deepEqual([...s.deaths.map(d => [d.id, d.reached, d.stayed / MIN].join(' '))], [`${at('10:02')} 90 2`, `${at('10:07')} 91 5`, `${at('10:11')} 91 3`]);
});

test('maps that kill the most come first', () => {
  const list = read([area('10:00', 'MapA', 1), area('10:04', 'MapA', 2, 82), area('10:10', 'MapB', 3), death('10:11')], '10:12'), rows = mapsIn(list);
  assert.deepEqual([...rows.map(m => m.name)], ['Beta', 'Alpha']);
  assert.deepEqual([rows[1].runs, rows[1].time, rows[1].low, rows[1].high], [2, 10 * MIN, 80, 82]);
});

test('durations are short to read', () => {
  assert.deepEqual([42e3, 260e3, 12 * MIN + 5e3, 72 * MIN, 120 * MIN].map(lasted).join('; '), '42 s; 4 min 20 s; 12 min; 1 h 12 min; 2 h');
});
