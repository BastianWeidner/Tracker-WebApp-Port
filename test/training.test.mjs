// Übertragung der Android-Tests (KrafttrainingTest.kt, VerbrauchTest.kt). Aufruf: node test/training.test.mjs
import * as T from '../js/training-logik.js';
import assert from 'node:assert/strict';
const { Import, Rechnung, Belastung, Format, Verbrauch, katalogNachId, STANDARDS, KATALOG, finde } = T;
const ok = (n, f) => { try { f(); console.log('✓', n); } catch (e) { console.log('✗', n, e.stack); process.exitCode = 1; } };
const ms = (j, m, t, h = 0, min = 0) => Date.UTC(j, m - 1, t, h, min);
const leer = () => T.neuerStand();
const nah = (a, b, d = 0.01) => assert(Math.abs(a - b) <= d, `${a} ≠ ${b}`);

const strongAlt = `Date,Workout Name,Duration,Exercise Name,Set Order,Weight,Reps,Distance,Seconds,Notes,Workout Notes,RPE
2024-03-07 18:30:00,"Push Day",1h 5m,"Bench Press (Barbell)",1,60,10,0,0,"",,
2024-03-07 18:30:00,"Push Day",1h 5m,"Bench Press (Barbell)",2,80,8,0,0,"tief",,8.5
2024-03-07 18:30:00,"Push Day",1h 5m,"Bench Press (Barbell)",Rest Timer,0,0,0,90,"",,
2024-03-07 18:30:00,"Push Day",1h 5m,"Overhead Press (Dumbbell)",1,22.5,10,0,0,"",,
2024-03-07 18:30:00,"Push Day",1h 5m,"Plank",1,0,0,0,60,"",,
2024-03-07 18:30:00,"Push Day",1h 5m,"Zottelziehen",1,30,12,0,0,"",,
2024-03-09 10:00:00,"Pull Day",52m,"Pull Up",1,10,6,0,0,"",,
2024-03-09 10:00:00,"Pull Day",52m,"Lat Pulldown (Cable)",1,55,12,0,0,"",,`;

const strongNeu = `Workout #;Date;Workout Name;Duration (sec);Exercise Name;Set Order;Weight (kg);Reps;RPE;Distance (meters);Seconds;Notes;Workout Notes
1;2025-01-02 07:00:00;Beine;3600;Squat (Barbell);W;60;5;;0;0;;
1;2025-01-02 07:00:00;Beine;3600;Squat (Barbell);1;102,5;5;9;0;0;;
1;2025-01-02 07:00:00;Beine;3600;Running;1;0;0;;2500;600;;`;

const hevy = `"title","start_time","end_time","description","exercise_title","superset_id","exercise_notes","set_index","set_type","weight_lbs","reps","distance_miles","duration_seconds","rpe"
"Morning","22 Dec 2025, 08:00","22 Dec 2025, 09:10","","Deadlift (Barbell)",,"",0,"warmup",135,5,,,
"Morning","22 Dec 2025, 08:00","22 Dec 2025, 09:10","","Deadlift (Barbell)",,"",1,"normal",315,3,,,`;

const strongerExport = '﻿Stronger — Personal Data Export\r\nGenerated,2026-10-29T15:45:31.195Z\r\n\r\n' +
  '=== ACCOUNT ===\r\nName,Test\r\n\r\n' +
  '=== WORKOUT HISTORY ===\r\n' +
  'Date,Workout,Exercise,Set,Weight (kg),Reps,RPE,Duration (s),Distance (m),Personal Best,Notes\r\n' +
  '2026-03-19T18:53:50.725Z,Barbell Bench Press,1,40,10,,0,0,,\r\n' +
  '2026-03-19T18:53:50.725Z,Barbell Bench Press,2,50,8,,0,0,Yes,"tief, langsam"\r\n' +
  '2026-03-19T18:53:50.725Z,Lateral rise,1,10,16,,0,0,,\r\n' +
  '2024-02-24T00:00:00.000Z,Swimming in 100m,1,0,22,,,,,\r\n\r\n' +
  '=== BODYWEIGHT HISTORY ===\r\nDate,Weight (kg)\r\n\r\n' +
  '=== YOUR CUSTOM EXERCISES ===\r\nName,Bodyweight exercise\r\nLateral rise,No\r\nSwimming in 100m,Yes\r\n\r\n' +
  '=== YOUR COMMENTS ===\r\nDate,Comment\r\n2023-07-05T14:21:53.553Z,"mehrzeilig\r\n=== kein Abschnitt"\r\n';

ok('CSV mit Anführungszeichen und Semikolon', () => {
  assert.deepEqual(Import.csv('a;b;c\n"x;y";"sagt ""hi""";3\r\n\n'), [['a', 'b', 'c'], ['x;y', 'sagt "hi"', '3']]);
});

ok('Strong (alt) wird gelesen', () => {
  const e = Import.lese(strongAlt, leer(), null, true);
  assert.equal(e.quelle, 'Strong-Format');
  assert.equal(e.workouts.length, 2);
  const push = e.workouts[0];
  assert.equal(push.name, 'Push Day');
  assert.equal(push.start, ms(2024, 3, 7, 18, 30));
  assert.equal(push.dauerSek, 65 * 60);
  const bank = push.bloecke[0];
  assert.equal(bank.uebungId, 'bankdruecken-lh');
  assert.equal(bank.saetze.length, 2);
  assert.equal(bank.saetze[1].rpe, 8.5);
  assert.equal(bank.notiz, 'tief');
  assert.equal(push.bloecke[1].uebungId, 'schulterdruecken-kh');
  assert.equal(push.bloecke[2].uebungId, 'plank');
  assert.equal(push.bloecke[2].saetze[0].sekunden, 60);
  assert.equal(e.uebersprungen, 1);
  assert.equal(e.workouts[1].dauerSek, 52 * 60);
  assert.equal(e.workouts[1].bloecke[0].uebungId, 'klimmzug');
  assert.equal(e.workouts[1].bloecke[1].uebungId, 'latzug-kabel');
});

ok('Stronger-Export wird gelesen', () => {
  const e = Import.lese(strongerExport, leer(), null, true);
  assert.equal(e.quelle, 'Stronger-Export');
  assert.equal(e.zeilen, 4);
  assert.equal(e.workouts.length, 2);
  const w = e.workouts[1];
  assert.equal(w.start, Date.parse('2026-03-19T18:53:50.725Z'));
  const bank = w.bloecke[0];
  assert.equal(bank.uebungId, 'bankdruecken-lh');
  assert.deepEqual(bank.saetze.map((s) => [s.gewicht, s.wdh]), [[40, 10], [50, 8]]);
  assert.equal(bank.notiz, 'tief, langsam');
  assert.equal(w.bloecke[1].saetze[0].wdh, 16);
  assert.equal(e.uebungen.find((t) => t.name === 'Swimming in 100m').uebung.art, 'KOERPER');
  assert.equal(e.workouts[0].bloecke[0].saetze[0].wdh, 22);
});

ok('Stronger-Export wie in der App (Kopf, dann Zuordnung)', () => {
  assert.deepEqual(Import.kopf(strongerExport), ['Date', 'Exercise', 'Set', 'Weight (kg)', 'Reps', 'RPE', 'Duration (s)', 'Distance (m)', 'Personal Best', 'Notes']);
  const e = Import.lese(strongerExport, leer(), Import.erkenne(Import.kopf(strongerExport)), true);
  assert.equal(e.workouts.length, 2);
  assert.equal(e.saetze, 4);
});

ok('Titelzeilen vor der Tabelle werden übersprungen', () => {
  const text = 'Mein Trainingslog\nExportiert am 1.3.2024\n\nDatum;Übung;Gewicht;Wdh\n01.03.2024 18:00;Kniebeuge;100;5\n';
  assert.equal(Import.kopf(text)[0], 'Datum');
  const e = Import.lese(text, leer(), Import.erkenne(Import.kopf(text)), true);
  assert.equal(e.workouts[0].bloecke[0].saetze[0].gewicht, 100);
});

ok('Unbekannte Übung wird angelegt und beim zweiten Import wiedergefunden', () => {
  const e = Import.lese(strongAlt, leer(), null, true);
  assert.equal(e.neueUebungen.length, 1);
  assert.equal(e.neueUebungen[0].name, 'Zottelziehen');
  assert(e.neueUebungen[0].id.startsWith('e:'));
  assert.equal(e.ohneMuskeln.length, 1);
  const [stand] = Import.uebernehmen(leer(), e);
  assert.equal(Import.lese(strongAlt, stand, null, true).neueUebungen.length, 0);
});

ok('Doppelte Trainings werden übersprungen', () => {
  const e = Import.lese(strongAlt, leer(), null, true);
  const [s1, d1] = Import.uebernehmen(leer(), e);
  assert.equal(d1, 0);
  const [s2, d2] = Import.uebernehmen(s1, e);
  assert.equal(d2, 2);
  assert.equal(s2.workouts.length, 2);
  assert.equal(s2.uebungen.length, 1);
});

ok('Strong (neu): Sekunden und Aufwärmen', () => {
  const w = Import.lese(strongNeu, leer(), null, true).workouts[0];
  assert.equal(w.dauerSek, 3600);
  assert.equal(w.bloecke[0].uebungId, 'kniebeuge-lh');
  assert.equal(w.bloecke[0].saetze[0].typ, 'AUFWAERMEN');
  assert.equal(w.bloecke[0].saetze[1].gewicht, 102.5);
  assert.equal(w.bloecke[1].uebungId, 'laufen');
  assert.equal(w.bloecke[1].saetze[0].meter, 2500);
});

ok('Hevy in Pfund', () => {
  const e = Import.lese(hevy, leer(), null, true);
  assert.equal(e.quelle, 'Hevy-Format');
  const w = e.workouts[0];
  assert.equal(w.start, ms(2025, 12, 22, 8, 0));
  assert.equal(w.dauerSek, 70 * 60);
  assert.equal(w.bloecke[0].uebungId, 'kreuzheben-lh');
  assert.equal(w.bloecke[0].saetze[0].typ, 'AUFWAERMEN');
  nah(w.bloecke[0].saetze[1].gewicht, 142.88);
});

ok('Eigene Tabelle auf Deutsch', () => {
  const csv = 'Datum;Übung;Satz;Gewicht;Wdh\n13.02.2024 17:45;Bankdrücken (Langhantel);1;70;10\n13.02.2024 17:45;Kniebeuge;2;100;5';
  const e = Import.lese(csv, leer(), null, true);
  assert.equal(e.quelle, 'CSV');
  assert.equal(e.workouts[0].start, ms(2024, 2, 13, 17, 45));
  assert.deepEqual(e.workouts[0].bloecke.map((b) => b.uebungId), ['bankdruecken-lh', 'kniebeuge-lh']);
});

ok('Fehlende Spalten geben verständlichen Fehler', () => {
  assert.throws(() => Import.lese('Name,Alter\nA,3', leer(), null, true), T.ImportFehler);
  assert.throws(() => Import.lese('', leer(), null, true), T.ImportFehler);
});

ok('Zuordnung von Hand überschreibt Erkennung', () => {
  const csv = 'Wann,Was,Kilo,Mal\n2024-05-01,Squat,100,5';
  assert.throws(() => Import.lese(csv, leer(), null, true), T.ImportFehler);
  const z = { spalten: { DATUM: 0, UEBUNG: 1, GEWICHT: 2, WDH: 3 }, gewichtLb: false, meterJeEinheit: 1000, dauerInSekunden: false };
  assert.equal(Import.lese(csv, leer(), z, true).workouts[0].bloecke[0].saetze[0].gewicht, 100);
});

ok('Datumsformate', () => {
  const z = (t, tagZuerst) => Import.zeitpunkt(t, true, tagZuerst);
  assert.equal(z('2024-03-07 18:30:00'), ms(2024, 3, 7, 18, 30));
  assert.equal(z('2024-03-07T18:30:00Z'), ms(2024, 3, 7, 18, 30));
  assert.equal(z('07.03.2024'), ms(2024, 3, 7));
  assert.equal(z('Dec 22, 2025 8:05 PM'), ms(2025, 12, 22, 20, 5));
  assert.equal(z('22. Dez. 2025, 08:00'), ms(2025, 12, 22, 8, 0));
  assert.equal(z('02/13/2024'), ms(2024, 2, 13));
  assert.equal(z('07/03/2024', true), ms(2024, 3, 7));
  assert.equal(z('1700000000'), 1_700_000_000_000);
  assert.equal(z('gestern'), null);
  assert.equal(z('2024-02-31'), null);
});

ok('Zahlen und Dauer', () => {
  assert.equal(Import.zahl('82,5'), 82.5);
  assert.equal(Import.zahl('1.234,5'), 1234.5);
  assert.equal(Import.zahl('1,234.5'), 1234.5);
  assert.equal(Import.zahl('60 kg'), 60);
  assert.equal(Import.zahl(''), null);
  assert.equal(Import.sekunden('1h 5m'), 3900);
  assert.equal(Import.sekunden('1:30'), 90);
  assert.equal(Import.sekunden('1:02:03'), 3723);
  assert.equal(Import.sekunden('45s'), 45);
  assert.equal(Import.sekunden('50', true), 3000);
});

ok('Katalog erkennt Schreibweisen', () => {
  assert.equal(finde('Bench Press (Dumbbell)').uebung?.id, 'bankdruecken-kh');
  assert.equal(finde('Dumbbell Bench Press').uebung?.id, 'bankdruecken-kh');
  assert.equal(finde('Triceps Pushdown (Cable - Straight Bar)').uebung?.id, 'trizepsdruecken-kabel');
  assert.equal(finde('Pull Up (Weighted)').uebung?.id, 'klimmzug');
  assert.equal(finde('Rowing (Machine)').uebung?.id, 'rudergeraet');
  assert.equal(finde('Leg Press').uebung?.id, 'beinpresse-ma');
  assert.equal(finde('Kniebeuge (Langhantel)').uebung?.id, 'kniebeuge-lh');
  const t = finde('Bench Press (Kettlebell)');
  assert.equal(t.uebung, null);
  assert.deepEqual(t.primaer, ['BRUST']);
  assert.deepEqual(finde('Spider Curl (Dumbbell)').primaer, ['BIZEPS']);
  assert.deepEqual(finde('Donkey Calf Raise').primaer, ['WADEN']);
  assert.equal(finde('Zottelziehen').primaer.length, 0);
});

ok('Katalog-IDs eindeutig, Standards vorhanden', () => {
  assert.equal(KATALOG.length, Object.keys(katalogNachId).length);
  assert(KATALOG.length > 140, KATALOG.length);
  for (const id of Object.keys(STANDARDS)) assert(katalogNachId[id], id);
});

ok('Unterstützte Klimmzüge zählen negativ', () => {
  const csv = 'Date,Exercise Name,Set Order,Weight,Reps\n2024-01-01 10:00:00,Assisted Pull Up,1,20,8';
  const b = Import.lese(csv, leer(), null, true).workouts[0].bloecke[0];
  assert.equal(b.uebungId, 'klimmzug');
  assert.equal(b.saetze[0].gewicht, -20);
  assert.equal(Rechnung.last(b.saetze[0], 'KOERPER', 82), 62);
});

const S = (gewicht, wdh, x = {}) => T.satz({ gewicht, wdh, ...x });
const training = (id, start, uebung, ...saetze) => T.workout({ id, start, bloecke: [{ uebungId: uebung, saetze }] });

ok('1RM und Volumen', () => {
  assert.equal(Rechnung.e1rm(100, 1), 100);
  nah(Rechnung.e1rm(100, 6), 120, 0.001);
  assert.equal(Rechnung.e1rm(100, 0), 0);
  assert.equal(Rechnung.e1rm(50, 15), Rechnung.e1rm(50, 30));
  const w = training('w', 0, 'bankdruecken-lh', S(40, 10, { typ: 'AUFWAERMEN' }), S(80, 8), S(80, 7, { erledigt: false }));
  const z = Rechnung.zusammenfassung(w, katalogNachId, 82);
  assert.equal(z.saetze, 1);
  assert.equal(z.volumen, 640);
});

ok('Verlauf und Rekorde', () => {
  const ws = [training('b', ms(2024, 1, 8), 'bankdruecken-lh', S(85, 5)), training('a', ms(2024, 1, 1), 'bankdruecken-lh', S(80, 8), S(80, 8))];
  const v = Rechnung.verlauf('bankdruecken-lh', ws, 'GEWICHT', 82);
  assert.deepEqual(v.map((p) => p.workoutId), ['a', 'b']);
  assert.equal(v[0].volumen, 1280);
  const r = Rechnung.rekorde(v);
  assert.equal(r.maxGewicht.wert, 85);
  assert.equal(r.volumen.start, ms(2024, 1, 1));
  assert.equal(r.e1rm.wert, v[0].e1rm);
  const neu = Rechnung.neueRekorde(ws[0], ws, katalogNachId, 82);
  assert(neu.some((x) => x.includes('schwerstes Gewicht 85 kg')), neu.join());
  assert(!neu.some((x) => x.includes('Volumen')));
});

ok('Letzte Sätze als Vorschlag', () => {
  const ws = [training('a', 1000, 'kniebeuge-lh', S(100, 5)), training('b', 2000, 'kniebeuge-lh', S(105, 5))];
  assert.equal(Rechnung.letzteSaetze('kniebeuge-lh', ws)[0].gewicht, 105);
  assert.equal(Rechnung.letzteSaetze('kniebeuge-lh', ws, 2000)[0].gewicht, 100);
  assert.equal(Rechnung.letzteSaetze('latzug-kabel', ws).length, 0);
});

ok('Sätze je Muskel', () => {
  const ws = [training('a', ms(2024, 1, 1), 'bankdruecken-lh', S(80, 8), S(80, 8), S(40, 10, { typ: 'AUFWAERMEN' }))];
  const m = Belastung.saetze(ws, katalogNachId, ms(2024, 1, 1), ms(2024, 1, 8));
  assert.equal(m.BRUST, 2);
  assert.equal(m.TRIZEPS, 1);
  assert.equal(m.QUADRIZEPS, 0);
  assert.equal(Belastung.saetze(ws, katalogNachId, ms(2024, 1, 2), ms(2024, 1, 8)).BRUST, 0);
});

ok('Erholung klingt ab', () => {
  const start = ms(2024, 1, 1, 10);
  const ws = [training('a', start, 'kniebeuge-lh', ...Array.from({ length: 8 }, () => S(100, 5)))];
  const gleich = Belastung.erholung(ws, katalogNachId, start);
  nah(gleich.QUADRIZEPS, 0, 0.001);
  assert.equal(gleich.BRUST, 1);
  assert(Belastung.erholung(ws, katalogNachId, start + 72 * 3_600_000).QUADRIZEPS > 0.94);
  const mitte = Belastung.erholung(ws, katalogNachId, start + 24 * 3_600_000).QUADRIZEPS;
  assert(mitte >= 0.5 && mitte <= 0.75, String(mitte));
});

ok('Kraftniveau', () => {
  assert.deepEqual(Belastung.punkte(0.25, STANDARDS['bankdruecken-lh']), [0, 10]);
  assert.deepEqual(Belastung.punkte(1.25, STANDARDS['bankdruecken-lh']), [3, 60]);
  assert.deepEqual(Belastung.punkte(3.0, STANDARDS['bankdruecken-lh']), [5, 100]);
  const n = Belastung.kraftniveau([training('a', 0, 'bankdruecken-lh', S(100, 1))], katalogNachId, 80);
  assert.equal(n.BRUST.stufe, 3);
  assert.equal(n.TRIZEPS, undefined);
});

ok('Speichern und Laden (auch Android-JSON ohne Standardwerte)', () => {
  const [s] = Import.uebernehmen(leer(), Import.lese(strongAlt, leer(), null, true));
  assert.deepEqual(T.standLesen(JSON.parse(JSON.stringify(s))), s);
  assert.deepEqual(T.standLesen({ unbekannt: 1 }), leer());
  const android = T.standLesen({ workouts: [{ id: 'x', start: 5, bloecke: [{ uebungId: 'kniebeuge-lh', saetze: [{ gewicht: 100, wdh: 5 }, { typ: 'AUFWAERMEN', wdh: 8 }] }] }] });
  assert.equal(android.workouts[0].bloecke[0].saetze[0].erledigt, true);
  assert.equal(android.workouts[0].bloecke[0].saetze[1].typ, 'AUFWAERMEN');
  assert.equal(android.einstellungen.pauseSek, 90);
});

ok('Formatierung', () => {
  assert.equal(Format.zahl(1234.5), '1.234,5');
  assert.equal(Format.satz(S(80, 8), 'GEWICHT'), '80 kg × 8');
  assert.equal(Format.satz(S(10, 6, { rpe: 8 }), 'KOERPER'), '+10 kg × 6 @8');
  assert.equal(Format.satz(T.satz({ meter: 2500, sekunden: 600 }), 'CARDIO'), '2,5 km in 10 min');
  assert.equal(Format.dauer(3900), '1 h 5 min');
  assert.equal(Format.datum(ms(2024, 3, 7), true), 'Do, 7. März 2024');
});

ok('Verbrauch (Netto-MET)', () => {
  const kraft = T.workout({ id: 'k', start: 0, bloecke: [{ uebungId: 'bankdruecken-lh', saetze: Array.from({ length: 16 }, () => ({ gewicht: 80, wdh: 8 })) }] });
  // 16 Sätze × 2,5 min = 40 min, (5 − 1) × 80 kg × 2/3 h ≈ 213 kcal
  assert.equal(Verbrauch.kcal(kraft, katalogNachId, 80), 213);
  const mitDauer = { ...kraft, dauerSek: 3600 };
  assert.equal(Verbrauch.kcal(mitDauer, katalogNachId, 80), 320);
  const lauf = T.workout({ id: 'l', start: 0, bloecke: [{ uebungId: 'laufen', saetze: [{ meter: 5000, sekunden: 1800 }] }] });
  // 10 km/h → MET 10: (10 − 1) × 80 × 0,5 = 360
  assert.equal(Verbrauch.kcal(lauf, katalogNachId, 80), 360);
});

ok('Maschinen mit Gewichtsblock zählen kein Körpergewicht', () => {
  const art = (id) => T.KATALOG.find((u) => u.id === id).art;
  assert.equal(art('trizepsdips-ma'), 'GEWICHT');
  assert.equal(art('crunch-ma'), 'GEWICHT');
  assert.equal(art('trizepsdips'), 'KOERPER');
  assert.equal(art('dips-ma'), 'KOERPER');
  assert.equal(art('hyperext-ma'), 'GEWICHT');
});

ok('Schalter „mit Unterstützung“ nur bei passenden Übungen, Last wird abgezogen', () => {
  const u = (id) => T.katalogNachId[id];
  assert.ok(T.unterstuetzbar(u('klimmzug-ma')));
  assert.ok(T.unterstuetzbar(u('dips')));
  assert.ok(!T.unterstuetzbar(u('liegestuetz')));
  assert.ok(!T.unterstuetzbar(u('trizepsdips-ma')));
  assert.ok(T.unterstuetzbar(T.uebung({ id: 'eigen-x', name: 'Eigene', art: 'KOERPER' })));
  assert.equal(T.Rechnung.last({ gewicht: -20, wdh: 8 }, 'KOERPER', 86), 66);
});

ok('Teilmuskeln: jede Bewegung zugeordnet, Gruppen passen, eigene Übungen belasten alle Teile', () => {
  for (const b of T.BEWEGUNGEN) {
    const u = T.KATALOG.find((x) => x.id.split('-')[0] === b.key);
    const [p] = T.Teile.von(u);
    assert.ok(p.length, 'keine Teilmuskeln: ' + b.key);
    assert.deepEqual([...new Set(p.map((t) => T.Teil[t].gruppe))], u.primaer, b.key);
  }
  assert.deepEqual(T.Teile.von(T.katalogNachId['schraegbank-lh'])[0], ['BRUST_OBEN']);
  assert.deepEqual(T.Teile.von(T.katalogNachId['seitheben-kh'])[0], ['SCHULTER_SEITE']);
  const eigen = T.uebung({ id: 'e:1', name: 'X', primaer: ['SCHULTERN'] });
  assert.deepEqual(T.Teile.von(eigen)[0], ['SCHULTER_VORN', 'SCHULTER_SEITE', 'SCHULTER_HINTEN', 'ROTATOREN']);
  // Belastung je Teil: 3 Sätze Schrägbank = 3 obere Brust, 1,5 vordere Schulter
  const w = T.workout({ id: 'w', start: 1000, bloecke: [{ uebungId: 'schraegbank-lh', saetze: [{ gewicht: 60, wdh: 8 }, { gewicht: 60, wdh: 8 }, { gewicht: 60, wdh: 8 }] }] });
  const st = T.Belastung.saetzeTeile([w], T.katalogNachId, 0, 2000);
  assert.equal(st.BRUST_OBEN, 3); assert.equal(st.SCHULTER_VORN, 1.5); assert.equal(st.BRUST_UNTEN, 0);
  const er = T.Belastung.erholungTeile([w], T.katalogNachId, 1000);
  assert.ok(er.BRUST_OBEN < 1 && er.BRUST_UNTEN === 1);
});

// ---------- Ausdauer (wie CardioTest.kt) ----------
{
  const { Cardio } = T;
  const u = (id) => katalogNachId[id];
  const S = (x) => T.satz(x);
  const tag = (t, h = 18) => ms(2026, 11, 9 + t, h);
  const tagVon = (x) => new Date(x).toISOString().slice(0, 10);

  ok('Cardio: Stufe aus Tempo und Eingabe', () => {
    assert.equal(Cardio.stufe(S({ meter: 5000, sekunden: 1800 }), u('laufen')), 'INTENSIV');
    assert.equal(Cardio.stufe(S({ meter: 5000, sekunden: 3600 }), u('laufen')), 'MODERAT');
    assert.equal(Cardio.stufe(S({ meter: 15000, sekunden: 3600 }), u('radfahren')), 'MODERAT');
    assert.equal(Cardio.stufe(S({ meter: 25000, sekunden: 3600 }), u('radfahren')), 'INTENSIV');
    assert.equal(Cardio.stufe(S({ sekunden: 1800 }), u('rudergeraet')), 'MODERAT');
    assert.equal(Cardio.stufe(S({ sekunden: 600 }), u('seilspringen')), 'INTENSIV');
    assert.equal(Cardio.stufe(S({ meter: 5000, sekunden: 1800, intensitaet: 'LOCKER' }), u('laufen')), 'LOCKER');
  });

  ok('Cardio: MET für den Verbrauch', () => {
    nah(Cardio.met(S({ meter: 5000, sekunden: 1800 }), u('laufen')), 10);
    nah(Cardio.met(S({ sekunden: 1800 }), u('schwimmen')), 5);
    nah(Cardio.met(S({ sekunden: 1800, intensitaet: 'INTENSIV' }), u('schwimmen')), 8);
    nah(Cardio.met(S({ meter: 5000, sekunden: 1800, intensitaet: 'LOCKER' }), u('laufen')), 2.8);
    // Ergometer ohne Tempo: moderat, MET 5 → (5 − 1) × 82 × 0,5 h = 164
    const rad = T.workout({ id: 'r', bloecke: [{ uebungId: 'radfahren', saetze: [{ sekunden: 1800 }] }] });
    assert.equal(Verbrauch.kcal(rad, katalogNachId, 82), 164);
  });

  ok('Cardio: Woche nach WHO', () => {
    const ws = [
      Cardio.eintrag('a', u('radfahren'), tag(0), 60, 0, null),
      Cardio.eintrag('b', u('laufen'), tag(2), 30, 6, null),
      Cardio.eintrag('c', u('schwimmen'), tag(3), 40, 0, 'LOCKER'),
      T.workout({ id: 'k1', start: tag(1), bloecke: [{ uebungId: 'bankdruecken-lh', saetze: [{ gewicht: 80, wdh: 8 }] }] }),
      T.workout({ id: 'k2', start: tag(1, 20), bloecke: [{ uebungId: 'kniebeuge-lh', saetze: [{ gewicht: 100, wdh: 5 }] }] }),
      Cardio.eintrag('alt', u('laufen'), tag(-1), 30, 0, null),
    ];
    const w = Cardio.woche(ws, katalogNachId, tag(0, 0), tag(7, 0), 150, tagVon);
    assert.equal(w.minuten, 130); assert.equal(w.zielMinuten, 140); assert.equal(w.intensivMinuten, 30);
    assert.equal(w.einheiten, 3); assert.equal(w.kraftTage, 1); assert.equal(w.geschafft, false); assert.equal(w.offen, 10);
    assert.equal(w.jeSport[0][0], 'Radfahren');
  });

  ok('Cardio zählt nicht als harter Satz, aber für die Erholung', () => {
    const ws = [Cardio.eintrag('a', u('laufen'), tag(0), 90, 0, 'INTENSIV'), T.workout({ id: 'k', start: tag(1), bloecke: [{ uebungId: 'kniebeuge-lh', saetze: [1, 2, 3].map(() => ({ gewicht: 100, wdh: 5 })) }] })];
    nah(Belastung.saetze(ws, katalogNachId, tag(0, 0), tag(7, 0)).QUADRIZEPS, 3);
    assert.ok(Belastung.erholung([ws[0]], katalogNachId, tag(0, 20)).QUADRIZEPS < 1);
  });

  ok('Cardio: Sicherung mit Intensität und Ziel', () => {
    const st = T.standLesen({ workouts: [{ id: 'x', bloecke: [{ uebungId: 'laufen', saetze: [{ sekunden: 600, intensitaet: 'INTENSIV' }, { sekunden: 60, intensitaet: 'QUATSCH' }] }] }], einstellungen: { cardioZielMin: 300 } });
    assert.equal(st.workouts[0].bloecke[0].saetze[0].intensitaet, 'INTENSIV');
    assert.equal(st.workouts[0].bloecke[0].saetze[1].intensitaet, null);
    assert.equal(st.einstellungen.cardioZielMin, 300);
    assert.equal(T.standLesen({ workouts: [] }).einstellungen.cardioZielMin, 150);
    assert.equal(Format.satz(st.workouts[0].bloecke[0].saetze[0], 'CARDIO'), '10 min 🥵');
  });
}

// Scheibenrechner (ScheibenTest.kt)
{
  const { Scheiben } = T;
  ok('Scheiben je Seite von groß nach klein', () => {
    const e = Scheiben.rechnen(102.5);
    assert.deepEqual(e.jeSeite, [25, 15, 1.25]);
    assert.equal(e.rest, 0);
    assert.equal(Scheiben.text(e), 'je Seite 25 + 15 + 1,25');
  });
  ok('Scheiben mit anderer Stange', () => assert.deepEqual(Scheiben.rechnen(55, 15).jeSeite, [20]));
  ok('Scheiben: nichts über der Stange', () => { assert.equal(Scheiben.rechnen(20), null); assert.equal(Scheiben.rechnen(12), null); });
  ok('Scheiben: Rest, wenn es nicht aufgeht', () => {
    const e = Scheiben.rechnen(63);
    assert.deepEqual(e.jeSeite, [20, 1.25]);
    assert.equal(Scheiben.text(e), 'je Seite 20 + 1,25 (0,5 kg gehen nicht auf)');
  });
  ok('Scheiben: Langhantel erkennen', () => {
    assert.equal(Scheiben.langhantel(T.uebung({ id: 'kniebeuge-lh', name: 'Kniebeuge (Langhantel)' })), true);
    assert.equal(Scheiben.langhantel(T.uebung({ id: 'e:1', name: 'Langhantel-Rudern eng' })), true);
    assert.equal(Scheiben.langhantel(T.uebung({ id: 'bankdruecken-kh', name: 'Bankdrücken (Kurzhantel)' })), false);
    assert.equal(Scheiben.langhantel(T.uebung({ id: 'klimmzug', name: 'Klimmzug', art: 'KOERPER' })), false);
  });
  ok('Stange in den Einstellungen', () => {
    assert.equal(T.einstellungen({}).stangeKg, 20);
    assert.equal(T.einstellungen({ stangeKg: 15 }).stangeKg, 15);
    assert.equal(T.einstellungen({ stangeKg: 7 }).stangeKg, 20);
  });
}


// ---------- Training als Bild (wie TrainingsbildTest.kt) ----------
import * as Bild from '../js/trainingsbild.js';
ok('Trainingsbild: Punkte, Stufen, Daten, Dateiname', () => {
  const satz = (gewicht, wdh) => ({ gewicht, wdh, erledigt: true });
  const bank = KATALOG.find((u) => u.name === 'Bankdrücken') || KATALOG.find((u) => u.primaer.includes('BRUST'));
  const w = T.workout({ id: 'a', name: 'Push Tag', start: ms(2026, 12, 7, 18), dauerSek: 4320, bloecke: [
    { uebungId: bank.id, saetze: [satz(80, 8), satz(85, 6)] },
    { uebungId: bank.id, saetze: [satz(70, 10)] },
  ] });
  const p = Bild.punkte(w, katalogNachId);
  const [haupt] = T.Teile.von(bank);
  assert.equal(p[haupt[0]], 2);
  assert.equal(Bild.stufe(0.5), 1); assert.equal(Bild.stufe(1.5), 2); assert.equal(Bild.stufe(2), 3); assert.equal(Bild.stufe(0), 0);
  const d = Bild.daten(w, [w], katalogNachId, 82);
  assert.equal(d.saetze, 3);
  assert.equal(d.stufen[haupt[0]], 3);
  assert.equal(d.zeilen.length, 1);
  assert.equal(d.zeilen[0].satz, '85 kg × 6');
  assert.equal(d.rekord, null);
  assert.deepEqual(Bild.dauerKurz(4320), ['1:12', 'h']);
  assert.deepEqual(Bild.dauerKurz(2880), ['48', 'min']);
  assert.deepEqual(Bild.dauerKurz(0), ['–', '']);
  assert.equal(Bild.tausender(8940), '8.940');
  assert.equal(Bild.dateiname({ ...w, name: 'Push Tag – Brust/Schulter' }, 'HELL'), 'training-push-tag-brust-schulter-7-12-26-hell.png');
});
