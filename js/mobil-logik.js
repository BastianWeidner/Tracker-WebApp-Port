// Aufwärmen, Dehnen und Stabilisierung (Port von features/krafttraining/logic/Mobil.kt der Android-App): Katalog mit
// Haltetimer-Abläufen, passende Vorschläge zum Training und Ersatz für fehlende Geräte. Gleicher Tag, gleiches Training und
// gleiche Einstellungen ergeben denselben Vorschlag wie in der Android-App (test/daten/mobil-referenz.json).
import DATEN from './mobil-daten.js';
import { Muskel, MUSKELN, Teile } from './training-logik.js';
import { heute as planHeute } from './plan-logik.js';

const liste = (x) => (Array.isArray(x) ? x : []);

export const MobilArt = {
  AUFWAERMEN: { titel: 'Aufwärmen', symbol: '🔥', kurz: 'vor dem Training' },
  DEHNEN: { titel: 'Dehnen', symbol: '🧘', kurz: 'nach dem Training' },
  STABI: { titel: 'Stabilisierung', symbol: '🧱', kurz: 'Rumpf, Rücken, Gelenke' },
};
export const MOBIL_ARTEN = Object.keys(MobilArt);

/** Was eine Übung braucht. Wand ist immer da, den Rest hakt man unter „Was hab ich da?“ an. */
export const MobilGeraet = {
  OHNE: { titel: 'ohne Gerät' },
  WAND: { titel: 'Wand' },
  BAND: { titel: 'Band' },
  KB: { titel: 'Kettlebell' },
  BANK: { titel: 'Bank oder Stufe' },
};
export const MOBIL_GERAETE = Object.keys(MobilGeraet);
/** Zum Anhaken unter „Was hab ich da?“. */
export const WAEHLBARE_GERAETE = ['BAND', 'KB', 'BANK'];

export const MobilPhase = { PULS: { titel: 'Puls' }, GELENKE: { titel: 'Gelenke' }, AKTIV: { titel: 'Aktivieren' } };
const PHASEN = Object.keys(MobilPhase);

export const VORBEREITUNG_SEK = 10;
export const SEITENWECHSEL_SEK = 5;

export const UEBUNGEN = DATEN.uebungen.map((u) => ({
  hinweis: '', geraet: 'OHNE', boden: false, phase: null, stufe: 1, ...u,
}));
export const nachId = Object.fromEntries(UEBUNGEN.map((u) => [u.id, u]));
export const ROUTINEN = DATEN.routinen;
export const uebung = (id) => nachId[id] || null;
export const routine = (id, eigene = []) => eigene.find((r) => r.id === id) || ROUTINEN.find((r) => r.id === id) || null;

// ---------- Bild ----------

/** Muster-Name und Gerät fürs Übungsbild, z. B. { muster: 'm_hampelmann', geraet: null }. */
export function figur(id) {
  const z = DATEN.figur[id];
  if (!z) return null;
  const i = z.indexOf(':');
  return i < 0 ? { muster: z, geraet: null } : { muster: z.slice(0, i), geraet: z.slice(i + 1) || null };
}

/** Markierte Teilmuskeln: alle Gruppen der Übung als Hauptmuskeln. */
export const teile = (u) => u.muskeln.flatMap(Teile.vonGruppe);

// ---------- Timer ----------

export const sek = (e) => e.sek ?? nachId[e.uebungId]?.sek ?? 30;
const zwischen = (x, a, b) => Math.min(Math.max(x, a), b);

/**
 * Ablauf für den Timer: vor jeder Übung VORBEREITUNG_SEK, bei „je Seite“ links, dann nach SEITENWECHSEL_SEK rechts;
 * zwischen den Runden rundenPauseSek. Unbekannte Übungen fallen weg.
 */
export function schritte(r) {
  const out = [];
  const eintraege = r.eintraege.filter((e) => e.uebungId in nachId);
  const runden = zwischen(r.runden, 1, 5);
  for (let runde = 1; runde <= runden; runde++) {
    eintraege.forEach((e, i) => {
      const u = nachId[e.uebungId];
      const t = zwischen(sek(e), 5, 600);
      if (i === 0 && runde > 1 && r.rundenPauseSek > 0) out.push({ uebungId: u.id, sek: r.rundenPauseSek, seite: null, runde, vorbereitung: true, rundenPause: true });
      else out.push({ uebungId: u.id, sek: VORBEREITUNG_SEK, seite: null, runde, vorbereitung: true, rundenPause: false });
      if (u.seiten) {
        out.push({ uebungId: u.id, sek: t, seite: 'links', runde, vorbereitung: false, rundenPause: false });
        out.push({ uebungId: u.id, sek: SEITENWECHSEL_SEK, seite: 'rechts', runde, vorbereitung: true, rundenPause: false });
        out.push({ uebungId: u.id, sek: t, seite: 'rechts', runde, vorbereitung: false, rundenPause: false });
      } else out.push({ uebungId: u.id, sek: t, seite: null, runde, vorbereitung: false, rundenPause: false });
    });
  }
  return out;
}

export const dauer = (r) => schritte(r).reduce((s, x) => s + x.sek, 0);

/** Übungen, die bis vor Schritt bis (exklusiv) ganz geschafft sind, ohne Doppelte. */
export function geschafft(sch, bis) {
  const fertig = new Set();
  sch.forEach((s, i) => {
    if (i >= bis || s.vorbereitung) return;
    if (s.seite !== 'links' || i + 1 >= sch.length) fertig.add(s.uebungId);
  });
  return [...fertig];
}

// ---------- Zufall wie kotlin.random.Random(seed) ----------

/** String.hashCode() wie in Java/Kotlin. */
export function hashCode(s) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (Math.imul(31, h) + s.charCodeAt(i)) | 0;
  return h;
}

/** XorWow wie Kotlins Random(seed: Long), damit die Vorschläge in beiden Apps gleich sind. */
export function zufall(seed) {
  const s = BigInt.asIntN(64, BigInt(seed));
  const s1 = Number(BigInt.asIntN(32, s));
  const s2 = Number(BigInt.asIntN(32, s >> 32n));
  let x = s1, y = s2, z = 0, w = 0, v = ~s1, addend = (s1 << 10) ^ (s2 >>> 4);
  const nextInt = () => {
    let t = x;
    t ^= t >>> 2;
    x = y; y = z; z = w;
    const v0 = v;
    w = v0;
    t = (t ^ (t << 1)) ^ v0 ^ (v0 << 4);
    v = t;
    addend = (addend + 362437) | 0;
    return (t + addend) | 0;
  };
  for (let i = 0; i < 64; i++) nextInt();
  const bits = (n) => nextInt() >>> (32 - n);
  return { nextInt, nextDouble: () => (bits(26) * 134217728 + bits(27)) / 9007199254740992 };
}

// ---------- Vorschläge ----------

/** Wand und „ohne Gerät“ gehen immer, der Rest nur, wenn angehakt. */
export const da = (u, vorhanden) => u.geraet === 'OHNE' || u.geraet === 'WAND' || vorhanden.includes(u.geraet);

const AUSKLANG = ['d-kind', 'd-baby', 'd-knie-brust', 'd-beine-wand'];

/** Kontext: muskeln, haupt, ziel, cardio, vorhanden, zuletzt, seed (alles optional). */
export const kontextVoll = (k = {}) => ({
  muskeln: k.muskeln || [], haupt: k.haupt || [], ziel: k.ziel || null, cardio: !!k.cardio,
  vorhanden: k.vorhanden || [], zuletzt: k.zuletzt || [], seed: k.seed ?? 0,
});

/** Übungen je Aufwärm-Phase (Puls, Gelenke, Aktivieren) nach Ziel. */
export function phasen(k) {
  if (k.cardio) return [2, 4, 1];
  if (k.ziel === 'KRAFT' || k.ziel === 'MUSKELAUFBAU') return [1, 2, 2]; // kurz und gezielt, danach Aufwärmsätze (wie Android, Korrektur 2026-12-25)
  if (k.ziel === 'AUSDAUER' || k.ziel === 'ABNEHMEN') return [3, 3, 1];
  return [2, 3, 2];
}

const rauschen = (seed, id) => zufall(BigInt.asIntN(64, BigInt(seed) ^ BigInt(hashCode(id)))).nextDouble() * 1.5;

function waehle(kandidaten, ziel, n, k, schon, belegt) {
  const frei = kandidaten.filter((u) => !belegt.has(u.id));
  const raus = [];
  const gewicht = (m) => (k.haupt.length === 0 || k.haupt.includes(m) ? 1.0 : 0.4);
  while (raus.length < n && frei.length) {
    let best = null, bestWert = -Infinity;
    for (const u of frei) {
      let neu = 0, alt = 0;
      for (const m of u.muskeln) if (ziel.has(m) && !schon.has(m)) neu += gewicht(m);
      for (const m of u.muskeln) if (ziel.has(m) && schon.has(m)) alt += gewicht(m);
      const w = 3.0 * neu + alt - (k.zuletzt.includes(u.id) ? 2.0 : 0.0) + rauschen(k.seed, u.id);
      if (w > bestWert) { best = u; bestWert = w; }
    }
    raus.push(best);
    frei.splice(frei.indexOf(best), 1);
    best.muskeln.forEach((m) => schon.add(m));
  }
  return raus;
}

const stehendZuerst = (l) => [...l.filter((u) => !u.boden), ...l.filter((u) => u.boden)];

/**
 * Passender Ablauf: Aufwärmen in drei Abschnitten nach dem Ziel, Dehnen erst im Stehen, dann am Boden, zum Schluss etwas
 * Beruhigendes, Stabi in zwei Runden. Nur vorhandene Geräte, kürzlich Gemachtes seltener, seed mischt.
 */
export function passend(art, kRoh = {}, max = 8) {
  const k = kontextVoll(kRoh);
  const alle = UEBUNGEN.filter((u) => u.art === art && da(u, k.vorhanden));
  const ziel = new Set(k.muskeln.length ? k.muskeln : alle.flatMap((u) => u.muskeln));
  const schon = new Set();
  const belegt = new Set();
  let ids;
  if (art === 'AUFWAERMEN') {
    const anz = phasen(k);
    ids = PHASEN.flatMap((p, i) => {
      const w = waehle(alle.filter((u) => u.phase === p), ziel, anz[i], k, schon, belegt);
      w.forEach((u) => belegt.add(u.id));
      return stehendZuerst(w);
    }).slice(0, max).map((u) => u.id);
  } else if (art === 'DEHNEN') {
    const n = Math.min(k.ziel === 'KRAFT' ? 6 : k.ziel === 'FIT' ? 8 : 7, max);
    let ende = null, endeWert = -Infinity;
    for (const u of alle.filter((x) => AUSKLANG.includes(x.id))) {
      const w = rauschen(k.seed, u.id) - (k.zuletzt.includes(u.id) ? 2.0 : 0.0);
      if (w > endeWert) { ende = u; endeWert = w; }
    }
    const w = waehle(alle.filter((u) => !AUSKLANG.includes(u.id)), ziel, n - (ende ? 1 : 0), k, schon, belegt);
    ids = [...stehendZuerst(w), ...(ende ? [ende] : [])].map((u) => u.id);
  } else {
    const hoch = k.ziel === 'KRAFT' || k.ziel === 'MUSKELAUFBAU' ? 3 : 2;
    ids = stehendZuerst(waehle(alle.filter((u) => u.stufe >= 1 && u.stufe <= hoch), ziel, Math.min(6, max), k, schon, belegt)).map((u) => u.id);
  }
  const titelMuskeln = (k.haupt.length ? k.haupt : k.muskeln);
  const name = k.muskeln.length === 0 ? `${MobilArt[art].titel} Ganzkörper`
    : `${MobilArt[art].titel} für ` + [...new Set(titelMuskeln)].sort((a, b) => MUSKELN.indexOf(a) - MUSKELN.indexOf(b)).slice(0, 3).map((m) => Muskel[m].titel).join(', ');
  return { id: `passend-${art}`, name, art, eintraege: ids.map((id) => ({ uebungId: id })), runden: art === 'STABI' ? 2 : 1, rundenPauseSek: 30 };
}

/** Ersetzt Übungen mit fehlendem Gerät durch ähnliche (gleiche Art und Phase, gleiche Muskeln); sonst fällt sie weg. */
export function anpassen(r, vorhanden) {
  const drin = new Set(r.eintraege.map((e) => e.uebungId));
  let geaendert = false;
  const neu = [];
  for (const e of r.eintraege) {
    const u = nachId[e.uebungId];
    if (!u || da(u, vorhanden)) { neu.push(e); continue; }
    geaendert = true;
    let best = null, bestWert = -Infinity;
    for (const c of UEBUNGEN) {
      if (c.art !== u.art || c.phase !== u.phase || !da(c, vorhanden) || drin.has(c.id)) continue;
      const w = 3 * c.muskeln.filter((m) => u.muskeln.includes(m)).length + (c.boden === u.boden ? 1 : 0) - (c.stufe !== u.stufe ? 1 : 0);
      if (w > bestWert) { best = c; bestWert = w; }
    }
    if (!best || !best.muskeln.some((m) => u.muskeln.includes(m))) continue;
    drin.add(best.id);
    neu.push({ uebungId: best.id });
  }
  return geaendert ? { ...r, eintraege: neu } : r;
}

/** Geräte, die ein Ablauf braucht (ohne „ohne“ und Wand). */
export const geraete = (r) => [...new Set(r.eintraege.map((e) => nachId[e.uebungId]?.geraet).filter((g) => g && g !== 'OHNE' && g !== 'WAND'))];

/** Tag als Zahl wie LocalDate.toEpochDay() (Ortszeit). */
export const epochTag = (ms) => {
  const d = new Date(ms);
  return Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86_400_000);
};

/**
 * Kontext aus dem Stand: Muskeln aus dem Training w (ohne Training aus dem heutigen Plantag), Stabi immer Ganzkörper,
 * Ziel aus dem Plan, Geräte aus den Einstellungen, zuletzt = Übungen der letzten zwei Einheiten dieser Art.
 */
export function kontext(art, w, stand, uebungen, ms, mischen = 0) {
  let ids = [];
  if (art !== 'STABI') {
    if (w) ids = w.bloecke.map((b) => b.uebungId);
    else if (stand.plan) ids = (planHeute(stand.plan, ms)?.uebungen || []).map((p) => p.uebungId);
  }
  const ue = ids.map((id) => uebungen[id]).filter(Boolean);
  const kraft = ue.filter((u) => u.art !== 'CARDIO');
  const mus = (l) => [...new Set(l.flatMap((u) => [...u.primaer, ...u.sekundaer]))];
  const zuletzt = [...liste(stand.mobil)].filter((m) => m.art === art).sort((a, b) => b.start - a.start).slice(0, 2).flatMap((m) => m.uebungen);
  const muskeln = mus(kraft);
  return {
    muskeln: muskeln.length ? muskeln : mus(ue),
    haupt: [...new Set(kraft.flatMap((u) => u.primaer))],
    ziel: stand.plan?.wunsch?.ziel || null,
    cardio: ue.some((u) => u.art === 'CARDIO'),
    vorhanden: stand.einstellungen.mobilGeraete || [],
    zuletzt: [...new Set(zuletzt)],
    seed: epochTag(ms) * 1000 + mischen,
  };
}

// ---------- Zählen ----------

export function zaehlen(einheiten, von, bis) {
  const z = {};
  for (const e of einheiten) if (e.start >= von && e.start < bis) z[e.art] = (z[e.art] || 0) + 1;
  return z;
}
export const minuten = (einheiten, von, bis) => Math.floor(einheiten.filter((e) => e.start >= von && e.start < bis).reduce((s, e) => s + e.dauerSek, 0) / 60);

/** Schon aufgewärmt (bis 90 min vor dem Start) bzw. gedehnt (bis 6 h nach dem Ende). */
export const aufgewaermt = (einheiten, start) => einheiten.some((e) => e.art === 'AUFWAERMEN' && e.start >= start - 90 * 60_000 && e.start <= start + 3 * 3_600_000);
export const gedehnt = (einheiten, ende) => einheiten.some((e) => e.art === 'DEHNEN' && e.start >= ende - 30 * 60_000 && e.start <= ende + 6 * 3_600_000);
