/* PanoLab cihaz gövdeleri — katalog ve pano için ortak SVG çizimleri. */
(function (PL) {
  'use strict';
  const shades = {
    charcoal: ['#798284', '#4f595c', '#2b3032'],
    pale: ['#e4e6e1', '#bfc5bf', '#89918d'],
    steel: ['#eef0ea', '#a8afab', '#555e5e'],
    inset: ['#1d2528', '#323d42', '#525e63'],
    chrome: ['#f7f8ee', '#aeb6af', '#555f5c'],
    smoked: ['#aab9ba', '#69797d', '#394a50'],
    copper: ['#d1a170', '#997347', '#67442d']
  };
  const paint = name => `url(#equipment-${name})`;
  const defs = Object.entries(shades).map(([id, colors]) =>
    `<linearGradient id="equipment-${id}" x2="0" y2="100%"><stop stop-color="${colors[0]}"/><stop offset=".48" stop-color="${colors[1]}"/><stop offset="1" stop-color="${colors[2]}"/></linearGradient>`
  ).join('') + '<radialGradient id="equipment-reflection" cx=".34" cy=".27" r=".78"><stop stop-color="#fff" stop-opacity=".58"/><stop offset=".48" stop-color="#fff" stop-opacity=".05"/><stop offset="1" stop-color="#10191d" stop-opacity=".48"/></radialGradient>';

  const box = (x, y, w, h, fill, r = 4) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}" stroke="#29343a" stroke-width="1.1"/>`;
  const circle = (x, y, r, fill, cls = '') => `<circle class="${cls}" cx="${x}" cy="${y}" r="${r}" fill="${fill}" stroke="#29343a" stroke-width="1.1"/>`;
  const line = (d, color = '#59676f', w = 2) => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
  const label = (x, y, text, color = '#eaf0ef', size = 7) => `<text x="${x}" y="${y}" fill="${color}" text-anchor="middle" font-family="system-ui,sans-serif" font-weight="700" font-size="${size}">${text}</text>`;
  const screws = (xs, y) => xs.map(x => circle(x + .5, y + .8, 6, '#252e2e')
    + circle(x, y, 4.6, paint('chrome'))
    + line(`M${x - 2.5} ${y - 2.5}l5 5m-5 0l5 -5`, '#454d4a', 1.25)).join('');
  const recess = (x, y, w, h) => box(x, y, w, h, paint('inset'), 2)
    + line(`M${x + 2} ${y + h - 1}h${w - 4}`, '#a9afaa', .65);
  function caseBox(title, center = '', lightCase = false) {
    return box(16, 7, 67, 85, '#384143', 4)
      + box(14, 4, 67, 85, paint(lightCase ? 'pale' : 'charcoal'), 4)
      + line('M18 8H76M16 13V84', '#d8ddd7', .65)
      + line('M79 9V86H19', '#252d2e', 1)
      + '<g class="art-connector">' + recess(20, 10, 55, 16) + screws([29, 47, 65], 18)
      + recess(20, 69, 55, 16) + screws([29, 47, 65], 77) + '</g>'
      + line('M17 28H78m-61 37H78', '#343e41', .85)
      + label(47, 62, title, lightCase ? '#293433' : '#f1f3ed') + center;
  }
  const window = (text) => recess(28, 32, 40, 19) + label(48, 45, text, '#a6e8bb');
  const knob = () => circle(48, 43, 13, paint('inset')) + line('M48 43l6 -8', '#e1e6e1', 3);
  const lever = () => box(35, 30, 26, 25, '#273239')
    + '<g class="device-off">' + box(38, 40, 20, 12, '#758590') + label(48, 49, '0') + '</g>'
    + '<g class="device-on">' + box(38, 32, 20, 12, '#537865') + label(48, 41, 'I') + '</g>';
  const light = color => circle(49, 48, 29, '#283232') + circle(48, 46, 29, paint('steel'))
    + circle(48, 46, 25.5, '#303d3d') + circle(48, 46, 23, color, 'device-lens')
    + circle(48, 46, 22.7, paint('reflection')) + line('M33 42q3 -9 11 -12', '#e6eeee', 1.35);
  function sensor(cap = false) {
    const threads = Array.from({ length: 12 }, (_, i) => line(`M${24 + i * 3} 38l-3 17`, i % 2 ? '#667275' : '#c6cdc7', .65)).join('');
    return line('M24 46H7', '#273235', 6)
      + box(14, 38, 13, 16, paint('charcoal'), 2)
      + box(23, 35, 47, 22, paint('steel'), 3) + threads
      + `<path d="M24 35h8l3 5v12l-3 5h-8l-3-5V40Z" fill="${paint('chrome')}" stroke="#3b494a"/>`
      + `<path d="M52 35h8l3 5v12l-3 5h-8l-3-5V40Z" fill="${paint('chrome')}" stroke="#3b494a"/>`
      + box(66, 35, 10, 22, cap ? '#417783' : '#a6713e', 2) + line('M68 37H74', '#d4dad2', 1)
      + circle(29, 45, 2, '#60796b', 'device-indicator');
  }
  function relay({ connectors = true }) {
    const coils = Array.from({ length: 7 }, (_, i) => line(`M${27 + 2 * i} 45v16`, i % 2 ? '#a46d42' : '#d0a579', .8)).join('');
    const contacts = [48, 57, 66].map(x => line(`M${x} 45v14l-3 6m3 0v4`, '#e1dfc4', 1.3)).join('');
    return box(19, 11, 62, 78, '#20292c', 5) + box(16, 8, 62, 78, paint('charcoal'), 5)
      + box(19, 12, 56, 58, paint('smoked'), 4)
      + line('M22 16H72M21 18v45', '#d4e0db', .9)
      + box(24, 43, 20, 20, paint('copper'), 2) + coils + contacts
      + box(25, 22, 44, 12, paint('inset'), 2) + label(47, 30, 'ARA RÖLE', '#e5eae3', 6)
      + circle(66, 54, 3, '#536858', 'device-indicator')
      + (connectors ? recess(20, 71, 54, 13) + screws([29, 47, 65], 78) : label(47, 80, 'A1              A2', '#d2dad0', 6));
  }
  function valve() {
    return box(14, 55, 71, 19, '#303a3a', 4) + box(12, 52, 71, 18, paint('steel'), 4)
      + box(10, 55, 12, 11, paint('chrome'), 2) + box(74, 55, 12, 11, paint('chrome'), 2)
      + screws([29, 67], 61) + label(48, 65, 'A', '#30393a', 6)
      + box(28, 28, 35, 26, paint('charcoal'), 4) + line('M31 30H59m-27 2v17', '#a7aeaa', .85)
      + box(59, 32, 14, 15, paint('smoked'), 3) + box(70, 36, 10, 7, paint('inset'), 2)
      + recess(33, 34, 23, 13) + circle(39, 40, 2.7, '#566b60', 'device-indicator')
      + label(48, 43, 'Y', '#e5eae3', 6);
  }
  function powerSupply() {
    const slots = [18, 23, 28, 33, 38, 43].map(y => line(`M23 ${y}h15`, '#3a4548', 2)).join('');
    return box(19, 6, 61, 85, '#465052', 3)
      + box(16, 4, 61, 85, paint('pale'), 3) + box(19, 10, 54, 48, paint('steel'), 2) + slots
      + box(42, 14, 27, 39, '#d5dad3', 1) + label(55, 24, '24 V DC', '#293735', 5)
      + circle(62, 35, 3, '#749b72', 'device-indicator') + label(55, 47, 'L  N  PE', '#3c4543', 4.5)
      + recess(21, 62, 50, 19) + screws([30, 46, 61], 70);
  }
  function drive() {
    const ribs = [22, 28, 34, 40, 46, 52].map(y => line(`M58 ${y}h14`, '#293234', 2.4)).join('');
    return box(17, 6, 64, 85, '#252c2d')
      + box(13, 4, 64, 84, paint('charcoal')) + ribs
      + box(18, 14, 35, 46, paint('steel'), 2)
      + recess(22, 19, 27, 14) + label(35.5, 29, '50.0', '#bee2ad', 7)
      + box(23, 38, 10, 7, '#abb4ad', 1) + box(37, 38, 10, 7, '#abb4ad', 1)
      + circle(28, 52, 3.5, '#6e9c75') + circle(42, 52, 3.5, '#aa665f')
      + recess(19, 68, 51, 13) + screws([27, 40, 54, 64], 74);
  }
  function meter() {
    return box(16, 7, 66, 84, '#555f5f', 4) + box(13, 4, 66, 84, paint('pale'), 4)
      + label(44, 19, 'kWh', '#3b4a48') + recess(19, 25, 53, 23)
      + box(22, 28, 47, 16, '#a9b9a0', 1) + label(45, 39, '00213.4', '#28372d', 8)
      + circle(63, 55, 3, '#667f73', 'device-indicator') + line('M25 55h11m-11 6h17', '#586561', 1.2)
      + recess(18, 68, 55, 14) + screws([26, 38, 51, 64], 75);
  }
  const motor = labelText => box(14, 35, 55, 35, '#617784', 7) + box(65, 38, 21, 29, '#3a4d58', 8)
    + box(23, 25, 27, 15, '#52636e') + line('M8 52h10M18 71h59M18 42h42m-42 7h42m-42 7h42m-42 7h42', '#293d49', 3)
    + label(41, 83, labelText, '#34434a');

  const views = {
    'kontaktor': () => caseBox('KONTAKTÖR', box(32, 33, 32, 23, '#24333a') + box(37, 37, 22, 12, '#9caab0') + circle(62, 55, 3, '#344045', 'device-indicator')),
    'termik-role': () => caseBox('TERMİK', circle(39, 42, 9, '#a9b8bd') + line('M39 42l3 -5') + box(55, 36, 12, 12, '#bf474a')),
    'motor-koruma-salteri': () => caseBox('MKS', knob()),
    'otomat-sigorta': () => caseBox('OTOMAT', lever(), true),
    'kartus-sigorta': () => caseBox('SİGORTA', box(42, 30, 12, 24, '#deded3') + line('M42 32h12M42 52h12')),
    'termik-manyetik-salter': () => caseBox('TMŞ', lever()),
    'kacak-akim-rolesi': () => caseBox('RCD', lever() + circle(69, 39, 5, '#bd8646')),
    'faz-koruma-rolesi': () => caseBox('FAZ', [36, 48, 60].map(x => circle(x, 43, 4, '#79a88f')).join('')),
    'zaman-rolesi': () => caseBox('ZAMAN', knob() + circle(68, 42, 4, '#547265', 'device-indicator')),
    'role': relay,
    'kumanda-butonlari': opt => light(opt.stop ? '#bd4946' : '#348e64'),
    'acil-stop-butonu': () => box(14, 12, 68, 68, '#d6ad43', 7) + light('#c73539') + label(48, 49, 'STOP'),
    'sinyal-lambasi': opt => light(opt.color || '#539971'),
    'secici-anahtar': () => circle(48, 46, 28, '#75838a') + circle(48, 46, 22, '#303c43') + box(42, 28, 12, 36, '#bbc5c7') + label(48, 13, 'I · 0 · II', '#31444d'),
    'pako-salter': () => caseBox('PAKO', knob()),
    'limit-switch': () => box(24, 42, 48, 35, '#546970') + line('M44 44l24 -20', '#485862', 5) + circle(70, 21, 7, '#a4b1b5') + screws([38, 58], 61),
    'enduktif-sensor': () => sensor(),
    'kapasitif-sensor': () => sensor(true),
    'flator': () => line('M10 35h20q12 0 17 17', '#313e43', 5) + `<ellipse cx="64" cy="57" rx="21" ry="15" fill="#c2a246" stroke="#726032" stroke-width="2"/>`,
    'sivi-seviye-rolesi': () => caseBox('SEVİYE', line('M30 36v16m18-19v19m18-13v13', '#c9ba85', 3)),
    'ac-dc-donusturucu': powerSupply,
    'kumanda-trafosu': () => caseBox('TRAFO', line('M34 34q10 0 0 5t0 5t0 5m28-15q-10 0 0 5t0 5t0 5m-16-16v18m5-18v18', '#d0ad76')),
    'asenkron-motor': () => motor('3~'), 'tek-fazli-motor': () => motor('1~'), 'dahlander-motor': () => motor('2 HIZ'),
    'klemens': () => caseBox('X', box(30, 33, 36, 22, '#c8d0cf') + screws([40, 56], 44), true),
    'plc': () => caseBox('PLC', window('I / Q')),
    'hmi': () => box(10, 19, 76, 55, '#4f626d') + box(18, 26, 58, 36, '#18323b') + line('M27 49l10 -8 12 6 11 -13', '#7cccb2') + circle(74, 67, 2, '#8cbd9d'),
    'frekans-surucusu': drive,
    'selenoid-valf': valve,
    'gunes-paneli': () => box(13, 14, 70, 65, '#325267', 2) + line('M15 35h66m-66 22h66M36 16v61m24-61v61', '#91aebc'),
    'sebeke-baglantili-inverter': () => caseBox('PV / AC', window('MPPT')),
    'dc-ayirici': () => caseBox('DC', lever()),
    'parafudr': () => caseBox('SPD', window('OK')),
    'cift-yonlu-sayac': meter
  };

  function svg(id, x, y, width, height, options = {}) {
    const draw = views[id];
    if (!draw) return '';
    return `<svg class="device-art" data-device-art="${id}" x="${x}" y="${y}" width="${width}" height="${height}" viewBox="0 0 96 96" aria-hidden="true">${draw(options)}</svg>`;
  }

  PL.DeviceArt = { svg, defs };
})(window.PL);
