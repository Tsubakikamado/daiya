const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../src/core.js');
const examples = require('../src/examples.js');

const line = (trains, opts = {}) => C.normalize({
  headway: opts.headway ?? 3,
  stations: [
    { id: 'a', name: 'A', km: 0, tracks: 2, single: opts.single },
    { id: 'b', name: 'B', km: 60, tracks: opts.tracks ?? 2, single: opts.single },
    { id: 'c', name: 'C', km: 120, tracks: 2 },
  ],
  trains: trains.map((t) => ({ from: 'a', to: 'c', speed: 60, ...t })),
});
const types = (m) => C.findConflicts(m).map((c) => c.type);

test('running times and dwell', () => {
  const p = C.buildPaths(line([{ dep: '08:00', stops: { b: 5 } }])).paths[0].points;
  assert.deepEqual(p.map((q) => [q.arr, q.dep]), [[480, 480], [540, 545], [605, 605]]);
});

test('repeated departures', () => {
  assert.deepEqual(C.buildPaths(line([{ dep: 0, every: 30, count: 3 }])).paths.map((p) => p.points[0].dep), [0, 30, 60]);
});

test('section speed limit applies in both directions', () => {
  const m = line([{ dep: 0, speed: 120 }, { dep: 0, speed: 120, from: 'c', to: 'a' }]);
  m.stations[0].vmax = 60;
  for (const p of C.buildPaths(m).paths) assert.equal(p.points[2].arr, 90);
});

test('headway: exactly the minimum is fine, less is one conflict', () => {
  assert.deepEqual(types(line([{ dep: 0 }, { dep: 3 }])), []);
  assert.deepEqual(types(line([{ dep: 0 }, { dep: 2 }])), ['headway']);
});

test('a faster train catching up between stations, at the right place', () => {
  const [c, ...rest] = C.findConflicts(line([{ dep: 0 }, { dep: 15, speed: 120 }]));
  assert.equal(rest.length, 0);
  assert.equal(c.type, 'catch');
  assert.ok(Math.abs(c.t - 30) < 1e-6 && Math.abs(c.km - 30) < 1e-6);
});

test('overtaking at a station needs a second track', () => {
  const trains = [{ dep: 0, stops: { b: 10 } }, { dep: 35, speed: 120 }];
  assert.deepEqual(types(line(trains)), []);
  assert.deepEqual(types(line(trains, { tracks: 1 })), ['station']);
});

test('opposing trains: only single track matters', () => {
  const trains = [{ dep: 0 }, { dep: 30, from: 'c', to: 'a' }];
  assert.deepEqual(types(line(trains)), []);
  const [c] = C.findConflicts(line(trains, { single: true }));
  assert.equal(c.type, 'single');
  assert.ok(Math.abs(c.t - 75) < 1e-6 && Math.abs(c.km - 75) < 1e-6);
});

test('crossing at a loop on single track is allowed', () => {
  const trains = [{ dep: 0, stops: { b: 2 } }, { dep: 0, from: 'c', to: 'a', stops: { b: 2 } }];
  assert.deepEqual(types(line(trains, { single: true })), []);
  assert.deepEqual(types(line(trains, { single: true, tracks: 1 })), ['station']);
});

test('bad files are rejected, odd values cleaned', () => {
  assert.throws(() => C.normalize({}));
  assert.throws(() => C.normalize({ stations: [{ km: 0 }], trains: [] }));
  assert.equal(line([{ dep: '25:x', color: 'red' }]).trains[0].color, '#0b5c9e');
});

test('Enoden example runs without conflicts; Madrid–Barcelona has them until R1 leaves a minute earlier', () => {
  assert.deepEqual(types(C.normalize(examples.enoden)), []);
  const m = C.normalize(examples.madbcn);
  assert.ok(types(m).length > 0);
  m.trains.find((t) => t.name === 'R1').dep -= 1;
  assert.deepEqual(types(m), []);
});
