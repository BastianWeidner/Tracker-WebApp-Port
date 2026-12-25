// „Bau mir einen Trainingsplan“ (Port von features/krafttraining/logic Plan.kt und Fortschritt.kt der Android-App):
// aus Häufigkeit, Ziel, optionalem Schwerpunkt, Dauer und Ausstattung entsteht ein Wochenplan mit Übungen aus dem
// eingebauten Katalog, dazu Gewichtsvorschläge (doppelte Progression) und eine motivierende Zusammenfassung.
// Gleiche Antworten ergeben denselben Plan wie in der Android-App; „Neu mischen“ wählt über variante andere Übungen.
import { BEWEGUNGEN, katalogNachId, Rechnung, Format, uebungMap, Geraet, Muskel, MUSKELN } from './training-logik.js';

const TAG = 86_400_000;

export const Ziel = {
  ABNEHMEN: { titel: 'Abnehmen', symbol: '🔥', beschreibung: 'Muskeln erhalten mit wenigen, sauberen Sätzen, dazu Ausdauer am Ende.' },
  MUSKELAUFBAU: { titel: 'Muskelaufbau', symbol: '💪', beschreibung: 'Rund 12 Sätze pro Muskel und Woche, nah an der Grenze (1–2 Wdh. Reserve).' },
  KRAFT: { titel: 'Kraft', symbol: '🏋', beschreibung: 'Schwere Grundübungen mit 4–6 Wiederholungen, wenigen Sätzen und langen Pausen.' },
  AUSDAUER: { titel: 'Ausdauer', symbol: '🏃', beschreibung: 'Leichtere Gewichte mit vielen Wiederholungen, kurze Pausen, längere Ausdauer-Einheiten.' },
  FIT: { titel: 'Fit & gesund', symbol: '🌿', beschreibung: 'Alle großen Muskeln zweimal pro Woche mit wenig Aufwand, dazu etwas Ausdauer.' },
};
export const ZIELE = Object.keys(Ziel);

/** Optionaler Schwerpunkt: höheres Wochenziel an Sätzen und ein Satz mehr je Übung. */
export const Schwerpunkt = {
  BEINE: { titel: 'Beine', muskeln: ['QUADRIZEPS', 'BEINBEUGER', 'ADDUKTOREN', 'WADEN'] },
  PO: { titel: 'Po', muskeln: ['GESAESS'] },
  BRUST: { titel: 'Brust', muskeln: ['BRUST'] },
  RUECKEN: { titel: 'Rücken', muskeln: ['LAT', 'TRAPEZ', 'UNTERER_RUECKEN'] },
  SCHULTERN: { titel: 'Schultern', muskeln: ['SCHULTERN'] },
  ARME: { titel: 'Arme', muskeln: ['BIZEPS', 'TRIZEPS'] },
  BAUCH: { titel: 'Bauch', muskeln: ['BAUCH'] },
};
export const SCHWERPUNKTE = Object.keys(Schwerpunkt);

export const Ausstattung = {
  STUDIO: { titel: 'Fitnessstudio', beschreibung: 'Hanteln, Kabelzug und Maschinen' },
  ZUHAUSE: { titel: 'Zuhause mit Kurzhanteln', beschreibung: 'Kurzhanteln, Kettlebell, Band und Körpergewicht' },
  OHNE: { titel: 'Ohne Geräte', beschreibung: 'Nur Körpergewicht und ein Widerstandsband' },
};
export const AUSSTATTUNGEN = Object.keys(Ausstattung);

/** Lieblings-Ausstattung: Übungen damit kommen zuerst, wo es eine passende gibt (null = ganz ohne Gerät). */
export const Vorliebe = {
  MASCHINEN: { titel: 'Maschinen', geraete: ['MASCHINE', 'SMITH'], orte: ['STUDIO'] },
  KABEL: { titel: 'Kabelzug', geraete: ['KABEL'], orte: ['STUDIO'] },
  LANGHANTEL: { titel: 'Langhantel', geraete: ['LH', 'EZ'], orte: ['STUDIO'] },
  KURZHANTELN: { titel: 'Kurzhanteln', geraete: ['KH'], orte: ['STUDIO', 'ZUHAUSE'] },
  KETTLEBELL: { titel: 'Kettlebell', geraete: ['KB'], orte: ['STUDIO', 'ZUHAUSE'] },
  KOERPER: { titel: 'Körpergewicht', geraete: [null, 'KOERPER'], orte: ['STUDIO', 'ZUHAUSE', 'OHNE'] },
  BAND: { titel: 'Band', geraete: ['BAND'], orte: ['STUDIO', 'ZUHAUSE', 'OHNE'] },
};
export const VORLIEBEN = Object.keys(Vorliebe);

export const WOCHENTAGE = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
export const WOCHENTAGE_LANG = ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag'];

const floorMod = (a, n) => ((a % n) + n) % n;
const liste = (x) => (Array.isArray(x) ? x : []);
const zahl = (x, d) => (typeof x === 'number' && Number.isFinite(x) ? x : d);

/** 1 = Montag … 7 = Sonntag (wie java.time.DayOfWeek). */
export const wochentag = (ms) => ((new Date(ms).getDay() + 6) % 7) + 1;
/** Mitternacht (lokal) des Tages von [ms], plus [tage]. */
export function tagBeginn(ms, tage = 0) {
  const d = new Date(ms);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() + tage);
  return d.getTime();
}

export const wunsch = (w = {}) => ({
  wochentage: liste(w.wochentage).filter((d) => Number.isInteger(d) && d >= 1 && d <= 7),
  ziel: w.ziel in Ziel ? w.ziel : 'MUSKELAUFBAU',
  schwerpunkte: liste(w.schwerpunkte).filter((s) => s in Schwerpunkt),
  minuten: zahl(w.minuten, 60),
  ausstattung: w.ausstattung in Ausstattung ? w.ausstattung : 'STUDIO',
  variante: zahl(w.variante, 0),
  vorlieben: liste(w.vorlieben).filter((v) => v in Vorliebe),
});

const planUebungLesen = (p = {}) => ({
  uebungId: String(p.uebungId || ''), saetze: zahl(p.saetze, 3), wdhVon: zahl(p.wdhVon, 8), wdhBis: zahl(p.wdhBis, 12),
  pauseSek: zahl(p.pauseSek, 90), sekunden: zahl(p.sekunden, 0), minuten: zahl(p.minuten, 0), slot: String(p.slot || ''),
  rir: zahl(p.rir, -1),
});

/** Plan aus JSON (auch aus der Android-Sicherung, dort fehlen Standardwerte); null, wenn keiner. */
export function planLesen(o) {
  if (!o || typeof o !== 'object' || !Array.isArray(o.tage)) return null;
  return {
    name: String(o.name || 'Trainingsplan'), erstellt: zahl(o.erstellt, 0), wunsch: wunsch(o.wunsch || {}),
    tage: o.tage.map((t) => ({ name: String(t?.name || ''), wochentag: zahl(t?.wochentag, 1), uebungen: liste(t?.uebungen).map(planUebungLesen) })),
    entlastungAb: zahl(o.entlastungAb, 0), entlastungNichtJetzt: zahl(o.entlastungNichtJetzt, 0),
  };
}

const proWoche = (w) => new Set(w.wochentage).size;

/** Vorschlag für die Trainingstage bei [n] Trainings pro Woche (mit Ruhetagen dazwischen). */
export function standardTage(n) {
  switch (Math.min(6, Math.max(1, n))) {
    case 1: return [3];
    case 2: return [1, 4];
    case 3: return [1, 3, 5];
    case 4: return [1, 2, 4, 5];
    case 5: return [1, 2, 3, 5, 6];
    default: return [1, 2, 3, 4, 5, 6];
  }
}

// ---------- Parameter je Ziel ----------

// [Sätze, Wdh. von, bis, Pause, Reserve (Wdh. „im Tank“)]. Bewusst 2–3 Sätze je Übung (ACSM 2026), Pausen ab
// Muskelaufbau mindestens 90 s (Singer u. a. 2024), nicht bis zum Versagen (Robinson u. a. 2024, ACSM 2026).
function dosis(z, grund) {
  switch (z) {
    case 'KRAFT': return grund ? [3, 4, 6, 180, 2] : [2, 6, 10, 120, 2];
    case 'MUSKELAUFBAU': return grund ? [3, 6, 10, 150, 2] : [3, 10, 15, 90, 1];
    case 'ABNEHMEN': return grund ? [3, 8, 12, 90, 2] : [2, 10, 15, 75, 2];
    case 'AUSDAUER': return grund ? [2, 12, 15, 60, 3] : [2, 15, 20, 45, 3];
    default: return grund ? [3, 8, 12, 90, 2] : [2, 10, 15, 75, 2];
  }
}

// ---------- Wochenziel an Sätzen je Muskel ----------

/** Kleine Muskeln bekommen viel Arbeit über Grundübungen mit und brauchen nur das halbe Ziel. */
const KLEIN = new Set(['BAUCH', 'WADEN', 'UNTERARME', 'ADDUKTOREN', 'UNTERER_RUECKEN']);

/**
 * Sätze pro Muskel und Woche, auf die der Plan zielt ({ ziel, bis }). Fraktional gezählt: Hauptmuskel 1, Hilfsmuskel ½
 * (Pelland u. a. 2025: mehr Sätze bringen immer weniger, bei Kraft früher als bei Muskelaufbau; ACSM 2026: ~10 Sätze).
 */
export function wochenZiel(z, m, fokus = false) {
  const [ziel, bis] = z === 'MUSKELAUFBAU' ? [12, 20] : z === 'AUSDAUER' ? [6, 10] : [8, 12];
  const f = KLEIN.has(m) ? 0.5 : 1;
  return fokus ? { ziel: ziel * f + 4, bis: bis * f + 6 } : { ziel: ziel * f, bis: bis * f };
}

/** Höchstens so viele (fraktionale) Sätze je Muskel in einer Einheit (Remmert u. a. 2025: Plateau ~11). */
const proEinheitHoechstens = (z) => (z === 'MUSKELAUFBAU' ? 10 : 8);
/** Spielraum über dem Wochenmaximum, damit eine Grundübung für einen noch zu schwachen Muskel nicht an einem Mitspieler scheitert. */
const UEBER_BIS = 3;

/** Fraktionale Sätze einer Übung je Muskel als [[muskel, sätze], …]. */
function anteile(u, saetze) {
  return [...u.primaer.map((m) => [m, saetze]), ...u.sekundaer.filter((m) => !u.primaer.includes(m)).map((m) => [m, saetze * 0.5])];
}

/** Sätze je Muskel und Woche im Plan (fraktional, ohne Cardio). */
export function wochenSaetze(plan) {
  const summe = Object.fromEntries(MUSKELN.map((m) => [m, 0]));
  plan.tage.flatMap((t) => t.uebungen).filter((p) => p.minuten === 0).forEach((p) => {
    const u = katalogNachId[p.uebungId];
    if (u) anteile(u, p.saetze).forEach(([m, n]) => { summe[m] += n; });
  });
  return summe;
}
const cardioMinuten = (z) => ({ ABNEHMEN: 20, AUSDAUER: 25, FIT: 10 })[z] || 0;
const halteSekunden = (z) => (z === 'KRAFT' || z === 'MUSKELAUFBAU' ? 45 : z === 'AUSDAUER' ? 60 : 40);

// ---------- Bausteine ----------

const S = (key, grund, kandidaten) => ({ key, grund, kandidaten });
const SLOTS = Object.fromEntries([
  S('knie', true, ['kniebeuge', 'beinpresse', 'goblet', 'hackenschmidt', 'bulgarisch', 'ausfallschritt', 'stepup']),
  S('huefte', true, ['rumaenisch', 'hipthrust', 'kreuzheben', 'kbswing', 'glutebridge', 'bulgarisch']),
  S('drueckenH', true, ['bankdruecken', 'schraegbank', 'brustpresse', 'liegestuetz', 'dips']),
  S('drueckenV', true, ['schulterdruecken', 'arnold', 'pushpress', 'liegestuetz']),
  S('ziehenV', true, ['latzug', 'klimmzug', 'chinup', 'pullover', 'facepull']),
  S('ziehenH', true, ['kabelrudern', 'rudern', 'einarm', 'brustgestuetzt', 'tbar', 'facepull']),
  S('brust', false, ['fliegende', 'butterfly', 'kabelcross', 'schraegbank', 'liegestuetz']),
  S('schulter', false, ['seitheben', 'reversefly', 'facepull', 'frontheben', 'rotatoren']),
  S('schulterHinten', false, ['reversefly', 'facepull', 'rotatoren']),
  S('bizeps', false, ['bizepscurl', 'hammercurl', 'scottcurl', 'schraegcurl', 'konzentration', 'chinup']),
  S('trizeps', false, ['trizepsdruecken', 'trizepsueberkopf', 'stirndruecken', 'trizepsdips', 'kickback']),
  S('quad', false, ['beinstrecker', 'ausfallschritt', 'bulgarisch', 'stepup', 'goblet']),
  S('beinbeuger', false, ['beincurl', 'beincurlsitz', 'rumaenisch', 'glutebridge']),
  S('po', false, ['hipthrust', 'kickbackbein', 'abduktor', 'glutebridge', 'ausfallschritt', 'stepup']),
  S('adduktoren', false, ['adduktor', 'sumo', 'goblet', 'ausfallschritt']),
  S('waden', false, ['wadenstehend', 'wadensitzend', 'wadenpresse']),
  S('bauch', false, ['plank', 'kabelcrunch', 'beinheben', 'crunch', 'abroller', 'russian']),
  S('ruecken', false, ['hyperext', 'glutebridge', 'goodmorning']),
  S('lat', false, ['pullover', 'latzugeng', 'einarm']),
  S('nacken', false, ['shrugs', 'facepull', 'reversefly']),
  S('unterarme', false, ['handgelenk', 'hammercurl', 'farmer']),
].map((s) => [s.key, s]));

/** Gehört der Baustein zu den Grundübungen? */
export const grundSlot = (slot) => SLOTS[slot]?.grund === true;
/** Kommt die Bewegung als Grundübung in Frage (Kandidat eines Grund-Bausteins)? */
export const grundBewegung = (key) => Object.values(SLOTS).some((s) => s.grund && s.kandidaten.includes(key));

const SLOT_JE_MUSKEL = {
  QUADRIZEPS: 'quad', BEINBEUGER: 'beinbeuger', ADDUKTOREN: 'adduktoren', WADEN: 'waden', GESAESS: 'po', BRUST: 'brust', LAT: 'lat',
  TRAPEZ: 'nacken', UNTERER_RUECKEN: 'ruecken', SCHULTERN: 'schulter', BIZEPS: 'bizeps', TRIZEPS: 'trizeps', UNTERARME: 'unterarme', BAUCH: 'bauch',
};

// Alle Muskelgruppen (Ganzkörper-Tag)
const MUSKEL_REIHE = ['BRUST', 'SCHULTERN', 'BIZEPS', 'TRIZEPS', 'UNTERARME', 'BAUCH', 'QUADRIZEPS', 'ADDUKTOREN', 'LAT', 'TRAPEZ', 'UNTERER_RUECKEN', 'GESAESS', 'BEINBEUGER', 'WADEN'];

const TagTyp = {
  GANZ: { titel: 'Ganzkörper', slots: ['knie', 'drueckenH', 'ziehenV', 'huefte', 'drueckenV', 'ziehenH', 'bauch', 'bizeps', 'trizeps', 'waden'], bereich: MUSKEL_REIHE },
  OBEN: { titel: 'Oberkörper', slots: ['drueckenH', 'ziehenH', 'drueckenV', 'ziehenV', 'schulter', 'bizeps', 'trizeps', 'brust', 'nacken'], bereich: ['BRUST', 'SCHULTERN', 'BIZEPS', 'TRIZEPS', 'UNTERARME', 'LAT', 'TRAPEZ', 'BAUCH'] },
  UNTEN: { titel: 'Unterkörper', slots: ['knie', 'huefte', 'quad', 'beinbeuger', 'po', 'waden', 'bauch', 'ruecken', 'adduktoren'], bereich: ['QUADRIZEPS', 'BEINBEUGER', 'GESAESS', 'ADDUKTOREN', 'WADEN', 'UNTERER_RUECKEN', 'BAUCH'] },
  DRUECKEN: { titel: 'Drücken (Brust, Schultern, Trizeps)', slots: ['drueckenH', 'drueckenV', 'brust', 'schulter', 'trizeps', 'drueckenH', 'trizeps'], bereich: ['BRUST', 'SCHULTERN', 'TRIZEPS'] },
  ZIEHEN: { titel: 'Ziehen (Rücken, Bizeps)', slots: ['ziehenV', 'ziehenH', 'lat', 'schulterHinten', 'bizeps', 'nacken', 'bizeps', 'unterarme'], bereich: ['LAT', 'TRAPEZ', 'BIZEPS', 'UNTERARME', 'UNTERER_RUECKEN'] },
  BEINE: { titel: 'Beine & Po', slots: ['knie', 'huefte', 'quad', 'beinbeuger', 'po', 'waden', 'bauch'], bereich: ['QUADRIZEPS', 'BEINBEUGER', 'GESAESS', 'ADDUKTOREN', 'WADEN', 'BAUCH'] },
  CARDIO: { titel: 'Ausdauer & Rumpf', slots: ['bauch', 'ruecken', 'bauch'], bereich: ['BAUCH', 'UNTERER_RUECKEN'] },
};

function aufteilung(n, z) {
  const k = z === 'KRAFT' || z === 'MUSKELAUFBAU';
  const { GANZ, OBEN, UNTEN, DRUECKEN, ZIEHEN, BEINE, CARDIO } = TagTyp;
  switch (Math.min(6, Math.max(1, n))) {
    case 1: return [GANZ];
    case 2: return [GANZ, GANZ];
    case 3: return [GANZ, GANZ, GANZ];
    case 4: return k || z === 'FIT' ? [OBEN, UNTEN, OBEN, UNTEN] : [GANZ, CARDIO, GANZ, GANZ];
    case 5: return k ? [DRUECKEN, ZIEHEN, BEINE, OBEN, UNTEN] : [GANZ, CARDIO, GANZ, CARDIO, GANZ];
    default: return k ? [DRUECKEN, ZIEHEN, BEINE, DRUECKEN, ZIEHEN, BEINE] : [GANZ, CARDIO, GANZ, CARDIO, GANZ, CARDIO];
  }
}

// ---------- Ausstattung ----------

const NULL_IM_STUDIO = new Set(['trapbar', 'tbar', 'hyperext', 'klimmzug', 'chinup', 'beinheben', 'dips', 'farmer', 'rudergeraet', 'crosstrainer', 'schwimmen']);
const NULL_OHNE_GERAET = new Set(['ausfallschritt', 'bulgarisch', 'stepup', 'glutebridge', 'wadenstehend']);
const REIHENFOLGE = {
  STUDIO: ['LH', 'KH', 'KABEL', 'MASCHINE', 'SMITH', 'EZ', 'KB', null, 'KOERPER', 'BAND'],
  ZUHAUSE: ['KH', 'KB', null, 'KOERPER', 'BAND'],
  OHNE: [null, 'KOERPER', 'BAND'],
};
const bewegungNachKey = Object.fromEntries(BEWEGUNGEN.map((b) => [b.key, b]));
const idVon = (b, g) => (g == null ? b.key : `${b.key}-${Geraet[g].kurz}`);
const basis = (id) => id.split('-')[0];

/** Geräte der Vorlieben, die zur Ausstattung passen. */
export const bevorzugt = (w) => new Set(liste(w.vorlieben).filter((v) => Vorliebe[v]?.orte.includes(w.ausstattung)).flatMap((v) => Vorliebe[v].geraete));
/** Gerät einer Katalogübung (null = ohne Gerät). */
export function geraetVon(u) {
  const k = u.id.includes('-') ? u.id.slice(u.id.indexOf('-') + 1) : '';
  return Object.keys(Geraet).find((g) => Geraet[g].kurz === k) ?? null;
}

/** Katalogübung für eine Bewegung mit der gewählten Ausstattung, oder null; Geräte aus [lieber] kommen zuerst. */
export function uebungFuer(key, a, lieber = new Set()) {
  const b = bewegungNachKey[key];
  if (!b) return null;
  const geht = (g) => b.geraete.includes(g) && (g != null || a === 'STUDIO' || (!NULL_IM_STUDIO.has(key) && (b.art !== 'GEWICHT' || NULL_OHNE_GERAET.has(key))));
  const normal = REIHENFOLGE[a];
  const g = [...normal.filter((x) => lieber.has(x)), ...normal.filter((x) => !lieber.has(x))].find(geht);
  if (g === undefined) return null;
  return katalogNachId[idVon(b, g)] || null;
}

const cardioUebungen = (a) => (a === 'STUDIO' ? ['crosstrainer', 'radfahren', 'rudergeraet', 'laufen'] : ['laufen', 'seilspringen', 'laufen']);

// ---------- Plan bauen ----------

function planUebung(u, slot, z, extra, grund) {
  const [saetze, von, bis, pause, rir] = dosis(z, grund);
  if (u.art === 'ZEIT') return { uebungId: u.id, saetze, wdhVon: 0, wdhBis: 0, pauseSek: Math.min(pause, 60), sekunden: halteSekunden(z), minuten: 0, slot: slot.key, rir: -1 };
  if (u.art === 'CARDIO') return { uebungId: u.id, saetze: 1, wdhVon: 0, wdhBis: 0, pauseSek: 0, sekunden: 0, minuten: Math.max(10, cardioMinuten(z)), slot: slot.key, rir: -1 };
  return { uebungId: u.id, saetze: saetze + (extra ? 1 : 0), wdhVon: von, wdhBis: bis, pauseSek: pause, sekunden: 0, minuten: 0, slot: slot.key, rir };
}

function waehle(slot, w, versatz, schon) {
  const lieber = bevorzugt(w);
  const alle = slot.kandidaten.map((k) => uebungFuer(k, w.ausstattung, lieber)).filter((u) => u && !schon.has(basis(u.id)));
  const passend = lieber.size ? alle.filter((u) => lieber.has(geraetVon(u))) : [];
  const moeglich = passend.length ? passend : alle;
  return moeglich.length ? moeglich[floorMod(versatz, moeglich.length)] : null;
}

// Ein Trainingstag: Bausteine nur, solange ein Hauptmuskel sein Tagesziel (Wochenziel geteilt durch die Tage mit dem
// Muskel) noch nicht erreicht hat und keiner über den Deckel der Einheit oder das Wochenmaximum ginge. Die Dauer ist
// eine Obergrenze, kein Ziel. [woche] sammelt die Sätze der schon gebauten Tage und wird hier ergänzt.
function tagBauen(typ, w, versatz, fokus, tageMit, woche) {
  const z = w.ziel;
  const cardioMin = typ === TagTyp.CARDIO
    ? Math.min(z === 'AUSDAUER' ? 60 : 45, Math.max(20, Math.floor(w.minuten * 3 / 4)))
    : Math.min(cardioMinuten(z), Math.floor(w.minuten / 3));
  const fokusSlots = typ === TagTyp.CARDIO ? []
    : [...new Set([...fokus].filter((m) => typ.bereich.includes(m)).map((m) => SLOT_JE_MUSKEL[m]))].slice(0, 2);
  const slots = [...typ.slots.slice(0, 3), ...fokusSlots, ...typ.slots.slice(3)];

  let cardio = null;
  if (cardioMin > 0) {
    const l = cardioUebungen(w.ausstattung);
    const c = katalogNachId[l[floorMod(versatz, l.length)]];
    if (c) cardio = { uebungId: c.id, saetze: 1, wdhVon: 0, wdhBis: 0, pauseSek: 0, sekunden: 0, minuten: cardioMin, slot: 'cardio', rir: -1 };
  }
  const mindestens = typ === TagTyp.CARDIO ? 2 : 3;
  const hoechstens = typ === TagTyp.CARDIO ? 4 : z === 'AUSDAUER' || z === 'ABNEHMEN' ? 7 : 8;
  const gewaehlt = [];
  const schon = new Set();
  const ist = {};
  const hat = (m) => ist[m] || 0;
  const deckel = proEinheitHoechstens(z);
  const tagesZiel = (m) => Math.min(wochenZiel(z, m, fokus.has(m)).ziel / tageMit[m], deckel);

  // 'ja', 'nein' oder 'voll' (Zeit oder Übungszahl erschöpft)
  const versuche = (slot, versatzSlot) => {
    const u = waehle(slot, w, versatzSlot, schon);
    if (!u) return 'nein';
    const extra = fokus.size > 0 && u.primaer.some((m) => fokus.has(m));
    const p = planUebung(u, slot, z, extra, slot.grund && gewaehlt.length < 3);
    // Bewusst statt mehr (Ausdauer-Tage bleiben, wie sie sind; zwei Übungen hat jeder Tag)
    const imBereich = u.primaer.filter((m) => typ.bereich.includes(m));
    const haupt = imBereich.length ? imBereich : u.primaer;
    if (typ !== TagTyp.CARDIO && p.minuten === 0 && haupt.length && gewaehlt.length >= 2) {
      if (!haupt.some((m) => hat(m) < tagesZiel(m))) return 'nein';
      if (haupt.some((m) => hat(m) + p.saetze > deckel)) return 'nein';
      if (haupt.some((m) => (woche[m] || 0) + hat(m) + p.saetze > wochenZiel(z, m, fokus.has(m)).bis + UEBER_BIS)) return 'nein';
    }
    const probe = { uebungen: [...gewaehlt, p, ...(cardio ? [cardio] : [])] };
    if ((gewaehlt.length >= mindestens && dauerMinuten(probe) > w.minuten + 3) || gewaehlt.length >= hoechstens) return 'voll';
    schon.add(basis(u.id));
    gewaehlt.push(p);
    if (p.minuten === 0) anteile(u, p.saetze).forEach(([m, n]) => { ist[m] = hat(m) + n; });
    return 'ja';
  };

  // 1. Grundübungen und Schwerpunkt, 2. Lücken großer Muskeln (größte zuerst), 3. übrige Ergänzungen
  let voll = false;
  const wiederholt = slots.map((key, i) => slots.slice(0, i).filter((k) => k === key).length);
  const zaehlt = (key) => slots.filter((k) => k === key).length;
  for (let i = 0; i < slots.length && !voll; i++) {
    const slot = SLOTS[slots[i]];
    if (!slot.grund && !fokusSlots.includes(slots[i])) continue;
    if (versuche(slot, versatz + wiederholt[i]) === 'voll') voll = true;
  }
  if (!voll && typ !== TagTyp.CARDIO) {
    const luecken = MUSKEL_REIHE.filter((m) => !KLEIN.has(m) && typ.bereich.includes(m) && SLOT_JE_MUSKEL[m])
      .filter((m) => hat(m) < tagesZiel(m) * 0.75)
      .sort((a, b) => hat(a) / tagesZiel(a) - hat(b) / tagesZiel(b));
    for (const m of luecken) {
      if (hat(m) >= tagesZiel(m) * 0.75) continue;
      const key = SLOT_JE_MUSKEL[m];
      if (versuche(SLOTS[key], versatz + zaehlt(key)) === 'voll') { voll = true; break; }
    }
  }
  for (let i = 0; i < slots.length && !voll; i++) {
    const slot = SLOTS[slots[i]];
    if (slot.grund || fokusSlots.includes(slots[i])) continue;
    if (versuche(slot, versatz + wiederholt[i]) === 'voll') voll = true;
  }
  Object.entries(ist).forEach(([m, n]) => { woche[m] = (woche[m] || 0) + n; });
  const ergebnis = [...gewaehlt];
  if (cardio) { if (typ === TagTyp.CARDIO || z === 'FIT') ergebnis.unshift(cardio); else ergebnis.push(cardio); }
  return ergebnis;
}

export function bauen(wunschRoh, jetzt = Date.now()) {
  const w = wunsch(wunschRoh);
  let tage = [...new Set(w.wochentage)].sort((a, b) => a - b);
  if (!tage.length) tage = standardTage(3);
  const typen = aufteilung(tage.length, w.ziel);
  const fokus = new Set(w.schwerpunkte.flatMap((s) => Schwerpunkt[s].muskeln));
  // Wochenziel je Muskel auf die Tage verteilen, die ihn trainieren
  const tageMit = Object.fromEntries(MUSKEL_REIHE.map((m) => [m, Math.max(1, typen.filter((t) => t !== TagTyp.CARDIO && t.bereich.includes(m)).length)]));
  const woche = {};
  const zaehler = new Map();
  const planTage = tage.map((tag, i) => {
    const typ = typen[i];
    const nr = zaehler.get(typ) || 0;
    zaehler.set(typ, nr + 1);
    const gleich = typen.filter((t) => t === typ).length;
    const buchstabe = gleich > 1 ? ' ' + String.fromCharCode(65 + nr) : '';
    return { name: typ.titel + buchstabe, wochentag: tag, uebungen: tagBauen(typ, w, nr + w.variante, fokus, tageMit, woche) };
  });
  const name = `${Ziel[w.ziel].titel} · ${tage.length}× pro Woche` + (w.schwerpunkte.length ? ' · ' + w.schwerpunkte.map((s) => Schwerpunkt[s].titel).join(' + ') : '');
  return { name, erstellt: jetzt, wunsch: { ...w, wochentage: tage }, tage: planTage, entlastungAb: 0, entlastungNichtJetzt: 0 };
}

/** Alternativen für eine Übung im Plan (gleicher Baustein, gleiche Ausstattung), ohne die schon am Tag geplanten. */
export function alternativen(plan, tag, p) {
  const andere = new Set(tag.uebungen.filter((x) => x !== p).map((x) => basis(x.uebungId)));
  const cardio = p.slot === 'cardio';
  const keys = cardio ? [...cardioUebungen(plan.wunsch.ausstattung), 'radfahren', 'laufen', 'seilspringen'] : SLOTS[p.slot]?.kandidaten || [];
  const ges = new Set();
  return [...new Set(keys)].map((k) => (cardio ? katalogNachId[k] : uebungFuer(k, plan.wunsch.ausstattung, bevorzugt(plan.wunsch))))
    .filter((u) => u && (u.id === p.uebungId || !andere.has(basis(u.id))))
    .filter((u) => (ges.has(u.id) ? false : (ges.add(u.id), true)));
}

/** Übung [index] am Tag [tagIndex] durch die nächste Alternative ersetzen. */
export function tauschen(plan, tagIndex, index) {
  const tag = plan.tage[tagIndex];
  const p = tag?.uebungen[index];
  if (!p) return plan;
  const alt = alternativen(plan, tag, p);
  if (alt.length < 2) return plan;
  const pos = alt.findIndex((u) => u.id === p.uebungId);
  const neu = alt[floorMod(pos + 1, alt.length)];
  let ersetzt;
  if (neu.art === 'ZEIT') ersetzt = { ...p, uebungId: neu.id, wdhVon: 0, wdhBis: 0, sekunden: p.sekunden > 0 ? p.sekunden : halteSekunden(plan.wunsch.ziel) };
  else if (neu.art === 'CARDIO') ersetzt = { ...p, uebungId: neu.id };
  else if (p.sekunden > 0) { const [, von, bis, , rir] = dosis(plan.wunsch.ziel, false); ersetzt = { ...p, uebungId: neu.id, sekunden: 0, wdhVon: von, wdhBis: bis, rir }; }
  else ersetzt = { ...p, uebungId: neu.id };
  return { ...plan, tage: plan.tage.map((t, i) => (i !== tagIndex ? t : { ...t, uebungen: t.uebungen.map((x, j) => (j === index ? ersetzt : x)) })) };
}

// ---------- Heute und demnächst ----------

/** Plan-Tag am Tag von [ms] oder null. */
export const heute = (plan, ms) => plan.tage.find((t) => t.wochentag === wochentag(ms)) || null;

/** Nächster Trainingstag ab dem Tag von [ms] (einschließlich): { tagMs, tag }. */
export function naechster(plan, ms) {
  if (!plan.tage.length) return null;
  for (let i = 0; i <= 7; i++) {
    const d = tagBeginn(ms, i);
    const t = heute(plan, d);
    if (t) return { tagMs: d, tag: t };
  }
  return null;
}

export function dauerMinuten(tag) {
  const sek = tag.uebungen.reduce((a, p) => a + (p.minuten > 0 ? p.minuten * 60 : p.sekunden > 0 ? p.saetze * (p.sekunden + p.pauseSek) : p.saetze * (40 + p.pauseSek)), 0);
  return Math.floor((sek + 300) / 60 / 5) * 5;
}

export function vorgabe(p) {
  if (p.minuten > 0) return `${p.minuten} min`;
  if (p.sekunden > 0) return `${p.saetze} × ${p.sekunden} s`;
  return p.wdhVon === p.wdhBis ? `${p.saetze} × ${p.wdhVon}` : `${p.saetze} × ${p.wdhVon}–${p.wdhBis}`;
}

/** „noch ~2 Wdh. im Tank“, leer ohne Vorgabe. */
export function anstrengung(p) {
  if (!(p.rir >= 0) || p.minuten > 0 || p.sekunden > 0) return '';
  return p.rir === 0 ? 'bis kurz vor Schluss' : `noch ~${p.rir} Wdh. im Tank`;
}

// ---------- Warum so? ----------

/** Große Muskeln (und Schwerpunkt-Muskeln) mit Wochensätzen: [{ muskel, saetze, ziel, bis }]. */
export function muskelZeilen(plan) {
  const fokus = new Set(plan.wunsch.schwerpunkte.flatMap((s) => Schwerpunkt[s].muskeln));
  const s = wochenSaetze(plan);
  return MUSKELN.filter((m) => !KLEIN.has(m) || fokus.has(m)).map((m) => ({ muskel: m, saetze: s[m], ...wochenZiel(plan.wunsch.ziel, m, fokus.has(m)) }));
}

/** Kurze, belegte Begründung, warum der Plan so aussieht, plus Hinweise zu Tagen und Zeit. */
export function begruendung(plan) {
  const w = plan.wunsch;
  const z = w.ziel;
  const zeilen = [];
  const reserven = [...new Set(plan.tage.flatMap((t) => t.uebungen).filter((p) => p.rir >= 0).map((p) => p.rir))].sort((a, b) => b - a);
  zeilen.push({
    MUSKELAUFBAU: 'Rund 12 Sätze pro Muskel und Woche. Mehr Sätze bringen immer weniger dazu, bis etwa 20 lohnt es sich noch.',
    KRAFT: 'Wenige, schwere Sätze: Für Kraft bringt jeder zusätzliche Satz noch früher weniger als für Muskelaufbau.',
    AUSDAUER: 'Wenige Sätze mit vielen Wiederholungen, der Rest der Zeit gehört der Ausdauer.',
    ABNEHMEN: 'Um Muskeln beim Abnehmen zu halten, reichen wenige, saubere Sätze. Die übrige Zeit geht in Ausdauer.',
    FIT: 'Jeder große Muskel zweimal pro Woche mit 2–3 Sätzen: Regelmäßigkeit bringt mehr als ein ausgefeilter Plan.',
  }[z]);
  zeilen.push('Gezählt wird fraktional: Hauptmuskel 1 Satz, mitarbeitender Muskel ½ Satz. Darum fehlen Extra-Übungen, wenn Grundübungen den Muskel schon genug treffen.');
  if (reserven.length) {
    const wie = reserven.length === 1 ? `noch ~${reserven[0]} Wdh. gingen` : `noch ~${reserven.join(' bzw. ')} Wdh. gingen (Grundübungen mehr Reserve)`;
    zeilen.push(`Anstrengung: Satz beenden, wenn ${wie}. Bis zum Muskelversagen zu gehen ist nicht nötig, saubere Ausführung zählt mehr.`);
  }
  zeilen.push(z === 'KRAFT' ? 'Pausen 2–3 min, damit jeder schwere Satz mit voller Kraft gelingt.'
    : z === 'AUSDAUER' ? 'Kurze Pausen sind hier gewollt, sie trainieren die Kraftausdauer.'
      : 'Pausen ab 75–90 s: Bei weniger als einer Minute leidet die Leistung im nächsten Satz.');
  zeilen.push('Fortschritt: Schaffst du in allen Sätzen das obere Ende der Wiederholungen, schlägt die App mehr Gewicht vor.');
  const tage = plan.tage.map((t) => t.wochentag).sort((a, b) => a - b);
  if (tage.length === 1) zeilen.push('💡 Einmal pro Woche ist ein guter Anfang. Zweimal pro Woche je Muskel bringt laut ACSM spürbar mehr.');
  const ganz = new Set(plan.tage.filter((t) => t.name.startsWith(TagTyp.GANZ.titel)).map((t) => t.wochentag));
  if ([1, 2, 3, 4, 5, 6, 7].some((d) => ganz.has(d) && ganz.has((d % 7) + 1))) zeilen.push('💡 Ganzkörper an zwei Tagen direkt hintereinander: lieber einen Ruhetag dazwischen, Muskeln brauchen etwa 48 h Erholung.');
  const laengster = plan.tage.reduce((a, t) => Math.max(a, dauerMinuten(t)), 0);
  if (laengster >= 1 && laengster <= w.minuten - 15) zeilen.push(`⏱ Der Plan braucht nur ca. ${laengster} von ${w.minuten} min. Mehr Übungen brächten kaum mehr, die Zeit kannst du für Aufwärmen, Mobil oder Ausdauer nutzen.`);
  const mz = muskelZeilen(plan);
  const viel = mz.filter((m) => m.saetze > m.bis);
  if (viel.length) zeilen.push(`${viel.map((m) => Muskel[m.muskel].titel).join(', ')}: etwas über dem Ziel, weil ${viel.length === 1 ? 'dieser Muskel bei vielen Grundübungen mitarbeitet' : 'diese Muskeln bei vielen Grundübungen mitarbeiten'}. Das ist in Ordnung, Extra-Übungen dafür lässt der Plan weg.`);
  const wenig = mz.filter((m) => m.saetze < m.ziel * 0.75);
  if (wenig.length && tage.length > 1 && laengster >= w.minuten - 5) {
    const wer = wenig.length <= 3 ? `Für ${wenig.map((m) => Muskel[m.muskel].titel).join(', ')} reicht` : 'Für mehrere Muskeln reicht';
    zeilen.push(`⏱ ${wer} die Zeit nicht ganz bis zum Wochenziel. Mehr Minuten oder ein Tag mehr würden helfen.`);
  }
  return zeilen;
}

/** Quellen zur Begründung (Kurzform). */
export const QUELLEN = [
  'ACSM Position Stand 2026: Currier u. a., Med Sci Sports Exerc 58(4):851–872',
  'Pelland u. a. 2025, Sports Medicine: Wochenvolumen und Häufigkeit (Meta-Regression, 67 Studien)',
  'Remmert u. a. 2025, SportRxiv: Sätze pro Einheit (Plateau ~11 fraktionale Sätze)',
  'Robinson u. a. 2024, Sports Medicine: Nähe zum Muskelversagen',
  'Singer u. a. 2024, Front. Sports Act. Living: Satzpausen',
];

// ---------- Steigerung ----------

/** Gewichtsschritt je Gerät: Kurzhanteln, Kabel und Kettlebell in kleineren Sprüngen, Beine größer. */
export function schritt(u) {
  const g = u.id.includes('-') ? u.id.slice(u.id.indexOf('-') + 1) : '';
  if (['kh', 'kabel', 'kb', 'band'].includes(g)) return 2;
  return u.primaer.some((m) => ['QUADRIZEPS', 'GESAESS', 'BEINBEUGER'].includes(m)) ? 5 : 2.5;
}

const satz = (s) => ({ gewicht: 0, wdh: 0, sekunden: 0, meter: 0, rpe: null, typ: 'NORMAL', erledigt: false, ...s });
const wiederhole = (n, s) => Array.from({ length: n }, () => satz(s));

/** Sätze für heute aus dem letzten Mal: alle Wiederholungen oben geschafft → mehr Gewicht, sonst eine Wdh. mehr. */
export function vorschlag(p, u, workouts, vor = Infinity) {
  const letzte = Rechnung.letzteSaetze(p.uebungId, workouts, vor).filter(Rechnung.zaehlt);
  if (u.art === 'CARDIO') {
    const m = letzte.reduce((a, s) => a + s.meter, 0);
    return { saetze: [satz({ sekunden: p.minuten * 60 })], hinweis: m > 0 ? `Letztes Mal ${Format.strecke(m)}` : '', steigerung: false };
  }
  if (u.art === 'ZEIT') {
    const best = letzte.length ? Math.max(...letzte.map((s) => s.sekunden)) : 0;
    const hoch = best > 0 && best >= p.sekunden;
    const sek = hoch ? best + 5 : p.sekunden;
    return { saetze: wiederhole(p.saetze, { sekunden: sek, gewicht: letzte[0]?.gewicht || 0 }), hinweis: hoch ? `↑ ${sek} s – letztes Mal ${best} s gehalten` : '', steigerung: hoch };
  }
  if (!letzte.length) {
    return { saetze: wiederhole(p.saetze, { wdh: p.wdhVon }), hinweis: u.art !== 'GEWICHT' ? '' : p.rir > 0 ? `Erstes Mal: Gewicht wählen, bei dem nach ${p.wdhBis} Wdh. noch ~${p.rir} gingen` : `Erstes Mal: Gewicht wählen, mit dem ${p.wdhBis} Wdh. gerade so gehen`, steigerung: false };
  }
  const gewicht = Math.max(...letzte.map((s) => s.gewicht));
  const beim = letzte.filter((s) => s.gewicht === gewicht);
  const alleOben = beim.length >= Math.min(p.saetze, letzte.length) && beim.every((s) => Rechnung.wdhSchwach(s) >= p.wdhBis);
  const maxWdh = Math.max(...beim.map((s) => Rechnung.wdhSchwach(s)));
  if (u.art === 'KOERPER' && gewicht <= 0) {
    if (gewicht < 0 && alleOben) return { saetze: wiederhole(p.saetze, { gewicht: Math.min(0, gewicht + 5), wdh: p.wdhVon }), hinweis: '↑ 5 kg weniger Unterstützung', steigerung: true };
    const wdh = Math.max(maxWdh + 1, p.wdhVon);
    return { saetze: wiederhole(p.saetze, { gewicht, wdh }), hinweis: `↑ ${wdh} Wdh. – letztes Mal ${maxWdh}`, steigerung: wdh > maxWdh };
  }
  if (alleOben) {
    const plus = schritt(u);
    return { saetze: wiederhole(p.saetze, { gewicht: gewicht + plus, wdh: p.wdhVon }), hinweis: `↑ +${Format.kg(plus)}: letztes Mal alle Sätze mit ${p.wdhBis}+ Wdh.`, steigerung: true };
  }
  const wdh = Math.min(p.wdhBis, Math.max(p.wdhVon, maxWdh + 1));
  return { saetze: wiederhole(p.saetze, { gewicht, wdh }), hinweis: `${Format.kg(gewicht)} × ${wdh} – Ziel ${p.wdhBis} Wdh., dann mehr Gewicht`, steigerung: false };
}

/** Training für heute aus einem Plan-Tag, mit Vorschlägen und Vorgabe als Notiz je Übung. */
export function workoutAusPlan(tag, uebungen, workouts, id, start, entlastung = false) {
  return {
    id, name: tag.name, start, dauerSek: 0, notiz: '', quelle: '',
    bloecke: tag.uebungen.filter((p) => uebungen[p.uebungId]).map((p) => {
      let v = vorschlag(p, uebungen[p.uebungId], workouts, start);
      if (entlastung) v = Entlastung.anpassen(v, p, uebungen[p.uebungId]);
      const pause = p.pauseSek > 0 ? `, Pause ${Format.dauer(p.pauseSek)}` : '';
      const tank = anstrengung(p) && !entlastung ? `, ${anstrengung(p)}` : '';
      return { uebungId: p.uebungId, saetze: v.saetze, notiz: `Plan${entlastung ? ' (Entlastungswoche)' : ''}: ${vorgabe(p)}${tank}${pause}` + (v.hinweis ? `\n${v.hinweis}` : ''), pauseSek: p.pauseSek };
    }),
  };
}

// ---------- Entlastungswoche (Port von Entlastung.kt) ----------
// Stockt die Leistung bei den Grundübungen, schlägt die App eine leichtere Woche vor: gleiche Tage, etwa halbe Sätze,
// ~10 % weniger Gewicht, 2 Wdh. mehr Reserve (Bell u. a. 2023, Rogerson u. a. 2024, Coleman u. a. 2024).
export const Entlastung = {
  TAGE: 7,
  aktiv: (plan, jetzt) => !!plan && plan.entlastungAb > 0 && jetzt >= plan.entlastungAb && jetzt < plan.entlastungAb + 7 * TAG,
  letzterTag: (plan) => plan.entlastungAb + 6 * TAG,
  /** { stockend: [Übung], geprueft, text } oder null (Regeln wie Android). */
  pruefen(plan, workouts, uebungen, koerper, jetzt) {
    if (Entlastung.aktiv(plan, jetzt)) return null;
    if (plan.entlastungAb > 0 && jetzt - plan.entlastungAb < 28 * TAG) return null;
    if (plan.entlastungNichtJetzt > 0 && jetzt - plan.entlastungNichtJetzt < 14 * TAG) return null;
    const wochen = new Set(workouts.filter((w) => w.start >= jetzt - 42 * TAG && w.start < jetzt).map((w) => Math.floor((jetzt - 1 - w.start) / (7 * TAG)))).size;
    if (wochen < 4) return null;
    const ids = [...new Set(plan.tage.flatMap((t) => t.uebungen).filter((p) => grundSlot(p.slot) && p.minuten === 0 && p.sekunden === 0).map((p) => p.uebungId))];
    const mitte = jetzt - 21 * TAG, anfang = jetzt - 42 * TAG;
    let geprueft = 0;
    const stockend = [];
    for (const id of ids) {
      const u = uebungen[id];
      if (!u || (u.art !== 'GEWICHT' && u.art !== 'KOERPER')) continue;
      const v = Rechnung.verlauf(id, workouts.filter((w) => w.start >= anfang && w.start < jetzt), u.art, koerper);
      const neu = v.filter((p) => p.start >= mitte), alt = v.filter((p) => p.start < mitte);
      if (!neu.length || !alt.length || v.length < 3) continue;
      geprueft++;
      const wert = (l) => Math.max(...l.map((p) => p.e1rm));
      if (wert(neu) <= wert(alt) * 1.005) stockend.push(u);
    }
    if (geprueft < 2 || stockend.length * 2 < geprueft) return null;
    const text = `Bei ${stockend.length} von ${geprueft} Grundübungen geht es seit etwa 3 Wochen nicht weiter (${stockend.slice(0, 3).map((u) => u.name).join(', ')}${stockend.length > 3 ? ' …' : ''}).`;
    return { stockend, geprueft, text };
  },
  /** Vorschlag für die Entlastungswoche: etwa halbe Sätze, ~10 % weniger Gewicht, keine Steigerung. */
  anpassen(v, p, u) {
    if (u.art === 'CARDIO' || !v.saetze.length) return v;
    const n = Math.floor((v.saetze.length + 1) / 2);
    const st = schritt(u);
    const saetze = v.saetze.slice(0, n).map((s) => (u.art === 'ZEIT' ? s
      : s.gewicht > 0 ? { ...s, gewicht: Math.floor(s.gewicht * 0.9 / st) * st, wdh: p.wdhVon > 0 ? p.wdhVon : s.wdh }
        : { ...s, wdh: p.wdhVon > 0 ? p.wdhVon : s.wdh }));
    const tank = p.rir >= 0 ? `, noch ~${p.rir + 2} Wdh. im Tank` : '';
    const last = u.art !== 'ZEIT' && saetze.some((s) => s.gewicht > 0) ? ', ~10 % weniger Gewicht' : '';
    return { saetze, hinweis: `😮‍💨 Entlastungswoche: ${n} statt ${v.saetze.length} Sätze${last}${tank}`, steigerung: false };
  },
  WARUM: [
    'Wenn es mehrere Wochen nicht weitergeht, fehlt oft Erholung statt Training. Eine leichtere Woche baut Ermüdung ab, danach geht es meist wieder voran.',
    'Gleiche Trainingstage, aber etwa halb so viele Sätze, rund 10 % weniger Gewicht und 2 Wiederholungen mehr Reserve. Leichter trainieren ist besser als ganz pausieren.',
    'Quellen: Bell u. a. 2023 (Delphi-Konsens), Rogerson u. a. 2024 (Umfrage unter Kraftsportlern), Coleman u. a. 2024 (PeerJ).',
  ],
};

function bestwert(id, art, workouts, koerper, von, bis) {
  const v = Rechnung.verlauf(id, workouts.filter((w) => w.start >= von && w.start < bis), art, koerper);
  if (!v.length) return 0;
  return Math.max(...v.map((p) => (art === 'ZEIT' ? p.maxSek : art === 'CARDIO' ? p.meter : p.e1rm)));
}

/** Steigerungen der letzten 4 Wochen (bis einschließlich Tag von [ms]) gegenüber den 4 davor, größte zuerst. */
export function steigerungen(ids, stand, koerper, ms = Date.now()) {
  const bis = tagBeginn(ms, 1), mitte = tagBeginn(ms, -28), anfang = tagBeginn(ms, -56);
  const map = uebungMap(stand);
  return [...new Set(ids)].map((id) => {
    const u = map[id];
    if (!u) return null;
    const jetzt = bestwert(id, u.art, stand.workouts, koerper, mitte, bis);
    let vorher = bestwert(id, u.art, stand.workouts, koerper, anfang, mitte);
    let seit = 'in 4 Wochen';
    if (vorher <= 0) {
      const mit = stand.workouts.filter((w) => w.bloecke.some((b) => b.uebungId === id));
      if (!mit.length) return null;
      const erstes = mit.reduce((a, w) => (w.start < a.start ? w : a));
      if (bis - erstes.start < 14 * TAG) return null;
      vorher = bestwert(id, u.art, [erstes], koerper, 0, Infinity);
      seit = `seit ${Format.datumKurz(erstes.start)}`;
    }
    if (jetzt <= 0 || vorher <= 0 || jetzt <= vorher * 1.005) return null;
    const pct = (jetzt / vorher - 1) * 100;
    const text = u.art === 'ZEIT' ? `${u.name}: ${Math.round(jetzt)} s gehalten, +${Math.round(jetzt - vorher)} s ${seit}`
      : u.art === 'CARDIO' ? `${u.name}: ${Format.strecke(jetzt)}, +${Math.round(pct)} % ${seit}`
        : `${u.name}: ${Format.kg(jetzt)} geschätztes Maximum, +${Format.kg(jetzt - vorher)} (+${Math.round(pct)} %) ${seit}`;
    return { uebung: u, text, prozent: pct };
  }).filter(Boolean).sort((a, b) => b.prozent - a.prozent);
}

const montagMs = (ms) => tagBeginn(ms, -(wochentag(ms) - 1));

/** Wochen in Folge (vor dieser Woche) mit mindestens [ziel] Trainings. */
export function serie(workouts, ziel, ms = Date.now()) {
  if (ziel <= 0) return 0;
  let mo = tagBeginn(montagMs(ms), -7);
  let n = 0;
  while (n < 104) {
    const bis = tagBeginn(mo, 7);
    if (workouts.filter((w) => w.start >= mo && w.start < bis).length >= ziel) n++; else break;
    mo = tagBeginn(mo, -7);
  }
  return n;
}

const SPRUECHE = [
  'Jede Wiederholung zählt – auf geht\'s!',
  'Dranbleiben schlägt Perfektion. 💪',
  'Du musst nicht motiviert sein, nur anfangen.',
  'Heute baust du an der stärkeren Version von dir.',
  'Kleine Schritte, große Wirkung.',
  'Stark wird man nicht an einem Tag – aber an Tagen wie heute.',
  'Die schwerste Hantel ist die Haustür. Danach läuft\'s.',
];
const tagImJahr = (ms) => { const d = new Date(ms); return Math.round((tagBeginn(ms) - new Date(d.getFullYear(), 0, 1).getTime()) / TAG) + 1; };

/**
 * Zusammenfassung für den Tag von [ms] (in Android die Morgen-Benachrichtigung): was ansteht und wie du dich
 * gesteigert hast. null, wenn an dem Tag kein Plan-Training ist oder schon trainiert wurde.
 * Ergebnis: { titel, text, lob: [..], zeilen: [..], spruch }.
 */
export function zusammenfassung(stand, plan, koerper, ms = Date.now()) {
  const tag = heute(plan, ms);
  if (!tag) return null;
  const von = tagBeginn(ms), bis = tagBeginn(ms, 1);
  if (stand.workouts.some((w) => w.start >= von && w.start < bis)) return null;
  const map = uebungMap(stand);
  const steig = steigerungen(tag.uebungen.map((p) => p.uebungId), stand, koerper, tagBeginn(ms, -1));
  const dieseWoche = stand.workouts.filter((w) => w.start >= montagMs(ms) && w.start < von).length;
  const geplantBisHeute = plan.tage.filter((t) => t.wochentag < wochentag(ms)).length;
  const vier = stand.workouts.filter((w) => w.start >= tagBeginn(ms, -28) && w.start < von);
  const davor = stand.workouts.filter((w) => w.start >= tagBeginn(ms, -56) && w.start < tagBeginn(ms, -28));
  const vol = (l) => l.reduce((a, w) => a + Rechnung.zusammenfassung(w, map, koerper).volumen, 0);
  const ser = serie(stand.workouts, proWoche(plan.wunsch), ms);
  const frueher = stand.workouts.filter((w) => w.start < von);
  const pauseTage = frueher.length ? Math.floor((von - Math.max(...frueher.map((w) => w.start))) / TAG) : null;
  const ab = tagBeginn(ms, -30);
  // Übungen mit neuem Bestwert (nicht jede Kennzahl einzeln)
  const rekorde = new Set(stand.workouts.filter((w) => w.start >= ab && w.start < von)
    .flatMap((w) => Rechnung.neueRekorde(w, stand.workouts, map, koerper).map((r) => r.split(':')[0]))).size;

  const dauer = dauerMinuten(tag);
  const zeilen = tag.uebungen.filter((p) => map[p.uebungId]).map((p) => {
    const u = map[p.uebungId];
    const v = vorschlag(p, u, stand.workouts, von);
    const kg = u.art === 'GEWICHT' && v.saetze[0]?.gewicht > 0 ? ` · ${Format.kg(v.saetze[0].gewicht)}` : '';
    return `${u.name} ${vorgabe(p)}${kg}${v.steigerung ? ' ↑' : ''}`;
  });

  const lob = steig.slice(0, 3).map((x) => `📈 ${x.text}`);
  if (Entlastung.aktiv(plan, von)) lob.unshift('😮‍💨 Entlastungswoche: heute bewusst leichter, etwa halbe Sätze und weniger Gewicht.');
  if (vier.length) {
    const trend = !davor.length ? '' : vier.length > davor.length ? ` (davor ${davor.length}) – mehr als vorher!` : vier.length === davor.length ? ' – genauso konstant wie davor' : ` (davor ${davor.length})`;
    lob.push(`🗓 Letzte 4 Wochen: ${vier.length} Trainings${trend}`);
    const vv = vol(vier), vd = vol(davor);
    if (vd > 0 && vv > vd * 1.05) lob.push(`🏋 Bewegtes Gewicht +${Math.round((vv / vd - 1) * 100)} % gegenüber den 4 Wochen davor`);
  }
  if (ser >= 2) lob.push(`🔥 ${ser} Wochen in Folge deinen Plan geschafft`);
  if (rekorde > 0) lob.push(`🏆 Neue Bestwerte bei ${rekorde === 1 ? '1 Übung' : `${rekorde} Übungen`} in den letzten 30 Tagen`);
  if (geplantBisHeute > 0) lob.push(`✅ Diese Woche: ${dieseWoche} von ${proWoche(plan.wunsch)} Trainings erledigt, heute kommt Nr. ${dieseWoche + 1}`);

  const spruch = SPRUECHE[tagImJahr(ms) % SPRUECHE.length];
  let titel, text;
  if (!stand.workouts.length) { titel = `Heute startet dein Plan: ${tag.name} 💪`; text = 'Erstes Training mit deinem neuen Plan – heute legst du den Grundstein.'; }
  else if (pauseTage != null && pauseTage >= 10) { titel = `Willkommen zurück: ${tag.name}`; text = `${pauseTage} Tage Pause sind vorbei. Heute ruhig etwas leichter einsteigen – Hauptsache, du bist da.`; }
  else if (steig.length) { titel = `Heute: ${tag.name} 💪`; text = steig[0].text; }
  else if (ser >= 2) { titel = `Heute: ${tag.name} 🔥`; text = `${ser} Wochen in Folge durchgezogen – mach weiter so!`; }
  else { titel = `Heute: ${tag.name} 💪`; text = `${tag.uebungen.length} Übungen, ca. ${dauer} min. ${spruch}`; }
  return { titel, text, lob: lob.filter((l) => !l.endsWith(text)), zeilen, spruch, dauer };
}
