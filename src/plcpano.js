/* PanoLab — PLC projeleri için "Pano" görünümü
   PLC programının G/Ç listesinden gerçek bir pano kurar: üst rayda güç devresi (F1, F2, kontaktörler, termikler),
   ortadaki rayda PLC, altta klemensler; dışarıda besleme, motor ve buton kutusu. Laboratuvar panosunun
   çizim motorunu kullanır; durumlar PLC belleği ve pano korumalarından okunur. */
(function (root) {
  'use strict';
  const PL = root.PL || (root.PL = {});
  function motorGroups(p, motors) {
    const pair = p.reverseOutputs || (p.id === 'plc-ilerigeri' || p.scene === 'sc-garaj' ? [0, 1] : []);
    const directions = pair.map(i => motors.find(o => o.i === i));
    const reversible = directions.length === 2 && directions.every(Boolean) && directions[0] !== directions[1];
    return reversible ? [{ outs: directions, rev: true }, ...motors.filter(o => !directions.includes(o)).map(o => ({ outs: [o] }))]
      : motors.map(o => ({ outs: [o] }));
  }

  function outputState(plc, groups) {
    const q = plc.mem.Q;
    const { main, control, trips } = plc.panelPower;
    const field = q.map(v => control && v);
    const coils = q.map(() => false);
    const motors = groups.map((g, i) => {
      const requested = g.outs.filter(o => field[o.i]);
      const selected = requested.length === 1 && !trips['FT' + (i + 1)] ? requested[0] : null;
      g.outs.forEach(o => { coils[o.i] = o === selected; field[o.i] = main && o === selected; });
      return main && selected ? (g.outs.indexOf(selected) === 1 ? -1 : 1) : 0;
    });
    return { field, coils, motors };
  }

  function buildModel(plc) {
    const p = plc.p; let sN = 0, bN = 0, hN = 0, yN = 0;
    const ins = p.inputs.map((x, i) => ({ x, i })).filter(o => o.x.label).map(o => ({ i: o.i, label: o.x.label, kind: o.x.kind || 'NO' }));
    const outs = p.outputs.map((x, i) => ({ x, i })).filter(o => o.x.label).map(o => ({ i: o.i, label: o.x.label, kind: o.x.kind || 'lamp', color: o.x.color || 'green' }));
    const mot = outs.filter(o => o.kind === 'motor'), lamps = outs.filter(o => o.kind !== 'motor');
    const groups = motorGroups(p, mot);
    const rail = [], pcol = { 8: 'dc0', 9: 'dc24' }; const dev = (key, kind, o) => { const d = Object.assign({ key, kind, top: [], bot: [] }, o); rail.push(d); return d; };
    const T = (num, net) => ({ num: String(num), net: net == null ? null : String(net) });
    const hasMot = groups.length > 0; const ph = (n, i) => (pcol[n] = 'ph' + (i + 1));
    ['L1', 'L2', 'L3'].forEach(ph);
    if (hasMot) { const f1 = dev('F1', 'mcb3', { tag: '-F1', rating: 'C16', row: 0 }); [1, 2, 3].forEach(k => { f1.top.push(T(2 * k - 1, 'L' + k)); f1.bot.push(T(2 * k, '1L' + k)); ph('1L' + k, k - 1); }); }
    const f2 = dev('F2', 'mcb1', { tag: '-F2', id: 'F2', name: 'F2', rating: 'C6', row: 0 }); f2.top.push(T(1, hasMot ? 'L3' : 'L1')); f2.bot.push(T(2, '4'));
    let kN = 0; const motorNets = [];
    groups.forEach((g, gi) => {
      const on = [1, 2, 3].map(k => (gi + 2) + 'L' + k); on.forEach(ph); g.feedNets = on;
      const mn = gi === 0 ? ['U1', 'V1', 'W1'] : [1, 2, 3].map(k => (gi + 1) + ['U1', 'V1', 'W1'][k - 1]); mn.forEach(ph); motorNets.push(mn); g.motorNets = mn;
      const ret = g.rev ? String(40 + gi) : null;
      g.ks = g.outs.map((o, oi) => {
        kN++; const k = dev('K' + kN, 'contactor', { tag: '-K' + kN, name: 'K' + kN, power: true, rating: 'AC-3 · 4 kW', row: 0, volt: 230, qi: o.i, group: gi, dir: oi });
        const coil = String(30 + o.i);
        k.top.push(T(1, '1L1'), T(3, '1L2'), T(5, '1L3'), T('A1', coil), T(13, null), ...(g.rev ? [T(21, 20 + g.outs[1 - oi].i)] : []));
        const bo = g.rev && oi === 1 ? [on[2], on[1], on[0]] : on;
        k.bot.push(T(2, bo[0]), T(4, bo[1]), T(6, bo[2]), T('A2', g.rev ? ret : 'N'), T(14, null), ...(g.rev ? [T(22, 30 + g.outs[1 - oi].i)] : []));
        return k;
      });
      const ft = dev('FT' + (gi + 1), 'thermal', { tag: '-FT' + (gi + 1), name: 'FT' + (gi + 1), rating: '9–13 A', row: 0, group: gi });
      ft.top.push(T(1, on[0]), T(3, on[1]), T(5, on[2]), T(95, g.rev ? ret : String(20 + g.outs[0].i)));
      ft.bot.push(T(2, mn[0]), T(4, mn[1]), T(6, mn[2]), T(96, g.rev ? 'N' : String(30 + g.outs[0].i)));
      g.ft = ft;
    });
    /* PLC: 230 V AC beslemeli, 24 V DC sensör çıkışı (L+ / M), 8 DI, röle çıkışları 3’lü gruplar */
    const maxQ = outs.reduce((a, o) => Math.max(a, o.i), -1); const nDQ = Math.max(6, maxQ + 1);
    const plcD = dev('PLC1', 'plc', { tag: '-PLC1', name: 'PLC1', row: 0, nDQ });
    plcD.top.push(T('L1', '4'), T('N', 'N'), T('PE', 'PE'), T('L+', '9'), T('M', '8'), T('1M', '8'));
    for (let i = 0; i < 8; i++) plcD.top.push(T('I0.' + i, ins.some(o => o.i === i) ? 10 + i : null));
    for (let g = 0; g * 3 < nDQ; g++) { plcD.bot.push(T((g + 1) + 'L', '4')); for (let q = 0; q < 3 && g * 3 + q < nDQ; q++) { const i = g * 3 + q; plcD.bot.push(T('Q0.' + i, outs.some(o => o.i === i) ? 20 + i : null)); } }
    /* klemensler */
    const strips = [];
    strips.push({ tag: '-X0', title: 'Besleme', terms: (hasMot ? ['L1', 'L2', 'L3', 'N', 'PE'] : ['L1', 'N', 'PE']).map(n => ({ label: n, net: n, out: 'supply' })) });
    motorNets.forEach((mn, i) => strips.push({ tag: '-X' + (i + 2), title: 'Motor ' + (i + 1),
      motor: { name: 'M' + (i + 1), nets: mn, sd: false },
      terms: mn.map((net, k) => ({ label: ['U1', 'V1', 'W1'][k], net, out: 'motor' })).concat([{ label: 'PE', net: 'PE', out: 'motor' }]) }));
    const xt = [{ label: '9', net: '9', out: 'box' }].concat(ins.map(o => ({ label: String(10 + o.i), net: String(10 + o.i), out: 'box' })), lamps.map(o => ({ label: String(20 + o.i), net: String(20 + o.i), out: 'box' })));
    if (lamps.length) xt.push({ label: 'N', net: 'N', out: 'box' });
    strips.push({ tag: '-X1', title: 'Kumanda', terms: xt });
    /* saha elemanları: butonlar, anahtarlar, sensörler, lambalar */
    const field = [];
    ins.forEach(o => {
      const sn = o.kind === 'sens'; const name = sn ? 'B' + (++bN) : 'S' + (++sN); const nc = o.kind === 'NC';
      field.push({ key: name, name, tag: '-' + name, label: o.label, idx: o.i, sw: o.kind === 'sw', ls: sn, kind: sn ? 'prox' : undefined, nc,
        blocks: [{ t: sn ? 'ls' : nc ? 'btnNC' : 'btnNO', a: nc ? '11' : '13', b: nc ? '12' : '14', na: '9', nb: String(10 + o.i) }] });
    });
    lamps.forEach(o => {
      const solenoid = o.kind === 'solenoid';
      const name = solenoid ? 'Y' + (++yN) : 'H' + (++hN);
      field.push({ key: name, name, tag: '-' + name, label: o.label, qi: o.i, lamp: true, solenoid, color: o.color,
        blocks: [{ t: solenoid ? 'solenoid' : 'lamp', a: solenoid ? 'A1' : 'X1', b: solenoid ? 'A2' : 'X2', na: String(20 + o.i), nb: 'N' }] });
    });
    return { rail, strips, field, motor: hasMot ? { nets: motorNets[0], sd: false } : null, pcol, groups, c: {}, pw: null, mp: false, nDQ };
  }

  /* canlı görünüm: PanelView’in yakınlaştırma, tam ekran ve bilgi pencereleri aynen kullanılır */
  function makeView(host, plc) {
    const V = class extends PL.PanelView {
      mountPlc() {
        this.M0 = buildModel(plc); this.plc = plc; this.angles = this.M0.groups.map(() => 0);
        this.mountR(PL.panoInternal.renderModel(this.M0));
        const q = sel => [...this.svg.querySelectorAll(sel)];
        this.leds = { di: q('[data-di]'), dq: q('[data-dq]'), run: q('[data-run]') }; this.lampEls = {}; q('[data-lamp]').forEach(g => (this.lampEls[g.dataset.lamp] = g));
      }
      field(name) { return this.M0.field.find(f => f.name === name); }
      act(a, down) {
        const [k, v] = String(a).split(':'); const pl = this.plc;
        if (k === 'btn' || k === 'sw' || k === 'sel') {
          const f = this.field(v); if (!f || f.idx == null) return null; const i = f.idx, x = pl.p.inputs[i];
          if (down) root.Sound?.play('button');
          if (x && x.kind === 'sw') { if (down) pl.pressed[i] = !pl.pressed[i]; return null; }
          if (down) { pl.pressed[i] = true; pl.pend.delete(i); pl.held.add(i); return a; }
          pl.pend.add(i); pl.held.delete(i); return null;
        }
        if (!down) return null;
        if (k === 'ls') { if (root.UI) root.UI.toast('Sensörü süreç sahnesi sürer; sahnedeki nesneyi hareket ettirin.'); return null; }
        if (k === 'f1') pl.setMainPower(!pl.panelPower.main);
        else if (k === 'fuse') pl.setPanelPower(!pl.panelPower.control);
        else if (k === 'threset') pl.panelPower.trips[v] = false;
        else if (k === 'thtest') pl.panelPower.trips[v] = true;
        this.sig = ''; return null;
      }
      update(dt) {
        if (!this.svg || !this.M0) return;
        const pl = this.plc, m = pl.mem, M = this.M0;
        const { main, control: pwr, trips } = pl.panelPower;
        const { coils, motors } = outputState(pl, M.groups);
        const Q = i => pwr && !!m.Q[i];
        const live = { L1: true, L2: true, L3: true, 4: pwr, 9: pwr };
        [1, 2, 3].forEach(k => (live['1L' + k] = main));
        M.groups.forEach((g, i) => {
          g.feedNets.concat(g.motorNets).forEach(n => (live[n] = !!motors[i]));
          g.outs.forEach(o => { live[String(20 + o.i)] = Q(o.i); live[String(30 + o.i)] = g.rev ? Q(o.i) && !coils[g.outs.find(other => other !== o).i] : coils[o.i]; });
        });
        M.field.forEach(f => { if (f.idx != null) live[String(10 + f.idx)] = pwr && !!m.I[f.idx]; if (f.lamp) live[String(20 + f.qi)] = Q(f.qi); });
        const st = {};
        for (const d of M.rail) st[d.key] = d.kind === 'contactor' ? coils[d.qi] : d.kind === 'mcb3' ? main : d.kind === 'mcb1' || d.kind === 'plc' ? pwr : d.kind === 'thermal' && !!trips[d.name];
        const btn = {}; M.field.forEach(f => { btn[f.name] = f.lamp ? Q(f.qi) : f.idx != null ? (f.ls ? !!m.I[f.idx] : !!pl.pressed[f.idx]) : false; });
        const leds = this.leds.di.map(l => pwr && !!m.I[+l.dataset.di]).concat(this.leds.dq.map(l => Q(+l.dataset.dq)), [pwr && !!pl.running]);
        const sig = JSON.stringify([st, live, btn, leds]);
        if (sig !== this.sig) {
          this.sig = sig;
          for (const d of M.rail) { const g = this.devEls[d.key]; if (g) g.classList.toggle('on', !!st[d.key]); }
          M.field.forEach(f => { const g = f.lamp ? this.lampEls[f.name] : this.btnEls[f.name]; if (g) g.classList.toggle(f.lamp ? 'lit' : 'on', !!btn[f.name]); });
          this.leds.di.forEach((l, i) => l.classList.toggle('on', leds[i])); this.leds.dq.forEach((l, i) => l.classList.toggle('on', leds[this.leds.di.length + i])); this.leds.run.forEach(l => l.classList.toggle('on', leds[leds.length - 1]));
          for (const [net, els] of Object.entries(this.netEls)) els.forEach(g => g.classList.toggle('live', !!live[net]));
        }
        this.motorEls.forEach(({ rotor, rpm }, i) => {
          const spin = motors[i];
          this.angles[i] = (this.angles[i] + spin * dt * 900) % 360;
          rotor.setAttribute('transform', rotor.getAttribute('transform').replace(/ rotate\([^)]*\)|$/, ` rotate(${this.angles[i].toFixed(1)})`));
          const t = Math.abs(spin) * 1450 + ' d/d' + (spin < 0 ? ' ↺' : '');
          if (rpm.textContent !== t) rpm.textContent = t;
        });
      }
    };
    const v = new V(host, { controls: true }); v.mountPlc(); return v;
  }

  /* PLC sayfasındaki "Pano" sekmesi */
  function panoTab(plc) {
    const el = document.createElement('div'); el.className = 'pv-wrap';
    const box = document.createElement('div'); box.className = 'plc-pano-box'; const host = document.createElement('div'); box.appendChild(host); el.appendChild(box);
    const note = document.createElement('p'); note.className = 'small muted pv-note'; note.textContent = 'Tekerlekle yakınlaştırın, sürükleyerek gezinin. Kabloyu seçip uçlarını birlikte izleyin.'; el.appendChild(note);
    const view = makeView(host, plc); let last = performance.now();
    requestAnimationFrame(() => { if (host.isConnected) view.fit(); });
    return {
      el, view,
      update() { const now = performance.now(); view.update(Math.min(0.1, (now - last) / 1000)); last = now; },
      closeFullscreen() { view.toggleFull(false); },
      dispose() { view.dispose(); }
    };
  }

  PL.PlcPano = { buildModel, makeView, motorGroups, outputState };
  if (PL.PlcView) PL.PlcView.pano = panoTab; else PL.PlcView = { pano: panoTab };
})(window);
