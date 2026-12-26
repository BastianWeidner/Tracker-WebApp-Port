// Turnringe und weitere Cardio-Geräte im Katalog (Port von RingeCardioTest.kt). Aufruf: node test/ringe.test.mjs
import assert from 'node:assert/strict';
import * as T from '../js/training-logik.js';
import * as P from '../js/plan-logik.js';
import * as E from '../js/erklaerung.js';
import { musterFuer, figurSvg } from '../js/figuren.js';
const ok = (n, f) => { try { f(); console.log('✓', n); } catch (e) { console.log('✗', n, e.stack); process.exitCode = 1; } };
const id = (name) => T.finde(name).uebung?.id;
const u = (i) => T.katalogNachId[i];

ok('Ring-Übungen aus Export-Namen', () => {
  assert.equal(id('Ring Dips'), 'dips-ringe');
  assert.equal(id('Ring Push Up'), 'liegestuetz-ringe');
  assert.equal(id('Ring Pull Up'), 'klimmzug-ringe');
  assert.equal(id('Ring Rows'), 'umgrudern-ringe');
  assert.equal(id('Inverted Row'), 'umgrudern');
  assert.equal(id('Ring Fly'), 'fliegende-ringe');
  assert.equal(id('Ring Support Hold'), 'stuetz-ringe');
  assert.equal(id('L-Sit'), 'lsitz');
  assert.equal(id('Dips'), 'dips');
  assert.equal(id('Bent Over Row (Barbell)'), 'rudern-lh');
  assert.equal(id('Seated Cable Row'), 'kabelrudern-kabel');
});

ok('Ringe zählen mit Körpergewicht', () => {
  for (const i of ['dips-ringe', 'fliegende-ringe', 'bizepscurl-ringe', 'trizepsueberkopf-ringe', 'umgrudern-ringe']) assert.equal(u(i).art, 'KOERPER', i);
  assert.equal(u('stuetz-ringe').art, 'ZEIT');
  assert.equal(u('lsitz-ringe').art, 'ZEIT');
  assert.equal(u('dips-ringe').name, 'Dips (Ringe)');
  assert.ok(T.unterstuetzbar(u('dips-ringe')));
  assert.ok(T.unterstuetzbar(u('umgrudern')));
});

ok('Cardio-Geräte', () => {
  assert.equal(id('Treadmill'), 'laufband');
  assert.equal(id('Running'), 'laufen');
  assert.equal(id('Incline Walk'), 'gehen');
  assert.equal(id('Stair Climber'), 'treppe');
  assert.equal(id('Arm Ergometer'), 'armergometer');
  assert.equal(id('Ergometer'), 'radfahren');
  for (const i of ['laufband', 'gehen', 'treppe', 'armergometer']) assert.equal(u(i).art, 'CARDIO', i);
  assert.equal(T.Cardio.stufe({ meter: 5000, sekunden: 1800 }, u('laufband')), 'INTENSIV');
  assert.equal(T.Cardio.stufe({ meter: 3000, sekunden: 1800 }, u('laufband')), 'MODERAT');
  assert.equal(T.Cardio.stufe({ meter: 3500, sekunden: 2400 }, u('gehen')), 'MODERAT');
});

ok('Hyrox und CrossFit bleiben draußen', () => {
  for (const n of ['SkiErg', 'Sled Push', 'Wall Ball', 'Burpee', 'Box Jump', 'Assault Bike', 'Ring Muscle Up']) assert.equal(T.finde(n).uebung, null, n);
});

ok('Ringe haben ein eigenes Bild mit Ringen', () => {
  const w = musterFuer(u('dips-ringe'));
  assert.equal(w.muster.id, 'dips_ringe');
  assert.equal(w.geraet, 'RINGE');
  const svg = figurSvg(w.muster, w.geraet, ['TRIZEPS_SEITE'], [], 0.5);
  assert.ok((svg.match(/r="3.3" class="fg-f"/g) || []).length >= 2);
  assert.equal(musterFuer(u('dips')).muster.id, 'dips');
  assert.equal(musterFuer(u('laufband')).muster.id, 'laufband');
});

ok('eigener Ablauf für Ringe, sonst der der Bewegung', () => {
  const ringe = E.fuer(u('dips-ringe'), null, [], 80);
  const barren = E.fuer(u('dips'), null, [], 80);
  assert.notEqual(ringe.kurz, barren.kurz);
  assert.ok(ringe.kurz.includes('Ringe'));
  assert.equal(E.fuer(u('dips-ma'), null, [], 80).kurz, barren.kurz);
});

ok('Plan wählt nie Ringe', () => {
  for (const a of ['STUDIO', 'ZUHAUSE', 'OHNE']) {
    for (const b of T.BEWEGUNGEN) {
      const x = P.uebungFuer(b.key, a);
      if (x) assert.ok(!x.id.endsWith('-ringe'), `${b.key} ${a}`);
    }
  }
});
