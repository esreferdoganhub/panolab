/* PanoLab — eleman kataloğu ve çizim denetimi */
(function (root) {
  'use strict';

  const { h, modal } = root.UI;
  const photos = /*component-photos*/ {};
  const manufacturer = {
    'tek-fazli-motor': 'https://static.weg.net/medias/downloadcenter/h52/h99/WEG-w22-single-phase-european-market-50069268-brochure-english-web.pdf#page=1',
    'kumanda-trafosu': 'https://www.se.com/uk/en/product/ABL6TS16B/',
    'dahlander-motor': 'https://vem.fi/en/product/vem-pole-changing-motors/'
  };
  const groups = ['Koruma ve besleme', 'Kumanda', 'Algılama', 'Motor ve yük', 'Kontrol ve enerji'];
  const entries = [
    [1, 'kontaktor', 'Kontaktör', 'Bobin çektiğinde NO kontak kapanır, NC kontak açılır. Yardımcı kontakları aynı bobin etiketiyle eşleştirin.', 'A1–A2 · 1/L1–2/T1 · 3/L2–4/T2 · 5/L3–6/T3', ['coil', 'no', 'nc'], 'kontaktor'],
    [0, 'termik-role', 'Termik röle', 'Motor aşırı yükteyken açtırır. Kumandayı kesmek için 95–96 kontağı, arıza sinyali için 97–98 kullanılır.', '95–96 NC · 97–98 NO', ['th', 'thno'], 'muhurleme'],
    [0, 'motor-koruma-salteri', 'Motor koruma şalteri', 'Motor beslemesini kesebilir. PanoLab’da motor koruma seçeneğiyle güç ve kumanda birlikte açar.', '1/L1, 3/L2, 5/L3 · 2/T1, 4/T2, 6/T3', [], 'muhurleme'],
    [0, 'otomat-sigorta', 'Otomat sigorta', 'Kumanda beslemesini ayırır. Simülasyonda kapalı koldan başlar ve kısa devrede açar.', '1–2 · üç kutupta ayrıca 3–4 ve 5–6', ['fuse'], 'sigorta'],
    [0, 'kartus-sigorta', 'Kartuş sigorta', 'Aşırı akımda eriyen koruma elemanı. Açtıktan sonra uygun kartuşla değiştirilir.', 'Kartuşun iki ucu', [], 'sigorta'],
    [0, 'termik-manyetik-salter', 'Termik manyetik şalter', 'Termik kısım aşırı yükte, manyetik kısım kısa devrede açar.', 'Şebeke ve yük uçları', [], 'muhurleme'],
    [0, 'kacak-akim-rolesi', 'Kaçak akım rölesi', 'Giden ve dönen akımdaki farkı izler. PanoLab örneğinde kaçak olunca beslemeyi keser.', 'L · N · Test', [], 'rcdyol'],
    [0, 'faz-koruma-rolesi', 'Faz koruma rölesi', 'Faz kaybı gibi besleme sorunlarında çıkış kontağıyla motor kumandasını keser.', 'L1 · L2 · L3 · Çıkış kontağı', [], 'fkrpompa'],
    [1, 'zaman-rolesi', 'Zaman rölesi', 'TON’da besleme geldikten, TOF’ta besleme kesildikten sonra ayarlanan süreyi sayar.', 'A1–A2 · ortak, NO ve NC kontak', ['timer', 'tno', 'tnc'], 'gecikmeli'],
    [1, 'role', 'Ara röle', 'Bobin üzerinden yardımcı kontakları değiştirerek kumanda zincirine bir kademe ekler.', 'A1–A2 · NO · NC', ['relay', 'no', 'nc'], 'rolemuhur'],
    [1, 'kumanda-butonlari', 'Start ve Stop butonları', 'Start normalde açık, Stop normalde kapalı kontakla modellenir. Bırakınca normal konuma döner.', '13–14 NO · 21–22 NC', ['btnNO', 'btnNC'], 'muhurleme'],
    [1, 'acil-stop-butonu', 'Acil stop butonu', 'Basıldığında NC kontak açılır ve elle çözülene kadar açık kalır.', 'NC kontak', ['estop'], 'acilstop'],
    [1, 'sinyal-lambasi', 'Sinyal lambası', 'Uçları arasında yeterli gerilim oluştuğunda durum göstergesi yanar.', 'X1–X2', ['lamp'], 'temel'],
    [1, 'secici-anahtar', 'Seçici anahtar', 'El ve otomatik gibi konumlar arasında geçiş yapar. Kontaklara aynı seçici etiketi verilir.', 'I–0–II konumları, NO kontak çiftleri', ['sel1', 'sel2'], 'secici'],
    [1, 'pako-salter', 'Pako şalter', 'Elle çevrilen kam, seçilen konuma göre kontakları açıp kapatır.', 'Terminal düzeni modele göre değişir', [], 'secici'],
    [2, 'limit-switch', 'Sınır anahtarı', 'Mekanik hareket sınırına gelince NO ve NC kontaklar konum değiştirir.', 'Ortak · NO · NC', ['ls', 'lsnc'], 'garaj'],
    [2, 'enduktif-sensor', 'Endüktif sensör', 'Metali temassız algılar. Kumandada algılama kontağı, PLC görünümünde sensör girişi üzerinden denenebilir.', 'Besleme +/− · çıkış', ['ls:prox', 'lsnc:prox'], 'proxkapi'],
    [2, 'kapasitif-sensor', 'Kapasitif sensör', 'Yakındaki malzeme kapasitansı değiştirince çıkış verir. Kuru kontaklı bir arayüz üzerinden modellenebilir.', 'Besleme +/− · çıkış', ['ls:cap', 'lsnc:cap'], 'plc'],
    [2, 'flator', 'Flatör (şamandıra)', 'Seviye değiştikçe konum değiştirir ve bağlı kontağı açar veya kapatır.', 'Ortak · NO · NC', ['ls:float', 'lsnc:float'], 'depo'],
    [2, 'sivi-seviye-rolesi', 'Sıvı seviye rölesi', 'Elektrotların algıladığı seviyeye göre pompayı başlatır veya durdurur.', 'Ortak, alt ve üst elektrot · NO/NC çıkış', [], 'srrnc'],
    [0, 'ac-dc-donusturucu', '24 V DC güç kaynağı', 'PLC ve sensörlerin düşük gerilimli beslemesini sağlar.', 'L/N/PE giriş · +24 V / 0 V çıkış', [], 'plc'],
    [0, 'kumanda-trafosu', 'Kumanda trafosu', 'Elektromanyetik indüksiyonla AC gerilimi değiştirir. Örnek, motor yol vermede kullanılan ayrı bir trafo türünü gösterir.', 'Primer · sekonder', [], 'ototrafo'],
    [3, 'asenkron-motor', 'Üç fazlı asenkron motor', 'Üç faz ve kontaktör üzerinden beslenir. Güç devresindeki bağlantı ve termik, motor modelinde izlenir.', 'U1 · V1 · W1 · PE', [], 'kontaktor'],
    [3, 'tek-fazli-motor', 'Tek fazlı motor', 'Tek fazlı AC beslemeyle çalışır. Yardımcı sargı devresi motor tipine bağlıdır.', 'L · N · PE', [], 'sc-motor3'],
    [3, 'dahlander-motor', 'Dahlander motor', 'Sargı bağlantısı değiştirilerek iki sabit hız elde edilir.', '1U/1V/1W ve 2U/2V/2W', [], 'dahlander'],
    [0, 'klemens', 'Klemens', 'Saha ve pano iletkenlerinin birleşme noktasıdır. Pano görünümü şemadaki saha bağlantılarından klemensleri üretir.', 'Bağlı iletkenler aynı potansiyeli paylaşır', [], 'muhurleme'],
    [4, 'plc', 'PLC', 'Girişleri okur, Ladder programını tarar ve çıkışları günceller.', 'I girişleri · Q çıkışları · besleme', [], 'plc'],
    [4, 'hmi', 'HMI (operatör paneli)', 'Operatör komutlarını PLC etiketlerine yazar ve süreç değerlerini gösterir.', 'Besleme · haberleşme', [], 'sc-hmisay'],
    [3, 'frekans-surucusu', 'Frekans sürücüsü', 'Motorun besleme frekansını değiştirerek hızını ayarlar. PanoLab’ın Sürücü modülünde çalışır.', 'L1/L2/L3 · U/V/W · sayısal ve analog girişler', [], 'vfd'],
    [3, 'selenoid-valf', 'Selenoid valf', 'Bobin enerjilenince valf konum değiştirir. Kumanda şemasında elektrik bobini yük olarak çalışır.', 'A1–A2', ['solenoid'], 'sc-saha-tersyikama'],
    [4, 'gunes-paneli', 'Güneş paneli (PV)', 'Işınım altında DC elektrik üretir. Bir dizinin gerilimi seri modüllere göre değişir.', 'DC+ · DC−', [], 'ges'],
    [4, 'sebeke-baglantili-inverter', 'Şebeke bağlantılı inverter', 'PV dizisinden gelen DC’yi şebekeyle uyumlu AC’ye çevirir.', 'MPPT girişleri · AC çıkış · PE', [], 'ges'],
    [4, 'dc-ayirici', 'DC ayırıcı', 'PV dizisini inverter girişinden ayırır.', 'DC+ ve DC− giriş/çıkış', [], 'ges'],
    [4, 'parafudr', 'Parafudr', 'Kısa süreli aşırı gerilim darbelerini sınırlar.', 'Sisteme göre L/N veya DC uçları · PE', [], 'ges'],
    [4, 'cift-yonlu-sayac', 'Çift yönlü sayaç', 'Şebekeden çekilen ve şebekeye verilen enerjiyi ayrı ölçer.', 'Şebeke · tesis bağlantısı', [], 'ges']
  ].map(([group, id, name, description, pins, tools, example]) => ({ group, id, name, description, pins, tools, example }));

  const toolNames = {
    coil: 'Bobin', relay: 'Röle bobini', no: 'NO kontak', nc: 'NC kontak', th: 'Termik NC', thno: 'Termik NO',
    'ls:prox': 'Endüktif NO', 'lsnc:prox': 'Endüktif NC', 'ls:cap': 'Kapasitif NO', 'lsnc:cap': 'Kapasitif NC',
    'ls:float': 'Flatör NO', 'lsnc:float': 'Flatör NC', ls: 'Sınır NO', lsnc: 'Sınır NC'
  };
  function example(id) {
    if (id.startsWith('sc-')) { root.App.go('plc'); root.PLC.pickProg(id); }
    else if (['plc', 'vfd', 'ges'].includes(id)) root.App.go(id);
    else root.Lab.openPreset(id);
  }

  function browse({ insert } = {}) {
    const search = h('input', { type: 'search', placeholder: 'Eleman veya uç ara', 'aria-label': 'Devre elemanı ara' });
    const group = h('select', { 'aria-label': 'Eleman grubu' }, h('option', { value: '' }, 'Tüm gruplar'),
      groups.map((name, i) => h('option', { value: i }, name)));
    const grid = h('div', { class: 'component-grid' });
    const body = h('div', { class: 'component-browser' }, h('div', { class: 'row wrap component-filters' }, search, group), grid);
    const normalized = value => value.toLocaleLowerCase('tr').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ı/g, 'i');
    let close;
    const render = () => {
      const query = normalized(search.value).trim().split(/\s+/).filter(Boolean);
      const results = entries.filter(entry => (group.value === '' || +group.value === entry.group)
        && query.every(token => normalized(entry.name + ' ' + entry.pins).includes(token)));
      grid.replaceChildren(...results.map(entry => {
        const photo = photos[entry.id];
        const src = 'https://www.coilpath.app/malzemeler/' + entry.id + '/';
        const action = fn => () => { close(); fn(); };
        const external = (label, href) => h('a', { href, target: '_blank', rel: 'noopener noreferrer' }, label);
        const credit = photo ? [
          external(photo.author, photo.source), ' · ', external(photo.license, photo.licenseURL)
        ] : [];
        const preview = photo?.data
          ? h('figure', { class: 'component-photo' }, h('img', { src: photo.data, alt: entry.name + ' ürün örneği', loading: 'lazy' }),
            h('figcaption', null, credit, photo.changed ? ' · küçültüldü' : ''))
          : photo ? h('div', { class: 'component-photo component-photo-link' },
            external('Ürün fotoğrafını aç', photo.imageURL || photo.source),
            h('small', null, credit))
          : manufacturer[entry.id] ? h('div', { class: 'component-photo component-photo-link' },
            external('Üretici görselini aç', manufacturer[entry.id])) : null;
        return h('article', { class: 'component-card' }, preview,
          h('div', { class: 'component-text' },
            h('h3', null, entry.name), h('p', null, entry.description),
            h('p', { class: 'component-pins' }, entry.pins),
            h('div', { class: 'row wrap' }, entry.tools.map(tool => h('button', {
              class: 'btn small', onclick: action(() => insert ? insert(tool) : root.Lab.newCircuit(tool))
            }, (insert ? '' : 'Çizime ekle · ') + (toolNames[tool] || root.PL.TYPES[tool].label))),
            h('button', { class: 'btn small', onclick: action(() => example(entry.example)) }, 'Örneği aç'),
            h('a', { class: 'small', href: src, target: '_blank', rel: 'noopener noreferrer' }, 'Kaynak'))));
      }));
      if (!results.length) grid.append(h('p', { class: 'muted' }, 'Eşleşen eleman bulunamadı.'));
    };
    ({ close } = modal('Devre elemanları', body, [{ label: 'Kapat' }]));
    search.addEventListener('input', render);
    group.addEventListener('change', render);
    render();
    search.focus();
  }

  function inspect(circuit) {
    const PL = root.PL;
    const notes = [];
    const parts = circuit.parts;
    const wireAt = new Set(circuit.wires.flatMap(w => [PL.key(w.x1, w.y1), PL.key(w.x2, w.y2)]));
    const sockets = new Map();
    for (const part of parts) for (const pt of PL.terminals(part)) {
      const key = PL.key(...pt);
      sockets.set(key, (sockets.get(key) || 0) + 1);
    }
    const validRefs = { no: 'coil', nc: 'coil', tno: 'timer', tnc: 'timer' };
    const unlinked = parts.filter(p => PL.terminals(p).some(pt => {
      const key = PL.key(...pt);
      return !wireAt.has(key) && sockets.get(key) < 2;
    }));
    const badRefs = parts.filter(p => validRefs[p.t] && !parts.some(q =>
      q.name === p.ref && (q.t === validRefs[p.t] || (q.t === 'relay' && validRefs[p.t] === 'coil'))));
    const loads = parts.filter(p => PL.TYPES[p.t].load);
    if (!loads.length) notes.push('Devreye bobin, lamba veya başka bir yük yerleştirin.');
    const phases = new Set(parts.filter(p => p.t === 'L').map(p => {
      const match = /^L([23])/i.exec(p.name || '');
      return match ? match[1] : '1';
    }));
    const hasSupply = phases.size > 0 && (parts.some(p => p.t === 'N') || phases.size > 1);
    if (!hasSupply) notes.push('Besleme için faz ve nötr ya da iki ayrı faz gerekir.');
    if (unlinked.length) notes.push('Bağlantısı açık uçlar var · ' + [...new Set(unlinked.map(p => p.name || p.ref || PL.TYPES[p.t].label))].join(', '));
    if (hasSupply) {
      const trial = new PL.Sim(JSON.parse(JSON.stringify(circuit)));
      if (trial.supplyDead || Object.values(trial.blown).some(Boolean))
        notes.push('Başlangıç kontak konumunda besleme uçları arasında kısa devre algılandı.');
    }
    if (badRefs.length) notes.push('Bobin veya zaman rölesi karşılığı bulunamadı · ' + [...new Set(badRefs.map(p => p.ref || PL.TYPES[p.t].label))].join(', '));
    const relayNames = loads.filter(p => ['coil', 'relay', 'timer'].includes(p.t)).map(p => p.name).filter(Boolean);
    if (new Set(relayNames).size < relayNames.length) notes.push('Her bobin ve zaman rölesi için ayrı bir eleman etiketi kullanın.');
    return notes;
  }

  root.Components = { browse, entries, inspect };
})(window);
