// Entlastungswoche (Port von EntlastungTest.kt). Aufruf: node test/entlastung.test.mjs
import * as T from '../js/training-logik.js';
import * as P from '../js/plan-logik.js';
import assert from 'node:assert/strict';
const ok = (n, f) => { try { f(); console.log('✓', n); } catch (e) { console.log('✗', n, e.stack); process.exitCode = 1; } };
const TAG = 86_400_000;
const jetzt = 1_767_225_600_000;
const plan = P.bauen({ wochentage: [1, 3, 5], ziel: 'MUSKELAUFBAU' }, 0);
const grund = [...new Set(plan.tage.flatMap((t) => t.uebungen).filter((p) => P.grundSlot(p.slot) && T.katalogNachId[p.uebungId].art === 'GEWICHT').map((p) => p.uebungId))];
const trainings = (kg) => [0, 1, 2, 3, 4, 5].flatMap((w) => [1, 4].map((d) => T.workout({
  id: `w${w}-${d}`, start: jetzt - (6 - w) * 7 * TAG + d * TAG,
  bloecke: grund.map((id) => ({ uebungId: id, saetze: [0, 1, 2].map(() => T.satz({ gewicht: kg(w), wdh: 8, erledigt: true })) })),
})));
const K = T.katalogNachId;

ok('stockende Leistung erkannt', () => {
  const flach = trainings(() => 60);
  const b = P.Entlastung.pruefen(plan, flach, K, 80, jetzt);
  assert.ok(b && b.geprueft >= 2 && b.stockend.length === b.geprueft && b.text.startsWith('Bei '));
  assert.equal(P.Entlastung.pruefen(plan, trainings((w) => 60 + w * 2.5), K, 80, jetzt), null);
  assert.equal(P.Entlastung.pruefen(plan, flach.filter((w) => w.start > jetzt - 21 * TAG), K, 80, jetzt), null);
  assert.equal(P.Entlastung.pruefen({ ...plan, entlastungNichtJetzt: jetzt - 3 * TAG }, flach, K, 80, jetzt), null);
  assert.ok(P.Entlastung.pruefen({ ...plan, entlastungNichtJetzt: jetzt - 15 * TAG }, flach, K, 80, jetzt));
  assert.equal(P.Entlastung.pruefen({ ...plan, entlastungAb: jetzt - 20 * TAG }, flach, K, 80, jetzt), null);
});

ok('Woche ist leichter, gleiche Zahlen wie Android', () => {
  const p = { ...plan, entlastungAb: jetzt - 2 * TAG };
  assert.ok(P.Entlastung.aktiv(p, jetzt));
  assert.ok(!P.Entlastung.aktiv(p, jetzt + 5 * TAG));
  const w = trainings(() => 82.5);
  const normal = P.workoutAusPlan(p.tage[0], K, w, 'a', jetzt);
  const leicht = P.workoutAusPlan(p.tage[0], K, w, 'b', jetzt, true);
  const i = normal.bloecke.findIndex((b) => b.uebungId === grund[0]);
  assert.equal(normal.bloecke[i].saetze.length, 3);
  assert.equal(leicht.bloecke[i].saetze.length, 2);
  const g = leicht.bloecke[i].saetze[0].gewicht;
  assert.ok(g < 82.5 * 0.91 && g >= 82.5 * 0.9 - 5, String(g));
  assert.ok(leicht.bloecke[i].notiz.includes('Entlastungswoche') && leicht.bloecke[i].notiz.includes('noch ~4 Wdh.'), leicht.bloecke[i].notiz);
  // alte Pläne ohne Felder
  const alt = P.planLesen({ name: 'x', tage: [] });
  assert.equal(alt.entlastungAb, 0);
});
