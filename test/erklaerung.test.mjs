// Erklärung und Motivation je Übung (Port von ErklaerungTest.kt). test/daten/erklaerung-referenz.json kommt aus der
// Android-App (gleiche Übung, gleicher Plan, gleiche Trainings → gleicher Text). Aufruf: node test/erklaerung.test.mjs
import * as T from '../js/training-logik.js';
import * as P from '../js/plan-logik.js';
import * as E from '../js/erklaerung.js';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const ok = (n, f) => { try { f(); console.log('✓', n); } catch (e) { console.log('✗', n, e.stack); process.exitCode = 1; } };

ok('jede Katalogübung hat Ablauf und Wozu', () => {
  for (const u of T.KATALOG) {
    const i = E.fuer(u, null, [], 80);
    assert.ok(i.kurz && i.ablauf.length >= 2, u.id);
    assert.ok(i.wozu.length, u.id);
    assert.equal(i.imPlan.length, 0);
    assert.ok(i.motivation[0].startsWith('Neu für dich'));
  }
});

ok('gleiche Texte wie die Android-App', () => {
  const ref = JSON.parse(readFileSync(new URL('./daten/erklaerung-referenz.json', import.meta.url), 'utf8'));
  const workouts = ref.workouts.map((w) => T.workout(w));
  const plaene = ref.plaene.map((w) => P.bauen(w, 0));
  assert.ok(ref.faelle.length > 100);
  for (const f of ref.faelle) {
    const i = E.fuer(T.katalogNachId[f.id], plaene[f.plan], workouts, 80);
    assert.deepEqual([[i.kurz], i.ablauf, i.wozu, i.imPlan, i.motivation], f.info, `${f.plan} ${f.id}`);
  }
});
