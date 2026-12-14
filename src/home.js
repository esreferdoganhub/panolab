/* PanoLab — Ana sayfa (dashboard): kart ızgarası, canlı önizleme resimleri, kaldığım yerden devam */
(function (root) {
  'use strict';
  const PL = root.PL; const { h, store, toast } = root.UI;
  const G = 20;

  /* Devreden küçük bir önizleme çizer: elemanlar ve teller, çerçevesiz, etiketsiz */
  function thumb(c) {
    if (!c || !c.parts) return '';
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    const add = (x, y) => { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); };
    c.wires.forEach(w => { add(w.x1, w.y1); add(w.x2, w.y2); });
    c.parts.forEach(p => PL.terminals(p).forEach(([x, y]) => add(x, y)));
    if (!isFinite(x0)) return '';
    const pad = 1.2;
    const vb = [(x0 - pad - 1) * G, (y0 - pad) * G, (x1 - x0 + 2 * pad + 1) * G, (y1 - y0 + 2 * pad) * G];
    const wires = c.wires.map(w => `<line class="tw" x1="${w.x1 * G}" y1="${w.y1 * G}" x2="${w.x2 * G}" y2="${w.y2 * G}"/>`).join('');
    const parts = c.parts.map(p => {
      const f = PL.SYM[p.t]; if (!f) return '';
      const q = Object.assign({}, p); if (p.t === 'tno' || p.t === 'tnc') { const t = c.parts.find(z => z.t === 'timer' && z.name === p.ref); q._mode = t && t.mode; }
      return `<g transform="translate(${p.x * G},${p.y * G})${p.r ? ' rotate(-90)' : ''}">${f(q)}</g>`;
    }).join('');
    return `<svg class="board thumb" viewBox="${vb.map(v => v.toFixed(0)).join(' ')}" preserveAspectRatio="xMidYMid meet" aria-hidden="true">${wires}${parts}</svg>`;
  }

  /* Çerçeveli “ekran”: devrenin şema paftası (gerçek Board). Görünür olunca çizilir; üstüne gelince hızlı çalışma animasyonu oynar. */
  let io = null;
  const SPEED = 4;      // animasyonda simülasyon hızı (4x)
  function script(c) {
    const acts = (c.steps || []).map(s => s.act).filter(Boolean);
    if (acts.length) return acts;
    const b = c.parts.find(p => p.t === 'btnNO' || p.t === 'sw');
    if (!b) return [];
    return b.t === 'sw' ? [{ type: 'toggle', target: b.name }, { type: 'wait', sec: 6 }] : [{ type: 'press', target: b.name }, { type: 'release', target: b.name }, { type: 'wait', sec: 8 }];
  }
  function apply(sim, a) {
    if (!a) return;
    const t = a.target;
    if (a.type === 'press' || a.type === 'release') { const on = a.type === 'press'; a.limit ? sim.setLimit(t, on) : sim.press(t, on); }
    else if (a.type === 'toggle') sim.toggle(t);
    else if (a.type === 'sel') sim.cycleSel(t, a.pos);
    else if (a.type === 'phase') { sim.srcOff[t] = !a.on; sim.solve(); }
    else if (a.type === 'leak') sim.setLeak(a.on);
    else if (a.type === 'rcdtest') sim.rcdTest();
    else if (a.type === 'rcdreset') sim.rcdReset();
    else if (a.type === 'trip') { sim.trip[t] = true; sim.solve(); }
    else if (a.type === 'reset') { sim.trip[t] = false; sim.motor.heat = 0; sim.solve(); }
    else if (a.type === 'tapon' || a.type === 'tapoff') sim.setTap && sim.setTap(a.type === 'tapon');
    else if (a.type === 'fuseon' || a.type === 'fuseoff') {
      const f = sim.c.parts.find(p => p.t === 'fuse' && p.name === t);
      if (f) sim.setFuse(f.id, a.type === 'fuseon'); else if (sim.setMain) sim.setMain(a.type === 'fuseon');
    }
  }
  function frame(c, badges, label) {
    const screen = h('div', { class: 'dscreen schema' });
    const handle = { c, screen, board: null, sim: null };
    const fill = () => {
      try {
        const cc = JSON.parse(JSON.stringify(c));
        const sim = new PL.Sim(cc);
        const board = new PL.Board(screen, { mode: 'run', topPad: 0 });
        board.showPotential = false; board.setCircuit(cc, sim);
        handle.board = board; handle.sim = sim; handle.c = cc;
        if (cc.scene && PL.Scene) {            // kapı / depo sahnesi, laboratuvardakiyle aynı çizim ve davranış
          const sc = h('div'); screen.append(sc);
          handle.scene = new PL.Scene(sc, null, { compact: true }); handle.scene.mount(sim); handle.scene.update(0);
        }
      } catch (e) { screen.innerHTML = thumb(c); }
      screen.classList.add('ready');
    };
    if (!('IntersectionObserver' in window)) setTimeout(fill, 0);
    else {
      if (!io) io = new IntersectionObserver(es => es.forEach(en => { if (en.isIntersecting) { io.unobserve(en.target); en.target._fill && en.target._fill(); } }), { rootMargin: '200px' });
      screen._fill = fill; io.observe(screen);
    }
    const b = (badges || []).filter(Boolean);
    const el = h('div', { class: 'dframe' },
      h('div', { class: 'dbar' }, h('i'), h('i'), h('i'), h('span', null, label || 'Kumanda şeması')),
      screen, b.length ? h('div', { class: 'dbadges' }, b) : null,
      h('div', { class: 'dplay', 'aria-hidden': 'true' }, '▶ Çalışmasını izle'));
    el._handle = handle; handle.frameEl = el;
    return el;
  }
  /* kartın üstüne gelince / odaklanınca animasyonu başlat-durdur */
  function hoverable(btn, fr, onclick) {
    // dokunmatik: ilk dokunuş animasyonu oynatır, ikinci dokunuş devreyi açar
    let pt = 'mouse';
    btn.addEventListener('pointerdown', e => { pt = e.pointerType || 'mouse'; });
    btn.addEventListener('click', e => {
      if (pt === 'touch' && !btn.classList.contains('armed')) { e.preventDefault(); Home.arm(btn, fr); return; }
      onclick();
    });
    const on = () => { if (!Home.armed || Home.armed.btn === btn) Home.playDemo(fr._handle); };
    const off = () => { if (Home.armed && Home.armed.btn === btn) return; Home.stopDemo(fr._handle); };   // dokunmatikte kart “hazır” ise kesme
    btn.addEventListener('mouseenter', on); btn.addEventListener('mouseleave', off);
    btn.addEventListener('focus', on); btn.addEventListener('blur', off);
    return btn;
  }

  const Home = {
    q: '', f: 'hepsi',
    init(host) {
      this.host = host; this.render();
      document.addEventListener('pointerdown', e => { if (this.armed && !e.target.closest('.dcard.armed')) this.disarm(); });
    },

    /* hero: yıldız-üçgen devresi kendi kendine çalışır (butona basar, motor döner, lambalar yanar) */
    startDemo(host) {
      this.demo = null;
      try {
        const c = PL.getPreset('yildizucgen');
        const sim = new PL.Sim(c); const view = new PL.PanelView(host, {}); view.mount(sim);
        this.demo = { sim, view, t: 0, host };
        if (!this.raf) this.raf = requestAnimationFrame(now => this.loop(now, now));
      } catch (e) { this.demo = null; }
    },
    /* hero kamerası: genel görünüm → kanallar ve kablolar → klemensler → motor → başa dön */
    camera(d) {
      const v = d.view, f = v.full; if (!f || !v.R) return;
      const W = f[2], H = f[3]; const asp = (d.host.clientWidth || 16) / (d.host.clientHeight || 10);
      const mx = v.R.M.motorCx || W * 0.4; const ov = [W / 2, H / 2, Math.max(W, H * asp)];
      const K = [[0, ov], [3, ov], [6.5, [W * 0.3, H * 0.3, W * 0.42]], [12, [W * 0.3, H * 0.3, W * 0.42]], [15.5, [W * 0.45, H * 0.52, W * 0.5]], [20, [W * 0.45, H * 0.52, W * 0.5]], [23.5, [mx, H * 0.8, W * 0.42]], [27, [mx, H * 0.8, W * 0.42]], [30, ov]];
      let i = 0; while (i < K.length - 2 && d.t > K[i + 1][0]) i++;
      const [t0, a] = K[i], [t1, b] = K[i + 1]; let u = Math.max(0, Math.min(1, (d.t - t0) / (t1 - t0))); u = u * u * (3 - 2 * u);
      const c = a.map((x, k) => x + (b[k] - x) * u); const w = c[2], h = w / asp;
      v.vb = [c[0] - w / 2, c[1] - h / 2, w, h]; v.apply();
    },
    playDemo(handle) {
      if (!handle || !handle.board) return;
      this.stopDemo(this.hov && this.hov.h);
      const sim = handle.sim;
      sim.reset(); sim.build(); handle.board.latched.clear(); handle.board.cache = {};
      if (handle.scene) { handle.scene.sig = ''; handle.scene.update(0); }
      this.hov = { h: handle, acts: script(handle.c), i: 0, wait: 0.7, ended: false };
      handle.screen.classList.add('playing');
      handle.board.update();
    },
    /* dokunmatik: kartı “hazırla” (büyüt + oynat), başka yere dokunulunca bırak */
    arm(btn, fr) {
      this.disarm();
      btn.classList.add('armed'); this.armed = { btn, fr };
      const pl = fr.querySelector('.dplay'); if (pl) pl.textContent = 'Tekrar dokun: aç ▸';
      this.playDemo(fr._handle);
    },
    disarm() {
      const a = this.armed; if (!a) return; this.armed = null;
      a.btn.classList.remove('armed');
      const pl = a.fr.querySelector('.dplay'); if (pl) pl.textContent = '▶ Çalışmasını izle';
      this.stopDemo(a.fr._handle);
    },
    stopDemo(handle) {
      const hv = this.hov; if (!hv || (handle && hv.h !== handle)) return;
      this.hov = null;
      const b = hv.h.board, sim = hv.h.sim;
      hv.h.screen.classList.remove('playing');
      if (b && sim) { sim.reset(); sim.build(); b.latched.clear(); b.cache = {}; b.update(); if (hv.h.scene) { hv.h.scene.sig = ''; hv.h.scene.update(0); } }
    },
    loop(now, last) {
      this.raf = requestAnimationFrame(n => this.loop(n, now));
      if (!this.host || this.host.hidden || document.hidden) return;
      const dt = Math.min(0.1, (now - last) / 1000);
      // kart önizlemesi: hazır devrenin anlatım adımlarını hızlı oynat
      const hv = this.hov;
      if (hv && hv.h.board) {
        hv.wait -= dt;
        if (hv.wait <= 0) {
          if (hv.i < hv.acts.length) { const a = hv.acts[hv.i++]; apply(hv.h.sim, a); hv.wait = a.type === 'wait' ? Math.max(0.5, Math.min(3.2, a.sec / SPEED)) : 1.0; }
          else if (!hv.ended) { hv.ended = true; hv.wait = 1.8; }
          else return this.playDemo(hv.h);          // başa sar
        }
        let rem = dt * SPEED; const sim = hv.h.sim;
        while (rem > 1e-6) { const st = Math.min(0.05, rem); sim.tick(st); rem -= st; }
        sim.takeEvents(); hv.h.board.update();
        if (hv.h.scene) hv.h.scene.update(dt);
      }
      // hero: canlı pano gösterisi
      const d = this.demo;
      if (!d || !d.host.isConnected) return;
      d.t += dt;
      if (d.t > 1.6 && !d.pressed) { d.pressed = 1; d.sim.press('S2', true); }
      if (d.t > 2.0 && d.pressed === 1) { d.pressed = 2; d.sim.press('S2', false); }
      d.sim.tick(dt); d.view.update(dt);
      this.camera(d);
      if (d.t > 30) this.startDemo(d.host);      // başa sar
    },

    last() { return store.get('last', null); },
    openLast() {
      const l = this.last(); if (!l) return root.Lab.newCircuit();
      const pre = PL.PRESETS.find(p => p.id === l.id);
      if (pre) return root.Lab.openPreset(l.id);
      const mine = store.get('circuits', []).find(m => m.id === l.id);
      if (mine) return root.Lab.open(JSON.parse(JSON.stringify(mine.data)), { kind: 'lab' });
      root.Lab.openPreset('muhurleme');
    },

    render() {
      const el = this.host; if (!el) return;
      el.innerHTML = '';
      const stars = store.get('stars', {});
      const got = PL.TASKS.reduce((s, t) => s + (stars[t.id] || 0), 0);
      const solved = PL.TASKS.filter(t => stars[t.id]).length;
      const last = this.last();
      const lastName = last && ((PL.PRESETS.find(p => p.id === last.id) || {}).name || last.name);
      const mine = store.get('circuits', []);

      // karşılama + hızlı başlangıç
      const code = h('input', { id: 'home-code', placeholder: 'PL1-… kodunu yapıştırın', 'aria-label': 'Paylaşım kodu' });
      const openCode = async () => {
        const v = code.value.trim(); if (!v) return;
        try { const obj = await root.UI.decode(v); root.Views.importObj(obj); }
        catch (e) { toast(e.message.includes('PanoLab') ? e.message : 'Kod çözülemedi. Kodun tamamını kopyaladığınızdan emin olun.', 'bad'); }
      };
      code.addEventListener('keydown', e => { if (e.key === 'Enter') openCode(); });
      const demoHost = h('div', { class: 'hero-screen' });
      el.append(h('div', { class: 'home-hero' },
        h('div', { class: 'hero-main' },
          h('div', { class: 'hero-text' },
            h('h2', null, 'Kumanda devresini çiz, çalıştır, panoda gör.'),
            h('p', { class: 'muted' }, 'Hazır bir devreyi açın, kendi devrenizi çizin ya da arıza bulma görevlerinden birini çözün. Her devre şema, pano görünümü ve motorla birlikte çalışır.')),
          h('div', { class: 'hero-actions' },
            h('button', { class: 'btn primary big', onclick: () => root.Lab.newCircuit() }, '+ Yeni devre çiz'),
            last ? h('button', { class: 'btn big', onclick: () => this.openLast() }, h('span', { class: 'sub' }, 'Kaldığım yer'), h('b', null, lastName || 'Son devre')) : null)),
        h('div', { class: 'hero-visual', 'aria-hidden': 'true' },
          h('div', { class: 'dframe hero' }, h('div', { class: 'dbar' }, h('i'), h('i'), h('i'), h('span', null, 'Yıldız-üçgen yol verme · canlı')), demoHost)),
        h('div', { class: 'hero-stats' },
          h('div', null, h('b', null, PL.PRESETS.length), h('span', null, 'hazır devre')),
          h('div', null, h('b', null, solved + ' / ' + PL.TASKS.length), h('span', null, 'görev çözüldü')),
          h('div', null, h('b', null, got), h('span', null, 'yıldız')))));

      this.startDemo(demoHost);

      // modül kısayolları
      const MODS = [['learn', 'Öğren', 'Rehberli görevlerle adım adım uygula', 'Yıldız kazan'], ['vfd', 'Frekans sürücüsü', 'Terminalleri bağla, parametre ayarla', '7 senaryo'], ['ges', 'Güneş enerjisi (GES)', 'Dizi tasarla, eviriciyi izle', 'Ders + lab'], ['plc', 'PLC süreç sahneleri', 'Ladder yaz, prosesi çalıştır', 'Trafik, bant, piston…'], ['tasks', 'Arıza görevleri', 'Ölç, bul, işaretle', PL.TASKS.length + ' görev']];
      el.append(h('div', { class: 'home-mods' }, MODS.map(([go, t, d, b]) => h('button', { class: 'modcard', onclick: () => root.App.go(go) }, h('span', { class: 'mc-b' }, b), h('b', null, t), h('small', { class: 'muted' }, d)))));

      // arama ve süzgeç çubuğu
      const search = h('input', { id: 'home-search', type: 'search', placeholder: 'Devre ya da görev ara: mühürleme, motor, zaman…', 'aria-label': 'Devre ara', value: this.q,
        oninput: e => { this.q = e.target.value; this.renderResults(); } });
      const chips = h('div', { class: 'chips', role: 'group', 'aria-label': 'Süzgeç' });
      const FILTERS = [['hepsi', 'Hepsi'], ['motor', 'Motorlu'], ['sahne', 'Sahneli'], ['anlatim', 'Anlatımlı']];
      const syncChips = () => chips.querySelectorAll('button').forEach(b => { const on = b.dataset.f === this.f; b.classList.toggle('active', on); b.setAttribute('aria-pressed', on); });
      FILTERS.forEach(([k, l]) => chips.append(h('button', { class: 'chip-btn', 'data-f': k, onclick: () => { this.f = k; syncChips(); this.renderResults(); } }, l)));
      el.append(h('div', { class: 'home-tools' }, h('div', { class: 'searchbox' }, search), chips));
      syncChips();
      this.results = h('div', { class: 'home-results' });
      el.append(this.results);
      this.renderResults();

      // öğretmen: kodla aç
      el.append(h('div', { class: 'home-code' },
        h('div', null, h('h3', null, 'Öğretmenden kod mu aldınız?'), h('p', { class: 'muted small' }, 'Görev, quiz ya da devre kodunu buraya yapıştırın, doğrudan açılır.')),
        h('div', { class: 'row' }, code, h('button', { class: 'btn primary', onclick: openCode }, 'Aç'))));
    },

    /* arama + süzgece göre sonuç bölümü */
    renderResults() {
      const el = this.results; if (!el) return;
      this.hov = null; this.armed = null;
      el.innerHTML = '';
      const stars = store.get('stars', {});
      const mine = store.get('circuits', []);
      const norm = t => String(t || '').toLocaleLowerCase('tr').replace(/ı/g, 'i');
      const q = norm(this.q).trim().split(/\s+/).filter(Boolean);
      const hay = (...a) => norm(a.join(' '));
      const okF = p => this.f === 'hepsi' || (this.f === 'motor' && p.power) || (this.f === 'sahne' && p.scene) || (this.f === 'anlatim' && p.steps && p.steps.length);
      const okQ = text => q.every(w => text.includes(w));
      const searching = q.length > 0 || this.f !== 'hepsi';

      const card = p => {
        const c = PL.getPreset(p.id);
        const fr = frame(c, [p.power ? h('span', { class: 'bdg' }, 'Motorlu') : null, p.scene ? h('span', { class: 'bdg hot' }, p.scene.type === 'door' ? 'Kapı sahnesi' : p.scene.style === 'air' ? 'Kompresör sahnesi' : p.scene.style === 'heat' ? 'Fırın sahnesi' : 'Depo sahnesi') : null]);
        return hoverable(h('button', { class: 'dcard', title: p.desc },
          fr,
          h('div', { class: 'dbody' },
            h('h4', null, p.name),
            h('div', { class: 'dpills' },
              p.steps && p.steps.length ? h('span', { class: 'pill' }, p.steps.length + ' adım anlatım') : null,
              h('span', { class: 'pill' }, p.sec)))), fr, () => root.Lab.openPreset(p.id));
      };
      const tc = t => {
        const n = stars[t.id] || 0;
        return h('button', { class: 'dcard task' + (n ? ' solved' : ''), onclick: () => root.Lab.openTask(t) },
          h('div', { class: 'dbody' }, h('div', { class: 'tcard-top' }, h('span', { class: 'lvl l' + (t.level || 1) }, 'Seviye ' + (t.level || 1)), h('span', { class: 'stars' }, '★'.repeat(n) + '☆'.repeat(3 - n))),
            h('h4', null, t.title), h('p', { class: 'small muted' }, t.story)));
      };

      // son açtıklarım (arama yokken)
      if (!searching) {
        const rec = store.get('recent', []).map(r => {
          const pre = PL.PRESETS.find(p => p.id === r.id);
          if (pre) return { id: r.id, name: pre.name, open: () => root.Lab.openPreset(r.id), data: () => PL.getPreset(r.id) };
          const m = mine.find(x => x.id === r.id); if (!m) return null;
          return { id: r.id, name: m.data.name || 'Adsız devre', open: () => root.Lab.open(JSON.parse(JSON.stringify(m.data)), { kind: 'lab' }), data: () => m.data };
        }).filter(Boolean).slice(0, 4);
        if (rec.length) {
          el.append(h('h3', { class: 'sec-title first' }, 'Son açtıklarım'),
            h('div', { class: 'dgrid recent' }, rec.map(r => { const fr = frame(r.data(), null); return hoverable(h('button', { class: 'dcard mini' }, fr, h('div', { class: 'dbody' }, h('h4', null, r.name))), fr, r.open); })));
        }
      }

      // hazır devreler
      let shown = 0;
      el.append(h('h3', { class: 'sec-title' + (searching || !el.children.length ? ' first' : '') }, searching ? 'Sonuçlar' : 'Hazır devreler'));
      for (const sec of PL.SECTIONS) {
        const items = PL.PRESETS.filter(p => p.sec === sec && okF(p) && okQ(hay(p.name, p.desc, p.sec, p.power ? 'motor' : '', p.scene ? 'sahne kapı depo şamandıra sınır anahtarı' : '')));
        if (!items.length) continue;
        shown += items.length;
        el.append(h('h4', { class: 'sec-sub' }, sec), h('div', { class: 'dgrid' }, items.map(card)));
      }
      const plcProjects = root.PLC.FIELD_SCENES.filter(p =>
        okF({ power: p.motor, scene: true, steps: p.steps }) &&
        okQ(hay(p.name, p.desc, 'PLC Ladder saha uygulamaları', p.hmi ? 'HMI' : '')));
      if (plcProjects.length) {
        el.append(h('h4', { class: 'sec-sub' }, 'PLC saha uygulamaları'),
          h('div', { class: 'dgrid' }, plcProjects.map(p => h('button', {
            class: 'dcard task',
            onclick: () => { root.App.go('plc'); root.PLC.pickProg(p.id); }
          }, h('div', { class: 'dbody' },
            h('h4', null, p.name), h('p', { class: 'small muted' }, p.desc),
            h('div', { class: 'dpills' }, h('span', { class: 'pill' }, p.hmi ? 'PLC ve HMI' : 'PLC ve süreç sahnesi')))))));
      }
      if (!shown && !plcProjects.length) el.append(h('p', { class: 'empty' }, 'Bu aramayla eşleşen hazır devre yok. Farklı bir sözcük deneyin ya da süzgeci “Hepsi” yapın.'));

      // arıza görevleri
      if (this.f === 'hepsi') {
        const tasks = searching ? PL.TASKS.filter(t => okQ(hay(t.title, t.story))) : PL.TASKS.filter(t => !stars[t.id]).slice(0, 4);
        if (!searching || tasks.length) {
          el.append(h('div', { class: 'sec-row' }, h('h3', { class: 'sec-title' }, searching ? 'Eşleşen arıza görevleri' : 'Arıza görevleri'), h('button', { class: 'btn small', onclick: () => root.App.go('tasks') }, 'Hepsini gör')));
          el.append(tasks.length ? h('div', { class: 'dgrid tasks' }, tasks.map(tc)) : h('p', { class: 'muted' }, 'Bütün görevleri çözdünüz. Öğretmen sayfasından yenilerini hazırlayabilirsiniz.'));
        }
      }

      // devrelerim
      const myItems = mine.filter(m => this.f === 'hepsi' && okQ(hay(m.data.name, m.data.desc)));
      if (!searching || myItems.length) {
        el.append(h('h3', { class: 'sec-title' }, 'Devrelerim'));
        el.append(myItems.length
          ? h('div', { class: 'dgrid' }, myItems.map(m => { const fr = frame(m.data, null); return hoverable(h('button', { class: 'dcard' }, fr, h('div', { class: 'dbody' }, h('h4', null, m.data.name || 'Adsız devre'))), fr, () => root.Lab.open(JSON.parse(JSON.stringify(m.data)), { kind: 'lab' })); }))
          : h('p', { class: 'muted' }, 'Kendi çizdiğiniz devreler burada görünür. Düzenle modunda “Devrelerime kaydet” ile ekleyin.'));
      }
    }
  };
  root.Home = Home;
})(window);
