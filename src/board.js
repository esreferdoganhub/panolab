/* PanoLab — devre tahtası: IEC sembolleri, çizim, etkileşim */
(function (root) {
  'use strict';
  const PL = root.PL;
  const G = 20;
  const NS = 'http://www.w3.org/2000/svg';

  const L = (x1, y1, x2, y2, c = 's') => `<line class="${c}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`;
  const leads = (a = 12, b = 28) => L(0, 0, 0, a) + L(0, b, 0, 40);
  const NO = () => leads() + L(0, 28, -9, 12.5, 's bo') + L(0, 28, -1.2, 12, 's bc');
  const NC = () => leads() + L(0, 12, 6, 12) + L(0, 28, 7.5, 10.5, 's bc') + L(0, 28, -7, 13, 's bo');
  const act = (x0) => L(x0, 20, -15, 20, 's dash');
  const ARC_L = '<path class="s" d="M-10 14.5A5.5 5.5 0 0 0 -10 25.5"/>';
  const ARC_R = '<path class="s" d="M-14 14.5A5.5 5.5 0 0 1 -14 25.5"/>';
  /* termik etki işareti (bimetal) */
  const THERM = '<path class="s" d="M-15 20h-2v-4h-4v8h-4v-4h-2"/>';
  /* IEC 60617 konum (sınır) anahtarı: hareketli kontağa bağlı mekanik itme işareti (üçgen) */
  const WEDGE_NO = '<path class="s" d="M-5.2 18.6L-11 15.6V22.4Z"/>';
  const WEDGE_NC = '<path class="s" d="M1.4 20.4L-4.4 17.2V24Z"/>';
  /* sıvı seviye (şamandıralı) anahtar: itme hattının ucunda şamandıra ve sıvı yüzeyi */
  const FLOAT = '<ellipse class="s" cx="-20" cy="20" rx="6.2" ry="3.4"/>';   // şamandıralı (seviye) kontak: oval
  const SENSOR_BOX = '<rect class="s" x="-27" y="14" width="12" height="12"/>';
  const PRESS = SENSOR_BOX + '<text class="symt" x="-21" y="23.3" text-anchor="middle">P</text>';       // basınç şalteri: kare içinde P
  const TEMP = SENSOR_BOX + '<text class="symt" x="-21" y="23.3" text-anchor="middle">θ</text>';        // sıcaklık şalteri: kare içinde θ
  const PROX = '<path class="s" d="M-28 20L-22 14L-16 20L-22 26Z"/><path class="s" d="M-25 20h6"/>';   // yaklaşma (endüktif) sensörü: eşkenar dörtgen
  const CAP = SENSOR_BOX + '<path class="s" d="M-23 16v8m4-8v8"/>';
  const SRR = SENSOR_BOX + '<path class="s" d="M-24 16v8M-21 16v8M-18 16v8"/>';                   // sıvı seviye rölesi: elektrotlar
  const SENSOR = { float: FLOAT, pressure: PRESS, temp: TEMP, prox: PROX, cap: CAP, srr: SRR };
  /* acil stop: mantar başlı, kilitli (mandallı) operatör */
  const MUSH = '<path class="s head" d="M-15 14V26M-15 14C-23 14 -23 26 -15 26"/><path class="s" d="M-11.5 16.6L-8.5 20L-5.5 16.6"/>';
  const SELH = (t) => `<path class="s head" d="M-12 14H-15V26H-18"/><text class="symt" x="-21" y="19" text-anchor="end">${t}</text>`;
  const SYM = {
    no: () => NO(),
    nc: () => NC(),
    btnNO: () => NO() + act(-4) + '<path class="s head" d="M-18 14V26M-18 14h3M-18 20h3M-18 26h3"/>',
    btnNC: () => NC() + act(2.5) + '<path class="s head" d="M-18 14V26M-18 14h3M-18 20h3M-18 26h3"/>',
    sw: () => NO() + act(-4) + '<path class="s head" d="M-12 14H-15V26H-18"/>',
    ls: p => NO() + (p && SENSOR[p.kind] ? act(-4) + SENSOR[p.kind] : WEDGE_NO),
    lsnc: p => NC() + (p && SENSOR[p.kind] ? act(2.5) + SENSOR[p.kind] : WEDGE_NC),
    estop: () => NC() + act(2.5) + MUSH,
    sel1: () => NO() + act(-4) + SELH('I'),
    sel2: () => NO() + act(-4) + SELH('II'),
    /* IEC 60617: gecikme yayı. Aynı zaman rölesinin NO ve NC kontağında aynı yönde çizilir; TON ve TOF'ta ters yöndedir. */
    tno: p => NO() + act(-4) + (p && p._mode === 'off' ? ARC_R : ARC_L),
    tnc: p => NC() + act(2.5) + (p && p._mode === 'off' ? ARC_R : ARC_L),
    th: () => NC() + act(2.5) + THERM,
    thno: () => NO() + act(-4) + THERM,
    coil: () => leads() + '<rect class="s body" x="-9" y="12" width="18" height="16"/>',
    relay: () => leads() + '<rect class="s body" x="-9" y="12" width="18" height="16"/>',
    solenoid: () => leads() + '<path class="s body" d="M-9 12H9V28H-9ZM-9 28L9 12"/>',
    timer: p => leads() + '<rect class="s body" x="-9" y="12" width="18" height="16"/>' +
      (p.mode === 'off' ? '<rect class="s solid" x="-17" y="12" width="8" height="16"/>' : '<path class="s" d="M-17 12h8v16h-8zM-17 12l8 16M-9 12l-8 16"/>') +
      '<rect class="progbg" x="12" y="12" width="3.5" height="16"/><rect class="prog" x="12" y="28" width="3.5" height="0"/>',
    lamp: () => leads(11, 29) + '<circle class="s body lampc" cy="20" r="9"/>' + L(-6.4, 13.6, 6.4, 26.4) + L(6.4, 13.6, -6.4, 26.4),
    horn: () => leads(14, 28) + '<path class="s body" d="M-8 28h16l-4-14h-8z"/>',     // zil
    socket: () => leads(10, 30) + '<path class="s" d="M-7 10C-7 26 7 26 7 10"/>' + L(0, 10, 0, 7) + '<path class="s" d="M-5 36h10M0 30v6"/>',
    /* komütatör: ortak uç altta, iki yön üstte; pozisyon A (sol) ya da B (sağ) */
    sw2: p => L(20, 0, 20, 6) + L(20, 6, p && p._pos ? 40 : 0, 34, 's bo') + L(0, 34, 0, 40) + L(40, 34, 40, 40) + '<circle class="s term" cx="20" cy="6" r="1.8"/>',
    /* vavien: iki giriş üstte, iki çıkış altta; düz ya da çapraz */
    sw4: p => L(0, 0, 0, 8) + L(40, 0, 40, 8) + L(0, 32, 0, 40) + L(40, 32, 40, 40) + (p && p._pos ? L(0, 8, 40, 32) + L(40, 8, 0, 32) : L(0, 8, 0, 32) + L(40, 8, 40, 32)),
    fuse: () => leads(8, 32) + '<rect class="s body" x="-5" y="8" width="10" height="24"/>' + L(0, 8, 0, 32) + '<path class="blownx" d="M-8 13l16 14M8 13l-16 14"/>',
    L: () => '<circle class="s term" r="4.5"/>',
    N: () => '<circle class="s term" r="4.5"/>'
  };

  const LAMP = { green: '#2fbf5b', red: '#ef4040', yellow: '#ffc928', blue: '#3d8bff', white: '#f4f1e6' };

  function tagOf(p, tag) {
    if (p.t === 'L' || p.t === 'N') return p.name || p.t;
    const n = PL.TYPES[p.t] && PL.TYPES[p.t].ref ? p.ref : p.name;
    return n ? '-' + tag(n) : '';
  }
  function subOf(p, loc) {
    if (PL.TYPES[p.t].ref) return loc[p.ref] || '';
    if (p.t === 'timer') return (p.preset || 3) + ' s' + (p.label ? ' · ' + p.label : '');
    return p.label || '';
  }

  function bbox(p) {
    if (PL.TYPES[p.t].one) return [p.x - 0.7, p.y - 0.7, p.x + 0.7, p.y + 0.7];
    const left = /btn|sw|th|tno|tnc|timer|ls|estop|sel/.test(p.t) ? 1.25 : 0.65;
    if (PL.TYPES[p.t].multi) { const ts = PL.terminals(p); const xs = ts.map(t => t[0]), ys = ts.map(t => t[1]); return [Math.min(...xs) - 0.5, Math.min(...ys) - 0.5, Math.max(...xs) + 0.5, Math.max(...ys) + 0.5]; }
    return p.r ? [p.x - 0.2, p.y - 0.6, p.x + 2.2, p.y + left] : [p.x - left, p.y - 0.2, p.x + 0.65, p.y + 2.2];
  }
  function segDist(px, py, w) {
    const dx = w.x2 - w.x1, dy = w.y2 - w.y1; const l2 = dx * dx + dy * dy || 1;
    let t = ((px - w.x1) * dx + (py - w.y1) * dy) / l2; t = Math.max(0, Math.min(1, t));
    return Math.hypot(px - (w.x1 + t * dx), py - (w.y1 + t * dy));
  }

  class Board {
    constructor(host, opts = {}) {
      this.host = host; this.o = opts;
      this.mode = opts.mode || 'run';
      this.tool = 'select'; this.rot = 0;
      this.view = { x: 0, y: 0, k: 1 };
      this.showPotential = true; this.revealFaults = false;
      this.probes = { red: null, black: null }; this.nextProbe = 'red';
      this.latched = new Set();
      this.sel = null;
      const svg = document.createElementNS(NS, 'svg');
      svg.setAttribute('class', 'board');
      svg.innerHTML = `<defs><pattern id="gp-${this.uid = Math.random().toString(36).slice(2, 7)}" width="${G}" height="${G}" patternUnits="userSpaceOnUse"><circle cx="0" cy="0" r="1" class="gdot"/></pattern></defs>
        <g class="vp"><rect class="gridbg" x="-4000" y="-4000" width="8000" height="8000" fill="url(#gp-${this.uid})"/>
        <g class="paper"></g><g class="wires"></g><g class="parts"></g><g class="labels"></g><g class="over"></g></g>`;
      host.append(svg);
      this.svg = svg; this.vp = svg.querySelector('.vp');
      this.gW = svg.querySelector('.wires'); this.gP = svg.querySelector('.parts');
      this.gL = svg.querySelector('.labels'); this.gO = svg.querySelector('.over'); this.gF = svg.querySelector('.paper');
      this.bind();
      if (root.ResizeObserver) new ResizeObserver(() => { if (this.needFit || this.o.refitOnResize && this.autoFit) this.fit(); }).observe(host);
    }

    setCircuit(c, sim) { this.c = c; this.sim = sim; this.sel = null; this.probes = { red: null, black: null }; this.latched.clear(); this.render(); this.needFit = true; this.fit(); }
    setMode(m) {
      this.mode = m; this.wireStart = null; this.ghost = null;
      if (m !== 'edit') this.sel = null;
      this.svg.dataset.mode = m; this.drawOver(); this.cache = {}; this.update();
    }

    /* ---------- çizim ---------- */
    contentBox() {
      const c = this.c; let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      const add = (x, y) => { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); };
      c.parts.forEach(p => PL.terminals(p).forEach(([x, y]) => add(x, y)));
      c.wires.forEach(w => { add(w.x1, w.y1); add(w.x2, w.y2); });
      if (!isFinite(x0)) return [0, 0, 20, 14];
      return [x0, y0, x1, y1];
    }
    render() {
      const c = this.c; if (!c) return;
      const N = PL.Norm; const tag = N.tagFn(c); const pg = N.pages(c);
      this.tag = tag;
      const cf = N.controlFrame(c); const fr = cf.fr; const coils = cf.coils;
      this.nums = cf.nums;
      const powerRefs = pg.power && PL.powerRefs ? PL.powerRefs(c) : {};
      this.frameBox = fr.box;
      // cihazların konumu: /sayfa.sütun
      const loc = {};
      coils.forEach(q => { if (!loc[q.name]) loc[q.name] = '/' + pg.control + '.' + fr.loc(q.x, q.y + 1); });
      if (pg.power && c.power.thermal && powerRefs[c.power.thermal]) loc[c.power.thermal] = powerRefs[c.power.thermal];
      const mp = N.isMpcb(c);
      let w = '', p = '', l = '';
      // tek sayfa düzeninde güç devresi paftanın solunda çizilir
      let paper = fr.svg;
      if (pg.single && PL.powerDrawing) paper += `<g class="pwpage pwin" transform="translate(${cf.dx * G},0)">${PL.powerDrawing(c).svg}</g>`;
      this.gF.innerHTML = paper;
      this.pwUpd = null;
      if (pg.single && PL.PowerPage) { this.pwUpd = new PL.PowerPage(null); this.pwUpd.attach(this.gF.querySelector('.pwin'), this.sim); }
      for (const x of c.wires) {
        w += `<g class="w" data-id="${x.id}"><line class="hit" x1="${x.x1 * G}" y1="${x.y1 * G}" x2="${x.x2 * G}" y2="${x.y2 * G}"/><line class="wl" x1="${x.x1 * G}" y1="${x.y1 * G}" x2="${x.x2 * G}" y2="${x.y2 * G}"/></g>`;
      }
      const cnt = new Map();
      const bump = (x, y) => { const k = x + ',' + y; cnt.set(k, (cnt.get(k) || 0) + 1); };
      c.wires.forEach(x => { bump(x.x1, x.y1); bump(x.x2, x.y2); });
      c.parts.forEach(q => PL.terminals(q).forEach(([x, y]) => bump(x, y)));
      for (const [k, n] of cnt) if (n >= 3) { const [x, y] = k.split(',').map(Number); w += `<circle class="dot" cx="${x * G}" cy="${y * G}" r="2.6"/>`; }
      const tmode = {}; c.parts.forEach(q => { if (q.t === 'timer') tmode[q.name] = q.mode; });

      for (const q of c.parts) {
        const tr = `translate(${q.x * G},${q.y * G})` + (q.r ? ' rotate(-90)' : '');
        const color = q.t === 'lamp' ? ` style="--lc:${LAMP[q.color] || LAMP.white}"` : '';
        const hit = PL.TYPES[q.t].one ? '<circle class="hit" r="12"/>' : PL.TYPES[q.t].multi ? '<rect class="hit" x="-10" y="-6" width="60" height="52"/>' : '<rect class="hit" x="-24" y="-3" width="34" height="46"/>';
        if (q.t === 'sw2' || q.t === 'sw4') q._pos = !!this.sim.sw[q.name];
        if (q.t === 'tno' || q.t === 'tnc') q._mode = tmode[q.ref];
        // motor koruma şalterinin yardımcı kontakları normal NO/NC kontak olarak çizilir
        const symT = mp && q.ref === c.power.thermal ? (q.t === 'th' ? 'no' : q.t === 'thno' ? 'nc' : q.t) : q.t;
        const symSvg = SYM[symT](q);
        p += `<g class="part t-${q.t}" data-id="${q.id}" transform="${tr}"${color}>${hit}${PL.TYPES[q.t].multi && q.fl ? '<g transform="translate(0,40) scale(1,-1)">' + symSvg + '</g>' : symSvg}</g>`;
        delete q._mode;
        const name = tagOf(q, tag), sub = subOf(q, loc);
        if (PL.TYPES[q.t].one) {
          l += `<text class="tag sup ${q.t === 'L' ? 'tl' : 'tn'}" x="${q.x * G - 9}" y="${q.y * G + 4}" text-anchor="end">${esc(name)}</text>`;
          continue;
        }
        const nn = this.nums[q.id];
        if (!q.r) {
          const tx = q.x * G - (SENSOR[q.kind] ? 38 : /btn|sw|th|tno|tnc|timer|ls|estop|sel/.test(q.t) ? 28 : 14);
          l += `<text class="tag" x="${tx}" y="${q.y * G + 19}" text-anchor="end">${esc(name)}</text>`;
          if (sub) l += `<text class="sub${PL.TYPES[q.t].ref ? ' xref' : ''}" x="${tx}" y="${q.y * G + 31}" text-anchor="end">${esc(sub)}</text>`;
          if (nn) l += `<text class="num" x="${q.x * G + 5}" y="${q.y * G + 8}">${nn[0]}</text><text class="num" x="${q.x * G + 5}" y="${q.y * G + 39}">${nn[1]}</text>`;
        } else {
          l += `<text class="tag" x="${q.x * G + 20}" y="${q.y * G - 13}" text-anchor="middle">${esc(name)}${sub ? ' <tspan class="sub">' + esc(sub) + '</tspan>' : ''}</text>`;
          if (nn) l += `<text class="num" x="${q.x * G + 2}" y="${q.y * G + 13}">${nn[0]}</text><text class="num" x="${q.x * G + 38}" y="${q.y * G + 13}" text-anchor="end">${nn[1]}</text>`;
        }
      }
      // tel (potansiyel) numaraları
      if (N.settings().wireNo) for (const g of N.wireNumbers(c)) {
        const w = g.w; const mx = (w.x1 + w.x2) / 2 * G, my = (w.y1 + w.y2) / 2 * G;
        l += g.vertical ? `<text class="wno" x="${mx + 7}" y="${my + 3.5}">${g.n}</text>` : `<text class="wno" x="${mx}" y="${my - 4}" text-anchor="middle">${g.n}</text>`;
      }
      // klemensler
      for (const t of N.terminals(c)) {
        l += `<g class="klem"><circle cx="${t.x * G}" cy="${t.y * G}" r="3.2"/><text x="${t.x * G + (t.vertical ? -6 : 0)}" y="${t.y * G + (t.vertical ? 3 : -6)}" text-anchor="${t.vertical ? 'end' : 'middle'}">X1:${t.n}</text></g>`;
      }
      this.gW.innerHTML = w; this.gP.innerHTML = p; this.gL.innerHTML = l;
      this.partEl = {}; this.wireEl = {};
      this.gP.querySelectorAll('.part').forEach(e => (this.partEl[e.dataset.id] = e));
      this.gW.querySelectorAll('.w').forEach(e => (this.wireEl[e.dataset.id] = e));
      this.cache = {};
      this.drawOver();
      this.update();
    }

    update() {
      const s = this.sim, c = this.c; if (!s || !c) return;
      const showF = this.revealFaults || this.mode === 'fault';
      const fm = s.faultMap;
      for (const q of c.parts) {
        const el = this.partEl[q.id]; if (!el) continue;
        let cls = 'part t-' + q.t;
        const T = PL.TYPES[q.t];
        if (T.load) {
          const v = s.res ? s.res.loadV[q.id] || 0 : 0;
          if (q.t === 'solenoid' ? s.valve[q.name] : ['coil', 'relay'].includes(q.t) ? s.coil[q.name] : q.t === 'timer' ? s.tm[q.name] && s.tm[q.name].en : v > 20) cls += ' on';
          if (q.t === 'lamp') {
            const lv = s.lampLevel(q).toFixed(2);
            if (el._lv !== lv) { el.style.setProperty('--lv', lv); el._lv = lv; }
          }
          if (q.t === 'timer') {
            const k = s.timerProgress(q.name, q.preset);
            const t = s.tm[q.name];
            const pr = el.querySelector('.prog');
            const hgt = (t && t.out && q.mode !== 'off') ? 16 : (q.mode === 'off' && t && t.out && !t.en ? 16 * (1 - k) : 16 * k);
            pr.setAttribute('y', 28 - hgt); pr.setAttribute('height', hgt);
            if (t && t.out) cls += ' done';
          }
        } else if (!T.one) {
          if (s.conducts(q)) cls += ' on';
        }
        if (q.t === 'fuse' && s.blown[q.id]) cls += ' blown';
        if (q.t === 'fuse' && s.off[q.id] && !s.blown[q.id]) cls += ' fuseoff';
        if ((q.t === 'L' || q.t === 'N') && s.supplyDead) cls += ' dead';
        if (q.t === 'L' && s.srcOff[q.name]) cls += ' dead';
        if (s.burnt[q.id]) cls += ' blown';
        if ((q.t === 'btnNO' || q.t === 'btnNC') && s.pressed[q.name]) cls += ' pressed';
        if (this.latched.has(q.name) && /btn/.test(q.t)) cls += ' latched';
        if ((q.t === 'sw' || q.t === 'estop' || q.t === 'sw2' || q.t === 'sw4') && s.sw[q.name]) cls += ' pressed';
        if (q.t === 'sel1' && s.sel[q.name] === 1) cls += ' pressed';
        if (q.t === 'sel2' && s.sel[q.name] === 2) cls += ' pressed';
        if ((q.t === 'ls' || q.t === 'lsnc') && s.lim[q.name]) cls += ' pressed';
        if ((q.t === 'th' || q.t === 'thno') && s.trip[q.ref]) cls += ' tripped';
        if (s.flowParts.has(q.id)) cls += ' flow';
        if (showF && fm[q.id]) cls += ' f-' + fm[q.id];
        if (this.sel && this.sel.id === q.id) cls += ' sel';
        if (this.marked && this.marked.has(q.id)) cls += ' found';
        if (this.hl && (q.name === this.hl || q.ref === this.hl)) cls += ' hl';
        if (this.cache[q.id] !== cls) { el.setAttribute('class', cls); this.cache[q.id] = cls; }
      }
      for (const w of c.wires) {
        const el = this.wireEl[w.id]; if (!el) continue;
        let cls = 'w';
        if (this.showPotential) {
          const v = s.potential(s.nodeAt(w.x1, w.y1));
          if (v != null) cls += v > 150 ? ' live' : v < 40 ? ' neu' : ' mid';
        }
        if (s.flowWires.has(w.id)) cls += ' flow';
        if (showF && fm[w.id]) cls += ' f-' + fm[w.id];
        if (this.sel && this.sel.id === w.id) cls += ' sel';
        if (this.marked && this.marked.has(w.id)) cls += ' found';
        if (this.cache[w.id] !== cls) { el.setAttribute('class', cls); this.cache[w.id] = cls; }
      }
    }

    drawOver() {
      let o = '';
      const pr = this.probes;
      if (this.mode === 'meter' || this.mode === 'mark') {
        for (const k of ['red', 'black']) if (pr[k]) {
          const [x, y] = pr[k];
          o += `<g class="probe ${k}" transform="translate(${x * G},${y * G})"><circle r="6"/><path d="M0 -6 L10 -22"/><text x="12" y="-22">${k === 'red' ? 'V' : 'COM'}</text></g>`;
        }
      }
      if (this.mode === 'edit') {
        if (this.ghost) {
          const g = this.ghost;
          o += `<g class="ghost" transform="translate(${g.x * G},${g.y * G})${g.r ? ' rotate(-90)' : ''}">${SYM[g.t](g)}</g>`;
        }
        if (this.wireStart) {
          const [x, y] = this.wireStart;
          o += `<circle class="wstart" cx="${x * G}" cy="${y * G}" r="5"/>`;
          if (this.wireHover) for (const s of this.route(this.wireStart, this.wireHover)) o += `<line class="wprev" x1="${s[0] * G}" y1="${s[1] * G}" x2="${s[2] * G}" y2="${s[3] * G}"/>`;
        }
        if (this.tool === 'wire') for (const part of this.c.parts) for (const [x, y] of PL.terminals(part))
          o += `<circle class="wire-terminal" cx="${x * G}" cy="${y * G}" r="3"/>`;
        if (this.hoverPt && (this.tool === 'wire')) o += `<circle class="hov" cx="${this.hoverPt[0] * G}" cy="${this.hoverPt[1] * G}" r="4"/>`;
      }
      this.gO.innerHTML = o;
    }

    /* ---------- görünüm ---------- */
    applyView() { const v = this.view; this.vp.setAttribute('transform', `translate(${v.x},${v.y}) scale(${v.k})`); }
    bounds() {
      if (this.frameBox) { const [a, b, c2, d] = this.frameBox; return [a - 0.6, b - 0.6, c2 + 0.6, d + 0.6]; }
      const [x0, y0, x1, y1] = this.contentBox(); return [x0 - 3, y0 - 1.5, x1 + 2, y1 + 1.5];
    }
    fit() {
      const r = this.svg.getBoundingClientRect(); if (!r.width || !r.height || !this.c) return;
      this.needFit = false;
      this.autoFit = true;
      const [x0, y0, x1, y1] = this.bounds();
      const w = (x1 - x0) * G, hgt = (y1 - y0) * G;
      const { top, bottom } = this.o.fitInsets?.() ?? { top: this.o.topPad ?? 46, bottom: 0 };
      const height = Math.max(1, r.height - top - bottom);
      const k = Math.min(r.width / w, height / hgt, 3) * 0.99;
      this.view = { k, x: (r.width - w * k) / 2 - x0 * G * k, y: top + (height - hgt * k) / 2 - y0 * G * k };
      this.applyView();
    }
    zoom(f, cx, cy) {
      this.autoFit = false;
      const r = this.svg.getBoundingClientRect();
      if (cx == null) {
        const { top, bottom } = this.o.fitInsets?.() ?? { top: this.o.topPad ?? 0, bottom: 0 };
        cx = r.width / 2; cy = (r.height + top - bottom) / 2;
      }
      const v = this.view; const k = Math.max(0.25, Math.min(5, v.k * f)); f = k / v.k;
      v.x = cx - (cx - v.x) * f; v.y = cy - (cy - v.y) * f; v.k = k; this.applyView();
    }
    toGrid(e) {
      const r = this.svg.getBoundingClientRect(); const v = this.view;
      return [((e.clientX - r.left) - v.x) / v.k / G, ((e.clientY - r.top) - v.y) / v.k / G];
    }

    /* ---------- isabet testi ---------- */
    partAt(gx, gy) {
      const ps = this.c.parts;
      for (let i = ps.length - 1; i >= 0; i--) { const b = bbox(ps[i]); if (gx >= b[0] && gx <= b[2] && gy >= b[1] && gy <= b[3]) return ps[i]; }
      return null;
    }
    wireAt(gx, gy, tol = 0.35) {
      let best = null, bd = tol;
      for (const w of this.c.wires) { const d = segDist(gx, gy, w); if (d < bd) { bd = d; best = w; } }
      return best;
    }
    nodePointNear(gx, gy) {
      let best = null, bd = 0.75;
      const test = (x, y) => { const d = Math.hypot(gx - x, gy - y); if (d < bd) { bd = d; best = [x, y]; } };
      this.c.parts.forEach(p => PL.terminals(p).forEach(([x, y]) => test(x, y)));
      this.c.wires.forEach(w => { test(w.x1, w.y1); test(w.x2, w.y2); });
      if (best) return best;
      const w = this.wireAt(gx, gy, 0.45);
      if (w) return Math.hypot(gx - w.x1, gy - w.y1) < Math.hypot(gx - w.x2, gy - w.y2) ? [w.x1, w.y1] : [w.x2, w.y2];
      const p = this.partAt(gx, gy);
      if (p) { const t = PL.terminals(p); return t.reduce((a, b) => (Math.hypot(gx - a[0], gy - a[1]) <= Math.hypot(gx - b[0], gy - b[1]) ? a : b)); }
      return null;
    }

    /* ---------- etkileşim ---------- */
    bind() {
      const svg = this.svg; const ptrs = new Map();
      let drag = null;
      svg.addEventListener('contextmenu', e => { if (this.mode === 'edit') { e.preventDefault(); this.cancelTool(); } });
      svg.addEventListener('wheel', e => {
        e.preventDefault();
        const r = svg.getBoundingClientRect();
        this.zoom(Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0018)), e.clientX - r.left, e.clientY - r.top);
      }, { passive: false });
      svg.addEventListener('pointerdown', e => {
        if (!this.c || e.button > 1) return;
        svg.setPointerCapture?.(e.pointerId);
        ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (ptrs.size === 2) { drag = { pinch: true, d: this.pinchDist(ptrs), k: this.view.k }; this.releaseMomentary(); return; }
        const [gx, gy] = this.toGrid(e);
        drag = { sx: e.clientX, sy: e.clientY, vx: this.view.x, vy: this.view.y, moved: false, gx, gy };
        if (e.button === 1) { e.preventDefault(); drag.pan = true; drag.navigation = true; }
        else this.down(e, gx, gy, drag);
      });
      svg.addEventListener('pointermove', e => {
        if (ptrs.has(e.pointerId)) ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
        const [gx, gy] = this.toGrid(e);
        if (drag && drag.pinch && ptrs.size === 2) {
          const d = this.pinchDist(ptrs); const r = svg.getBoundingClientRect();
          const pts = [...ptrs.values()];
          this.zoom((drag.k * d / drag.d) / this.view.k, (pts[0].x + pts[1].x) / 2 - r.left, (pts[0].y + pts[1].y) / 2 - r.top);
          return;
        }
        if (drag) {
          const dx = e.clientX - drag.sx, dy = e.clientY - drag.sy;
          if (Math.abs(dx) + Math.abs(dy) > 4) drag.moved = true;
          if (drag.part) { this.movePart(drag, gx, gy); return; }
          if (drag.pan && drag.moved) { this.autoFit = false; this.view.x = drag.vx + dx; this.view.y = drag.vy + dy; this.applyView(); return; }
        }
        if (this.mode === 'edit') this.hover(gx, gy);
      });
      const up = e => {
        ptrs.delete(e.pointerId);
        if (!drag) return;
        if (drag.pinch) { if (ptrs.size === 0) drag = null; return; }
        this.releaseMomentary();
        if (drag.part && drag.moved) this.commit();
        if (e.type === 'pointerup' && drag.pan && !drag.moved && !drag.navigation) this.tapEmpty(drag.gx, drag.gy);
        drag = null;
      };
      svg.addEventListener('pointerup', up);
      svg.addEventListener('pointercancel', up);
      svg.addEventListener('lostpointercapture', up);
      svg.addEventListener('dblclick', () => { if (this.mode === 'edit' && this.tool === 'wire') this.cancelTool(); });
      svg.addEventListener('pointerleave', () => { if (this.mode === 'edit') { this.ghost = null; this.hoverPt = null; this.drawOver(); } });
    }
    pinchDist(ptrs) { const [a, b] = [...ptrs.values()]; return Math.hypot(a.x - b.x, a.y - b.y) || 1; }

    releaseMomentary() {
      if (!this.held) return;
      const n = this.held; this.held = null;
      this.sim.press(n, false); this.act({ type: 'release', target: n });
    }
    act(a) { this.update(); this.o.onAction && this.o.onAction(a); }

    down(e, gx, gy, drag) {
      const m = this.mode;
      const p = this.partAt(gx, gy);
      if (m === 'run' || m === 'meter') {
        if (p && this.operate(p, e, m === 'meter' || e.shiftKey)) return;
        drag.pan = true; return;
      }
      if (m === 'mark') {
        // eleman ucuna çok yakın tıklamada tel öncelikli: kısa teller de seçilebilsin
        const target = this.wireAt(gx, gy, 0.22) || p || this.wireAt(gx, gy);
        if (target) { this.o.onMark && this.o.onMark(target.id); return; }
        drag.pan = true; return;
      }
      if (m === 'fault') {
        const target = p || this.wireAt(gx, gy);
        if (target) { this.cycleFault(target, !!p); return; }
        drag.pan = true; return;
      }
      if (m === 'edit') this.editDown(e, gx, gy, drag, p);
    }

    /* çalışma modunda elemanı kullan; true dönerse olay tüketildi */
    operate(p, e, latch) {
      const s = this.sim;
      if (p.t === 'btnNO' || p.t === 'btnNC') {
        if (latch) {
          const on = !this.latched.has(p.name);
          on ? this.latched.add(p.name) : this.latched.delete(p.name);
          s.press(p.name, on); this.act({ type: on ? 'press' : 'release', target: p.name });
        } else if (!this.latched.has(p.name)) {
          this.held = p.name; s.press(p.name, true); this.act({ type: 'press', target: p.name });
        }
        return true;
      }
      if (p.t === 'sw' || p.t === 'estop' || p.t === 'sw2' || p.t === 'sw4') { s.toggle(p.name); this.act({ type: 'toggle', target: p.name }); return true; }
      if (p.t === 'sel1' || p.t === 'sel2') { const to = s.cycleSel(p.name); this.act({ type: 'sel', target: p.name, pos: to }); return true; }
      if (p.t === 'ls' || p.t === 'lsnc') {
        if (s.door || s.tank) { root.UI && root.UI.toast(s.tank ? 'Bu şamandırayı su seviyesi kaldırır. Sahnedeki depoyu izleyin.' : 'Bu sınır anahtarına kapı basar. Sahnedeki kapıyı motorla hareket ettirin.'); return true; }
        const on = !s.lim[p.name]; s.setLimit(p.name, on); this.act({ type: on ? 'press' : 'release', target: p.name, limit: true }); return true;
      }
      if ((p.t === 'th' || p.t === 'thno') && this.mode === 'run') {
        const r = p.ref; const on = !s.trip[r];
        if (!on) { s.trip[r] = false; s.motor.heat = 0; s.motor.overload = false; } else s.trip[r] = true;
        s.solve(); this.act({ type: on ? 'trip' : 'reset', target: r }); return true;
      }
      if (p.t === 'fuse' && this.mode === 'run') { const on = !s.fuseOn(p.id); s.setFuse(p.id, on); this.act({ type: on ? 'fuseon' : 'fuseoff', target: p.name }); return true; }
      if (p.t === 'fuse' && s.blown[p.id]) { s.setFuse(p.id, true); this.act({ type: 'fuseon', target: p.name }); return true; }
      if ((p.t === 'L' || p.t === 'N') && s.supplyDead) { if (s.rcdTrip) { root.UI.toast('RCD’yi Motor sekmesinden veya panodan kurun.'); return true; } s.supplyDead = false; s.solve(); this.act({ type: 'supply' }); return true; }
      // faz / şebeke kaynağına tıklayınca o kaynak kesilir ya da yeniden gelir (faz kaybı, şebeke kesintisi)
      if (p.t === 'L' && this.mode === 'run') { const off = !s.srcOff[p.name]; s.srcOff[p.name] = off; s.solve(); this.act({ type: 'phase', target: p.name, on: !off }); return true; }
      return false;
    }

    tapEmpty(gx, gy) {
      if (this.mode === 'meter') {
        const pt = this.nodePointNear(gx, gy);
        if (!pt) return;
        this.probes[this.nextProbe] = pt;
        this.nextProbe = this.nextProbe === 'red' ? 'black' : 'red';
        this.drawOver(); this.o.onProbe && this.o.onProbe();
      } else if (this.mode === 'edit' && this.tool === 'select') { this.select(null); }
    }
    clearProbes() { this.probes = { red: null, black: null }; this.nextProbe = 'red'; this.drawOver(); }

    cycleFault(t, isPart) {
      const c = this.c; const cur = c.faults.find(f => f.id === t.id);
      const canClose = isPart && !PL.TYPES[t.t].load && !PL.TYPES[t.t].one;
      const order = canClose ? [null, 'open', 'closed'] : [null, 'open'];
      if (isPart && PL.TYPES[t.t].one) return;
      const next = order[(order.indexOf(cur ? cur.kind : null) + 1) % order.length];
      c.faults = c.faults.filter(f => f.id !== t.id);
      if (next) c.faults.push({ id: t.id, kind: next });
      this.sim.build(); this.update(); this.o.onEdit && this.o.onEdit();
    }

    /* ---------- düzenleme ---------- */
    setTool(t) { this.tool = t; this.wireStart = null; this.ghost = null; this.hoverPt = null; this.drawOver(); this.svg.dataset.tool = t.split(':')[0]; }
    cancelTool() { if (this.wireStart) { this.wireStart = null; this.drawOver(); return; } this.setTool('select'); this.o.onTool && this.o.onTool('select'); }
    snap(g) { return [Math.round(g[0]), Math.round(g[1])]; }
    hover(gx, gy) {
      const t = this.tool;
      if (t.startsWith('place:')) {
        const [, ty, kind] = t.split(':'); const [x, y] = this.snap([gx, gy]);
        this.ghost = { t: ty, x, y: PL.TYPES[ty].one ? y : y - (this.rot ? 0 : 1), r: this.rot, mode: 'on', kind };
        if (!PL.TYPES[ty].one && this.rot) this.ghost.x = x - 1;
        this.drawOver();
      } else if (t === 'wire') {
        this.hoverPt = this.snapWire(gx, gy);
        this.wireHover = this.hoverPt; this.drawOver();
      }
    }
    snapWire(gx, gy) {
      let nearest = null, distance = 0.65;
      for (const part of this.c.parts) for (const pt of PL.terminals(part)) {
        const d = Math.hypot(pt[0] - gx, pt[1] - gy);
        if (d < distance) { nearest = pt; distance = d; }
      }
      if (nearest) return nearest;
      const wire = this.wireAt(gx, gy, 0.55);
      if (wire) {
        const clamp = (value, a, b) => Math.max(Math.min(a, b), Math.min(Math.max(a, b), Math.round(value)));
        if (wire.x1 === wire.x2) return [wire.x1, clamp(gy, wire.y1, wire.y2)];
        if (wire.y1 === wire.y2) return [clamp(gx, wire.x1, wire.x2), wire.y1];
      }
      return this.snap([gx, gy]);
    }
    route(a, b) {
      if (a[0] === b[0] || a[1] === b[1]) return [[a[0], a[1], b[0], b[1]]];
      const hFirst = Math.abs(b[0] - a[0]) >= Math.abs(b[1] - a[1]);
      const m = hFirst ? [b[0], a[1]] : [a[0], b[1]];
      return [[a[0], a[1], m[0], m[1]], [m[0], m[1], b[0], b[1]]];
    }
    placePart(g) {
      const c = this.c;
      const ty = g.t;
      const np = { id: PL.nextId(c, 'p'), t: ty, x: g.x, y: g.y, r: PL.TYPES[ty].one ? 0 : g.r };
      Object.assign(np, this.defaults(ty));
      if (g.kind) {
        np.kind = g.kind;
        np.label = { prox: 'Endüktif', cap: 'Kapasitif', float: 'Flatör' }[g.kind] || np.label;
      }
      if (ty === 'fuse') this.sim.off[np.id] = true;
      if (['relay', 'solenoid', 'lamp', 'btnNO', 'btnNC', 'estop', 'sel1', 'sel2', 'ls', 'lsnc'].includes(ty)) np.newBody = true;
      c.parts.push(np);
      this.commit(np);
      this.select({ kind: 'part', id: np.id });
      return np;
    }
    editDown(e, gx, gy, drag, p) {
      const c = this.c; const t = this.tool;
      if (t.startsWith('place:')) {
        this.hover(gx, gy);
        this.placePart(this.ghost);
        return;
      }
      if (t === 'wire') {
        const pt = this.snapWire(gx, gy);
        if (!this.wireStart) { this.wireStart = pt; this.drawOver(); return; }
        if (pt[0] === this.wireStart[0] && pt[1] === this.wireStart[1]) { this.wireStart = null; this.drawOver(); return; }
        for (const s of this.route(this.wireStart, pt)) c.wires.push({ id: PL.nextId(c, 'w'), x1: s[0], y1: s[1], x2: s[2], y2: s[3] });
        this.wireStart = pt; this.commit(); return;
      }
      if (t === 'erase') {
        const w = p ? null : this.wireAt(gx, gy);
        if (p) c.parts = c.parts.filter(x => x !== p);
        else if (w) c.wires = c.wires.filter(x => x !== w);
        else { drag.pan = true; return; }
        this.commit(); return;
      }
      // seç
      if (p) {
        this.select({ kind: 'part', id: p.id });
        drag.part = p; drag.ox = p.x - gx; drag.oy = p.y - gy; drag.x0 = p.x; drag.y0 = p.y;
        return;
      }
      const w = this.wireAt(gx, gy);
      if (w) { this.select({ kind: 'wire', id: w.id }); return; }
      drag.pan = true;
    }
    movePart(drag, gx, gy) {
      const p = drag.part; const nx = Math.round(gx + drag.ox), ny = Math.round(gy + drag.oy);
      if (nx === p.x && ny === p.y) return;
      p.x = nx; p.y = ny;
      const el = this.partEl[p.id];
      el.setAttribute('transform', `translate(${p.x * G},${p.y * G})` + (p.r ? ' rotate(-90)' : ''));
    }
    defaults(t) {
      const c = this.c; const T = PL.TYPES[t];
      const names = new Set(c.parts.map(p => p.name).filter(Boolean));
      const next = pre => { let i = 1; while (names.has(pre + i)) i++; return pre + i; };
      if (t === 'L') return { name: 'L1' };
      if (t === 'N') return { name: 'N' };
      if (t === 'timer') return { name: next('KT'), preset: 3, mode: 'on' };
      if (t === 'lamp') return { name: next('H'), color: 'green' };
      if (t === 'fuse') return { name: next('F') };
      if (t === 'btnNO') return { name: next('S'), label: 'Start' };
      if (t === 'btnNC') return { name: next('S'), label: 'Stop' };
      if (t === 'sw' || t === 'sw2' || t === 'sw4') return { name: next('S') };
      if (t === 'socket') return { name: next('X') };
      if (t === 'ls' || t === 'lsnc') return { name: next('B'), label: 'Sınır' };
      if (t === 'estop') return { name: next('S'), label: 'Acil stop' };
      if (t === 'sel1' || t === 'sel2') { const o = c.parts.find(q => q.t === 'sel1' || q.t === 'sel2'); return { name: o ? o.name : next('S'), label: o ? o.label : 'El/0/Oto' }; }
      if (t === 'coil' || t === 'relay') return { name: next('K') };
      if (t === 'solenoid') return { name: next('Y') };
      if (T.ref) {
        const want = t === 'th' || t === 'thno' ? null : (t === 'tno' || t === 'tnc') ? 'timer' : 'coil';
        const src = want && c.parts.find(p => p.t === want || (want === 'coil' && p.t === 'relay'));
        return { ref: src ? src.name : (want === 'timer' ? 'KT1' : want ? 'K1' : 'F2') };
      }
      return {};
    }
    select(s) { this.sel = s; this.cache = {}; this.update(); this.o.onSelect && this.o.onSelect(s); }
    rotateSel() {
      if (this.mode !== 'edit') return;
      if (!this.sel || this.sel.kind !== 'part') { this.rot = this.rot ? 0 : 1; this.drawOver(); return; }
      const p = this.c.parts.find(x => x.id === this.sel.id); if (!p || PL.TYPES[p.t].one) return;
      p.r = p.r ? 0 : 1; this.commit(p);
    }
    deleteSel() {
      if (!this.sel) return;
      const id = this.sel.id;
      this.c.parts = this.c.parts.filter(x => x.id !== id);
      this.c.wires = this.c.wires.filter(x => x.id !== id);
      this.sel = null; this.commit(); this.o.onSelect && this.o.onSelect(null);
    }
    /* eleman bir telin üzerine bırakıldıysa iki ucu arasındaki tel parçasını sil */
    spliceInto(p) {
      if (!p || PL.TYPES[p.t].one) return;
      const [a, b] = PL.terminals(p);
      this.c.wires = this.c.wires.filter(w => !((w.x1 === a[0] && w.y1 === a[1] && w.x2 === b[0] && w.y2 === b[1]) || (w.x1 === b[0] && w.y1 === b[1] && w.x2 === a[0] && w.y2 === a[1])));
    }
    commit(p) {
      PL.normalize(this.c);
      if (p) { this.spliceInto(p); PL.normalize(this.c); }
      this.sim.build(); this.render();
      this.o.onEdit && this.o.onEdit(true);
    }
  }

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }

  PL.Board = Board; PL.SYM = SYM; PL.G = G; PL.LAMP = LAMP;
})(window);
