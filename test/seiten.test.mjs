// Übertragung der Android-Tests (SeitenTest.kt): links/rechts getrennt erfasste Sätze. Aufruf: node test/seiten.test.mjs
import * as T from '../js/training-logik.js';
import * as P from '../js/plan-logik.js';
import assert from 'node:assert/strict';
const ok = (n, f) => { try { f(); console.log('✓', n); } catch (e) { console.log('✗', n, e.stack); process.exitCode = 1; } };
const { Rechnung, Format } = T;
const rudern = T.uebung({ id: 'einarm-kh', name: 'Einarmiges Rudern', art: 'GEWICHT', primaer: ['LAT'] });
const satz = (gewicht, wdh, wdhR = null, erledigt = true) => T.satz({ gewicht, wdh, wdhR, erledigt });
const workout = (id, start, saetze) => T.workout({ id, start, bloecke: [{ uebungId: rudern.id, saetze }] });

ok('Volumen und Bestwerte', () => {
  const s = satz(30, 10, 8);
  assert.equal(Rechnung.volumen(s, 'GEWICHT', 80), 30 * 18);
  assert.equal(Rechnung.wdhBeste(s), 10);
  assert.equal(Rechnung.wdhSchwach(s), 8);
  const w = workout('w', 1000, [s, satz(30, 9, 9)]);
  const z = Rechnung.zusammenfassung(w, { [rudern.id]: rudern }, 80);
  assert.equal(z.saetze, 2);
  assert.equal(z.wdh, 36);
  const p = Rechnung.verlauf(rudern.id, [w], 'GEWICHT', 80)[0];
  assert.equal(p.maxWdh, 10);
  assert.equal(p.e1rm, Rechnung.e1rm(30, 10));
});

ok('Seitenvergleich', () => {
  const alt = workout('a', 1, [satz(30, 10)]);
  assert.equal(Rechnung.seiten(rudern.id, [alt]), null);
  const neu = workout('n', 2, [satz(30, 10, 8), satz(30, 10, 9), satz(30, 5, 5, false)]);
  const s = Rechnung.seiten(rudern.id, [alt, neu]);
  assert.equal(s.links, 20);
  assert.equal(s.rechts, 17);
  assert.equal(s.abstandProzent, 15);
});

ok('Format und alte Dateien', () => {
  assert.equal(Format.satz(satz(30, 10, 8), 'GEWICHT'), '30 kg × 10 L / 8 R');
  assert.equal(Format.satz(satz(30, 10), 'GEWICHT'), '30 kg × 10');
  const st = T.standLesen({ workouts: [{ id: 'x', bloecke: [{ uebungId: 'einarm-kh', saetze: [{ gewicht: 30, wdh: 8 }] }] }] });
  assert.equal(st.workouts[0].bloecke[0].saetze[0].wdhR, null);
  const mit = T.standLesen(JSON.parse(JSON.stringify({ workouts: [{ id: 'x', bloecke: [{ uebungId: 'einarm-kh', saetze: [{ gewicht: 30, wdh: 8, wdhR: 7 }] }] }] })));
  assert.equal(mit.workouts[0].bloecke[0].saetze[0].wdhR, 7);
});

ok('einseitig erkannt und vorbelegt', () => {
  assert.ok(T.einseitig(rudern));
  assert.ok(T.einseitig(T.uebung({ id: 'e:1', name: 'Single Arm Cable Row', art: 'GEWICHT' })));
  assert.ok(!T.einseitig(T.uebung({ id: 'bankdruecken-lh', name: 'Bankdrücken', art: 'GEWICHT' })));
  assert.ok(!T.einseitig(T.uebung({ id: 'e:2', name: 'Laufen einbeinig', art: 'CARDIO' })));
  assert.equal(T.seitenVorbelegen(rudern, [satz(20, 10)], [])[0].wdhR, 10);
  // wie beim letzten Mal: damals beidseitig → bleibt aus
  assert.equal(T.seitenVorbelegen(rudern, [satz(20, 10)], [workout('a', 1, [satz(20, 10)])])[0].wdhR, null);
});

ok('Steigerung richtet sich nach der schwächeren Seite', () => {
  const p = { uebungId: 'einarm-kh', saetze: 3, wdhVon: 8, wdhBis: 12, pauseSek: 90, sekunden: 0, minuten: 0, slot: '' };
  const v = P.vorschlag(p, rudern, [workout('a', 1, [0, 1, 2].map(() => satz(30, 12, 10)))], 2);
  assert.equal(v.saetze[0].gewicht, 30);
  assert.ok(P.vorschlag(p, rudern, [workout('a', 1, [0, 1, 2].map(() => satz(30, 12, 12)))], 2).saetze[0].gewicht > 30);
});
