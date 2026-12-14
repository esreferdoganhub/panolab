/* PanoLab — Pano cihaz bilgisi: bir cihaza, klemens şeridine ya da motora tıklayınca açılan büyük resim penceresi.
   Ön görünüş (çizim), yan görünüş (yükseklikler ve ölçüler), her klemensin ayrıntılı görevi ve bu devrede nereye bağlı olduğu. */
(function (root) {
  'use strict';
  const PL = root.PL; const { h } = root.UI;
  const e = s => String(s == null ? '' : s).replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
  const PHASE = { 1: 'L1', 3: 'L2', 5: 'L3', 2: 'L1', 4: 'L2', 6: 'L3' };
  const TOUT = { 2: 'T1', 4: 'T2', 6: 'T3' };

  /* ---------- cihaz türü bilgileri ---------- */
  const KINDS = {
    contactor: {
      title: 'Kontaktör',
      what: 'Büyük akımları küçük bir kumanda akımıyla açıp kapatan elektromıknatıslı anahtardır. Bobin (A1-A2) enerjilenince armatür çekilir; üç ana kontak (1-2, 3-4, 5-6) birlikte kapanır, yardımcı kontaklar da konum değiştirir.',
      how: ['Bobin gerilimi gelince elektromıknatıs armatürü çeker; ana kontaklar kapanıp motora üç faz verilir.', 'Bobin gerilimi kesilince yay armatürü geri iter, kontaklar açılır. Kontaklar ark söndürme odası içinde kapanıp açılır.', 'Yardımcı kontaklar (13-14 NO, 21-22 NC gibi) mühürleme, kilitleme ve lamba devrelerinde kullanılır.'],
      care: ['Bobinin anma gerilimi (etiketteki V değeri) uygulanan gerilime eşit olmalıdır; 230 V’luk bobin 400 V’a bağlanırsa yanar.', 'Ana kontakların akım değeri ve kullanım sınıfı (AC-3: motor yol verme) yüke uygun seçilmelidir.', 'Vidaları üreticinin belirttiği torkla sıkın; gevşek bağlantı ısınır.']
    },
    thermal: {
      title: 'Termik röle',
      what: 'Motoru aşırı akımdan korur. Akım ayar değerinin üstüne çıkınca içindeki bimetal şeritler ısınıp bükülür ve yardımcı kontakları değiştirir. Kontaktörün hemen altına takılır.',
      how: ['Motor akımı üç bimetal ısıtıcıdan geçer. Normal akımda şeritler bükülmez.', 'Aşırı akımda şeritler bükülür; 95-96 NC kontağı açılır, 97-98 NO kontağı kapanır, kontaktör bobini bırakır.', 'Soğuyunca RESET düğmesiyle kurulur. TEST düğmesi atma işlevini deneyerek doğrular.'],
      care: ['Ayar değeri motor etiketindeki anma akımına getirilir (üçgen bağlantıda hat akımı).', 'Sürekli atıyorsa motor, yük ya da ayar kontrol edilmelidir; yalnızca ayarı yükseltmek çözüm değildir.']
    },
    mcb3: {
      title: 'Üç kutuplu otomat sigorta (güç)',
      what: 'Üç fazlı devreyi kısa devreye ve aşırı yüke karşı koruyan manyetik-termik şalterdir. Kolu elle kapatılıp açılabilir; arızada kendiliğinden atar.',
      how: ['Termik (bimetal) eleman uzun süreli hafif aşırı akımda, manyetik bobin çok büyük kısa devre akımında anında açtırır.', 'C eğrisi anma akımının yaklaşık 5-10 katında ani açar; motor kalkış akımları için uygundur.'],
      care: ['Kol aşağıdaysa devre açıktır; attığında önce arıza giderilmeli, sonra kaldırılmalıdır.', 'Anma akımı kablo kesitini aşmamalıdır.']
    },
    mcb1: {
      title: 'Tek kutuplu otomat sigorta (kumanda)',
      what: 'Kumanda devresinin fazını korur. Kumanda hattında kısa devre olursa atar ve güç devresine dokunmadan sadece kumandayı keser.',
      how: ['Faz hattına seri bağlanır; çıkışı butonlara, bobinlere ve lambalara gider.'],
      care: ['Kumanda sigortası atıyorsa bobin, lamba ve teller kısa devre için ölçülmelidir.']
    },
    mpcb: {
      title: 'Motor koruma şalteri',
      what: 'Termik röle ile manyetik otomatiği tek gövdede birleştirir. Akım ayarı ibreyle yapılır; aşırı yük ve kısa devrede açar. Elle açılıp kapatma ve yardımcı kontaklar da vardır.',
      how: ['Termik eleman aşırı yükte, manyetik eleman kısa devrede açtırır.', 'Yardımcı kontaklar (13-14, 21-22) şalterin durumunu kumandaya bildirir.'],
      care: ['Ayar ibresi motor anma akımına getirilir.', 'Bu devrede ayrı termik röle ve güç sigortası kullanılmaz.']
    },
    rcd: {
      title: 'Kaçak akım rölesi (RCD)',
      what: 'Fazlardan geçen akım ile dönen akım arasındaki farkı izler. Fark (toprağa kaçan akım) 30 mA’i aşınca saniyenin çok küçük bir kesrinde besleme keser. İnsan can güvenliği için kullanılır.',
      how: ['İçindeki toroid çekirdek tüm iletkenleri sarar; sağlam devrede manyetik etkiler birbirini yok eder.', 'Kaçak olunca dengesizlik oluşur ve röle tetiklenir.', 'T düğmesi yapay kaçak üretir; koruma düzenli olarak bununla denenmelidir.'],
      care: ['Attığında önce kaçak nedeni bulunmalı, sonra kol kaldırılmalıdır.', 'Ayda bir test düğmesiyle denenmesi önerilir.']
    },
    timer: {
      title: 'Zaman rölesi',
      what: 'Bobini enerjilendiğinde ya da enerjisi kesildiğinde, ayarlanan süre sonunda kontaklarını değiştiren röledir.',
      how: ['TON (çekmede gecikmeli): bobin gelince saymaya başlar, süre dolunca kontak değişir.', 'TOF (bırakmada gecikmeli): bobin gelince kontak hemen değişir, bobin gidince süre sonunda geri döner.', 'Değiştirici kontak: 15 ortak uç, 16 NC, 18 NO.'],
      care: ['Süre ayarını ve zaman aralığını (saniye/dakika) üzerindeki düğmeden kontrol edin.']
    },
    trafo: {
      title: 'Otomatik trafo',
      what: 'Tek sargılı, uçlu bir trafodur. Motorun kalkış gerilimini şebeke geriliminin yaklaşık %65’ine düşürerek kalkış akımını azaltır.',
      how: ['Kalkışta T kontaktörü trafoyu şebekeye bağlar, S kontaktörü yıldız noktasını kapatır; motor %65 uçtan beslenir.', 'Süre dolunca S ve T bırakır, R kontaktörü motoru doğrudan şebekeye bağlar.'],
      care: ['Kalkış süresi motor hızlanma süresine göre ayarlanmalıdır.']
    },
    lamp: {
      title: 'Sinyal lambası',
      what: 'Bir durumu gözle gösterir (çalışıyor, arıza, sıcaklık tamam gibi). İki ucu (X1-X2) bir akım yolunun iki noktasına bağlanır.',
      how: ['Uçları arasında anma gerilimi oluşunca yanar.'],
      care: ['Lamba renkleri standartta anlam taşır: kırmızı arıza/tehlike, yeşil çalışıyor/hazır, sarı uyarı.']
    }
  };

  function crumbs(net, d, self, ends) {
    if (!net) return 'Bağlı değil';
    const others = [...new Set((ends[net] || []).filter(x => x !== self))];
    const name = /^\d+$/.test(net) ? 'Tel ' + net : net === 'N' ? 'Nötr (N)' : net === 'PE' ? 'Koruma (PE)' : 'Hat ' + net;
    return name + (others.length ? ' → ' + others.slice(0, 5).join(', ') + (others.length > 5 ? ' …' : '') : '');
  }

  /* ---------- klemens bazlı ayrıntılı görev açıklamaları ---------- */
  function termText(kind, num, d) {
    const n = String(num);
    if (kind === 'contactor') {
      if (/^[135]$/.test(n)) return { role: 'Güç girişi · ' + PHASE[n], text: `${PHASE[n]} fazı kontaktöre bu uçtan girer. Kontaktör çekik olmasa bile bu uçta şebeke gerilimi vardır (fazlar arası 400 V). Kablo, üstündeki koruma elemanının (otomat ya da sigorta) çıkışından gelir. Çalışmadan önce üstteki koruma elemanı açılıp gerilimsizlik ölçülerek doğrulanır.` };
      if (/^[246]$/.test(n)) return { role: 'Güç çıkışı · ' + TOUT[n], text: `Bobin enerjilenince ana kontak kapanır ve ${PHASE[n]} fazı bu uca geçer. Kablo termik röleye (ya da doğrudan motora) gider. Kontaktör bıraktığında bu uç gerilimsizdir.` };
      if (n === 'A1') return { role: 'Bobin ucu A1 (kumanda fazı)', text: 'Kumanda devresinden gelen faz bu uca bağlanır. Bobin gerilimi A1 ile A2 arasındadır (bu cihazda ' + (d.volt || 230) + ' V). Start-Stop butonları, termik NC kontağı ve diğer koşullar A1’e giden yolda seri durur. Bobin çekmiyorsa A1’e kadar yol gerilimli mi diye ölçülür.' };
      if (n === 'A2') return { role: 'Bobin ucu A2 (kumanda dönüşü)', text: 'Bobinin dönüş ucudur; nötre (N) ya da 400 V bobinde ikinci faza bağlanır. A2 kopuksa bobinin iki ucunda da faz potansiyeli ölçülür ve kontaktör çekmez.' };
      if (/^\d[34]$/.test(n)) return { role: 'Yardımcı NO kontak (' + n + ')', text: 'Bobin enerjilenince kapanır, bırakınca açılır. Mühürleme (Start butonuna paralel), lamba ya da başka kontaktörün koşulu olarak kullanılır. Bu devredeki bağlantısı yan sütunda yazar.' };
      if (/^\d[12]$/.test(n)) return { role: 'Yardımcı NC kontak (' + n + ')', text: 'Dinlenmede kapalıdır, kontaktör çekince açılır. Elektriksel kilitleme (ters yönlü kontaktörün çekmesini önleme) ve "durdu" lambaları için kullanılır.' };
    }
    if (kind === 'thermal') {
      if (/^[135]$/.test(n)) return { role: 'Giriş · kontaktörden ' + PHASE[n], text: 'Kontaktörün çıkış ucundan gelen faz bu uçtan bimetal ısıtıcıya girer. Motor akımı bu eleman içinden geçer; akım ayar değerini aşarsa ısıtıcı bimetali büker.' };
      if (/^[246]$/.test(n)) return { role: 'Çıkış · motora ' + TOUT[n], text: 'Termikten geçen akım bu uçtan motorun ilgili sargısına (U1, V1, W1) gider.' };
      if (n === '95') return { role: 'NC ortak ucu (95)', text: 'Normalde kapalı yardımcı kontağın giriş ucu. Aşırı akımda 95-96 kontağı açılır ve kontaktör bobin yolu kesilir.' };
      if (n === '96') return { role: 'NC çıkış ucu (96)', text: 'Kumanda yolunun devam ettiği uç; genellikle Stop butonuna ya da bobine gider. Termik atınca bu yol açılır.' };
      if (n === '97') return { role: 'NO ortak ucu (97)', text: 'Normalde açık kontağın giriş ucu. Termik atınca 97-98 kapanır.' };
      if (n === '98') return { role: 'NO çıkış ucu (98)', text: 'Arıza lambasını ya da alarm devresini besler. Termik atınca bu uca gerilim gelir.' };
    }
    if (kind === 'mcb3' || kind === 'mpcb' || kind === 'rcd') {
      if (/^[135]$/.test(n)) return { role: 'Giriş · ' + PHASE[n], text: `${PHASE[n]} fazı şebekeden (barodan ya da bir üst koruma elemanından) bu uca girer. Kol açık olsa da bu uç gerilimlidir.` };
      if (/^[246]$/.test(n)) return { role: 'Çıkış · ' + PHASE[n], text: 'Korunan devrenin (kontaktör, motor) beslemesine giden uçtur. Kol kapanınca ilgili faz bu uca geçer.' };
      if (n === '13' || n === '14') return { role: 'Yardımcı NO kontak', text: 'Şalter kapalıyken kapanan yardımcı kontaktır; kumandaya "şalter açık" bilgisi verir.' };
      if (n === '21' || n === '22') return { role: 'Yardımcı NC kontak', text: 'Şalter açılınca (atınca) kapanan kontaktır; arıza lambası için kullanılabilir.' };
    }
    if (kind === 'mcb1') return n === '1' ? { role: 'Giriş (kumanda fazı)', text: 'Faz barasından gelen kumanda fazının girdiği uç. Kol açıldığında bu uç hâlâ gerilimlidir.' } : { role: 'Çıkış (kumanda hattı)', text: 'Korunan kumanda devresinin (butonlar, bobinler, lambalar) beslemesi. Kol atınca bu hat gerilimsiz kalır.' };
    if (kind === 'timer') {
      if (n === 'A1') return { role: 'Bobin ucu A1', text: 'Zaman rölesinin besleme ucu. Gerilim bu uca geldiğinde TON rölede sayım başlar; TOF rölede çıkış hemen değişir.' };
      if (n === 'A2') return { role: 'Bobin ucu A2', text: 'Besleme dönüşü; nötre bağlanır.' };
      if (n.endsWith('5')) return { role: 'Değiştirici ortak ucu (' + n + ')', text: 'NC ve NO kontakların ortak ucudur. Gecikme sonunda bu uç 16’dan 18’e geçer.' };
      if (n.endsWith('6')) return { role: 'NC kontak (' + n + ')', text: 'Dinlenmede ortak uca (15) bağlı olan kontak. Zaman dolduğunda açılır (TON).' };
      if (n.endsWith('8')) return { role: 'NO kontak (' + n + ')', text: 'Dinlenmede açık, zaman dolunca ortak uca (15) kapanan kontak. Genellikle ikinci bir kontaktörü ya da lambayı besler.' };
    }
    if (kind === 'trafo') {
      if (/^[135]$/.test(n)) return { role: 'Giriş ucu ' + PHASE[n], text: 'T kontaktöründen gelen faz trafonun sargısına bu uçtan girer.' };
      if (/^s\d$/.test(n)) return { role: 'Yıldız noktası ucu', text: 'S kontaktörü bu uçları birleştirerek trafo sargılarını yıldız bağlar.' };
      if (/^a\d$/.test(n)) return { role: 'Tap çıkışı (%65)', text: 'Azaltılmış gerilim bu uçtan motora gider; R kontaktörünün çıkış hatlarına bağlanır.' };
    }
    if (kind === 'lamp') return n === 'X1' ? { role: 'Lamba ucu X1 (faz)', text: 'Lambayı süren akım yolunun gelen ucu. Lamba yanıyorsa bu uçla X2 arasında anma gerilimi vardır.' } : { role: 'Lamba ucu X2 (nötr)', text: 'Dönüş ucu. Nötre ya da diğer hat ucuna bağlanır.' };
    return { role: 'Bağlantı ucu ' + n, text: 'Bu uç devredeki ilgili elemana bağlanır.' };
  }

  /* ---------- yan görünüş: yükseklikler ve ölçüler ---------- */
  const DIMS = {
    contactor: { H: 77, W: 45, D: 85, scr: 9, blk: 14, name: 'Kontaktör (9–12 A sınıfı)' },
    thermal: { H: 68, W: 45, D: 62, scr: 9, blk: 14, name: 'Termik röle' },
    mcb3: { H: 90, W: 54, D: 70, scr: 10, blk: 16, name: 'Üç kutuplu otomat' },
    mcb1: { H: 90, W: 18, D: 70, scr: 10, blk: 16, name: 'Tek kutuplu otomat' },
    mpcb: { H: 90, W: 45, D: 80, scr: 10, blk: 16, name: 'Motor koruma şalteri' },
    rcd: { H: 90, W: 72, D: 70, scr: 10, blk: 16, name: 'Kaçak akım rölesi' },
    timer: { H: 80, W: 22.5, D: 64, scr: 8, blk: 14, name: 'Zaman rölesi' },
    trafo: { H: 150, W: 180, D: 120, scr: 14, blk: 20, name: 'Otomatik trafo' },
    lamp: { H: 60, W: 22, D: 50, scr: 8, blk: 12, name: 'Sinyal lambası' }
  };
  function sideSvg(kind) {
    const D = DIMS[kind] || DIMS.contactor; const k = 2.3;
    const plateT = 6, railH = 7.5, railW = 35;
    const x0 = 34, y0 = 44;
    const bx = x0 + (plateT + railH) * k, bw = D.D * k, bh = D.H * k;
    const W = bx + bw + 250, H = bh + 130;
    const blkW = bw * 0.62, blkH = D.blk * k;
    const mid = y0 + bh / 2;
    let s = `<svg class="pi-side" viewBox="0 0 ${W.toFixed(0)} ${H.toFixed(0)}" role="img" aria-label="Yan görünüş ve ölçüler">`;
    s += `<rect class="ps-plate" x="${x0}" y="${y0 - 14}" width="${plateT * k}" height="${bh + 28}"/>`;
    s += `<rect class="ps-rail" x="${x0 + plateT * k}" y="${mid - railW * k / 2}" width="${railH * k}" height="${railW * k}"/>`;
    s += `<rect class="ps-body" x="${bx}" y="${y0}" width="${bw}" height="${bh}" rx="5"/>`;
    for (const up of [true, false]) {
      const by0 = up ? y0 : y0 + bh - blkH;
      s += `<rect class="ps-blk" x="${bx + bw - blkW}" y="${by0}" width="${blkW}" height="${blkH}" rx="3"/>`;
      const sy = up ? y0 + D.scr * k : y0 + bh - D.scr * k;
      s += `<circle class="ps-scr" cx="${bx + bw - blkW / 2}" cy="${sy}" r="${4.2 * k / 1.6}"/><path class="ps-slot" d="M${bx + bw - blkW / 2 - 5} ${sy}h10"/>`;
      s += `<path class="ps-wire" d="M${bx + bw - blkW / 2} ${up ? y0 - 20 : y0 + bh + 20}V${up ? y0 : y0 + bh}"/><text class="ps-t sm" x="${bx + bw - blkW / 2 + 10}" y="${up ? y0 - 8 : y0 + bh + 26}">kablo girişi</text>`;
    }
    // ölçü çizgileri
    const dimV = (xx, ya, yb, txt) => `<path class="ps-dim" d="M${xx} ${ya}V${yb}M${xx - 5} ${ya}h10M${xx - 5} ${yb}h10"/><text class="ps-t" x="${xx + 8}" y="${(ya + yb) / 2 + 4}">${txt}</text>`;
    const dimH = (yy, xa, xb, txt) => `<path class="ps-dim" d="M${xa} ${yy}H${xb}M${xa} ${yy - 5}v10M${xb} ${yy - 5}v10"/><text class="ps-t" x="${(xa + xb) / 2}" y="${yy + 16}" text-anchor="middle">${txt}</text>`;
    s += dimV(bx + bw + 24, y0, y0 + bh, `${D.H} mm toplam yükseklik`);
    s += dimV(bx + bw + 62, y0, y0 + D.scr * k, `${D.scr} mm`);
    s += `<text class="ps-t sm" x="${bx + bw + 74}" y="${y0 + D.scr * k + 14}">vida ekseni,</text><text class="ps-t sm" x="${bx + bw + 74}" y="${y0 + D.scr * k + 26}">üst kenardan</text>`;
    s += dimV(bx + bw + 62, y0 + bh - blkH, y0 + bh, '');
    s += `<text class="ps-t sm" x="${bx + bw + 74}" y="${y0 + bh - blkH / 2 + 4}">klemens bloğu ${D.blk} mm</text>`;
    s += dimH(y0 + bh + 40, x0 + plateT * k, bx + bw, `${(D.D + railH + plateT).toFixed(0)} mm: panodan ön yüze derinlik`);
    s += `<text class="ps-t sm" x="${x0}" y="${y0 - 20}">montaj plakası</text><text class="ps-t sm" x="${x0 + plateT * k}" y="${mid + railW * k / 2 + 14}">DIN ray 35 × 7,5 mm</text>`;
    s += `</svg>`;
    return s;
  }

  /* ---------- ön görünüş ---------- */
  function frontSvg(view, d) {
    const I = PL.panoInternal; const pad = 76, padX = 44;
    const dd = Object.assign({}, d, { x: padX, y: pad + 12 });
    const out = I.drawDevice(dd, view.R.M, () => {}, true).svg;
    const W = d.w + padX * 2, H = d.h + pad * 2 + 24;
    const pos = (L, i) => dd.x + d.w * (i + 0.5) / L.length;
    let call = '';
    I.layout(dd).forEach(it => {
      const x = it.x + (it.off || 0), hi = it.row === 'c'; const by = it.up ? dd.y - (hi ? 66 : 40) : dd.y + d.h + 40;
      call += `<path class="pi-lead" d="M${it.x} ${it.y}${it.off ? 'L' + x + ' ' + (dd.y - 6) : ''}V${by + (it.up ? 11 : -11)}"/><circle class="pi-bdg" cx="${x}" cy="${by}" r="11"/><text class="pi-bt" x="${x}" y="${by + 3.5}" text-anchor="middle">${e(it.t.num)}</text>`;
    });
    return `<svg class="pi-front pano" viewBox="0 0 ${W} ${H}" role="img" aria-label="${e(d.tag)} ön görünüşü">${out}${call}</svg>`;
  }

  /* ---------- canlı durum ---------- */
  function liveText(view, d) {
    const s = view.sim, m = s.motor; const pc = x => Math.round(x * 100) + '%';
    switch (d.kind) {
      case 'contactor': return s.coil[d.name] ? 'Bobin ENERJİLİ: ana kontaklar kapalı, yardımcı NO kapalı, yardımcı NC açık.' : 'Bobin enerjisiz: ana kontaklar açık, yardımcı NO açık, yardımcı NC kapalı.';
      case 'thermal': return s.trip[d.name] ? 'ATTI: 95-96 açık, 97-98 kapalı. Soğuyunca RESET ile kurun.' : 'Normal: 95-96 kapalı, 97-98 açık. Isınma ' + pc(Math.min(1, m.heat / 12)) + '.';
      case 'mcb3': return m.blown ? 'ATTI (kısa devre).' : m.off ? 'Kol AŞAĞIDA: devre açık.' : 'Kol yukarıda: devre kapalı.';
      case 'mcb1': return s.blown[d.id] ? 'ATTI (kısa devre).' : s.off[d.id] ? 'Kol AŞAĞIDA: kumanda devresi açık.' : 'Kol yukarıda: kumanda devresi kapalı.';
      case 'mpcb': return s.trip[d.name] || m.blown ? 'Şalter ATTI.' : 'Şalter kapalı (I).';
      case 'rcd': return s.rcdTrip ? 'RCD ATTI: besleme kesik.' : 'RCD kurulu: kaçak izleniyor.' + (s.leak ? ' (Kaçak var!)' : '');
      case 'timer': { const t = s.tm[d.name]; const p = s.timerProgress(d.name, d.preset); return t && t.en ? 'Bobin enerjili' + (t.out ? ': çıkış değişti.' : ': sayıyor, ilerleme ' + pc(p) + '.') : t && t.out ? 'Bobin gitti, gecikme sayıyor: kontak hâlâ değişik konumda.' : 'Bobin enerjisiz: dinlenme konumu.'; }
      case 'lamp': return s.lampLevel(d.part) > 0.3 ? 'Lamba YANIYOR.' : 'Lamba sönük.';
    }
    return '';
  }

  /* ---------- saha elemanı / klemens / motor içerikleri ---------- */
  function fieldInfo(view, name) {
    const f = view.R.M.field.find(x => x.name === name); if (!f) return null;
    const kindMap = { float: 'Şamandıralı seviye anahtarı', pressure: 'Basınç şalteri', temp: 'Sıcaklık şalteri (termostat)', prox: 'Endüktif (yaklaşma) sensör', srr: 'Sıvı seviye rölesi (elektrotlu)' };
    const title = f.socket ? 'Priz' : f.solenoid ? 'Valf bobini' : f.lamp ? 'Sinyal lambası' : f.estop ? 'Acil stop butonu' : f.sel ? 'Seçici anahtar' : f.ls ? (kindMap[f.kind] || 'Sınır (konum) anahtarı') : f.sw ? 'Anahtar' : (f.blocks[0].t === 'btnNC' ? 'Stop butonu (NC)' : 'Start butonu (NO)');
    const rows = (f.terminals || []).map(t => ({ num: t.num, where: 'saha', role: 'Bağlantı ucu',
      text: '', conn: crumbs(t.net, f, f.tag + ':' + t.num, view.R.ends) })).concat(f.blocks.map(b => {
      const nc = b.t === 'btnNC' || b.t === 'lsnc' || b.t === 'estop';
      const role = nc ? 'NC kontak (' + b.a + '-' + b.b + ')' : 'NO kontak (' + b.a + '-' + b.b + ')';
      const text = nc ? 'Dinlenmede KAPALI: akım geçer. Basılınca (ya da algılayıcı uyarılınca) açılır ve devreyi keser. Stop ve emniyet elemanları NC seçilir; çünkü tel koparsa devre açılır ve makine güvenli tarafta durur.' : 'Dinlenmede AÇIK. Basılınca (ya da algılayıcı uyarılınca) kapanır ve akımı geçirir. Start ve çalıştırma işlevleri için kullanılır.';
      return { num: b.a + ' / ' + b.b, where: 'üst / alt', role, text, conn: crumbs(b.na, f, '', view.R.ends) + '   |   ' + crumbs(b.nb, f, '', view.R.ends) };
    }));
    return { title: f.tag + ' · ' + title, what: f.estop ? 'Mantar başlı, kilitli acil durdurma elemanı. Basılınca kontağı açar ve basılı kalır; çevrilerek serbest bırakılır.' : 'Sahadaki kumanda elemanı. Panodaki klemens şeridi üzerinden kumanda devresine bağlanır.', how: [], care: ['Saha kablosu klemense ferrul ile bağlanmalı, numarası şemadakiyle aynı olmalıdır.'], rows, field: f };
  }
  function stripInfo(view, tag, label) {
    const st = view.R.M.strips.find(x => x.tag === tag); if (!st) return null;
    const rows = st.terms.map(t => {
      let role, text;
      if (st.title === 'Besleme') {
        const cn = { L1: 'kahverengi', L2: 'siyah', L3: 'gri', N: 'mavi', PE: 'yeşil-sarı' }[t.label];
        role = t.label === 'N' ? 'Nötr (N)' : t.label === 'PE' ? 'Koruma iletkeni (PE)' : 'Faz ' + t.label;
        text = t.label === 'PE' ? 'Koruma topraklaması: kaçak ve arıza akımını toprağa taşır. İletken rengi yeşil-sarıdır. Hiçbir zaman anahtar ya da sigortadan geçirilmez; klemense en önce bağlanır, en son sökülür.'
          : t.label === 'N' ? 'Nötr iletkeni: tek fazlı yüklerin ve kumanda bobinlerinin dönüş yoludur. İletken rengi mavidir.'
            : 'Şebekenin ' + t.label + ' fazı tesise bu klemensten girer. Standart iletken rengi ' + cn + '. Bağlantı yukarıdaki koruma elemanına gider.';
      } else if (st.title === 'Motor') {
        role = t.label === 'PE' ? 'Motor koruma iletkeni' : 'Motor uç bağlantısı ' + t.label;
        text = t.label === 'PE' ? 'Motor gövdesinin toprak bağlantısı. Gövdeye temas edilirse kaçak akım güvenli şekilde toprağa gider.' : 'Pano ile motor klemens kutusu arasındaki kablonun ucu. ' + t.label + ' ucu motor sargısının ilgili ucuna gider. Uçların yer değişmesi motorun yönünü ters çevirir.';
      } else {
        role = 'Saha klemensi ' + t.label;
        text = 'Pano dışındaki kumanda elemanlarının (butonlar, algılayıcılar) kablosunun pano içindeki karşılığıdır. Numara şemadaki ' + t.label + ' ile aynıdır; bakım sırasında kablo takibi bu numarayla yapılır.';
      }
      return { num: t.label, where: 'şerit', role, text, conn: crumbs(t.net, null, '', view.R.ends), hl: label && String(t.label) === String(label) };
    });
    return { title: tag + ' · ' + st.title + ' klemens şeridi', what: 'Klemensler panonun giriş-çıkış bağlantı noktalarıdır: kablolar buraya sabit olarak bağlanır, ara bağlantı kolay sökülüp takılır.', how: ['Her klemens iki tarafı birbirine bağlayan bir metal köprüdür; üst ve alt vida aynı noktadır.'], care: ['Klemens vidaları periyodik olarak kontrol edilmeli, yaklaşık tork uygulanmalıdır.'], rows };
  }
  function motorInfo(view, name) {
    const M = view.R.M; const motor = M.strips.find(s => s.motor?.name === name)?.motor || M.motor;
    const sd = motor && motor.sd; const nets = motor?.nets || [];
    const names = sd ? nets.slice(0, 6).concat(['PE']) : ['U1', 'V1', 'W1', 'PE'];
    const rows = names.map(n => ({ num: n, where: 'motor klemens kutusu', role: n === 'PE' ? 'Koruma iletkeni' : 'Sargı ucu ' + n, text: n === 'PE' ? 'Motor gövdesine bağlanan koruma iletkeni.' : /^[UVW]1|^1[UVW]$/.test(n) ? 'Sargının başlangıç ucu. Üç faz sırayla U1-V1-W1 uçlarına bağlanınca motor saat yönünde döner; iki fazın yer değiştirmesi dönüş yönünü ters çevirir.' : 'Sargının bitiş ucu. Üçgen bağlantıda U2, V2, W2 uçları komşu sargının başlangıcına köprülenir; yıldız-üçgen yol vermede bu uçlar kontaktörlerle bağlanır.', conn: crumbs(nets[names.indexOf(n)] || n, null, '', view.R.ends) }));
    return { title: '-' + name + ' · Üç fazlı asenkron motor', what: 'Üç fazlı döner alanla çalışan sincap kafesli asenkron motor. Klemens kutusunda sargı uçları U1-V1-W1 ve U2-V2-W2 olarak işaretlenir.', how: ['Üç faz akımı stator sargılarında döner manyetik alan oluşturur; rotor bu alanı yaklaşık senkron devirle takip eder.', 'İki fazın yeri değişirse alan ters döner, motor ters yöne döner.'], care: ['Dönüş yönü ve bağlantı (yıldız/üçgen) motor etiketindeki gerilime göre seçilir.', 'Gövde mutlaka PE ile topraklanmalıdır.'], rows };
  }

  /* ---------- pencere ---------- */
  function row(r) {
    return h('tr', { class: r.hl ? 'hl' : null }, h('td', { class: 'pi-n' }, r.num), h('td', null, r.where), h('td', null, h('b', null, r.role), h('div', { class: 'small muted' }, r.text)), h('td', { class: 'small' }, r.conn));
  }
  function open(view, key) {
    const [type, a, b] = String(key).split(':'); let info = null, front = '', side = '', live = null, d = null;
    const M = view.R.M;
    if (type === 'dev') {
      d = M.rail.find(x => x.key === a); if (!d) return;
      const K = KINDS[d.kind] || { title: d.kind, what: '', how: [], care: [] };
      const rows = [];
      [['üst', d.top], ['alt', d.bot]].forEach(([wh, L]) => L.forEach(t => { const ti = termText(d.kind, t.num, d); rows.push({ num: t.num, where: wh, role: ti.role, text: ti.text, conn: crumbs(t.net, d, d.tag + ':' + t.num, view.R.ends) }); }));
      info = { title: d.tag + ' · ' + K.title + (d.rating ? ' (' + d.rating + ')' : ''), what: K.what, how: K.how, care: K.care, rows };
      front = frontSvg(view, d); side = sideSvg(d.kind); live = view.sim ? () => liveText(view, d) : null;
    } else if (type === 'field') { info = fieldInfo(view, a); if (!info) return; }
    else if (type === 'strip') { info = stripInfo(view, a, b); if (!info) return; }
    else if (type === 'motor') { info = motorInfo(view, a); }
    if (!info) return;
    closeInfo();
    const livep = h('p', { class: 'pi-live', role: 'status' });
    const upd = () => { if (live) livep.textContent = live(); };
    upd(); const iv = live ? setInterval(upd, 350) : null;
    const dlg = h('div', { class: 'pi-dlg', role: 'dialog', 'aria-modal': 'true', 'aria-label': info.title },
      h('div', { class: 'pi-head' }, h('h3', null, info.title), h('button', { class: 'btn small', onclick: () => close(), 'aria-label': 'Kapat' }, 'Kapat ✕')),
      h('div', { class: 'pi-body' },
        h('div', { class: 'pi-views' },
          front ? h('figure', null, h('div', { html: front }), h('figcaption', { class: 'small muted' }, 'Ön görünüş: numaralı daireler klemens uçlarını gösterir. Kontaktörde A1/A2 üst basamakta, ana uçlar altındaki sırada durur.')) : null,
          side ? h('figure', null, h('div', { html: side }), h('figcaption', { class: 'small muted' }, 'Yan görünüş ve yükseklikler. Ölçüler tipik değerlerdir; üreticiye göre değişir.')) : null,
          info.field ? h('div', { class: 'pi-note small muted' }, 'Bu eleman saha tarafındadır. Ön resmi için pano görünümünde ilgili butona ya da algılayıcıya bakın; aşağıda kontak uçlarının görevi yazar.') : null),
        h('div', { class: 'pi-txt' },
          livep,
          h('h4', null, 'Ne işe yarar?'), h('p', null, info.what),
          info.how && info.how.length ? h('div', null, h('h4', null, 'Nasıl çalışır?'), h('ul', null, info.how.map(x => h('li', null, x)))) : null,
          info.care && info.care.length ? h('div', null, h('h4', null, 'Sahada dikkat'), h('ul', null, info.care.map(x => h('li', null, x)))) : null)),
      h('div', { class: 'pi-tbl' }, h('h4', null, 'Klemensler ve görevleri'),
        h('div', { class: 'pi-scroll' }, h('table', null, h('thead', null, h('tr', null, h('th', null, 'Uç'), h('th', null, 'Konum'), h('th', null, 'Görevi'), h('th', null, 'Bu devrede bağlı olduğu yer'))), h('tbody', null, info.rows.map(row))))));
    const ov = h('div', { class: 'pi-ov', onclick: ev => { if (ev.target === ov) close(); } }, dlg);
    function close() { if (iv) clearInterval(iv); if (PL.PanelInfo._ov) { PL.PanelInfo._ov.remove(); PL.PanelInfo._ov = null; } document.removeEventListener('keydown', esc); }
    const esc = ev => { if (ev.key === 'Escape') close(); };
    document.addEventListener('keydown', esc);
    (view.isFull?.() ? view.host : document.body).append(ov); PL.PanelInfo._ov = ov; PL.PanelInfo._close = close;
    dlg.querySelector('button').focus();
  }
  function closeInfo() { if (PL.PanelInfo._close) PL.PanelInfo._close(); }

  PL.PanelInfo = { open, close: closeInfo, termText, DIMS, KINDS };
})(window);
