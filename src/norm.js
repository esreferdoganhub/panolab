/* PanoLab — norm ayarları ve proje gösterimi
   TS EN 60617 (IEC 60617) semboller · TS EN 81346-2 harf kodları · TS EN 61082 / ISO 5457 pafta düzeni
   EN 50005 / 50011 / 50012 bağlantı ucu numaraları */
(function (root) {
  'use strict';
  const PL = root.PL;
  const COLW = 5;           // bir akım yolu sütununun genişliği (ızgara birimi)
  const ROWH = 4;           // pafta satırı (A, B, C…) yüksekliği
  const STRIP = 0.8;        // kenar şeritleri
  const DEF = { norm: 'iec', org: '', author: '', view: 'proje', protect: 'fuse', layout: 'split', wireNo: true };

  function settings() {
    const s = root.UI ? root.UI.store.get('settings', {}) : {};
    return Object.assign({}, DEF, s);
  }
  function saveSettings(s) { root.UI.store.set('settings', Object.assign({}, settings(), s)); }

  const num = n => +((String(n).match(/\d+$/) || [0])[0]);
  const hasPower = c => !!(c && c.power && c.power.type);
  const isMpcb = c => hasPower(c) && settings().protect === 'mpcb' && !!c.power.thermal && !/^(twospeed|autotrafo|dahlander)$/.test(c.power.type);
  const single = c => hasPower(c) && settings().layout === 'single';

  /* İç adlar (K1, KT1, H1, F2) → seçilen düzene göre gösterilen adlar */
  function designations(c) {
    const S = settings(); const map = {};
    if (!c) return map;
    const pw = c.power || {};
    const mp = isMpcb(c);
    const powerNames = new Set([pw.main, pw.rev, pw.star, pw.delta].filter(Boolean));
    const coils = [...new Set(c.parts.filter(p => p.t === 'coil' || p.t === 'relay').map(p => p.name))];
    const timers = [...new Set(c.parts.filter(p => p.t === 'timer').map(p => p.name))];
    const lamps = [...new Set(c.parts.filter(p => p.t === 'lamp').map(p => p.name))];
    const usedK = new Set();
    for (const n of coils) {
      if (S.norm === 'iec' && powerNames.has(n) && /^K\d+$/.test(n)) map[n] = 'Q' + (num(n) + (mp ? 1 : 0));
      else if (/^K\d+$/.test(n)) usedK.add(num(n));
    }
    for (const n of timers) if (/^K\d+$/.test(n)) usedK.add(num(n));
    let k = Math.max(0, ...usedK);
    for (const n of timers) if (!/^K\d+$/.test(n)) map[n] = 'K' + (++k);
    if (S.norm === 'iec') for (const n of lamps) if (/^H\d+$/.test(n)) map[n] = 'P' + num(n);
    // konum anahtarları: 81346-2'de -B (algılayıcı), atölye düzeninde butonlardan sonra gelen -S
    if (S.norm !== 'iec') {
      const ls = [...new Set(c.parts.filter(p => p.t === 'ls' || p.t === 'lsnc').map(p => p.name))].filter(n => /^B\d+$/.test(n)).sort((a, b) => num(a) - num(b));
      let s = Math.max(0, ...c.parts.filter(p => /^btn|^sw$/.test(p.t) && /^S\d+$/.test(p.name)).map(p => num(p.name)));
      for (const n of ls) map[n] = 'S' + (++s);
    }
    if (mp) map[pw.thermal] = 'Q1';
    return map;
  }
  function tagFn(c) { const m = designations(c); return n => (n && m[n]) || n; }
  /* Metinlerdeki cihaz adlarını gösterim adına çevirir (anlatım, görev, quiz metinleri) */
  function tr(c, text) {
    if (!text || !c) return text || '';
    const m = designations(c); const keys = Object.keys(m).sort((a, b) => b.length - a.length);
    let out = String(text);
    if (keys.length) out = out.replace(new RegExp('(^|[^A-Za-z0-9ÇĞİÖŞÜçğıöşü])(' + keys.join('|') + ')(?![0-9])', 'g'), (_, pre, n) => pre + m[n]);
    if (isMpcb(c)) out = out.replace(/[Tt]ermik röle(si)?/g, (w) => (w[0] === 'T' ? 'M' : 'm') + 'otor koruma şalteri').replace(/[Tt]ermi(k|ği)/g, w => (w[0] === 'T' ? 'M' : 'm') + 'otor koruma');
    return out;
  }

  /* EN 50005/50011/50012 uç numaraları. Sıra numarası cihaz başına, çizimdeki konuma göre verilir. */
  function numbering(c) {
    const out = {}; const seq = {};
    const common = new Map();
    const nets = new Map();
    wireNumbers(c, true).forEach((g, i) => g.pts.forEach(pt => nets.set(pt, i)));
    const changeover = (p, no) => {
      const pt = PL.key(...PL.terminals(p)[0]);
      const net = nets.has(pt) ? nets.get(pt) : pt;
      const contacts = common.get(p.ref) || [];
      common.set(p.ref, contacts);
      let i = contacts.findIndex(c => c.net === net && !c[no]);
      if (i < 0) { i = contacts.length; contacts.push({ net }); }
      contacts[i][no] = true;
      return [(i + 1) + '5', (i + 1) + (no === 'no' ? '8' : '6')];
    };
    const mp = isMpcb(c); const th = c.power && c.power.thermal;
    const fkrOf = ref => c.parts.some(q => q.t === 'coil' && q.name === ref && q.fkr);
    const sorted = [...c.parts].sort((a, b) => a.x - b.x || a.y - b.y);
    for (const p of sorted) {
      let n = null; const k = d => (seq[d] = (seq[d] || 0) + 1);
      switch (p.t) {
        case 'no': { if (fkrOf(p.ref)) { n = changeover(p, 'no'); break; } const s = k(p.ref); n = [s + '3', s + '4']; break; }
        case 'nc': { if (fkrOf(p.ref)) { n = changeover(p, 'nc'); break; } const s = k(p.ref); n = [s + '1', s + '2']; break; }
        // zaman rölesi değiştirici kontakları: n. NC ve n. NO aynı ortak uca sahiptir (15-16 / 15-18)
        case 'tno': { n = changeover(p, 'no'); break; }
        case 'tnc': { n = changeover(p, 'nc'); break; }
        // motor koruma şalterinin yardımcı kontak bloğu: 13-14 NO, 21-22 NC
        case 'th': n = mp && p.ref === th ? ['13', '14'] : ['95', '96']; break;
        case 'thno': n = mp && p.ref === th ? ['21', '22'] : ['97', '98']; break;
        case 'btnNO': case 'sw': case 'sel1': case 'sel2': { const s = k('S:' + p.name); n = [s + '3', s + '4']; break; }
        case 'btnNC': case 'lsnc': case 'estop': { const s = k('S:' + p.name); n = [s + '1', s + '2']; break; }
        case 'ls': { const s = k('S:' + p.name); n = [s + '3', s + '4']; break; }
        case 'coil': case 'relay': case 'solenoid': case 'timer': n = ['A1', 'A2']; break;
        case 'lamp': case 'horn': n = ['X1', 'X2']; break;
        case 'sw2': n = ['L', '1', '2']; break;
        case 'sw4': n = ['1', '2', '3', '4']; break;
        case 'socket': n = ['L', 'N']; break;
        case 'fuse': n = ['1', '2']; break;
      }
      if (n) out[p.id] = n;
    }
    return out;
  }

  function pages(c) {
    if (!hasPower(c)) return { control: 1, total: 1 };
    return single(c) ? { power: 1, control: 1, total: 1, single: true } : { power: 1, control: 2, total: 2 };
  }

  function grid(x, y, width, height, id, step = 12) {
    const major = step * 5;
    return `<defs><pattern id="${id}-minor" width="${step}" height="${step}" patternUnits="userSpaceOnUse"><path class="sheet-grid-minor" d="M${step} 0H0V${step}"/></pattern>`
      + `<pattern id="${id}" width="${major}" height="${major}" patternUnits="userSpaceOnUse"><rect width="${major}" height="${major}" fill="url(#${id}-minor)"/><path class="sheet-grid-major" d="M${major} 0H0V${major}"/></pattern></defs>`
      + `<rect class="sheet-grid" x="${x}" y="${y}" width="${width}" height="${height}" fill="url(#${id})"/>`;
  }

  function diagramSheet(width, height, id, project, title) {
    const margin = 25, bottom = 48, head = 10, columns = width >= 650 ? 8 : width >= 430 ? 5 : 4;
    const stamp = Math.min(width * .68, 420), start = width - stamp, page = width - 52;
    const cols = Array.from({ length: columns }, (_, i) => `<text x="${(i + .5) * width / columns}" y="-14" text-anchor="middle">${i + 1}</text>`
      + (i ? `<path d="M${i * width / columns} -${margin}V-${head}"/>` : '')).join('');
    const rows = Array.from({ length: 6 }, (_, i) => {
      const y = (i + .5) * height / 6;
      const split = i * height / 6;
      return `<text x="-17" y="${y}" text-anchor="middle">${'ABCDEF'[i]}</text><text x="${width + 17}" y="${y}" text-anchor="middle">${'ABCDEF'[i]}</text>`
        + (i ? `<path d="M-${margin} ${split}H-${head}M${width + head} ${split}H${width + margin}"/>` : '');
    }).join('');
    const bg = `<g class="tech-sheet" aria-hidden="true"><rect class="sheet-base" x="-${margin}" y="-${margin}" width="${width + margin * 2}" height="${height + margin + bottom}"/>`
      + grid(0, 0, width, height, id + '-grid')
      + `<path d="M-${head} -${head}H${width + head}V${height + 8}H-${head}Z" class="sheet-frame"/>${cols}${rows}`
      + `<path class="sheet-frame" d="M${start} ${height + 8}V${height + 36}H${width + head}V${height + 8}M${page} ${height + 8}V${height + 36}"/>`
      + `<text class="sheet-caption" x="${start + 7}" y="${height + 19}">${esc(title)}</text><text class="sheet-project" x="${start + 7}" y="${height + 31}">${esc(clip(project, Math.floor((page - start - 12) / 6)))}</text>`
      + `<text class="sheet-caption" x="${page + 7}" y="${height + 19}">Sayfa</text><text class="sheet-project" x="${page + 7}" y="${height + 31}">1 / 1</text></g>`;
    return { bg, viewBox: `${-margin} ${-margin} ${width + 2 * margin} ${height + margin + bottom}` };
  }

  /* Pafta çerçevesi (ISO 5457 bölge sistemi): üstte sütun numaraları, solda satır harfleri, altta antet.
     box = içerik sınırı (birim) */
  function frame(box, info) {
    const G = PL.G; const [x0, y0, x1, y1] = box;
    const fx0 = Math.floor(x0) - 1 - STRIP; const gx0 = fx0 + STRIP;
    const ncol = Math.max(7, Math.ceil((x1 + 1.5 - gx0) / COLW));
    const fx1 = gx0 + ncol * COLW;
    const fy0 = Math.floor(y0) - 2; const gy0 = fy0 + STRIP;
    const nrow = Math.max(info.minRows ?? 3, Math.ceil((y1 + 1 - gy0) / ROWH));
    const tb = 2.6;
    const ty = gy0 + nrow * ROWH; const fy1 = ty + tb;
    const colOf = x => Math.max(1, Math.min(ncol, Math.floor((x - gx0) / COLW) + 1));
    const rowOf = y => String.fromCharCode(65 + Math.max(0, Math.min(nrow - 1, Math.floor((y - gy0) / ROWH))));
    const loc = (x, y) => colOf(x) + rowOf(y);
    let s = `<g class="frame">`;
    s += `<rect class="fr" x="${fx0 * G}" y="${fy0 * G}" width="${(fx1 - fx0) * G}" height="${(fy1 - fy0) * G}"/>`;
    const gridId = 'norm-grid-' + String(info.title).toLowerCase().replace(/[^a-z0-9]+/g, '-');
    s += grid(gx0 * G, gy0 * G, (fx1 - gx0) * G, (ty - gy0) * G, gridId, G);
    s += `<line class="fr" x1="${gx0 * G}" y1="${gy0 * G}" x2="${fx1 * G}" y2="${gy0 * G}"/>`;
    s += `<line class="fr" x1="${gx0 * G}" y1="${fy0 * G}" x2="${gx0 * G}" y2="${ty * G}"/>`;
    for (let i = 0; i < ncol; i++) {
      const xa = (gx0 + i * COLW) * G;
      if (i) s += `<line class="fr" x1="${xa}" y1="${fy0 * G}" x2="${xa}" y2="${gy0 * G}"/>`;
      s += `<text class="colno" x="${xa + COLW * G / 2}" y="${(fy0 + 0.58) * G}" text-anchor="middle">${i + 1}</text>`;
    }
    for (let j = 0; j < nrow; j++) {
      const ya = (gy0 + j * ROWH) * G;
      if (j) s += `<line class="fr" x1="${fx0 * G}" y1="${ya}" x2="${gx0 * G}" y2="${ya}"/>`;
      s += `<text class="colno" x="${(fx0 + STRIP / 2) * G}" y="${ya + ROWH * G / 2 + 4}" text-anchor="middle">${String.fromCharCode(65 + j)}</text>`;
    }
    // antet
    const W = (fx1 - fx0) * G;
    s += `<line class="fr" x1="${fx0 * G}" y1="${ty * G}" x2="${fx1 * G}" y2="${ty * G}"/>`;
    const S = settings();
    const cells = [
      ['Kurum', [S.org || '—'], 0.22], ['Proje', [info.project || '—'], 0.27], ['Pafta', [info.title], 0.16],
      ['Çizen', [S.author || 'PanoLab', new Date().toLocaleDateString('tr-TR')], 0.14],
      ['Norm', S.norm === 'iec' ? ['TS EN 60617', 'TS EN 81346-2'] : ['TS EN 60617', 'atölye düzeni'], 0.13], ['Sayfa', [info.page + ' / ' + info.total], 0.08]];
    let cx = fx0 * G;
    cells.forEach(([k, v, w], i) => {
      const cw = W * w;
      if (i) s += `<line class="fr" x1="${cx}" y1="${ty * G}" x2="${cx}" y2="${fy1 * G}"/>`;
      s += `<text class="tbk" x="${cx + 6}" y="${(ty + 0.62) * G}">${esc(k)}</text>`;
      v.forEach((line, j) => { s += `<text class="tbv${v.length > 1 ? ' sm' : ''}" x="${cx + 6}" y="${(ty + (v.length > 1 ? 1.4 + j * 0.75 : 1.75)) * G}">${esc(clip(line, Math.floor((cw - 8) / (v.length > 1 ? 6 : 7))))}</text>`; });
      cx += cw;
    });
    s += `</g>`;
    return { svg: s, colOf, rowOf, loc, box: [fx0, fy0, fx1, fy1], ncol, nrow };
  }
  const clip = (s, n) => (String(s).length > n ? String(s).slice(0, Math.max(1, n - 1)) + '…' : String(s));
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch])); }

  /* Saha elemanları (buton, anahtar) klemens üzerinden bağlanır. Klemens, elemana bağlı telin
     üzerine konur; tel iki saha elemanı arasındaysa (saha içi köprü) klemens konmaz. */
  function terminals(c) {
    const field = new Set(['btnNO', 'btnNC', 'sw', 'ls', 'lsnc', 'estop', 'sel1', 'sel2', 'sw2', 'sw4', 'socket', 'solenoid']);
    const fieldPoints = new Set(), panelPoints = new Set();
    c.parts.forEach(p => {
      const points = field.has(p.t) ? fieldPoints : panelPoints;
      PL.terminals(p).forEach(pt => points.add(PL.key(...pt)));
    });
    const byId = new Map(c.wires.map(w => [w.id, w]));
    const out = [];
    for (const group of wireNumbers(c, true)) {
      if (![...group.pts].some(k => fieldPoints.has(k)) || ![...group.pts].some(k => panelPoints.has(k))) continue;
      const wires = group.wires.map(id => byId.get(id));
      const boundary = wires.find(w => {
        const a = PL.key(w.x1, w.y1), b = PL.key(w.x2, w.y2);
        return (fieldPoints.has(a) && !fieldPoints.has(b)) || (!fieldPoints.has(a) && fieldPoints.has(b));
      }) || group.w;
      out.push({ x: (boundary.x1 + boundary.x2) / 2, y: (boundary.y1 + boundary.y2) / 2,
        vertical: boundary.x1 === boundary.x2, wid: boundary.id });
    }
    out.sort((a, b) => a.x - b.x || a.y - b.y);
    out.forEach((t, i) => (t.n = i + 1));
    return out;
  }

  /* Tel (potansiyel) numaraları: tellerle birbirine bağlı her nokta grubu tek numara alır.
     L ve N baralarına bağlı gruplar numara almaz; onların adı L1 / N'dir. */
  function wireNumbers(c, includeSupply) {
    const idx = new Map(); const id = k => { if (!idx.has(k)) idx.set(k, idx.size); return idx.get(k); };
    const ws = c.wires.map(w => ({ w, a: id(w.x1 + ',' + w.y1), b: id(w.x2 + ',' + w.y2) }));
    const uf = new PL.UF(idx.size + 1);
    ws.forEach(e => uf.union(e.a, e.b));
    const supply = new Set();
    c.parts.forEach(p => { if (p.t === 'L' || p.t === 'N') { const k = p.x + ',' + p.y; if (idx.has(k)) supply.add(uf.find(idx.get(k))); } });
    const groups = new Map();
    ws.forEach(e => { const r = uf.find(e.a); if (!includeSupply && supply.has(r)) return; if (!groups.has(r)) groups.set(r, []); groups.get(r).push(e.w); });
    const list = [...groups.values()].map(g => {
      const mx = Math.min(...g.map(w => Math.min(w.x1, w.x2))), my = Math.min(...g.map(w => Math.min(w.y1, w.y2)));
      const vert = g.filter(w => w.x1 === w.x2).sort((a, b) => Math.abs(b.y2 - b.y1) - Math.abs(a.y2 - a.y1));
      const hor = g.filter(w => w.y1 === w.y2).sort((a, b) => Math.abs(b.x2 - b.x1) - Math.abs(a.x2 - a.x1));
      const best = vert[0] || hor[0] || g[0];
      const pts = new Set(); g.forEach(w => { pts.add(w.x1 + ',' + w.y1); pts.add(w.x2 + ',' + w.y2); });
      return { mx, my, w: best, vertical: !!vert[0], wires: g.map(w => w.id), pts };
    }).sort((a, b) => a.mx - b.mx || a.my - b.my);
    list.forEach((g, i) => (g.n = i + 1));
    return list;
  }

  function contentBox(c) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    const add = (x, y) => { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); };
    c.parts.forEach(p => PL.terminals(p).forEach(([x, y]) => add(x, y)));
    c.wires.forEach(w => { add(w.x1, w.y1); add(w.x2, w.y2); });
    return isFinite(x0) ? [x0, y0, x1, y1] : [0, 0, 20, 14];
  }
  /* kumanda paftasının çerçevesi; tek sayfa düzeninde güç devresi kumandanın soluna yerleşir */
  function controlFrame(c) {
    const nums = numbering(c); const pg = pages(c);
    const [cx0, cy0, cx1, cy1] = contentBox(c);
    const coils = c.parts.filter(q => ['coil', 'relay', 'timer'].includes(q.t));
    let box = [cx0 - 3.4, cy0 - 0.6, cx1 + 1.6, cy1 + 0.4];
    let dx = 0;
    if (pg.single && PL.powerGeom) {
      const pb = PL.powerGeom(c).box;
      dx = Math.floor(box[0] - 1 - pb[2]);
      box = [pb[0] + dx, Math.min(box[1], pb[1]), box[2], Math.max(box[3], pb[3])];
    }
    const fr = frame(box, { project: c.name, title: pg.single ? 'Güç ve kumanda' : 'Kumanda devresi', page: pg.control, total: pg.total, minRows: pg.single ? 3 : 2 });
    return { fr, nums, coils, pg, dx };
  }
  /* kumanda paftasındaki cihazların yerleri: /sayfa.sütun+satır */
  function controlRefs(c) {
    const { fr, coils, pg } = controlFrame(c); const r = {};
    coils.forEach(q => { if (!r[q.name]) r[q.name] = '/' + pg.control + '.' + fr.loc(q.x, q.y + 1); });
    c.parts.filter(q => q.t === 'th' || q.t === 'thno').forEach(q => { const k = q.ref + ':' + q.t; if (!r[k]) r[k] = '/' + pg.control + '.' + fr.loc(q.x, q.y + 1); });
    return r;
  }

  PL.Norm = { contentBox, controlFrame, controlRefs, settings, saveSettings, designations, tagFn, tr, numbering, pages, frame, diagramSheet, terminals, wireNumbers, isMpcb, single, COLW };
})(window);
