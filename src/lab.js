/* PanoLab — laboratuvar: kütüphane, tahta, ölçü aleti, anlatım, düzenleyici, görev modu */
(function (root) {
  'use strict';
  const PL = root.PL; const { h, $, store, toast, modal, shareModal, uid } = root.UI;

  const PALETTE = [
    ['L', 'Faz'], ['N', 'Nötr'], ['fuse', 'Sigorta'], ['btnNO', 'Start (NO)'], ['btnNC', 'Stop (NC)'], ['sw', 'Anahtar'], ['sw2', 'Komütatör'], ['sw4', 'Vavien'], ['socket', 'Priz'], ['horn', 'Zil'], ['estop', 'Acil stop'], ['sel1', 'Seçici I'], ['sel2', 'Seçici II'], ['ls', 'Algılayıcı NO'], ['lsnc', 'Algılayıcı NC'],
    ['no', 'NO kontak'], ['nc', 'NC kontak'], ['coil', 'Kontaktör'], ['relay', 'Ara röle'], ['solenoid', 'Selenoid valf'], ['timer', 'Zaman rölesi'], ['tno', 'Zaman NO'], ['tnc', 'Zaman NC'],
    ['th', 'Termik NC'], ['thno', 'Termik NO'], ['lamp', 'Lamba']
  ];
  const COLORS = { green: 'Yeşil', red: 'Kırmızı', yellow: 'Sarı', blue: 'Mavi', white: 'Beyaz' };
  const ACT_TXT = { press: 'bas', release: 'bırak', toggle: 'çevir', trip: 'termik attır', reset: 'termik reset', wait: 'bekle', fuse: 'sigorta yenile', fuseoff: 'sigortayı indir', fuseon: 'sigortayı kaldır', tapon: 'aç', tapoff: 'kapat', phase: 'faz/kaynak', sel: 'seçici', leak: 'kaçak', rcdtest: 'RCD test', rcdreset: 'RCD kur' };

  function iconSvg(t) {
    const r = PL.SYM[t]({ t, mode: 'on' });
    const one = PL.TYPES[t].one, multi = PL.TYPES[t].multi;
    return `<svg viewBox="${one ? '-12 -12 24 24' : multi ? '-6 -4 52 48' : '-26 -2 40 44'}" aria-hidden="true">${r}</svg>`;
  }

  const Lab = {
    init(host) {
      this.host = host;
      this.lib = h('aside', { class: 'lib', id: 'lab-lib', 'aria-label': 'Devre kütüphanesi' });
      this.titleEl = h('h2', { class: 'ctitle' });
      this.descEl = h('p', { class: 'cdesc' });
      this.modeSeg = h('div', { class: 'seg', role: 'tablist', 'aria-label': 'Çalışma modu' });
      this.potBtn = h('button', { class: 'btn small viewbtn', title: 'Proje görünümü (siyah çizim) ile renkli gerilim görünümü arasında geçiş yapar', 'aria-pressed': 'false', onclick: () => this.togglePot() }, 'Renkli');
      const palCycle = () => { const ids = ['mix'].concat(PL.panoInternal.PALS.map(P => P.id)); let c = 'mix'; try { c = localStorage.getItem('panolab.pal') || 'mix'; } catch (_) { } const n = ids[(ids.indexOf(c) + 1) % ids.length]; try { localStorage.setItem('panolab.pal', n); } catch (_) { } this.palBtn.textContent = 'Renk: ' + (n === 'mix' ? 'Karışık' : PL.panoInternal.PALS.find(P => P.id === n).name); this.panoSig = null; if (this.page === 'pano') this.mountPano(); };
      this.palBtn = h('button', { class: 'btn small viewbtn', hidden: true, title: 'Kontaktör ve termik röle rengini değiştirir', onclick: palCycle }, 'Renk: Karışık');
      try { const c0 = localStorage.getItem('panolab.pal'); const P0 = PL.panoInternal.PALS.find(P => P.id === c0); if (P0) this.palBtn.textContent = 'Renk: ' + P0.name; } catch (_) { }
      const WM = ['real-live', 'real-std', 'simple'], WL = { 'real-live': 'Tel: gerçek · canlı', 'real-std': 'Tel: gerçek · standart', simple: 'Tel: basit' };
      const wmNow = () => { let m = 'real-live'; try { m = localStorage.getItem('panolab.wire') || 'real-live'; } catch (_) { } return WM.includes(m) ? m : 'real-live'; };
      this.wireBtn = h('button', { class: 'btn small viewbtn', hidden: true, title: 'Pano telleri: gerçek kanal yolu ya da kısa saplar; canlı ya da standart iletken renkleri', onclick: () => { const n = WM[(WM.indexOf(wmNow()) + 1) % WM.length]; try { localStorage.setItem('panolab.wire', n); } catch (_) { } this.wireBtn.textContent = WL[n]; this.panoSig = null; if (this.page === 'pano') this.mountPano(); } }, WL[wmNow()]);
      this.mainBreaker = h('button', { class: 'btn small', onclick: () => this.sim.setMain(this.sim.motor.off || this.sim.motor.blown) });
      this.controlFullBtn = h('button', {
        class: 'btn small', title: 'Kumanda devresini tam ekran aç (F)',
        'aria-pressed': 'false', onclick: () => this.controlFullscreen.toggle()
      }, 'Tam ekran');
      const tools = h('div', { class: 'tools' },
        this.mainBreaker,
        h('button', { class: 'iconbtn', title: 'Simülasyonu sıfırla', onclick: () => this.resetSim() }, '↺'),
        this.potBtn, this.palBtn, this.wireBtn,
        h('button', { class: 'iconbtn', title: 'Uzaklaştır', onclick: () => this.page === 'pano' ? this.pano.zoom(1 / 1.2) : this.board.zoom(1 / 1.2) }, '−'),
        h('button', { class: 'iconbtn', title: 'Yakınlaştır', onclick: () => this.page === 'pano' ? this.pano.zoom(1.2) : this.board.zoom(1.2) }, '+'),
        h('button', { class: 'iconbtn', title: 'Ekrana sığdır', onclick: () => this.page === 'pano' ? this.pano.fit() : this.board.fit() }, '⤢'), this.controlFullBtn);
      this.palette = h('div', { class: 'palette', hidden: true });
      this.canvas = h('div', { class: 'canvas' });
      this.status = h('div', { class: 'status' });
      this.pageSeg = h('div', { class: 'seg pagetabs', role: 'tablist', 'aria-label': 'Pafta' });
      this.pwPageEl = h('div', { class: 'pwpage-wrap', hidden: true });
      this.panoEl = h('div', { hidden: true });
      this.sceneEl = h('div');
      this.meterEl = this.buildMeter();
      this.drawerTabs = h('div', { class: 'dtabs', role: 'tablist' });
      this.drawerBody = h('div', { class: 'dbody' });
      this.drawer = h('aside', { class: 'drawer' }, this.drawerTabs, this.drawerBody);
      const controlAction = (label, text, onclick) =>
        h('button', { class: 'btn small', title: label, 'aria-label': label, onclick }, text);
      this.controlExit = controlAction('Tam ekrandan çık (Esc)', 'Tam ekrandan çık', () => this.controlFullscreen.toggle(false));
      this.controlTools = h('div', { class: 'control-view-tools', role: 'toolbar', 'aria-label': 'Pafta görünüm araçları', hidden: true },
        controlAction('Uzaklaştır (−)', '−', () => this.board.zoom(1 / 1.25)),
        controlAction('Yakınlaştır (+)', '+', () => this.board.zoom(1.25)),
        controlAction('Ekrana sığdır (0)', 'Sığdır', () => this.board.fit()),
        this.controlExit);
      const viewport = this.viewport = h('div', { class: 'canvas-wrap', tabindex: '-1', 'aria-label': 'Devre paftaları' },
        this.canvas, this.pwPageEl, this.panoEl, this.sceneEl, this.pageSeg, this.status, this.meterEl, this.controlTools);
      const stage = h('div', { class: 'stage' },
        h('div', { class: 'stage-top' },
          h('button', { class: 'btn small lib-toggle', onclick: () => this.host.classList.toggle('lib-open') }, 'Devreler'),
          h('div', { class: 'ctitles' }, this.titleEl, this.descEl),
          this.modeSeg, tools),
        this.palette,
        viewport);
      host.append(this.lib, stage, this.drawer);
      this.board = new PL.Board(this.canvas, {
        refitOnResize: true,
        fitInsets: () => ({
          top: Math.max(this.pageSeg.offsetTop + this.pageSeg.offsetHeight, this.status.offsetTop + this.status.offsetHeight) + 6,
          bottom: this.controlTools.hidden ? 0 : this.controlTools.offsetHeight + 12
        }),
        onAction: a => this.onAction(a),
        onEdit: push => this.onEdit(push),
        onSelect: () => this.drawerTab === 'props' ? this.renderDrawer() : this.showTab('props'),
        onMark: id => this.onMark(id),
        onProbe: () => { if (this.task) this.taskState.meas++; },
        onTool: t => this.markTool(t)
      });
      this.controlFullscreen = UI.fullscreen(viewport, active => {
        this.syncFullscreen();
        if (active) {
          this.controlNormalView = {
            camera: { ...this.board.view }, autoFit: this.board.autoFit, needFit: this.board.needFit
          };
          if (this.page === 'control') this.board.fit();
          else this.board.needFit = true;
          (this.page === 'pano' ? this.pano.exitBtn : this.controlExit).focus({ preventScroll: true });
        } else {
          if (this.controlNormalView) {
            this.board.view = this.controlNormalView.camera;
            this.board.autoFit = this.controlNormalView.autoFit;
            this.board.needFit = this.controlNormalView.needFit;
            this.controlNormalView = null;
            this.board.applyView();
          }
          if (this.visible()) {
            const target = this.page === 'pano' ? this.pano.fsBtn : this.page === 'control'
              ? this.controlFullBtn : this.pageSeg.querySelector('[data-p="power"]');
            target?.focus({ preventScroll: true });
          }
        }
      });
      this.power = new PL.PowerPanel(h('div'));
      this.pwPage = new PL.PowerPage(this.pwPageEl);
      this.scene = new PL.Scene(this.sceneEl, a => this.onAction(a));
      this.pano = new PL.PanelView(this.panoEl, { onAction: a => this.onAction(a), controls: true, fullscreen: this.controlFullscreen, canOperate: () => this.mode === 'run' });
      this.renderLib();
      document.addEventListener('keydown', e => this.key(e));
      let last = performance.now();
      const loop = now => {
        const dt = Math.min(0.1, (now - last) / 1000); last = now;
        if (this.sim && this.visible()) this.frame(dt);
        requestAnimationFrame(loop);
      };
      requestAnimationFrame(loop);
    },
    visible() { return !this.host.hidden && this.host.closest('.view') && !this.host.closest('.view').hidden; },

    /* ---------- kütüphane ---------- */
    renderLib() {
      const lib = this.lib; lib.innerHTML = '';
      lib.append(h('div', { class: 'lib-head' }, h('h3', null, 'Hazır devreler'), h('span', { class: 'muted small' }, PL.PRESETS.length + ' devre')));
      for (const sec of PL.SECTIONS) {
        const items = PL.PRESETS.filter(p => p.sec === sec); if (!items.length) continue;
        lib.append(h('div', { class: 'lib-sec' }, sec),
          ...items.map(p => h('button', { class: 'lib-item' + (this.c && this.c.id === p.id && this.kind === 'lab' ? ' active' : ''), onclick: () => this.openPreset(p.id) },
            h('span', null, p.name), p.power ? h('span', { class: 'pill', title: 'Güç devresi ve motor var' }, 'motor') : null)));
      }
      const mine = store.get('circuits', []);
      lib.append(h('div', { class: 'lib-head' }, h('h3', null, 'Devrelerim')));
      if (!mine.length) lib.append(h('p', { class: 'muted small pad' }, 'Kendi çizdiğiniz devreler burada görünür. Devre çiz modunda “Devrelerime kaydet” ile ekleyin.'));
      for (const m of mine) lib.append(h('button', { class: 'lib-item' + (this.c && this.c.id === m.id ? ' active' : ''), onclick: () => this.open(JSON.parse(JSON.stringify(m.data)), { kind: 'lab' }) }, h('span', null, m.data.name || 'Adsız devre')));
      lib.append(h('div', { class: 'pad' }, h('button', { class: 'btn small', onclick: () => this.newCircuit() }, '+ Boş devre çiz')));
    },
    openPreset(id, opts = {}) {
      this.open(PL.getPreset(id), { ...opts, kind: 'lab' });
      this.host.classList.remove('lib-open');
    },
    openEditor() {
      if (this.kind === 'lab' && (this.mode === 'edit' || this.c.mine)) {
        if (this.mode !== 'edit') this.setMode('edit');
        root.App.go('lab');
      } else this.newCircuit();
    },
    newCircuit() {
      const c = { id: 'my-' + uid(), name: 'Yeni devre', desc: '', parts: [], wires: [], faults: [], seq: 0, power: null, steps: [], mine: true };
      c.parts.push({ id: 'p1', t: 'L', x: 2, y: 2, r: 0, name: 'L1' }, { id: 'p2', t: 'N', x: 2, y: 16, r: 0, name: 'N' });
      c.wires.push({ id: 'w3', x1: 2, y1: 2, x2: 14, y2: 2 }, { id: 'w4', x1: 2, y1: 16, x2: 14, y2: 16 });
      c.seq = 4;
      this.open(c, { kind: 'lab', mode: 'edit' });
      toast('Elemanları yerleştirin, uçlarını telle bağlayın, ardından Çalıştır moduna geçin.');
    },

    /* ---------- devre açma ---------- */
    open(c, opts = {}) {
      if (root.Learn && root.Learn.onOpen) root.Learn.onOpen();
      PL.normalize(c);
      this.c = c; this.kind = opts.kind || 'lab';
      this.task = opts.task || null;
      if (this.kind === 'lab' && c.id) {
        store.set('last', { id: c.id, name: c.name });
        store.set('recent', [{ id: c.id, name: c.name }, ...store.get('recent', []).filter(r => r.id !== c.id)].slice(0, 8));
      }
      this.taskState = { found: new Set(), wrong: 0, meas: 0, hint: false, done: false };
      this.sim = new PL.Sim(c, true); this.sim.mpcb = PL.Norm.isMpcb(c); this.sim.solve();
      this.syncMainBreaker();
      this.soundState();
      this.board.revealFaults = false; this.board.marked = this.task ? this.taskState.found : null; this.board.hl = null;
      this.board.showPotential = this.kind !== 'task' && PL.Norm.settings().view === 'renkli';
      this.syncViewBtn(); this.potBtn.hidden = this.kind === 'task';
      this.board.setCircuit(c, this.sim);
      this.power.mount(this.sim); this.pwPage.mount(this.sim); this.scene.mount(this.sim);
      this.panoSig = null; this.page = 'control'; this.buildPages();
      this.hist = [JSON.stringify(c)]; this.histI = 0;
      this.step = -1; this.playing = false; this.rec = null;
      this.titleEl.textContent = this.task ? this.task.title : c.name;
      this.descEl.textContent = this.tr(this.task ? this.task.story : (c.desc || ''));
      this.drawerTab = null;
      this.buildModes(opts.mode);
      this.renderLib();
      const tab = opts.mode === 'edit' ? 'props' : this.kind === 'task' ? 'task' : this.kind === 'teacher' ? 'tteach' : (c.steps && c.steps.length ? 'story' : c.power ? 'power' : 'story');
      this.showTab(tab);
      if (!opts.background) root.App?.go('lab', true);
    },
    resetSim() {
      const keepProbes = this.board.probes;
      this.sim.reset(true); this.sim.build(); this.board.latched.clear();
      this.waitLeft = 0; root.Sound?.reset(this.sim); this.soundState(); this.syncMainBreaker();
      this.power.mount(this.sim); this.pwPage.mount(this.sim); this.scene.mount(this.sim); this.panoSig = null; if (this.page === 'pano') this.mountPano(); this.board.probes = keepProbes; this.board.drawOver(); this.board.update();
      this.step = -1; this.playing = false; this.board.hl = null;
      if (this.drawerTab === 'story') this.renderDrawer();
    },
    togglePot() {
      this.board.showPotential = !this.board.showPotential; this.board.cache = {}; this.board.update();
      this.syncViewBtn();
    },
    syncViewBtn() {
      const on = this.board.showPotential;
      this.potBtn.classList.toggle('active', on); this.potBtn.setAttribute('aria-pressed', on);
      this.potBtn.textContent = on ? 'Renkli' : 'Proje';
      this.potBtn.title = on ? 'Renkli görünüm: faz kahverengi, nötr mavi. Proje görünümüne geçmek için tıklayın.' : 'Proje görünümü: basılı proje gibi siyah çizim. Renkli görünüme geçmek için tıklayın.';
    },
    tr(t) { return PL.Norm.tr(this.c, t); },
    /* norm ayarı değişince her şeyi yeniden çiz */
    rerender() {
      if (!this.c) return;
      this.sim.mpcb = PL.Norm.isMpcb(this.c); this.power.mount(this.sim);
      this.board.render(); this.pwPage.mount(this.sim); this.scene.mount(this.sim); this.panoSig = null; this.buildPages();
      this.descEl.textContent = this.tr(this.task ? this.task.story : (this.c.desc || ''));
      this.renderDrawer();
    },
    /* pafta sekmeleri: güç devresi varsa =1 Güç, =2 Kumanda */
    buildPages() {
      const pg = PL.Norm.pages(this.c); this.pageSeg.innerHTML = '';
      this.pageSeg.hidden = false;
      const tabs = pg.power && !pg.single ? [['power', pg.power + ' · Güç devresi'], ['control', pg.control + ' · Kumanda devresi']]
        : [['control', pg.single ? '1 · Güç ve kumanda' : '1 · Kumanda devresi']];
      tabs.push(['pano', 'Pano görünümü']);
      for (const [k, l] of tabs) this.pageSeg.append(h('button', { role: 'tab', 'data-p': k, onclick: () => this.setPage(k) }, l));
      this.setPage(this.page || 'control');
    },
    setPage(k) {
      if (k === 'power' && (!PL.Norm.pages(this.c).power || PL.Norm.pages(this.c).single)) k = 'control';
      if ((k === 'power' || k === 'pano') && !(this.mode === 'edit' && k === 'pano') && (this.mode === 'edit' || this.mode === 'meter' || this.mode === 'fault' || this.mode === 'mark')) { toast('Bu araç kumanda paftasında çalışır.'); k = 'control'; }
      this.page = k;
      this.viewport.dataset.page = k;
      this.syncFullscreen();
      this.controlFullBtn.hidden = k !== 'control';
      this.pageSeg.querySelectorAll('button').forEach(b => { const on = b.dataset.p === k; b.classList.toggle('active', on); b.setAttribute('aria-selected', on); });
      this.canvas.hidden = k !== 'control'; this.pwPageEl.hidden = k !== 'power'; this.panoEl.hidden = k !== 'pano';
      this.potBtn.hidden = this.kind === 'task' || k === 'pano'; this.palBtn.hidden = k !== 'pano'; this.wireBtn.hidden = k !== 'pano';
      if (k === 'pano') this.mountPano();
      if (k === 'power') this.pwPage.mount(this.sim);
      if (k === 'control' && this.board.needFit) this.board.fit();
      if (root.Learn && root.Learn.active) root.Learn.action({ type: 'page', target: k });
    },

    syncFullscreen() {
      const active = this.controlFullscreen.isFull();
      this.controlTools.hidden = !active || this.page === 'pano';
      this.controlFullBtn.setAttribute('aria-pressed', String(active));
      this.pano.syncFullscreenControls();
    },

    /* pano görünümü devre değiştiyse yeniden kurulur */
    mountPano() {
      const sig = JSON.stringify([this.c.parts, this.c.wires, this.c.power, this.c.mine, this.c.vectorPanel, PL.Norm.settings()]);
      if (sig === this.panoSig && this.pano.sim === this.sim) return;
      this.panoSig = sig; this.pano.mount(this.sim);
    },

    /* ---------- modlar ---------- */
    buildModes(initial) {
      const modes = this.kind === 'task' ? [['run', 'Çalıştır'], ['meter', 'Ölçü aleti'], ['mark', 'Arızayı işaretle']]
        : this.kind === 'teacher' ? [['run', 'Çalıştır'], ['meter', 'Ölçü aleti'], ['fault', 'Arıza ekle']]
          : [['run', 'Çalıştır'], ['meter', 'Ölçü aleti'], ['edit', 'Devre çiz']];
      this.modeSeg.innerHTML = '';
      for (const [m, l] of modes) this.modeSeg.append(h('button', { role: 'tab', 'data-m': m, onclick: () => this.setMode(m) }, l));
      this.setMode(initial || (this.kind === 'teacher' ? 'fault' : 'run'));
    },
    setMode(m) {
      this.mode = m;
      this.modeSeg.querySelectorAll('button').forEach(b => { const on = b.dataset.m === m; b.classList.toggle('active', on); b.setAttribute('aria-selected', on); });
      if (m !== 'meter' && this.board.latched.size) { for (const n of this.board.latched) this.sim.press(n, false); this.board.latched.clear(); }
      this.board.setMode(m);
      if (m !== 'run' && (this.page === 'power' || (this.page === 'pano' && m !== 'edit'))) this.setPage('control');
      this.meterEl.hidden = m !== 'meter';
      if (m === 'meter' && this.meterEl._applyPos) requestAnimationFrame(this.meterEl._applyPos);
      this.palette.hidden = m !== 'edit';
      if (m === 'edit') this.renderPalette();
      if (m === 'edit') this.showTab('props'); else if (this.drawerTab === 'props') this.showTab(this.c.steps && this.c.steps.length ? 'story' : 'power');
      this.board.revealFaults = this.kind === 'teacher' || (this.task && this.taskState.done);
      this.board.cache = {}; this.board.update();
      if (this.drawerTab === 'tteach' || this.drawerTab === 'task') this.renderDrawer();
    },

    /* ---------- palet ---------- */
    addCatalogPart(tool, newDraft = false) {
      if (newDraft && !(this.kind === 'lab' && this.mode === 'edit' && this.c.mine)) this.newCircuit();
      else if (newDraft) root.App.go('lab');
      const [, top, right] = PL.Norm.contentBox(this.c);
      const [type, kind] = tool.split(':');
      const part = this.board.placePart({ t: type, kind, x: Math.ceil(right) + 4, y: Math.floor(top) + 4, r: 0 });
      this.setPage('pano');
      toast((part.name || part.ref) + ' panoya eklendi. Bağlamak için Tel çek aracını kullanın.');
    },
    checkCircuit() {
      const notes = root.Components.inspect(this.c);
      modal('Çizim denetimi', notes.length
        ? h('ul', null, notes.map(note => h('li', null, note)))
        : h('p', null, 'Açık uç veya eksik bobin eşleşmesi bulunmadı. Akım yolunu Çalıştır modunda deneyin.'));
    },
    renderPalette() {
      const p = this.palette; p.innerHTML = '';
      const tool = (id, label, icon) => h('button', { class: 'ptool', 'data-tool': id, title: label, onclick: () => { this.setPage('control'); this.board.setTool(id); this.markTool(id); } },
        h('span', { class: 'pic', html: icon }), h('span', { class: 'plabel' }, label));
      p.append(
        h('button', { class: 'btn small', onclick: () => root.Components.browse({ insert: tool => this.addCatalogPart(tool) }) }, 'Eleman kataloğu'),
        h('button', { class: 'btn small', onclick: () => this.checkCircuit() }, 'Bağlantıları denetle'),
        tool('select', 'Seç / taşı', '<svg viewBox="0 0 24 24"><path d="M5 3l14 8-6 2-3 6z" class="s"/></svg>'),
        tool('wire', 'Tel çek', '<svg viewBox="0 0 24 24"><path d="M3 18h7V6h11" class="s"/><circle cx="3" cy="18" r="2" class="s"/><circle cx="21" cy="6" r="2" class="s"/></svg>'),
        tool('erase', 'Sil', '<svg viewBox="0 0 24 24"><path d="M5 5l14 14M19 5L5 19" class="s"/></svg>'),
        h('span', { class: 'psep' }),
        ...PALETTE.map(([t, l]) => tool('place:' + t, l, iconSvg(t))),
        h('span', { class: 'psep' }),
        h('button', { class: 'ptool', title: 'Döndür (R)', onclick: () => this.board.rotateSel() }, h('span', { class: 'pic' }, '⟳'), h('span', { class: 'plabel' }, 'Döndür')),
        h('button', { class: 'ptool', title: 'Geri al (Ctrl+Z)', onclick: () => this.undo() }, h('span', { class: 'pic' }, '↶'), h('span', { class: 'plabel' }, 'Geri al')),
        h('button', { class: 'ptool', title: 'Yinele (Ctrl+Y)', onclick: () => this.redo() }, h('span', { class: 'pic' }, '↷'), h('span', { class: 'plabel' }, 'Yinele')));
      this.markTool(this.board.tool);
    },
    markTool(t) { this.palette.querySelectorAll('.ptool[data-tool]').forEach(b => b.classList.toggle('active', b.dataset.tool === t)); },

    onEdit(push) {
      if (push && this.kind !== 'task') {
        this.hist = this.hist.slice(0, this.histI + 1); this.hist.push(JSON.stringify(this.c));
        if (this.hist.length > 60) this.hist.shift(); this.histI = this.hist.length - 1;
      }
      if (this.page === 'pano') this.mountPano();
      if (this.drawerTab === 'props' || this.drawerTab === 'tteach') this.renderDrawer();
    },
    restore(json) {
      const c = JSON.parse(json); Object.keys(this.c).forEach(k => delete this.c[k]); Object.assign(this.c, c);
      this.sim.build(); this.board.sel = null; this.board.render();
      if (this.page === 'pano') this.mountPano();
      this.renderDrawer();
    },
    undo() { if (this.histI > 0) this.restore(this.hist[--this.histI]); },
    redo() { if (this.histI < this.hist.length - 1) this.restore(this.hist[++this.histI]); },
    key(e) {
      if (!this.visible() || e.defaultPrevented || e.target.closest?.('input, textarea, select, [contenteditable], [role=dialog]')) return;
      if (!e.ctrlKey && !e.metaKey && !e.altKey) {
        const camera = this.page === 'pano' ? this.pano : this.page === 'control' ? this.board : null;
        if (e.key.toLowerCase() === 'f' && !e.repeat) this.controlFullscreen.toggle();
        else if (e.key === 'Escape' && this.controlFullscreen.isFull()) this.controlFullscreen.toggle(false);
        else if (camera && e.key === '0') camera.fit();
        else if (camera && (e.key === '+' || e.key === '=')) camera.zoom(1.25);
        else if (camera && (e.key === '-' || e.key === '_')) camera.zoom(1 / 1.25);
        else return this.editKey(e);
        e.preventDefault();
        return;
      }
      this.editKey(e);
    },
    editKey(e) {
      if (this.mode !== 'edit') return;
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? this.redo() : this.undo(); }
      else if (mod && e.key.toLowerCase() === 'y') { e.preventDefault(); this.redo(); }
      else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); this.board.deleteSel(); }
      else if (e.key === 'r' || e.key === 'R') this.board.rotateSel();
      else if (e.key === 'Escape') this.board.cancelTool();
    },

    /* ---------- ölçü aleti ---------- */
    buildMeter() {
      this.lcd = h('div', { class: 'lcd' }, '----');
      const min = h('button', { class: 'iconbtn sm', title: 'Küçült / büyüt', 'aria-label': 'Ölçü aletini küçült', onclick: () => { el.classList.toggle('min'); min.textContent = el.classList.contains('min') ? '+' : '–'; store.set('meterMin', el.classList.contains('min')); } }, '–');
      const head = h('div', { class: 'meter-head' }, h('span', null, '⠿ Ölçü aleti'), min);
      const el = h('div', { class: 'meter', hidden: true, 'aria-label': 'Ölçü aleti' }, head,
        h('div', { class: 'meter-face' }, this.lcd, h('span', { class: 'lcd-unit' }, 'V ~')),
        h('p', { class: 'small' }, 'Devrede iki noktaya tıklayın: önce kırmızı (V), sonra siyah (COM) prob yerleşir. Bu modda butonlar tıklayınca basılı kalır, tekrar tıklayınca bırakılır.'),
        h('button', { class: 'btn small', onclick: () => this.board.clearProbes() }, 'Probları kaldır'));
      if (store.get('meterMin', false)) { el.classList.add('min'); min.textContent = '+'; }
      UI.draggable(el, head, 'meter');
      return el;
    },
    updateMeter() {
      const pr = this.board.probes;
      if (!pr.red || !pr.black) { this.lcd.textContent = '- - -'; this.lcd.classList.remove('live'); return; }
      const v = this.sim.measure(this.sim.nodeAt(...pr.red), this.sim.nodeAt(...pr.black));
      const t = v < 0.5 ? '0' : v.toFixed(0);
      if (this.lcd.textContent !== t) this.lcd.textContent = t;
      this.lcd.classList.toggle('live', v > 50);
    },

    /* ---------- kare döngüsü ---------- */
    soundState() {
      if (!root.Sound) return;
      const s = this.sim;
      const state = {
        'breaker:main': !s.motor.off && !s.motor.blown,
        'motor:main': Math.abs(s.motor.I) > 0.1,
        'fault:rcd': s.rcdTrip,
        'fault:main': s.motor.blown
      };
      for (const [name, tripped] of Object.entries(s.trip)) state['fault:' + name] = tripped;
      for (const p of this.c.parts) {
        if (p.t === 'fuse') {
          state['breaker:' + p.id] = s.fuseOn(p.id);
          state['fault:' + p.id] = s.blown[p.id];
        }
        if (p.t === 'coil' || p.t === 'relay') state['relay:' + p.id] = s.coil[p.name];
        if (p.t === 'solenoid') state['relay:' + p.id] = s.valve[p.name];
        if (p.t === 'timer') state['relay:' + p.id] = s.tm[p.name]?.out;
        if (p.t === 'horn') state['horn:' + p.id] = s.lampLevel(p) > 0.3;
      }
      root.Sound.observe(s, state);
    },
    syncMainBreaker() {
      const s = this.sim, b = this.mainBreaker;
      b.hidden = !this.c.power?.type;
      if (b.hidden) return;
      b.disabled = !!(s.mpcb && s.trip[this.c.power.thermal]);
      const on = !s.motor.off && !s.motor.blown && !b.disabled;
      const tag = s.mpcb ? PL.Norm.tagFn(this.c)(this.c.power.thermal) : 'F1';
      const label = tag + ' · ' + (b.disabled || s.motor.blown ? 'Attı' : on ? 'I / ON' : '0 / OFF');
      if (b.textContent !== label) { b.textContent = label; b.setAttribute('aria-pressed', String(on)); }
    },
    frame(dt) {
      this.sim.tick(dt);
      this.soundState();
      this.syncMainBreaker();
      if (root.Learn && root.Learn.active) root.Learn.tick();
      if (this.playing || this.waitLeft > 0) this.storyTick(dt);
      this.board.update();
      if (this.drawerTab === 'power') this.power.update(dt);
      if (this.page === 'power') this.pwPage.update(dt, this.board.showPotential);
      if (this.page === 'pano') this.pano.update(dt);
      this.scene.update(dt);
      if (this.board.pwUpd) this.board.pwUpd.update(dt, this.board.showPotential);
      if (this.mode === 'meter') this.updateMeter();
      for (const ev of this.sim.takeEvents()) toast(ev.text, 'bad');
      const st = this.summary();
      if (this.status.textContent !== st) this.status.textContent = st;
      if (this.rec) this.recTick();
    },
    summary() {
      const s = this.sim, c = this.c;
      const on = c.parts.filter(p => p.t === 'coil' && s.coil[p.name]).map(p => p.name);
      const tm = c.parts.filter(p => p.t === 'timer' && s.tm[p.name] && (s.tm[p.name].en || s.tm[p.name].out)).map(p => {
        const t = s.tm[p.name]; return p.name + (t.out && t.en ? ' (doldu)' : t.out ? ' (' + Math.max(0, (p.preset - t.el)).toFixed(1) + ' s)' : ' (' + t.el.toFixed(1) + ' s)');
      });
      const lamps = c.parts.filter(p => p.t === 'lamp' && s.lampLevel(p) > 0.3).map(p => p.name);
      const parts = [];
      if (on.length || tm.length) parts.push('Enerjili: ' + [...on, ...tm].join(', '));
      if (lamps.length) parts.push('Yanan: ' + lamps.join(', '));
      if (s.rcdTrip) parts.push('RCD attı (kaçak akım)'); else if (s.supplyDead) parts.push('Besleme kesik');
      if (s.leak) parts.push('Kaçak akım var');
      const offF = c.parts.filter(p => p.t === 'fuse' && s.off[p.id] && !s.blown[p.id]).map(p => p.name);
      if (c.power && c.power.type && s.motor.off) offF.unshift(s.mpcb ? PL.Norm.tagFn(c)(c.power.thermal) + ' (güç)' : 'F1 (güç)');
      if (offF.length) parts.push('0/OFF: ' + offF.join(', '));
      return this.tr(parts.join('  ·  ')) || 'Tüm bobinler enerjisiz';
    },
    stateSnap() {
      const s = this.sim, c = this.c, o = {};
      c.parts.forEach(p => {
        if (p.t === 'coil') o[p.name] = !!s.coil[p.name];
        if (p.t === 'timer') o[p.name + ':out'] = !!(s.tm[p.name] && s.tm[p.name].out);
        if (p.t === 'lamp') o[p.name] = s.lampLevel(p) > 0.3;
      });
      if (c.power) o.motor = Math.abs(s.motor.speed) > 0.5;
      if (s.tank) o.pompa = s.tank.q > 0.01;
      if (s.door) o.door = s.door.pos >= 0.99 ? 'açık' : s.door.pos <= 0.01 ? 'kapalı' : 'arada';
      return o;
    },
    describeDiff(a, b) {
      const out = [];
      for (const k of Object.keys(b)) {
        if (a[k] === b[k]) continue;
        if (k === 'motor') out.push(b[k] ? 'Motor döndü' : 'Motor durdu');
        else if (k === 'pompa') out.push(b[k] ? 'Pompa su basıyor' : 'Pompa durdu');
        else if (k === 'door') { if (b[k] !== 'arada') out.push('Kapı ' + b[k]); }
        else if (k.endsWith(':out')) out.push(k.slice(0, -4) + (b[k] ? ' süresi doldu' : ' sıfırlandı'));
        else if (/^H/.test(k)) out.push(k + (b[k] ? ' yandı' : ' söndü'));
        else out.push(k + (b[k] ? ' çekti' : ' bıraktı'));
      }
      return out.join(', ');
    },

    /* ---------- eylemler ---------- */
    onAction(a) {
      if (['press', 'release', 'toggle', 'sel', 'phase'].includes(a.type)) root.Sound?.play('button');
      if (root.Learn && root.Learn.active && !this.playing) root.Learn.action(a);
      if (this.rec && a.type !== 'trace' && a.type !== 'fuse' && a.type !== 'supply') this.recAction(a);
    },

    /* ---------- anlatım ---------- */
    applyAct(a) {
      const s = this.sim;
      if (!a) return;
      if (a.type === 'press') a.limit ? s.setLimit(a.target, true) : s.press(a.target, true);
      if (a.type === 'release') a.limit ? s.setLimit(a.target, false) : s.press(a.target, false);
      if (a.type === 'toggle') s.toggle(a.target);
      if (a.type === 'sel') s.cycleSel(a.target, a.pos);
      if (a.type === 'phase') { s.srcOff[a.target] = !a.on; s.solve(); }
      if (a.type === 'leak') s.setLeak(a.on);
      if (a.type === 'rcdtest') s.rcdTest();
      if (a.type === 'rcdreset') s.rcdReset();
      if (a.type === 'trip') { s.trip[a.target] = true; s.solve(); }
      if (a.type === 'reset') { s.trip[a.target] = false; s.motor.heat = 0; s.solve(); }
      if (a.type === 'tapon' || a.type === 'tapoff') s.setTap(a.type === 'tapon');
      if (a.type === 'fuseoff' || a.type === 'fuseon') {
        const f = this.c.parts.find(p => p.t === 'fuse' && p.name === a.target);
        if (f) s.setFuse(f.id, a.type === 'fuseon'); else s.setMain(a.type === 'fuseon');
      }
    },
    gotoStep(i, animate) {
      const steps = this.c.steps || [];
      i = Math.max(-1, Math.min(steps.length - 1, i));
      if (i < this.step || !animate || this.step < 0) {
        // baştan hızlı oynat
        this.sim.reset(i < 0); this.sim.build(); root.Sound?.reset(this.sim); this.soundState(); this.power.mount(this.sim); this.pwPage.mount(this.sim); this.board.latched.clear();
        for (let k = 0; k <= i; k++) {
          const a = steps[k].act; this.applyAct(a);
          const sec = a && a.type === 'wait' ? a.sec : 0.4;
          for (let t = 0; t < sec; t += 0.05) this.sim.tick(0.05);
        }
        this.waitLeft = 0;
      } else {
        for (let k = this.step + 1; k <= i; k++) {
          const a = steps[k].act;
          if (a && a.type === 'wait') this.waitLeft = a.sec; else this.applyAct(a);
        }
      }
      this.step = i;
      const a = i >= 0 && steps[i].act;
      this.board.hl = a && a.target ? a.target : null;
      this.board.cache = {};
      this.renderDrawer();
    },
    storyTick(dt) {
      if (this.waitLeft > 0) {
        this.waitLeft = Math.max(0, this.waitLeft - dt);
        const el = $('.wait-left', this.drawerBody);
        if (el) el.textContent = this.waitLeft > 0 ? 'Bekleniyor: ' + this.waitLeft.toFixed(1) + ' s' : '';
        const txt = $('.story-text', this.drawerBody); if (txt) txt.classList.toggle('waiting', this.waitLeft > 0);
        if (this.waitLeft > 0) return;
      }
      if (this.playing) {
        this.playT = (this.playT || 0) + dt;
        if (this.playT > 3.2) {
          this.playT = 0;
          if (this.step >= this.c.steps.length - 1) { this.playing = false; this.renderDrawer(); }
          else this.gotoStep(this.step + 1, true);
        }
      }
    },
    startRec(append) {
      if (!append) this.c.steps = [];
      this.resetSimForRec();
      this.rec = { last: performance.now(), snap: this.stateSnap() };
      this.renderDrawer(); toast('Kayıt başladı. Devrede butonlara basın, her hareket bir adım olur.');
    },
    resetSimForRec() { this.sim.reset(); this.sim.build(); this.power.mount(this.sim); this.pwPage.mount(this.sim); this.board.latched.clear(); this.step = -1; },
    /* r.snap: son adımdan sonraki durum, r.frame: eylemden hemen önceki karedeki durum */
    recFlushWait(before) {
      const r = this.rec; const now = performance.now(); const gap = (now - r.last) / 1000;
      const d = this.describeDiff(r.snap, before);
      if (gap > 0.9 && d) this.c.steps.push({ act: { type: 'wait', sec: +gap.toFixed(1) }, text: gap.toFixed(1).replace('.', ',') + ' s beklendi. ' + d + '.' });
      r.snap = before;
    },
    recAction(a) {
      const r = this.rec; const before = r.frame || r.snap;
      this.recFlushWait(before);
      const snap = this.stateSnap(); const d = this.describeDiff(before, snap);
      r.frame = snap;
      const verb = { press: 'basıldı', release: 'bırakıldı', toggle: 'çevrildi', trip: 'attı', reset: 'resetlendi' }[a.type] || '';
      const who = this.c.parts.find(p => p.name === a.target);
      const nm = a.target + (who && who.label ? ' (' + who.label + ')' : '');
      this.c.steps.push({ act: a, text: nm + ' ' + verb + '.' + (d ? ' ' + d + '.' : '') });
      r.snap = snap; r.last = performance.now();
      this.onEdit(true); if (this.drawerTab === 'story') this.renderDrawer();
    },
    recTick() { this.rec.frame = this.stateSnap(); },
    stopRec() {
      if (!this.rec) return;
      this.recFlushWait(this.stateSnap()); this.rec = null; this.onEdit(true);
      this.step = -1; this.renderDrawer();
      toast(this.c.steps.length + ' adım kaydedildi. Metinleri düzenleyip devreyi kaydedin.');
    },

    /* ---------- görev ---------- */
    /* bir telin, eleman ya da kavşak olmadan devam ettiği bütün parçaları */
    wireChain(id) {
      const c = this.c; const out = new Set([id]);
      if (!c.wires.some(w => w.id === id)) return out;
      const termPts = new Set(); c.parts.forEach(p => PL.terminals(p).forEach(([x, y]) => termPts.add(x + ',' + y)));
      const at = new Map(); c.wires.forEach(w => [w.x1 + ',' + w.y1, w.x2 + ',' + w.y2].forEach(k => { if (!at.has(k)) at.set(k, []); at.get(k).push(w); }));
      const st = [id];
      while (st.length) {
        const cur = st.pop(); const w = c.wires.find(q => q.id === cur);
        for (const k of [w.x1 + ',' + w.y1, w.x2 + ',' + w.y2]) {
          const ws = at.get(k);
          if (termPts.has(k) || ws.length !== 2) continue;   // eleman ucu ya da kavşak: iletken burada biter
          for (const q of ws) if (!out.has(q.id)) { out.add(q.id); st.push(q.id); }
        }
      }
      return out;
    },
    onMark(id) {
      if (!this.task || this.taskState.done) return;
      const ts = this.taskState;
      // aynı iletkenin parçalarına (araya eleman girmeden uç uca eklenmiş teller) tıklamak da doğru sayılır
      const chain = this.wireChain(id);
      const hit = this.c.faults.find(f => chain.has(f.id));
      if (hit) id = hit.id;
      if (hit && !ts.found.has(id)) {
        ts.found.add(id); this.board.cache = {}; this.board.update();
        if (ts.found.size >= this.c.faults.length) this.taskDone();
        else toast('Doğru! Bir arıza daha var.', 'ok');
      } else if (!hit) {
        ts.wrong++; toast('Bu eleman sağlam. Ölçerek kontrol edin.', 'bad');
      }
      this.renderDrawer();
    },
    taskDone() {
      const ts = this.taskState; ts.done = true;
      const stars = ts.wrong === 0 && !ts.hint ? 3 : ts.wrong <= 1 ? 2 : 1;
      ts.stars = stars;
      const all = store.get('stars', {}); all[this.task.id] = Math.max(all[this.task.id] || 0, stars); store.set('stars', all);
      this.board.revealFaults = true; this.board.cache = {}; this.board.update();
      toast('Arıza bulundu!', 'ok');
      root.Views && root.Views.renderTasks && root.Views.renderTasks();
    },
    repair() { this.c.faults = []; this.sim.build(); this.board.cache = {}; this.board.update(); toast('Arıza giderildi. Devreyi şimdi deneyin.', 'ok'); },

    /* ---------- sağ panel ---------- */
    showTab(t) {
      const tabs = [];
      if (this.kind === 'task') tabs.push(['task', 'Görev']);
      if (this.kind === 'teacher') tabs.push(['tteach', 'Görev ayarı']);
      if (this.kind !== 'task') tabs.push(['story', 'Anlatım']);
      tabs.push(['power', 'Motor']);
      if (this.mode === 'edit') tabs.push(['props', 'Özellikler']);
      if (!tabs.find(x => x[0] === t)) t = tabs[0][0];
      this.drawerTab = t;
      this.drawerTabs.innerHTML = '';
      for (const [k, l] of tabs) this.drawerTabs.append(h('button', { role: 'tab', class: k === t ? 'active' : '', 'aria-selected': k === t, onclick: () => this.showTab(k) }, l));
      this.renderDrawer();
    },
    renderDrawer() {
      const b = this.drawerBody; const t = this.drawerTab;
      if (t === 'power') { b.innerHTML = ''; b.append(this.power.host); if (!this.power.svg) this.power.mount(this.sim); return; }
      b.innerHTML = '';
      if (t === 'story') b.append(this.storyPanel());
      if (t === 'props') b.append(this.propsPanel());
      if (t === 'task') b.append(this.taskPanel());
      if (t === 'tteach') b.append(this.teachPanel());
    },

    storyPanel() {
      const steps = this.c.steps || [];
      const wrap = h('div', { class: 'stack' });
      if (this.rec) {
        wrap.append(h('div', { class: 'rec-banner' }, h('span', { class: 'recdot' }), 'Kayıt yapılıyor · ' + steps.length + ' adım'),
          h('p', { class: 'small muted' }, 'Devrede butonlara basın, anahtarları çevirin. Zaman rölesi beklemeleri bir sonraki hareketinizde otomatik adım olarak eklenir.'),
          h('button', { class: 'btn primary', onclick: () => this.stopRec() }, 'Kaydı bitir'));
        wrap.append(this.stepList(steps, true));
        return wrap;
      }
      if (!steps.length) {
        wrap.append(h('p', { class: 'muted' }, 'Bu devre için henüz adım adım anlatım yok.'),
          h('p', { class: 'small' }, 'Kendi anlatımınızı kaydedebilirsiniz. “Kayda başla”ya basın ve devreyi derste anlatır gibi çalıştırın. Her hareket açıklamalı bir adım olur. Sonra metinleri düzenleyin.'),
          h('button', { class: 'btn primary', onclick: () => this.startRec(false) }, 'Kayda başla'));
        return wrap;
      }
      const i = this.step;
      const cur = i >= 0 ? steps[i] : null;
      wrap.append(
        h('div', { class: 'story-count' }, i < 0 ? 'Başlangıç' : 'Adım ' + (i + 1) + ' / ' + steps.length, h('span', { class: 'wait-left' })),
        h('div', { class: 'story-text' + (this.waitLeft > 0 ? ' waiting' : '') }, this.tr(cur ? cur.text : (this.c.desc || 'Anlatımı başlatmak için “Sonraki”ye basın.'))),
        h('div', { class: 'row' },
          h('button', { class: 'btn', disabled: i < 0, onclick: () => { this.playing = false; this.gotoStep(i - 1); } }, '◀ Önceki'),
          h('button', { class: 'btn primary', disabled: i >= steps.length - 1, onclick: () => { this.playing = false; this.gotoStep(i + 1, true); } }, 'Sonraki ▶'),
          h('button', { class: 'btn', onclick: () => { this.playing = !this.playing; this.playT = 3; this.renderDrawer(); } }, this.playing ? '⏸ Duraklat' : '⏵ Otomatik'),
          h('button', { class: 'btn ghost', onclick: () => { this.playing = false; this.gotoStep(-1); } }, 'Baştan')),
        h('p', { class: 'small muted' }, 'İpucu: Anlatımı projeksiyonda kullanırken sağ paneli genişletmek için tarayıcıyı tam ekran yapın (F11).'));
      wrap.append(h('details', { class: 'steps-edit' }, h('summary', null, 'Adımları gör ve düzenle'), this.stepList(steps, false),
        h('div', { class: 'row wrap' },
          h('button', { class: 'btn small', onclick: () => this.startRec(true) }, 'Sona yeni adım kaydet'),
          h('button', { class: 'btn small', onclick: () => this.startRec(false) }, 'Baştan kaydet'),
          h('button', { class: 'btn small primary', onclick: () => this.saveMine() }, 'Devrelerime kaydet'))));
      return wrap;
    },
    stepList(steps, live) {
      const ol = h('ol', { class: 'steplist' });
      steps.forEach((s, k) => {
        const ta = h('textarea', { id: 'step-' + k, rows: 2, 'aria-label': 'Adım ' + (k + 1) + ' metni', oninput: e => { s.text = e.target.value; } }, s.text || '');
        ol.append(h('li', { class: k === this.step ? 'cur' : '' },
          h('div', { class: 'row' }, s.act ? h('span', { class: 'chip' }, s.act.type === 'wait' ? s.act.sec + ' s bekle' : (s.act.target + ': ' + (ACT_TXT[s.act.type] || s.act.type))) : h('span', { class: 'chip' }, 'açıklama'),
            !live ? h('button', { class: 'linkbtn', onclick: () => { this.gotoStep(k); } }, 'git') : null,
            h('button', { class: 'linkbtn danger', onclick: () => { steps.splice(k, 1); this.renderDrawer(); } }, 'sil')),
          ta));
      });
      if (!live) ol.append(h('li', null, h('button', { class: 'linkbtn', onclick: () => { steps.push({ text: 'Yeni açıklama' }); this.renderDrawer(); } }, '+ Açıklama adımı ekle')));
      return ol;
    },

    saveMine() {
      const c = this.c;
      if (!c.mine) { c.id = 'my-' + uid(); c.mine = true; if (!/kopya|\(benim\)/.test(c.name)) c.name = c.name + ' (benim)'; }
      const list = store.get('circuits', []);
      const data = JSON.parse(JSON.stringify(c)); data.faults = [];
      const i = list.findIndex(x => x.id === c.id);
      const rec = { id: c.id, data, updated: Date.now() };
      i >= 0 ? (list[i] = rec) : list.unshift(rec);
      if (store.set('circuits', list)) toast('“' + c.name + '” Devrelerim listesine kaydedildi.', 'ok');
      else toast('Tarayıcı kaydetmeye izin vermedi. Paylaşım koduyla yedek alın.', 'bad');
      this.titleEl.textContent = c.name; this.renderLib();
    },

    propsPanel() {
      const c = this.c, b = this.board; const wrap = h('div', { class: 'stack' });
      const field = (label, input) => h('label', { class: 'field' }, h('span', null, label), input);
      const commit = () => { b.commit(); };
      if (b.sel && b.sel.kind === 'part') {
        const p = c.parts.find(x => x.id === b.sel.id); if (!p) return wrap;
        const T = PL.TYPES[p.t];
        wrap.append(h('div', { class: 'prop-head', html: iconSvg(p.t) }, h('b', null, T.label)));
        if (T.ref) {
          const names = [...new Set(c.parts.filter(q => (p.t === 'th' || p.t === 'thno') ? (q.t === 'th' || q.t === 'thno') : (p.t === 'tno' || p.t === 'tnc') ? q.t === 'timer' : q.t === 'coil' || q.t === 'relay').map(q => q.t === 'th' || q.t === 'thno' ? q.ref : q.name))];
          const dl = h('datalist', { id: 'refs-dl' }, names.map(n => h('option', { value: n })));
          wrap.append(field('Bağlı olduğu cihaz', h('input', { id: 'prop-ref', list: 'refs-dl', value: p.ref || '', onchange: e => { p.ref = e.target.value.trim(); commit(); } })), dl,
            h('p', { class: 'small muted' }, (p.t === 'tno' || p.t === 'tnc') ? 'Zaman rölesinin adını yazın (ör. KT1).' : (p.t === 'th' || p.t === 'thno') ? 'Termik rölenin adı (ör. F2). Güç devresinde aynı ad kullanılmalı.' : 'Kontağın ait olduğu kontaktör veya röle bobininin adı (ör. K1).'));
        } else if (!T.one || p.t === 'L') {
          wrap.append(field('Ad', h('input', { id: 'prop-name', value: p.name || '', onchange: e => {
            const old = p.name; p.name = e.target.value.trim();
            if (old && (['coil', 'relay', 'timer'].includes(p.t))) c.parts.forEach(q => { if (q.ref === old) q.ref = p.name; });
            if (c.power && old) for (const k of ['main', 'rev', 'star', 'delta']) if (c.power[k] === old) c.power[k] = p.name;
            commit();
          } })));
        }
        if (/btn|sw|coil|relay|solenoid|lamp|timer/.test(p.t)) wrap.append(field('Açıklama', h('input', { id: 'prop-label', value: p.label || '', placeholder: 'ör. Start, Motor, Arıza', onchange: e => { p.label = e.target.value; commit(); } })));
        if (p.t === 'timer') {
          wrap.append(field('Süre (saniye)', h('input', { id: 'prop-preset', type: 'number', min: 0.2, max: 120, step: 0.1, value: p.preset || 3, onchange: e => { p.preset = Math.max(0.2, +e.target.value || 3); commit(); } })),
            field('Tip', h('select', { id: 'prop-mode', onchange: e => { p.mode = e.target.value; commit(); } },
              h('option', { value: 'on', selected: p.mode !== 'off' }, 'Çekmede gecikmeli (TON)'), h('option', { value: 'off', selected: p.mode === 'off' }, 'Bırakmada gecikmeli (TOF)'))));
        }
        if (p.t === 'ls' || p.t === 'lsnc') wrap.append(field('Algılayıcı', h('select', { id: 'prop-kind', onchange: e => { p.kind = e.target.value === 'pos' ? undefined : e.target.value; commit(); } },
          h('option', { value: 'pos', selected: !p.kind }, 'Sınır (konum) anahtarı'), h('option', { value: 'float', selected: p.kind === 'float' }, 'Şamandıralı seviye anahtarı'), h('option', { value: 'pressure', selected: p.kind === 'pressure' }, 'Basınç şalteri'), h('option', { value: 'temp', selected: p.kind === 'temp' }, 'Sıcaklık şalteri (termostat)'), h('option', { value: 'prox', selected: p.kind === 'prox' }, 'Endüktif (yaklaşma) sensörü'), h('option', { value: 'cap', selected: p.kind === 'cap' }, 'Kapasitif sensör kontağı'), h('option', { value: 'srr', selected: p.kind === 'srr' }, 'Sıvı seviye rölesi (elektrotlu)'))));
        if (/^(coil|relay|solenoid|timer|lamp)$/.test(p.t)) wrap.append(field('Anma gerilimi', h('select', { id: 'prop-volt', onchange: e => { p.volt = +e.target.value === 230 ? undefined : +e.target.value; commit(); } },
          h('option', { value: 230, selected: !p.volt || p.volt === 230 }, '230 V (faz-nötr)'), h('option', { value: 400, selected: p.volt === 400 }, '400 V (faz-faz)'))),
          h('p', { class: 'small muted' }, 'Anma değerinin çok üstünde gerilim verilirse bobin yanar.'));
        if (p.t === 'coil') wrap.append(h('label', { class: 'field' }, h('span', null, 'Faz koruma rölesi (FKR)'), h('input', { id: 'prop-fkr', type: 'checkbox', checked: !!p.fkr, onchange: e => { p.fkr = e.target.checked || undefined; commit(); } })));
        if (p.t === 'L') {
          const coilsL = [...new Set(c.parts.filter(q => q.t === 'coil').map(q => q.name))];
          wrap.append(field('Jeneratör start bobini', h('select', { id: 'prop-follow', onchange: e => { p.follow = e.target.value || undefined; commit(); } }, h('option', { value: '' }, '— (her zaman var)'), coilsL.map(n => h('option', { value: n, selected: p.follow === n }, n)))),
            field('Devreye girme gecikmesi (s)', h('input', { id: 'prop-delay', type: 'number', min: 0, max: 30, step: 0.5, value: p.delay || 3, onchange: e => { p.delay = Math.max(0, +e.target.value || 3); commit(); } })),
            h('p', { class: 'small muted' }, 'Adı L1, L2, L3 olan kaynaklar fazlardır; G ile başlayan jeneratör kaynağıdır. Çalıştır modunda tıklayınca o kaynak kesilir.'));
        }
        if (p.t === 'lamp') wrap.append(field('Renk', h('select', { id: 'prop-color', onchange: e => { p.color = e.target.value; commit(); } }, Object.entries(COLORS).map(([k, v]) => h('option', { value: k, selected: p.color === k }, v)))));
        wrap.append(h('div', { class: 'row' },
          !T.one ? h('button', { class: 'btn small', onclick: () => b.rotateSel() }, 'Döndür') : null,
          T.multi ? h('button', { class: 'btn small', onclick: () => { p.fl = !p.fl || undefined; commit(); } }, 'Ters çevir') : null,
          h('button', { class: 'btn small danger', onclick: () => b.deleteSel() }, 'Sil')));
        return wrap;
      }
      if (b.sel && b.sel.kind === 'wire') {
        wrap.append(h('div', { class: 'prop-head' }, h('b', null, 'Tel')), h('button', { class: 'btn small danger', onclick: () => b.deleteSel() }, 'Teli sil'));
        return wrap;
      }
      // devre ayarları
      wrap.append(h('div', { class: 'prop-head' }, h('b', null, 'Devre ayarları')),
        field('Devre adı', h('input', { id: 'c-name', value: c.name || '', onchange: e => { c.name = e.target.value; this.titleEl.textContent = c.name; } })),
        field('Açıklama', h('textarea', { id: 'c-desc', rows: 3, onchange: e => { c.desc = e.target.value; this.descEl.textContent = c.desc; } }, c.desc || '')));
      const pw = c.power || {};
      const coils = c.parts.filter(p => p.t === 'coil').map(p => p.name);
      const sel = (id, key, label) => field(label, h('select', { id, onchange: e => { c.power[key] = e.target.value; this.power.mount(this.sim); this.board.render(); this.buildPages(); } },
        h('option', { value: '' }, '—'), coils.map(n => h('option', { value: n, selected: pw[key] === n }, n))));
      const pwType = h('select', { id: 'c-power', onchange: e => {
        const v = e.target.value;
        if (v && !c.power) this.sim.setMain(false);
        c.power = v ? Object.assign({ type: v, main: coils[0] || 'K1', thermal: 'F2' }, v === 'reversing' ? { rev: coils[1] || 'K2' } : v === 'twospeed' ? { rev: coils[1] || 'K2', thermal2: 'F3' } : v === 'stardelta' ? { star: coils[1] || 'K2', delta: coils[2] || 'K3' } : v === 'autotrafo' ? { star: coils[1] || 'K1', delta: coils[2] || 'K2' } : v === 'dahlander' ? { rev: coils[1] || 'K2', star: coils[2] || 'K3', thermal2: 'F3' } : {}) : null;
        this.power.mount(this.sim); this.board.render(); this.buildPages(); this.renderDrawer();
      } }, h('option', { value: '' }, 'Yok'), h('option', { value: 'direct', selected: pw.type === 'direct' }, 'Direkt yol verme'),
        h('option', { value: 'reversing', selected: pw.type === 'reversing' }, 'İleri-geri'), h('option', { value: 'stardelta', selected: pw.type === 'stardelta' }, 'Yıldız-üçgen'),
        h('option', { value: 'twospeed', selected: pw.type === 'twospeed' }, 'İki hızlı (ayrı sargılı)'), h('option', { value: 'autotrafo', selected: pw.type === 'autotrafo' }, 'Oto trafolu yol verme'), h('option', { value: 'dahlander', selected: pw.type === 'dahlander' }, 'Dahlander (tek sargılı iki hız)'));
      wrap.append(field('Güç devresi (motor)', pwType));
      if (c.power) {
        wrap.append(sel('c-main', 'main', c.power.type === 'stardelta' ? 'Şebeke kontaktörü' : c.power.type === 'reversing' ? 'İleri kontaktörü' : c.power.type === 'twospeed' || c.power.type === 'dahlander' ? 'Düşük hız kontaktörü' : c.power.type === 'autotrafo' ? 'R (tam gerilim) kontaktörü' : 'Motor kontaktörü'));
        if (c.power.type === 'reversing') wrap.append(sel('c-rev', 'rev', 'Geri kontaktörü'));
        if (c.power.type === 'twospeed' || c.power.type === 'dahlander') wrap.append(sel('c-rev', 'rev', 'Yüksek hız kontaktörü'));
        if (c.power.type === 'dahlander') wrap.append(sel('c-star', 'star', 'Kısa devre (YY) kontaktörü'));
        if (c.power.type === 'autotrafo') wrap.append(sel('c-star', 'star', 'S (yıldız noktası) kontaktörü'), sel('c-delta', 'delta', 'T (trafo girişi) kontaktörü'));
        if (c.power.type === 'stardelta') wrap.append(sel('c-star', 'star', 'Yıldız kontaktörü'), sel('c-delta', 'delta', 'Üçgen kontaktörü'));
        wrap.append(field('Termik röle adı', h('input', { id: 'c-th', value: c.power.thermal || '', onchange: e => { c.power.thermal = e.target.value.trim(); this.power.mount(this.sim); this.board.render(); } })));
      }
      wrap.append(h('p', { class: 'small muted' }, 'Bir elemanın ayarlarını görmek için tahtada üzerine tıklayın. Kısayollar: R döndür, Del sil, Esc aracı bırak, Ctrl+Z geri al.'),
        h('div', { class: 'row wrap' },
          h('button', { class: 'btn primary', onclick: () => this.saveMine() }, 'Devrelerime kaydet'),
          h('button', { class: 'btn', onclick: () => { const d = JSON.parse(JSON.stringify(c)); d.faults = []; shareModal('Devreyi paylaş', { kind: 'circuit', data: d }); } }, 'Paylaşım kodu'),
          c.mine ? h('button', { class: 'btn danger', onclick: () => this.deleteMine() }, 'Sil') : null));
      return wrap;
    },
    deleteMine() {
      const c = this.c;
      modal('Devreyi sil', h('p', null, '“' + c.name + '” Devrelerim listesinden silinsin mi? Bu işlem geri alınamaz.'), [
        { label: 'Vazgeç' },
        { label: 'Sil', danger: true, on: () => { store.set('circuits', store.get('circuits', []).filter(x => x.id !== c.id)); this.openPreset('muhurleme'); toast('Devre silindi.'); } }]);
    },

    taskPanel() {
      const t = this.task, ts = this.taskState; const wrap = h('div', { class: 'stack' });
      wrap.append(h('div', { class: 'task-meta' }, h('span', { class: 'chip' }, 'Seviye ' + (t.level || 1)), h('span', { class: 'chip' }, this.c.faults.length + ' arıza')),
        h('p', { class: 'story-text small-text' }, this.tr(t.story)));
      if (!ts.done) {
        wrap.append(h('ol', { class: 'howto' },
          h('li', null, h('b', null, 'Çalıştır: '), 'Belirtiyi kendiniz görün.'),
          h('li', null, h('b', null, 'Ölçü aleti: '), 'İki nokta arasındaki gerilimi ölçün. Butonlar bu modda basılı kalır.'),
          h('li', null, h('b', null, 'Arızayı işaretle: '), 'Arızalı olduğunu düşündüğünüz elemana ya da tele tıklayın.')),
          h('div', { class: 'row' }, h('span', { class: 'chip' }, 'Ölçüm: ' + ts.meas), h('span', { class: 'chip' + (ts.wrong ? ' bad' : '') }, 'Yanlış işaret: ' + ts.wrong)),
          ts.hint ? h('p', { class: 'hint' }, this.tr(t.hint)) : h('button', { class: 'btn small', onclick: () => { ts.hint = true; this.renderDrawer(); } }, 'İpucu göster (yıldız düşer)'),
          this.mode !== 'mark' ? h('button', { class: 'btn primary', onclick: () => this.setMode('mark') }, 'Arızayı işaretlemeye geç') : null);
      } else {
        wrap.append(h('div', { class: 'success' }, h('div', { class: 'stars', 'aria-label': ts.stars + ' yıldız' }, '★'.repeat(ts.stars) + '☆'.repeat(3 - ts.stars)), h('b', null, 'Arıza bulundu!')),
          h('p', null, this.tr(t.explain || '')),
          h('div', { class: 'row wrap' },
            this.c.faults.length ? h('button', { class: 'btn', onclick: () => this.repair() }, 'Arızayı gider, devreyi dene') : null,
            h('button', { class: 'btn primary', onclick: () => root.Views.nextTask(t.id) }, 'Sonraki görev'),
            h('button', { class: 'btn ghost', onclick: () => root.App.go('tasks') }, 'Görev listesi')));
      }
      return wrap;
    },

    teachPanel() {
      const t = this.task || (this.task = { id: 'my-' + uid(), title: 'Yeni arıza görevi', level: 1, story: '', hint: '', explain: '' });
      const c = this.c; const wrap = h('div', { class: 'stack' });
      const field = (label, input) => h('label', { class: 'field' }, h('span', null, label), input);
      const names = c.faults.map(f => {
        const p = c.parts.find(x => x.id === f.id); const what = p ? (PL.TYPES[p.t].ref ? p.ref + ' · ' + PL.TYPES[p.t].label : p.name) : 'tel';
        return this.tr(what) + ': ' + (f.kind === 'open' ? 'açık devre' : 'yapışık / kısa devre');
      });
      wrap.append(
        h('p', { class: 'small' }, '“Arıza ekle” modunda devrede bir elemana ya da tele tıklayın. İlk tıklama açık devre (kopuk), ikinci tıklama yapışık kontak, üçüncü tıklama arızayı kaldırır.'),
        h('div', { class: 'faultlist' }, names.length ? names.map(n => h('span', { class: 'chip bad' }, n)) : h('span', { class: 'muted small' }, 'Henüz arıza eklenmedi.')),
        field('Görev başlığı', h('input', { id: 'tt-title', value: t.title, oninput: e => { t.title = e.target.value; this.titleEl.textContent = t.title; } })),
        field('Seviye', h('select', { id: 'tt-level', onchange: e => (t.level = +e.target.value) }, [1, 2, 3].map(n => h('option', { value: n, selected: t.level === n }, n + (n === 1 ? ' · kolay' : n === 2 ? ' · orta' : ' · zor'))))),
        field('Öğrencinin gördüğü belirti', h('textarea', { id: 'tt-story', rows: 3, placeholder: 'ör. Start’a basınca motor çalışıyor ama bırakınca duruyor.', oninput: e => { t.story = e.target.value; this.descEl.textContent = t.story; } }, t.story)),
        field('İpucu', h('textarea', { id: 'tt-hint', rows: 2, oninput: e => (t.hint = e.target.value) }, t.hint)),
        field('Çözüm açıklaması', h('textarea', { id: 'tt-explain', rows: 3, oninput: e => (t.explain = e.target.value) }, t.explain)),
        h('div', { class: 'row wrap' },
          h('button', { class: 'btn', onclick: () => this.tryTask() }, 'Öğrenci gibi dene'),
          h('button', { class: 'btn primary', onclick: () => this.saveTask() }, 'Görevlerime kaydet'),
          h('button', { class: 'btn', onclick: () => shareModal('Görevi paylaş', { kind: 'task', data: this.packTask() }) }, 'Paylaşım kodu')));
      return wrap;
    },
    packTask() {
      const t = this.task; const data = JSON.parse(JSON.stringify(this.c)); const faults = data.faults; data.faults = []; data.steps = [];
      return { id: t.id, title: t.title, level: t.level, story: t.story, hint: t.hint, explain: t.explain, circuitData: data, faults: faults.map(f => ({ id: f.id, kind: f.kind })) };
    },
    saveTask() {
      if (!this.c.faults.length) { toast('Önce en az bir arıza ekleyin.', 'bad'); return; }
      const pk = this.packTask(); const list = store.get('tasks', []);
      const i = list.findIndex(x => x.id === pk.id); i >= 0 ? (list[i] = pk) : list.unshift(pk);
      store.set('tasks', list) ? toast('Görev kaydedildi. Görevler sayfasında “Öğretmen görevleri” altında.', 'ok') : toast('Tarayıcı kaydetmeye izin vermedi.', 'bad');
      root.Views.renderTasks();
    },
    tryTask() {
      if (!this.c.faults.length) { toast('Önce en az bir arıza ekleyin.', 'bad'); return; }
      const pk = this.packTask(); const back = { c: JSON.parse(JSON.stringify(this.c)), task: this.task };
      this.openTask(pk);
      this.backToTeacher = back;
      toast('Öğrenci görünümü. Öğretmen ekranına dönmek için Öğretmen sayfasını kullanın.');
    },
    openTask(task) {
      const c = PL.taskCircuit(task);
      if (!c) { toast('Görev devresi bulunamadı.', 'bad'); return; }
      this.open(c, { kind: 'task', task });
    },
    openTeacher(c, task) {
      c = JSON.parse(JSON.stringify(c)); c.steps = [];
      this.open(c, { kind: 'teacher', task: task || null, mode: 'fault' });
    }
  };

  root.Lab = Lab;
})(window);
