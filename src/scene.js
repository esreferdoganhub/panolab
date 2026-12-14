/* PanoLab — hareketli sahneler: motorla çalışan yük ve onu algılayan sınır anahtarları */
(function (root) {
  'use strict';
  const PL = root.PL;

  /* Garaj kapısı: motor ileri = kapı açılır (yukarı), geri = kapanır. Üstte ve altta sınır anahtarı. */
  function doorSvg(tag) {
    const slats = Array.from({ length: 9 }, (_, i) => `<rect class="slat" x="30" y="${(44 + i * 15.8).toFixed(1)}" width="180" height="15.8" rx="1.5"/><path class="slat-l" d="M36 ${(52 + i * 15.8).toFixed(1)}h168"/>`).join('');
    return `<svg viewBox="0 0 280 210" class="door-svg" role="img" aria-label="Garaj kapısı sahnesi">
      <rect class="sky" x="0" y="0" width="280" height="186"/>
      <rect class="wall" x="0" y="20" width="240" height="166"/>
      <rect class="hole" x="30" y="44" width="180" height="142"/>
      <g class="car"><path d="M62 172 q8-22 30-24 h46 q18 1 30 24 z" /><rect x="52" y="168" width="136" height="10" rx="4"/><circle cx="82" cy="178" r="8"/><circle cx="160" cy="178" r="8"/></g>
      <clipPath id="door-clip"><rect x="30" y="44" width="180" height="142"/></clipPath>
      <g clip-path="url(#door-clip)"><g class="door-panel">${slats}<rect class="handle" x="108" y="172" width="24" height="5" rx="2"/></g></g>
      <rect class="ground" x="0" y="186" width="280" height="24"/>
      <rect class="rail" x="26" y="40" width="4" height="146"/><rect class="rail" x="210" y="40" width="4" height="146"/>
      <g class="gmotor"><rect x="150" y="22" width="58" height="18" rx="3"/><text x="179" y="34.5" text-anchor="middle">-M1</text></g>
      <g class="lsw up" data-l="up"><rect x="218" y="40" width="22" height="16" rx="2"/><path class="lever" d="M218 50 l-10 -4"/><circle class="roller" cx="207" cy="45.5" r="3"/><text x="246" y="52">${tag.up}</text></g>
      <g class="lsw dn" data-l="down"><rect x="218" y="168" width="22" height="16" rx="2"/><path class="lever" d="M218 174 l-10 4"/><circle class="roller" cx="207" cy="178.5" r="3"/><text x="246" y="180">${tag.down}</text></g>
      <path class="cam" d="M206 0h6v6h-6z"/>
      <text class="pct" x="120" y="16" text-anchor="middle">Kapalı</text>
    </svg>`;
  }

  /* Su deposu: pompa (-M1) suyu basar, musluk suyu harcar; alt ve üst şamandıra seviyeyi algılar */
  const TK = { x: 70, y: 34, w: 120, h: 146 };
  const lvY = l => TK.y + TK.h * (1 - l);
  function tankSvg(sc, tag) {
    const lo = sc.lowAt != null ? sc.lowAt : 0.25, hi = sc.highAt != null ? sc.highAt : 0.85;
    const fl = (cls, l, name) => `<g class="flt ${cls}"><path class="rod" d="M170 ${TK.y}V${lvY(l)}"/><g class="fb" style="transform-origin:170px ${lvY(l)}px"><path class="cord" d="M170 ${lvY(l)}v8"/><rect x="163" y="${lvY(l) + 7}" width="14" height="9" rx="4.5"/></g><path class="mark" d="M${TK.x + TK.w} ${lvY(l)}h10"/><text x="${TK.x + TK.w + 13}" y="${lvY(l) + 4}">${name}</text></g>`;
    return `<svg viewBox="0 0 280 210" class="tank-svg" role="img" aria-label="Su deposu sahnesi">
      <rect class="bg" x="0" y="0" width="280" height="210"/>
      <rect class="ground" x="0" y="190" width="280" height="20"/>
      <path class="pipe" d="M34 186V20H120V${TK.y + 4}"/><path class="pipe-in" d="M34 186V20H120V${TK.y + 4}"/>
      <clipPath id="tk-clip"><rect x="${TK.x}" y="${TK.y}" width="${TK.w}" height="${TK.h}"/></clipPath>
      <g clip-path="url(#tk-clip)"><rect class="water" x="${TK.x}" y="${TK.y}" width="${TK.w}" height="${TK.h}"/><path class="wave" d="M${TK.x} 0q10 -4 20 0t20 0t20 0t20 0t20 0t20 0v6h-120z"/></g>
      <path class="jet" d="M120 ${TK.y + 4}V${TK.y + 30}"/>
      <rect class="tank" x="${TK.x}" y="${TK.y}" width="${TK.w}" height="${TK.h}" rx="4"/>
      ${fl('hi', hi, '-' + tag(sc.high))}${fl('lo', lo, '-' + tag(sc.low))}
      <g class="pump"><circle cx="34" cy="176" r="14"/><g class="imp" style="transform-origin:34px 176px"><path d="M34 166v20M24 176h20M27 169l14 14M41 169l-14 14"/></g><text x="34" y="205" text-anchor="middle">-M1 pompa</text></g>
      <path class="pipe" d="M${TK.x + TK.w - 20} ${TK.y + TK.h}V188H236V176"/><path class="pipe-in out" d="M${TK.x + TK.w - 20} ${TK.y + TK.h}V188H236V176"/>
      <g class="tap" data-tap="1"><rect x="226" y="160" width="20" height="16" rx="3"/><rect class="hd" x="222" y="152" width="28" height="6" rx="3"/><text x="236" y="203" text-anchor="middle">Musluk</text></g>
      <path class="drop" d="M236 178v12"/>
      <text class="pct" x="130" y="18" text-anchor="middle"></text>
    </svg>`;
  }

  /* Hava tankı: kompresör (-M1) basınç üretir, tüketim vanası basıncı düşürür; basınç şalteri tank basıncını algılar */
  const AT = { x: 78, y: 96, w: 156, h: 74 };
  const lvA = l => AT.y + AT.h * (1 - l);
  function airSvg(sc, tag) {
    const hi = sc.highAt != null ? sc.highAt : 0.8;
    const sw = (cls, name) => `<g class="flt ${cls}"><rect class="psw" x="236" y="${cls === 'hi' ? 56 : 76}" width="20" height="16" rx="2"/><text class="pswt" x="246" y="${cls === 'hi' ? 67.5 : 87.5}" text-anchor="middle">P</text><path class="rod" d="M236 ${cls === 'hi' ? 64 : 84}H226"/><text x="262" y="${cls === 'hi' ? 68 : 88}">${name}</text></g>`;
    return `<svg viewBox="0 0 280 210" class="tank-svg air" role="img" aria-label="Hava tankı sahnesi">
      <rect class="bg" x="0" y="0" width="280" height="210"/><rect class="ground" x="0" y="190" width="280" height="20"/>
      <path class="pipe" d="M44 176H${AT.x}"/><path class="pipe-in" d="M44 176H${AT.x}"/>
      <clipPath id="at-clip"><rect x="${AT.x}" y="${AT.y}" width="${AT.w}" height="${AT.h}" rx="30"/></clipPath>
      <g clip-path="url(#at-clip)"><rect class="water air-fill" x="${AT.x}" y="${AT.y}" width="${AT.w}" height="${AT.h}"/></g>
      <rect class="tank" x="${AT.x}" y="${AT.y}" width="${AT.w}" height="${AT.h}" rx="30"/>
      <path class="pipe" d="M${AT.x + AT.w - 20} ${AT.y + AT.h}V188H250V170"/><path class="pipe-in out" d="M${AT.x + AT.w - 20} ${AT.y + AT.h}V188H250V170"/>
      <g class="gauge"><circle cx="150" cy="62" r="24"/><path class="ticks" d="M132 80L128 84M150 38V33M168 80L172 84M128 52L123 50M172 52L177 50"/><g class="needle" style="transform-origin:150px 62px"><path d="M150 62L150 42"/></g><circle class="hub" cx="150" cy="62" r="3"/><text class="gtxt" x="150" y="86" text-anchor="middle">bar</text></g>
      <path class="pipe" d="M150 86V${AT.y}"/>
      ${sw('hi', '-' + tag(sc.high))}${sc.low ? sw('lo', '-' + tag(sc.low)) : ''}
      <g class="pump"><circle cx="34" cy="176" r="14"/><g class="imp" style="transform-origin:34px 176px"><path d="M34 166v20M24 176h20M27 169l14 14M41 169l-14 14"/></g><text x="6" y="205">-M1 kompresör</text></g>
      <g class="tap" data-tap="1"><rect x="240" y="158" width="20" height="14" rx="3"/><rect class="hd" x="236" y="150" width="28" height="6" rx="3"/><text x="250" y="203" text-anchor="middle">Tüketim</text></g>
      <text class="pct" x="130" y="18" text-anchor="middle"></text>
    </svg>`;
  }

  /* Fırın / ısıtıcı: kontaktör (-K1) ısıtıcıyı devreye alır; sıcaklık şalteri termometre seviyesini algılar */
  const HT = { x: 214, y: 36, w: 18, h: 130 };
  const lvH = l => HT.y + HT.h * (1 - l);
  function heatSvg(sc, tag) {
    const hi = sc.highAt != null ? sc.highAt : 0.7;
    const zig = Array.from({ length: 9 }, (_, i) => `${64 + i * 11},${i % 2 ? 150 : 138}`).join(' ');
    return `<svg viewBox="0 0 280 210" class="tank-svg heat" role="img" aria-label="Fırın sahnesi">
      <rect class="bg" x="0" y="0" width="280" height="210"/><rect class="ground" x="0" y="190" width="280" height="20"/>
      <rect class="oven" x="40" y="46" width="146" height="124" rx="8"/><rect class="oven-in" x="52" y="58" width="122" height="100" rx="4"/>
      <polyline class="hcoil" points="${zig}"/>
      <path class="shim" d="M80 128q6-8 0-16t0-16M113 128q6-8 0-16t0-16M146 128q6-8 0-16t0-16"/>
      <text class="otxt" x="113" y="86" text-anchor="middle">Isıtıcı</text>
      <clipPath id="ht-clip"><rect x="${HT.x}" y="${HT.y}" width="${HT.w}" height="${HT.h}" rx="9"/></clipPath>
      <g clip-path="url(#ht-clip)"><rect class="water heat-fill" x="${HT.x}" y="${HT.y}" width="${HT.w}" height="${HT.h}"/></g>
      <rect class="tank" x="${HT.x}" y="${HT.y}" width="${HT.w}" height="${HT.h}" rx="9"/><circle class="bulb" cx="${HT.x + 9}" cy="176" r="12"/>
      <g class="flt hi"><path class="mark" d="M${HT.x + 18} ${lvH(hi)}h14"/><rect class="psw" x="${HT.x + 32}" y="${lvH(hi) - 8}" width="20" height="16" rx="2"/><text class="pswt" x="${HT.x + 42}" y="${lvH(hi) + 3.5}" text-anchor="middle">θ</text><text x="${HT.x - 4}" y="${lvH(hi) - 6}" text-anchor="end">-${tag(sc.high)}</text></g>
      <text class="pct" x="130" y="22" text-anchor="middle"></text>
    </svg>`;
  }

  /* İki depolu su transferi: pompa A deposundan B deposuna basar; B'den tüketim; A'da kuruya çalışma ve B'de taşma şamandıraları */
  const TA = { x: 14, y: 44, w: 96, h: 116 }, TB = { x: 170, y: 44, w: 96, h: 116 };
  const lvT = (T, l) => T.y + T.h * (1 - l);
  function transferSvg(sc, tag) {
    const mk = (cls, T, l, name, side) => `<g class="flt ${cls}"><path class="mark" d="M${side === 'l' ? T.x + T.w : T.x} ${lvT(T, l)}h${side === 'l' ? 10 : -10}"/><ellipse class="fl-e" cx="${side === 'l' ? T.x + T.w - 12 : T.x + 12}" cy="${lvT(T, l)}" rx="7" ry="3.6"/><text x="${side === 'l' ? T.x + T.w + 13 : T.x - 13}" y="${lvT(T, l) + 4}" text-anchor="${side === 'l' ? 'start' : 'end'}">${name}</text></g>`;
    return `<svg viewBox="0 0 280 210" class="tank-svg transfer" role="img" aria-label="İki depolu su transferi sahnesi">
      <rect class="bg" x="0" y="0" width="280" height="210"/><rect class="ground" x="0" y="190" width="280" height="20"/>
      <clipPath id="ta-clip"><rect x="${TA.x}" y="${TA.y}" width="${TA.w}" height="${TA.h}"/></clipPath><clipPath id="tb-clip"><rect x="${TB.x}" y="${TB.y}" width="${TB.w}" height="${TB.h}"/></clipPath>
      <g clip-path="url(#ta-clip)"><rect class="water" x="${TA.x}" y="${TA.y}" width="${TA.w}" height="${TA.h}"/></g>
      <g clip-path="url(#tb-clip)"><rect class="water water2" x="${TB.x}" y="${TB.y}" width="${TB.w}" height="${TB.h}"/></g>
      <rect class="tank" x="${TA.x}" y="${TA.y}" width="${TA.w}" height="${TA.h}" rx="4"/><rect class="tank" x="${TB.x}" y="${TB.y}" width="${TB.w}" height="${TB.h}" rx="4"/>
      <path class="pipe" d="M${TA.x + TA.w} 150H127M153 150H160V28H${TB.x + TB.w / 2}V${TB.y}"/><path class="pipe-in" d="M${TA.x + TA.w} 150H127M153 150H160V28H${TB.x + TB.w / 2}V${TB.y}"/>
      <g class="pump"><circle cx="140" cy="150" r="13"/><g class="imp" style="transform-origin:140px 150px"><path d="M140 141v18M131 150h18M134 144l12 12M146 144l-12 12"/></g><text x="140" y="178" text-anchor="middle">-M1</text></g>
      ${sc.low ? mk('lo', TA, sc.lowAt != null ? sc.lowAt : 0.2, '-' + tag(sc.low), 'l') : ''}${sc.high ? mk('hi', TA, sc.highAt != null ? sc.highAt : 0.85, '-' + tag(sc.high), 'l') : ''}
      ${sc.low2 ? mk('lo2', TB, sc.lowAt2 != null ? sc.lowAt2 : 0.25, '-' + tag(sc.low2), 'r') : ''}${sc.high2 ? mk('hi2', TB, sc.highAt2 != null ? sc.highAt2 : 0.85, '-' + tag(sc.high2), 'r') : ''}
      <path class="pipe" d="M${TB.x + TB.w - 14} ${TB.y + TB.h}V188H252"/><path class="pipe-in out" d="M${TB.x + TB.w - 14} ${TB.y + TB.h}V188H252"/>
      <g class="tap" data-tap="1"><rect x="244" y="176" width="18" height="14" rx="3"/><rect class="hd" x="240" y="168" width="26" height="6" rx="3"/><text x="253" y="203" text-anchor="middle">Tüketim</text></g>
      <text class="tl2" x="${TA.x + TA.w / 2}" y="${TA.y - 8}" text-anchor="middle">A deposu</text><text class="tl2" x="${TB.x + TB.w / 2}" y="${TB.y - 8}" text-anchor="middle">B deposu</text>
      <text class="pct" x="140" y="16" text-anchor="middle"></text>
    </svg>`;
  }

  class Scene {
    constructor(host, onAction, opts) {
      this.compact = !!(opts && opts.compact);
      this.host = host; this.onAction = onAction; host.className = 'scene-card' + (this.compact ? ' compact' : ''); host.hidden = true;
      this.sig = ''; this.ang = 0;
    }
    mount(sim) {
      this.sim = sim; const sc = sim.c.scene;
      this.kind = sc && sc.type === 'door' && sim.door ? 'door' : sc && sc.type === 'tank' && sim.tank ? 'tank' : null;
      this.ok = !!this.kind;
      this.host.hidden = !this.ok; this.host.innerHTML = '';
      if (!this.ok) return;
      const tag = PL.Norm.tagFn(sim.c);
      const body = document.createElement('div'); body.className = 'scene-body';
      if (this.compact) this.host.append(body);       // kart önizlemesi: başlıksız, sürüklenemez
      else {
        const head = document.createElement('div'); head.className = 'scene-head';
        head.innerHTML = `<span>${this.kind === 'door' ? 'Garaj kapısı' : sc.style === 'air' ? 'Kompresör ve hava tankı' : sc.style === 'heat' ? 'Isıtıcı fırın' : sc.style === 'transfer' ? 'İki depolu su transferi' : 'Su deposu'}</span><button class="iconbtn sm" title="Sahneyi küçült / büyüt" aria-label="Sahneyi küçült">–</button>`;
        head.lastChild.onclick = () => { this.host.classList.toggle('min'); head.lastChild.textContent = this.host.classList.contains('min') ? '+' : '–'; };
        this.host.append(head, body);
        head.firstChild.textContent = '⠿ ' + head.firstChild.textContent;
        root.UI.draggable(this.host, head, 'scene');
      }
      this.sig = '';
      if (this.kind === 'door') {
        body.innerHTML = doorSvg({ up: '-' + tag(sc.up), down: '-' + tag(sc.down) });
        this.panel = body.querySelector('.door-panel'); this.pct = body.querySelector('.pct');
        this.up = body.querySelector('.lsw.up'); this.dn = body.querySelector('.lsw.dn'); this.mot = body.querySelector('.gmotor');
        return;
      }
      this.style = sc.style || 'water';
      body.innerHTML = this.style === 'air' ? airSvg(sc, tag) : this.style === 'heat' ? heatSvg(sc, tag) : this.style === 'transfer' ? transferSvg(sc, tag) : tankSvg(sc, tag);
      this.svg = body.firstChild; this.water = body.querySelector('.water:not(.water2)'); this.water2 = body.querySelector('.water2'); this.hi2 = body.querySelector('.flt.hi2'); this.lo2 = body.querySelector('.flt.lo2'); this.wave = body.querySelector('.wave'); this.needle = body.querySelector('.needle');
      this.pct = body.querySelector('.pct'); this.imp = body.querySelector('.imp');
      this.hi = body.querySelector('.flt.hi'); this.lo = body.querySelector('.flt.lo');
      const tapEl = body.querySelector('.tap');
      if (tapEl) tapEl.addEventListener('click', () => {
        const on = !sim.tank.tap; sim.setTap(on); this.onAction && this.onAction({ type: on ? 'tapon' : 'tapoff', target: 'Musluk' });
      });
    }
    update(dt) {
      if (!this.ok) return;
      return this.kind === 'door' ? this.updDoor() : this.updTank(dt || 0);
    }
    updTank(dt) {
      const s = this.sim, t = s.tank, sc = s.c.scene, st = this.style;
      const run = t.q > 0.001;
      if (run && this.imp) { this.ang = (this.ang + dt * 720) % 360; this.imp.style.transform = `rotate(${this.ang.toFixed(0)}deg)`; }
      const sig = [t.level.toFixed(3), t.level2.toFixed(3), s.lim[sc.low], s.lim[sc.high], s.lim[sc.low2], s.lim[sc.high2], run, t.tap, t.over].join();
      if (sig === this.sig) return; this.sig = sig;
      const y = st === 'air' ? lvA(t.level) : st === 'heat' ? lvH(t.level) : st === 'transfer' ? lvT(TA, t.level) : lvY(t.level);
      if (this.water2) { this.water2.setAttribute('y', lvT(TB, t.level2).toFixed(1)); if (this.hi2) this.hi2.classList.toggle('on', !!s.lim[sc.high2]); if (this.lo2) this.lo2.classList.toggle('on', !!s.lim[sc.low2]); }
      this.water.setAttribute('y', y.toFixed(1));
      if (this.wave) this.wave.setAttribute('transform', `translate(0 ${(y - 4).toFixed(1)})`);
      if (this.needle) this.needle.style.transform = `rotate(${(-120 + t.level * 240).toFixed(0)}deg)`;
      if (this.hi) this.hi.classList.toggle('on', !!s.lim[sc.high]);
      if (this.lo) this.lo.classList.toggle('on', !!s.lim[sc.low]);
      const c = this.svg.classList; c.toggle('run', run); c.toggle('tapon', t.tap); c.toggle('over', t.over); c.toggle('pumpout', !!sc.pumpOut);
      let txt;
      if (st === 'air') txt = (t.over ? 'TEHLİKE! · ' : '') + (t.level * 10).toFixed(1).replace('.', ',') + ' bar' + (run ? ' · kompresör çalışıyor' : ' · kompresör duruyor');
      else if (st === 'heat') txt = (t.over ? 'AŞIRI ISINDI! · ' : '') + Math.round(20 + t.level * 180) + ' °C' + (run ? ' · ısıtıcı açık' : ' · ısıtıcı kapalı');
      else if (st === 'transfer') txt = (t.over ? 'B TAŞIYOR! · ' : '') + 'A %' + Math.round(t.level * 100) + ' · B %' + Math.round(t.level2 * 100) + (run ? ' · pompa çalışıyor' : ' · pompa duruyor');
      else txt = (t.over ? 'TAŞIYOR! · ' : '') + '%' + Math.round(t.level * 100) + (run ? (sc.pumpOut ? ' · pompa boşaltıyor' : ' · pompa çalışıyor') : ' · pompa duruyor');
      if (this.pct.textContent !== txt) this.pct.textContent = txt;
    }
    updDoor() {
      const s = this.sim, d = s.door, sc = s.c.scene;
      const sig = [d.pos.toFixed(3), s.lim[sc.up], s.lim[sc.down], Math.sign(d.v), d.jam].join();
      if (sig === this.sig) return; this.sig = sig;
      this.panel.setAttribute('transform', `translate(0 ${(-d.pos * 140).toFixed(1)})`);
      this.up.classList.toggle('on', !!s.lim[sc.up]); this.dn.classList.toggle('on', !!s.lim[sc.down]);
      this.mot.classList.toggle('run', d.v !== 0); this.mot.classList.toggle('jam', d.jam);
      const t = d.jam ? 'Dayandı!' : d.v > 0 ? 'Açılıyor ▲' : d.v < 0 ? 'Kapanıyor ▼' : d.pos >= 0.99 ? 'Açık' : d.pos <= 0.01 ? 'Kapalı' : '%' + Math.round(d.pos * 100) + ' açık';
      if (this.pct.textContent !== t) this.pct.textContent = t;
      this.pct.classList.toggle('bad', d.jam);
    }
  }
  PL.Scene = Scene;
})(window);
