// Übertragung der Android-Tests (MobilTest.kt) für Aufwärmen, Dehnen und Stabi. Aufruf: node test/mobil.test.mjs
// test/daten/mobil-referenz.json kommt aus der Android-App (gleicher Kontext → gleicher Vorschlag).
import * as M from '../js/mobil-logik.js';
import * as T from '../js/training-logik.js';
import DATEN from '../js/figuren-daten.js';
import { figurSvg } from '../js/figuren.js';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const ok = (n, f) => { try { f(); console.log('✓', n); } catch (e) { console.log('✗', n, e.stack); process.exitCode = 1; } };
const ref = JSON.parse(readFileSync(new URL('./daten/mobil-referenz.json', import.meta.url), 'utf8'));
const ids = (r) => r.eintraege.map((e) => e.uebungId);

ok('Zufall und hashCode wie Kotlin', () => {
  [0, 1, -1, 20435002, 123456789012345, -98765432123].forEach((s, i) => {
    const z = M.zufall(s);
    ref.zufall[i].forEach((d) => assert.equal(z.nextDouble(), d));
  });
  for (const [s, h] of Object.entries(ref.hash)) assert.equal(M.hashCode(s), h);
});

ok('Katalog und Abläufe stimmen', () => {
  assert.equal(M.UEBUNGEN.length, Object.keys(M.nachId).length);
  M.MOBIL_ARTEN.forEach((a) => assert.ok(M.UEBUNGEN.filter((u) => u.art === a).length >= 45));
  assert.ok(M.ROUTINEN.length >= 20);
  for (const r of M.ROUTINEN) {
    for (const e of r.eintraege) assert.equal(M.uebung(e.uebungId)?.art, r.art, `${r.id} ${e.uebungId}`);
    assert.equal(M.dauer(r), ref.dauer[r.id], r.id);
  }
});

ok('jede Übung hat ein Bild', () => {
  for (const u of M.UEBUNGEN) {
    const f = M.figur(u.id);
    assert.ok(f && DATEN.muster[f.muster], u.id);
    for (const x of [0, 0.5, 1]) assert.ok(figurSvg(DATEN.muster[f.muster], f.geraet, M.teile(u), [], x).length > 100, u.id);
  }
});

ok('gleiche Vorschläge wie die Android-App', () => {
  assert.ok(ref.passend.length > 50);
  for (const f of ref.passend) {
    for (const a of M.MOBIL_ARTEN) {
      const r = M.passend(a, f);
      const soll = f.ergebnis[a];
      assert.deepEqual(ids(r), soll.eintraege.map((e) => e.uebungId), `${a} ${JSON.stringify({ ...f, ergebnis: undefined })}`);
      assert.equal(r.name, soll.name);
      assert.equal(r.runden, soll.runden);
    }
  }
});

ok('fehlende Geräte ersetzen wie die Android-App', () => {
  [[], ['BAND'], ['KB', 'BANK']].forEach((v, i) => {
    M.ROUTINEN.forEach((r, j) => assert.deepEqual(ids(M.anpassen(r, v)), ref.anpassen['v' + i][j].eintraege.map((e) => e.uebungId), r.id));
  });
  for (const r of M.ROUTINEN) assert.deepEqual(M.geraete(M.anpassen(r, [])), []);
});

ok('Schritte mit Seiten und Runden', () => {
  const r = { id: 't', name: 'T', art: 'STABI', eintraege: [{ uebungId: 's-unterarmstuetz' }, { uebungId: 's-seitstuetz', sek: 20 }], runden: 2, rundenPauseSek: 30 };
  const s = M.schritte(r);
  assert.equal(s.length, 12);
  assert.deepEqual(s.slice(0, 6).map((x) => x.seite), [null, null, null, 'links', 'rechts', 'rechts']);
  assert.ok(s[6].rundenPause && s[6].sek === 30);
  const k = { id: 't', name: 'T', art: 'DEHNEN', eintraege: [{ uebungId: 'd-kind' }, { uebungId: 'd-quad' }], runden: 1, rundenPauseSek: 30 };
  const sk = M.schritte(k);
  assert.deepEqual(M.geschafft(sk, 5), ['d-kind']);
  assert.deepEqual(M.geschafft(sk, sk.length), ['d-kind', 'd-quad']);
});

ok('Kontext aus dem Stand', () => {
  const ms = new Date(2026, 11, 13, 18).getTime();
  const w = T.workout({ id: 'w', start: ms, bloecke: [{ uebungId: 'kniebeuge-lh', saetze: [] }] });
  const stand = { ...T.neuerStand(), plan: { tage: [], wunsch: { ziel: 'KRAFT' } }, einstellungen: { ...T.einstellungen(), mobilGeraete: ['BAND'] },
    mobil: [{ id: '1', name: 'A', art: 'AUFWAERMEN', start: 5, dauerSek: 300, uebungen: ['a-hampelmann'] }] };
  const k = M.kontext('AUFWAERMEN', w, stand, T.uebungMap(stand), ms, 2);
  assert.equal(k.ziel, 'KRAFT');
  assert.deepEqual(k.vorhanden, ['BAND']);
  assert.deepEqual(k.zuletzt, ['a-hampelmann']);
  assert.ok(k.haupt.includes('QUADRIZEPS'));
  assert.equal(k.seed, 20800 * 1000 + 2); // 13.12.2026 = Tag 20800 seit 1970
  assert.deepEqual(M.kontext('STABI', w, stand, T.uebungMap(stand), ms).muskeln, []);
});

ok('alte Stände laden, Mobil bleibt in der Sicherung', () => {
  const alt = T.standLesen({ workouts: [], einstellungen: { pauseSek: 60 } });
  assert.deepEqual(alt.mobil, []);
  assert.deepEqual(alt.routinen, []);
  assert.ok(alt.einstellungen.mobilTab && alt.einstellungen.mobilVorschlag && alt.einstellungen.mobilTon);
  assert.equal(alt.einstellungen.stabiZiel, 2);
  assert.deepEqual(alt.einstellungen.mobilGeraete, []);
  const neu = T.standLesen({ ...alt, mobil: [{ id: 'x', name: 'R', art: 'STABI', start: 5, dauerSek: 300, uebungen: ['s-deadbug'] }],
    routinen: [{ id: 'e:1', name: 'Meins', art: 'DEHNEN', eintraege: [{ uebungId: 'd-kind', sek: 60 }] }],
    einstellungen: { ...alt.einstellungen, mobilTab: false, mobilGeraete: ['KB', 'quatsch'] } });
  assert.equal(neu.mobil[0].uebungen[0], 's-deadbug');
  assert.equal(neu.routinen[0].eintraege[0].sek, 60);
  assert.equal(neu.einstellungen.mobilTab, false);
  assert.deepEqual(neu.einstellungen.mobilGeraete, ['KB']);
});
