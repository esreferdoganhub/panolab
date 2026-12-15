/* PanoLab — uygulama kabuğu ve yönlendirme */
(function (root) {
  'use strict';
  const { decode, toast } = root.UI;
  const ROUTES = { ana: 'home', ogren: 'learn', surucu: 'vfd', ges: 'ges', lab: 'lab', gorevler: 'tasks', plc: 'plc', quiz: 'quiz', ogretmen: 'teacher' };
  const HASH = Object.fromEntries(Object.entries(ROUTES).map(([k, v]) => [v, k]));

  const App = {
    init() {
      // bir modülün başlatma hatası diğerlerini durdurmasın
      const safe = (name, fn) => { try { fn(); } catch (e) { console.error('[PanoLab] ' + name + ' başlatılamadı:', e); } };
      root.Sound.init(document.getElementById('sound-btn'));
      root.Lab.init(document.getElementById('view-lab'));
      safe('Home', () => root.Home.init(document.getElementById('view-home')));
      safe('Views', () => root.Views.init());
      safe('PLC', () => root.PLC.init(document.getElementById('view-plc')));
      safe('VFD', () => root.VFD.init(document.getElementById('view-vfd')));
      safe('GES', () => root.GES.init(document.getElementById('view-ges')));
      safe('Learn', () => root.Learn.init(document.getElementById('view-learn')));
      document.querySelectorAll('[data-go]').forEach(b => b.addEventListener('click', () => this.go(b.dataset.go)));
      document.getElementById('draw-circuit').addEventListener('click', () => root.Lab.openEditor());
      document.getElementById('settings-btn').addEventListener('click', () => this.settings());
      const prevLast = root.UI.store.get('last', null);
      root.Lab.openPreset('muhurleme', { background: true });
      root.UI.store.set('last', prevLast);
      if (!prevLast) root.UI.store.set('recent', []);
      window.addEventListener('hashchange', () => this.fromHash());
      this.fromHash(true);
    },
    async fromHash(first) {
      const raw = location.hash.slice(1);
      if (raw.startsWith('kod=')) {
        try { const obj = await decode(raw); root.Views.importObj(obj); }
        catch (e) { toast('Bağlantıdaki kod açılamadı.', 'bad'); this.go('lab'); }
        return;
      }
      const v = ROUTES[raw];
      if (v) this.go(v, true);
      else if (first) this.go(root.UI.store.get('last', null) ? 'lab' : 'home', true);   // ilk ziyaret: Ana sayfa; sonra kaldığın yer
    },
    settings() {
      const { h, modal } = root.UI; const N = root.PL.Norm; const S = N.settings();
      const norm = h('select', { id: 'set-norm' },
        h('option', { value: 'iec', selected: S.norm === 'iec' }, 'TS EN IEC 81346-2 (güncel endüstriyel)'),
        h('option', { value: 'atolye', selected: S.norm === 'atolye' }, 'Atölye / MEB düzeni'));
      const view = h('select', { id: 'set-view' },
        h('option', { value: 'proje', selected: S.view !== 'renkli' }, 'Proje görünümü (siyah çizim)'),
        h('option', { value: 'renkli', selected: S.view === 'renkli' }, 'Renkli (gerilim renkleri)'));
      const protect = h('select', { id: 'set-protect' },
        h('option', { value: 'fuse', selected: S.protect !== 'mpcb' }, 'Sigorta (-F1) + termik röle (-F2)'),
        h('option', { value: 'mpcb', selected: S.protect === 'mpcb' }, 'Motor koruma şalteri (-Q1)'));
      const layout = h('select', { id: 'set-layout' },
        h('option', { value: 'split', selected: S.layout !== 'single' }, 'Ayrı paftalar (1: güç, 2: kumanda)'),
        h('option', { value: 'single', selected: S.layout === 'single' }, 'Tek pafta (güç solda, kumanda sağda)'));
      const wireNo = h('select', { id: 'set-wireno' },
        h('option', { value: '1', selected: S.wireNo !== false }, 'Göster'), h('option', { value: '0', selected: S.wireNo === false }, 'Gizle'));
      const org = h('input', { id: 'set-org', value: S.org, placeholder: 'ör. Atatürk MTAL Elektrik Bölümü' });
      const author = h('input', { id: 'set-author', value: S.author, placeholder: 'ör. Öğretmen adı' });
      const field = (l, i, note) => h('label', { class: 'field' }, h('span', null, l), i, note ? h('small', { class: 'muted' }, note) : null);
      modal('Norm ve antet ayarları', h('div', { class: 'stack' },
        field('Cihaz harf kodları', norm, 'TS EN IEC 81346-2: ana kontaktör -Q, yardımcı ve zaman rölesi -K, sinyal lambası -P. Atölye düzeni: kontaktör -K, sinyal lambası -H, zaman rölesi -K.'),
        field('Motor koruması', protect, 'Motor koruma şalterinde ayrı termik röle yoktur. Kumanda devresindeki koruma kontağı şalterin 13-14 yardımcı kontağı olur.'),
        field('Pafta düzeni', layout),
        field('Tel numaraları', wireNo, 'Birbirine bağlı her iletken grubu bir numara alır. L ve N baraları numaralanmaz.'),
        field('Açılıştaki görünüm', view),
        field('Antette kurum adı', org),
        field('Antette çizen', author),
        h('p', { class: 'small muted' }, 'Semboller TS EN 60617, bağlantı ucu numaraları EN 50005/50011/50012, pafta düzeni TS EN 61082’ye göre çizilir. Ayarlar bu tarayıcıda saklanır.')),
        [{ label: 'Vazgeç' }, { label: 'Kaydet', primary: true, on: () => {
          N.saveSettings({ norm: norm.value, view: view.value, org: org.value.trim(), author: author.value.trim(), protect: protect.value, layout: layout.value, wireNo: wireNo.value === '1' });
          root.Lab.board.showPotential = view.value === 'renkli' && root.Lab.kind !== 'task'; root.Lab.syncViewBtn();
          root.Lab.rerender(); root.UI.toast('Ayarlar uygulandı.', 'ok');
        } }]);
    },
    go(view, silent) {
      if (view !== 'lab') root.Lab.controlFullscreen?.toggle(false);
      if (view !== 'plc') root.PLC.drawingFullscreen?.toggle(false);
      document.querySelectorAll('.view').forEach(v => (v.hidden = v.id !== 'view-' + view));
      document.querySelectorAll('[data-go]').forEach(b => { const on = b.dataset.go === view; b.classList.toggle('active', on); b.setAttribute('aria-current', on ? 'page' : 'false'); });
      if (view === 'lab' && root.Lab.board) requestAnimationFrame(() => root.Lab.board.needFit && root.Lab.board.fit());
      if (view === 'teacher' && !silent) root.Views.renderTeacher();
      if (view === 'quiz' && !silent) root.Views.renderQuizList();
      if (view === 'tasks') root.Views.renderTasks();
      if (view === 'home') root.Home.render();
      if (view === 'learn' && root.Learn.onShow) root.Learn.onShow();
      if (view === 'vfd' && root.VFD.onShow) root.VFD.onShow();
      if (view === 'ges' && root.GES.onShow) root.GES.onShow();
      try { history.replaceState(null, '', '#' + HASH[view]); } catch (e) { /* çerçeve izin vermeyebilir */ }
    }
  };
  root.App = App;
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => App.init()); else App.init();
})(window);
