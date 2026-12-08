// Weitere Teilen-Layouts (Wunsch Bastian 2026-12-07, abgenommen 2026-12-08), wie Android TeilbildLayouts.kt:
// Ringe, Karte (Story), Zeile, Erfolge, Woche. 1080 px breit, Nunito; durchsichtige Layouts mit Schatten.
import { tausender, liter, prozent, erfolge, zeichnen as klassischZeichnen } from './teilbild.js';
import { KcalArt } from './logik.js';

const BREITE = 1080, STORY = 1920;
const KCAL = '#FFB74D', PROTEIN = '#81C784', CARBS = '#64B5F6', FETT = '#FFE082', MIKRO = '#CE93D8', UEBER = '#FF8A80';
const VERLAUF = ['#E6A877', '#7A5146', '#3E2F35'];

const schrift = (gewicht, px) => `${gewicht} ${px}px Nunito, system-ui, sans-serif`;
const hoehe = (px) => px * 1.364;
const asc = (px) => px * 1.011;

/** Kleiner Zeichen-Helfer auf einer Leinwand. */
function maler(c, mitSchatten) {
  const g = c.getContext('2d');
  g.textBaseline = 'alphabetic';
  const mess = (gewicht, px, t) => { g.font = schrift(gewicht, px); return g.measureText(t).width; };
  const passend = (gewicht, px, t, platz) => { const w = mess(gewicht, px, t); return w > platz ? (px * platz) / w : px; };
  function text(t, gewicht, px, x, grund, farbe = '#fff', alpha = 1, schatten = mitSchatten) {
    g.save();
    g.font = schrift(gewicht, px);
    g.globalAlpha = alpha;
    g.fillStyle = farbe;
    if (schatten) { g.shadowColor = 'rgba(0,0,0,0.67)'; g.shadowBlur = px / 4.5; g.shadowOffsetY = px / 30; }
    g.fillText(t, x, grund);
    g.restore();
  }
  /** Text mittig, [oben] = Oberkante; gibt die Unterkante zurück. */
  const mittig = (t, gewicht, px, oben, mitte = BREITE / 2, farbe, alpha) => {
    text(t, gewicht, px, mitte - mess(gewicht, px, t) / 2, oben + asc(px), farbe, alpha);
    return oben + hoehe(px);
  };
  /** Große Zahl + kleine Einheit auf gemeinsamer Grundlinie, mittig. */
  const zahlEinheit = (zahl, einheit, gpx, kpx, oben, mitte = BREITE / 2, farbe) => {
    const luecke = einheit ? gpx * 0.1 : 0;
    const b = mess(800, gpx, zahl) + luecke + (einheit ? mess(700, kpx, einheit) : 0);
    const x = mitte - b / 2;
    text(zahl, 800, gpx, x, oben + asc(gpx), farbe);
    if (einheit) text(einheit, 700, kpx, x + mess(800, gpx, zahl) + luecke, oben + asc(gpx), farbe);
    return oben + hoehe(gpx);
  };
  const fuss = (oben) => { const y = mittig('Food & Boost', 700, 38, oben, BREITE / 2, '#fff', 0.78); return mittig('by BW', 700, 28, y, BREITE / 2, '#fff', 0.7); };
  const rund = (x, y, w, h, r, farbe, alpha = 1) => { g.save(); g.globalAlpha = alpha; g.fillStyle = farbe; g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); g.restore(); };
  return { g, mess, passend, text, mittig, zahlEinheit, fuss, rund };
}

function leinwand(h) {
  const c = document.createElement('canvas');
  c.width = BREITE;
  c.height = Math.ceil(h);
  return c;
}

function story(farben) {
  const c = leinwand(STORY);
  const g = c.getContext('2d');
  const v = g.createLinearGradient(0, 0, 0, STORY);
  v.addColorStop(0, farben[0]); v.addColorStop(0.55, farben[1]); v.addColorStop(1, farben[2]);
  g.fillStyle = v;
  g.fillRect(0, 0, BREITE, STORY);
  return c;
}

/** Wählt das Layout. [klassisch]: Inhalt fürs bisherige Bild, [d]: Tagesdaten oder null (einzelner Eintrag). */
export function layoutZeichnen(key, klassisch, d) {
  if (key === 'ZEILE') return zeile(klassisch);
  if (!d || key === 'KLASSISCH') return klassischZeichnen(klassisch);
  if (key === 'RINGE') return ringe(d);
  if (key === 'KARTE') return karte(d);
  if (key === 'ERFOLGE') return erfolgeBild(d);
  return woche(d);
}

function ringe(d) {
  const r = [
    { anteil: prozent(d.n.kcal, d.ziel.kcal), farbe: KcalArt.verfehlt(d.kcalArt, d.n.kcal, d.ziel.kcal) ? UEBER : KCAL, zahl: tausender(d.n.kcal), einheit: 'kcal', name: 'Kalorien' },
    { anteil: prozent(d.n.eiweiss, d.ziel.eiweiss), farbe: PROTEIN, zahl: tausender(d.n.eiweiss), einheit: 'g', name: 'Protein' },
    { anteil: prozent(d.n.kohlenhydrate, d.ziel.kohlenhydrate), farbe: CARBS, zahl: tausender(d.n.kohlenhydrate), einheit: 'g', name: 'Carbs' },
  ];
  if (d.mikro) r.push({ anteil: d.mikro.prozent, farbe: MIKRO, zahl: String(d.mikro.prozent), einheit: '%', name: 'Mikros' });
  const rand = 50, spalte = (BREITE - 2 * rand) / r.length, dm = Math.min(250, spalte - 40), dicke = dm * 0.11;
  const viele = r.length > 3, zpx = viele ? 50 : 58, epx = viele ? 26 : 30, npx = viele ? 32 : 36;
  const c = leinwand(60 + hoehe(56) + 30 + dm + 16 + hoehe(zpx) + hoehe(npx) + 40 + hoehe(38) + hoehe(28) + 50);
  const m = maler(c, true);
  let y = m.mittig(d.titel, 700, m.passend(700, 56, d.titel, BREITE - 2 * rand), 60) + 30;
  r.forEach((x, i) => {
    const mitte = rand + spalte * i + spalte / 2, cy = y + dm / 2, rad = dm / 2 - dicke / 2;
    const g = m.g;
    g.save();
    g.lineWidth = dicke;
    g.strokeStyle = 'rgba(255,255,255,0.29)';
    g.beginPath(); g.arc(mitte, cy, rad, 0, 2 * Math.PI); g.stroke();
    g.strokeStyle = x.farbe; g.lineCap = 'round';
    g.shadowColor = 'rgba(0,0,0,0.53)'; g.shadowBlur = 8; g.shadowOffsetY = 3;
    const a = Math.max(0, Math.min(100, x.anteil)) / 100;
    if (a > 0) { g.beginPath(); g.arc(mitte, cy, rad, -Math.PI / 2, -Math.PI / 2 + 2 * Math.PI * a); g.stroke(); }
    g.restore();
    const pt = `${x.anteil}%`, ppx = m.passend(800, dm * 0.22, pt, dm - 2.6 * dicke);
    m.text(pt, 800, ppx, mitte - m.mess(800, ppx, pt) / 2, cy + ppx * 0.36);
    const unten = m.zahlEinheit(x.zahl, x.einheit, zpx, epx, y + dm + 16, mitte);
    m.mittig(x.name, 700, npx, unten, mitte, '#fff', 0.92);
  });
  y += dm + 16 + hoehe(zpx) + hoehe(npx) + 40;
  m.fuss(y);
  return c;
}

function karte(d) {
  const c = story(VERLAUF);
  const m = maler(c, true);
  const rand = 90;
  let y = 230;
  y = m.mittig(d.datum, 700, m.passend(700, 48, d.datum, BREITE - 2 * rand), y, BREITE / 2, '#fff', 0.92);
  y = m.zahlEinheit(tausender(d.n.kcal), 'kcal', 200, 70, y);
  if (d.ziel.kcal > 0) y = m.mittig(`${d.kcalArt.vorZiel} ${tausender(d.ziel.kcal)} · ${prozent(d.n.kcal, d.ziel.kcal)} %`, 700, 40, y, BREITE / 2, '#fff', 0.9);
  y += 70;
  const balken = (titel, wert, anteil, farbe, unter) => {
    m.text(titel, 700, 40, rand, y + asc(40));
    m.text(wert, 800, 40, BREITE - rand - m.mess(800, 40, wert), y + asc(40));
    y += hoehe(40) + 12;
    m.rund(rand, y, BREITE - 2 * rand, 26, 13, '#fff', 0.25);
    const w = (BREITE - 2 * rand) * Math.max(0, Math.min(1, anteil));
    if (w > 0) m.rund(rand, y, Math.max(26, w), 26, 13, farbe);
    y += 26;
    if (unter) { m.text(unter, 700, 30, rand, y + 8 + asc(30), '#fff', 0.82); y += 8 + hoehe(30); }
    y += 34;
  };
  const an = (w, z) => (z > 0 ? w / z : 0);
  const vz = (w, z) => `${tausender(w)} / ${tausender(z)} g`;
  balken('Protein', vz(d.n.eiweiss, d.ziel.eiweiss), an(d.n.eiweiss, d.ziel.eiweiss), PROTEIN);
  balken('Carbs', vz(d.n.kohlenhydrate, d.ziel.kohlenhydrate), an(d.n.kohlenhydrate, d.ziel.kohlenhydrate), CARBS);
  balken('Fett', vz(d.n.fett, d.ziel.fett), an(d.n.fett, d.ziel.fett), FETT);
  if (d.mikro) balken('Mikros', `${d.mikro.prozent} %`, d.mikro.prozent / 100, MIKRO, `Wichtigste ${d.mikro.wichtig} % · Rest ${d.mikro.nett} %`);
  y += 40;
  const k = [];
  if (d.trinkenMl > 0) k.push([liter(d.trinkenMl), 'l', 'Trinken']);
  if (d.koffeinMg > 0) k.push([tausender(d.koffeinMg), 'mg', 'Koffein']);
  if (d.supplements) k.push([`${d.supplements[0]}/${d.supplements[1]}`, '', 'Supplements']);
  if (k.length < 3 && d.trainings.length) k.push([String(d.trainings.length), '', d.trainings.length === 1 ? 'Training' : 'Trainings']);
  const kacheln = k.slice(0, 3);
  if (kacheln.length) {
    const spalte = (BREITE - 2 * rand) / kacheln.length;
    kacheln.forEach(([z, e, n], i) => {
      const mitte = rand + spalte * i + spalte / 2;
      const unten = m.zahlEinheit(z, e, 84, 38, y, mitte);
      m.mittig(n, 700, 36, unten + 4, mitte, '#fff', 0.9);
    });
  }
  m.fuss(STORY - 170);
  return c;
}

function zeile(inh) {
  const kurz = { Protein: 'P', Carbs: 'C', Fett: 'F' };
  const symbol = { Protein: '🥩', Carbs: '🍚', Fett: '🥑' };
  const teile = [['🔥', inh.kcal.zahl, 'kcal'], ...inh.makros.map((x) => [symbol[x.name] || '•', x.zahl, `g ${kurz[x.name] || x.name}`])];
  const probe = maler(leinwand(10), false);
  let zpx = 52, epx = 30;
  const luecke = 40;
  const breite = () => teile.reduce((a, [s, z, e]) => a + probe.mess(800, zpx, `${s} ${z}`) + 8 + probe.mess(700, epx, e), 0) + luecke * (teile.length - 1);
  const platz = BREITE - 80 - 100;
  if (breite() > platz) { const f = platz / breite(); zpx *= f; epx *= f; }
  const innen = breite(), pilleH = hoehe(zpx) + 40;
  const c = leinwand(40 + pilleH + 14 + hoehe(28) + 40);
  const m = maler(c, false);
  const links = (BREITE - innen) / 2 - 50;
  m.g.save();
  m.g.shadowColor = 'rgba(0,0,0,0.35)'; m.g.shadowBlur = 20; m.g.shadowOffsetY = 6;
  m.rund(links, 40, BREITE - 2 * links, pilleH, pilleH / 2, 'rgba(20,14,16,0.55)');
  m.g.restore();
  let x = links + 50;
  const grund = 40 + 20 + asc(zpx);
  for (const [s, z, e] of teile) {
    m.text(`${s} ${z}`, 800, zpx, x, grund); x += m.mess(800, zpx, `${s} ${z}`) + 8;
    m.text(e, 700, epx, x, grund); x += m.mess(700, epx, e) + luecke;
  }
  m.text('Food & Boost · by BW', 700, 28, BREITE / 2 - m.mess(700, 28, 'Food & Boost · by BW') / 2, 40 + pilleH + 14 + asc(28), '#fff', 0.85, true);
  return c;
}

function erfolgeBild(d) {
  const liste = erfolge(d, KcalArt.erreicht).slice(0, 6);
  const rand = 90, kreis = 130, zeilenH = kreis + 34;
  const kopf = d.titel === 'Heute' || d.titel === 'Gestern' ? `${d.titel} geschafft` : `Geschafft · ${d.datum}`;
  const c = leinwand(60 + hoehe(56) + 46 + zeilenH * liste.length + 20 + hoehe(38) + hoehe(28) + 50);
  const m = maler(c, true);
  let y = m.mittig(kopf, 700, m.passend(700, 56, kopf, BREITE - 2 * rand), 60) + 46;
  const g = m.g;
  for (const e of liste) {
    const mx = rand + kreis / 2, my = y + kreis / 2;
    g.save();
    g.fillStyle = 'rgba(255,255,255,0.18)';
    g.beginPath(); g.arc(mx, my, kreis / 2, 0, 2 * Math.PI); g.fill();
    g.shadowColor = 'rgba(0,0,0,0.53)'; g.shadowBlur = 8; g.shadowOffsetY = 3;
    g.strokeStyle = '#fff'; g.lineWidth = 5;
    g.beginPath(); g.arc(mx, my, kreis / 2 - 2.5, 0, 2 * Math.PI); g.stroke();
    g.restore();
    g.save();
    g.font = schrift(700, 66);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(e.symbol, mx, my + 4);
    g.restore();
    const tx = rand + kreis + 30, platz = BREITE - rand - tx;
    const tpx = m.passend(800, 54, e.titel, platz), upx = m.passend(700, 36, e.text, platz);
    const oben = my - (hoehe(tpx) + hoehe(upx)) / 2;
    m.text(e.titel, 800, tpx, tx, oben + asc(tpx));
    m.text(e.text, 700, upx, tx, oben + hoehe(tpx) + asc(upx), '#fff', 0.92);
    y += zeilenH;
  }
  m.fuss(y + 20);
  return c;
}

function woche(d) {
  const c = story([...VERLAUF].reverse());
  const m = maler(c, true);
  const rand = 80;
  const tage = d.woche.length ? d.woche : [{ tag: Date.now(), kcal: d.n.kcal, eiweiss: d.n.eiweiss }];
  const mit = tage.filter((t) => t.kcal > 0);
  const sk = mit.length ? mit.reduce((a, t) => a + t.kcal, 0) / mit.length : 0;
  const sp = mit.length ? mit.reduce((a, t) => a + t.eiweiss, 0) / mit.length : 0;
  const pTage = tage.filter((t) => d.ziel.eiweiss > 0 && t.eiweiss >= d.ziel.eiweiss).length;
  let y = 230;
  const kopf = d.titel === 'Heute' ? 'Letzte 7 Tage' : `7 Tage bis ${d.datum}`;
  y = m.mittig(kopf, 700, m.passend(700, 48, kopf, BREITE - 2 * rand), y, BREITE / 2, '#fff', 0.92);
  y = m.zahlEinheit(`Ø ${tausender(sk)}`, 'kcal', 150, 60, y);
  const z2 = `Ø ${tausender(sp)} g Protein · ${pTage} von ${tage.length} Tagen Proteinziel`;
  y = m.mittig(z2, 700, m.passend(700, 44, z2, BREITE - 2 * rand), y, BREITE / 2, '#fff', 0.92) + 110;
  const diagH = 700, boden = y + diagH;
  const maxW = Math.max(1, d.ziel.kcal, ...tage.map((t) => t.kcal)) * 1.1;
  const spalte = (BREITE - 2 * rand) / tage.length, bb = spalte * 0.7;
  const hoch = (k) => (k / maxW) * (diagH - 60);
  tage.forEach((t, i) => {
    const mitte = rand + spalte * i + spalte / 2, h = hoch(t.kcal);
    if (h > 0) {
      const farbe = KcalArt.verfehlt(d.kcalArt, t.kcal, d.ziel.kcal) ? UEBER : '#fff';
      const g = m.g;
      g.save(); g.globalAlpha = i === tage.length - 1 ? 1 : 0.59; g.fillStyle = farbe;
      g.beginPath(); g.roundRect(mitte - bb / 2, boden - h, bb, h, [20, 20, 6, 6]); g.fill(); g.restore();
      const txt = `${(t.kcal / 1000).toFixed(1).replace('.', ',')}k`;
      m.text(txt, 800, 30, mitte - m.mess(800, 30, txt) / 2, boden - h - 12);
    }
  });
  const g = m.g;
  g.save(); g.strokeStyle = 'rgba(255,255,255,0.59)'; g.lineWidth = 3; g.beginPath(); g.moveTo(rand, boden); g.lineTo(BREITE - rand, boden); g.stroke(); g.restore();
  if (d.ziel.kcal > 0) {
    const zy = boden - hoch(d.ziel.kcal);
    g.save(); g.strokeStyle = 'rgba(255,255,255,0.78)'; g.lineWidth = 4; g.setLineDash([18, 12]);
    g.beginPath(); g.moveTo(rand, zy); g.lineTo(BREITE - rand, zy); g.stroke(); g.restore();
  }
  const tagName = (ms) => ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'][new Date(ms).getDay()];
  tage.forEach((t, i) => {
    const mitte = rand + spalte * i + spalte / 2;
    const unten = m.mittig(tagName(t.tag), 700, 36, boden + 14, mitte);
    const ok = d.ziel.eiweiss > 0 && t.eiweiss >= d.ziel.eiweiss;
    m.mittig(ok ? '✓' : '·', 800, 40, unten, mitte, ok ? PROTEIN : '#fff');
  });
  m.fuss(STORY - 170);
  return c;
}
