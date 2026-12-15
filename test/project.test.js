'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');

global.window = global;
const data = new Map();
global.localStorage = { getItem: k => data.get(k), setItem: (k, v) => data.set(k, v) };
require('../src/ui.js');
global.PL = require('../src/engine.js');
for (const name of ['presets', 'norm', 'board', 'power', 'deviceart', 'panel', 'panelinfo', 'plcview', 'plcpano', 'plc-projects', 'plc', 'learn', 'components', 'lab']) {
  require('../src/' + name + '.js');
}

const settings = (protect = 'fuse', layout = 'split') => UI.store.set('settings', { protect, layout });

test('Öğren kataloğunda eleman kimlikleri, çizim araçları ve örnek yolları geçerli', () => {
  assert.equal(Components.entries.length, 35);
  assert.equal(new Set(Components.entries.map(entry => entry.id)).size, 35);
  for (const entry of Components.entries) {
    for (const tool of entry.tools) {
      const type = tool.split(':')[0];
      assert.ok(PL.TYPES[type] && PL.SYM[type], tool);
    }
    const art = PL.DeviceArt.svg(entry.id, 0, 0, 100, 100);
    assert.match(art, /data-device-art=/, entry.name);
    assert.doesNotMatch(art, /<image|data:image|http/);
    if (!PL.componentPreview(entry.id).includes('data-reference-device=')) {
      assert.ok(fs.existsSync(path.join(__dirname, '../src/assets/device-art', entry.id + '.webp')), entry.name);
    }
    assert.ok(['plc', 'vfd', 'ges'].includes(entry.example) ||
      PL.PRESETS.some(preset => preset.id === entry.example) ||
      PLC.SCENES.some(scene => scene.id === entry.example), entry.example);
  }
});

test('Kablolanmamış yeni elemanlar SVG, mevcut sigorta ve kontaktör özgün pano gövdesiyle yerleşir', () => {
  settings();
  const prototypes = [
    ['coil', 'K1'], ['relay', 'K2'], ['fuse', 'F1'], ['timer', 'KT1'], ['lamp', 'H1'],
    ['solenoid', 'Y1'], ['btnNO', 'S1'], ['ls', 'B1', 'prox'], ['ls', 'B2', 'cap'],
    ['estop', 'S2'], ['sel1', 'S3'], ['ls', 'B3'], ['lsnc', 'B4', 'float']
  ];
  const circuit = PL.normalize({
    name: 'Karma pano yerleşimi', mine: true, vectorPanel: true, wires: [],
    parts: prototypes.map(([t, name, kind], i) => ({
      id: 'p' + i, t, name, kind, newBody: true, x: i * 5, y: 5, r: 0
    }))
  });
  const { svg, ports } = PL.panoInternal.render(circuit);
  assert.doesNotMatch(svg, /NaN|undefined|Infinity/);
  for (const art of ['role', 'selenoid-valf', 'kapasitif-sensor']) {
    assert.ok(svg.includes('data-device-art="' + art + '"'));
    assert.ok(svg.includes('href="#pl-device-' + art + '"'));
    assert.ok(PL.componentPreview(art).includes('href="#pl-device-' + art + '"'));
  }
  for (const art of ['kumanda-butonlari', 'acil-stop-butonu', 'secici-anahtar', 'sinyal-lambasi', 'limit-switch', 'flator']) {
    assert.ok(svg.includes('data-device-art="' + art + '"'), art);
  }
  for (const sprite of ['contactor', 'breaker', 'timer', 'plc']) assert.ok(svg.includes('href="#ref-' + sprite + '"'));
  assert.match(PL.componentPreview('kontaktor'), /href="#ref-contactor"/);
  assert.match(PL.componentPreview('otomat-sigorta'), /href="#ref-breaker"/);
  assert.equal(ports.filter(p => /-(?:K1|K2|F1|KT1|H1|Y1|S1|B1|B2):/.test(p.label)).length, 0);
});

test('Çizilen röle bobini NO kontağıyla selenoid valfi çalıştırır ve Stop bırakır', () => {
  settings();
  const part = (id, t, x, y, options = {}) => ({ id, t, x, y, r: 0, ...options });
  const c = PL.normalize({
    name: 'Röleli valf', seq: 30,
    parts: [
      part('p1', 'L', 0, 0, { name: 'L1' }), part('p2', 'N', 0, 12, { name: 'N' }),
      part('p3', 'fuse', 2, 1, { name: 'F1' }), part('p4', 'btnNO', 2, 5, { name: 'S1' }),
      part('p8', 'btnNC', 2, 3, { name: 'S0' }),
      part('p5', 'relay', 2, 8, { name: 'K1' }), part('p6', 'no', 8, 5, { ref: 'K1' }),
      part('p7', 'solenoid', 8, 8, { name: 'Y1' })
    ],
    wires: [[0,0,2,0], [2,0,2,1], [2,5,8,5], [2,7,2,8], [8,7,8,8],
      [2,10,2,12], [8,10,8,12], [0,12,8,12]].map(([x1,y1,x2,y2], i) => ({ id: 'w' + (i + 20), x1,y1,x2,y2 }))
  });
  assert.deepEqual(Components.inspect(c), []);
  const sim = new PL.Sim(c, true);
  assert.equal(sim.fuseOn('p3'), false);
  sim.press('S1', true);
  assert.ok(!sim.coil.K1 && !sim.valve.Y1);
  sim.setFuse('p3', true);
  assert.ok(sim.coil.K1 && sim.valve.Y1);
  sim.press('S0', true);
  assert.ok(!sim.coil.K1 && !sim.valve.Y1);
  sim.press('S1', false);
  sim.press('S0', false);
  assert.ok(!sim.coil.K1 && !sim.valve.Y1);
  sim.press('S1', true);
  c.parts = c.parts.filter(p => p.id !== 'p5');
  sim.build();
  assert.ok(!sim.coil.K1 && !sim.valve.Y1);
  assert.match(Components.inspect(c).join(' '), /karşılığı bulunamadı/);
  c.parts.push(part('p5', 'relay', 2, 8, { name: 'K1' }));
  const panel = PL.panoInternal.renderModel(PL.panelModel(c));
  assert.doesNotMatch(panel.svg, /NaN|undefined|Infinity/);
  for (const label of ['-K1:A1', '-K1:A2', '-Y1:A1', '-Y1:A2'])
    assert.ok(Object.values(panel.ends).some(ends => ends.includes(label)), label);
  assert.match(panel.svg, /aux-relay-led/);
  assert.match(panel.svg, /data-lamp="Y1"/);
});

test('Çizim teli eleman ucuna ve mevcut tel üzerindeki T bağlantısına oturur', () => {
  const c = {
    parts: [{ t: 'btnNO', x: 5, y: 5, r: 0 }],
    wires: [{ id: 'w1', x1: 0, y1: 2, x2: 10, y2: 2 }], seq: 2
  };
  const board = Object.assign(Object.create(PL.Board.prototype), { c });
  assert.deepEqual(board.snapWire(5.44, 5.36), [5, 5]);
  const tap = board.snapWire(5.2, 2.35);
  assert.deepEqual(tap, [5, 2]);
  c.wires.push({ id: 'w2', x1: tap[0], y1: tap[1], x2: 5, y2: 5 });
  PL.normalize(c);
  const segmentsAtJoint = c.wires.filter(w => w.x1 === 5 && w.y1 === 2 || w.x2 === 5 && w.y2 === 2);
  assert.equal(segmentsAtJoint.length, 3);
});

for (const preset of PL.PRESETS) {
  test('Hazır devre ve pano: ' + preset.id, () => {
    for (const protect of ['fuse', 'mpcb']) for (const layout of ['split', 'single']) {
      settings(protect, layout);
      const circuit = PL.normalize(PL.getPreset(preset.id));
      const sim = new PL.Sim(circuit);
      sim.mpcb = PL.Norm.isMpcb(circuit);
      const model = PL.panelModel(circuit);
      const rendered = PL.panoInternal.renderModel(model);
      assert.doesNotMatch(rendered.svg, /(?:NaN|undefined|Infinity)/);
      const drawn = new Set(rendered.ports.map(p => p.net + '|' + p.label));
      for (const [net, ends] of Object.entries(rendered.ends)) {
        for (const end of ends) assert.ok(drawn.has(net + '|' + end), end + ' çizimde işaretli');
      }
      const expected = PL.Norm.numbering(circuit);
      const physical = new Map();
      const nets = new Map();
      PL.Norm.wireNumbers(circuit, true).forEach((n, i) => n.pts.forEach(pt => nets.set(pt, i)));
      const netFor = new Map();
      const tag = PL.Norm.tagFn(circuit);
      for (const p of circuit.parts) {
        if (p.t === 'L' || p.t === 'N') continue;
        assert.ok(expected[p.id], p.t + ' uçları numaralanıyor');
        const device = '-' + tag(p.ref || p.name);
        PL.terminals(p).forEach(([x, y], i) => {
          const pt = PL.key(x, y);
          const terminal = device + ':' + expected[p.id][i];
          const physicalNet = Object.keys(rendered.ends).find(net => rendered.ends[net].includes(terminal));
          const schematicNet = nets.has(pt) ? nets.get(pt) : pt;
          if (physical.has(terminal)) assert.equal(physical.get(terminal), schematicNet, terminal);
          physical.set(terminal, schematicNet);
          if (nets.has(pt) && !physicalNet) assert.fail(terminal + ' panoda bulunamadı');
          if (physicalNet && netFor.has(schematicNet)) assert.equal(physicalNet, netFor.get(schematicNet), terminal);
          if (physicalNet) netFor.set(schematicNet, physicalNet);
        });
      }
      for (const name of ['L1', 'L2', 'L3', 'G1', 'N']) {
        const source = circuit.parts.find(p => p.name === name && ['L', 'N'].includes(p.t));
        if (!source) continue;
        const key = PL.key(source.x, source.y);
        const net = netFor.get(nets.get(key));
        if (net) assert.equal(net, circuit.power?.rcd ? '0' + name : name);
      }
      if (circuit.power) {
        const drawing = PL.powerDrawing(circuit);
        assert.doesNotMatch(drawing.svg, /(?:NaN|undefined|Infinity)/);
        assert.ok(rendered.ends.PE.includes('-M1:PE'));
        assert.notEqual(rendered.ends.L1, rendered.ends.L2);
      }
    }
    settings();
    const c = PL.normalize(PL.getPreset(preset.id));
    const sim = new PL.Sim(c);
    const runner = { c, sim };
    for (const { act } of c.steps || []) {
      Lab.applyAct.call(runner, act);
      for (let t = 0; t < (act?.type === 'wait' ? act.sec : 0.4); t += 0.05) sim.tick(0.05);
      assert.ok(Number.isFinite(sim.motor.speed));
      assert.ok(Object.values(sim.res.loadV).every(Number.isFinite));
    }
  });
}


test('Kumanda paftası kontak tablosu için boşluk ayırmadan dikey alana sığar', () => {
  settings();
  const c = PL.normalize(PL.getPreset('muhurleme'));
  const compact = PL.Norm.controlFrame(c);
  const [x0, y0, x1, y1] = PL.Norm.contentBox(c);
  const old = PL.Norm.frame([x0 - 3.4, y0 - 0.6, x1 + 1.6, y1 + 0.9 + 4 * 0.55 + 0.6], { project: c.name, title: 'Kumanda devresi', page: 2, total: 2 });
  assert.ok(compact.fr.box[3] < old.box[3]);
  const layer = () => ({ innerHTML: '', querySelectorAll: () => [] });
  const board = Object.assign(Object.create(PL.Board.prototype), {
    c, sim: new PL.Sim(c),
    gF: layer(), gW: layer(), gP: layer(), gL: layer(),
    o: { fitInsets: () => ({ top: 38, bottom: 54 }) },
    svg: { getBoundingClientRect: () => ({ width: 760, height: 430 }) },
    drawOver() {}, update() {}, applyView() {}
  });
  board.render();
  assert.doesNotMatch(board.gL.innerHTML, /class="mirror"/);
  assert.match(board.gL.innerHTML, /class="sub xref"/);
  board.fit();
  const [, top, , bottom] = board.bounds();
  const screenY = y => board.view.y + y * PL.G * board.view.k;
  assert.ok(screenY(top) >= 38 && screenY(bottom) <= 430 - 54);
});

test('Pano yakınlaştırması imleç noktasını sabit tutar ve sığdırma görünümü geri getirir', () => {
  const rect = { width: 920, height: 460 };
  const panel = Object.assign(Object.create(PL.PanelView.prototype), {
    full: [0, 0, 800, 680], vb: [0, 0, 800, 680],
    svg: { getBoundingClientRect: () => rect }, apply() {}
  });
  const underCursor = (x, y) => {
    const [left, top, width, height] = panel.vb;
    const k = panel.scale(rect);
    return [left + width / 2 + (x - rect.width / 2) * k, top + height / 2 + (y - rect.height / 2) * k];
  };
  const before = underCursor(694, 196);
  panel.zoom(1.8, 694, 196);
  assert.ok(panel.vb[2] < panel.full[2]);
  underCursor(694, 196).forEach((coord, i) => assert.ok(Math.abs(coord - before[i]) < 1e-8));
  panel.zoom(100, 694, 196);
  assert.equal(panel.vb[2], 80);
  panel.fit();
  assert.deepEqual(panel.vb, panel.full);
});

const fieldRelays = id => {
  const c = PL.normalize(PL.getPreset('saha-' + id));
  const sim = new PL.Sim(c, true);
  assert.ok(c.parts.filter(p => p.t === 'fuse').every(p => !sim.fuseOn(p.id)));
  if (c.power) assert.ok(sim.motor.off);
  for (const p of c.parts.filter(p => p.t === 'fuse')) sim.setFuse(p.id, true);
  if (c.power) sim.setMain(true);
  const behave = (type, target, limit) => Lab.applyAct.call({ c, sim }, { type, target, limit });
  const push = target => { behave('press', target); behave('release', target); };
  const limit = (target, on) => behave(on ? 'press' : 'release', target, true);
  const wait = sec => { for (let i = 0; i < Math.round(sec * 20); i++) sim.tick(0.05); };
  return {
    sim, behave, push, limit, wait,
    coil: name => !!sim.coil[name],
    lamp: name => sim.lampLevel(c.parts.find(p => p.name === name)) > 0.9
  };
};

test('Saha röleleri: Jog kesilir ve bırakmadan yeniden çekmez', () => {
  const f = fieldRelays('adimla');
  f.behave('press', 'S2'); assert.ok(f.coil('K1'));
  f.wait(1.9); assert.ok(f.coil('K1'));
  f.wait(0.3); assert.ok(!f.coil('K1') && f.lamp('H1'));
  f.wait(3); assert.ok(!f.coil('K1'));
  f.behave('release', 'S2'); assert.ok(!f.lamp('H1'));
  f.behave('press', 'S2'); assert.ok(f.coil('K1'));
});

test('Saha röleleri: akış gelmeden üretim izni oluşmaz', () => {
  const f = fieldRelays('aspirasyon');
  f.behave('toggle', 'S1'); assert.ok(f.coil('K1') && !f.lamp('H1'));
  f.wait(2.9); assert.ok(!f.lamp('H2'));
  f.wait(0.25); assert.ok(f.lamp('H2'));
  f.limit('B1', true); assert.ok(f.lamp('H1') && !f.lamp('H2'));
  f.behave('toggle', 'S1'); assert.ok(!f.coil('K1') && !f.lamp('H1'));
});

test('Saha röleleri: filtre alarmı koşul düzelene kadar silinemez', () => {
  const f = fieldRelays('filtre');
  f.limit('B1', true); f.push('S1'); assert.ok(f.lamp('H1'));
  f.limit('B1', false); assert.ok(f.lamp('H1'));
  f.push('S1'); assert.ok(!f.lamp('H1'));
});

test('Saha röleleri: üst seviye ve zaman aşımı pompayı farklı koşullarda durdurur', () => {
  const f = fieldRelays('dolum-zaman');
  f.push('S2'); assert.ok(f.coil('K1')); f.wait(1);
  f.limit('B1', true); assert.ok(!f.coil('K1') && !f.lamp('H1'));
  f.limit('B1', false); assert.ok(!f.coil('K1'));
  f.push('S2'); f.wait(7.9); assert.ok(f.coil('K1'));
  f.wait(0.3); assert.ok(!f.coil('K1') && f.lamp('H1'));
  f.push('S2'); assert.ok(!f.coil('K1'));
  f.push('S3'); assert.ok(!f.lamp('H1') && !f.coil('K1'));
  f.push('S2'); assert.ok(f.coil('K1'));
});

test('Saha röleleri: açık kapıda fan kesilir ve alarm gecikmeli yanar', () => {
  const f = fieldRelays('soguk-oda');
  f.limit('B2', true); assert.ok(f.coil('K1'));
  f.limit('B1', true); assert.ok(!f.coil('K1'));
  f.wait(4.9); assert.ok(!f.lamp('H1'));
  f.wait(0.3); assert.ok(f.lamp('H1'));
  f.limit('B1', false); assert.ok(f.coil('K1') && !f.lamp('H1'));
});

test('Saha röleleri: Stop kalkış ikazı süresinde de çalışmayı iptal eder', () => {
  const f = fieldRelays('on-ikaz');
  f.push('S2'); assert.ok(f.lamp('H1') && !f.coil('K1')); f.wait(2);
  f.push('S1'); f.wait(5); assert.ok(!f.lamp('H1') && !f.coil('K1'));
  f.push('S2'); f.wait(3.9); assert.ok(f.lamp('H1') && !f.coil('K1'));
  f.wait(0.3); assert.ok(!f.lamp('H1') && f.coil('K1'));
  f.push('S1'); assert.ok(!f.coil('K1'));
});

for (const task of PL.TASKS) {
  test('Arıza modeli ve pano: ' + task.id, () => {
    settings();
    const c = PL.normalize(PL.taskCircuit(task));
    const sim = new PL.Sim(c);
    assert.equal(c.faults.length, task.faults.length);
    for (const fault of c.faults) assert.equal(sim.faultMap[fault.id], fault.kind);
    assert.doesNotMatch(PL.panoInternal.renderModel(PL.panelModel(c)).svg, /(?:NaN|undefined|Infinity)/);
  });
}

const lessons = {
  'l-pano-1': ['page:power', 'page:control', 'trace:PE', 'trace:N'],
  'l-kontaktor-1': ['sw:S1', 3, 'fuse:off', 'fuse:on', 3],
  'l-kontaktor-2': ['sw:S1', 3, 'main:off', 12, 'main:on', 3],
  'l-secici-1': ['sel:S1:1', 'sel:S1:2', 'sel:S1:0'],
  'l-muhur-1': ['push:S2', 3, 'push:S1', 12],
  'l-muhur-2': ['push:S2', 3, 'trip:F2', 12, 'reset:F2', 'push:S2', 3],
  'l-ucyer-1': ['push:S5', 'push:S3', 'push:S4'],
  'l-acil-1': ['push:S2', 3, 'sw:S0', 12, 'sw:S0', 'push:S2', 3],
  'l-kapak-1': ['limit:B1', 'push:S2', 'limit:B1'],
  'l-ilerigeri-1': ['push:S2', 3, 'push:S1', 12, 'push:S3', 3],
  'l-yd-1': ['push:S2', 6],
  'l-ototrafo-1': ['push:S2', 6],
  'l-ikihiz-1': ['push:S2', 3, 'push:S1', 12, 'push:S3', 4],
  'l-dahlander-1': ['push:S2', 3, 'push:S1', 12, 'push:S3', 4],
  'l-gecikmeli-1': ['push:S2', 6],
  'l-ardisik-1': ['push:S2', 6, 'push:S1', 7],
  'l-garaj-1': ['push:S2', 16, 'push:S3', 16],
  'l-pompa-1': ['sel:S3:2', 90],
  'l-kompresor-1': ['sw:S2', 90],
  'l-termostat-1': ['sw:S1', 90],
  'l-ats-1': ['phase:L1:off', 5, 'phase:L1:on', 1],
  'l-rcd-1': ['push:S2', 3, 'leak:on', 1, 'leak:off', 'rcd:reset', 'push:S2', 4],
  'l-fazfaz-1': ['push:S2', 3, 'phase:L2:off', 2, 'phase:L2:on'],
  'l-fkr-1': ['sel:S1:1', 'phase:L2:off', 'phase:L2:on'],
  'l-komut-1': ['sw:S1', 'sw:S2'],
  'l-vavien-1': ['sw:S1', 'sw:S2', 'sw:S3'],
  'l-merdiven-1': ['push:S1', 12]
};

test('Her öğrenme görevi için senaryo var', () => assert.deepEqual(Object.keys(lessons).sort(), Learn.TASKS.map(t => t.id).sort()));

function runLesson(t, protect) {
  settings(protect);
  const c = PL.normalize(PL.getPreset(t.preset));
  const sim = new PL.Sim(c);
  sim.mpcb = PL.Norm.isMpcb(c);
  Lab.sim = sim;
  Learn.active = { t, i: 0, hints: 0, done: false };
  const signal = (type, target) => {
    if (type !== 'trace') { Learn.action({ type, target }); return; }
    const view = Object.assign(Object.create(PL.PanelView.prototype), {
      R: PL.panoInternal.renderModel(PL.panelModel(c)), netEls: {}, info: {},
      o: { onAction: e => Learn.action(e) }
    });
    view.highlight(target, true);
    assert.equal(view.hl, target);
    assert.equal(view.pinned, target);
    view.highlight('unselected');
    assert.equal(view.hl, target);
  };
  Learn.tick();
  assert.equal(Learn.active.i, 0, 'ilk adım kullanıcı eyleminden önce tamamlanamaz');
  for (const action of lessons[t.id]) {
    if (typeof action === 'number') {
      for (let sec = 0; sec < action; sec += 0.05) { sim.tick(0.05); Learn.tick(); }
      continue;
    }
    const [kind, target, pos] = action.split(':');
    if (kind === 'push') {
      sim.press(target, true); signal('press', target);
      sim.press(target, false); signal('release', target);
    }
    if (kind === 'sw') { sim.toggle(target); signal('toggle', target); }
    if (kind === 'sel') sim.cycleSel(target, +pos);
    if (kind === 'fuse') sim.setFuse(c.parts.find(p => p.t === 'fuse').id, target === 'on');
    if (kind === 'main') {
      if (!sim.mpcb) sim.setMain(target === 'on');
      else { sim.trip[c.power.thermal] = target !== 'on'; sim.solve(); }
    }
    if (kind === 'trip' || kind === 'reset') { sim.trip[target] = kind === 'trip'; sim.solve(); }
    if (kind === 'limit') sim.setLimit(target, !sim.lim[target]);
    if (kind === 'phase') { sim.srcOff[target] = pos === 'off'; sim.solve(); }
    if (kind === 'leak') sim.setLeak(target === 'on');
    if (kind === 'rcd') sim.rcdReset();
    if (kind === 'page' || kind === 'trace') signal(kind, target);
    Learn.tick();
  }
  assert.ok(Learn.active.done, 'Kalan adım: ' + t.steps[Learn.active.i]?.t);
}
for (const t of Learn.TASKS) for (const protect of ['fuse', 'mpcb']) {
  test('Öğren: ' + t.id + ' / ' + protect, () => runLesson(t, protect));
}

const { simNew, simStep, sceneProgram } = PLC.core;
const advance = (s, seconds) => {
  for (let i = 0; i < Math.round(seconds * 20); i++) simStep(s, 0.05);
};
const press = (s, i) => { s.pressed[i] = true; advance(s, 0.05); s.pressed[i] = false; advance(s, 0.05); };
const hmi = (s, i) => { s.world.M[i] = true; advance(s, 0.05); s.world.M[i] = false; advance(s, 0.05); };

const twoItems = s => {
  press(s, 1);
  s.world.act('block'); s.world.act('add'); advance(s, 3);
  assert.ok(s.mem.Q[2]);
  s.world.act('add'); advance(s, 3);
  assert.deepEqual(s.mem.Q.slice(0, 3), [false, false, true]);
  assert.equal(s.world.out, 0);
  assert.ok(s.world.zones.every(p => p !== null));
};
const dosing = s => {
  hmi(s, 6); assert.deepEqual(s.mem.Q.slice(0, 3), [true, false, false]);
  advance(s, 3); assert.deepEqual(s.mem.Q.slice(0, 3), [false, true, false]);
};
const storm = s => {
  press(s, 1); s.world.act('storm'); advance(s, 12);
  assert.deepEqual(s.mem.Q.slice(0, 2), [true, true]);
};
const valves = (s, ...q) => assert.deepEqual(s.mem.Q.slice(0, 3), q);
const exercises = {
  'sc-saha-birikim': s => {
    twoItems(s); s.world.act('add'); s.world.act('block');
    advance(s, 2); assert.equal(s.world.out, 1);
    advance(s, 5); assert.equal(s.world.out, 2);
    assert.deepEqual(s.world.zones, [null, null]);
  },
  'sc-saha-tartim': s => {
    dosing(s); hmi(s, 7); valves(s, false, false, false);
    const mass = s.world.mass; advance(s, 1); assert.equal(s.world.mass, mass);
    hmi(s, 6); advance(s, 5.1); assert.ok(s.world.mass >= 10 && s.world.mass < 10.04);
    valves(s, false, false, true);
    hmi(s, 6); valves(s, false, false, true);
  },
  'sc-saha-terfi': s => {
    press(s, 1); advance(s, 8); assert.deepEqual(s.mem.Q.slice(0, 2), [true, false]);
    advance(s, 7); assert.deepEqual(s.mem.Q.slice(0, 2), [false, false]); assert.ok(s.mem.M[4]);
    advance(s, 8); assert.deepEqual(s.mem.Q.slice(0, 2), [false, true]);
    advance(s, 8); assert.deepEqual(s.mem.Q.slice(0, 2), [false, false]); assert.ok(!s.mem.M[4]);
  },
  'sc-saha-tersyikama': s => {
    press(s, 1); valves(s, true, false, false);
    s.world.act('dirty'); advance(s, 2); valves(s, false, true, false);
    s.world.act('water'); advance(s, 0.1); valves(s, false, false, false);
    s.world.act('water'); advance(s, 0.5); valves(s, false, false, false);
    press(s, 1); valves(s, false, true, false);
    advance(s, 4); valves(s, false, false, true);
    advance(s, 3); valves(s, true, false, false);
  },
  'plc-muhur': s => { press(s, 1); assert.ok(s.mem.Q[0]); press(s, 0); assert.ok(!s.mem.Q[0]); },
  'plc-ilerigeri': s => { press(s, 1); press(s, 2); assert.deepEqual(s.mem.Q.slice(0, 2), [true, false]); press(s, 0); press(s, 2); assert.deepEqual(s.mem.Q.slice(0, 2), [false, true]); },
  'plc-ton': s => { press(s, 1); assert.deepEqual(s.mem.Q.slice(0, 2), [true, false]); advance(s, 5); assert.ok(s.mem.Q[1]); press(s, 0); assert.ok(!s.mem.Q[1]); },
  'plc-flasor': s => { s.pressed[0] = true; advance(s, 0.2); const initial = s.mem.Q[0]; advance(s, 1); assert.equal(s.mem.Q[0], !initial); advance(s, 1); assert.equal(s.mem.Q[0], initial); },
  'plc-sayici': s => { s.pressed[0] = true; advance(s, 1); assert.equal(s.mem.C[0].cv, 1); s.pressed[0] = false; advance(s, 0.05); for (let i = 0; i < 4; i++) press(s, 0); assert.ok(s.mem.Q[0]); press(s, 1); assert.equal(s.mem.C[0].cv, 0); },
  'plc-setreset': s => { press(s, 0); assert.ok(s.mem.Q[0]); press(s, 1); assert.ok(!s.mem.Q[0]); },
  'sc-trafik': s => { assert.ok(s.mem.Q[2]); press(s, 0); assert.ok(s.mem.Q[5]); advance(s, 3); assert.ok(s.mem.Q[1]); advance(s, 2); assert.ok(s.mem.Q[0] && s.mem.Q[3]); advance(s, 5.1); assert.ok(s.mem.Q[2]); },
  'sc-garaj': s => { press(s, 1); assert.ok(s.mem.Q[0]); advance(s, 12); assert.ok(s.world.pos >= 0.995); assert.ok(!s.mem.Q[0]); press(s, 2); advance(s, 12); assert.ok(s.world.pos <= 0.005); },
  'sc-ayirma': s => { press(s, 1); advance(s, 50); assert.ok(s.world.nA > 0 && s.world.nB > 0); },
  'sc-depo': s => { press(s, 1); assert.ok(s.mem.Q[0]); advance(s, 30); assert.ok(s.mem.Q[2] && !s.mem.Q[0]); press(s, 4); assert.ok(s.mem.Q[1]); advance(s, 8); assert.ok(!s.mem.Q[1]); },
  'sc-bant2': s => { press(s, 1); assert.deepEqual(s.mem.Q.slice(0, 2), [false, true]); advance(s, 12); assert.ok(s.world.ok > 0); press(s, 0); assert.deepEqual(s.mem.Q.slice(0, 2), [false, true]); advance(s, 6.1); assert.ok(!s.mem.Q[1]); },
  'sc-karistirici': s => { press(s, 1); assert.ok(s.mem.Q[0]); advance(s, 40); assert.ok(!s.mem.Q.some(Boolean)); },
  'sc-piston': s => { press(s, 1); assert.ok(s.mem.Q[0]); advance(s, 8); assert.ok(!s.mem.Q.some(Boolean)); assert.ok(s.world.a <= 0.02 && s.world.b <= 0.02); },
  'sc-sayici': s => { press(s, 1); advance(s, 30); assert.ok(s.world.packed >= 5); assert.equal(s.world.miss, 0); },
  'sc-motor3': s => { press(s, 4); assert.ok(s.mem.Q[0]); press(s, 2); assert.ok(!s.mem.Q[0]); },
  'sc-hmistart': s => { hmi(s, 6); assert.ok(s.mem.Q[0]); press(s, 0); assert.ok(!s.mem.Q[0]); hmi(s, 6); hmi(s, 7); assert.ok(!s.mem.Q[0]); },
  'sc-hmisay': s => { hmi(s, 6); assert.ok(s.mem.Q[0]); advance(s, 40); assert.ok(s.mem.Q[2]); assert.ok(!s.mem.Q[0]); hmi(s, 5); assert.equal(s.mem.C[0].cv, 0); }
};
const programs = PLC.PROGS.map(p => [p]).concat(PLC.SCENES.map(d => [sceneProgram(d), d.world]));
for (const [p, world] of programs) {
  test('PLC çalışma ve pano: ' + p.id, () => {
    const s = simNew(p, world);
    advance(s, 0.2);
    exercises[p.id](s);
    if (world) assert.doesNotMatch(s.world.svg(s), /(?:NaN|undefined|Infinity)/);
    s.running = false;
    advance(s, 0.05);
    assert.ok(!s.mem.Q.some(Boolean));
    const { ends, svg, M } = PL.panoInternal.renderModel(PL.PlcPano.buildModel({ p }));
    assert.doesNotMatch(svg, /(?:NaN|undefined|Infinity)/);
    p.inputs.forEach((x, i) => {
      if (x.label) {
        assert.ok(ends[10 + i].includes('-PLC1:I0.' + i));
        assert.ok(ends[10 + i].some(e => e.startsWith('-X1:')));
      }
    });
    p.outputs.forEach((x, i) => {
      if (x.label) {
        assert.ok(ends[20 + i].includes('-PLC1:Q0.' + i));
        assert.ok(ends[20 + i].some(e => /^-(?:K|H|Y|FT)/.test(e)));
      }
    });
    M.groups.forEach((g, i) => {
      assert.ok(svg.includes('data-motor="M' + (i + 1) + '"'));
      g.motorNets.forEach(n => assert.ok(ends[n].some(e => e.startsWith('-M' + (i + 1) + ':'))));
    });
  });
}

test('PLC kumanda beslemesi ve ters yön kilidi', () => {
  const p = PLC.PROGS.find(p => p.id === 'plc-ilerigeri');
  const plc = Object.assign(Object.create(PLC), { p, mem: PLC.core.newMem(), panelPower: { main: true, control: true, trips: {} }, running: true, edge: {}, pw: {}, pressed: [false, true] });
  plc.refreshMotorGroups();
  plc.scan(0.05); plc.pressed[1] = false;
  assert.equal(plc.fieldOutputs()[0], true);
  plc.panelPower.trips.FT1 = true;
  assert.equal(plc.fieldOutputs()[0], false);
  assert.equal(plc.mem.Q[0], true);
  plc.panelPower.trips.FT1 = false;
  plc.mem.Q[1] = true;
  assert.deepEqual(plc.fieldOutputs().slice(0, 2), [false, false]);
  plc.setPanelPower(false);
  plc.scan(0.05);
  assert.ok(!plc.mem.I.some(Boolean) && !plc.mem.Q.some(Boolean));
  plc.setPanelPower(true);
  plc.scan(0.05);
  assert.ok(!plc.mem.Q.some(Boolean));
});

test('Sekiz motor çıkışının tümü pano ve klemenslere bağlanır', () => {
  const p = structuredClone(PLC.PROGS[0]);
  p.outputs.forEach((o, i) => { o.label = 'Motor ' + (i + 1); o.kind = 'motor'; });
  const r = PL.panoInternal.renderModel(PL.PlcPano.buildModel({ p }));
  assert.equal(r.M.groups.length, 8);
  assert.equal((r.svg.match(/data-motor=/g) || []).length, 8);
});

test('Kumanda sigortası RCD açmasını silemez', () => {
  const s = new PL.Sim(PL.getPreset('rcdyol'));
  s.rcdTest();
  s.setFuse(s.c.parts.find(p => p.t === 'fuse').id, true);
  assert.ok(s.rcdTrip && s.supplyDead);
  assert.ok(s.powerFeed().every(v => !v));
});

test('Termik yardımcı kontağı kaynaklıysa normal termik motor fazını açmaz', () => {
  const c = PL.getPreset('muhurleme');
  c.faults = [{ id: c.parts.find(p => p.t === 'th').id, kind: 'closed' }];
  const s = new PL.Sim(c);
  s.press('S2', true);
  s.press('S2', false);
  s.trip.F2 = true;
  s.solve();
  s.tick(0.05);
  assert.ok(s.coil.K1 && s.motor.I > 0);
  s.mpcb = true;
  s.tick(0.05);
  assert.equal(s.motor.I, 0);
});

test('Yıldız ve üçgen, ters yön ve RCD pano klemensleri', () => {
  settings();
  const terminals = (m, d, side) => m.rail.find(x => x.name === d || x.key === d)[side].map(t => t.net);
  const star = PL.panelModel(PL.getPreset('yildizucgen'));
  assert.deepEqual(terminals(star, 'K2', 'top').slice(0, 3), ['W2', 'U2', 'V2']);
  assert.deepEqual(terminals(star, 'K2', 'bot').slice(0, 3), ['Y', 'Y', 'Y']);
  assert.deepEqual(terminals(star, 'K3', 'bot').slice(0, 3), ['W2', 'U2', 'V2']);
  const reverse = PL.panelModel(PL.getPreset('ilerigeri'));
  assert.deepEqual(terminals(reverse, 'K2', 'bot').slice(0, 3), ['2L3', '2L2', '2L1']);
  const rcd = PL.panelModel(PL.getPreset('rcdyol'));
  assert.deepEqual(terminals(rcd, 'Q0', 'bot'), ['0L1', '0L2', '0L3', '0N']);
  assert.ok(!terminals(rcd, 'Q0', 'top').includes('PE'));
  assert.ok(PL.panoInternal.renderModel(PL.panelModel(PL.getPreset('tekli'))).ends.PE.some(e => /^-X\d+:PE$/.test(e)));
});

test('Üç noktadan kumanda yanlış istasyonla adım geçirmez', () => {
  const t = Learn.TASKS.find(t => t.id === 'l-ucyer-1');
  const sim = new PL.Sim(PL.getPreset(t.preset));
  Lab.sim = sim;
  Learn.active = { t, i: 0, hints: 0, done: false };
  sim.press('S4', true);
  Learn.action({ type: 'press', target: 'S4' });
  assert.ok(sim.coil.K1);
  assert.equal(Learn.active.i, 0);
});

const vfd = require('../src/vfd.js');
global.document = { getElementById: () => ({}) };
const driveFor = seconds => { for (let i = 0; i < Math.round(seconds * 20); i++) vfd.step(0.05); };
const drivePress = (s, di) => { s.dev[di] = true; driveFor(0.15); s.dev[di] = false; driveFor(0.05); };
const drivePowerCycle = () => { vfd.toggleQ(); driveFor(0.2); vfd.toggleQ(); driveFor(13); };
const driveExercises = [
  s => { s.kRef = 30; vfd.keyRun(); driveFor(4); vfd.keyDir(); driveFor(8); s.kRef = 50; driveFor(6); vfd.keyStop(); driveFor(6); },
  s => {
    s.dev[1] = true; driveFor(4); s.dev[1] = false; driveFor(5);
    s.dev[1] = true; driveFor(3); drivePowerCycle();
    assert.ok(s.runReq && !s.done.b, 'P07 kapalıyken yeniden kalkar ve görev tamamlanmaz');
    s.p.P07 = 1; driveFor(0.05); drivePowerCycle(); assert.ok(!s.runReq);
  },
  s => { s.kRef = 30; s.dev[1] = true; driveFor(4); s.dev[2] = true; driveFor(8); s.dev[1] = false; driveFor(5); },
  s => { drivePress(s, 1); driveFor(4); drivePress(s, 2); driveFor(5); drivePress(s, 1); driveFor(3); drivePowerCycle(); },
  s => { s.dev[1] = true; s.pot = 0.5; driveFor(5); s.pot = 1; driveFor(5); s.pot = 0; driveFor(6); },
  s => {
    s.dev[1] = s.dev[2] = true; driveFor(4.4); s.dev[2] = false; driveFor(2.5);
    s.dev[3] = true; driveFor(3.5); s.dev[2] = true; driveFor(0.2);
  },
  s => { drivePress(s, 1); driveFor(4); drivePress(s, 2); driveFor(8); drivePress(s, 3); driveFor(5); }
];
vfd.scenarios.forEach((scenario, i) => {
  test('Sürücü görevleri: ' + scenario.short, () => {
    const state = vfd.fresh(i);
    driveExercises[i](state);
    assert.deepEqual(Object.keys(state.done).sort(), scenario.tasks.map(t => t.id).sort());
  });
});

require('../src/ges.js');
const { freshState, evaluate, validRange, TASKS: gesTasks } = GES._m;
const solarActions = {
  basla: s => { s.strs[0].q1 = s.strs[0].f2 = true; },
  isinim: s => { s.G = 400; },
  soguk: s => { s.strs[0].n = 13; },
  sicak: s => { s.strs[0].n = 6; },
  sigorta: s => { s.strs[0].f2 = true; },
  sebeke: s => { s.grid = false; },
  golge: s => { s.scen = 'B'; },
  polarite: s => { s.strs[0].rev = true; },
  ac: s => { s.ac = true; }
};
for (const task of gesTasks) {
  test('GES görevi: ' + task.id, () => {
    assert.ok(task.q.o[task.q.a]);
    if (!task.live) {
      if (task.id === 'quiz14') assert.equal(Math.round(14 * 41.5 * 1.0945), 636);
      if (task.id === 'paralel') assert.equal(validRange(2), null);
      return;
    }
    const state = freshState();
    task.setup(state);
    assert.ok(!task.check(evaluate(state), state), 'başlangıçta tamamlanamaz');
    solarActions[task.id](state);
    assert.ok(task.check(evaluate(state), state), 'istenen çözüm görevi tamamlar');
  });
}

const no = a => ({ t: 'no', a });
const nc = a => ({ t: 'nc', a });
const rung = (id, contacts, t, a, p) => ({
  id, rows: 1, v: [], cells: [contacts.concat(Array(6 - contacts.length).fill({ t: 'h' }))], coils: [{ t, a, p }]
});
const before = (s, coil, ...rungs) => {
  const index = s.p.rungs.findIndex(r => r.coils.some(c => c?.a === coil));
  assert.ok(index >= 0);
  s.p.rungs.splice(index, 0, ...rungs);
};
const byCoil = (s, a, t = 'out') => s.p.rungs.find(r => r.coils.some(c => c?.a === a && c.t === t));
const changeTime = (s, a, p, t = 'ton') => { byCoil(s, a, t).coils.find(c => c?.a === a).p = p; };
const exercisesByScene = {
  'sc-saha-birikim': [s => {
    twoItems(s); s.world.act('block'); press(s, 0);
    assert.ok(!s.mem.Q.some(Boolean)); advance(s, 5); assert.equal(s.world.out, 0);
    press(s, 1); advance(s, 6); assert.equal(s.world.out, 2);
  }],
  'sc-saha-tartim': [s => {
    dosing(s); s.world.act('vessel'); advance(s, 0.1); valves(s, false, false, false);
    s.world.act('vessel'); advance(s, 0.1); valves(s, false, false, false);
    hmi(s, 6); assert.ok(s.mem.Q[0]); press(s, 0); valves(s, false, false, false);
  }],
  'sc-saha-terfi': [s => {
    storm(s); press(s, 0); assert.ok(!s.mem.Q[0] && !s.mem.Q[1]);
    advance(s, 1.5); assert.ok(!s.mem.Q[0] && !s.mem.Q[1]);
    press(s, 1); assert.ok(s.mem.Q[0] && s.mem.Q[1]);
    s.world.act('storm'); advance(s, 5); assert.ok(!s.mem.Q[0] && !s.mem.Q[1]);
    assert.ok(s.world.level < 0.3 && !s.mem.M[3]);
  }],
  'sc-saha-tersyikama': [s => {
    changeTime(s, 'T0', 6); press(s, 1); s.world.act('dirty');
    for (let i = 0; i < 118; i++) { advance(s, 0.05); valves(s, false, true, false); }
    advance(s, 0.2); valves(s, false, false, true);
    advance(s, 3); valves(s, true, false, false);
  }],
  'sc-trafik': [
    s => { changeTime(s, 'T0', 6); press(s, 0); advance(s, 4); assert.ok(s.mem.Q[2]); advance(s, 2.1); assert.ok(s.mem.Q[1]); },
    s => {
      before(s, 'Q0.3', rung('delay-ped', [no('M0.1')], 'ton', 'T3', 1));
      byCoil(s, 'Q0.3').cells[0][0] = no('T3'); byCoil(s, 'Q0.4').cells[0][0] = nc('T3');
      press(s, 0); advance(s, 5.1); assert.ok(s.mem.Q[0] && s.mem.Q[4] && !s.mem.Q[3]);
      advance(s, 1); assert.ok(s.mem.Q[3] && !s.mem.Q[4]);
    }
  ],
  'sc-garaj': [
    s => {
      press(s, 1); advance(s, 5); s.world.act('obst'); press(s, 2);
      advance(s, 5); assert.ok(s.world.pos > 0.25 && s.world.pos < 0.35);
      press(s, 0); s.world.pos = 1; s.world.sense();
      byCoil(s, 'Q0.1').cells[0][4] = no('I0.5');
      press(s, 2); advance(s, 2); assert.equal(s.world.pos, 1);
    },
    s => {
      before(s, 'Q0.1', rung('auto-close', [no('I0.3')], 'ton', 'T0', 10));
      const r = byCoil(s, 'Q0.1'); r.rows++; r.cells.push([no('T0'), null, null, null, null, null]); r.v.push('1:1'); r.coils.push(null);
      press(s, 1); advance(s, 9); assert.ok(s.world.pos >= 0.995 && !s.mem.Q[1]);
      advance(s, 10); assert.ok(s.world.pos <= 0.005);
    }
  ],
  'sc-ayirma': [
    s => { s.p.rungs.push(rung('count-a', [no('I0.5')], 'ctu', 'C0', 5)); press(s, 1); advance(s, 45); assert.ok(s.mem.C[0].cv > 0); },
    s => {
      byCoil(s, 'Q0.2', 'set').cells[0][0] = { t: 'h' };
      s.world.boxes = [{ x: 276, tall: false, dy: 0 }]; s.world.step(0, []);
      advance(s, 0.1); assert.ok(s.mem.Q[2] && !s.mem.M[0]);
    }
  ],
  'sc-depo': [
    s => {
      const sense = s.world.sense;
      s.world.sense = () => { sense(); s.world.I[3] = false; };
      s.p.rungs.push(rung('max-fill', [no('Q0.0')], 'ton', 'T0', 8), rung('stop-fill', [no('T0')], 'rst', 'M0.1'));
      press(s, 1); advance(s, 15); assert.ok(!s.world.over && !s.mem.Q[0]);
    },
    s => {
      s.p.outputs[4].label = 'Boşaltılıyor';
      s.p.rungs.push(rung('drain-light', [no('Q0.1')], 'out', 'Q0.4'));
      press(s, 1); advance(s, 8); press(s, 4); assert.ok(s.mem.Q[4]); advance(s, 8); assert.ok(!s.mem.Q[4]);
    }
  ],
  'sc-bant2': [
    s => { changeTime(s, 'T1', 3, 'tof'); press(s, 1); advance(s, 4); press(s, 0); advance(s, 2); assert.ok(s.mem.Q[1]); advance(s, 1.1); assert.ok(!s.mem.Q[1]); },
    s => { byCoil(s, 'Q0.1').cells[0][1] = nc('I0.2'); press(s, 1); advance(s, 25); assert.ok(s.world.I[2] && !s.mem.Q[1]); }
  ],
  'sc-karistirici': [
    s => { changeTime(s, 'T0', 10); press(s, 1); while (!s.mem.Q[2] && s.world.t < 25) advance(s, 0.1); assert.ok(s.mem.Q[2]); advance(s, 7); assert.ok(s.mem.Q[2]); advance(s, 3); assert.ok(!s.mem.Q[2]); },
    s => { press(s, 1); while (!s.mem.Q[2] && s.world.t < 25) advance(s, 0.1); assert.ok(s.mem.Q[2]); press(s, 0); assert.ok(!s.mem.M.slice(1, 5).some(Boolean)); }
  ],
  'sc-piston': [
    s => {
      const r = s.p.rungs[0]; r.rows = 2; r.cells.push([no('I0.6'), null, null, null, null, null]); r.v.push('0:1'); r.coils.push(null);
      s.p.inputs[6] = { ...s.p.inputs[6], label: 'Otomatik', kind: 'sw' };
      s.pressed[6] = true; advance(s, 6.5);
      assert.ok(s.mem.M.slice(0, 4).some(Boolean)); press(s, 0); assert.ok(!s.mem.Q.some(Boolean));
    },
    s => {
      before(s, 'M0.3', rung('count-cycle', [no('M0.3'), no('I0.2')], 'ctu', 'C0', 1));
      press(s, 1); advance(s, 8); assert.equal(s.mem.C[0].cv, 1);
    }
  ],
  'sc-sayici': [
    s => { changeTime(s, 'C0', 8, 'ctu'); press(s, 1); advance(s, 35); assert.ok(s.world.packed >= 8); },
    s => {
      before(s, 'Q0.2', rung('blink-low', [no('C0'), nc('T3')], 'ton', 'T2', 0.4), rung('blink-high', [no('T2')], 'ton', 'T3', 0.4));
      byCoil(s, 'Q0.2').cells[0][1] = no('T2');
      press(s, 1);
      const seen = new Set();
      for (let i = 0; i < 350; i++) { advance(s, 0.1); if (s.mem.C[0].done) seen.add(s.mem.Q[2]); }
      assert.equal(seen.size, 2);
    }
  ],
  'sc-motor3': [
    s => {
      const r = s.p.rungs[0]; r.rows = 2; r.v = ['0:2']; r.coils = [r.coils[0], null];
      r.cells = [[no('I0.3'), no('I0.4'), no('I0.0'), no('I0.1'), no('I0.2'), { t: 'h' }], [no('Q0.0'), { t: 'h' }, null, null, null, null]];
      press(s, 3); assert.ok(!s.mem.Q[0]); press(s, 5); assert.ok(!s.mem.Q[0]);
      s.pressed[3] = s.pressed[4] = true; advance(s, 0.1); assert.ok(s.mem.Q[0]);
    },
    s => { s.p.rungs[0].cells[0][2] = nc('I0.1'); press(s, 3); assert.ok(!s.mem.Q[0] && s.mem.I[1]); }
  ],
  'sc-hmistart': [
    s => { const r = s.p.rungs[0]; r.v = []; hmi(s, 6); assert.ok(!s.mem.Q[0]); },
    s => {
      s.p.outputs[3].label = 'Bir dakika doldu';
      s.p.rungs.push(rung('runtime', [no('Q0.0')], 'ton', 'T0', 60), rung('runtime-light', [no('T0')], 'out', 'Q0.3'));
      hmi(s, 6); advance(s, 59); assert.ok(!s.mem.Q[3]); advance(s, 1.1); assert.ok(s.mem.Q[3]); assert.ok(!s.mem.Q[2]);
    }
  ],
  'sc-hmisay': [
    s => { changeTime(s, 'C0', 10, 'ctu'); hmi(s, 6); advance(s, 40); assert.equal(s.mem.C[0].cv, 10); assert.ok(s.mem.Q[2]); },
    s => {
      before(s, 'Q0.0', rung('stop-delay', [no('M0.0')], 'tof', 'T0', 2), rung('cancel-delay', [nc('I0.0')], 'rst', 'T0'));
      const r = byCoil(s, 'Q0.0'); r.cells[0][0] = no('T0'); r.cells[0][2] = no('I0.0');
      hmi(s, 6); hmi(s, 7); assert.ok(s.mem.Q[0]); advance(s, 2); assert.ok(!s.mem.Q[0]);
      hmi(s, 6); press(s, 0); assert.ok(!s.mem.Q[0]);
      advance(s, 2);
      assert.ok(!s.mem.Q[0]);
    }
  ]
};
for (const def of PLC.SCENES) {
  assert.equal(exercisesByScene[def.id].length, def.tasks.length);
  def.tasks.forEach((description, i) => {
    test('PLC alıştırması ' + def.id + ' ' + (i + 1), () => {
      const p = structuredClone(sceneProgram(def));
      const sim = simNew(p, def.world);
      advance(sim, 0.1);
      assert.ok(description);
      exercisesByScene[def.id][i](sim);
    });
  });
}

test('PLC Şema, Görsel ve Ladder çıktıları bütün hazır programlarda oluşturulur', () => {
  const createElement = document.createElement;
  document.createElement = () => ({ innerHTML: '', addEventListener() {}, querySelectorAll: () => [], querySelector: () => null });
  try {
    for (const [p, world] of programs) {
      const s = simNew(p, world);
      advance(s, 0.15);
      const view = Object.assign(Object.create(PLC), s);
      for (const key of ['schema', 'visual']) {
        const result = PL.PlcView[key](view);
        assert.doesNotMatch(result.el.innerHTML, /(?:NaN|undefined|Infinity)/, p.id + ' ' + key);
        assert.match(result.el.innerHTML, /230 V AC/);
        assert.match(result.el.innerHTML, /class="tech-sheet"/);
        assert.match(result.el.innerHTML, /data-act="fuse:F2"/);
        if (key === 'visual') {
          assert.match(result.el.innerHTML, /href="#ref-plc"/);
          const { wdata } = result.geo;
          const signalCount = p.inputs.filter(i => i.label).length + p.outputs.filter(o => o.label).length;
          assert.equal(wdata.filter(w => w.attrs.startsWith('data-w=')).length, signalCount);
          assert.equal((result.el.innerHTML.match(/class="pv-wire-hit"/g) || []).length, signalCount);
        }
        if (p.outputs.some(o => o.label && o.kind === 'solenoid')) {
          assert.match(result.el.innerHTML, /-Y1/);
        }
      }
      for (const r of p.rungs) assert.doesNotMatch(view.rungSvg(r), /(?:NaN|undefined|Infinity)/);
    }
  } finally { document.createElement = createElement; }
});

test('Laboratuvar kumanda ve güç sigortaları 0/OFF başlar', () => {
  for (const preset of PL.PRESETS) {
    const sim = new PL.Sim(PL.getPreset(preset.id), true);
    assert.ok(sim.c.parts.filter(p => p.t === 'fuse').every(p => !sim.fuseOn(p.id)));
    if (sim.c.power) assert.ok(sim.motor.off);
  }
  const sim = new PL.Sim(PL.getPreset('muhurleme'), true);
  const fuse = sim.c.parts.find(p => p.t === 'fuse');
  sim.setFuse(fuse.id, true);
  sim.press('S2', true);
  sim.press('S2', false);
  sim.tick(0.05);
  assert.ok(sim.coil.K1);
  assert.equal(sim.motor.I, 0);
  sim.setMain(true);
  sim.tick(0.05);
  assert.ok(sim.motor.I > 0);
  sim.reset(true);
  sim.build();
  assert.ok(sim.motor.off && !sim.fuseOn(fuse.id));
});

test('Motor koruma şalteri 0/OFF iken bobin beslemesini de keser', () => {
  const sim = new PL.Sim(PL.getPreset('muhurleme'), true);
  sim.mpcb = true;
  sim.setFuse(sim.c.parts.find(p => p.t === 'fuse').id, true);
  sim.press('S2', true);
  assert.ok(!sim.coil.K1);
  sim.setMain(true);
  assert.ok(sim.coil.K1);
  sim.press('S2', false);
  sim.setMain(false);
  assert.ok(!sim.coil.K1);
});

test('PLC, sürücü ve GES beslemeleri 0/OFF başlar', () => {
  const plc = Object.assign(Object.create(PLC), { p: PLC.PROGS[0], running: true });
  plc.refreshMotorGroups();
  plc.resetSim();
  plc.pressed[1] = true;
  plc.scan(0.05);
  assert.ok(!plc.panelPower.main && !plc.panelPower.control && !plc.mem.Q[0]);
  plc.setPanelPower(true);
  plc.scan(0.05);
  assert.ok(plc.mem.Q[0] && !plc.fieldOutputs()[0]);
  plc.setMainPower(true);
  assert.ok(plc.fieldOutputs()[0]);
  const drive = vfd.fresh(1, false);
  drive.dev[1] = true;
  drive.p.P07 = 1;
  driveFor(3);
  assert.ok(!drive.power && !drive.runReq && !drive.done.b);
  vfd.toggleQ();
  driveFor(6);
  assert.ok(!drive.done.b, 'İlk enerjilendirme, enerji kesintisi görevi sayılmaz');
  const solar = freshState(false);
  assert.ok(!solar.ac && solar.strs.every(s => !s.q1 && !s.f2));
  assert.equal(evaluate(solar).pac, 0);
});

test('Ses etkileşim öncesi çalmaz, durum değişince bir kez çalar ve susturulabilir', () => {
  const listeners = new Map();
  let starts = 0;
  const node = () => ({ connect() {}, disconnect() {}, start() { starts++; }, stop() {} });
  const parameter = () => ({ setValueAtTime() {}, exponentialRampToValueAtTime() {} });
  global.AudioContext = class {
    constructor() { this.state = 'running'; this.currentTime = 0; this.sampleRate = 100; this.destination = {}; }
    createGain() { return { ...node(), gain: parameter() }; }
    createOscillator() { return { ...node(), frequency: parameter() }; }
    createBuffer(_channels, length) { return { getChannelData: () => new Float32Array(length) }; }
    createBufferSource() { return node(); }
  };
  const owner = {};
  document.addEventListener = (type, fn) => listeners.set(type, fn);
  const button = { addEventListener: (type, fn) => listeners.set(type, fn), setAttribute() {} };
  require('../src/sound.js');
  Sound.init(button);
  Sound.play('button');
  assert.equal(starts, 0);
  listeners.get('pointerdown')();
  Sound.observe(owner, { 'breaker:F1': false });
  assert.equal(starts, 0);
  Sound.observe(owner, { 'breaker:F1': true });
  assert.equal(starts, 2);
  Sound.observe(owner, { 'breaker:F1': true });
  assert.equal(starts, 2);
  listeners.get('click')();
  Sound.play('button');
  assert.equal(starts, 2);
  assert.equal(button.textContent, 'Ses kapalı');
});

test('Pano, Q1 bobin ve güç uçlarını ayrı hatlardan gösterir', () => {
  settings();
  const r = PL.panoInternal.renderModel(PL.panelModel(PL.getPreset('muhurleme')));
  const a1 = r.ports.find(p => p.label === '-Q1:A1');
  const l1 = r.ports.find(p => p.label === '-Q1:1');
  const aux = r.ports.find(p => p.label === '-Q1:14');
  assert.equal(a1.net, '4');
  assert.equal(l1.net, '1L1');
  assert.equal(aux.net, '4');
  const contactor = r.M.rail.find(d => d.tag === '-Q1');
  const layout = PL.panoInternal.layout(contactor);
  const a1Route = layout.find(it => it.t.num === 'A1');
  const l1Route = layout.find(it => it.t.num === '1');
  assert.ok(a1Route.routeX < a1.x && l1Route.routeX < l1.x);
  assert.ok(a1Route.routeX - l1Route.routeX >= 12);
  assert.match(r.svg, /href="#ref-contactor"/);
  assert.match(r.svg, /href="#ref-breaker"/);
  assert.match(r.svg, />4 → A1</);
  assert.match(r.svg, />1L1 → 1</);
  assert.match(r.svg, />4 → 14</);
  for (const marking of ['1/L1', '3/L2', '5/L3', '2/T1', '4/T2', '6/T3', '13 NO', '14 NO']) {
    assert.ok(r.svg.includes('>' + marking + '</title>'), marking);
  }
  assert.ok(a1.y < l1.y && l1.y < aux.y);
  assert.equal((r.svg.match(/class="wire-port(?: screw-port)?"/g) || []).length, r.ports.length);
});

test('PLC ve zaman rölesinin referans görünümü aktif uçları korur', () => {
  const taller = PL.getPreset('ototrafo');
  const timerPanel = PL.panoInternal.renderModel(PL.panelModel(taller));
  assert.match(timerPanel.svg, /href="#ref-timer"/);
  assert.match(timerPanel.svg, /class="tprog"/);
  const timer = timerPanel.M.rail.find(d => d.kind === 'timer');
  const timerPins = PL.panoInternal.layout(timer);
  assert.ok(timerPins.find(t => t.t.num === 'A1').up);
  assert.ok(!timerPins.find(t => t.t.num === 'A2').up);
  assert.ok(timerPins.find(t => t.t.num === '25').row === 'aux');
  const def = PLC.SCENES.find(c => c.id === 'sc-ayirma');
  const plcPanel = PL.panoInternal.renderModel(PL.PlcPano.buildModel({ p: PLC.core.sceneProgram(def) }));
  assert.equal(new Set(plcPanel.M.rail.map(d => d.row)).size, 1);
  assert.match(plcPanel.svg, /clip-path="url[(]#ref-plc-outline[)]"/);
  assert.match(plcPanel.svg, /data-di="6"/);
  assert.match(plcPanel.svg, /data-dq="2"/);
  assert.match(plcPanel.svg, /#ref-prox-outline/);
  assert.match(plcPanel.svg, /data-motor="M1"/);
});
