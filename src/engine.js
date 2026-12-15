/* PanoLab — kumanda devresi simülasyon motoru
   Devre modeli:
     parts: {id,t,x,y,r,name,ref,preset,mode,color,label}
       r=0 dikey (a üstte, b altta), r=1 yatay (a solda, b sağda). Eleman boyu 2 birim.
     wires: {id,x1,y1,x2,y2}
     faults: [{id, kind:'open'|'closed'}]
     power: {type:'direct'|'reversing'|'stardelta', main, rev, star, delta, thermal}
     scene: {type:'door', up, down, travel, start}  — motorla hareket eden yük ve sınır anahtarları
            {type:'tank', style:'water'|'air'|'heat', low, high, lowAt, highAt, hys, fill, drain, start, coil} — pompa/kompresör/ısıtıcı ve algılayıcılar
*/
(function (root) {
  'use strict';
  const VS = 230;

  const TYPES = {
    L:     { one: true, label: 'Faz (L)' },
    N:     { one: true, label: 'Nötr (N)' },
    fuse:  { label: 'Sigorta', prefix: 'F' },
    btnNO: { label: 'Buton (NO)', prefix: 'S' },
    btnNC: { label: 'Buton (NC)', prefix: 'S' },
    sw:    { label: 'Anahtar', prefix: 'S' },
    sw2:   { label: 'Komütatör (iki yönlü anahtar)', prefix: 'S', multi: true },
    sw4:   { label: 'Vavien (ara) anahtar', prefix: 'S', multi: true },
    estop: { label: 'Acil stop (NC, kilitli)', prefix: 'S' },
    sel1:  { label: 'Seçici 1. konum (NO)', prefix: 'S' },
    sel2:  { label: 'Seçici 2. konum (NO)', prefix: 'S' },
    ls:    { label: 'Sınır / algılayıcı (NO)', prefix: 'B' },
    lsnc:  { label: 'Sınır / algılayıcı (NC)', prefix: 'B' },
    no:    { label: 'Kontak NO', ref: true },
    nc:    { label: 'Kontak NC', ref: true },
    tno:   { label: 'Zaman kontağı NO', ref: true },
    tnc:   { label: 'Zaman kontağı NC', ref: true },
    th:    { label: 'Termik NC (95-96)', ref: true },
    thno:  { label: 'Termik NO (97-98)', ref: true },
    coil:  { label: 'Kontaktör bobini', prefix: 'K', load: true },
    relay: { label: 'Ara röle bobini', prefix: 'K', load: true },
    solenoid: { label: 'Selenoid valf bobini', prefix: 'Y', load: true },
    timer: { label: 'Zaman rölesi', prefix: 'KT', load: true },
    lamp:  { label: 'Sinyal lambası', prefix: 'H', load: true },
    horn:  { label: 'Zil / korna', prefix: 'H', load: true },
    socket: { label: 'Priz (topraklı)', prefix: 'X', load: true }
  };

  const key = (x, y) => x + ',' + y;

  /* çok uçlu anahtarlar: yerel (yatay, dikey) ofsetler. Komütatör: ortak uç + iki yön; vavien: iki giriş + iki çıkış */
  const MULTI = { sw2: [[1, 0], [0, 2], [2, 2]], sw4: [[0, 0], [2, 0], [0, 2], [2, 2]] };
  function terminals(p) {
    if (TYPES[p.t] && TYPES[p.t].one) return [[p.x, p.y]];
    if (MULTI[p.t]) return MULTI[p.t].map(([lx, ly0]) => { const ly = p.fl ? 2 - ly0 : ly0; return p.r ? [p.x + ly, p.y - lx] : [p.x + lx, p.y + ly]; });
    return p.r ? [[p.x, p.y], [p.x + 2, p.y]] : [[p.x, p.y], [p.x, p.y + 2]];
  }

  function nextId(c, pre) {
    c.seq = (c.seq || 0) + 1;
    return pre + c.seq;
  }

  function onSegInterior(px, py, w) {
    const { x1, y1, x2, y2 } = w;
    if ((px === x1 && py === y1) || (px === x2 && py === y2)) return false;
    const cross = (x2 - x1) * (py - y1) - (y2 - y1) * (px - x1);
    if (cross !== 0) return false;
    const dot = (px - x1) * (x2 - x1) + (py - y1) * (y2 - y1);
    const len2 = (x2 - x1) ** 2 + (y2 - y1) ** 2;
    return dot > 0 && dot < len2;
  }

  /* Tellerin ortasına denk gelen uç noktalarda teli böler, sıfır boylu ve
     tekrarlanan telleri siler. Böylece bağlantılar yalnızca uç noktalarda olur. */
  function normalize(c) {
    c.parts = c.parts || [];
    c.wires = c.wires || [];
    c.faults = c.faults || [];
    const pts = new Map();
    const add = (x, y) => pts.set(key(x, y), [x, y]);
    for (const p of c.parts) for (const [x, y] of terminals(p)) add(x, y);
    for (const w of c.wires) { add(w.x1, w.y1); add(w.x2, w.y2); }
    const out = [];
    for (const w of c.wires) {
      if (w.x1 === w.x2 && w.y1 === w.y2) continue;
      const inside = [];
      for (const [x, y] of pts.values()) if (onSegInterior(x, y, w)) inside.push([x, y]);
      if (!inside.length) { out.push(w); continue; }
      inside.sort((a, b) => ((a[0] - w.x1) ** 2 + (a[1] - w.y1) ** 2) - ((b[0] - w.x1) ** 2 + (b[1] - w.y1) ** 2));
      let px = w.x1, py = w.y1, first = true;
      const chain = [...inside, [w.x2, w.y2]];
      for (const [x, y] of chain) {
        out.push({ id: first ? w.id : nextId(c, 'w'), x1: px, y1: py, x2: x, y2: y });
        first = false; px = x; py = y;
      }
    }
    const seen = new Set(); const res = [];
    for (const w of out) {
      const a = key(w.x1, w.y1), b = key(w.x2, w.y2);
      const k = a < b ? a + '|' + b : b + '|' + a;
      if (seen.has(k)) continue;
      seen.add(k); res.push(w);
    }
    c.wires = res;
    const ids = new Set([...c.parts.map(p => p.id), ...c.wires.map(w => w.id)]);
    c.faults = c.faults.filter(f => ids.has(f.id));
    return c;
  }

  class UF {
    constructor(n) { this.p = Array.from({ length: n }, (_, i) => i); }
    find(a) { while (this.p[a] !== a) { this.p[a] = this.p[this.p[a]]; a = this.p[a]; } return a; }
    union(a, b) { a = this.find(a); b = this.find(b); if (a !== b) this.p[b] = a; }
  }

  function gauss(A, b) {
    const n = b.length;
    for (let i = 0; i < n; i++) {
      let m = i;
      for (let r = i + 1; r < n; r++) if (Math.abs(A[r][i]) > Math.abs(A[m][i])) m = r;
      if (Math.abs(A[m][i]) < 1e-12) continue;
      [A[i], A[m]] = [A[m], A[i]]; [b[i], b[m]] = [b[m], b[i]];
      for (let r = 0; r < n; r++) {
        if (r === i) continue;
        const f = A[r][i] / A[i][i];
        if (!f) continue;
        for (let k = i; k < n; k++) A[r][k] -= f * A[i][k];
        b[r] -= f * b[i];
      }
    }
    return b.map((v, i) => (Math.abs(A[i][i]) < 1e-12 ? 0 : v / A[i][i]));
  }

  /* iki sağ taraflı Gauss (gerçek ve sanal kısım): faz farkları için karmaşık gerilimler */
  function gauss2(A, b, b2) {
    const n = b.length;
    for (let i = 0; i < n; i++) {
      let m = i;
      for (let r = i + 1; r < n; r++) if (Math.abs(A[r][i]) > Math.abs(A[m][i])) m = r;
      if (Math.abs(A[m][i]) < 1e-12) continue;
      [A[i], A[m]] = [A[m], A[i]]; [b[i], b[m]] = [b[m], b[i]]; [b2[i], b2[m]] = [b2[m], b2[i]];
      for (let r = 0; r < n; r++) {
        if (r === i) continue;
        const f = A[r][i] / A[i][i];
        if (!f) continue;
        for (let k = i; k < n; k++) A[r][k] -= f * A[i][k];
        b[r] -= f * b[i]; b2[r] -= f * b2[i];
      }
    }
    const d = i => (Math.abs(A[i][i]) < 1e-12 ? 0 : 1 / A[i][i]);
    return [b.map((v, i) => v * d(i)), b2.map((v, i) => v * d(i))];
  }

  class Sim {
    constructor(c, fusesOff = false) {
      this.c = c;
      this.reset(fusesOff);
      this.build();
    }
    reset(fusesOff = false) {
      this.pressed = {}; this.sw = {}; this.coil = {}; this.valve = {}; this.tm = {};
      this.trip = {}; this.blown = {}; this.off = {}; this.supplyDead = false;
      this.sel = {}; this.lim = {}; this.door = null; this.tank = null;
      this.srcOff = {}; this.gen = {}; this.burnt = {}; this.rcdTrip = false; this.leak = false;
      Object.assign(this.sw, this.c.initSw || {});      // başlangıçta konumu farklı olan anahtarlar (ör. komütatör)
      const sc = this.c.scene;
      if (sc && sc.type === 'door') { this.door = { pos: sc.start || 0, v: 0, jam: false }; this.limits(); }
      if (sc && sc.type === 'tank') { this.tank = { level: sc.start != null ? sc.start : 0.5, level2: sc.start2 != null ? sc.start2 : 0.1, q: 0, tap: sc.style !== 'heat', over: false }; this.limits(); }
      this.events = [];
      this.motor = new Motor();
      if (fusesOff) {
        for (const p of this.c.parts) if (p.t === 'fuse') this.off[p.id] = true;
        this.motor.off = !!this.c.power?.type;
      }
    }
    build() {
      const c = this.c;
      this.idx = new Map();
      const id = k => { if (!this.idx.has(k)) this.idx.set(k, this.idx.size); return this.idx.get(k); };
      this.pt = {};
      const keep = (states, types) => {
        const names = new Set(this.c.parts.filter(p => types.includes(p.t)).map(p => p.name));
        for (const name of Object.keys(states)) if (!names.has(name)) delete states[name];
      };
      keep(this.coil, ['coil', 'relay']);
      keep(this.valve, ['solenoid']);
      keep(this.tm, ['timer']);
      for (const p of c.parts) this.pt[p.id] = terminals(p).map(([x, y]) => id(key(x, y)));
      this.wt = {};
      for (const w of c.wires) this.wt[w.id] = [id(key(w.x1, w.y1)), id(key(w.x2, w.y2))];
      this.n = this.idx.size;
      this.faultMap = {};
      for (const f of c.faults || []) this.faultMap[f.id] = f.kind;
      this.solve();
    }
    nodeAt(x, y) { const k = key(x, y); return this.idx.has(k) ? this.idx.get(k) : -1; }

    /* sigortayı elle indir / kaldır (otomatik sigorta kolu). Atmış sigorta kaldırılınca yenilenir. */
    setFuse(id, on) { if (on) { this.blown[id] = false; this.off[id] = false; if (!this.rcdTrip) this.supplyDead = false; } else this.off[id] = true; this.solve(); }
    fuseOn(id) { return !this.blown[id] && !this.off[id]; }
    /* güç devresi sigortası -F1 (üç kutuplu) */
    setMain(on) { if (on) { this.motor.reset(); this.motor.off = false; } else this.motor.off = true; if (this.mpcb) this.solve(); }

    powerFeed() {
      return [1, 2, 3].map(i => !this.srcOff['L' + i] && !this.rcdTrip);
    }

    /* bir elemanın kontak olarak iletip iletmediği */
    conducts(p) {
      const f = this.faultMap[p.id];
      if (f === 'open') return false;
      if (f === 'closed') return true;
      switch (p.t) {
        case 'fuse': return !this.blown[p.id] && !this.off[p.id];
        case 'btnNO': return !!this.pressed[p.name];
        case 'btnNC': return !this.pressed[p.name];
        case 'sw': return !!this.sw[p.name];
        case 'estop': return !this.sw[p.name];
        case 'sel1': return this.sel[p.name] === 1;
        case 'sel2': return this.sel[p.name] === 2;
        case 'ls': return !!this.lim[p.name];
        case 'lsnc': return !this.lim[p.name];
        case 'no': return !!this.coil[p.ref];
        case 'nc': return !this.coil[p.ref];
        case 'tno': return !!(this.tm[p.ref] && this.tm[p.ref].out);
        case 'tnc': return !(this.tm[p.ref] && this.tm[p.ref].out);
        case 'th': return !this.trip[p.ref] && !(this.mpcb && p.ref === this.c.power.thermal && this.motor.off);
        case 'thno': return !!this.trip[p.ref] || !!(this.mpcb && p.ref === this.c.power.thermal && this.motor.off);
      }
      return false;
    }
    isLoad(p) { return TYPES[p.t] && TYPES[p.t].load; }
    wireOk(w) { return this.faultMap[w.id] !== 'open'; }

    graph(includeLoads) {
      const uf = new UF(this.n);
      for (const w of this.c.wires) if (this.wireOk(w)) uf.union(...this.wt[w.id]);
      for (const p of this.c.parts) {
        const t = this.pt[p.id];
        if (MULTI[p.t]) { for (const [i, j] of this.joins(p)) uf.union(t[i], t[j]); continue; }
        if (t.length === 2 && !this.isLoad(p) && this.conducts(p)) uf.union(t[0], t[1]);
      }
      return uf;
    }
    /* çok uçlu anahtarın o an birleştirdiği uç çiftleri */
    joins(p) {
      const f = this.faultMap[p.id]; if (f === 'open') return [];
      const pos = !!this.sw[p.name];
      if (p.t === 'sw2') return pos ? [[0, 2]] : [[0, 1]];
      if (p.t === 'sw4') return pos ? [[0, 3], [1, 2]] : [[0, 2], [1, 3]];
      return [];
    }
    /* kaynak parçası devrede mi: elle kesilmemiş ve (jeneratörse) start komutuyla çalışıyor olmalı */
    srcActive(p) {
      if (this.srcOff[p.name]) return false;
      if (p.follow) { const g = this.gen[p.id]; return !!(g && g.on); }
      return true;
    }
    /* L1/L2/L3 (ve jeneratör G) faz grupları ile N */
    supplies() {
      const L = [], L2 = [], L3 = [], G = [], A = [], N = [];
      for (const p of this.c.parts) {
        if (p.t === 'N') { N.push(this.pt[p.id][0]); continue; }
        if (p.t !== 'L' || !this.srcActive(p)) continue;
        const nm = String(p.name || '');
        (/^L2/i.test(nm) ? L2 : /^L3/i.test(nm) ? L3 : /^G/i.test(nm) ? G : /^A/i.test(nm) ? A : L).push(this.pt[p.id][0]);
      }
      return { L, L2, L3, G, A, N, all: [...L, ...L2, ...L3, ...G, ...A, ...N] };
    }
    /* faz koruma rölesi için: devredeki L1/L2/L3 kaynaklarının hepsi sağlam mı */
    phaseOK() {
      for (const p of this.c.parts) if (p.t === 'L' && /^L[123]/i.test(String(p.name || '')) && this.srcOff[p.name]) return false;
      return true;
    }
    ratedV(p) { return +p.volt || VS; }

    /* L'den N'ye yük içermeyen yolu bulur, üzerindeki ilk sigortayı attırır */
    handleShort(L, N) {
      const adj = Array.from({ length: this.n }, () => []);
      for (const w of this.c.wires) if (this.wireOk(w)) { const [a, b] = this.wt[w.id]; adj[a].push([b, null]); adj[b].push([a, null]); }
      for (const p of this.c.parts) {
        const t = this.pt[p.id];
        if (MULTI[p.t]) { for (const [i, j] of this.joins(p)) { adj[t[i]].push([t[j], p]); adj[t[j]].push([t[i], p]); } continue; }
        if (t.length === 2 && !this.isLoad(p) && this.conducts(p)) { adj[t[0]].push([t[1], p]); adj[t[1]].push([t[0], p]); }
      }
      const prev = new Map(); const q = [...L]; L.forEach(s => prev.set(s, null));
      const Nset = new Set(N); let end = -1;
      while (q.length) {
        const u = q.shift();
        if (Nset.has(u)) { end = u; break; }
        for (const [v, p] of adj[u]) if (!prev.has(v)) { prev.set(v, [u, p]); q.push(v); }
      }
      const fuses = [];
      let cur = end;
      while (cur >= 0 && prev.get(cur)) { const [u, p] = prev.get(cur); if (p && p.t === 'fuse') fuses.unshift(p); cur = u; }
      if (fuses.length) {
        this.blown[fuses[0].id] = true;
        this.events.push({ kind: 'fuse', text: (fuses[0].name || 'Sigorta') + ' attı: kısa devre var!' });
        return true;
      }
      this.supplyDead = true;
      this.events.push({ kind: 'short', text: 'Kısa devre! Devrede sigorta olmadığı için besleme kesildi.' });
      return false;
    }

    solve() {
      const S = this.supplies();
      let res = null;
      for (let iter = 0; iter < 40; iter++) {
        const uf = this.graph();
        const groups = [['L', S.L], ['G', S.G], ['A', S.A], ['L2', S.L2], ['L3', S.L3], ['N', S.N]].filter(g => g[1].length);
        const live = groups.some(g => g[0] !== 'N') && !this.supplyDead;
        if (live) {
          for (const [, arr] of groups) for (let i = 1; i < arr.length; i++) uf.union(arr[0], arr[i]);
          // iki farklı kaynak grubu aynı düğüme düşerse kısa devre (L ile G aynı fazdır, paralellik sayılmaz)
          let shorted = false;
          for (let a = 0; a < groups.length && !shorted; a++) for (let b = a + 1; b < groups.length && !shorted; b++) {
            const ka = groups[a][0], kb = groups[b][0];
            if ('LGA'.includes(ka) && 'LGA'.includes(kb)) continue;      // L, G ve A aynı fazdır: paralellik kısa devre sayılmaz
            if (uf.find(groups[a][1][0]) === uf.find(groups[b][1][0])) { if (this.handleShort(groups[a][1], groups[b][1])) shorted = true; }
          }
          if (shorted) continue;
        }
        res = this.voltages(uf, S);
        let changed = false;
        for (const p of this.c.parts) {
          if (!['coil', 'relay', 'timer', 'solenoid'].includes(p.t)) continue;
          let dv = res.loadV[p.id] || 0;
          const rv = this.ratedV(p);
          if (dv > 1.35 * rv && !this.burnt[p.id]) { this.burnt[p.id] = true; dv = 0; changed = true; this.events.push({ kind: 'burn', text: (p.name || 'Bobin') + ' yandı: ' + rv + ' V’luk bobine ' + Math.round(dv || res.loadV[p.id]) + ' V verildi!' }); }
          if (this.burnt[p.id]) dv = 0;
          const states = p.t === 'solenoid' ? this.valve : this.coil;
          const was = p.t !== 'timer' ? !!states[p.name] : !!(this.tm[p.name] && this.tm[p.name].en);
          let on = dv >= 0.75 * rv || (was && dv >= 0.5 * rv);
          if (p.fkr && !this.phaseOK()) on = false;
          if (p.t !== 'timer') { if (on !== was) { states[p.name] = on; changed = true; } }
          else {
            const t = this.tm[p.name] || (this.tm[p.name] = { en: false, el: 0, out: false });
            if (on !== t.en) {
              t.en = on; changed = true;
              if (p.mode === 'off') { if (on) { t.out = true; t.el = 0; } }
              else if (!on) { t.out = false; t.el = 0; }
            }
          }
        }
        if (!changed) break;
      }
      this.res = res;
      this.computeFlow();
      return res;
    }

    voltages(uf, S) {
      const v = new Map();
      const loadV = {};
      const live = !this.supplyDead;
      const fixed = new Map();
      const R3 = Math.sqrt(3) / 2;
      if (S.N.length) fixed.set(uf.find(S.N[0]), [0, 0]);
      if (live) {
        if (S.L.length) fixed.set(uf.find(S.L[0]), [VS, 0]);
        if (S.G.length) fixed.set(uf.find(S.G[0]), [VS, 0]);
        if (S.A.length) fixed.set(uf.find(S.A[0]), [VS, 0]);
        if (S.L2.length) fixed.set(uf.find(S.L2[0]), [-VS / 2, -VS * R3]);
        if (S.L3.length) fixed.set(uf.find(S.L3[0]), [-VS / 2, VS * R3]);
      }
      const edges = [];
      for (const p of this.c.parts) {
        if (!this.isLoad(p) || this.faultMap[p.id] === 'open' || this.burnt[p.id]) continue;
        const [a, b] = this.pt[p.id].map(i => uf.find(i));
        if (a !== b) edges.push([a, b, 1]);
      }
      const adj = new Map();
      for (const [a, b, g] of edges) {
        if (!adj.has(a)) adj.set(a, []); if (!adj.has(b)) adj.set(b, []);
        adj.get(a).push([b, g]); adj.get(b).push([a, g]);
      }
      const rel = new Set(fixed.keys()); const q = [...fixed.keys()];
      while (q.length) { const u = q.shift(); for (const [w] of adj.get(u) || []) if (!rel.has(w)) { rel.add(w); q.push(w); } }
      const unk = [...rel].filter(r => !fixed.has(r));
      const ix = new Map(unk.map((r, i) => [r, i]));
      const A = unk.map(() => unk.map(() => 0)); const br = unk.map(() => 0), bi = unk.map(() => 0);
      for (const [a, b, g] of edges) {
        for (const [p, q2] of [[a, b], [b, a]]) {
          if (!ix.has(p)) continue;
          const i = ix.get(p);
          A[i][i] += g;
          if (ix.has(q2)) A[i][ix.get(q2)] -= g;
          else if (fixed.has(q2)) { br[i] += g * fixed.get(q2)[0]; bi[i] += g * fixed.get(q2)[1]; }
        }
      }
      const [sr, si] = unk.length ? gauss2(A, br, bi) : [[], []];
      for (const [r, val] of fixed) v.set(r, val);
      unk.forEach((r, i) => v.set(r, [sr[i], si[i]]));
      for (const p of this.c.parts) {
        if (!this.isLoad(p)) continue;
        if (this.faultMap[p.id] === 'open' || this.burnt[p.id]) { loadV[p.id] = 0; continue; }
        const [a, b] = this.pt[p.id].map(i => uf.find(i));
        const va = v.get(a), vb = v.get(b);
        loadV[p.id] = va == null || vb == null ? 0 : Math.hypot(va[0] - vb[0], va[1] - vb[1]);
      }
      return { uf, v, loadV };
    }

    potential(nodeIdx) {
      if (nodeIdx < 0 || !this.res) return null;
      const r = this.res.uf.find(nodeIdx);
      if (!this.res.v.has(r)) return null;
      const z = this.res.v.get(r); return Math.hypot(z[0], z[1]);
    }
    /* iki düğüm arasındaki gerilim: faz farkları dikkate alınır (L1-L2 = 400 V) */
    measure(a, b) {
      if (a < 0 || b < 0 || !this.res) return 0;
      const za = this.res.v.get(this.res.uf.find(a)), zb = this.res.v.get(this.res.uf.find(b));
      if (!za || !zb) return 0;
      return Math.hypot(za[0] - zb[0], za[1] - zb[1]);
    }

    computeFlow() {
      const flowParts = new Set(), flowWires = new Set();
      const edges = [];
      for (const w of this.c.wires) if (this.wireOk(w)) edges.push({ a: this.wt[w.id][0], b: this.wt[w.id][1], w: w.id });
      let anyLoad = false;
      for (const p of this.c.parts) {
        const t = this.pt[p.id];
        if (MULTI[p.t]) { for (const [i, j] of this.joins(p)) edges.push({ a: t[i], b: t[j], p: p.id }); continue; }
        if (t.length !== 2) continue;
        if (this.isLoad(p)) { if ((this.res.loadV[p.id] || 0) > 20) { edges.push({ a: t[0], b: t[1], p: p.id, load: true }); anyLoad = true; } }
        else if (this.conducts(p)) edges.push({ a: t[0], b: t[1], p: p.id });
      }
      this.flowParts = flowParts; this.flowWires = flowWires;
      if (!anyLoad) return;
      const src = new Set(this.supplies().all);
      const deg = new Array(this.n).fill(0); const inc = Array.from({ length: this.n }, () => []);
      edges.forEach((e, i) => { if (e.a === e.b) return; deg[e.a]++; deg[e.b]++; inc[e.a].push(i); inc[e.b].push(i); });
      const alive = edges.map(e => e.a !== e.b);
      const q = []; for (let i = 0; i < this.n; i++) if (deg[i] <= 1 && !src.has(i)) q.push(i);
      while (q.length) {
        const u = q.pop();
        for (const ei of inc[u]) {
          if (!alive[ei]) continue; alive[ei] = false;
          const e = edges[ei]; const o = e.a === u ? e.b : e.a;
          deg[u]--; deg[o]--;
          if (deg[o] === 1 && !src.has(o)) q.push(o);
        }
      }
      const uf = new UF(this.n);
      edges.forEach((e, i) => { if (alive[i]) uf.union(e.a, e.b); });
      const hasLoad = new Set();
      edges.forEach((e, i) => { if (alive[i] && e.load) hasLoad.add(uf.find(e.a)); });
      edges.forEach((e, i) => {
        if (!alive[i] || !hasLoad.has(uf.find(e.a))) return;
        if (e.w) flowWires.add(e.w); else flowParts.add(e.p);
      });
    }

    tick(dt) {
      let changed = false;
      for (const p of this.c.parts) {
        if (p.t !== 'timer') continue;
        const t = this.tm[p.name]; if (!t) continue;
        const pre = +p.preset || 3;
        if (p.mode === 'off') {
          if (!t.en && t.out) { t.el += dt; if (t.el >= pre) { t.out = false; t.el = 0; changed = true; } }
        } else if (t.en && !t.out) { t.el += dt; if (t.el >= pre) { t.out = true; changed = true; } }
      }
      if (this.c.power && this.c.power.type) {
        const tr = this.motor.update(dt, this.c.power, this.powerFeed().every(Boolean) ? this.coil : {}, this.trip, this.mpcb);
        if (tr) { const tn = typeof tr === 'string' ? tr : this.c.power.thermal; this.trip[tn] = true; this.events.push({ kind: 'thermal', text: (this.mpcb ? 'Motor koruma şalteri açtı' : (tn || 'Termik') + ' termik rölesi attı') + ': motor aşırı akım çekti.' }); changed = true; }
        // motor koruma şalteri kısa devrede manyetik açar; yardımcı kontakları da konum değiştirir
        if (this.mpcb && this.motor.blown && this.c.power.thermal && !this.trip[this.c.power.thermal]) { this.trip[this.c.power.thermal] = true; changed = true; }
      }
      // RCD: kaçak akım varken besleme kesilir (kurulunca kaçak sürüyorsa yeniden atar)
      if (this.c.power && this.c.power.rcd && this.leak && !this.rcdTrip && !this.supplyDead) { this.rcdTrip = true; this.supplyDead = true; changed = true; this.events.push({ kind: 'rcd', text: 'RCD attı: kaçak akım algılandı, besleme kesildi.' }); }
      // jeneratör kaynakları: start komutu (follow bobini) süre boyunca enerjiliyse devreye girer
      for (const p of this.c.parts) {
        if (p.t !== 'L' || !p.follow) continue;
        const g = this.gen[p.id] || (this.gen[p.id] = { t: 0, on: false });
        if (this.coil[p.follow]) g.t += dt; else g.t = 0;
        const on = this.coil[p.follow] && g.t >= (+p.delay || 3);
        if (on !== g.on) { g.on = on; changed = true; }
      }
      if (this.doorTick(dt)) changed = true;
      if (this.tankTick(dt)) changed = true;
      if (changed) this.solve();
      return changed;
    }

    /* sahne: kapının konumu sınır anahtarlarını basar */
    limits() {
      const sc = this.c.scene;
      if (this.tank) {
        // şamandıra: seviye eşiği geçince kalkar (küçük histerezis ile)
        const L = this.tank.level, hy = sc.hys != null ? sc.hys : 0.02, f = (n, at) => { if (!n) return false; const was = !!this.lim[n]; const on = was ? L > at - hy : L >= at; this.lim[n] = on; return was !== on; };
        const a = f(sc.low, sc.lowAt != null ? sc.lowAt : 0.25), b = f(sc.high, sc.highAt != null ? sc.highAt : 0.85);
        let c2 = false;
        if (sc.two) {      // ikinci depo (B) için ayrı eşikler
          const L2 = this.tank.level2, f2 = (n, at) => { if (!n) return false; const was = !!this.lim[n]; const on = was ? L2 > at - hy : L2 >= at; this.lim[n] = on; return was !== on; };
          c2 = f2(sc.low2, sc.lowAt2 != null ? sc.lowAt2 : 0.25) | f2(sc.high2, sc.highAt2 != null ? sc.highAt2 : 0.85);
        }
        return a || b || !!c2;
      }
      const d = this.door; if (!d) return false;
      const up = d.pos >= 0.995, dn = d.pos <= 0.005;
      const ch = !!this.lim[sc.up] !== up || !!this.lim[sc.down] !== dn;
      if (sc.up) this.lim[sc.up] = up; if (sc.down) this.lim[sc.down] = dn;
      return ch;
    }
    doorTick(dt) {
      const sc = this.c.scene, d = this.door, pw = this.c.power, m = this.motor;
      if (!d || !pw || !pw.type) return false;
      const live = !m.blown && !m.off && !(pw.thermal && this.trip[pw.thermal]);
      const drv = live ? (this.coil[pw.main] ? 1 : pw.rev && this.coil[pw.rev] ? -1 : 0) : 0;
      // dişli redüktör kendini tutar: motor sürmüyorsa kapı yerinde kalır
      d.v = drv ? m.speed / (sc.travel || 6) : 0;
      d.pos = Math.max(0, Math.min(1, d.pos + d.v * dt));
      const jam = (drv > 0 && d.pos >= 1) || (drv < 0 && d.pos <= 0);
      if (jam && !d.jam) { m.overload = true; this.events.push({ kind: 'door', text: 'Kapı ' + (drv > 0 ? 'tavana' : 'yere') + ' dayandı: motor zorlanıyor, akım yükseldi.' }); }
      if (!jam && d.jam) m.overload = false;
      d.jam = jam;
      return this.limits();
    }
    /* depo / hava tankı / fırın: pompa, kompresör (motor) ya da ısıtıcı (bobin) seviyeyi yükseltir; tüketim ya da ısı kaybı düşürür */
    tankTick(dt) {
      const sc = this.c.scene, t = this.tank, pw = this.c.power, m = this.motor;
      if (!t) return false;
      let live;
      if (sc.coil) live = [].concat(sc.coil).some(n => !!this.coil[n]);
      else live = !!(pw && pw.type && !m.blown && !m.off && !(pw.thermal && this.trip[pw.thermal]) && this.coil[pw.main]);
      t.q = live ? (sc.coil ? 1 : Math.max(0, m.speed)) * (sc.fill || 0.08) : 0;
      const heat = sc.style === 'heat';
      const out = heat ? (sc.drain || 0.012) * (0.4 + t.level) : (t.tap ? (sc.drain || 0.03) : 0);
      let over;
      if (sc.two) {                                   // iki depo: pompa A'dan B'ye aktarır, B'den tüketim, A'ya yavaş dolum
        const flow = Math.min(t.q, t.level > 0 ? 1 : 0, 1 - t.level2 > 0 ? 1 : 0.0001);
        t.level = Math.max(0, Math.min(1, t.level - (t.level > 0.01 ? flow : 0) * (sc.aScale || 0.3) * dt + (sc.inflow || 0.02) * dt));
        t.level2 = Math.max(0, Math.min(1, t.level2 + (t.level > 0.01 ? flow : 0) * dt - out * dt));
        over = t.level2 >= 1 && t.q > 0;
      } else if (sc.pumpOut) {                        // boşaltma pompası: seviye düşer, sürekli giriş akışı var
        t.level = Math.max(0, Math.min(1, t.level + ((sc.inflow || 0.03) - t.q) * dt));
        over = t.level >= 1;
      } else {
        t.level = Math.max(0, Math.min(1, t.level + (t.q - out) * dt));
        over = t.level >= 1 && t.q > out;
      }
      const txt = sc.style === 'air' ? 'Basınç tehlikeli seviyeye çıktı! Kompresör durmadı.' : heat ? 'Sıcaklık sınırı aştı! Isıtıcı kapanmadı.' : 'Depo taşıyor! Pompa durmadı.';
      if (over && !t.over) this.events.push({ kind: 'tank', text: txt });
      t.over = over;
      return this.limits();
    }
    /* kaçak akım koruma rölesi (RCD): kaçak olunca besleme kesilir; test düğmesi yapay kaçak üretir */
    setLeak(on) { this.leak = !!on; this.solve(); }
    rcdTest() { if (this.c.power && this.c.power.rcd && !this.rcdTrip) { this.rcdTrip = true; this.supplyDead = true; this.events.push({ kind: 'rcd', text: 'RCD test düğmesiyle attı: koruma çalışıyor.' }); this.solve(); } }
    rcdReset() { this.rcdTrip = false; this.supplyDead = false; this.solve(); }
    setTap(on) { if (this.tank) this.tank.tap = on; }
    setLimit(name, on) { this.lim[name] = on; this.solve(); }

    press(name, on) { this.pressed[name] = on; this.solve(); }
    toggle(name) { this.sw[name] = !this.sw[name]; this.solve(); }
    /* üç konumlu seçici: 0 → 1 → 2 → 0 */
    cycleSel(name, to) { this.sel[name] = to != null ? to : ((this.sel[name] || 0) + 1) % 3; this.solve(); return this.sel[name]; }
    timerProgress(name, preset) {
      const t = this.tm[name]; if (!t) return 0;
      const pre = +preset || 3;
      return Math.min(1, t.el / pre);
    }
    lampLevel(p) { return Math.min(1, (this.res.loadV[p.id] || 0) / this.ratedV(p)); }
    takeEvents() { const e = this.events; this.events = []; return e; }
  }

  /* Üç fazlı motor ve güç devresi modeli */
  class Motor {
    constructor() { this.speed = 0; this.I = 0; this.Ith = 0; this.heat = 0; this.blown = false; this.off = false; this.overload = false; this.mode = ''; this.msg = ''; }
    reset() { this.blown = false; this.msg = ''; }
    conn(pw, coil) {
      const on = n => !!(n && coil[n]);
      if (this.blown || this.off) return { dir: 0 };
      if (pw.type === 'reversing') {
        if (on(pw.main) && on(pw.rev)) return { short: 'İki kontaktör aynı anda çekti: fazlar kısa devre oldu!' };
        if (on(pw.main)) return { dir: 1, mode: 'İleri' };
        if (on(pw.rev)) return { dir: -1, mode: 'Geri' };
        return { dir: 0 };
      }
      if (pw.type === 'stardelta') {
        if (on(pw.star) && on(pw.delta)) return { short: 'Yıldız ve üçgen kontaktörleri aynı anda çekti: kısa devre!' };
        if (on(pw.main) && on(pw.star)) return { dir: 1, star: true, mode: 'Yıldız (Y)' };
        if (on(pw.main) && on(pw.delta)) return { dir: 1, mode: 'Üçgen (Δ)' };
        return { dir: 0 };
      }
      if (pw.type === 'twospeed') {
        if (on(pw.main) && on(pw.rev)) return { short: 'Düşük ve yüksek hız kontaktörleri aynı anda çekti: sargılar kısa devre oldu!' };
        if (on(pw.main)) return { dir: 1, target: 0.49, rate: 1.2, mode: 'Düşük hız', th: pw.thermal };
        if (on(pw.rev)) return { dir: 1, target: 0.98, rate: 1.4, mode: 'Yüksek hız', th: pw.thermal2 || pw.thermal };
        return { dir: 0 };
      }
      if (pw.type === 'dahlander') {
        // main = K1 (düşük hız, üçgen: 1U-1V-1W beslenir), rev = K2 (yüksek hız besleme 2U-2V-2W), star = K3 (1U-1V-1W kısa devre, çift yıldız)
        const lo = on(pw.main), hiF = on(pw.rev), sh = on(pw.star);
        if (lo && (hiF || sh)) return { short: 'Düşük ve yüksek hız kontaktörleri birlikte çekti: sargı uçları kısa devre oldu!' };
        if (lo) return { dir: 1, target: 0.49, rate: 1.2, mode: 'Düşük hız (Δ)', th: pw.thermal };
        if (hiF && sh) return { dir: 1, target: 0.98, rate: 1.4, mode: 'Yüksek hız (YY)', th: pw.thermal2 || pw.thermal };
        return { dir: 0 };
      }
      if (pw.type === 'autotrafo') {
        // main = R (tam gerilim), star = S (trafo yıldız noktası), delta = T (trafo girişi)
        if (on(pw.main)) return { dir: 1, mode: 'Tam gerilim (R)' };
        if (on(pw.star) && on(pw.delta)) return { dir: 1, target: 0.95, rate: 0.9, icf: 0.45, mode: 'Otomatik trafo (%65)' };
        return { dir: 0 };
      }
      if (on(pw.main)) return { dir: 1, mode: 'Çalışıyor' };
      return { dir: 0 };
    }
    update(dt, pw, coil, trip, mpcb = false) {
      const In = 10;
      let c = this.conn(pw, coil);
      if (c.short) { this.blown = true; this.msg = c.short + ' Güç sigortaları attı.'; c = { dir: 0 }; }
      const thn = c.th || pw.thermal;
      if (mpcb && thn && trip[thn]) c = { dir: 0 };
      this.mode = c.dir ? c.mode : (this.blown ? 'Sigorta attı' : this.off ? 'Sigorta kapalı' : 'Durdu');
      const target = c.dir ? c.dir * (c.target != null ? c.target : (c.star ? 0.94 : 0.98)) : 0;
      const rate = c.dir ? (c.rate != null ? c.rate : (c.star ? 0.7 : 1.4)) : 0.35;
      this.speed += (target - this.speed) * Math.min(1, dt * rate);
      if (Math.abs(this.speed) < 0.002 && !c.dir) this.speed = 0;
      if (c.dir) {
        const slip = Math.min(1.2, Math.abs(target - this.speed));
        let I = In * (0.3 + 5.5 * Math.min(1, slip)) + (this.overload ? In * 1.3 : 0);
        if (c.star) I /= 3; else if (c.icf) I *= c.icf;
        this.I = I;
      } else this.I = 0;
      this.Ith += (this.I - this.Ith) * Math.min(1, dt / 2);
      const r = this.Ith / In;
      if (r > 1.05) this.heat += dt * (r * r - 1); else this.heat = Math.max(0, this.heat - dt * 0.8);
      if (thn && !trip[thn] && this.heat > 12) return thn;
      return false;
    }
  }

  const api = { TYPES, MULTI, VS, terminals, normalize, Sim, Motor, key, nextId, UF };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.PL = Object.assign(root.PL || {}, api);
})(typeof window !== 'undefined' ? window : globalThis);
