// Training als Bild teilen (Wunsch Bastian 2026-12-07, abgenommen 2026-12-08 ohne Legende), wie Android Trainingsbild.kt
// und TrainingTeilen.kt: vereinfachter Muskelkörper mit dickem Umriss, nur trainierte Muskeln mit Fugen, drei Stufen
// (hell mitgearbeitet, kräftig einmal Hauptmuskel, dunkel doppelt). Layouts Hell, Dunkel (Story 1080 × 1920),
// Sticker (durchsichtig), Quadrat (1080 × 1080). Die Logik oben läuft auch ohne Browser (Tests).
import { Format, Rechnung, Teile } from './training-logik.js';

export const LAYOUTS = [
  { key: 'HELL', titel: 'Hell', durchsichtig: false },
  { key: 'DUNKEL', titel: 'Dunkel', durchsichtig: false },
  { key: 'STICKER', titel: 'Sticker', durchsichtig: true },
  { key: 'QUADRAT', titel: 'Quadrat', durchsichtig: false },
];

/**
 * Punkte je Teilmuskel: Jede Übung gibt ihren Hauptmuskeln 1 Punkt und den mitarbeitenden ½ Punkt.
 * Ausdauer-Einheiten zählen nicht, nur Übungen mit Arbeitssatz.
 */
export function punkte(w, uebungen) {
  const m = {};
  for (const b of w.bloecke) {
    const u = uebungen[b.uebungId];
    if (!u || u.art === 'CARDIO' || !b.saetze.some(Rechnung.zaehlt)) continue;
    const [p, s] = Teile.von(u);
    for (const t of new Set(p)) m[t] = (m[t] || 0) + 1;
    for (const t of new Set(s)) if (!p.includes(t)) m[t] = (m[t] || 0) + 0.5;
  }
  return m;
}

/** ½ = hell (1), 1–1½ = kräftig (2), ab 2 = dunkel (3). */
export const stufe = (p) => (p >= 2 ? 3 : p >= 1 ? 2 : p > 0 ? 1 : 0);

export function daten(w, alle, uebungen, koerper, maxZeilen = 3) {
  const z = Rechnung.zusammenfassung(w, uebungen, koerper);
  const rekorde = Rechnung.neueRekorde(w, alle, uebungen, koerper);
  const gesehen = new Set();
  const bloecke = w.bloecke.filter((b) => b.saetze.some(Rechnung.zaehlt) && !gesehen.has(b.uebungId) && gesehen.add(b.uebungId));
  const zeilen = bloecke.map((b) => {
    const u = uebungen[b.uebungId];
    if (!u) return null;
    const bester = Rechnung.verlauf(u.id, [w], u.art, koerper)[0]?.besterSatz;
    if (!bester) return null;
    return { uebung: u.name, satz: Format.satz({ ...bester, rpe: null }, u.art), rekord: rekorde.some((r) => r.startsWith(u.name + ':')) };
  }).filter(Boolean);
  // Übungen mit Bestleistung zuerst, sonst in Trainingsreihenfolge (stabil sortiert).
  const sortiert = [...zeilen.filter((x) => x.rekord), ...zeilen.filter((x) => !x.rekord)];
  const stufen = {};
  for (const [t, p] of Object.entries(punkte(w, uebungen))) if (stufe(p) > 0) stufen[t] = stufe(p);
  return {
    name: (w.name || '').trim() || 'Krafttraining',
    datum: Format.datum(w.start),
    dauerSek: w.dauerSek || 0,
    saetze: z.saetze,
    volumen: z.volumen,
    stufen,
    zeilen: sortiert.slice(0, maxZeilen),
    weitere: Math.max(0, sortiert.length - maxZeilen),
    rekord: rekorde[0] || null,
  };
}

/** [„1:12“, „h“] bzw. [„48“, „min“] für die große Zahl. */
export function dauerKurz(sek) {
  if (sek <= 0) return ['–', ''];
  if (sek < 3600) return [String(Math.floor((sek + 30) / 60)), 'min'];
  return [`${Math.floor(sek / 3600)}:${String(Math.floor((sek % 3600) / 60)).padStart(2, '0')}`, 'h'];
}

export const tausender = (d) => { const n = Math.round(d); return (n < 0 ? '-' : '') + String(Math.abs(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.'); };

export function dateiname(w, layout) {
  const n = (w.name || '').toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
    .replace(/[^a-z0-9]/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '').slice(0, 30).replace(/-$/, '') || 'zusammenfassung';
  return `training-${n}-${Format.datumKurz(w.start).replace(/\./g, '-')}${layout ? '-' + layout.toLowerCase() : ''}.png`;
}

// ---------- Zeichnen (nur im Browser) ----------

const F_BREITE = 200, F_HOEHE = 440;
const WEISS = '#fff', PINK = '#C2185B', ROSA = '#F48FB1', TEXT_DUNKEL = '#2A1A21', TEXT_GRAU = '#7A6A71';
// Farben der Figur: stufen[0] untrainiert, 1 hell, 2 kräftig, 3 dunkel.
const HELL = { grund: '#ECE6E9', fuge: '#fff', umriss: '#3A2A31', stufen: ['#ECE6E9', '#F6A8C4', '#D81B60', '#6E0F37'] };
const GLUT = { grund: 'rgba(255,255,255,0.1)', fuge: '#1D1217', umriss: '#fff', stufen: ['rgba(255,255,255,0.1)', '#F7B6CD', '#EC407A', '#B0003A'] };
const STICKER = { grund: 'rgba(255,255,255,0.22)', fuge: 'rgba(255,255,255,0.9)', umriss: '#fff', stufen: ['rgba(255,255,255,0.22)', '#F8BBD0', '#E91E63', '#7B0F3B'], schatten: true };

const schrift = (gewicht, px) => `${gewicht} ${px}px Nunito, system-ui, sans-serif`;
const hoehe = (px) => px * 1.364;
const asc = (px) => px * 1.011;
const figurBreite = (h, abstand = 30) => ((2 * F_BREITE + abstand) * h) / F_HOEHE;

let pfadCache = null;
function pfade(figur) {
  if (pfadCache?.figur === figur) return pfadCache;
  const liste = (l) => l.map(([teil, d, band]) => ({ teil, pfad: new Path2D(d), band: band || [0, F_HOEHE] }));
  pfadCache = { figur, silhouette: new Path2D(figur.silhouette), vorne: liste(figur.vorne), hinten: liste(figur.hinten) };
  return pfadCache;
}

/** Vorn und hinten nebeneinander ab ([x], [y]) mit Höhe [h]. */
function muskelFigur(g, figur, x, y, h, stufen, pal, abstand = 30) {
  const f = h / F_HOEHE;
  const p = pfade(figur);
  const haelfte = (teile) => {
    g.save();
    g.fillStyle = pal.grund;
    if (pal.schatten) { g.shadowColor = 'rgba(0,0,0,0.5)'; g.shadowBlur = 10; g.shadowOffsetY = 4; }
    g.fill(p.silhouette);
    g.restore();
    for (const { teil, pfad, band } of teile) {
      const st = teil ? stufen[teil] || 0 : 0;
      // Untrainierte Muskeln nicht extra füllen: die Silhouette hat schon die Grundfarbe.
      if (!st) continue;
      g.save();
      g.beginPath(); g.rect(-10, band[0], F_BREITE + 20, band[1] - band[0]); g.clip();
      g.fillStyle = pal.stufen[Math.min(3, st)];
      g.fill(pfad);
      g.lineWidth = 2.2; g.lineJoin = 'round'; g.strokeStyle = pal.fuge;
      g.stroke(pfad);
      g.restore();
    }
    g.save();
    g.lineWidth = 3.2; g.lineJoin = 'round'; g.lineCap = 'round'; g.strokeStyle = pal.umriss;
    g.stroke(p.silhouette);
    g.restore();
  };
  [p.vorne, p.hinten].forEach((teile, i) => {
    g.save();
    g.translate(x + i * (F_BREITE + abstand) * f, y);
    g.scale(f, f);
    haelfte(teile);
    g.translate(F_BREITE, 0); g.scale(-1, 1);
    haelfte(teile);
    g.restore();
  });
}

function maler(c) {
  const g = c.getContext('2d');
  g.textBaseline = 'alphabetic';
  const mess = (gew, px, t) => { g.font = schrift(gew, px); return g.measureText(t).width; };
  const passend = (gew, px, t, platz) => { const w = mess(gew, px, t); return w > platz ? (px * platz) / w : px; };
  function text(t, gew, px, x, grund, farbe = WEISS, alpha = 1, schatten = false) {
    g.save();
    g.font = schrift(gew, px); g.fillStyle = farbe; g.globalAlpha = alpha;
    if (schatten) { g.shadowColor = 'rgba(0,0,0,0.67)'; g.shadowBlur = px / 4.5; g.shadowOffsetY = px / 30; }
    g.fillText(t, x, grund);
    g.restore();
  }
  const mittig = (t, gew, px, oben, mitte = 540, farbe, alpha, schatten) => { text(t, gew, px, mitte - mess(gew, px, t) / 2, oben + asc(px), farbe, alpha, schatten); return oben + hoehe(px); };
  /** Dauer, Sätze, Volumen nebeneinander; gibt die Unterkante zurück. */
  function kennzahlen(d, oben, links, rechts, farbe, nameFarbe, schatten) {
    const [dz, de] = dauerKurz(d.dauerSek);
    const werte = [[dz, de, 'Dauer'], [String(d.saetze), '', 'Sätze'],
      d.volumen > 0 ? [tausender(d.volumen), 'kg', 'Volumen'] : [String(d.zeilen.length + d.weitere), '', 'Übungen']];
    const spalte = (rechts - links) / werte.length;
    let zpx = 92, epx = 40;
    const breit = Math.max(...werte.map(([z, e]) => mess(800, zpx, z) + 10 + mess(700, epx, e)));
    if (breit > spalte - 20) { const f = (spalte - 20) / breit; zpx *= f; epx *= f; }
    werte.forEach(([z, e, n], i) => {
      const mitte = links + spalte * i + spalte / 2;
      const b = mess(800, zpx, z) + (e ? 10 + mess(700, epx, e) : 0);
      const x = mitte - b / 2, grund = oben + asc(zpx);
      text(z, 800, zpx, x, grund, farbe, 1, schatten);
      if (e) text(e, 700, epx, x + mess(800, zpx, z) + 10, grund, farbe, 1, schatten);
      mittig(n, 700, 38, oben + hoehe(zpx), mitte, nameFarbe, 0.92, schatten);
    });
    return oben + hoehe(92) + hoehe(38);
  }
  const fuss = (oben, farbe, schatten) => mittig('by BW', 700, 28, mittig('Krafttraining', 700, 38, oben, 540, farbe, 0.82, schatten), 540, farbe, 0.7, schatten);
  return { g, mess, passend, text, mittig, kennzahlen, fuss };
}

function leinwand(b, h) { const c = document.createElement('canvas'); c.width = b; c.height = Math.ceil(h); return c; }

function hell(d, figur) {
  const c = leinwand(1080, 1920), m = maler(c), g = m.g;
  const v = g.createLinearGradient(0, 0, 300, 1920); v.addColorStop(0, '#FFF5F8'); v.addColorStop(1, '#F7E3EA');
  g.fillStyle = v; g.fillRect(0, 0, 1080, 1920);
  let y = m.mittig(d.datum, 700, m.passend(700, 46, d.datum, 940), 110, 540, PINK);
  y = m.mittig(d.name, 800, m.passend(800, 104, d.name, 940), y, 540, TEXT_DUNKEL) + 50;
  const h = 900;
  muskelFigur(g, figur, (1080 - figurBreite(h)) / 2, y, h, d.stufen, HELL);
  y += h + 70;
  y = m.kennzahlen(d, y, 70, 1010, TEXT_DUNKEL, TEXT_DUNKEL, false) + 60;
  const rz = d.zeilen.find((z) => z.rekord);
  const text = rz ? `🏆 Neue Bestleistung: ${rz.uebung} ${rz.satz}` : d.rekord ? `🏆 ${d.rekord}` : d.zeilen[0] ? `Bester Satz: ${d.zeilen[0].uebung} ${d.zeilen[0].satz}` : null;
  if (text) {
    const px = m.passend(700, 40, text, 880);
    if (d.rekord) {
      const b = m.mess(700, px, text) + 60;
      g.save(); g.fillStyle = PINK; g.beginPath(); g.roundRect(540 - b / 2, y, b, hoehe(px) + 36, 50); g.fill(); g.restore();
    }
    m.mittig(text, 700, px, y + 18, 540, d.rekord ? WEISS : TEXT_DUNKEL);
  }
  m.fuss(1920 - 170, TEXT_GRAU, false);
  return c;
}

function dunkel(d, figur) {
  const c = leinwand(1080, 1920), m = maler(c), g = m.g;
  const v = g.createRadialGradient(540, 670, 0, 540, 670, 1300); v.addColorStop(0, '#3A1626'); v.addColorStop(1, '#120A0E');
  g.fillStyle = v; g.fillRect(0, 0, 1080, 1920);
  let y = m.mittig(d.datum, 700, m.passend(700, 46, d.datum, 940), 110, 540, ROSA);
  y = m.mittig(d.name, 800, m.passend(800, 104, d.name, 940), y, 540) + 40;
  const h = 760;
  muskelFigur(g, figur, (1080 - figurBreite(h)) / 2, y, h, d.stufen, GLUT);
  y += h + 60;
  y = m.kennzahlen(d, y, 70, 1010, WEISS, ROSA, false) + 50;
  for (const z of d.zeilen) {
    const a = z.uebung + ' ', b = z.satz + (z.rekord ? ' 🏆' : '');
    const f = Math.min(1, 900 / (m.mess(700, 38, a) + m.mess(800, 38, b)));
    const px = 38 * f;
    const x = 540 - (m.mess(700, px, a) + m.mess(800, px, b)) / 2;
    m.text(a, 700, px, x, y + asc(px));
    m.text(b, 800, px, x + m.mess(700, px, a), y + asc(px), ROSA);
    y += hoehe(38) * 1.15;
  }
  if (d.weitere > 0) m.mittig(`+ ${d.weitere} weitere ${d.weitere === 1 ? 'Übung' : 'Übungen'}`, 700, 36, y, 540, WEISS, 0.7);
  m.fuss(1920 - 170, WEISS, false);
  return c;
}

function sticker(d, figur) {
  const h = (860 * F_HOEHE) / (2 * F_BREITE + 30);
  const tpx = Math.min(56, 56 * 950 / Math.max(1, messOhne(800, 56, d.name)));
  const gesamt = 60 + hoehe(tpx) + 30 + h + 40 + hoehe(92) + hoehe(38) + 34 + hoehe(38) + hoehe(28) + 50;
  const c = leinwand(1080, gesamt), m = maler(c);
  let y = m.mittig(d.name, 800, tpx, 60, 540, WEISS, 1, true) + 30;
  muskelFigur(m.g, figur, (1080 - figurBreite(h)) / 2, y, h, d.stufen, STICKER);
  y += h + 40;
  y = m.kennzahlen(d, y, 64, 1016, WEISS, WEISS, true) + 34;
  m.fuss(y, WEISS, true);
  return c;
}

function messOhne(gew, px, t) { const g = document.createElement('canvas').getContext('2d'); g.font = schrift(gew, px); return g.measureText(t).width; }

function quadrat(d, figur) {
  const c = leinwand(1080, 1080), m = maler(c), g = m.g;
  g.fillStyle = WEISS; g.fillRect(0, 0, 1080, 1080);
  const h = 900, b = figurBreite(h, 24), skala = Math.min(1, 520 / b);
  muskelFigur(g, figur, 70, (1080 - h * skala) / 2, h * skala, d.stufen, HELL, 24);
  const links = 70 + b * skala + 40, platz = 1080 - 60 - links;
  let y = 250;
  const zeile = (t, gew, px, farbe, abstand = 0) => { const q = m.passend(gew, px, t, platz); m.text(t, gew, q, links, y + asc(q), farbe); y += hoehe(px) + abstand; };
  zeile(d.datum, 700, 36, PINK);
  zeile(d.name, 800, 76, TEXT_DUNKEL, 24);
  const [dz, de] = dauerKurz(d.dauerSek);
  if (d.dauerSek > 0) zeile(`⏱ ${dz} ${de}`, 700, 40, TEXT_DUNKEL, 14);
  zeile(`🔁 ${d.saetze} Sätze`, 700, 40, TEXT_DUNKEL, 14);
  if (d.volumen > 0) zeile(`🏋️ ${tausender(d.volumen)} kg`, 700, 40, TEXT_DUNKEL, 14);
  const top = d.zeilen.find((z) => z.rekord) || d.zeilen[0];
  if (top) { zeile((top.rekord ? '🏆 ' : '⭐ ') + top.uebung, 700, 40, TEXT_DUNKEL); zeile('     ' + top.satz, 700, 40, TEXT_DUNKEL, 14); }
  y += 30;
  zeile('Krafttraining · by BW', 700, 28, TEXT_GRAU);
  return c;
}

/** Zeichnet [layout] für die Daten [d]; [figur] ist die Strichfigur aus training.js. */
export function zeichnen(layout, d, figur) {
  if (layout === 'DUNKEL') return dunkel(d, figur);
  if (layout === 'STICKER') return sticker(d, figur);
  if (layout === 'QUADRAT') return quadrat(d, figur);
  return hell(d, figur);
}
