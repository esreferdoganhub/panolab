/* PanoLab — PLC projeleri için Şema ve Görsel pano görünümleri
   Ladder programındaki G/Ç tanımlarından (p.inputs, p.outputs) iki ek çizim üretir:
   1) Şema: 24 V DC besleme, giriş elemanları, PLC terminalleri, röle çıkışları ve yükler (IEC simgeleriyle)
   2) Görsel pano: gerçekçi PLC, güç kaynağı, buton/sensör modülleri, lambalar ve renkli kablolama
   İkisi de canlıdır: butona basınca giriş yanar, çıkış enerjilenince lamba/bobin yanar. */
(function (root) {
  'use strict';
  const PL = root.PL || (root.PL = {});
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const cut = (s, n) => { s = String(s || ''); return s.length > n ? s.slice(0, n - 1) + '…' : s; };
  const LAMPCOL = c => (PL.LAMP && PL.LAMP[c]) || '#2fbf5b';
  const VIVID = ['#ff9f0a', '#30d158', '#bf5af2', '#ff375f', '#64d2ff', '#c6ef17', '#ff2fd0', '#00e0b0', '#e6a100', '#5e5ce6'];

  /* kullanılan giriş / çıkışlar ve IEC etiketleri */
  function model(plc) {
    const p = plc.p; let s = 0, b = 0, hh = 0, k = 0, y = 0;
    const ins = p.inputs.map((x, i) => ({ x, i })).filter(o => o.x.label).map(o => ({ i: o.i, a: o.x.a, label: o.x.label, kind: o.x.kind || 'NO', tag: '-' + (o.x.kind === 'sens' ? 'B' + (++b) : 'S' + (++s)) }));
    const outs = p.outputs.map((x, i) => ({ x, i })).filter(o => o.x.label).map(o => ({ i: o.i, a: o.x.a, label: o.x.label, kind: o.x.kind || 'lamp', color: o.x.color || 'green', tag: '-' + (o.x.kind === 'motor' ? 'K' + (++k) : o.x.kind === 'solenoid' ? 'Y' + (++y) : 'H' + (++hh)) }));
    return { ins, outs };
  }

  /* köşeleri yuvarlatılmış yol */
  function rp(pts, r) {
    const P = pts.filter((q, i) => !i || q[0] !== pts[i - 1][0] || q[1] !== pts[i - 1][1]); r = r || 9;
    let d = 'M' + P[0].join(' ');
    for (let i = 1; i < P.length - 1; i++) {
      const a = P[i - 1], b = P[i], c = P[i + 1]; const l1 = Math.hypot(b[0] - a[0], b[1] - a[1]), l2 = Math.hypot(c[0] - b[0], c[1] - b[1]); const rr = Math.min(r, l1 / 2, l2 / 2);
      d += `L${(b[0] + (a[0] - b[0]) * rr / l1).toFixed(1)} ${(b[1] + (a[1] - b[1]) * rr / l1).toFixed(1)}Q${b[0]} ${b[1]} ${(b[0] + (c[0] - b[0]) * rr / l2).toFixed(1)} ${(b[1] + (c[1] - b[1]) * rr / l2).toFixed(1)}`;
    }
    return d + (P.length > 1 ? 'L' + P[P.length - 1].join(' ') : '');
  }

  class DrawingView extends PL.PanelView {
    constructor(host, plc, label, fullscreen) {
      super(host, { controls: true, connections: false, label, fullscreen,
        hint: 'Tekerlekle yakınlaştırın, sürükleyerek gezinin.' });
      this.plc = plc;
    }
    act(action, down) {
      return this.plc.operateDrawingInput(Number(action.slice('input:'.length)), down) ? action : null;
    }
  }

  function mountDrawing(el, plc, label, fullscreen) {
    const svg = el.querySelector('.pv-svg');
    const box = document.createElement('div'); box.className = 'plc-pano-box';
    const host = document.createElement('div'); box.append(host); el.prepend(box);
    const view = new DrawingView(host, plc, label, fullscreen);
    view.mountSvg(svg);
    return view;
  }

  /* =====================================================================
     1) ŞEMA
     ===================================================================== */
  function schema(plc) {
    const M = model(plc); const n = Math.max(M.ins.length, M.outs.length, 1);
    const CS = 86, BL = 176, GX = k => BL + 64 + k * CS;
    const BR = GX(n - 1) + 56, W = BR + 40;
    const R24 = 40, R0 = 590, PT = 236, PB = 440, TERM_T = PT, TERM_B = PB, BUS = 366;
    let s = '';
    const L = (d, c) => `<path class="${c || 'sw'}" d="${d}"/>`;
    const T = (x, y, t, c, a) => `<text class="${c || 'st'}" x="${x}" y="${y}" text-anchor="${a || 'middle'}">${esc(t)}</text>`;
    const dot = (x, y) => `<circle class="sd" cx="${x}" cy="${y}" r="3"/>`;
    /* besleme: CPU ~230 V AC ile beslenir; L+ ve M uçları 24 V DC verir */
    s += L(`M120 ${R24}H${W - 20}`, 'sw p24') + T(W - 20, R24 - 8, '+24 V', 'st p24t', 'end');
    s += L(`M140 ${R0}H${W - 20}`, 'sw p0') + T(W - 20, R0 - 8, '0 V', 'st p0t', 'end');
    [['L1', 252], ['N', 270], ['PE', 288]].forEach(([n, y]) => { s += L(`M44 ${y}H${176}`, 'sw ac') + `<path class="sarrow" d="M44 ${y - 5}l-9 5l9 5z"/>` + T(30, y + 4, n, 'st tag', 'end'); });
    s += T(40, 236, '~ 230 V AC', 'st mu sm', 'start');
    /* PLC gövdesi */
    s += `<rect class="splc" x="${BL}" y="${PT}" width="${BR - BL}" height="${PB - PT}" rx="8"/>`;
    s += T((BL + BR) / 2, PT + 74, 'PLC', 'st b big') + T((BL + BR) / 2, PT + 92, '24 V DC · röle çıkışlı', 'st mu');
    s += `<circle class="srun" cx="${BR - 24}" cy="${PT + 118}" r="5"/>` + T(BR - 34, PT + 122, 'RUN', 'st sm', 'end');
    /* sol besleme terminalleri: L+ ve 1L artı baraya, M ve 1M sıfır baraya */
    const LT = [['L1', 252, 'a'], ['N', 270, 'a'], ['PE', 288, 'a'], ['L+', 308, 'p'], ['M', 326, 'm'], ['1M', 344, 'm'], ['1L', BUS, 'p']];
    LT.forEach(([lab, y, kind]) => { const bx = kind === 'p' ? 120 : 140; if (kind !== 'a') s += L(`M${bx} ${y}H${BL}`, 'sw ' + (kind === 'p' ? 'p24' : 'p0')) + dot(bx, y); s += `<circle class="sterm" cx="${BL}" cy="${y}" r="3.5"/>` + T(BL + 9, y + 4, lab, 'st sm', 'start'); });
    s += L(`M120 ${R24}V${BUS}`, 'sw p24') + L(`M140 326V${R0}`, 'sw p0');
    /* 1L ortak hattı: çıkış röle kontaklarına */
    if (M.outs.length) s += L(`M${BL} ${BUS}H${GX(Math.max(0, M.outs.length - 1))}`, 'sw p24 in');
    /* girişler */
    M.ins.forEach((o, k) => {
      const x = GX(k); const nc = o.kind === 'NC', sens = o.kind === 'sens', sw = o.kind === 'sw';
      const y1 = 92, y2 = 160;
      let g = `<g class="sin" data-i="${o.i}"${sens ? '' : ` data-act="input:${o.i}"`}>`;
      g += `<rect class="hit" x="${x - 34}" y="${y1 - 14}" width="68" height="${y2 - y1 + 28}" rx="6"/>`;
      g += L(`M${x} ${R24}V${y1 + 12}`, 'sw w1') + L(`M${x} ${y2 - 12}V${PT}`, 'sw w2');
      /* IEC kontak: sap, bıçak, itme düğmesi */
      g += `<path class="sw w1" d="M${x} ${y1 + 12}V${y1 + 20}"/><path class="sw w2" d="M${x} ${y2 - 12}V${y2 - 20}"/>`;
      g += `<path class="blade bo" d="M${x} ${y2 - 20}L${x - 11} ${y1 + 22}"/><path class="blade bc" d="M${x} ${y2 - 20}V${y1 + 20}"/>`;
      if (nc) g += `<path class="sw" d="M${x - 5} ${y1 + 28}h10" />`;
      g += `<path class="act" d="M${x + 3} ${(y1 + y2) / 2}H${x + 22}"/><path class="act" d="M${x + 22} ${(y1 + y2) / 2 - 8}v16"/><path class="act" d="M${x + 22} ${(y1 + y2) / 2 - 8}h6M${x + 22} ${(y1 + y2) / 2 + 8}h6"/>`;
      if (sens) g += `<rect class="sensb" x="${x - 20}" y="${y1 + 6}" width="40" height="${y2 - y1 - 12}" rx="4"/>`;
      if (sw) g += `<path class="act" d="M${x + 12} ${(y1 + y2) / 2 - 5}l6 10"/>`;
      g += T(x - 15, (y1 + y2) / 2 + 4, o.tag, 'st tag', 'end') + T(x, y1 - 24, cut(o.label, 15), 'st sm');
      g += T(x, y1 - 11, o.a, 'st mu sm');
      g += `</g>`;
      s += g + dot(x, R24);
      s += `<circle class="sterm" cx="${x}" cy="${PT}" r="3.5"/>` + T(x + 8, PT + 18, o.a, 'st sm', 'start') + `<circle class="sled" data-iled="${o.i}" cx="${x}" cy="${PT + 34}" r="4"/>`;
    });
    /* çıkışlar: röle kontağı, yük */
    M.outs.forEach((o, k) => {
      const x = GX(k);
      s += `<g class="sout" data-out="${o.i}">`;
      s += L(`M${x} ${BUS}V${BUS + 12}`, 'sw w1') + `<path class="blade bo" d="M${x} ${BUS + 34}L${x - 8} ${BUS + 14}"/><path class="blade bc" d="M${x} ${BUS + 34}V${BUS + 12}"/>` + L(`M${x} ${BUS + 34}V${PB}`, 'sw w2') + dot(x, BUS);
      s += `<circle class="sterm" cx="${x}" cy="${PB}" r="3.5"/>` + T(x - 9, PB - 8, o.a, 'st sm', 'end');
      const yc = 500;
      s += L(`M${x} ${PB}V${yc - 18}`, 'sw w2') + L(`M${x} ${yc + 18}V${R0}`, 'sw w3');
      if (o.kind !== 'lamp') s += `<rect class="coil" x="${x - 13}" y="${yc - 20}" width="26" height="40" rx="2"/>` + T(x, yc - 7, 'A1', 'st sm') + T(x, yc + 17, 'A2', 'st sm') + `<path class="armm" d="M${x - 6} ${yc}h12"/>`;
      else s += `<circle class="lampc" style="--lc:${LAMPCOL(o.color)}" cx="${x}" cy="${yc}" r="15"/><path class="lampx" d="M${x - 10.5} ${yc - 10.5}L${x + 10.5} ${yc + 10.5}M${x + 10.5} ${yc - 10.5}L${x - 10.5} ${yc + 10.5}"/>`;
      s += T(x - 20, yc + 4, o.tag, 'st tag', 'end') + T(x + 10, PB + 30, cut(o.label, 13), 'st sm', 'start');
      s += `</g>` + dot(x, R0);
      if (o.kind !== 'lamp') s += T(x, 556, 'motor kontaktörü', 'st mu sm');
    });
    const H = R0 + 36;
    const el = document.createElement('div'); el.className = 'pv-wrap';
    el.innerHTML = `<svg class="pv-svg pv-schema" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(plc.p.name)} PLC bağlantı şeması"><rect class="sheet" x="2" y="2" width="${W - 4}" height="${H - 4}" rx="6"/>${s}</svg>`
      + `<p class="small muted pv-note">Şema: CPU 230 V AC ile beslenir. Bu örnekte kuru kontaklı girişler ve röle çıkış yükleri 24 V DC ile çalışır. Pano sekmesi motor güç devresini ve 230 V AC çıkış yüklerini gösterir. Butonlara basarak devreyi çalıştırın; akım yolu kırmızı, çıkış yolu turuncu olur.</p>`;
    const ref = { ins: [...el.querySelectorAll('.sin')], outs: [...el.querySelectorAll('.sout')], leds: [...el.querySelectorAll('[data-iled]')], run: el.querySelector('.srun') };
    return {
      el,
      attachViewport(fullscreen) { this.view = mountDrawing(el, plc, 'PLC şeması', fullscreen); },
      dispose() { this.view?.dispose(); },
      update() {
        const m = plc.mem;
        ref.ins.forEach(g => { const i = +g.dataset.i; const on = !!m.I[i]; g.classList.toggle('on', on); g.classList.toggle('cl', on); g.classList.toggle('down', !!plc.pressed[i]); });
        ref.leds.forEach(l => l.classList.toggle('on', !!m.I[+l.dataset.iled]));
        ref.outs.forEach(g => { const on = !!m.Q[+g.dataset.out]; g.classList.toggle('on', on); g.classList.toggle('cl', on); });
        ref.run.classList.toggle('on', plc.panelPower.control && plc.running);
      }
    };
  }

  /* =====================================================================
     2) GÖRSEL PANO
     ===================================================================== */
  function visual(plc) {
    const M = model(plc); const nI = M.ins.length, nO = M.outs.length;
    const TP = 40, DP = 66, PLX = 104;
    const maxQ = M.outs.reduce((a, o) => Math.max(a, o.i), -1);
    const nDQ = Math.max(6, maxQ + 1), nG = Math.ceil(nDQ / 3), nB = nDQ + nG, nT = 14;
    const PLW = nT * TP + 40, PH = 290;
    const xt = k => PLX + 20 + TP / 2 + k * TP;                                   // üst terminal x
    const xb = m => PLX + PLW - 20 - TP / 2 - (nB - 1 - m) * TP;                  // alt terminal x
    const qm = i => i + Math.floor(i / 3) + 1;                                    // Q0.i alt terminal sırası
    const devX0 = PLX + 8, devX = k => devX0 + k * DP + DP / 2;
    const W = Math.max(devX0 + Math.max(nI, nO) * DP, PLX + PLW) + 44;
    const BAR24 = 20, DV_T = 40, DV_H = 128, DV_B = DV_T + DV_H;
    const L1T = DV_B + 38, L1B = DV_B + 124;
    const PT = L1B + 80, PB = PT + PH;                                            // PLC (üstte AC ve 24 V hatları için boşluk)
    const L2T = PB + 34, L2B = PB + 120;
    const LD_T = L2B + 14, LD_B = LD_T + DV_H, BAR0 = LD_B + 34, H = BAR0 + 34;
    const wires = []; let wn = 0;
    const wdata = [];
    const addW = (pts, color, cls, attrs, fer, zs) => {
      wdata.push({ pts, color, cls: cls || '', attrs: attrs || '', fer, zs });
      const d = rp(pts); const pe = /pe/.test(cls || '');
      wires.push(`<g class="pvw ${cls || ''}" ${attrs || ''}><path class="pvo" d="${d}"/><path class="pvc" style="stroke:${color}" d="${d}"/>${pe ? `<path class="pvpey" d="${d}"/>` : ''}<path class="pvf" d="${d}"/></g>`);
      if (fer) wires.push(`<g class="pvfer"><rect x="${fer[0] - 12}" y="${fer[1] - 7}" width="24" height="14" rx="2.5"/><text x="${fer[0]}" y="${fer[1] + 3.6}" text-anchor="middle">${esc(fer[2])}</text></g>`);
    };
    const screw = (x, y, r) => `<g class="pvs"><circle class="pvrec" cx="${x}" cy="${y}" r="${(r || 8) + 2.4}"/><circle class="pvsh" cx="${x + 1}" cy="${y + 1.3}" r="${r || 8}"/><circle class="pvsc" cx="${x}" cy="${y}" r="${r || 8}"/><path class="pvsl" d="M${x - (r || 8) * .58} ${y - 1.6}L${x + (r || 8) * .58} ${y + 1.6}M${x + 1.6} ${y - (r || 8) * .58}L${x - 1.6} ${y + (r || 8) * .58}"/></g>`;
    let back = '', front = '';

    back += `<rect class="pvplate" x="2" y="2" width="${W - 4}" height="${H - 4}" rx="10"/>`;
    const bar = (y, c, lab, x0) => `<rect class="pvbar ${c}" x="${x0}" y="${y - 5}" width="${W - 30 - x0}" height="10" rx="3"/><text class="pvbl ${c}" x="${x0 - 2}" y="${y - 9}">${lab}</text>`;
    back += bar(BAR24, 'p', '+24V', 22) + bar(BAR0, 'm', '0V', 38);
    back += `<rect class="pvrail" x="14" y="${PT + PH / 2 - 14}" width="${W - 28}" height="28" rx="2"/>`;

    /* ---- PLC gövdesi (CPU 8DI/6DQ, AC/DC/RLY) ---- */
    front += `<rect class="pvsh2" x="${PLX + 6}" y="${PT + 9}" width="${PLW}" height="${PH}" rx="12"/><rect class="pvbody" x="${PLX}" y="${PT}" width="${PLW}" height="${PH}" rx="12"/><path class="pvhi" d="M${PLX + 14} ${PT + 3}H${PLX + PLW - 14}"/>`
      + `<rect class="pvstrip" x="${PLX + 10}" y="${PT + 6}" width="${PLW - 20}" height="58" rx="5"/><rect class="pvstrip" x="${PLX + 10}" y="${PB - 64}" width="${PLW - 20}" height="58" rx="5"/>`;
    const TL = ['L1', 'N', 'PE', 'L+', 'M', '1M', 'I0.0', 'I0.1', 'I0.2', 'I0.3', 'I0.4', 'I0.5', 'I0.6', 'I0.7'];
    TL.forEach((t, k) => { const x = xt(k); front += `<rect class="pvcav" x="${x - 8}" y="${PT + 6}" width="16" height="8" rx="2"/>` + screw(x, PT + 32, 8.4) + `<text class="pvn" x="${x}" y="${PT + 58}" text-anchor="middle">${t}</text>`; });
    const cap = (k0, k1, t, y) => `<text class="pvcap" x="${(xt(k0) + xt(k1)) / 2}" y="${y}" text-anchor="middle">${t}</text>`;
    front += cap(0, 2, '230 V AC', PT + 84) + cap(3, 5, '24 V DC', PT + 84) + cap(6, 13, 'DI a 24 V DC', PT + 100);
    /* durum ledleri ve yazılar */
    front += `<rect class="pvled run" data-st="run" x="${PLX + 26}" y="${PT + 112}" width="16" height="8" rx="2"/><text class="pvcap l" x="${PLX + 50}" y="${PT + 120}">RUN</text>`
      + `<rect class="pvled stop" data-st="stop" x="${PLX + 26}" y="${PT + 128}" width="16" height="8" rx="2"/><text class="pvcap l" x="${PLX + 50}" y="${PT + 136}">STOP</text>`
      + `<rect class="pvled err" x="${PLX + 26}" y="${PT + 144}" width="16" height="8" rx="2"/><text class="pvcap l" x="${PLX + 50}" y="${PT + 152}">ERROR</text>`
      + `<text class="pvbig" x="${PLX + 26}" y="${PT + 208}">PLC</text><text class="pvcap l b" x="${PLX + 26}" y="${PT + 230}">CPU ${8}DI / ${nDQ}DQ</text><text class="pvcap l" x="${PLX + 26}" y="${PT + 246}">AC / DC / RLY</text>`;
    for (let i = 0; i < 8; i++) { const x = xt(6 + i); const used = M.ins.some(o => o.i === i); front += `<rect class="pvled di" ${used ? `data-iled="${i}"` : ''} x="${x - 8}" y="${PT + 116}" width="16" height="8" rx="2"/><text class="pvcap" x="${x}" y="${PT + 140}" text-anchor="middle">.${i}</text>`; }
    for (let i = 0; i < nDQ; i++) { const x = xb(qm(i)); const used = M.outs.some(o => o.i === i); front += `<rect class="pvled dq" ${used ? `data-oled="${i}"` : ''} x="${x - 8}" y="${PB - 128}" width="16" height="8" rx="2"/><text class="pvcap" x="${x}" y="${PB - 104}" text-anchor="middle">.${i}</text>`; }
    front += `<text class="pvcap" x="${xb(nB - 1) - 4}" y="${PB - 76}" text-anchor="end">DQ a RELAY</text>`;
    /* LAN portu */
    front += `<rect class="pvport" x="${PLX + 26}" y="${PB - 54}" width="46" height="34" rx="3"/><rect class="pvport in" x="${PLX + 32}" y="${PB - 48}" width="34" height="22" rx="2"/><circle class="pvled lan" cx="${PLX + 80}" cy="${PB - 44}" r="2.6"/><circle class="pvled lan on" cx="${PLX + 80}" cy="${PB - 34}" r="2.6"/><text class="pvcap l" x="${PLX + 26}" y="${PB - 10}">LAN</text>`;
    /* alt terminaller */
    const BL = []; for (let g = 0; g < nG; g++) { BL[g * 4] = (g + 1) + 'L'; for (let q = 0; q < 3; q++) if (g * 3 + q < nDQ) BL[g * 4 + 1 + q] = 'Q0.' + (g * 3 + q); }
    BL.forEach((t, m) => { if (!t) return; const x = xb(m); front += `<text class="pvn" x="${x}" y="${PB - 49}" text-anchor="middle">${t}</text>` + screw(x, PB - 26, 8.4) + `<rect class="pvcav" x="${x - 8}" y="${PB - 14}" width="16" height="8" rx="2"/>`; });

    /* ---- besleme kabloları ---- */
    const RED = '#ff3b30', BLUE = '#0a84ff', BROWN = '#b5651d', GREEN = '#2e9e4f';
    const sY = PT + 6;                                       // üst terminal giriş noktası
    const laneAC = [PT - 14, PT - 28, PT - 42, PT - 56, PT - 70];
    // 230 V AC: sola, şebekeye
    [['L1', 0, BROWN, 'L1'], ['N', 1, BLUE, 'N'], ['PE', 2, GREEN, 'PE']].forEach(([n, k, c], i) => {
      addW([[xt(k), sY], [xt(k), laneAC[i]], [74, laneAC[i]]], c, n === 'PE' ? 'pe rail' : 'rail', '', [xt(k), PT - 6 - 0, n], [120, 14]);
      front += `<path class="pvarrow" d="M64 ${laneAC[i] - 5}l-8 5l8 5z"/><text class="pvz2" x="52" y="${laneAC[i] + 3.5}" text-anchor="end">${n}</text>`;
    });
    // L+ → +24 V barı ve alttaki 1L / 2L ortakları; M → 0 V barı; 1M köprü
    addW([[xt(3), sY], [xt(3), laneAC[3]], [24, laneAC[3]], [24, BAR24]], RED, 'rail', 'data-rail="p"', [xt(3), PT - 6, '2'], [120, 14]);
    addW([[xt(4), sY], [xt(4), laneAC[4]], [40, laneAC[4]], [40, BAR0]], BLUE, 'rail', 'data-rail="m"', [xt(4), PT - 6, '3'], [120, 14]);
    addW([[xt(5), sY], [xt(5), PT - 8], [xt(4), PT - 8]], BLUE, 'rail', '', null, [120, 120]);
    for (let g = 0; g < nG; g++) {
      const m = g * 4, x = xb(m), lane = PB + 14 + g * 8;
      addW([[x, PB - 2], [x, lane], [24, lane], [24, laneAC[3]]], RED, 'rail', '', [x, PB + 12 + 14 + 0, '2'], [120, 14]);
    }

    /* ---- şerit atama ---- */
    function lanes(items, y0, y1) {
      const right = items.filter(o => o.xt > o.xs + 0.5).sort((a, b) => b.xs - a.xs), left = items.filter(o => o.xt < o.xs - 0.5).sort((a, b) => a.xs - b.xs);
      const all = right.concat(left); const sp = Math.min(10, (y1 - y0) / Math.max(1, all.length)); all.forEach((o, r) => (o.lane = y0 + 6 + r * sp));
    }
    const inW = M.ins.map((o, k) => ({ o, k, xs: devX(k), xt: xt(6 + o.i) })); lanes(inW, L1T, L1B);
    inW.forEach(w => {
      const c = VIVID[w.o.i % VIVID.length]; const ly = w.lane || (DV_B + 20); wn += 1;
      addW([[w.xs, DV_B - 18], [w.xs, ly], [w.xt, ly], [w.xt, sY]], c, 'sig', `data-w="i${w.o.i}"`, [w.xt, PT - 6, String(10 + w.o.i)], [60, 120]);
      addW([[w.xs, BAR24], [w.xs, DV_T + 18]], RED, 'rail', '', null, [14, 60]);
    });
    const outW = M.outs.map((o, k) => ({ o, k, xs: xb(qm(o.i)), xt: devX(k) })); lanes(outW, L2T + 24, L2B);
    outW.forEach(w => {
      const c = VIVID[(w.o.i + 4) % VIVID.length]; const ly = w.lane || (PB + 40);
      addW([[w.xs, PB - 2], [w.xs, ly], [w.xt, ly], [w.xt, LD_T + 18]], c, 'sig', `data-w="o${w.o.i}"`, [w.xs, PB + 12, String(20 + w.o.i)], [120, 60]);
      addW([[w.xt, LD_B - 18], [w.xt, BAR0]], BLUE, 'rail', '', null, [60, 14]);
    });

    /* ---- saha modülleri ---- */
    let fld = '';
    const mscrew = (x, y) => `<g class="pvs"><circle class="pvsh" cx="${x + 1}" cy="${y + 1.3}" r="6.2"/><circle class="pvsc" cx="${x}" cy="${y}" r="6.2"/><path class="pvsl" d="M${x - 3.6} ${y - 1.5}L${x + 3.6} ${y + 1.5}M${x + 1.5} ${y - 3.6}L${x - 1.5} ${y + 3.6}"/></g>`;
    M.ins.forEach((o, i) => {
      const x = devX(i), nc = o.kind === 'NC', sens = o.kind === 'sens', sw = o.kind === 'sw';
      fld += `<g class="pvin${sens ? ' sensor' : ''}" data-i="${o.i}"${sens ? '' : ` data-act="input:${o.i}"`}><title>${esc(o.tag + ' · ' + o.label + ' (' + o.a + ')')}</title>`
        + `<rect class="pvsh2" x="${x - 25}" y="${DV_T + 6}" width="52" height="${DV_H}" rx="7"/><rect class="pvmod" x="${x - 26}" y="${DV_T}" width="52" height="${DV_H}" rx="7"/>${mscrew(x, DV_T + 18)}${mscrew(x, DV_B - 18)}`;
      if (sens) fld += `<rect class="pvsens" x="${x - 11}" y="${DV_T + 36}" width="22" height="56" rx="3"/>` + [0, 1, 2, 3, 4, 5].map(k => `<path class="pvthr" d="M${x - 11} ${DV_T + 40 + k * 5}h22"/>`).join('') + `<circle class="pvled sens" cx="${x}" cy="${DV_T + 98}" r="5"/><text class="pvn2" x="${x}" y="${DV_T + 112}" text-anchor="middle">NO</text>`;
      else fld += `<circle class="pvring" cx="${x}" cy="${DV_T + 62}" r="21"/><circle class="pvhead ${sw ? 'sel' : nc ? 'red' : 'green'}" cx="${x}" cy="${DV_T + 62}" r="16.5"/><circle class="pvhl" cx="${x - 5}" cy="${DV_T + 56}" r="5"/>` + (sw ? `<path class="pvmark" d="M${x} ${DV_T + 62}l7 -8"/>` : '') + `<text class="pvn2" x="${x}" y="${DV_T + 98}" text-anchor="middle">${nc ? 'NC' : sw ? 'SW' : 'NO'}</text>`;
      fld += `</g><text class="pvtag" x="${x}" y="${DV_B + 14}" text-anchor="middle">${esc(o.tag)}</text><text class="pvtag s" x="${x}" y="${DV_B + 25}" text-anchor="middle">${esc(cut(o.label, 11))}</text>`;
    });
    M.outs.forEach((o, j) => {
      const x = devX(j), cy = LD_T + 62; const lc = LAMPCOL(o.color); const lk = PL.LAMP && PL.LAMP[o.color] ? o.color : 'green';
      fld += `<g class="pvout" data-out="${o.i}" style="--lc:${lc}"><title>${esc(o.tag + ' · ' + o.label + ' (' + o.a + ')')}</title>`
        + `<rect class="pvsh2" x="${x - 25}" y="${LD_T + 6}" width="52" height="${DV_H}" rx="7"/><rect class="pvmod" x="${x - 26}" y="${LD_T}" width="52" height="${DV_H}" rx="7"/>${mscrew(x, LD_T + 18)}${mscrew(x, LD_B - 18)}`;
      if (o.kind !== 'lamp') fld += `<rect class="pvcoil" x="${x - 17}" y="${LD_T + 36}" width="34" height="56" rx="3"/><rect class="pvwin" x="${x - 11}" y="${LD_T + 50}" width="22" height="16" rx="2"/><text class="pvarm" x="${x}" y="${LD_T + 63}" text-anchor="middle">0</text><text class="pvarm on" x="${x}" y="${LD_T + 63}" text-anchor="middle">I</text><text class="pvn2" x="${x}" y="${LD_T + 82}" text-anchor="middle">A1·A2</text>`;
      else {
        let rays = ''; for (let k = 0; k < 12; k++) { const a = k * Math.PI / 6, r0 = 25, r1 = k % 2 ? 31 : 36; rays += `M${(x + r0 * Math.cos(a)).toFixed(1)} ${(cy + r0 * Math.sin(a)).toFixed(1)}L${(x + r1 * Math.cos(a)).toFixed(1)} ${(cy + r1 * Math.sin(a)).toFixed(1)}`; }
        fld += `<circle class="pvhalo" cx="${x}" cy="${cy}" r="62" fill="url(#g-lh-${lk})"/><path class="pvrays" d="${rays}"/><circle class="pvbz" cx="${x}" cy="${cy}" r="22"/><circle class="pvbzi" cx="${x}" cy="${cy}" r="18"/><circle cx="${x}" cy="${cy}" r="15" fill="url(#g-lo-${lk})"/><circle class="pvln" cx="${x}" cy="${cy}" r="15" fill="url(#g-ln-${lk})"/><path class="pvspec" d="M${x - 11} ${cy - 3}a12 12 0 0 1 12 -9a14 11 0 0 0 -12 9z"/><ellipse class="pvdot" cx="${x - 7}" cy="${cy - 8.5}" rx="2.6" ry="1.7" transform="rotate(-35 ${x - 7} ${cy - 8.5})"/>`;
      }
      fld += `</g><text class="pvtag" x="${x}" y="${LD_B + 14}" text-anchor="middle">${esc(o.tag)}</text><text class="pvtag s" x="${x}" y="${LD_B + 25}" text-anchor="middle">${esc(cut(o.label, 11))}</text>`;
    });
    const zone = (y, t) => `<text class="pvz" transform="translate(${W - 14} ${y}) rotate(-90)" text-anchor="middle">${t}</text>`;
    const zones = zone(DV_T + DV_H / 2, 'SAHA · GİRİŞLER') + zone(PT + PH / 2, 'PANO') + zone(LD_T + DV_H / 2, 'SAHA · ÇIKIŞLAR');
    const el = document.createElement('div'); el.className = 'pv-wrap';
    el.innerHTML = `<svg class="pv-svg pv-visual" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(plc.p.name)} görsel pano"><defs><linearGradient id="g-plc" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#64808e"/><stop offset=".5" stop-color="#486370"/><stop offset="1" stop-color="#34464f"/></linearGradient><linearGradient id="g-plcs" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2a363d"/><stop offset="1" stop-color="#3a4a54"/></linearGradient></defs>${back}${wires.join('')}${front}${fld}${zones}</svg>`
      + `<p class="small muted pv-note">Görsel pano: CPU ~230 V AC ile beslenir (L1, N, PE), sensör ve butonlara L+ / M uçlarından 24 V DC verir. Butonlara dokunarak girişleri uygulayın; giriş ve çıkış ledleri, telde akış animasyonu ve lambalar canlı çalışır.</p>`;
    const geo = { W, H, PT, PB, PLX, PLW, PH, xt, xb, qm, nDQ, nB, devX, DV_T, DV_H, DV_B, LD_T, LD_H: DV_H, LD_B, BAR24, BAR0, TL, BL, M, wdata, nI, nO };
    const q = s => [...el.querySelectorAll(s)];
    const ref = { ins: q('.pvin'), outs: q('.pvout'), iled: q('.pvled.di[data-iled]'), oled: q('.pvled.dq[data-oled]'), sig: q('.pvw[data-w]'), rails: q('.pvw.rail'), st: q('[data-st]') };
    return {
      el, geo,
      attachViewport(fullscreen) { this.view = mountDrawing(el, plc, 'PLC görseli', fullscreen); },
      dispose() { this.view?.dispose(); },
      update() {
        const m = plc.mem;
        ref.ins.forEach(g => { const i = +g.dataset.i; g.classList.toggle('down', !!plc.pressed[i]); g.classList.toggle('on', !!m.I[i]); });
        ref.outs.forEach(g => g.classList.toggle('on', !!m.Q[+g.dataset.out]));
        ref.iled.forEach(l => l.classList.toggle('on', !!m.I[+l.dataset.iled]));
        ref.oled.forEach(l => l.classList.toggle('on', !!m.Q[+l.dataset.oled]));
        ref.sig.forEach(w => { const k = w.dataset.w; const on = k[0] === 'i' ? !!m.I[+k.slice(1)] : !!m.Q[+k.slice(1)]; w.classList.toggle('live', on); });
        ref.rails.forEach(w => w.classList.toggle('live', plc.panelPower.control));
        ref.st.forEach(l => l.classList.toggle('on', l.dataset.st === 'run' ? plc.panelPower.control && plc.running : plc.panelPower.control && !plc.running));
      }
    };
  }

  PL.PlcView = { schema, visual };
})(window);
