/* PanoLab — otomatik pano görünümü
   Devre şemasından gerçek bir panonun yerleşimini üretir: kablo kanalları, DIN rayı üzerinde
   sigorta / kontaktör / termik / zaman rölesi, klemens rayı, motor ve buton kutusu.
   Kanal içindeki tel güzergâhı gizlidir; uçlar tel numarası yüksükleriyle eşleşir (pano pratiği). */
(function (root) {
  'use strict';
  const PL = root.PL; const N = () => PL.Norm;

  /* ---------- tel numaraları: nokta → etiket ---------- */
  function netMap(c) {
    const m = new Map();
    const sources = new Map(c.parts.filter(p => p.t === 'L' || p.t === 'N')
      .map(p => [PL.key(p.x, p.y), p.t === 'N' ? 'N' : p.name || 'L1']));
    const protectedSupply = name => c.power && c.power.rcd && /^(L[123]|N)$/.test(name) ? '0' + name : name;
    N().wireNumbers(c).forEach(g => g.pts.forEach(k => m.set(k, String(g.n))));
    N().wireNumbers(c, true).forEach(g => {
      const names = [...new Set([...g.pts].map(k => sources.get(k)).filter(Boolean))];
      if (names.length) g.pts.forEach(k => m.set(k, names.map(protectedSupply).join('/')));
    });
    sources.forEach((name, k) => { if (!m.has(k)) m.set(k, protectedSupply(name)); });
    return m;
  }

  const PH = { L1: 1, L2: 2, L3: 3 };
  function colorOf(net, pcol) {
    if (!net) return 'red';
    if (net === 'N' || net === '0N') return 'blue';
    if (net === 'PE') return 'pe';
    if (PH[net]) return 'ph' + PH[net];
    if (pcol[net]) return pcol[net];
    return 'red';           // AC kumanda iletkeni (IEC 60204-1: kırmızı)
  }

  /* ---------- cihaz listesi ---------- */
  function model(c) {
    const tag = N().tagFn(c), nums = N().numbering(c), mp = N().isMpcb(c);
    const pw = c.power && c.power.type ? c.power : null;
    const net = netMap(c);
    const at = p => PL.terminals(p).map(([x, y]) => net.get(x + ',' + y) || null);
    const devs = {}; const order = [];
    const dev = (key, kind, o) => { if (!devs[key]) { devs[key] = Object.assign({ key, kind, top: [], bot: [] }, o); order.push(devs[key]); } return devs[key]; };
    const term = (d, side, num, nt, rank) => { const L = d[side]; if (L.some(t => t.num === num)) return; L.push({ num, net: nt, rank: rank == null ? 50 + (parseInt(num, 10) || 0) : rank }); };
    const pcol = {};
    let motor = null;

    if (pw) {
      const sd = pw.type === 'stardelta';
      const a = [1, 2, 3].map(i => '1L' + i), b = [1, 2, 3].map(i => '2L' + i);
      const m = sd ? ['U1', 'V1', 'W1'] : ['U', 'V', 'W'];
      const out = mp ? m : b; const lo = ['W2', 'U2', 'V2'];
      [a, b, m, lo].forEach(arr => arr.forEach((n, i) => (pcol[n] = 'ph' + (i + 1))));
      pcol.Y = 'ph2';
      const prot = mp ? dev(pw.thermal, 'mpcb', { tag: '-' + tag(pw.thermal), name: pw.thermal, rating: '9–14 A' })
        : dev('F1', 'mcb3', { tag: '-F1', rating: 'C16' });
      const feed = pw.rcd ? ['0L1', '0L2', '0L3'] : ['L1', 'L2', 'L3'];
      feed.forEach((n, i) => { pcol[n] = 'ph' + (i + 1); });
      if (pw.rcd) { const rd = dev('Q0', 'rcd', { tag: '-Q0', name: 'Q0', rating: '30 mA' }); ['L1', 'L2', 'L3'].forEach((n, i) => { term(rd, 'top', String(2 * i + 1), n, i); term(rd, 'bot', String(2 * i + 2), feed[i], i); }); term(rd, 'top', 'N', 'N', 3); term(rd, 'bot', 'N′', '0N', 3); }
      feed.forEach((n, i) => { term(prot, 'top', String(2 * i + 1), n, i); term(prot, 'bot', String(2 * i + 2), a[i], i); });
      const k3 = (name, tops, bots) => {
        if (!name) return;
        const d = dev(name, 'contactor', { tag: '-' + tag(name), name, power: true, rating: 'AC-3 · 4 kW' });
        tops.forEach((n, i) => term(d, 'top', String(2 * i + 1), n, i)); bots.forEach((n, i) => term(d, 'bot', String(2 * i + 2), n, i));
      };
      const thermalDev = (name, tops, bots, rating) => { const th = dev(name, 'thermal', { tag: '-' + name, name, rating: rating || '9–13 A' }); tops.forEach((n, i) => term(th, 'top', String(2 * i + 1), n, i)); bots.forEach((n, i) => term(th, 'bot', String(2 * i + 2), n, i)); };
      if (pw.type === 'twospeed' || pw.type === 'dahlander') {
        // iki hızlı (ayrı sargılı) motor: düşük hız 1U-1V-1W, yüksek hız 2U-2V-2W; her sargının kendi termiği
        const c3 = ['3L1', '3L2', '3L3'], mA = ['1U', '1V', '1W'], mB = ['2U', '2V', '2W'];
        [c3, mA, mB].forEach(arr => arr.forEach((n, i) => (pcol[n] = 'ph' + (i + 1))));
        k3(pw.main, a, b); k3(pw.rev, a, c3);
        if (pw.type === 'dahlander') k3(pw.star, mA, ['Y', 'Y', 'Y']);
        thermalDev(pw.thermal || 'F2', b, mA, '3–5 A'); thermalDev(pw.thermal2 || 'F3', c3, mB, '5–8 A');
        motor = { nets: mA.concat(mB), sd: true };
      } else if (pw.type === 'autotrafo') {
        // oto trafolu yol verme: R tam gerilim, T trafo girişi, S trafonun yıldız noktası
        const tt = ['T1', 'T2', 'T3'], ss = ['S1', 'S2', 'S3'];
        [tt, ss].forEach(arr => arr.forEach((n, i) => (pcol[n] = 'ph' + (i + 1))));
        k3(pw.main, a, b); k3(pw.delta, a, tt); k3(pw.star, ss, ['Y', 'Y', 'Y']);
        const tr = dev('T1', 'trafo', { tag: '-T1', name: 'T1', rating: '%65 uç' });
        tt.forEach((n, i) => term(tr, 'top', String(2 * i + 1), n, i));
        ss.forEach((n, i) => term(tr, 'bot', 's' + (i + 1), n, i)); b.forEach((n, i) => term(tr, 'bot', 'a' + (i + 1), n, 10 + i));
        thermalDev(pw.thermal || 'F2', b, m);
        motor = { nets: m, sd: false };
      } else {
      k3(pw.main, a, out);
      if (pw.type === 'reversing') k3(pw.rev, a, [out[2], out[1], out[0]]);
      if (sd) { k3(pw.star, lo, ['Y', 'Y', 'Y']); k3(pw.delta, a, lo); }
      if (!mp) {
        const th = dev(pw.thermal || 'F2', 'thermal', { tag: '-' + (pw.thermal || 'F2'), name: pw.thermal, rating: '9–13 A' });
        b.forEach((n, i) => term(th, 'top', String(2 * i + 1), n, i)); m.forEach((n, i) => term(th, 'bot', String(2 * i + 2), n, i));
      }
      motor = { nets: sd ? m.concat(lo) : m, sd };
      }
    }

    const parts = [...c.parts].sort((p, q) => p.x - q.x || p.y - q.y);
    const field = []; const fieldBy = {};
    for (const p of parts) {
      const n = nums[p.id] || [], nets = at(p), [na, nb] = nets;
      switch (p.t) {
        case 'fuse': { const d = dev(p.id, 'mcb1', { tag: '-' + tag(p.name), id: p.id, name: p.name, rating: 'C6' }); term(d, 'top', '1', na, 0); term(d, 'bot', '2', nb, 0); break; }
        case 'relay': case 'coil': { const d = dev(p.name, 'contactor', { tag: '-' + tag(p.name), name: p.name, rating: pw ? 'AC-3' : 'AC-1' }); d.auxRelay = p.t === 'relay'; d.newBody = p.newBody; term(d, 'top', 'A1', na, 10); term(d, 'bot', 'A2', nb, 10); break; }
        case 'timer': { const d = dev(p.name, 'timer', { tag: '-' + tag(p.name), name: p.name, preset: p.preset || 3, mode: p.mode || 'on' }); d.preset = p.preset || 3; d.mode = p.mode || 'on'; term(d, 'top', 'A1', na, 10); term(d, 'bot', 'A2', nb, 10); break; }
        case 'no': case 'nc': {
          const d = devs[p.ref] || dev(p.ref, 'contactor', { tag: '-' + tag(p.ref), name: p.ref });
          term(d, 'top', n[0], na); term(d, 'bot', n[1], nb); break;
        }
        case 'tno': case 'tnc': {
          const d = devs[p.ref] || dev(p.ref, 'timer', { tag: '-' + tag(p.ref), name: p.ref, preset: 3, mode: 'on' });
          term(d, 'top', n[0], na); term(d, 'bot', n[1], nb); break;
        }
        case 'th': case 'thno': {
          const isP = pw && p.ref === pw.thermal;
          const d = isP ? (mp ? devs[p.ref] : devs[p.ref || 'F2']) : (devs[p.ref] || dev(p.ref, 'thermal', { tag: '-' + tag(p.ref), name: p.ref, rating: '1–1,6 A' }));
          term(d, 'top', n[0], na); term(d, 'bot', n[1], nb); break;
        }
        case 'lamp': case 'horn': { const d = dev(p.id, 'lamp', { tag: '-' + tag(p.name), part: p, horn: p.t === 'horn' }); term(d, 'top', 'X1', na, 0); term(d, 'bot', 'X2', nb, 0); break; }
        case 'solenoid':
          field.push({ key: p.name, name: p.name, tag: '-' + tag(p.name), label: p.label || 'Valf', solenoid: true, newBody: p.newBody,
            blocks: [{ a: 'A1', b: 'A2', na, nb, t: p.t }] });
          break;
        case 'sw2': case 'sw4': case 'socket': {
          field.push({ key: p.name, name: p.name, tag: '-' + tag(p.name), label: p.label || '', sw: p.t !== 'socket', socket: p.t === 'socket',
            blocks: [], terminals: n.map((num, i) => ({ num, net: nets[i] })).concat(p.t === 'socket' ? [{ num: 'PE', net: 'PE' }] : []) });
          break;
        }
        case 'btnNO': case 'btnNC': case 'sw': case 'ls': case 'lsnc': case 'estop': case 'sel1': case 'sel2': {
          let d = fieldBy[p.name];
          if (!d) { d = fieldBy[p.name] = { key: p.name, name: p.name, tag: '-' + tag(p.name), label: p.label || '', sw: p.t === 'sw', ls: p.t === 'ls' || p.t === 'lsnc', estop: p.t === 'estop', sel: p.t === 'sel1' || p.t === 'sel2', kind: p.kind, newBody: p.newBody, blocks: [], nc: p.t === 'btnNC' }; field.push(d); }
          if (p.t === 'btnNO' && !d.sw) d.nc = d.nc && false;
          d.blocks.push({ a: n[0], b: n[1], na, nb, t: p.t });
          break;
        }
      }
    }
    c.parts.filter(p => p.t === 'coil' || p.t === 'relay').forEach(p => { if (devs[p.name]) devs[p.name].volt = p.volt || 230; });
    order.forEach(d => { d.top.sort((x, y) => x.rank - y.rank); d.bot.sort((x, y) => x.rank - y.rank); });

    /* raydaki sıra: koruma, kumanda sigortası, güç kontaktörleri, termik, röleler, zaman röleleri, lambalar */
    const rk = d => d.kind === 'mcb3' || d.kind === 'mpcb' ? 0 : d.kind === 'mcb1' ? 1 : d.kind === 'contactor' && d.power ? 2 : d.kind === 'rcd' ? -1 : d.kind === 'trafo' ? 2.5 : d.kind === 'thermal' && pw && (d.name === pw.thermal || d.name === pw.thermal2) ? 3 : d.kind === 'contactor' ? 4 : d.kind === 'timer' ? 5 : d.kind === 'thermal' ? 6 : 7;
    const pwOrder = pw ? [pw.main, pw.rev, pw.star, pw.delta] : [];
    const rail = order.slice().sort((x, y) => rk(x) - rk(y) || (pwOrder.indexOf(x.name) - pwOrder.indexOf(y.name)) || String(x.tag).localeCompare(String(y.tag), 'tr', { numeric: true }));

    /* klemensler */
    const strips = [];
    const supplyNets = new Set(pw ? ['L1', 'L2', 'L3', 'N', 'PE'] : []);
    c.parts.filter(p => p.t === 'L' || p.t === 'N').forEach(p => supplyNets.add(p.t === 'N' ? 'N' : p.name || 'L1'));
    supplyNets.add('PE');
    strips.push({ tag: '-X0', title: 'Besleme', terms: [...supplyNets].map(n => ({ label: n, net: n, out: 'supply' })) });
    if (motor) strips.push({ tag: '-X2', title: 'Motor', terms: motor.nets.map(n => ({ label: n, net: n, out: 'motor' })).concat([{ label: 'PE', net: 'PE', out: 'motor' }]) });
    const wid = {}; c.wires.forEach(w => (wid[w.id] = w));
    const xt = N().terminals(c).map(t => { const w = wid[t.wid]; return { label: String(t.n), net: w ? net.get(w.x1 + ',' + w.y1) || null : null, out: 'box' }; });
    if (field.some(f => f.socket)) xt.push({ label: 'PE', net: 'PE', out: 'box' });
    if (xt.length) strips.push({ tag: '-X1', title: 'Kumanda', terms: xt });

    return { rail, strips, field, motor, pcol, pw, mp, c };
  }

  /* ---------- çizim ---------- */
  let TOPD = [34, 112], MIDD = [392, 464], RY = 254, KY = 548, PLATE_B = 640, DUCTS = [[34, 112], [392, 464]], RYS = [254];
  /* çok sıralı pano: her cihaz sırasının üstünde ve altında bir kablo kanalı, en altta klemens rayı */
  function setGeo(M) {
    const rows = M.rows || 1; DUCTS = [[34, 112]]; RYS = []; let y = 112;
    for (let r = 0; r < rows; r++) {
      const h = Math.max(r === 0 ? 176 : 120, ...M.rail.filter(d => (d.row | 0) === r).map(d => BODY[d.kind][1]));
      RYS.push(y + 54 + h / 2);
      const b = y + 54 + h;
      DUCTS.push([b + 50, b + 122]);
      y = b + 122;
    }
    TOPD = DUCTS[0]; MIDD = DUCTS[DUCTS.length - 1]; RY = RYS[0]; KY = MIDD[1] + 84; PLATE_B = KY + 92;
  }
  const dk = (key) => (key === 'top' ? 0 : key === 'mid' ? DUCTS.length - 1 : +key);
  const BODY = { plc: [362, 272], rcd: [144, 176], trafo: [120, 164], mcb1: [47, 230], mcb3: [141, 230], mpcb: [110, 168], contactor: [134, 250], thermal: [130, 165], timer: [70, 232], lamp: [52, 112] };
  const PITCH = 35, KW = 28;
  const e = s => String(s == null ? '' : s).replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));

  function ferrule(x, y, net, terminal) {
    const text = terminal ? net + ' → ' + terminal : String(net || '');
    if (!text) return '';
    const w = 10 + text.length * 5.8;
    return `<g class="pano-ferrule"><title>${e(terminal ? 'Tel ' + net + ' · Uç ' + terminal : 'Tel ' + net)}</title><rect class="fer" x="${x - w / 2}" y="${y - 7.5}" width="${w}" height="15" rx="3"/><text class="fert" x="${x}" y="${y + 3.2}" text-anchor="middle">${e(text)}</text></g>`;
  }
  /* tel görünümü: 'real-live' (gerçek yol, canlı renk), 'real-std' (gerçek yol, standart renk), 'simple' (kısa saplar) */
  const wireMode = () => { let m = 'real-live'; try { m = localStorage.getItem('panolab.wire') || 'real-live'; } catch (_) { } return ['real-live', 'real-std', 'simple'].includes(m) ? m : 'real-live'; };
  let LIVE = false, REAL = false;
  const LIVE_PH = { 1: '#ff3b30', 2: '#ffd60a', 3: '#0a84ff' };
  const LIVE_CTL = ['#ff9f0a', '#30d158', '#bf5af2', '#ff375f', '#64d2ff', '#c6ef17', '#ff2fd0', '#00e0b0', '#e6a100', '#5e5ce6'];
  function liveHex(net, pcol) {
    if (!net) return '#ff3b30'; if (net === 'PE') return null; if (net === 'N' || net === '0N') return '#00d1c1';
    if (pcol[net] === 'dc24') return '#64d2ff';
    if (pcol[net] === 'dc0') return '#7d93ae';
    if (PH[net]) return LIVE_PH[PH[net]];
    if (pcol[net] && /^ph\d$/.test(pcol[net])) return LIVE_PH[+pcol[net].slice(2)];
    let hsh = 0; for (const ch of String(net)) hsh = (hsh * 31 + ch.charCodeAt(0)) >>> 0;
    const n = parseInt(net, 10); return LIVE_CTL[(isNaN(n) ? hsh : n) % LIVE_CTL.length];
  }
  /* köşeleri yuvarlatılmış tel yolu */
  function rpath(pts, r) {
    const P = pts.filter((q, i) => !i || q[0] !== pts[i - 1][0] || q[1] !== pts[i - 1][1]); r = r || 9;
    let d = 'M' + P[0].join(' ');
    for (let i = 1; i < P.length - 1; i++) {
      const a = P[i - 1], b = P[i], c = P[i + 1]; const l1 = Math.hypot(b[0] - a[0], b[1] - a[1]), l2 = Math.hypot(c[0] - b[0], c[1] - b[1]); const rr = Math.min(r, l1 / 2, l2 / 2);
      d += `L${(b[0] + (a[0] - b[0]) * rr / l1).toFixed(1)} ${(b[1] + (a[1] - b[1]) * rr / l1).toFixed(1)}Q${b[0]} ${b[1]} ${(b[0] + (c[0] - b[0]) * rr / l2).toFixed(1)} ${(b[1] + (c[1] - b[1]) * rr / l2).toFixed(1)}`;
    }
    return d + (P.length > 1 ? 'L' + P[P.length - 1].join(' ') : '');
  }
  function wireSeg(pts, net, pcol, extra, rad) {
    const col = colorOf(net, pcol); const d = REAL || extra === ' port-lead' ? rpath(pts, rad) : 'M' + pts.map(p => p.join(' ')).join('L');
    const hex = LIVE ? liveHex(net, pcol) : null; const st = hex ? ` style="stroke:${hex}"` : '';
    return `<g class="cw c-${col}${extra || ''}" data-net="${e(net || '?')}">${REAL ? `<path class="cuo" d="${d}"/>` : ''}<path class="cu"${st} d="${d}"/>${col === 'pe' ? `<path class="cu pey" d="${d}"/>` : ''}<path class="flow" d="${d}"/>`;
  }
  function ductLead(net, x, faceY, ductY, row, colors, routing, badge) {
    const lane = routing?.y(net, row);
    const offset = lane == null ? 0 : routing.off(net, row, x);
    const tail = lane == null || lane === ductY ? '' :
      wireSeg([[x + offset, lane], [x, lane], [x, ductY]], net, colors, ' duct-run') + '</g>';
    return tail + wireSeg([[x, ductY], [x, faceY]], net, colors) + badge + '</g>';
  }

  /* gerçek tel yolu planı: her ağ için kanal şeridi (lane) ve gerekirse yan kanal; uçlardan şeride dik saplar */
  function plan(M, plateR, W0) {
    const LAST = DUCTS.length - 1;
    const E = {}; const put = (net, k, x) => { if (!net) return; const o = E[net] || (E[net] = {}); (o[k] = o[k] || []).push(x); };
    for (const d of M.rail) for (const it of termLayout(d)) put(it.t.net, it.up ? (d.row | 0) : (d.row | 0) + 1, it.routeX ?? it.x);
    for (const st of M.strips) for (const t of st.terms) put(t.net, LAST, t.x);
    const nets = Object.keys(E); const R = {}; const chL = [], chR = [];
    const allX = o => Object.values(o).reduce((a, v) => a.concat(v), []);
    nets.forEach(n => {
      const o = E[n]; const ks = Object.keys(o).map(Number).sort((a, b) => a - b); const all = allX(o); const cross = ks.length > 1;
      o.top = o[0] || []; o.mid = o[LAST] || [];
      R[n] = { o, ks, cross, Y: {}, side: all.reduce((a, v) => a + v, 0) / all.length < plateR / 2 ? 'L' : 'R' };
      if (cross) (R[n].side === 'L' ? chL : chR).push(n);
    });
    const chW = 4; const lc = chL.length, rc = chR.length;
    const spL = Math.min(chW, 42 / Math.max(1, lc)), spR = Math.min(chW, 42 / Math.max(1, rc));
    chL.sort((a, b) => Math.min(...allX(E[a])) - Math.min(...allX(E[b]))).forEach((n, i) => (R[n].chx = W0 + 20 + (lc - 1 - i) * spL));
    chR.sort((a, b) => Math.max(...allX(E[b])) - Math.max(...allX(E[a]))).forEach((n, i) => (R[n].chx = plateR - 20 - (rc - 1 - i) * spR));
    DUCTS.forEach(([y0, y1], k) => {
      const items = [];
      nets.forEach(n => {
        const r = R[n]; const inRange = r.cross && k > r.ks[0] && k < r.ks[r.ks.length - 1];
        const xs = (r.o[k] || []).slice(); if (!xs.length && !inRange) return;
        if (r.cross) { if (!xs.length) return; xs.push(r.chx); } else if (xs.length < 2) return;
        items.push({ n, l: Math.min(...xs), r: Math.max(...xs) });
      });
      items.sort((a, b) => a.l - b.l || b.r - a.r);
      const ends = []; items.forEach(it => { let i = ends.findIndex(v => v + 5 < it.l); if (i < 0) { i = ends.length; ends.push(0); } ends[i] = it.r; it.lane = i; });
      const L = Math.max(1, ends.length); const sp = Math.min(4.2, (y1 - y0 - 24) / Math.max(1, L - 1)); const mid = (y0 + y1) / 2;
      items.forEach(it => (R[it.n].Y[k] = mid + (it.lane - (L - 1) / 2) * sp));
    });
    nets.forEach(n => { const r = R[n]; r.topY = r.Y[0]; r.midY = r.Y[LAST]; });
    R.y = (net, key) => { const k = dk(key); const r = R[net]; const v = r && r.Y[k]; return v != null ? v : (k === 0 ? DUCTS[0][1] : DUCTS[k][0]); };
    /* uçtan şeride çıkan telin şerit yönünde kıvrılması için yatay ofset (ark ile birleşir) */
    R.off = (net, key, x) => {
      const k = dk(key); const r = R[net]; if (!r || r.Y[k] == null) return 0; const xs = (r.o[k] || []).slice(); let lo, hi;
      if (r.cross) { const tgt = r.chx; return Math.sign(tgt - x) * Math.min(18, Math.abs(tgt - x)); }
      lo = Math.min(...xs); hi = Math.max(...xs); if (hi - lo < 1) return 0; return x < hi - 0.5 ? Math.min(18, hi - x) : -Math.min(18, x - lo);
    };
    /* bir ağın ana hat parçaları: [noktalar] listesi (2B ve 3B ortak) */
    R.paths = n => {
      const r = R[n]; const o = r.o; const out = [];
      if (r.cross) {
        const L = r.side === 'L'; const far = a => (L ? Math.max(...a) : Math.min(...a)); const a = r.ks[0], b = r.ks[r.ks.length - 1];
        if (r.ks.length === 2) out.push([[far(o[a]), r.Y[a]], [r.chx, r.Y[a]], [r.chx, r.Y[b]], [far(o[b]), r.Y[b]]]);
        else { out.push([[far(o[a]), r.Y[a]], [r.chx, r.Y[a]], [r.chx, r.Y[b]], [far(o[b]), r.Y[b]]]); r.ks.slice(1, -1).forEach(k => out.push([[far(o[k]), r.Y[k]], [r.chx, r.Y[k]]])); }
      } else { const k = r.ks[0]; if (r.Y[k] != null) out.push([[Math.min(...o[k]), r.Y[k]], [Math.max(...o[k]), r.Y[k]]]); }
      return out;
    };
    R.dots = n => { const r = R[n]; const d = []; r.ks.forEach(k => (r.o[k] || []).forEach(x => r.Y[k] != null && d.push([x, r.Y[k]]))); return d; };
    R.svg = (pcol) => {
      let out = '';
      nets.forEach(n => {
        const ps = R.paths(n); if (!ps.length) return; const dots = R.dots(n);
        const hex = LIVE ? liveHex(n, pcol) : null;
        ps.forEach((pts, i) => { out += wireSeg(pts, n, pcol, ' duct-run', 15) + (i ? '' : dots.map(q => `<circle class="jd"${hex ? ` style="fill:${hex}"` : ''} cx="${q[0]}" cy="${q[1]}" r="2.3"/>`).join('')) + '</g>'; });
      });
      /* kablo bağları (kelepçe): demetin üzerinden geçen küçük bantlar */
      const tie = (x, y0, y1, vert) => vert
        ? `<g class="tie"><rect x="${x - 2.4}" y="${y0 - 3}" width="4.8" height="${y1 - y0 + 6}" rx="2"/><rect class="th" x="${x - 4}" y="${y0 - 3}" width="8" height="4" rx="1.5"/></g>`
        : `<g class="tie"><rect x="${y0 - 3}" y="${x - 2.4}" width="${y1 - y0 + 6}" height="4.8" rx="2"/><rect class="th" x="${y0 - 3}" y="${x - 4}" width="4" height="8" rx="1.5"/></g>`;
      for (let key = 0; key < DUCTS.length; key++) {
        const its = nets.filter(n => R[n].Y[key] != null).map(n => { const xs = (R[n].o[key] || []).slice(); if (R[n].cross) xs.push(R[n].chx); return { y: R[n].Y[key], l: Math.min(...xs), r: Math.max(...xs) }; });
        if (!its.length) continue;
        for (let x = W0 + 90; x < plateR - 70; x += 58) {
          const cov = its.filter(i => i.l <= x && i.r >= x); if (cov.length < 2) continue;
          out += tie(x, Math.min(...cov.map(i => i.y)) - 1, Math.max(...cov.map(i => i.y)) + 1, true);
        }
      }
      for (const [list, side] of [[chL, 'L'], [chR, 'R']]) {
        if (!list.length) continue; const xs = list.map(n => R[n].chx); const x0 = Math.min(...xs), x1 = Math.max(...xs);
        for (let y = TOPD[1] + 14; y < MIDD[0] - 10; y += 52) out += tie(y, x0 - 1, x1 + 1, false);
        void side;
      }
      return out;
    };
    return R;
  }
  const screw = (x, y) => `<g class="scr"><circle cx="${x}" cy="${y}" r="6.2"/><path d="M${x - 3.6} ${y}h7.2M${x} ${y - 3.6}v7.2"/></g>`;

  function layout(M) {
    const cur = {}; const gap = 16;
    for (const d of M.rail) {
      const r = d.row | 0; let x = cur[r] == null ? 96 : cur[r];
      const [bw, bh] = BODY[d.kind];
      const n = Math.max(d.top.length, d.bot.length);
      d.w = d.kind === 'contactor' ? bw + 29 * auxiliaryColumns(d).length
        : d.kind === 'timer' ? bw + 36 * timerModules(d)
        : ['mcb1', 'mcb3', 'thermal'].includes(d.kind) ? bw : Math.max(bw, n * PITCH + 12); d.h = bh; d.x = x; d.y = RYS[r] - bh / 2; x += d.w + gap + (d.kind === 'contactor' ? 24 : 0); cur[r] = x;
    }
    const railEnd = Math.max(96, ...Object.values(cur));
    let kx = 96; const groups = [];
    for (const s of M.strips) { kx += 28; s.x = kx; s.terms.forEach((t, i) => (t.x = kx + i * KW + KW / 2)); kx += Math.max(s.terms.length * KW, s.motor ? 285 : 0) + 18; groups.push(s); }
    const plateR = Math.max(railEnd, kx) + 62;
    return { plateR };
  }

  /* gerçekçi gövde için degrade tanımları (canlı panoda ve kart resimlerinde) */
  /* cihaz renk düzenleri (kendi çizimimiz): gövde, klemens bloğu ve etiket tonları */
  const PALS = [
    { id: 'ant', name: 'Antrasit', body: '#4f555d', blk: '#5a6068', plate: '#e4e7ea' },
    { id: 'gri', name: 'Açık gri', body: '#b4bac1', blk: '#6c737b', plate: '#f4f5f6' },
    { id: 'mav', name: 'Mavi', body: '#2d5da6', blk: '#3c4f73', plate: '#e8edf5' },
    { id: 'kir', name: 'Kırmızı', body: '#b0272d', blk: '#4a3033', plate: '#f3e6e6' },
    { id: 'yes', name: 'Yeşil', body: '#2f7d52', blk: '#33483c', plate: '#e6f0ea' },
    { id: 'tur', name: 'Turuncu', body: '#d4731f', blk: '#4d3d2f', plate: '#f6eadf' },
    { id: 'krm', name: 'Krem', body: '#cdbf9c', blk: '#756c58', plate: '#faf6ec' }
  ];
  const shade = (hex, f) => { const n = parseInt(hex.slice(1), 16); const c = [n >> 16, (n >> 8) & 255, n & 255].map(v => Math.max(0, Math.min(255, Math.round(f >= 0 ? v + (255 - v) * f : v * (1 + f))))); return '#' + c.map(v => v.toString(16).padStart(2, '0')).join(''); };
  const palDefs = P => `<linearGradient id="g-body-${P.id}" x1="0" x2="1"><stop offset="0" stop-color="${shade(P.body, .22)}"/><stop offset=".1" stop-color="${P.body}"/><stop offset=".9" stop-color="${shade(P.body, -.2)}"/><stop offset="1" stop-color="${shade(P.body, -.5)}"/></linearGradient>
<linearGradient id="g-block-${P.id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${shade(P.blk, .2)}"/><stop offset=".45" stop-color="${P.blk}"/><stop offset="1" stop-color="${shade(P.blk, -.3)}"/></linearGradient>
<linearGradient id="g-plate-${P.id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${P.plate}"/><stop offset="1" stop-color="${shade(P.plate, -.18)}"/></linearGradient>`;
  /* sinyal lambası: renk başına söner / yanar lens degradesi ve ışık halesi */
  const LAMPC = Object.assign({}, (PL.LAMP || {}), { horn: '#d8d8d8' });
  const lampDefs = Object.entries(LAMPC).map(([k, c]) => `<radialGradient id="g-lo-${k}" cx=".4" cy=".35" r=".8"><stop offset="0" stop-color="${shade(c, -.05)}"/><stop offset=".55" stop-color="${shade(c, -.5)}"/><stop offset="1" stop-color="${shade(c, -.78)}"/></radialGradient><radialGradient id="g-ln-${k}" cx=".45" cy=".42" r=".72"><stop offset="0" stop-color="#fff"/><stop offset=".22" stop-color="${shade(c, .6)}"/><stop offset=".62" stop-color="${c}"/><stop offset="1" stop-color="${shade(c, -.3)}"/></radialGradient><radialGradient id="g-lh-${k}"><stop offset="0" stop-color="${c}" stop-opacity=".9"/><stop offset=".4" stop-color="${c}" stop-opacity=".4"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></radialGradient>`).join('');
  const DEFS = PL.DeviceArt.defs + PALS.map(palDefs).join('\n') + lampDefs + `
<!--ref-breaker--><!--ref-contactor--><!--ref-panel--><!--ref-timer--><!--ref-plc-->
<clipPath id="ref-motor-outline"><path d="M290 1301H316V1264H340L346 1271H392L399 1268H480L491 1272H513Q559 1271 564 1312V1335Q561 1352 539 1352H493V1369H460V1353H359V1371H333V1357H320V1321H290Z"/></clipPath>
<clipPath id="ref-prox-outline"><path d="M754 1251H781V1247H801V1251H879V1248H885V1254H896V1279H885V1285H879V1281H801V1287H781V1282H754Z"/></clipPath>
<clipPath id="ref-plc-outline"><rect x="1286" y="344" width="391" height="294" rx="8"/></clipPath>
<clipPath id="ref-contactor-outline"><path d="M54 144V118Q54 70 105 70H696Q729 71 737 113L744 144 763 147 774 188 785 267 787 1399 778 1406 777 1484Q760 1489 733 1484L721 1408H591L581 1485H549L548 1408H419L416 1486H377L373 1408H248L244 1487H206L202 1408H95L73 1486H28V1406L25 324 34 205 39 146Z"/></clipPath>
<clipPath id="ref-thermal-outline"><path d="M815 168L821 159 839 158 844 147 863 146 876 152 896 146 904 146 908 156 926 157 934 164 937 177V300L914 304 897 300 876 304 830 303 813 300 811 177Z"/></clipPath>
<pattern id="pano-back-pattern" width="38" height="38" patternUnits="userSpaceOnUse"><path d="M0 38L38 0" stroke="#fff" stroke-opacity=".18"/></pattern>
<linearGradient id="pano-duct-lid" x2="0" y2="1"><stop stop-color="#eceeeb"/><stop offset="1" stop-color="#c6ccc8"/></linearGradient>
<linearGradient id="g-chrome" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fdfdfd"/><stop offset=".3" stop-color="#9aa0a6"/><stop offset=".55" stop-color="#eef0f2"/><stop offset=".8" stop-color="#6f757b"/><stop offset="1" stop-color="#cfd3d7"/></linearGradient>
${PALS.map(P => `<linearGradient id="g-mot-${P.id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${shade(P.body, .3)}"/><stop offset=".35" stop-color="${P.body}"/><stop offset="1" stop-color="${shade(P.body, -.45)}"/></linearGradient>`).join('')}
<linearGradient id="g-lid" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f6f7f8"/><stop offset="1" stop-color="#bfc4c9"/></linearGradient>
<radialGradient id="g-screw" cx=".34" cy=".3"><stop offset="0" stop-color="#f4f6f8"/><stop offset=".55" stop-color="#b9bfc6"/><stop offset="1" stop-color="#7a8187"/></radialGradient>
<linearGradient id="g-glass" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#23272b"/><stop offset="1" stop-color="#0c0e10"/></linearGradient>`;
  try {
    const st = document.createElement('style');
    st.textContent = PALS.map(P => `.pano .pal-${P.id} .m-body,.pano .pal-${P.id} .m-cap{fill:url(#g-mot-${P.id})}.pano .pal-${P.id} .c-body{fill:url(#g-body-${P.id})}.pano .pal-${P.id} .c-block{fill:url(#g-block-${P.id})}.pano .pal-${P.id} .c-plate{fill:url(#g-plate-${P.id})}`).join('\n');
    document.head.appendChild(st);
    const g = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); g.setAttribute('width', '0'); g.setAttribute('height', '0'); g.setAttribute('aria-hidden', 'true'); g.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden'; g.innerHTML = '<defs>' + DEFS + '</defs>'; const put = () => document.body.appendChild(g); if (document.body) put(); else document.addEventListener('DOMContentLoaded', put);
  } catch (_) { /* stil eklenemezse varsayılan görünüm kalır */ }
  const palOf = d => { let id = 'mix'; try { id = localStorage.getItem('panolab.pal') || 'mix'; } catch (_) { } return id === 'mix' ? (d.kind === 'contactor' ? 'ant' : d.kind === 'motor' ? 'mav' : 'gri') : (PALS.some(P => P.id === id) ? id : 'ant'); };
  /* klemens yerleşimi. Kontaktörde gerçek cihaz gibi: üstte A1/A2 üst basamakta, altındaki ana sıra 1-3-5-13, altta 2-4-6-14 */
  const stockContactor = { A1: [130, 331], A2: [665, 331], 1: [135, 573], 3: [316, 573], 5: [492, 573],
    13: [672, 573], 2: [135, 1280], 4: [316, 1280], 6: [492, 1280], 14: [672, 1280] };
  const breakerCrop = [55, 46, 774, 1240];
  const contactorCrop = [27, 70, 760, 1418];
  const thermalCrop = [811, 145, 126, 160];
  const timerCrop = [28, 51, 78, 259];
  const plcCrop = [1286, 344, 391, 294];
  const timerTerminals = { A1: [45, 67], 15: [67, 67], 16: [45, 295], 18: [67, 295], A2: [90, 295] };
  const plcSupply = ['L1', 'N', 'PE', 'L+', 'M', '1M'];
  function timerModules(d) {
    return d.top.concat(d.bot).reduce((n, t) => timerTerminals[t.num] ? n : Math.max(n, Math.floor(Number(t.num) / 10) - 1), 0);
  }
  const plcTerminalX = i => 1308 + i * 26.6;
  function plcOutputX(i, total) { return total <= 8 ? 1443 + i * 26.3 : 1437 + i * 224 / (total - 1); }
  const thermalTerminals = { 1: [825, 175], 3: [864, 175], 5: [905, 175], 2: [832, 295], 4: [874, 295], 6: [914, 295],
    97: [830, 273], 98: [858, 273], 95: [897, 273], 96: [922, 273] };

  function auxiliaryColumns(d) {
    return [...new Set(d.top.concat(d.bot).filter(t => !stockContactor[t.num])
      .map(t => Math.floor(Number(t.num) / 10)))].sort((a, b) => a - b);
  }

  function termLayout(d) {
    const { x, y, w, h } = d;
    const label = (t, up, tx, ty, row = 'm', routeX = tx) => ({ t, up, x: tx, y: ty, row, routeX });
    const both = d.top.map(t => [t, true]).concat(d.bot.map(t => [t, false]));
    if (['mcb1', 'mcb3'].includes(d.kind)) {
      const cropWidth = d.kind === 'mcb3' ? breakerCrop[2] : 252;
      return both.map(([t, up]) => label(t, up, x + ([181, 442, 702][Math.floor((Number(t.num) - 1) / 2)] - 55) * w / cropWidth,
        y + ((up ? 164 : 1167) - 46) * h / 1240));
    }
    if (d.kind === 'thermal') return both.map(([t, initialSide], i) => {
      const coords = thermalTerminals[t.num];
      if (!coords) return label(t, initialSide, x + w * (i + .5) / both.length, y + (initialSide ? 19 : h - 17));
      const [px, py] = coords, up = py < 200;
      const tx = x + (px - 811) * w / 126;
      const spread = { 97: -18, 98: -13, 95: 11, 96: 17 };
      return label(t, up, tx, y + (py - 145) * h / 160, 'photo', tx + (spread[t.num] || 0));
    });
    if (d.kind === 'contactor' && !d.auxRelay) {
      const addons = auxiliaryColumns(d);
      return both.map(([t, up]) => {
        const stock = stockContactor[t.num];
        if (!stock) {
          const i = addons.indexOf(Math.floor(Number(t.num) / 10));
          return label(t, up, x + BODY.contactor[0] + 29 * (i + .5), y + h * (up ? .35 : .85), 'aux');
        }
        const [px, py] = stock;
        const tx = x + (px - 27) * BODY.contactor[0] / 760;
        const ty = y + (py - 70) * h / 1418;
        const bend = { A1: -6, 1: -20, A2: 2, 13: 16 };
        return label(t, py < 1000, tx, ty, t.num.startsWith('A') ? 'c' : 'photo', tx + (bend[t.num] || 0));
      });
    }
    if (d.kind === 'timer') return both.map(([t, up]) => {
      const xy = timerTerminals[t.num];
      if (xy) {
        const [px, py] = xy;
        return label(t, py < 100, x + (px - 28) * BODY.timer[0] / 78, y + (py - 51) * h / 259, 'photo');
      }
      const type = Number(t.num) % 10;
      const offset = type === 6 ? 10 : type === 8 ? 26 : 18;
      return label(t, type === 5, x + BODY.timer[0] + 36 * (Math.floor(Number(t.num) / 10) - 2) + offset,
        y + h * (type === 5 ? .12 : .88), 'aux');
    });
    if (d.kind === 'plc') {
      const tx = px => x + (px - plcCrop[0]) * w / plcCrop[2];
      const ty = py => y + (py - plcCrop[1]) * h / plcCrop[3];
      return d.top.map((t, i) => label(t, true, tx(plcTerminalX(i)), ty(371), 'photo'))
        .concat(d.bot.map((t, i) => label(t, false, tx(plcOutputX(i, d.bot.length)), ty(612), 'photo')));
    }
    return d.top.map((t, i) => label(t, true, x + w * (i + .5) / d.top.length, y + 17))
      .concat(d.bot.map((t, i) => label(t, false, x + w * (i + .5) / d.bot.length, y + h - 17)));
  }
  const termKind = n => (/^A\d$/.test(n) ? 'coil' : /^\d$/.test(n) ? 'main' : 'aux');
  /* kontaktör / termik röle gövdesi: çıkıntılı klemens blokları, tel girişi, metal vidalar, numara baskısı, gölge */
  function housing(d) {
    const { x, y, w, h } = d; let g = '';
    g += `<rect class="c-shadow" x="${x + 5}" y="${y + 8}" width="${w}" height="${h}" rx="7"/>`;
    g += `<rect class="c-body" x="${x}" y="${y}" width="${w}" height="${h}" rx="7"/>`;
    g += `<path class="c-edge" d="M${x + 2.5} ${y + 10}V${y + h - 10}"/><path class="c-edge2" d="M${x + w - 2.5} ${y + 10}V${y + h - 10}"/>`;
    const blocks = [[y + 3, 36, true], [y + h - 39, 36, false]];
    blocks.forEach(([b0, bh, up]) => {
      g += `<rect class="c-block" x="${x + 4}" y="${b0}" width="${w - 8}" height="${bh}" rx="3"/>`;
      g += `<rect class="c-lip" x="${x + 4}" y="${up ? b0 : b0 + bh - 4}" width="${w - 8}" height="4" rx="2"/>`;
      g += `<path class="c-drop" d="M${x + 5} ${up ? b0 + bh + 1 : b0 - 1}h${w - 10}"/>`;
    });
    termLayout(d).forEach((it, i) => {
      const { t, up, x: tx, y: cy } = it; const r = termKind(t.num) === 'main' ? 7 : 5.3;
      g += `<rect class="c-cav" x="${tx - r - 1.5}" y="${up ? cy - r - 8 : cy + r}" width="${2 * r + 3}" height="8" rx="2"/>`;
      g += `<rect class="c-clamp" x="${tx - r - 2}" y="${cy - r - 2}" width="${2 * r + 4}" height="${2 * r + 4}" rx="2.5"/>`;
      g += `<circle class="c-sshadow" cx="${tx + 1}" cy="${cy + 1.4}" r="${r}"/><circle class="c-screw" cx="${tx}" cy="${cy}" r="${r}"/>`;
      const a = ((i * 41 + (up ? 0 : 23)) % 90) * Math.PI / 180, sl = r * 0.78;
      g += `<path class="c-slot" d="M${tx - sl * Math.cos(a)} ${cy - sl * Math.sin(a)}L${tx + sl * Math.cos(a)} ${cy + sl * Math.sin(a)}M${tx + sl * Math.sin(a)} ${cy - sl * Math.cos(a)}L${tx - sl * Math.sin(a)} ${cy + sl * Math.cos(a)}"/>`;
      g += `<text class="c-num" x="${tx}" y="${cy - r - (up ? 2.5 : 5)}" text-anchor="middle">${e(t.num)}</text>`;
    });
    return g;
  }

  function contactorMark(d, num) {
    const pole = Number(num);
    if (d.power && pole >= 1 && pole <= 6) return num + '/' + (pole % 2 ? 'L' : 'T') + Math.ceil(pole / 2);
    if (/^\d+[348]$/.test(num)) return num + ' NO';
    if (/^\d+[126]$/.test(num)) return num + ' NC';
    return num;
  }

  function photoFace(d, crop, contents, width = d.w) {
    return `<svg x="${d.x}" y="${d.y}" width="${width}" height="${d.h}" viewBox="${crop.join(' ')}" preserveAspectRatio="none">${contents}</svg>`;
  }

  function breakerBody(d) {
    const three = d.kind === 'mcb3';
    const crop = three ? breakerCrop : [55, 46, 252, 1240];
    const poles = three ? [181, 442, 702] : [181];
    return photoFace(d, crop, `<use href="#ref-breaker"/>
      <rect x="105" y="338" width="196" height="48" fill="#c1c6c3"/>
      ${three ? '' : `<rect x="103" y="397" width="158" height="66" fill="#c1c6c4"/><text x="111" y="450" font-size="56" font-weight="800" fill="#242929">${e(d.rating || 'C6')}</text>`}
      <g data-act="${three ? 'f1' : 'fuse:' + e(d.id)}">
        ${poles.map(x => `<rect class="face-switch-hit" x="${x - 120}" y="730" width="240" height="334"/>
        <g class="photo-breaker-on">
          <rect x="${x - 70}" y="770" width="140" height="171" rx="7" fill="#293339"/>
          <rect x="${x - 117}" y="800" width="234" height="132" rx="12" fill="#435055" stroke="#263238" stroke-width="8"/>
          <rect x="${x - 70}" y="956" width="140" height="51" rx="4" fill="#b22f2c"/>
          <text x="${x}" y="994" text-anchor="middle" font-size="35" font-weight="800" fill="white">I.ON</text>
        </g>`).join('')}
      </g>`);
  }

  function contactorBody(d) {
    let art = photoFace(d, contactorCrop, `<g clip-path="url(#ref-contactor-outline)">
      <use href="#ref-contactor"/>
      <rect x="61" y="682" width="166" height="45" fill="#555e63"/>
      ${d.volt && d.volt !== 230 ? `<rect x="600" y="732" width="152" height="39" fill="#4d565a"/><text x="748" y="762" text-anchor="end" font-size="32" font-weight="800" fill="#eceeed">${e(d.volt)} V AC</text>` : ''}
      <rect class="photo-contactor-on" x="361" y="755" width="91" height="54" rx="7" fill="#64bf77"/>
    </g>`, BODY.contactor[0]);
    auxiliaryColumns(d).forEach((_, i) => {
      const ax = d.x + BODY.contactor[0] + i * 29, ay = d.y + d.h * .27;
      art += `<rect class="c-block" x="${ax}" y="${ay}" width="29" height="${d.h * .66}" rx="4"/>`;
    });
    for (const it of termLayout(d)) {
      const mark = contactorMark(d, it.t.num);
      if (it.row !== 'aux') {
        art += `<g><title>${e(mark)}</title></g>`;
        continue;
      }
      art += screw(it.x, it.y) + `<text class="ct-mark" x="${it.x}" y="${it.y + (it.up ? -13 : 17)}" text-anchor="middle">${e(mark)}</text>`;
    }
    return art;
  }

  function thermalBody(d) {
    return photoFace(d, thermalCrop, `<g clip-path="url(#ref-thermal-outline)">
      <use href="#ref-panel"/>
      <rect x="884" y="207" width="24" height="8" fill="#2a3234"/>
      <rect class="face-switch-hit" data-act="threset:${e(d.name)}" x="908" y="200" width="23" height="24"><title>Termik reset</title></rect>
      <rect class="face-switch-hit" data-act="thtest:${e(d.name)}" x="907" y="225" width="23" height="23"><title>Termik test</title></rect>
      <circle class="photo-thermal-trip" cx="917" cy="235" r="6" fill="#ff6b58"/>
    </g>`);
  }

  function timerBody(d) {
    const sx = BODY.timer[0] / timerCrop[2], sy = d.h / timerCrop[3];
    d.dial = [d.x + (67 - 28) * sx, d.y + (175 - 51) * sy];
    let art = photoFace(d, timerCrop, `<use href="#ref-timer"/>
      <rect x="36" y="85" width="39" height="13" fill="#c3c8bf"/>
      <rect x="57" y="197" width="28" height="13" fill="#c7cbc3"/>
      <text x="69" y="207" text-anchor="middle" font-size="8" font-weight="700" fill="#253034">${e(d.preset)} s</text>
      <rect x="77" y="101" width="21" height="13" fill="#bdc4b9"/>
      <text x="97" y="110" text-anchor="end" font-size="7" font-weight="700" fill="#253034">${d.mode === 'off' ? 'TOF' : 'TON'}</text>
      <circle class="timer-photo-led pwr" cx="51.5" cy="134.5" r="3.2"/>
      <circle class="timer-photo-led out" cx="76.7" cy="134.5" r="3.2"/>`, BODY.timer[0]);
    for (const { t, x, y, up, row } of termLayout(d)) {
      if (row === 'aux') {
        art += `<rect class="c-block" x="${x - 8}" y="${y - 11}" width="16" height="22" rx="3"/>`;
        art += screw(x, y) + `<text class="ct-mark" x="${x}" y="${y + (up ? -13 : 17)}" text-anchor="middle">${e(t.num)}</text>`;
      } else {
        // Referanstaki sabit tel uçlarının yerine modelin kendi uçları çizilir.
        art += `<rect class="timer-terminal-seat" x="${x - 7}" y="${y - 8}" width="14" height="16" rx="2"/>` + screw(x, y);
      }
    }
    return art + '<path class="tprog" d=""/>';
  }

  function plcBody(d) {
    const screwAt = (x, y) => `<circle class="plc-photo-well" cx="${x}" cy="${y}" r="10.5"/>
      <circle class="plc-photo-screw" cx="${x}" cy="${y}" r="6.8"/>
      <path class="plc-photo-slot" d="M${x - 3.7} ${y}h7.4m-3.7 -3.7v7.4"/>`;
    const mark = (x, y, text) => `<text class="plc-photo-label" x="${x}" y="${y}" text-anchor="middle">${e(text)}</text>`;
    const led = (x, y, attr) => `<rect class="plc-led plc-photo-led" ${attr} x="${x - 5}" y="${y}" width="10" height="7" rx="1"/>`;
    let art = `<g clip-path="url(#ref-plc-outline)">
      <use href="#ref-plc"/>
      <rect class="plc-photo-band" x="1292" y="352" width="379" height="52" rx="4"/>
      <rect class="plc-photo-band" x="1419" y="575" width="250" height="61" rx="4"/>
      <rect x="1304" y="545" width="72" height="18" fill="#7692a0"/>
      <rect x="1305" y="513" width="115" height="16" fill="#7692a0"/>
      <text x="1309" y="525" class="plc-photo-label">CPU 8DI / ${d.nDQ}DQ</text>`;
    d.top.forEach((t, i) => {
      const x = plcTerminalX(i);
      art += screwAt(x, 371) + mark(x, 400, t.num);
      if (i >= plcSupply.length) art += led(x, 440, 'data-di="' + (i - plcSupply.length) + '"');
    });
    d.bot.forEach((t, i) => {
      const x = plcOutputX(i, d.bot.length);
      const q = /^Q0\.(\d)$/.exec(t.num);
      art += screwAt(x, 612) + mark(x, 589, t.num);
      if (q) art += led(x, 536, 'data-dq="' + q[1] + '"');
    });
    return photoFace(d, plcCrop, art + led(1310, 441, 'data-run="1"') + '</g>');
  }

  function motorFace(x, y) {
    return photoFace({ x, y, w: 258, h: 102 }, [290, 1264, 275, 108],
      `<g clip-path="url(#ref-motor-outline)"><use href="#ref-plc"/>
          <rect x="423" y="1280" width="37" height="11" fill="#c4c5be"/>
        </g>`);
  }
  function proxFace(x, y) {
    return photoFace({ x, y, w: 80, h: 25 }, [754, 1247, 142, 40],
      '<g clip-path="url(#ref-prox-outline)"><use href="#ref-plc"/><rect x="800" y="1260" width="77" height="16" fill="#a6aeb0"/></g>');
  }

  function drawDevice(d, M, ends, noWires, RT) {
    const { x, y, w, h } = d; const pcol = M.pcol;
    let s = `<g class="dev d-${d.kind} pal-${palOf(d)}" data-key="${e(d.key)}" data-info="dev:${e(d.key)}">`;
    const pos = (L, i) => x + w * (i + 0.5) / L.length; const ty = y + 17, by = y + h - 17;
    let wires = '', leads = '';
    if (!noWires) {
      const terminals = termLayout(d);
      for (const up of [true, false]) {
        const side = terminals.filter(it => it.up === up).sort((a, b) => a.routeX - b.routeX);
        side.forEach(({ t, x: tx, y: cy, routeX }, i) => {
          if (!t.net) return;
          const rk = (d.row | 0) + (up ? 0 : 1);
          const ductY = DUCTS[rk][up ? 1 : 0];
          const level = i % (d.kind === 'plc' ? 3 : 2);
          const labelY = up ? y - 18 - level * 17 : y + h + 12 + level * 17;
          const edgeY = up ? y + 2 : y + h - 2;
          const sign = up ? -1 : 1;
          const tip = cy + 5 * sign;
          const terminalPath = routeX === tx ? [[tx, edgeY], [tx, tip]]
            : [[routeX, edgeY], [routeX, cy + sign * 20], [tx, cy + sign * 11], [tx, tip]];
          wires += ductLead(t.net, routeX, edgeY, ductY, rk, pcol, RT, ferrule(routeX, labelY, t.net, t.num));
          leads += wireSeg(terminalPath, t.net, pcol, ' port-lead', 12) + '</g>';
          ends(t.net, d.tag + ':' + t.num, tx, cy, ['contactor', 'thermal', 'mcb1', 'mcb3', 'timer', 'plc'].includes(d.kind));
        });
      }
    }
    const dark = ['mpcb', 'rcd'].includes(d.kind);
    if (d.kind === 'plc') s += plcBody(d);
    else if (d.kind === 'contactor' && !d.auxRelay) s += contactorBody(d);
    else if (d.kind === 'thermal') s += thermalBody(d);
    else if (d.kind === 'timer') s += timerBody(d);
    else if (d.kind === 'mcb1' || d.kind === 'mcb3') s += breakerBody(d);
    else if (dark) s += housing(d);
    else {
      s += `<rect class="body lt" x="${x}" y="${y}" width="${w}" height="${h}" rx="6"/>`;
      s += `<rect class="tstrip lt" x="${x + 3}" y="${y + 3}" width="${w - 6}" height="30" rx="3"/><rect class="tstrip lt" x="${x + 3}" y="${y + h - 33}" width="${w - 6}" height="30" rx="3"/>`;
      d.top.forEach((t, i) => (s += screw(pos(d.top, i), ty) + `<text class="tn" x="${pos(d.top, i)}" y="${ty + 15.5}" text-anchor="middle">${e(t.num)}</text>`));
      d.bot.forEach((t, i) => (s += screw(pos(d.bot, i), by) + `<text class="tn" x="${pos(d.bot, i)}" y="${by - 9.5}" text-anchor="middle">${e(t.num)}</text>`));
    }
    const cx = x + w / 2, cy = y + h / 2;
    if (d.auxRelay && d.newBody) {
      s += PL.DeviceArt.svg('role', x + 3, y + 24, w - 6, h - 48, { connectors: false });
    } else if (d.auxRelay) {
      s += `<rect class="aux-relay" x="${cx - 20}" y="${cy - 30}" width="40" height="60" rx="4"/>`
        + `<text class="pbt" x="${cx}" y="${cy + 18}" text-anchor="middle">RÖLE</text>`
        + `<circle class="aux-relay-led" cx="${cx}" cy="${cy - 9}" r="5"/>`;
    } else if (d.kind === 'mpcb') {
      s += `<rect class="face" x="${x + 6}" y="${cy - 36}" width="${w - 12}" height="72" rx="4"/>`;
      s += `<g class="knob" data-act="mpcb:${e(d.name)}"><circle class="kn-b" cx="${cx - 16}" cy="${cy}" r="22"/><rect class="kn-h" x="${cx - 20}" y="${cy - 19}" width="8" height="38" rx="3"/></g>`;
      s += `<text class="lvt dk" x="${cx - 16}" y="${cy + 33}" text-anchor="middle">0 · I</text>`;
      s += `<circle class="dial" cx="${cx + 26}" cy="${cy - 8}" r="11"/><path class="dial-n" d="M${cx + 26} ${cy - 8}l6 -6"/><text class="rt" x="${cx + 26}" y="${cy + 18}" text-anchor="middle">${e(d.rating)}</text>`;
    } else if (d.kind === 'rcd') {
      s += `<rect class="face" x="${x + 4}" y="${cy - 34}" width="${w - 8}" height="70" rx="3"/>`;
      s += `<g class="lever rcdlv" data-act="rcd:reset"><rect class="lv-slot" x="${x + 8}" y="${cy - 26}" width="${w - 50}" height="40" rx="3"/><rect class="lv" x="${x + 10}" y="${cy - 24}" width="${w - 54}" height="16" rx="2"/><text class="lvt" x="${x + 8 + (w - 50) / 2}" y="${cy - 13}" text-anchor="middle">I-ON</text></g>`;
      s += `<g data-act="rcd:test"><rect class="pb blue" x="${x + w - 36}" y="${cy - 22}" width="26" height="22" rx="3"/><text class="pbt" x="${x + w - 23}" y="${cy - 7}" text-anchor="middle">T</text></g>`;
      s += `<text class="rt" x="${cx}" y="${cy + 28}" text-anchor="middle">RCD ${e(d.rating)}</text>`;
    } else if (d.kind === 'trafo') {
      s += `<rect class="face dkf" x="${x + 8}" y="${cy - 32}" width="${w - 16}" height="64" rx="3"/>`;
      for (let i = 0; i < 3; i++) { const bx = x + w * (i + 0.5) / 3; s += `<ellipse class="tcore" cx="${bx}" cy="${cy - 8}" rx="9" ry="14"/><ellipse class="tcore" cx="${bx}" cy="${cy - 8}" rx="4" ry="8"/>`; }
      s += `<text class="rt inv" x="${cx}" y="${cy + 24}" text-anchor="middle">OTO TRAFO ${e(d.rating)}</text>`;
    } else if (d.kind === 'lamp' && d.part.newBody && !d.horn) {
      const color = Object.hasOwn(LAMPC, d.part.color) ? d.part.color : 'white';
      s += `<g class="lamp-photo ${color}" style="--lc:${LAMPC[color]}"><circle class="lamp-photo-glow" cx="${cx}" cy="${cy}" r="19"/>`
        + PL.DeviceArt.svg('sinyal-lambasi', cx - 33, cy - 33, 66, 66) + '</g>';
    } else if (d.kind === 'lamp') {
      const k = d.horn ? 'horn' : (PL.LAMP && PL.LAMP[d.part.color] ? d.part.color : 'white'); const col = LAMPC[k]; const R = 15;
      let rays = ''; for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6, r0 = 25, r1 = i % 2 ? 31 : 36; rays += `M${(cx + r0 * Math.cos(a)).toFixed(1)} ${(cy + r0 * Math.sin(a)).toFixed(1)}L${(cx + r1 * Math.cos(a)).toFixed(1)} ${(cy + r1 * Math.sin(a)).toFixed(1)}`; }
      s += `<g class="lampg" style="--lc:${col}"><circle class="lamp-halo" cx="${cx}" cy="${cy}" r="58" fill="url(#g-lh-${k})"/><path class="lamp-rays" d="${rays}"/>`
        + `<circle class="bz-sh" cx="${cx + 1.5}" cy="${cy + 2.5}" r="22"/><circle class="bz-o" cx="${cx}" cy="${cy}" r="22"/><circle class="bz-i" cx="${cx}" cy="${cy}" r="18"/>`
        + `<circle cx="${cx}" cy="${cy}" r="${R}" fill="url(#g-lo-${k})"/><circle class="lens-on" cx="${cx}" cy="${cy}" r="${R}" fill="url(#g-ln-${k})"/>`
        + `<path class="lens-facet" d="M${cx - R + 2} ${cy}H${cx + R - 2}M${cx} ${cy - R + 2}V${cy + R - 2}"/>`
        + (d.horn ? `<path class="hornp" d="M${cx - 7} ${cy - 5}h4.5l7-6v22l-7-6h-4.5z"/>` : '')
        + `<path class="lens-spec" d="M${cx - 11} ${cy - 3}a12 12 0 0 1 12 -9a14 11 0 0 0 -12 9z"/><ellipse class="lens-dot" cx="${cx - 7}" cy="${cy - 8.5}" rx="2.6" ry="1.7" transform="rotate(-35 ${cx - 7} ${cy - 8.5})"/><path class="lens-rim" d="M${cx - 10} ${cy + 9}a13 13 0 0 0 20 0"/></g>`;
    }
    const photo = ['contactor', 'thermal', 'mcb1', 'mcb3', 'timer', 'plc'].includes(d.kind);
    s += photo
      ? `<text class="dtag photo-tag" x="${x - (d.kind === 'contactor' ? 26 : 6)}" y="${y + h / 2}" text-anchor="end">${e(d.tag)}</text>`
      : `<text class="dtag" x="${x + w / 2}" y="${y - 7}" text-anchor="middle">${e(d.tag)}</text>`;
    return { svg: wires + s + leads + '</g>' };
  }

  function render(c) { return renderModel(model(c)); }

  function fieldDevicePhoto(f, x, y, red) {
    if (!f.newBody || f.sw || f.solenoid || f.lamp || f.socket) return '';
    const sensor = f.kind === 'cap' ? 'kapasitif-sensor' : f.kind === 'float' ? 'flator' : '';
    if (f.ls && f.kind && !sensor) return '';
    const [id, cls, action] = f.ls ? [sensor || 'limit-switch', 'lsh', 'ls']
      : f.estop ? ['acil-stop-butonu', 'esh', 'sw']
      : f.sel ? ['secici-anahtar', 'selh', 'sel']
      : ['kumanda-butonlari', red ? 'pbh stop' : 'pbh', 'btn'];
    const positions = String(f.label || 'El/0/Oto').split('/');
    const caption = f.sel
      ? [1, 0, 2].map((p, i) => `<text class="bht dk photo-position pos-${p}" x="${x + (i - 1) * 27}" y="${y + 26}" text-anchor="middle">${e(positions[i] || ['I', '0', 'II'][i])}</text>`).join('')
      : `<text class="bht dk" x="${x}" y="${y + 26}" text-anchor="middle">${e(f.label || '')}</text>`;
    return `<g class="${cls} field-photo" data-act="${action}:${e(f.name)}"><title>${e(f.label || f.tag)}</title>`
      + `<rect x="${x - 34}" y="${y - 41}" width="68" height="84" rx="6" fill="transparent"/>`
      + PL.DeviceArt.svg(id, x - 32, y - 43, 64, 64, { movingHandle: f.sel }) + caption + '</g>';
  }
  function renderModel(M) {
    const mode = wireMode(); LIVE = mode === 'real-live'; REAL = mode !== 'simple';
    M.c = M.c || {}; setGeo(M); const { plateR } = layout(M); const RT = REAL ? plan(M, plateR, 20) : null;
    const ends = Object.create(null), ports = [];
    const add = (net, label, x, y, screwHead = false) => {
      if (!net) return;
      (ends[net] ||= []).push(label);
      if (x != null && y != null) ports.push({ net, label, x, y, screwHead });
    };
    let back = '', field = '';
    const W0 = 20;
    // pano sacı, kanallar, raylar
    back += `<rect class="plate" x="${W0}" y="22" width="${plateR - W0}" height="${PLATE_B - 22}" rx="10"/>`;
    back += `<rect x="${W0}" y="22" width="${plateR - W0}" height="${PLATE_B - 22}" rx="10" fill="url(#pano-back-pattern)"/>`;
    for (const [x, y] of [[W0 + 14, 36], [plateR - 14, 36], [W0 + 14, PLATE_B - 14], [plateR - 14, PLATE_B - 14]]) back += `<circle class="hole" cx="${x}" cy="${y}" r="5"/>`;
    const duct = (y0, y1) => {
      let s = `<rect class="duct" x="${W0 + 12}" y="${y0}" width="${plateR - W0 - 24}" height="${y1 - y0}" rx="3"/>`;
      let teeth = ''; for (let x = W0 + 18; x < plateR - 16; x += 9) teeth += `M${x} ${y0}v7M${x} ${y1}v-7`;
      return s + `<path class="teeth" d="${teeth}"/><rect class="duct-l main-duct-lid" x="${W0 + 12}" y="${y0 + 14}" width="${plateR - W0 - 24}" height="${y1 - y0 - 28}"/>`;
    };
    const rail = y => {
      let s = `<rect class="rail" x="${W0 + 12}" y="${y - 19}" width="${plateR - W0 - 24}" height="38" rx="2"/><rect class="rail-in" x="${W0 + 12}" y="${y - 12}" width="${plateR - W0 - 24}" height="24"/>`;
      for (let x = W0 + 40; x < plateR - 50; x += 46) s += `<rect class="slot" x="${x}" y="${y - 4}" width="26" height="8" rx="4"/>`;
      return s;
    };
    back += RYS.map(rail).join('') + rail(KY);
    let dev = '';
    for (const d of M.rail) dev += drawDevice(d, M, add, false, RT).svg;
    // klemensler
    let kl = '';
    for (const s of M.strips) {
      kl += `<text class="dtag" data-info="strip:${e(s.tag)}" x="${s.x - 6}" y="${KY + 4}" text-anchor="end">${s.tag}</text>`;
      s.terms.forEach((t, i) => {
        const x0 = t.x - KW / 2;
        kl += ductLead(t.net, t.x, KY - 46, MIDD[1], 'mid', M.pcol, RT,
          ferrule(t.x, KY - 70 - (i % 2) * 17, t.net, t.label));
        kl += `<rect class="kb k-${t.net === 'N' ? 'n' : t.net === 'PE' ? 'pe' : t.out === 'box' ? 'c' : 'g'}" data-info="strip:${e(s.tag)}:${e(t.label)}" x="${x0 + 1}" y="${KY - 56}" width="${KW - 2}" height="112" rx="3"/>`;
        kl += screw(t.x, KY - 46) + screw(t.x, KY + 46) + `<text class="kt" transform="translate(${t.x + 3.5} ${KY}) rotate(-90)" text-anchor="middle">${e(t.label)}</text>`;
        add(t.net, s.tag + ':' + t.label + ' (üst)', t.x, KY - 46);
        if (t.out !== 'box') add(t.net, s.tag + ':' + t.label + ' (alt)', t.x, KY + 46);
      });
    }
    // saha: besleme, motor, buton kutusu
    let maxY = PLATE_B + 20; let maxX = plateR;
    const sup = M.strips.find(s => s.tag === '-X0');
    sup.terms.forEach((t, i) => {
      const yb = PLATE_B + 70 + (i % 2) * 22;
      add(t.net, 'Besleme:' + t.label, t.x, yb);
      field += wireSeg([[t.x, KY + 46], [t.x, yb]], t.net, M.pcol) + '</g>' + `<path class="arrow" d="M${t.x - 6} ${yb + 2}l6 -12l6 12z"/><text class="sup" x="${t.x}" y="${yb + 18}" text-anchor="middle">${e(t.label)}</text>`;
      maxY = Math.max(maxY, yb + 24);
    });
    let motorX1 = 0;
    const motorStrips = M.strips.filter(s => s.terms.some(t => t.out === 'motor'));
    motorStrips.forEach(mst => {
      const motor = mst.motor || { ...M.motor, name: 'M1' };
      const tb = PLATE_B + 60; const xs = mst.terms.map(t => t.x);
      const bx0 = xs[0] - 16, bx1 = xs[xs.length - 1] + 16;
      mst.terms.forEach(t => {
        add(t.net, '-' + motor.name + ':' + t.label, t.x, tb + 18);
        field += wireSeg([[t.x, KY + 46], [t.x, tb + 18]], t.net, M.pcol) + '</g>';
      });
      field += `<rect class="m-shadow" x="${bx0 + 5}" y="${tb + 7}" width="${bx1 - bx0}" height="66" rx="6"/><rect class="mbox" x="${bx0}" y="${tb}" width="${bx1 - bx0}" height="66" rx="6"/><rect class="mb-cav" x="${bx0 + 5}" y="${tb + 5}" width="${bx1 - bx0 - 10}" height="56" rx="3"/>${[[bx0 + 8, tb + 8], [bx1 - 8, tb + 8], [bx0 + 8, tb + 58], [bx1 - 8, tb + 58]].map(q => `<circle class="c-screw" cx="${q[0]}" cy="${q[1]}" r="3"/><path class="c-slot" d="M${q[0] - 2} ${q[1]}h4"/>`).join('')}<rect class="mb-gland" x="${(bx0 + bx1) / 2 - 9}" y="${tb + 64}" width="18" height="9" rx="2"/>`;
      const mlab = l => ({ U: 'U1', V: 'V1', W: 'W1' }[l] || l);
      const top = motor.sd ? mst.terms.slice(0, 3).concat(mst.terms.slice(-1)) : mst.terms;
      top.forEach(t => (field += screw(t.x, tb + 18) + `<text class="tn sm" x="${t.x + 7.5}" y="${tb + 9}">${e(mlab(t.label))}</text>`));
      if (motor.sd) mst.terms.slice(3, 6).forEach(t => (field += screw(t.x, tb + 18) + `<text class="tn sm" x="${t.x + 7.5}" y="${tb + 9}">${e(t.label)}</text>`));
      else {
        // 400 V üçgen bağlantı köprüleri: U1-W2, V1-U2, W1-V2
        const lx = xs.slice(0, 3); const ly = tb + 50;
        field += lx.map(x => `<path class="bridge" d="M${x} ${tb + 18}V${ly}"/>`).join('');
        field += lx.map((x, i) => screw(x, ly) + `<text class="tn sm" x="${x + 7.5}" y="${ly + 14}">${['W2', 'U2', 'V2'][i]}</text>`).join('');
      }
      const mcx = (bx0 + bx1) / 2, my = tb + 66;
      const art = motorFace(mcx - 131, my + 4);
      field += `<g class="motor-v" data-motor="${e(motor.name)}" ${M.pw && M.pw.rcd ? 'data-act="leak:1"' : 'data-info="motor:' + e(motor.name) + '"'}>
        ${art}
        <g class="m-rot" transform="translate(${mcx - 134} ${my + 48})"><circle class="m-disc" r="8"/><path class="m-key" d="M0 -7V0"/></g>
        <text class="mrun motor-photo-rpm" x="${mcx + 17}" y="${my + 120}" text-anchor="middle">0 d/d</text>
      </g>`;
      field += `<text class="dtag" data-info="motor:${motor.name}" x="${bx1 + 10}" y="${tb + 38}">-${motor.name}</text><g class="infoic" data-info="motor:${motor.name}" role="button" aria-label="Motor ayrıntıları"><circle cx="${bx1 + 52}" cy="${tb + 33}" r="8.5"/><text x="${bx1 + 52}" y="${tb + 37}" text-anchor="middle">i</text></g>`;
      motorX1 = mcx + 146; maxY = Math.max(maxY, my + 127); maxX = Math.max(maxX, motorX1);
      if (!mst.motor) M.motorCx = mcx;
    });
    // saha kutuları: buton kutusu ve (varsa) sınır anahtarları
    const kst = M.strips.find(s => s.tag === '-X1');
    const groups = [{ title: 'Buton kutusu', devs: M.field.filter(f => !f.ls && !f.solenoid) }, { title: 'Saha valfleri', devs: M.field.filter(f => f.solenoid) }, { title: M.c.scene && M.c.scene.type === 'tank' ? (M.c.scene.style === 'air' ? 'Tank · basınç şalteri' : M.c.scene.style === 'heat' ? 'Fırın · termostat' : M.c.scene.style === 'transfer' ? 'Depolar · şamandıralar' : 'Depo · şamandıralar') : M.c.scene && M.c.scene.type === 'door' ? 'Kapı · sınır anahtarları' : 'Sınır anahtarları', devs: M.field.filter(f => f.ls), ls: true }].filter(g => g.devs.length);
    let prevR = motorX1;
    for (const G of groups) {
      const nets = new Set(G.devs.flatMap(f => f.blocks.flatMap(b => [b.na, b.nb]).concat((f.terminals || []).map(t => t.net))));
      const terms = kst ? kst.terms.filter(t => nets.has(t.net)) : [];
      const BW = 46; let bw = 40;
      G.devs.forEach(f => { f.w = Math.max(76, (f.terminals ? f.terminals.length : f.blocks.length) * BW + 20); bw += f.w + 18; });
      bw = Math.max(bw, 200);
      const center = terms.length ? (terms[0].x + terms[terms.length - 1].x) / 2 : plateR - bw / 2;
      const bx = Math.max(center - bw / 2, prevR + 24, W0 + 10);
      const gy = PLATE_B + 40, by0 = gy + 110;
      if (terms.length) {
        const n = terms.length; const gx = bx + bw / 2;
        terms.forEach((t, i) => {
          const off = (i - (n - 1) / 2) * 7;
          field += wireSeg([[t.x, KY + 46], [t.x, PLATE_B + 18], [gx + off, gy], [gx + off, by0 + 30]], t.net, M.pcol) + '</g>';
          add(t.net, '-X1:' + t.label + ' (alt) → ' + G.title.toLowerCase(), t.x, KY + 46);
        });
        const gw = Math.max(28, n * 8 + 16);
        field += `<rect class="gland" x="${gx - gw / 2}" y="${gy + 10}" width="${gw}" height="56" rx="10"/>`;
        for (let k = 0; k < 6; k++) field += `<path class="gl-r" d="M${gx - gw / 2} ${gy + 18 + k * 8}l${gw} -6"/>`;
      }
      const bh = 296;
      let box = `<rect class="box${G.ls ? ' lsbox' : ''}" x="${bx}" y="${by0}" width="${bw}" height="${bh}" rx="12"/><text class="boxt" x="${bx + bw / 2}" y="${by0 + bh + 16}" text-anchor="middle">${G.title}</text>`;
      box += `<rect class="duct" x="${bx + 14}" y="${by0 + 18}" width="${bw - 28}" height="30" rx="3"/><rect class="duct" x="${bx + 14}" y="${by0 + bh - 48}" width="${bw - 28}" height="30" rx="3"/>`;
      let fx = bx + 30;
      for (const f of G.devs) {
        const ty = by0 + 114, byy = by0 + bh - 76, hy = (ty + byy) / 2;
        const pos = i => fx + f.w / 2 + (i - (f.blocks.length - 1) / 2) * BW;
        let w = '', s = '';
        f.blocks.forEach((b, i) => {
          const x = pos(i);
          if (b.na) w += wireSeg([[x, by0 + 48], [x, ty]], b.na, M.pcol) + ferrule(x, ty - 24 - (i % 2) * 17, b.na, b.a) + '</g>';
          if (b.nb) w += wireSeg([[x, byy], [x, by0 + bh - 48]], b.nb, M.pcol) + ferrule(x, byy + 18 + (i % 2) * 17, b.nb, b.b) + '</g>';
          add(b.na, f.tag + ':' + b.a, x, ty); add(b.nb, f.tag + ':' + b.b, x, byy);
          const nc = b.t === 'btnNC' || b.t === 'lsnc' || b.t === 'estop';
          s += `<rect class="cblk ${nc ? 'nc' : 'no'}" x="${x - 17}" y="${ty - 10}" width="34" height="${byy - ty + 20}" rx="4"/>` + screw(x, ty) + screw(x, byy);
          s += `<text class="tn" x="${x + 14}" y="${ty + 3}">${e(b.a)}</text><text class="tn" x="${x + 14}" y="${byy + 3}">${e(b.b)}</text>`;
          s += `<text class="cbt" x="${x}" y="${byy - 14}" text-anchor="middle">${b.t === 'solenoid' ? 'BOBİN' : b.t === 'lamp' ? 'LAMBA' : nc ? 'NC' : 'NO'}</text>`;
        });
        if (f.terminals) f.terminals.forEach((t, i) => {
          const x = fx + 18 + i * BW;
          if (t.net) w += wireSeg([[x, by0 + 48], [x, ty]], t.net, M.pcol) + ferrule(x, ty - 24 - (i % 2) * 17, t.net, t.num) + '</g>';
          add(t.net, f.tag + ':' + t.num, x, ty);
          s += screw(x, ty) + '<text class="tn" x="' + (x + 8) + '" y="' + (ty + 4) + '">' + e(t.num) + '</text>';
        });
        const hx = fx + f.w / 2; const red = /stop|dur/i.test(f.label) || (f.blocks.every(b => b.t === 'btnNC'));
        const photo = fieldDevicePhoto(f, hx, hy, red);
        const glyph = f.kind === 'pressure' ? `<circle class="sg-d" cx="${hx}" cy="${hy - 32}" r="15"/><path class="sg-n" d="M${hx} ${hy - 32}L${hx + 8} ${hy - 40}"/><circle class="ls-p" cx="${hx}" cy="${hy - 32}" r="2.5"/>`
          : f.kind === 'temp' ? `<rect class="sg-d" x="${hx - 4}" y="${hy - 50}" width="8" height="30" rx="4"/><circle class="sg-b" cx="${hx}" cy="${hy - 18}" r="7"/><path class="sg-m" d="M${hx} ${hy - 18}V${hy - 42}"/>`
          : f.kind === 'prox' ? proxFace(hx - 40, hy - 44)
          : f.kind === 'cap' ? `<rect class="sg-d" x="${hx - 16}" y="${hy - 45}" width="32" height="22" rx="8"/><path class="sg-m" d="M${hx - 4} ${hy - 42}v15m8-15v15"/>`
          : f.kind === 'srr' ? `<path class="sg-m" d="M${hx - 12} ${hy - 46}V${hy - 14}M${hx} ${hy - 46}V${hy - 20}M${hx + 12} ${hy - 46}V${hy - 26}"/>`
          : f.kind === 'float' ? `<ellipse class="sg-d" cx="${hx}" cy="${hy - 30}" rx="17" ry="9"/><path class="ls-l" d="M${hx} ${hy - 21}V${hy - 6}"/>`
          : `<g class="ls-arm" style="transform-origin:${hx}px ${hy - 6}px"><path class="ls-l" d="M${hx} ${hy - 6}V${hy - 42}"/><circle class="ls-r" cx="${hx}" cy="${hy - 44}" r="8"/></g>`;
        if (photo) s += photo;
        else if (f.ls) s += `<g class="lsh" data-act="ls:${e(f.name)}"><rect class="ls-b" x="${hx - 22}" y="${hy - 20}" width="44" height="40" rx="5"/>${glyph}<circle class="ls-p" cx="${hx}" cy="${hy - 6}" r="5"/><text class="bht dk" x="${hx}" y="${hy + 13}" text-anchor="middle">${e((f.label || '').toUpperCase().slice(0, 10))}</text></g>`;
        else if (f.solenoid && f.newBody) s += `<g class="fcoil" data-lamp="${e(f.name)}">`
          + PL.DeviceArt.svg('selenoid-valf', hx - 42, hy - 46, 84, 84) + '</g>';
        else if (f.solenoid) s += `<g class="fcoil" data-lamp="${e(f.name)}"><rect class="pb blue" x="${hx - 20}" y="${hy - 14}" width="40" height="26" rx="4"/><text class="pbt" x="${hx}" y="${hy + 3}" text-anchor="middle">VALF</text></g>`;
        else if (f.lamp) { const col = PL.LAMP[f.color] || PL.LAMP.green; s += `<g class="flamp" data-lamp="${e(f.name)}" style="--lc:${col}"><circle class="fl-halo" cx="${hx}" cy="${hy}" r="46"/><circle class="bz" cx="${hx}" cy="${hy}" r="28"/><circle class="fl-lens" cx="${hx}" cy="${hy}" r="20"/><path class="fl-hl" d="M${hx - 13} ${hy - 4}a14 14 0 0 1 13 -11"/></g>`; }
        else if (f.estop) s += `<g class="esh" data-act="sw:${e(f.name)}"><circle class="es-b" cx="${hx}" cy="${hy}" r="31"/><circle class="es-m" cx="${hx}" cy="${hy}" r="25"/><path class="es-hl" d="M${hx - 15} ${hy - 11}a18 18 0 0 1 14 -9"/><text class="bht" x="${hx}" y="${hy + 4}" text-anchor="middle">STOP</text></g>`;
        else if (f.sel) { const lb = String(f.label || 'El/0/Oto').split('/'); s += `<g class="selh" data-act="sel:${e(f.name)}"><circle class="sw-b" cx="${hx}" cy="${hy}" r="27"/><g class="sel-k" style="transform-origin:${hx}px ${hy}px"><rect x="${hx - 6}" y="${hy - 24}" width="12" height="30" rx="5"/></g><text class="lvt dk" x="${hx - 33}" y="${hy - 20}" text-anchor="end">${e(lb[0] || '')}</text><text class="lvt dk" x="${hx}" y="${hy - 33}" text-anchor="middle">${e(lb[1] || '0')}</text><text class="lvt dk" x="${hx + 33}" y="${hy - 20}">${e(lb[2] || '')}</text></g>`; }
        else if (f.socket) s += `<g><circle class="sw-b" cx="${hx}" cy="${hy + 27}" r="25"/><circle class="ls-p" cx="${hx - 8}" cy="${hy + 27}" r="3"/><circle class="ls-p" cx="${hx + 8}" cy="${hy + 27}" r="3"/></g>`;
        else if (f.sw) s += `<g class="swh" data-act="sw:${e(f.name)}"><circle class="sw-b" cx="${hx}" cy="${hy}" r="25"/><rect class="sw-k" x="${hx - 6}" y="${hy - 22}" width="12" height="44" rx="5"/><text class="lvt dk" x="${hx - 30}" y="${hy - 22}">0</text><text class="lvt dk" x="${hx + 26}" y="${hy - 22}">1</text></g>`;
        else s += `<g class="pbh" data-act="btn:${e(f.name)}"><circle class="bz" cx="${hx}" cy="${hy}" r="28"/><circle class="bh ${red ? 'red' : 'green'}" cx="${hx}" cy="${hy}" r="21"/><text class="bht" x="${hx}" y="${hy + 4}" text-anchor="middle">${e((f.label || '').toUpperCase().slice(0, 7))}</text></g>`;
        s += `<text class="dtag" x="${hx}" y="${by0 + 70}" text-anchor="middle">${e(f.tag)}</text>` + `<g class="infoic" data-info="field:${e(f.name)}" role="button" aria-label="${e(f.tag)} ayrıntıları"><circle cx="${hx + 34}" cy="${by0 + 65}" r="8.5"/><text x="${hx + 34}" y="${by0 + 69}" text-anchor="middle">i</text></g>`;
        box += w + s; fx += f.w + 18;
      }
      field += box; maxY = Math.max(maxY, by0 + bh + 26); maxX = Math.max(maxX, bx + bw + 20); prevR = bx + bw;
    }
    const W = maxX + 20, H = maxY + 10;
    const markers = ports.map(({ net, label, x, y, screwHead }, i) =>
      `<g class="wire-port${screwHead ? ' screw-port' : ''}" data-net="${e(net)}" data-port="${i}" transform="translate(${x} ${y})"><title>Tel ${e(net)} → ${e(label)}</title><circle class="port-hit" r="9"/><circle class="port-ring" r="8.5"/><circle class="port-dot" r="3"/></g>`).join('');
    return { M, ends, ports, W, H, plateR, svg: back + DUCTS.map(q => duct(q[0], q[1])).join('') + (RT ? RT.svg(M.pcol) : '') + dev + kl + field + markers, real: REAL, RT, live: LIVE, consts: { TOPD, MIDD, RY, KY, PLATE_B, KW, DUCTS: DUCTS.map(q => q.slice()), RYS: RYS.slice() } };
  }

  /* ---------- canlı görünüm ---------- */
  class PanelView {
    constructor(host, o) {
      this.host = host; this.o = o || {}; this.angle = 0; this.view = null;
      host.classList.add('pano-wrap');
      this.info = document.createElement('div'); this.info.className = 'pano-info';
      this.ptrs = new Map(); this.pinch = null;
      if (this.o.controls) this.makeBar();
    }
    /* profesyonel araç çubuğu: yakınlaştır / uzaklaştır / sığdır / tam ekran */
    makeBar() {
      const I = d => `<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
      this.ico = { full: I('<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/>'), exit: I('<path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"/>') };
      const B = (cls, title, html, fn) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'pb-btn ' + cls; b.title = title; b.setAttribute('aria-label', title); b.innerHTML = html; b.addEventListener('click', ev => { ev.stopPropagation(); fn(); }); b.addEventListener('pointerdown', ev => ev.stopPropagation()); return b; };
      this.host.classList.add('pano-interactive');
      this.host.tabIndex = 0;
      const label = this.o.label || 'Pano';
      this.host.setAttribute('aria-label', `${label} görüntüleme alanı`);
      const bar = document.createElement('div'); bar.className = 'pano-bar'; bar.setAttribute('role', 'toolbar'); bar.setAttribute('aria-label', `${label} görünüm araçları`);
      this.zoomLbl = document.createElement('span');
      this.zoomLbl.className = 'pb-pct';
      this.zoomLbl.title = 'Yakınlaştırma oranı';
      this.zoomLbl.textContent = '100%';
      this.fsBtn = B('pb-fs', 'Tam ekran (F)', this.ico.full, () => this.toggleFull());
      bar.append(B('', 'Uzaklaştır (−)', I('<path d="M5 12h14"/>'), () => this.zoom(1 / 1.25)), this.zoomLbl, B('', 'Yakınlaştır (+)', I('<path d="M12 5v14M5 12h14"/>'), () => this.zoom(1.25)),
        Object.assign(document.createElement('span'), { className: 'pb-sep' }),
        B('pb-fit', 'Ekrana sığdır (0)', 'Sığdır', () => this.fit()));
      if (this.o.connections !== false) bar.append(B('pb-connections', 'Bağlantıları ara', 'Bağlantılar', () => this.showConnections()));
      bar.append(this.fsBtn);
      this.footer = document.createElement('div');
      this.footer.className = 'pano-footer';
      this.footer.append(this.info, bar);
      this.bar = bar;
      this.exitBtn = document.createElement('button'); this.exitBtn.type = 'button'; this.exitBtn.className = 'pano-exit'; this.exitBtn.innerHTML = this.ico.exit + '<span>Tam ekrandan çık</span><kbd>Esc</kbd>';
      this.exitBtn.addEventListener('click', () => this.toggleFull(false));
      this.fullscreen = this.o.fullscreen ?? root.UI.fullscreen(this.host, active => this.onFullscreenChange(active));
      this.host.addEventListener('keydown', ev => {
        if (ev.defaultPrevented || ev.ctrlKey || ev.metaKey || ev.altKey || ev.target.closest('dialog, [role=dialog], input, textarea, select, [contenteditable]')) return;
        const k = ev.key;
        if (k === '+' || k === '=') this.zoom(1.25);
        else if (k === '-' || k === '_') this.zoom(1 / 1.25);
        else if (k === '0') this.fit();
        else if (k.toLowerCase() === 'f' && !ev.repeat) this.toggleFull();
        else if (k === 'Escape' && this.isFull()) this.toggleFull(false);
        else if (k === 'Escape' && this.pinned) this.highlight(this.pinned, true);
        else if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(k)) {
          const distance = this.scale(this.svg.getBoundingClientRect()) * 48;
          if (k === 'ArrowLeft') this.vb[0] -= distance;
          if (k === 'ArrowRight') this.vb[0] += distance;
          if (k === 'ArrowUp') this.vb[1] -= distance;
          if (k === 'ArrowDown') this.vb[1] += distance;
          this.apply();
        } else return;
        ev.preventDefault();
      });
    }
    onFullscreenChange(active) {
      this.syncFullscreenControls();
      if (active) {
        this.fullscreenReturn = document.activeElement;
        this.host.focus({ preventScroll: true });
        this.restoreView = this.vb.slice();
        this.fit();
      } else {
        if (this.host.querySelector('.pi-ov')) root.PL.PanelInfo?.close();
        if (this.restoreView) { this.vb = this.restoreView; this.restoreView = null; this.apply(); }
        if (this.fullscreenReturn?.isConnected) this.fullscreenReturn.focus({ preventScroll: true });
      }
    }
    syncFullscreenControls() {
      if (!this.fsBtn) return;
      const active = this.isFull();
      const title = active ? 'Tam ekrandan çık (Esc)' : 'Tam ekran (F)';
      this.fsBtn.innerHTML = active ? this.ico.exit : this.ico.full;
      this.fsBtn.title = title;
      this.fsBtn.setAttribute('aria-label', title);
      this.fsBtn.setAttribute('aria-pressed', String(active));
      this.exitBtn.hidden = !active;
    }
    dispose() {
      this.connectionDialog?.close();
      if (this.host.querySelector('.pi-ov')) root.PL.PanelInfo?.close();
      if (!this.o.fullscreen) this.fullscreen?.dispose();
    }
    isFull() { return this.fullscreen?.isFull() || false; }
    toggleFull(force) { return this.fullscreen?.toggle(force); }
    updBar() { if (this.zoomLbl && this.full) this.zoomLbl.textContent = Math.round(this.full[2] / this.vb[2] * 100) + '%'; }
    mount(sim) {
      this.sim = sim; this.mountR(render(sim.c));
      this.pt = {}; const nm = netMap(sim.c);
      for (const [k, lab] of nm) if (!(lab in this.pt)) { const [x, y] = k.split(',').map(Number); this.pt[lab] = sim.nodeAt(x, y); }
    }
    mountR(r) {
      this.R = r;
      this.host.innerHTML = `<svg class="pano${r.real ? ' real' : ''}" viewBox="0 0 ${r.W} ${r.H}" role="img" aria-label="Otomatik pano görünümü"><defs><radialGradient id="pl-glow"><stop offset="0" stop-color="#fff" stop-opacity=".95"/><stop offset=".45" stop-color="var(--lc)"/><stop offset="1" stop-color="var(--lc)" stop-opacity=".25"/></radialGradient></defs>${r.svg}</svg>`;
      this.mountSvg(this.host.firstChild);
      this.devEls = {}; this.svg.querySelectorAll('.dev').forEach(g => (this.devEls[g.dataset.key] = g));
      this.valveEls = Object.fromEntries([...this.svg.querySelectorAll('.fcoil[data-lamp]')].map(g => [g.dataset.lamp, g]));
      this.btnEls = {}; this.svg.querySelectorAll('[data-act^="btn:"],[data-act^="sw:"],[data-act^="ls:"],[data-act^="sel:"]').forEach(g => (this.btnEls[g.dataset.act.split(':')[1]] = g));
      this.motorEls = [...this.svg.querySelectorAll('[data-motor]')].map(g => ({ rotor: g.querySelector('.m-rot'), rpm: g.querySelector('.mrun') }));
      this.rot = this.motorEls[0]?.rotor; this.mrun = this.motorEls[0]?.rpm;
      this.sig = '';
    }
    mountSvg(svg) {
      this.host.classList.remove('tracing');
      this.host.replaceChildren(svg);
      if (this.bar) {
        this.host.append(this.footer, this.exitBtn);
        this.syncFullscreenControls();
      } else this.host.append(this.info);
      this.svg = svg; this.vb = svg.getAttribute('viewBox').trim().split(/\s+/).map(Number); this.full = this.vb.slice();
      this.hl = null; this.pinned = null; this.restoreView = null;
      this.info.setAttribute('role', 'status');
      this.tracePrompt = this.o.hint || 'Kablonun üzerine gelerek uçlarını görün. Tıklayarak takibi sabitleyin.';
      this.info.textContent = this.tracePrompt;
      this.netEls = Object.create(null); this.svg.querySelectorAll('.cw, .wire-port').forEach(g => (this.netEls[g.dataset.net] = this.netEls[g.dataset.net] || []).push(g));
      this.updBar(); this.bind();
    }
    bind() {
      const svg = this.svg;
      const interactiveTarget = '[data-act],[data-net],[data-info]';
      let held = null, pan = null;
      this.ptrs.clear();
      this.pinch = null;
      const zoomAt = (event, factor) => {
        const r = svg.getBoundingClientRect();
        this.zoom(factor, event.clientX - r.left, event.clientY - r.top);
      };
      svg.addEventListener('dblclick', event => {
        if (!this.o.controls || event.target.closest(interactiveTarget)) return;
        zoomAt(event, event.shiftKey ? 1 / 1.8 : 1.8);
      });
      svg.addEventListener('pointerdown', event => {
        if (event.button > 1) return;
        if (this.o.controls) this.host.focus({ preventScroll: true });
        this.ptrs.set(event.pointerId, { x: event.clientX, y: event.clientY });
        // Keep click events on the control or wire while pointer events bubble to the panel.
        const captureTarget = event.target.closest(interactiveTarget) || svg;
        captureTarget.setPointerCapture?.(event.pointerId);
        if (this.ptrs.size === 2) {
          const [a, b] = [...this.ptrs.values()];
          this.pinch = { distance: Math.hypot(a.x - b.x, a.y - b.y) || 1, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
          if (held) { this.act(held.action, false); held = null; }
          pan = null;
          this.host.classList.remove('pano-dragging');
          return;
        }
        if (this.ptrs.size > 2) return;
        const navigation = event.button === 1;
        const action = !navigation && this.o.canOperate?.() !== false && event.target.closest('[data-act]');
        if (navigation || action) event.preventDefault();
        if (action) {
          const momentary = this.act(action.dataset.act, true);
          if (momentary) held = { action: momentary, pointer: event.pointerId };
          return;
        }
        pan = {
          pointer: event.pointerId, x: event.clientX, y: event.clientY, vb: this.vb.slice(), moved: false,
          net: navigation ? null : event.target.closest('[data-net]')?.dataset.net,
          info: navigation ? null : event.target.closest('[data-info]')?.dataset.info,
          navigation
        };
      });
      const up = event => {
        this.ptrs.delete(event.pointerId);
        if (this.ptrs.size < 2) this.pinch = null;
        if (held?.pointer === event.pointerId) { this.act(held.action, false); held = null; }
        if (pan?.pointer !== event.pointerId) return;
        if (!pan.moved && !pan.navigation && event.type === 'pointerup') {
          if (pan.net) this.highlight(pan.net, true);
          else if (pan.info) this.showInfo(pan.info);
          else if (this.pinned) this.highlight(this.pinned, true);
        }
        pan = null;
        this.host.classList.remove('pano-dragging');
      };
      ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(type => svg.addEventListener(type, up));
      svg.addEventListener('pointermove', event => {
        if (this.ptrs.has(event.pointerId)) this.ptrs.set(event.pointerId, { x: event.clientX, y: event.clientY });
        if (this.pinch && this.ptrs.size === 2) {
          const [a, b] = [...this.ptrs.values()];
          const distance = Math.hypot(a.x - b.x, a.y - b.y) || 1;
          const x = (a.x + b.x) / 2, y = (a.y + b.y) / 2;
          zoomAt({ clientX: this.pinch.x, clientY: this.pinch.y }, distance / this.pinch.distance);
          const k = this.scale(svg.getBoundingClientRect());
          this.vb[0] -= (x - this.pinch.x) * k;
          this.vb[1] -= (y - this.pinch.y) * k;
          this.apply();
          this.pinch = { distance, x, y };
          return;
        }
        if (pan?.pointer === event.pointerId) {
          const dx = event.clientX - pan.x, dy = event.clientY - pan.y;
          if (!pan.moved && Math.hypot(dx, dy) <= 5) return;
          pan.moved = true;
          this.host.classList.add('pano-dragging');
          const k = this.scale(svg.getBoundingClientRect());
          this.vb[0] = pan.vb[0] - dx * k;
          this.vb[1] = pan.vb[1] - dy * k;
          this.apply();
          return;
        }
        if (event.pointerType === 'mouse') this.highlight(event.target.closest('[data-net]')?.dataset.net || null);
      });
      svg.addEventListener('pointerleave', () => this.highlight(null));
      svg.addEventListener('wheel', event => {
        event.preventDefault();
        const units = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? svg.clientHeight : 1;
        zoomAt(event, Math.exp(-Math.max(-500, Math.min(500, event.deltaY * units)) * 0.002));
      }, { passive: false });
    }
    scale(r) { return Math.max(this.vb[2] / Math.max(1, r.width), this.vb[3] / Math.max(1, r.height)); }
    apply() { this.svg.setAttribute('viewBox', this.vb.map(v => v.toFixed(1)).join(' ')); this.updBar(); }
    zoom(f, cx, cy) {
      const r = this.svg.getBoundingClientRect(); if (!r.width || !r.height) return;
      const k = this.scale(r); const ox = (r.width * k - this.vb[2]) / 2, oy = (r.height * k - this.vb[3]) / 2;
      const px = cx == null ? this.vb[0] + this.vb[2] / 2 : this.vb[0] - ox + cx * k, py = cy == null ? this.vb[1] + this.vb[3] / 2 : this.vb[1] - oy + cy * k;
      const nw = Math.min(this.full[2] * 2, Math.max(this.full[2] / 10, this.vb[2] / f)), s = nw / this.vb[2];
      this.vb = [px - (px - this.vb[0]) * s, py - (py - this.vb[1]) * s, nw, this.vb[3] * s]; this.apply();
    }
    fit() { this.vb = this.full.slice(); this.apply(); }
    showInfo(key) { if (root.PL.PanelInfo) root.PL.PanelInfo.open(this, key); }
    showConnections() {
      const { h } = root.UI;
      const netNames = Object.keys(this.R.ends).sort((a, b) => a.localeCompare(b, 'tr', { numeric: true }));
      const search = h('input', { type: 'search', placeholder: 'Ör. 1L1, 4 veya Q1:A1', 'aria-label': 'Tel veya uç ara' });
      const list = h('div', { class: 'wire-list' });
      const update = () => {
        const query = search.value.trim().toLocaleLowerCase('tr').replace(/^-/, '');
        const groups = netNames.filter(net =>
          net.toLocaleLowerCase('tr').includes(query) ||
          this.R.ends[net].some(label => label.toLocaleLowerCase('tr').includes(query)));
        const exact = groups.findIndex(net => net.toLocaleLowerCase('tr') === query);
        if (exact > 0) groups.unshift(groups.splice(exact, 1)[0]);
        list.replaceChildren(...groups.map(net => {
          const ports = this.R.ports.filter(p => p.net === net);
          return h('div', { class: 'wire-list-row' },
            h('button', { class: 'btn small wire-net', onclick: () => { dialog.close(); this.highlight(net, true, true); } }, net),
            h('div', { class: 'wire-destinations' }, ports.map(port =>
              h('button', { class: 'btn small', title: 'Bu uca yakınlaş', onclick: () => {
                dialog.close();
                this.highlight(net, true, true);
                this.focusPort(port);
              } }, port.label))));
        }));
        if (!groups.length) list.append(h('p', { class: 'muted' }, 'Eşleşen kablo veya uç bulunamadı.'));
      };
      const dialog = h('dialog', { class: 'wire-dialog', 'aria-label': 'Pano bağlantıları' },
        h('div', { class: 'wire-dialog-head' }, h('h3', null, 'Pano bağlantıları'),
          h('button', { class: 'btn small', onclick: () => dialog.close() }, 'Kapat')),
        search, list);
      this.connectionDialog = dialog;
      dialog.addEventListener('close', () => {
        dialog.remove();
        this.connectionDialog = null;
        if (this.host.isConnected) this.host.focus({ preventScroll: true });
      }, { once: true });
      search.addEventListener('input', update);
      this.host.append(dialog);
      update();
      dialog.showModal();
      search.focus();
    }
    focusPort(port) {
      const rect = this.svg.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const width = Math.min(370, this.full[2]);
      const height = width * this.full[3] / this.full[2];
      this.vb = [port.x - width / 2, port.y - height / 2, width, height];
      this.apply();
    }
    highlight(net, sticky, keep = false) {
      if (sticky) {
        this.pinned = !keep && this.pinned === net ? null : net;
        this.host?.classList.toggle('tracing', !!this.pinned);
        if (this.pinned && this.o.onAction) this.o.onAction({ type: 'trace', target: net, ends: this.R.ends[net] || [] });
      }
      if (this.pinned) net = this.pinned;
      else if (sticky) net = null;
      if (net === this.hl && !sticky) return;
      if (this.hl && this.netEls[this.hl]) this.netEls[this.hl].forEach(g => g.classList.remove('hl'));
      this.hl = net;
      if (!net) { this.info.textContent = this.tracePrompt; return; }
      (this.netEls[net] || []).forEach(g => g.classList.add('hl'));
      const list = [...new Set(this.R.ends[net] || [])];
      this.info.textContent = 'Tel ' + net + ' → ' + list.join(' · ');
    }
    act(a, down) {
      const s = this.sim; const [k, v] = [a.slice(0, a.indexOf(':') < 0 ? a.length : a.indexOf(':')), a.slice(a.indexOf(':') + 1)];
      const say = x => this.o.onAction && this.o.onAction(x); const toast = t => root.UI.toast(t);
      if (k === 'btn') { s.press(v, down); say({ type: down ? 'press' : 'release', target: v }); return down ? a : null; }
      if (!down) return null;
      if (k === 'sw') { s.toggle(v); say({ type: 'toggle', target: v }); }
      else if (k === 'sel') { const to = s.cycleSel(v); say({ type: 'sel', target: v, pos: to }); }
      else if (k === 'rcd') { if (v === 'test') { s.rcdTest(); say({ type: 'rcdtest' }); } else { s.rcdReset(); say({ type: 'rcdreset' }); } }
      else if (k === 'leak') { s.setLeak(!s.leak); say({ type: 'leak', on: s.leak }); toast(s.leak ? 'Motor gövdesinde kaçak oluştu.' : 'Kaçak giderildi.'); }
      else if (k === 'ls') {
        if (s.door || s.tank) { toast(s.tank ? 'Bu şamandırayı su seviyesi kaldırır.' : 'Bu sınır anahtarına kapı basar. Kapıyı motorla hareket ettirin.'); return null; }
        const on = !s.lim[v]; s.setLimit(v, on); say({ type: on ? 'press' : 'release', target: v, limit: true });
      }
      else if (k === 'fuse') {
        const p = s.c.parts.find(q => q.id === v); const on = !s.fuseOn(v);
        s.setFuse(v, on); say({ type: on ? 'fuseon' : 'fuseoff', target: p && p.name });
      } else if (k === 'f1') {
        const on = s.motor.blown || s.motor.off; s.setMain(on); say({ type: on ? 'fuseon' : 'fuseoff', target: 'F1' });
      } else if (k === 'thtest') {
        s.trip[v] = true; s.solve(); say({ type: 'trip', target: v });
      } else if (k === 'threset') {
        if (!s.trip[v]) { toast('Termik atmamış.'); return null; }
        if (s.motor.heat > 5) { toast('Bimetal henüz soğumadı, biraz bekleyin.'); return null; }
        s.trip[v] = false; s.motor.heat = 0; s.motor.overload = false; s.solve(); say({ type: 'reset', target: v });
      } else if (k === 'mpcb') {
        if (s.trip[v] || s.motor.blown) {
          if (s.motor.heat > 5) { toast('Bimetal henüz soğumadı, biraz bekleyin.'); return null; }
          s.motor.reset(); s.trip[v] = false; s.motor.heat = 0; s.motor.overload = false; s.solve(); say({ type: 'reset', target: v });
        } else {
          const on = s.motor.off; s.setMain(on); say({ type: on ? 'fuseon' : 'fuseoff', target: v });
        }
      }
      return null;
    }
    update(dt) {
      if (!this.svg) return;
      const s = this.sim, M = this.R.M, m = s.motor, pw = M.pw;
      const st = {};
      for (const d of M.rail) {
        let on = false, x = '';
        if (d.kind === 'contactor') on = !!s.coil[d.name];
        else if (d.kind === 'timer') { const t = s.tm[d.name]; on = !!(t && t.en); x = (t && t.out ? 'o' : '') + Math.round(s.timerProgress(d.name, d.preset) * 40); }
        else if (d.kind === 'mcb1') { on = s.fuseOn(d.id) && !s.supplyDead; x = s.blown[d.id] ? 'b' : ''; }
        else if (d.kind === 'mcb3') { on = !m.blown && !m.off; x = m.blown ? 'b' : ''; }
        else if (d.kind === 'rcd') { on = !s.rcdTrip; x = s.rcdTrip ? 'b' : ''; }
        else if (d.kind === 'mpcb') on = !m.off && !s.trip[d.name] && !m.blown;
        else if (d.kind === 'thermal') on = !!s.trip[d.name];
        else if (d.kind === 'lamp') x = Math.round(s.lampLevel(d.part) * 10);
        st[d.key] = on + x;
      }
      for (const f of M.field) st['b:' + f.name] = f.solenoid ? !!s.valve[f.name] : f.ls ? !!s.lim[f.name] : (f.sw || f.estop) ? !!s.sw[f.name] : f.sel ? (s.sel[f.name] || 0) : !!s.pressed[f.name];
      // enerjili iletkenler
      const live = {};
      for (const [lab, n] of Object.entries(this.pt)) { const v = s.potential(n); live[lab] = v != null && v > 50; }
      if (pw) {
        const prot = !m.off && !m.blown && (!M.mp || !s.trip[pw.thermal]);
        const feed = s.powerFeed();
        const on = k => !!(pw[k] && s.coil[pw[k]]) && prot;
        [1, 2, 3].forEach(i => { live['L' + i] = !s.srcOff['L' + i]; live['0L' + i] = feed[i - 1]; });
        [1, 2, 3].forEach(i => {
          live['1L' + i] = prot && feed[i - 1];
          const out = (on('main') && feed[i - 1]) || (on('rev') && feed[pw.type === 'reversing' ? 3 - i : i - 1]); live['2L' + i] = out;
          const motorOut = out;
          live[['U', 'V', 'W'][i - 1]] = motorOut; live[['U1', 'V1', 'W1'][i - 1]] = motorOut;
          live[['W2', 'U2', 'V2'][i - 1]] = on('delta') && feed[i - 1];
          if (pw.type === 'twospeed' || pw.type === 'dahlander') {
            const hiOn = on('rev') && feed[i - 1];
            live['2L' + i] = on('main') && feed[i - 1]; live['3L' + i] = on('rev') && feed[i - 1];
            live[['1U', '1V', '1W'][i - 1]] = live['2L' + i]; live[['2U', '2V', '2W'][i - 1]] = hiOn;
          }
          if (pw.type === 'autotrafo') {
            const R = on('main') && feed[i - 1], TS = on('delta') && on('star') && feed[i - 1]; live['2L' + i] = R || TS;
            live[['U', 'V', 'W'][i - 1]] = R || TS; live['T' + i] = on('delta') && feed[i - 1]; live['S' + i] = live['T' + i] && !on('star');
          }
        });
        live.Y = false;
      }
      const sig = JSON.stringify([st, live]);
      if (sig !== this.sig) {
        this.sig = sig;
        for (const d of M.rail) {
          const g = this.devEls[d.key]; if (!g) continue; const v = st[d.key];
          g.classList.toggle('on', /^true/.test(v)); g.classList.toggle('blown', /b$/.test(v));
          if (d.kind === 'timer') {
            const t = s.tm[d.name]; g.classList.toggle('out', !!(t && t.out));
            const k = s.timerProgress(d.name, d.preset); const [cx, cy] = d.dial; const a = -Math.PI / 2 + k * 2 * Math.PI * 0.999;
            const p = g.querySelector('.tprog');
            p.setAttribute('d', k > 0.001 ? `M${cx} ${cy - 15}A15 15 0 ${k > 0.5 ? 1 : 0} 1 ${(cx + 15 * Math.cos(a)).toFixed(1)} ${(cy + 15 * Math.sin(a)).toFixed(1)}` : '');
          }
          if (d.kind === 'lamp') { const lv = s.lampLevel(d.part); g.style.setProperty('--lv', lv.toFixed(2)); g.classList.toggle('lit', lv > 0.3); }
        }
        for (const f of M.field) {
          if (f.solenoid) { this.valveEls[f.name]?.classList.toggle('lit', st['b:' + f.name]); continue; }
          const g = this.btnEls[f.name]; if (!g) continue; const v = st['b:' + f.name]; if (f.sel) { g.classList.toggle('pos1', v === 1); g.classList.toggle('pos2', v === 2); } else g.classList.toggle('on', !!v); }
        for (const [net, els] of Object.entries(this.netEls)) els.forEach(g => g.classList.toggle('live', !!live[net]));
      }
      if (this.rot) {
        this.angle = (this.angle + m.speed * dt * 900) % 360;
        this.rot.setAttribute('transform', this.rot.getAttribute('transform').replace(/ rotate\([^)]*\)|$/, ` rotate(${this.angle.toFixed(1)})`));
        const t = Math.round(Math.abs(m.speed) * 1480) + ' d/d' + (m.speed < -0.05 ? ' ↺' : '');
        if (this.mrun.textContent !== t) this.mrun.textContent = t;
      }
    }
  }
  const catalogueParts = {
    kontaktor: { kind: 'contactor', volt: 230 },
    'termik-role': { kind: 'thermal' },
    'otomat-sigorta': { kind: 'mcb1', rating: 'C6' },
    'zaman-rolesi': { kind: 'timer', preset: 3, mode: 'on' },
    plc: { kind: 'plc', nDQ: 6 }
  };
  function componentPreview(id) {
    const frame = (width, height, svg) =>
      `<svg class="pano component-original" data-reference-device="${id}" width="132" height="126" viewBox="0 0 ${width} ${height}" aria-hidden="true">${svg}</svg>`;
    const known = catalogueParts[id];
    if (known) {
      const [w, h] = BODY[known.kind];
      const part = { ...known, w, h, x: 0, y: 0, top: [], bot: [] };
      if (part.kind === 'plc') {
        part.top = plcSupply.concat(Array.from({ length: 8 }, (_, i) => 'I0.' + i)).map(num => ({ num }));
        part.bot = ['PN', '1L', 'Q0.0', 'Q0.1', 'Q0.2', '2L', 'Q0.3', 'Q0.4', 'Q0.5'].map(num => ({ num }));
      }
      const body = { contactor: contactorBody, thermal: thermalBody, mcb1: breakerBody, timer: timerBody, plc: plcBody };
      return frame(part.w, part.h, body[part.kind](part));
    }
    if (id === 'asenkron-motor') return frame(258, 102, motorFace(0, 0));
    if (id === 'enduktif-sensor') return frame(80, 25, proxFace(0, 0));
    return PL.DeviceArt.svg(id, 0, 0, 132, 126, { buttonPair: id === 'kumanda-butonlari' });
  }

  /* Kartlar için etkileşimsiz, tek seferlik pano resmi. crop: yalnız pano sacı (saha cihazları olmadan) */
  PL.panoSvg = function (c, opt) {
    const r = render(c); const crop = !opt || opt.crop !== false;
    const vb = crop ? [8, 12, Math.min(r.W, r.plateR + 14) - 8, 640 - 12 + 6] : [0, 0, r.W, r.H];
    return `<svg class="pano pthumb${r.real ? ' real' : ''}" viewBox="${vb.join(' ')}" preserveAspectRatio="xMidYMid meet" aria-hidden="true" focusable="false"><defs></defs>${r.svg}</svg>`;
  };
  PL.panoInternal = { drawDevice, DEFS, housing, breakerBody, plcBody, proxFace, PALS, layout: termLayout, palOf, liveHex, render, renderModel, colorOf };
  PL.PanelView = PanelView; PL.panelModel = model; PL.componentPreview = componentPreview;
})(window);
