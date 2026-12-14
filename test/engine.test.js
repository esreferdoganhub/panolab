global.window = globalThis;
globalThis.PL = require('../src/engine.js'); require('../src/presets.js');
const PL = globalThis.PL;
let fail = 0;
const ok = (c, m) => { if (!c) { fail++; console.log('FAIL', m); } else console.log('ok  ', m); };
const run = (s, sec) => { for (let i = 0; i < sec * 20; i++) s.tick(0.05); };

for (const p of PL.PRESETS) { const s = new PL.Sim(PL.getPreset(p.id)); ok(!s.supplyDead && !Object.keys(s.blown).length, 'preset loads clean: ' + p.id); }

let s = new PL.Sim(PL.getPreset('temel'));
const lamp = n => s.c.parts.find(p => p.name === n && p.t === 'lamp');
ok(s.lampLevel(lamp('H2')) > 0.9 && s.lampLevel(lamp('H1')) === 0, 'temel: H2 on, H1 off');
s.press('S1', true); ok(s.lampLevel(lamp('H1')) > 0.9, 'temel: S1 lights H1');

s = new PL.Sim(PL.getPreset('muhurleme'));
s.press('S2', true); ok(s.coil.K1, 'muhur: K1 pulls');
s.press('S2', false); ok(s.coil.K1, 'muhur: K1 holds');
ok(s.flowParts.size > 0, 'muhur: flow parts ' + s.flowParts.size);
s.press('S1', true); ok(!s.coil.K1, 'muhur: stop drops');
s.press('S1', false); ok(!s.coil.K1, 'muhur: stays off');
s.press('S2', true); s.press('S2', false); run(s, 3); ok(Math.abs(s.motor.speed) > 0.9, 'motor runs ' + s.motor.speed.toFixed(2));
s.trip.F2 = true; s.solve(); ok(!s.coil.K1 && s.lampLevel(lamp('H2')) > 0.9, 'thermal trip');

s = new PL.Sim(PL.getPreset('ilerigeri'));
s.press('S2', true); s.press('S2', false); s.press('S3', true); ok(s.coil.K1 && !s.coil.K2, 'interlock');

s = new PL.Sim(PL.getPreset('yildizucgen'));
s.press('S2', true); s.press('S2', false); ok(s.coil.K1 && s.coil.K2 && !s.coil.K3, 'star');
run(s, 5.5); ok(s.coil.K1 && !s.coil.K2 && s.coil.K3, 'delta'); run(s, 3); ok(s.coil.K3 && !s.coil.K2 && !(s.tm.KT1 && s.tm.KT1.en), 'delta holds after timer drops'); ok(!s.motor.blown, 'no short');
ok(!s.trip.F2, 'thermal survives star-delta start heat=' + s.motor.heat.toFixed(1));

s = new PL.Sim(PL.getPreset('flasor'));
s.toggle('S1'); let on = 0, offc = 0; for (let i = 0; i < 100; i++) { s.tick(0.05); if (s.lampLevel(lamp('H1')) > 0.5) on++; else offc++; }
ok(on > 30 && offc > 30, 'flasor blinks on=' + on + ' off=' + offc);

s = new PL.Sim(PL.getPreset('fan'));
s.toggle('S1'); ok(s.lampLevel(lamp('H2')) > 0.9, 'fan on'); s.toggle('S1'); run(s, 3); ok(s.lampLevel(lamp('H2')) > 0.9, 'fan runs on'); run(s, 2.5); ok(s.lampLevel(lamp('H2')) === 0, 'fan off');

s = new PL.Sim(PL.getPreset('sigorta'));
s.toggle('S1'); s.press('S2', true); ok(Object.keys(s.blown).length === 1 && s.lampLevel(lamp('H1')) === 0, 'fuse blows');

s = new PL.Sim(PL.getPreset('seriparalel'));
s.toggle('S1'); ok(Math.abs(s.lampLevel(lamp('H1')) - 0.5) < 0.01, 'series half');

for (const t of PL.TASKS) {
  const c = PL.taskCircuit(t); ok(c.faults.length === t.faults.length, 'task faults resolve ' + t.id);
}
// t3: wire fault -> measure
s = new PL.Sim(PL.taskCircuit(PL.TASKS[2])); s.press('S2', true); ok(!s.coil.K1, 't3 broken wire blocks');
const w = s.c.wires.find(w => w.id === s.c.faults[0].id);
const v = s.measure(s.nodeAt(w.x1, w.y1), s.nodeAt(w.x2, w.y2)); ok(Math.abs(v - 230) < 1, 't3 reads 230 across break: ' + v);
// t9: N wire broken -> both coil ends L
s = new PL.Sim(PL.taskCircuit(PL.TASKS[8])); s.press('S2', true);
const k1 = s.c.parts.find(p => p.name === 'K1'); const [ta, tb] = PL.terminals(k1);
ok(Math.abs(s.potential(s.nodeAt(...ta)) - 230) < 1 && Math.abs(s.potential(s.nodeAt(...tb)) - 230) < 1, 't9 both ends at L');

// koruma ortak hatta: K1 kontağı yapışsa bile Stop ve termik yıldız/üçgeni düşürmeli
{ const c = PL.getPreset('yildizucgen'); for (const p of c.parts) if (p.t === 'no' && p.ref === 'K1') c.faults.push({ id: p.id, kind: 'closed' });
  const s2 = new PL.Sim(c); s2.press('S2', true); s2.press('S2', false); run(s2, 6);
  ok(s2.coil.K3, 'yd: delta running'); ok(!(s2.tm.KT1 && s2.tm.KT1.en), 'yd: timer dropped by K3 NC'); s2.press('S1', true); ok(!s2.coil.K1 && !s2.coil.K2 && !s2.coil.K3 && !(s2.tm.KT1 && s2.tm.KT1.en), 'yd: stop drops all even with welded K1 contacts');
  s2.press('S1', false); s2.trip.F2 = true; s2.solve(); ok(!s2.coil.K2 && !s2.coil.K3, 'yd: thermal drops all'); }
{ const c = PL.getPreset('gecikmeli'); for (const p of c.parts) if (p.t === 'no' && p.ref === 'K1') c.faults.push({ id: p.id, kind: 'closed' });
  const s2 = new PL.Sim(c); run(s2, 5); s2.press('S1', true); ok(!s2.coil.K2 && !(s2.tm.KT1 && s2.tm.KT1.en), 'gecikmeli: stop drops timer and K2'); }
// sigortayı elle indir / kaldır
{ const s2 = new PL.Sim(PL.getPreset('muhurleme')); s2.press('S2', true); s2.press('S2', false); run(s2, 1);
  const f = s2.c.parts.find(p => p.t === 'fuse'); ok(s2.coil.K1, 'manual fuse: running');
  s2.setFuse(f.id, false); ok(!s2.coil.K1, 'manual fuse: off drops K1');
  s2.setFuse(f.id, true); ok(!s2.coil.K1, 'manual fuse: on does not restart (seal lost)');
  s2.press('S2', true); s2.press('S2', false); ok(s2.coil.K1, 'manual fuse: restart after on');
  s2.setMain(false); run(s2, 4); ok(Math.abs(s2.motor.speed) < 0.3 && s2.coil.K1, 'main fuse off stops motor, coil stays');
  s2.setMain(true); run(s2, 4); ok(s2.motor.speed > 0.8, 'main fuse on restarts motor'); }
const lamp2 = (sim, n) => sim.c.parts.find(p => p.name === n);
// garaj kapısı: sınır anahtarları motoru durdurur
{ const s2 = new PL.Sim(PL.getPreset('garaj'));
  ok(s2.lim.B2 && !s2.lim.B1 && s2.lampLevel(lamp2(s2, 'H2')) > 0.9, 'door: starts closed, B2 pressed, closed lamp');
  s2.press('S2', true); s2.press('S2', false); run(s2, 2); ok(s2.coil.K1 && s2.door.pos > 0.05 && !s2.lim.B2, 'door: opening');
  run(s2, 9); ok(!s2.coil.K1 && s2.lim.B1 && s2.door.pos > 0.99 && !s2.trip.F2, 'door: B1 stops K1 at top');
  s2.press('S2', true); ok(!s2.coil.K1, 'door: open button ignored at top'); s2.press('S2', false);
  s2.press('S3', true); s2.press('S3', false); run(s2, 10); ok(!s2.coil.K2 && s2.lim.B2 && s2.door.pos < 0.01, 'door: B2 stops K2 at bottom'); }
{ const c = PL.taskCircuit(PL.TASKS.find(t => t.id === 't12')); const s2 = new PL.Sim(c);
  s2.press('S2', true); s2.press('S2', false); run(s2, 30); ok(s2.trip.F2 && !s2.coil.K1 && s2.door.pos === 1, 'door fault: welded B1 jams door, thermal trips'); }
// su deposu: şamandıralar pompayı iki seviye arasında çalıştırır
{ const s2 = new PL.Sim(PL.getPreset('depo')); ok(s2.lim.B1 && !s2.lim.B2 && !s2.coil.K1, 'tank: half full, B1 up');
  s2.toggle('S2'); run(s2, 9.5); ok(s2.coil.K1 && s2.tank.q > 0, 'tank: pump starts at low level');
  run(s2, 4); ok(s2.coil.K1 && s2.lim.B1, 'tank: seal keeps pump above low float');
  for (let i = 0; i < 300 && s2.coil.K1; i++) s2.tick(0.05); ok(!s2.coil.K1 && s2.lim.B2 && s2.tank.level > 0.84 && s2.tank.level < 0.9, 'tank: high float stops pump: ' + s2.tank.level.toFixed(2));
  s2.setTap(false); const l = s2.tank.level; run(s2, 5); ok(Math.abs(s2.tank.level - l) < 1e-9 && !s2.coil.K1, 'tank: tap closed, level steady'); }
{ const s2 = new PL.Sim(PL.taskCircuit(PL.TASKS.find(t => t.id === 't13'))); s2.toggle('S2'); run(s2, 40);
  ok(s2.coil.K1 && s2.tank.over, 'tank fault: welded B2 overflows'); }
// --- yeni elemanlar ve devreler ---
const coilsOn = s2 => Object.keys(s2.coil).filter(k => s2.coil[k]).join(',');
{ let s2 = new PL.Sim(PL.getPreset('acilstop')); s2.press('S2', true); s2.press('S2', false); run(s2, 2); ok(s2.coil.K1, 'estop: motor runs');
  s2.toggle('S0'); run(s2, 1); ok(!s2.coil.K1, 'estop: pressing drops K1'); s2.press('S2', true); run(s2, .5); ok(!s2.coil.K1, 'estop: start ignored while latched'); s2.press('S2', false);
  s2.toggle('S0'); run(s2, 1); ok(!s2.coil.K1, 'estop: release does not restart'); s2.press('S2', true); s2.press('S2', false); run(s2, 1); ok(s2.coil.K1, 'estop: restart after release'); }
{ let s2 = new PL.Sim(PL.getPreset('ucyer')); s2.press('S5', true); s2.press('S5', false); run(s2, 1); ok(s2.coil.K1, '3 places: start B'); s2.press('S3', true); run(s2, .5); ok(!s2.coil.K1, '3 places: stop C'); }
{ let s2 = new PL.Sim(PL.getPreset('kapak')); s2.press('S2', true); s2.press('S2', false); run(s2, .5); ok(!s2.coil.K1, 'guard open: cannot start');
  s2.setLimit('B1', true); s2.press('S2', true); s2.press('S2', false); run(s2, 1); ok(s2.coil.K1, 'guard closed: starts'); s2.setLimit('B1', false); run(s2, .3); ok(!s2.coil.K1, 'guard opens: stops'); }
{ let s2 = new PL.Sim(PL.getPreset('secici')); const lp = n => s2.c.parts.find(q => q.name === n);
  s2.cycleSel('S1', 1); ok(s2.lampLevel(lp('H1')) > .9 && s2.lampLevel(lp('H2')) < .1, 'selector pos I'); s2.cycleSel('S1', 2); ok(s2.lampLevel(lp('H2')) > .9 && s2.lampLevel(lp('H1')) < .1, 'selector pos II'); s2.cycleSel('S1', 0); ok(s2.lampLevel(lp('H1')) < .1 && s2.lampLevel(lp('H2')) < .1, 'selector pos 0'); }
{ let s2 = new PL.Sim(PL.getPreset('elotopompa')); s2.cycleSel('S3', 2); run(s2, 5); ok(s2.coil.K1 && s2.coil.K2, 'pump auto: starts at low level');
  for (let i = 0; i < 400 && s2.coil.K2; i++) s2.tick(.05); ok(!s2.coil.K1 && s2.lim.B2, 'pump auto: stops at high float'); s2.cycleSel('S3', 0); run(s2, .3); ok(!s2.coil.K1, 'pump: selector 0 stops'); }
{ let s2 = new PL.Sim(PL.getPreset('kompresor')); s2.toggle('S2'); const ch = []; let last = null; for (let i = 0; i < 70 * 20; i++) { s2.tick(.05); const k = !!s2.coil.K1; if (k !== last) { ch.push(k); last = k; } }
  ok(ch.length >= 4 && ch[0] === true && ch[1] === false && ch[2] === true, 'compressor cycles with hysteresis'); }
{ let s2 = new PL.Sim(PL.getPreset('termostat')); s2.toggle('S1'); const ch = []; let last = null; for (let i = 0; i < 40 * 20; i++) { s2.tick(.05); const k = !!s2.coil.K1; if (k !== last) { ch.push(k); last = k; } }
  ok(ch.length >= 4 && ch[1] === false && ch[2] === true, 'thermostat cycles without any power circuit'); }
{ let s2 = new PL.Sim(PL.getPreset('ikihiz')); s2.press('S2', true); s2.press('S2', false); run(s2, 4); ok(s2.coil.K1 && s2.motor.speed > .4 && s2.motor.speed < .6, 'two-speed: low speed ~0.5');
  s2.press('S3', true); run(s2, .5); ok(!s2.coil.K2, 'two-speed: interlock'); s2.press('S3', false); s2.press('S1', true); s2.press('S1', false); run(s2, 4); s2.press('S3', true); s2.press('S3', false); run(s2, 4); ok(s2.coil.K2 && s2.motor.speed > .9, 'two-speed: high speed ~1'); }
{ let s2 = new PL.Sim(PL.getPreset('ototrafo')); s2.press('S2', true); s2.press('S2', false); run(s2, 2); ok(coilsOn(s2) === 'K4,K1,K2' || (s2.coil.K1 && s2.coil.K2 && !s2.coil.K3), 'autotrafo: S and T first');
  run(s2, 4); ok(s2.coil.K3 && !s2.coil.K1 && !s2.coil.K2 && !s2.motor.blown && s2.motor.speed > .9, 'autotrafo: switches to R after delay'); s2.press('S1', true); run(s2, .3); ok(!s2.coil.K3 && !s2.coil.K4, 'autotrafo: stop drops all'); }
{ let s2 = new PL.Sim(PL.taskCircuit(PL.TASKS.find(t => t.id === 't14'))); s2.press('S2', true); s2.press('S2', false); run(s2, 1); s2.toggle('S0'); run(s2, 1); ok(s2.coil.K1, 't14: welded estop keeps motor running'); }
{ let s2 = new PL.Sim(PL.taskCircuit(PL.TASKS.find(t => t.id === 't17'))); s2.toggle('S2'); run(s2, 40); ok(s2.tank.over, 't17: welded pressure switch overpressures'); }
{ let s2 = new PL.Sim(PL.taskCircuit(PL.TASKS.find(t => t.id === 't19'))); s2.press('S2', true); s2.press('S2', false); run(s2, 9); ok(!s2.coil.K3 && s2.motor.speed < .4, 't19: motor stops, never reaches full voltage'); }
for (const id of ['acilstop', 'kapak', 'ucyer', 'ikihiz', 'ototrafo', 'elotopompa', 'kompresor', 'termostat', 'secici']) ok(!!PL.getPreset(id), 'preset exists ' + id);
// --- CoilPath incelemesiyle eklenenler ---
{ const mk = id => new PL.Sim(PL.getPreset(id)); const lampOn = (s2, n) => s2.lampLevel(s2.c.parts.find(p => p.name === n)) > .9;
  let s2 = mk('kontaktor'); s2.toggle('S1'); run(s2, 3); ok(s2.coil.K1 && s2.motor.speed > .9, 'contactor basics');
  s2 = mk('fazfaz'); s2.press('S2', true); s2.press('S2', false); run(s2, 2); ok(s2.coil.K1 && !Object.keys(s2.burnt).length, '400 V coil on L1-L2 runs'); s2.srcOff.L2 = true; s2.solve(); ok(!s2.coil.K1, 'phase loss drops 400 V coil');
  { const c = PL.getPreset('fazfaz'); c.parts.find(p => p.name === 'K1').volt = 230; const t2 = new PL.Sim(c); t2.press('S2', true); t2.press('S2', false); run(t2, 1); ok(!t2.coil.K1 && Object.keys(t2.burnt).length === 1, '230 V coil burns on 400 V'); }
  s2 = mk('rolemuhur'); s2.press('S2', true); s2.press('S2', false); run(s2, 1); ok(s2.coil.K4 && s2.coil.K1, 'relay seal drives contactor'); s2.press('S1', true); run(s2, .3); ok(!s2.coil.K1, 'relay stop');
  s2 = mk('rcdyol'); s2.press('S2', true); s2.press('S2', false); run(s2, 1); s2.setLeak(true); run(s2, .3); ok(s2.rcdTrip && !s2.coil.K1, 'RCD trips on leak and kills control'); s2.setLeak(false); s2.rcdReset(); run(s2, .3); ok(!s2.rcdTrip && !s2.coil.K1, 'RCD reset does not restart');
  s2.setLeak(true); s2.rcdReset(); run(s2, .3); ok(s2.rcdTrip, 'RCD trips again if leak persists');
  s2 = mk('ats'); run(s2, 1); ok(s2.coil.K1 && lampOn(s2, 'H1') && !lampOn(s2, 'H3'), 'ATS: mains feeds load'); s2.srcOff.L1 = true; s2.solve(); run(s2, 1); ok(s2.coil.K4 && !lampOn(s2, 'H1'), 'ATS: blackout before generator'); run(s2, 4); ok(s2.coil.K2 && !s2.coil.K1 && lampOn(s2, 'H1'), 'ATS: generator takes the load');
  s2.srcOff.L1 = false; s2.solve(); run(s2, 1); ok(s2.coil.K1 && !s2.coil.K2 && !s2.coil.K4, 'ATS: back to mains, generator stops');
  s2 = mk('dahlander'); s2.press('S2', true); s2.press('S2', false); run(s2, 4); ok(s2.coil.K1 && s2.motor.speed < .6, 'Dahlander low speed'); s2.press('S1', true); s2.press('S1', false); run(s2, 4); s2.press('S3', true); s2.press('S3', false); run(s2, 4); ok(s2.coil.K2 && s2.coil.K3 && s2.motor.speed > .9, 'Dahlander high speed needs K2 and K3');
  s2 = mk('ardisik2'); s2.press('S2', true); s2.press('S2', false); run(s2, 1); ok(s2.coil.K1 && !s2.coil.K2, 'sequence: motor 1 first'); run(s2, 5); ok(s2.coil.K2, 'sequence: motor 2 after 5 s'); s2.press('S1', true); s2.press('S1', false); run(s2, .5); ok(!s2.coil.K2 && s2.coil.K1, 'sequence stop: motor 2 first'); run(s2, 6); ok(!s2.coil.K1, 'sequence stop: motor 1 after delay');
  s2 = mk('fkrpompa'); s2.cycleSel('S1', 1); run(s2, 1); ok(s2.coil.K1, 'FKR: pump runs with all phases'); s2.srcOff.L2 = true; s2.solve(); ok(!s2.coil.K1 && !s2.coil.FKR, 'FKR: phase loss drops pump'); s2.srcOff.L2 = false; s2.solve(); run(s2, .3); ok(s2.coil.K1, 'FKR: phase back');
  s2 = mk('secicipompa'); s2.cycleSel('S1', 1); run(s2, 1); ok(s2.coil.K1 && !s2.coil.K2, 'selector pump 1'); s2.cycleSel('S1', 2); run(s2, .3); ok(s2.coil.K2 && !s2.coil.K1, 'selector pump 2');
  s2 = mk('srrnc'); s2.toggle('S2'); const t1 = []; let l1 = null; for (let i = 0; i < 50 * 20; i++) { s2.tick(.05); const k = !!s2.coil.K1; if (k !== l1) { t1.push(k); l1 = k; } } ok(t1.length >= 4 && t1[1] === false && t1[2] === true, 'level relay NC: wide hysteresis fill cycle');
  s2 = mk('srrno'); s2.toggle('S2'); const t2l = []; let l2 = null; for (let i = 0; i < 60 * 20; i++) { s2.tick(.05); const k = !!s2.coil.K1; if (k !== l2) { t2l.push(k); l2 = k; } } ok(t2l.length >= 3 && t2l[0] === false && t2l[1] === true, 'level relay NO: drain pump cycle');
  s2 = mk('transfer'); s2.toggle('S1'); let maxB = 0, minA = 1; for (let i = 0; i < 120 * 20; i++) { s2.tick(.05); maxB = Math.max(maxB, s2.tank.level2); minA = Math.min(minA, s2.tank.level); } ok(maxB > .8 && maxB < .95 && minA > .1, 'transfer: B fills to high float, A never runs dry');
  s2 = mk('komutator'); ok(!lampOn(s2, 'H1'), 'two-way: starts off'); s2.toggle('S1'); ok(lampOn(s2, 'H1'), 'two-way: S1'); s2.toggle('S2'); ok(!lampOn(s2, 'H1'), 'two-way: S2'); s2.toggle('S1'); ok(lampOn(s2, 'H1'), 'two-way: S1 again');
  s2 = mk('vavien'); ok(!lampOn(s2, 'H1'), 'intermediate: starts off'); s2.toggle('S1'); ok(lampOn(s2, 'H1'), 'intermediate: S1'); s2.toggle('S2'); ok(!lampOn(s2, 'H1'), 'intermediate: cross flips'); s2.toggle('S3'); ok(lampOn(s2, 'H1'), 'intermediate: S3');
  s2 = mk('merdiven'); s2.press('S1', true); s2.press('S1', false); run(s2, 1); ok(lampOn(s2, 'H1'), 'staircase timer: lamp on'); run(s2, 11); ok(!lampOn(s2, 'H1'), 'staircase timer: lamp off after delay');
  s2 = mk('tekli'); s2.toggle('S1'); ok(lampOn(s2, 'H1'), 'single switch lamp'); }
process.exit(fail ? 1 : 0);
