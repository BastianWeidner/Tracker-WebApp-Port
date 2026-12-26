// Erklärung und Motivation zu einer Übung (Port von Erklaerung.kt der Android-App): wie sie geht, wozu sie gut ist,
// warum sie im Plan so dosiert ist und was du damit schon geschafft hast. Gleiche Texte wie in Android.
import { Rechnung, Format, Muskel } from './training-logik.js';
import { ERKLAERUNG_DATEN } from './erklaerung-daten.js';
import * as P from './plan-logik.js';

/** Wozu der Muskel im Alltag gut ist. */
export const WOZU = {
  BRUST: 'Die Brust hilft bei allem, was du von dir wegdrückst: vom Boden hochstemmen, schieben, vor dem Körper tragen.',
  SCHULTERN: 'Kräftige Schultern machen Arbeit über Kopf leichter und stabilisieren das Schultergelenk.',
  BIZEPS: 'Der Bizeps beugt den Arm: tragen, heben und zu dir heranziehen.',
  TRIZEPS: 'Der Trizeps streckt den Arm und macht jedes Drücken stärker, vom Aufstützen bis zum Liegestütz.',
  UNTERARME: 'Starke Unterarme heißen fester Griff: Einkaufstaschen, Klimmzüge, schweres Heben.',
  BAUCH: 'Ein stabiler Rumpf überträgt Kraft zwischen Ober- und Unterkörper und entlastet den Rücken.',
  QUADRIZEPS: 'Der vordere Oberschenkel trägt dich beim Aufstehen, Treppensteigen und Springen.',
  ADDUKTOREN: 'Die Adduktoren halten Hüfte und Knie stabil, besonders bei Richtungswechseln.',
  LAT: 'Der Latissimus zieht die Arme zum Körper, etwa beim Klimmzug oder Schwimmen, und hilft beim aufrechten Sitzen.',
  TRAPEZ: 'Der obere Rücken zieht die Schultern zurück und wirkt einer runden Haltung entgegen.',
  UNTERER_RUECKEN: 'Die Rückenstrecker halten die Wirbelsäule aufrecht, beim Heben genauso wie beim langen Sitzen.',
  GESAESS: 'Der größte Muskel des Körpers streckt die Hüfte, macht dich schneller und entlastet den unteren Rücken.',
  BEINBEUGER: 'Die Beinbeuger schützen das Knie, sind beim Sprinten gefragt und gleichen den vorderen Oberschenkel aus.',
  WADEN: 'Die Waden federn jeden Schritt ab und stabilisieren das Sprunggelenk.',
};

const DOSIS_GRUND = {
  KRAFT: 'Wenige schwere Wiederholungen machen stärker, weil der Körper lernt, viele Muskelfasern auf einmal einzusetzen. Lange Pausen halten jeden Satz schwer.',
  MUSKELAUFBAU: 'Für Muskelaufbau ist die genaue Wiederholungszahl zweitrangig: Zwischen etwa 6 und 15 wächst der Muskel ähnlich gut, solange der Satz nah an der Grenze endet.',
  FIT: 'Mittlere Gewichte mit 8–15 Wiederholungen bauen Kraft und Muskeln auf und schonen die Gelenke.',
  ABNEHMEN: 'Mittlere Gewichte halten deine Muskeln, während du abnimmst. Wenige Sätze lassen Zeit für Ausdauer.',
  AUSDAUER: 'Viele Wiederholungen mit leichtem Gewicht trainieren die Kraftausdauer.',
};

function wozu(u, key) {
  const z = [];
  if (u.art === 'CARDIO') z.push('Ausdauer stärkt Herz und Kreislauf. Die WHO empfiehlt 150–300 Minuten moderate Bewegung pro Woche.');
  else if (u.art === 'ZEIT') z.push('Halteübung: trainiert die Stabilität, die du bei jeder Grundübung brauchst.');
  else if (u.primaer.length) {
    z.push(P.grundBewegung(key) ? 'Grundübung: bewegt mehrere Gelenke und trifft mehrere Muskeln auf einmal. Viel Wirkung pro Satz, darum steht sie am Anfang.'
      : `Ergänzung: trifft gezielt ${u.primaer.map((m) => Muskel[m].titel).join(' und ')}. Sinnvoll, wenn die Grundübungen diesen Muskel nicht ganz abdecken.`);
  }
  if (u.art !== 'CARDIO') u.primaer.slice(0, 2).forEach((m) => { if (WOZU[m]) z.push(WOZU[m]); });
  return z;
}

function imPlan(u, plan) {
  if (!plan) return [];
  const treffer = plan.tage.flatMap((t) => t.uebungen.filter((p) => p.uebungId === u.id).map((p) => [t, p]));
  if (!treffer.length) return [];
  const z = [`Im Plan: ${treffer.map(([t]) => `${P.WOCHENTAGE_LANG[Math.min(6, Math.max(0, t.wochentag - 1))]} (${t.name})`).join(', ')}.`];
  const p = treffer[0][1];
  z.push([P.vorgabe(p), p.pauseSek > 0 ? `Pause ${Format.dauer(p.pauseSek)}` : null, P.anstrengung(p) || null].filter(Boolean).join(', ') + '.');
  if (p.minuten === 0 && p.sekunden === 0) {
    z.push(DOSIS_GRUND[plan.wunsch.ziel]);
    if (p.rir > 0) z.push(`Woran du die Reserve erkennst: Die Wiederholungen werden langsamer, die Technik bleibt aber sauber. Dann noch ${p.rir} und Schluss.`);
  }
  return z;
}

function motivation(u, workouts, koerper) {
  const v = Rechnung.verlauf(u.id, workouts, u.art, koerper);
  if (!v.length) return ['Neu für dich: In den ersten Trainings lernt der Körper vor allem die Bewegung. Darum geht es am Anfang besonders schnell voran.'];
  const z = [v.length === 1 ? 'Einmal trainiert, der Anfang ist gemacht.' : `Schon ${v.length} Trainings mit dieser Übung.`];
  const erste = v[0];
  const max = (f) => v.reduce((a, p) => Math.max(a, f(p)), -Infinity);
  let zuwachs = null;
  if (u.art === 'CARDIO') zuwachs = null;
  else if (u.art === 'ZEIT') { const b = max((p) => p.maxSek); if (b > erste.maxSek) zuwachs = `Von ${erste.maxSek} s auf ${b} s gehalten, seit deinem ersten Training damit.`; }
  else if (u.art === 'KOERPER' && v.every((p) => p.maxGewicht <= 0)) { const b = max((p) => p.maxWdh); if (b > erste.maxWdh) zuwachs = `Von ${erste.maxWdh} auf ${b} Wiederholungen, seit deinem ersten Training damit.`; }
  else {
    const b = max((p) => p.e1rm);
    if (erste.e1rm > 0 && b > erste.e1rm * 1.005) zuwachs = `+${Format.kg(b - erste.e1rm)} geschätztes Maximum (+${Math.round((b / erste.e1rm - 1) * 100)} %) seit deinem ersten Training damit.`;
  }
  if (zuwachs) z.push(`📈 ${zuwachs}`);
  else if (v.length >= 3 && u.art !== 'CARDIO') z.push('Gerade kein Zuwachs? Das ist normal. Guter Schlaf, genug Eiweiß und ab und zu eine leichtere Woche bringen oft den nächsten Schritt.');
  return z;
}

/** { kurz, ablauf, wozu, imPlan, motivation } für eine Übung. */
export function fuer(u, plan, workouts, koerper) {
  const key = u.id.split('-')[0];
  // Eigener Text je Gerät, wo die Ausführung anders ist (z. B. „dips-ringe“), sonst der Text der Bewegung
  const d = ERKLAERUNG_DATEN[u.id] || ERKLAERUNG_DATEN[key];
  return { kurz: d ? d[0] : '', ablauf: d ? d[1] : [], wozu: wozu(u, key), imPlan: imPlan(u, plan), motivation: motivation(u, workouts, koerper) };
}
