/* PanoLab — Frekans sürücüsü (VFD) laboratuvarı
   7 senaryo: bağlantı şeması (SVG) + sürücü paneli + motor animasyonu + görevler.
   Benzetim modeli: hedef frekans, hızlanma/yavaşlama rampası, 4 kutuplu motor (120·f/4), akım, arızalar. */
(function (root) {
  'use strict';
  const { h, store, toast } = root.UI;

  const IN_A = 4.2;                  // motor anma akımı (A)
  const YT = 430;                    // kumanda terminal sırasının y konumu
  const TX = { 24: 50, 1: 106, 2: 162, 3: 218, COM: 274, V10: 330, AI: 386, GND: 442, RA: 498, RC: 554 };
  const FACT = { P01: 0, P02: 0, P03: 50, P04: 5, P05: 5, P06: 0, P07: 0 };
  const PD = [
    { k: 'P01', n: 'Komut kaynağı', min: 0, max: 1, f: v => (v ? '1 · Terminal' : '0 · Tuş takımı') },
    { k: 'P02', n: 'Frekans kaynağı', min: 0, max: 2, f: v => ['0 · Tuş takımı', '1 · AI1 (pot)', '2 · DI ▲/▼'][v] },
    { k: 'P03', n: 'Maks. frekans (Hz)', min: 20, max: 60, f: v => v.toFixed(0) },
    { k: 'P04', n: 'Hızlanma süresi (s)', min: 0.5, max: 60, f: v => v.toFixed(1) },
    { k: 'P05', n: 'Yavaşlama süresi (s)', min: 0.5, max: 60, f: v => v.toFixed(1) },
    { k: 'P06', n: 'Terminal kumanda tipi', min: 0, max: 2, f: v => ['0 · İki tel', '1 · Üç tel', '2 · İleri/Geri'][v] },
    { k: 'P07', n: 'Yeniden kalkış engeli', min: 0, max: 1, f: v => (v ? '1 · Açık' : '0 · Kapalı') }
  ];
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const live = () => S.power && !S.blown;
  const MACRO_NAME = ['iki tel (0)', 'üç tel (1)', 'ileri/geri (2)'];

  /* ---------------- senaryolar ---------------- */
  const SC = [
    {
      title: 'Tuş takımından çalıştırma', short: 'Tuş takımı', macro: null, devices: [], pot: false, kRef: 25, pre: {},
      how: 'Bu yöntemde sürücü tamamen kendi tuş takımından yönetilir. RUN motoru başlatır, STOP durdurur, YÖN tuşu dönüş yönünü seçer, ▲ ve ▼ tuşları frekans referansını değiştirir. Kumanda terminallerine hiçbir eleman bağlanmaz. Motor aniden değil, ayarlanan hızlanma süresi boyunca yol alır. Devreye alma ve deneme aşamasında en sade yöntemdir.',
      steps: [
        'Otomatı (Q1) kapalı konuma al; şebekenin L1-L2-L3 uçlarını otomatın girişine bağla.',
        'Otomatın çıkışını sürücünün R/L1, S/L2, T/L3 giriş uçlarına bağla.',
        'Motoru sürücünün U, V, W çıkışlarına bağla. Dönüş yönü ters ise çıkıştaki iki fazın yerini değiştir.',
        'Sürücünün ve motorun PE uçlarını topraklama barasına bağla.',
        'Parametreler: P01 = 0 (komut tuş takımı), P02 = 0 (frekans tuş takımı).',
        'Otomatı aç, ▲ ile frekansı ayarla, RUN tuşuna bas.'
      ],
      warn: [
        'Giriş (R, S, T) ile çıkış (U, V, W) uçlarını karıştırma: sürücü enerji verildiği anda yanar.',
        'PE bağlantısı yapılmadan enerji verme; kaçak akım gövdeye geçebilir.',
        'Motor kablosu ekranlı olmalı ve ekran iki ucundan topraklanmalı; aksi halde parazit yayılır.',
        'Sürücü çıkışına kontaktör koyma; zorunluysa sürücü tamamen durmadan açtırma.'
      ],
      hints: ['Önce otomatın açık olduğundan emin ol.', 'Tuş takımında ▲ tuşunu basılı tutarak referansı hızla artır.', 'P01 değeri 0 değilse RUN tuşu işe yaramaz.'],
      tasks: [
        { id: 'a', t: 'Motoru 30 Hz civarında çalıştır, sonra YÖN tuşuyla dönüş yönünü değiştir.',
          f(S, T) { if (!T.r) { if (S.runReq && Math.abs(S.f - 30) <= 1) { T.r = 1; T.d0 = S.dir; } } else if (S.dir !== T.d0 && S.f >= 5 && S.runReq) return true; return false; } },
        { id: 'b', t: 'Frekansı 50 Hz\'e çıkar, motor 50 Hz\'e ulaşınca STOP ile durdur (0 d/d).',
          f(S, T) { if (!T.r) { if (S.runReq && S.f >= 49) T.r = 1; } else if (S.f <= 0.05 && !S.runReq) return true; return false; } }
      ]
    },
    {
      title: 'İki telli çalış/dur', short: 'İki tel', macro: 0, pot: false, kRef: 40, pre: { P01: 1, P06: 0 },
      devices: [{ di: 1, kind: 'sw', tag: 'S1', name: 'ÇALIŞ', long: 'Çalış anahtarı' }],
      how: 'İki telli kumandada tek bir kalıcı anahtar vardır: anahtar kapalıyken sürücü çalışır, açılınca motor durur. Sürücü “çalışıyor” bilgisini kendi içinde tutmaz, her an anahtarın konumuna bakar. Bu yüzden elektrik kesilip geldiğinde anahtar hâlâ kapalıysa motor kendiliğinden kalkabilir ve makinenin yanındaki kişi için tehlike doğar. “Yeniden kalkış engeli” parametresi açılırsa sürücü, anahtar önce açılıp yeniden kapanmadan çalışmaz.',
      steps: [
        'Güç bağlantılarını (Q1, R-S-T, U-V-W, PE) tamamla.',
        'Sürücünün +24V ucundan S1 anahtarının bir ucuna git.',
        'S1 anahtarının diğer ucunu DI1 terminaline bağla.',
        'Parametreler: P01 = 1 (komut terminalden), P06 = 0 (iki telli), frekans referansı tuş takımından (P02 = 0).',
        'S1\'i kapat: motor çalışır. S1\'i aç: motor yavaşlayıp durur.',
        'Güvenlik denemesi: S1 kapalıyken otomatı kapatıp aç. P07 = 0 iken ne olduğunu, P07 = 1 iken farkı gözle.'
      ],
      warn: [
        'İki telli kumanda, enerji gelince kendiliğinden kalkış yapabilir. Bu risk varsa P07 (yeniden kalkış engeli) mutlaka açık olsun.',
        'Acil durdurma butonunu yalnızca sürücü girişine bağlı yazılımsal komuta bırakma; enerjiyi kesen donanımsal bir devre de olsun.',
        'Kumanda kablolarını güç kablolarından ayrı kanaldan geçir; zorunlu kesişmeyi dik aç.',
        'Sürücü arıza verdikten sonra RESET tuşuna basmadan önce S1\'i açık konuma getir.'
      ],
      hints: ['Komut kaynağı terminal olmalı: P01 = 1.', 'S1 anahtarına şemadan tıkla ya da klavyeden Enter ile çevir.', 'Yeniden kalkış engeli için P07 değerini 1 yap; sonra S1 kapalıyken Q1 otomatını kapat-aç.'],
      tasks: [
        { id: 'a', t: 'S1\'i kapatıp motoru en az 25 Hz\'e çıkar, S1\'i açarak durdur.',
          f(S, T) { if (!T.r) { if (S.runReq && S.f >= 25) T.r = 1; } else if (S.f <= 0.05 && !S.runReq && !DIv(1)) return true; return false; } },
        { id: 'b', t: 'P07\'yi aç. S1 kapalıyken elektriği kes, geri ver: motor kendiliğinden kalkmasın.',
          f(S, T, dt) {
            if (S.p.P07 !== 1 || !S.dev[1] || S.wf !== 'ok') { T.armed = false; T.o = false; T.w = 0; return false; }
            if (!S.power) { T.o = !!T.armed; T.w = 0; return false; }
            if (!T.o && live() && S.boot <= 0) T.armed = true;
            if (T.o && live() && S.boot <= 0 && S.needReopen && !S.runReq && S.f <= 0.05) {
              T.w += dt;
              return T.w >= 2.5;
            }
            T.w = 0;
            return false;
          } }
      ]
    },
    {
      title: 'Çalış/dur ve dönüş yönü', short: 'Çalış + yön', macro: 0, pot: false, kRef: 20, pre: { P01: 1, P06: 0 },
      devices: [{ di: 1, kind: 'sw', tag: 'S1', name: 'ÇALIŞ', long: 'Çalış anahtarı' }, { di: 2, kind: 'sw', tag: 'S2', name: 'YÖN', long: 'Yön anahtarı (açık: ileri, kapalı: geri)' }],
      how: 'DI1\'e bağlı S1 anahtarı motoru çalıştırır ya da durdurur. DI2\'ye bağlı S2 anahtarı dönüş yönünü seçer: açıkken ileri, kapalıyken geri. Motor çalışırken yön anahtarı çevrilirse sürücü motoru önce yavaşlatıp durdurur, sonra ters yönde hızlandırır; yani motor aniden ters çevrilmez. Hız referansı bu senaryoda tuş takımındaki ▲ ▼ ile verilir.',
      steps: [
        'Güç bağlantılarını (Q1, R-S-T, U-V-W, PE) tamamla.',
        '+24V ucundan S1 ve S2 anahtarlarının birer ucuna git (ortak besleme).',
        'S1\'in diğer ucunu DI1\'e, S2\'nin diğer ucunu DI2\'ye bağla.',
        'Parametreler: P01 = 1, P06 = 0. DI2 yön girişi olarak çalışır.',
        'Önce S2 ile yönü seç, sonra S1\'i kapatıp motoru çalıştır.',
        'Çalışırken S2\'yi çevir ve rampayı izle.'
      ],
      warn: [
        'Yön değiştirirken motorun bağlı olduğu mekanik yük (konveyör, pompa, vida) ters dönüşe uygun olmalı.',
        'Pompa ve fan gibi yüklerde ters dönüş verim ve güvenlik sorunu yaratır; yön kilidi düşün.',
        'Çok kısa yavaşlama süresi DC ara devrede aşırı gerilim arızasına yol açar.',
        'Kumanda kablosunda ekran varsa yalnızca sürücü tarafında topraklanır.'
      ],
      hints: ['Referansı önce ▲ tuşuyla 30 Hz\'e getir (ekranda REF değerine bak).', 'Yön anahtarı S2 şemada DI2\'ye bağlı.', 'Yön değişiminde önce 0 Hz\'e inmesini bekle; hızlandırma süresi tekrar işler.'],
      tasks: [
        { id: 'a', t: 'Referansı 30 Hz yap, S1 ile çalıştır; 30 Hz\'e ulaşınca S2 ile yönü çevir.',
          f(S, T) { if (!T.r) { if (S.runReq && Math.abs(S.f - 30) <= 1) { T.r = 1; T.d0 = S.dir; } } else if (S.dir !== T.d0 && S.f >= 5 && S.runReq) return true; return false; } },
        { id: 'b', t: 'Motoru geri yönde en az 20 Hz\'e çıkar, sonra S1\'i açarak durdur.',
          f(S, T) { if (!T.r) { if (S.runReq && S.dir === -1 && S.f >= 20) T.r = 1; } else if (S.f <= 0.05 && !S.runReq) return true; return false; } }
      ]
    },
    {
      title: 'Üç telli start/stop', short: 'Üç tel', macro: 1, pot: false, kRef: 35, pre: { P01: 1, P06: 1 },
      devices: [{ di: 1, kind: 'no', tag: 'S1', name: 'START', long: 'Start butonu (NO)' }, { di: 2, kind: 'nc', tag: 'S2', name: 'STOP', long: 'Stop butonu (NC)' }],
      how: 'Üç telli kumandada Start anlık bir NO butondur, Stop ise NC butondur. Start\'a kısa basmak yeterlidir; mühürleme (kendini tutma) kontaktörlü devredeki gibi dışarıda değil, sürücünün içinde yapılır. Stop NC olduğu için kablo kopsa ya da buton basılsa motor durur; bu hata durumunda güvenli yöndür. Elektrik gidip gelince sürücü çalışma bilgisini tutmadığından kendiliğinden kalkmaz, yeniden Start\'a basmak gerekir; iki telliden en önemli fark budur.',
      steps: [
        'Güç bağlantılarını (Q1, R-S-T, U-V-W, PE) tamamla.',
        '+24V ucunu hem Start (S1) hem Stop (S2) butonunun birer ucuna bağla.',
        'Start butonunun diğer ucunu DI1\'e, Stop butonunun diğer ucunu DI2\'ye bağla.',
        'Parametreler: P01 = 1, P06 = 1 (üç telli). DI1 = start, DI2 = stop, DI3 = yön.',
        'Start\'a bas ve bırak: motor çalışmaya devam eder.',
        'Stop\'a bas: motor yavaşlayarak durur.'
      ],
      warn: [
        'Stop butonu mutlaka NC bağlanmalı; NO bağlanırsa kablo koptuğunda motor durdurulamaz.',
        'Start ile Stop aynı anda basılırsa Stop baskındır; motor çalışmaz.',
        'Acil durdurma için sürücünün Stop girişi tek başına yeterli sayılmaz; güç hattını kesen bağımsız bir acil stop kullan.',
        'P06 üç telli seçilmemişse sürücü Start butonunu iki telli gibi okur; buton bırakılınca motor durur.'
      ],
      hints: ['Start\'a basıp bırak; parmağını çekince de dönmesi gerekir.', 'Elektrik kesilip gelince motorun çalışma durumunu sürücü hatırlamaz.', 'Şemadan butonlara fare ile basılı tutabilir ya da klavyede Boşluk tuşunu kullanabilirsin.'],
      tasks: [
        { id: 'a', t: 'Start\'a bas ve bırak; motor en az 10 Hz ile dönmeye devam etsin. Sonra Stop ile durdur.',
          f(S, T) { if (!T.r) { if (S.runReq && S.f >= 10 && !S.dev[1]) T.r = 1; } else if (S.f <= 0.05 && !S.runReq) return true; return false; } },
        { id: 'b', t: 'Motor çalışırken Q1\'i kapatıp tekrar aç: motor kendiliğinden kalkmasın.',
          f(S, T, dt) {
            if (!T.r) { if (S.runReq && S.f >= 10) T.r = 1; } else if (!T.o) { if (!live()) T.o = 1; } else if (live() && S.boot <= 0) { T.w = (T.w || 0) + dt; if (T.w > 2.5 && !S.runReq) return true; }
            return false;
          } }
      ]
    },
    {
      title: 'Potansiyometre ile hız ayarı', short: 'Pot (AI1)', macro: 0, pot: true, kRef: 20, pre: { P01: 1, P02: 1, P06: 0 },
      devices: [{ di: 1, kind: 'sw', tag: 'S1', name: 'ÇALIŞ', long: 'Çalış anahtarı' }],
      how: 'Potansiyometre bir gerilim bölücüdür. Bir ucu sürücünün +10 V ucuna, diğer ucu GND\'ye, orta ucu (sürgü) AI1 girişine bağlanır. Sürgü döndükçe AI1 girişine 0-10 V arası bir gerilim gelir; sürücü bu gerilimi 0 Hz ile maksimum frekans (burada 50 Hz) arasında hız referansı olarak okur. Çalış/dur komutu DI1\'deki S1 anahtarıyla verilir. Dış uçlar yer değiştirirse pot ters çalışır: sağa çevirdikçe hız düşer.',
      steps: [
        'Güç bağlantılarını (Q1, R-S-T, U-V-W, PE) tamamla.',
        'Çalış anahtarı S1: +24V ile DI1 arasına bağla.',
        'Potansiyometrenin bir dış ucunu +10V terminaline bağla.',
        'Diğer dış ucunu GND terminaline bağla.',
        'Orta ucu (sürgü) AI1 terminaline bağla.',
        'Parametreler: P01 = 1, P02 = 1 (frekans AI1\'den). S1\'i kapat, potu çevirerek hızı ayarla.'
      ],
      warn: [
        'Orta uç yerine bir dış ucu AI1\'e bağlamak hızı ya tam ya sıfır yapar; sürgü her zaman AI1\'dedir.',
        'Pot uçları ters bağlanırsa yön tersine okunur; sürücüyü sıfır hızda başlatmayı planlıyorsan bu sürpriz yaratır.',
        'Analog sinyal kablosunu ekranlı çek, ekranı sürücü GND tarafında topraklayıp güç kablosundan uzak tut.',
        '+10V ucunu GND ile kısa devre yapma; çıkış akımı sınırlıdır, sürücü kartı zarar görür.'
      ],
      hints: ['P02 = 1 olmalı; yoksa pot yok sayılır.', 'S1 kapalı değilse sürücü komut almaz.', 'Alttaki kaydırıcıyı kullanarak potu daha ince ayarlayabilirsin.'],
      tasks: [
        { id: 'a', t: 'S1\'i kapat, potu çevirerek motoru 25 Hz (±2) civarında 2 saniye sabit tut.',
          f(S, T, dt) { if (S.runReq && Math.abs(S.f - 25) <= 2 && !S.fault) { T.w = (T.w || 0) + dt; if (T.w >= 2) return true; } else T.w = 0; return false; } },
        { id: 'b', t: 'Motoru 50 Hz\'e çıkar, sonra potu sıfıra alarak S1 kapalıyken 0 Hz\'e indir.',
          f(S, T) { if (!T.r) { if (S.runReq && S.f >= 48) T.r = 1; } else if (S.f <= 0.5 && DIv(1) && S.ai <= 0.03) return true; return false; } }
      ]
    },
    {
      title: 'Elektronik potansiyometre', short: 'Motorlu pot', macro: 0, pot: false, kRef: 20, pre: { P01: 1, P02: 2, P06: 0 },
      devices: [{ di: 1, kind: 'sw', tag: 'S1', name: 'ÇALIŞ', long: 'Çalış anahtarı' }, { di: 2, kind: 'no', tag: 'S2', name: '▲', long: 'Artır butonu' }, { di: 3, kind: 'no', tag: 'S3', name: '▼', long: 'Azalt butonu' }],
      how: 'Elektronik (motorlu) potansiyometre fonksiyonunda hız referansı iki butonla değiştirilir. DI2\'ye bağlı ▲ butonu basılı kaldıkça frekans referansını artırır, DI3\'teki ▼ butonu azaltır. Butonlar bırakılınca değer sürücüde saklı kalır. İki butona birlikte basmak referansı sıfırlar. Mekanik pota göre aşınma ve gürültü yoktur; kumanda panosuna uzaktan hız ayarı için uygundur. Çalış/dur komutu DI1\'deki S1 anahtarıyla verilir.',
      steps: [
        'Güç bağlantılarını (Q1, R-S-T, U-V-W, PE) tamamla.',
        'S1 çalış anahtarı: +24V ile DI1 arasına.',
        'S2 (▲) butonu: +24V ile DI2 arasına (NO).',
        'S3 (▼) butonu: +24V ile DI3 arasına (NO).',
        'Parametreler: P01 = 1, P02 = 2 (frekans DI ▲/▼), P06 = 0.',
        'S1\'i kapat; ▲ butonuna basılı tut, frekansı yükselt, bırak, değerin sabit kaldığını gör.'
      ],
      warn: [
        'Butonlar bırakılınca değer korunur; makineyi durdurup yeniden çalıştırınca eski hızla kalkar. Bunu operatöre bildir.',
        'Çalışırken ▲ butonuna uzun basmak hızı beklenenden fazla artırabilir; maksimum frekansı (P03) sınırla.',
        'Basılı kalan buton (sıkışma) hız referansını sürekli değiştirir; butonlar kaliteli ve korunaklı olmalı.',
        'P06 üç telli ya da ileri/geri seçilirse DI2 ve DI3 başka işlev yüklenir; ▲ ▼ çalışmaz.'
      ],
      hints: ['Referans (REF) bu senaryoda ekrandan ▲ ▼ ile değil, şemadaki butonlarla değişir.', '▲ ile ▼ birlikte basılırsa referans sıfırlanır.', 'Butonu bırakınca referans sabit kalmalı; ekranda REF değerine bak.'],
      tasks: [
        { id: 'a', t: 'S1\'i kapat, ▲ ile referansı 33-37 Hz arasına getir, butonu bırak ve 2 saniye bekle.',
          f(S, T, dt) { if (S.p.P02 === 2 && S.runReq && S.mRef >= 33 && S.mRef <= 37 && !DIv(2) && !DIv(3)) { T.w = (T.w || 0) + dt; if (T.w >= 2) return true; } else T.w = 0; return false; } },
        { id: 'b', t: '▼ ile referansı 10 Hz\'in altına indir, sonra ▲ ve ▼\'ye birlikte basarak sıfırla.',
          f(S, T) { if (!T.r) { if (S.mRef > 0.5 && S.mRef < 10) { T.r = 1; T.rc = S.resetCount; } } else if (S.resetCount > T.rc && S.mRef === 0) return true; return false; } }
      ]
    },
    {
      title: 'İleri-geri çalıştırma', short: 'İleri/Geri', macro: 2, pot: false, kRef: 30, pre: { P01: 1, P06: 2 },
      devices: [{ di: 1, kind: 'no', tag: 'S1', name: 'İLERİ', long: 'İleri butonu (NO)' }, { di: 2, kind: 'no', tag: 'S2', name: 'GERİ', long: 'Geri butonu (NO)' }, { di: 3, kind: 'nc', tag: 'S3', name: 'STOP', long: 'Stop butonu (NC)' }],
      how: 'İleri ve Geri butonları anlık NO butonlardır; Stop NC bir butondur ve mühürleme sürücü içinde yapılır. İleri çalışırken Geri\'ye basılırsa sürücü motoru önce ayarlı sürede yavaşlatıp 0 Hz\'e indirir, sonra ters yönde hızlandırır. Kontaktörlü ileri-geri devresinde iki kontaktör motorun fazlarını değiştirir ve elektriksel/mekanik kilitleme gerekir; sürücüyle güç devresinde faz değiştiren kontaktör gerekmez, yön sürücünün içinde elektronik olarak değişir. Bu yüzden iki kontaktörün birlikte çekip faz-faz kısa devre yapma riski de yoktur.',
      steps: [
        'Güç bağlantılarını (Q1, R-S-T, U-V-W, PE) tamamla; U-V-W\'ye kontaktör koyma.',
        '+24V ucunu S1 (İleri), S2 (Geri) ve S3 (Stop) butonlarının birer ucuna bağla.',
        'S1\'in diğer ucunu DI1\'e, S2\'nin diğer ucunu DI2\'ye, S3\'ün diğer ucunu DI3\'e bağla.',
        'Stop butonunu NC olarak bağla.',
        'Parametreler: P01 = 1, P06 = 2 (ileri/geri üç telli). Hız referansı tuş takımından.',
        'İleri\'ye bas, çalışırken Geri\'ye bas ve rampayı izle; Stop ile durdur.'
      ],
      warn: [
        'Sürücünün çıkışına ileri-geri kontaktörü koyma; yön değişimi sürücü içinde yapılır.',
        'Yön değişiminde kısa yavaşlama süresi aşırı gerilim arızası verir; P05\'i yükselt.',
        'Yük ters dönüşe uygun olmalı; vinç ve asansörde yön değişimi ayrıca mekanik frenle desteklenir.',
        'Stop NC bağlıdır; kablo koparsa motor durur. Bunu bozacak bir şönt köprü bırakma.'
      ],
      hints: ['Referans tuş takımından gelir; REF değerini önce ayarla.', 'Geri\'ye basınca motor önce durana kadar yavaşlar, sonra ters döner.', 'Stop butonu NC: basılı tutarken sürücü çalışmaz.'],
      tasks: [
        { id: 'a', t: 'İleri yönde en az 15 Hz\'e çık, sonra Geri butonuna bas ve ters yönde dönmeye başlamasını izle.',
          f(S, T) { if (!T.r) { if (S.runReq && S.dir === 1 && S.f >= 15) T.r = 1; } else if (S.runReq && S.dir === -1 && S.f >= 10) return true; return false; } },
        { id: 'b', t: 'Geri yönde çalışırken Stop butonuyla motoru durdur.',
          f(S, T) { if (!T.r) { if (S.runReq && S.dir === -1 && S.f >= 10) T.r = 1; } else if (S.f <= 0.05 && !S.runReq) return true; return false; } }
      ]
    }
  ];

  /* ---------------- durum ---------------- */
  let host = null, S = null, Rf = {}, raf = 0, last = 0, bestStars = {}, visHook = false;

  function fresh(i, powered = true) {
    const sc = SC[i];
    S = {
      sc: i, p: Object.assign({}, FACT, sc.pre), power: powered, boot: 0, prevPw: powered, blown: false, wf: 'ok',
      dev: { 1: false, 2: false, 3: false }, pot: 0.4, kRef: sc.kRef, mRef: 0, ai: 0, kRun: false, kDir: 1, tLatch: false, tDir: 1,
      needReopen: false, f: 0, dir: 1, fault: null, I: 0, rpm: 0, ang: 0, ocT: 0, ouT: 0, runReq: false, reversing: false, target: 0,
      hints: 0, errs: 0, done: {}, tp: {}, pd1: false, pd2: false, pd3: false, udBoth: false, resetCount: 0, autoAt: -99, fl: null, t: 0
    };
    return S;
  }

  function sumStars() { let n = 0; Object.keys(bestStars).forEach(k => (n += bestStars[k] || 0)); return n; }
  function flash(m) { S.fl = { m, t: S.t + 6 }; }

  /* DI okuması: eleman türüne göre (sw kalıcı, no basınca kapanır, nc basınca açılır) */
  function devOf(n) { return SC[S.sc].devices.find(d => d.di === n); }
  function DIv(n) {
    const d = devOf(n);
    if (!d || S.wf === 'no24' || !live()) return false;
    return d.kind === 'nc' ? !S.dev[n] : !!S.dev[n];
  }
  function devClosed(d) { return d.kind === 'nc' ? !S.dev[d.di] : !!S.dev[d.di]; }

  function refHz() {
    const p = S.p, mx = p.P03, sc = SC[S.sc];
    if (p.P02 === 0) return Math.min(S.kRef, mx);
    if (p.P02 === 1) return sc.pot ? S.ai * mx : 0;
    return Math.min(S.mRef, mx);
  }

  function trip(code, txt) {
    S.fault = { code, txt }; S.errs++; S.kRun = false; S.tLatch = false; S.runReq = false;
    toast('Sürücü arıza verdi: ' + code + ' ' + txt, 'bad');
  }

  /* ---------------- benzetim adımı ---------------- */
  function step(dt) {
    const p = S.p, mx = p.P03;
    S.t += dt;
    S.ai = SC[S.sc].pot ? clamp(S.wf === 'potrev' ? 1 - S.pot : S.pot, 0, 1) : 0;
    if (S.power && S.wf === 'swap' && !S.blown) {
      S.blown = true; S.errs++; S.fault = null;
      toast('Şebeke U-V-W çıkışına verildi: sürücü yandı.', 'bad');
    }
    const pw = live();
    const d1 = DIv(1), d2 = DIv(2), d3 = DIv(3);
    let runReq = false, dirReq = S.dir, target = 0, acc = false, dec = false;
    S.reversing = false;
    const coast = k => { S.f = Math.max(0, S.f - mx / k * dt); S.I = 0; };

    if (!pw) {
      S.prevPw = false; S.boot = 0; S.kRun = false; S.tLatch = false; S.needReopen = false; S.fault = null; S.ocT = 0; S.ouT = 0; S.runReq = false; S.autoAt = -99;
      coast(10);
    } else {
      if (!S.prevPw) { S.prevPw = true; S.boot = 1.2; }
      if (S.boot > 0) {
        S.boot -= dt; S.runReq = false; coast(10);
        if (S.boot <= 0) {
          S.kRun = false; S.tLatch = false; S.tDir = 1;
          if (p.P01 === 1 && p.P06 === 0 && d1) { if (p.P07 === 1) S.needReopen = true; else S.autoAt = S.t; }
        }
      } else if (S.fault) { S.runReq = false; coast(8); }
      else {
        if (p.P01 === 0) { S.tLatch = false; runReq = S.kRun; dirReq = S.kDir; }
        else {
          S.kRun = false;
          if (p.P06 === 0) { let w = d1; if (S.needReopen) { if (!d1) S.needReopen = false; w = false; } runReq = w; dirReq = (d2 && p.P02 !== 2) ? -1 : 1; }
          else if (p.P06 === 1) { if (!d2) S.tLatch = false; else if (d1 && !S.pd1) S.tLatch = true; runReq = S.tLatch && d2; dirReq = d3 ? -1 : 1; }
          else {
            if (!d3) S.tLatch = false;
            else if (d1 && !S.pd1) { S.tLatch = true; S.tDir = 1; }
            else if (d2 && !S.pd2) { S.tLatch = true; S.tDir = -1; }
            runReq = S.tLatch && d3; dirReq = S.tDir;
          }
        }
        /* motorlu pot: DI2 = artır, DI3 = azalt, ikisi birlikte = sıfırla */
        if (p.P02 === 2 && p.P06 === 0) {
          if (d2 && d3) { if (!S.udBoth) { S.mRef = 0; S.resetCount++; S.udBoth = true; } }
          else { S.udBoth = false; if (d2) S.mRef += 8 * dt; if (d3) S.mRef -= 8 * dt; S.mRef = clamp(S.mRef, 0, mx); }
        }
        S.runReq = runReq;
        const rU = mx / p.P04, rD = mx / p.P05;
        if (runReq) {
          target = Math.min(refHz(), mx);
          if (dirReq !== S.dir) { if (S.f > 0.05) { target = 0; S.reversing = true; } else S.dir = dirReq; }
        } else if (S.f <= 0.05) S.dir = dirReq;
        acc = S.f < target - 0.01; dec = S.f > target + 0.01;
        const base = IN_A * (0.28 + 0.62 * (S.f / 50));
        let I = (S.f > 0.02 || runReq) ? base : 0;
        if (runReq && S.f <= 0.02 && !acc) I = IN_A * 0.3;
        if (acc) I += IN_A * 0.8 * (rU / 10);
        if (dec) I = base * 0.6;
        S.I += (I - S.I) * Math.min(1, dt * 8);
        if (I > IN_A * 2.2) { S.ocT += dt; if (S.ocT > 0.15) { S.I = I; trip('F01', 'Aşırı akım'); } } else S.ocT = 0;
        if (dec && rD > 33) { S.ouT += dt; if (S.ouT > 0.3) trip('F02', 'DC bara aşırı gerilim'); } else S.ouT = 0;
        if (!S.fault) {
          if (acc) S.f = Math.min(target, S.f + rU * dt);
          else if (dec) S.f = Math.max(target, S.f - rD * dt);
        }
        S.target = target;
      }
    }
    S.rpm = 120 * S.f / 4 * S.dir;
    S.ang += S.rpm / 60 * 360 * 0.04 * dt;
    S.pd1 = d1; S.pd2 = d2; S.pd3 = d3;

    /* görevler */
    const sc = SC[S.sc];
    sc.tasks.forEach(tk => {
      if (S.done[tk.id]) return;
      const T = S.tp[tk.id] || (S.tp[tk.id] = {});
      if (tk.f(S, T, dt)) complete(tk.id);
    });
  }

  function complete(id) {
    const stars = Math.max(1, 3 - Math.min(2, S.hints + S.errs));
    S.done[id] = stars;
    const key = (S.sc + 1) + id;
    if ((bestStars[key] || 0) < stars) { bestStars[key] = stars; store.set('vfdStars', bestStars); }
    toast('Görev tamamlandı: ' + '★'.repeat(stars) + '☆'.repeat(3 - stars), 'ok');
    syncTasks(); syncProgress();
  }

  /* ---------------- tuş takımı ve kumanda ---------------- */
  function ready() { return live() && S.boot <= 0; }
  function keyRun() {
    if (!ready()) return; if (S.fault) { flash('Önce arızayı RESET ile sıfırla.'); return; }
    if (S.p.P01 !== 0) { flash('P01 = 1 iken RUN tuşu çalışmaz: komut terminalden gelir.'); return; }
    S.kRun = true; root.Sound?.play('button');
  }
  function keyStop() {
    if (!ready()) return;
    root.Sound?.play('button');
    if (S.fault) {
      S.fault = null; S.ocT = 0; S.ouT = 0; S.kRun = false; S.tLatch = false;
      if (S.p.P01 === 1 && S.p.P06 === 0 && DIv(1)) { if (S.p.P07 === 1) { S.needReopen = true; flash('Yeniden kalkış engeli açık: çalışmak için anahtarı önce aç.'); } else flash('Anahtar kapalı: RESET sonrası motor yeniden kalkar. P07\'yi açmayı düşün.'); }
      return;
    }
    S.kRun = false; S.tLatch = false;
    if (S.p.P01 === 1 && S.p.P06 === 0 && DIv(1)) S.needReopen = true;
  }
  function keyDir() {
    if (!ready()) return;
    if (S.p.P01 !== 0) { flash('P01 = 1 iken YÖN tuşu çalışmaz: yön terminalden gelir.'); return; }
    S.kDir = -S.kDir;
  }
  function keyStep(sg) {
    if (!ready()) return;
    if (S.p.P02 !== 0) { flash('P02 = 0 değil: ▲ ▼ tuşları frekansı değiştirmez.'); return; }
    S.kRef = clamp(Math.round((S.kRef + sg) * 10) / 10, 0, S.p.P03);
  }
  function toggleQ() {
    S.power = !S.power; root.Sound?.play('breaker');
    if (S.power) S.prevPw = false;
    syncParams();
  }
  function toggleSw(di) { S.dev[di] = !S.dev[di]; root.Sound?.play('button'); }
  function setParam(k, dir) {
    const d = PD.find(x => x.k === k); let v = S.p[k];
    if (k === 'P04' || k === 'P05') v = Math.round((v + dir * (v >= 10 || (dir < 0 && v > 10) ? 1 : 0.5)) * 2) / 2;
    else v += dir;
    S.p[k] = clamp(v, d.min, d.max);
    if (S.kRef > S.p.P03) S.kRef = S.p.P03;
    syncParams();
  }

  /* hem fare/dokunma hem klavye (Enter/Boşluk) için tek eylem bağlayıcı; rep: basılı tutunca tekrar */
  function act(el, fn, rep) {
    let ptr = false, kh = false, t1 = 0, t2 = 0;
    const stop = () => { clearTimeout(t1); clearInterval(t2); setTimeout(() => (ptr = false), 80); };
    el.addEventListener('pointerdown', e => {
      if (e.button > 0) return; ptr = true; fn();
      if (rep) { t1 = setTimeout(() => { t2 = setInterval(fn, 110); }, 380); }
    });
    ['pointerup', 'pointerleave', 'pointercancel'].forEach(t => el.addEventListener(t, stop));
    el.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (!e.repeat || rep) fn(); kh = true; } });
    el.addEventListener('click', () => { if (ptr || kh) { ptr = false; kh = false; return; } fn(); });
  }
  function bindPush(el, di) {
    let down = false, t0 = 0, state;
    const press = () => { if (down) return; down = true; t0 = performance.now(); state = S; state.dev[di] = true; root.Sound?.play('button'); };
    const rel = () => { if (!down) return; down = false; const released = state; setTimeout(() => { if (!down) released.dev[di] = false; }, Math.max(0, 140 - (performance.now() - t0))); };
    el.addEventListener('pointerdown', e => { if (e.button > 0) return; e.preventDefault(); press(); try { el.setPointerCapture(e.pointerId); } catch (x) { /* yok say */ } });
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(t => el.addEventListener(t, rel));
    el.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); press(); } });
    el.addEventListener('keyup', e => { if (e.key === 'Enter' || e.key === ' ') rel(); });
    el.addEventListener('blur', rel);
  }

  /* ---------------- şema ---------------- */
  const T = (x, y, s, c, a) => `<text class="${c || 'vfd-t'}" x="${x}" y="${y}"${a ? ` text-anchor="${a}"` : ''}>${s}</text>`;

  function devSvg(d) {
    const xDI = TX[d.di], xd = xDI + 26;
    let g = `<g class="vfd-dev" data-di="${d.di}" data-act="${d.kind === 'sw' ? 'sw' : 'btn'}" role="button" tabindex="0" aria-label="${d.tag} ${d.long}">`;
    g += `<rect class="vfd-hit" x="${xd - 26}" y="484" width="72" height="66" rx="6"/>`;
    if (d.kind === 'sw') {
      g += `<circle class="vfd-dot" cx="${xd}" cy="495" r="3.5"/><circle class="vfd-dot" cx="${xd}" cy="530" r="3.5"/>`;
      g += `<line class="vfd-bl cl" x1="${xd}" y1="530" x2="${xd}" y2="498"/><line class="vfd-bl op" x1="${xd}" y1="530" x2="${xd - 17}" y2="503"/>`;
    } else {
      g += `<path class="vfd-s" d="M${xd} 495V508M${xd} 520V530"/><line class="vfd-bl br" x1="${xd}" y1="508" x2="${xd}" y2="520"/>`;
      g += `<g class="vfd-cap"><line class="vfd-s dash" x1="${xd + 3}" y1="514" x2="${xd + 22}" y2="514"/><rect class="vfd-capr" x="${xd + 22}" y="503" width="9" height="22" rx="2"/></g>`;
      if (d.kind === 'nc') g += `<line class="vfd-s thin" x1="${xd - 9}" y1="522" x2="${xd + 9}" y2="506"/>`;
    }
    g += '</g>';
    g += T(xd, 583, d.tag + ' ' + (d.kind === 'sw' ? 'ANH' : d.kind.toUpperCase()), 'vfd-t', 'middle') + T(xd, 600, d.name, 'vfd-m', 'middle');
    return g;
  }

  function svgFor(sc) {
    const o = [];
    const sheet = root.PL.Norm.diagramSheet(640, 612, 'vfd', sc.title, 'Sürücü bağlantısı');
    o.push(`<svg class="vfd-svg" viewBox="${sheet.viewBox}" xmlns="http://www.w3.org/2000/svg" role="group" aria-label="Frekans sürücüsü bağlantı şeması">${sheet.bg}`);
    /* besleme + otomat */
    o.push(T(200, 26, '3~ 400 V 50 Hz şebeke', 'vfd-m'));
    [0, 1, 2].forEach(i => {
      const x = 70 + 40 * i;
      o.push(T(x, 22, 'L' + (i + 1), 'vfd-t vfd-b', 'middle'));
      o.push(`<circle class="vfd-term" cx="${x}" cy="32" r="4"/>`);
      o.push(`<path class="vfd-w src on" d="M${x} 32V92"/><path class="vfd-w" data-w="in" d="M${x} 128V200"/>`);
    });
    o.push('<g class="vfd-q" data-act="q" role="button" tabindex="0" aria-label="Q1 otomat sigorta, 3 kutuplu. Aç veya kapat.">');
    o.push('<rect class="vfd-box" x="50" y="80" width="124" height="60" rx="6"/>');
    [70, 110, 150].forEach((x, i) => {
      o.push(`<circle class="vfd-dot" cx="${x}" cy="92" r="3.5"/><circle class="vfd-dot" cx="${x}" cy="128" r="3.5"/>`);
      o.push(`<line class="vfd-bl cl" x1="${x}" y1="128" x2="${x}" y2="95"/><line class="vfd-bl op" x1="${x}" y1="128" x2="${x + 15}" y2="100"/>`);
      o.push(T(x + 6, 90, String(2 * i + 1), 'vfd-m') + T(x + 6, 137, String(2 * i + 2), 'vfd-m'));
    });
    o.push('<rect class="vfd-hit" x="40" y="72" width="180" height="76"/><rect class="vfd-lever" x="182" y="88" width="24" height="44" rx="4"/><rect class="vfd-knob" x="186" y="92" width="16" height="18" rx="3"/>');
    o.push(T(214, 106, 'Q1', 'vfd-t vfd-b') + T(214, 124, '3P', 'vfd-m') + '</g>');
    /* sürücü kutusu */
    o.push('<rect class="vfd-drive" x="20" y="200" width="600" height="230" rx="10"/>');
    [['R/L1', 70], ['S/L2', 110], ['T/L3', 150]].forEach(a => o.push(T(a[1], 222, a[0], 'vfd-t', 'middle') + `<circle class="vfd-term" cx="${a[1]}" cy="200" r="5"/>`));
    o.push(T(250, 222, 'PE', 'vfd-t', 'middle') + '<circle class="vfd-term pe" cx="250" cy="200" r="5"/>');
    [['U', 380], ['V', 420], ['W', 460]].forEach(a => o.push(T(a[1], 222, a[0], 'vfd-t', 'middle') + `<circle class="vfd-term" cx="${a[1]}" cy="200" r="5"/>`));
    o.push('<rect class="vfd-blk" data-k="b1" x="55" y="236" width="120" height="48" rx="6"/>' + T(115, 265, 'DOĞRULTUCU', 'vfd-m', 'middle'));
    o.push('<path class="vfd-s" d="M175 260H195"/><rect class="vfd-blk" data-k="b2" x="195" y="236" width="130" height="48" rx="6"/>' + T(260, 265, 'DC ARA DEVRE', 'vfd-m', 'middle'));
    o.push('<path class="vfd-s" d="M325 260H345"/><rect class="vfd-blk" data-k="b3" x="345" y="236" width="125" height="48" rx="6"/>' + T(407, 265, 'EVİRİCİ', 'vfd-m', 'middle'));
    o.push('<rect class="vfd-lcd" x="484" y="226" width="126" height="72" rx="5"/>');
    o.push(T(547, 252, '', 'vfd-lt big', 'middle').replace('<text', '<text data-k="mhz"') + T(547, 270, '', 'vfd-lt', 'middle').replace('<text', '<text data-k="mrpm2"') + T(547, 288, '', 'vfd-lt', 'middle').replace('<text', '<text data-k="mamp"'));
    o.push(T(34, 316, 'SÜRÜCÜ (jenerik VFD)', 'vfd-t vfd-b') + T(34, 338, '', 'vfd-m').replace('<text', '<text data-k="tcmd"') + T(34, 358, '', 'vfd-m').replace('<text', '<text data-k="tfrq"') + T(34, 378, '', 'vfd-t').replace('<text', '<text data-k="tst"'));
    o.push(T(34, 402, 'KUMANDA TERMİNALLERİ', 'vfd-m'));
    o.push(T(552, 372, 'RÖLE', 'vfd-m', 'middle') + '<g data-k="relay"><circle class="vfd-dot" cx="504" cy="392" r="3.5"/><circle class="vfd-dot" cx="548" cy="392" r="3.5"/><line class="vfd-bl cl" x1="504" y1="392" x2="548" y2="392"/><line class="vfd-bl op" x1="504" y1="392" x2="545" y2="379"/></g>');
    [['+24V', TX[24]], ['DI1', TX[1]], ['DI2', TX[2]], ['DI3', TX[3]], ['COM', TX.COM], ['+10V', TX.V10], ['AI1', TX.AI], ['GND', TX.GND], ['RA', TX.RA], ['RC', TX.RC]].forEach(a => o.push(T(a[1], 418, a[0], 'vfd-t', 'middle') + `<circle class="vfd-term" cx="${a[1]}" cy="${YT}" r="5"/>`));
    /* çıkış kabloları + motor + PE */
    o.push('<path class="vfd-w fl" data-w="out" d="M380 200V100H518"/><path class="vfd-w fl" data-w="out" d="M420 200V120H518"/><path class="vfd-w fl" data-w="out" d="M460 200V136H518"/>');
    o.push('<circle class="vfd-box" cx="572" cy="120" r="46"/>' + T(572, 116, 'M1', 'vfd-t vfd-b', 'middle') + T(572, 134, '3~', 'vfd-t', 'middle'));
    o.push('<g data-k="mspin"><circle class="vfd-dot" cx="572" cy="82" r="4"/></g>');
    [100, 120, 136].forEach(y => o.push(`<circle class="vfd-term" cx="518" cy="${y}" r="4"/><path class="vfd-s" d="M518 ${y}H529"/>`));
    o.push(T(486, 96, 'U', 'vfd-m') + T(486, 116, 'V', 'vfd-m') + T(486, 132, 'W', 'vfd-m'));
    o.push(T(572, 186, '', 'vfd-t', 'middle').replace('<text', '<text data-k="mrpm"'));
    o.push('<path class="vfd-w vfd-pe" data-k="pe" d="M250 200V60H572V74"/><circle class="vfd-term pe" cx="572" cy="74" r="4"/>' + T(300, 52, 'PE koruma iletkeni', 'vfd-m'));
    o.push('<g data-k="pex" class="vfd-xmark"><line x1="262" y1="102" x2="286" y2="126"/><line x1="286" y1="102" x2="262" y2="126"/></g>');
    o.push('<g data-k="bx" class="vfd-xmark"><line x1="40" y1="215" x2="600" y2="420"/><line x1="600" y1="215" x2="40" y2="420"/></g>');
    /* harici elemanlar */
    if (sc.devices.length) {
      const maxX = Math.max.apply(null, sc.devices.map(d => TX[d.di] + 26));
      o.push(`<path class="vfd-w" data-w="ctl" d="M50 ${YT}V464H${maxX}"/><g data-k="x24" class="vfd-xmark"><line x1="40" y1="438" x2="60" y2="458"/><line x1="60" y1="438" x2="40" y2="458"/></g>`);
      sc.devices.forEach(d => {
        const xd = TX[d.di] + 26;
        o.push(`<path class="vfd-w" data-w="ctl" d="M${xd} 464V495"/><circle class="vfd-dot" cx="${xd}" cy="464" r="3.5"/>`);
        o.push(`<path class="vfd-w" data-w="di${d.di}" d="M${TX[d.di]} ${YT}V560H${xd}V530"/>`);
        o.push(devSvg(d));
      });
    }
    if (sc.pot) {
      o.push('<path class="vfd-w" data-w="ctl" data-k="p10" d=""/><path class="vfd-w" data-w="gnd" data-k="pgnd" d=""/><path class="vfd-w vfd-sig" data-k="pai" d=""/>');
      o.push('<g class="vfd-pot" data-act="pot" role="slider" tabindex="0" aria-label="Potansiyometre RV1" aria-valuemin="0" aria-valuemax="100"><rect class="vfd-hit" x="318" y="470" width="146" height="116"/>');
      o.push('<rect class="vfd-res" x="346" y="548" width="80" height="16" rx="3"/><polygon data-k="parw" class="vfd-arw" points="0,0"/><circle class="vfd-knobc" data-k="pk" r="8" cx="386" cy="528"/></g>');
      o.push(T(386, 583, 'RV1 10 kΩ', 'vfd-t', 'middle') + T(386, 600, '', 'vfd-m', 'middle').replace('<text', '<text data-k="pval"'));
      o.push(T(332, 548, '', 'vfd-bad-t', 'end').replace('<text', '<text data-k="prev"'));
    }
    o.push('</svg>');
    return o.join('');
  }

  /* ---------------- arayüz ---------------- */
  function render(focusCard) {
    if (!host) return;
    const keep = host.scrollTop;
    host.innerHTML = ''; Rf = { k: {}, w: [], dev: {} };
    const sc = SC[S.sc];
    host.append(buildHead(), buildCards());
    const sch = buildSchematic(sc), pan = buildPanel(), mot = buildMotor(), tsk = buildTasks(), les = buildLesson(sc);
    [sch, pan, mot, tsk, les].forEach((el, i) => (el.style.order = [1, 2, 4, 3, 5][i]));
    const main = h('div', { class: 'vfd-main' }, h('div', { class: 'vfd-col' }, sch, les), h('div', { class: 'vfd-col' }, pan, tsk, mot));
    host.append(main);
    syncParams(); syncTasks(); syncProgress();
    host.scrollTop = keep;
    if (focusCard && Rf.cards) Rf.cards[S.sc].focus();
    paint(); startLoop();
  }

  function buildHead() {
    Rf.prog = h('div', { class: 'vfd-bar', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': String(SC.length * 6), 'aria-label': 'Toplam yıldız ilerlemesi' }, Rf.fill = h('i'));
    Rf.progT = h('span', { class: 'vfd-progt' });
    return h('div', { class: 'page-head vfd-top' },
      h('div', null, h('h2', null, 'Frekans sürücüsü laboratuvarı'),
        h('p', { class: 'muted' }, 'Sürücüyü kumanda terminalleriyle yönet: şemadaki anahtarlara bas, parametreleri değiştir, motorun nasıl tepki verdiğini izle.')),
      h('div', { class: 'vfd-total' }, h('div', { class: 'row' }, Rf.progT), Rf.prog));
  }

  function buildCards() {
    Rf.cards = [];
    const wrap = h('div', { class: 'vfd-sc', role: 'tablist', 'aria-label': 'Senaryolar' });
    SC.forEach((sc, i) => {
      const b = h('button', { class: 'vfd-card' + (i === S.sc ? ' active' : ''), role: 'tab', 'aria-selected': i === S.sc ? 'true' : 'false', 'aria-label': (i + 1) + '. senaryo: ' + sc.title, onclick: () => select(i) },
        h('span', { class: 'vfd-cn' }, String(i + 1)), h('span', { class: 'vfd-ct' }, sc.short), h('span', { class: 'vfd-cs', 'data-sc': i }));
      Rf.cards.push(b); wrap.append(b);
    });
    return wrap;
  }

  function select(i) {
    store.set('vfdSc', i); fresh(i, false); render(true);
  }

  function buildSchematic(sc) {
    const wrap = h('div', { class: 'vfd-svgwrap', tabindex: '-1' });
    const inn = h('div', { class: 'vfd-svgin', html: svgFor(sc) }); wrap.append(inn);
    const svg = inn.firstChild; Rf.svg = svg;
    svg.querySelectorAll('[data-k]').forEach(e => (Rf.k[e.getAttribute('data-k')] = e));
    svg.querySelectorAll('[data-w]').forEach(e => Rf.w.push(e));
    Rf.q = svg.querySelector('.vfd-q'); act(Rf.q, toggleQ);
    svg.querySelectorAll('.vfd-dev').forEach(g => {
      const di = +g.getAttribute('data-di'); Rf.dev[di] = g;
      if (g.getAttribute('data-act') === 'sw') act(g, () => toggleSw(di)); else bindPush(g, di);
    });
    const pot = svg.querySelector('.vfd-pot');
    if (pot) {
      const setFrom = e => {
        const pt = svg.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY; const m = svg.getScreenCTM(); if (!m) return;
        S.pot = clamp((pt.matrixTransform(m.inverse()).x - 346) / 80, 0, 1);
      };
      pot.addEventListener('pointerdown', e => { e.preventDefault(); try { pot.setPointerCapture(e.pointerId); } catch (x) { /* yok say */ } setFrom(e); pot._d = true; });
      pot.addEventListener('pointermove', e => { if (pot._d) setFrom(e); });
      ['pointerup', 'pointercancel'].forEach(t => pot.addEventListener(t, () => (pot._d = false)));
      pot.addEventListener('keydown', e => {
        const st = { ArrowRight: .02, ArrowUp: .02, ArrowLeft: -.02, ArrowDown: -.02, PageUp: .1, PageDown: -.1 }[e.key];
        if (st) { e.preventDefault(); S.pot = clamp(S.pot + st, 0, 1); } else if (e.key === 'Home') { e.preventDefault(); S.pot = 0; } else if (e.key === 'End') { e.preventDefault(); S.pot = 1; }
      });
    }
    /* hata deneme çubuğu */
    const opts = [['ok', 'Doğru bağlantı'], ['swap', 'Giriş/çıkış ters'], ['nope', 'PE yok']];
    if (sc.devices.length) opts.splice(2, 0, ['no24', '+24V kopuk']);
    if (sc.pot) opts.push(['potrev', 'Pot uçları ters']);
    Rf.wf = {};
    const seg = h('div', { class: 'seg vfd-wfseg', role: 'group', 'aria-label': 'Bağlantı hatası dene' });
    opts.forEach(o => {
      const b = h('button', { 'aria-pressed': 'false', onclick: () => { S.wf = o[0]; syncWf(); } }, o[1]);
      Rf.wf[o[0]] = b; seg.append(b);
    });
    Rf.warn = h('div', { class: 'vfd-warns', 'aria-live': 'polite' });
    const bar = h('div', { class: 'vfd-wfbar' }, h('span', { class: 'muted small' }, 'Bağlantı hatası dene:'), seg,
      h('button', { class: 'btn small', onclick: () => { S.blown = false; S.wf = 'ok'; S.fault = null; S.f = 0; syncWf(); } }, 'Yeni sürücü tak / hatayı gider'));
    const kids = [h('div', { class: 'vfd-cardhead' }, h('h3', null, (S.sc + 1) + '. ' + sc.title), h('div', { class: 'row wrap' },
      h('button', { class: 'btn small', onclick: () => { fresh(S.sc, false); render(); }, 'aria-label': 'Senaryoyu sıfırla' }, '↺ Senaryoyu sıfırla'))), Rf.warn, wrap];
    if (sc.pot) {
      Rf.range = h('input', { type: 'range', min: '0', max: '100', step: '1', class: 'vfd-range', 'aria-label': 'Potansiyometre konumu (yüzde)', value: String(Math.round(S.pot * 100)), oninput: e => (S.pot = e.target.value / 100) });
      kids.push(h('label', { class: 'vfd-potrow' }, h('span', null, 'Pot konumu'), Rf.range));
    }
    kids.push(bar);
    const card = h('section', { class: 'vfd-cardbox', 'aria-label': 'Bağlantı şeması' }, kids);
    setTimeout(syncWf, 0);
    return card;
  }
  function syncWf() {
    if (!Rf.wf) return;
    Object.keys(Rf.wf).forEach(k => Rf.wf[k].classList.toggle('active', S.wf === k));
    Object.keys(Rf.wf).forEach(k => Rf.wf[k].setAttribute('aria-pressed', S.wf === k ? 'true' : 'false'));
  }

  function buildPanel() {
    const L = Rf.l = {};
    const cell = (lab, key, cls) => h('div', { class: 'vfd-cell ' + (cls || '') }, h('small', null, lab), L[key] = h('b', null, '-'));
    L.box = h('div', { class: 'vfd-lcd2', role: 'group', 'aria-label': 'Sürücü ekranı' },
      h('div', { class: 'vfd-lcdmain' }, L.hz = h('b', { 'aria-live': 'off' }, '0.0'), h('small', null, 'Hz')),
      h('div', { class: 'vfd-cells' }, cell('REF Hz', 'ref'), cell('d/d', 'rpm'), cell('Akım A', 'amp'), cell('Yön', 'dir')),
      L.state = h('div', { class: 'vfd-lstate' }, '-'));
    L.leds = {};
    const led = (k, t) => (L.leds[k] = h('span', { class: 'vfd-led' }, t));
    const keys = h('div', { class: 'vfd-keys' });
    const key = (cls, label, aria, fn, rep) => { const b = h('button', { class: 'vfd-key ' + cls, 'aria-label': aria, type: 'button' }, label); act(b, fn, rep); keys.append(b); return b; };
    key('run', 'RUN', 'Çalıştır (RUN)', keyRun);
    key('stop', 'STOP / RESET', 'Durdur ve arıza sıfırla (STOP, RESET)', keyStop);
    key('dir', 'YÖN', 'Dönüş yönünü değiştir', keyDir);
    key('up', '▲', 'Frekansı artır', () => keyStep(1), true);
    key('dn', '▼', 'Frekansı azalt', () => keyStep(-1), true);
    Rf.qbtn = h('button', { class: 'btn small', type: 'button', 'aria-label': 'Otomat Q1 aç veya kapat', onclick: () => { /* act tarafından işlenir */ } }, 'Q1');
    act(Rf.qbtn, toggleQ);
    const plist = h('div', { class: 'vfd-plist', role: 'table', 'aria-label': 'Parametre tablosu' });
    Rf.pv = {};
    PD.forEach(d => {
      const row = h('div', { class: 'vfd-prow', role: 'row' });
      const v = h('span', { class: 'vfd-pval', role: 'cell' });
      const mk = (t, dir, aria) => { const b = h('button', { class: 'iconbtn', type: 'button', 'aria-label': aria }, t); act(b, () => setParam(d.k, dir), true); return b; };
      row.append(h('span', { class: 'vfd-pc', role: 'cell' }, d.k), h('span', { class: 'vfd-pn', role: 'cell' }, d.n),
        h('span', { class: 'vfd-pe2', role: 'cell' }, mk('−', -1, d.n + ' azalt'), v, mk('+', 1, d.n + ' artır')));
      Rf.pv[d.k] = v; plist.append(row);
    });
    const sc = SC[S.sc];
    const tools = h('div', { class: 'row wrap' },
      h('button', { class: 'btn small', onclick: () => { S.p = Object.assign({}, FACT, sc.pre); S.p.P03 = 50; syncParams(); toast('Bu senaryo için önerilen değerler yüklendi'); } }, 'Önerilen değerler'),
      h('button', { class: 'btn small', onclick: () => { S.p = Object.assign({}, FACT); syncParams(); toast('Fabrika değerleri yüklendi'); } }, 'Fabrika ayarı'));
    return h('section', { class: 'vfd-cardbox vfd-panel', 'aria-label': 'Sürücü paneli' },
      h('div', { class: 'vfd-cardhead' }, h('h3', null, 'Sürücü paneli'), Rf.qbtn),
      L.box, h('div', { class: 'vfd-ledrow' }, led('run', 'RUN'), led('fwd', 'İLERİ'), led('rev', 'GERİ'), led('alm', 'ARIZA')),
      keys,
      h('div', { class: 'sec-title vfd-sub' }, 'Parametreler'), plist, tools);
  }

  function syncParams() {
    if (!Rf.pv) return;
    PD.forEach(d => { const el = Rf.pv[d.k]; if (el) el.textContent = d.f(S.p[d.k]); });
    if (Rf.qbtn) { Rf.qbtn.textContent = 'Q1: ' + (S.power ? 'AÇIK' : 'KAPALI'); Rf.qbtn.classList.toggle('primary', S.power); }
  }

  function buildMotor() {
    const svg = `<svg viewBox="0 0 220 220" class="vfd-msvg" role="img" aria-label="Motor kesit animasyonu">
      <circle class="vfd-box" cx="110" cy="110" r="96" style="stroke-width:3"/>
      ${[0, 1, 2, 3, 4, 5].map(i => { const a = i * 60 * Math.PI / 180; return `<circle class="vfd-slot" data-s="${i}" cx="${(110 + 78 * Math.sin(a)).toFixed(1)}" cy="${(110 - 78 * Math.cos(a)).toFixed(1)}" r="13"/><text class="vfd-m" x="${(110 + 78 * Math.sin(a)).toFixed(1)}" y="${(115 - 78 * Math.cos(a)).toFixed(1)}" text-anchor="middle">${['U', 'W′', 'V', 'U′', 'W', 'V′'][i]}</text>`; }).join('')}
      <g data-k="rot"><circle class="vfd-rotor" cx="110" cy="110" r="50"/>
        <line class="vfd-s" x1="60" y1="110" x2="160" y2="110"/><line class="vfd-s" x1="110" y1="60" x2="110" y2="160"/>
        <polygon class="vfd-arw" points="110,62 102,80 118,80"/><circle class="vfd-dot" cx="110" cy="110" r="6"/></g></svg>`;
    const box = h('div', { class: 'vfd-msvgw', html: svg });
    box.querySelectorAll('[data-k]').forEach(e => (Rf.k[e.getAttribute('data-k')] = e));
    Rf.slots = [...box.querySelectorAll('[data-s]')];
    Rf.mtxt = h('div', { class: 'vfd-mtxt' });
    return h('section', { class: 'vfd-cardbox vfd-motor', 'aria-label': 'Motor animasyonu' },
      h('div', { class: 'vfd-cardhead' }, h('h3', null, 'Motor (4 kutuplu)')), box, Rf.mtxt,
      h('p', { class: 'muted small' }, 'Dönüş hızı görüntüde yavaşlatılmıştır. Gerçek hız: n = 120 · f / 4 (50 Hz için 1500 d/d). Parlayan bobinler döner alanı gösterir.'));
  }

  function buildTasks() {
    const sc = SC[S.sc]; Rf.tk = {};
    const list = h('div', { class: 'vfd-tasks' });
    sc.tasks.forEach(tk => {
      const st = h('span', { class: 'vfd-stars', 'aria-label': 'yıldız' });
      const el = h('div', { class: 'vfd-task' }, h('span', { class: 'vfd-tchk', 'aria-hidden': 'true' }), h('div', { class: 'grow' }, h('div', null, tk.t), st));
      Rf.tk[tk.id] = { el, st }; list.append(el);
    });
    Rf.hintBox = h('ol', { class: 'vfd-hints small' });
    const hb = h('button', { class: 'btn small', onclick: () => { if (S.hints < sc.hints.length) { S.hints++; syncTasks(); } } }, 'İpucu al');
    Rf.hintBtn = hb;
    const rs = h('button', { class: 'btn small', onclick: () => { S.done = {}; S.tp = {}; S.hints = 0; S.errs = 0; syncTasks(); toast('Görevler yeniden denenebilir; en iyi yıldızların saklı.'); } }, 'Görevleri yeniden dene');
    return h('section', { class: 'vfd-cardbox', 'aria-label': 'Görevler' },
      h('div', { class: 'vfd-cardhead' }, h('h3', null, 'Görevler')), list,
      h('p', { class: 'muted small' }, 'Yıldız: 3 üzerinden başlar; kullandığın her ipucu ve yaşadığın her arıza bir yıldız düşürür (en az 1).'),
      h('div', { class: 'row wrap' }, hb, rs), Rf.hintBox);
  }

  function syncTasks() {
    if (!Rf.tk) return;
    const sc = SC[S.sc];
    sc.tasks.forEach(tk => {
      const r = Rf.tk[tk.id], d = S.done[tk.id], b = bestStars[(S.sc + 1) + tk.id] || 0;
      r.el.classList.toggle('done', !!d);
      r.st.textContent = (d ? 'Bu denemede: ' + '★'.repeat(d) + '☆'.repeat(3 - d) + '  ' : '') + (b ? 'En iyi: ' + '★'.repeat(b) + '☆'.repeat(3 - b) : 'Henüz tamamlanmadı');
    });
    Rf.hintBox.innerHTML = '';
    sc.hints.slice(0, S.hints).forEach(t => Rf.hintBox.append(h('li', null, t)));
    Rf.hintBtn.disabled = S.hints >= sc.hints.length;
    syncProgress();
  }

  function syncProgress() {
    if (!Rf.cards) return;
    const tot = sumStars(), mx = SC.length * 6;
    Rf.progT.textContent = 'Toplam: ' + tot + ' / ' + mx + ' yıldız';
    Rf.fill.style.width = (100 * tot / mx) + '%'; Rf.prog.setAttribute('aria-valuenow', String(tot)); Rf.prog.setAttribute('aria-valuetext', tot + ' / ' + mx + ' yıldız');
    host.querySelectorAll('.vfd-cs').forEach(el => {
      const i = +el.getAttribute('data-sc'), n = (bestStars[(i + 1) + 'a'] || 0) + (bestStars[(i + 1) + 'b'] || 0);
      el.textContent = n + '/6 ★';
    });
  }

  function buildLesson(sc) {
    const pre = Object.assign({}, FACT, sc.pre);
    const ptxt = ['P01', 'P02', 'P06', 'P07'].map(k => k + ' = ' + pre[k]).join(' · ');
    return h('section', { class: 'vfd-lesson', 'aria-label': 'Öğretici bilgi' },
      h('div', { class: 'vfd-cardbox' }, h('h3', null, 'Nasıl çalışır?'), h('p', null, sc.how), h('p', { class: 'muted small vfd-presets' }, 'Önerilen parametreler: ' + ptxt)),
      h('div', { class: 'vfd-cardbox' }, h('h3', null, 'Bağlantı adımları'), h('ol', { class: 'vfd-steps' }, sc.steps.map(s => h('li', null, s)))),
      h('div', { class: 'vfd-cardbox vfd-careb' }, h('h3', null, 'Dikkat'), h('ul', { class: 'vfd-care' }, sc.warn.map(s => h('li', null, s)))));
  }

  /* ---------------- çizim güncelleme ---------------- */
  const tx = (el, s) => { if (el && el.textContent !== s) el.textContent = s; };
  const cl = (el, n, on) => { if (el) el.classList.toggle(n, !!on); };

  function stateLabel() {
    if (S.blown) return 'YANDI'; if (!S.power) return 'KAPALI'; if (S.boot > 0) return 'AÇILIYOR'; if (S.fault) return 'ARIZA ' + S.fault.code;
    if (S.runReq) { if (S.reversing) return 'YÖN DEĞİŞİYOR'; if (S.f < S.target - 0.05) return 'HIZLANIYOR'; if (S.f > S.target + 0.05) return 'YAVAŞLIYOR'; return S.f > 0.05 ? 'ÇALIŞIYOR' : 'BEKLİYOR (0 Hz)'; }
    return S.f > 0.05 ? 'YAVAŞLIYOR' : 'HAZIR';
  }

  function warnings() {
    const w = [], p = S.p, sc = SC[S.sc];
    if (S.blown) w.push(['bad', 'Sürücü yandı: şebeke, çıkış uçlarına (U-V-W) bağlandı. “Yeni sürücü tak” ile devam et.']);
    if (S.fault) w.push(['bad', S.fault.code + ' ' + S.fault.txt + (S.fault.code === 'F01' ? ': hızlanma süresi çok kısa (P04 değerini yükselt).' : ': yavaşlama süresi çok kısa (P05 değerini yükselt).') + ' RESET tuşuna bas.']);
    if (!S.power) w.push(['info', 'Q1 otomatı 0/OFF: sürücüde enerji yok, motor serbest duruşta.']);
    if (S.boot > 0) w.push(['info', 'Sürücü açılıyor, komutlar bekletiliyor.']);
    if (S.wf === 'no24') w.push(['warn', '+24V ucu bağlı değil: DI girişleri hiçbir komutu algılamıyor.']);
    if (S.wf === 'nope') w.push(['bad', 'PE bağlı değil: motor gövdesi tehlikeli gerilim taşıyabilir, kaçak akım koruması çalışmaz.']);
    if (S.wf === 'potrev') w.push(['warn', 'Pot dış uçları ters: pot saat yönünde döndükçe frekans düşüyor.']);
    if (S.autoAt > S.t - 8) w.push(['bad', 'Güvenlik: elektrik geldiğinde anahtar kapalı olduğu için motor kendiliğinden kalktı! P07 = 1 yap.']);
    if (S.needReopen && live()) w.push(['warn', 'Yeniden kalkış engeli: motorun çalışması için anahtarı önce aç, sonra tekrar kapat.']);
    if (live() && S.boot <= 0) {
      if (sc.devices.length && p.P01 === 0) w.push(['info', 'P01 = 0: komut tuş takımından; terminal elemanları yok sayılıyor.']);
      if (!sc.devices.length && p.P01 === 1) w.push(['warn', 'P01 = 1: komut terminalden bekleniyor ama terminale eleman bağlı değil, RUN tuşu çalışmaz.']);
      if (sc.devices.length && p.P01 === 1 && sc.macro !== null && p.P06 !== sc.macro) w.push(['warn', 'P06 bu bağlantıya uygun değil; olması gereken: ' + MACRO_NAME[sc.macro] + '.']);
      if (p.P02 === 1 && !sc.pot) w.push(['warn', 'P02 = 1: AI1\'e pot bağlı değil, referans 0 Hz.']);
      if (p.P02 === 0 && sc.pot) w.push(['info', 'P02 = 0: referans tuş takımından, pot yok sayılıyor.']);
      if (p.P02 === 2 && S.sc !== 5) w.push(['warn', 'P02 = 2: ▲ ▼ butonları bağlı değil, referans 0 Hz.']);
      if (p.P02 === 2 && p.P06 !== 0) w.push(['warn', 'P06 ≠ 0 iken DI2/DI3 başka işlevde, ▲ ▼ butonları referansı değiştirmez.']);
      if (S.reversing) w.push(['info', 'Yön değişiyor: sürücü önce 0 Hz\'e yavaşlıyor, sonra ters yönde hızlanıyor.']);
    }
    if (S.fl && S.fl.t > S.t) w.push(['warn', S.fl.m]);
    return w;
  }

  function paint() {
    if (!Rf.k || !Rf.l) return;
    const K = Rf.k, L = Rf.l, sc = SC[S.sc], pw = live(), on = pw && S.boot <= 0;
    const run = on && S.f > 0.05 && !S.fault;
    cl(Rf.q, 'on', S.power);
    Rf.w.forEach(e => {
      const k = e.getAttribute('data-w');
      let a = false;
      if (k === 'in') a = pw; else if (k === 'ctl') a = on && S.wf !== 'no24'; else if (k === 'out') a = run; else if (k === 'gnd') a = on;
      else if (k.startsWith('di')) a = on && DIv(+k.slice(2));
      cl(e, 'on', a);
    });
    cl(K.b1, 'on', pw); cl(K.b2, 'on', on); cl(K.b3, 'on', run);
    sc.devices.forEach(d => {
      const g = Rf.dev[d.di]; cl(g, 'closed', devClosed(d)); cl(g, 'pressed', !!S.dev[d.di]);
      g.setAttribute('aria-pressed', S.dev[d.di] ? 'true' : 'false');
    });
    if (K.x24) K.x24.style.display = S.wf === 'no24' ? '' : 'none';
    if (K.pex) K.pex.style.display = 'none';
    K.bx.style.display = S.blown ? '' : 'none';
    if (S.wf === 'nope') { K.pe.style.display = 'none'; } else K.pe.style.display = '';
    cl(K.relay, 'closed', run);
    /* ekran metinleri */
    const lcdOff = !pw;
    L.box.classList.toggle('off', lcdOff); L.box.classList.toggle('fault', !!S.fault);
    let hz, ref = '', rpm = '', amp = '', dirT = '', st = '';
    if (lcdOff) { hz = '- - -'; ref = rpm = amp = dirT = ''; st = S.blown ? 'YANDI' : 'KAPALI'; }
    else if (S.boot > 0) { hz = '8.8.8'; st = 'AÇILIYOR'; }
    else {
      hz = S.fault ? S.fault.code : S.f.toFixed(1);
      ref = refHz().toFixed(1); rpm = String(Math.round(Math.abs(S.rpm))); amp = S.I.toFixed(1);
      dirT = S.dir === 1 ? 'İLERİ ▶' : '◀ GERİ'; st = stateLabel();
    }
    tx(L.hz, hz); tx(L.ref, ref || '-'); tx(L.rpm, rpm || '-'); tx(L.amp, amp || '-'); tx(L.dir, dirT || '-'); tx(L.state, st);
    cl(L.leds.run, 'on', run); cl(L.leds.fwd, 'on', run && S.dir === 1); cl(L.leds.rev, 'on', run && S.dir === -1); cl(L.leds.alm, 'on', !!S.fault || S.blown);
    tx(K.mhz, lcdOff ? '' : (S.fault ? S.fault.code : S.f.toFixed(1) + ' Hz'));
    tx(K.mrpm2, lcdOff || S.boot > 0 ? '' : Math.round(Math.abs(S.rpm)) + ' d/d');
    tx(K.mamp, lcdOff || S.boot > 0 ? '' : S.I.toFixed(1) + ' A ' + (S.dir === 1 ? '▶' : '◀'));
    tx(K.tcmd, 'Komut: ' + (S.p.P01 === 0 ? 'tuş takımı' : 'terminal, ' + ['iki tel', 'üç tel', 'ileri/geri'][S.p.P06]));
    tx(K.tfrq, 'Frekans: ' + ['tuş takımı', 'AI1 (pot)', 'DI ▲/▼'][S.p.P02] + ' → ' + refHz().toFixed(1) + ' Hz');
    tx(K.tst, 'Durum: ' + st);
    tx(K.mrpm, pw ? Math.round(Math.abs(S.rpm)) + ' d/d ' + (S.f > 0.05 ? (S.dir === 1 ? '↻' : '↺') : '') : '0 d/d');
    K.mspin.setAttribute('transform', 'rotate(' + (S.ang % 360).toFixed(1) + ' 572 120)');
    /* pot */
    if (K.pk) {
      const wx = 346 + 80 * S.pot, rev = S.wf === 'potrev';
      K.pk.setAttribute('cx', wx.toFixed(1)); K.parw.setAttribute('points', `${wx - 7},536 ${wx + 7},536 ${wx},548`);
      K.pai.setAttribute('d', `M${TX.AI} ${YT}V490H${wx.toFixed(1)}V520`);
      K.p10.setAttribute('d', rev ? `M${TX.V10} ${YT}V578H436V556H426` : `M${TX.V10} ${YT}V556H346`);
      K.pgnd.setAttribute('d', rev ? `M${TX.GND} ${YT}V474H338V556H346` : `M${TX.GND} ${YT}V556H426`);
      cl(K.p10, 'vfd-bad', rev); cl(K.pgnd, 'vfd-bad', rev); cl(K.pai, 'on', on);
      tx(K.pval, 'AI1 = ' + (S.ai * 10).toFixed(1) + ' V → ' + (S.ai * S.p.P03).toFixed(1) + ' Hz');
      tx(K.prev, rev ? 'TERS' : '');
      const pg = Rf.svg.querySelector('.vfd-pot'); pg.setAttribute('aria-valuenow', String(Math.round(S.pot * 100)));
      if (Rf.range && document.activeElement !== Rf.range) Rf.range.value = String(Math.round(S.pot * 100));
    }
    /* motor */
    K.rot.setAttribute('transform', 'rotate(' + (S.ang % 360).toFixed(1) + ' 110 110)');
    const fa = S.ang;
    Rf.slots.forEach((e, i) => {
      const a = Math.cos((fa - i * 60) * Math.PI / 180);
      e.style.fillOpacity = run || S.f > 0.05 ? String(Math.max(0, a) ** 2 * 0.95 + 0.04) : '0.04';
    });
    tx(Rf.mtxt, !pw ? 'Motor: enerji yok' : 'Motor: ' + Math.abs(S.rpm).toFixed(0) + ' d/d · ' + (S.f > 0.05 ? (S.dir === 1 ? 'ileri yön' : 'geri yön') : 'duruyor') + ' · ' + S.f.toFixed(1) + ' Hz');
    /* uyarılar */
    const ws = warnings(), key = ws.map(x => x[0] + x[1]).join('|');
    if (Rf.wkey !== key) {
      Rf.wkey = key; Rf.warn.innerHTML = '';
      ws.forEach(x => Rf.warn.append(h('div', { class: 'vfd-wn ' + x[0], role: x[0] === 'bad' ? 'alert' : null }, x[1])));
      if (!ws.length) Rf.warn.append(h('div', { class: 'vfd-wn ok' }, 'Uyarı yok.'));
    }
  }

  /* ---------------- döngü ---------------- */
  function loop(ts) {
    raf = 0;
    if (!host || host.hidden || document.hidden || !host.isConnected) return;
    const dt = Math.min(0.1, Math.max(0, (ts - last) / 1000)); last = ts;
    try {
      step(dt);
      root.Sound?.observe(S, { 'motor:drive': S.f > 0.5, 'fault:drive': S.blown || !!S.fault });
      paint();
    } catch (e) { if (root.console) console.error(e); return; }
    raf = requestAnimationFrame(loop);
  }
  function startLoop() {
    if (raf || !host || host.hidden || document.hidden) return;
    last = performance.now(); raf = requestAnimationFrame(loop);
  }

  const VFD = {
    init(el) {
      host = el; bestStars = store.get('vfdStars', {}) || {};
      const i = clamp(+store.get('vfdSc', 0) || 0, 0, SC.length - 1);
      fresh(i, false);
      if (!visHook) { visHook = true; document.addEventListener('visibilitychange', () => { if (!document.hidden && host && !host.hidden) startLoop(); }); }
      this.render();
    },
    onShow() { if (!S) return; bestStars = store.get('vfdStars', bestStars) || bestStars; this.render(); },
    render() { render(); }
  };
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { fresh, step, keyRun, keyStop, keyDir, toggleQ, scenarios: SC };
  } else root.VFD = VFD;
})(window);
