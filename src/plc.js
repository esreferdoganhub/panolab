/* PanoLab — PLC ladder (merdiven) diyagramı simülatörü */
(function (root) {
  'use strict';
  const { h, store, toast, modal, shareModal, uid } = root.UI;
  const COLS = 6, CW = 86, RH = 62, X0 = 22;
  const XC = X0 + COLS * CW; const XR = XC + 120;

  const ADDR = {
    I: [...Array(8)].map((_, i) => 'I0.' + i), Q: [...Array(8)].map((_, i) => 'Q0.' + i),
    M: [...Array(8)].map((_, i) => 'M0.' + i), T: [...Array(8)].map((_, i) => 'T' + i), C: ['C0', 'C1', 'C2', 'C3']
  };
  const CELL_T = { no: 'NO kontak', nc: 'NC kontak', h: 'Yatay bağlantı' };
  const COIL_T = { out: 'Çıkış bobini ( )', set: 'Set bobini (S)', rst: 'Reset bobini (R)', ton: 'TON zamanlayıcı', tof: 'TOF zamanlayıcı', ctu: 'CTU sayıcı' };

  /* ---------- program oluşturucu ---------- */
  function rung(comment, rows, coils, links = []) {
    const cells = rows.map(row => {
      const out = []; for (let c = 0; c < COLS; c++) {
        const s = row[c];
        if (!s) out.push(null);
        else if (s === 'h') out.push({ t: 'h' });
        else { const [t, a] = s.split(':'); out.push({ t, a }); }
      }
      return out;
    });
    // ana satırı bobine kadar yatay çizgiyle doldur
    if (coils[0]) { const r0 = cells[0]; let last = -1; r0.forEach((x, i) => { if (x) last = i; }); for (let i = last + 1; i < COLS; i++) r0[i] = { t: 'h' }; }
    cells.forEach((r, ri) => { if (ri && coils[ri]) { let last = -1; r.forEach((x, i) => { if (x) last = i; }); for (let i = last + 1; i < COLS; i++) r[i] = { t: 'h' }; } });
    return {
      id: uid(), comment, rows: rows.length, cells,
      coils: rows.map((_, i) => { const s = coils[i]; if (!s) return null; const [t, a, p] = s.split(':'); return { t, a, p: p ? +p : (t === 'ctu' ? 5 : 3) }; }),
      v: links.map(([r, b]) => r + ':' + b)
    };
  }
  const io = (ins, outs) => ({
    inputs: ADDR.I.map((a, i) => Object.assign({ a, label: '', kind: 'NO' }, ins[i] || {})),
    outputs: ADDR.Q.map((a, i) => Object.assign({ a, label: '', kind: 'lamp', color: 'green' }, outs[i] || {}))
  });

  const PROGS = [
    Object.assign({ id: 'plc-muhur', name: 'Start-Stop (mühürleme)', desc: 'Stop butonu sahada NC bağlıdır, bu yüzden I0.0 normalde 1’dir ve programda NO kontak olarak kullanılır. Tel koparsa motor durur.',
      rungs: [rung('Motor: Start ile çalış, mühürle, Stop ile dur', [['no:I0.1', 'no:I0.0'], ['no:Q0.0']], ['out:Q0.0'], [[0, 1]]),
        rung('Çalışıyor lambası', [['no:Q0.0']], ['out:Q0.1'])] },
      io([{ label: 'Stop', kind: 'NC' }, { label: 'Start' }], [{ label: 'Motor', kind: 'motor' }, { label: 'Çalışıyor', color: 'green' }])),
    Object.assign({ id: 'plc-ilerigeri', reverseOutputs: [0, 1], name: 'İleri-geri (kilitlemeli)', desc: 'Her yön kendi Start’ı ile çalışır ve diğer yönün çıkışı NC kontakla kilitlenir.',
      rungs: [rung('İleri', [['no:I0.1', 'no:I0.0', 'nc:Q0.1'], ['no:Q0.0']], ['out:Q0.0'], [[0, 1]]),
        rung('Geri', [['no:I0.2', 'no:I0.0', 'nc:Q0.0'], ['no:Q0.1']], ['out:Q0.1'], [[0, 1]])] },
      io([{ label: 'Stop', kind: 'NC' }, { label: 'İleri' }, { label: 'Geri' }], [{ label: 'İleri', kind: 'motor' }, { label: 'Geri', kind: 'motor' }])),
    Object.assign({ id: 'plc-ton', name: 'Gecikmeli çalıştırma (TON)', desc: 'Start ile M0.0 mühürlenir. Motor 1 hemen, motor 2 ise T0 süresi (5 s) dolunca çalışır.',
      rungs: [rung('Çalışma hafızası', [['no:I0.1', 'no:I0.0'], ['no:M0.0']], ['out:M0.0'], [[0, 1]]),
        rung('Motor 1', [['no:M0.0']], ['out:Q0.0']),
        rung('5 saniye gecikme', [['no:M0.0']], ['ton:T0:5']),
        rung('Motor 2', [['no:T0']], ['out:Q0.1'])] },
      io([{ label: 'Stop', kind: 'NC' }, { label: 'Start' }], [{ label: 'Motor 1', kind: 'motor' }, { label: 'Motor 2', kind: 'motor' }])),
    Object.assign({ id: 'plc-flasor', name: 'Flaşör', desc: 'İki zamanlayıcı birbirini sıfırlar. Lamba 1 saniye yanar, 1 saniye söner.',
      rungs: [rung('Sönük süre', [['no:I0.0', 'nc:T1']], ['ton:T0:1']),
        rung('Yanık süre', [['no:T0']], ['ton:T1:1']),
        rung('Lamba', [['no:T0']], ['out:Q0.0'])] },
      io([{ label: 'Aç', kind: 'sw' }], [{ label: 'Uyarı', color: 'yellow' }])),
    Object.assign({ id: 'plc-sayici', name: 'Kutu sayma (CTU)', desc: 'Sensör her ürün geçişinde sayar. 5 ürün olunca bant durur ve “Kutu doldu” lambası yanar. Reset ile yeni kutuya geçilir.',
      rungs: [rung('Ürün sayacı', [['no:I0.0']], ['ctu:C0:5']),
        rung('Sayacı sıfırla', [['no:I0.1']], ['rst:C0']),
        rung('Kutu doldu', [['no:C0']], ['out:Q0.0']),
        rung('Bant motoru', [['nc:C0']], ['out:Q0.1'])] },
      io([{ label: 'Sensör' }, { label: 'Reset' }], [{ label: 'Kutu doldu', color: 'red' }, { label: 'Bant', kind: 'motor' }])),
    Object.assign({ id: 'plc-setreset', name: 'Set / Reset', desc: 'Set bobini çıkışı 1 yapar ve öyle bırakır. Reset bobini 0 yapar. Mühürlemeye alternatiftir.',
      rungs: [rung('Aç', [['no:I0.0']], ['set:Q0.0']), rung('Kapat', [['no:I0.1']], ['rst:Q0.0'])] },
      io([{ label: 'Aç' }, { label: 'Kapat' }], [{ label: 'Lamba', color: 'green' }]))
  ];


  /* =====================================================================
     SÜREÇ SAHNELERİ: çalışma modeli (saf JS, DOM yok) + SVG çizimi
     Her dünya: I[] (sensör girişleri), M{} (HMI etiketleri), reset(), step(dt,Q), svg(ctx), act(ad)
     ===================================================================== */
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lampC = c => (root.PL && root.PL.LAMP && root.PL.LAMP[c]) || '#2fbf5b';
  const RT = (x, y, w, hh, c, rx) => `<rect class="${c}" x="${x}" y="${y}" width="${w}" height="${hh}"${rx ? ' rx="' + rx + '"' : ''}/>`;
  const CI = (x, y, r, c, st) => `<circle class="${c}" cx="${x}" cy="${y}" r="${r}"${st ? ' style="' + st + '"' : ''}/>`;
  const LN = (x1, y1, x2, y2, c) => `<line class="${c || 'ln'}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`;
  const TX = (x, y, s, c, a) => `<text class="${c || 'tx'}" x="${x}" y="${y}" text-anchor="${a || 'middle'}">${esc(s)}</text>`;
  const PA = (d, c, st) => `<path class="${c}" d="${d}"${st ? ' style="' + st + '"' : ''}/>`;
  const lampS = (x, y, on, color, r) => CI(x, y, r || 11, 'lp' + (on ? ' on' : ''), '--lc:' + lampC(color));
  const sBtn = (i, x, y, lab, tone, down) => `<g class="sb ${tone}${down ? ' dn' : ''}" data-in="${i}"><circle class="hit" cx="${x}" cy="${y}" r="26"/><circle class="cap" cx="${x}" cy="${y}" r="${down ? 13 : 16}"/>${lab ? TX(x, y + 40, lab) : ''}</g>`;
  const aBtn = (name, x, y, w, lab, on) => `<g class="ab${on ? ' on' : ''}" data-act="${name}"><rect class="hit" x="${x - 4}" y="${y - 8}" width="${w + 8}" height="50"/><rect class="cap" x="${x}" y="${y}" width="${w}" height="34" rx="6"/>${TX(x + w / 2, y + 23, lab)}</g>`;
  const lsw = (x, y, on, c) => RT(x, y, 12, 12, 'ls' + (on ? ' on' : '') + (c ? ' ' + c : ''), 2);
  const fanS = (cx, cy, r, ang) => `<g transform="translate(${cx} ${cy}) rotate(${(ang % 360).toFixed(1)})">${[0, 120, 240].map(a => `<ellipse class="bl" cx="0" cy="${-r / 2}" rx="${r / 4}" ry="${r / 2}" transform="rotate(${a})"/>`).join('')}</g>${CI(cx, cy, r / 6, 'hub')}`;
  const beltS = (x, y, w, hh, ph) => {
    let s = RT(x, y, w, hh, 'bt', hh / 2); const o = ((ph % 22) + 22) % 22;
    for (let cx = x + hh / 2 + o - 22; cx < x + w - hh / 2; cx += 22) if (cx > x + hh / 2) s += LN(cx, y + 4, cx, y + hh - 4, 'lm');
    return s + CI(x + hh / 2, y + hh / 2, hh / 2 - 4, 'rl') + CI(x + w - hh / 2, y + hh / 2, hh / 2 - 4, 'rl');
  };
  const ctuPV = p => { let v = 0; (p.rungs || []).forEach(r => r.coils.forEach(c => { if (c && c.t === 'ctu' && c.a === 'C0') v = c.p; })); return v; };
  const dashOff = w => 'stroke-dashoffset:' + (-w.t * 55).toFixed(1);

  const WORLDS = {};

  /* 1 — trafik lambası */
  WORLDS.trafik = () => {
    const w = { t: 0, I: [], cars: [], ped: { y: 226, mv: 0, wait: false }, vb: [480, 280] };
    w.reset = () => { w.cars = [{ x: 40 }, { x: -90 }, { x: -220 }]; w.ped = { y: 226, mv: 0, wait: false }; };
    w.step = (dt, Q) => {
      w.t += dt; const green = Q[2]; let lead = null;
      w.cars.slice().sort((a, b) => b.x - a.x).forEach(c => {
        let lim = lead ? lead.x - 58 : 1e9;
        if (!green && c.x + 44 <= 214) lim = Math.min(lim, 214 - 44);
        const nx = Math.min(c.x + 75 * dt, lim); if (nx > c.x) c.x = nx; lead = c;
      });
      w.cars.forEach(c => { if (c.x > 500) c.x = Math.min(...w.cars.filter(k => k !== c).map(k => k.x), 0) - 90; });
      const p = w.ped; if (!Q[3]) p.wait = false;
      if (!p.mv && Q[3] && !p.wait) p.mv = p.y > 160 ? -1 : 1;
      if (p.mv) { p.y += p.mv * 42 * dt; if (p.y <= 100) { p.y = 100; p.mv = 0; p.wait = true; } if (p.y >= 226) { p.y = 226; p.mv = 0; p.wait = true; } }
    };
    w.svg = ctx => {
      const Q = ctx.mem.Q, P = ctx.pressed; let s = RT(0, 0, 480, 110, 'wlk') + RT(0, 200, 480, 80, 'wlk') + RT(0, 110, 480, 90, 'rd') + LN(0, 155, 480, 155, 'dash');
      for (let y = 114; y < 196; y += 16) s += RT(232, y, 30, 9, 'zb');
      s += RT(212, 156, 4, 44, 'zb');
      w.cars.forEach((c, k) => { s += RT(c.x, 164, 44, 18, 'cr' + (k % 3), 5) + RT(c.x + 10, 156, 24, 12, 'cr' + (k % 3), 4) + CI(c.x + 10, 183, 5, 'wh') + CI(c.x + 34, 183, 5, 'wh'); });
      s += LN(196, 0, 196, 110, 'ln') + RT(182, 8, 28, 88, 'hd', 6) + lampS(196, 28, Q[0], 'red') + lampS(196, 52, Q[1], 'yellow') + lampS(196, 76, Q[2], 'green');
      s += LN(290, 206, 290, 280, 'ln') + RT(276, 208, 28, 56, 'hd', 6) + lampS(290, 224, Q[4], 'red', 9) + lampS(290, 248, Q[3], 'green', 9);
      s += sBtn(0, 345, 232, 'Yaya', 'no', P[0]) + lampS(410, 232, Q[5], 'white', 9) + TX(410, 266, 'İstek');
      const py = w.ped.y; s += CI(247, py - 12, 5, 'pd') + LN(247, py - 7, 247, py + 7, 'pdl') + LN(247, py + 7, 243, py + 16, 'pdl') + LN(247, py + 7, 251, py + 16, 'pdl') + LN(240, py - 2, 254, py - 2, 'pdl');
      return s;
    };
    return w;
  };

  /* 2 — garaj kapısı */
  WORLDS.garaj = () => {
    const w = { t: 0, I: [], pos: 0, obst: false, ang: 0, vb: [480, 280] };
    w.sense = () => { w.I[3] = w.pos >= 0.995; w.I[4] = w.pos <= 0.005; w.I[5] = !w.obst; };
    w.reset = () => { w.pos = 0; w.obst = false; w.sense(); };
    w.step = (dt, Q) => {
      w.t += dt; const d = Q[0] && !Q[1] ? 1 : Q[1] && !Q[0] ? -1 : 0;
      if (d) { w.pos = clamp(w.pos + d * dt / 4, 0, 1); if (w.obst && d < 0) w.pos = Math.max(w.pos, 0.3); w.ang += d * dt * 360; }
      w.sense();
    };
    w.act = n => { if (n === 'obst') w.obst = !w.obst; };
    w.svg = ctx => {
      const P = ctx.pressed, Q = ctx.mem.Q, I = w.I; const dh = 130 * (1 - w.pos);
      let s = RT(80, 40, 260, 192, 'wl') + RT(130, 100, 160, 130, 'ins') + RT(120, 80, 180, 20, 'hd', 3);
      if (dh > 0) { s += RT(130, 100, 160, dh, 'dr'); for (let y = 126; y < 100 + dh; y += 26) s += LN(130, y, 290, y, 'dl'); }
      s += LN(50, 232, 370, 232, 'ln');
      s += CI(210, 58, 15, 's') + LN(210, 58, 210 + 12 * Math.cos(w.ang * Math.PI / 180), 58 + 12 * Math.sin(w.ang * Math.PI / 180), 'pdl') + TX(210, 26, 'Motor') + lampS(250, 58, Q[2], 'yellow', 9);
      s += lsw(306, 98, I[3]) + TX(318, 90, 'Üst') + lsw(306, 218, I[4]) + TX(318, 252, 'Alt');
      s += RT(120, 204, 8, 16, 'ls' + (I[5] ? ' on' : ' bad'), 2) + RT(292, 204, 8, 16, 'ls' + (I[5] ? ' on' : ' bad'), 2) + LN(128, 212, 292, 212, 'beam' + (I[5] ? '' : ' hot'));
      if (w.obst) s += RT(194, 190, 40, 40, 'bx') + TX(214, 183, 'Engel');
      s += sBtn(0, 420, 36, 'Stop', 'bad', P[0]) + sBtn(1, 420, 104, 'Aç', 'ok', P[1]) + sBtn(2, 420, 172, 'Kapat', 'no', P[2]) + aBtn('obst', 376, 232, 96, w.obst ? 'Engeli al' : 'Engel koy', w.obst);
      return s;
    };
    return w;
  };

  /* 3 — kutu boyu ayırma */
  WORLDS.sort = () => {
    const S = [170, 300], BW = 46, BH = 40, PAT = [0, 1, 0, 0, 1, 0, 1, 0];
    const w = { t: 0, I: [], boxes: [], pa: 0, pb: 0, nA: 0, nB: 0, bad: 0, feed: true, ph: 0, seq: 0, vb: [480, 300] };
    w.sense = () => {
      const at = (x, tall) => w.boxes.some(b => b.x <= x && x <= b.x + BW && b.dy < 18 && (!tall || b.tall));
      w.I[2] = at(S[0]); w.I[3] = at(S[0], true); w.I[4] = at(S[1]); w.I[5] = w.pa >= 0.98; w.I[6] = w.pb >= 0.98;
    };
    w.reset = () => { w.boxes = []; w.pa = w.pb = 0; w.nA = w.nB = w.bad = 0; w.seq = 0; w.feed = true; w.sense(); };
    w.spawn = tall => { if (w.boxes.every(b => b.x > 4)) w.boxes.push({ x: -BW, dy: 0, tall: !!tall }); };
    w.act = n => { if (n === 'big') w.spawn(1); else if (n === 'small') w.spawn(0); else if (n === 'feed') w.feed = !w.feed; };
    w.step = (dt, Q) => {
      w.t += dt; const run = Q[0];
      w.pa = clamp(w.pa + (Q[1] ? 1 : -1) * dt / 0.8, 0, 1); w.pb = clamp(w.pb + (Q[2] ? 1 : -1) * dt / 0.8, 0, 1);
      if (run) w.ph += 80 * dt;
      if (w.feed && run && w.boxes.every(b => b.x > 100)) { w.boxes.push({ x: -BW, dy: 0, tall: PAT[w.seq++ % PAT.length] === 1 }); }
      w.boxes.forEach(b => {
        const cx = b.x + BW / 2;
        [[S[0], w.pa, 'A'], [S[1], w.pb, 'B']].forEach(([x, e, k]) => {
          const fb = 78 + e * 110;
          if (Math.abs(cx - (x - 23)) < 34 && fb > 100 + b.dy) { b.dy = fb - 100; b.bin = k; }
        });
        if (run && b.dy < 20) b.x += 80 * dt;
      });
      w.boxes = w.boxes.filter(b => {
        if (b.dy >= 84) { if (b.bin === 'A') { w.nA++; if (!b.tall) w.bad++; } else { w.nB++; if (b.tall) w.bad++; } return false; }
        if (b.x > 480) { w.bad++; return false; } return true;
      });
      w.sense();
    };
    w.svg = ctx => {
      const P = ctx.pressed, Q = ctx.mem.Q, I = w.I; let s = '';
      [[S[0], 'A', w.nA], [S[1], 'B', w.nB]].forEach(([x, k, n]) => { s += RT(x - 64, 196, 84, 90, 'bin', 4) + TX(x - 22, 236, n, 'tx big') + TX(x - 22, 270, k === 'A' ? 'Yüksek' : 'Alçak'); });
      s += RT(10, 92, 460, 56, 'bt', 6); for (let x = ((w.ph % 24) + 24) % 24 + 10; x < 466; x += 24) s += LN(x, 96, x, 144, 'lm');
      [[S[0], w.pa, Q[1], 'A', I[2], I[3]], [S[1], w.pb, Q[2], 'B', I[4], null]].forEach(([x, e, q, k, i1, i2]) => {
        const fb = 78 + e * 110;
        s += RT(x - 38, 4, 30, 40, 's', 4) + TX(x - 23, 31, k) + RT(x - 27, 44, 8, fb - 52, 'rod') + RT(x - 51, fb - 8, 56, 8, 'face') + lampS(x + 16, 24, q, 'yellow', 6);
        s += LN(x, 92, x, 148, 'beam' + (i1 ? ' hot' : '')) + lampS(x + 14, 66, i1, 'white', 6) + (i2 !== null ? lampS(x + 30, 66, i2, 'white', 6) : '');
      });
      w.boxes.forEach(b => { const y = 100 + b.dy; s += RT(b.x, y, BW, BH, 'bx' + (b.tall ? ' tall' : ''), 3); if (b.tall) s += RT(b.x, y, BW, 12, 'bxt', 3); });
      s += aBtn('big', 6, 4, 96, '+ Yüksek') + aBtn('small', 6, 46, 96, '+ Alçak') + aBtn('feed', 372, 6, 100, 'Oto besle', w.feed);
      s += sBtn(0, 395, 232, 'Stop', 'bad', P[0]) + sBtn(1, 446, 232, 'Start', 'ok', P[1]) + TX(14, 296, 'Koyu şeritli kutu yüksektir', 'tx mu', 'start');
      return s;
    };
    return w;
  };

  /* depo ve karıştırıcı için ortak çizim parçaları */
  const tankSvg = (x0, x1, yTop, yBot) => `<path class="tk" d="M${x0} ${yTop} V${yBot} H${x1} V${yTop}"/>`;

  /* 4 — depo doldurma / boşaltma */
  WORLDS.depo = () => {
    const w = { t: 0, I: [], L: 0.12, ang: 0, over: false, vb: [480, 290] };
    w.sense = () => { w.I[2] = w.L >= 0.25; w.I[3] = w.L >= 0.8; };
    w.reset = () => { w.L = 0.12; w.over = false; w.sense(); };
    w.step = (dt, Q) => {
      w.t += dt; if (Q[0]) { w.L += dt * 0.1; w.ang += dt * 420; } if (Q[1]) w.L -= dt * 0.16;
      if (w.L >= 1) { w.L = 1; w.over = true; } else if (w.L < 0.9) w.over = false; w.L = Math.max(0, w.L); w.sense();
    };
    w.svg = ctx => {
      const P = ctx.pressed, Q = ctx.mem.Q, I = w.I; const hh = 170 * w.L;
      let s = RT(192, 230 - hh, 126, hh, 'liqA') + tankSvg(190, 320, 60, 230);
      s += PA('M92 60 H255 V100', 'pp' + (Q[0] ? ' fl' : ''), dashOff(w)) + CI(70, 60, 22, 's') + fanS(70, 60, 30, w.ang) + TX(70, 104, 'Pompa');
      s += PA('M320 215 H405', 'pp' + (Q[1] ? ' fl' : ''), dashOff(w)) + PA('M348 203 L372 227 V203 L348 227 Z', 'vl' + (Q[1] ? ' on' : '')) + TX(360, 252, 'Valf');
      [[0.25, 'Alt', I[2]], [0.8, 'Üst', I[3]]].forEach(([k, n, on]) => { const y = 230 - 170 * k; s += LN(172, y, 190, y, 'ln') + lampS(162, y, on, 'green', 8) + TX(142, y + 6, n, 'tx', 'end'); });
      if (w.over) s += TX(255, 40, 'TAŞTI!', 'tx bold');
      s += sBtn(0, 440, 36, 'Stop', 'bad', P[0]) + sBtn(1, 440, 104, 'Start', 'ok', P[1]) + sBtn(4, 440, 172, 'Boşalt', 'no', P[4]);
      s += lampS(225, 262, Q[2], 'green', 9) + TX(225, 284, 'Dolu') + lampS(300, 262, Q[3], 'red', 9) + TX(300, 284, 'Düşük');
      return s;
    };
    return w;
  };

  /* 6 — iki sıvılı karıştırıcı */
  WORLDS.karistirici = () => {
    const w = { t: 0, I: [], A: 0, B: 0, m: 0, ang: 0, vb: [480, 300] };
    w.L = () => w.A + w.B;
    w.sense = () => { const L = w.L(); w.I[2] = L >= 0.4; w.I[3] = L >= 0.75; w.I[4] = L <= 0.04; };
    w.reset = () => { w.A = w.B = w.m = 0; w.sense(); };
    w.step = (dt, Q) => {
      w.t += dt;
      if (Q[0]) w.A += dt * 0.2; if (Q[1]) w.B += dt * 0.2;
      if (Q[2]) { w.ang += dt * 600; if (w.A > 0.05 && w.B > 0.05) w.m = Math.min(1, w.m + dt / 4); }
      if (Q[3]) { const L = w.L(), r = Math.min(L, dt * 0.25); if (L > 0) { const k = (L - r) / L; w.A *= k; w.B *= k; } }
      if (Q[3] && w.L() < 0.02) { w.A = w.B = 0; w.m = 0; }
      w.A = Math.min(w.A, 1); w.B = Math.min(w.B, 1 - w.A); w.sense();
    };
    w.svg = ctx => {
      const P = ctx.pressed, Q = ctx.mem.Q, I = w.I, M = ctx.mem.M; const L = w.L(), yb = 250;
      let s = RT(192, yb - 170 * w.A, 146, 170 * w.A, 'liqA') + RT(192, yb - 170 * L, 146, 170 * w.B, 'liqB') + `<rect class="liqM" x="192" y="${yb - 170 * L}" width="146" height="${170 * L}" style="opacity:${w.m.toFixed(2)}"/>` + tankSvg(190, 340, 80, yb);
      s += PA('M20 60 H200 V110', 'pp pa' + (Q[0] ? ' fl' : ''), dashOff(w)) + PA('M470 60 H330 V110', 'pp pb' + (Q[1] ? ' fl' : ''), dashOff(w));
      [[110, Q[0], 'A'], [420, Q[1], 'B']].forEach(([x, q, n]) => { s += PA(`M${x - 12} ${48} L${x + 12} ${72} V48 L${x - 12} 72 Z`, 'vl' + (q ? ' on' : '')) + TX(x, 100, n); });
      const hw = 30 * Math.abs(Math.cos(w.ang * Math.PI / 180));
      s += RT(245, 8, 40, 30, 's', 4) + LN(265, 38, 265, 215, 'ln') + LN(265 - hw, 208, 265 + hw, 208, 'pdl') + TX(265, 66, 'M', 'tx');
      s += PA('M340 235 H400', 'pp' + (Q[3] ? ' fl' : ''), dashOff(w)) + PA('M358 223 L382 247 V223 L358 247 Z', 'vl' + (Q[3] ? ' on' : '')) + TX(370, 272, 'Boşaltma');
      [[0.4, 'S1', I[2]], [0.75, 'S2', I[3]], [0.04, 'Boş', I[4]]].forEach(([k, n, on]) => { const y = yb - 170 * k; s += LN(172, y, 190, y, 'ln') + lampS(162, y, on, 'green', 8) + TX(142, y + 6, n, 'tx', 'end'); });
      const st = M[1] ? 'A dolumu' : M[2] ? 'B dolumu' : M[3] ? 'Karıştırma' : M[4] ? 'Boşaltma' : 'Hazır';
      s += TX(410, 170, 'Durum', 'tx mu') + TX(410, 196, st, 'tx bold');
      s += sBtn(0, 46, 150, 'Stop', 'bad', P[0]) + sBtn(1, 46, 232, 'Start', 'ok', P[1]);
      return s;
    };
    return w;
  };

  /* 5 — çift bant */
  WORLDS.bant2 = () => {
    const w = { t: 0, I: [], boxes: [], ph1: 0, ph2: 0, ok: 0, drop: 0, feed: true, vb: [480, 290] };
    w.sense = () => { w.I[2] = w.boxes.some(b => b.st === 'b2' && b.x + 30 >= 425); };
    w.reset = () => { w.boxes = []; w.ok = w.drop = 0; w.feed = true; w.sense(); };
    w.act = n => { if (n === 'add') { if (w.boxes.every(b => b.st !== 'b1' || b.x > 60)) w.boxes.push({ x: 24, y: 90, st: 'b1', vy: 0 }); } else if (n === 'feed') w.feed = !w.feed; };
    w.step = (dt, Q) => {
      w.t += dt; const v = 70; if (Q[0]) w.ph1 += v * dt; if (Q[1]) w.ph2 += v * dt;
      if (w.feed && Q[0] && w.boxes.every(b => b.st !== 'b1' || b.x > 130)) w.boxes.push({ x: 24, y: 90, st: 'b1', vy: 0 });
      w.boxes.forEach(b => {
        if (b.st === 'b1') { if (Q[0]) b.x += v * dt; if (b.x + 15 >= 230) { b.st = 'fly'; b.vy = 0; } }
        else if (b.st === 'fly') {
          b.x += v * dt; b.vy += 520 * dt; b.y += b.vy * dt;
          if (b.x + 15 >= 250 && b.y + 30 >= 190) {
            if (w.boxes.some(o => o !== b && o.st === 'b2' && Math.abs(o.x - b.x) < 34)) { b.st = 'fall'; w.drop++; } else { b.st = 'b2'; b.y = 160; }
          } else if (b.x + 15 < 250 && b.y + 30 >= 262) { b.st = 'gone'; w.drop++; }
        } else if (b.st === 'fall') { b.y += 300 * dt; b.x += 25 * dt; if (b.y > 262) b.st = 'gone'; }
        else if (b.st === 'b2') { if (Q[1]) b.x += v * dt; if (b.x > 462) { b.st = 'gone'; w.ok++; } }
      });
      w.boxes = w.boxes.filter(b => b.st !== 'gone'); w.sense();
    };
    w.svg = ctx => {
      const P = ctx.pressed, Q = ctx.mem.Q; let s = LN(10, 270, 470, 270, 'ln');
      s += beltS(20, 120, 210, 24, w.ph1) + beltS(250, 190, 210, 24, w.ph2);
      s += LN(190, 144, 190, 270, 'ln') + LN(340, 214, 340, 270, 'ln') + TX(125, 112, 'Bant 1', 'tx mu') + TX(355, 238, 'Bant 2', 'tx mu');
      s += lampS(60, 166, Q[0], 'green', 8) + lampS(300, 236, Q[1], 'green', 8) + lsw(432, 172, w.I[2]);
      w.boxes.forEach(b => { s += RT(b.x, b.y, 30, 30, 'bx', 3); });
      s += TX(20, 22, 'Taşınan: ' + w.ok, 'tx', 'start') + TX(20, 46, 'Düşen: ' + w.drop, 'tx', 'start');
      s += aBtn('add', 352, 6, 116, 'Ürün ekle') + aBtn('feed', 352, 50, 116, 'Oto besle', w.feed);
      s += sBtn(0, 46, 208, 'Stop', 'bad', P[0]) + sBtn(1, 112, 208, 'Start', 'ok', P[1]);
      return s;
    };
    return w;
  };

  /* 7 — A+ B+ B− A− piston sırası */
  WORLDS.piston = () => {
    const w = { t: 0, I: [], a: 0, b: 0, vb: [480, 290] };
    w.sense = () => { w.I[2] = w.a <= 0.02; w.I[3] = w.a >= 0.98; w.I[4] = w.b <= 0.02; w.I[5] = w.b >= 0.98; };
    w.reset = () => { w.a = w.b = 0; w.sense(); };
    w.step = (dt, Q) => {
      w.t += dt;
      if (Q[0] && !Q[1]) w.a += dt / 1.2; else if (Q[1] && !Q[0]) w.a -= dt / 1.2;
      if (Q[2] && !Q[3]) w.b += dt / 1.2; else if (Q[3] && !Q[2]) w.b -= dt / 1.2;
      w.a = clamp(w.a, 0, 1); w.b = clamp(w.b, 0, 1); w.sense();
    };
    w.svg = ctx => {
      const P = ctx.pressed, Q = ctx.mem.Q, I = w.I, M = ctx.mem.M; let s = '';
      [[40, w.a, 'A', I[2], I[3], Q[0], Q[1]], [150, w.b, 'B', I[4], I[5], Q[2], Q[3]]].forEach(([y, e, k, l0, l1, f, bk]) => {
        s += RT(30, y, 110, 40, 's', 4) + TX(85, y + 27, k, 'tx bold') + RT(140, y + 14, 6 + e * 110, 12, 'rod') + RT(140 + e * 110, y + 4, 14, 32, 'face');
        s += lsw(146, y - 16, l0) + TX(152, y - 22, k.toLowerCase() + '0') + lsw(250, y - 16, l1) + TX(256, y - 22, k.toLowerCase() + '1');
        s += lampS(330, y + 8, f, 'green', 9) + TX(346, y + 14, k + '+', 'tx', 'start') + lampS(330, y + 38, bk, 'yellow', 9) + TX(346, y + 44, k + '−', 'tx', 'start');
      });
      ['1  A+', '2  B+', '3  B−', '4  A−'].forEach((t, k) => { s += RT(26 + k * 112, 236, 104, 36, 'stp' + (M[k] ? ' on' : ''), 6) + TX(78 + k * 112, 260, t); });
      s += sBtn(0, 430, 36, 'Stop', 'bad', P[0]) + sBtn(1, 430, 130, 'Start', 'ok', P[1]);
      return s;
    };
    return w;
  };

  /* 8 ve 11 — bant üzerinde ürün sayma (kasalı ya da kasasız) */
  const countWorld = o => () => {
    const SX = 300, BWd = 30;
    const w = { t: 0, I: [], M: {}, boxes: [], ph: 0, crate: { n: 0, st: 'ready', t: 0 }, press: 0, packOn: 0, miss: 0, packed: 0, vb: [480, 290] };
    w.sense = () => { w.I[o.si] = w.boxes.some(b => b.st === 'belt' && b.x <= SX && SX <= b.x + BWd); if (o.crate) w.I[o.ci] = w.crate.st === 'ready'; };
    w.reset = () => { w.boxes = []; w.crate = { n: 0, st: 'ready', t: 0 }; w.press = 0; w.packOn = 0; w.miss = 0; w.packed = 0; w.M = {}; w.sense(); };
    w.step = (dt, Q) => {
      w.t += dt; const run = Q[0], v = 80, c = w.crate;
      if (run) w.ph += v * dt;
      if (run && w.boxes.every(b => b.st !== 'belt' || b.x >= 20 + o.gap)) w.boxes.push({ x: 20, y: 120, st: 'belt', vy: 0 });
      w.boxes.forEach(b => {
        if (b.st === 'belt') { if (run) b.x += v * dt; if (b.x + 15 >= 330) { b.st = 'fall'; b.vy = 0; } }
        else if (b.st === 'fall') {
          b.x += v * dt; b.vy += 600 * dt; b.y += b.vy * dt; const cx = b.x + 15;
          if (o.crate) {
            const floor = 262 - Math.floor(c.n / 3) * 30;
            if (c.st === 'ready' && cx > 345 && cx < 425 && b.y + 30 >= floor) { c.n++; b.st = 'gone'; }
            else if (b.y > 262) { b.st = 'gone'; w.miss++; }
          } else if (b.y + 30 >= 262) b.st = 'gone';
        }
      });
      w.boxes = w.boxes.filter(b => b.st !== 'gone');
      if (o.crate) {
        w.press = clamp(w.press + (Q[1] ? 1 : -1) * dt / 0.5, 0, 1);
        if (Q[1]) w.packOn += dt; else { if (w.packOn >= 2.5 && c.st === 'ready') { c.st = 'leave'; c.t = 0; w.packed += c.n; } w.packOn = 0; }
        if (c.st === 'leave') { c.t += dt; if (c.t >= 0.8) { c.st = 'arrive'; c.t = 0; c.n = 0; } }
        else if (c.st === 'arrive') { c.t += dt; if (c.t >= 0.8) { c.st = 'ready'; c.t = 0; } }
      }
      w.sense();
    };
    w.svg = ctx => {
      const P = ctx.pressed, Q = ctx.mem.Q, c = w.crate, I = w.I; let s = LN(10, 272, 470, 272, 'ln');
      s += beltS(20, 150, 310, 26, w.ph) + LN(80, 176, 80, 272, 'ln') + LN(270, 176, 270, 272, 'ln');
      s += RT(294, 84, 12, 16, 'ls' + (I[o.si] ? ' on' : ''), 2) + LN(300, 100, 300, 150, 'beam' + (I[o.si] ? ' hot' : '')) + TX(300, 76, 'Sensör');
      if (o.crate) {
        const ox = c.st === 'leave' ? c.t * 260 : 0, oy = c.st === 'arrive' ? (1 - c.t / 0.8) * 80 : 0, op = c.st === 'leave' ? 1 - c.t / 0.8 : c.st === 'arrive' ? c.t / 0.8 : 1;
        s += `<g style="opacity:${op.toFixed(2)}" transform="translate(${ox.toFixed(0)} ${oy.toFixed(0)})">` + PA('M340 202 V272 H430 V202', 'tk');
        for (let k = 0; k < Math.min(c.n, 9); k++) s += RT(344 + (k % 3) * 28, 270 - (Math.floor(k / 3) + 1) * 28 + 0, 26, 26, 'bx', 3);
        s += '</g>' + LN(385, 100, 385, 120 + w.press * 58, 'ln') + RT(342, 120 + w.press * 58, 86, 8, 'face');
        s += lampS(440, 40, Q[2], 'red', 14) + TX(440, 76, 'Kasa dolu');
        s += sBtn(0, 46, 212, 'Stop', 'bad', P[0]) + sBtn(1, 118, 212, 'Start', 'ok', P[1]) + sBtn(4, 190, 212, 'Sıfırla', 'no', P[4]);
        s += TX(14, 22, 'Kasa: ' + c.n + ' adet', 'tx', 'start');
      } else {
        s += RT(345, 220, 90, 52, 'bin', 4) + lampS(432, 28, Q[1], 'green', 12) + TX(432, 62, 'Çalışıyor') + lampS(356, 28, Q[2], 'yellow', 12) + TX(356, 62, 'Parti');
        s += sBtn(0, 52, 212, 'Acil stop', 'bad', P[0]);
      }
      s += TX(14, o.crate ? 48 : 22, 'Sayaç C0: ' + ctx.mem.C[0].cv + ' / ' + ctuPV(ctx.p), 'tx', 'start');
      w.boxes.forEach(b => { s += RT(b.x, b.y, BWd, BWd, 'bx', 3); });
      return s;
    };
    return w;
  };
  WORLDS.sayici = countWorld({ si: 2, ci: 3, crate: true, gap: 200 });
  WORLDS.hmisay = countWorld({ si: 1, crate: false, gap: 150 });

  /* 9 ve 10 — motor sahneleri */
  const motorWorld = o => () => {
    const w = { t: 0, I: [], M: {}, spd: 0, ang: 0, vb: [480, 280] };
    w.reset = () => { w.spd = 0; w.M = {}; };
    w.step = (dt, Q) => { w.t += dt; w.spd = clamp(w.spd + (Q[0] ? 1 : -1) * dt / 1.2, 0, 1); w.ang += w.spd * dt * 700; };
    w.svg = ctx => {
      const P = ctx.pressed, Q = ctx.mem.Q; let s = '';
      if (o.three) {
        s += RT(150, 20, 150, 70, 's', 10) + RT(300, 44, 28, 22, 'rod') + RT(160, 30, 130, 8, 'lm') + TX(225, 66, 'Motor') + fanS(356, 55, 34, w.ang) + lampS(60, 48, Q[1], 'green', 13) + TX(60, 84, 'Çalışıyor');
        [80, 240, 400].forEach((cx, k) => {
          s += PA(`M${cx} 150 V118 H225 V90`, 'wr') + RT(cx - 62, 150, 124, 110, 'sheetb', 8) + TX(cx, 176, 'İstasyon ' + (k + 1), 'tx bold') + sBtn(3 + k, cx - 28, 212, 'Start', 'ok', P[3 + k]) + sBtn(k, cx + 28, 212, 'Stop', 'bad', P[k]);
        });
      } else {
        s += RT(120, 100, 170, 90, 's', 12) + RT(290, 130, 30, 30, 'rod') + RT(130, 112, 150, 8, 'lm') + TX(205, 172, 'Motor') + fanS(370, 145, 52, w.ang) + LN(340, 190, 340, 250, 'ln') + LN(400, 190, 400, 250, 'ln');
        s += RT(40, 40, 28, 100, 'hd', 6) + lampS(54, 62, Q[1], 'green', 10) + lampS(54, 98, Q[2], 'red', 10) + TX(54, 160, 'Kule', 'tx mu') + sBtn(0, 70, 232, 'Acil stop', 'bad', P[0]);
      }
      return s;
    };
    return w;
  };
  WORLDS.motor3 = motorWorld({ three: true });
  WORLDS.hmimotor = motorWorld({});

  /* ---------- ladder kısayolları ---------- */
  const one = (c, cells, coil) => rung(c, [cells], [coil]);
  const seal = (c, cells, a) => rung(c, [cells, ['no:' + a]], ['out:' + a], [[0, 1]]);
  const orr = (c, first, rest, alts, coil) => rung(c, [[first, ...rest], ...alts.map(a => [a])], [coil], alts.map((_, k) => [k, 1]));
  const fan = (c, conds, coils) => {
    const n = conds.length, rows = [conds], links = [];
    for (let k = 1; k < coils.length; k++) { const r = []; for (let j = n; j < COLS; j++) r[j] = 'h'; rows.push(r); links.push([k - 1, n]); }
    return rung(c, rows, coils, links);
  };
  const IN = (label, kind, n) => ({ label, kind: kind || 'NO', n });
  const OUT = (label, color, n, kind) => ({ label, color: color || 'green', n, kind: kind || 'lamp' });
  const MOT = (label, n) => OUT(label, 'green', n, 'motor');
  const SOL = (label, color, n) => OUT(label, color, n, 'solenoid');

  /* ---------- sahne tanımları ---------- */
  const SCENES = [
    {
      id: 'sc-trafik', name: 'Trafik lambası', world: 'trafik',
      desc: 'Araç lambası normalde yeşildir. Yaya butonuna basılınca istek hafızaya alınır; en az 3 saniye sonra sarı, sonra kırmızı yanar ve yayalara yeşil verilir.',
      build() {
        return Object.assign({
          names: { 'M0.0': 'Sarı faz', 'M0.1': 'Kırmızı faz', 'M0.2': 'Yaya isteği', T0: 'Asgari yeşil', T1: 'Sarı süresi', T2: 'Kırmızı süresi' },
          rungs: [
            one('Yaya butonuna basılınca isteği hafızaya al', ['no:I0.0'], 'set:M0.2'),
            one('İstek varken yeşil en az 3 s yanar', ['no:M0.2', 'nc:M0.0', 'nc:M0.1'], 'ton:T0:3'),
            one('Süre dolunca sarı faza geç', ['no:T0'], 'set:M0.0'),
            one('Sarı faz 2 saniye sürer', ['no:M0.0'], 'ton:T1:2'),
            fan('Sarı bitti: kırmızıya geç, sarıyı bırak', ['no:T1'], ['set:M0.1', 'rst:M0.0']),
            one('Kırmızı faz 5 saniye sürer', ['no:M0.1'], 'ton:T2:5'),
            fan('Kırmızı bitti: fazı ve isteği sil', ['no:T2'], ['rst:M0.1', 'rst:M0.2']),
            one('Araç kırmızı', ['no:M0.1'], 'out:Q0.0'),
            one('Araç sarı', ['no:M0.0'], 'out:Q0.1'),
            one('Araç yeşil: sarı da kırmızı da yoksa', ['nc:M0.0', 'nc:M0.1'], 'out:Q0.2'),
            one('Yaya yeşil', ['no:M0.1'], 'out:Q0.3'),
            one('Yaya kırmızı', ['nc:M0.1'], 'out:Q0.4'),
            one('İstek alındı lambası', ['no:M0.2', 'nc:M0.1'], 'out:Q0.5')
          ]
        }, io([IN('Yaya butonu', 'NO', 'Yaya geçidi direğindeki buton. Basılınca istek hafızaya alınır.')],
          [OUT('Araç kırmızı', 'red'), OUT('Araç sarı', 'yellow'), OUT('Araç yeşil', 'green'), OUT('Yaya yeşil', 'green'), OUT('Yaya kırmızı', 'red'), OUT('İstek alındı', 'white', 'Butona basıldığını yayaya gösterir.')]));
      },
      steps: ['Hiç istek yokken M0.0 ve M0.1 sıfırdır. Araç yeşil (Q0.2) bu iki bitin ikisi de 0 iken yanar, yaya kırmızıdır.',
        'Yaya butonu (I0.0) M0.2 isteğini SET eder. İstek lambası yanar, TON T0 sayamaya başlar.',
        'T0 (3 s) dolunca M0.0 SET olur: araç sarı yanar, yeşil söner. Aynı anda T1 (2 s) başlar.',
        'T1 dolunca fan bobinleri M0.1’i SET, M0.0’ı RESET eder: araç kırmızı, yaya yeşil olur.',
        'T2 (5 s) dolunca M0.1 ve M0.2 sıfırlanır. Araç yeşile döner, yeni istek gelene kadar öyle kalır.',
        'Kırmızı ve yeşil lambaların aynı anda yanamaması, ikisinin de aynı M bitlerinden türetilmesinden gelir.'],
      tasks: ['T0 süresini 3 s yerine 6 s yapın ve butona bastıktan sonra yeşilin ne kadar daha yandığını ölçün.',
        'Yaya yeşilinin kırmızı fazın ilk 1 saniyesinde yanmamasını sağlayın (araçlar kavşağı boşaltsın). İpucu: M0.1 ile 1 s TON T3 çalıştırın. Yaya yeşilini T3, yaya kırmızısını T3’ün NC kontağı sürsün.']
    },
    {
      id: 'sc-garaj', name: 'Garaj kapısı', world: 'garaj',
      desc: 'Aç ve Kapat butonları motoru iki yöne çalıştırır. Üst ve alt limit anahtarları kapıyı durdurur, yön çıkışları birbirini kilitler.',
      build() {
        return Object.assign({
          names: {}, reverseOutputs: [0, 1],
          rungs: [
            rung('Kapıyı aç (mühürlü, üst limitte durur)', [['no:I0.1', 'no:I0.0', 'nc:I0.3', 'nc:Q0.1'], ['no:Q0.0']], ['out:Q0.0'], [[0, 1]]),
            rung('Kapıyı kapat (mühürlü, alt limitte durur)', [['no:I0.2', 'no:I0.0', 'nc:I0.4', 'nc:Q0.0'], ['no:Q0.1']], ['out:Q0.1'], [[0, 1]]),
            orr('Kapı hareket ederken uyarı lambası', 'no:Q0.0', [], ['no:Q0.1'], 'out:Q0.2')
          ]
        }, io([IN('Stop', 'NC', 'Sahada NC bağlı. Basılınca 0 olur ve motor durur.'), IN('Aç', 'NO', 'Kapıyı yukarı çıkarır.'), IN('Kapat', 'NO', 'Kapıyı aşağı indirir.'),
          IN('Üst limit', 'sens', 'Kapı tam açıkken 1.'), IN('Alt limit', 'sens', 'Kapı tam kapalıyken 1.'), IN('Fotosel', 'sens', 'Işın açıkken 1, engel varsa 0. Başlangıç programında kullanılmıyor.')],
        [MOT('Motor yukarı', 'Kontaktör 1: kapıyı açar.'), MOT('Motor aşağı', 'Kontaktör 2: kapıyı kapatır.'), OUT('Uyarı lambası', 'yellow', 'Kapı hareket ederken yanar.')]));
      },
      steps: ['Aç butonu I0.1 ile Q0.0 mühürlenir. Mühür kolu Q0.0 kontağıdır, buton bırakılsa da motor çalışmaya devam eder.',
        'Seri kontaklar çıkışı kesen şartlardır: Stop (I0.0), üst limit (nc:I0.3) ve karşı yönün çıkışı (nc:Q0.1).',
        'Kapı tam açılınca I0.3 = 1 olur, nc:I0.3 açılır ve Q0.0 düşer. Kapat için de aynısı alt limitle olur.',
        'nc:Q0.1 ve nc:Q0.0 kontakları kilitleme yapar: motor yukarı çalışırken kapat butonu etkisizdir, iki kontaktör aynı anda çekmez.',
        'Uyarı lambası iki yön çıkışının VEYA’sıdır: paralel kollardan biri iletirse yanar.'],
      tasks: ['Engel koy düğmesiyle fotoseli kesin ve kapatmayı deneyin: kapı engele çarpıp takılır. Kapat rungunun serisine fotosel için NO kontak (I0.5) ekleyerek kapanmayı durdurun.',
        'Kapı tam açıldıktan 10 saniye sonra kendiliğinden kapansın. İpucu: üst limit I0.3 ile çalışan bir TON ve Kapat rungunda T0 çıkışını Kapat butonuna paralel bağlayın. Stop, alt limit ve karşı yön kilidi ortak seri yolda kalsın.']
    },
    {
      id: 'sc-ayirma', name: 'Kutu boyu ayırma', world: 'sort',
      desc: 'Bant üstünde gelen kutuların boyunu sensörler ölçer. Yüksek kutu 1. istasyonda A pistonuyla, alçak kutu 2. istasyonda B pistonuyla bantın dışına itilir.',
      build() {
        return Object.assign({
          names: { 'M0.0': 'Sistem çalışıyor' },
          rungs: [
            seal('Sistem Start-Stop', ['no:I0.1', 'no:I0.0'], 'M0.0'),
            one('Yüksek kutu istasyon 1’de: A pistonu çıksın', ['no:M0.0', 'no:I0.2', 'no:I0.3', 'nc:I0.5'], 'set:Q0.1'),
            one('A pistonu uca ulaştı: geri dönsün', ['no:I0.5'], 'rst:Q0.1'),
            one('Kutu istasyon 2’de: B pistonu çıksın', ['no:M0.0', 'no:I0.4', 'nc:I0.6'], 'set:Q0.2'),
            one('B pistonu uca ulaştı: geri dönsün', ['no:I0.6'], 'rst:Q0.2'),
            one('Bant: piston çalışırken durur', ['no:M0.0', 'nc:Q0.1', 'nc:Q0.2'], 'out:Q0.0')
          ]
        }, io([IN('Stop', 'NC', 'Sahada NC bağlı Stop butonu.'), IN('Start', 'NO', 'Hattı başlatır.'), IN('İst.1 kutu var', 'sens', 'Alt ışın: istasyon 1’de kutu varken 1.'),
          IN('İst.1 yüksek', 'sens', 'Üst ışın: yalnız yüksek kutuda 1.'), IN('İst.2 kutu var', 'sens', 'İstasyon 2’de kutu varken 1.'),
          IN('A uçta', 'sens', 'A pistonu tam çıkınca 1.'), IN('B uçta', 'sens', 'B pistonu tam çıkınca 1.')],
        [MOT('Bant', 'Bant motoru.'), SOL('Piston A (yüksek)', 'yellow', 'Yüksek kutuyu alttaki kutuya iter.'), SOL('Piston B (alçak)', 'yellow', 'Alçak kutuyu alttaki kutuya iter.')]));
      },
      steps: ['Start ile M0.0 mühürlenir ve bant (Q0.0) çalışır. Kutular kendiliğinden gelir ya da üstteki düğmelerle siz eklersiniz.',
        'İstasyon 1’de iki ışın vardır: alt ışın her kutuyu, üst ışın yalnızca yüksek kutuyu görür. İkisi birden 1 ise kutu yüksektir.',
        'Yüksek kutuda SET bobini Q0.1’i (A pistonu) tutar ve aynı taramada bant durur, çünkü bant rungunda nc:Q0.1 vardır.',
        'A pistonu uca varınca I0.5 = 1 olur, RESET bobini Q0.1’i bırakır, piston geri döner, bant yeniden çalışır.',
        'Alçak kutu 1. istasyonu geçer, 2. istasyonda I0.4 ile yakalanır ve B pistonu aynı mantıkla iter.',
        'Altta her kutunun sayacı görünür. Yanlış kutuya giden ya da bant sonuna kaçan ürün “hatalı” sayılır.'],
      tasks: ['A rampasına giden kutuları saymak için I0.5 kontağıyla bir CTU (C0, PV = 5) ekleyin. Ara sıra sayaç artıyor mu gözleyin.',
        'Stop’ta aktif bir B stroku uç sensörüne kadar sürer. B’nin SET koşulundan M0.0’ı kaldırıp Stop’a basın. Sensör önünde bekleyen kutunun B’yi yeniden tetikleyebildiğini gözleyin.']
    },
    {
      id: 'sc-depo', name: 'Depo doldurma ve boşaltma', world: 'depo',
      desc: 'Depo alt seviyenin altına inince pompa dolum yapar, üst seviyede durur. Boşalt butonu, seviye alt sensörün altına inene kadar boşaltma valfini açık tutar.',
      build() {
        return Object.assign({
          names: { 'M0.0': 'Sistem çalışıyor', 'M0.1': 'Dolum', 'M0.2': 'Boşaltma' },
          rungs: [
            seal('Sistem Start-Stop', ['no:I0.1', 'no:I0.0'], 'M0.0'),
            one('Seviye düşük, boşaltma yok: dolum başlasın', ['no:M0.0', 'nc:I0.2', 'nc:M0.2'], 'set:M0.1'),
            one('Üst seviye: dolumu bitir', ['no:I0.3'], 'rst:M0.1'),
            one('Sistem kapanınca dolumu bırak', ['nc:M0.0'], 'rst:M0.1'),
            one('Boşalt butonu (depoda su varsa): boşaltmayı başlat', ['no:I0.4', 'no:I0.2'], 'set:M0.2'),
            one('Seviye alt sensörün altına indi: valfi kapat', ['nc:I0.2'], 'rst:M0.2'),
            one('Pompa (boşaltma sırasında çalışmaz)', ['no:M0.1', 'nc:M0.2'], 'out:Q0.0'),
            one('Boşaltma valfi', ['no:M0.2'], 'out:Q0.1'),
            one('Dolu lambası', ['no:I0.3'], 'out:Q0.2'),
            one('Seviye düşük lambası', ['nc:I0.2'], 'out:Q0.3')
          ]
        }, io([IN('Stop', 'NC'), IN('Start', 'NO', 'Otomatik doldurmayı açar.'), IN('Alt seviye', 'sens', 'Sıvı alt seviyenin üstündeyse 1.'), IN('Üst seviye', 'sens', 'Sıvı üst seviyeye ulaşınca 1.'), IN('Boşalt', 'NO', 'Boşaltma valfini açar.')],
        [MOT('Pompa', 'Depoyu dolduran pompa.'), SOL('Boşaltma valfi', 'blue', 'Açıkken depo boşalır.'), OUT('Dolu', 'green'), OUT('Seviye düşük', 'red')]));
      },
      steps: ['Depo başlangıçta alt seviyenin altındadır. Start’a basınca M0.0 mühürlenir.',
        'M0.0 var, alt seviye yok (nc:I0.2), boşaltma yok: SET bobini M0.1’i (dolum) tutar ve pompa çalışır.',
        'Su seviyesi alt sensörü geçse de dolum bitmez, çünkü M0.1 hafızadadır. Üst seviye sensörü (I0.3) M0.1’i RESET eder.',
        'Boşalt butonu M0.2’yi SET eder, valf açılır ve pompa nc:M0.2 yüzünden çalışamaz.',
        'Seviye alt sensörün altına inip I0.2 bırakınca valf kapanır. Sistem hâlâ çalışıyorsa dolum kendiliğinden yeniden başlar.',
        'Dolu ve Seviye düşük lambaları doğrudan sensör girişlerinden sürülür.'],
      tasks: ['Üst seviye algılanmazsa depo taşabilir. Pompa çıkışıyla 8 saniyelik TON T0 çalıştırın ve süre dolunca M0.1’i RESET edin. Normal dolum yaklaşık 7 saniye, taşma eşiği yaklaşık 9 saniyedir.',
        'Boşaltma sırasında yanan sarı bir “Boşaltılıyor” lambası için Q0.4 çıkışını ekleyin (G/Ç adlarını düzenle düğmesini kullanın).']
    },
    {
      id: 'sc-bant2', name: 'Çift bant', world: 'bant2',
      desc: 'Bant 1 ürünü bant 2’ye aktarır. Çalışırken önce bant 2, 3 saniye sonra bant 1 çalışır. Durdururken bant 1 hemen, bant 2 gecikmeli durur.',
      build() {
        return Object.assign({
          names: { 'M0.0': 'Sistem çalışıyor', T0: 'Bant 1 gecikmesi', T1: 'Bant 2 bekleme' },
          rungs: [
            seal('Sistem Start-Stop', ['no:I0.1', 'no:I0.0'], 'M0.0'),
            one('Bant 1, bant 2’den 3 saniye sonra çalışsın', ['no:M0.0'], 'ton:T0:3'),
            one('Durunca bant 2 6 saniye daha çalışsın (TOF)', ['no:M0.0'], 'tof:T1:6'),
            one('Bant 2', ['no:T1'], 'out:Q0.1'),
            one('Bant 1', ['no:T0'], 'out:Q0.0'),
            one('Çalışıyor lambası', ['no:M0.0'], 'out:Q0.2')
          ]
        }, io([IN('Stop', 'NC'), IN('Start', 'NO'), IN('Bant 2 sonu', 'sens', 'Ürün bant 2’nin ucuna gelince 1.')],
          [MOT('Bant 1', 'Ürünü getiren bant.'), MOT('Bant 2', 'Ürünü taşıyan bant.'), OUT('Çalışıyor', 'green')]));
      },
      steps: ['Start ile M0.0 mühürlenir. TOF zamanlayıcısı T1 çıkışı hemen 1 yapar, bant 2 (Q0.1) çalışmaya başlar.',
        'TON zamanlayıcısı T0, M0.0 geldikten 3 saniye sonra dolar ve bant 1’i (Q0.0) çalıştırır.',
        'Bant 2’nin önce çalışması önemlidir: bant 1’den gelen ürün duran bir bant 2’nin üstüne düşerse önceki ürünle çarpışır ve yere düşer (“Düşen” sayacı).',
        'Stop’a basınca M0.0 düşer. T0 hemen sıfırlanır, bant 1 anında durur.',
        'TOF zamanlayıcısının çıkışı giriş kalkınca 6 saniye daha 1 kalır. Bu sürede bant 2 üstündeki ürünleri boşaltır.',
        'Ürün sensörü I0.2 başlangıç programında kullanılmıyor; görevlerde devreye alacaksınız.'],
      tasks: ['Bant 2’nin gecikmeli durma süresini 6 s yerine 3 s yapın. Stop sonrası bant 2’de ürün kalıyor mu?',
        'Bant 2 sonu sensörü I0.2’yi kullanarak ürün bant sonuna ulaşınca bant 2’yi durduran (nc:I0.2 ile) bir koşul ekleyin.']
    },
    {
      id: 'sc-karistirici', name: 'İki sıvılı karıştırıcı', world: 'karistirici',
      desc: 'Start ile sıra başlar: A valfi seviye 1’e, B valfi seviye 2’ye kadar açılır, karıştırıcı 6 saniye çalışır, sonra tank boşalır.',
      build() {
        return Object.assign({
          names: { 'M0.1': 'Adım 1: A dolumu', 'M0.2': 'Adım 2: B dolumu', 'M0.3': 'Adım 3: karıştırma', 'M0.4': 'Adım 4: boşaltma', T0: 'Karıştırma süresi' },
          rungs: [
            one('Start: boştaysa sırayı başlat', ['no:I0.1', 'no:I0.0', 'nc:M0.1', 'nc:M0.2', 'nc:M0.3', 'nc:M0.4'], 'set:M0.1'),
            fan('Seviye 1: A kapansın, B açılsın', ['no:M0.1', 'no:I0.2'], ['set:M0.2', 'rst:M0.1']),
            fan('Seviye 2: B kapansın, karıştırma başlasın', ['no:M0.2', 'no:I0.3'], ['set:M0.3', 'rst:M0.2']),
            one('Karıştırma süresi 6 saniye', ['no:M0.3'], 'ton:T0:6'),
            fan('Süre doldu: boşaltmaya geç', ['no:T0'], ['set:M0.4', 'rst:M0.3']),
            one('Tank boş: sıra bitti', ['no:M0.4', 'no:I0.4'], 'rst:M0.4'),
            fan('Stop: bütün adımları sıfırla', ['nc:I0.0'], ['rst:M0.1', 'rst:M0.2', 'rst:M0.3', 'rst:M0.4']),
            one('A valfi', ['no:M0.1'], 'out:Q0.0'),
            one('B valfi', ['no:M0.2'], 'out:Q0.1'),
            one('Karıştırıcı motoru', ['no:M0.3'], 'out:Q0.2'),
            one('Boşaltma valfi', ['no:M0.4'], 'out:Q0.3'),
            orr('İşlem lambası: herhangi bir adım aktif', 'no:M0.1', [], ['no:M0.2', 'no:M0.3', 'no:M0.4'], 'out:Q0.4')
          ]
        }, io([IN('Stop', 'NC'), IN('Start', 'NO'), IN('Seviye 1', 'sens', 'Tankta A kadar sıvı olunca 1.'), IN('Seviye 2', 'sens', 'Tank A+B ile dolunca 1.'), IN('Tank boş', 'sens', 'Tank boşalınca 1.')],
        [SOL('A valfi', 'blue'), SOL('B valfi', 'yellow'), MOT('Karıştırıcı'), SOL('Boşaltma valfi', 'white'), OUT('İşlem', 'green')]));
      },
      steps: ['Başlangıçta M0.1 … M0.4 sıfırdır. Start basılınca (hiçbir adım aktif değilken) M0.1 SET olur.',
        'Adım 1: M0.1 A valfini (Q0.0) açar. Seviye 1 sensörü I0.2 gelince fan bobinleri M0.2’yi SET, M0.1’i RESET eder.',
        'Adım 2: B valfi seviye 2’ye kadar açık kalır. Tankın rengi iki sıvının hacmini gösterir.',
        'Adım 3: M0.3 karıştırıcıyı çalıştırır ve T0 6 saniye sayar. Süre dolunca boşaltma adımına geçilir.',
        'Adım 4: boşaltma valfi tank boş sensörü I0.4’e kadar açık kalır, sonra sıra biter ve Start yeniden etkinleşir.',
        'Her adımın bir M biti vardır ve aynı anda yalnızca biri 1’dir. Bu yapıya sıra makinesi (sequencer) denir.'],
      tasks: ['Karıştırma süresini 10 saniyeye çıkarın ve sıvı rengi tam karışana kadar beklendiğini gözleyin.',
        'Karıştırıcı çalışırken Stop’a basın. Hangi adım bitlerinin sıfırlandığına Network 7’den bakın.']
    },
    {
      id: 'sc-piston', name: 'Piston sırası (A+ B+ B− A−)', world: 'piston',
      desc: 'İki çift etkili pistonun dört adımlı sırası: A ileri, B ileri, B geri, A geri. Her adım bir sınır anahtarıyla bir sonrakine geçer.',
      build() {
        return Object.assign({
          names: { 'M0.0': 'Adım 1: A+', 'M0.1': 'Adım 2: B+', 'M0.2': 'Adım 3: B−', 'M0.3': 'Adım 4: A−' },
          rungs: [
            one('Start: iki piston da geride ise sıra başlar', ['no:I0.1', 'no:I0.0', 'no:I0.2', 'no:I0.4'], 'set:M0.0'),
            fan('A ileride: adım 2 (B+)', ['no:M0.0', 'no:I0.3'], ['set:M0.1', 'rst:M0.0']),
            fan('B ileride: adım 3 (B−)', ['no:M0.1', 'no:I0.5'], ['set:M0.2', 'rst:M0.1']),
            fan('B geride: adım 4 (A−)', ['no:M0.2', 'no:I0.4'], ['set:M0.3', 'rst:M0.2']),
            one('A geride: sıra biter', ['no:M0.3', 'no:I0.2'], 'rst:M0.3'),
            fan('Stop: adımları sıfırla', ['nc:I0.0'], ['rst:M0.0', 'rst:M0.1', 'rst:M0.2', 'rst:M0.3']),
            orr('A ileri valfi: adım 1, 2 ve 3’te', 'no:M0.0', [], ['no:M0.1', 'no:M0.2'], 'out:Q0.0'),
            one('A geri valfi: adım 4', ['no:M0.3'], 'out:Q0.1'),
            one('B ileri valfi: adım 2', ['no:M0.1'], 'out:Q0.2'),
            one('B geri valfi: adım 3', ['no:M0.2'], 'out:Q0.3')
          ]
        }, io([IN('Stop', 'NC'), IN('Start', 'NO', 'Bir çevrim başlatır.'), IN('a0 A geride', 'sens', 'A pistonu geride ise 1.'), IN('a1 A ileride', 'sens', 'A pistonu ileride ise 1.'), IN('b0 B geride', 'sens'), IN('b1 B ileride', 'sens')],
        [SOL('A+ valfi', 'green', 'A pistonunu ileri iter.'), SOL('A− valfi', 'yellow', 'A pistonunu geri çeker.'), SOL('B+ valfi', 'green'), SOL('B− valfi', 'yellow')]));
      },
      steps: ['Sıra A+ B+ B− A− şeklindedir: + ileri, − geri demektir. Her adım için bir M biti vardır.',
        'Start yalnızca iki piston da geride iken (a0 ve b0 = 1) M0.0’ı SET eder, yani çevrim ortada başlamaz.',
        'Adım 1’de A+ valfi enerjilenir. a1 sınır anahtarı 1 olunca fan bobinleri bir sonraki adımı SET, bu adımı RESET eder.',
        'A+ valfi 1, 2 ve 3. adımlarda çıkış bobinine paralel kollarla (VEYA) tutulur, çünkü A bu sürede ileride kalmalıdır.',
        'Adım 4’te A− valfi A’yı geri çeker. a0 gelince son adım sıfırlanır ve sıra biter.',
        'Altta adım göstergesi hangi M bitinin aktif olduğunu gösterir. Çift bobinli (çift etkili) valf iki ayrı çıkış ister.'],
      tasks: ['I0.6’ya Otomatik anahtarı ekleyin ve kontağını Start’a paralel bağlayın. Otomatik açıkken çevrim tekrarlansın. Stop ve başlangıç konumu sensörleri ortak seri yolda kalsın.',
        'Çevrim sayısını saymak için son adımın rungundan bir CTU (C0) besleyin. Sayacın değerini ladder üzerindeki sayaç bloğundan okuyun.']
    },
    {
      id: 'sc-sayici', name: 'Kutu sayma ve paketleme', world: 'sayici',
      desc: 'Sensör her kutuyu sayar. 5 kutu dolunca bant durur, kasa preslenir, uyarı lambası yanar, yeni kasa gelince sayaç sıfırlanır.',
      build() {
        return Object.assign({
          names: { 'M0.0': 'Sistem çalışıyor', C0: 'Kasa sayacı', T0: 'Son kutu düşsün', T1: 'Paketleme süresi' },
          rungs: [
            seal('Sistem Start-Stop', ['no:I0.1', 'no:I0.0'], 'M0.0'),
            one('Her kutu geçişinde say (5 adet)', ['no:I0.2'], 'ctu:C0:5'),
            one('Sayaç dolunca 1,5 s bekle: son kutu kasaya düşsün', ['no:C0'], 'ton:T0:1.5'),
            one('Paketleme süresi 3 saniye', ['no:T0'], 'ton:T1:3'),
            orr('Elle ya da paketleme bitince sayacı sıfırla', 'no:I0.4', [], ['no:T1'], 'rst:C0'),
            one('Bant: sayaç beklerken ve kasa yokken durur', ['no:M0.0', 'nc:T0', 'no:I0.3'], 'out:Q0.0'),
            one('Paketleme presi', ['no:T0', 'nc:T1'], 'out:Q0.1'),
            one('Kasa dolu uyarısı', ['no:C0'], 'out:Q0.2')
          ]
        }, io([IN('Stop', 'NC'), IN('Start', 'NO'), IN('Ürün sensörü', 'sens', 'Işın kesilince 1: her kutu bir kez sayılır.'), IN('Kasa yerinde', 'sens', 'Boş kasa pozisyondaysa 1.'), IN('Sayaç sıfırla', 'NO', 'Sayacı elle sıfırlar.')],
        [MOT('Bant'), SOL('Paketleme presi', 'blue', 'Kasayı kapatır.'), OUT('Kasa dolu', 'red', 'Sayaç hedefe ulaşınca yanar.')]));
      },
      steps: ['Sensör (I0.2) her kutuda bir kenar üretir. CTU yalnızca 0’dan 1’e geçişte sayar, kutu sensör önünde dursa da bir kez sayılır.',
        'Sayaç 5’e ulaşınca C0 = 1 olur: uyarı lambası yanar ve T0 sayamaya başlar.',
        'Sensör kasadan önce olduğu için son kutu henüz düşmemiştir. Bant T0 (1,5 s) boyunca çalışmaya devam eder, sonra durur.',
        'T0 dolunca pres (Q0.1) çalışır ve T1 (3 s) sayar. Pres iner, kasa kapatılır.',
        'T1 dolunca sayaç RESET edilir, pres kalkar, dolu kasa gider ve yeni kasa gelir. Kasa yerinde sensörü I0.3 = 1 olunca bant yeniden çalışır.',
        'İstediğiniz an “Sıfırla” butonuyla sayacı elle sıfırlayabilirsiniz.'],
      tasks: ['Kasa kapasitesini 8 adete çıkarın (PV değiştirin). Kasanın görseli doluyor mu?',
        'Uyarı lambası yanıp sönsün: Flaşör programındaki iki zamanlayıcıyı (T2, T3) bu programa taşıyıp Q0.2’ye bağlayın.']
    },
    {
      id: 'sc-motor3', name: 'Üç noktadan motor yönetimi', world: 'motor3',
      desc: 'Aynı motor üç ayrı istasyondan başlatılıp durdurulur. Start butonları paralel (VEYA), Stop butonları seri (VE) bağlanır.',
      build() {
        return Object.assign({
          names: {},
          rungs: [
            rung('Start 1 / Start 2 / Start 3 (VEYA), Stop 1-2-3 (VE)', [['no:I0.3', 'no:I0.0', 'no:I0.1', 'no:I0.2'], ['no:I0.4'], ['no:I0.5'], ['no:Q0.0']], ['out:Q0.0'], [[0, 1], [1, 1], [2, 1]]),
            one('Çalışıyor lambası', ['no:Q0.0'], 'out:Q0.1')
          ]
        }, io([IN('Stop 1', 'NC', 'İstasyon 1 stop butonu (NC).'), IN('Stop 2', 'NC'), IN('Stop 3', 'NC'), IN('Start 1', 'NO', 'İstasyon 1 start butonu.'), IN('Start 2', 'NO'), IN('Start 3', 'NO')],
          [MOT('Motor', 'Üç fazlı motor kontaktörü.'), OUT('Çalışıyor', 'green')]));
      },
      steps: ['Üç start butonu (I0.3, I0.4, I0.5) aynı düğüme paralel bağlanmıştır. Herhangi biri basılınca yol açılır: bu VEYA mantığıdır.',
        'Mühür kolu (Q0.0) da bu paralel gruba katılır, böylece butondan el çekilse de motor çalışır.',
        'Üç stop butonu (I0.0, I0.1, I0.2) seri bağlıdır. Yolun iletmesi için üçü de 1 olmalıdır: bu VE mantığıdır.',
        'Stop butonları sahada NC bağlıdır ve normalde 1’dir. Herhangi birine basmak seriyi koparır, motor durur.',
        'Bir stop butonunun teli kopsa seri hat açılır ve motor hiç çalışmaz. Bu güvenli arıza davranışıdır.'],
      tasks: ['Motor yalnızca Start 1 ve Start 2’ye aynı anda basılırsa çalışsın (VE). Paralel kolları seri kontaklara çevirin.',
        'Stop 2’nin kontağını (I0.1) NC kontağa (┤/├) çevirin. Butona basılmadığı hâlde motor neden hiç çalışmıyor? Nedenini yazın.']
    },
    {
      id: 'sc-hmistart', name: 'HMI ile Start-Stop', world: 'hmimotor',
      desc: 'Motor, sanal operatör panelinden dokunmatik Start ve Stop düğmeleriyle yönetilir. Panelin düğmeleri PLC belleğindeki M0.6 ve M0.7 bitlerine yazar.',
      hmi: {
        title: 'OPERATÖR PANELİ', btns: [{ m: 6, label: 'START', tone: 'ok' }, { m: 7, label: 'STOP', tone: 'bad' }],
        lamps: [{ q: 1, label: 'Çalışıyor', color: 'green' }, { q: 2, label: 'Acil stop', color: 'red' }],
        status: { q: 0, on: 'MOTOR ÇALIŞIYOR', off: 'MOTOR DURDU' },
        map: [['START düğmesi', '→', 'M0.6'], ['STOP düğmesi', '→', 'M0.7'], ['Motor durum yazısı', '←', 'Q0.0'], ['Çalışıyor lambası', '←', 'Q0.1'], ['Acil stop uyarısı', '←', 'Q0.2']]
      },
      build() {
        return Object.assign({
          names: { 'M0.6': 'HMI Start', 'M0.7': 'HMI Stop' },
          rungs: [
            rung('HMI Start ile çalıştır, mühürle', [['no:M0.6', 'nc:M0.7', 'no:I0.0'], ['no:Q0.0']], ['out:Q0.0'], [[0, 1]]),
            one('Panel lambası: motor çalışıyor', ['no:Q0.0'], 'out:Q0.1'),
            one('Panel uyarısı: acil stop basılı', ['nc:I0.0'], 'out:Q0.2')
          ]
        }, io([IN('Acil stop', 'NC', 'Sahadaki fiziksel buton. HMI’dan bağımsız çalışır.')], [MOT('Motor'), OUT('Çalışıyor lambası', 'green', 'Panelde de gösterilir.'), OUT('Acil stop uyarısı', 'red')]));
      },
      steps: ['HMI üzerindeki START dokunulunca panel PLC’deki M0.6 bitini 1 yapar. Basılı tutulduğu sürece 1 kalır, bırakılınca 0 olur.',
        'Ladder mühürleme yapar: M0.6 geldi, M0.7 (STOP) yok, fiziksel acil stop (I0.0) normal ise Q0.0 çeker ve kendini tutar.',
        'Panelden STOP dokunulunca M0.7 = 1 olur, nc:M0.7 kontağı açılır ve mühür çözülür.',
        'Saha butonu HMI’dan bağımsız olarak PLC girişine bağlıdır. Bu örnekte normal PLC mantığı durdurmayı gösterir. Makine emniyeti için uygun bir güvenlik devresi gerekir.',
        'Panelin lambaları ve durum yazısı PLC çıkışlarını okur (Q0.0, Q0.1, Q0.2). HMI mantık çözmez, yalnızca komut yollar ve durum gösterir.'],
      tasks: ['Panelde Start’a basılı tutup bırakın: motor neden çalışmaya devam ediyor? Mühür kolunu silip tekrar deneyin.',
        'Panele motor çalışma süresini sayan bir ton ekleyin: Q0.0 ile çalışan TON T0 (60 s) bitince yeni Q0.3 lambasını yakın. Q0.2 durdurma uyarısına ayrılmıştır.']
    },
    {
      id: 'sc-hmisay', name: 'HMI ile ürün sayma', world: 'hmisay',
      desc: 'Bant üzerinden geçen ürünler sayılır. Operatör paneli sayaç değerini gösterir, Start/Stop/Sıfırla düğmeleriyle hattı yönetir. 6 ürün dolunca parti tamamdır.',
      hmi: {
        title: 'ÜRETİM PANELİ', btns: [{ m: 6, label: 'START', tone: 'ok' }, { m: 7, label: 'STOP', tone: 'bad' }, { m: 5, label: 'SIFIRLA', tone: 'no' }],
        lamps: [{ q: 1, label: 'Çalışıyor', color: 'green' }, { q: 2, label: 'Parti tamam', color: 'yellow' }],
        status: { q: 0, on: 'HAT ÇALIŞIYOR', off: 'HAT DURDU' }, count: { c: 0 },
        map: [['START düğmesi', '→', 'M0.6'], ['STOP düğmesi', '→', 'M0.7'], ['SIFIRLA düğmesi', '→', 'M0.5'], ['Sayaç göstergesi', '←', 'C0 (anlık değer)'], ['Çalışıyor lambası', '←', 'Q0.1'], ['Parti tamam lambası', '←', 'Q0.2']]
      },
      build() {
        return Object.assign({
          names: { 'M0.0': 'Hat çalışıyor', 'M0.5': 'HMI Sıfırla', 'M0.6': 'HMI Start', 'M0.7': 'HMI Stop', C0: 'Parti sayacı' },
          rungs: [
            seal('HMI Start-Stop (fiziksel acil stop dahil)', ['no:M0.6', 'nc:M0.7', 'no:I0.0'], 'M0.0'),
            one('Ürün sensöründe sayaç artar (6 adet)', ['no:I0.1'], 'ctu:C0:6'),
            one('HMI Sıfırla: yeni parti', ['no:M0.5'], 'rst:C0'),
            one('Bant: hat açık ve parti dolmadıysa', ['no:M0.0', 'nc:C0'], 'out:Q0.0'),
            one('Çalışıyor lambası', ['no:Q0.0'], 'out:Q0.1'),
            one('Parti tamam lambası', ['no:C0'], 'out:Q0.2')
          ]
        }, io([IN('Acil stop', 'NC', 'Fiziksel acil stop butonu.'), IN('Ürün sensörü', 'sens', 'Bant üstündeki ışık sensörü, her ürünü bir kez sayar.')],
          [MOT('Bant'), OUT('Çalışıyor lambası', 'green'), OUT('Parti tamam lambası', 'yellow')]));
      },
      steps: ['START ve STOP HMI’dan gelen M0.6 ve M0.7 bitleridir. Ladder bunları mühürleyip M0.0 “hat çalışıyor” bitine çevirir.',
        'Sensör (I0.1) her üründe CTU C0’ı bir artırır. C0’ın anlık değeri panelde sayaç göstergesi olarak yazılır.',
        'Sayaç hedefe (6) ulaşınca C0 = 1 olur. Bant nc:C0 yüzünden durur ve panelde “Parti tamam” lambası yanar.',
        'Operatör panelde SIFIRLA’ya dokunur: M0.5 RESET bobininden C0’ı sıfırlar ve bant yeniden çalışır.',
        'Panel, PLC ile bir adres tablosu üzerinden konuşur: komutlar M bitlerine yazılır, göstergeler Q ve C adreslerinden okunur.'],
      tasks: ['Parti büyüklüğünü 6’dan 10’a çıkarın (CTU PV). Panelde sayaç göstergesinin hedef değeri nasıl değişiyor?',
        'HMI Stop için bant 2 s gecikmeli dursun. Hat çalışma bitinden 2 s TOF T0 besleyin. Bant rungunda T0’a seri I0.0 ve NC C0 kalsın. Saha Stop’u basılınca bir RESET bobini T0’ı da sıfırlasın. Böylece Stop bırakılınca bant kendiliğinden kalkmaz.']
    }
  ];
  const fieldProjects = root.PLCProjects({ one, seal, fan, orr, io, IN, OUT, MOT, SOL, RT, LN, TX, clamp, beltS, aBtn, sBtn, lampS });
  Object.assign(WORLDS, fieldProjects.worlds);
  SCENES.push(...fieldProjects.scenes);
  const SC = {}; SCENES.forEach(d => (SC[d.id] = d));
  const sceneProgram = d => Object.assign({ id: d.id, name: d.name, desc: d.desc, scene: d.id }, d.build());
  /* ---------- tarama çekirdeği (saf fonksiyonlar; DOM yok) ---------- */
  function newMem() {
    return { I: Array(8).fill(false), Q: Array(8).fill(false), M: Array(8).fill(false), T: [...Array(8)].map(() => ({ acc: 0, done: false })), C: [0, 1, 2, 3].map(() => ({ cv: 0, done: false })) };
  }
  function bitOf(m, a) {
    if (!a) return false;
    const k = a[0], i = +a.slice(1).split('.').pop();
    if (k === 'T') return !!(m.T[i] && m.T[i].done);
    if (k === 'C') return !!(m.C[i] && m.C[i].done);
    return !!(m[k] && m[k][i]);
  }
  function setBitOf(m, a, v) { const k = a[0], i = +a.slice(1).split('.').pop(); if (m[k] && typeof m[k][i] === 'boolean') m[k][i] = v; }
  function passOf(m, cell) { if (!cell) return false; if (cell.t === 'h') return true; const b = bitOf(m, cell.a); return cell.t === 'no' ? b : !b; }
  /* p: program, m: bellek, edge: CTU kenar belleği, pw: güç akışı (çıktı), ext: {I:[], M:{}} sahneden gelen sinyaller */
  function scanCore(p, m, edge, pw, dt, running, pressed, ext) {
    p.inputs.forEach((x, i) => {
      if (ext && ext.I && ext.I[i] !== undefined) m.I[i] = !!ext.I[i];
      else m.I[i] = x.kind === 'NC' ? !pressed[i] : !!pressed[i];
    });
    if (ext && ext.M) for (const k in ext.M) m.M[+k] = !!ext.M[k];
    if (!running) { for (const k in pw) delete pw[k]; m.Q.fill(false); return; }
    for (const r of p.rungs) {
      const g = [...Array(r.rows)].map(() => Array(COLS + 1).fill(false));
      for (let i = 0; i < r.rows; i++) g[i][0] = true;
      for (let b = 1; b <= COLS; b++) {
        for (let i = 0; i < r.rows; i++) g[i][b] = g[i][b - 1] && passOf(m, r.cells[i][b - 1]);
        // dikey bağlantılar: bağlı satırlar aynı düğümdür
        for (let pass = 0; pass < r.rows; pass++) for (let i = 0; i < r.rows - 1; i++) {
          if (r.v.includes(i + ':' + b)) { const v = g[i][b] || g[i + 1][b]; g[i][b] = g[i + 1][b] = v; }
        }
      }
      pw[r.id] = g;
      r.coils.forEach((c, i) => {
        if (!c || !c.a) return;
        const on = g[i][COLS]; const ti = +c.a.slice(1);
        if (c.t === 'out') setBitOf(m, c.a, on);
        else if (c.t === 'set') { if (on) setBitOf(m, c.a, true); }
        else if (c.t === 'rst') {
          if (on) { if (c.a[0] === 'T') m.T[ti] = { acc: 0, done: false }; else if (c.a[0] === 'C') m.C[ti] = { cv: 0, done: false }; else setBitOf(m, c.a, false); }
        } else if (c.t === 'ton') {
          const T = m.T[ti]; if (!T) return;
          if (on) { T.acc = Math.min(c.p, T.acc + dt); T.done = T.acc + 1e-9 >= c.p; } else { T.acc = 0; T.done = false; }
        } else if (c.t === 'tof') {
          const T = m.T[ti]; if (!T) return;
          if (on) { T.done = true; T.acc = 0; } else if (T.done) { T.acc += dt; if (T.acc + 1e-9 >= c.p) { T.done = false; T.acc = 0; } }
        } else if (c.t === 'ctu') {
          const C = m.C[ti]; if (!C) return; const k = r.id + ':' + i;
          if (on && !edge[k]) C.cv++;
          edge[k] = on; C.done = C.cv >= c.p;
        }
      });
    }
  }
  /* kapalı çevrim: PLC programı + sahne modeli (test ve sahne çalıştırma için) */
  function simStep(sim, dt) {
    const w = sim.world;
    scanCore(sim.p, sim.mem, sim.edge, sim.pw, dt, sim.running, sim.pressed, w ? { I: w.I, M: w.M } : null);
    if (w) w.step(dt, sim.mem.Q);
  }
  function simNew(p, worldName) {
    const sim = { p, mem: newMem(), edge: {}, pw: {}, running: true, pressed: Array(8).fill(false), world: worldName ? WORLDS[worldName]() : null };
    if (sim.world) sim.world.reset();
    return sim;
  }

  const PLC = {
    init(host) {
      this.host = host; this.running = true; this.tool = 'select'; this.sel = null; this.view = 'edit'; this.vtab = 'ladder'; this.tab = 'io'; this.held = new Set(); this.pend = new Set(); this.pendM = new Set();
      this.left = h('aside', { class: 'plc-io' });
      this.main = h('div', { class: 'plc-main' });
      this.right = h('aside', { class: 'plc-side' });
      host.append(this.left, this.main, this.right);
      this.load(JSON.parse(JSON.stringify(PROGS[0])));
      const release = () => { this.held.forEach(i => this.pend.add(i)); this.held.clear(); };
      window.addEventListener('pointerup', release); window.addEventListener('pointercancel', release);
      let last = performance.now();
      const loop = now => { const dt = Math.min(0.1, (now - last) / 1000); last = now; if (!host.closest('.view').hidden) this.frame(dt); requestAnimationFrame(loop); };
      requestAnimationFrame(loop);
    },
    def() { return this.p && this.p.scene ? SC[this.p.scene] || null : null; },
    load(p) {
      this.p = p; this.sel = null; this.view = 'edit';
      this.refreshMotorGroups();
      const d = this.def(); this.world = d ? WORLDS[d.world]() : null;
      this.resetSim();
      this.renderAll();
    },
    refreshMotorGroups() {
      this.motorGroups = root.PL.PlcPano.motorGroups(this.p, this.p.outputs.flatMap((o, i) => o.kind === 'motor' && o.label ? [{ i }] : []));
    },
    setPanelPower(on) {
      this.panelPower.control = on;
      this.syncBreakers();
      this.mem = newMem(); this.edge = {}; this.pw = {};
    },
    setMainPower(on) {
      this.panelPower.main = on;
      this.syncBreakers();
    },
    syncBreakers() {
      if (!this.breakerButtons) return;
      for (const { key, tag, button } of this.breakerButtons) {
        const on = this.panelPower[key];
        button.textContent = tag + ' · ' + (on ? 'I / ON' : '0 / OFF');
        button.setAttribute('aria-pressed', String(on));
      }
    },
    resetSim() {
      this.panelPower = { main: false, control: false, trips: {} };
      this.syncBreakers();
      this.mem = newMem(); this.pressed = Array(8).fill(false); this.edge = {}; this.pw = {}; this.held && this.held.clear(); this.pend && this.pend.clear(); this.pendM && this.pendM.clear();
      if (this.world) this.world.reset();
    },
    bit(a) { return bitOf(this.mem, a); },
    setBit(a, v) { setBitOf(this.mem, a, v); },
    pass(cell) { return passOf(this.mem, cell); },
    /* kısa tıklamalar da en az bir tarama görsün diye bırakma işlemi taramadan sonraya ertelenir */
    flushRelease() { this.pend.forEach(i => (this.pressed[i] = false)); this.pend.clear(); if (this.world) { this.pendM.forEach(m => { this.world.M[m] = false; }); } this.pendM.clear(); },
    scan(dt) { if (!this.panelPower.control) return; scanCore(this.p, this.mem, this.edge, this.pw, dt, this.running, this.pressed, this.world ? { I: this.world.I, M: this.world.M } : null); },
    frame(dt) {
      this.scan(dt);
      if (root.Sound) {
        const p = this.panelPower;
        const { coils, motors } = root.PL.PlcPano.outputState(this, this.motorGroups);
        const state = { 'breaker:F1': p.main, 'breaker:F2': p.control, 'fault:thermal': Object.values(p.trips).some(Boolean) };
        coils.forEach((on, i) => { state['relay:' + i] = on; });
        motors.forEach((direction, i) => { state['motor:' + i] = !!direction; });
        root.Sound.observe(p, state);
      } this.flushRelease();
      if (this.world) { this.world.step(dt, this.fieldOutputs()); this.drawScene(); this.updateHmi(); }
      this.updateRungs(); this.updateIO(); if (this.vw) this.vw.update();
    },
    setRun(v) {
      this.running = v;
      if (!v) { this.mem.Q.fill(false); this.pw = {}; }
      if (this.runBtn) { this.runBtn.className = 'runbtn ' + (v ? 'on' : ''); this.runBtn.textContent = v ? 'RUN' : 'STOP'; }
      if (this.sbRun) { this.sbRun.classList.toggle('active', v); this.sbStop.classList.toggle('active', !v); this.sbRun.setAttribute('aria-pressed', v); this.sbStop.setAttribute('aria-pressed', !v); }
    },
    operateDrawingInput(i, down) {
      const input = this.p.inputs[i];
      if (!input) return false;
      if (down) root.Sound?.play('button');
      if (input.kind === 'sw') {
        if (down) this.pressed[i] = !this.pressed[i];
        return false;
      }
      if (down) {
        this.pressed[i] = true;
        this.pend.delete(i);
        this.held.add(i);
      } else {
        this.pend.add(i);
        this.held.delete(i);
      }
      return down;
    },

    /* ---------- çizim ---------- */
    renderAll() { this.renderIO(); this.renderMain(); this.renderSide(); },
    label(a) {
      if (!a) return '';
      const k = a[0]; const i = +a.slice(1).split('.').pop();
      if (k === 'I') return this.p.inputs[i] && this.p.inputs[i].label;
      if (k === 'Q') return this.p.outputs[i] && this.p.outputs[i].label;
      return (this.p.names && this.p.names[a]) || '';
    },
    renderMain() {
      this.vw?.dispose();
      this.drawingFullscreen?.dispose();
      this.drawingFullscreen = null;
      const el = this.main; el.innerHTML = ''; this.vw = null;
      this.host.classList.toggle('plcx-sc', this.view === 'intro' || !!this.def());
      if (this.view === 'intro') { this.runBtn = this.sbRun = null; el.append(this.introView()); return; }
      const def = this.def();
      this.runBtn = this.sbRun = null;
      const top = h('div', { class: 'plc-top' },
        h('div', { class: 'ctitles' }, h('h2', { class: 'ctitle' }, this.p.name), h('p', { class: 'cdesc' }, this.p.desc || '')),
        def ? null : (this.runBtn = h('button', { class: 'runbtn ' + (this.running ? 'on' : ''), onclick: () => this.setRun(!this.running) }, this.running ? 'RUN' : 'STOP')));
      const tools = [['select', 'Seç'], ['no', '┤ ├'], ['nc', '┤/├'], ['h', '───'], ['vlink', '│ dikey'], ['out', '( )'], ['set', '(S)'], ['rst', '(R)'], ['ton', 'TON'], ['tof', 'TOF'], ['ctu', 'CTU'], ['erase', 'Sil']];
      this.toolbar = h('div', { class: 'palette plc-pal' }, tools.map(([t, l]) => h('button', { class: 'ptool' + (this.tool === t ? ' active' : ''), 'data-tool': t, title: CELL_T[t] || COIL_T[t] || l, onclick: () => { this.tool = t; this.toolbar.querySelectorAll('.ptool').forEach(b => b.classList.toggle('active', b.dataset.tool === t)); } }, h('span', { class: 'pic mono' }, l))));
      const breakers = [['control', 'F2 Kumanda', () => this.setPanelPower(!this.panelPower.control)]];
      if (this.motorGroups.length) breakers.push(['main', 'F1 Güç', () => this.setMainPower(!this.panelPower.main)]);
      this.breakerButtons = breakers.map(([key, tag, onclick]) => ({ key, tag, button: h('button', { class: 'btn small', onclick }) }));
      this.syncBreakers();
      el.append(top, this.picker(), h('div', { class: 'row wrap' }, this.breakerButtons.map(b => b.button)));
      if (this.renderDrawingSection(el)) {
        this.rungEls = {};
        if (def) el.append(this.sceneBlock(def));
        return;
      }
      if (def) el.append(this.sceneBlock(def));
      if (def) el.append(h('h3', { class: 'plcx-h' }, 'Ladder programı (düzenlenebilir)'));
      el.append(this.toolbar);
      this.rungEls = {};
      this.p.rungs.forEach((r, ri) => {
        const svgHost = h('div', { class: 'rung-svg' });
        const card = h('div', { class: 'rung' },
          h('div', { class: 'rung-head' }, h('span', { class: 'rnum' }, 'Network ' + (ri + 1)),
            h('input', { class: 'rcomment', id: 'rc-' + r.id, value: r.comment || '', placeholder: 'Açıklama', 'aria-label': 'Network ' + (ri + 1) + ' açıklaması', oninput: e => (r.comment = e.target.value) }),
            h('button', { class: 'linkbtn', title: 'Paralel kol ekle', onclick: () => this.addRow(r) }, '+ kol'),
            r.rows > 1 ? h('button', { class: 'linkbtn', onclick: () => this.delRow(r) }, '− kol') : null,
            ri > 0 ? h('button', { class: 'linkbtn', onclick: () => { const a = this.p.rungs; a.splice(ri - 1, 0, a.splice(ri, 1)[0]); this.renderMain(); } }, '↑') : null,
            h('button', { class: 'linkbtn danger', onclick: () => { this.p.rungs.splice(ri, 1); this.renderMain(); } }, 'sil')),
          svgHost);
        svgHost.addEventListener('click', e => this.clickRung(r, svgHost, e));
        this.rungEls[r.id] = { host: svgHost, sig: '' };
        el.append(card);
      });
      el.append(h('button', { class: 'btn', onclick: () => { this.p.rungs.push(rung('', [[]], [null])); this.renderMain(); } }, '+ Network ekle'));
      this.updateRungs(true);
    },
    renderDrawingSection(el) {
      const drawing = h('section', { class: 'plc-drawing' });
      const tabs = h('div', { class: 'seg plcv-tabs', role: 'tablist', 'aria-label': 'Çizim türü' });
      const content = h('div', { class: 'plc-drawing-content' });
      const options = [['schema', 'Şema'], ['visual', 'Görsel'], ['pano', 'Pano'], ['ladder', 'Ladder']];
      const viewAvailable = this.vtab !== 'ladder' && !!root.PL?.PlcView;
      const fullscreen = viewAvailable ? root.UI.fullscreen(drawing, active => this.vw?.view.onFullscreenChange(active)) : null;
      this.drawingFullscreen = fullscreen;
      const selectTab = id => {
        if (id === this.vtab) return;
        this.vtab = id;
        if (!fullscreen || id === 'ladder') { this.renderMain(); return; }
        mount();
      };
      const mount = () => {
        this.vw?.dispose();
        this.vw = root.PL.PlcView[this.vtab](this, fullscreen);
        this.vw.attachViewport?.(fullscreen);
        content.replaceChildren(this.vw.el);
        tabs.querySelectorAll('[role="tab"]').forEach(button => {
          const selected = button.dataset.view === this.vtab;
          button.classList.toggle('active', selected);
          button.setAttribute('aria-selected', String(selected));
        });
        this.vw.update();
      };
      for (const [id, label] of options) tabs.append(h('button', {
        role: 'tab', 'data-view': id, 'aria-selected': String(this.vtab === id),
        class: this.vtab === id ? 'active' : '', onclick: () => selectTab(id)
      }, label));
      drawing.append(tabs);
      el.append(drawing);
      if (!viewAvailable) return false;
      drawing.append(content);
      drawing.addEventListener('keydown', event => {
        if (event.key !== 'Escape' || event.defaultPrevented || event.target.closest('dialog, [role="dialog"]') || !fullscreen.isFull()) return;
        event.preventDefault();
        fullscreen.toggle(false);
      });
      mount();
      return true;
    },
    addRow(r) { if (r.rows >= 4) { toast('Bir network en fazla 4 kol içerebilir.'); return; } r.rows++; r.cells.push(Array(COLS).fill(null)); r.coils.push(null); this.renderMain(); },
    delRow(r) { r.rows--; r.cells.pop(); r.coils.pop(); r.v = r.v.filter(k => +k.split(':')[0] < r.rows - 1); this.renderMain(); },

    rungSvg(r) {
      const pw = this.pw[r.id]; const H = r.rows * RH + 6;
      const P = (i, b) => !!(pw && pw[i] && pw[i][b]);
      let s = `<svg viewBox="0 0 ${XR + 10} ${H}" class="ladder" style="aspect-ratio:${XR + 10}/${H}">`;
      s += `<line class="rail" x1="${X0 - 10}" y1="2" x2="${X0 - 10}" y2="${H - 2}"/><line class="rail" x1="${XR}" y1="2" x2="${XR}" y2="${H - 2}"/>`;
      for (let i = 0; i < r.rows; i++) {
        const y = 32 + i * RH;
        for (let c = 0; c < COLS; c++) {
          const x = X0 + c * CW; const cell = r.cells[i][c];
          const sel = this.sel && this.sel.r === r && this.sel.i === i && this.sel.c === c;
          s += `<rect class="cellhit${sel ? ' sel' : ''}" x="${x}" y="${y - 28}" width="${CW}" height="${RH - 4}" rx="4"/>`;
          if (!cell) continue;
          const a = P(i, c) ? ' p' : '', b = P(i, c + 1) ? ' p' : '';
          if (c === 0) s += `<line class="lw${a}" x1="${X0 - 10}" y1="${y}" x2="${x}" y2="${y}"/>`;
          if (cell.t === 'h') { s += `<line class="lw${a}" x1="${x}" y1="${y}" x2="${x + CW}" y2="${y}"/>`; continue; }
          const closed = this.pass(cell);
          s += `<line class="lw${a}" x1="${x}" y1="${y}" x2="${x + 32}" y2="${y}"/><line class="lw${b}" x1="${x + 54}" y1="${y}" x2="${x + CW}" y2="${y}"/>`;
          s += `<g class="ct${closed ? ' closed' : ''}"><rect x="${x + 32}" y="${y - 12}" width="22" height="24"/><line x1="${x + 32}" y1="${y - 13}" x2="${x + 32}" y2="${y + 13}"/><line x1="${x + 54}" y1="${y - 13}" x2="${x + 54}" y2="${y + 13}"/>${cell.t === 'nc' ? `<line x1="${x + 36}" y1="${y + 11}" x2="${x + 50}" y2="${y - 11}"/>` : ''}</g>`;
          s += `<text class="ad" x="${x + 43}" y="${y - 17}" text-anchor="middle">${cell.a || '?'}</text>`;
          const lb = this.label(cell.a); if (lb) s += `<text class="lb" x="${x + 43}" y="${y + 25}" text-anchor="middle">${esc(lb)}</text>`;
        }
        const coil = r.coils[i]; const on = P(i, COLS);
        const csel = this.sel && this.sel.r === r && this.sel.i === i && this.sel.c === 'coil';
        s += `<rect class="cellhit${csel ? ' sel' : ''}" x="${XC}" y="${y - 28}" width="${XR - XC - 4}" height="${RH - 4}" rx="4"/>`;
        if (coil) {
          s += `<line class="lw${on ? ' p' : ''}" x1="${XC}" y1="${y}" x2="${XC + 20}" y2="${y}"/>`;
          if (coil.t === 'out' || coil.t === 'set' || coil.t === 'rst') {
            const val = this.bit(coil.a);
            s += `<g class="coil${(coil.t === 'out' ? on : val && coil.t !== 'rst' && coil.a[0] !== 'T' && coil.a[0] !== 'C') ? ' on' : ''}"><path d="M${XC + 34} ${y - 13}a14 14 0 0 0 0 26M${XC + 58} ${y - 13}a14 14 0 0 1 0 26"/>${coil.t !== 'out' ? `<text class="cl" x="${XC + 46}" y="${y + 5}" text-anchor="middle">${coil.t === 'set' ? 'S' : 'R'}</text>` : ''}</g>`;
            s += `<line class="lw" x1="${XC + 20}" y1="${y}" x2="${XC + 30}" y2="${y}"/><line class="lw" x1="${XC + 62}" y1="${y}" x2="${XR}" y2="${y}"/>`;
            s += `<text class="ad" x="${XC + 46}" y="${y - 17}" text-anchor="middle">${coil.a}</text>`;
            const lb = this.label(coil.a); if (lb) s += `<text class="lb" x="${XC + 46}" y="${y + 25}" text-anchor="middle">${esc(lb)}</text>`;
          } else {
            const ti = +coil.a.slice(1);
            const isT = coil.t !== 'ctu'; const st = isT ? this.mem.T[ti] : this.mem.C[ti];
            const done = st && st.done;
            const val = isT ? (st ? st.acc.toFixed(1) : '0') + ' / ' + coil.p + ' s' : (st ? st.cv : 0) + ' / ' + coil.p;
            s += `<g class="blk${on ? ' en' : ''}${done ? ' done' : ''}"><rect x="${XC + 20}" y="${y - 24}" width="84" height="48" rx="3"/><text x="${XC + 62}" y="${y - 9}" text-anchor="middle" class="bt">${coil.t.toUpperCase()} ${coil.a}</text><text x="${XC + 62}" y="${y + 8}" text-anchor="middle" class="bv">${val}</text>`;
            const k = isT ? Math.min(1, (st ? st.acc : 0) / coil.p) : Math.min(1, (st ? st.cv : 0) / coil.p);
            s += `<rect class="bbar" x="${XC + 26}" y="${y + 14}" width="${72 * k}" height="4"/></g>`;
          }
        }
        for (let b = 1; b <= COLS; b++) if (i < r.rows - 1 && r.v.includes(i + ':' + b)) {
          const x = X0 + b * CW; s += `<line class="lw vl${P(i, b) ? ' p' : ''}" x1="${x}" y1="${y}" x2="${x}" y2="${y + RH}"/>`;
        }
      }
      return s + '</svg>';
    },
    updateRungs(force) {
      for (const r of this.p.rungs) {
        const e = this.rungEls[r.id]; if (!e) continue;
        const pw = this.pw[r.id];
        const sig = JSON.stringify([pw, r.cells.map(row => row.map(c => c && this.pass(c))), r.coils.map(c => c && c.a && (c.t === 'out' || c.t === 'set' || c.t === 'rst' ? this.bit(c.a) : c.t === 'ctu' ? this.mem.C[+c.a.slice(1)].cv : this.mem.T[+c.a.slice(1)].acc.toFixed(1))), this.sel && this.sel.r === r ? this.sel.i + ':' + this.sel.c : '']);
        if (!force && sig === e.sig) continue;
        e.sig = sig; e.host.innerHTML = this.rungSvg(r);
      }
    },
    clickRung(r, host, e) {
      const svg = host.querySelector('svg'); const rect = svg.getBoundingClientRect();
      const k = (XR + 10) / rect.width;
      const x = (e.clientX - rect.left) * k, y = (e.clientY - rect.top) * k;
      const i = Math.max(0, Math.min(r.rows - 1, Math.floor((y - 4) / RH)));
      const t = this.tool;
      if (x >= XC) {
        if (COIL_T[t]) {
          const prev = r.coils[i];
          const def = t === 'ton' || t === 'tof' ? 'T0' : t === 'ctu' ? 'C0' : 'Q0.0';
          const keep = prev && prev.a && ((def[0] === 'T' && prev.a[0] === 'T') || (def[0] === 'C' && prev.a[0] === 'C') || (def[0] === 'Q' && /[QM]/.test(prev.a[0])));
          r.coils[i] = { t, a: keep ? prev.a : def, p: prev && prev.p ? prev.p : (t === 'ctu' ? 5 : 3) };
          this.fillToCoil(r, i);
        } else if (t === 'erase') r.coils[i] = null;
        else if (t !== 'select') { toast('Bu alana yalnızca bobin, zamanlayıcı ya da sayıcı konabilir.'); return; }
        this.sel = { r, i, c: 'coil' };
      } else {
        const c = Math.max(0, Math.min(COLS - 1, Math.floor((x - X0) / CW)));
        if (t === 'vlink') {
          if (i >= r.rows - 1) { toast('Dikey bağlantı bir kolu alttaki kola bağlar. Önce “+ kol” ile kol ekleyin.'); return; }
          const b = Math.max(1, Math.min(COLS, Math.round((x - X0) / CW)));
          const key = i + ':' + b; r.v = r.v.includes(key) ? r.v.filter(z => z !== key) : [...r.v, key];
        } else if (CELL_T[t]) {
          const prev = r.cells[i][c];
          r.cells[i][c] = t === 'h' ? { t } : { t, a: prev && prev.a ? prev.a : 'I0.0' };
        } else if (t === 'erase') r.cells[i][c] = null;
        else if (t !== 'select') { toast('Bobinler en sağdaki alana konur.'); return; }
        this.sel = { r, i, c };
      }
      this.updateRungs(true); this.renderSide();
    },
    fillToCoil(r, i) { const row = r.cells[i]; let last = -1; row.forEach((x, j) => { if (x) last = j; }); if (last >= 0) for (let j = last + 1; j < COLS; j++) if (!row[j]) row[j] = { t: 'h' }; },

    /* ---------- program seçici, süreç sahnesi, giriş kartları ---------- */
    picker() {
      const done = store.get('plcDone', {}), mine = store.get('plcs', []);
      const known = PROGS.some(x => x.id === this.p.id) || SCENES.some(x => x.id === this.p.id) || mine.some(x => x.id === this.p.id);
      const sceneOption = x => h('option', { value: x.id, selected: this.p.id === x.id }, (done[x.id] ? '✓ ' : '') + x.name);
      const sel = h('select', { id: 'plc-prog', 'aria-label': 'Program ya da süreç sahnesi', onchange: e => { const v = e.target.value; if (v) this.pickProg(v); } },
        known ? null : h('option', { value: '', selected: true }, 'Program seç…'),
        h('optgroup', { label: 'Örnekler' }, PROGS.map(x => h('option', { value: x.id, selected: this.p.id === x.id }, x.name))),
        h('optgroup', { label: 'Süreç sahneleri (animasyonlu)' }, SCENES.filter(x => !fieldProjects.scenes.includes(x)).map(sceneOption)),
        h('optgroup', { label: 'Saha uygulamaları' }, fieldProjects.scenes.map(sceneOption)),
        mine.length ? h('optgroup', { label: 'Programlarım' }, mine.map(x => h('option', { value: x.id, selected: this.p.id === x.id }, x.name))) : null,
        h('option', { value: '__new' }, '+ Boş program'));
      return h('div', { class: 'plcx-pick' }, h('label', { class: 'field' }, h('span', null, 'Program ya da süreç sahnesi'), sel),
        h('button', { class: 'btn', onclick: () => { this.view = 'intro'; this.renderMain(); } }, 'PLC ve HMI giriş kartları'));
    },
    pickProg(v) {
      const clone = o => JSON.parse(JSON.stringify(o));
      if (v === '__new') { this.load({ id: 'plc-' + uid(), name: 'Yeni program', desc: '', rungs: [rung('', [[]], [null])], ...io([{ label: 'Giriş 1' }, { label: 'Giriş 2' }], [{ label: 'Çıkış 1' }]) }); return; }
      const mine = store.get('plcs', []).find(x => x.id === v);
      if (mine) this.load(clone(mine));
      else if (SC[v]) this.load(sceneProgram(SC[v]));
      else this.load(clone(PROGS.find(x => x.id === v)));
    },
    restoreExample(def) {
      modal('Örneğe sıfırla', h('p', null, 'Bu sahnenin ladder programı ilk haline döner. Kaydetmediğiniz değişiklikler silinir.'),
        [{ label: 'Vazgeç' }, { label: 'Örneğe sıfırla', primary: true, on: () => { this.load(sceneProgram(def)); toast('Örnek program geri yüklendi.', 'ok'); } }]);
    },
    sceneBlock(def) {
      const done = store.get('plcDone', {});
      this.sbRun = h('button', { class: 'btn small', 'aria-pressed': 'true', onclick: () => this.setRun(true) }, '▶ Çalıştır');
      this.sbStop = h('button', { class: 'btn small', 'aria-pressed': 'false', onclick: () => this.setRun(false) }, '■ Durdur');
      const bar = h('div', { class: 'plcx-bar' }, this.sbRun, this.sbStop,
        h('button', { class: 'btn small', onclick: () => { this.resetSim(); toast('Sahne ve PLC belleği sıfırlandı.'); } }, '↺ Sıfırla'),
        h('button', { class: 'btn small', onclick: () => this.restoreExample(def) }, 'Örneğe sıfırla'),
        h('label', { class: 'plcx-done' }, h('input', { type: 'checkbox', checked: !!done[def.id], onchange: e => { const d = store.get('plcDone', {}); if (e.target.checked) d[def.id] = true; else delete d[def.id]; store.set('plcDone', d); const o = document.querySelector('#plc-prog option[value="' + def.id + '"]'); if (o) o.textContent = (d[def.id] ? '✓ ' : '') + def.name; } }), 'Görevleri tamamladım'));
      this.setRun(this.running);
      this.svgHost = h('div', { class: 'plcx-svgwrap' });
      this.svgHost.addEventListener('pointerdown', e => {
        const t = e.target.closest && e.target.closest('[data-in],[data-act]'); if (!t) return; e.preventDefault();
        if (t.dataset.in != null) {
          const i = +t.dataset.in, x = this.p.inputs[i];
          if (x && x.kind === 'sw') this.pressed[i] = !this.pressed[i]; else { this.pressed[i] = true; this.pend.delete(i); this.held.add(i); }
        } else if (this.world && this.world.act) this.world.act(t.dataset.act);
      });
      const stage = h('div', { class: 'plcx-stage' }, h('div', { class: 'plcx-view' }, this.svgHost), def.hmi ? this.hmiPanel(def.hmi) : null);
      this.hmiRefs = def.hmi ? this.hmiRefs : null;
      this.drawScene();
      return h('section', { class: 'plcx-scene', 'aria-label': def.name + ' süreç sahnesi' }, bar,
        fieldProjects.scenes.includes(def) ? h('p', { class: 'small muted' }, def.motor ? 'Önce F2 kumanda ve F1 güç sigortalarını açın.' : 'Önce F2 kumanda sigortasını açın.') : null,
        stage, this.infoBlock(def));
    },
    fieldOutputs() { return root.PL.PlcPano.outputState(this, this.motorGroups).field; },
    drawScene() {
      const w = this.world; if (!w || !this.svgHost || !this.svgHost.isConnected) return;
      const vb = w.vb || [480, 280];
      this.svgHost.innerHTML = `<svg class="plcx-svg" viewBox="0 0 ${vb[0]} ${vb[1]}" role="img" aria-label="${esc(this.p.name)} süreç animasyonu">${w.svg({ mem: { ...this.mem, Q: this.fieldOutputs() }, pressed: this.pressed, p: this.p })}</svg>`;
    },
    hmiPanel(cfg) {
      const R = this.hmiRefs = { lamps: [] };
      const btns = cfg.btns.map(b => {
        const el = h('button', { class: 'plcx-hbtn ' + b.tone, type: 'button' }, b.label);
        const set = v => { if (this.world) { if (v) { this.world.M[b.m] = true; this.pendM.delete(b.m); } else this.pendM.add(b.m); } el.classList.toggle('dn', v); };
        el.addEventListener('pointerdown', e => { try { el.setPointerCapture(e.pointerId); } catch (x) { /* yoksay */ } set(true); });
        ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(n => el.addEventListener(n, () => set(false)));
        el.addEventListener('keydown', e => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); set(true); } });
        el.addEventListener('keyup', e => { if (e.key === ' ' || e.key === 'Enter') set(false); });
        return el;
      });
      R.status = h('div', { class: 'plcx-hstatus' }, cfg.status.off);
      const lamps = cfg.lamps.map(l => { const el = h('div', { class: 'plcx-hlamp', style: '--lc:' + lampC(l.color) }, h('span', { class: 'dot' }), l.label); R.lamps.push({ el, q: l.q }); return el; });
      let count = null;
      if (cfg.count) { R.cv = h('b', null, '0'); R.pv = h('span', null, ''); R.bar = h('i'); count = h('div', { class: 'plcx-hcount' }, h('div', { class: 'cnum' }, R.cv, R.pv), h('div', { class: 'cbar' }, R.bar)); }
      const map = h('table', { class: 'plcx-map' }, h('caption', null, 'Panel ile PLC adres eşlemesi'),
        h('thead', null, h('tr', null, h('th', null, 'Panel nesnesi'), h('th', null, 'Yön'), h('th', null, 'PLC adresi'))),
        h('tbody', null, cfg.map.map(r => h('tr', null, h('td', null, r[0]), h('td', { class: 'arr', title: r[1] === '→' ? 'Panelden PLC’ye yazılır' : 'PLC’den panele okunur' }, r[1]), h('td', { class: 'mono' }, r[2])))));
      this.hmiCfg = cfg;
      return h('div', { class: 'plcx-hmi', role: 'group', 'aria-label': 'Sanal operatör paneli' },
        h('div', { class: 'plcx-hhead' }, cfg.title), R.status, h('div', { class: 'plcx-hlamps' }, lamps), count, h('div', { class: 'plcx-hbtns' }, btns), map);
    },
    updateHmi() {
      const R = this.hmiRefs, cfg = this.hmiCfg; if (!R || !cfg || !R.status.isConnected) return;
      const Q = this.mem.Q, st = cfg.status; R.status.textContent = Q[st.q] ? st.on : st.off; R.status.classList.toggle('on', Q[st.q]);
      R.lamps.forEach(l => l.el.classList.toggle('on', Q[l.q]));
      if (R.cv) { const C = this.mem.C[cfg.count.c], pv = ctuPV(this.p) || 1; R.cv.textContent = C.cv; R.pv.textContent = ' / ' + pv + ' adet'; R.bar.style.width = Math.min(100, C.cv / pv * 100) + '%'; }
    },
    ioTable(def) {
      const kinds = { NC: 'NC buton (normalde 1)', NO: 'NO buton', sw: 'anahtar', sens: 'sensör' };
      const rows = (arr, out) => arr.filter(x => x.label).map(x => h('tr', null, h('td', { class: 'mono' }, x.a), h('td', null, x.label), h('td', { class: 'muted' }, (out ? '' : (kinds[x.kind] || '') + (x.n ? '. ' : '')) + (x.n || ''))));
      const names = Object.entries(this.p.names || {}).filter(([a]) => a[0] !== 'I' && a[0] !== 'Q');
      return h('div', { class: 'plcx-tablewrap' }, h('table', { class: 'plcx-tbl' },
        h('thead', null, h('tr', null, h('th', null, 'Adres'), h('th', null, 'Ad'), h('th', null, 'Görevi'))),
        h('tbody', null, h('tr', { class: 'sec' }, h('td', { colspan: 3 }, 'Girişler (PLC okur)')), rows(this.p.inputs, false),
          h('tr', { class: 'sec' }, h('td', { colspan: 3 }, 'Çıkışlar (PLC yazar)')), rows(this.p.outputs, true),
          names.length ? h('tr', { class: 'sec' }, h('td', { colspan: 3 }, 'Hafıza bitleri, zamanlayıcılar, sayıcılar')) : null,
          names.map(([a, n]) => h('tr', null, h('td', { class: 'mono' }, a), h('td', { colspan: 2 }, n))))));
    },
    infoBlock(def) {
      const box = h('div', { class: 'plcx-info' });
      const tabs = [['io', 'Giriş-çıkış tablosu'], ['how', 'Nasıl çalışır'], ['task', 'Görevler']];
      const draw = () => {
        box.innerHTML = '';
        box.append(h('div', { class: 'plcx-tabs', role: 'tablist' }, tabs.map(([k, l]) => h('button', { class: 'plcx-tab' + (this.tab === k ? ' on' : ''), role: 'tab', 'aria-selected': this.tab === k ? 'true' : 'false', onclick: () => { this.tab = k; draw(); } }, l))),
          this.tab === 'io' ? this.ioTable(def)
            : this.tab === 'how' ? h('ol', { class: 'plcx-steps' }, def.steps.map(t => h('li', null, t)))
              : h('div', null, h('p', { class: 'small muted' }, 'Ladder’ı düzenleyip sahnede deneyin. Bittiğinde yukarıdaki “Görevleri tamamladım” kutusunu işaretleyin.'), h('ol', { class: 'plcx-steps' }, def.tasks.map(t => h('li', null, t)))));
      };
      draw(); return box;
    },
    introView() {
      const A = (x, y, t, a) => `<text class="tx" x="${x}" y="${y}" text-anchor="${a || 'middle'}">${t}</text>`;
      const ct = (x, y, nc) => `<g class="ct"><line x1="${x}" y1="${y - 12}" x2="${x}" y2="${y + 12}"/><line x1="${x + 14}" y1="${y - 12}" x2="${x + 14}" y2="${y + 12}"/>${nc ? `<line x1="${x + 2}" y1="${y + 10}" x2="${x + 12}" y2="${y - 10}"/>` : ''}</g>`;
      const wr = (x1, y1, x2, y2) => `<line class="ln" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`;
      const coil = (x, y) => `<path class="ln" d="M${x - 6} ${y - 11}a12 12 0 0 0 0 22M${x + 6} ${y - 11}a12 12 0 0 1 0 22"/>`;
      const svg = body => `<svg class="plcx-isvg" viewBox="0 0 240 120" aria-hidden="true">${body}</svg>`;
      const box = (x, y, w, hh, t, c) => `<g class="${c || ''}"><rect class="ibx" x="${x}" y="${y}" width="${w}" height="${hh}" rx="6"/>${A(x + w / 2, y + hh / 2 + 5, t)}</g>`;
      const cards = [
        { t: '1. PLC nedir?', p: 'PLC, röle ve kontaktörlerle kurulan kumanda devresinin yerini alan küçük bir endüstriyel bilgisayardır. Butonlar ve sensörler girişlerine, lamba, kontaktör ve valfler çıkışlarına bağlanır. Mantık kabloyla değil programla kurulduğu için davranışı değiştirmek, kablo sökmeden birkaç kontağı değiştirmek demektir.',
          s: svg(box(8, 30, 62, 60, 'Giriş') + box(88, 20, 64, 80, 'PLC') + box(170, 30, 62, 60, 'Çıkış') + wr(70, 60, 88, 60) + wr(152, 60, 170, 60) + A(120, 112, 'program') + A(39, 20, 'buton, sensör') .replace('buton, sensör', 'sensör') + A(201, 20, 'lamba')) },
        { t: '2. Tarama çevrimi', p: 'PLC programı bir kez çalıştırıp bırakmaz, durmadan tekrarlar. Her turda önce bütün girişleri okuyup belleğe kopyalar, sonra ladder’ı yukarıdan aşağıya çözer, en sonda sonuçları çıkışlara yazar. Bir tur milisaniyeler sürer. Bu sayfadaki simülasyon da her çizim karesinde bir tarama yapar.',
          s: svg(`<g class="plcx-scan">${box(6, 34, 66, 50, '1 Oku')}${box(87, 34, 66, 50, '2 Çöz')}${box(168, 34, 66, 50, '3 Yaz')}</g>` + wr(72, 59, 87, 59) + wr(153, 59, 168, 59) + `<path class="ln" d="M201 84 V108 H39 V84"/>` + A(120, 24, 'tekrar tekrar')) },
        { t: '3. Kontak ve bobin', p: 'Ladder’da güç soldaki raydan sağdaki raya doğru akar. NO kontak adresi 1 ise iletir, NC kontak adresi 0 ise iletir. Yol baştan sona iletirse sağdaki bobin enerjilenir ve o adres 1 olur. Simülasyonda iletken yollar yeşil gösterilir.',
          s: svg(wr(10, 56, 62, 56) + ct(62, 56, false) + wr(76, 56, 122, 56) + ct(122, 56, true) + wr(136, 56, 188, 56) + coil(194, 56) + wr(206, 56, 232, 56) + `<line class="ln" x1="10" y1="22" x2="10" y2="92"/><line class="ln" x1="232" y1="22" x2="232" y2="92"/>` + A(69, 34, 'I0.0') + A(129, 34, 'I0.1') + A(194, 34, 'Q0.0') + A(69, 86, 'NO') + A(129, 86, 'NC')) },
        { t: '4. Mühürleme, zamanlayıcı, sayıcı', p: 'Mühürleme: çıkışın kendi kontağı Start butonuna paralel bağlanır, böylece buton bırakılsa da çıkış kendini tutar. TON zamanlayıcı girişi sürekli 1 kaldıkça sayar ve süre dolunca çıkışını 1 yapar. CTU sayıcı girişin her 0’dan 1’e geçişinde bir artar.',
          s: svg(`<line class="ln" x1="10" y1="16" x2="10" y2="104"/><line class="ln" x1="232" y1="16" x2="232" y2="104"/>` + wr(10, 40, 40, 40) + ct(40, 40, false) + wr(54, 40, 100, 40) + ct(100, 40, false) + wr(114, 40, 188, 40) + coil(194, 40) + wr(206, 40, 232, 40) + wr(10, 84, 40, 84) + ct(40, 84, false) + wr(54, 84, 70, 84) + wr(70, 40, 70, 84) + A(47, 22, 'Start') + A(107, 22, 'Stop') + A(47, 108, 'Q0.0 mühür') .replace('x="47"', 'x="60"') + A(194, 22, 'Q0.0')) },
        { t: '5. HMI nedir?', p: 'HMI (insan makine arayüzü), operatörün makineyle konuştuğu dokunmatik ekrandır. Ekrandaki Start düğmesi aslında PLC belleğindeki bir bite yazar. Lamba ve sayaç göstergeleri ise PLC’den okunan değerlerdir. HMI mantık çözmez, yalnızca komut yollar ve durum gösterir.',
          s: svg(`<rect class="ibx" x="40" y="8" width="160" height="104" rx="8"/><rect class="scr" x="50" y="18" width="140" height="84" rx="4"/>` + box(60, 62, 50, 30, 'START', 'okb') + box(120, 62, 50, 30, 'STOP', 'badb') + A(120, 46, 'MOTOR DURDU') + CI(176, 80, 6, 'lp on', '--lc:' + lampC('green'))) },
        { t: '6. HMI ile PLC adres eşlemesi', p: 'Ekrandaki her nesne PLC’de bir adrese bağlanır. Komut düğmeleri genellikle M bitlerine yazar, göstergeler Q çıkışlarını ya da sayıcı değerlerini okur. Bu sayfadaki HMI sahnelerinde eşleme tablosu panelin altında yazılıdır: START → M0.6, STOP → M0.7, lamba ← Q0.1.',
          s: svg(A(8, 18, 'Panel', 'start') + A(232, 18, 'PLC', 'end') + [['START', '→', 'M0.6'], ['STOP', '→', 'M0.7'], ['Lamba', '←', 'Q0.1'], ['Sayaç', '←', 'C0']].map((r, k) => `<g transform="translate(0 ${28 + k * 22})"><rect class="ibx" x="8" y="0" width="70" height="18" rx="4"/>${A(43, 14, r[0])}${wr(78, 9, 162, 9)}${A(120, 6, r[1])}<rect class="ibx" x="162" y="0" width="70" height="18" rx="4"/>${A(197, 14, r[2])}</g>`).join('')) }
      ];
      const go = id => { this.load(sceneProgram(SC[id])); };
      return h('div', { class: 'plcx-intro' },
        h('div', { class: 'plc-top' }, h('div', { class: 'ctitles' }, h('h2', { class: 'ctitle' }, 'PLC ve HMI: kısa giriş'), h('p', { class: 'cdesc' }, 'Altı kartta PLC’nin nasıl çalıştığını ve operatör panelinin PLC ile nasıl konuştuğunu okuyun, sonra bir süreç sahnesinde deneyin.')),
          h('button', { class: 'btn primary', onclick: () => { this.view = 'edit'; this.renderMain(); } }, 'Editöre dön')),
        h('div', { class: 'plcx-cards' }, cards.map(c => h('article', { class: 'plcx-card' }, h('div', { class: 'plcx-ill', html: c.s }), h('h3', null, c.t), h('p', null, c.p)))),
        h('div', { class: 'row wrap' }, h('button', { class: 'btn', onclick: () => go('sc-trafik') }, 'Trafik lambası sahnesini aç'), h('button', { class: 'btn', onclick: () => go('sc-hmistart') }, 'HMI ile Start-Stop sahnesini aç')));
    },

    /* ---------- G/Ç paneli ---------- */
    renderIO() {
      const el = this.left; el.innerHTML = '';
      el.append(h('h3', null, 'Girişler'));
      this.inEls = this.p.inputs.map((x, i) => {
        if (!x.label) return null;
        const led = h('span', { class: 'led' });
        if (x.kind === 'sens') { const row = h('div', { class: 'iobtn sens', 'aria-label': x.label + ' sensörü' }, h('span', { class: 'ioa' }, x.a), h('span', { class: 'iol' }, x.label), h('span', { class: 'iok' }, 'sensör'), led); el.append(row); return { btn: row, led }; }
        const btn = h('button', { class: 'iobtn ' + x.kind.toLowerCase(), 'aria-label': x.label },
          h('span', { class: 'ioa' }, x.a), h('span', { class: 'iol' }, x.label), h('span', { class: 'iok' }, x.kind === 'NC' ? 'NC buton' : x.kind === 'sw' ? 'anahtar' : 'NO buton'), led);
        if (x.kind === 'sw') btn.addEventListener('click', () => { this.pressed[i] = !this.pressed[i]; root.Sound?.play('button'); });
        else {
          btn.addEventListener('pointerdown', e => { btn.setPointerCapture(e.pointerId); this.pressed[i] = true; this.pend.delete(i); root.Sound?.play('button'); });
          const up = () => this.pend.add(i);
          btn.addEventListener('pointerup', up); btn.addEventListener('pointercancel', up);
          btn.addEventListener('keydown', e => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); if (!e.repeat) root.Sound?.play('button'); this.pressed[i] = true; } });
          btn.addEventListener('keyup', e => { if (e.key === ' ' || e.key === 'Enter') this.pend.add(i); });
        }
        el.append(btn); return { btn, led };
      });
      el.append(h('h3', null, 'Çıkışlar'));
      this.outEls = this.p.outputs.map(x => {
        if (!x.label) return null;
        const ic = x.kind === 'motor' ? h('span', { class: 'omotor', html: '<svg viewBox="-20 -20 40 40"><circle r="17" class="mb"/><g class="mr"><path d="M0-13L4-4H-4Z"/><path d="M0-13L4-4H-4Z" transform="rotate(120)"/><path d="M0-13L4-4H-4Z" transform="rotate(240)"/></g></svg>' }) : h('span', { class: 'olamp', style: '--lc:' + (root.PL.LAMP[x.color] || root.PL.LAMP.green) });
        const row = h('div', { class: 'orow' }, ic, h('span', { class: 'ioa' }, x.a), h('span', { class: 'iol' }, x.label));
        el.append(row); return { row, ic, ang: 0 };
      });
      el.append(h('button', { class: 'btn small', onclick: () => this.ioEditor() }, 'G/Ç adlarını düzenle'));
    },
    updateIO() {
      const m = this.mem, field = this.fieldOutputs();
      (this.inEls || []).forEach((e, i) => { if (!e) return; e.btn.classList.toggle('down', !!this.pressed[i]); e.led.classList.toggle('on', m.I[i]); });
      (this.outEls || []).forEach((e, i) => {
        if (!e) return; const on = field[i]; e.row.classList.toggle('on', on);
        if (this.p.outputs[i].kind === 'motor') { if (on) e.ang = (e.ang + 12) % 360; const g = e.ic.querySelector('.mr'); g && g.setAttribute('transform', 'rotate(' + e.ang + ')'); }
      });
    },
    ioEditor() {
      const p = this.p;
      const tbl = h('div', { class: 'io-edit' },
        h('h4', null, 'Girişler'),
        p.inputs.map((x, i) => h('div', { class: 'row' }, h('span', { class: 'ioa' }, x.a),
          h('input', { id: 'in-l' + i, value: x.label, placeholder: 'kullanılmıyor', 'aria-label': x.a + ' adı', oninput: e => (x.label = e.target.value) }),
          h('select', { id: 'in-k' + i, 'aria-label': x.a + ' tipi', onchange: e => (x.kind = e.target.value) }, [['NO', 'NO buton'], ['NC', 'NC buton'], ['sw', 'Anahtar'], ['sens', 'Sensör (sahne)']].map(([v, l]) => h('option', { value: v, selected: x.kind === v }, l))))),
        h('h4', null, 'Çıkışlar'),
        p.outputs.map((x, i) => h('div', { class: 'row' }, h('span', { class: 'ioa' }, x.a),
          h('input', { id: 'out-l' + i, value: x.label, placeholder: 'kullanılmıyor', 'aria-label': x.a + ' adı', oninput: e => (x.label = e.target.value) }),
          h('select', { id: 'out-k' + i, 'aria-label': x.a + ' tipi', onchange: e => { const v = e.target.value; if (v === 'motor' || v === 'solenoid') x.kind = v; else { x.kind = 'lamp'; x.color = v; } } },
            [['motor', 'Motor'], ['solenoid', 'Valf bobini'], ['green', 'Yeşil lamba'], ['red', 'Kırmızı lamba'], ['yellow', 'Sarı lamba'], ['blue', 'Mavi lamba'], ['white', 'Beyaz lamba']].map(([v, l]) => h('option', { value: v, selected: x.kind === 'motor' ? v === 'motor' : x.color === v && v !== 'motor' }, l))))),
        h('p', { class: 'small muted' }, 'Adı boş bırakılan girişler ve çıkışlar panelde görünmez.'));
      modal('Giriş / çıkış adları', tbl, [{ label: 'Tamam', primary: true, on: () => { this.refreshMotorGroups(); this.renderIO(); this.renderMain(); } }]);
    },

    /* ---------- sağ panel ---------- */
    renderSide() {
      const el = this.right; el.innerHTML = '';
      el.append(h('h3', null, 'Program'),
        h('div', { class: 'row wrap' },
          h('button', { class: 'btn small primary', onclick: () => this.save() }, 'Kaydet'),
          h('button', { class: 'btn small', onclick: () => shareModal('PLC programını paylaş', { kind: 'plc', data: this.p }) }, 'Paylaşım kodu')));
      el.append(h('h3', null, 'Seçili eleman'));
      const s = this.sel;
      if (!s) el.append(h('p', { class: 'small muted' }, 'Araç çubuğundan bir eleman seçip networkteki bir hücreye tıklayın. Seçili hücrenin adresini burada değiştirirsiniz.'));
      else {
        const item = s.c === 'coil' ? s.r.coils[s.i] : s.r.cells[s.i][s.c];
        if (!item) el.append(h('p', { class: 'small muted' }, 'Boş hücre.'));
        else if (item.t === 'h') el.append(h('p', { class: 'small' }, 'Yatay bağlantı. Adresi yok.'));
        else {
          const groups = s.c !== 'coil' ? ['I', 'Q', 'M', 'T', 'C'] : item.t === 'ton' || item.t === 'tof' ? ['T'] : item.t === 'ctu' ? ['C'] : item.t === 'rst' ? ['Q', 'M', 'T', 'C'] : ['Q', 'M'];
          el.append(h('p', null, h('b', null, (CELL_T[item.t] || COIL_T[item.t]))),
            h('label', { class: 'field' }, h('span', null, 'Adres'), h('select', { id: 'plc-addr', onchange: e => { item.a = e.target.value; this.updateRungs(true); } },
              groups.map(g => h('optgroup', { label: { I: 'Girişler', Q: 'Çıkışlar', M: 'Hafıza', T: 'Zamanlayıcılar', C: 'Sayıcılar' }[g] },
                ADDR[g].map(a => h('option', { value: a, selected: item.a === a }, a + (this.label(a) ? ' · ' + this.label(a) : ''))))))));
          if (item.t === 'ton' || item.t === 'tof') el.append(h('label', { class: 'field' }, h('span', null, 'Süre PT (saniye)'), h('input', { id: 'plc-pt', type: 'number', min: 0.1, step: 0.1, value: item.p, onchange: e => { item.p = Math.max(0.1, +e.target.value || 1); this.updateRungs(true); } })));
          if (item.t === 'ctu') el.append(h('label', { class: 'field' }, h('span', null, 'Hedef sayı PV'), h('input', { id: 'plc-pv', type: 'number', min: 1, step: 1, value: item.p, onchange: e => { item.p = Math.max(1, Math.round(+e.target.value) || 1); this.updateRungs(true); } })));
        }
      }
      el.append(h('details', { class: 'plc-help' }, h('summary', null, 'Ladder nasıl okunur?'),
        h('ul', { class: 'small' },
          h('li', null, 'Güç soldaki raydan sağa doğru akar. Yeşil çizgiler o anda “1” olan yolu gösterir.'),
          h('li', null, '┤ ├ NO kontak: adresi 1 ise iletir. ┤/├ NC kontak: adresi 0 ise iletir.'),
          h('li', null, 'Mühürleme için “+ kol” ile alta bir kol ekleyin, kontağı koyun ve “│ dikey” aracıyla iki ucundan ana satıra bağlayın.'),
          h('li', null, 'Sahada NC bağlı Stop butonu PLC’ye normalde 1 olarak gelir. Bu yüzden programda NO kontak kullanılır.'),
          h('li', null, 'PLC programı yukarıdan aşağı, her taramada bir kez çalışır.'))));
    },
    save() {
      const list = store.get('plcs', []); const p = JSON.parse(JSON.stringify(this.p));
      if (!p.id.startsWith('my-')) { p.id = 'my-' + uid(); p.name += ' (kopya)'; this.p.id = p.id; this.p.name = p.name; }
      const i = list.findIndex(x => x.id === p.id); i >= 0 ? (list[i] = p) : list.unshift(p);
      store.set('plcs', list) ? toast('Program kaydedildi.', 'ok') : toast('Tarayıcı kaydetmeye izin vermedi.', 'bad');
      this.renderMain(); this.renderSide();
    }
  };
  function esc(s) { return String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }

  PLC.PROGS = PROGS; PLC.SCENES = SCENES; PLC.FIELD_SCENES = fieldProjects.scenes; PLC.WORLDS = WORLDS; PLC.core = { newMem, scanCore, simNew, simStep, sceneProgram, bitOf, COLS };
  root.PLC = PLC;
})(window);
