// Teilen-Bild (Logik). Aufruf: node test/teilbild.test.mjs — gleiche Fälle wie TeilbildTest.kt der Android-App.
import * as T from '../js/teilbild.js';
import assert from 'node:assert/strict';
const ok = (n, f) => { try { f(); console.log('✓', n); } catch (e) { console.log('✗', n, e.stack); process.exitCode = 1; } };
const n = { kcal: 2450.4, eiweiss: 181.6, kohlenhydrate: 250, fett: 70.2 };

ok('ohne Fett nur kcal, Protein, Carbs', () => {
  const i = T.inhalt('Heute', n, false);
  assert.equal(i.kcal.zahl, '2.450');
  assert.deepEqual(i.makros.map((m) => m.name), ['Protein', 'Carbs']);
  assert.deepEqual(i.makros.map((m) => m.zahl), ['182', '250']);
  assert.equal(i.fusszeile, 'Food & Boost');
  assert.equal(i.signatur, 'by BW');
});

ok('mit Fett und Ziel', () => {
  const i = T.inhalt('  ', n, true, { kcal: 2900, eiweiss: 164, kohlenhydrate: 340, fett: 97 });
  assert.equal(i.titel, 'Heute');
  assert.equal(i.kcal.zahl, '2.450 / 2.900');
  assert.deepEqual(i.makros.map((m) => m.zahl), ['182 / 164', '250 / 340', '70 / 97']);
});

ok('Tausender und Dateiname', () => {
  assert.equal(T.tausender(0.2), '0');
  assert.equal(T.tausender(12345), '12.345');
  assert.equal(T.tausender(999), '999');
  assert.equal(T.dateiname('Haferflocken mit Whey!'), 'food-boost-haferflocken-mit-whey.png');
  assert.equal(T.dateiname('Müsli'), 'food-boost-muesli.png');
});

// ---------- Weitere Layouts, Aufbau/Diät, Mikro-Score (2026-12-08, wie TeilbildErfolgeTest.kt, KcalArtTest.kt, MikroScoreTest.kt) ----------
import { KcalArt, MikroScore, Mikros } from '../js/logik.js';

ok('KcalArt: Aufbau Mindestwert, Diät Höchstwert, Halten Bereich', () => {
  assert.equal(KcalArt.von('ZUNEHMEN'), KcalArt.MINDESTENS);
  assert.equal(KcalArt.von('ABNEHMEN'), KcalArt.HOECHSTENS);
  assert.equal(KcalArt.von(undefined), KcalArt.BEREICH);
  assert(KcalArt.erreicht(KcalArt.MINDESTENS, 3500, 3000));
  assert(!KcalArt.erreicht(KcalArt.MINDESTENS, 2900, 3000));
  assert(KcalArt.erreicht(KcalArt.HOECHSTENS, 1500, 2000));
  assert(!KcalArt.erreicht(KcalArt.HOECHSTENS, 0, 2000));
  assert(!KcalArt.erreicht(KcalArt.HOECHSTENS, 2100, 2000));
  assert(KcalArt.verfehlt(KcalArt.HOECHSTENS, 2100, 2000));
  assert(!KcalArt.verfehlt(KcalArt.MINDESTENS, 4000, 2000));
  assert(KcalArt.erreicht(KcalArt.BEREICH, 1850, 2000));
  assert(!KcalArt.erreicht(KcalArt.BEREICH, 2300, 2000));
});

ok('Mikro-Score: wichtig 80 %, Rest 20 %, je Stoff höchstens 100 %', () => {
  assert.equal(MikroScore.berechnen({}, 'MANN').prozent, 0);
  const voll = (keys, f = 1) => Object.fromEntries(keys.map((k) => [k, Mikros.referenz(Mikros.mikro(k), 'MANN') * f]));
  assert.equal(MikroScore.berechnen(voll(MikroScore.wichtig, 3), 'MANN').prozent, 80);
  assert.equal(MikroScore.berechnen(voll(MikroScore.nett), 'MANN').prozent, 20);
  assert.equal(MikroScore.berechnen({ ...voll(MikroScore.wichtig), ...voll(MikroScore.nett) }, 'MANN').prozent, 100);
  assert(!MikroScore.wichtig.includes('chlorid') && !MikroScore.nett.includes('fluorid'));
});

const tag = (x = {}) => ({ n: { kcal: 2400, eiweiss: 170, kohlenhydrate: 250, fett: 70, ballaststoffe: 20 }, ziel: { kcal: 2500, eiweiss: 160, kohlenhydrate: 300, fett: 80, ballaststoffe: 30 },
  trinkenMl: 0, trinkZielMl: 3000, supplements: null, trainings: [], proteinSerie: 3, mikro: null, kcalArt: KcalArt.BEREICH, ...x });

ok('Erfolge: Protein mit Serie, Kalorien je Art, nie leer', () => {
  const e = T.erfolge(tag(), KcalArt.erreicht);
  assert.equal(e[0].titel, 'Proteinziel');
  assert.match(e[0].text, /3\. Tag in Folge/);
  assert.equal(e[1].titel, 'Kalorien im Ziel');
  const diaet = T.erfolge(tag({ kcalArt: KcalArt.HOECHSTENS, n: { kcal: 1800, eiweiss: 50, kohlenhydrate: 0, fett: 0, ballaststoffe: 0 } }), KcalArt.erreicht);
  assert.equal(diaet[0].titel, 'Unter dem Kalorienlimit');
  assert.match(diaet[0].text, /max\. 2\.500/);
  const nichts = T.erfolge(tag({ n: { kcal: 500, eiweiss: 10, kohlenhydrate: 0, fett: 0, ballaststoffe: 0 } }), KcalArt.erreicht);
  assert.equal(nichts.length, 1);
  assert.equal(nichts[0].titel, 'Tag eingetragen');
});

ok('Serie, Liter, Prozent', () => {
  const T0 = new Date(2026, 11, 8).getTime();
  const werte = { [new Date(2026, 11, 8).getTime()]: 170, [new Date(2026, 11, 7).getTime()]: 165, [new Date(2026, 11, 6).getTime()]: 100 };
  assert.equal(T.serie(T0, 160, (t) => werte[t] || 0), 2);
  assert.equal(T.serie(T0, 0, () => 999), 0);
  assert.equal(T.liter(3100), '3,1');
  assert.equal(T.prozent(1250, 2500), 50);
  assert.equal(T.prozent(5, 0), 0);
});
