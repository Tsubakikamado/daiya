(function () {
  'use strict';
  const { formatTime, parseTime, sortedStations, buildPaths, findConflicts, normalize } = window.Daiya;
  const INKS = ['#0b5c9e', '#1d7a4c', '#8a4b08', '#6a3d9a', '#b8357a', '#2b2b2b'];
  const ALERT = '#c8201e';
  const TOP = 34, BOTTOM = 18, NAMES = 172;
  const $ = (id) => document.getElementById(id);

  const TEXT = {
    en: {
      example: 'Load an example…', open: 'Open', save: 'Save', undo: 'Undo', zoom: 'Zoom', trains: 'Trains', line: 'Line',
      addTrain: 'Add train', name: 'Name', from: 'From', to: 'To', dep: 'Departs', speed: 'Running speed (km/h)',
      every: 'Repeat every (min)', count: 'Departures', color: 'Colour', stops: 'Stops at', dwell: 'Minutes',
      copy: 'Duplicate', del: 'Delete', lineName: 'Line name', headway: 'Minimum headway (min)', station: 'Station',
      tracks: 'Tracks', single: 'Single', addStation: 'Add station',
      lineNote: 'Tick “Single” if the section to the next station is single track.',
      dragNote: 'Drag a train on the diagram to change its departure. With the keyboard, use the left and right arrows.',
      none: 'No conflicts', n: (n) => (n === 1 ? '1 conflict' : n + ' conflicts'),
      catch: (a, b, s) => `${b} catches up with ${a} between ${s}`,
      headwayC: (a, b, s, g) => `${a} and ${b} run ${g} min apart at ${s}`,
      singleC: (a, b, s) => `${a} and ${b} meet head-on on single track between ${s}`,
      stationC: (l, s, c) => `${s} has ${c} ${c === 1 ? 'track' : 'tracks'} for ${l}`,
      and: ' and ', bad: 'That file is not a Daiya line.', newStation: 'New station',
    },
    es: {
      example: 'Cargar un ejemplo…', open: 'Abrir', save: 'Guardar', undo: 'Deshacer', zoom: 'Zoom', trains: 'Trenes', line: 'Línea',
      addTrain: 'Añadir tren', name: 'Nombre', from: 'Origen', to: 'Destino', dep: 'Salida', speed: 'Velocidad de marcha (km/h)',
      every: 'Repetir cada (min)', count: 'Salidas', color: 'Color', stops: 'Para en', dwell: 'Minutos',
      copy: 'Duplicar', del: 'Eliminar', lineName: 'Nombre de la línea', headway: 'Intervalo mínimo (min)', station: 'Estación',
      tracks: 'Vías', single: 'Única', addStation: 'Añadir estación',
      lineNote: 'Marca «Única» si el tramo hasta la estación siguiente es de vía única.',
      dragNote: 'Arrastra un tren en la malla para cambiar su salida. Con el teclado, usa las flechas izquierda y derecha.',
      none: 'Sin conflictos', n: (n) => (n === 1 ? '1 conflicto' : n + ' conflictos'),
      catch: (a, b, s) => `${b} alcanza a ${a} entre ${s}`,
      headwayC: (a, b, s, g) => `${a} y ${b} circulan a ${g} min en ${s}`,
      singleC: (a, b, s) => `${a} y ${b} se encuentran de frente en vía única entre ${s}`,
      stationC: (l, s, c) => `${s} tiene ${c} ${c === 1 ? 'vía' : 'vías'} para ${l}`,
      and: ' y ', bad: 'Ese archivo no es una línea de Daiya.', newStation: 'Estación nueva',
    },
  };

  const store = {
    get(k) { try { return localStorage.getItem('daiya.' + k); } catch { return null; } },
    set(k, v) { try { localStorage.setItem('daiya.' + k, v); } catch { /* private mode */ } },
  };

  let lang = store.get('lang') || ((navigator.language || '').startsWith('es') ? 'es' : 'en');
  let model, tab = 'trains', openId = null, picked = null, ppm = 5, built, conflicts, view;
  const history = [];
  try { model = normalize(JSON.parse(store.get('line'))); } catch { model = normalize(window.DaiyaExamples.madbcn); }
  const t = (k) => TEXT[lang][k];

  // ---- small DOM helpers (text always goes in as text, never as HTML) ----
  function el(tag, props, ...kids) {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) {
      if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
      else if (k === 'ink') n.style.setProperty('--c', v);
      else if (k in n && k !== 'list') n[k] = v;
      else n.setAttribute(k, v);
    }
    n.append(...kids.filter((k) => k !== null && k !== undefined));
    return n;
  }
  function svg(tag, attrs, ...kids) {
    const n = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [k, v] of Object.entries(attrs || {})) n.setAttribute(k, v);
    n.append(...kids);
    return n;
  }

  // ---- state changes ----
  function change(fn, { side = true } = {}) {
    history.push(JSON.stringify(model));
    if (history.length > 100) history.shift();
    fn();
    refresh(side);
  }
  function refresh(side = true) {
    store.set('line', JSON.stringify(model));
    picked = null;
    draw();
    if (side) drawSide();
    $('undo').disabled = !history.length;
  }
  function load(raw) {
    const next = normalize(raw);
    change(() => { model = next; openId = null; });
    fit();
  }
  const uid = (p, list) => { let i = list.length; while (list.some((o) => o.id === p + i)) i++; return p + i; };

  // ---- top bar ----
  function drawBar() {
    document.documentElement.lang = lang;
    const file = el('input', { type: 'file', accept: '.json,application/json', hidden: true, onchange: async () => {
      if (!file.files[0]) return;
      try { load(JSON.parse(await file.files[0].text())); } catch { alert(t('bad')); }
      file.value = '';
    } });
    const pick = el('select', { 'aria-label': t('example'), onchange: () => { load(window.DaiyaExamples[pick.value]); pick.value = ''; } },
      el('option', { value: '' }, t('example')),
      ...Object.entries(window.DaiyaExamples).map(([k, e]) => el('option', { value: k }, e.name)));
    $('bar').replaceChildren(
      el('h1', {}, 'Daiya'), pick, file,
      el('button', { onclick: () => file.click() }, t('open')),
      el('button', { onclick: () => download(new Blob([JSON.stringify(model, null, 2)], { type: 'application/json' }), 'json') }, t('save')),
      el('button', { onclick: () => download(new Blob([exportSvg()], { type: 'image/svg+xml' }), 'svg') }, 'SVG'),
      el('button', { onclick: exportPng }, 'PNG'),
      el('button', { id: 'undo', disabled: !history.length, onclick: undo }, t('undo')),
      el('span', { className: 'gap' }),
      el('label', {}, t('zoom'), el('input', { id: 'zoom', type: 'range', min: 1, max: 16, step: .25, value: ppm, oninput: (e) => zoomTo(+e.target.value) })),
      el('button', { onclick: () => { lang = lang === 'es' ? 'en' : 'es'; store.set('lang', lang); drawBar(); draw(); drawSide(); } }, lang === 'es' ? 'English' : 'Español'),
    );
  }
  function undo() {
    if (!history.length) return;
    model = JSON.parse(history.pop());
    refresh();
  }

  // ---- side panel ----
  function drawSide() {
    const keep = $('side').scrollTop;
    const tabBtn = (k) => el('button', { role: 'tab', 'aria-selected': tab === k, onclick: () => { tab = k; drawSide(); } }, t(k));
    $('side').replaceChildren(
      el('div', { className: 'tabs', role: 'tablist' }, tabBtn('trains'), tabBtn('line')),
      ...(tab === 'trains' ? trainPanel() : linePanel()));
    $('side').scrollTop = keep;
  }

  function trainPanel() {
    const st = sortedStations(model);
    const nameOf = (id) => (st.find((s) => s.id === id) || { name: '?' }).name;
    return [
      ...model.trains.map((r) => el('div', { className: 'train', ink: r.color },
        el('button', { 'aria-expanded': openId === r.id, onclick: () => { openId = openId === r.id ? null : r.id; drawSide(); draw(); } },
          el('b', {}, r.name), el('span', {}, formatTime(r.dep)), el('i', {}, nameOf(r.from) + ' → ' + nameOf(r.to))),
        openId === r.id ? trainForm(r, st) : null)),
      el('button', { onclick: () => change(() => {
        const id = uid('t', model.trains);
        model.trains.push({ id, name: 'T' + (model.trains.length + 1), color: INKS[model.trains.length % INKS.length],
          from: st[0].id, to: st[st.length - 1].id, dep: model.trains[0] ? model.trains[0].dep : 420,
          speed: model.trains[0] ? model.trains[0].speed : 100, every: 0, count: 1, stops: {} });
        openId = id;
      }) }, t('addTrain')),
      el('p', { className: 'note' }, t('dragNote')),
    ];
  }

  function trainForm(r, st) {
    const set = (k, v) => change(() => { r[k] = v; });
    const number = (k, min, step = 1) => el('input', { type: 'number', min, step, value: r[k],
      onchange: (e) => set(k, Math.max(min, +e.target.value || min)) });
    const place = (k) => el('select', { onchange: (e) => set(k, e.target.value) },
      ...st.map((s) => el('option', { value: s.id, selected: s.id === r[k] }, s.name)));
    const a = st.findIndex((s) => s.id === r.from), b = st.findIndex((s) => s.id === r.to);
    let mid = st.slice(Math.min(a, b) + 1, Math.max(a, b));
    if (b < a) mid = mid.reverse();
    return el('div', { className: 'form' },
      el('label', {}, t('name'), el('input', { value: r.name, onchange: (e) => set('name', e.target.value) })),
      el('label', {}, t('dep'), el('input', { type: 'time', value: formatTime(r.dep), onchange: (e) => { const v = parseTime(e.target.value); if (v !== null) set('dep', v); } })),
      el('label', {}, t('from'), place('from')), el('label', {}, t('to'), place('to')),
      el('label', { className: 'wide' }, t('speed'), number('speed', 1)),
      el('label', {}, t('every'), number('every', 0)), el('label', {}, t('count'), number('count', 1)),
      el('div', { className: 'inks wide', role: 'group', 'aria-label': t('color') },
        ...INKS.map((c, i) => el('button', { ink: c, 'aria-label': t('color') + ' ' + (i + 1), 'aria-pressed': c === r.color, onclick: () => set('color', c) }))),
      mid.length ? el('table', { className: 'stops wide' },
        el('tr', {}, el('th', { colSpan: 2 }, t('stops')), el('th', {}, t('dwell'))),
        ...mid.map((s) => {
          const on = r.stops[s.id] > 0;
          return el('tr', {},
            el('td', {}, el('input', { type: 'checkbox', checked: on, 'aria-label': s.name, onchange: () => change(() => { if (on) delete r.stops[s.id]; else r.stops[s.id] = 2; }) })),
            el('td', {}, s.name),
            el('td', {}, on ? el('input', { type: 'number', min: 0, step: .1, value: r.stops[s.id], 'aria-label': t('dwell') + ', ' + s.name,
              onchange: (e) => change(() => { const v = +e.target.value; if (v > 0) r.stops[s.id] = v; else delete r.stops[s.id]; }) }) : null));
        })) : null,
      el('button', { onclick: () => change(() => {
        const copy = JSON.parse(JSON.stringify(r));
        copy.id = uid('t', model.trains); copy.name += '′'; copy.dep += 10;
        model.trains.push(copy); openId = copy.id;
      }) }, t('copy')),
      el('button', { onclick: () => change(() => { model.trains = model.trains.filter((x) => x !== r); openId = null; }) }, t('del')));
  }

  function linePanel() {
    const st = sortedStations(model);
    const cell = (s, k, opts) => el('td', {}, el('input', { value: s[k], 'aria-label': t(k === 'name' ? 'station' : k === 'km' ? 'station' : 'tracks') + ' ' + k, ...opts }));
    return [
      el('label', { className: 'field' }, t('lineName'), el('input', { value: model.name, onchange: (e) => change(() => { model.name = e.target.value; }) })),
      el('label', { className: 'field' }, t('headway'), el('input', { type: 'number', min: 0, step: .5, value: model.headway, onchange: (e) => change(() => { model.headway = Math.max(0, +e.target.value || 0); }) })),
      el('table', { className: 'line' },
        el('tr', {}, ...['station', null, 'tracks', 'single', null].map((k, i) => el('th', {}, k ? t(k) : i === 1 ? 'km' : ''))),
        ...st.map((s, i) => el('tr', {},
          cell(s, 'name', { onchange: (e) => change(() => { s.name = e.target.value; }) }),
          cell(s, 'km', { type: 'number', step: .1, onchange: (e) => change(() => { s.km = +e.target.value || 0; }) }),
          cell(s, 'tracks', { type: 'number', min: 1, onchange: (e) => change(() => { s.tracks = Math.max(1, Math.round(+e.target.value) || 1); }) }),
          el('td', {}, i < st.length - 1 ? el('input', { type: 'checkbox', checked: s.single, 'aria-label': t('single') + ', ' + s.name, onchange: () => change(() => { s.single = !s.single; }) }) : null),
          el('td', {}, el('button', { className: 'x', disabled: st.length < 3, 'aria-label': t('del') + ' ' + s.name, onclick: () => change(() => removeStation(s, st)) }, '×'))))),
      el('div', { className: 'row' }, el('button', { onclick: () => change(() => {
        const last = st[st.length - 1], prev = st[st.length - 2];
        model.stations.push({ id: uid('n', model.stations), name: t('newStation'), km: Math.round((last.km + (last.km - prev.km)) * 10) / 10, tracks: 2, single: false, vmax: 0 });
      }) }, t('addStation'))),
      el('p', { className: 'note' }, t('lineNote')),
    ];
  }
  function removeStation(s, st) {
    const i = st.indexOf(s);
    model.stations = model.stations.filter((x) => x !== s);
    for (const r of model.trains) {
      delete r.stops[s.id];
      // a train that started or ended here now does so at the neighbour on its own route
      const down = st.findIndex((x) => x.id === r.to) > st.findIndex((x) => x.id === r.from);
      if (r.from === s.id) r.from = st[down ? i + 1 : i - 1].id;
      else if (r.to === s.id) r.to = st[down ? i - 1 : i + 1].id;
    }
    model.trains = model.trains.filter((r) => r.from !== r.to);
  }

  // ---- diagram ----
  function layout() {
    built = buildPaths(model);
    conflicts = findConflicts(model, built);
    let lo = Infinity, hi = -Infinity;
    for (const p of built.paths) { lo = Math.min(lo, p.points[0].dep); hi = Math.max(hi, p.points[p.points.length - 1].arr); }
    if (!built.paths.length) { lo = 420; hi = 600; }
    if (!(view && view.frozen)) view = { t0: Math.floor((lo - 5) / 30) * 30, t1: Math.ceil((hi + 5) / 30) * 30 };
    const st = built.stations;
    view.h = Math.max(320, $('sheet').clientHeight - 16);
    view.k0 = st[0].km; view.k1 = st[st.length - 1].km;
  }
  const X = (m) => (m - view.t0) * ppm;
  const Y = (km) => TOP + ((km - view.k0) / (view.k1 - view.k0 || 1)) * (view.h - TOP - BOTTOM);

  function draw() {
    layout();
    $('names').replaceChildren(namesSvg());
    const at = $('scroll').scrollLeft;
    $('scroll').replaceChildren(sheetSvg(true));
    $('scroll').scrollLeft = at;
    drawIssues();
  }

  function namesSvg() {
    const st = built.stations, g = svg('svg', { width: NAMES, height: view.h, 'font-size': 12.5, 'font-family': 'Helvetica Neue, Helvetica, Arial, Hiragino Sans, Noto Sans JP, sans-serif' });
    // labels are nudged apart when stations are close together
    const ys = st.map((s) => Y(s.km));
    for (let i = 1; i < ys.length; i++) ys[i] = Math.max(ys[i], ys[i - 1] + 14);
    let floor = view.h - 5;
    for (let i = ys.length - 1; i >= 0; i--) { ys[i] = Math.min(ys[i], floor); floor = ys[i] - 14; }
    st.forEach((s, i) => {
      const y = Y(s.km), x = NAMES - 12;
      if (i < st.length - 1) {
        const y2 = Y(st[i + 1].km);
        for (const dx of s.single ? [0] : [-2, 2]) g.append(svg('line', { x1: x + dx, x2: x + dx, y1: y, y2, stroke: '#17211f', 'stroke-width': 1.4 }));
      }
      if (Math.abs(ys[i] - y) > 1) g.append(svg('path', { d: `M${x - 6} ${y}L${x - 13} ${ys[i]}`, stroke: '#9fb0ad', fill: 'none' }));
      const label = svg('text', { x: x - 16, y: ys[i] + 4, 'text-anchor': 'end', fill: '#17211f' });
      label.textContent = s.name.length > 22 ? s.name.slice(0, 21) + '…' : s.name;
      g.append(label);
    });
    st.forEach((s) => g.append(svg('circle', { cx: NAMES - 12, cy: Y(s.km), r: 4, fill: '#fff', stroke: '#17211f', 'stroke-width': 1.6 })));
    return g;
  }

  function sheetSvg(live) {
    const w = (view.t1 - view.t0) * ppm, bottom = view.h - BOTTOM;
    const root = svg('svg', { width: w, height: view.h, 'font-family': 'Helvetica Neue, Helvetica, Arial, Hiragino Sans, Noto Sans JP, sans-serif' });
    const step = ppm >= 8 ? 1 : ppm >= 4 ? 2 : ppm >= 2 ? 5 : 10;
    const labelStep = ppm >= 5 ? 10 : ppm >= 1.6 ? 30 : 60;
    for (let m = view.t0; m <= view.t1; m += step) {
      const hour = m % 60 === 0, ten = m % 10 === 0;
      root.append(svg('line', { x1: X(m), x2: X(m), y1: TOP, y2: bottom, stroke: hour ? '#4d9189' : ten ? '#97c2bc' : '#dbeae7', 'stroke-width': hour ? 1.5 : 1 }));
    }
    for (let m = Math.ceil(view.t0 / labelStep) * labelStep; m < view.t1; m += labelStep) {
      const lab = svg('text', { x: X(m) + (m === view.t0 ? 2 : 0), y: 22, 'text-anchor': m === view.t0 ? 'start' : 'middle', 'font-size': m % 60 ? 11.5 : 14, 'font-weight': m % 60 ? 400 : 700, fill: m % 60 ? '#566562' : '#17211f' });
      lab.textContent = m % 60 ? ':' + String(m % 60).padStart(2, '0') : formatTime(m);
      root.append(lab);
    }
    for (const s of built.stations) root.append(svg('line', { x1: 0, x2: w, y1: Y(s.km), y2: Y(s.km), stroke: s.tracks > 1 ? '#4d9189' : '#97c2bc', 'stroke-width': 1 }));

    const inks = new Map(model.trains.map((r) => [r.id, r.color]));
    const hot = picked === null ? null : new Set(conflicts[picked] ? conflicts[picked].trains.map((p) => p.key) : []);
    for (const p of built.paths) {
      const d = p.points.map((q, i) => `${i ? 'L' : 'M'}${X(q.arr).toFixed(1)} ${Y(built.stations[q.i].km).toFixed(1)}` + (q.dep > q.arr ? `H${X(q.dep).toFixed(1)}` : '')).join('');
      const strong = hot ? hot.has(p.key) : p.trainId === openId;
      const g = svg('g', { class: 'path', opacity: hot && !strong ? .25 : 1 },
        svg('path', { class: 'ink', d, fill: 'none', stroke: inks.get(p.trainId), 'stroke-width': strong ? 3.4 : 2, 'stroke-linejoin': 'round' }));
      // train number along its first long section
      let best = null;
      for (let i = 0; i + 1 < p.points.length; i++) {
        const u = p.points[i], v = p.points[i + 1];
        const x1 = X(u.dep), y1 = Y(built.stations[u.i].km), x2 = X(v.arr), y2 = Y(built.stations[v.i].km);
        const len = Math.hypot(x2 - x1, y2 - y1);
        if (!best || len > best.len * 1.25) best = { len, x: x1 + (x2 - x1) * .3, y: y1 + (y2 - y1) * .3, a: Math.atan2(y2 - y1, x2 - x1) * 180 / Math.PI };
      }
      if (best && best.len > p.name.length * 8 + 12) {
        const lab = svg('text', { transform: `translate(${best.x} ${best.y}) rotate(${best.a})`, dy: -4, 'text-anchor': 'middle', 'font-size': 11.5, fill: inks.get(p.trainId) });
        lab.textContent = p.name;
        g.append(lab);
      }
      if (live) {
        const last = p.points[p.points.length - 1];
        g.setAttribute('tabindex', 0);
        g.setAttribute('role', 'button');
        g.setAttribute('data-key', p.key);
        g.setAttribute('aria-label', `${p.name}, ${formatTime(p.points[0].dep)}–${formatTime(last.arr)}`);
        g.append(svg('path', { class: 'hit', d, fill: 'none', stroke: 'transparent', 'stroke-width': 16, 'pointer-events': 'stroke' }));
        wire(g, p);
      }
      root.append(g);
    }
    conflicts.forEach((c, i) => root.append(svg('circle', { cx: X(c.t), cy: Y(c.km), r: picked === i ? 11 : 7, fill: ALERT, 'fill-opacity': .16, stroke: ALERT, 'stroke-width': 2, 'pointer-events': 'none' })));
    return root;
  }

  // Dragging changes the departure in whole minutes; repeated departures move together.
  let drag = null;
  function wire(g, p) {
    const train = model.trains.find((r) => r.id === p.trainId);
    g.addEventListener('pointerdown', (e) => {
      if (e.button) return;
      e.preventDefault();
      hideTip();
      drag = { train, x: e.clientX, dep: train.dep, before: JSON.stringify(model), moved: false };
      view.frozen = true;
    });
    g.addEventListener('pointermove', (e) => { if (!drag) showTip(p, e); });
    g.addEventListener('pointerleave', hideTip);
    g.addEventListener('keydown', (e) => {
      const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
      if (!d) return;
      e.preventDefault();
      change(() => { train.dep = Math.max(0, train.dep + d); });
      const again = [...document.querySelectorAll('.path')].find((n) => n.dataset.key === p.key);
      if (again) again.focus({ preventScroll: true });
    });
  }
  window.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const dep = Math.max(0, drag.dep + Math.round((e.clientX - drag.x) / ppm));
    if (dep === drag.train.dep) return;
    drag.moved = true;
    drag.train.dep = dep;
    picked = null;
    draw();
    tip(e, `${drag.train.name}: ${formatTime(dep)}`);
  });
  function endDrag() {
    if (!drag) return;
    const { moved, before, train } = drag;
    drag = null;
    view.frozen = false;
    hideTip();
    if (moved) { history.push(before); refresh(); }
    else { openId = train.id; tab = 'trains'; picked = null; draw(); drawSide(); }
  }
  window.addEventListener('pointerup', endDrag);
  window.addEventListener('pointercancel', endDrag);

  function tip(e, text) {
    const n = $('tip');
    n.textContent = text;
    n.hidden = false;
    n.style.left = Math.min(e.clientX + 14, innerWidth - n.offsetWidth - 8) + 'px';
    n.style.top = Math.min(e.clientY + 16, innerHeight - n.offsetHeight - 8) + 'px';
  }
  const hideTip = () => { $('tip').hidden = true; };
  function showTip(p, e) {
    const y = e.clientY - $('scroll').getBoundingClientRect().top;
    const near = p.points.reduce((a, b) => (Math.abs(Y(built.stations[b.i].km) - y) < Math.abs(Y(built.stations[a.i].km) - y) ? b : a));
    const time = near.dep > near.arr ? formatTime(near.arr) + '–' + formatTime(near.dep) : formatTime(near.arr);
    tip(e, `${p.name}: ${built.stations[near.i].name} ${time}`);
  }

  function describe(c) {
    const st = built.stations, [a, b] = c.trains.map((p) => p.name);
    const between = c.type !== 'station' && st[c.secFrom].name + t('and') + st[c.secTo + 1].name;
    if (c.type === 'catch') return t('catch')(a, b, between);
    if (c.type === 'single') return t('singleC')(a, b, between);
    if (c.type === 'station') return t('stationC')(c.trains.map((p) => p.name).join(', '), st[c.station].name, c.cap);
    const at = st.reduce((x, y) => (Math.abs(y.km - c.km) < Math.abs(x.km - c.km) ? y : x));
    return t('headwayC')(a, b, at.name, c.gap.toLocaleString(lang, { maximumFractionDigits: 1 }));
  }
  function drawIssues() {
    const box = $('issues');
    box.className = conflicts.length ? 'bad' : '';
    box.replaceChildren(el('h2', {}, conflicts.length ? t('n')(conflicts.length) : t('none')),
      ...conflicts.map((c, i) => el('button', { 'aria-pressed': picked === i, onclick: () => {
        picked = picked === i ? null : i;
        draw();
        if (picked !== null) $('scroll').scrollLeft = X(c.t) - $('scroll').clientWidth / 2;
      } }, el('b', {}, formatTime(c.t)), el('span', {}, describe(c)))));
  }

  // ---- zoom and export ----
  function zoomTo(v) {
    const box = $('scroll'), mid = view.t0 + (box.scrollLeft + box.clientWidth / 2) / ppm;
    ppm = v;
    draw();
    box.scrollLeft = X(mid) - box.clientWidth / 2;
  }
  function fit() {
    layout();
    ppm = Math.min(16, Math.max(2, Math.round(($('scroll').clientWidth / (view.t1 - view.t0)) * 4) / 4));
    if ($('zoom')) $('zoom').value = ppm;
    draw();
  }
  function download(blob, ext) {
    const slug = model.name.normalize('NFD').replace(/[^\w]+/g, '-').replace(/^-|-$/g, '').toLowerCase() || 'line';
    const url = URL.createObjectURL(blob);
    el('a', { href: url, download: `${slug}.${ext}` }).click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }
  function exportSvg() {
    const names = namesSvg(), sheet = sheetSvg(false);
    const w = NAMES + +sheet.getAttribute('width'), h = view.h + 30;
    names.setAttribute('y', 30); sheet.setAttribute('y', 30); sheet.setAttribute('x', NAMES);
    const title = svg('text', { x: 14, y: 24, 'font-size': 16, 'font-weight': 700, 'font-family': 'Helvetica Neue, Helvetica, Arial, sans-serif' });
    title.textContent = model.name;
    return new XMLSerializer().serializeToString(svg('svg', { width: w, height: h, viewBox: `0 0 ${w} ${h}` }, svg('rect', { width: w, height: h, fill: '#fff' }), title, names, sheet));
  }
  function exportPng() {
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(2, 16000 / img.width);
      const c = el('canvas', { width: img.width * scale, height: img.height * scale });
      const g = c.getContext('2d');
      g.scale(scale, scale);
      g.drawImage(img, 0, 0);
      c.toBlob((b) => b && download(b, 'png'));
    };
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(exportSvg());
  }

  window.addEventListener('resize', () => draw());
  window.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !/INPUT|SELECT/.test(e.target.tagName)) { e.preventDefault(); undo(); }
  });
  drawBar();
  drawSide();
  fit();
})();
