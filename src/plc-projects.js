/* PanoLab saha uygulamaları — süreç modelleri, G/Ç ve Ladder programları */
(function (root) {
  'use strict';

  root.PLCProjects = ({ one, seal, fan, orr, io, IN, OUT, MOT, SOL, RT, LN, TX, clamp, beltS, aBtn, sBtn, lampS }) => {
    const stop = IN('Stop', 'NC');
    const start = IN('Start');
    const sensor = (name, hint) => IN(name, 'sens', hint);
    const run = () => seal('Stop sağlamsa Start komutunu mühürle', ['no:I0.1', 'no:I0.0'], 'M0.0');
    const buttons = p => sBtn(0, 46, 200, 'Stop', 'nc', p[0]) + sBtn(1, 106, 200, 'Start', 'no', p[1]);
    const light = (x, y, on, color, caption) => lampS(x, y, on, color) + TX(x, y + 27, caption);
    const bar = (x, y, width, value) => RT(x, y, width, 14, 'bt', 7)
      + (value ? `<rect x="${x}" y="${y}" width="${width * value}" height="14" rx="7" fill="#4596d0"/>` : '');
    const scale = (x, y, width, value, label) => TX(x + width / 2, y - 13, label, 'tx bold') + bar(x, y, width, value);
    const worlds = {};
    const scenes = [];

    worlds.birikim = () => {
      const w = { I: [], vb: [480, 250] };
      const sense = () => {
        w.I[2] = w.zones[0] !== null;
        w.I[3] = w.zones[1] !== null;
        w.I[4] = !w.blocked;
      };
      w.reset = () => { w.zones = [null, null]; w.blocked = false; w.phase = [0, 0]; w.out = 0; sense(); };
      w.act = name => {
        if (name === 'add' && w.zones[0] === null) w.zones[0] = 0;
        if (name === 'block') w.blocked = !w.blocked;
        sense();
      };
      w.step = (dt, q) => {
        for (let i = 1; i >= 0; i--) {
          if (!q[i]) continue;
          w.phase[i] += 70 * dt;
          if (w.zones[i] === null) continue;
          w.zones[i] = Math.min(1, w.zones[i] + dt * 0.6);
          if (w.zones[i] < 1) continue;
          if (i === 1 && !w.blocked) { w.zones[1] = null; w.out++; }
          if (i === 0 && w.zones[1] === null) { w.zones[0] = null; w.zones[1] = 0; }
        }
        sense();
      };
      w.svg = ({ mem: { Q }, pressed }) => buttons(pressed)
        + TX(240, 28, 'Çıkıştan geçen ürün: ' + w.out)
        + beltS(34, 116, 190, 28, w.phase[0]) + beltS(237, 116, 190, 28, w.phase[1])
        + w.zones.map((pos, i) => pos === null ? '' : RT(36 + i * 203 + pos * 149, 86, 36, 30, 'cr0', 4)).join('')
        + light(128, 49, Q[0], 'green', 'Bölge 1') + light(330, 49, Q[1], 'green', 'Bölge 2')
        + lampS(444, 124, Q[2], 'yellow')
        + aBtn('add', 149, 184, 113, 'Ürün ekle', w.I[2])
        + aBtn('block', 275, 184, 175, w.blocked ? 'Çıkışı aç' : 'Çıkışı kapat', w.blocked);
      return w;
    };
    scenes.push({
      id: 'sc-saha-birikim', world: 'birikim', motor: true, name: 'Bölgesel biriktirmeli konveyör',
      desc: 'İki konveyör bölgesi ürünü birbirine bastırmadan bekletir. Çıkış serbest kalınca ürünler sırayla ilerler.',
      build() {
        return { ...io([stop, start, sensor('Bölge 1 dolu', 'İlk bölgenin ürün algılayıcısı.'), sensor('Bölge 2 dolu', 'İkinci bölgenin ürün algılayıcısı.'), sensor('Çıkış hazır', 'Sonraki makine ürün kabul edebiliyorsa 1.')],
          [MOT('Bölge 1'), MOT('Bölge 2'), OUT('Ürün bekliyor', 'yellow')]),
          names: { 'M0.0': 'Hat izni' },
          rungs: [run(),
            one('İlk bölge ilerlesin: ürün var ve ikinci bölge boş', ['no:M0.0', 'no:I0.2', 'nc:I0.3'], 'out:Q0.0'),
            one('İkinci bölge ilerlesin: ürün var ve çıkış hazır', ['no:M0.0', 'no:I0.3', 'no:I0.4'], 'out:Q0.1'),
            one('Çıkış kapalı ve son bölgede ürün bekliyor', ['no:M0.0', 'no:I0.3', 'nc:I0.4'], 'out:Q0.2')] };
      },
      steps: ['Start ile hat iznini verin ve çıkışı kapatın.', 'Bir ürünü ikinci bölgeye gönderin. İkinci ürünü ekleyince boş yer kalana kadar ilk bölgede beklediğini izleyin.', 'Çıkışı açın. Önce ikinci bölge boşalır, ardından ilk bölgedeki ürün ilerler.'],
      tasks: ['İki bölge doluyken çıkışı açın ve hemen Stop’a basın. İki motorun da durduğunu ve Start verilene kadar ürün sayısının değişmediğini gözleyin.']
    });

    worlds.tartim = () => {
      const w = { I: [], M: {}, vb: [480, 250] };
      const sense = () => { w.I[2] = w.vessel; w.I[3] = w.mass >= 7; w.I[4] = w.mass >= 10; };
      w.reset = () => { w.vessel = true; w.mass = 0; w.M = {}; sense(); };
      w.act = name => {
        if (name !== 'vessel') return;
        w.vessel = !w.vessel;
        w.mass = 0;
        sense();
      };
      w.step = (dt, q) => {
        if (w.vessel) {
          if (q[0]) w.mass = Math.min(13, w.mass + 2.4 * dt);
          if (q[1]) w.mass = Math.min(13, w.mass + 0.6 * dt);
        }
        sense();
      };
      w.svg = ({ mem: { Q }, pressed }) => scale(50, 59, 380, clamp(w.mass / 10, 0, 1), w.mass.toFixed(2) + ' / 10 kg')
        + LN(316, 53, 316, 79) + TX(316, 101, 'İnce doz eşiği')
        + light(105, 140, Q[0], 'green', 'Kaba doz') + light(240, 140, Q[1], 'blue', 'İnce doz')
        + light(375, 140, Q[2], 'yellow', 'Parti tamam')
        + sBtn(0, 70, 204, 'Saha Stop', 'nc', pressed[0])
        + aBtn('vessel', 205, 188, 184, w.vessel ? 'Kabı kaldır' : 'Boş kap yerleştir', w.vessel);
      return w;
    };
    scenes.push({
      id: 'sc-saha-tartim', world: 'tartim', name: 'HMI ile iki kademeli tartım dozajı',
      desc: 'Tartım 7 kg’a kadar hızlı, 10 kg hedefine kadar yavaş ilerler. Kap kaldırılırsa dolum kesilir.',
      hmi: {
        title: 'TARTIM PANELİ', btns: [{ m: 6, label: 'START', tone: 'ok' }, { m: 7, label: 'STOP', tone: 'bad' }],
        lamps: [{ q: 0, label: 'Kaba doz', color: 'green' }, { q: 1, label: 'İnce doz', color: 'blue' }, { q: 2, label: 'Parti tamam', color: 'yellow' }],
        status: { q: 2, on: 'PARTİ TAMAM', off: 'HEDEF 10 kg' },
        map: [['Start', '→', 'M0.6'], ['Stop', '→', 'M0.7'], ['Dozaj ve tamamlandı', '←', 'Q0.0 – Q0.2']]
      },
      build() {
        return { ...io([stop, {}, sensor('Kap mevcut', 'Dolum konumundaki kap algılaması.'), sensor('En az 7 kg', 'Tartım göstergesinin ilk eşik kontağı.'), sensor('En az 10 kg', 'Tartım göstergesinin hedef eşik kontağı.')],
          [SOL('Kaba doz valfi'), SOL('İnce doz valfi', 'blue'), OUT('Parti tamam', 'yellow')]),
          names: { 'M0.0': 'Dozaj aktif', 'M0.6': 'HMI Start', 'M0.7': 'HMI Stop' },
          rungs: [
            seal('HMI Start: Stop sağlam, kap var, hedefe ulaşılmadı', ['no:M0.6', 'no:I0.0', 'nc:M0.7', 'no:I0.2', 'nc:I0.4'], 'M0.0'),
            one('İlk eşik öncesi kaba doz', ['no:M0.0', 'nc:I0.3'], 'out:Q0.0'),
            one('İlk eşik sonrası ince doz', ['no:M0.0', 'no:I0.3'], 'out:Q0.1'),
            one('Kap doldu', ['no:I0.2', 'no:I0.4'], 'out:Q0.2')] };
      },
      steps: ['HMI’dan Start’a dokunun. Kap algılanıyorsa kaba doz açılır.', 'Tartım göstergesinin 7 kg sinyali gelince kaba doz kapanır ve ince doz açılır.', '10 kg’da iki vana da kapanır. Yeni parti için kabı değiştirip yeniden Start verin.'],
      tasks: ['İnce doz sırasında kabı kaldırın ve boş kap yerleştirin. İki vananın da yeni bir Start komutuna kadar kapalı kaldığını doğrulayın.']
    });

    worlds.terfi = () => {
      const w = { I: [], vb: [480, 250] };
      const sense = () => { w.I[2] = w.level > 0.2; w.I[3] = w.level >= 0.55; w.I[4] = w.level >= 0.8; };
      w.reset = () => { w.level = 0.2; w.storm = false; sense(); };
      w.act = name => { if (name === 'storm') w.storm = !w.storm; };
      w.step = (dt, q) => {
        const inflow = w.storm ? 0.14 : 0.045;
        w.level = clamp(w.level + (inflow - (q[0] ? 0.1 : 0) - (q[1] ? 0.1 : 0)) * dt, 0, 1);
        sense();
      };
      w.svg = ({ mem: { Q }, pressed }) => buttons(pressed)
        + scale(40, 56, 400, w.level, 'Hazne seviyesi %' + Math.round(w.level * 100))
        + LN(120, 50, 120, 76) + TX(120, 94, 'Alt')
        + LN(260, 50, 260, 76) + TX(260, 94, 'Yüksek')
        + LN(360, 50, 360, 76) + TX(360, 94, 'Çok yüksek')
        + light(105, 130, Q[0], 'green', 'Pompa 1') + light(240, 130, Q[1], 'green', 'Pompa 2')
        + light(375, 130, Q[2], 'yellow', 'Çok yüksek seviye')
        + aBtn('storm', 193, 184, 227, w.storm ? 'Normal debiye dön' : 'Yağış debisini aç', w.storm);
      return w;
    };
    scenes.push({
      id: 'sc-saha-terfi', world: 'terfi', motor: true, name: 'Dönüşümlü terfi pompaları',
      desc: 'İki pompa normal çevrimlerde sırayla görev alır. Çok yüksek seviyede ikinci pompa da devreye girer.',
      build() {
        return { ...io([stop, start, sensor('Alt seviye üzerinde', 'Alt seviyenin üstünde 1. Kuru çalışma izni.'), sensor('Yüksek seviye', 'Görev pompasını başlatır.'), sensor('Çok yüksek seviye', 'Yardımcı pompayı çağırır.')],
          [MOT('Terfi pompası 1'), MOT('Terfi pompası 2'), OUT('Çok yüksek seviye', 'yellow')]),
          names: { 'M0.0': 'Otomatik izin', 'M0.1': 'Pompa 1 görevde', 'M0.2': 'Pompa 2 görevde', 'M0.3': 'Yardım talebi', 'M0.4': 'Sırada pompa 2' },
          rungs: [run(),
            one('Pompa 1 çevrimi alt seviyeye ulaştı. Sırayı 2’ye ver.', ['no:M0.1', 'nc:I0.2'], 'set:M0.4'),
            one('Pompa 2 çevrimi alt seviyeye ulaştı. Sırayı 1’e ver.', ['no:M0.2', 'nc:I0.2'], 'rst:M0.4'),
            orr('Stop veya alt seviyede aktif çevrimi sil', 'nc:I0.2', [], ['nc:M0.0'], 'rst:M0.1'),
            orr('Stop veya alt seviyede ikinci çevrimi sil', 'nc:I0.2', [], ['nc:M0.0'], 'rst:M0.2'),
            one('Seviye yükseldi. Sırası gelen pompa 1 görevde.', ['no:M0.0', 'no:I0.2', 'no:I0.3', 'nc:M0.4', 'nc:M0.2'], 'set:M0.1'),
            one('Seviye yükseldi. Sırası gelen pompa 2 görevde.', ['no:M0.0', 'no:I0.2', 'no:I0.3', 'no:M0.4', 'nc:M0.1'], 'set:M0.2'),
            seal('Çok yüksek seviye yardım ister. Yardım alt seviyeye kadar sürer.', ['no:I0.4', 'no:I0.2', 'no:M0.0'], 'M0.3'),
            orr('Görev veya yardım varsa pompa 1', 'no:M0.1', ['no:I0.2', 'no:M0.0'], ['no:M0.3'], 'out:Q0.0'),
            orr('Görev veya yardım varsa pompa 2', 'no:M0.2', ['no:I0.2', 'no:M0.0'], ['no:M0.3'], 'out:Q0.1'),
            one('Çok yüksek seviye uyarısı', ['no:I0.4'], 'out:Q0.2')] };
      },
      steps: ['Start verin. Yüksek seviyede ilk pompa çalışır ve suyu alt seviyeye kadar indirir.', 'Sonraki çevrimde diğer pompanın görev aldığını izleyin.', 'Yağış debisini açın. Bir pompa yetişemezse çok yüksek seviyede diğeri de devreye girer.'],
      tasks: ['Yağışta iki pompa birlikte çalışırken Stop’a basın. İkisini de durdurduğunu doğrulayın ve yalnızca Start ile otomatiği geri alın.']
    });

    worlds.tersyikama = () => {
      const w = { I: [], vb: [480, 250] };
      const sense = () => { w.I[2] = w.pressure >= 0.7; w.I[3] = w.water; };
      w.reset = () => { w.pressure = 0.15; w.water = true; sense(); };
      w.act = name => {
        if (name === 'dirty') w.pressure = 0.85;
        if (name === 'water') w.water = !w.water;
        sense();
      };
      w.step = (dt, q) => {
        const rate = q[0] ? 0.025 : q[1] ? -0.12 : q[2] ? -0.08 : 0;
        w.pressure = clamp(w.pressure + rate * dt, 0.1, 1);
        sense();
      };
      w.svg = ({ mem: { Q }, pressed }) => buttons(pressed)
        + scale(50, 61, 380, w.pressure, 'Filtre fark basıncı %' + Math.round(w.pressure * 100))
        + LN(316, 54, 316, 80) + TX(316, 101, 'Yıkama eşiği')
        + light(105, 131, Q[0], 'green', 'Filtreleme') + light(240, 131, Q[1], 'blue', 'Ters yıkama')
        + light(375, 131, Q[2], 'yellow', 'Durulama')
        + aBtn('dirty', 148, 184, 135, 'Filtreyi kirlet', w.I[2])
        + aBtn('water', 296, 184, 154, w.water ? 'Suyu kes' : 'Suyu geri ver', !w.water);
      return w;
    };
    scenes.push({
      id: 'sc-saha-tersyikama', world: 'tersyikama', name: 'Otomatik filtre ters yıkama ve durulama',
      desc: 'Fark basıncı yükseldiğinde servis kesilir. Zamanlı ters yıkama ve durulama tamamlanınca filtreleme devam eder.',
      build() {
        return { ...io([stop, start, sensor('Fark basıncı yüksek', 'Filtre kirlendiğinde 1.'), sensor('Su mevcut', 'Servis ve yıkama işlemlerinin su izni.')],
          [SOL('Servis vanası'), SOL('Ters yıkama vanası', 'blue'), SOL('Durulama vanası', 'yellow')]),
          names: { 'M0.0': 'Çevrim izni', 'M0.1': 'Ters yıkama', 'M0.2': 'Durulama', 'M0.3': 'Yıkama bekliyor', T0: 'Yıkama süresi', T1: 'Durulama süresi' },
          rungs: [
            seal('Start ve su izni ile çevrimi etkinleştir', ['no:I0.1', 'no:I0.0', 'no:I0.3'], 'M0.0'),
            fan('Stop veya su kesintisinde tüm fazları bırak', ['nc:M0.0'], ['rst:M0.1', 'rst:M0.2']),
            one('Yüksek fark basıncı bir yıkama isteği oluşturur', ['no:I0.2', 'nc:M0.1', 'nc:M0.2'], 'set:M0.3'),
            one('Bekleyen çevrim varsa ters yıkamayı başlat', ['no:M0.0', 'no:M0.3', 'nc:M0.2'], 'set:M0.1'),
            one('Ters yıkama süresi 4 saniye', ['no:M0.1'], 'ton:T0:4'),
            fan('Ters yıkama tamamlandı. Durulamaya geç.', ['no:T0'], ['set:M0.2', 'rst:M0.1']),
            one('Durulama süresi 3 saniye', ['no:M0.2'], 'ton:T1:3'),
            fan('Durulama tamamlandı. Fazı ve yıkama isteğini sil.', ['no:T1'], ['rst:M0.2', 'rst:M0.3']),
            one('Servis vanası', ['no:M0.0', 'nc:M0.1', 'nc:M0.2', 'nc:I0.2'], 'out:Q0.0'),
            one('Ters yıkama vanası', ['no:M0.0', 'no:M0.1', 'nc:M0.2'], 'out:Q0.1'),
            one('Durulama vanası', ['no:M0.0', 'no:M0.2', 'nc:M0.1'], 'out:Q0.2')] };
      },
      steps: ['Start ile filtreleme yapın ve fark basıncının yükseldiğini izleyin. Filtreyi kirlet düğmesi ile eşik olayını hemen oluşturabilirsiniz.', 'Ters yıkama bitince durulama başlar. Aynı anda en fazla bir vana açıktır.', 'Su kesilirse bütün vanalar kapanır. Su geri geldiğinde Start verin. Yarım kalan temizleme ters yıkamadan yeniden başlar.'],
      tasks: ['Yıkama süresini T0 üzerinden 6 saniyeye çıkarın. Yanlışlıkla servis ve yıkama vanalarının birlikte açık kalmadığını gözleyin.']
    });

    return { worlds, scenes };
  };
})(window);
