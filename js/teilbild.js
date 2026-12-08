// Nährwerte als Bild teilen (Insta-Story und Co.), wie Teilbild.kt + Teilen.kt der Android-App:
// PNG mit durchsichtigem Hintergrund, weiße Nunito mit Schatten, 1080 px breit. Ohne Abhängigkeiten, Logik in Node testbar.

/** Ganze Zahl mit Tausenderpunkt, z. B. 2450.4 → „2.450“. */
export function tausender(d) {
  if (!Number.isFinite(d)) return '–';
  const n = Math.round(d);
  const s = String(Math.abs(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return n < 0 ? `-${s}` : s;
}

/** Inhalt des Bilds: [ziel] (Tagesziele) nur für einen ganzen Tag, dann „Wert / Ziel“. */
export function inhalt(titel, n, mitFett, ziel = null) {
  const z = (w, zw) => tausender(w) + (zw > 0 ? ` / ${tausender(zw)}` : '');
  const makros = [
    { zahl: z(n.eiweiss, ziel?.eiweiss), einheit: 'g', name: 'Protein' },
    { zahl: z(n.kohlenhydrate, ziel?.kohlenhydrate), einheit: 'g', name: 'Carbs' },
  ];
  if (mitFett) makros.push({ zahl: z(n.fett, ziel?.fett), einheit: 'g', name: 'Fett' });
  return {
    titel: (titel || '').trim() || 'Heute',
    kcal: { zahl: z(n.kcal, ziel?.kcal), einheit: 'kcal' },
    makros,
    fusszeile: 'Food & Boost',
    signatur: 'by BW',
  };
}

/** Dateiname ohne Sonderzeichen, z. B. „food-boost-muesli.png“. */
export function dateiname(teil) {
  const t = String(teil).toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40).replace(/-+$/, '');
  return `food-boost-${t || 'werte'}.png`;
}

/** Zeichnet [inh] auf eine neue Leinwand (Browser). Vorher sollten die Schriften geladen sein (schriftenLaden). */
export function zeichnen(inh) {
  const breite = 1080, rand = 64, innen = breite - 2 * rand, abstand = 28;
  const c = document.createElement('canvas');
  let g = c.getContext('2d');
  const schrift = (gewicht, px) => `${gewicht} ${px}px Nunito, system-ui, sans-serif`;
  const mess = (f, t) => { g.font = f; return g.measureText(t).width; };
  const passend = (gewicht, px, t, platz) => { const w = mess(schrift(gewicht, px), t); return w > platz ? px * platz / w : px; };
  const hoehe = (px) => px * 1.364; // Nunito: ascent + descent ≈ 1,364 em

  const titelPx = passend(700, 56, inh.titel, innen);
  let kzPx = 200, kePx = 72;
  const kb = () => mess(schrift(800, kzPx), inh.kcal.zahl) + 20 + mess(schrift(700, kePx), inh.kcal.einheit);
  if (kb() > innen) { const f = innen / kb(); kzPx *= f; kePx *= f; }
  const n = Math.max(1, inh.makros.length), spalte = innen / n;
  let mzPx = n > 2 ? 104 : 124, mePx = n > 2 ? 52 : 60;
  const mnPx = n > 2 ? 44 : 50;
  const mw = Math.max(...inh.makros.map((m) => mess(schrift(800, mzPx), m.zahl) + 10 + mess(schrift(700, mePx), m.einheit)));
  if (mw > spalte - 24) { const f = (spalte - 24) / mw; mzPx *= f; mePx *= f; }
  const fussPx = 38, sigPx = 28;

  const gesamt = rand + hoehe(titelPx) + abstand + hoehe(kzPx) + abstand + hoehe(mzPx) + hoehe(mnPx) + abstand * 1.5 + hoehe(fussPx) + hoehe(sigPx) + rand;
  c.width = breite;
  c.height = Math.ceil(gesamt);
  g = c.getContext('2d'); // nach Größenänderung frischer Zustand, Hintergrund bleibt durchsichtig
  g.textBaseline = 'alphabetic';
  g.fillStyle = '#ffffff';
  const text = (t, gewicht, px, x, grund, alpha = 1) => {
    g.font = schrift(gewicht, px);
    g.globalAlpha = alpha;
    g.shadowColor = 'rgba(0,0,0,0.67)';
    g.shadowBlur = px / 4.5;
    g.shadowOffsetY = px / 30;
    g.fillText(t, x, grund);
  };
  const asc = (px) => px * 1.011; // Nunito-Ascent
  const mittig = (t, gewicht, px, y, alpha) => text(t, gewicht, px, breite / 2 - mess(schrift(gewicht, px), t) / 2, y + asc(px), alpha);

  let y = rand;
  mittig(inh.titel, 700, titelPx, y, 0.92);
  y += hoehe(titelPx) + abstand;
  const wz = mess(schrift(800, kzPx), inh.kcal.zahl);
  const x0 = breite / 2 - kb() / 2;
  text(inh.kcal.zahl, 800, kzPx, x0, y + asc(kzPx));
  text(inh.kcal.einheit, 700, kePx, x0 + wz + 20, y + asc(kzPx));
  y += hoehe(kzPx) + abstand;
  const nameY = y + hoehe(mzPx);
  inh.makros.forEach((m, i) => {
    const mitte = rand + spalte * i + spalte / 2;
    const w = mess(schrift(800, mzPx), m.zahl);
    const xs = mitte - (w + 10 + mess(schrift(700, mePx), m.einheit)) / 2;
    text(m.zahl, 800, mzPx, xs, y + asc(mzPx));
    text(m.einheit, 700, mePx, xs + w + 10, y + asc(mzPx));
    text(m.name, 700, mnPx, mitte - mess(schrift(700, mnPx), m.name) / 2, nameY + asc(mnPx), 0.9);
  });
  y = nameY + hoehe(mnPx) + abstand * 1.5;
  mittig(inh.fusszeile, 700, fussPx, y, 0.78);
  y += hoehe(fussPx);
  mittig(inh.signatur, 700, sigPx, y, 0.7);
  return c;
}

/** Nunito in den Gewichten fürs Bild laden, sonst zeichnet die Leinwand beim ersten Mal mit Ersatzschrift. */
export async function schriftenLaden() {
  try { await Promise.all([document.fonts.load('800 100px Nunito'), document.fonts.load('700 100px Nunito')]); } catch (e) { /* Ersatzschrift */ }
}

/** Leinwand als PNG über das Teilen-Menü anbieten, sonst herunterladen. false = abgebrochen. */
export async function teilen(leinwand, name) {
  const blob = await new Promise((ok) => leinwand.toBlob(ok, 'image/png'));
  const datei = new File([blob], name, { type: 'image/png' });
  try {
    if (navigator.canShare?.({ files: [datei] })) {
      await navigator.share({ files: [datei] });
      return true;
    }
  } catch (e) {
    if (e.name === 'AbortError') return false;
  }
  herunterladen(datei, name);
  return true;
}

/** Leinwand als PNG speichern (Download), z. B. um es in anderen Apps über Bilder zu legen. */
export async function speichern(leinwand, name) {
  const blob = await new Promise((ok) => leinwand.toBlob(ok, 'image/png'));
  herunterladen(blob, name);
}

function herunterladen(blob, name) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

// ---------- Weitere Layouts (Wunsch Bastian 2026-12-07/08, wie Android Teilbild.Layout) ----------

/** [durchsichtig]: PNG ohne Hintergrund (Sticker). [nurTag]: braucht Tagesdaten (nicht für einen einzelnen Eintrag). */
export const LAYOUTS = [
  { key: 'KLASSISCH', titel: 'Klassisch', durchsichtig: true, nurTag: false },
  { key: 'RINGE', titel: 'Ringe', durchsichtig: true, nurTag: true },
  { key: 'KARTE', titel: 'Karte', durchsichtig: false, nurTag: true },
  { key: 'ZEILE', titel: 'Zeile', durchsichtig: true, nurTag: false },
  { key: 'ERFOLGE', titel: 'Erfolge', durchsichtig: true, nurTag: true },
  { key: 'WOCHE', titel: 'Woche', durchsichtig: false, nurTag: true },
];

/** Liter mit einer Nachkommastelle, z. B. 3100 ml → „3,1“. */
export const liter = (ml) => (ml / 1000).toFixed(1).replace('.', ',');

/** Anteil in ganzen Prozent, 0 ohne Ziel. */
export const prozent = (wert, ziel) => (ziel > 0 ? Math.round((wert / ziel) * 100) : 0);

/** Tage in Folge rückwärts ab [tag] (ms, Tagesbeginn) mit Eiweiß ≥ [ziel]; [eiweiss](tag) liefert die Tagessumme. */
export function serie(tag, ziel, eiweiss, max = 366) {
  if (!(ziel > 0)) return 0;
  let n = 0, t = new Date(tag);
  while (n < max && eiweiss(t.getTime()) >= ziel) { n++; t = new Date(t.getFullYear(), t.getMonth(), t.getDate() - 1); }
  return n;
}

/**
 * Erreichte Ziele des Tags, wichtigste zuerst; nie leer. [d]: { n, ziel, trinkenMl, trinkZielMl, supplements: [ok, alle] | null,
 * trainings: [Text], proteinSerie, mikro, kcalArt } mit kcalArt aus logik.js KcalArt.
 */
export function erfolge(d, erreicht) {
  const l = [];
  if (d.ziel.eiweiss > 0 && d.n.eiweiss >= d.ziel.eiweiss) {
    l.push({ symbol: '💪', titel: 'Proteinziel', text: `${tausender(d.n.eiweiss)} / ${tausender(d.ziel.eiweiss)} g` + (d.proteinSerie >= 2 ? ` · ${d.proteinSerie}. Tag in Folge` : '') });
  }
  if (erreicht(d.kcalArt, d.n.kcal, d.ziel.kcal)) l.push({ symbol: '🎯', titel: d.kcalArt.erreichtTitel, text: `${tausender(d.n.kcal)} / ${d.kcalArt.vorZiel} ${tausender(d.ziel.kcal)} kcal` });
  if (d.supplements && d.supplements[1] > 0 && d.supplements[0] >= d.supplements[1]) l.push({ symbol: '💊', titel: 'Alle Supplements', text: `${d.supplements[0]} von ${d.supplements[1]} genommen` });
  if (d.mikro && d.mikro.prozent >= 80) l.push({ symbol: '🥦', titel: `Mikros ${d.mikro.prozent} %`, text: `Wichtigste ${d.mikro.wichtig} %, Rest ${d.mikro.nett} %` });
  if (d.trinkZielMl > 0 && d.trinkenMl >= d.trinkZielMl) l.push({ symbol: '💧', titel: 'Trinkziel', text: `${liter(d.trinkenMl)} l getrunken` });
  if (d.ziel.ballaststoffe > 0 && d.n.ballaststoffe >= d.ziel.ballaststoffe) l.push({ symbol: '🌾', titel: 'Ballaststoffe', text: `${tausender(d.n.ballaststoffe)} g` });
  for (const t of d.trainings || []) l.push({ symbol: '🏋️', titel: 'Training', text: t });
  if (!l.length) l.push({ symbol: '📝', titel: 'Tag eingetragen', text: `${tausender(d.n.kcal)} kcal · ${tausender(d.n.eiweiss)} g Protein` });
  return l;
}
