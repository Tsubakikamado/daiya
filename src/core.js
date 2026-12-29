// Timetable engine: turns trains into space-time paths and finds conflicts.
// No DOM here, so it runs in the browser and in Node (see test/).
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Daiya = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const EPS = 1e-6;
  const PASS = 0.05; // minutes a train is assumed to hold a station track when it runs through

  const parseTime = (s) => {
    const m = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(String(s).trim());
    return m ? +m[1] * 60 + +m[2] + (m[3] ? +m[3] / 60 : 0) : null;
  };

  const formatTime = (t) => {
    const r = Math.round(t);
    const h = ((Math.floor(r / 60) % 24) + 24) % 24;
    const m = ((r % 60) + 60) % 60;
    return String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0');
  };

  const sortedStations = (model) => model.stations.slice().sort((a, b) => a.km - b.km);

  // One train of the model may stand for several departures (every N minutes).
  function buildPaths(model) {
    const st = sortedStations(model);
    const index = new Map(st.map((s, i) => [s.id, i]));
    const paths = [];
    for (const train of model.trains) {
      const a = index.get(train.from);
      const b = index.get(train.to);
      if (a === undefined || b === undefined || a === b || !(train.speed > 0)) continue;
      const dir = b > a ? 1 : -1;
      const n = train.every > 0 ? Math.max(1, Math.floor(train.count || 1)) : 1;
      for (let k = 0; k < n; k++) {
        let t = train.dep + k * (train.every || 0);
        const points = [{ i: a, arr: t, dep: t }];
        for (let i = a; i !== b; i += dir) {
          const sec = st[Math.min(i, i + dir)]; // section data lives on its lower-km station
          const v = sec.vmax > 0 ? Math.min(train.speed, sec.vmax) : train.speed;
          t += (Math.abs(st[i + dir].km - st[i].km) / v) * 60;
          const arr = t;
          const j = i + dir;
          if (j !== b) t += Math.max(0, +(train.stops && train.stops[st[j].id]) || 0);
          points.push({ i: j, arr, dep: t });
        }
        paths.push({
          key: train.id + '#' + k, trainId: train.id, dir, points,
          name: n > 1 ? train.name + '-' + (k + 1) : train.name,
        });
      }
    }
    return { stations: st, paths };
  }

  function sectionRuns(paths, count) {
    const runs = Array.from({ length: count }, () => []);
    for (const p of paths) {
      for (let q = 0; q + 1 < p.points.length; q++) {
        const u = p.points[q], w = p.points[q + 1];
        runs[Math.min(u.i, w.i)].push({ p, dir: p.dir, tin: u.dep, tout: w.arr });
      }
    }
    return runs;
  }

  // Where two trains sharing a section are at the same km, clamped to their overlap.
  function crossing(a, b, k0, k1) {
    const pos = (r, t) => {
      const f = (t - r.tin) / (r.tout - r.tin);
      return r.dir > 0 ? k0 + f * (k1 - k0) : k1 - f * (k1 - k0);
    };
    const lo = Math.max(a.tin, b.tin), hi = Math.min(a.tout, b.tout);
    const d0 = pos(a, lo) - pos(b, lo), d1 = pos(a, hi) - pos(b, hi);
    const t = d0 === d1 ? lo : lo + (hi - lo) * Math.min(1, Math.max(0, d0 / (d0 - d1)));
    return { t, km: pos(a, t) };
  }

  function findConflicts(model, built) {
    const { stations: st, paths } = built || buildPaths(model);
    const H = Math.max(0, +model.headway || 0);
    const found = [];
    const last = new Map(); // merges the same clash over consecutive sections

    const add = (type, a, b, sec, t, km, gap) => {
      const key = type + '|' + [a.key, b.key].sort().join('|');
      const prev = last.get(key);
      if (prev && prev.secTo === sec - 1) {
        prev.secTo = sec;
        if (gap !== undefined && gap < prev.gap) Object.assign(prev, { t, km, gap });
        return;
      }
      const c = { type, trains: [a, b], secFrom: sec, secTo: sec, t, km, gap };
      last.set(key, c);
      found.push(c);
    };

    sectionRuns(paths, Math.max(0, st.length - 1)).forEach((runs, i) => {
      const k0 = st[i].km, k1 = st[i + 1].km;
      runs.sort((x, y) => x.tin - y.tin);
      for (let x = 0; x < runs.length; x++) {
        for (let y = x + 1; y < runs.length; y++) {
          const a = runs[x], b = runs[y];
          if (b.tin >= a.tout + H) continue;
          if (a.dir === b.dir) {
            const gapIn = b.tin - a.tin, gapOut = b.tout - a.tout;
            if (gapOut < -EPS) {
              const c = crossing(a, b, k0, k1);
              add('catch', a.p, b.p, i, c.t, c.km);
            } else if (Math.min(gapIn, gapOut) < H - EPS) {
              const atEntry = gapIn <= gapOut;
              const km = (a.dir > 0) === atEntry ? k0 : k1;
              add('headway', a.p, b.p, i, atEntry ? b.tin : b.tout, km, Math.min(gapIn, gapOut));
            }
          } else if (st[i].single && b.tin < a.tout - EPS) {
            const c = crossing(a, b, k0, k1);
            add('single', a.p, b.p, i, c.t, c.km);
          }
        }
      }
    });

    st.forEach((s, i) => {
      const cap = s.tracks > 0 ? s.tracks : 1;
      const ev = [];
      for (const p of paths) {
        const q = p.points.find((o) => o.i === i);
        if (q) ev.push({ t: q.arr - PASS, d: 1, p }, { t: q.dep + PASS, d: -1, p });
      }
      ev.sort((x, y) => x.t - y.t || x.d - y.d);
      const here = new Set();
      let open = null;
      for (const e of ev) {
        if (e.d > 0) here.add(e.p); else here.delete(e.p);
        if (here.size > cap) {
          if (!open) {
            open = { type: 'station', trains: [], t: e.t + PASS, km: s.km, station: i, cap };
            found.push(open);
          }
          for (const p of here) if (!open.trains.includes(p)) open.trains.push(p);
        } else open = null;
      }
    });

    return found.sort((a, b) => a.t - b.t);
  }

  // Checks a file loaded by the user and returns a clean copy, or throws.
  function normalize(raw) {
    if (!raw || !Array.isArray(raw.stations) || !Array.isArray(raw.trains)) throw new Error('format');
    const num = (v, d) => (v !== null && v !== '' && Number.isFinite(+v) ? +v : d);
    const stations = raw.stations.slice(0, 200).map((s, i) => ({
      id: String(s.id ?? 's' + i), name: String(s.name ?? ''), km: num(s.km, 0),
      tracks: Math.max(1, Math.round(num(s.tracks, 2))), single: !!s.single, vmax: Math.max(0, num(s.vmax, 0)),
    }));
    if (stations.length < 2) throw new Error('format');
    const ids = new Set(stations.map((s) => s.id));
    if (ids.size !== stations.length) throw new Error('format');
    const trains = raw.trains.slice(0, 300).map((r, i) => {
      const stops = {};
      for (const [k, v] of Object.entries(r.stops || {})) if (ids.has(k) && +v > 0) stops[k] = +v;
      return {
        id: 't' + i, name: String(r.name ?? 'T' + (i + 1)),
        color: /^#[0-9a-f]{6}$/i.test(r.color) ? r.color : '#0b5c9e',
        from: String(r.from), to: String(r.to),
        dep: num(typeof r.dep === 'string' ? parseTime(r.dep) : r.dep, 420),
        speed: num(r.speed, 100), every: Math.max(0, num(r.every, 0)),
        count: Math.min(200, Math.max(1, Math.round(num(r.count, 1)))), stops,
      };
    });
    return { name: String(raw.name ?? ''), headway: Math.max(0, num(raw.headway, 3)), stations, trains };
  }

  return { parseTime, formatTime, sortedStations, buildPaths, findConflicts, normalize };
});
