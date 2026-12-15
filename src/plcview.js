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

  /* kullanılan giriş / çıkışlar ve IEC etiketleri */
  function model(plc) {
    const p = plc.p; let s = 0, b = 0, hh = 0, k = 0, y = 0;
    const ins = p.inputs.map((x, i) => ({ x, i })).filter(o => o.x.label).map(o => ({ i: o.i, a: o.x.a, label: o.x.label, kind: o.x.kind || 'NO', tag: '-' + (o.x.kind === 'sens' ? 'B' + (++b) : 'S' + (++s)) }));
    const outs = p.outputs.map((x, i) => ({ x, i })).filter(o => o.x.label).map(o => ({ i: o.i, a: o.x.a, label: o.x.label, kind: o.x.kind || 'lamp', color: o.x.color || 'green', tag: '-' + (o.x.kind === 'motor' ? 'K' + (++k) : o.x.kind === 'solenoid' ? 'Y' + (++y) : 'H' + (++hh)) }));
    return { ins, outs };
  }

  class DrawingView extends PL.PanelView {
    constructor(host, plc, label, fullscreen, wireEnds) {
      super(host, { controls: true, connections: false, label, fullscreen,
        hint: wireEnds ? 'Sinyal telinin üzerine gelerek uçlarını görün. Tıklayarak takibi sabitleyin.' : 'Tekerlekle yakınlaştırın, sürükleyerek gezinin.' });
      this.plc = plc;
      if (wireEnds) this.R = { ends: wireEnds };
    }
    act(action, down) {
      if (action === 'fuse:F2') {
        if (down) this.plc.setPanelPower(!this.plc.panelPower.control);
        return null;
      }
      return this.plc.operateDrawingInput(Number(action.slice('input:'.length)), down) ? action : null;
    }
  }

  function mountDrawing(el, plc, label, fullscreen, wireEnds) {
    const svg = el.querySelector('.pv-svg');
    const box = document.createElement('div'); box.className = 'plc-pano-box';
    const host = document.createElement('div'); box.append(host); el.prepend(box);
    const view = new DrawingView(host, plc, label, fullscreen, wireEnds);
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
    const dot = (x, y, rail = '') => `<circle class="sd ${rail}" cx="${x}" cy="${y}" r="3"/>`;
    /* besleme: CPU ~230 V AC ile beslenir; L+ ve M uçları 24 V DC verir */
    s += L(`M120 ${R24}H${W - 20}`, 'sw p24') + T(W - 20, R24 - 8, '+24 V', 'st p24t', 'end');
    s += L(`M88 ${R0}H${W - 20}`, 'sw p0') + T(W - 20, R0 - 8, 'N', 'st p0t', 'end');
    [['L1', 252, 'p24'], ['N', 270, 'p0'], ['PE', 288, 'earth']].forEach(([n, y, color]) => {
      s += L(n === 'L1' ? 'M44 252H67M97 252H176' : `M44 ${y}H${BL}`, 'sw ' + color) + `<path class="sarrow ${color}" d="M35 ${y - 4}l9 4l-9 4z"/>`
        + T(30, y + 4, n, 'st tag ' + color, 'end');
    });
    s += `<g class="pwr" data-act="fuse:F2"><title>F2 · Kumanda sigortası</title><rect class="hit" x="59" y="218" width="48" height="49"/>`
      + `<path class="blade bo" d="M67 252L94 238"/><path class="blade bc" d="M67 252H97"/><path class="sw" d="M75 243v-5h9v-5h8"/>`
      + T(83, 230, '-F2', 'st tag') + T(67, 266, '1', 'st terminal-no') + T(97, 266, '2', 'st terminal-no') + '</g>';
    s += L(`M88 270V${R0}`, 'sw p0') + dot(88, 270, 'p0') + dot(88, R0, 'p0');
    /* PLC gövdesi */
    s += `<rect class="splc" x="${BL}" y="${PT}" width="${BR - BL}" height="${PB - PT}" rx="8"/>`;
    s += T(BR - 14, PT + 64, '-PLC1', 'st tag', 'end');
    s += T((BL + BR) / 2, PT + 74, 'PLC', 'st b big') + T((BL + BR) / 2, PT + 92, '230 V AC · 24 V DC giriş', 'st mu');
    s += `<circle class="srun" cx="${BR - 24}" cy="${PT + 118}" r="5"/>` + T(BR - 34, PT + 122, 'RUN', 'st sm', 'end');
    const LT = [['L1', 252], ['N', 270], ['PE', 288], ['L+', 308], ['M', 326], ['1M', 344]];
    LT.forEach(([lab, y]) => { s += `<circle class="sterm" cx="${BL}" cy="${y}" r="3.5"/>` + T(BL + 9, y + 4, lab, 'st sm', 'start'); });
    s += L(`M120 ${R24}V308H${BL}`, 'sw p24') + L(`M${BL} 326H140V344H${BL}`, 'sw p0') + dot(120, R24, 'p24');
    if (M.outs.length) {
      const commonLast = GX(M.outs.length - 1);
      const commonCount = Math.floor(Math.max(...M.outs.map(o => o.i)) / 3) + 1;
      const commons = Array.from({ length: commonCount }, (_, i) => (i + 1) + 'L').join(' / ');
      s += L(`M108 252V${BUS}H${commonLast}`, 'sw p24') + dot(108, 252, 'p24');
      s += T(BL + 9, BUS - 5, commons, 'st sm', 'start');
    }
    /* girişler */
    M.ins.forEach((o, k) => {
      const x = GX(k); const nc = o.kind === 'NC', sens = o.kind === 'sens', sw = o.kind === 'sw';
      const y1 = 92, y2 = 160;
      let g = `<g class="sin" data-i="${o.i}"${sens ? '' : ` data-act="input:${o.i}"`}>`;
      g += `<rect class="hit" x="${x - 34}" y="${y1 - 14}" width="68" height="${y2 - y1 + 28}" rx="6"/>`;
      g += L(`M${x} ${R24}V${y1 + 12}`, 'sw w1 signal') + L(`M${x} ${y2 - 12}V${PT}`, 'sw w2 signal');
      /* IEC kontak: sap, bıçak, itme düğmesi */
      g += `<path class="sw w1" d="M${x} ${y1 + 12}V${y1 + 20}"/><path class="sw w2" d="M${x} ${y2 - 12}V${y2 - 20}"/>`;
      const top = y1 + 20, pivot = y2 - 20;
      g += nc ? `<path class="sw" d="M${x} ${top}h11"/><path class="blade bo" d="M${x} ${pivot}L${x - 8} ${top + 3}"/><path class="blade bc" d="M${x} ${pivot}L${x + 11} ${top}"/>`
        : `<path class="blade bo" d="M${x} ${pivot}L${x - 11} ${top + 2}"/><path class="blade bc" d="M${x} ${pivot}V${top}"/>`;
      if (!sens) g += `<path class="act" d="M${x + 3} ${(y1 + y2) / 2}H${x + 22}"/><path class="act" d="M${x + 22} ${(y1 + y2) / 2 - 8}v16"/><path class="act" d="M${x + 22} ${(y1 + y2) / 2 - 8}h6M${x + 22} ${(y1 + y2) / 2 + 8}h6"/>`;
      if (sens) g += `<path class="sensb" d="M${x - 25} ${y1 + 8}h51v52h-51z M${x - 16} ${y1 + 32}l7 -7l7 7l-7 7z"/>`;
      if (sw) g += `<path class="act" d="M${x + 12} ${(y1 + y2) / 2 - 5}l6 10"/>`;
      g += T(x + 5, y1 + 13, nc ? '11' : '13', 'st terminal-no', 'start')
        + T(x + 5, y2 - 6, nc ? '12' : '14', 'st terminal-no', 'start');
      g += T(x - (sens ? 29 : 15), (y1 + y2) / 2 + 4, o.tag, 'st tag', 'end') + T(x, y1 - 24, cut(o.label, 15), 'st sm');
      g += T(x, y1 - 11, o.a, 'st mu sm');
      g += `</g>`;
      s += g + dot(x, R24, 'p24');
      s += `<circle class="sterm" cx="${x}" cy="${PT}" r="3.5"/>` + T(x + 8, PT + 18, o.a, 'st sm', 'start') + `<circle class="sled" data-iled="${o.i}" cx="${x}" cy="${PT + 34}" r="4"/>`;
    });
    /* çıkışlar: röle kontağı, yük */
    M.outs.forEach((o, k) => {
      const x = GX(k);
      s += `<g class="sout" data-out="${o.i}">`;
      s += L(`M${x} ${BUS}V${BUS + 12}`, 'sw w1') + `<path class="blade bo" d="M${x} ${BUS + 34}L${x - 8} ${BUS + 14}"/><path class="blade bc" d="M${x} ${BUS + 34}V${BUS + 12}"/>` + L(`M${x} ${BUS + 34}V${PB}`, 'sw w2') + dot(x, BUS);
      s += `<circle class="sterm" cx="${x}" cy="${PB}" r="3.5"/>` + T(x - 9, PB - 8, o.a, 'st sm', 'end');
      const yc = 500;
      const lamp = o.kind === 'lamp', end = lamp ? 15 : 8;
      s += L(`M${x} ${PB}V${yc - end}`, 'sw w2 signal') + L(`M${x} ${yc + end}V${R0}`, 'sw w3 p0');
      if (!lamp) s += `<rect class="coil" x="${x - 15}" y="${yc - end}" width="30" height="${end * 2}"/>`;
      else s += `<circle class="lampc" style="--lc:${LAMPCOL(o.color)}" cx="${x}" cy="${yc}" r="15"/><path class="lampx" d="M${x - 10.5} ${yc - 10.5}L${x + 10.5} ${yc + 10.5}M${x + 10.5} ${yc - 10.5}L${x - 10.5} ${yc + 10.5}"/>`;
      s += T(x + 5, yc - 22, lamp ? 'X1' : 'A1', 'st terminal-no', 'start') + T(x + 5, yc + 29, lamp ? 'X2' : 'A2', 'st terminal-no', 'start');
      s += T(x - 20, yc + 4, o.tag, 'st tag', 'end') + T(x + 10, PB + 30, cut(o.label, 13), 'st sm', 'start');
      s += `</g>` + dot(x, R0, 'p0');
    });
    const H = R0 + 36;
    const sheet = PL.Norm.diagramSheet(W, H, 'plc-schema', plc.p.name, 'Bağlantı şeması');
    const el = document.createElement('div'); el.className = 'pv-wrap';
    el.innerHTML = `<svg class="pv-svg pv-schema" viewBox="${sheet.viewBox}" role="img" aria-label="${esc(plc.p.name)} PLC bağlantı şeması">${sheet.bg}${s}</svg>`
      + `<p class="small muted pv-note">F2, PLC’nin 230 V AC beslemesini ve röle çıkışlarının ortak hattını açar. PLC girişlerinin beslemesi 24 V DC’dir. Motor güç devresi ve termik koruma Pano sekmesinde izlenebilir.</p>`;
    const ref = { ins: [...el.querySelectorAll('.sin')], outs: [...el.querySelectorAll('.sout')], leds: [...el.querySelectorAll('[data-iled]')], run: el.querySelector('.srun'), fuse: el.querySelector('.pwr') };
    return {
      el,
      attachViewport(fullscreen) { this.view = mountDrawing(el, plc, 'PLC şeması', fullscreen); },
      dispose() { this.view?.dispose(); },
      update() {
        const m = plc.mem;
        ref.ins.forEach(g => {
          const i = +g.dataset.i, kind = plc.p.inputs[i].kind, pressed = !!plc.pressed[i];
          const on = !!m.I[i];
          g.classList.toggle('on', on);
          g.classList.toggle('cl', kind === 'sens' ? on : kind === 'NC' ? !pressed : pressed);
          g.classList.toggle('down', pressed);
        });
        ref.leds.forEach(l => l.classList.toggle('on', !!m.I[+l.dataset.iled]));
        ref.outs.forEach(g => { const on = !!m.Q[+g.dataset.out]; g.classList.toggle('on', on); g.classList.toggle('cl', on); });
        ref.run.classList.toggle('on', plc.panelPower.control && plc.running);
        ref.fuse.classList.toggle('on', plc.panelPower.control);
      }
    };
  }

  /* =====================================================================
     2) GÖRSEL PANO
     ===================================================================== */
  function visual(plc) {
    const M = model(plc); const nI = M.ins.length, nO = M.outs.length;
    const DP = 70, PLX = 160;
    const maxQ = M.outs.reduce((a, o) => Math.max(a, o.i), -1);
    const nDQ = Math.max(6, maxQ + 1), nG = Math.ceil(nDQ / 3);
    const PLW = 500, PH = 376;
    const qm = i => i + Math.floor(i / 3) + 1;                                    // Q0.i alt terminal sırası
    const devX0 = PLX + 8, devX = k => devX0 + k * DP + DP / 2;
    const W = Math.max(devX0 + Math.max(nI, nO) * DP, PLX + PLW) + 44;
    const BAR24 = 20, DV_T = 40, DV_H = 128, DV_B = DV_T + DV_H;
    const L1T = DV_B + 38, L1B = DV_B + 124;
    const PT = L1B + 80, PB = PT + PH;                                            // PLC (üstte AC ve 24 V hatları için boşluk)
    const L2T = PB + 34, L2B = PB + 120;
    const LD_T = L2B + 14, LD_B = LD_T + DV_H, BAR0 = LD_B + 34, H = BAR0 + 34;
    const TL = ['L1', 'N', 'PE', 'L+', 'M', '1M', ...Array.from({ length: 8 }, (_, i) => 'I0.' + i)];
    const BL = [];
    for (let i = 0; i < nDQ; i++) {
      if (i % 3 === 0) BL.push((i / 3 + 1) + 'L');
      BL.push('Q0.' + i);
    }
    const body = { kind: 'plc', x: PLX, y: PT, w: PLW, h: PH, nDQ,
      top: TL.map(num => ({ num })), bot: BL.map(num => ({ num })) };
    const fuse = { kind: 'mcb1', id: 'F2', x: 65, y: PT - 272, w: 44, h: 190, rating: 'C6',
      top: [{ num: '1' }], bot: [{ num: '2' }] };
    const [f2Line, f2Load] = PL.panoInternal.layout(fuse);
    const pins = PL.panoInternal.layout(body), inputs = pins.filter(p => p.up), outputs = pins.filter(p => !p.up);
    const xt = i => inputs[i].x, xb = i => outputs[i].x;
    const WLead = inputs[0].y, WLoad = outputs[0].y;
    const wires = [], wireEnds = {};
    const wdata = [];
    const addW = (pts, color, cls, attrs, fer, zs, signal) => {
      wdata.push({ pts, color, cls: cls || '', attrs: attrs || '', fer, zs });
      const d = 'M' + pts.map(point => point.join(' ')).join('L');
      if (signal) wireEnds[fer[2]] = signal;
      wires.push(`<g class="pvw ${cls || ''}${signal ? ' cw' : ''}" ${attrs || ''}${signal ? ` data-net="${fer[2]}"><title>${esc(signal.join(' → '))}</title><path class="pv-wire-hit" d="${d}"/>` : '>'}<path class="pvc" style="stroke:${color}" d="${d}"/><path class="pvf" d="${d}"/></g>`);
      if (fer) wires.push(`<g class="pvfer"><rect x="${fer[0] - 12}" y="${fer[1] - 7}" width="24" height="14" rx="2.5"/><text x="${fer[0]}" y="${fer[1] + 3.6}" text-anchor="middle">${esc(fer[2])}</text></g>`);
    };
    const bodyArt = `<g class="pano plc-wired-body">${PL.panoInternal.plcBody(body)}<g class="dev pv-fuse">${PL.panoInternal.breakerBody(fuse)}</g></g>`;
    let front = `<text class="pvtag" x="${PLX - 24}" y="${PT + PH / 2}">-PLC1</text><text class="pvtag" x="${f2Line.x}" y="${fuse.y - 10}">-F2</text>`;

    /* ---- besleme kabloları ---- */
    const RED = '#bc2934', BLUE = '#2864ac', BROWN = '#8b4829', GREEN = '#218447';
    const sY = WLead;
    const laneAC = [PT - 14, PT - 28, PT - 42, PT - 56, PT - 70];
    // 230 V AC: sola, şebekeye
    const feedY = f2Load.y + 26, neutralX = 50, feedX = 20;
    addW([[40, f2Line.y], [f2Line.x, f2Line.y]], BROWN, 'supply');
    front += `<text class="pvz2" x="36" y="${f2Line.y + 4}" text-anchor="end">L1</text>`;
    addW([[f2Load.x, f2Load.y], [f2Load.x, feedY], [xt(0), feedY], [xt(0), sY]], RED, 'rail', '', [xt(0), PT - 6, '4']);
    for (const [n, k, color, x] of [['N', 1, BLUE, neutralX], ['PE', 2, GREEN, 53]]) {
      const lane = k === 1 ? laneAC[2] : laneAC[0];
      addW([[xt(k), sY], [xt(k), lane], [x, lane]], color, k === 1 ? 'neutral' : 'pe', '', [xt(k), PT - 6, n]);
      front += `<text class="pvz2" x="${x - 8}" y="${lane + 4}" text-anchor="end">${n}</text>`;
    }
    addW([[neutralX, laneAC[2]], [neutralX, BAR0]], BLUE, 'neutral');
    if (M.outs.length) {
      addW([[f2Load.x, feedY], [feedX, feedY], [feedX, PB + 14 + (nG - 1) * 8]], RED, 'rail');
    }
    addW([[xt(3), sY], [xt(3), laneAC[3]], [24, laneAC[3]], [24, BAR24]], RED, 'rail', 'data-rail="p"', [xt(3), PT - 6, '9']);
    addW([[xt(5), sY], [xt(5), PT - 8], [xt(4), PT - 8], [xt(4), sY]], BLUE, 'neutral');
    for (let g = 0; M.outs.length && g < nG; g++) {
      const m = g * 4, x = xb(m), lane = PB + 14 + g * 8;
      addW([[x, WLoad], [x, lane], [feedX, lane]], RED, 'rail', '', [x, PB + 12, '4']);
    }

    /* ---- şerit atama ---- */
    function lanes(items, y0, y1) {
      const right = items.filter(o => o.xt > o.xs + 0.5).sort((a, b) => b.xs - a.xs), left = items.filter(o => o.xt < o.xs - 0.5).sort((a, b) => a.xs - b.xs);
      const all = right.concat(left); const sp = Math.min(10, (y1 - y0) / Math.max(1, all.length)); all.forEach((o, r) => (o.lane = y0 + 6 + r * sp));
    }
    const inW = M.ins.map((o, k) => ({ o, k, xs: devX(k), xt: xt(6 + o.i) })); lanes(inW, L1T, L1B);
    inW.forEach(w => {
      const ly = w.lane || (DV_B + 20);
      addW([[w.xs, DV_B - 18], [w.xs, ly], [w.xt, ly], [w.xt, sY]], RED, 'sig', `data-w="i${w.o.i}"`, [w.xt, PT - 6, String(10 + w.o.i)], [60, 120],
        [w.o.tag + ':' + (w.o.kind === 'NC' ? '12' : '14'), '-PLC1:' + w.o.a]);
      addW([[w.xs, BAR24], [w.xs, DV_T + 18]], RED, 'rail', '', null, [14, 60]);
    });
    const outW = M.outs.map((o, k) => ({ o, k, xs: xb(qm(o.i)), xt: devX(k) })); lanes(outW, L2T + 24, L2B);
    outW.forEach(w => {
      const ly = w.lane || (PB + 40);
      addW([[w.xs, WLoad], [w.xs, ly], [w.xt, ly], [w.xt, LD_T + 18]], RED, 'sig', `data-w="o${w.o.i}"`, [w.xs, PB + 24, String(20 + w.o.i)], [120, 60],
        ['-PLC1:' + w.o.a, w.o.tag + ':' + (w.o.kind === 'lamp' ? 'X1' : 'A1')]);
      addW([[w.xt, LD_B - 18], [w.xt, BAR0]], BLUE, 'neutral');
    });

    /* ---- saha modülleri ---- */
    let fld = '';
    const mscrew = (x, y) => `<g class="pvs"><circle class="pvsh" cx="${x + 1}" cy="${y + 1.3}" r="6.2"/><circle class="pvsc" cx="${x}" cy="${y}" r="6.2"/><path class="pvsl" d="M${x - 3.6} ${y - 1.5}L${x + 3.6} ${y + 1.5}M${x + 1.5} ${y - 3.6}L${x - 1.5} ${y + 3.6}"/></g>`;
    M.ins.forEach((o, i) => {
      const x = devX(i), nc = o.kind === 'NC', sens = o.kind === 'sens', sw = o.kind === 'sw';
      fld += `<g class="pvin ${sens ? 'sensor' : sw ? 'selector' : nc ? 'button-photo stop' : 'button-photo'}" data-i="${o.i}"${sens ? '' : ` data-act="input:${o.i}"`}><title>${esc(o.tag + ' · ' + o.label + ' (' + o.a + ')')}</title>`
        + `<rect class="pvsh2" x="${x - 25}" y="${DV_T + 6}" width="52" height="${DV_H}" rx="7"/><rect class="pvmod" x="${x - 26}" y="${DV_T}" width="52" height="${DV_H}" rx="7"/>${mscrew(x, DV_T + 18)}${mscrew(x, DV_B - 18)}`;
      if (sens) fld += `<svg class="pano" x="${x - 27}" y="${DV_T + 46}" width="54" height="35" viewBox="0 0 80 25">${PL.panoInternal.proxFace(0, 0)}</svg>`
        + `<circle class="pvled sens" cx="${x}" cy="${DV_T + 91}" r="4"/><text class="pvn2" x="${x}" y="${DV_T + 121}" text-anchor="middle">NO</text>`;
      else if (sw) fld += `<circle class="pvring" cx="${x}" cy="${DV_T + 62}" r="21"/><circle class="pvhead sel" cx="${x}" cy="${DV_T + 62}" r="16.5"/><path class="pvmark" d="M${x} ${DV_T + 62}l7 -8"/>`;
      else fld += PL.DeviceArt.svg('kumanda-butonlari', x - 35, DV_T + 27, 70, 70)
        + `<circle class="pvhead" cx="${x}" cy="${DV_T + 62}" r="16.5"/>`;
      fld += `<text class="pvn2 pv-pin-number" x="${x + 10}" y="${DV_T + 21}">${nc ? '11' : '13'}</text>`
        + `<text class="pvn2 pv-pin-number" x="${x + 10}" y="${DV_B - 15}">${nc ? '12' : '14'}</text>`;
      fld += '</g>';
      front += `<text class="pvtag" x="${x}" y="${DV_B + 14}">${esc(o.tag)}</text><text class="pvtag s" x="${x}" y="${DV_B + 25}">${esc(cut(o.label, 11))}</text>`;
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
      fld += `<text class="pvn2 pv-pin-number" x="${x + 10}" y="${LD_T + 21}">${o.kind === 'lamp' ? 'X1' : 'A1'}</text>`
        + `<text class="pvn2 pv-pin-number" x="${x + 10}" y="${LD_B - 15}">${o.kind === 'lamp' ? 'X2' : 'A2'}</text>`;
      fld += '</g>';
      front += `<text class="pvtag" x="${x}" y="${LD_B + 14}">${esc(o.tag)}</text><text class="pvtag s" x="${x}" y="${LD_B + 25}">${esc(cut(o.label, 11))}</text>`;
    });
    const junction = (x, y, color) => `<circle class="pv-junction" cx="${x}" cy="${y}" r="3.5" fill="${color}"/>`;
    const bus = (devices, x, y, color, label) => {
      addW([[x, y], [devices.length ? devX(devices.length - 1) : x + 24, y]], color, 'rail');
      front += `<text class="pvz2" x="${x}" y="${y - 6}">${label}</text>`;
      devices.slice(0, -1).forEach((_, i) => { front += junction(devX(i), y, color); });
    };
    bus(M.ins, 24, BAR24, RED, '+24 V');
    bus(M.outs, neutralX, BAR0, BLUE, 'N');
    front += junction(neutralX, laneAC[2], BLUE);
    if (M.outs.length) {
      front += junction(f2Load.x, feedY, RED);
      for (let g = 0; g < nG - 1; g++) front += junction(feedX, PB + 14 + g * 8, RED);
    }
    const sheet = PL.Norm.diagramSheet(W, H, 'plc-visual', plc.p.name, 'Görsel bağlantı');
    const el = document.createElement('div'); el.className = 'pv-wrap';
    el.innerHTML = `<svg class="pv-svg pv-visual" viewBox="${sheet.viewBox}" role="img" aria-label="${esc(plc.p.name)} görsel bağlantı">${sheet.bg}${bodyArt}${fld}<g class="pv-wiring">${wires.join('')}${front}</g></svg>`
      + `<p class="small muted pv-note">F2 sigortası PLC’nin 230 V AC beslemesini açar. Bir sinyal telini seçerek bağlandığı iki ucu görün. PLC girişleri 24 V DC ile çalışır.</p>`;
    const geo = { W, H, PT, PB, PLX, PLW, PH, xt, xb, qm, nDQ, nB: BL.length, devX, DV_T, DV_H, DV_B, LD_T, LD_H: DV_H, LD_B, BAR24, BAR0, TL, BL, M, wdata, nI, nO };
    const q = s => [...el.querySelectorAll(s)];
    const ref = { ins: q('.pvin'), outs: q('.pvout'), iled: q('[data-di]'), oled: q('[data-dq]'), sig: q('.pvw[data-w]'), rails: q('.pvw.rail'), run: q('[data-run]'), fuse: el.querySelector('.pv-fuse') };
    return {
      el, geo,
      attachViewport(fullscreen) { this.view = mountDrawing(el, plc, 'PLC görseli', fullscreen, wireEnds); },
      dispose() { this.view?.dispose(); },
      update() {
        const m = plc.mem;
        ref.ins.forEach(g => { const i = +g.dataset.i; g.classList.toggle('down', !!plc.pressed[i]); g.classList.toggle('on', !!m.I[i]); });
        ref.outs.forEach(g => g.classList.toggle('on', !!m.Q[+g.dataset.out]));
        ref.iled.forEach(l => l.classList.toggle('on', !!m.I[+l.dataset.di]));
        ref.oled.forEach(l => l.classList.toggle('on', !!m.Q[+l.dataset.dq]));
        ref.sig.forEach(w => { const k = w.dataset.w; const on = k[0] === 'i' ? !!m.I[+k.slice(1)] : !!m.Q[+k.slice(1)]; w.classList.toggle('live', on); });
        ref.rails.forEach(w => w.classList.toggle('live', plc.panelPower.control));
        ref.run.forEach(l => l.classList.toggle('on', plc.panelPower.control && plc.running));
        ref.fuse.classList.toggle('on', plc.panelPower.control);
      }
    };
  }

  PL.PlcView = { schema, visual };
})(window);
