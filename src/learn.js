/* PanoLab — Öğren: rehberli görevler. Her görev sırayla sağlanması gereken canlı koşullardan oluşur;
   koşullar simülasyon durumundan her karede denetlenir (butona bas, kontaktör çeksin, motor dönsün...). */
(function (root) {
  'use strict';
  const PL = root.PL; const { h, store } = root.UI;
  const S = (t, c, action) => ({ t, c, action });
  const coil = (n, v) => ({ k: 'coil', n, v });
  const motor = v => ({ k: 'motor', v });

  /* koşul değerlendirici: nesne ya da nesne dizisi (VE) */
  function test(c, s) {
    if (Array.isArray(c)) return c.every(x => test(x, s));
    const m = s.motor; const sp = m.speed;
    const part = (t, n) => s.c.parts.find(q => q.t === t && q.name === n);
    switch (c.k) {
      case 'coil': return !!s.coil[c.n] === c.v;
      case 'lamp': { const p = part('lamp', c.n); return !!p && (s.lampLevel(p) > 0.5) === c.v; }
      case 'motor': return c.v === 'run' ? Math.abs(sp) > 0.5 : c.v === 'stop' ? Math.abs(sp) < 0.05 : c.v === 'low' ? Math.abs(sp) > 0.35 && Math.abs(sp) < 0.6 : c.v === 'high' ? Math.abs(sp) > 0.9 : c.v === 'fwd' ? sp > 0.5 : c.v === 'rev' ? sp < -0.5 : false;
      case 'mode': return String(m.mode).includes(c.v);
      case 'fuse': { const p = c.n === '$f' ? s.c.parts.find(q => q.t === 'fuse') : part('fuse', c.n); return !!p && s.fuseOn(p.id) === c.v; }
      case 'mainfuse': return (!m.off && !m.blown && !(s.mpcb && s.trip[s.c.power.thermal])) === c.v;
      case 'protectionCoil': return !!s.coil.K1 === !s.mpcb;
      case 'powerOff': return Math.abs(m.I) < 0.01;
      case 'trip': return Object.values(s.trip).some(Boolean) === c.v;
      case 'btn': return !!s.pressed[c.n] === c.v;
      case 'sw': return !!s.sw[c.n] === c.v;
      case 'sel': return (s.sel[c.n] || 0) === c.v;
      case 'lim': return !!s.lim[c.n] === c.v;
      case 'src': return !s.srcOff[c.n] === c.v;
      case 'rcd': return !!s.rcdTrip === c.v;
      case 'leak': return !!s.leak === c.v;
      case 'door': return !!s.door && (c.v === 'open' ? s.door.pos > 0.99 : s.door.pos < 0.01);
      case 'level': return !!s.tank && (c.min == null || s.tank.level >= c.min) && (c.max == null || s.tank.level <= c.max);
      case 'timer': return !!(s.tm[c.n] && s.tm[c.n].out) === c.v;
    }
    return false;
  }

  /* ---------- görev bankası (devre kimliğine göre) ---------- */
  const TASKS = [
    { id: 'l-pano-1', preset: 'muhurleme', title: 'Şemadan pano klemensine', goal: 'Güç ve kumanda paftalarını inceleyin, sonra panoda motorun PE iletkenini ve kontaktör bobininin A2 dönüşünü bulun.', hint: 'PE yeşil-sarıdır. A2 dönüşü N iletkenindedir. Uç listesini görmek için ilgili tele tıklayın.', steps: [
      S('Güç devresini aç', null, { type: 'page', target: 'power' }),
      S('Kumanda devresini aç', null, { type: 'page', target: 'control' }),
      S('Panoda PE telini seç: -X2:PE ve motor gövdesini bul', null, { type: 'trace', target: 'PE', ends: ['-X2:PE (üst)', '-M1:PE'] }),
      S('Panoda N telini seç: kontaktörün A2 ucunu bul', null, { type: 'trace', target: 'N', ends: ['A2'] })] },
    { id: 'l-kontaktor-1', preset: 'kontaktor', title: 'Kontaktörü çektir', goal: 'Anahtarı kapatıp motoru çalıştır. Sonra kumanda sigortasını indir ve yeniden kaldır.', hint: 'Anahtar S1’e tıklayın. Sigorta F1 sembolüne ya da pano görünümünde sigortanın koluna tıklayarak indirip kaldırabilirsiniz.', steps: [
      S('Anahtarı kapat; motor çalışsın', motor('run')), S('Kumanda sigortasını indir; K1 bıraksın', [{ k: 'fuse', n: '$f', v: false }, coil('K1', false)]), S('Sigortayı kaldır; motor yeniden çalışsın', [{ k: 'fuse', n: '$f', v: true }, motor('run')])] },
    { id: 'l-kontaktor-2', preset: 'kontaktor', title: 'Motorun güç beslemesini ayır', goal: 'Motor çalışırken gücü ayırın. Sigortada K1 çekili kalır. Motor koruma şalterinde yardımcı kontak K1’i de bırakır.', hint: 'Pano görünümünde üç kutuplu güç sigortasının kolunu veya motor koruma şalterinin düğmesini kullanın.', steps: [
      S('Motoru çalıştır', motor('run')), S('Güç beslemesini ayır ve motorun durmasını bekle', [{ k: 'mainfuse', v: false }, { k: 'protectionCoil' }, motor('stop')]), S('Güç beslemesini geri ver; motor yeniden dönsün', [{ k: 'mainfuse', v: true }, motor('run')])] },
    { id: 'l-secici-1', preset: 'secici', title: 'Seçici anahtarın üç konumu', goal: 'Seçici anahtarı I, II ve 0 konumlarına getirerek lambaları yak ve söndür.', hint: 'Seçici S1’e her tıklayışta konum 0, I, II sırasıyla değişir.', steps: [
      S('I konumunda yeşil lamba yansın', [{ k: 'sel', n: 'S1', v: 1 }, { k: 'lamp', n: 'H1', v: true }]), S('II konumunda sarı lamba yansın', [{ k: 'sel', n: 'S1', v: 2 }, { k: 'lamp', n: 'H2', v: true }]), S('0 konumunda ikisi de sönsün', [{ k: 'sel', n: 'S1', v: 0 }, { k: 'lamp', n: 'H1', v: false }, { k: 'lamp', n: 'H2', v: false }])] },
    { id: 'l-muhur-1', preset: 'muhurleme', title: 'Mühürlemeyi gör', goal: 'Start ile motoru çalıştır, butonu bırakınca da çalışmaya devam ettiğini göster, sonra Stop ile durdur.', hint: 'Start butonu S2’ye basılı tutun, sonra bırakın. K1’in 13-14 kontağı kendini mühürler.', steps: [
      S('Start’a bas; K1 çeksin', coil('K1', true), { type: 'press', target: 'S2' }), S('Start’ı bırak; K1 çekili kalsın (mühür)', coil('K1', true), { type: 'release', target: 'S2' }), S('Stop’a bas; motor dursun', [coil('K1', false), motor('stop')], { type: 'press', target: 'S1' })] },
    { id: 'l-muhur-2', preset: 'muhurleme', title: 'Termik rölenin atması', goal: 'Motor çalışırken termik röleyi attır, motorun durduğunu gör, resetleyip yeniden çalıştır.', hint: 'Termik kontağına (F2) tıklayın ya da Motor sekmesinden “Aşırı yük uygula” deyin. Resetlemek için F2’ye yeniden tıklayın.', steps: [
      S('Motoru çalıştır', motor('run')), S('Termiği attır', { k: 'trip', v: true }), S('Motor dursun', motor('stop')), S('Termiği resetle', { k: 'trip', v: false }), S('Start ile yeniden çalıştır', motor('run'))] },
    { id: 'l-ucyer-1', preset: 'ucyer', title: 'Üç noktadan kumanda', goal: 'B noktasından başlat, C noktasından durdur, A noktasından yeniden başlat.', hint: 'Start’lar paralel, Stop’lar seridir. B için S5, C için S3 Stop, A için S4 butonunu kullanın.', steps: [
      S('B noktasından (S5) başlat', coil('K1', true), { type: 'press', target: 'S5' }), S('C noktasından (S3) durdur', coil('K1', false), { type: 'press', target: 'S3' }), S('A noktasından (S4) yeniden başlat', coil('K1', true), { type: 'press', target: 'S4' })] },
    { id: 'l-acil-1', preset: 'acilstop', title: 'Acil stop sınavı', goal: 'Motoru çalıştır, acil stop’a bas, acil stop’u serbest bırak: motorun kendiliğinden çalışmadığını göster, sonra yeniden başlat.', hint: 'Mantar butona (S0) tıklayınca kilitlenir, yeniden tıklayınca serbest kalır. Serbest bırakınca motor kendiliğinden çalışmaz; Start gerekir.', steps: [
      S('Motoru çalıştır', motor('run')), S('Acil stop’a bas; motor dursun', [{ k: 'sw', n: 'S0', v: true }, coil('K1', false)]), S('Acil stop’u serbest bırak; motor hâlâ duruyor olmalı', [{ k: 'sw', n: 'S0', v: false }, coil('K1', false)]), S('Start ile yeniden çalıştır', coil('K1', true))] },
    { id: 'l-kapak-1', preset: 'kapak', title: 'Emniyet kapağı', goal: 'Kapağı kapat, motoru çalıştır, kapağı aç: motor kendiliğinden durmalı.', hint: 'Kapak konum anahtarı B1’e tıklayınca kapanır ya da açılır. Başlangıçta kapak açıktır.', steps: [
      S('Kapağı kapat (B1)', { k: 'lim', n: 'B1', v: true }), S('Start ile motoru çalıştır', coil('K1', true)), S('Kapağı aç; motor dursun', [{ k: 'lim', n: 'B1', v: false }, coil('K1', false)])] },
    { id: 'l-ilerigeri-1', preset: 'ilerigeri', title: 'Yön değiştirme', goal: 'Motoru ileri çalıştır, durdur, sonra geri yönde çalıştır.', hint: 'Yön değiştirmek için önce Stop’a basın; elektriksel kilitleme doğrudan geçişe izin vermez.', steps: [
      S('İleri çalıştır', motor('fwd')), S('Stop ile durdur', motor('stop')), S('Geri çalıştır', motor('rev'))] },
    { id: 'l-yd-1', preset: 'yildizucgen', title: 'Yıldız-üçgen geçişi', goal: 'Start’a bas; önce yıldız (K2), süre dolunca üçgen (K3) devreye girmeli.', hint: 'Yıldız süresi zaman rölesi KT1 ile ayarlanır (5 saniye).', steps: [
      S('Start: yıldız kontaktörü K2 çeksin', coil('K2', true)), S('Süre dolunca yıldız bıraksın, üçgen K3 çeksin', [coil('K2', false), coil('K3', true)])] },
    { id: 'l-ototrafo-1', preset: 'ototrafo', title: 'Oto trafolu kalkış', goal: 'Start’a bas; motor önce trafo üzerinden, sonra tam gerilimle çalışmalı.', hint: 'Zaman rölesi 5 saniye sonra S ve T kontaktörlerini bırakır, R kontaktörünü çektirir.', steps: [
      S('Start: trafo ile kalkış', { k: 'mode', v: 'trafo' }), S('Süre dolunca tam gerilime geçsin', { k: 'mode', v: 'Tam gerilim' })] },
    { id: 'l-ikihiz-1', preset: 'ikihiz', title: 'İki hız', goal: 'Düşük hızda çalıştır, durdur, sonra yüksek hızda çalıştır.', hint: 'Hız değiştirmeden önce Stop gerekir; iki kontaktör birbirini kilitler.', steps: [
      S('Düşük hızda çalıştır', motor('low')), S('Durdur', motor('stop')), S('Yüksek hızda çalıştır', motor('high'))] },
    { id: 'l-dahlander-1', preset: 'dahlander', title: 'Dahlander hızları', goal: 'Düşük hız (üçgen) ve yüksek hız (çift yıldız) bağlantılarını sırayla çalıştır.', hint: 'Yüksek hızda K2 ve K3 birlikte çeker. Önce Stop ile motoru durdurun.', steps: [
      S('Düşük hızda çalıştır', motor('low')), S('Durdur', motor('stop')), S('Yüksek hızda çalıştır', [motor('high'), coil('K3', true)])] },
    { id: 'l-gecikmeli-1', preset: 'gecikmeli', title: 'Zaman rölesi ile gecikme', goal: 'Start’a bas: birinci kontaktör hemen, ikincisi zaman rölesi dolunca çalışmalı.', hint: 'KT1’in süresi 4 saniyedir.', steps: [
      S('Start: K1 çeksin', coil('K1', true)), S('Süre dolunca K2 de çeksin', coil('K2', true))] },
    { id: 'l-ardisik-1', preset: 'ardisik2', title: 'Ardışık çalışma ve gecikmeli durdurma', goal: 'Motor 1 hemen, Motor 2 5 saniye sonra çalışsın. Stop’ta Motor 2 hemen, Motor 1 gecikmeyle dursun.', hint: 'Motor 1’i bırakmada gecikmeli (TOF) röle tutar. Stop’a bastıktan sonra 6 saniye bekleyin.', steps: [
      S('Start: Motor 1 çalışsın', coil('K1', true)), S('Motor 2 de çalışsın', coil('K2', true)), S('Stop: Motor 2 durup Motor 1 çalışmaya devam etsin', [coil('K2', false), coil('K1', true)]), S('Gecikme sonunda Motor 1 de dursun', coil('K1', false))] },
    { id: 'l-garaj-1', preset: 'garaj', title: 'Garaj kapısını aç ve kapat', goal: 'Kapıyı tamamen aç, sonra tamamen kapat. Sınır anahtarları motoru kendiliğinden durdurur.', hint: 'Aç butonu S2, Kapat butonu S3. Sağ alttaki sahnede kapıyı izleyin.', steps: [
      S('Kapıyı tamamen aç', { k: 'door', v: 'open' }), S('Kapıyı tamamen kapat', { k: 'door', v: 'closed' })] },
    { id: 'l-pompa-1', preset: 'elotopompa', title: 'Otomatik pompa çevrimi', goal: 'Seçiciyi Otomatik (II) konumuna al; su alt seviyeye inince pompa çalışsın, üst seviyede dursun.', hint: 'Seçici S3’e tıklayarak II konumuna getirin. Su seviyesi sahnede görünür.', steps: [
      S('Seçiciyi II (Oto) konumuna al', { k: 'sel', n: 'S3', v: 2 }), S('Pompa çalışsın', coil('K1', true)), S('Üst seviyede pompa dursun', [{ k: 'level', min: 0.84 }, coil('K1', false)])] },
    { id: 'l-kompresor-1', preset: 'kompresor', title: 'Basınç şalteri çevrimi', goal: 'Otomatik anahtarı aç; basınç üst değere ulaşınca kompresör dursun, düşünce yeniden çalışsın.', hint: 'Bir çevrim yaklaşık 20 saniye sürer. Tüketim vanasını sahnede kapatırsanız basınç düşmez.', steps: [
      S('Otomatik anahtarı aç; kompresör çalışsın', coil('K1', true)), S('Üst basınçta kompresör dursun', [{ k: 'level', min: 0.79 }, coil('K1', false)]), S('Basınç düşünce yeniden çalışsın', coil('K1', true))] },
    { id: 'l-termostat-1', preset: 'termostat', title: 'Termostat çevrimi', goal: 'Isıtıcıyı aç; sıcaklık ayar değerine ulaşınca ısıtıcı kapansın, soğuyunca yeniden açılsın.', hint: 'Fırının sıcaklığı sahnedeki termometrede görünür.', steps: [
      S('Isıtıcıyı aç', coil('K1', true)), S('Ayar değerinde ısıtıcı kapansın', [{ k: 'level', min: 0.69 }, coil('K1', false)]), S('Soğuyunca yeniden açılsın', coil('K1', true))] },
    { id: 'l-ats-1', preset: 'ats', title: 'Şebeke kesintisi', goal: 'Şebekeyi kes: jeneratör devreye girip yükü beslesin. Şebeke gelince yük şebekeye dönsün.', hint: 'Şebeke kaynağı L1’e tıklayın. Jeneratörün devreye girmesi birkaç saniye sürer.', steps: [
      S('Şebekeyi kes', { k: 'src', n: 'L1', v: false }), S('Jeneratör devreye girsin, yük yeniden yansın', [coil('K2', true), { k: 'lamp', n: 'H1', v: true }]), S('Şebekeyi geri ver', { k: 'src', n: 'L1', v: true }), S('Yük şebekeye dönsün', [coil('K1', true), coil('K2', false)])] },
    { id: 'l-rcd-1', preset: 'rcdyol', title: 'Kaçak akım koruması', goal: 'Motoru çalıştır, kaçak oluştur (RCD atsın), kaçağı gider, RCD’yi kur ve motoru yeniden başlat.', hint: 'Motora tıklayarak ya da Motor sekmesinden kaçak oluşturun. RCD’yi Motor sekmesindeki düğmeyle veya panodaki RCD koluyla kurun.', steps: [
      S('Motoru çalıştır', motor('run')), S('Kaçak oluştur; RCD atsın', [{ k: 'leak', v: true }, { k: 'rcd', v: true }]), S('Kaçağı gider', { k: 'leak', v: false }), S('RCD’yi kur', { k: 'rcd', v: false }), S('Start ile yeniden çalıştır', motor('run'))] },
    { id: 'l-fazfaz-1', preset: 'fazfaz', title: '400 V’luk bobin', goal: 'Motoru çalıştır, L2 fazını kes (bobin bıraksın), L2’yi geri ver.', hint: 'Sol taraftaki L2 kaynağına tıklayın.', steps: [
      S('Motoru çalıştır', motor('run')), S('L2 fazını kes; kontaktör bıraksın', [{ k: 'src', n: 'L2', v: false }, coil('K1', false)]), S('L2’yi geri ver', { k: 'src', n: 'L2', v: true })] },
    { id: 'l-fkr-1', preset: 'fkrpompa', title: 'Faz koruma rölesi', goal: 'Pompayı çalıştır, bir fazı kes: pompa durmalı. Faz gelince yeniden çalışmalı.', hint: 'Seçici S1’i I konumuna alın. L2 kaynağına tıklayın.', steps: [
      S('Pompa 1’i çalıştır', coil('K1', true)), S('L2 fazını kes; pompa dursun', [{ k: 'src', n: 'L2', v: false }, coil('K1', false)]), S('Fazı geri ver; pompa yeniden çalışsın', coil('K1', true))] },
    { id: 'l-komut-1', preset: 'komutator', title: 'İki yerden aydınlatma', goal: 'Alt kat anahtarıyla lambayı yak, üst kat anahtarıyla söndür.', hint: 'Komütatörlere tıkladıkça yolcu teller eşleşir ya da eşleşmez.', steps: [
      S('S1 ile lambayı yak', { k: 'lamp', n: 'H1', v: true }, { type: 'toggle', target: 'S1' }), S('S2 ile lambayı söndür', { k: 'lamp', n: 'H1', v: false }, { type: 'toggle', target: 'S2' })] },
    { id: 'l-vavien-1', preset: 'vavien', title: 'Üç yerden aydınlatma', goal: 'Üç anahtarın her biriyle lambanın durumunu değiştir.', hint: 'Anahtarlar S1, S2 (vavien) ve S3’tür.', steps: [
      S('S1 ile lambayı yak', { k: 'lamp', n: 'H1', v: true }, { type: 'toggle', target: 'S1' }), S('S2 ile lambayı söndür', { k: 'lamp', n: 'H1', v: false }, { type: 'toggle', target: 'S2' }), S('S3 ile yeniden yak', { k: 'lamp', n: 'H1', v: true }, { type: 'toggle', target: 'S3' })] },
    { id: 'l-merdiven-1', preset: 'merdiven', title: 'Merdiven otomatiği', goal: 'Butona bas, lamba yansın; bırakınca süre dolunca kendiliğinden sönsün.', hint: 'Süre 10 saniyedir.', steps: [
      S('Butona bas; lamba yansın', { k: 'lamp', n: 'H1', v: true }, { type: 'press', target: 'S1' }), S('Butonu bırak; lamba bir süre yanık kalsın', { k: 'lamp', n: 'H1', v: true }, { type: 'release', target: 'S1' }), S('Süre dolunca lamba sönsün', { k: 'lamp', n: 'H1', v: false })] }
  ];

  const Learn = {
    active: null,
    TASKS,
    stars() { return store.get('learnStars', {}); },
    taskList() {
      const secOrder = PL.SECTIONS; const pre = id => PL.PRESETS.find(p => p.id === id);
      return TASKS.filter(t => pre(t.preset)).sort((a, b) => secOrder.indexOf(pre(a.preset).sec) - secOrder.indexOf(pre(b.preset).sec));
    },
    init(host) { this.host = host; this.render(); },
    onShow() { this.render(); },

    render() {
      const el = this.host; if (!el) return; el.innerHTML = '';
      const stars = this.stars(); const list = this.taskList();
      const done = list.filter(t => stars[t.id]).length; const got = list.reduce((s, t) => s + (stars[t.id] || 0), 0);
      const next = list.find(t => !stars[t.id]);
      el.append(h('div', { class: 'page-head' },
        h('div', null, h('h2', null, 'Öğren: rehberli görevler'), h('p', { class: 'muted' }, 'Her görev devreyi gerçekten çalıştırmanı ister: butona bas, sigortayı indir, fazı kes… Adımlar sırayla tamamlandıkça yıldız kazanırsın. İpucu kullanmak yıldızı azaltır.')),
        h('div', { class: 'score' }, h('b', null, done + ' / ' + list.length), h('span', null, 'görev · ' + got + ' ★'))));
      el.append(h('div', { class: 'row wrap' },
        h('button', { class: 'btn primary', onclick: () => root.Components.browse() }, 'Devre elemanlarını öğren'),
        h('button', { class: 'btn', onclick: () => root.Lab.openEditor() }, 'Devre çiz')));
      if (next) {
        const c = PL.PRESETS.find(p => p.id === next.preset);
        el.append(h('div', { class: 'learn-next' }, h('span', { class: 'lvl l1' }, 'Sıradaki görev'), h('h3', null, next.title), h('p', { class: 'muted' }, c.name + ' · ' + next.goal),
          h('button', { class: 'btn primary', onclick: () => this.start(next.id) }, 'Göreve başla')));
      } else el.append(h('p', { class: 'learn-next' }, 'Bütün görevleri tamamladın. Arıza görevleri sayfasında yeni sınavlar seni bekliyor.'));
      let n = 0;
      for (const sec of PL.SECTIONS) {
        const items = list.filter(t => PL.PRESETS.find(p => p.id === t.preset).sec === sec); if (!items.length) continue; n++;
        const sd = items.filter(t => stars[t.id]).length;
        const det = h('details', { class: 'learn-sec', open: sd < items.length && n <= 3 ? true : null },
          h('summary', null, h('span', { class: 'learn-n' }, 'Bölüm ' + n), h('b', null, sec), h('span', { class: 'muted small' }, sd + ' / ' + items.length)));
        for (const t of items) {
          const c = PL.PRESETS.find(p => p.id === t.preset); const st = stars[t.id] || 0;
          det.append(h('button', { class: 'learn-row' + (st ? ' done' : ''), onclick: () => this.start(t.id) },
            h('span', { class: 'lr-main' }, h('b', null, t.title), h('small', { class: 'muted' }, c.name + ' · ' + t.steps.length + ' adım')),
            h('span', { class: 'stars', 'aria-label': st + ' yıldız' }, '★'.repeat(st) + '☆'.repeat(3 - st))));
        }
        el.append(det);
      }
    },

    /* ---------- görev çalıştırma ---------- */
    start(id) {
      let t = TASKS.find(x => x.id === id); if (!t) return;
      this._starting = true; root.Lab.openPreset(t.preset); this._starting = false;
      if (id === 'l-pano-1' && PL.Norm.pages(root.Lab.c).single) {
        t = { ...t, steps: [S('Birleşik güç ve kumanda paftasını seç', null, { type: 'page', target: 'control' }), ...t.steps.slice(2)] };
      }
      this.active = { t, i: 0, hints: 0, showHint: false, done: false, stars: 0 };
      this.mountBar();
    },
    cancel() { this.active = null; if (this.bar) { this.bar.remove(); this.bar = null; } },
    onOpen() { if (this.active && !this._starting) this.cancel(); },
    restart() { const a = this.active; if (!a) return; a.i = 0; a.done = false; a.hints = 0; a.stars = 0; a.accepted = false; a.showHint = false; root.Lab.resetSim(); this.mountBar(); },
    mountBar() {
      if (this.bar) this.bar.remove();
      const a = this.active; if (!a) return;
      const stage = root.Lab.host.querySelector('.stage'); const top = stage.querySelector('.stage-top');
      this.bar = h('div', { class: 'learn-bar', role: 'status', 'aria-live': 'polite' });
      top.after(this.bar); this.draw(); this.drawn = -1;
    },
    draw() {
      const a = this.active, bar = this.bar; if (!a || !bar) return;
      bar.innerHTML = '';
      bar.append(h('div', { class: 'lb-head' }, h('b', null, 'Görev: ' + a.t.title), h('span', { class: 'lb-btns' },
        a.done ? null : h('button', { class: 'btn small', onclick: () => { a.hints++; a.showHint = true; this.draw(); } }, 'İpucu'),
        h('button', { class: 'btn small', onclick: () => this.restart() }, 'Baştan'),
        h('button', { class: 'btn small ghost', onclick: () => { this.cancel(); } }, 'Çık'))),
        h('p', { class: 'lb-goal' }, a.t.goal),
        a.t.id === 'l-pano-1' ? null : h('p', { class: 'small muted' }, 'Başlamadan önce devredeki gerekli kumanda ve güç sigortalarını I/ON konumuna alın.'));
      const ul = h('ol', { class: 'lb-steps' });
      a.t.steps.forEach((s, k) => ul.append(h('li', { class: k < a.i || a.done ? 'ok' : k === a.i ? 'cur' : '' }, s.t)));
      bar.append(ul);
      if (a.showHint && !a.done) bar.append(h('p', { class: 'lb-hint' }, '💡 ' + a.t.hint));
      if (a.done) {
        const list = this.taskList(); const idx = list.findIndex(x => x.id === a.t.id); const nx = list.slice(idx + 1).find(x => !this.stars()[x.id]) || list.find(x => !this.stars()[x.id] && x.id !== a.t.id);
        bar.append(h('div', { class: 'lb-done' }, h('b', null, 'Görev tamamlandı! ' + '★'.repeat(a.stars) + '☆'.repeat(3 - a.stars)),
          nx ? h('button', { class: 'btn primary small', onclick: () => this.start(nx.id) }, 'Sonraki görev') : null,
          h('button', { class: 'btn small', onclick: () => { this.cancel(); root.App.go('learn'); } }, 'Listeye dön')));
      }
    },
    /* Kullanıcı eylemi kısa bir tıklama olsa bile simülasyon durumunu burada değerlendir. */
    action(event) {
      const a = this.active;
      const need = a && !a.done && a.t.steps[a.i].action;
      if (need && need.type === event.type && need.target === event.target &&
          (!need.ends || need.ends.every(end => (event.ends || []).some(actual => actual === end || actual.endsWith(':' + end))))) a.accepted = true;
      this.tick();
    },
    tick() {
      const a = this.active; if (!a || a.done) return;
      const s = root.Lab.sim; if (!s || !s.res) return;
      let moved = false;
      while (a.i < a.t.steps.length) {
        const step = a.t.steps[a.i];
        if ((step.action && !a.accepted) || (step.c && !test(step.c, s))) break;
        a.i++; a.accepted = false; moved = true;
      }
      if (a.i >= a.t.steps.length) {
        a.done = true; a.stars = Math.max(1, 3 - a.hints);
        const all = this.stars(); all[a.t.id] = Math.max(all[a.t.id] || 0, a.stars); store.set('learnStars', all);
        moved = true;
      }
      if (moved) this.draw();
    }
  };
  Learn._test = test;
  root.Learn = Learn;
})(window);
