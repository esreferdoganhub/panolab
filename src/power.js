/* PanoLab — güç devresi (TS EN 60617) ve motor paneli */
(function (root) {
  'use strict';
  const PL = root.PL; const { h } = root.UI;
  const G = () => PL.G;
  const RAIL = { L1: 2, L2: 2.6, L3: 3.2, N: 3.8, PE: 4.4 };

  /* ---------- geometri (ızgara birimi) ---------- */
  function layout(pw, mp) {
    const P = [5, 6.5, 8], Q = [11, 12.5, 14];
    const L = { P, Q, type: pw.type, mp, xEnd: pw.type === 'direct' ? 13 : 19, cr: 1.6 };
    if (pw.type === 'reversing') Object.assign(L, { fuse: 6, k: 10.5, th: 15, x2: 18.5, mc: 21.6, pe: 16.5 });
    else if (pw.type === 'stardelta') Object.assign(L, { fuse: 6, k: 10.5, th: 13.5, x2: 17, mc: 19.9, x2b: 22.9, star: 25.2, pe: 16.5 });
    else if (pw.type === 'twospeed') Object.assign(L, { fuse: 6, k: 10.5, th: 15, x2: 18.5, mc: 25.6, pe: 16.5, cr: 5.2 });
    else if (pw.type === 'dahlander') Object.assign(L, { fuse: 6, k: 10.5, th: 15, x2: 18.5, mc: 25.6, pe: 15.2, cr: 5.2, xEnd: 21.5 });
    else if (pw.type === 'autotrafo') Object.assign(L, { fuse: 6, k: 10.5, sk: 19.4, th: 24.2, x2: 27.6, mc: 30.9, pe: 16.5 });
    else Object.assign(L, { fuse: 6, k: 9, th: 12, x2: 15.5, mc: 18.5, pe: 11 });
    // motor koruma şalterinde ayrı termik yok: alt kısım yukarı kayar
    if (mp) for (const k of ['th', 'x2', 'mc', 'x2b', 'star']) if (L[k] != null) L[k] -= 3;
    return L;
  }
  PL.powerGeom = function (c) {
    const L = layout(c.power, PL.Norm.isMpcb(c));
    const y1 = L.type === 'stardelta' ? L.star + 3.6 : L.mc + L.cr + 0.6;
    return { L, box: [0.2, 1.2, L.xEnd + 1.8, y1] };
  };
  /* güç devresinin çizildiği çerçeve ve yatay kayma (tek sayfa düzeninde kumandanın solunda) */
  function powerFrame(c) {
    const { L, box } = PL.powerGeom(c); const pg = PL.Norm.pages(c);
    if (pg.single) { const cf = PL.Norm.controlFrame(c); return { L, fr: cf.fr, dx: cf.dx, pg, own: false }; }
    return { L, fr: PL.Norm.frame(box, { project: c.name, title: 'Güç devresi', page: pg.power, total: pg.total }), dx: 0, pg, own: true };
  }
  /* güç devresindeki cihazların yerleri: /sayfa.sütun+satır */
  PL.powerRefs = function (c) {
    if (!c.power || !c.power.type) return {};
    const { L, fr, dx, pg } = powerFrame(c); const pw = c.power; const r = {};
    const at = (x, y) => '/' + pg.power + '.' + fr.loc(x + dx, y);
    if (pw.main) r[pw.main] = at(L.P[0], L.k + 1);
    if ((pw.type === 'reversing' || pw.type === 'twospeed' || pw.type === 'dahlander') && pw.rev) r[pw.rev] = at(L.Q[0], L.k + 1);
    if (pw.type === 'dahlander' && pw.star) r[pw.star] = at(16.2, L.x2 + 2.4);
    if (pw.type === 'autotrafo') { if (pw.delta) r[pw.delta] = at(L.Q[0], L.k + 1); if (pw.star) r[pw.star] = at(L.Q[0], L.sk + 1); }
    if ((pw.type === 'twospeed' || pw.type === 'dahlander') && pw.thermal2) r[pw.thermal2] = at(L.Q[0], L.th + 1);
    if (pw.type === 'stardelta') { if (pw.delta) r[pw.delta] = at(L.Q[0], L.k + 1); if (pw.star) r[pw.star] = at(L.P[0], L.star + 1); }
    if (pw.thermal) r[pw.thermal] = L.mp ? at(L.P[0], L.fuse + 1) : at(L.P[0], L.th + 1);
    return r;
  };

  /* ---------- çizim yardımcıları (px) ---------- */
  const px = v => (v * G()).toFixed(1);
  const ln = (pts, cls) => `<polyline class="pl ${cls || ''}" points="${pts.map(([x, y]) => px(x) + ',' + px(y)).join(' ')}"/>`;
  const dot = (x, y) => `<circle class="dot" cx="${px(x)}" cy="${px(y)}" r="2.6"/>`;
  const txt = (x, y, s, cls, anchor) => `<text class="${cls}" x="${px(x)}" y="${px(y)}"${anchor ? ` text-anchor="${anchor}"` : ''}>${s}</text>`;
  /* kontaktör ana kontakları: IEC 60617 kontaktör fonksiyonu (sabit kontakta yarım daire) */
  function contacts3(xs, y, tag, ref, key, nums = [['1', '2'], ['3', '4'], ['5', '6']]) {
    let s = `<g class="cset" data-k="${key}">`;
    xs.forEach((x, i) => {
      const X = x * G(), Y = y * G();
      s += `<line class="s" x1="${X}" y1="${Y}" x2="${X}" y2="${Y + 12}"/><line class="s" x1="${X}" y1="${Y + 28}" x2="${X}" y2="${Y + 40}"/>`;
      s += `<path class="s" d="M${X} ${Y + 8.5}A3.5 3.5 0 0 0 ${X} ${Y + 15.5}"/>`;
      s += `<line class="s bo" x1="${X}" y1="${Y + 28}" x2="${X - 9}" y2="${Y + 12.5}"/><line class="s bc" x1="${X}" y1="${Y + 28}" x2="${X - 1.2}" y2="${Y + 12}"/>`;
      s += `<text class="num" x="${X + 6}" y="${Y + 8}">${nums[i][0]}</text><text class="num" x="${X + 4}" y="${Y + 39}">${nums[i][1]}</text>`;
    });
    s += `<line class="s dash" x1="${xs[0] * G() - 5}" y1="${y * G() + 20}" x2="${xs[2] * G() - 3}" y2="${y * G() + 20}"/>`;
    s += `<text class="tag" x="${xs[0] * G() - 14}" y="${y * G() + 19}" text-anchor="end">${tag}</text>`;
    if (ref) s += `<text class="sub xref" x="${xs[0] * G() - 14}" y="${y * G() + 31}" text-anchor="end">${ref}</text>`;
    return s + '</g>';
  }
  function fuses3(xs, y, tag) {
    let s = '<g class="fset">';
    xs.forEach((x, i) => {
      const X = x * G(), Y = y * G();
      s += `<line class="s" x1="${X}" y1="${Y}" x2="${X}" y2="${Y + 40}"/><rect class="s" x="${X - 5}" y="${Y + 8}" width="10" height="24"/>`;
      s += `<text class="num" x="${X + 7}" y="${Y + 8}">${2 * i + 1}</text><text class="num" x="${X + 7}" y="${Y + 39}">${2 * i + 2}</text>`;
    });
    return s + `<text class="tag" x="${xs[0] * G() - 14}" y="${y * G() + 23}" text-anchor="end">${tag}</text></g>`;
  }
  function thermal3(xs, y, tag, sub, cls) {
    let s = `<g class="${cls || 'thset'}">`;
    xs.forEach((x, i) => {
      const X = x * G(), Y = y * G();
      s += `<line class="s" x1="${X}" y1="${Y}" x2="${X}" y2="${Y + 10}"/><line class="s" x1="${X}" y1="${Y + 30}" x2="${X}" y2="${Y + 40}"/>`;
      s += `<rect class="s" x="${X - 6}" y="${Y + 10}" width="12" height="20"/><path class="s" d="M${X} ${Y + 10}v5h-3v5h6v5h-3v5"/>`;
      s += `<text class="num" x="${X + 8}" y="${Y + 8}">${2 * i + 1}</text><text class="num" x="${X + 8}" y="${Y + 39}">${2 * i + 2}</text>`;
    });
    s += `<line class="s dash" x1="${xs[0] * G() + 6}" y1="${y * G() + 20}" x2="${xs[2] * G() - 6}" y2="${y * G() + 20}"/>`;
    s += `<text class="tag" x="${xs[0] * G() - 14}" y="${y * G() + 19}" text-anchor="end">${tag}</text>`;
    (sub || []).forEach((t, i) => { s += `<text class="sub xref" x="${xs[2] * G() + 22}" y="${y * G() + 16 + i * 12}">${t}</text>`; });
    return s + '</g>';
  }
  /* motor koruma şalteri: güç kesici işareti (sabit kontakta ×), manyetik (I>) ve termik açtırma */
  function mpcb3(xs, y, tag, sub) {
    let s = '<g class="mpset">';
    xs.forEach((x, i) => {
      const X = x * G(), Y = y * G();
      s += `<line class="s" x1="${X}" y1="${Y}" x2="${X}" y2="${Y + 12}"/><line class="s" x1="${X}" y1="${Y + 28}" x2="${X}" y2="${Y + 40}"/>`;
      s += `<path class="s" d="M${X - 3} ${Y + 9}l6 6M${X + 3} ${Y + 9}l-6 6"/>`;
      s += `<line class="s bo" x1="${X}" y1="${Y + 28}" x2="${X - 9}" y2="${Y + 12.5}"/><line class="s bc" x1="${X}" y1="${Y + 28}" x2="${X - 1.2}" y2="${Y + 12}"/>`;
      s += `<text class="num" x="${X + 6}" y="${Y + 8}">${2 * i + 1}</text><text class="num" x="${X + 4}" y="${Y + 39}">${2 * i + 2}</text>`;
    });
    const X0 = xs[0] * G(), Y0 = y * G();
    s += `<line class="s dash" x1="${X0 - 26}" y1="${Y0 + 20}" x2="${xs[2] * G() - 3}" y2="${Y0 + 20}"/>`;
    s += `<rect class="s" x="${X0 - 40}" y="${Y0 + 13}" width="14" height="14"/><text class="trip" x="${X0 - 33}" y="${Y0 + 23}" text-anchor="middle">I&gt;</text>`;
    s += `<path class="s" d="M${X0 - 26} ${Y0 + 33}h-3v-4h-5v4h-3"/>`;
    s += `<text class="tag" x="${X0 - 44}" y="${Y0 + 19}" text-anchor="end">${tag}</text>`;
    (sub || []).forEach((t, i) => { s += `<text class="sub xref" x="${xs[2] * G() + 16}" y="${Y0 + 16 + i * 12}">${t}</text>`; });
    return s + '</g>';
  }
  function klemens(x, y, label) {
    return `<g class="klem"><circle cx="${px(x)}" cy="${px(y)}" r="3.2"/><text x="${px(x)}" y="${px(y - 0.38)}" text-anchor="middle">${label}</text></g>`;
  }
  function motor(cx, cy, tag, rr) {
    const X = cx * G(), Y = cy * G(), R = (rr || 1.6) * G(), k = (rr || 1.6) / 1.6;
    return `<g class="motor" transform="translate(${X},${Y})"><circle class="s mbody" r="${R}"/>
      <g class="rotor"><g transform="scale(${k.toFixed(2)})"><path d="M0-22L5-11H-5Z"/><path d="M0-22L5-11H-5Z" transform="rotate(120)"/><path d="M0-22L5-11H-5Z" transform="rotate(240)"/></g></g>
      <text class="mtxt" y="5" text-anchor="middle">M</text><text class="mtxt sm" y="17" text-anchor="middle">3~</text></g>
      <text class="tag" x="${X - R - 8}" y="${Y + 4}" text-anchor="end">${tag}</text>`;
  }
  const onCircle = (cx, cy, x, top, rr) => { const r = rr || 1.6, dx = x - cx; return cy + (top ? -1 : 1) * Math.sqrt(Math.max(0, r * r - dx * dx)); };
  const numsTh = (mp, t) => (mp ? (t === 'th' ? '13-14' : '21-22') : (t === 'th' ? '95-96' : '97-98'));

  /* iki hızlı motor (ayrı sargılı): düşük hız kontaktörü P sütunlarında, yüksek hız Q sütunlarında; her hızın kendi termiği */
  function twospeedTail(c, pf, s, tag, ctl) {
    const pw = c.power; const { L, pg } = pf; const P = L.P, Q = L.Q, k0 = L.k;
    s += contacts3(Q, k0, '-' + tag(pw.rev), ctl[pw.rev], 'rev');
    P.forEach((x, i) => (s += ln([[x, k0 + 2], [x, L.th]], 'p' + (i + 1) + ' g-main')));
    Q.forEach((x, i) => (s += ln([[x, k0 + 2], [x, L.th]], 'p' + (i + 1) + ' g-rev')));
    const t1 = [ctl[pw.thermal + ':th'] && '95-96 ' + ctl[pw.thermal + ':th']].filter(Boolean);
    const t2 = [pw.thermal2 && ctl[pw.thermal2 + ':th'] && '95-96 ' + ctl[pw.thermal2 + ':th']].filter(Boolean);
    s += thermal3(P, L.th, '-' + (pw.thermal || 'F2'), t1) + thermal3(Q, L.th, '-' + (pw.thermal2 || 'F3'), t2, 'thset2');
    const cx = (P[1] + Q[1]) / 2, cy = L.mc, R = L.cr;
    const labP = ['1U', '1V', '1W'], labQ = ['2U', '2V', '2W'];
    P.forEach((x, i) => { s += ln([[x, L.th + 2], [x, L.x2], [x, onCircle(cx, cy, x, true, R)]], 'p' + (i + 1) + ' g-main') + klemens(x, L.x2, labP[i]); });
    Q.forEach((x, i) => { s += ln([[x, L.th + 2], [x, L.x2], [x, onCircle(cx, cy, x, true, R)]], 'p' + (i + 1) + ' g-rev') + klemens(x, L.x2, labQ[i]); });
    if (pw.type === 'dahlander') {
      // K3: 1U-1V-1W uçlarını kısa devre eder (yüksek hızda çift yıldız)
      const S = [16.2, 17.7, 19.2], ky = L.x2 + 1.4, fy = L.th + 2.7;
      P.forEach((x, i) => { s += dot(x, fy + i * 0.3) + ln([[x, fy + i * 0.3], [S[i], fy + i * 0.3], [S[i], ky]], 'p' + (i + 1) + ' g-main'); });
      s += contacts3(S, ky, '-' + tag(pw.star), ctl[pw.star], 'star');
      S.forEach((x, i) => (s += ln([[x, ky + 2], [x, ky + 2.7]], 'g-rev')));
      s += ln([[S[0], ky + 2.7], [S[2], ky + 2.7]], 'g-rev') + dot(S[1], ky + 2.7) + txt(S[2] + 0.4, ky + 3.2, 'kısa devre', 'sub');
    }
    s += motor(cx, cy, pw.type === 'dahlander' ? '-M1' : '-M1', R);
    s += txt(P[0] - 0.7, L.x2 + 0.15, '-X2', 'tag', 'end') + txt((P[0] + P[2]) / 2, L.th + 3.7, pw.type === 'dahlander' ? 'düşük hız (Δ)' : 'düşük hız', 'sub', 'middle') + txt((Q[0] + Q[2]) / 2, L.th + 3.7, pw.type === 'dahlander' ? 'yüksek hız (YY)' : 'yüksek hız', 'sub', 'middle');
    const pe = [[L.pe, RAIL.PE], [L.pe, L.x2], [L.pe, cy], [cx + R, cy]];
    s += dot(L.pe, RAIL.PE) + ln(pe, 'pe-under') + ln(pe, 'r-PE') + klemens(L.pe, L.x2, 'PE');
    return { svg: s, frame: pf.own ? pf.fr : null, dx: pf.dx };
  }

  /* güç devresi çizimi; dönen svg'de kayma (dx) uygulanmamıştır, ayrı paftada çerçeve de döner */
  function drawing(c) {
    const pw = c.power; const tag = PL.Norm.tagFn(c);
    const pf = powerFrame(c); const { L, pg } = pf;
    const ctl = PL.Norm.controlRefs(c);
    const P = L.P, Q = L.Q, ph = ['L1', 'L2', 'L3'];
    let s = '';
    for (const [n, y] of Object.entries(RAIL)) {
      if (n === 'PE') s += ln([[1.1, y], [L.xEnd, y]], 'pe-under');
      s += txt(0.9, y + 0.15, n, 'tag rail-l', 'end') + ln([[1.1, y], [L.xEnd, y]], 'r-' + n + (n[0] === 'L' ? ' sup' : ''));
    }
    if (!pg.single && !pw.rcd) s += txt(L.xEnd + 0.2, RAIL.L1 + 0.15, '/' + pg.control + '.1A', 'sub xref') + txt(L.xEnd + 0.2, RAIL.N + 0.15, '/' + pg.control + '.1A', 'sub xref');
    const thr = [ctl[pw.thermal + ':th'] && numsTh(L.mp, 'th') + ' ' + ctl[pw.thermal + ':th'], ctl[pw.thermal + ':thno'] && numsTh(L.mp, 'thno') + ' ' + ctl[pw.thermal + ':thno']].filter(Boolean);
    if (pw.rcd) {
      const nx = 3.45, ry = 4.85, xOut = L.xEnd;
      s += ln([[nx, RAIL.N], [nx, ry]], 'r-N sup') + dot(nx, RAIL.N);
      P.forEach((x, i) => { s += dot(x, RAIL[ph[i]]) + ln([[x, RAIL[ph[i]]], [x, ry]], 'p' + (i + 1) + ' sup'); });
      const boxX = nx - 0.65, boxW = P[2] - nx + 1.3;
      s += `<g class="rcdset"><rect class="s rcdbox" x="${px(boxX)}" y="${px(ry)}" width="${px(boxW)}" height="${px(0.7)}"/>`;
      [nx, ...P].forEach(x => { s += ln([[x, ry], [x, ry + 0.7]], 'g-rcd'); });
      s += txt(P[2] + 0.9, ry + 0.46, '-Q0 · RCD 30 mA (T)', 'sub') + '</g>';
      P.forEach((x, i) => { s += ln([[x, ry + 0.7], [x, L.fuse]], 'p' + (i + 1) + ' g-rcd'); });
      const controlY = L.fuse + 1.5;
      s += ln([[nx, ry + 0.7], [nx, controlY], [1.4, controlY]], 'r-N g-rcd')
        + txt(1.35, controlY + 0.13, 'N′', 'sub', 'end');
      s += dot(P[0], L.fuse - 0.2) + ln([[P[0], L.fuse - 0.2], [xOut, L.fuse - 0.2]], 'p1 g-rcd')
        + txt(xOut + 0.2, L.fuse - 0.05, 'L1′', 'sub');
      if (!pg.single) s += txt(xOut - 0.2, L.fuse - 0.48, 'Kumanda /' + pg.control + '.1A', 'sub xref', 'end');
    } else {
      P.forEach((x, i) => { s += dot(x, RAIL[ph[i]]) + ln([[x, RAIL[ph[i]]], [x, L.fuse]], 'p' + (i + 1) + ' sup'); });
    }
    s += L.mp ? mpcb3(P, L.fuse, '-' + tag(pw.thermal), thr) : fuses3(P, L.fuse, '-F1');
    const k0 = L.k;
    if (pw.type === 'direct') {
      P.forEach((x, i) => (s += ln([[x, L.fuse + 2], [x, k0]], 'p' + (i + 1) + ' sup')));
    } else {
      P.forEach((x, i) => {
        const yb = L.fuse + 2.6 + i * 0.5;
        s += ln([[x, L.fuse + 2], [x, k0]], 'p' + (i + 1) + ' sup') + dot(x, yb) + ln([[x, yb], [Q[i], yb], [Q[i], k0]], 'p' + (i + 1) + ' sup');
      });
    }
    s += contacts3(P, k0, '-' + tag(pw.main), ctl[pw.main], 'main');
    const outY = L.mp ? L.x2 : L.th;   // kontaktör çıkışlarının indiği yer
    if (pw.type === 'reversing') {
      s += contacts3(Q, k0, '-' + tag(pw.rev), ctl[pw.rev], 'rev');
      P.forEach((x, i) => (s += ln([[x, k0 + 2], [x, outY]], 'p' + (i + 1) + ' g-main g-rev')));
      const swap = [2, 1, 0];
      Q.forEach((x, i) => { const j = swap[i]; const yy = k0 + 2.7 + j * 0.5; s += ln([[x, k0 + 2], [x, yy], [P[j], yy]], 'p' + (i + 1) + ' g-rev') + dot(P[j], yy); });
      s += txt(Q[2] + 0.5, k0 + 3.6, 'L1↔L3', 'sub');
    } else if (pw.type === 'stardelta') {
      s += contacts3(Q, k0, '-' + tag(pw.delta), ctl[pw.delta], 'delta');
      P.forEach((x, i) => (s += ln([[x, k0 + 2], [x, outY]], 'p' + (i + 1) + ' g-main')));
    } else if (pw.type === 'twospeed' || pw.type === 'dahlander') {
      return twospeedTail(c, pf, s, tag, ctl);
    } else if (pw.type === 'autotrafo') {
      // T (Q sütunları): trafo girişi; trafo uçları R'nin çıkış hatlarına bağlanır; S: trafonun yıldız noktası
      s += contacts3(Q, k0, '-' + tag(pw.delta), ctl[pw.delta], 'delta');
      const tx0 = Q[0] - 1.2, tx1 = Q[2] + 1.2, ty0 = k0 + 3.4, ty1 = ty0 + 3.4;
      Q.forEach((x, i) => (s += ln([[x, k0 + 2], [x, ty0]], 'p' + (i + 1) + ' g-delta')));
      s += `<rect class="s" x="${px(tx0)}" y="${px(ty0)}" width="${px(tx1 - tx0)}" height="${px(ty1 - ty0)}"/>`;
      Q.forEach(x => { for (let k = 0; k < 3; k++) s += `<path class="s" d="M${px(x - 0.55)} ${px(ty0 + 0.35 + k * 0.95)}a${px(0.55)} ${px(0.45)} 0 0 1 ${px(1.1)} 0"/>`; });
      s += txt(tx1 + 0.3, ty0 + 1.0, '-T1', 'tag') + txt(tx1 + 0.3, ty0 + 1.9, 'Oto trafo %65', 'sub');
      [2, 1, 0].forEach((i, n) => { const yy = ty0 + 0.9 + n * 0.75; s += ln([[tx0, yy], [P[i], yy]], 'p' + (i + 1) + ' g-delta') + dot(P[i], yy); });
      Q.forEach((x, i) => (s += ln([[x, ty1], [x, L.sk]], 'p' + (i + 1) + ' g-star')));
      s += contacts3(Q, L.sk, '-' + tag(pw.star), ctl[pw.star], 'star');
      Q.forEach((x, i) => (s += ln([[x, L.sk + 2], [x, L.sk + 2.8]], 'g-star')));
      s += ln([[Q[0], L.sk + 2.8], [Q[2], L.sk + 2.8]], 'g-star') + dot(Q[1], L.sk + 2.8) + txt(Q[2] + 0.5, L.sk + 3.0, 'yıldız noktası', 'sub');
      P.forEach((x, i) => (s += ln([[x, k0 + 2], [x, outY]], 'p' + (i + 1) + ' g-main g-delta')));
    } else {
      P.forEach((x, i) => (s += ln([[x, k0 + 2], [x, outY]], 'p' + (i + 1) + ' g-main')));
    }
    if (!L.mp) s += thermal3(P, L.th, '-' + (pw.thermal || 'F2'), thr);
    const cx = P[1], cy = L.mc;
    const top = pw.type === 'stardelta' ? ['U1', 'V1', 'W1'] : ['U', 'V', 'W'];
    P.forEach((x, i) => { s += ln([[x, L.mp ? L.x2 : L.th + 2], [x, L.x2], [x, onCircle(cx, cy, x, true)]], 'p' + (i + 1) + ' g-mot') + klemens(x, L.x2, top[i]); });
    s += motor(cx, cy, '-M1');
    s += txt(P[0] - 0.7, L.x2 + 0.15, '-X2', 'tag', 'end');
    const pe = [[L.pe, RAIL.PE], [L.pe, L.x2], [L.pe, cy], [cx + 1.6, cy]];
    s += dot(L.pe, RAIL.PE) + ln(pe, 'pe-under') + ln(pe, 'r-PE') + klemens(L.pe, L.x2, 'PE');
    if (pw.type === 'stardelta') {
      const bot = ['W2', 'U2', 'V2'];
      P.forEach((x, i) => {
        const yb = L.x2b + 0.6 + i * 0.5;
        s += ln([[x, onCircle(cx, cy, x, false)], [x, L.x2b], [x, L.star]], 'p' + (i + 1) + ' g-mot2') + klemens(x, L.x2b, bot[i]);
        s += dot(x, yb) + ln([[x, yb], [Q[i], yb], [Q[i], k0 + 2]], 'p' + (i + 1) + ' g-delta');
      });
      s += contacts3(P, L.star, '-' + tag(pw.star), ctl[pw.star], 'star');
      s += ln([[P[0], L.star + 2], [P[0], L.star + 2.6], [P[2], L.star + 2.6], [P[2], L.star + 2]], 'g-star') + ln([[P[1], L.star + 2], [P[1], L.star + 2.6]], 'g-star') + dot(P[1], L.star + 2.6);
      s += txt(P[2] + 0.5, L.star + 2.75, 'yıldız noktası', 'sub');
    }
    return { svg: s, frame: pf.own ? pf.fr : null, dx: pf.dx };
  }
  PL.powerDrawing = drawing;

  /* ---------- güç devresinin canlı gösterimi (ayrı paftada ya da tek sayfada tahtanın içinde) ---------- */
  class PowerPage {
    constructor(host) { this.host = host; this.angle = 0; }
    mount(sim) {
      this.sim = sim; const c = sim.c;
      if (!c.power || !c.power.type || PL.Norm.pages(c).single) { if (this.host) this.host.innerHTML = ''; this.svg = null; return; }
      const d = drawing(c); const [x0, y0, x1, y1] = d.frame.box; const g = G();
      this.host.innerHTML = `<svg class="board pwpage" style="padding-top:46px" viewBox="${(x0 - 0.6) * g} ${(y0 - 0.6) * g} ${(x1 - x0 + 1.2) * g} ${(y1 - y0 + 1.2) * g}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Güç devresi paftası">${d.frame.svg}${d.svg}</svg>`;
      this.bindEls(this.host.firstChild);
    }
    /* tek sayfa düzeni: tahtanın içindeki gruba bağlan */
    attach(el, sim) { this.sim = sim; this.bindEls(el); }
    bindEls(el) {
      this.svg = el;
      this.sets = {}; el.querySelectorAll('.cset').forEach(e => (this.sets[e.dataset.k] = e));
      this.rotor = el.querySelector('.rotor'); this.mot = el.querySelector('.motor');
      this.mpEl = el.querySelector('.mpset');
      this.th = el.querySelector('.thset'); this.th2 = el.querySelector('.thset2'); this.fu = el.querySelector('.fset');
      this.sig = '';
    }
    update(dt, colored) {
      if (!this.svg) return;
      const s = this.sim, pw = s.c.power, m = s.motor;
      const on = k => !!(pw[k] && s.coil[pw[k]]);
      const st = { main: on('main'), rev: on('rev'), star: on('star'), delta: on('delta') };
      const run = Math.abs(m.I) > 0.1;
      const tripped = !!(pw.thermal && s.trip[pw.thermal]);
      const sig = JSON.stringify([st, run, tripped, pw.thermal2 && s.trip[pw.thermal2], m.blown, m.off, !!s.rcdTrip, colored]);
      if (sig !== this.sig) {
        this.sig = sig;
        for (const [k, g] of Object.entries(this.sets)) g.classList.toggle('on', st[k]);
        const cl = this.svg.classList;
        cl.toggle('colored', !!colored); cl.toggle('running', run);
        ['main', 'rev', 'star', 'delta'].forEach(k => cl.toggle('a-' + k, run && st[k]));
        if (this.mpEl) { this.mpEl.classList.toggle('on', !tripped && !m.blown && !m.off); this.mpEl.classList.toggle('tripped', tripped || m.blown); }
        if (this.th) this.th.classList.toggle('tripped', tripped);
        if (this.th2) this.th2.classList.toggle('tripped', !!(pw.thermal2 && s.trip[pw.thermal2]));
        const rc = this.svg.querySelector('.rcdset'); if (rc) rc.classList.toggle('tripped', !!s.rcdTrip);
        if (this.fu) { this.fu.classList.toggle('blown', m.blown); this.fu.classList.toggle('fuseoff', !!m.off && !m.blown); }
      }
      this.angle = (this.angle + m.speed * dt * 900) % 360;
      this.rotor.setAttribute('transform', `rotate(${this.angle.toFixed(1)})`);
      this.mot.classList.toggle('run', Math.abs(m.speed) > 0.02);
    }
  }

  /* ---------- sağ paneldeki motor göstergeleri ---------- */
  class PowerPanel {
    constructor(host) { this.host = host; }
    mount(sim) {
      this.sim = sim; const pw = sim.c.power;
      this.host.innerHTML = '';
      if (!pw || !pw.type) {
        this.host.append(h('p', { class: 'muted' }, 'Bu devrede güç devresi tanımlı değil. Düzenle modunda, hiçbir şey seçili değilken “Güç devresi” ayarından ekleyebilirsiniz.'));
        this.ok = false; return;
      }
      this.ok = true;
      const mp = PL.Norm.isMpcb(sim.c); const tag = PL.Norm.tagFn(sim.c); this.mp = mp;
      this.mode = h('span', { class: 'chip' });
      this.rpm = h('b'); this.amp = h('b'); this.rpmBar = h('i'); this.ampBar = h('i'); this.heatBar = h('i');
      this.olBtn = h('button', { class: 'btn small', onclick: () => { sim.motor.overload = !sim.motor.overload; this.olBtn.classList.toggle('active', sim.motor.overload); } }, 'Aşırı yük uygula');
      const reset = h('button', { class: 'btn small', onclick: () => {
        if (mp && sim.motor.blown) { sim.motor.reset(); sim.trip[pw.thermal] = false; sim.motor.heat = 0; sim.solve(); return; }
        if (!pw.thermal || !sim.trip[pw.thermal]) { UI.toast(mp ? 'Motor koruma şalteri açmamış.' : 'Termik atmamış.'); return; }
        if (sim.motor.heat > 5) { UI.toast('Bimetal henüz soğumadı, biraz bekleyin.'); return; }
        sim.trip[pw.thermal] = false; sim.motor.heat = 0; sim.solve();
      } }, mp ? 'Motor koruma şalterini (-' + tag(pw.thermal) + ') kur' : 'Termiği resetle');
      const rcdBtns = pw.rcd ? [
        h('button', { class: 'btn small', onclick: e => { sim.setLeak(!sim.leak); e.currentTarget.classList.toggle('active', sim.leak); } }, 'Kaçak akım oluştur / gider'),
        h('button', { class: 'btn small', onclick: () => sim.rcdTest() }, 'RCD test (T)'),
        h('button', { class: 'btn small', onclick: () => sim.rcdReset() }, 'RCD’yi kur')] : [];
      const fuse = mp ? null : h('button', { class: 'btn small', onclick: () => { const on = sim.motor.blown || sim.motor.off; sim.setMain(on); } }, 'Güç sigortası -F1: indir / kaldır');
      this.host.append(
        h('div', { class: 'pw-head' }, h('span', null, '-M1 motor'), this.mode),
        h('p', { class: 'small muted' }, PL.Norm.pages(sim.c).single ? 'Güç devresi paftanın sol tarafındadır.' : 'Güç devresi şeması tahtanın üstündeki “Güç devresi” paftasındadır.'),
        h('div', { class: 'meters' },
          h('div', { class: 'gauge' }, h('span', null, 'Devir (nominal 1450 d/d)'), this.rpm, h('div', { class: 'bar' }, this.rpmBar)),
          h('div', { class: 'gauge' }, h('span', null, 'Faz akımı (In = 10 A)'), this.amp, h('div', { class: 'bar amp' }, this.ampBar, h('u', { style: 'left:' + (10 / 70 * 100) + '%' }))),
          h('div', { class: 'gauge' }, h('span', null, mp ? 'Bimetal ısınması' : 'Termik ısınması'), h('div', { class: 'bar heat' }, this.heatBar))),
        this.msg = h('p', { class: 'pw-msg', role: 'status' }),
        h('div', { class: 'row wrap' }, this.olBtn, reset, fuse, ...rcdBtns));
    }
    update() {
      if (!this.ok) return;
      const s = this.sim, pw = s.c.power, m = s.motor; const mp = this.mp;
      const tripped = pw.thermal && s.trip[pw.thermal];
      const label = tripped || (mp && m.blown) ? (mp ? 'Şalter açtı' : 'Termik attı') : m.blown ? 'Sigorta attı' : m.off ? 'Güç beslemesi 0/OFF' : m.mode + (m.speed < -0.05 ? ' · ters yön' : '');
      if (this.mode.textContent !== label) { this.mode.textContent = label; this.mode.className = 'chip ' + (tripped || m.blown ? 'bad' : Math.abs(m.speed) > 0.05 ? 'ok' : ''); }
      this.rpm.textContent = Math.round(m.speed * 1480) + ' d/d';
      this.rpmBar.style.width = Math.abs(m.speed) * 100 + '%';
      this.amp.textContent = m.I.toFixed(1).replace('.', ',') + ' A';
      this.ampBar.style.width = Math.min(100, m.I / 70 * 100) + '%';
      this.ampBar.classList.toggle('hi', m.I > 15);
      this.heatBar.style.width = Math.min(100, m.heat / 12 * 100) + '%';
      const leakMsg = s.leak && !pw.rcd ? 'Kaçak akım var ve koruma yok: motor gövdesinde tehlikeli gerilim olabilir!' : s.rcdTrip ? 'RCD attı. Kaçağı giderin, sonra RCD’yi kurun.' : '';
      const msg = leakMsg ? leakMsg : m.blown ? (mp ? m.msg.replace('Güç sigortaları attı.', 'Motor koruma şalteri manyetik açtırmayla açtı.') : m.msg)
        : tripped ? (mp ? 'Motor koruma şalteri aşırı akımdan açtı. Bimetal soğuyunca şalteri tekrar kurun.' : 'Termik röle attı. Soğuyunca “Termiği resetle” ile kurun.')
          : m.overload ? 'Motor aşırı yükte: akım anma değerinin üstünde, koruma ısınıyor.' : '';
      if (this.msg.textContent !== msg) this.msg.textContent = msg;
    }
  }
  PL.PowerPanel = PowerPanel; PL.PowerPage = PowerPage;
})(window);
