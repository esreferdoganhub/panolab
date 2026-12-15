/* PanoLab — GES (güneş enerjisi santrali) laboratuvarı
   Bölümler: Ders (7 kart) · Laboratuvar (canlı şema + dizi tasarımı) · Görevler (11 görev).
   Hesap çekirdeği (model) arayüzden ayrıdır: GES._m ile dışarıdan sınanabilir. */
(function (root) {
  'use strict';
  const { h, store, toast } = root.UI;

  /* ================= HESAP ÇEKİRDEĞİ ================= */
  // Jenerik 400 W'lık panel (STC: 25 °C, 1000 W/m²)
  const P = { voc: 41.5, vmp: 34.5, isc: 12.2, imp: 11.6, pmax: 400, kv: -0.27, ki: 0.05 };
  // Jenerik 5 kW'lık, tek fazlı, 1 veya 2 MPPT girişli evirici
  const INV = { pac: 5000, maxDc: 600, mpptMin: 150, mpptMax: 500, start: 180, maxI: 16, vac: 230, effMax: 0.975 };
  const SHADE = [1, 0.6, 0.25];                 // gölge: akımı sınırlayan ışınım oranı
  const SHADE_N = ['Gölge yok', 'Hafif gölge', 'Yoğun gölge'];
  const ORI = [1, 0.85];                        // B senaryosu: doğu çatı / batı çatı (batı eğim-yön kaybı)
  const SUN_HOURS = 5;                          // günlük tahmin için kaba kabul

  const fmt = (x, d = 1) => Number(x).toFixed(d).replace('.', ',');
  const tf = T => 1 + (T - 25) * P.kv / 100;                       // gerilimin sıcaklık çarpanı
  const tfI = T => 1 + (T - 25) * P.ki / 100;                      // akımın sıcaklık çarpanı
  const irrV = g => (g <= 0 ? 0 : g < 5 ? 0.735 * g / 5 : Math.min(1, 1 + 0.05 * Math.log(g / 1000)));  // gerilimin ışınımla (logaritmik) küçük değişimi

  function stringPoint(n, g, T) {
    const f = irrV(g), t = tf(T), c = g / 1000 * tfI(T);
    return { voc: n * P.voc * t * f, vmp: n * P.vmp * t * f, isc: P.isc * c, imp: P.imp * c };
  }

  // Bir MPPT girişinin çalışma noktası (dizi eviriciye bağlıyken)
  function mpptPoint(sp) {
    if (sp.voc < INV.start) return { mode: 'wait', v: sp.voc, i: 0, p: 0, note: 'Gerilim başlama gerilimi altında' };
    let v = sp.vmp, i = sp.imp, note = '';
    if (v > INV.mpptMax) { v = INV.mpptMax; note = 'MPPT üst sınırında çalışıyor'; }
    else if (v < INV.mpptMin) {
      v = INV.mpptMin; i = sp.imp * Math.max(0, (sp.voc - v) / (sp.voc - sp.vmp));
      note = 'MPPT alt sınırında çalışıyor, verim düşük';
    }
    if (i > INV.maxI) { i = INV.maxI; note = 'Giriş akımı 16 A ile sınırlandı'; }
    return { mode: 'run', v, i, p: v * i, note };
  }

  const effAt = pdc => { const x = pdc / INV.pac; return x <= 0 ? 0 : INV.effMax * (1 - 0.06 * Math.exp(-x * 20)); };

  function freshState(powered = true) {
    const mk = n => ({ n, q1: powered, f2: powered, rev: false, shade: 0 });
    return { scen: 'A', G: 1000, T: 25, ac: powered, grid: true, strs: [mk(10), mk(6)] };
  }

  // Tüm sistemin anlık durumu
  function evaluate(s) {
    const multi = s.scen === 'B';
    const list = multi ? s.strs : [s.strs[0]];
    const ins = list.map((st, i) => {
      const gEff = s.G * (multi ? ORI[i] : 1) * SHADE[multi ? st.shade : 0];
      const sp = stringPoint(st.n, gEff, s.T);
      return { st, sp, gEff, conn: st.q1 && st.f2, mode: 'open', v: 0, i: 0, p: 0, note: '', flow: false };
    });
    const conn = ins.filter(x => x.conn);
    let state;
    const pol = conn.find(x => x.st.rev && x.sp.voc >= 20);
    const ov = conn.find(x => !x.st.rev && x.sp.voc > INV.maxDc);
    if (pol) state = { kind: 'fault', code: 'POL', title: 'Arıza: ters polarite', short: 'ARIZA' };
    else if (ov) state = { kind: 'fault', code: 'OV', title: 'Arıza: aşırı DC gerilim', short: 'ARIZA', voc: ov.sp.voc };
    else if (!conn.length) state = { kind: 'fault', code: 'DCOPEN', title: 'Arıza: DC giriş yok', short: 'ARIZA' };
    else if (!s.grid || !s.ac) state = { kind: 'fault', code: 'GRID', title: 'Arıza: şebeke yok', short: 'ARIZA' };
    else if (!conn.some(x => x.sp.voc >= INV.start)) state = { kind: 'wait', code: 'LOW', title: 'Bekliyor: düşük DC gerilim', short: 'BEKLİYOR' };
    else state = { kind: 'run', code: 'RUN', title: 'Üretiyor', short: 'ÜRETİYOR' };

    ins.forEach(x => {
      if (!x.conn) { x.mode = 'open'; return; }
      if (state.kind === 'run') Object.assign(x, mpptPoint(x.sp));
      else { x.mode = 'idle'; x.v = x.sp.voc; }
    });
    const pdc = state.kind === 'run' ? ins.reduce((a, x) => a + x.p, 0) : 0;
    const eff = effAt(pdc);
    const pacRaw = pdc * eff;
    const pac = Math.min(pacRaw, INV.pac);
    ins.forEach(x => { x.flow = state.kind === 'run' && x.p > 0; });
    return {
      ins, state, pdc, eff: pdc > 0 ? eff : 0, pac, clipped: pacRaw > INV.pac,
      iac: pac / INV.vac, yieldDay: pac / 1000 * SUN_HOURS, multi
    };
  }

  // Dizi tasarımı: en kötü soğuk (−10 °C) ve en kötü sıcak (70 °C) koşulları
  function design(n, np) {
    const vocCold = n * P.voc * tf(-10), vmpCold = n * P.vmp * tf(-10), vmpHot = n * P.vmp * tf(70);
    const iHot = np * P.isc * tfI(70);
    return [
      { id: 'voc', ok: vocCold <= INV.maxDc, val: vocCold, title: 'Soğukta Voc ≤ ' + INV.maxDc + ' V (evirici maks. DC)',
        calc: n + ' × ' + fmt(P.voc) + ' × (1 + (−10 − 25) × (−0,27) / 100) = ' + fmt(vocCold, 0) + ' V',
        why: 'Soğuk sabah panel gerilimi yükselir; evirici boştayken dizinin tam Voc değerini görür. Sınırı aşarsa giriş devreleri hasar görebilir.' },
      { id: 'min', ok: vmpHot >= INV.mpptMin, val: vmpHot, title: 'Sıcakta Vmp ≥ ' + INV.mpptMin + ' V (MPPT alt sınırı)',
        calc: n + ' × ' + fmt(P.vmp) + ' × (1 + (70 − 25) × (−0,27) / 100) = ' + fmt(vmpHot, 0) + ' V',
        why: 'Sıcak öğlen gerilim düşer; MPPT aralığının altına inen dizi evirici tarafından verimli izlenemez.' },
      { id: 'start', ok: vmpHot >= INV.start, val: vmpHot, title: 'Sıcakta Vmp ≥ ' + INV.start + ' V (başlama gerilimi)',
        calc: fmt(vmpHot, 0) + ' V ≥ ' + INV.start + ' V ?',
        why: 'Güvenli tarafta kalmak için çalışma gerilimini (Vmp) başlama gerilimiyle kıyaslıyoruz; gerilim bunun altına inerse evirici devreden çıkabilir.' },
      { id: 'max', ok: vmpCold <= INV.mpptMax, val: vmpCold, title: 'Soğukta Vmp ≤ ' + INV.mpptMax + ' V (MPPT üst sınırı)',
        calc: n + ' × ' + fmt(P.vmp) + ' × 1,0945 = ' + fmt(vmpCold, 0) + ' V',
        why: 'Soğukta çalışma noktası da yükselir; MPPT aralığının üstüne çıkarsa maksimum güç noktası izlenemez, güç kırpılır.' },
      { id: 'i', ok: iHot <= INV.maxI, val: iHot, title: 'Akım ≤ ' + INV.maxI + ' A (MPPT başına)',
        calc: np + ' × ' + fmt(P.isc) + ' × (1 + 45 × 0,05 / 100) = ' + fmt(iHot, 1) + ' A',
        why: 'Paralel dizilerde akımlar toplanır. Bir MPPT girişine bağlanan toplam kısa devre akımı evirici sınırını aşmamalı.' }
    ];
  }
  function validRange(np) {
    let lo = null, hi = null;
    for (let n = 1; n <= 30; n++) if (design(n, np).every(c => c.ok)) { if (lo == null) lo = n; hi = n; }
    return lo == null ? null : { lo, hi };
  }

  // PV eğrisi (tek panel): I(V) = Isc · (1 − e^((V − Voc)/b)), b STC'de Imp'i verecek şekilde
  const IV_B = (P.voc - P.vmp) / -Math.log(1 - P.imp / P.isc);
  function pvCurve(g, T) {
    const voc = P.voc * irrV(g) * tf(T), isc = P.isc * g / 1000 * tfI(T), pts = [];
    let best = { v: 0, p: 0 };
    for (let k = 0; k <= 80; k++) {
      const v = voc * k / 80, i = Math.max(0, isc * (1 - Math.exp((v - voc) / IV_B))), p = v * i;
      pts.push({ v, i, p }); if (p > best.p) best = { v, p, i };
    }
    return { pts, best, voc, isc };
  }

  /* ================= DURUM ================= */
  const TABS = [['ders', 'Ders'], ['lab', 'Laboratuvar'], ['gorev', 'Görevler']];
  const S = Object.assign(freshState(false), {
    tab: 'ders', lesson: 0, taskId: null, openQ: null, met: {}, wrong: {},
    lcd: 0, lcdT: 0, kwh: 0, dn: 8, dnp: 1
  });
  { const t = store.get('gesTab', 'ders'); if (TABS.some(x => x[0] === t)) S.tab = t; }
  const stars = () => store.get('gesStars', {}) || {};
  let refs = {};
  let timer = null;

  /* ================= GÖREVLER ================= */
  const resetTo = mut => (state = S) => { Object.assign(state, freshState()); if (mut) mut(state); };
  const TASKS = [
    { id: 'basla', title: 'Üretimi başlat', live: true,
      desc: 'DC ayırıcı Q1 ve DC sigorta F2 açıkken eviriciye enerji gelmez. İkisini kapatıp üretimi başlat.',
      setup: resetTo(s => { s.G = 800; s.strs[0].q1 = false; s.strs[0].f2 = false; }),
      cond: 'Q1 ve F2 kapalı (iletimde) olsun ve evirici ÜRETİYOR durumuna geçsin.',
      check: (E, s) => s.scen === 'A' && s.strs[0].q1 && s.strs[0].f2 && E.state.kind === 'run',
      q: { t: 'DC hat sigortasının (F2) temel görevi nedir?', o: ['Gerilimi yükseltmek', 'Şebeke frekansını sabitlemek', 'Aşırı akımda devreyi keserek kabloyu ve cihazları korumak', 'Panelleri soğutmak'], a: 2,
        hint: 'Sigorta, belirli bir akımın üstünde eriyip devreyi açan koruma elemanıdır.',
        ex: 'Sigorta, aşırı akımda eriyerek devreyi açar. Böylece kablo ve cihazlar ısınıp zarar görmez.' } },
    { id: 'isinim', title: 'Işınım 400 W/m²\'ye düşünce', live: true,
      desc: 'Hava bulutlanıyor. Işınım kaydırıcısını 400 W/m² civarına getir ve DC gücün nasıl değiştiğini oku.',
      setup: resetTo(),
      cond: 'Işınımı 380–420 W/m² aralığına indir; evirici üretmeye devam etsin.',
      check: (E, s) => s.G >= 380 && s.G <= 420 && E.state.kind === 'run',
      q: { t: 'Işınım 1000\'den 400 W/m²\'ye inince DC güç yaklaşık nasıl değişir?', o: ['Hemen hemen aynı kalır', 'Tam yarıya iner', 'Yaklaşık %40\'ına (biraz daha aşağı) iner', 'Sıfıra düşer'], a: 2,
        hint: 'Akım ışınımla orantılı değişir, gerilim ise çok az etkilenir.',
        ex: 'Akım ışınımla orantılı düşer (11,6 A → yaklaşık 4,6 A); gerilim yalnızca birkaç yüzde azalır. Güç %38 civarına iner.' } },
    { id: 'soguk', title: 'Soğuk sabah, kaç panel?', live: true,
      desc: 'Kış sabahı −10 °C. 16 panel evirici sınırını aşıyor. Panel sayısını güvenli değere indir.',
      setup: resetTo(s => { s.T = -10; s.strs[0].n = 16; }),
      cond: 'Sıcaklık −10 °C iken panel sayısını azaltıp eviricinin hatasız ÜRETMESİNİ sağla.',
      check: (E, s) => s.scen === 'A' && s.T <= -9 && s.G >= 800 && E.state.kind === 'run',
      q: { t: '−10 °C\'de, Voc ≤ 600 V koşuluyla en fazla kaç panel seri bağlanabilir?', o: ['12', '14', '13', '16'], a: 2,
        hint: '600 / (41,5 × 1,0945) değerini hesapla, küsuratı aşağı yuvarla.',
        ex: '41,5 × 1,0945 ≈ 45,4 V/panel. 600 / 45,4 ≈ 13,2 → en çok 13 panel. 14 panel 636 V verir.' } },
    { id: 'sicak', title: 'Sıcak öğlen alt sınırı', live: true,
      desc: '70 °C panel sıcaklığında gerilim düşer. Az panelli dizi başlama gerilimine ulaşamaz. Alt sınırı sağlayan sayıyı bul.',
      setup: resetTo(s => { s.T = 70; s.strs[0].n = 4; }),
      cond: 'T ≥ 65 °C iken dizinin Vmp değeri en az 180 V olsun ve evirici ÜRETSİN.',
      check: (E, s) => s.scen === 'A' && s.T >= 65 && s.G >= 800 && E.state.kind === 'run' && E.ins[0].sp.vmp >= INV.start,
      q: { t: '70 °C\'de 6 panelli dizinin Vmp değeri yaklaşık kaç volttur?', o: ['207 V', '150 V', '218 V', '182 V'], a: 3,
        hint: '6 × 34,5 × (1 + (70 − 25) × (−0,27) / 100)',
        ex: 'Çarpan 0,8785; 6 × 34,5 × 0,8785 ≈ 182 V. Başlama gerilimi 180 V olduğundan 6 panel sıcakta sınırda geçer, 5 panel geçmez.' } },
    { id: 'sigorta', title: 'DC sigorta atmış: arızayı bul', live: true,
      desc: 'Güneş var ama evirici üretmiyor, PV gerilimi 0 V görünüyor. Sorunu bul, gider.',
      setup: resetTo(s => { s.G = 900; s.strs[0].f2 = false; }),
      cond: 'F2\'yi geri yerine koy (kapat) ve eviricinin ÜRETMESİNİ sağla.',
      check: (E, s) => s.scen === 'A' && s.strs[0].f2 && s.strs[0].q1 && E.state.kind === 'run',
      q: { t: 'Gerçek sahada DC sigorta atmışsa en doğru yaklaşım hangisidir?', o: ['Daha yüksek akımlı sigorta takmak', 'Sigortayı bir iletkenle köprülemek', 'Eviriciyi yeniden başlatmak yeterlidir', 'Önce nedeni araştırmak (kısa devre, nem, hasarlı kablo), sonra aynı değerde sigorta takmak'], a: 3,
        hint: 'Sigorta bir belirtidir; nedeni ortadan kalkmadan yenisi de atar.',
        ex: 'Sigorta aşırı akım nedeniyle atar. Büyüğünü takmak ya da köprülemek kabloyu korumasız bırakır. Neden bulunur, aynı değerde (gPV tipi) sigorta takılır.' } },
    { id: 'sebeke', title: 'Şebeke gidince evirici neden durur?', live: true,
      desc: 'Şebekeyi kes ve eviricinin tepkisini izle. Paneller hâlâ gerilimli olduğu halde evirici neden enerji vermiyor?',
      setup: resetTo(s => { s.G = 900; }),
      cond: 'Şebekeyi YOK yap ve eviricinin "şebeke yok" durumuna geçtiğini gör.',
      check: (E, s) => !s.grid && E.state.code === 'GRID',
      q: { t: 'Şebeke kesilince evirici neden enerji vermeyi keser?', o: ['Paneller şebekeye bağlı olmadan bozulur', 'Ada oluşumunu önlemek için: hatta çalışan personelin beklenmedik gerilimle karşılaşmaması gerekir', 'DC sigorta attığı için', 'Evirici aşırı ısındığı için'], a: 1,
        hint: 'Hatta onarım yapan kişiyi düşün.',
        ex: 'Buna ada oluşumunu önleme (anti-islanding) denir. Evirici şebekeyi göremezse çıkışını keser; böylece kapalı sanılan hatta gerilim vermez.' } },
    { id: 'golge', title: 'Gölgeli dizi ve MPPT', live: true,
      desc: 'Önce "B · İki MPPT" senaryosuna geç (batı çatı zaten yoğun gölgeli). Sonra iki dizinin gücünü karşılaştır; tablonun altındaki "tek MPPT" karşılaştırmasını da oku.',
      setup: resetTo(s => { s.G = 900; s.strs[1].shade = 2; }),
      cond: 'İki MPPT\'li senaryoda batı dizisi yoğun gölgeliyken iki dizi de üretsin.',
      check: (E, s) => s.scen === 'B' && s.strs[1].shade === 2 && E.state.kind === 'run' && E.ins[0].p > 0 && E.ins[1].p > 0,
      q: { t: 'Gölgelenen dizi neden doğu dizisinin gücünü düşürmedi?', o: ['Gölge sadece AC tarafını etkiler', 'Doğu panelleri daha kalitelidir', 'Her MPPT girişi kendi dizisinin en verimli noktasını ayrı arar', 'Gölge hiçbir zaman güç kaybettirmez'], a: 2,
        hint: 'Her giriş ayrı bir izleyici gibi çalışır.',
        ex: 'İki bağımsız MPPT girişi var; gölgeli dizi kendi çalışma noktasına oturur, diğer dizi ise tam gücünde kalır. Aynı paneller tek girişe seri bağlansa akım en zayıf panele göre sınırlanırdı.' } },
    { id: 'polarite', title: 'Polarite ters bağlanırsa', live: true,
      desc: 'Dizinin + ve − uçlarını eviriciye ters bağla ve eviricinin tepkisini gör.',
      setup: resetTo(s => { s.G = 900; }),
      cond: 'Polariteyi TERS yap; evirici "ters polarite" arızası göstersin.',
      check: (E, s) => s.strs[0].rev && E.state.code === 'POL',
      q: { t: 'Dizi ters polaritede bağlandığı fark edilirse ne yapılmalı?', o: ['Evirici koruyor, çalıştırmaya devam edilir', 'Önce DC ayırıcı açılır, kablolar gerilimsiz hâlde doğru bağlanıp ölçüm yapılır', 'Sigorta daha büyük seçilir', 'Panel sayısı artırılır'], a: 1,
        hint: 'DC hat yük altında ve güneşte gerilimlidir.',
        ex: 'DC ayırıcı eviriciyi PV dizisinden ayırır. Güneş alan dizinin kendi uçlarında gerilim kalabilir. Bağlantıya müdahale üreticinin güvenli izolasyon ve ölçüm prosedürüne göre yapılır.' } },
    { id: 'ac', title: 'AC otomat açık', live: true,
      desc: 'Evirici çıkışındaki AC otomat açıkken ne olur? Kapatarak üretimi geri getir.',
      setup: resetTo(s => { s.ac = false; }),
      cond: 'AC otomatı kapat ve eviricinin ÜRETMESİNİ sağla.',
      check: (E, s) => s.ac && s.grid && E.state.kind === 'run',
      q: { t: 'AC otomat açıkken evirici neden üretmez?', o: ['Panel gerilimi düştüğü için', 'Şebeke ile bağlantısı kesildiğinden şebekeyi göremez ve enerjiyi bırakacak yeri yoktur', 'Sayaç hatalı olduğu için', 'MPPT bozulduğu için'], a: 1,
        hint: 'Evirici enerjiyi nereye verecek?',
        ex: 'Evirici şebeke gerilimini göremez, bu yüzden güvenlik gereği çıkışı kapalı tutar. DC tarafta gerilim vardır ama üretim yoktur.' } },
    { id: 'quiz14', title: 'Soğukta 14 panel', live: false,
      desc: '14 panelli dizi 25 °C\'de güvenli görünür. Soğuk sabah gerçekten güvenli mi?',
      q: { t: 'Bir paneli 41,5 V Voc ile 14 panel seri bağladık (25 °C\'de 581 V). −10 °C\'de dizi Voc\'u yaklaşık kaç volttur?', o: ['581 V', '415 V', '600 V', '636 V'], a: 3,
        hint: '581 × (1 + (−10 − 25) × (−0,27) / 100)',
        ex: 'Çarpan 1,0945 olduğundan 581 × 1,0945 ≈ 636 V. Evirici sınırı 600 V olduğundan bu dizi soğukta tehlikelidir.' } },
    { id: 'paralel', title: 'İki paralel dizi', live: false,
      desc: 'Tasarım aracında "2 paralel dizi" seçeneğini dene, sonra soruyu yanıtla.',
      q: { t: 'Tek bir MPPT girişine iki dizi paralel bağlanırsa neden sorun çıkar?', o: ['Gerilimler toplanır, 600 V aşılır', 'Akımlar toplanır: yaklaşık 25 A, giriş sınırı olan 16 A\'i aşar', 'Evirici MPPT kullanamaz', 'Panel gücü yarıya düşer'], a: 1,
        hint: 'Paralelde hangi büyüklük toplanır?',
        ex: 'Paralelde gerilim aynı kalır, akımlar toplanır: 2 × 12,2 A ≈ 24,4 A (sıcakta daha da yüksek). Girişin 16 A sınırı aşılır.' } }
  ];
  const MAXSTAR = TASKS.length * 3;

  /* ================= ÇİZİM YARDIMCILARI ================= */
  const svgT = (x, y, txt, cls, anchor) => '<text x="' + x + '" y="' + y + '" class="' + (cls || 'ges-t') + '"' + (anchor ? ' text-anchor="' + anchor + '"' : '') + '>' + txt + '</text>';

  function wire(x, y1, y2, kind, live, flow, swap) {
    const a = kind === 'dc' ? (swap ? 'n' : 'p') : 'l', b = kind === 'dc' ? (swap ? 'p' : 'n') : 'nn';
    const d = live ? '' : ' ges-dead';
    return '<line x1="' + (x - 4.5) + '" x2="' + (x - 4.5) + '" y1="' + y1 + '" y2="' + y2 + '" class="ges-w ges-w-' + a + d + '"/>' +
      '<line x1="' + (x + 4.5) + '" x2="' + (x + 4.5) + '" y1="' + y1 + '" y2="' + y2 + '" class="ges-w ges-w-' + b + d + '"/>' +
      (flow ? '<line x1="' + x + '" x2="' + x + '" y1="' + y1 + '" y2="' + y2 + '" class="ges-flow"/>' : '');
  }
  function swSym(cx, y, closed) {
    return '<circle cx="' + cx + '" cy="' + (y - 12) + '" r="3.5" class="ges-term"/><circle cx="' + cx + '" cy="' + (y + 12) + '" r="3.5" class="ges-term"/>' +
      (closed ? '<line x1="' + cx + '" y1="' + (y + 12) + '" x2="' + cx + '" y2="' + (y - 12) + '" class="ges-blade"/>'
        : '<line x1="' + cx + '" y1="' + (y + 12) + '" x2="' + (cx + 11) + '" y2="' + (y - 8) + '" class="ges-blade open"/>');
  }
  function fuseSym(cx, y, ok) {
    return '<rect x="' + (cx - 7) + '" y="' + (y - 12) + '" width="14" height="24" rx="2" class="ges-fuse' + (ok ? '' : ' blown') + '"/>' +
      (ok ? '<line x1="' + cx + '" y1="' + (y - 12) + '" x2="' + cx + '" y2="' + (y + 12) + '" class="ges-blade"/>'
        : '<path d="M' + cx + ' ' + (y - 12) + ' L' + cx + ' ' + (y - 3) + ' M' + (cx - 4) + ' ' + (y - 1) + ' L' + (cx + 4) + ' ' + (y + 1) + ' M' + cx + ' ' + (y + 4) + ' L' + cx + ' ' + (y + 12) + '" class="ges-blade open"/>');
  }
  function spdSym(cx, y) {
    return '<line x1="' + cx + '" y1="' + y + '" x2="' + (cx + 20) + '" y2="' + y + '" class="ges-thin"/>' +
      '<rect x="' + (cx + 20) + '" y="' + (y - 10) + '" width="22" height="20" rx="2" class="ges-spd"/>' +
      '<path d="M' + (cx + 27) + ' ' + (y - 5) + ' L' + (cx + 35) + ' ' + y + ' L' + (cx + 27) + ' ' + y + ' L' + (cx + 35) + ' ' + (y + 5) + '" class="ges-thin"/>' +
      '<path d="M' + (cx + 31) + ' ' + (y + 10) + ' v6 M' + (cx + 24) + ' ' + (y + 16) + ' h14 M' + (cx + 27) + ' ' + (y + 19) + ' h8" class="ges-thin"/>';
  }
  const hit = (x, y, w, h_, sw, label) => '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h_ + '" class="ges-hit" data-sw="' + sw + '"><title>' + label + '</title></rect>';

  function colSVG(i, cx, E, s) {
    const x = E.ins[i], st = x.st, multi = E.multi;
    const pr = multi ? 6 : 8, pw = multi ? 26 : 36, ph = multi ? 20 : 24, n = st.n;
    const rowW = Math.min(n, pr) * (pw + 2) - 2, x0 = Math.round(cx - rowW / 2);
    const level = Math.min(1, x.gEff / 1000), op = (0.15 + 0.75 * level).toFixed(2);
    const shN = multi ? Math.round(n * [0, 1 / 3, 2 / 3][st.shade]) : 0;
    let o = '';
    // başlık
    if (multi) { o += svgT(cx, 14, (i ? 'Batı' : 'Doğu') + ' · ' + n + ' panel', 'ges-t ges-b', 'middle'); o += svgT(cx, 30, 'Voc ' + fmt(x.sp.voc, 0) + ' V', 'ges-tm', 'middle'); }
    else { o += svgT(cx, 14, n + ' panel · ' + fmt(n * P.pmax / 1000, 1) + ' kWp', 'ges-t ges-b', 'middle'); o += svgT(cx, 30, 'Voc ' + fmt(x.sp.voc, 0) + ' V · Vmp ' + fmt(x.sp.vmp, 0) + ' V', 'ges-tm', 'middle'); }
    // paneller
    for (let k = 0; k < n; k++) {
      const px = x0 + (k % pr) * (pw + 2), py = 40 + Math.floor(k / pr) * (ph + 3);
      o += '<rect x="' + px + '" y="' + py + '" width="' + pw + '" height="' + ph + '" rx="2" class="ges-pv" fill-opacity="' + op + '"/>';
      o += '<line x1="' + (px + pw / 2) + '" y1="' + py + '" x2="' + (px + pw / 2) + '" y2="' + (py + ph) + '" class="ges-pvl"/>';
      if (k >= n - shN) o += '<rect x="' + px + '" y="' + py + '" width="' + pw + '" height="' + ph + '" rx="2" class="ges-shade"/>';
    }
    const vo = x.sp.voc > 5, f = x.flow, rev = st.rev;
    o += wire(cx, 118, 148, 'dc', vo, f);
    o += wire(cx, 172, 200, 'dc', vo && st.q1, f);
    o += wire(cx, 224, 300, 'dc', vo && x.conn, f, rev);
    o += swSym(cx, 160, st.q1) + fuseSym(cx, 212, st.f2) + spdSym(cx, 258);
    o += svgT(cx + 48, 262, 'SPD', 'ges-ts');
    const nm = multi ? (i ? 'B' : 'A') : '';
    o += svgT(cx + 16, 158, multi ? 'Q1' + nm : 'Q1 · DC ayırıcı', 'ges-t ges-b');
    o += svgT(cx + 16, 174, st.q1 ? 'KAPALI' : 'AÇIK', st.q1 ? 'ges-ok' : 'ges-bad');
    o += svgT(cx + 16, 210, multi ? 'F2' + nm : 'F2 · DC sigorta', 'ges-t ges-b');
    o += svgT(cx + 16, 226, st.f2 ? 'TAKILI' : 'DEVRE DIŞI', st.f2 ? 'ges-ok' : 'ges-bad');
    if (rev) o += svgT(cx + 8, 292, 'TERS ⚠', 'ges-bad ges-b');
    const hw = Math.min(104, 340 - (cx - 18));
    o += hit(cx - 18, 142, hw, 36, 'q1:' + i, 'Q1 DC ayırıcıyı aç/kapat') + hit(cx - 18, 194, hw, 36, 'f2:' + i, 'F2 sigortayı sağlam/atmış yap');
    return o;
  }

  function diagram(s, E) {
    const cols = E.multi ? [85, 255] : [170];
    const sheet = root.PL.Norm.diagramSheet(340, 644, 'ges', E.multi ? 'Çift MPPT çatı sistemi' : 'Tek dizi çatı sistemi', 'GES tek hat şeması');
    let o = sheet.bg;
    cols.forEach((cx, i) => { o += colSVG(i, cx, E, s); });
    // evirici
    const k = E.state.kind;
    o += '<rect x="15" y="300" width="310" height="120" rx="8" class="ges-inv ges-inv-' + k + '"/>';
    cols.forEach((cx, i) => { o += '<circle cx="' + cx + '" cy="300" r="4" class="ges-term"/>' + svgT(cx, 318, E.multi ? 'MPPT ' + (i + 1) : 'MPPT', 'ges-ts', 'middle'); });
    o += svgT(170, 346, 'EVİRİCİ 5 kW', 'ges-t ges-b ges-big', 'middle');
    o += svgT(170, 372, E.state.short, 'ges-st-' + k + ' ges-b ges-big', 'middle');
    o += svgT(170, 398, 'DC ' + fmt(E.pdc / 1000, 2) + ' kW → AC ' + fmt(E.pac / 1000, 2) + ' kW', 'ges-tm', 'middle');
    // AC zinciri
    const gridOn = s.grid, acf = E.pac > 0;
    o += '<circle cx="170" cy="420" r="4" class="ges-term"/>';
    o += wire(170, 424, 450, 'ac', gridOn && s.ac, acf);
    o += wire(170, 474, 536, 'ac', gridOn, acf);
    o += wire(170, 564, 592, 'ac', gridOn, acf);
    o += swSym(170, 462, s.ac) + spdSym(170, 510);
    o += svgT(186, 460, 'Q2 · AC otomat', 'ges-t ges-b');
    o += svgT(186, 476, s.ac ? 'KAPALI' : 'AÇIK', s.ac ? 'ges-ok' : 'ges-bad');
    o += svgT(216, 514, 'SPD', 'ges-ts');
    o += '<rect x="150" y="536" width="40" height="28" rx="3" class="ges-meter"/>' + svgT(170, 555, 'kWh', 'ges-tm', 'middle');
    o += svgT(198, 546, 'Çift yönlü', 'ges-ts') + svgT(198, 560, 'sayaç', 'ges-ts');
    // şebeke
    o += '<path d="M150 596 L170 610 L190 596 M170 596 V628 M156 616 H184" class="ges-grid"/>';
    o += svgT(200, 606, 'ŞEBEKE 230 V', 'ges-t ges-b');
    o += svgT(200, 624, s.grid ? 'VAR' : 'YOK', s.grid ? 'ges-ok' : 'ges-bad');
    o += hit(145, 466 - 22, 190, 40, 'q2', 'AC otomatı aç/kapat') + hit(140, 590, 200, 46, 'grid', 'Şebekeyi var/yok yap');
    return `<svg viewBox="${sheet.viewBox}" role="img" aria-label="Çatı GES şeması" class="ges-svg">${o}</svg>`;
  }

  /* ================= YARDIMCI ARAYÜZ ================= */
  function slider(min, max, step, val, oninput, label) {
    return h('input', { type: 'range', class: 'ges-range', min, max, step, value: val, 'aria-label': label, oninput: e => oninput(+e.target.value) });
  }
  const starTxt = n => '★'.repeat(n) + '☆'.repeat(3 - n);

  /* ================= DERS ================= */
  function lessonCards() {
    return [
      { t: 'Güneş paneli ve etiket değerleri', k: 'Temel', body: () => {
        const rows = [
          ['Voc', 'Açık devre gerilimi', 'Uçlar boştayken ölçülen en yüksek gerilim.', fmt(P.voc) + ' V'],
          ['Isc', 'Kısa devre akımı', 'Uçlar kısa devre edilince akan en yüksek akım.', fmt(P.isc) + ' A'],
          ['Vmp', 'Maksimum güç noktası gerilimi', 'Panelin en çok güç verdiği gerilim.', fmt(P.vmp) + ' V'],
          ['Imp', 'Maksimum güç noktası akımı', 'Aynı noktadaki akım.', fmt(P.imp) + ' A'],
          ['Pmax', 'Tepe güç', 'Vmp × Imp = ' + fmt(P.vmp) + ' × ' + fmt(P.imp) + ' ≈ 400 W.', '400 W']
        ];
        return h('div', { class: 'stack' },
          h('p', null, 'Fotovoltaik (PV) panel, ışığı doğrudan doğru akıma çevirir. Etiketteki değerler STC denen standart koşulda ölçülür: hücre sıcaklığı 25 °C, ışınım 1000 W/m².'),
          h('div', { class: 'ges-defs' }, rows.map(r => h('div', { class: 'ges-def' },
            h('b', { class: 'ges-sym' }, r[0]), h('div', null, h('b', null, r[1]), h('div', { class: 'muted small' }, r[2])), h('span', { class: 'ges-val' }, r[3])))),
          h('p', { class: 'muted' }, 'Çatıda koşullar hiçbir zaman STC değildir. Akım ışınımla neredeyse orantılı değişir; gerilim ise özellikle sıcaklıkla değişir. Bu yüzden panel, etiketindeki gücü çoğu zaman vermez. Bu laboratuvarda jenerik 400 W\'lık bir panel kullanılır.'));
      } },
      { t: 'Seri ve paralel bağlantı', k: 'Dizi (string)', body: () => {
        let mode = 'seri', n = 6;
        const out = h('div', { class: 'ges-calc' });
        const nOut = h('b', { class: 'ges-val' });
        const draw = () => {
          const v = mode === 'seri' ? n * P.vmp : P.vmp, i = mode === 'seri' ? P.imp : n * P.imp;
          nOut.textContent = n + ' panel';
          out.replaceChildren(
            h('div', null, 'Gerilim', h('b', null, fmt(v, 1) + ' V'), h('span', { class: 'muted small' }, mode === 'seri' ? n + ' × 34,5 (toplanır)' : '34,5 (aynı kalır)')),
            h('div', null, 'Akım', h('b', null, fmt(i, 1) + ' A'), h('span', { class: 'muted small' }, mode === 'seri' ? '11,6 (aynı kalır)' : n + ' × 11,6 (toplanır)')),
            h('div', null, 'Güç', h('b', null, fmt(v * i, 0) + ' W'), h('span', { class: 'muted small' }, 'V × I (ikisinde de aynı)')));
        };
        const seg = h('div', { class: 'seg' }, ['seri', 'paralel'].map(m => h('button', { type: 'button', class: m === mode ? 'active' : '', onclick: e => { mode = m; seg.querySelectorAll('button').forEach(b => b.classList.toggle('active', b === e.target)); draw(); } }, m === 'seri' ? 'Seri' : 'Paralel')));
        draw();
        return h('div', { class: 'stack' },
          h('p', null, h('b', null, 'Seri: '), 'panelin + ucu bir sonrakinin − ucuna bağlanır. Aynı akım hepsinden geçer, gerilimler toplanır. ', h('b', null, 'Paralel: '), 'aynı uçlar birbirine bağlanır. Gerilim aynı kalır, akımlar toplanır.'),
          h('div', { class: 'ges-widget' }, h('div', { class: 'row wrap' }, seg, nOut), slider(1, 12, 1, n, v => { n = v; draw(); }, 'Panel sayısı'), out),
          h('p', { class: 'muted' }, 'Çatı GES\'lerde paneller çoğunlukla seri bir dizi oluşturur: yüksek gerilimde aynı güç daha az akımla taşınır, kablo ince kalır, kayıp azalır. Ama dizideki en zayıf panel (gölge, kir) bütün dizinin akımını sınırlar. Eviriciler bu yüzden farklı yönlü çatılar için ayrı dizi girişi sunar.'));
      } },
      { t: 'Evirici ve MPPT', k: 'Dönüşüm', body: () => {
        let g = 1000;
        const W = 320, H = 170, ml = 34, mb = 24;
        const holder = h('div', { class: 'ges-curve' });
        const info = h('div', { class: 'ges-calc' });
        const draw = () => {
          const c = pvCurve(g, 25), px = v => ml + v / 45 * (W - ml - 8), py = p => H - mb - p / 450 * (H - mb - 10);
          const d = c.pts.map((q, k) => (k ? 'L' : 'M') + px(q.v).toFixed(1) + ' ' + py(q.p).toFixed(1)).join('');
          holder.innerHTML = '<svg viewBox="0 0 ' + W + ' ' + H + '" class="ges-svg" role="img" aria-label="Güç-gerilim eğrisi">' +
            '<line x1="' + ml + '" y1="' + (H - mb) + '" x2="' + (W - 6) + '" y2="' + (H - mb) + '" class="ges-axis"/><line x1="' + ml + '" y1="8" x2="' + ml + '" y2="' + (H - mb) + '" class="ges-axis"/>' +
            [0, 10, 20, 30, 40].map(v => svgT(px(v), H - 8, v, 'ges-ts', 'middle')).join('') + svgT(W - 8, H - 8, 'V', 'ges-ts', 'end') +
            [0, 200, 400].map(p => svgT(ml - 4, py(p) + 4, p, 'ges-ts', 'end')).join('') + svgT(ml + 4, 14, 'W', 'ges-ts') +
            '<path d="' + d + '" class="ges-curvep"/><line x1="' + px(c.best.v) + '" y1="' + py(c.best.p) + '" x2="' + px(c.best.v) + '" y2="' + (H - mb) + '" class="ges-dash"/>' +
            '<circle cx="' + px(c.best.v) + '" cy="' + py(c.best.p) + '" r="6" class="ges-mpp"/>' + svgT(px(c.best.v) + 10, py(c.best.p) - 6, 'MPP', 'ges-t ges-b') + '</svg>';
          info.replaceChildren(
            h('div', null, 'Işınım', h('b', null, g + ' W/m²')),
            h('div', null, 'Tepe noktası', h('b', null, fmt(c.best.v, 1) + ' V'), h('span', { class: 'muted small' }, fmt(c.best.i, 1) + ' A')),
            h('div', null, 'Tek panel gücü', h('b', null, fmt(c.best.p, 0) + ' W')));
        };
        draw();
        return h('div', { class: 'stack' },
          h('p', null, 'Evirici, DC gerilimi şebekeyle aynı frekans ve fazda 230 V AC\'ye çevirir. Üstelik bunu yaparken panelden en çok gücü çekmeye çalışır: buna MPPT (maksimum güç noktası izleme) denir.'),
          h('div', { class: 'ges-widget' }, holder, h('label', { class: 'field' }, h('span', null, 'Işınım'), slider(100, 1000, 50, g, v => { g = v; draw(); }, 'Işınım')), info),
          h('p', null, 'Grafikte görüldüğü gibi güç eğrisinin tek bir tepesi vardır ve ışınım ya da sıcaklık değişince tepe kayar. MPPT gerilimi küçük adımlarla değiştirip gücü ölçer ve hep tepede kalır. Her MPPT girişi kendi dizisini ayrı izler; doğu ve batı çatı ya da gölgeli ve gölgesiz diziler birbirini etkilemez.'),
          h('p', { class: 'ges-note' }, h('b', null, 'Şebeke yoksa evirici üretmez. '), 'Şebeke kesildiğinde evirici çıkışını birkaç saniyede keser (ada oluşumunu önleme). Amaç, hatta çalışan personelin ya da bakım ekibinin kapalı sandığı hatta panelden gelen gerilimle karşılaşmasını önlemektir.'));
      } },
      { t: 'Sıcaklığın gerilime etkisi', k: 'Formül', body: () => {
        let T = 25, n = 10;
        const tOut = h('b', { class: 'ges-val' }, '25 °C');
        const gauge = h('div', { class: 'ges-curve' }), info = h('div', { class: 'ges-calc' });
        const draw = () => {
          const t = tf(T), voc = n * P.voc * t, vmp = n * P.vmp * t, W = 320, X = v => 8 + v / 700 * (W - 16);
          const mk = (v, txt, cls, row) => '<line x1="' + X(v) + '" y1="26" x2="' + X(v) + '" y2="70" class="ges-dash"/>' + svgT(X(v), row, txt, 'ges-ts ' + cls, 'middle');
          gauge.innerHTML = '<svg viewBox="0 0 ' + W + ' 112" class="ges-svg" role="img" aria-label="Gerilim ölçeği">' +
            '<rect x="' + X(INV.mpptMin) + '" y="36" width="' + (X(INV.mpptMax) - X(INV.mpptMin)) + '" height="24" rx="3" class="ges-okband"/>' +
            '<rect x="8" y="36" width="' + (W - 16) + '" height="24" rx="3" class="ges-bar"/>' +
            '<rect x="' + X(INV.mpptMin) + '" y="36" width="' + (X(INV.mpptMax) - X(INV.mpptMin)) + '" height="24" rx="3" class="ges-okband"/>' +
            '<rect x="' + X(INV.maxDc) + '" y="36" width="' + (X(700) - X(INV.maxDc)) + '" height="24" rx="3" class="ges-badband"/>' +
            mk(INV.mpptMin, '150', '', 20) + mk(INV.start, '180', '', 84) + mk(INV.mpptMax, '500', '', 20) + mk(INV.maxDc, '600', 'ges-bad', 84) +
            '<circle cx="' + X(vmp) + '" cy="48" r="7" class="ges-dotvmp"/><circle cx="' + X(Math.min(voc, 700)) + '" cy="48" r="7" class="ges-dotvoc"/>' +
            svgT(8, 108, 'Yeşil: MPPT aralığı (150–500 V) · kırmızı: 600 V üstü', 'ges-ts') + '</svg>';
          info.replaceChildren(
            h('div', null, 'Çarpan', h('b', null, fmt(t, 4)), h('span', { class: 'muted small' }, '1 + (' + T + ' − 25) × (−0,27) / 100')),
            h('div', { class: 'ges-c-voc' }, '● Voc', h('b', null, fmt(voc, 0) + ' V'), h('span', { class: voc > INV.maxDc ? 'ges-bad small' : 'muted small' }, voc > INV.maxDc ? 'evirici sınırını (600 V) aşıyor' : 'sınırın altında')),
            h('div', { class: 'ges-c-vmp' }, '● Vmp', h('b', null, fmt(vmp, 0) + ' V'), h('span', { class: vmp < INV.start ? 'ges-bad small' : 'muted small' }, vmp < INV.start ? 'başlama geriliminin (180 V) altında' : 'yeterli')));
        };
        draw();
        return h('div', { class: 'stack' },
          h('p', null, 'Panel soğudukça gerilimi artar, ısındıkça düşer. Gerilimin sıcaklık katsayısı bu panelde yaklaşık −0,27 %/°C\'dir.'),
          h('p', { class: 'ges-formula' }, 'V(T) = V25 · (1 + (T − 25) · Kv / 100)'),
          h('div', { class: 'ges-widget' },
            h('div', { class: 'row wrap' }, h('b', null, 'Sıcaklık: '), tOut, h('span', { class: 'muted small' }, ' · ' + n + ' panel seri')),
            slider(-10, 70, 1, T, v => { T = v; tOut.textContent = T + ' °C'; draw(); }, 'Panel sıcaklığı'), gauge, info),
          h('ul', { class: 'ges-list' },
            h('li', null, h('b', null, 'Soğuk sabah: '), 'Voc en yüksek değerindedir. Dizi Voc\'u eviricinin maksimum DC giriş gerilimini asla aşmamalıdır.'),
            h('li', null, h('b', null, 'Sıcak öğlen: '), 'Vmp en düşük değerindedir. Vmp, MPPT alt sınırının ve başlama geriliminin altına inmemelidir.')));
      } },
      { t: 'Koruma elemanları', k: 'Pano', body: () => {
        const items = [
          ['DC ayırıcı (Q1)', 'DC\'ye uygun, yük altında açılabilen kontaklı anahtardır. Eviriciyi diziden ayırır. Dikkat: panel tarafı yine gerilimli kalır.'],
          ['DC sigorta (F2)', 'gPV tipi sigorta. Dizi kablosunu ve paralel dizilerde ters akımı sınırlar. Atarsa nedeni bulunmalıdır.'],
          ['DC parafudr (SPD)', 'Yıldırım ve anahtarlama kaynaklı ani aşırı gerilimleri toprağa akıtır. Hem + hem − hat için bağlanır.'],
          ['AC otomat (Q2)', 'Evirici çıkış kablosunu aşırı akım ve kısa devreye karşı korur, bakımda hattı ayırır.'],
          ['AC parafudr', 'Şebekeden gelen aşırı gerilim darbelerine karşı evirici çıkış tarafını korur.'],
          ['Çift yönlü sayaç', 'Şebekeye verilen ve şebekeden çekilen enerjiyi ayrı ayrı sayar; faturalamanın dayanağıdır.'],
          ['Topraklama ve eşpotansiyel', 'Panel çerçeveleri ve konstrüksiyon birbirine ve topraklamaya bağlanır; yıldırım ve kaçak durumunda can güvenliği sağlar.']
        ];
        return h('div', { class: 'stack' },
          h('p', null, 'Güç akışı sırasıyla: dizi → DC ayırıcı → DC sigorta → DC parafudr → evirici → AC otomat → AC parafudr → sayaç → şebeke. Şemadaki her elemanın bir görevi vardır:'),
          h('div', { class: 'ges-items' }, items.map(it => h('div', { class: 'ges-item' }, h('b', null, it[0]), h('p', { class: 'small muted' }, it[1])))));
      } },
      { t: 'Güvenlik ipuçları', k: 'Önemli', body: () => h('div', { class: 'stack' },
        h('ul', { class: 'ges-list ges-warn' },
          h('li', null, h('b', null, 'Ayırıcıyı açmak yetmez. '), 'DC ayırıcı açılsa bile paneller ile ayırıcı arasındaki kablolar güneşte gerilimlidir. 10 panelli bir dizide bu yaklaşık 400 V DC demektir.'),
          h('li', null, h('b', null, 'İki uç, bütün gerilim. '), 'Bir diziden eviriciye yalnızca iki uç gelir (+ ve −). İkisi arasındaki gerilim dizinin toplamıdır; güneş varken kapatılamaz.'),
          h('li', null, h('b', null, 'DC ark sönmez. '), 'AC\'de akım her yarım periyotta sıfırdan geçer ve ark kendini söndürebilir. DC\'de böyle bir an yoktur; yük altında konnektör çekmek ark ve yangın demektir.'),
          h('li', null, h('b', null, 'Sıra önemli. '), 'Genel uygulama: önce AC otomatı, sonra DC ayırıcıyı aç; devreye alırken tersini yap. Cihazın kılavuzu esastır.'),
          h('li', null, h('b', null, 'Polarite. '), '+ ve − uçlarını renkle işaretle, bağlamadan önce ölç. Ters bağlantı hasar ve arıza demektir.'),
          h('li', null, h('b', null, 'Çalışma düzeni. '), 'Gerilimsizlik ölçümü, kilitleme ve etiketleme, yüksekte çalışma önlemleri (korkuluk, kemer), ıslak ya da rüzgârlı havada çalışmamak.'))) },
      { t: 'Dizi boyutlandırma', k: 'Tasarım', body: () => h('div', { class: 'stack' },
        h('p', null, 'Bir diziye kaç panel bağlanacağı dört gerilim koşuluyla ve bir akım koşuluyla belirlenir. En kötü durumları kullanırız: soğuk −10 °C ve sıcak 70 °C.'),
        h('div', { class: 'ges-rules' },
          h('div', null, h('b', null, '1. Soğukta Voc ≤ maks. DC'), h('p', { class: 'small muted' }, 'Evirici hasarı olmasın.')),
          h('div', null, h('b', null, '2. Sıcakta Vmp ≥ MPPT alt sınırı'), h('p', { class: 'small muted' }, 'Güç izlenebilsin.')),
          h('div', null, h('b', null, '3. Sıcakta Vmp ≥ başlama gerilimi'), h('p', { class: 'small muted' }, 'Evirici devreden çıkmasın.')),
          h('div', null, h('b', null, '4. Soğukta Vmp ≤ MPPT üst sınırı'), h('p', { class: 'small muted' }, 'Güç kırpılmasın.')),
          h('div', null, h('b', null, '5. Akım ≤ MPPT akım sınırı'), h('p', { class: 'small muted' }, 'Paralel dizilerde akımlar toplanır.'))),
        h('p', { class: 'muted' }, 'Bu eviriciyle ve bu panelle geçerli aralık 6–13 panel seridir. Laboratuvardaki "Dizi tasarımı" aracıyla kendin dene.'),
        h('div', { class: 'row' }, h('button', { class: 'btn primary', type: 'button', onclick: () => { setTab('lab'); setTimeout(() => { const e = document.getElementById('ges-design'); e && e.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 50); } }, 'Dizi tasarımı aracını aç'))) }
    ];
  }

  function viewLesson() {
    const cards = lessonCards();
    const i = Math.max(0, Math.min(S.lesson, cards.length - 1)), c = cards[i];
    const go = k => { S.lesson = Math.max(0, Math.min(cards.length - 1, k)); render(); const p = GES.host; p && (p.scrollTop = 0); };
    return h('div', { class: 'ges-lesson' },
      h('div', { class: 'ges-steps', role: 'tablist', 'aria-label': 'Ders kartları' }, cards.map((x, k) =>
        h('button', { type: 'button', role: 'tab', class: 'ges-step' + (k === i ? ' active' : ''), 'aria-selected': k === i ? 'true' : 'false', 'aria-label': 'Kart ' + (k + 1) + ': ' + x.t, onclick: () => go(k) }, k + 1))),
      h('article', { class: 'ges-card' },
        h('div', { class: 'ges-kicker' }, 'Kart ' + (i + 1) + ' / ' + cards.length + ' · ' + c.k),
        h('h3', null, c.t), c.body()),
      h('div', { class: 'row ges-nav' },
        h('button', { class: 'btn', type: 'button', disabled: i === 0, onclick: () => go(i - 1) }, '← Önceki'),
        h('span', { class: 'muted small', style: 'flex:1;text-align:center' }, cards[i].t),
        i < cards.length - 1 ? h('button', { class: 'btn primary', type: 'button', onclick: () => go(i + 1) }, 'Sonraki →')
          : h('button', { class: 'btn primary', type: 'button', onclick: () => setTab('lab') }, 'Laboratuvara geç →')));
  }

  /* ================= GÖREV SORUSU ================= */
  function questionBlock(task, onSolved) {
    const q = task.q, wrap = h('div', { class: 'ges-q' });
    const msg = h('div', { class: 'ges-q-msg', role: 'status', 'aria-live': 'polite' });
    let solved = false;
    const btns = q.o.map((txt, k) => h('button', { type: 'button', class: 'btn ges-opt', onclick: () => {
      if (solved) return;
      if (k === q.a) {
        solved = true;
        const w = S.wrong[task.id] || 0, st = w === 0 ? 3 : w === 1 ? 2 : 1, all = stars();
        all[task.id] = Math.max(all[task.id] || 0, st); store.set('gesStars', all);
        btns.forEach((b, j) => { b.disabled = true; if (j === q.a) b.classList.add('ok'); });
        msg.className = 'ges-q-msg ok'; msg.textContent = '✓ Doğru. ' + q.ex + '  ' + starTxt(st);
        onSolved && onSolved(st);
      } else {
        S.wrong[task.id] = (S.wrong[task.id] || 0) + 1;
        btns[k].disabled = true; btns[k].classList.add('bad');
        msg.className = 'ges-q-msg bad'; msg.textContent = 'Henüz değil. İpucu: ' + q.hint;
      }
    } }, txt));
    wrap.append(h('p', { class: 'ges-q-text' }, q.t), h('div', { class: 'ges-opts' }, btns), msg);
    return wrap;
  }

  /* ================= LABORATUVAR ================= */
  function lcdScreens(E) {
    const a = E.ins, ok = E.state.kind === 'run';
    const pv = a.map((x, i) => (E.multi ? 'PV' + (i + 1) + ' ' : 'PV ') + fmt(x.v, 0) + ' V  ' + fmt(x.i, 1) + ' A');
    return [
      ['PV girişi'].concat(pv),
      ['AC çıkış', 'U ' + (S.grid && S.ac ? INV.vac : 0) + ' V', 'I ' + fmt(E.iac, 1) + ' A', 'f ' + (S.grid && S.ac ? '50,0' : '0,0') + ' Hz'],
      ['Güç', 'P_DC ' + fmt(E.pdc / 1000, 2) + ' kW', 'P_AC ' + fmt(E.pac / 1000, 2) + ' kW', 'Verim %' + fmt(E.eff * 100, 1)],
      ['Üretim', 'Bugün ' + fmt(S.kwh, 2) + ' kWh', 'Anlık ' + fmt(E.pac / 1000, 2) + ' kW', ok ? 'Şebekeye veriyor' : 'Şebekeye vermiyor']
    ];
  }
  function lcdTopLine(E) { return E.state.kind === 'run' ? 'ÜRETİYOR' : E.state.kind === 'wait' ? 'BEKLİYOR' : 'ARIZA ' + ({ POL: 'F02', OV: 'F01', DCOPEN: 'F03', GRID: 'F04' }[E.state.code] || ''); }

  function explain(s, E) {
    const st = E.state, x0 = E.ins[0];
    if (st.code === 'RUN') {
      let t = 'Evirici her MPPT girişinde dizinin en verimli noktasını arıyor. Toplam DC güç ' + fmt(E.pdc, 0) + ' W, AC güç ' + fmt(E.pac, 0) + ' W (verim %' + fmt(E.eff * 100, 1) + ').';
      E.ins.forEach((x, i) => { if (x.note) t += ' ' + (E.multi ? (i ? 'Batı' : 'Doğu') + ': ' : '') + x.note + '.'; if (x.mode === 'open') t += ' ' + (E.multi ? (i ? 'Batı' : 'Doğu') + ' dizisi' : 'Dizi') + ' bağlı değil (Q1 ya da F2 açık).'; if (x.mode === 'wait') t += ' ' + (E.multi ? (i ? 'Batı' : 'Doğu') + ' dizisinin' : 'Dizinin') + ' gerilimi başlama gerilimi altında, güç vermiyor.'; });
      if (E.clipped) t += ' Çıkış 5 kW ile sınırlandı (evirici gücü aşan DC güç kırpılır).';
      return t;
    }
    if (st.code === 'LOW') return 'Dizi gerilimi başlama gerilimi olan ' + INV.start + ' V\'un altında; evirici şebekeye bağlanmıyor. Neden: ışınım çok düşük (gece, yoğun bulut), panel sayısı az ya da sıcaklık çok yüksek. Bu bir arıza değil, bekleme durumudur.';
    if (st.code === 'OV') return 'Dizi açık devre gerilimi ' + fmt(st.voc, 0) + ' V; eviricinin ' + INV.maxDc + ' V sınırını aşıyor. Evirici girişi bağlamıyor. Gerçekte bu durum uzun sürerse cihaz hasar görür. Panel sayısını azaltın; soğuk havada Voc daha da yükselir.';
    if (st.code === 'POL') return 'Dizi uçları ters bağlı. Evirici ters polariteyi algılayıp korumaya geçti ve üretmiyor. Yük altında kablo değiştirmeyin: önce Q1\'i açın, uçları gerilimsiz hâlde doğru bağlayın, ölçün. Eviricinin koruması hatalı bağlantıya izin değildir.';
    if (st.code === 'DCOPEN') {
      const open = E.ins.map((x, i) => { const nm = E.multi ? (i ? 'B' : 'A') : ''; const b = []; if (!x.st.q1) b.push('Q1' + nm + ' açık'); if (!x.st.f2) b.push('F2' + nm + ' devre dışı'); return b.join(', '); }).filter(Boolean).join('; ');
      return 'Eviriciye DC gerilim gelmiyor (PV 0 V). Neden: ' + open + '. Not: Q1 açık olsa bile panel ile Q1 arasındaki kablolar güneşte gerilimlidir (Voc ' + fmt(x0.sp.voc, 0) + ' V).';
    }
    if (st.code === 'GRID') return (!s.grid ? 'Şebeke gerilimi yok' : 'AC otomat açık, evirici şebekeyi göremiyor') + '. Evirici ada oluşumunu önlemek için enerji vermeyi keser; DC tarafta gerilim durur (PV ' + fmt(x0.v, 0) + ' V) ama güç çekilmez. Şebeke geri gelince evirici kısa bir gecikmeyle yeniden devreye girer.';
    return '';
  }

  function viewLab() {
    refs = {};
    const wrap = h('div', { class: 'ges-labwrap' });
    const multi = S.scen === 'B';
    const nstr = multi ? 2 : 1;
    const nm = i => (multi ? (i ? 'B' : 'A') : '');

    // --- senaryo + ortam kontrolleri
    const scenSeg = h('div', { class: 'seg', role: 'tablist' }, [['A', 'A · Tek dizi'], ['B', 'B · İki MPPT']].map(([k, t]) =>
      h('button', { type: 'button', class: S.scen === k ? 'active' : '', onclick: () => { S.scen = k; render(); } }, t)));
    const gOut = h('b', { class: 'ges-val' }), tOut = h('b', { class: 'ges-val' });
    refs.gOut = gOut; refs.tOut = tOut;
    const gIn = slider(0, 1000, 10, S.G, v => { S.G = v; update(); }, 'Güneş ışınımı');
    const tIn = slider(-10, 70, 1, S.T, v => { S.T = v; update(); }, 'Panel sıcaklığı');
    refs.gIn = gIn; refs.tIn = tIn;
    const presets = [['Soğuk sabah', -10, 1000], ['STC', 25, 1000], ['Sıcak öğle', 70, 1000], ['Bulutlu', 25, 300], ['Gece', 15, 0]];
    const chips = h('div', { class: 'ges-chips' }, presets.map(p => h('button', { type: 'button', class: 'chip-btn', onclick: () => { S.T = p[1]; S.G = p[2]; gIn.value = S.G; tIn.value = S.T; update(); } }, p[0] + ' (' + p[1] + ' °C, ' + p[2] + ')')));

    const ctl = h('div', { class: 'ges-ctl' },
      h('div', { class: 'row wrap' }, scenSeg),
      h('div', { class: 'ges-sliders' },
        h('label', { class: 'field' }, h('span', null, 'Güneş ışınımı ', gOut), gIn),
        h('label', { class: 'field' }, h('span', null, 'Panel sıcaklığı ', tOut), tIn)),
      chips);

    // --- panel sayısı / gölge
    const strCtl = h('div', { class: 'ges-strs' });
    for (let i = 0; i < nstr; i++) {
      const st = S.strs[i], nOut = h('b', { class: 'ges-val' }, st.n + ' panel');
      const setN = d => { st.n = Math.max(6, Math.min(16, st.n + d)); nOut.textContent = st.n + ' panel'; update(); };
      const box = h('div', { class: 'ges-strctl' },
        h('b', null, multi ? (i ? 'Batı çatı dizisi' : 'Doğu çatı dizisi') : 'Dizi'),
        h('div', { class: 'row' }, h('button', { class: 'iconbtn ges-step-btn', type: 'button', 'aria-label': 'Panel sayısını azalt', onclick: () => setN(-1) }, '−'), nOut,
          h('button', { class: 'iconbtn ges-step-btn', type: 'button', 'aria-label': 'Panel sayısını artır', onclick: () => setN(1) }, '+'), h('span', { class: 'muted small' }, '(6–16 seri)')));
      if (multi) {
        const sg = h('div', { class: 'seg' }, SHADE_N.map((t, k) => h('button', { type: 'button', class: st.shade === k ? 'active' : '', onclick: () => { st.shade = k; sg.querySelectorAll('button').forEach((b, j) => b.classList.toggle('active', j === k)); update(); } }, t)));
        box.append(sg, h('span', { class: 'muted small' }, i ? 'Batı çatı ışınımın %85\'ini alır (yön/eğim kaybı).' : 'Doğu çatı: referans ışınım.'));
      }
      strCtl.append(box);
    }

    // --- açma/kapama düğmeleri
    const tgs = [];
    for (let i = 0; i < nstr; i++) {
      const st = S.strs[i];
      tgs.push({ lab: 'Q1' + nm(i) + ' DC ayırıcı', ok: () => st.q1, on: 'KAPALI', off: 'AÇIK', flip: () => { st.q1 = !st.q1; } });
      tgs.push({ lab: 'F2' + nm(i) + ' DC sigorta', ok: () => st.f2, on: 'TAKILI', off: 'DEVRE DIŞI', flip: () => { st.f2 = !st.f2; } });
      tgs.push({ lab: 'Polarite' + nm(i), ok: () => !st.rev, on: 'DOĞRU', off: 'TERS', flip: () => { st.rev = !st.rev; } });
    }
    tgs.push({ lab: 'Q2 AC otomat', ok: () => S.ac, on: 'KAPALI', off: 'AÇIK', flip: () => { S.ac = !S.ac; } });
    tgs.push({ lab: 'Şebeke', ok: () => S.grid, on: 'VAR', off: 'YOK', flip: () => { S.grid = !S.grid; } });
    refs.tgs = tgs.map(t => {
      const b = h('button', { type: 'button', class: 'ges-tg', onclick: () => { t.flip(); root.Sound?.play('breaker'); update(); } });
      b.append(h('span', null, t.lab), h('b', null)); t.el = b; return b;
    });
    const tgBox = h('div', { class: 'ges-tgs' }, refs.tgs);
    refs.tgsDef = tgs;

    // --- şema
    const svgBox = h('div', { class: 'ges-diagram' });
    svgBox.addEventListener('click', e => {
      const t = e.target.closest && e.target.closest('[data-sw]'); if (!t) return;
      root.Sound?.play('breaker');
      const [k, i] = t.getAttribute('data-sw').split(':'), st = S.strs[+i || 0];
      if (k === 'q1') st.q1 = !st.q1; else if (k === 'f2') st.f2 = !st.f2; else if (k === 'q2') S.ac = !S.ac; else if (k === 'grid') S.grid = !S.grid;
      update();
    });
    refs.svg = svgBox;
    const legend = h('div', { class: 'ges-legend small muted' },
      h('span', null, h('i', { class: 'ges-sw p' }), 'DC +'), h('span', null, h('i', { class: 'ges-sw n' }), 'DC −'), h('span', null, h('i', { class: 'ges-sw l' }), 'AC faz'), h('span', null, h('i', { class: 'ges-sw nn' }), 'AC nötr'),
      h('span', null, h('i', { class: 'ges-sw f' }), 'akım akışı'), h('span', null, h('i', { class: 'ges-sw d' }), 'silik: gerilimsiz'));

    // --- sağ sütun
    const statusBox = h('div', { class: 'ges-status' }), statusText = h('p', { class: 'ges-explain' });
    refs.status = statusBox; refs.explain = statusText;
    const lcdTop = h('div', { class: 'ges-lcd-top' }), lcdBody = h('div', { class: 'ges-lcd-body' }), lcdDots = h('div', { class: 'ges-lcd-dots' });
    refs.lcdTop = lcdTop; refs.lcdBody = lcdBody; refs.lcdDots = lcdDots;
    const lcd = h('div', { class: 'ges-lcdbox' },
      h('div', { class: 'ges-lcd', 'aria-live': 'off' }, lcdTop, lcdBody, lcdDots),
      h('div', { class: 'row' }, h('button', { class: 'btn small', type: 'button', onclick: () => { S.lcd = (S.lcd + 1) % 4; S.lcdT = 0; refreshLcd(); } }, 'Sonraki ekran'),
        h('button', { class: 'btn small', type: 'button', onclick: () => { S.kwh = 0; refreshLcd(); } }, 'Sayacı sıfırla'),
        h('span', { class: 'muted small' }, 'Üretim sayacı hızlandırılmıştır (1 sn = 6 dk).')));
    const tbl = h('table', { class: 'ges-tbl' }), tbody = h('tbody'); refs.tbody = tbody; refs.thead = h('thead');
    tbl.append(refs.thead, tbody);
    refs.totals = h('div', { class: 'ges-totals' });
    refs.compare = h('p', { class: 'ges-note', hidden: true });

    const right = h('div', { class: 'ges-right' }, statusBox, statusText, lcd, h('div', { class: 'ges-tblwrap' }, tbl), refs.totals, refs.compare);
    const left = h('div', { class: 'ges-left' }, svgBox, legend);

    // --- görev çubuğu
    const bar = h('div', { class: 'ges-taskbar-host' }); refs.taskbar = bar;

    wrap.append(bar, ctl, strCtl, tgBox, h('div', { class: 'ges-lab' }, left, right), designTool());
    renderTaskBar();
    setTimeout(update, 0);
    return wrap;
  }

  function refreshLcd() {
    if (!refs.lcdTop || !GES.E) return;
    const E = GES.E, sc = lcdScreens(E)[S.lcd];
    refs.lcdTop.textContent = lcdTopLine(E);
    refs.lcdTop.className = 'ges-lcd-top ' + E.state.kind;
    refs.lcdBody.replaceChildren(h('div', { class: 'ges-lcd-title' }, sc[0]), ...sc.slice(1).map(t => h('div', null, t)));
    refs.lcdDots.textContent = [0, 1, 2, 3].map(k => (k === S.lcd ? '●' : '○')).join(' ');
  }

  function update() {
    if (!refs.svg) return;
    const E = evaluate(S); GES.E = E;
    const multi = E.multi;
    refs.svg.innerHTML = diagram(S, E);
    refs.gOut.textContent = S.G + ' W/m²'; refs.tOut.textContent = S.T + ' °C';
    refs.tgsDef.forEach(t => { const ok = t.ok(); t.el.classList.toggle('on', ok); t.el.classList.toggle('off', !ok); t.el.setAttribute('aria-pressed', ok ? 'true' : 'false'); t.el.lastChild.textContent = ok ? t.on : t.off; });
    // durum
    const k = E.state.kind;
    refs.status.className = 'ges-status ' + k;
    refs.status.replaceChildren(h('span', { class: 'ges-dot' }), h('b', null, E.state.title),
      h('span', { class: 'ges-pac' }, 'AC ' + fmt(E.pac / 1000, 2) + ' kW'));
    refs.explain.textContent = explain(S, E);
    // tablo
    const names = E.ins.map((x, i) => multi ? (i ? 'Batı' : 'Doğu') : 'Dizi');
    refs.thead.replaceChildren(h('tr', null, h('th', null, ''), names.map(n => h('th', null, n))));
    const row = (label, f) => h('tr', null, h('th', { scope: 'row' }, label), E.ins.map(x => h('td', null, f(x))));
    refs.tbody.replaceChildren(
      row('Panel', x => x.st.n),
      row('Etkin ışınım', x => fmt(x.gEff, 0) + ' W/m²'),
      row('Voc (T)', x => fmt(x.sp.voc, 0) + ' V'),
      row('Vmp (T)', x => fmt(x.sp.vmp, 0) + ' V'),
      row('Imp', x => fmt(x.sp.imp, 1) + ' A'),
      row('Eviriciye giren', x => fmt(x.v, 0) + ' V · ' + fmt(x.i, 1) + ' A'),
      row('DC güç', x => fmt(x.p, 0) + ' W'),
      row('MPPT durumu', x => ({ open: 'DC açık', wait: 'bekliyor', idle: 'beklemede', run: 'izliyor' }[x.mode])));
    refs.totals.replaceChildren(
      h('div', null, 'DC güç', h('b', null, fmt(E.pdc, 0) + ' W')),
      h('div', null, 'AC güç', h('b', null, fmt(E.pac, 0) + ' W')),
      h('div', null, 'Evirici verimi', h('b', null, E.pdc > 0 ? '%' + fmt(E.eff * 100, 1) : '–')),
      h('div', null, 'Günlük tahmin', h('b', null, fmt(E.yieldDay, 1) + ' kWh'), h('span', { class: 'muted small' }, 'bu güç × ' + SUN_HOURS + ' sa (kaba)')));
    // gölge karşılaştırması
    const cmp = refs.compare;
    if (multi && E.state.kind === 'run' && E.ins[0].p > 0 && E.ins[1].p > 0) {
      const a = E.ins[0].sp, b = E.ins[1].sp, joined = (a.vmp + b.vmp) * Math.min(a.imp, b.imp), sep = E.pdc;
      cmp.hidden = false;
      cmp.textContent = 'Karşılaştırma: aynı iki dizi tek MPPT girişine seri bağlansaydı yaklaşık ' + fmt(joined, 0) + ' W (akım en zayıf diziye göre sınırlanırdı); iki ayrı MPPT ile ' + fmt(sep, 0) + ' W. Fark: ' + fmt(sep - joined, 0) + ' W (kaba hesap).';
    } else cmp.hidden = true;
    refreshLcd();
    checkTask(E);
  }

  /* ---- dizi tasarımı ---- */
  function designTool() {
    const box = h('section', { class: 'ges-design', id: 'ges-design' });
    const out = h('div', { class: 'ges-checks' }), sum = h('div', { class: 'ges-sum' });
    const nOut = h('b', { class: 'ges-val' });
    const seg = h('div', { class: 'seg' }, [1, 2].map(k => h('button', { type: 'button', class: S.dnp === k ? 'active' : '', onclick: () => { S.dnp = k; seg.querySelectorAll('button').forEach((b, j) => b.classList.toggle('active', j + 1 === k)); draw(); } }, k === 1 ? '1 dizi' : '2 paralel dizi')));
    const draw = () => {
      const n = S.dn, cs = design(n, S.dnp), allOk = cs.every(c => c.ok), vr = validRange(S.dnp);
      nOut.textContent = n + ' panel seri';
      sum.className = 'ges-sum ' + (allOk ? 'ok' : 'bad');
      sum.replaceChildren(h('b', null, allOk ? '✓ Bu dizi uygun' : '✗ Bu dizi uygun değil'),
        h('span', null, vr ? ' · Geçerli panel sayısı: ' + vr.lo + '–' + vr.hi : ' · Bu bağlantı için geçerli panel sayısı yok'));
      out.replaceChildren(...cs.map(c => h('div', { class: 'ges-check ' + (c.ok ? 'ok' : 'bad') },
        h('span', { class: 'ges-mark' }, c.ok ? '✓' : '✗'),
        h('div', null, h('b', null, c.title), h('div', { class: 'ges-mono small' }, c.calc), h('div', { class: 'small muted' }, c.why)))));
    };
    box.append(h('h3', { class: 'ges-h' }, 'Dizi tasarımı aracı'),
      h('p', { class: 'muted' }, 'Panel sayısını seç. Araç, en kötü soğuk (−10 °C) ve en kötü sıcak (70 °C) koşullarında 5 kontrol yapar. Evirici: 5 kW, maks. DC 600 V, MPPT 150–500 V, başlama 180 V, MPPT başına 16 A.'),
      h('div', { class: 'row wrap' }, h('span', null, 'Panel sayısı: '), nOut, seg),
      slider(1, 20, 1, S.dn, v => { S.dn = v; draw(); }, 'Tasarım panel sayısı'), sum, out,
      h('div', { class: 'row' }, h('button', { class: 'btn small', type: 'button', onclick: () => {
        if (S.dn < 6 || S.dn > 16) { toast('Laboratuvar dizisi 6–16 panel destekler.'); return; }
        S.strs[0].n = S.dn; S.scen = 'A'; render(); toast('Panel sayısı laboratuvar dizisine aktarıldı.');
      } }, 'Bu sayıyı laboratuvara aktar')));
    draw();
    return box;
  }

  /* ================= GÖREV ÇUBUĞU / GÖREVLER ================= */
  function startTask(id) {
    const t = TASKS.find(x => x.id === id); if (!t) return;
    S.wrong[id] = 0; S.met[id] = false;
    if (t.live) { t.setup(); S.taskId = id; setTab('lab'); }
    else { S.openQ = S.openQ === id ? null : id; render(); }
  }
  function renderTaskBar() {
    const host = refs.taskbar; if (!host) return;
    host.replaceChildren();
    const t = TASKS.find(x => x.id === S.taskId); if (!t) return;
    const cond = h('div', { class: 'ges-cond' });
    refs.cond = cond;
    const qh = h('div', { class: 'ges-qholder' }); refs.qh = qh; refs.qBuilt = false;
    host.append(h('div', { class: 'ges-taskbar' },
      h('div', { class: 'ges-tb-head' }, h('b', null, 'Görev: ' + t.title),
        h('div', { class: 'row' },
          h('button', { class: 'btn small', type: 'button', onclick: () => { t.setup(); S.met[t.id] = false; S.wrong[t.id] = 0; render(); } }, 'Durumu sıfırla'),
          h('button', { class: 'btn small', type: 'button', onclick: () => { S.taskId = null; render(); } }, 'Kapat'))),
      h('p', { class: 'small' }, t.desc), cond, qh));
    if (S.met[t.id]) showQ(t);
  }
  function showQ(t) {
    if (refs.qBuilt || !refs.qh) return;
    refs.qBuilt = true;
    refs.qh.append(h('div', { class: 'ges-qintro' }, 'Koşul sağlandı. Şimdi soruyu yanıtla (ilk denemede doğru: 3 yıldız).'), questionBlock(t, () => { refs.cond && refs.cond.classList.add('done'); }));
  }
  function checkTask(E) {
    const t = TASKS.find(x => x.id === S.taskId); if (!t || !refs.cond) return;
    const ok = t.check(E, S);
    if (ok && !S.met[t.id]) { S.met[t.id] = true; toast('Görev koşulu sağlandı. Soruyu yanıtla.'); }
    const met = S.met[t.id];
    refs.cond.className = 'ges-cond ' + (met ? 'met' : '');
    refs.cond.textContent = (met ? '✓ ' : '○ ') + t.cond + (met && !ok ? ' (koşul sağlanmıştı; şu an değişti)' : '');
    if (met) showQ(t);
  }

  function viewTasks() {
    const st = stars(), total = TASKS.reduce((a, t) => a + (st[t.id] || 0), 0);
    const grid = h('div', { class: 'grid-cards ges-tasks' });
    TASKS.forEach(t => {
      const n = st[t.id] || 0, open = S.openQ === t.id && !t.live;
      const card = h('div', { class: 'tcard ges-tcard' + (n ? ' solved' : '') });
      card.append(
        h('div', { class: 'tcard-top' }, h('span', { class: 'pill' }, t.live ? 'canlı' : 'soru'), h('span', { class: 'ges-stars', 'aria-label': n + ' yıldız' }, starTxt(n))),
        h('h4', null, t.title), h('p', null, t.desc),
        h('div', { class: 'row' }, h('button', { class: 'btn small' + (n ? '' : ' primary'), type: 'button', onclick: () => startTask(t.id) },
          t.live ? (n ? 'Tekrar dene' : 'Laboratuvarda başla') : (open ? 'Kapat' : n ? 'Tekrar çöz' : 'Soruyu aç'))));
      if (open) card.append(questionBlock(t, () => { const s2 = card.querySelector('.ges-stars'); const v = stars()[t.id] || 0; s2.textContent = starTxt(v); card.classList.add('solved'); refs.total && (refs.total.textContent = totalTxt()); }));
      grid.append(card);
    });
    const totalTxt = () => '★ ' + TASKS.reduce((a, t) => a + (stars()[t.id] || 0), 0) + ' / ' + MAXSTAR;
    refs = { total: h('b', { class: 'ges-total' }, totalTxt()) };
    return h('div', { class: 'stack' },
      h('div', { class: 'ges-progress' }, h('span', null, 'Toplam: '), refs.total, h('span', { class: 'muted small' }, ' · ' + TASKS.length + ' görev · her görev 1–3 yıldız (ilk denemede doğru = 3, ikincide = 2, sonra = 1)')),
      grid);
  }

  /* ================= İSKELET ================= */
  function setTab(t) { S.tab = t; store.set('gesTab', t); render(); }

  function render() {
    const host = GES.host; if (!host) return;
    refs = {};
    host.replaceChildren(
      h('div', { class: 'page-head' },
        h('div', null, h('h2', null, 'GES laboratuvarı'), h('p', { class: 'muted' }, 'Çatı tipi, şebekeye bağlı güneş enerjisi santralini öğren: önce ders kartları, sonra canlı şema, sonra görevler.')),
        h('div', { class: 'seg ges-tabs', role: 'tablist' }, TABS.map(([k, t]) =>
          h('button', { type: 'button', role: 'tab', class: S.tab === k ? 'active' : '', 'aria-selected': S.tab === k ? 'true' : 'false', onclick: () => setTab(k) }, t)))),
      S.tab === 'ders' ? viewLesson() : S.tab === 'lab' ? viewLab() : viewTasks());
  }

  /* ================= ZAMANLAYICI ================= */
  function tick() {
    const host = GES.host;
    if (!host || host.hidden || !host.isConnected) { clearInterval(timer); timer = null; return; }
    if (!refs.svg) return;                       // laboratuvar ekranda değil
    const E = evaluate(S); GES.E = E;
    S.lcdT += 0.5;
    if (S.lcdT >= 3) { S.lcdT = 0; S.lcd = (S.lcd + 1) % 4; }
    if (E.state.kind === 'run') S.kwh += E.pac / 1000 * 0.5 * 0.1;
    refreshLcd();
  }
  function start() { if (!timer) timer = setInterval(tick, 500); }

  const GES = {
    host: null, E: null,
    init(host) { this.host = host; this.render(); },
    onShow() { this.render(); start(); },
    render() { render(); },
    _m: { P, INV, SHADE, ORI, tf, irrV, stringPoint, mpptPoint, effAt, evaluate, design, validRange, pvCurve, freshState, TASKS, fmt }
  };
  root.GES = GES;
})(window);
