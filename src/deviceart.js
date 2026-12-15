/* PanoLab cihaz gövdeleri — katalog ve pano için ortak SVG çizimleri. */
(function (PL) {
  'use strict';
  const box = (x, y, w, h, fill, r = 4) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}" stroke="#29343a" stroke-width="1.5"/>`;
  const circle = (x, y, r, fill, cls = '') => `<circle class="${cls}" cx="${x}" cy="${y}" r="${r}" fill="${fill}" stroke="#29343a" stroke-width="1.5"/>`;
  const line = (d, color = '#59676f', w = 2) => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
  const label = (x, y, text, color = '#eaf0ef') => `<text x="${x}" y="${y}" fill="${color}" text-anchor="middle" font-family="system-ui,sans-serif" font-weight="700" font-size="8">${text}</text>`;
  const screws = (xs, y) => xs.map(x => circle(x, y, 5, '#c5c9c2') + line(`M${x - 3} ${y + 3}l6 -6`, '#465058', 1.3)).join('');
  const caseBox = (title, center = '', color = '#414f57') => box(14, 5, 68, 86, color)
    + '<g class="art-connector">' + box(20, 11, 56, 15, '#2d393f', 2) + screws([30, 48, 66], 19)
    + box(20, 70, 56, 15, '#2d393f', 2) + screws([30, 48, 66], 78) + '</g>'
    + label(48, 65, title) + center;
  const window = (text) => box(28, 32, 40, 19, '#233238', 2) + label(48, 45, text, '#a6e8bb');
  const knob = () => circle(48, 43, 13, '#273239') + line('M48 43l6 -8', '#e1e6e1', 3);
  const lever = () => box(35, 30, 26, 25, '#273239')
    + '<g class="device-off">' + box(38, 40, 20, 12, '#758590') + label(48, 49, '0') + '</g>'
    + '<g class="device-on">' + box(38, 32, 20, 12, '#537865') + label(48, 41, 'I') + '</g>';
  const light = color => circle(48, 46, 29, '#6d7a81') + circle(48, 46, 24, color, 'device-lens')
    + line('M33 43q2 -10 13 -12', '#e6eeee', 2);
  const sensor = (cap = false) => box(16, 35, 52, 23, '#a1adb1', 4)
    + line('M21 38v17m7-17v17m7-17v17m7-17v17m7-17v17m7-17v17')
    + box(65, 35, 12, 23, cap ? '#31758b' : '#b3743d', 2) + line('M16 46H8', '#28373d', 4);
  const motor = labelText => box(14, 35, 55, 35, '#617784', 7) + box(65, 38, 21, 29, '#3a4d58', 8)
    + box(23, 25, 27, 15, '#52636e') + line('M8 52h10M18 71h59M18 42h42m-42 7h42m-42 7h42m-42 7h42', '#293d49', 3)
    + label(41, 83, labelText, '#34434a');

  const views = {
    'kontaktor': () => caseBox('KONTAKTÖR', box(32, 33, 32, 23, '#24333a') + box(37, 37, 22, 12, '#9caab0') + circle(62, 55, 3, '#344045', 'device-indicator')),
    'termik-role': () => caseBox('TERMİK', circle(39, 42, 9, '#a9b8bd') + line('M39 42l3 -5') + box(55, 36, 12, 12, '#bf474a')),
    'motor-koruma-salteri': () => caseBox('MKS', knob()),
    'otomat-sigorta': () => caseBox('OTOMAT', lever(), '#617079'),
    'kartus-sigorta': () => caseBox('SİGORTA', box(42, 30, 12, 24, '#deded3') + line('M42 32h12M42 52h12')),
    'termik-manyetik-salter': () => caseBox('TMŞ', lever()),
    'kacak-akim-rolesi': () => caseBox('RCD', lever() + circle(69, 39, 5, '#bd8646')),
    'faz-koruma-rolesi': () => caseBox('FAZ', [36, 48, 60].map(x => circle(x, 43, 4, '#79a88f')).join('')),
    'zaman-rolesi': () => caseBox('ZAMAN', knob() + circle(68, 42, 4, '#547265', 'device-indicator')),
    'role': () => caseBox('RÖLE', box(29, 30, 38, 28, '#718895') + line('M36 40q4 -8 8 0t8 0t8 0m-24 9h20', '#d6a972') + circle(62, 53, 3, '#375547', 'device-indicator')),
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
    'ac-dc-donusturucu': () => caseBox('DC', window('24 V')),
    'kumanda-trafosu': () => caseBox('TRAFO', line('M34 34q10 0 0 5t0 5t0 5m28-15q-10 0 0 5t0 5t0 5m-16-16v18m5-18v18', '#d0ad76')),
    'asenkron-motor': () => motor('3~'), 'tek-fazli-motor': () => motor('1~'), 'dahlander-motor': () => motor('2 HIZ'),
    'klemens': () => caseBox('X', box(30, 33, 36, 22, '#c8d0cf') + screws([40, 56], 44), '#6f8189'),
    'plc': () => caseBox('PLC', window('I / Q')),
    'hmi': () => box(10, 19, 76, 55, '#4f626d') + box(18, 26, 58, 36, '#18323b') + line('M27 49l10 -8 12 6 11 -13', '#7cccb2') + circle(74, 67, 2, '#8cbd9d'),
    'frekans-surucusu': () => caseBox('SÜRÜCÜ', window('50 Hz')),
    'selenoid-valf': () => box(15, 52, 66, 20, '#929fa4') + box(28, 26, 34, 29, '#344d5e') + box(61, 31, 12, 14, '#667985') + screws([23, 73], 62) + circle(46, 40, 4, '#4a676d', 'device-indicator'),
    'gunes-paneli': () => box(13, 14, 70, 65, '#325267', 2) + line('M15 35h66m-66 22h66M36 16v61m24-61v61', '#91aebc'),
    'sebeke-baglantili-inverter': () => caseBox('PV / AC', window('MPPT')),
    'dc-ayirici': () => caseBox('DC', lever()),
    'parafudr': () => caseBox('SPD', window('OK')),
    'cift-yonlu-sayac': () => caseBox('kWh', window('↔'))
  };

  function svg(id, x, y, width, height, options = {}) {
    const draw = views[id];
    if (!draw) return '';
    return `<svg class="device-art" data-device-art="${id}" x="${x}" y="${y}" width="${width}" height="${height}" viewBox="0 0 96 96" aria-hidden="true">${draw(options)}</svg>`;
  }

  const rail = {
    contactor: 'kontaktor', timer: 'zaman-rolesi', thermal: 'termik-role',
    mcb1: 'otomat-sigorta', mcb3: 'otomat-sigorta', lamp: 'sinyal-lambasi'
  };
  function field(device) {
    if (device.solenoid) return 'selenoid-valf';
    if (device.estop) return 'acil-stop-butonu';
    if (device.sel || device.sw) return 'secici-anahtar';
    if (device.ls) return { prox: 'enduktif-sensor', cap: 'kapasitif-sensor', float: 'flator' }[device.kind] || 'limit-switch';
    if (device.socket || device.lamp) return '';
    return 'kumanda-butonlari';
  }

  PL.DeviceArt = { svg, field, rail: device => device.auxRelay ? 'role' : device.horn ? '' : rail[device.kind] };
})(window.PL);
