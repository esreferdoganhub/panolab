/* PanoLab — hazır devreler, arıza görevleri ve soru bankası */
(function (root) {
  'use strict';
  const PITCH = 3;

  class B {
    constructor(id, name, sec, desc) {
      this.c = { id, name, sec, desc, parts: [], wires: [], faults: [], seq: 0, power: null, steps: [] };
      this.cols = [];
    }
    nid(p) { this.c.seq++; return p + this.c.seq; }
    part(t, x, y, props = {}) { const p = Object.assign({ id: this.nid('p'), t, x, y, r: 0 }, props); this.c.parts.push(p); return p; }
    wire(x1, y1, x2, y2) { this.c.wires.push({ id: this.nid('w'), x1, y1, x2, y2 }); }
    /* sütun: raydan (y=2) iner, elemanları üst üste dizer. item: ['tip', {props}] ya da 'w' */
    col(x, items, opt = {}) {
      let y = opt.y != null ? opt.y : 3;
      if (opt.from) this.wire(opt.from[0], opt.from[1], x, opt.from[1]);
      else this.wire(x, 2, x, 3);
      const tops = [];
      for (const it of items) {
        tops.push(y);
        if (it === 'w') this.wire(x, y, x, y + 2);
        else this.part(it[0], x, y, it[1] || {});
        this.wire(x, y + 2, x, y + PITCH);
        y += PITCH;
      }
      const col = { x, end: y, tops, toN: opt.toN !== false };
      this.cols.push(col);
      return col;
    }
    /* paralel kol: xMain sütunundaki yTop düğümünden xPar'a çıkar, elemanları dizer, geri bağlanır */
    par(xMain, xPar, yTop, items) {
      this.wire(xMain, yTop, xPar, yTop);
      let y = yTop;
      items.forEach((it, i) => {
        if (it === 'w') this.wire(xPar, y, xPar, y + 2);
        else this.part(it[0], xPar, y, it[1] || {});
        if (i < items.length - 1) this.wire(xPar, y + 2, xPar, y + PITCH);
        y += PITCH;
      });
      const yb = y - PITCH + 2;
      this.wire(xPar, yb, xMain, yb);
    }
    /* serbest kaynaklı devre: ortak L barası çizilmez; kaynaklar ve L sembolleri elle yerleştirilir, yalnızca N barası ve bobin-N bağlantıları eklenir */
    done2(opts = {}) {
      const c = this.c;
      const maxX = Math.max(...this.cols.map(k => k.x));
      const bot = Math.max(...this.cols.map(k => k.end)) + 1;
      this.part('N', 0, bot, { name: 'N' });
      this.wire(0, bot, maxX, bot);
      for (const k of this.cols) if (k.toN) this.wire(k.x, k.end, k.x, bot);
      if (opts.power) c.power = opts.power;
      if (opts.steps) c.steps = opts.steps;
      return root.PL.normalize(c);
    }
    done(opts = {}) {
      const c = this.c;
      const maxX = Math.max(...this.cols.map(k => k.x));
      const bot = Math.max(...this.cols.map(k => k.end)) + 1;
      this.part('L', 0, 2, { name: 'L1' });
      this.wire(0, 2, 1, 2);
      this.part('fuse', 1, 2, { r: 1, name: opts.fuse || (opts.power ? 'F3' : 'F1') });
      this.wire(3, 2, maxX, 2);
      this.part('N', 0, bot, { name: 'N' });
      this.wire(0, bot, maxX, bot);
      for (const k of this.cols) if (k.toN) this.wire(k.x, k.end, k.x, bot);
      if (opts.power) c.power = opts.power;
      if (opts.steps) c.steps = opts.steps;
      return root.PL.normalize(c);
    }
  }

  const P = [];

  // 1 — Temel
  (() => {
    const b = new B('temel', 'NO, NC buton ve anahtar', 'Temel bağlantılar',
      'Normalde açık (NO) butona basınca devre kapanır. Normalde kapalı (NC) butona basınca devre açılır. Anahtar ise konumunu korur.');
    b.col(5, [['btnNO', { name: 'S1', label: 'NO' }], ['lamp', { name: 'H1', color: 'green' }]]);
    b.col(11, [['btnNC', { name: 'S2', label: 'NC' }], ['lamp', { name: 'H2', color: 'yellow' }]]);
    b.col(17, [['sw', { name: 'S3', label: 'Anahtar' }], ['lamp', { name: 'H3', color: 'red' }]]);
    P.push(b.done({ steps: [
      { text: 'Devrede üç ayrı akım yolu var. Her biri L fazından N nötrüne kadar uzanır. Başlangıçta yalnızca H2 yanar, çünkü S2 normalde kapalı bir butondur.' },
      { text: 'S1 normalde açık (NO) butondur. Basıldığında kontakları kapanır ve H1 yanar.', act: { type: 'press', target: 'S1' } },
      { text: 'Buton bırakılınca yay onu geri iter, kontak açılır ve H1 söner. Butonlar kalıcı konum tutmaz.', act: { type: 'release', target: 'S1' } },
      { text: 'S2 normalde kapalı (NC) butondur. Basıldığında kontak açılır ve H2 söner.', act: { type: 'press', target: 'S2' } },
      { text: 'Bırakınca S2 tekrar kapanır, H2 yeniden yanar.', act: { type: 'release', target: 'S2' } },
      { text: 'S3 bir anahtardır. Bir kez çevrildiğinde konumunu korur, H3 elinizi çektikten sonra da yanmaya devam eder.', act: { type: 'toggle', target: 'S3' } },
      { text: 'Anahtar geri çevrilince H3 söner.', act: { type: 'toggle', target: 'S3' } }
    ] }));
  })();

  // 2 — Mühürleme
  (() => {
    const b = new B('muhurleme', 'Mühürleme (Start-Stop)', 'Mühürleme',
      'Start butonuna kısa bir basış motoru çalıştırır. K1 kendi 13-14 kontağıyla Start butonunu köprüler ve kendini tutar. Stop ya da termik devreyi açar.');
    const a = b.col(5, [['th', { ref: 'F2' }], ['btnNC', { name: 'S1', label: 'Stop' }], ['btnNO', { name: 'S2', label: 'Start' }], ['coil', { name: 'K1', label: 'Motor' }]]);
    b.par(5, 9, a.tops[2], [['no', { ref: 'K1' }]]);
    b.col(14, [['no', { ref: 'K1' }], ['lamp', { name: 'H1', color: 'green', label: 'Çalışıyor' }]]);
    b.col(19, [['thno', { ref: 'F2' }], ['lamp', { name: 'H2', color: 'red', label: 'Arıza' }]]);
    P.push(b.done({ power: { type: 'direct', main: 'K1', thermal: 'F2' }, steps: [
      { text: 'Bu devre motoru bir butonla çalıştırıp başka bir butonla durdurur. Şu anda K1 bobininde gerilim yok, motor duruyor.' },
      { text: 'Start (S2) butonuna basılınca akım F2, S1 ve S2 üzerinden K1 bobinine ulaşır. K1 çeker ve motor döner.', act: { type: 'press', target: 'S2' } },
      { text: 'Start bırakıldı ama motor durmadı. K1’in 13-14 kontağı Start’a paralel bağlı ve kapandı. Bobin artık bu kontak üzerinden beslenir. Buna mühürleme denir.', act: { type: 'release', target: 'S2' } },
      { text: 'Stop (S1) normalde kapalıdır. Basılınca bobin akımı kesilir, K1 bırakır ve mühür kontağı da açılır.', act: { type: 'press', target: 'S1' } },
      { text: 'Stop bırakıldığında motor tekrar çalışmaz. Mühür kontağı açık olduğu için yeniden Start’a basmak gerekir.', act: { type: 'release', target: 'S1' } },
      { text: 'Motor tekrar çalıştırıldı.', act: { type: 'press', target: 'S2' } },
      { act: { type: 'release', target: 'S2' }, text: 'Şimdi motorun aşırı yüklendiğini düşünelim.' },
      { text: 'Termik röle F2 attı. 95-96 kontağı açılır, K1 bırakır. 97-98 kontağı kapanır ve arıza lambası H2 yanar.', act: { type: 'trip', target: 'F2' } },
      { text: 'Termik soğuduktan sonra resetlenir. Arıza lambası söner, motor yeniden Start beklemektedir.', act: { type: 'reset', target: 'F2' } }
    ] }));
  })();

  // 3 — Kesik ve sürekli
  (() => {
    const b = new B('kesik', 'Kesik ve sürekli çalışma', 'Mühürleme',
      'S2 ile motor sürekli çalışır. S3 basılı tutulduğu sürece motor döner, bırakınca durur. S3’ün NC kontağı mühür yolunu açtığı için kesik çalışmada mühürleme olmaz.');
    const a = b.col(5, [['th', { ref: 'F2' }], ['btnNC', { name: 'S1', label: 'Stop' }], ['btnNO', { name: 'S2', label: 'Sürekli' }], 'w', ['coil', { name: 'K1' }]]);
    b.par(5, 9, a.tops[2], [['btnNO', { name: 'S3', label: 'Kesik' }], 'w']);
    b.par(5, 13, a.tops[2], [['no', { ref: 'K1' }], ['btnNC', { name: 'S3' }]]);
    b.col(18, [['no', { ref: 'K1' }], ['lamp', { name: 'H1', color: 'green' }]]);
    P.push(b.done({ power: { type: 'direct', main: 'K1', thermal: 'F2' }, steps: [
      { text: 'S3 iki kontaklı bir butondur: bir NO ve bir NC kontağı aynı anda hareket eder.' },
      { text: 'S3’e basıldı. NO kontağı kapanır ve K1 çeker. Aynı anda NC kontağı açılır ve mühür yolunu keser.', act: { type: 'press', target: 'S3' } },
      { text: 'S3 bırakılınca K1 kendini tutamaz ve motor durur. Buna kesik (jog) çalışma denir. Malzemeyi adım adım konumlandırmak için kullanılır.', act: { type: 'release', target: 'S3' } },
      { text: 'S2’ye basıldı: K1 çeker.', act: { type: 'press', target: 'S2' } },
      { text: 'S2 bırakıldı. Mühür yolu kapalı olduğu için motor sürekli çalışır.', act: { type: 'release', target: 'S2' } },
      { text: 'Stop ile durdurulur.', act: { type: 'press', target: 'S1' } },
      { act: { type: 'release', target: 'S1' }, text: 'Devre başlangıç durumuna döndü.' }
    ] }));
  })();

  // 4 — İki yerden kumanda
  (() => {
    const b = new B('ikiyer', 'İki yerden kumanda', 'Mühürleme',
      'Stop butonları seri, Start butonları paralel bağlanır. Motor iki ayrı noktadan da çalıştırılıp durdurulabilir.');
    const a = b.col(5, [['th', { ref: 'F2' }], ['btnNC', { name: 'S1', label: 'Stop 1' }], ['btnNC', { name: 'S3', label: 'Stop 2' }], ['btnNO', { name: 'S2', label: 'Start 1' }], ['coil', { name: 'K1' }]]);
    b.par(5, 9, a.tops[3], [['btnNO', { name: 'S4', label: 'Start 2' }]]);
    b.par(5, 13, a.tops[3], [['no', { ref: 'K1' }]]);
    b.col(18, [['no', { ref: 'K1' }], ['lamp', { name: 'H1', color: 'green' }]]);
    P.push(b.done({ power: { type: 'direct', main: 'K1', thermal: 'F2' }, steps: [
      { text: 'Start butonları paralel bağlıdır. Herhangi biri kapanınca K1 çeker.' },
      { text: 'İkinci noktadaki Start 2 (S4) ile motor çalıştırıldı.', act: { type: 'press', target: 'S4' } },
      { text: 'Mühür kontağı K1 13-14 motoru çalışır tutar.', act: { type: 'release', target: 'S4' } },
      { text: 'Stop butonları seri bağlıdır. Hangisi açılırsa açılsın devre kesilir. Burada birinci noktadaki Stop 1 kullanıldı.', act: { type: 'press', target: 'S1' } },
      { act: { type: 'release', target: 'S1' }, text: 'Motor durdu.' }
    ] }));
  })();

  // 5 — İleri-geri
  (() => {
    const b = new B('ilerigeri', 'İleri-geri (elektriksel kilitleme)', 'Yön değiştirme',
      'K1 motoru ileri, K2 geri döndürür. Her bobinin yoluna diğer kontaktörün NC kontağı konmuştur. Böylece iki kontaktör aynı anda çekemez ve fazlar kısa devre olmaz.');
    const a = b.col(5, [['th', { ref: 'F2' }], ['btnNC', { name: 'S1', label: 'Stop' }], ['btnNO', { name: 'S2', label: 'İleri' }], ['nc', { ref: 'K2' }], ['coil', { name: 'K1', label: 'İleri' }]]);
    b.par(5, 9, a.tops[2], [['no', { ref: 'K1' }]]);
    b.col(14, [['btnNO', { name: 'S3', label: 'Geri' }], ['nc', { ref: 'K1' }], ['coil', { name: 'K2', label: 'Geri' }]], { from: [5, a.tops[2]], y: a.tops[2] });
    b.par(14, 18, a.tops[2], [['no', { ref: 'K2' }]]);
    b.col(23, [['no', { ref: 'K1' }], ['lamp', { name: 'H1', color: 'green', label: 'İleri' }]]);
    b.col(28, [['no', { ref: 'K2' }], ['lamp', { name: 'H2', color: 'yellow', label: 'Geri' }]]);
    b.col(33, [['thno', { ref: 'F2' }], ['lamp', { name: 'H3', color: 'red', label: 'Arıza' }]]);
    P.push(b.done({ power: { type: 'reversing', main: 'K1', rev: 'K2', thermal: 'F2' }, steps: [
      { text: 'Güç devresinde K2 iki fazın yerini değiştirir. Bu yüzden motor ters yöne döner. K1 ve K2 aynı anda çekerse fazlar birbirine değer.' },
      { text: 'İleri butonu (S2): K1 çeker, motor ileri döner.', act: { type: 'press', target: 'S2' } },
      { text: 'K1 mühürlendi. K1’in NC kontağı geri yolunda açıldı.', act: { type: 'release', target: 'S2' } },
      { text: 'Motor ileri dönerken Geri’ye (S3) basıldı. K1’in NC kontağı açık olduğu için K2 çekemiyor. Buna elektriksel kilitleme denir.', act: { type: 'press', target: 'S3' } },
      { act: { type: 'release', target: 'S3' }, text: 'Yön değiştirmek için önce durdurmak gerekir.' },
      { text: 'Stop ile K1 bıraktı. Motor yavaşlayarak durur.', act: { type: 'press', target: 'S1' } },
      { act: { type: 'release', target: 'S1' }, text: 'K1’in NC kontağı yeniden kapandı.' },
      { act: { type: 'wait', sec: 2.5 }, text: 'Motorun durması bekleniyor.' },
      { text: 'Geri butonu: K2 çeker, motor ters yönde döner.', act: { type: 'press', target: 'S3' } },
      { act: { type: 'release', target: 'S3' }, text: 'Motor geri yönde çalışmaya devam ediyor.' }
    ] }));
  })();

  // 5b — Garaj kapısı: sınır anahtarlı ileri-geri
  (() => {
    const b = new B('garaj', 'Garaj kapısı (sınır anahtarlı)', 'Yön değiştirme',
      'K1 kapıyı açar, K2 kapatır. Kapı en üste gelince üst sınır anahtarı B1, yere inince alt sınır anahtarı B2 basılır ve motoru kendiliğinden durdurur. Sağ alttaki sahnede kapıyı izleyin.');
    const a = b.col(5, [['th', { ref: 'F2' }], ['btnNC', { name: 'S1', label: 'Stop' }], ['btnNO', { name: 'S2', label: 'Aç' }], ['lsnc', { name: 'B1', label: 'Üst sınır' }], ['nc', { ref: 'K2' }], ['coil', { name: 'K1', label: 'Aç' }]]);
    b.par(5, 9, a.tops[2], [['no', { ref: 'K1' }]]);
    b.col(14, [['btnNO', { name: 'S3', label: 'Kapat' }], ['lsnc', { name: 'B2', label: 'Alt sınır' }], ['nc', { ref: 'K1' }], ['coil', { name: 'K2', label: 'Kapat' }]], { from: [5, a.tops[2]], y: a.tops[2] });
    b.par(14, 18, a.tops[2], [['no', { ref: 'K2' }]]);
    b.col(23, [['ls', { name: 'B1', label: 'Üst sınır' }], ['lamp', { name: 'H1', color: 'green', label: 'Açık' }]]);
    b.col(28, [['ls', { name: 'B2', label: 'Alt sınır' }], ['lamp', { name: 'H2', color: 'yellow', label: 'Kapalı' }]]);
    b.col(33, [['thno', { ref: 'F2' }], ['lamp', { name: 'H3', color: 'red', label: 'Arıza' }]]);
    const c = b.done({ power: { type: 'reversing', main: 'K1', rev: 'K2', thermal: 'F2' }, steps: [
      { text: 'Kapıyı bir motor açar ve kapatır: K1 motoru ileri (kapı yukarı), K2 geri (kapı aşağı) döndürür. Kapı kapalı başlar, alt sınır anahtarı B2 basılıdır: NC kontağı açık, NO kontağı kapalı, “Kapalı” lambası yanıyor.' },
      { text: 'Aç butonu (S2): K1 çeker ve 13-14 kontağıyla kendini mühürler. Kapı yukarı kalkar, B2 serbest kalır ve “Kapalı” lambası söner.', act: { type: 'press', target: 'S2' } },
      { act: { type: 'release', target: 'S2' }, text: 'Butonu bıraktınız, kapı açılmaya devam ediyor.' },
      { act: { type: 'wait', sec: 7.5 }, text: 'Kapı en üste geliyor. Orada üst sınır anahtarı B1’e basar: B1’in NC kontağı (11-12) K1’in yolunu keser, motor kendiliğinden durur. NO kontağı (23-24) “Açık” lambasını yakar.' },
      { text: 'Kapı açıkken Aç’a yeniden basmak işe yaramaz: B1 basılı olduğu için K1 çekemez. Sınır anahtarı motorun kapıyı tavana dayamasını önler.', act: { type: 'press', target: 'S2' } },
      { act: { type: 'release', target: 'S2' }, text: 'Kapatmak için Kapat butonu kullanılır.' },
      { text: 'Kapat butonu (S3): K2 çeker, motor ters döner ve kapı iner. B1 serbest kalır, “Açık” lambası söner.', act: { type: 'press', target: 'S3' } },
      { act: { type: 'release', target: 'S3' }, text: 'K2 mühürlü, kapı inmeye devam ediyor.' },
      { act: { type: 'wait', sec: 7.5 }, text: 'Kapı yere inince alt sınır anahtarı B2 basılır, NC kontağı K2’yi bırakır. Sınır anahtarı olmasaydı motor kapıyı yere bastırmaya devam eder ve termik atardı.' }
    ] });
    c.scene = { type: 'door', up: 'B1', down: 'B2', travel: 6, start: 0 };
    P.push(c);
  })();

  // 5c — Su deposu: şamandıralı iki seviyeli pompa kontrolü
  (() => {
    const b = new B('depo', 'Su deposu (şamandıralı pompa)', 'Algılayıcılar',
      'Pompa motoru depoyu doldurur. Alt şamandıra B1 su azalınca pompayı çalıştırır, üst şamandıra B2 depo dolunca durdurur. K1’in mühür kontağı seviyeyi iki şamandıra arasında tutar. Sağ alttaki sahnede depoyu izleyin, musluğu açıp kapatabilirsiniz.');
    const fl = (name, label) => ({ name, label, kind: 'float' });
    const a = b.col(5, [['th', { ref: 'F2' }], ['btnNC', { name: 'S1', label: 'Stop' }], ['sw', { name: 'S2', label: 'Otomatik' }], ['lsnc', fl('B2', 'Üst seviye')], ['lsnc', fl('B1', 'Alt seviye')], ['coil', { name: 'K1', label: 'Pompa' }]]);
    b.par(5, 9, a.tops[4], [['no', { ref: 'K1' }]]);
    b.col(15, [['no', { ref: 'K1' }], ['lamp', { name: 'H1', color: 'green', label: 'Pompa' }]]);
    b.col(20, [['lsnc', fl('B1', 'Alt seviye')], ['lamp', { name: 'H2', color: 'yellow', label: 'Su az' }]]);
    b.col(25, [['thno', { ref: 'F2' }], ['lamp', { name: 'H3', color: 'red', label: 'Arıza' }]]);
    const c = b.done({ power: { type: 'direct', main: 'K1', thermal: 'F2' }, steps: [
      { text: 'Depo yarı dolu ve musluk açık, su harcanıyor. Pompayı iki şamandıra yönetir: alt şamandıra B1 ve üst şamandıra B2. Su şamandıraya ulaşınca onu kaldırır ve kontaklarını değiştirir.' },
      { text: 'Otomatik anahtarı (S2) açıldı. Su alt şamandıranın üstünde: B1 kalkık, NC kontağı (11-12) açık. Pompa çalışmaz.', act: { type: 'toggle', target: 'S2' } },
      { act: { type: 'wait', sec: 9.5 }, text: 'Su harcandıkça seviye düşer. Alt şamandıra B1 düşünce NC kontağı kapanır: K1 çeker ve 13-14 kontağıyla kendini mühürler. Pompa çalışır, B1’in ikinci NC kontağı (21-22) “Su az” lambasını yakar.' },
      { act: { type: 'wait', sec: 4 }, text: 'Seviye yükselince B1 yeniden kalkar, kontağı açılır. K1 mühür kontağı sayesinde çekili kalır, pompa durmaz. Mühür olmasaydı pompa alt seviyede sürekli açılıp kapanırdı.' },
      { act: { type: 'wait', sec: 10 }, text: 'Su üst şamandıraya ulaşınca B2’nin NC kontağı açılır, K1 bırakır ve pompa durur. Böylece seviye iki şamandıra arasında tutulur.' },
      { act: { type: 'tapoff', target: 'Musluk' }, text: 'Musluk kapatıldı: su harcanmıyor, seviye sabit kalır ve pompa çalışmaz.' }
    ] });
    c.scene = { type: 'tank', low: 'B1', high: 'B2', lowAt: 0.25, highAt: 0.85, fill: 0.08, drain: 0.03, start: 0.5 };
    P.push(c);
  })();

  // ---- IEC 60617 el kitabından esinlenen yeni örnekler: güvenlik, seçici, algılayıcı, hız ve yol verme ----
  // Seçici anahtar (I / 0 / II)
  (() => {
    const b = new B('secici', 'Üç konumlu seçici anahtar', 'Temel bağlantılar',
      'Seçici anahtarın iki NO kontağı vardır: I konumunda birinci, II konumunda ikinci kontak kapanır. 0 konumunda ikisi de açıktır.');
    b.col(5, [['sel1', { name: 'S1', label: 'I / 0 / II' }], ['lamp', { name: 'H1', color: 'green', label: 'Konum I' }]]);
    b.col(11, [['sel2', { name: 'S1', label: 'I / 0 / II' }], ['lamp', { name: 'H2', color: 'yellow', label: 'Konum II' }]]);
    P.push(b.done({ steps: [
      { text: 'S1 üç konumlu bir seçici anahtardır ve ortada (0) durur. İki ayrı kontağı vardır: birincisi I konumunda, ikincisi II konumunda kapanır. Anahtara tıkladıkça konum 0, I, II, 0 diye değişir.' },
      { text: 'Seçici I konumuna alındı: birinci kontak (13-14) kapandı ve yeşil lamba yandı.', act: { type: 'sel', target: 'S1', pos: 1 } },
      { text: 'Seçici 0 konumuna döndü: iki kontak da açık, iki lamba da sönük.', act: { type: 'sel', target: 'S1', pos: 0 } },
      { text: 'II konumunda ikinci kontak (23-24) kapanır ve sarı lamba yanar. Birinci kontak açıktır; aynı anda yalnız bir konum seçilebilir.', act: { type: 'sel', target: 'S1', pos: 2 } }
    ] }));
  })();

  // Acil stop'lu start-stop
  (() => {
    const b = new B('acilstop', 'Acil stop’lu start-stop', 'Güvenlik',
      'Acil stop mantar başlı, kilitli ve normalde kapalı (NC) kontaklıdır. Basılınca kontağı açar ve basılı kalır. Çevrilerek serbest bırakılsa bile motor kendiliğinden çalışmaz, yeniden Start gerekir.');
    const a = b.col(5, [['th', { ref: 'F2' }], ['estop', { name: 'S0', label: 'Acil stop' }], ['btnNC', { name: 'S1', label: 'Stop' }], ['btnNO', { name: 'S2', label: 'Start' }], ['coil', { name: 'K1', label: 'Motor' }]]);
    b.par(5, 9, a.tops[3], [['no', { ref: 'K1' }]]);
    b.col(14, [['no', { ref: 'K1' }], ['lamp', { name: 'H1', color: 'green', label: 'Çalışıyor' }]]);
    b.col(19, [['thno', { ref: 'F2' }], ['lamp', { name: 'H2', color: 'red', label: 'Arıza' }]]);
    P.push(b.done({ power: { type: 'direct', main: 'K1', thermal: 'F2' }, steps: [
      { text: 'Acil stop butonu (S0) normalde kapalı (NC) kontaklıdır ve Stop ile seri bağlıdır. Mantar başlıdır: basılınca kilitlenir. Bu devrede Stop ve Start ile normal çalışma yapılır, acil durumda ise mantara basılır.' },
      { text: 'Start: K1 çeker, mühürlenir ve motor çalışır. Acil stop kontağı (11-12) kapalıdır, akım içinden geçer.', act: { type: 'press', target: 'S2' } },
      { text: 'Start bırakıldı, K1 mühür kontağıyla çekili kalır.', act: { type: 'release', target: 'S2' } },
      { text: 'Acil stop’a basıldı: mantar kilitlendi, NC kontağı açıldı. Bobin yolu kesildiği için K1 hemen bıraktı ve motor durdu. Acil stop, Stop’tan farklı olarak basılı kalır.', act: { type: 'toggle', target: 'S0' } },
      { text: 'Acil stop basılıyken Start’a basmak işe yaramaz: akım acil stop kontağında kesik.', act: { type: 'press', target: 'S2' } },
      { text: 'Start bırakıldı, motor hâlâ durgun.', act: { type: 'release', target: 'S2' } },
      { text: 'Acil stop çevrilerek serbest bırakıldı, kontağı yeniden kapandı. Motor kendiliğinden çalışmadı, çünkü mühür kaybolmuştu. Güvenlik için yeniden Start gerekir.', act: { type: 'toggle', target: 'S0' } },
      { text: 'Start ile motor yeniden çalışır.', act: { type: 'press', target: 'S2' } },
      { text: 'Start bırakıldı, motor çalışmaya devam ediyor.', act: { type: 'release', target: 'S2' } }
    ] }));
  })();

  // Emniyet kapaklı makine
  (() => {
    const b = new B('kapak', 'Emniyet kapaklı makine', 'Güvenlik',
      'Makinenin koruyucu kapağında bir konum anahtarı (B1) vardır. Kapak kapalıyken kontağı kapalıdır. Kapak açılınca motor durur ve kapak açıkken çalıştırılamaz.');
    const a = b.col(5, [['th', { ref: 'F2' }], ['estop', { name: 'S0', label: 'Acil stop' }], ['btnNC', { name: 'S1', label: 'Stop' }], ['ls', { name: 'B1', label: 'Kapak' }], ['btnNO', { name: 'S2', label: 'Start' }], ['coil', { name: 'K1', label: 'Motor' }]]);
    b.par(5, 9, a.tops[4], [['no', { ref: 'K1' }]]);
    b.col(14, [['ls', { name: 'B1', label: 'Kapak' }], ['lamp', { name: 'H1', color: 'green', label: 'Kapak kapalı' }]]);
    b.col(19, [['no', { ref: 'K1' }], ['lamp', { name: 'H2', color: 'yellow', label: 'Çalışıyor' }]]);
    P.push(b.done({ power: { type: 'direct', main: 'K1', thermal: 'F2' }, steps: [
      { text: 'Koruyucu kapağın konum anahtarı B1 seri bağlıdır. Kapak açıkken anahtar basılı değildir ve kontağı açıktır. Başlangıçta kapak açıktır.' },
      { text: 'Kapak kapatıldı: B1 basıldı, kontağı kapandı ve “Kapak kapalı” lambası yandı.', act: { type: 'press', target: 'B1', limit: true } },
      { text: 'Start: K1 çeker ve motor çalışır.', act: { type: 'press', target: 'S2' } },
      { text: 'Start bırakıldı, K1 mühürlü.', act: { type: 'release', target: 'S2' } },
      { text: 'Motor çalışırken kapak açıldı: B1 serbest kaldı, kontağı açıldı ve K1 hemen bıraktı. Kapak açıkken motor çalışamaz.', act: { type: 'release', target: 'B1', limit: true } },
      { text: 'Kapak açıkken Start’a basmak işe yaramaz.', act: { type: 'press', target: 'S2' } },
      { text: 'Start bırakıldı.', act: { type: 'release', target: 'S2' } }
    ] }));
  })();

  // Üç yerden kumanda
  (() => {
    const b = new B('ucyer', 'Üç yerden kumanda', 'Mühürleme',
      'Motor A, B ve C noktalarının herhangi birinden başlatılıp durdurulabilir. Start butonları paralel, Stop butonları seri bağlanır.');
    const a = b.col(5, [['th', { ref: 'F2' }], ['btnNC', { name: 'S1', label: 'Stop A' }], ['btnNC', { name: 'S2', label: 'Stop B' }], ['btnNC', { name: 'S3', label: 'Stop C' }], ['btnNO', { name: 'S4', label: 'Start A' }], ['coil', { name: 'K1', label: 'Motor' }]]);
    b.par(5, 10, a.tops[4], [['btnNO', { name: 'S5', label: 'Start B' }]]);
    b.par(5, 15, a.tops[4], [['btnNO', { name: 'S6', label: 'Start C' }]]);
    b.par(5, 20, a.tops[4], [['no', { ref: 'K1' }]]);
    b.col(26, [['no', { ref: 'K1' }], ['lamp', { name: 'H1', color: 'green', label: 'Çalışıyor' }]]);
    P.push(b.done({ power: { type: 'direct', main: 'K1', thermal: 'F2' }, steps: [
      { text: 'Üç kumanda noktasında (A, B, C) birer Start ve Stop butonu vardır. Start butonları birbirine paralel, Stop butonları seri bağlıdır; böylece herhangi bir Start çalıştırır, herhangi bir Stop durdurur.' },
      { text: 'B noktasındaki Start (S5) ile motor çalıştırıldı.', act: { type: 'press', target: 'S5' } },
      { text: 'Buton bırakıldı, K1 mühürlendi.', act: { type: 'release', target: 'S5' } },
      { text: 'C noktasındaki Stop (S3) ile motor durduruldu. Stop’lar seri olduğu için üçünden biri yeter.', act: { type: 'press', target: 'S3' } },
      { text: 'Stop bırakıldı, motor durgun.', act: { type: 'release', target: 'S3' } },
      { text: 'A noktasındaki Start (S4) ile yeniden çalıştırıldı.', act: { type: 'press', target: 'S4' } },
      { text: 'Bırakıldı, motor çalışmaya devam ediyor.', act: { type: 'release', target: 'S4' } }
    ] }));
  })();

  // İki hızlı motor (ayrı sargılı)
  (() => {
    const b = new B('ikihiz', 'İki hızlı motor (ayrı sargılı)', 'Hız kontrolü',
      'Motorun iki ayrı sargısı vardır: K1 düşük hız, K2 yüksek hız sargısını besler. İkisi aynı anda çekerse sargılar kısa devre olur, bu yüzden birbirini NC kontakla kilitler.');
    const a = b.col(5, [['th', { ref: 'F2' }], ['th', { ref: 'F3' }], ['btnNC', { name: 'S1', label: 'Stop' }], ['btnNO', { name: 'S2', label: 'Düşük hız' }], ['nc', { ref: 'K2' }], ['coil', { name: 'K1', label: 'Düşük' }]]);
    b.par(5, 9, a.tops[3], [['no', { ref: 'K1' }]]);
    b.col(14, [['btnNO', { name: 'S3', label: 'Yüksek hız' }], ['nc', { ref: 'K1' }], ['coil', { name: 'K2', label: 'Yüksek' }]], { from: [5, a.tops[3]], y: a.tops[3] });
    b.par(14, 18, a.tops[3], [['no', { ref: 'K2' }]]);
    b.col(23, [['no', { ref: 'K1' }], ['lamp', { name: 'H1', color: 'green', label: 'Düşük hız' }]]);
    b.col(28, [['no', { ref: 'K2' }], ['lamp', { name: 'H2', color: 'yellow', label: 'Yüksek hız' }]]);
    b.col(33, [['thno', { ref: 'F2' }], ['lamp', { name: 'H3', color: 'red', label: 'Arıza' }]]);
    P.push(b.done({ power: { type: 'twospeed', main: 'K1', rev: 'K2', thermal: 'F2', thermal2: 'F3' }, steps: [
      { text: 'Güç devresinde motorun iki sargısı vardır: düşük hızda 1U-1V-1W, yüksek hızda 2U-2V-2W beslenir. Her sargının kendi termiği (F2, F3) vardır; ikisinin NC kontağı kumandada seri bağlıdır.' },
      { text: 'Düşük hız butonu (S2): K1 çeker, motor düşük devirde döner.', act: { type: 'press', target: 'S2' } },
      { text: 'K1 mühürlendi. K1’in NC kontağı yüksek hız yolunu açtı.', act: { type: 'release', target: 'S2' } },
      { act: { type: 'wait', sec: 3 }, text: 'Motor düşük devirde dönüyor (yaklaşık yarı hız).' },
      { text: 'Düşük hızda iken Yüksek’e basıldı. K1’in NC kontağı açık olduğu için K2 çekemiyor: elektriksel kilitleme.', act: { type: 'press', target: 'S3' } },
      { text: 'Hız değiştirmek için önce Stop gerekir.', act: { type: 'release', target: 'S3' } },
      { text: 'Stop ile K1 bıraktı.', act: { type: 'press', target: 'S1' } },
      { text: 'Stop bırakıldı. K1’in NC kontağı yeniden kapandı.', act: { type: 'release', target: 'S1' } },
      { act: { type: 'wait', sec: 2.5 }, text: 'Motorun durması bekleniyor.' },
      { text: 'Yüksek hız butonu: K2 çeker, motor yüksek devirde döner.', act: { type: 'press', target: 'S3' } },
      { text: 'K2 mühürlü, motor tam devirde çalışıyor.', act: { type: 'release', target: 'S3' } }
    ] }));
  })();

  // Oto trafolu yol verme
  (() => {
    const b = new B('ototrafo', 'Oto trafolu yol verme', 'Yol verme',
      'Kalkışta motor otomatik trafonun %65 ucundan beslenir (S ve T kontaktörleri). Süre dolunca S ve T bırakır, R kontaktörü motoru tam gerilime bağlar. Kalkış akımı yıldız-üçgene benzer biçimde azalır.');
    const a = b.col(5, [['th', { ref: 'F2' }], ['btnNC', { name: 'S1', label: 'Stop' }], ['btnNO', { name: 'S2', label: 'Start' }], ['coil', { name: 'K4', label: 'Ana röle' }]]);
    b.par(5, 9, a.tops[2], [['no', { ref: 'K4' }]]);
    b.col(14, [['no', { ref: 'K4' }], ['timer', { name: 'KT1', preset: 5, mode: 'on' }]], { from: [5, a.tops[1]], y: a.tops[1] });
    const s = b.col(20, [['no', { ref: 'K4' }], ['tnc', { ref: 'KT1' }], ['nc', { ref: 'K3' }], ['coil', { name: 'K1', label: 'S (yıldız nok.)' }]], { from: [5, a.tops[1]], y: a.tops[1] });
    b.col(25, [['coil', { name: 'K2', label: 'T (trafo)' }]], { from: [20, s.tops[3]], y: s.tops[3] });
    b.col(30, [['no', { ref: 'K4' }], ['tno', { ref: 'KT1' }], ['coil', { name: 'K3', label: 'R (tam gerilim)' }]], { from: [5, a.tops[1]], y: a.tops[1] });
    b.col(36, [['no', { ref: 'K1' }], ['lamp', { name: 'H1', color: 'yellow', label: 'Trafo ile kalkış' }]]);
    b.col(41, [['no', { ref: 'K3' }], ['lamp', { name: 'H2', color: 'green', label: 'Tam gerilim' }]]);
    P.push(b.done({ power: { type: 'autotrafo', main: 'K3', star: 'K1', delta: 'K2', thermal: 'F2' }, steps: [
      { text: 'Güç devresinde üç kontaktör vardır: K2 (T) otomatik trafonun girişini besler, K1 (S) trafonun yıldız noktasını kapatır, K3 (R) motoru doğrudan şebekeye bağlar. Motor trafonun %65 ucundan kalkar.' },
      { text: 'Start: K4 ana rölesi çeker ve mühürlenir. Zaman rölesi KT1 saymaya başlar, aynı anda K1 ve K2 çeker: motor azaltılmış gerilimle kalkar.', act: { type: 'press', target: 'S2' } },
      { text: 'Start bırakıldı. K4 mühürlü.', act: { type: 'release', target: 'S2' } },
      { act: { type: 'wait', sec: 5.5 }, text: 'Kalkış süresince motor trafo üzerinden hızlanıyor (kalkış akımı düşük).' },
      { act: { type: 'wait', sec: 3 }, text: 'KT1 süresi doldu: NC kontağı K1 ve K2’yi bıraktırdı, NO kontağı K3’ü çektirdi. Motor tam gerilime geçti. K3’ün NC kontağı K1/K2 yolunu kilitler.' },
      { text: 'Stop ile K4 ve diğer kontaktörler bırakır.', act: { type: 'press', target: 'S1' } },
      { text: 'Stop bırakıldı.', act: { type: 'release', target: 'S1' } }
    ] }));
  })();

  // El - 0 - Otomatik pompa (seçici + şamandıra)
  (() => {
    const b = new B('elotopompa', 'El - 0 - Otomatik pompa', 'Algılayıcılar',
      'Seçici anahtar I konumunda pompa elle çalışır, II konumunda alt ve üst şamandıralar yönetir. Üst şamandıra iki konumda da taşmaya karşı devrededir. Sağ alttaki sahnede depoyu izleyin.');
    const fl = (name, label) => ({ name, label, kind: 'float' });
    const a = b.col(5, [['th', { ref: 'F2' }], ['lsnc', fl('B2', 'Üst seviye')], ['sel1', { name: 'S3', label: 'El/0/Oto' }], ['coil', { name: 'K1', label: 'Pompa' }]]);
    b.par(5, 9, a.tops[2], [['no', { ref: 'K2' }]]);
    const r = b.col(15, [['lsnc', fl('B2', 'Üst seviye')], ['sel2', { name: 'S3', label: 'El/0/Oto' }], ['lsnc', fl('B1', 'Alt seviye')], ['coil', { name: 'K2', label: 'Otomatik' }]], { from: [5, a.tops[1]], y: a.tops[1] });
    b.par(15, 19, r.tops[2], [['no', { ref: 'K2' }]]);
    b.col(25, [['no', { ref: 'K1' }], ['lamp', { name: 'H1', color: 'green', label: 'Pompa' }]]);
    b.col(30, [['no', { ref: 'K2' }], ['lamp', { name: 'H2', color: 'yellow', label: 'Otomatik' }]]);
    const c = b.done({ power: { type: 'direct', main: 'K1', thermal: 'F2' }, steps: [
      { text: 'Seçici S3 üç konumludur: I elle, 0 kapalı, II otomatik. Otomatikte K2 yardımcı rölesi alt şamandıra B1 ile çeker ve mühürlenir; K2’nin kontağı pompa kontaktörü K1’i çektirir.' },
      { text: 'Seçici II (Oto) konumuna alındı. Su alt seviyenin altına düşünce B1’in NC kontağı kapanır, K2 ve K1 çeker.', act: { type: 'sel', target: 'S3', pos: 2 } },
      { act: { type: 'wait', sec: 6 }, text: 'Pompa suyu basıyor. Su yükselince B1 açılsa da K2 mühür kontağıyla çekili kalır.' },
      { act: { type: 'wait', sec: 12 }, text: 'Su üst şamandıra B2’ye ulaşınca B2’nin NC kontağı açıldı: K2 ve K1 bıraktı. Pompa durdu.' },
      { text: 'Seçici I (El) konumuna alındı. Üst şamandıra hâlâ devrede olduğu için depo doluyken pompa elle de çalışmaz. Su biraz azalınca elle çalışır.', act: { type: 'sel', target: 'S3', pos: 1 } },
      { act: { type: 'wait', sec: 4 }, text: 'Elle konumda pompa seviyeden bağımsız (üst sınıra kadar) çalışıyor.' },
      { text: 'Seçici 0 konumuna alındı: iki yol da açık, pompa durdu.', act: { type: 'sel', target: 'S3', pos: 0 } }
    ] });
    c.scene = { type: 'tank', style: 'water', low: 'B1', high: 'B2', lowAt: 0.25, highAt: 0.85, fill: 0.08, drain: 0.03, start: 0.35 };
    P.push(c);
  })();

  // Kompresör (basınç şalteri)
  (() => {
    const b = new B('kompresor', 'Kompresör (basınç şalteri)', 'Algılayıcılar',
      'Basınç şalteri tank basıncı üst değere çıkınca kontağını açar, kompresör durur. Basınç belirli bir farkla düşünce kontak yeniden kapanır ve kompresör tekrar çalışır. Tüketim vanasını kapatıp açabilirsiniz.');
    const pr = { kind: 'pressure', label: 'Basınç şalteri' };
    b.col(5, [['th', { ref: 'F2' }], ['btnNC', { name: 'S1', label: 'Stop' }], ['sw', { name: 'S2', label: 'Otomatik' }], ['lsnc', Object.assign({ name: 'B1' }, pr)], ['coil', { name: 'K1', label: 'Kompresör' }]]);
    b.col(14, [['no', { ref: 'K1' }], ['lamp', { name: 'H1', color: 'green', label: 'Kompresör' }]]);
    b.col(19, [['ls', Object.assign({ name: 'B1' }, pr)], ['lamp', { name: 'H2', color: 'yellow', label: 'Basınç tamam' }]]);
    b.col(24, [['thno', { ref: 'F2' }], ['lamp', { name: 'H3', color: 'red', label: 'Arıza' }]]);
    const c = b.done({ power: { type: 'direct', main: 'K1', thermal: 'F2' }, steps: [
      { text: 'Basınç şalteri B1’in NC kontağı bobin yoluna seridir. Basınç düşükken kontak kapalıdır, üst değere çıkınca açılır. Tek şalter iki ayarla çalışır: açma basıncı ve kapama basıncı arasındaki fark histerezistir.' },
      { text: 'Otomatik anahtarı (S2) açıldı: basınç düşük olduğundan K1 çeker ve kompresör çalışır.', act: { type: 'toggle', target: 'S2' } },
      { act: { type: 'wait', sec: 10 }, text: 'Tank basıncı yükseliyor. Üst değere ulaşınca B1’in NC kontağı açılır ve kompresör durur. “Basınç tamam” lambası yanar.' },
      { act: { type: 'wait', sec: 12 }, text: 'Hava tüketildikçe basınç düşer. Fark kadar düşünce B1 yeniden kapanır ve kompresör kendiliğinden tekrar çalışır.' },
      { text: 'Otomatik anahtar kapatıldı, kompresör durdu.', act: { type: 'toggle', target: 'S2' } }
    ] });
    c.scene = { type: 'tank', style: 'air', high: 'B1', highAt: 0.8, hys: 0.28, fill: 0.07, drain: 0.025, start: 0.4 };
    P.push(c);
  })();

  // Termostatlı ısıtıcı
  (() => {
    const b = new B('termostat', 'Termostatlı ısıtıcı', 'Algılayıcılar',
      'Sıcaklık şalteri (termostat) sıcaklık ayar değerine ulaşınca NC kontağını açar ve ısıtıcı kontaktörü bırakır. Sıcaklık biraz düşünce kontak kapanır, ısıtıcı tekrar devreye girer.');
    const th = { kind: 'temp', label: 'Termostat' };
    b.col(5, [['sw', { name: 'S1', label: 'Isıtıcı' }], ['lsnc', Object.assign({ name: 'B1' }, th)], ['coil', { name: 'K1', label: 'Isıtıcı' }]]);
    b.col(12, [['no', { ref: 'K1' }], ['lamp', { name: 'H1', color: 'red', label: 'Isıtıcı açık' }]]);
    b.col(17, [['ls', Object.assign({ name: 'B1' }, th)], ['lamp', { name: 'H2', color: 'green', label: 'Sıcaklık tamam' }]]);
    const c = b.done({ steps: [
      { text: 'Termostat B1’in NC kontağı kontaktör bobinine seridir. Sıcaklık düşükken kontak kapalıdır ve ısıtıcı çalışır. Fırının sıcaklığı sağdaki termometrede görünür.' },
      { text: 'Isıtıcı anahtarı (S1) açıldı: K1 çeker, ısıtıcı devreye girer ve sıcaklık yükselir.', act: { type: 'toggle', target: 'S1' } },
      { act: { type: 'wait', sec: 9 }, text: 'Sıcaklık ayar değerine ulaşınca termostatın NC kontağı açılır, K1 bırakır ve ısıtıcı kapanır. “Sıcaklık tamam” lambası yanar.' },
      { act: { type: 'wait', sec: 9 }, text: 'Fırın soğuyunca termostat yeniden kapanır ve ısıtıcı kendiliğinden tekrar çalışır. Sıcaklık ayar değeri etrafında dolaşır.' },
      { text: 'Anahtar kapatıldı, ısıtıcı kalıcı olarak kapalı.', act: { type: 'toggle', target: 'S1' } }
    ] });
    c.scene = { type: 'tank', style: 'heat', coil: 'K1', high: 'B1', highAt: 0.7, hys: 0.1, fill: 0.07, drain: 0.02, start: 0.2 };
    P.push(c);
  })();

  // ===== CoilPath incelemesinden esinlenen yeni konu başlıkları (kendi çizimlerimiz) =====
  const fl = (name, label) => ({ name, label, kind: 'float' });

  // --- Kontaktör temelleri ---
  (() => {
    const b = new B('kontaktor', 'Kontaktör bağlantısı', 'Kontaktör temelleri',
      'Anahtar kapanınca kontaktör bobini (A1-A2) enerjilenir. Ana kontaklar kapanır ve motor çalışır. Kumanda sigortasını ve termiği açıp kapatarak sonucu izleyin.');
    b.col(5, [['th', { ref: 'F2' }], ['sw', { name: 'S1', label: 'Anahtar' }], ['coil', { name: 'K1', label: 'Kontaktör' }]]);
    b.col(11, [['no', { ref: 'K1' }], ['lamp', { name: 'H1', color: 'green', label: 'Çalışıyor' }]]);
    P.push(b.done({ power: { type: 'direct', main: 'K1', thermal: 'F2' }, steps: [
      { text: 'Güç devresi ana kontaklardan, kumanda devresi bobinden oluşur. Bobin küçük bir akımla çalışır, ana kontaklar motorun büyük akımını taşır.' },
      { text: 'Anahtar kapatıldı: K1 bobini 230 V alıp çekti, ana kontaklar kapandı ve motor çalışmaya başladı.', act: { type: 'toggle', target: 'S1' } },
      { act: { type: 'wait', sec: 3 }, text: 'Motor hızlanıyor. Yardımcı kontak (13-14) lambayı yaktı.' },
      { text: 'Anahtar açıldı: bobinin enerjisi kesildi, kontaktör bıraktı ve motor durmaya başladı.', act: { type: 'toggle', target: 'S1' } }
    ] }));
  })();

  (() => {
    const b = new B('fazfaz', 'Faz-faz beslenen bobin (400 V)', 'Kontaktör temelleri',
      'Bobin iki faz arasına (L1-L2) bağlanır. Bu durumda bobin 400 V’a dayanıklı olmalıdır; 230 V’luk bobin bağlanırsa yanar. Bobinin etiketindeki gerilim değerini her zaman kontrol edin.');
    const a = b.col(5, [['th', { ref: 'F2' }], ['btnNC', { name: 'S1', label: 'Stop' }], ['btnNO', { name: 'S2', label: 'Start' }], ['coil', { name: 'K1', label: 'Motor', volt: 400 }]]);
    b.par(5, 9, a.tops[2], [['no', { ref: 'K1' }]]);
    b.col(14, [['no', { ref: 'K1' }], ['lamp', { name: 'H1', color: 'green', label: 'Çalışıyor', volt: 400 }]]);
    const c = b.done({ power: { type: 'direct', main: 'K1', thermal: 'F2' }, steps: [
      { text: 'Kumanda devresinin dönüş hattı N değil, L2 fazıdır. Bobin L1-L2 arasında 400 V görür; bu yüzden bobin etiketinde 400 V yazmalıdır.' },
      { text: 'Start: bobin 400 V alıp çekti, mühürlendi ve motor çalıştı.', act: { type: 'press', target: 'S2' } },
      { text: 'Start bırakıldı, K1 mühür kontağıyla çekili.', act: { type: 'release', target: 'S2' } },
      { text: 'L2 fazı koptu (sol taraftaki L2 kaynağına tıklayarak siz de deneyebilirsiniz). Bobin gerilimsiz kalır ve bırakır. Faz kaybı motoru korumasız bırakabilir, bu yüzden faz koruma rölesi kullanılır.', act: { type: 'phase', target: 'L2', on: false } },
      { text: 'L2 geri geldi. Mühür kaybolduğu için motor kendiliğinden çalışmaz, yeniden Start gerekir.', act: { type: 'phase', target: 'L2', on: true } }
    ] });
    const n = c.parts.find(p => p.t === 'N'); if (n) { n.t = 'L'; n.name = 'L2'; }
    P.push(c);
  })();

  (() => {
    const b = new B('rolemuhur', 'Röle ile mühürleme', 'Kontaktör temelleri',
      'Start-Stop devresini küçük bir ara röle (K4) yönetir; röle kontağı motor kontaktörü K1’i çektirir. Büyük kontaktör bobinini butonlardan uzak tutmak akım ve güvenlik açısından avantajdır.');
    const a = b.col(5, [['th', { ref: 'F2' }], ['btnNC', { name: 'S1', label: 'Stop' }], ['btnNO', { name: 'S2', label: 'Start' }], ['coil', { name: 'K4', label: 'Ara röle' }]]);
    b.par(5, 9, a.tops[2], [['no', { ref: 'K4' }]]);
    b.col(14, [['no', { ref: 'K4' }], ['coil', { name: 'K1', label: 'Motor' }]]);
    b.col(19, [['no', { ref: 'K1' }], ['lamp', { name: 'H1', color: 'green', label: 'Çalışıyor' }]]);
    P.push(b.done({ power: { type: 'direct', main: 'K1', thermal: 'F2' }, steps: [
      { text: 'Butonlar ara röleyi (K4) çalıştırır. K4’ün NO kontağı iki iş yapar: kendini mühürler ve motor kontaktörü K1’i besler.' },
      { text: 'Start: K4 çeker, mühürlenir ve K1’i çektirir. Motor çalışır.', act: { type: 'press', target: 'S2' } },
      { text: 'Start bırakıldı; K4 mühürlü olduğu için K1 çekili kalıyor.', act: { type: 'release', target: 'S2' } },
      { text: 'Stop: K4 bırakır, K1’in yolu açılır ve motor durur.', act: { type: 'press', target: 'S1' } },
      { text: 'Stop bırakıldı.', act: { type: 'release', target: 'S1' } }
    ] }));
  })();

  // --- Güvenlik ve enerji ---
  (() => {
    const b = new B('rcdyol', 'Kaçak akım korumalı yol verme', 'Güvenlik',
      'Kaçak akım rölesi (RCD) fazlarla nötr arasındaki akım farkını izler. Motor gövdesinde kaçak oluşursa besleme kesilir. Test düğmesi (T) korumanın çalıştığını kontrol eder.');
    const a = b.col(5, [['th', { ref: 'F2' }], ['btnNC', { name: 'S1', label: 'Stop' }], ['btnNO', { name: 'S2', label: 'Start' }], ['coil', { name: 'K1', label: 'Motor' }]]);
    b.par(5, 9, a.tops[2], [['no', { ref: 'K1' }]]);
    b.col(14, [['no', { ref: 'K1' }], ['lamp', { name: 'H1', color: 'green', label: 'Çalışıyor' }]]);
    P.push(b.done({ power: { type: 'direct', main: 'K1', thermal: 'F2', rcd: true }, steps: [
      { text: 'Güç devresinin başında bir RCD (-Q0) var. Normalde akım farkı sıfırdır, RCD açmaz. Motorun gövdesine kaçak oluşursa fark artar ve RCD saniyenin çok küçük bir kesrinde besleme keser.' },
      { text: 'Start: motor çalışıyor.', act: { type: 'press', target: 'S2' } },
      { text: 'Start bırakıldı.', act: { type: 'release', target: 'S2' } },
      { act: { type: 'wait', sec: 2 }, text: 'Motor normal çalışıyor.' },
      { text: 'Motor gövdesinde kaçak oluştu (motora tıklayarak ya da Motor sekmesinden siz de oluşturabilirsiniz). RCD attı: hem güç hem kumanda gerilimsiz kaldı.', act: { type: 'leak', on: true } },
      { text: 'Kaçak giderildi. RCD yine açıktır; elle kurulması gerekir.', act: { type: 'leak', on: false } },
      { text: 'RCD kuruldu. Motor kendiliğinden çalışmaz, yeniden Start gerekir.', act: { type: 'rcdreset' } },
      { text: 'RCD test düğmesine basıldı: yapay bir kaçak üretir ve RCD’nin çalıştığını doğrular. Düzenli test edilmelidir.', act: { type: 'rcdtest' } }
    ] }));
  })();

  (() => {
    const b = new B('ats', 'Jeneratörlü yedek besleme (ATS)', 'Enerji ve yedekleme',
      'Şebeke kesilince jeneratör otomatik çalışır ve yük K2 kontaktörüyle jeneratöre aktarılır. Şebeke gelince yük geri K1’e döner. K1 ve K2 birbirini NC kontakla kilitler: şebeke ile jeneratör asla paralel bağlanmamalıdır.');
    const src = (x, name, extra) => b.part('L', x, 2, Object.assign({ name }, extra || {}));
    src(6, 'L1');     b.col(6, [['coil', { name: 'K3', label: 'Şebeke rölesi' }]]);
    src(12, 'L1');    b.col(12, [['no', { ref: 'K3' }], ['nc', { ref: 'K2' }], ['coil', { name: 'K1', label: 'Şebeke kontaktörü' }]]);
    src(18, 'A1');    b.col(18, [['nc', { ref: 'K3' }], ['coil', { name: 'K4', label: 'Jeneratör start' }]]);
    src(24, 'G1', { follow: 'K4', delay: 3 }); b.col(24, [['nc', { ref: 'K3' }], ['nc', { ref: 'K1' }], ['coil', { name: 'K2', label: 'Jeneratör kontaktörü' }]]);
    // yük: şebeke ya da jeneratör kontağı üzerinden beslenir
    src(30, 'L1'); b.part('no', 30, 3, { ref: 'K1' }); b.wire(30, 2, 30, 3); b.wire(30, 5, 30, 8);
    src(36, 'G1', { follow: 'K4', delay: 3 }); b.part('no', 36, 3, { ref: 'K2' }); b.wire(36, 2, 36, 3); b.wire(36, 5, 36, 8);
    b.wire(30, 8, 36, 8);
    b.part('lamp', 33, 8, { name: 'H1', color: 'green', label: 'Tesis (yük)' }); b.cols.push({ x: 33, end: 10, toN: true });
    src(42, 'L1'); b.col(42, [['lamp', { name: 'H2', color: 'yellow', label: 'Şebeke var' }]]);
    src(47, 'G1', { follow: 'K4', delay: 3 }); b.col(47, [['lamp', { name: 'H3', color: 'red', label: 'Jeneratör' }]]);
    P.push(b.done2({ steps: [
      { text: 'Tesis şebekeden beslenir: K3 (şebeke rölesi) ve K1 çekili, yük K1 üzerinden enerjili. Jeneratör kapalı, start rölesi K4 bırakmış durumda.' },
      { text: 'Şebeke kesildi (L1 kaynağına tıklayarak siz de kesebilirsiniz). K3 ve K1 bıraktı, tesis karanlıkta. K4 çekti ve jeneratöre start verdi.', act: { type: 'phase', target: 'L1', on: false } },
      { act: { type: 'wait', sec: 4.5 }, text: 'Jeneratör ayarlanan sürede devreye girdi. K2 çekti ve yük jeneratöre aktarıldı. K2 çekili olduğu için K1 kilitli.' },
      { text: 'Şebeke geri geldi. K3 çekti, K2 bıraktı; K2’nin NC kontağı K1’i çektirdi. Yük şebekeye döndü, K4 bırakınca jeneratör durdu.', act: { type: 'phase', target: 'L1', on: true } },
      { act: { type: 'wait', sec: 2 }, text: 'Sistem başlangıç durumuna döndü.' }
    ] }));
  })();

  // --- Hız kontrolü: Dahlander ---
  (() => {
    const b = new B('dahlander', 'Dahlander motor (tek sargılı iki hız)', 'Hız kontrolü',
      'Dahlander motorun tek sargısı vardır, ancak uç bağlantıları değiştirilerek kutup sayısı yarıya iner. Düşük hızda K1 üçgen bağlantıyı besler. Yüksek hızda K2 beslemeyi 2U-2V-2W’ye verir, K3 de 1U-1V-1W uçlarını kısa devre eder (çift yıldız).');
    const a = b.col(5, [['th', { ref: 'F2' }], ['th', { ref: 'F3' }], ['btnNC', { name: 'S1', label: 'Stop' }], ['btnNO', { name: 'S2', label: 'Düşük hız' }], ['nc', { ref: 'K2' }], ['nc', { ref: 'K3' }], ['coil', { name: 'K1', label: 'Düşük (Δ)' }]]);
    b.par(5, 9, a.tops[3], [['no', { ref: 'K1' }]]);
    const r = b.col(14, [['btnNO', { name: 'S3', label: 'Yüksek hız' }], ['nc', { ref: 'K1' }], ['coil', { name: 'K2', label: 'Yüksek besleme' }]], { from: [5, a.tops[3]], y: a.tops[3] });
    b.par(14, 18, a.tops[3], [['no', { ref: 'K2' }]]);
    b.col(23, [['coil', { name: 'K3', label: 'YY kısa devre' }]], { from: [14, r.tops[2]], y: r.tops[2] });
    b.col(28, [['no', { ref: 'K1' }], ['lamp', { name: 'H1', color: 'green', label: 'Düşük hız' }]]);
    b.col(33, [['no', { ref: 'K2' }], ['lamp', { name: 'H2', color: 'yellow', label: 'Yüksek hız' }]]);
    b.col(38, [['thno', { ref: 'F2' }], ['lamp', { name: 'H3', color: 'red', label: 'Arıza' }]]);
    P.push(b.done({ power: { type: 'dahlander', main: 'K1', rev: 'K2', star: 'K3', thermal: 'F2', thermal2: 'F3' }, steps: [
      { text: 'Dahlander motorda düşük hız: K1 çeker, şebeke 1U-1V-1W uçlarına gelir (üçgen). Yüksek hız: K2 şebekeyi 2U-2V-2W’ye verir, K3 1U-1V-1W’yi birleştirir (çift yıldız). K3 çekmeden K2 tek başına yeterli değildir.' },
      { text: 'Düşük hız butonu: K1 çeker, motor yarı hızda döner.', act: { type: 'press', target: 'S2' } },
      { text: 'K1 mühürlendi.', act: { type: 'release', target: 'S2' } },
      { act: { type: 'wait', sec: 3 }, text: 'Motor düşük hızda çalışıyor.' },
      { text: 'Yüksek hızda iken önce Stop gerekir. K1’in NC kontağı K2 ve K3 yolunu kilitler.', act: { type: 'press', target: 'S1' } },
      { text: 'Stop bırakıldı.', act: { type: 'release', target: 'S1' } },
      { act: { type: 'wait', sec: 2.5 }, text: 'Motor duruyor.' },
      { text: 'Yüksek hız butonu: K2 ve K3 birlikte çeker, motor yüksek hızda döner.', act: { type: 'press', target: 'S3' } },
      { text: 'K2 mühürlü, motor tam hızda.', act: { type: 'release', target: 'S3' } }
    ] }));
  })();

  // --- Zaman röleleri: ardışık çalışma + gecikmeli durdurma ---
  (() => {
    const b = new B('ardisik2', 'Ardışık çalıştırma ve gecikmeli durdurma', 'Zaman röleleri',
      'Start’ta önce Motor 1, 5 saniye sonra Motor 2 çalışır. Stop’ta önce Motor 2 durur, Motor 1 ise 6 saniye gecikmeyle durur. Bant sistemlerinde ürünün ortada kalmaması için kullanılır.');
    const a = b.col(5, [['btnNC', { name: 'S1', label: 'Stop' }], ['btnNO', { name: 'S2', label: 'Start' }], ['coil', { name: 'K3', label: 'Ana röle' }]]);
    b.par(5, 9, a.tops[1], [['no', { ref: 'K3' }]]);
    b.col(14, [['no', { ref: 'K3' }], ['timer', { name: 'KT1', preset: 5, mode: 'on', label: 'Çekmede gecikmeli' }]]);
    b.col(20, [['no', { ref: 'K3' }], ['timer', { name: 'KT2', preset: 6, mode: 'off', label: 'Bırakmada gecikmeli' }]]);
    b.col(26, [['tno', { ref: 'KT2' }], ['coil', { name: 'K1', label: 'Motor 1' }]]);
    b.col(32, [['no', { ref: 'K3' }], ['tno', { ref: 'KT1' }], ['coil', { name: 'K2', label: 'Motor 2' }]]);
    b.col(38, [['no', { ref: 'K1' }], ['lamp', { name: 'H1', color: 'green', label: 'Motor 1' }]]);
    b.col(43, [['no', { ref: 'K2' }], ['lamp', { name: 'H2', color: 'yellow', label: 'Motor 2' }]]);
    P.push(b.done({ steps: [
      { text: 'Ana röle K3 butonlarla yönetilir. KT1 (çekmede gecikmeli) Motor 2’yi geciktirir. KT2 (bırakmada gecikmeli) Motor 1’in durmasını geciktirir. KT2’nin NO kontağı Stop’tan etkilenmeyen ayrı bir yoldan K1’i besler.' },
      { text: 'Start: K3 çekti. KT2 hemen çıkışını verdi, Motor 1 çalıştı. KT1 saymaya başladı.', act: { type: 'press', target: 'S2' } },
      { text: 'Start bırakıldı.', act: { type: 'release', target: 'S2' } },
      { act: { type: 'wait', sec: 5.5 }, text: '5 saniye doldu: KT1’in kontağı kapandı, Motor 2 de çalışmaya başladı.' },
      { text: 'Stop: K3 bıraktı. Motor 2 hemen durdu. KT2 geri sayıma başladı, Motor 1 hâlâ çalışıyor.', act: { type: 'press', target: 'S1' } },
      { text: 'Stop bırakıldı.', act: { type: 'release', target: 'S1' } },
      { act: { type: 'wait', sec: 6.5 }, text: '6 saniye sonra KT2 çıkışı bıraktı ve Motor 1 de durdu.' }
    ] }));
  })();

  // --- Algılayıcılar: endüktif sensörlü kapı ---
  (() => {
    const g = JSON.parse(JSON.stringify(P.find(x => x.id === 'garaj')));
    g.id = 'proxkapi'; g.name = 'Endüktif sensörlü kapı';
    g.desc = 'Kapının iki ucundaki endüktif (yaklaşma) sensörleri metal kapıyı temassız algılar ve motoru durdurur. Mekanik limit anahtarından farkı: hareketli parça ve aşınma yoktur.';
    g.parts.forEach(p => { if (p.name === 'B1' || p.name === 'B2') p.kind = 'prox'; });
    g.steps.forEach(s => { s.text = s.text.replace(/sınır anahtarı/g, 'endüktif sensör').replace(/Sınır anahtarı/g, 'Endüktif sensör').replace(/basılır|basıldı/g, m => (m === 'basılır' ? 'algılar' : 'algıladı')); });
    P.push(g);
  })();

  // --- Pompa ve seviye serisi ---
  (() => {
    const b = new B('ustflator', 'Üst seviye flatörle otomatik pompa', 'Pompa ve seviye',
      'Tek bir üst flatör vardır: su flatöre ulaşınca pompa durur, su biraz düşünce yeniden çalışır. Tek flatörde pompa sık sık açıp kapar; bu yüzden pratikte alt ve üst flatör birlikte kullanılır.');
    b.col(5, [['th', { ref: 'F2' }], ['btnNC', { name: 'S1', label: 'Stop' }], ['sw', { name: 'S2', label: 'Otomatik' }], ['lsnc', fl('B1', 'Üst seviye')], ['coil', { name: 'K1', label: 'Pompa' }]]);
    b.col(14, [['no', { ref: 'K1' }], ['lamp', { name: 'H1', color: 'green', label: 'Pompa' }]]);
    b.col(19, [['ls', fl('B1', 'Üst seviye')], ['lamp', { name: 'H2', color: 'yellow', label: 'Depo dolu' }]]);
    const c = b.done({ power: { type: 'direct', main: 'K1', thermal: 'F2' }, steps: [
      { text: 'Üst flatör B1’in NC kontağı bobin yoluna seridir. Su flatörün altındayken kontak kapalıdır ve pompa çalışır.' },
      { text: 'Otomatik anahtar açıldı: depo yarı dolu olduğundan pompa çalışır.', act: { type: 'toggle', target: 'S2' } },
      { act: { type: 'wait', sec: 6 }, text: 'Su flatöre ulaştı: B1’in NC kontağı açıldı, pompa durdu. “Depo dolu” lambası yandı.' },
      { act: { type: 'wait', sec: 6 }, text: 'Su biraz düşünce flatör iner, pompa yeniden çalışır. Tek flatörle seviye hep üst noktada dolaşır, pompa sık sık devreye girer.' },
      { text: 'Otomatik anahtar kapatıldı.', act: { type: 'toggle', target: 'S2' } }
    ] });
    c.scene = { type: 'tank', style: 'water', high: 'B1', highAt: 0.8, hys: 0.06, fill: 0.08, drain: 0.03, start: 0.5 };
    P.push(c);
  })();

  (() => {
    const b = new B('secicipompa', 'Seçici anahtarla iki pompadan biri', 'Pompa ve seviye',
      'Seçici anahtar hangi pompanın çalışacağını belirler: I konumunda Pompa 1, II konumunda Pompa 2. İkisi aynı anda çalışmaz. Üst flatör iki pompada da taşmaya karşı devrededir.');
    const a = b.col(5, [['th', { ref: 'F2' }], ['lsnc', fl('B2', 'Üst seviye')], ['sel1', { name: 'S1', label: 'P1/0/P2' }], ['coil', { name: 'K1', label: 'Pompa 1' }]]);
    b.col(11, [['lsnc', fl('B2', 'Üst seviye')], ['sel2', { name: 'S1', label: 'P1/0/P2' }], ['coil', { name: 'K2', label: 'Pompa 2' }]], { from: [5, a.tops[1]], y: a.tops[1] });
    b.col(18, [['no', { ref: 'K1' }], ['lamp', { name: 'H1', color: 'green', label: 'Pompa 1' }]]);
    b.col(23, [['no', { ref: 'K2' }], ['lamp', { name: 'H2', color: 'yellow', label: 'Pompa 2' }]]);
    const c = b.done({ steps: [
      { text: 'S1 üç konumludur. Her pompanın bobin yolunda seçicinin ayrı bir kontağı bulunur; yalnızca seçilen pompanın yolu kapanır.' },
      { text: 'Seçici I konumunda: Pompa 1 çalışır, depo dolar.', act: { type: 'sel', target: 'S1', pos: 1 } },
      { act: { type: 'wait', sec: 6 }, text: 'Pompa 1 suyu basıyor.' },
      { text: 'Seçici II konumuna alındı: Pompa 1 bıraktı, Pompa 2 çalışıyor. Pompaların dönüşümlü kullanımı aşınmayı eşitler.', act: { type: 'sel', target: 'S1', pos: 2 } },
      { act: { type: 'wait', sec: 5 }, text: 'Pompa 2 çalışıyor.' },
      { text: 'Seçici 0 konumunda ikisi de durur.', act: { type: 'sel', target: 'S1', pos: 0 } }
    ] });
    c.scene = { type: 'tank', style: 'water', coil: ['K1', 'K2'], high: 'B2', highAt: 0.85, fill: 0.08, drain: 0.03, start: 0.4 };
    P.push(c);
  })();

  (() => {
    const b = new B('fkrpompa', 'Faz koruma röleli iki pompa', 'Pompa ve seviye',
      'Faz koruma rölesi (FKR) üç fazın varlığını ve sırasını izler. Bir faz kaybolursa kontağını açar ve pompalar durur; böylece motorlar iki fazda kalıp yanmaz. L2 ya da L3 kaynağına tıklayarak faz kaybı oluşturabilirsiniz.');
    b.part('L', 0, 6, { name: 'L2' }); b.part('L', 0, 9, { name: 'L3' });
    b.col(5, [['coil', { name: 'FKR', label: 'Faz koruma rölesi', fkr: true }]]);
    const a = b.col(11, [['no', { ref: 'FKR' }], ['lsnc', fl('B2', 'Üst seviye')], ['sel1', { name: 'S1', label: 'P1/0/P2' }], ['coil', { name: 'K1', label: 'Pompa 1' }]]);
    b.col(17, [['no', { ref: 'FKR' }], ['lsnc', fl('B2', 'Üst seviye')], ['sel2', { name: 'S1', label: 'P1/0/P2' }], ['coil', { name: 'K2', label: 'Pompa 2' }]]);
    b.col(24, [['no', { ref: 'K1' }], ['lamp', { name: 'H1', color: 'green', label: 'Pompa 1' }]]);
    b.col(29, [['no', { ref: 'K2' }], ['lamp', { name: 'H2', color: 'yellow', label: 'Pompa 2' }]]);
    b.col(34, [['nc', { ref: 'FKR' }], ['lamp', { name: 'H3', color: 'red', label: 'Faz hatası' }]]);
    const c = b.done({ steps: [
      { text: 'FKR’nin bobini üç fazın sağlamlığına bağlıdır. Fazlar sağlamken kontağı (15-18) kapalıdır ve pompa yolları açılabilir durumdadır.' },
      { text: 'Seçici I: Pompa 1 çalışıyor, depo doluyor.', act: { type: 'sel', target: 'S1', pos: 1 } },
      { act: { type: 'wait', sec: 4 }, text: 'Pompa suyu basıyor.' },
      { text: 'L2 fazı koptu. FKR bıraktı: kontağı açıldı, pompa durdu ve “Faz hatası” lambası yandı.', act: { type: 'phase', target: 'L2', on: false } },
      { act: { type: 'wait', sec: 2 }, text: 'Faz yokken pompa çalışmaz; seçici açık kalsa bile korunur.' },
      { text: 'L2 geri geldi. FKR çekti ve Pompa 1 yeniden çalışmaya başladı.', act: { type: 'phase', target: 'L2', on: true } },
      { text: 'Seçici 0 konumunda sistem durur.', act: { type: 'sel', target: 'S1', pos: 0 } }
    ] });
    c.scene = { type: 'tank', style: 'water', coil: ['K1', 'K2'], high: 'B2', highAt: 0.85, fill: 0.08, drain: 0.03, start: 0.4 };
    P.push(c);
  })();

  (() => {
    const b = new B('siralipompa', 'Flatör kontrollü iki motor, sıralı çalışma', 'Pompa ve seviye',
      'Alt flatör pompa 1’i başlatır, üst flatör ikisini de durdurur. Pompa 2, pompa 1’den 4 saniye sonra devreye girer. Böylece iki motorun kalkış akımı aynı anda şebekeyi yüklemez.');
    const a = b.col(5, [['th', { ref: 'F2' }], ['lsnc', fl('B2', 'Üst seviye')], ['lsnc', fl('B1', 'Alt seviye')], ['coil', { name: 'K1', label: 'Pompa 1' }]]);
    b.par(5, 9, a.tops[2], [['no', { ref: 'K1' }]]);
    b.col(14, [['no', { ref: 'K1' }], ['timer', { name: 'KT1', preset: 4, mode: 'on' }]], { from: [5, a.tops[1]], y: a.tops[1] });
    b.col(20, [['tno', { ref: 'KT1' }], ['coil', { name: 'K2', label: 'Pompa 2' }]], { from: [5, a.tops[1]], y: a.tops[1] });
    b.col(26, [['no', { ref: 'K1' }], ['lamp', { name: 'H1', color: 'green', label: 'Pompa 1' }]]);
    b.col(31, [['no', { ref: 'K2' }], ['lamp', { name: 'H2', color: 'yellow', label: 'Pompa 2' }]]);
    const c = b.done({ steps: [
      { text: 'Su alt seviyenin altına inince B1’in NC kontağı kapanır ve K1 çeker, mühürlenir. K1’in kontağı KT1’i saymaya başlatır; süre dolunca K2 çeker.' },
      { act: { type: 'wait', sec: 5 }, text: 'Su azaldıkça seviye alt flatörün altına iniyor, Pompa 1 çalışıyor ve 4 saniye sonra Pompa 2 devreye giriyor.' },
      { act: { type: 'wait', sec: 6 }, text: 'İki pompa depoyu daha hızlı dolduruyor.' },
      { act: { type: 'wait', sec: 6 }, text: 'Su üst flatöre ulaşınca B2’nin NC kontağı açılıyor ve iki pompa da duruyor.' }
    ] });
    c.scene = { type: 'tank', style: 'water', coil: ['K1', 'K2'], low: 'B1', high: 'B2', lowAt: 0.25, highAt: 0.85, fill: 0.06, drain: 0.04, start: 0.3 };
    P.push(c);
  })();

  (() => {
    const b = new B('srrnc', 'Sıvı seviye rölesi: depo doldurma', 'Pompa ve seviye',
      'Sıvı seviye rölesinin elektrotları suyun iletkenliğiyle seviyeyi algılar. Su üst elektroda değince kontak açılır ve pompa durur; su alt elektrodun altına inince kontak yeniden kapanır. Tek röleyle iki seviye yönetilir.');
    b.col(5, [['th', { ref: 'F2' }], ['sw', { name: 'S2', label: 'Otomatik' }], ['lsnc', { name: 'B1', label: 'SRR', kind: 'srr' }], ['coil', { name: 'K1', label: 'Pompa' }]]);
    b.col(14, [['no', { ref: 'K1' }], ['lamp', { name: 'H1', color: 'green', label: 'Pompa' }]]);
    b.col(19, [['ls', { name: 'B1', label: 'SRR', kind: 'srr' }], ['lamp', { name: 'H2', color: 'yellow', label: 'Depo dolu' }]]);
    const c = b.done({ power: { type: 'direct', main: 'K1', thermal: 'F2' }, steps: [
      { text: 'SRR’nin NC kontağı (11-12) bobin yoluna seridir. Su iki elektrot arasında kalmadıkça kontak durumunu korur; bu, mühür kontağına gerek bırakmaz.' },
      { text: 'Otomatik anahtar açıldı. Su alt elektrodun üstünde olduğundan kontak kapalı, pompa çalışıyor.', act: { type: 'toggle', target: 'S2' } },
      { act: { type: 'wait', sec: 7 }, text: 'Su üst elektroda değince SRR kontağı açıldı: pompa durdu.' },
      { act: { type: 'wait', sec: 9 }, text: 'Su azalıp alt elektrodun altına inince kontak yeniden kapanır ve pompa çalışır.' },
      { text: 'Otomatik anahtar kapatıldı.', act: { type: 'toggle', target: 'S2' } }
    ] });
    c.scene = { type: 'tank', style: 'water', high: 'B1', highAt: 0.8, hys: 0.45, fill: 0.08, drain: 0.03, start: 0.5 };
    P.push(c);
  })();

  (() => {
    const b = new B('srrno', 'Sıvı seviye rölesi: kuyu boşaltma', 'Pompa ve seviye',
      'Burada pompa depoyu boşaltır: su üst elektroda ulaşınca SRR’nin NO kontağı kapanır ve pompa çalışır; su alt elektrodun altına inince kontak açılır. Su sürekli girdiği için çevrim tekrarlanır (sızıntı suyu kuyusu gibi).');
    b.col(5, [['th', { ref: 'F2' }], ['sw', { name: 'S2', label: 'Otomatik' }], ['ls', { name: 'B1', label: 'SRR', kind: 'srr' }], ['coil', { name: 'K1', label: 'Boşaltma pompası' }]]);
    b.col(14, [['no', { ref: 'K1' }], ['lamp', { name: 'H1', color: 'green', label: 'Pompa' }]]);
    const c = b.done({ power: { type: 'direct', main: 'K1', thermal: 'F2' }, steps: [
      { text: 'Pompa suyu dışarı atar. SRR’nin NO kontağı kuyudaki su yükselince kapanır; su alt elektrodun altına inene kadar kapalı kalır.' },
      { text: 'Otomatik anahtar açıldı. Kuyu yarıya kadar dolu, kontak henüz açık.', act: { type: 'toggle', target: 'S2' } },
      { act: { type: 'wait', sec: 6 }, text: 'Giren su seviyeyi yükseltiyor.' },
      { act: { type: 'wait', sec: 6 }, text: 'Su üst elektroda değince SRR kontağı kapandı: pompa çalışıyor ve seviyeyi düşürüyor.' },
      { act: { type: 'wait', sec: 8 }, text: 'Alt elektrodun altına inince kontak açılır, pompa durur. Çevrim sürer.' },
      { text: 'Otomatik anahtar kapatıldı.', act: { type: 'toggle', target: 'S2' } }
    ] });
    c.scene = { type: 'tank', style: 'water', pumpOut: true, high: 'B1', highAt: 0.8, hys: 0.45, fill: 0.08, inflow: 0.03, start: 0.5 };
    P.push(c);
  })();

  (() => {
    const b = new B('transfer', 'İki depolu su transferi', 'Pompa ve seviye',
      'Pompa A deposundan B deposuna su basar. B’nin alt flatörü pompayı başlatır, üst flatörü durdurur. A’nın alt flatörü pompayı kuru çalışmaya karşı korur. B deposundan tüketim olur.');
    const a = b.col(5, [['th', { ref: 'F2' }], ['sw', { name: 'S1', label: 'Otomatik' }], ['ls', fl('B1', 'A alt')], ['lsnc', fl('B4', 'B üst')], ['lsnc', fl('B3', 'B alt')], ['coil', { name: 'K1', label: 'Transfer pompası' }]]);
    b.par(5, 9, a.tops[4], [['no', { ref: 'K1' }]]);
    b.col(16, [['no', { ref: 'K1' }], ['lamp', { name: 'H1', color: 'green', label: 'Pompa' }]]);
    b.col(21, [['ls', fl('B4', 'B üst')], ['lamp', { name: 'H2', color: 'yellow', label: 'B dolu' }]]);
    b.col(26, [['lsnc', fl('B1', 'A alt')], ['lamp', { name: 'H3', color: 'red', label: 'A boş' }]]);
    const c = b.done({ power: { type: 'direct', main: 'K1', thermal: 'F2' }, steps: [
      { text: 'Pompanın bobin yolunda sırayla: A deposunda su var mı (B1), B dolu değil mi (B4), B’de seviye düşük mü (B3). B3’ün üzerine paralel K1 mühür kontağı vardır.' },
      { text: 'Otomatik anahtar açıldı. B deposu alt flatörün altında, A’da su var: pompa çalışır.', act: { type: 'toggle', target: 'S1' } },
      { act: { type: 'wait', sec: 6 }, text: 'Su A’dan B’ye akıyor. B alt flatörün üstüne çıksa da mühür sayesinde pompa durmuyor.' },
      { act: { type: 'wait', sec: 8 }, text: 'B üst flatöre ulaşınca B4’ün NC kontağı açıldı: pompa durdu ve “B dolu” lambası yandı.' },
      { act: { type: 'wait', sec: 10 }, text: 'B’den tüketim oldukça seviye düşer; alt flatör B3 kapanınca pompa yeniden çalışır.' },
      { text: 'Otomatik anahtar kapatıldı.', act: { type: 'toggle', target: 'S1' } }
    ] });
    c.scene = { type: 'tank', style: 'transfer', two: true, low: 'B1', lowAt: 0.15, low2: 'B3', lowAt2: 0.3, high2: 'B4', highAt2: 0.85, fill: 0.1, drain: 0.035, inflow: 0.012, start: 0.7, start2: 0.2, hys: 0.02, aScale: 0.3, inflow: 0.02 };
    P.push(c);
  })();

  // --- Bina tesisatı ---
  (() => {
    const b = new B('tekli', 'Tek anahtarla lamba ve priz', 'Bina tesisatı',
      'Anahtar yalnızca lambayı yönetir; priz doğrudan faz ve nötre bağlıdır. Bina tesisatında anahtar fazı keser, nötre anahtar konmaz.');
    b.col(5, [['sw', { name: 'S1', label: 'Anahtar' }], ['lamp', { name: 'H1', color: 'yellow', label: 'Lamba' }]]);
    b.col(11, [['socket', { name: 'X1', label: 'Priz' }]]);
    P.push(b.done({ steps: [
      { text: 'Faz hattı anahtardan geçip lambaya gider; nötr doğrudan lambaya bağlanır. Priz anahtardan bağımsız olarak daima enerjilidir.' },
      { text: 'Anahtar kapatıldı: lamba yandı.', act: { type: 'toggle', target: 'S1' } },
      { text: 'Anahtar açıldı: lamba söndü, priz yine enerjili.', act: { type: 'toggle', target: 'S1' } }
    ] }));
  })();

  (() => {
    const b = new B('komutator', 'İki yerden aydınlatma (komütatör)', 'Bina tesisatı',
      'Merdiven gibi yerlerde lamba iki ayrı noktadan yakılıp söndürülür. İki komütatör (iki yönlü anahtar) iki yolcu telle birbirine bağlanır; konumlardan hangisi değişirse lamba durumu tersine döner.');
    b.part('sw2', 6, 3, { name: 'S1', label: 'Alt kat' });
    b.part('sw2', 6, 8, { name: 'S2', label: 'Üst kat', fl: true });
    b.wire(7, 2, 7, 3); b.wire(6, 5, 6, 8); b.wire(8, 5, 8, 8);
    b.part('lamp', 7, 10, { name: 'H1', color: 'yellow', label: 'Merdiven lambası' }); b.cols.push({ x: 7, end: 12, toN: true });
    const c = b.done({ steps: [
      { text: 'Faz S1’in ortak ucuna gelir. S1 ve S2 arasında iki yolcu tel vardır; S2’nin ortak ucu lambaya gider. Her anahtar ortak ucu iki yolcu telden birine bağlar. Yolların eşleşmesi lambanın yanıp yanmayacağını belirler.' },
      { text: 'Başlangıçta yollar eşleşmiyor, lamba sönük. Alt kattaki S1 çevrildi: yollar eşleşti, lamba yandı.', act: { type: 'toggle', target: 'S1' } },
      { text: 'Üst kattaki S2 çevrildi: yollar yeniden eşleşmez, lamba söndü. Tek bir anahtar bile durumu değiştirir.', act: { type: 'toggle', target: 'S2' } },
      { text: 'S1 tekrar çevrildi: lamba yine yandı.', act: { type: 'toggle', target: 'S1' } }
    ] });
    c.initSw = { S2: true };
    P.push(c);
  })();

  (() => {
    const b = new B('vavien', 'Üç yerden aydınlatma (komütatör + vavien)', 'Bina tesisatı',
      'Üç noktadan kumanda için iki komütatörün arasına bir vavien (ara) anahtar girer. Vavien iki yolcu teli ya doğrudan ya da çapraz bağlar. İstenirse aradaki vavien sayısı artırılabilir.');
    b.part('sw2', 6, 3, { name: 'S1', label: 'Giriş' });
    b.part('sw4', 6, 7, { name: 'S2', label: 'Ara (vavien)' });
    b.part('sw2', 6, 11, { name: 'S3', label: 'Çıkış', fl: true });
    b.wire(7, 2, 7, 3); b.wire(6, 5, 6, 7); b.wire(8, 5, 8, 7); b.wire(6, 9, 6, 11); b.wire(8, 9, 8, 11);
    b.part('lamp', 7, 13, { name: 'H1', color: 'yellow', label: 'Koridor lambası' }); b.cols.push({ x: 7, end: 15, toN: true });
    const c = b.done({ steps: [
      { text: 'S1 ve S3 komütatör, S2 vavien (ara) anahtardır. Vavien yolcu telleri düz ya da çapraz bağlar; çapraz bağlama yolların eşleşme durumunu tersine çevirir.' },
      { text: 'Başlangıçta lamba sönük. S1 çevrildi: yollar eşleşti, lamba yandı.', act: { type: 'toggle', target: 'S1' } },
      { text: 'Ortadaki vavien S2 çevrildi: teller çaprazlandı, lamba söndü.', act: { type: 'toggle', target: 'S2' } },
      { text: 'S3 çevrildi: lamba yeniden yandı. Üç anahtarın her biri lambanın durumunu değiştirebilir.', act: { type: 'toggle', target: 'S3' } }
    ] });
    c.initSw = { S3: true };
    P.push(c);
  })();

  (() => {
    const b = new B('zil', 'Zil devresi', 'Bina tesisatı',
      'Zil butonu basılı kaldığı sürece zil öter. İki ayrı kapıdaki butonlar paralel bağlandığı için herhangi biri zili çalıştırır.');
    const a = b.col(5, [['btnNO', { name: 'S1', label: 'Ön kapı' }], ['horn', { name: 'H1', label: 'Zil' }]]);
    b.par(5, 9, a.tops[0], [['btnNO', { name: 'S2', label: 'Arka kapı' }]]);
    P.push(b.done({ steps: [
      { text: 'İki buton birbirine paraleldir; ikisi de aynı zile gider. Zilin ikinci ucu nötre bağlıdır.' },
      { text: 'Ön kapı butonuna basıldı: zil öttü.', act: { type: 'press', target: 'S1' } },
      { text: 'Buton bırakıldı: zil sustu.', act: { type: 'release', target: 'S1' } },
      { text: 'Arka kapı butonu da zili çalıştırır.', act: { type: 'press', target: 'S2' } },
      { text: 'Bırakıldı.', act: { type: 'release', target: 'S2' } }
    ] }));
  })();

  (() => {
    const b = new B('merdiven', 'Merdiven otomatiği (zamanlı aydınlatma)', 'Bina tesisatı',
      'Her katta bir buton vardır. Butona basılınca lamba yanar ve ayarlanan süre sonunda kendiliğinden söner. Basıldığında zamanlama yeniden başlar. Bırakmada gecikmeli (TOF) zaman rölesi ile yapılır.');
    const a = b.col(5, [['btnNO', { name: 'S1', label: 'Kat 1' }], ['timer', { name: 'KT1', preset: 10, mode: 'off', label: 'Merdiven otomatiği' }]]);
    b.par(5, 9, a.tops[0], [['btnNO', { name: 'S2', label: 'Kat 2' }]]);
    b.col(14, [['tno', { ref: 'KT1' }], ['lamp', { name: 'H1', color: 'yellow', label: 'Merdiven lambası' }]]);
    P.push(b.done({ steps: [
      { text: 'Butonlar paralel bağlıdır ve zaman rölesini enerjiler. Rölenin NO kontağı basıldığı anda kapanır; butonlar bırakılınca süre saymaya başlar ve dolunca kontak açılır.' },
      { text: 'Kat 1 butonuna basıldı: lamba hemen yandı.', act: { type: 'press', target: 'S1' } },
      { text: 'Buton bırakıldı: süre geri sayıyor, lamba yanık kalıyor.', act: { type: 'release', target: 'S1' } },
      { act: { type: 'wait', sec: 11 }, text: '10 saniye doldu: lamba kendiliğinden söndü. Kimse söndürmeyi unutsa bile enerji boşa harcanmaz.' }
    ] }));
  })();

  // 6 — Zaman rölesi
  (() => {
    const b = new B('gecikmeli', 'Gecikmeli çalışma (TON)', 'Zaman röleleri',
      'K1 çekince zaman rölesi KT1 enerjilenir. Ayarlanan süre dolunca KT1’in kontağı kapanır ve K2 çeker. İki motor arka arkaya çalışır.');
    const a = b.col(5, [['btnNC', { name: 'S1', label: 'Stop' }], ['btnNO', { name: 'S2', label: 'Start' }], ['coil', { name: 'K1' }]]);
    b.par(5, 9, a.tops[1], [['no', { ref: 'K1' }]]);
    b.col(14, [['no', { ref: 'K1' }], ['timer', { name: 'KT1', preset: 4, mode: 'on' }]], { from: [5, a.tops[1]], y: a.tops[1] });
    b.col(20, [['tno', { ref: 'KT1' }], ['coil', { name: 'K2' }]], { from: [5, a.tops[1]], y: a.tops[1] });
    b.col(25, [['no', { ref: 'K1' }], ['lamp', { name: 'H1', color: 'green', label: 'Motor 1' }]]);
    b.col(30, [['no', { ref: 'K2' }], ['lamp', { name: 'H2', color: 'yellow', label: 'Motor 2' }]]);
    P.push(b.done({ steps: [
      { text: 'KT1 çekmede gecikmeli (TON) bir zaman rölesidir. Bobini enerjilenince saymaya başlar, süre dolunca kontaklarını değiştirir.' },
      { text: 'Start: K1 çeker ve 1. motor çalışır. K1’in kontağı KT1’i de enerjiler.', act: { type: 'press', target: 'S2' } },
      { act: { type: 'release', target: 'S2' }, text: 'KT1 sayıyor. Bobinin altındaki çubuk geçen süreyi gösterir.' },
      { act: { type: 'wait', sec: 4.3 }, text: 'Süre doldu. KT1’in kontağı kapandı ve K2 çekti: 2. motor da çalışıyor.' },
      { text: 'Stop ile hepsi birden durur. Zaman rölesi enerjisiz kalınca anında sıfırlanır.', act: { type: 'press', target: 'S1' } },
      { act: { type: 'release', target: 'S1' }, text: 'Devre başlangıç durumunda.' }
    ] }));
  })();

  // 7 — Yıldız-üçgen
  (() => {
    const b = new B('yildizucgen', 'Yıldız-üçgen yol verme', 'Yol verme',
      'Motor önce yıldız bağlı kalkar ve şebekeden yaklaşık üçte bir akım çeker. KT1’in süresi dolunca yıldız kontaktörü bırakır, üçgen kontaktörü çeker ve kendini mühürler. Üçgen kontaktörü zaman rölesini de devreden çıkarır. K2 ve K3 birbirini NC kontaklarıyla kilitler.');
    const a = b.col(5, [['th', { ref: 'F2' }], ['btnNC', { name: 'S1', label: 'Stop' }], ['btnNO', { name: 'S2', label: 'Start' }], ['coil', { name: 'K1', label: 'Şebeke' }]]);
    b.par(5, 9, a.tops[2], [['no', { ref: 'K1' }]]);
    // K1'in tek NO kontağı (23-24) Stop'tan sonra bir alt bara oluşturur; yan kollar buradan beslenir
    const t = b.col(14, [['no', { ref: 'K1' }], ['nc', { ref: 'K3' }], ['timer', { name: 'KT1', preset: 5, mode: 'on' }]], { from: [5, a.tops[2]], y: a.tops[2] });
    const sub = { from: [14, t.tops[1]], y: t.tops[1] };
    // zaman rölesinin değiştirici kontağı: 15-16 yıldıza, 15-18 üçgene
    b.col(20, [['tnc', { ref: 'KT1' }], ['nc', { ref: 'K3' }], ['coil', { name: 'K2', label: 'Yıldız' }]], sub);
    const d = b.col(26, [['tno', { ref: 'KT1' }], ['nc', { ref: 'K2' }], ['coil', { name: 'K3', label: 'Üçgen' }]], sub);
    b.par(26, 30, d.tops[0], [['no', { ref: 'K3' }]]);
    P.push(b.done({ power: { type: 'stardelta', main: 'K1', star: 'K2', delta: 'K3', thermal: 'F2' }, steps: [
      { text: 'Büyük motorlara doğrudan yol verilirse anma akımının 6-7 katı çekilir. Yıldız-üçgen yol verme bu kalkış akımını azaltır. Motor sekmesinden akımı izleyin.' },
      { text: 'Start: K1 (şebeke) çeker ve 13-14 kontağıyla mühürlenir. K1’in 23-24 kontağı yan kolları besler. KT1 saymaya başlar, KT1’in 15-16 kontağı kapalı olduğu için K2 (yıldız) de çeker.', act: { type: 'press', target: 'S2' } },
      { act: { type: 'release', target: 'S2' }, text: 'Motor yıldız bağlı hızlanıyor. Sargılar faz-nötr gerilimi (230 V) görür, akım düşük kalır.' },
      { act: { type: 'wait', sec: 5.3 }, text: 'KT1’in süresi doldu. 15-16 açıldı ve K2 bıraktı. 15-18 kapandı ve K3 (üçgen) çekti. Sargılar artık 400 V görür, motor tam güçte çalışır.' },
      { text: 'K3 çekince iki şey olur: 33-34 kontağıyla kendini mühürler, 11-12 NC kontağıyla da KT1’i devreden çıkarır. Böylece zaman rölesi motor çalıştığı sürece boşuna enerjili kalmaz.' },
      { text: 'K2 ile K3’ün yolunda birbirlerinin NC kontağı var, ikisi aynı anda çekemez. Termik 95-96 ve Stop ortak hatta olduğu için termik atınca ya da Stop’a basılınca bütün bobinler doğrudan enerjisiz kalır.' },
      { text: 'Stop ile motor durur.', act: { type: 'press', target: 'S1' } },
      { act: { type: 'release', target: 'S1' }, text: 'Devre başlangıç durumunda.' }
    ] }));
  })();

  // 8 — Sıralı çalışma
  (() => {
    const b = new B('sirali', 'Sıralı çalışma', 'Mühürleme',
      'İkinci motor ancak birinci motor çalışırken çalıştırılabilir. K2’nin yolundaki K1 kontağı bunu sağlar. Bant konveyörlerde sık kullanılır.');
    const a = b.col(5, [['btnNC', { name: 'S1', label: 'Stop 1' }], ['btnNO', { name: 'S2', label: 'Start 1' }], ['coil', { name: 'K1' }]]);
    b.par(5, 9, a.tops[1], [['no', { ref: 'K1' }]]);
    const c2 = b.col(14, [['btnNC', { name: 'S3', label: 'Stop 2' }], ['btnNO', { name: 'S4', label: 'Start 2' }], ['no', { ref: 'K1' }], ['coil', { name: 'K2' }]]);
    b.par(14, 18, c2.tops[1], [['no', { ref: 'K2' }]]);
    b.col(23, [['no', { ref: 'K1' }], ['lamp', { name: 'H1', color: 'green', label: 'Motor 1' }]]);
    b.col(28, [['no', { ref: 'K2' }], ['lamp', { name: 'H2', color: 'yellow', label: 'Motor 2' }]]);
    P.push(b.done({ steps: [
      { text: 'Önce Start 2’ye basalım: K2’nin yolunda K1’in açık kontağı olduğu için hiçbir şey olmaz.', act: { type: 'press', target: 'S4' } },
      { act: { type: 'release', target: 'S4' }, text: 'Motor 2, motor 1 çalışmadan çalışamaz.' },
      { text: 'Start 1: K1 çeker.', act: { type: 'press', target: 'S2' } },
      { act: { type: 'release', target: 'S2' }, text: 'Motor 1 çalışıyor, K2’nin yolundaki K1 kontağı kapandı.' },
      { text: 'Şimdi Start 2 ile K2 çeker.', act: { type: 'press', target: 'S4' } },
      { act: { type: 'release', target: 'S4' }, text: 'İki motor da çalışıyor.' },
      { text: 'Stop 1’e basılırsa K1 bırakır ve onun kontağı K2’yi de düşürür.', act: { type: 'press', target: 'S1' } },
      { act: { type: 'release', target: 'S1' }, text: 'İki motor da durdu.' }
    ] }));
  })();

  // 9 — TOF fan
  (() => {
    const b = new B('fan', 'Gecikmeli kapanma (TOF): banyo fanı', 'Zaman röleleri',
      'Işık kapatıldıktan sonra fan bir süre daha çalışır. KT1 bırakmada gecikmeli (TOF) bir zaman rölesidir.');
    b.col(5, [['sw', { name: 'S1', label: 'Işık' }], ['lamp', { name: 'H1', color: 'yellow', label: 'Işık' }]]);
    b.col(11, [['sw', { name: 'S1' }], ['timer', { name: 'KT1', preset: 5, mode: 'off' }]]);
    b.col(17, [['tno', { ref: 'KT1' }], ['lamp', { name: 'H2', color: 'blue', label: 'Fan' }]]);
    P.push(b.done({ steps: [
      { text: 'S1 anahtarının iki kontağı var: biri lambayı, diğeri KT1’i besler.' },
      { text: 'Işık açıldı. KT1 enerjilendi ve kontağı hemen kapandı. Fan da çalışıyor.', act: { type: 'toggle', target: 'S1' } },
      { text: 'Işık kapatıldı. Lamba hemen söndü, KT1 ise şimdi saymaya başladı. Fan çalışmaya devam ediyor.', act: { type: 'toggle', target: 'S1' } },
      { act: { type: 'wait', sec: 5.3 }, text: 'Süre doldu, KT1’in kontağı açıldı ve fan durdu.' }
    ] }));
  })();

  // 10 — Flaşör
  (() => {
    const b = new B('flasor', 'Flaşör (yanıp sönen lamba)', 'Zaman röleleri',
      'İki zaman rölesi birbirini sırayla tetikler. H1 bir saniye yanar, bir saniye söner.');
    b.col(5, [['sw', { name: 'S1', label: 'Aç' }], ['tnc', { ref: 'KT2' }], ['timer', { name: 'KT1', preset: 1, mode: 'on' }]]);
    b.col(11, [['tno', { ref: 'KT1' }], ['timer', { name: 'KT2', preset: 1, mode: 'on' }]]);
    b.col(17, [['tno', { ref: 'KT1' }], ['lamp', { name: 'H1', color: 'yellow' }]]);
    P.push(b.done({ steps: [
      { text: 'S1 açılınca KT1 saymaya başlar.', act: { type: 'toggle', target: 'S1' } },
      { act: { type: 'wait', sec: 1.1 }, text: 'KT1 doldu: H1 yandı ve KT2 saymaya başladı.' },
      { act: { type: 'wait', sec: 1.1 }, text: 'KT2 doldu. NC kontağı KT1’i düşürdü, KT1 de KT2’yi düşürdü. Döngü baştan başlar.' },
      { act: { type: 'wait', sec: 3 }, text: 'Bu döngü anahtar kapatılana kadar sürer.' },
      { text: 'S1 kapatıldı.', act: { type: 'toggle', target: 'S1' } }
    ] }));
  })();

  // 11 — Kısa devre ve sigorta
  (() => {
    const b = new B('sigorta', 'Kısa devre ve sigorta', 'Koruma ve ölçme',
      'S2’ye basmak L ile N’yi yük olmadan birleştirir. Kısa devre akımı sigortayı attırır. Sigortayı değiştirmek için üzerine tıklayın.');
    b.col(5, [['sw', { name: 'S1', label: 'Lamba' }], ['lamp', { name: 'H1', color: 'white' }]]);
    b.col(11, [['btnNO', { name: 'S2', label: 'Kısa devre' }], 'w']);
    P.push(b.done({ steps: [
      { text: 'Lamba yakıldı. Akım lamba üzerinden geçiyor.', act: { type: 'toggle', target: 'S1' } },
      { text: 'S2 basılınca akım lambayı atlayıp doğrudan N’ye gider. Direnç neredeyse sıfır olduğu için çok büyük akım akar ve F1 sigortası atar.', act: { type: 'press', target: 'S2' } },
      { act: { type: 'release', target: 'S2' }, text: 'Kısa devre ortadan kalktı, ama sigorta atık. Çalışma modunda F1’e tıklayarak sigortayı yenileyebilirsiniz.' }
    ] }));
  })();

  // 12 — Seri/paralel lambalar
  (() => {
    const b = new B('seriparalel', 'Seri ve paralel lambalar', 'Koruma ve ölçme',
      'Seri bağlı iki lamba gerilimi paylaşır ve sönük yanar. Paralel bağlı lambalar tam gerilim alır. Ölçü aletiyle uçlarındaki gerilimi ölçün.');
    b.col(5, [['sw', { name: 'S1', label: 'Seri' }], ['lamp', { name: 'H1', color: 'white' }], ['lamp', { name: 'H2', color: 'white' }]]);
    const c = b.col(12, [['sw', { name: 'S2', label: 'Paralel' }], ['lamp', { name: 'H3', color: 'white' }]]);
    b.par(12, 16, c.tops[1], [['lamp', { name: 'H4', color: 'white' }]]);
    P.push(b.done({ steps: [
      { text: 'Seri devre açıldı. Her lamba 230 V’un yarısını alır, bu yüzden sönük yanar. Ölçü aletiyle H1’in iki ucunu ölçmeyi deneyin.', act: { type: 'toggle', target: 'S1' } },
      { text: 'Paralel devre açıldı. İki lamba da 230 V alır ve tam parlaklıkta yanar.', act: { type: 'toggle', target: 'S2' } }
    ] }));
  })();

  /* ---------- Saha uygulamaları ---------- */
  const S_FIELD = 'Saha uygulamaları';
  const DOL = { type: 'direct', main: 'K1', thermal: 'F2' };
  const fieldStep = (text, type, target, extra) => ({ text, act: { type, target, ...extra } });

  (() => {
    const b = new B('saha-adimla', 'Besleme makarası: süre sınırlı adımlama', S_FIELD,
      'Ayar sırasında besleme makarası, Jog butonu basılı kalsa bile en fazla iki saniye hareket eder. Yeni darbe için buton bırakılır.');
    const motor = b.col(6, [['th', { ref: 'F2' }], ['btnNC', { name: 'S1', label: 'Stop' }],
      ['btnNO', { name: 'S2', label: 'Jog' }], ['tnc', { ref: 'KT1' }], ['coil', { name: 'K1', label: 'Makara' }]]);
    b.col(14, [['timer', { name: 'KT1', preset: 2 }]], { from: [6, motor.tops[3]], y: motor.tops[3] });
    b.col(21, [['tno', { ref: 'KT1' }], ['lamp', { name: 'H1', color: 'yellow', label: 'Darbe sınırı' }]]);
    P.push(b.done({ power: { ...DOL }, steps: [
      { text: 'Jog basıldığında kontaktör çeker. Zaman rölesi aynı butondan beslenir.' },
      fieldStep('Jog’a basın ve makaranın kısa süre çalışmasını izleyin.', 'press', 'S2'),
      fieldStep('İki saniye dolunca makara durur. Sarı lamba süre sınırını gösterir.', 'wait', null, { sec: 2.2 }),
      fieldStep('Yeni bir adım için Jog’u bırakın.', 'release', 'S2')
    ] }));
  })();

  (() => {
    const b = new B('saha-aspirasyon', 'Aspirasyon: hava akışı doğrulaması', S_FIELD,
      'Aspiratör komutu ile hava akışının gerçekten oluştuğunu ayrı ayrı görün. Akış gelmezse üretim izin lambası yanmaz ve üç saniye sonra uyarı çıkar.');
    b.col(6, [['th', { ref: 'F2' }], ['sw', { name: 'S1', label: 'Aspiratör' }], ['coil', { name: 'K1', label: 'Fan' }]]);
    b.col(13, [['no', { ref: 'K1' }], ['ls', { name: 'B1', kind: 'pressure', label: 'Akış var' }], ['lamp', { name: 'H1', color: 'green', label: 'Üretim izni' }]]);
    b.col(20, [['no', { ref: 'K1' }], ['lsnc', { name: 'B1', kind: 'pressure' }], ['timer', { name: 'KT1', preset: 3 }]]);
    b.col(27, [['tno', { ref: 'KT1' }], ['lamp', { name: 'H2', color: 'red', label: 'Akış yok' }]]);
    P.push(b.done({ power: { ...DOL }, steps: [
      fieldStep('S1 aspiratörü başlatır. Akış bilgisi gelene kadar izin lambası sönüktür.', 'toggle', 'S1'),
      fieldStep('Üç saniye akış görülmezse kırmızı uyarı yanar.', 'wait', null, { sec: 3.2 }),
      fieldStep('B1 akışı bildirince uyarı söner, üretim izni yanar.', 'press', 'B1', { limit: true }),
      fieldStep('S1 açıldığında fan ve üretim izni kapanır.', 'toggle', 'S1')
    ] }));
  })();

  (() => {
    const b = new B('saha-filtre', 'Filtre fark basıncı: kalıcı bakım alarmı', S_FIELD,
      'Kısa süreli bir filtre tıkanıklığı, fark basıncı normale dönse bile kaybolmayan bakım alarmı bırakır. Operatör yalnızca koşul düzeldikten sonra alarmı silebilir.');
    const alarm = b.col(6, [['ls', { name: 'B1', kind: 'pressure', label: 'Fark basıncı yüksek' }], 'w', ['coil', { name: 'K1' }]]);
    b.par(6, 13, alarm.tops[0], [['btnNC', { name: 'S1', label: 'Alarmı sil' }], ['no', { ref: 'K1' }]]);
    b.col(20, [['no', { ref: 'K1' }], ['lamp', { name: 'H1', color: 'red', label: 'Filtre bakımı' }]]);
    P.push(b.done({ steps: [
      fieldStep('B1 fark basıncının yükseldiğini bildirir. Bakım alarmı yanar.', 'press', 'B1', { limit: true }),
      fieldStep('Basınç normale dönse bile alarm mühürlü kalır.', 'release', 'B1', { limit: true }),
      fieldStep('S1 alarm belleğini siler.', 'press', 'S1'),
      fieldStep('Alarm bir sonraki basınç yükselmesini bekler.', 'release', 'S1')
    ] }));
  })();

  (() => {
    const b = new B('saha-dolum-zaman', 'Proses tankı: dolum zaman aşımı', S_FIELD,
      'Dolum üst seviyeye ulaşınca biter. Seviye bilgisi gelmezse zaman rölesi pompayı bırakır ve yeni dolumdan önce silinmesi gereken bir alarm kaydeder.');
    const fill = b.col(6, [['th', { ref: 'F2' }], ['btnNC', { name: 'S1', label: 'Stop' }], ['lsnc', { name: 'B1', kind: 'float', label: 'Tank dolu' }],
      ['nc', { ref: 'K2' }], ['btnNO', { name: 'S2', label: 'Dolumu başlat' }], ['coil', { name: 'K1', label: 'Dolum pompası' }]]);
    b.par(6, 12, fill.tops[4], [['no', { ref: 'K1' }]]);
    b.col(18, [['no', { ref: 'K1' }], ['timer', { name: 'KT1', preset: 8 }]]);
    const alarm = b.col(25, [['btnNC', { name: 'S3', label: 'Alarmı sil' }], ['tno', { ref: 'KT1' }], ['coil', { name: 'K2' }]]);
    b.par(25, 31, alarm.tops[1], [['no', { ref: 'K2' }]]);
    b.col(38, [['no', { ref: 'K2' }], ['lamp', { name: 'H1', color: 'red', label: 'Dolum zaman aşımı' }]]);
    P.push(b.done({ power: { ...DOL }, steps: [
      fieldStep('Pompayı başlatın. B1 üst seviyeyi algılarsa dolum hemen biter.', 'press', 'S2'),
      fieldStep('Start bırakıldıktan sonra pompa mühürlü çalışır.', 'release', 'S2'),
      fieldStep('Üst seviye sinyali gelmediğinde sekizinci saniyede alarm pompayı durdurur.', 'wait', null, { sec: 8.3 }),
      fieldStep('S3 alarmı siler. Pompa yeni Start komutunu bekler.', 'press', 'S3'),
      fieldStep('S3’ü bırakın.', 'release', 'S3')
    ] }));
  })();

  (() => {
    const b = new B('saha-soguk-oda', 'Soğuk oda: kapı açık alarmı ve fan kesme', S_FIELD,
      'Soğutma talebi varken kapı açılırsa fan durur. Kapı beş saniyeden uzun açık kalırsa ikaz lambası devreye girer.');
    b.col(6, [['th', { ref: 'F2' }], ['lsnc', { name: 'B1', label: 'Kapı açık' }], ['ls', { name: 'B2', kind: 'temp', label: 'Soğutma talebi' }], ['coil', { name: 'K1', label: 'Evaporatör fanı' }]]);
    b.col(14, [['ls', { name: 'B1', label: 'Kapı açık' }], ['timer', { name: 'KT1', preset: 5 }]]);
    b.col(22, [['tno', { ref: 'KT1' }], ['lamp', { name: 'H1', color: 'red', label: 'Kapı açık alarmı' }]]);
    P.push(b.done({ power: { ...DOL }, steps: [
      fieldStep('B2 soğutma istediğinde fan çalışır.', 'press', 'B2', { limit: true }),
      fieldStep('Kapıyı açın: fan beklemeden durur.', 'press', 'B1', { limit: true }),
      fieldStep('Kapı açık kalırsa beş saniye sonunda alarm yanar.', 'wait', null, { sec: 5.2 }),
      fieldStep('Kapı kapanınca alarm söner ve soğutma talebi devam ediyorsa fan döner.', 'release', 'B1', { limit: true })
    ] }));
  })();

  (() => {
    const b = new B('saha-on-ikaz', 'Konveyör: çalıştırma öncesi ikaz', S_FIELD,
      'Start komutu önce ikazı yakar. Dört saniye sonra taşıyıcı hareket eder. Stop, bekleme süresinde de komutu iptal eder.');
    const request = b.col(6, [['th', { ref: 'F2' }], ['btnNC', { name: 'S1', label: 'Stop' }], ['btnNO', { name: 'S2', label: 'Start' }], ['coil', { name: 'K2', label: 'Çalışma talebi' }]]);
    b.par(6, 12, request.tops[2], [['no', { ref: 'K2' }]]);
    b.col(18, [['no', { ref: 'K2' }], ['timer', { name: 'KT1', preset: 4 }]]);
    b.col(24, [['no', { ref: 'K2' }], ['tnc', { ref: 'KT1' }], ['lamp', { name: 'H1', color: 'yellow', label: 'Kalkış ikazı' }]]);
    b.col(31, [['no', { ref: 'K2' }], ['tno', { ref: 'KT1' }], ['coil', { name: 'K1', label: 'Konveyör' }]]);
    P.push(b.done({ power: { ...DOL }, steps: [
      fieldStep('Start’a basın. Sarı ikaz hemen yanar, taşıyıcı bekler.', 'press', 'S2'),
      fieldStep('Start bırakıldığında çalışma talebi tutulur.', 'release', 'S2'),
      fieldStep('Dört saniye dolunca ikaz söner ve konveyör çalışır.', 'wait', null, { sec: 4.2 }),
      fieldStep('Stop’a basın. Çalışma talebi iptal edilir.', 'press', 'S1'),
      fieldStep('Stop’u bırakın.', 'release', 'S1')
    ] }));
  })();

  const SECTIONS = [S_FIELD, 'Temel bağlantılar', 'Kontaktör temelleri', 'Mühürleme', 'Güvenlik', 'Enerji ve yedekleme', 'Yön değiştirme', 'Hız kontrolü', 'Algılayıcılar', 'Pompa ve seviye', 'Zaman röleleri', 'Yol verme', 'Bina tesisatı', 'Koruma ve ölçme'];

  /* Arıza bulma görevleri. sel: {t, ref, name, i} ya da {wire:[x,y]} */
  const TASKS = [
    { id: 't1', circuit: 'temel', title: 'Yanmayan lamba', level: 1,
      story: 'Öğrenci S1’e bastığını ama yeşil lambanın yanmadığını söylüyor.',
      hint: 'Butona basılıyken H1’in iki ucu arasını ölçün. 230 V görüyorsanız sorun lambadadır.',
      explain: 'H1 lambasının flamanı kopmuştu. Uçlarında 230 V olmasına rağmen yanmıyordu. Bu, gerilimin geldiğini ama yükün iletmediğini gösterir.',
      faults: [{ sel: { name: 'H1' }, kind: 'open' }] },
    { id: 't2', circuit: 'muhurleme', title: 'Kendini tutmayan kontaktör', level: 1,
      story: 'Motor Start’a basılı tutulduğu sürece çalışıyor, bırakınca duruyor.',
      hint: 'Motorun kendini tutmasını sağlayan eleman hangisi? Start’a basıp bıraktıktan sonra onun uçlarını ölçün.',
      explain: 'K1’in 13-14 mühür kontağı kapanmıyordu. Mühür kontağı çalışmayınca devre kesik çalışmaya döner.',
      faults: [{ sel: { t: 'no', ref: 'K1', i: 0 }, kind: 'open' }] },
    { id: 't3', circuit: 'muhurleme', title: 'Kopuk tel', level: 2,
      story: 'Start’a basınca hiçbir şey olmuyor. Lambalar da yanmıyor. Termik ve sigorta sağlam görünüyor.',
      hint: 'Start’a basılıyken N ucunu sabit tutup diğer probu akım yolu boyunca yukarıdan aşağı gezdirin. Gerilimin kaybolduğu yer arızanın olduğu yerdir.',
      explain: 'Stop ile Start arasındaki tel kopuktu. Telin üst ucunda 230 V varken alt ucunda gerilim yoktu.',
      faults: [{ sel: { wireBetween: ['S1', 'S2'] }, kind: 'open' }] },
    { id: 't4', circuit: 'muhurleme', title: 'Lamba yanmıyor ama motor çalışıyor', level: 1,
      story: 'Motor çalışıyor fakat “Çalışıyor” lambası H1 yanmıyor. Lamba yeni değiştirildi.',
      hint: 'Motor çalışırken H1’in yolundaki kontağın iki ucunu ölçün.',
      explain: 'K1’in 23-24 yardımcı kontağı kapanmıyordu. Ana kontaklar çalıştığı için motor dönüyordu, ama sinyal devresi açık kaldı.',
      faults: [{ sel: { t: 'no', ref: 'K1', i: 1 }, kind: 'open' }] },
    { id: 't5', circuit: 'muhurleme', title: 'Kendiliğinden çalışan motor', level: 2,
      story: 'Devreye enerji verilince motor hemen çalışıyor. Stop’a basınca duruyor, bırakınca yeniden çalışıyor.',
      hint: 'Hiçbir butona basmadan K1 nasıl enerji alıyor olabilir? Start butonunun uçlarını ölçün.',
      explain: 'Start butonunun kontakları yapışmıştı (sürekli kapalı). Bobin her zaman beslendiği için motor kendiliğinden çalışıyordu.',
      faults: [{ sel: { name: 'S2', t: 'btnNO' }, kind: 'closed' }] },
    { id: 't6', circuit: 'ilerigeri', title: 'Geri dönmeyen motor', level: 2,
      story: 'İleri yönde her şey normal. Geri butonuna basınca motor dönmüyor ve geri lambası yanmıyor.',
      hint: 'Geri butonu basılıyken K2 bobininin uçlarını ölçün. Ardından K2 yolundaki diğer elemanları kontrol edin.',
      explain: 'K2 yolundaki K1 NC kilitleme kontağı açık kalmıştı. Bobinin üst ucuna gerilim ulaşmıyordu.',
      faults: [{ sel: { t: 'nc', ref: 'K1' }, kind: 'open' }] },
    { id: 't7', circuit: 'ilerigeri', title: 'Aynı belirti, başka arıza', level: 3,
      story: 'Yine geri yön çalışmıyor. Bu sefer kilitleme kontağı sağlam.',
      hint: 'K2 bobininin uçlarında 230 V varsa ama çekmiyorsa ne düşünürsünüz?',
      explain: 'K2’nin bobini yanmıştı (sargı kopuk). Uçlarında 230 V olduğu halde çekmiyordu. Aynı belirtiyi farklı arızalar verebilir, ölçmeden karar vermeyin.',
      faults: [{ sel: { name: 'K2', t: 'coil' }, kind: 'open' }] },
    { id: 't8', circuit: 'yildizucgen', title: 'Üçgene geçmeyen motor', level: 2,
      story: 'Motor yıldızda kalkıyor, yıldız kontaktörü bırakıyor ama motor üçgene geçmiyor ve yavaşlayıp duruyor.',
      hint: 'Süre dolduktan sonra K3’ün yolundaki kontakları sırayla ölçün.',
      explain: 'KT1’in NO zaman kontağı kapanmıyordu. Yıldız kontaktörü bıraksa da üçgen kontaktörü hiç çekemiyordu.',
      faults: [{ sel: { t: 'tno', ref: 'KT1' }, kind: 'open' }] },
    { id: 't9', circuit: 'ikiyer', title: 'Hiçbir şey çalışmıyor', level: 2,
      story: 'Hangi butona basılırsa basılsın kontaktör çekmiyor. Sigorta sağlam.',
      hint: 'L ile N arasını panonun girişinde ölçün. Sonra N hattını takip edin.',
      explain: 'Bobinin N dönüş teli kopuktu. Bobinin iki ucunda da 230 V (L) vardı, yani aralarındaki fark sıfırdı.',
      faults: [{ sel: { wireBelow: 'K1' }, kind: 'open' }] },
    { id: 't10', circuit: 'gecikmeli', title: 'İkinci motor hiç çalışmıyor', level: 2,
      story: 'Motor 1 çalışıyor ama beklenen süre geçse de motor 2 çalışmıyor.',
      hint: 'KT1’in bobinine gerilim geliyor mu? Bobin altındaki ilerleme çubuğu hareket ediyor mu?',
      explain: 'KT1’in bobini kopuktu. Zaman rölesi hiç saymadığı için K2’nin yolu açık kaldı.',
      faults: [{ sel: { name: 'KT1', t: 'timer' }, kind: 'open' }] },
    { id: 't11', circuit: 'sirali', title: 'Bağımsız çalışan ikinci motor', level: 3,
      story: 'Motor 2, motor 1 çalışmıyorken de Start 2 ile çalışabiliyor. Bu tehlikeli: bant üzerinde malzeme yığılıyor.',
      hint: 'Sıralamayı hangi kontak sağlıyordu? Motor 1 dururken o kontağı ölçün.',
      explain: 'K2’nin yolundaki K1 NO kontağı yapışmıştı (sürekli kapalı). Sıralama şartı ortadan kalkmıştı.',
      faults: [{ sel: { t: 'no', ref: 'K1', i: 1 }, kind: 'closed' }] },
    { id: 't12', circuit: 'garaj', title: 'Tavana dayanan garaj kapısı', level: 2,
      story: 'Garaj kapısı açılırken en üstte durmuyor. Motor kapıyı tavana bastırıyor, bir süre sonra termik atıyor.',
      hint: 'Kapı yukarıda dururken K1’in yolundaki üst sınır anahtarının uçlarını ölçün. Basılı bir NC kontağın uçları arasında gerilim görmeniz gerekir.',
      explain: 'Üst sınır anahtarı B1’in NC kontağı (11-12) yapışmıştı. Kapı basınca açılması gerekirken kapalı kaldı, K1 bırakmadı ve motor kapıyı tavana dayadı. Sonunda aşırı akımdan termik attı.',
      faults: [{ sel: { t: 'lsnc', name: 'B1' }, kind: 'closed' }] },
    { id: 't13', circuit: 'depo', title: 'Taşan su deposu', level: 2,
      story: 'Otomatik anahtar açık. Depo dolduğu hâlde pompa durmuyor, su taşıyor.',
      hint: 'Pompayı hangi şamandıra durdurmalıydı? Depo doluyken o şamandıranın K1 yolundaki kontağını ölçün.',
      explain: 'Üst şamandıra B2’nin NC kontağı (11-12) yapışmıştı. Su şamandırayı kaldırdığı hâlde kontak açılmadı, K1 bırakmadı ve pompa depoyu taşırdı.',
      faults: [{ sel: { t: 'lsnc', name: 'B2' }, kind: 'closed' }] },
    { id: 't14', circuit: 'acilstop', title: 'Acil stop motoru durdurmuyor', level: 2,
      story: 'Acil stop mantarına basılıyor ama motor çalışmaya devam ediyor. Stop butonu normal çalışıyor.',
      hint: 'Acil stop basılıyken kontağının iki ucunu ölçün. Kontak açık olmalı; açıksa iki ucu arasında 230 V görürsünüz.',
      explain: 'Acil stop butonunun NC kontağı yapışmıştı (sürekli kapalı). Mantar basılsa da bobin yolu kesilmedi. Bu tehlikeli bir arızadır: acil stop kontakları düzenli test edilmelidir.',
      faults: [{ sel: { t: 'estop', name: 'S0' }, kind: 'closed' }] },
    { id: 't15', circuit: 'kapak', title: 'Kapak açıkken de çalışıyor', level: 2,
      story: 'Makinenin koruyucu kapağı açıkken Start’a basınca motor çalışıyor. Bu iş güvenliği açısından kabul edilemez.',
      hint: 'Kapak açıkken konum anahtarı B1’in kumandadaki kontağını ölçün. Açık kontağın iki ucu arasında gerilim görmeniz gerekir.',
      explain: 'Kapak konum anahtarı B1’in seri kontağı yapışmıştı. Kapak açıkken bile kontak kapalı kaldığı için emniyet işlevi çalışmadı.',
      faults: [{ sel: { t: 'ls', name: 'B1', i: 0 }, kind: 'closed' }] },
    { id: 't16', circuit: 'elotopompa', title: 'Otomatikte pompa çalışmıyor', level: 2,
      story: 'Seçici elle konumundayken pompa çalışıyor, ancak otomatik konumunda su azalsa da hiç çalışmıyor.',
      hint: 'Seçici II konumundayken K2 bobininin iki ucunu ölçün. Gerilim yoksa gerilimin kesildiği yeri yukarı doğru arayın.',
      explain: 'Seçici anahtarın ikinci konum kontağı (23-24) kopuktu. El konumunun kontağı sağlam olduğu için pompa elle çalışıyor, otomatik yol ise hiç kapanmıyordu.',
      faults: [{ sel: { t: 'sel2', name: 'S3' }, kind: 'open' }] },
    { id: 't17', circuit: 'kompresor', title: 'Basınç sınırı aşılıyor', level: 2,
      story: 'Kompresör tank dolduğu hâlde durmuyor, manometre kırmızı bölgeye giriyor.',
      hint: 'Tank dolu iken basınç şalterinin kumandadaki NC kontağını ölçün. Normalde bu noktada açık olmalı.',
      explain: 'Basınç şalterinin NC kontağı yapışmıştı. Basınç üst değeri geçse de kontak açılmadı ve kompresör çalışmaya devam etti.',
      faults: [{ sel: { t: 'lsnc', name: 'B1' }, kind: 'closed' }] },
    { id: 't18', circuit: 'ikihiz', title: 'Yüksek hıza geçilemiyor', level: 2,
      story: 'Düşük hız normal çalışıyor. Stop’tan sonra Yüksek hız butonuna basılınca motor hiç çalışmıyor.',
      hint: 'Yüksek hız butonuna basılıyken K2 bobinine giden yolu aşağı doğru ölçün. Gerilimin kaybolduğu elemanı arayın.',
      explain: 'K2’nin yolundaki K1 NC kilitleme kontağı kopuktu. K1 bırakmış olsa da bu kontak kapanmadığı için K2 hiç çekemiyordu.',
      faults: [{ sel: { t: 'nc', ref: 'K1' }, kind: 'open' }] },
    { id: 't19', circuit: 'ototrafo', title: 'Kalkış bitince motor duruyor', level: 3,
      story: 'Motor trafo üzerinden kalkıyor, ancak yaklaşık 5 saniye sonra duruyor ve tam gerilime hiç geçmiyor.',
      hint: 'Süre dolduktan sonra R kontaktörü K3’ün bobin yolunu ölçün. Zaman rölesinin hangi kontağı K3’ü çektirmeliydi?',
      explain: 'KT1’in K3 yolundaki NO kontağı (15-18) kopuktu. Süre dolunca NC kontak K1 ve K2’yi bıraktırdı, ancak NO kontak kapanmadığı için K3 çekmedi ve motor enerjisiz kaldı.',
      faults: [{ sel: { t: 'tno', ref: 'KT1' }, kind: 'open' }] },
    { id: 't20', circuit: 'ats', title: 'Şebeke gelince tesis karanlıkta', level: 3,
      story: 'Elektrik kesilince jeneratör devreye girip yükü besliyor. Şebeke geri geldiğinde jeneratör duruyor ama tesis karanlıkta kalıyor.',
      hint: 'Şebeke geldikten sonra K1 kontaktör bobininin yolunu ölçün. K2 bıraktığı hâlde K1 çekmiyorsa bobin yolundaki elemanlardan biri açık demektir.',
      explain: 'K1’in yolundaki K2 NC kilitleme kontağı kopuktu. K2 bıraksa da bu kontak kapanmadığı için K1 çekemedi ve yük şebekeye dönmedi.',
      faults: [{ sel: { t: 'nc', ref: 'K2' }, kind: 'open' }] },
    { id: 't21', circuit: 'fkrpompa', title: 'Faz kaybında pompa durmuyor', level: 3,
      story: 'Üç fazdan biri kesildiği hâlde pompa çalışmaya devam ediyor. Faz koruma rölesi bobini bırakıyor.',
      hint: 'L2 kaynağına tıklayıp faz kaybı oluşturun. FKR bıraktığında pompa yolundaki FKR kontağının iki ucunu ölçün.',
      explain: 'FKR’nin pompa yolundaki NO kontağı (15-18) yapışmıştı. Röle bırakmasına rağmen kontak açılmadı ve pompa iki fazda çalışmayı sürdürdü.',
      faults: [{ sel: { t: 'no', ref: 'FKR', i: 0 }, kind: 'closed' }] },
    { id: 't22', circuit: 'komutator', title: 'Lamba hiç yanmıyor', level: 2,
      story: 'Merdiven lambası iki anahtarla da yanmıyor. Lamba ve sigorta sağlam.',
      hint: 'Fazı komütatörün ortak ucundan başlayarak ilerleyin. Gerilimin geçmediği anahtarı bulun.',
      explain: 'Üst kattaki komütatörün (S2) ortak ucu ile yolcu telleri arasındaki bağlantı kopuktu. Hangi konuma getirilirse getirilsin akım lambaya ulaşamıyordu.',
      faults: [{ sel: { t: 'sw2', name: 'S2' }, kind: 'open' }] },
    { id: 't23', circuit: 'ardisik2', title: 'Motor 2 hiç çalışmıyor', level: 2,
      story: 'Start’a basınca Motor 1 çalışıyor ama 5 saniye geçse de Motor 2 devreye girmiyor.',
      hint: 'KT1’in bobinine gerilim geliyor mu ve saydıktan sonra hangi kontak K2’yi çektirmeli? Süre dolunca o kontağın iki ucunu ölçün.',
      explain: 'KT1’in K2 yolundaki NO kontağı kopuktu. Zaman rölesi süreyi sayıyor ama kontak kapanmadığı için K2’ye akım gitmiyordu.',
      faults: [{ sel: { t: 'tno', ref: 'KT1' }, kind: 'open' }] },
    { id: 't24', circuit: 'dahlander', title: 'Yüksek hızda motor çalışmıyor', level: 3,
      story: 'Düşük hız normal. Yüksek hız butonuna basılınca motor hiç dönmüyor, K2 çekili görünüyor.',
      hint: 'Yüksek hızda hangi iki kontaktör birlikte çekmelidir? Yüksek hız butonuna basılıyken K3 bobinini ölçün.',
      explain: 'K3 bobini (kısa devre kontaktörü) kopuktu. Yüksek hızda K2 ve K3 birlikte çekmelidir. K3 çekmeyince sargı uçları birleşmedi ve motor yüksek hızda çalışamadı.',
      faults: [{ sel: { t: 'coil', name: 'K3' }, kind: 'open' }] },
    { id: 't25', circuit: 'transfer', title: 'B deposu taşıyor', level: 2,
      story: 'Transfer pompası B deposu dolduğu hâlde durmuyor ve su taşıyor.',
      hint: 'B depo dolu iken pompa yolundaki B üst flatörünün NC kontağını ölçün. Normalde burada gerilim kaybolmalıdır.',
      explain: 'B üst flatörünün NC kontağı yapışmıştı. Su flatörü kaldırsa da kontak açılmadı ve pompa durmadı.',
      faults: [{ sel: { t: 'lsnc', name: 'B4' }, kind: 'closed' }] }
  ];

  /* Soru bankası */
  const QUIZ = {
    id: 'q-temel', title: 'Kumanda devrelerine giriş', questions: [
      { q: 'Normalde açık (NO) bir buton ne zaman iletir?', opts: ['Basılmadığında', 'Basıldığında', 'Her zaman', 'Hiçbir zaman'], a: 1,
        ex: 'NO kontak dinlenme konumunda açıktır. Butona basılınca kapanır.' },
      { q: 'Mühürleme devresinde K1’in hangi kontağı Start butonuna paralel bağlanır?', opts: ['NC kontak (21-22)', 'NO kontak (13-14)', 'Termik kontak (95-96)', 'Bobin (A1-A2)'], a: 1, circuit: 'muhurleme',
        ex: 'K1’in NO yardımcı kontağı Start’ı köprüleyerek bobini beslemeye devam eder.' },
      { q: 'Stop butonu neden normalde kapalı (NC) seçilir?', opts: ['Daha ucuz olduğu için', 'Tel koparsa motor güvenli tarafta, yani durmuş kalsın diye', 'Daha az akım çektiği için', 'Fark etmez'], a: 1,
        ex: 'NC Stop butonunun teli koparsa devre açılır ve motor durur. Arıza güvenli tarafa düşer.' },
      { q: 'İleri-geri devresinde K2’nin yoluna K1’in NC kontağı konmasının amacı nedir?', opts: ['Motoru hızlandırmak', 'Mühürleme yapmak', 'İki kontaktörün aynı anda çekmesini engellemek', 'Termiği resetlemek'], a: 2, circuit: 'ilerigeri',
        ex: 'Buna elektriksel kilitleme denir. İki kontaktör aynı anda çekerse fazlar kısa devre olur.' },
      { q: 'Yıldız-üçgen yol vermenin temel amacı nedir?', opts: ['Motoru ters döndürmek', 'Kalkış akımını azaltmak', 'Motor gücünü artırmak', 'Frenleme yapmak'], a: 1, circuit: 'yildizucgen',
        ex: 'Yıldız bağlantıda kalkış akımı üçgene göre yaklaşık üçte bire düşer.' },
      { q: 'Çekmede gecikmeli (TON) bir zaman rölesinin kontağı ne zaman konum değiştirir?', opts: ['Bobin enerjilenir enerjilenmez', 'Bobin enerjilendikten ayarlanan süre sonra', 'Bobin enerjisi kesildikten süre sonra', 'Hiç değiştirmez'], a: 1, circuit: 'gecikmeli',
        ex: 'TON rölesi bobini enerjili kaldığı sürece sayar. Süre dolunca kontakları konum değiştirir.' },
      { q: 'Bırakmada gecikmeli (TOF) rölede bobin enerjisi kesilince ne olur?', opts: ['Kontak hemen eski konumuna döner', 'Ayarlı süre boyunca kontak konumunu korur, sonra döner', 'Röle yanar', 'Sigorta atar'], a: 1, circuit: 'fan',
        ex: 'Banyo fanı örneğindeki gibi, ışık kapandıktan sonra fan bir süre daha çalışır.' },
      { q: 'Termik rölenin 95-96 kontağı hangi tiptir ve nereye bağlanır?', opts: ['NO, lambaya', 'NC, bobin yoluna seri', 'NO, Start’a paralel', 'NC, N hattına paralel'], a: 1,
        ex: 'Aşırı akımda 95-96 açılır, kontaktör bobini enerjisiz kalır ve motor durur.' },
      { q: 'Bir bobinin iki ucunda da faza göre 230 V ölçüyorsunuz (her uçta L potansiyeli). En olası arıza nedir?', opts: ['Bobin yanmış', 'N dönüş hattı kopuk', 'Stop butonu arızalı', 'Sigorta atmış'], a: 1,
        ex: 'Bobinin alt ucu N’ye bağlı olsaydı orada 0 V olurdu. İki uç da L potansiyelindeyse N hattı kopuktur.' },
      { q: 'Seri bağlı iki eş lambanın her biri 230 V’luk devrede yaklaşık kaç volt alır?', opts: ['230 V', '115 V', '0 V', '400 V'], a: 1, circuit: 'seriparalel',
        ex: 'Eş dirençli seri yükler gerilimi eşit paylaşır.' },
      { q: 'Kesik (jog) çalışmada motor neden butonu bırakınca durur?', opts: ['Butonun NC kontağı mühür yolunu açtığı için', 'Termik attığı için', 'Zaman rölesi olduğu için', 'Sigorta attığı için'], a: 0, circuit: 'kesik',
        ex: 'Kesik butonun NC kontağı mühür kolunda seri olduğundan, basılıyken mühürleme oluşmaz.' },
      { q: 'İki yerden kumandada Start butonları nasıl bağlanır?', opts: ['Seri', 'Paralel', 'Biri seri biri paralel', 'N hattına'], a: 1, circuit: 'ikiyer',
        ex: 'Start’lar paralel bağlanır, böylece herhangi biri kontaktörü çektirebilir. Stop’lar ise seri bağlanır.' },
      { q: 'IEC 60617’de basmalı (itmeli) buton operatörü hangi şekilde çizilir?', opts: ['“E” biçiminde, üç çıkıntılı', '“]” biçiminde, tek bar ve iki çıkıntı', 'Daire içinde çarpı', 'Kare içinde “P”'], a: 0,
        ex: 'Basmalı operatör E harfi gibi çizilir. “]” biçimi çekmeli butonun işaretidir.' },
      { q: 'Acil stop butonu için hangisi doğrudur?', opts: ['NO kontaklıdır ve basılı kalmaz', 'NC kontaklıdır, mantar başlıdır ve basılınca kilitlenir', 'Yalnızca zaman rölesiyle çalışır', 'Start butonuyla paralel bağlanır'], a: 1, circuit: 'acilstop',
        ex: 'Acil stop NC’dir; mantara basılınca kontak açılır ve kilitlenir, çevrilerek serbest bırakılır. Serbest kalınca motor kendiliğinden çalışmaz.' },
      { q: 'Emniyet kapaklı makinede kapak açılınca motorun durması için konum anahtarı nasıl bağlanır?', opts: ['Start’a paralel', 'Bobin yoluna seri', 'N hattına paralel', 'Lambaya seri'], a: 1, circuit: 'kapak',
        ex: 'Kapak kapalıyken kontağı kapalı olan anahtar bobin yoluna seri bağlanır. Kapak açılınca devre kesilir.' },
      { q: 'Üç yerden kumandada Stop butonları nasıl bağlanır?', opts: ['Paralel', 'Seri', 'N hattına', 'Termikle paralel'], a: 1, circuit: 'ucyer',
        ex: 'Stop’lar seri bağlanır; herhangi birine basılınca devre açılır. Start’lar paralel bağlanır.' },
      { q: 'Kare içinde “P” harfi bulunan kontak hangi algılayıcıyı gösterir?', opts: ['Sıcaklık', 'Basınç', 'Seviye', 'Konum'], a: 1,
        ex: 'Basınç şalteri kare içinde P ile, sıcaklık şalteri kare içinde θ ile, seviye (şamandıra) şalteri oval ile gösterilir.' },
      { q: 'Kompresörde basınç şalterinin açma ve kapama değerleri arasındaki farka ne denir?', opts: ['Histerezis', 'Rezonans', 'Kısa devre', 'Endüktans'], a: 0, circuit: 'kompresor',
        ex: 'Fark, kontağın sürekli açıp kapanmasını önler. Basınç yalnızca belirli bir miktar düşünce kompresör yeniden çalışır.' },
      { q: 'Sincap kafesli motoru çalıştıran ve çalışırken durduran kontaktör hangi kullanım sınıfına göre seçilir?', opts: ['AC-1', 'AC-3', 'AC-5b', 'AC-6b'], a: 1,
        ex: 'AC-3 sincap kafesli motorların yol verilmesi ve çalışırken durdurulması içindir. AC-1 omik yükler, AC-5b akkor lambalar içindir.' },
      { q: 'Akkor flamanlı lambaları anahtarlayan kontaktör için hangi kullanım sınıfı seçilir?', opts: ['AC-1', 'AC-3', 'AC-5b', 'DC-1'], a: 2,
        ex: 'Akkor lambalar soğukken yüksek bir ilk akım çeker; bunun için AC-5b kullanılır.' },
      { q: 'EN 50005’e göre zaman gecikmeli kontaklar hangi fonksiyon numaralarıyla gösterilir?', opts: ['1-2 ve 3-4', '5-6 (NC) ve 7-8 (NO)', '9-0 ve 7-8', '95-96 ve 97-98'], a: 1,
        ex: 'Gecikmeli NC kontak 5-6, gecikmeli NO kontak 7-8 ile numaralanır. Değiştirici kontakta ortak uç 5, NC 6, NO 8’dir.' },
      { q: 'Altı uçlu üç fazlı motorda birinci sargının uçları hangi harflerle işaretlenir?', opts: ['A1-A2', 'U1-U2', 'L1-N', '1-2'], a: 1,
        ex: 'Motor uçları U1-V1-W1 (başlangıç) ve U2-V2-W2 (bitiş) olarak işaretlenir. A1-A2 kontaktör bobin uçlarıdır.' },
      { q: 'İki hızlı (ayrı sargılı) motorda düşük ve yüksek hız kontaktörleri aynı anda çekerse ne olur?', opts: ['Motor iki katı hızla döner', 'Sargılar birbirine bağlanıp kısa devre olur', 'Hiçbir şey olmaz', 'Motor ters döner'], a: 1, circuit: 'ikihiz',
        ex: 'İki sargı aynı şebekeden beslenip uçları birleşirse akım aşırı yükselir. Bu yüzden iki kontaktör NC kontaklarla birbirini kilitler.' },
      { q: 'Oto trafolu yol vermede kalkış tamamlanınca hangi kontaktör devreye girer?', opts: ['S (yıldız noktası)', 'T (trafo girişi)', 'R (tam gerilim)', 'Hiçbiri'], a: 2, circuit: 'ototrafo',
        ex: 'Kalkıştan sonra S ve T bırakır, R kontaktörü motoru doğrudan şebekeye bağlar.' },
      { q: 'Yıldız-üçgen yol vermede şebekeden çekilen kalkış akımı üçgene göre yaklaşık kaç kat azalır?', opts: ['2 kat', '3 kat', '10 kat', 'Değişmez'], a: 1,
        ex: 'Yıldız bağlantıda sargı gerilimi 1/√3 olur; şebeke akımı ve moment yaklaşık üçte bire düşer.' },
      { q: 'Faz koruma rölesi (FKR) hangi durumda kontağını açar?', opts: ['Motor ısındığında', 'Fazlardan biri kaybolduğunda ya da faz sırası bozulduğunda', 'Zaman dolduğunda', 'Buton basıldığında'], a: 1, circuit: 'fkrpompa',
        ex: 'FKR üç fazın varlığını ve sırasını izler. Faz kaybında motorların iki fazda çalışıp yanmasını önler.' },
      { q: 'Kaçak akım rölesi (RCD) neyi izler?', opts: ['Motorun devrini', 'Fazlardan geçen akım ile nötrden dönen akım arasındaki farkı', 'Gerilimin frekansını', 'Kontaktörün sıcaklığını'], a: 1, circuit: 'rcdyol',
        ex: 'Sağlıklı devrede gidiş ve dönüş akımı eşittir. Fark, toprağa kaçan akımdır; RCD bu fark eşiği aşınca besleme keser.' },
      { q: 'Aynı yük iki ayrı kaynaktan (şebeke ve jeneratör) beslenecekse kontaktörler nasıl bağlanır?', opts: ['Birlikte çekmeleri istenir', 'Birbirini NC kontakla kilitler, asla aynı anda çekmez', 'Paralel bağlanır', 'Zaman rölesiyle aynı anda çalışır'], a: 1, circuit: 'ats',
        ex: 'Şebeke ile jeneratör senkron olmadığından paralel bağlanmamalıdır. ATS kilitlemesi bunu garanti eder.' },
      { q: 'İki yerden aydınlatma devresinde hangi anahtar türü kullanılır?', opts: ['İki tane tekli anahtar', 'İki tane komütatör (iki yönlü anahtar)', 'İki tane buton', 'Bir tekli ve bir vavien'], a: 1, circuit: 'komutator',
        ex: 'Komütatör ortak ucu iki yolcu telden birine bağlar. İki komütatör arasındaki yolların eşleşmesi lambayı yakar.' },
      { q: 'Üç ya da daha fazla noktadan aydınlatmada iki komütatörün arasına hangi anahtar girer?', opts: ['Tekli anahtar', 'Dimmer', 'Vavien (ara) anahtar', 'Zaman rölesi'], a: 2, circuit: 'vavien',
        ex: 'Vavien iki yolcu teli düz ya da çapraz bağlar. İstenen sayıda vavien eklenebilir.' },
      { q: 'Dahlander motorda yüksek hız için hangi bağlantı yapılır?', opts: ['Üçgen', 'Çift yıldız (1U-1V-1W uçları birleştirilir)', 'Yıldız-üçgen', 'Ters yön'], a: 1, circuit: 'dahlander',
        ex: 'Düşük hızda sargı üçgen beslenir. Yüksek hızda besleme diğer uçlara verilir ve ilk uçlar kısa devre edilerek çift yıldız elde edilir.' },
      { q: '400 V’a bağlanacak bir kontaktör bobininde hangi değer yazmalıdır?', opts: ['A1-A2', '230 V', '400 V', '24 V'], a: 2, circuit: 'fazfaz',
        ex: 'Bobinin anma gerilimi uygulanan gerilime eşit olmalıdır. 230 V’luk bobin 400 V’ta yanar.' },
      { q: 'Sıvı seviye rölesinin iki elektrodu neyi sağlar?', opts: ['Hızı ölçer', 'Üst elektrotta kontağı değiştirir, alt elektrodun altına inene kadar durumunu korur', 'Basıncı ölçer', 'Sıcaklığı izler'], a: 1, circuit: 'srrnc',
        ex: 'Böylece tek röleyle iki seviye yönetilir ve mühür kontağına gerek kalmaz.' }
    ]
  };

  function findPart(c, sel) {
    const list = c.parts.filter(p => (!sel.t || p.t === sel.t) && (!sel.ref || p.ref === sel.ref) && (!sel.name || p.name === sel.name));
    return list[sel.i || 0];
  }
  function resolveSel(c, sel) {
    const PL = root.PL;
    if (sel.wireBetween) {
      const [a, b] = sel.wireBetween.map(n => findPart(c, { name: n }));
      const ta = PL.terminals(a), tb = PL.terminals(b);
      for (const w of c.wires) {
        const e1 = PL.key(w.x1, w.y1), e2 = PL.key(w.x2, w.y2);
        const A = ta.map(t => PL.key(...t)), Bk = tb.map(t => PL.key(...t));
        if ((A.includes(e1) && Bk.includes(e2)) || (A.includes(e2) && Bk.includes(e1))) return w.id;
      }
    }
    if (sel.wireBelow) {
      const p = findPart(c, { name: sel.wireBelow });
      const [x, y] = PL.terminals(p)[1];
      const w = c.wires.find(w => (w.x1 === x && w.y1 === y && w.y2 > y) || (w.x2 === x && w.y2 === y && w.y1 > y));
      return w && w.id;
    }
    const p = findPart(c, sel);
    return p && p.id;
  }

  function getPreset(id) { const p = P.find(x => x.id === id); return p ? JSON.parse(JSON.stringify(p)) : null; }

  function taskCircuit(task) {
    const c = task.circuitData ? JSON.parse(JSON.stringify(task.circuitData)) : getPreset(task.circuit);
    if (!c) return null;
    c.faults = (task.faults || []).map(f => ({ id: f.id || resolveSel(c, f.sel), kind: f.kind })).filter(f => f.id);
    c.steps = [];
    return c;
  }

  root.PL = Object.assign(root.PL || {}, { PRESETS: P, SECTIONS, TASKS, QUIZ, getPreset, taskCircuit, resolveSel });
})(typeof window !== 'undefined' ? window : globalThis);
