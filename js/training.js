// Oberfläche des Trainings (Port von features/krafttraining/ui der Android-App): Tabs Training, Verlauf, Muskeln, Daten
// und darüber ein Stapel von Ansichten (Training bearbeiten, Übung wählen, Übung, Import …).
import { useState, useEffect, useMemo, useRef } from '../vendor/preact-htm.js';
import * as T from './training-logik.js';
import { Format, Rechnung, Belastung, Cardio, Intensitaet, INTENSITAETEN, Muskel, MUSKELN, Messart, MESSARTEN, SatzTyp, SATZTYPEN, FELDER, Import, Anleitung, anzahl, muskelText, unterstuetzbar, Teil, TEILE, Teile, Scheiben } from './training-logik.js';
import { trainingLaden, trainingSpeichern, standLaden, meta, dauerhaftBitten } from './speicher.js';
import { profilGesetzt } from './logik.js';
import { sicherungSpeichern, dateiLesen, inhaltText, uebernehmen } from './sicherung.js';
import { FigurBild } from './figuren.js';
import * as P from './plan-logik.js';
import * as E from './erklaerung.js';
import * as Bild from './trainingsbild.js';
import { schriftenLaden, teilen as bildTeilen, speichern as bildSpeichern } from './teilbild.js';
import { MobilTab, MobilDetail, MobilLauf, MobilForm, MobilEinstellungen, AufwaermenVorschlag, DehnenVorschlag, mobilAktionen } from './mobil.js';
import { html, Page, Abschnitt, Hinweis, Klein, Leer, Knopf, Eingabe, ZahlFeld, Auswahl, Schalter, Zaehler, Chip, Chips, Dialog, useWachBleiben } from './teile.js';

const TAG = 86_400_000;
const neueId = () => (crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2) + Date.now()).replace(/-/g, '').slice(0, 16);

const TABS = [
  { id: 'start', titel: 'Start', symbol: '🏠' },
  { id: 'training', titel: 'Training', symbol: '🏋️' },
  { id: 'verlauf', titel: 'Verlauf', symbol: '📈' },
  { id: 'muskeln', titel: 'Muskeln', symbol: '💪' },
  { id: 'mobil', titel: 'Mobil', symbol: '🧘' },
  { id: 'daten', titel: 'Daten', symbol: '⇅' },
];
/** „Mobil“ nur, wenn in den Einstellungen eingeschaltet. */
const sichtbareTabs = (e) => TABS.filter((t) => t.id !== 'mobil' || e.mobilTab);

function uhr(sek) {
  const s = Math.max(0, Math.floor(sek));
  const z = (n) => String(n).padStart(2, '0');
  return s >= 3600 ? `${Math.floor(s / 3600)}:${z(Math.floor((s % 3600) / 60))}:${z(s % 60)}` : `${Math.floor(s / 60)}:${z(s % 60)}`;
}

function montag(ms = Date.now()) {
  const d = new Date(ms);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d.getTime();
}

/** Kurzer Ton am Ende der Pause (Safari erlaubt Ton nur nach einer Berührung, das ist beim Abhaken gegeben). */
let audio = null;
function piep() {
  try {
    audio ??= new (window.AudioContext || window.webkitAudioContext)();
    const o = audio.createOscillator(), g = audio.createGain();
    o.frequency.value = 880;
    g.gain.setValueAtTime(0.25, audio.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + 0.4);
    o.connect(g).connect(audio.destination);
    o.start();
    o.stop(audio.currentTime + 0.4);
    navigator.vibrate?.([120, 80, 120]);
  } catch { /* ohne Ton */ }
}

// ---------- App ----------

export function TrainingApp({ zurUebersicht, profilOeffnen }) {
  const [stand, setStand] = useState(null);
  const [foodKg, setFoodKg] = useState(0);
  const [ui, setUi] = useState({ tab: 'training', stapel: [], jetzt: Date.now(), entwurf: null, uebungEntwurf: null, pauseBis: 0, import: null, laedt: false, sicherung: null, zeitraum: 7, meldung: null, mobilLauf: null, mobilAbbruch: null, mischen: {}, mobilNein: {} });
  const standRef = useRef(null);
  const uiRef = useRef(ui);
  uiRef.current = ui;
  standRef.current = stand;

  useEffect(() => {
    trainingLaden().then(setStand);
    standLaden().then((f) => setFoodKg(profilGesetzt(f) ? f.koerper.gewichtKg : 0));
    const pop = () => {
      if (uiRef.current.stapel.length) setUi((u) => zurueckUi(u));
      else zurUebersicht();
    };
    window.addEventListener('popstate', pop);
    return () => window.removeEventListener('popstate', pop);
  }, []);

  // Uhr: sekündlich während eines Trainings (Dauer, Pause), sonst halbminütlich (Erholung).
  // Haltetimer (Mobil): viertelsekündlich, damit der Wechsel pünktlich kommt.
  const laeuft = !!stand?.laufend;
  const takt = ui.mobilLauf ? 250 : laeuft ? 1000 : 30_000;
  useEffect(() => {
    const t = setInterval(() => setUi((u) => ({ ...u, jetzt: Date.now() })), takt);
    return () => clearInterval(t);
  }, [takt]);
  const vmRef = useRef(null);
  useEffect(() => { vmRef.current?.mobilTick(); }, [ui.jetzt]);
  useEffect(() => { if (ui.mobilAbbruch) vmRef.current?.mobilAbbruch(ui.mobilAbbruch); }, [ui.mobilAbbruch]);

  // Ton, wenn die Pause abgelaufen ist.
  const pauseRef = useRef(0);
  useEffect(() => {
    if (ui.pauseBis && ui.jetzt >= ui.pauseBis && pauseRef.current !== ui.pauseBis) { pauseRef.current = ui.pauseBis; piep(); }
  }, [ui.jetzt, ui.pauseBis]);

  if (!stand) return html`<div class="laden">Lädt …</div>`;

  const aendern = (f) => {
    const neu = f(standRef.current);
    standRef.current = neu;
    setStand(neu);
    trainingSpeichern(neu);
  };
  const upd = (f) => setUi((u) => ({ ...u, ...f(u) }));
  const s = stand;
  const ansicht = ui.stapel[ui.stapel.length - 1] || null;
  const uebungen = T.uebungMap(s);
  const koerper = T.koerperKg(s, foodKg);
  const editorLaufend = () => { const e = [...uiRef.current.stapel].reverse().find((a) => a.typ === 'editor'); return !e || e.laufend; };
  const aktuell = () => (editorLaufend() ? standRef.current.laufend : uiRef.current.entwurf);

  const vm = {
    s, ui, ansicht, uebungen, koerper, foodKg, aendern, profilOeffnen,
    tab: (tab) => (tab === 'start' ? zurUebersicht() : upd(() => ({ tab, stapel: [] }))),
    oeffnen: (a) => { history.pushState({ n: uiRef.current.stapel.length + 1 }, ''); upd((u) => ({ stapel: [...u.stapel, a] })); },
    zurueck: () => upd((u) => zurueckUi(u)),
    meldung: (text) => upd(() => ({ meldung: text })),
    zeitraum: (t) => upd(() => ({ zeitraum: t })),
    einstellungen: (f) => aendern((x) => ({ ...x, einstellungen: { ...x.einstellungen, ...f(x.einstellungen) } })),

    // Training
    trainingStarten(vorlage) {
      if (!standRef.current.laufend) {
        const w = T.workout({
          id: neueId(), name: vorlage?.name || 'Training', start: Date.now(),
          bloecke: (vorlage?.bloecke || []).map((b) => ({ ...b, notiz: '', saetze: b.saetze.map((x) => ({ ...x, erledigt: false, rpe: null })) })),
        });
        aendern((x) => ({ ...x, laufend: w }));
        dauerhaftBitten();
      }
      history.pushState({ n: 1 }, '');
      upd(() => ({ tab: 'training', stapel: [{ typ: 'editor', laufend: true }] }));
    },
    /** Ausdauer-Einheit als eigenes Training. [uebungId] null = neue eigene Sportart [eigene]; [tageZurueck] 0 = Ende jetzt, sonst 18 Uhr. */
    cardioSpeichern({ uebungId, eigene, minuten, km, stufe, tageZurueck, notiz }) {
      if (!(minuten > 0)) return;
      const name = (eigene || '').trim();
      const x = standRef.current;
      const map = T.uebungMap(x);
      const vorhanden = uebungId ? null : Object.values(map).find((u) => u.art === 'CARDIO' && u.name.toLowerCase() === name.toLowerCase());
      let neu = null;
      if (!uebungId && !vorhanden) {
        if (!name) return;
        neu = T.uebung({ id: 'e:' + neueId().slice(0, 8), name, art: 'CARDIO' });
      }
      const u = neu || vorhanden || map[uebungId];
      if (!u) return;
      let ende = Date.now();
      if (tageZurueck > 0) { const d = new Date(); d.setDate(d.getDate() - tageZurueck); d.setHours(18, 0, 0, 0); ende = d.getTime(); }
      const w = Cardio.eintrag(neueId(), u, ende - Math.round(minuten * 60_000), minuten, km, stufe, (notiz || '').trim());
      aendern((y) => ({ ...y, uebungen: neu ? [...y.uebungen, neu] : y.uebungen, workouts: [...y.workouts, w].sort((a, b) => a.start - b.start) }));
      history.back();
      vm.meldung(`${u.name} gespeichert: ${Format.dauer(Math.round(minuten * 60))}.`);
    },
    workoutBearbeiten(id) {
      const w = standRef.current.workouts.find((x) => x.id === id);
      if (!w) return;
      upd(() => ({ entwurf: w }));
      vm.oeffnen({ typ: 'editor', laufend: false });
    },
    bearbeite(f) {
      // Jede weitere Änderung verwirft „Rückgängig“
      if (uiRef.current.rueckgaengig) upd(() => ({ rueckgaengig: null }));
      if (editorLaufend()) { const w = standRef.current.laufend; if (w) aendern((x) => ({ ...x, laufend: f(w) })); }
      else upd((u) => ({ entwurf: u.entwurf && f(u.entwurf) }));
    },
    block: (i, f) => vm.bearbeite((w) => ({ ...w, bloecke: w.bloecke.map((b, j) => (j === i ? f(b) : b)) })),
    satzAendern: (b, i, satz) => vm.block(b, (bl) => ({ ...bl, saetze: bl.saetze.map((x, j) => (j === i ? satz : x)) })),
    satzAbhaken(b, i) {
      const w = aktuell();
      const satz = w?.bloecke[b]?.saetze[i];
      if (!satz) return;
      vm.satzAendern(b, i, { ...satz, erledigt: !satz.erledigt });
      // Pause aus dem Plan (je Übung), sonst aus den Einstellungen
      const pause = w.bloecke[b].pauseSek > 0 ? w.bloecke[b].pauseSek : standRef.current.einstellungen.pauseSek;
      if (editorLaufend() && !satz.erledigt && pause > 0) upd(() => ({ pauseBis: Date.now() + pause * 1000, jetzt: Date.now() }));
    },
    pauseAendern: (sek) => upd((u) => {
      const bis = sek === 0 ? 0 : Math.max(u.pauseBis, Date.now()) + sek * 1000;
      return { pauseBis: bis <= Date.now() ? 0 : bis, jetzt: Date.now() };
    }),
    satzHinzu: (b) => vm.block(b, (bl) => {
      const l = bl.saetze[bl.saetze.length - 1];
      const neu = l ? { ...l, erledigt: !editorLaufend(), typ: 'NORMAL', rpe: null } : T.satz({ erledigt: !editorLaufend() });
      return { ...bl, saetze: [...bl.saetze, neu] };
    }),
    /** „L/R“: Wiederholungen je Seite getrennt (an) oder wieder gemeinsam (aus, es zählt die bessere Seite). */
    seitenGetrennt: (b, an) => vm.block(b, (bl) => ({ ...bl, saetze: bl.saetze.map((x) => (an ? { ...x, wdhR: x.wdhR ?? x.wdh } : { ...x, wdh: Rechnung.wdhBeste(x), wdhR: null })) })),
    satzLoeschen(b, i) {
      const vorher = aktuell();
      if (!vorher) return;
      vm.block(b, (bl) => ({ ...bl, saetze: bl.saetze.filter((_, j) => j !== i) }));
      upd(() => ({ rueckgaengig: { text: 'Satz entfernt', vorher } }));
    },
    /** Holt die zuletzt entfernte Übung bzw. den Satz zurück. */
    rueckgaengigMachen() {
      const r = uiRef.current.rueckgaengig;
      if (r) vm.bearbeite(() => r.vorher);
    },
    rueckgaengigWeg: () => upd(() => ({ rueckgaengig: null })),
    blockNotiz: (b, text) => vm.block(b, (bl) => ({ ...bl, notiz: text })),
    blockLoeschen(b) {
      const vorher = aktuell();
      if (!vorher) return;
      const name = vm.uebungen[vorher.bloecke[b]?.uebungId]?.name || 'Übung';
      vm.bearbeite((w) => ({ ...w, bloecke: w.bloecke.filter((_, j) => j !== b) }));
      upd(() => ({ rueckgaengig: { text: `${name} entfernt`, vorher } }));
    },
    blockVerschieben: (b, hoch) => vm.bearbeite((w) => {
      const z = hoch ? b - 1 : b + 1;
      if (z < 0 || z >= w.bloecke.length) return w;
      const l = [...w.bloecke];
      l.splice(z, 0, l.splice(b, 1)[0]);
      return { ...w, bloecke: l };
    }),
    uebungHinzu(id) {
      const w = aktuell();
      if (!w) return;
      const lauf = editorLaufend();
      let vorschlag = Rechnung.letzteSaetze(id, standRef.current.workouts, w.start).filter(Rechnung.zaehlt).map((x) => ({ ...x, erledigt: !lauf, rpe: null }));
      if (!vorschlag.length) vorschlag = [T.satz({ erledigt: !lauf })];
      vorschlag = T.seitenVorbelegen(uebungen[id], vorschlag, standRef.current.workouts, w.start);
      vm.bearbeite((x) => ({ ...x, bloecke: [...x.bloecke, { uebungId: id, saetze: vorschlag, notiz: '' }] }));
      if (uiRef.current.stapel[uiRef.current.stapel.length - 1]?.typ === 'uebungWaehlen') history.back();
    },
    trainingName: (name) => vm.bearbeite((w) => ({ ...w, name })),
    trainingNotiz: (notiz) => vm.bearbeite((w) => ({ ...w, notiz })),
    trainingBeenden() {
      const w = standRef.current.laufend;
      if (!w) return;
      const fertig = {
        ...w,
        dauerSek: Math.max(0, Math.round((Date.now() - w.start) / 1000)),
        bloecke: w.bloecke.map((b) => ({ ...b, saetze: b.saetze.filter((x) => x.erledigt) })).filter((b) => b.saetze.length),
      };
      if (!fertig.bloecke.length) { vm.meldung('Noch kein Satz abgehakt. Hake erledigte Sätze mit ✓ ab oder verwirf das Training.'); return; }
      aendern((x) => ({ ...x, laufend: null, workouts: [...x.workouts, fertig].sort((a, b) => a.start - b.start) }));
      const rek = Rechnung.neueRekorde(fertig, standRef.current.workouts, uebungen, koerper);
      const z = Rechnung.zusammenfassung(fertig, uebungen, koerper);
      upd(() => ({
        stapel: [{ typ: 'workout', id: fertig.id }], pauseBis: 0,
        meldung: `Training gespeichert: ${anzahl(z.saetze, 'Satz', 'Sätze')}, ${Format.kg(z.volumen)} Volumen.` + (rek.length ? `\n\nNeue Bestwerte 🏆\n${rek.map((r) => '• ' + r).join('\n')}` : ''),
      }));
    },
    trainingVerwerfen() { aendern((x) => ({ ...x, laufend: null })); upd(() => ({ stapel: [], pauseBis: 0 })); },
    entwurfSpeichern() {
      const e = uiRef.current.entwurf;
      if (!e) return;
      const b = { ...e, bloecke: e.bloecke.filter((x) => x.saetze.length) };
      aendern((x) => ({ ...x, workouts: x.workouts.map((w) => (w.id === e.id ? b : w)).sort((p, q) => p.start - q.start) }));
      upd((u) => ({ entwurf: null, stapel: u.stapel.slice(0, -1) }));
    },
    workoutLoeschen(id) {
      aendern((x) => ({ ...x, workouts: x.workouts.filter((w) => w.id !== id) }));
      upd((u) => ({ stapel: u.stapel.filter((a) => !(a.typ === 'workout' && a.id === id)) }));
    },

    // Übungen
    uebungNeu(name, insTraining) {
      upd(() => ({ uebungEntwurf: T.uebung({ id: 'e:' + neueId().slice(0, 8), name }) }));
      vm.oeffnen({ typ: 'uebungForm', neu: true, insTraining });
    },
    uebungBearbeiten(id) {
      const u = uebungen[id];
      if (!u) return;
      upd(() => ({ uebungEntwurf: u }));
      vm.oeffnen({ typ: 'uebungForm', neu: false, insTraining: false });
    },
    uebungEntwurf: (f) => upd((u) => ({ uebungEntwurf: u.uebungEntwurf && f(u.uebungEntwurf) })),
    uebungSpeichern() {
      const u = uiRef.current.uebungEntwurf;
      if (!u || !u.name.trim()) return;
      const fertig = { ...u, name: u.name.trim() };
      const form = uiRef.current.stapel[uiRef.current.stapel.length - 1];
      aendern((x) => ({ ...x, uebungen: [...x.uebungen.filter((y) => y.id !== fertig.id), fertig] }));
      upd((st) => ({ uebungEntwurf: null, stapel: st.stapel.slice(0, -1) }));
      if (form?.insTraining) {
        // Übung wählen schließen und die neue Übung ins Training.
        upd((st) => ({ stapel: st.stapel[st.stapel.length - 1]?.typ === 'uebungWaehlen' ? st.stapel.slice(0, -1) : st.stapel }));
        setTimeout(() => vm.uebungHinzu(fertig.id));
      }
    },
    uebungZuruecksetzen(id) {
      const genutzt = standRef.current.workouts.some((w) => w.bloecke.some((b) => b.uebungId === id));
      if (id.startsWith('e:') && genutzt) { vm.meldung('Die Übung steckt in Trainings und bleibt darum erhalten.'); return; }
      aendern((x) => ({ ...x, uebungen: x.uebungen.filter((u) => u.id !== id) }));
      upd((u) => ({ uebungEntwurf: null, stapel: u.stapel.slice(0, -1).filter((a) => !(id.startsWith('e:') && a.typ === 'uebung' && a.id === id)) }));
    },

    // Import
    async importDatei(datei) {
      if (!datei) return;
      upd(() => ({ laedt: true }));
      try {
        const roh = await datei.arrayBuffer();
        let text;
        try { text = new TextDecoder('utf-8', { fatal: true }).decode(roh); } catch { text = new TextDecoder('windows-1252').decode(roh); }
        vm.importLesen(text, null);
      } catch (e) {
        upd(() => ({ laedt: false, meldung: 'Die Datei ließ sich nicht lesen: ' + e.message }));
      }
    },
    importLesen(text, vorgabe) {
      const st = standRef.current;
      let lauf, fehler = null;
      try {
        const kopf = Import.kopf(text);
        const z = vorgabe || Import.erkenne(kopf);
        let ergebnis = null, doppelt = 0;
        try { ergebnis = Import.lese(text, st, z); doppelt = Import.uebernehmen(st, ergebnis)[1]; } catch (e) { fehler = e; }
        lauf = { text, kopf, zuordnung: z, ergebnis, doppelt };
      } catch (e) {
        upd(() => ({ laedt: false, meldung: 'Die Datei ließ sich nicht lesen: ' + e.message }));
        return;
      }
      const ohneZiel = uiRef.current.stapel.filter((a) => a.typ !== 'importVorschau' && a.typ !== 'importZuordnung');
      if (!lauf.kopf.length) upd(() => ({ laedt: false, meldung: 'Die Datei ist leer oder keine Tabelle.' }));
      else if (lauf.ergebnis) { history.pushState({}, ''); upd(() => ({ laedt: false, import: lauf, stapel: [...ohneZiel, { typ: 'importVorschau' }] })); }
      else {
        history.pushState({}, '');
        upd(() => ({
          laedt: false, import: lauf, stapel: [...ohneZiel, { typ: 'importZuordnung' }],
          meldung: ((fehler instanceof T.ImportFehler && fehler.message) || 'Die Datei ließ sich nicht auswerten.') + '\n\nOrdne die Spalten bitte selbst zu.',
        }));
      }
    },
    importZuordnung: (z) => upd((u) => ({ import: u.import && { ...u.import, zuordnung: z } })),
    importUebernehmen() {
      const e = uiRef.current.import?.ergebnis;
      if (!e) return;
      const [neu, doppelt] = Import.uebernehmen(standRef.current, e);
      aendern(() => neu);
      const ohne = e.ohneMuskeln.length;
      upd(() => ({
        import: null, stapel: [], tab: 'verlauf',
        meldung: `${e.workouts.length - doppelt} Trainings übernommen` + (doppelt ? `, ${doppelt} schon vorhandene übersprungen.` : '.') +
          (ohne ? `\n\n${ohne} Übungen haben noch keine Muskelgruppen. Du findest sie unter Verlauf und kannst sie dort zuordnen.` : ''),
      }));
      dauerhaftBitten();
    },
    importAbbrechen: () => upd((u) => ({ import: null, stapel: u.stapel.filter((a) => a.typ !== 'importVorschau' && a.typ !== 'importZuordnung') })),

    // Sicherung
    sicherungAnbieten: (x) => upd(() => ({ sicherung: x })),

    // Trainingsplan
    plan: P.planLesen(s.plan),
    planBauen(w) {
      const p = P.bauen(w);
      aendern((x) => ({ ...x, plan: p }));
      history.pushState({}, '');
      upd((u) => ({ stapel: [...u.stapel.filter((a) => a.typ !== 'planFragen' && a.typ !== 'plan'), { typ: 'plan' }] }));
    },
    planMischen() {
      const p = P.planLesen(standRef.current.plan);
      if (p) aendern((x) => ({ ...x, plan: { ...P.bauen({ ...p.wunsch, variante: p.wunsch.variante + 1 }), entlastungAb: p.entlastungAb, entlastungNichtJetzt: p.entlastungNichtJetzt } }));
    },
    entlastungStarten() {
      const p = P.planLesen(standRef.current.plan);
      if (p) aendern((x) => ({ ...x, plan: { ...p, entlastungAb: P.tagBeginn(Date.now()) } }));
    },
    entlastungNichtJetzt() {
      const p = P.planLesen(standRef.current.plan);
      if (p) aendern((x) => ({ ...x, plan: { ...p, entlastungNichtJetzt: Date.now() } }));
    },
    entlastungBeenden() {
      const p = P.planLesen(standRef.current.plan);
      if (p) aendern((x) => ({ ...x, plan: { ...p, entlastungAb: Date.now() - P.Entlastung.TAGE * TAG } }));
    },
    planTauschen(tag, i) {
      const p = P.planLesen(standRef.current.plan);
      if (p) aendern((x) => ({ ...x, plan: P.tauschen(p, tag, i) }));
    },
    planLoeschen() {
      aendern((x) => ({ ...x, plan: null }));
      upd((u) => ({ stapel: u.stapel.filter((a) => a.typ !== 'plan') }));
    },
    trainingAusPlan(tag) {
      if (!standRef.current.laufend) {
        const jetzt = Date.now();
        const roh = T.workout(P.workoutAusPlan(tag, uebungen, standRef.current.workouts, neueId(), jetzt, P.Entlastung.aktiv(P.planLesen(standRef.current.plan), jetzt)));
        const w = { ...roh, bloecke: roh.bloecke.map((b) => ({ ...b, saetze: T.seitenVorbelegen(uebungen[b.uebungId], b.saetze, standRef.current.workouts) })) };
        aendern((x) => ({ ...x, laufend: w }));
        dauerhaftBitten();
      }
      history.pushState({ n: 1 }, '');
      upd(() => ({ tab: 'training', stapel: [{ typ: 'editor', laufend: true }] }));
    },
  };
  Object.assign(vm, mobilAktionen({ standRef, uiRef, aendern, upd, vm }));
  vmRef.current = vm;

  return html`
    <div class="app">
      <div class="bildschirm">${bildschirm(vm, ansicht)}</div>
      ${!ansicht && html`
        <nav class="tabs">
          ${sichtbareTabs(s.einstellungen).map((t) => html`<button class=${'tab' + (ui.tab === t.id ? ' an' : '')} onClick=${() => vm.tab(t.id)}>
            <span class="tab-symbol">${t.symbol}</span><span>${t.titel}</span></button>`)}
        </nav>`}
      ${ui.sicherung && html`<${Dialog} text=${`Sicherung übernehmen (${inhaltText(ui.sicherung)})? Der jetzige Stand wird dabei ersetzt.`}
        jaText="Übernehmen" nein=${() => upd(() => ({ sicherung: null }))}
        ja=${async () => {
          const x = ui.sicherung;
          upd(() => ({ sicherung: null }));
          await uebernehmen(x);
          if (x.training) { standRef.current = x.training; setStand(x.training); }
          if (x.food) setFoodKg(x.food.koerper.gewichtKg);
          upd(() => ({ stapel: [], meldung: 'Sicherung übernommen.' }));
        }} />`}
      ${ui.meldung && html`<${Dialog} ja=${() => upd(() => ({ meldung: null }))}><p class="mehrzeilig">${ui.meldung}</p><//>`}
    </div>`;
}

function zurueckUi(u) {
  const a = u.stapel[u.stapel.length - 1];
  if (!a) return u;
  const stapel = u.stapel.slice(0, -1);
  return {
    ...u, stapel,
    entwurf: a.typ === 'editor' && !a.laufend ? null : u.entwurf,
    uebungEntwurf: a.typ === 'uebungForm' ? null : u.uebungEntwurf,
    import: a.typ === 'importVorschau' && !stapel.some((x) => x.typ === 'importZuordnung') ? null : u.import,
    // Zurück-Geste im Haltetimer: Geschafftes wird gespeichert (siehe mobilAbbruch)
    mobilLauf: a.typ === 'mobilLauf' ? null : u.mobilLauf,
    mobilAbbruch: a.typ === 'mobilLauf' && u.mobilLauf ? u.mobilLauf : u.mobilAbbruch,
  };
}

function bildschirm(vm, a) {
  if (!a) {
    switch (vm.ui.tab) {
      case 'verlauf': return html`<${VerlaufTab} vm=${vm} />`;
      case 'muskeln': return html`<${MuskelnTab} vm=${vm} />`;
      case 'daten': return html`<${DatenTab} vm=${vm} />`;
      case 'mobil': return vm.s.einstellungen.mobilTab ? html`<${MobilTab} vm=${vm} />` : html`<${TrainingTab} vm=${vm} />`;
      default: return html`<${TrainingTab} vm=${vm} />`;
    }
  }
  switch (a.typ) {
    case 'editor': return html`<${EditorScreen} vm=${vm} laufend=${a.laufend} />`;
    case 'uebungWaehlen': return html`<${UebungWaehlen} vm=${vm} />`;
    case 'uebungForm': return html`<${UebungForm} vm=${vm} a=${a} />`;
    case 'uebung': return html`<${UebungDetail} key=${a.id} vm=${vm} id=${a.id} />`;
    case 'workout': return html`<${WorkoutDetail} key=${a.id} vm=${vm} id=${a.id} />`;
    case 'importVorschau': return html`<${ImportVorschau} vm=${vm} />`;
    case 'importZuordnung': return html`<${ImportZuordnung} vm=${vm} />`;
    case 'anleitung': return html`<${AnleitungScreen} vm=${vm} />`;
    case 'planFragen': return html`<${PlanFragen} vm=${vm} />`;
    case 'cardio': return html`<${CardioEintrag} vm=${vm} />`;
    case 'mobilDetail': return html`<${MobilDetail} key=${a.routine.id + a.routine.eintraege.map((e) => e.uebungId).join()} vm=${vm} routine=${a.routine} />`;
    case 'mobilLauf': return html`<${MobilLauf} vm=${vm} />`;
    case 'mobilForm': return html`<${MobilForm} vm=${vm} vorlage=${a.vorlage} />`;
    case 'plan': return vm.plan ? html`<${PlanAnsicht} vm=${vm} />` : html`<${PlanFragen} vm=${vm} />`;
    default: return null;
  }
}

/** Schließt eine Ansicht, deren Daten fehlen (z. B. gelöschtes Training). */
function Weg({ vm }) {
  useEffect(() => { vm.zurueck(); }, []);
  return null;
}

// ---------- Tab Training ----------

function TrainingTab({ vm }) {
  const { s, ui, uebungen, koerper } = vm;
  const [alle, setAlle] = useState(false);
  const neueste = useMemo(() => [...s.workouts].sort((a, b) => b.start - a.start), [s.workouts]);
  const vorlagen = useMemo(() => {
    const ges = new Set();
    // Reine Ausdauer-Einträge kommen über „Cardio eintragen“, nicht als Vorlage
    return neueste.filter((w) => { const k = w.name.trim().toLowerCase(); if (ges.has(k) || Cardio.nurCardio(w, uebungen)) return false; ges.add(k); return true; }).slice(0, 6);
  }, [neueste]);
  const woche = montag(ui.jetzt);
  const diese = s.workouts.filter((w) => w.start >= woche && !Cardio.nurCardio(w, uebungen));
  const saetze = diese.reduce((a, w) => a + Rechnung.zusammenfassung(w, uebungen, koerper).saetze, 0);
  const l = s.laufend;
  const zeigen = alle ? neueste : neueste.slice(0, 30);
  let monat = '';
  return html`
    <${Page} titel="Training">
      ${vm.plan && !l && html`<${PlanKarte} vm=${vm} />`}
      ${l ? html`<div class="karte laeuft">
          <h2>${l.name} läuft seit ${uhr((ui.jetzt - l.start) / 1000)}</h2>
          <${Knopf} onClick=${() => vm.trainingStarten()}>Weiter trainieren<//>
        </div>`
        : html`<${Knopf} onClick=${() => vm.trainingStarten()}>Leeres Training starten<//>`}
      ${(!vm.plan || l) && html`<${PlanKarte} vm=${vm} />`}
      ${!l && html`<${CardioKarte} vm=${vm} />`}
      <${Klein} leise>Diese Woche: ${anzahl(diese.length, 'Training', 'Trainings')}, ${anzahl(saetze, 'Satz', 'Sätze')}<//>
      ${vorlagen.length > 0 && !l && html`
        <h3 class="zwischen">Wiederholen</h3>
        <div class="quer">
          ${vorlagen.map((w) => html`<button class="karte vorlage" key=${w.id} onClick=${() => vm.trainingStarten(w)}>
            <strong>${w.name}</strong>
            <span class="klein">${w.bloecke.map((b) => uebungen[b.uebungId]?.name || '?').join(', ')}</span>
            <span class="klein stark-farbe">▶ starten</span>
          </button>`)}
        </div>`}
      <h3 class="zwischen">Verlauf</h3>
      ${!neueste.length && html`<${Leer}>Noch keine Trainings. Starte eins oder übernimm deine Daten unter „Daten“.<//>`}
      ${zeigen.map((w) => {
        const m = Format.monatJahr(w.start);
        const kopf = m !== monat;
        monat = m;
        return html`${kopf && html`<div class="monat">${m}</div>`}<${WorkoutKarte} key=${w.id} w=${w} vm=${vm} />`;
      })}
      ${!alle && neueste.length > 30 && html`<${Knopf} art="umriss" klasse="flach" onClick=${() => setAlle(true)}>Alle ${neueste.length} Trainings zeigen<//>`}
    <//>`;
}

function WorkoutKarte({ w, vm }) {
  const z = Rechnung.zusammenfassung(w, vm.uebungen, vm.koerper);
  return html`
    <button class="karte workout" onClick=${() => vm.oeffnen({ typ: 'workout', id: w.id })}>
      <span class="reihe-text"><strong class="ellipse">${w.name}</strong><span class="klein">${Format.datum(w.start)}</span></span>
      <span class="klein leise">${Cardio.nurCardio(w, vm.uebungen)
        ? w.bloecke.flatMap((b) => b.saetze.filter(Rechnung.zaehlt).map((x) => Format.satz(x, 'CARDIO'))).join(' · ')
        : [w.dauerSek > 0 && Format.dauer(w.dauerSek), anzahl(z.saetze, 'Satz', 'Sätze'), z.volumen > 0 && Format.kg(z.volumen)].filter(Boolean).join(' · ')}</span>
      ${!Cardio.nurCardio(w, vm.uebungen) && html`<span class="klein zweizeilig">${w.bloecke.map((b) => `${b.saetze.filter(Rechnung.zaehlt).length}× ${vm.uebungen[b.uebungId]?.name || '?'}`).join(', ')}</span>`}
    </button>`;
}

// ---------- Ausdauer ----------

const naechsteStufe = (i) => (i == null ? 'LOCKER' : i === 'LOCKER' ? 'MODERAT' : i === 'MODERAT' ? 'INTENSIV' : null);

/** Sportarten für den Schnell-Eintrag: zuletzt benutzte zuerst, dann Katalog-Reihenfolge, dann eigene. */
function sportarten(s, uebungen) {
  const zuletzt = [...new Set([...s.workouts].sort((a, b) => b.start - a.start).flatMap((w) => w.bloecke.map((b) => b.uebungId)))];
  const katalog = T.KATALOG.filter((u) => u.art === 'CARDIO').map((u) => u.id);
  const rang = (l, id) => { const i = l.indexOf(id); return i < 0 ? Infinity : i; };
  return Object.values(uebungen).filter((u) => u.art === 'CARDIO')
    .sort((a, b) => rang(zuletzt, a.id) - rang(zuletzt, b.id) || rang(katalog, a.id) - rang(katalog, b.id) || a.name.localeCompare(b.name));
}

/** Wochenkarte: WHO-Minuten als Ring, Krafttage, Knopf zum Eintragen. */
function CardioKarte({ vm }) {
  const { s, ui, uebungen } = vm;
  const von = montag(ui.jetzt);
  const w = Cardio.woche(s.workouts, uebungen, von, ui.jetzt + 60_000, s.einstellungen.cardioZielMin);
  return html`
    <section class="karte cardio-karte">
      <div class="cardio-kopf">
        <div class="ring" style=${{ '--anteil': Math.round(w.anteil * 100) }} role="img" aria-label=${`${Math.round(w.anteil * 100)} Prozent des Ausdauer-Ziels`}>
          <span>${w.geschafft ? '✓' : Math.round(w.anteil * 100) + ' %'}</span>
        </div>
        <div>
          <h2>Ausdauer diese Woche</h2>
          <p>${Cardio.text(w)}</p>
          <span class="klein leise">${[
            w.intensivMinuten > 0 && `davon ${w.intensivMinuten} min intensiv (zählt doppelt)`,
            `Kraft an ${anzahl(w.kraftTage, 'Tag', 'Tagen')}${w.kraftTage >= Cardio.KRAFT_TAGE ? ' ✓' : ' (WHO: 2)'}`,
          ].filter(Boolean).join(' · ')}</span>
        </div>
      </div>
      ${w.jeSport.length > 0 && html`<span class="klein leise">${w.jeSport.slice(0, 4).map(([n, m]) => `${n} ${m} min`).join(' · ')}</span>`}
      <${Knopf} art="umriss" klasse="flach" onClick=${() => vm.oeffnen({ typ: 'cardio' })}>🏃 Cardio eintragen<//>
    </section>`;
}

const NEU = '__neu';

/** Schnell-Eintrag einer Ausdauer-Einheit ohne laufendes Training. */
function CardioEintrag({ vm }) {
  const sporte = useMemo(() => sportarten(vm.s, vm.uebungen), [vm.s]);
  const [sport, setSport] = useState(sporte[0]?.id || 'laufen');
  const [eigene, setEigene] = useState('');
  const [minuten, setMinuten] = useState(0);
  const [km, setKm] = useState(0);
  const [stufe, setStufe] = useState(null);
  const [tag, setTag] = useState(0);
  const [notiz, setNotiz] = useState('');
  const neu = sport === NEU;
  const u = neu ? T.uebung({ id: 'e:neu', name: eigene.trim() || 'Eigene Sportart', art: 'CARDIO' }) : vm.uebungen[sport];
  const geschaetzt = u ? Cardio.stufe(T.satz({ sekunden: Math.round(minuten * 60), meter: km * 1000 }), u) : null;
  const i = stufe || geschaetzt;
  const ok = minuten > 0 && (!neu || eigene.trim());
  const zaehlt = { LOCKER: 'Zählt halb fürs Wochenziel.', MODERAT: 'Zählt voll fürs Wochenziel.', INTENSIV: 'Zählt doppelt fürs Wochenziel.' };
  return html`
    <${Page} titel="Cardio eintragen" zurueck=${vm.zurueck}
      unten=${html`<${Knopf} deaktiviert=${!ok} onClick=${() => vm.cardioSpeichern({ uebungId: neu ? null : sport, eigene, minuten, km, stufe, tageZurueck: tag, notiz })}>Speichern<//>`}>
      <h3 class="zwischen">Sportart</h3>
      <${Chips}>
        ${sporte.map((x) => html`<${Chip} key=${x.id} an=${sport === x.id} onClick=${() => setSport(x.id)}>${x.name}<//>`)}
        <${Chip} an=${neu} onClick=${() => setSport(NEU)}>+ andere<//>
      <//>
      ${neu && html`<${Eingabe} label="Name der Sportart" wert=${eigene} onInput=${setEigene} pflicht hilfe="z. B. Wandern, Fußball, Tennis – bleibt danach in der Liste" />`}
      <${ZahlFeld} label="Minuten *" wert=${minuten} onWert=${setMinuten} klasse=${minuten > 0 ? '' : 'pflicht-leer'} />
      <${ZahlFeld} label="Strecke in km (optional)" wert=${km} onWert=${setKm} hilfe=${km > 0 && minuten > 0 ? `Tempo ${Format.zahl(km / (minuten / 60), 1)} km/h` : null} />
      <h3 class="zwischen">Wie anstrengend?</h3>
      <${Chips}>
        <${Chip} an=${stufe == null} onClick=${() => setStufe(null)}>automatisch<//>
        ${INTENSITAETEN.map((k) => html`<${Chip} key=${k} an=${stufe === k} onClick=${() => setStufe(k)}>${Intensitaet[k].symbol} ${Intensitaet[k].titel}<//>`)}
      <//>
      ${i && html`<${Klein} leise>${stufe ? '' : `Geschätzt: ${Intensitaet[i].symbol} ${Intensitaet[i].titel}. `}${Intensitaet[i].hilfe[0].toUpperCase() + Intensitaet[i].hilfe.slice(1)}. ${zaehlt[i]}<//>`}
      <h3 class="zwischen">Wann?</h3>
      <${Chips}>
        ${['Heute', 'Gestern', 'Vorgestern'].map((x, j) => html`<${Chip} key=${x} an=${tag === j} onClick=${() => setTag(j)}>${x}<//>`)}
      <//>
      <${Eingabe} label="Notiz (optional)" wert=${notiz} onInput=${setNotiz} />
    <//>`;
}

// ---------- Training bearbeiten ----------

function EditorScreen({ vm, laufend }) {
  const w = laufend ? vm.s.laufend : vm.ui.entwurf;
  const [verwerfen, setVerwerfen] = useState(false);
  useWachBleiben(laufend);
  // Beim Verlassen des Editors gibt es nichts mehr zurückzuholen
  useEffect(() => () => vm.rueckgaengigWeg(), []);
  if (!w) return html`<${Weg} vm=${vm} />`;
  const rest = Math.max(0, Math.ceil((vm.ui.pauseBis - vm.ui.jetzt) / 1000));
  return html`
    <${Page} titel=${laufend ? 'Training läuft' : 'Training bearbeiten'} zurueck=${() => history.back()}
      unten=${laufend
        ? html`<div class="reihe zwei-eins"><${Knopf} art="umriss" onClick=${() => setVerwerfen(true)}>Verwerfen<//><${Knopf} onClick=${vm.trainingBeenden}>Training beenden<//></div>`
        : html`<${Knopf} onClick=${vm.entwurfSpeichern}>Speichern<//>`}>
      ${laufend
        ? html`<div class="uhrzeile">
            <span class="gross-wert">⏱ ${uhr((vm.ui.jetzt - w.start) / 1000)}</span>
            ${rest > 0 && html`<span class="pause">Pause ${uhr(rest)}</span>
              <button class="knopf text" onClick=${() => vm.pauseAendern(-15)}>−15</button>
              <button class="knopf text" onClick=${() => vm.pauseAendern(30)}>+30</button>
              <button class="knopf text" onClick=${() => vm.pauseAendern(0)}>Weiter</button>`}
          </div>`
        : html`<${Klein}>${Format.datum(w.start)}, ${Format.uhrzeit(w.start)}<//>`}
      ${laufend && html`<${AufwaermenVorschlag} w=${w} vm=${vm} />`}
      <${Eingabe} label="Name" wert=${w.name} onInput=${vm.trainingName} />
      ${w.bloecke.map((b, i) => html`<${BlockKarte} key=${i + b.uebungId} i=${i} b=${b} w=${w} laufend=${laufend} vm=${vm} />`)}
      <${Knopf} art="umriss" onClick=${() => vm.oeffnen({ typ: 'uebungWaehlen' })}>+ Übung<//>
      <${Eingabe} label="Notiz zum Training" wert=${w.notiz} onInput=${vm.trainingNotiz} mehrzeilig />
      ${vm.ui.rueckgaengig && html`<${RueckgaengigLeiste} r=${vm.ui.rueckgaengig} vm=${vm} />`}
      ${verwerfen && html`<${Dialog} text="Training verwerfen? Alle Sätze dieses Trainings gehen verloren." jaText="Verwerfen"
        ja=${() => { setVerwerfen(false); vm.trainingVerwerfen(); }} nein=${() => setVerwerfen(false)} />`}
    <//>`;
}

function BlockKarte({ i, b, w, laufend, vm }) {
  const u = vm.uebungen[b.uebungId] || T.uebung({ id: b.uebungId, name: 'Unbekannte Übung' });
  const letzte = useMemo(() => Rechnung.letzteSaetze(b.uebungId, vm.s.workouts, w.start).filter(Rechnung.zaehlt), [vm.s.workouts, b.uebungId, w.start]);
  // Unterstützung (Gegengewicht an Dips-/Klimmzugmaschine, Band): Eingabe positiv, gespeichert als negatives Zusatzgewicht.
  // So braucht niemand ein Minus auf der Zahlentastatur.
  const [hilfe, setHilfe] = useState(() => b.saetze.some((x) => x.gewicht < 0) || (b.saetze.every((x) => !x.gewicht) && letzte.some((x) => x.gewicht < 0)));
  const hilfeWechsel = (an) => {
    setHilfe(an);
    vm.block(i, (bl) => ({ ...bl, saetze: bl.saetze.map((x) => (x.gewicht ? { ...x, gewicht: an ? -Math.abs(x.gewicht) : Math.abs(x.gewicht) } : x)) }));
  };
  const [scheiben, setScheiben] = useState(false);
  // Einseitig: Wiederholungen links und rechts getrennt
  const lr = b.saetze.some((x) => x.wdhR != null);
  const lrChip = (u.art === 'GEWICHT' || u.art === 'KOERPER') && html`<${Chip} an=${lr} onClick=${() => vm.seitenGetrennt(i, !lr)}>L/R<//>`;
  let nr = 0;
  return html`
    <div class="karte block">
      <div class="block-kopf">
        <button class="block-bild" onClick=${() => vm.oeffnen({ typ: 'uebung', id: u.id })} aria-label=${'Übung ' + u.name + ' ansehen'}><${FigurBild} uebung=${u} klein /></button>
        <button class="block-name" onClick=${() => vm.oeffnen({ typ: 'uebung', id: u.id })}>
          <strong>${u.name}</strong><span class=${'klein ' + (u.primaer.length ? 'leise' : 'pflicht-text')}>${muskelText(u)}</span>
        </button>
        <button class="knopf text eng" disabled=${i === 0} onClick=${() => vm.blockVerschieben(i, true)} aria-label="nach oben">↑</button>
        <button class="knopf text eng" disabled=${i === w.bloecke.length - 1} onClick=${() => vm.blockVerschieben(i, false)} aria-label="nach unten">↓</button>
        <button class="knopf text eng" onClick=${() => vm.blockLoeschen(i)} aria-label="Übung entfernen">✕</button>
      </div>
      ${(unterstuetzbar(u) || hilfe) && html`<${Schalter} label="mit Unterstützung" an=${hilfe} onWechsel=${hilfeWechsel}
        hilfe=${hilfe ? 'kg = Gegengewicht oder Band, wird vom Körpergewicht abgezogen' : null} />`}
      ${letzte.length > 0 && html`<${Klein} leise>Letztes Mal: ${letzte.map((x) => Format.satz(x, u.art)).join(' · ')}<//>`}
      ${b.saetze.map((x, j) => {
        if (x.typ !== 'AUFWAERMEN') nr++;
        return html`<${SatzZeile} key=${j} nr=${nr} s=${x} art=${u.art} hilfe=${hilfe} laufend=${laufend} koerper=${vm.koerper}
          onChange=${(neu) => vm.satzAendern(i, j, neu)} onHaken=${() => vm.satzAbhaken(i, j)} onLoeschen=${() => vm.satzLoeschen(i, j)} />`;
      })}
      <div class="reihe-zwischen">
        <button class="knopf text" onClick=${() => vm.satzHinzu(i)}>+ Satz</button>
        <span class="block-rechts">
          ${lrChip}
          ${Scheiben.langhantel(u) && html`<button class="knopf text" onClick=${() => setScheiben(!scheiben)}>${scheiben ? 'Scheiben ausblenden' : '🏋 Scheiben'}</button>`}
        </span>
      </div>
      ${scheiben && html`<${ScheibenAnzeige} b=${b} vm=${vm} />`}
    </div>`;
}

/** Scheiben je Seite für jedes eingetragene Gewicht, dazu die Wahl der Stange. */
function ScheibenAnzeige({ b, vm }) {
  const stange = vm.s.einstellungen.stangeKg || 20;
  const gewichte = [...new Set(b.saetze.map((x) => x.gewicht).filter((g) => g > 0))];
  return html`<div class="scheiben">
    <${Chips}><span class="klein">Stange</span>${Scheiben.STANGEN.map((kg) => html`<${Chip} key=${kg} an=${stange === kg} onClick=${() => vm.einstellungen((e) => ({ ...e, stangeKg: kg }))}>${kg} kg<//>`)}<//>
    ${!gewichte.length && html`<${Klein}>Trag ein Gewicht ein, dann steht hier, was auf jede Seite kommt.<//>`}
    ${gewichte.map((kg) => { const e = Scheiben.rechnen(kg, stange); return html`<div key=${kg}>${Format.zahl(kg, 2)} kg: ${e ? Scheiben.text(e) : 'nur die Stange'}</div>`; })}
  </div>`;
}

/** Kurze Leiste nach dem Entfernen; verschwindet nach 6 Sekunden oder mit der nächsten Änderung. */
function RueckgaengigLeiste({ r, vm }) {
  useEffect(() => { const t = setTimeout(() => vm.rueckgaengigWeg(), 6000); return () => clearTimeout(t); }, [r]);
  return html`<div class="rueckgaengig" role="status"><span>${r.text}</span><button class="knopf text" onClick=${vm.rueckgaengigMachen}>Rückgängig</button></div>`;
}

function SatzZeile({ nr, s, art, hilfe, laufend, koerper, onChange, onHaken, onLoeschen }) {
  const naechster = SATZTYPEN[(SATZTYPEN.indexOf(s.typ) + 1) % SATZTYPEN.length];
  // Einseitig: schmale Felder L und R statt Wdh.
  const wdhFelder = s.wdhR != null
    ? [['L', s.wdh, (v) => ({ wdh: Math.round(v) }), true], ['R', s.wdhR, (v) => ({ wdhR: Math.round(v) }), true]]
    : [['Wdh.', s.wdh, (v) => ({ wdh: Math.round(v) }), true]];
  const felder = {
    GEWICHT: [['kg', s.gewicht, (v) => ({ gewicht: v })], ...wdhFelder],
    KOERPER: [hilfe ? ['− kg Hilfe', -s.gewicht, (v) => ({ gewicht: -Math.abs(v) })] : ['+ kg', s.gewicht, (v) => ({ gewicht: Math.abs(v) })], ...wdhFelder],
    ZEIT: [['kg', s.gewicht, (v) => ({ gewicht: v })], ['Sek.', s.sekunden, (v) => ({ sekunden: Math.round(v) }), true]],
    CARDIO: [['km', s.meter / 1000, (v) => ({ meter: v * 1000 })], ['Min.', s.sekunden / 60, (v) => ({ sekunden: Math.round(v * 60) })]],
  }[art];
  return html`
    <div class=${'satz' + (laufend && s.erledigt ? ' erledigt' : '')}>
      <button class="satz-typ" onClick=${() => onChange({ ...s, typ: naechster })} title=${SatzTyp[s.typ].titel} aria-label=${`Satzart ${SatzTyp[s.typ].titel}, antippen zum Wechseln`}>
        ${s.typ === 'NORMAL' ? nr : SatzTyp[s.typ].kurz}
      </button>
      ${felder.map(([label, wert, f, ganz, negativ]) => html`<${ZahlKlein} key=${label} label=${label} wert=${wert} ganz=${ganz} negativ=${negativ} eng=${label === 'L' || label === 'R'} onWert=${(v) => onChange({ ...s, ...f(v) })} />`)}
      ${art === 'CARDIO' && html`<button class="satz-typ intensitaet" onClick=${() => onChange({ ...s, intensitaet: naechsteStufe(s.intensitaet) })}
        title=${s.intensitaet ? Intensitaet[s.intensitaet].titel : 'automatisch'} aria-label=${`Intensität ${s.intensitaet ? Intensitaet[s.intensitaet].titel : 'automatisch'}, antippen zum Wechseln`}>
        ${s.intensitaet ? Intensitaet[s.intensitaet].symbol : 'auto'}
      </button>`}
      ${laufend && html`<button class=${'haken' + (s.erledigt ? ' an' : '')} onClick=${onHaken} aria-label=${s.erledigt ? 'Satz offen' : 'Satz erledigt'}>✓</button>`}
      <button class="knopf text eng" onClick=${onLoeschen} aria-label="Satz löschen">✕</button>
    </div>
    ${art === 'KOERPER' && laufend && s.gewicht !== 0 && html`<span class="klein leise satz-last">Last ${Format.kg(Rechnung.last(s, art, koerper))}</span>`}`;
}

/** Kompaktes Zahlenfeld für Satzzeilen; leer zählt als 0, der Text bleibt beim Tippen stehen. */
function ZahlKlein({ label, wert, onWert, ganz, negativ, eng }) {
  const zeigen = (d) => (d ? Format.zahl(d, ganz ? 0 : 2).replace(/\./g, '') : '');
  const [text, setText] = useState(zeigen(wert));
  const zuletzt = useRef(wert);
  useEffect(() => { if (Math.abs(wert - zuletzt.current) > 1e-9) { setText(zeigen(wert)); zuletzt.current = wert; } }, [wert]);
  return html`
    <label class=${'zahl-klein' + (eng ? ' eng' : '')}>
      <span>${label}</span>
      <input type="text" inputmode=${ganz ? 'numeric' : 'decimal'} value=${text} placeholder="0" onInput=${(e) => {
        let t = e.target.value.replace(ganz ? /[^\d-]/g : /[^\d,.-]/g, '');
        if (!negativ) t = t.replace(/-/g, '');
        setText(t);
        const v = t.trim() === '' || t === '-' ? 0 : Format.parse(t);
        if (v != null) { zuletzt.current = v; onWert(v); }
      }} />
    </label>`;
}

// ---------- Übung wählen / anlegen ----------

function UebungWaehlen({ vm }) {
  const [suche, setSuche] = useState('');
  const [filter, setFilter] = useState(null);
  const nutzung = useMemo(() => Rechnung.nutzung(vm.s.workouts), [vm.s.workouts]);
  const alle = useMemo(() => Object.values(vm.uebungen).sort((a, b) => a.name.localeCompare(b.name, 'de')), [vm.uebungen]);
  const q = T.norm(suche);
  const woerter = q.split(' ').filter(Boolean);
  const treffer = alle.filter((u) => (!filter || u.primaer.includes(filter) || u.sekundaer.includes(filter))
    && (!woerter.length || woerter.every((x) => T.norm(u.name + ' ' + u.importName).includes(x))));
  const zuletzt = !q && !filter ? treffer.filter((u) => nutzung[u.id]).sort((a, b) => nutzung[b.id][1] - nutzung[a.id][1]).slice(0, 8) : [];
  const zeile = (u) => html`<button class="zeile-uebung mit-bild" key=${u.id} onClick=${() => vm.uebungHinzu(u.id)}>
    <${FigurBild} uebung=${u} klein />
    <span class="zeile-text">
      <span class="reihe-text"><span>${u.name}</span>${nutzung[u.id] && html`<span class="klein leise">${nutzung[u.id][0]}×</span>`}</span>
      <span class=${'klein ' + (u.primaer.length ? 'leise' : 'pflicht-text')}>${muskelText(u)}</span>
    </span>
  </button>`;
  return html`
    <${Page} titel="Übung wählen" zurueck=${() => history.back()}
      unten=${html`<${Knopf} art="umriss" onClick=${() => vm.uebungNeu(suche.trim(), true)}>${suche.trim() ? `Eigene Übung „${suche.trim()}“ anlegen` : 'Eigene Übung anlegen'}<//>`}>
      <${Eingabe} label="Suchen" wert=${suche} onInput=${setSuche} platzhalter="z. B. Bankdrücken, Latzug, Squat" />
      <div class="chips scroll">
        ${MUSKELN.map((m) => html`<${Chip} an=${filter === m} onClick=${() => setFilter(filter === m ? null : m)}>${Muskel[m].titel}<//>`)}
      </div>
      <div class="liste">
        ${zuletzt.length > 0 && html`<div class="monat">Zuletzt</div>${zuletzt.map(zeile)}<div class="monat">Alle</div>`}
        ${treffer.map(zeile)}
        ${!treffer.length && html`<${Leer}>Nichts gefunden. Lege die Übung unten selbst an.<//>`}
      </div>
    <//>`;
}

function UebungForm({ vm, a }) {
  const u = vm.ui.uebungEntwurf;
  const [loeschen, setLoeschen] = useState(false);
  if (!u) return html`<${Weg} vm=${vm} />`;
  const eingebaut = u.id in T.katalogNachId;
  const angepasst = eingebaut && vm.s.uebungen.some((x) => x.id === u.id);
  const E = (f) => vm.uebungEntwurf((x) => ({ ...x, ...f(x) }));
  return html`
    <${Page} titel=${a.neu ? 'Neue Übung' : 'Übung bearbeiten'} zurueck=${() => history.back()}
      unten=${html`<${Knopf} deaktiviert=${!u.name.trim()} onClick=${vm.uebungSpeichern}>Speichern<//>`}>
      <${Eingabe} label="Name" wert=${u.name} onInput=${(n) => E(() => ({ name: n }))} pflicht autofocus=${a.neu && !u.name} />
      <${Auswahl} label="Gezählt wird" optionen=${MESSARTEN} wert=${u.art} text=${(m) => Messart[m]} onWahl=${(m) => E(() => ({ art: m }))} />
      <h3 class="zwischen">Hauptmuskeln</h3>
      <div class="chips">
        ${MUSKELN.map((m) => html`<${Chip} an=${u.primaer.includes(m)} onClick=${() => E((x) => ({
          primaer: x.primaer.includes(m) ? x.primaer.filter((y) => y !== m) : [...x.primaer, m], sekundaer: x.sekundaer.filter((y) => y !== m),
        }))}>${Muskel[m].titel}<//>`)}
      </div>
      <h3 class="zwischen">Arbeiten mit (zählen halb)</h3>
      <div class="chips">
        ${MUSKELN.filter((m) => !u.primaer.includes(m)).map((m) => html`<${Chip} an=${u.sekundaer.includes(m)} onClick=${() => E((x) => ({
          sekundaer: x.sekundaer.includes(m) ? x.sekundaer.filter((y) => y !== m) : [...x.sekundaer, m],
        }))}>${Muskel[m].titel}<//>`)}
      </div>
      ${u.importName && html`<${Klein} leise>Name in der Importdatei: ${u.importName}<//>`}
      ${eingebaut && html`<${Klein} leise>Eingebaute Übung. Deine Änderungen gelten nur hier auf dem Gerät.<//>`}
      ${angepasst && html`<${Knopf} art="umriss" onClick=${() => vm.uebungZuruecksetzen(u.id)}>Auf eingebaute Angaben zurücksetzen<//>`}
      ${!eingebaut && !a.neu && html`<${Knopf} art="umriss" klasse="gefahr" onClick=${() => setLoeschen(true)}>Übung löschen<//>`}
      ${loeschen && html`<${Dialog} text=${`Übung „${u.name}“ löschen?`} jaText="Löschen" ja=${() => { setLoeschen(false); vm.uebungZuruecksetzen(u.id); }} nein=${() => setLoeschen(false)} />`}
    <//>`;
}

// ---------- Training ansehen ----------

function WorkoutDetail({ vm, id }) {
  const w = vm.s.workouts.find((x) => x.id === id);
  const [loeschen, setLoeschen] = useState(false);
  const [teilen, setTeilen] = useState(false);
  if (!w) return html`<${Weg} vm=${vm} />`;
  const z = Rechnung.zusammenfassung(w, vm.uebungen, vm.koerper);
  const kcal = T.Verbrauch.kcal(w, vm.uebungen, vm.koerper);
  return html`
    <${Page} titel=${w.name} zurueck=${() => history.back()}
      unten=${html`<div class="reihe">
        <${Knopf} art="umriss" onClick=${() => vm.workoutBearbeiten(w.id)}>Bearbeiten<//>
        <${Knopf} onClick=${() => vm.trainingStarten(w)}>${vm.s.laufend ? 'Zum Training' : 'Wiederholen'}<//>
      </div>
      <button class="knopf text" onClick=${() => setLoeschen(true)}>Training löschen</button>`}>
      <p>${Format.datum(w.start)}, ${Format.uhrzeit(w.start)}</p>
      <${Klein}>${[w.dauerSek > 0 && `Dauer ${Format.dauer(w.dauerSek)}`, anzahl(z.saetze, 'Satz', 'Sätze'), `${z.wdh} Wdh.`, z.volumen > 0 && `Volumen ${Format.kg(z.volumen)}`, kcal > 0 && `≈ ${kcal} kcal`].filter(Boolean).join(' · ')}<//>
      ${w.quelle && html`<${Klein} leise>${w.quelle}<//>`}
      <${DehnenVorschlag} w=${w} vm=${vm} />
      ${w.bloecke.map((b, i) => {
        const u = vm.uebungen[b.uebungId] || T.uebung({ id: b.uebungId, name: 'Unbekannte Übung' });
        let nr = 0;
        return html`<${Abschnitt} key=${i} titel=${u.name}>
          ${b.saetze.map((x) => {
            if (x.typ !== 'AUFWAERMEN') nr++;
            const e = (u.art === 'GEWICHT' || u.art === 'KOERPER') && x.typ !== 'AUFWAERMEN' ? Rechnung.e1rm(Rechnung.last(x, u.art, vm.koerper), Rechnung.wdhBeste(x)) : 0;
            return html`<div class="satz-text"><strong>${x.typ === 'NORMAL' ? nr : SatzTyp[x.typ].kurz}</strong><span>${Format.satz(x, u.art)}</span>${e > 0 && html`<span class="klein leise">1RM ≈ ${Format.zahl(e, 0)}</span>`}</div>`;
          })}
          ${b.notiz && html`<${Klein}>${b.notiz}<//>`}
          <button class="knopf text" onClick=${() => vm.oeffnen({ typ: 'uebung', id: u.id })}>Verlauf dieser Übung ›</button>
        <//>`;
      })}
      ${w.notiz && html`<${Abschnitt} titel="Notiz"><p>${w.notiz}</p><//>`}
      ${z.saetze > 0 && html`<${Knopf} art="umriss" onClick=${() => setTeilen(true)}>📤 Als Bild teilen<//>`}
      ${teilen && html`<${TrainingTeilenDialog} vm=${vm} w=${w} zu=${() => setTeilen(false)} />`}
      ${loeschen && html`<${Dialog} text=${`Training „${w.name}“ vom ${Format.datum(w.start)} löschen?`} jaText="Löschen"
        ja=${() => { setLoeschen(false); vm.workoutLoeschen(w.id); }} nein=${() => setLoeschen(false)} />`}
    <//>`;
}

/** Training als Bild (Wunsch Bastian 2026-12-07): Muskelkörper hell = mitgearbeitet, kräftig = einmal Hauptmuskel, dunkel = doppelt. */
function TrainingTeilenDialog({ vm, w, zu }) {
  const [layout, setLayout] = useState('HELL');
  const [bereit, setBereit] = useState(false);
  useEffect(() => { schriftenLaden().then(() => setBereit(true)); }, []);
  const d = useMemo(() => Bild.daten(w, vm.s.workouts, vm.uebungen, vm.koerper), [w, vm.s.workouts, vm.uebungen, vm.koerper]);
  const leinwand = useMemo(() => (bereit ? Bild.zeichnen(layout, d, FIGUR) : null), [bereit, layout, d]);
  const vorschau = useMemo(() => leinwand?.toDataURL('image/png'), [leinwand]);
  const info = Bild.LAYOUTS.find((l) => l.key === layout);
  const name = Bild.dateiname(w, layout);
  return html`<${Dialog} jaText="Teilen" ja=${async () => { if (leinwand) await bildTeilen(leinwand, name); zu(); }} nein=${zu}>
    <h2>Training als Bild teilen</h2>
    <${Chips}>${Bild.LAYOUTS.map((l) => html`<${Chip} key=${l.key} an=${l.key === layout} onClick=${() => setLayout(l.key)}>${l.titel}<//>`)}<//>
    <div class=${'teilbild-vorschau' + (info.durchsichtig ? '' : ' voll')}>${vorschau ? html`<img src=${vorschau} alt="Vorschau" />` : html`<p>…</p>`}</div>
    <${Klein} leise>Muskeln: hell = mitgearbeitet, kräftig = einmal Hauptmuskel, dunkel = doppelt trainiert (zwei Übungen oder mehr). ${info.durchsichtig ? 'Durchsichtiges PNG, z. B. als Sticker in der Story.' : '„Speichern“ lädt das PNG herunter.'}<//>
    <${Knopf} art="umriss" deaktiviert=${!leinwand} onClick=${async () => { await bildSpeichern(leinwand, name); zu(); }}>⬇ Speichern<//>
  <//>`;
}

// ---------- Verlauf ----------

function VerlaufTab({ vm }) {
  const { s, ui, uebungen, koerper } = vm;
  const [suche, setSuche] = useState('');
  const nutzung = useMemo(() => Rechnung.nutzung(s.workouts), [s.workouts]);
  const genutzt = useMemo(() => {
    const l = [...Object.keys(nutzung).map((id) => uebungen[id]).filter(Boolean), ...s.uebungen.filter((u) => u.id.startsWith('e:'))];
    const ges = new Set();
    return l.filter((u) => (ges.has(u.id) ? false : ges.add(u.id))).sort((a, b) => (nutzung[b.id]?.[1] || 0) - (nutzung[a.id]?.[1] || 0));
  }, [nutzung, uebungen]);
  const bestes = useMemo(() => Object.fromEntries(genutzt.map((u) => {
    const v = Rechnung.verlauf(u.id, s.workouts, u.art, koerper);
    return [u.id, v.length ? Math.max(...v.map((p) => p.e1rm)) : 0];
  })), [s.workouts, genutzt, koerper]);
  const wochen = useMemo(() => {
    const m = montag(ui.jetzt);
    return Array.from({ length: 12 }, (_, k) => {
      const i = 11 - k;
      const von = new Date(m); von.setDate(von.getDate() - 7 * i);
      const bis = new Date(von); bis.setDate(bis.getDate() + 7);
      return [`${von.getDate()}.${von.getMonth() + 1}.`, s.workouts.filter((w) => w.start >= von.getTime() && w.start < bis.getTime()).length];
    });
  }, [s.workouts, Math.floor(ui.jetzt / TAG)]);
  const monat = s.workouts.filter((w) => w.start >= ui.jetzt - 30 * TAG);
  const zs = monat.map((w) => Rechnung.zusammenfassung(w, uebungen, koerper));
  const q = T.norm(suche);
  const liste = genutzt.filter((u) => !q || q.split(' ').every((x) => T.norm(u.name).includes(x)));
  const erstes = s.workouts.length ? Math.min(...s.workouts.map((w) => w.start)) : null;
  return html`
    <${Page} titel="Verlauf">
      <${Abschnitt} titel="Letzte 30 Tage">
        <p>${anzahl(monat.length, 'Training', 'Trainings')} · ${anzahl(zs.reduce((a, z) => a + z.saetze, 0), 'Satz', 'Sätze')} · ${Format.kg(zs.reduce((a, z) => a + z.volumen, 0))} Volumen</p>
        <${Klein}>Trainings je Woche<//>
        <${Saeulen} werte=${wochen.map(([n, w], i) => [i % 3 === 2 || i === 11 ? n : '', w])} />
        <${Klein} leise>Insgesamt ${anzahl(s.workouts.length, 'Training', 'Trainings')}${erstes ? ` seit ${Format.monatJahr(erstes)}` : ''}<//>
      <//>
      <${Eingabe} label="Übung suchen" wert=${suche} onInput=${setSuche} />
      <div class="liste">
        ${!liste.length && html`<${Leer}>${s.workouts.length ? 'Keine Übung gefunden.' : 'Noch keine Trainings.'}<//>`}
        ${liste.map((u) => {
          const n = nutzung[u.id];
          return html`<button class="zeile-uebung mit-bild" key=${u.id} onClick=${() => vm.oeffnen({ typ: 'uebung', id: u.id })}>
            <${FigurBild} uebung=${u} klein />
            <span class="zeile-text">
              <span>${u.name}</span>
              <span class="klein leise">${[n && anzahl(n[0], 'Training', 'Trainings'), n && `zuletzt ${Format.datumKurz(n[1])}`, bestes[u.id] > 0 && `1RM ≈ ${Format.kg(bestes[u.id])}`].filter(Boolean).join(' · ') || 'noch nicht trainiert'}</span>
              ${!u.primaer.length && html`<span class="klein pflicht-text">Muskelgruppen fehlen, antippen zum Zuordnen</span>`}
            </span>
          </button>`;
        })}
      </div>
    <//>`;
}

const METRIKEN = {
  E1RM: { titel: '1RM geschätzt', wert: (p) => p.e1rm },
  GEWICHT: { titel: 'Schwerstes Gewicht', wert: (p) => p.maxGewicht },
  VOLUMEN: { titel: 'Volumen', wert: (p) => p.volumen },
  WDH: { titel: 'Meiste Wdh.', wert: (p) => p.maxWdh },
  ZEIT: { titel: 'Längste Zeit', wert: (p) => p.maxSek },
  STRECKE: { titel: 'Strecke', wert: (p) => p.meter },
};
const metriken = (art) => ({ GEWICHT: ['E1RM', 'GEWICHT', 'VOLUMEN', 'WDH'], KOERPER: ['WDH', 'E1RM', 'GEWICHT', 'VOLUMEN'], ZEIT: ['ZEIT', 'GEWICHT'], CARDIO: ['STRECKE', 'ZEIT'] }[art]);
const metrikText = (m, w) => (m === 'WDH' ? `${Format.zahl(w, 0)} Wdh.` : m === 'ZEIT' ? Format.dauer(Math.round(w)) : m === 'STRECKE' ? Format.strecke(w) : Format.kg(w));

/** Erklärung und Motivation in der Übungsansicht (aufklappbar): Ablauf, wozu, warum im Plan so dosiert, Fortschritt. */
function UebungErklaerung({ u, vm }) {
  const i = useMemo(() => E.fuer(u, vm.plan, vm.s.workouts, vm.koerper), [u, vm.plan, vm.s.workouts, vm.koerper]);
  const teil = (titel, zeilen, nummern) => zeilen.length > 0 && html`<p class="klein stark-farbe">${titel}</p>
    ${zeilen.map((z, k) => html`<p class="klein" key=${titel + k}>${nummern ? `${k + 1}. ` : ''}${z}</p>`)}`;
  return html`<details class="karte tplan-warum">
    <summary><strong>💡 So geht's und wozu</strong>
      ${i.kurz && html`<br /><span class="klein">${i.kurz}</span>`}
      ${i.motivation.map((m, k) => html`<br key=${'b' + k} /><span class="klein stark-farbe" key=${'m' + k}>${m}</span>`)}</summary>
    ${teil("So geht's", i.ablauf, true)}
    ${teil('Wozu', i.wozu)}
    ${teil('In deinem Plan', i.imPlan)}
  </details>`;
}

function UebungDetail({ vm, id }) {
  const u = vm.uebungen[id] || T.uebung({ id, name: 'Unbekannte Übung' });
  const verlauf = useMemo(() => Rechnung.verlauf(id, vm.s.workouts, u.art, vm.koerper), [vm.s.workouts, id, vm.koerper, u.art]);
  const ms = metriken(u.art);
  const [metrik, setMetrik] = useState(ms[0]);
  const [tage, setTage] = useState(0);
  const punkte = verlauf.filter((p) => !tage || p.start >= vm.ui.jetzt - tage * TAG).map((p) => [p.start, METRIKEN[metrik].wert(p)]).filter((x) => x[1] > 0);
  const r = Rechnung.rekorde(verlauf);
  const zeile = (n, rek, m) => rek && html`<div class="reihe-text"><span>${n}</span><span>${metrikText(m, rek.wert)} <span class="klein leise">(${Format.datumKurz(rek.start)})</span></span></div>`;
  const std = T.STANDARDS[id];
  const best = r.e1rm?.wert || 0;
  return html`
    <${Page} titel=${u.name} zurueck=${() => history.back()} aktionen=${html`<button class="knopf text" onClick=${() => vm.uebungBearbeiten(id)}>Bearbeiten</button>`}>
      <div class="uebung-bild">
        <${FigurBild} uebung=${u} animiert />
        <div class="figur-legende klein"><span><i class="punkt p"></i>Hauptmuskel</span><span><i class="punkt s"></i>arbeitet mit</span></div>
      </div>
      <${MuskelAngaben} u=${u} />
      <${UebungErklaerung} u=${u} vm=${vm} />
      ${!verlauf.length ? html`<${Leer}>Noch nicht trainiert.<//>` : html`
        <div class="chips scroll">${ms.map((m) => html`<${Chip} an=${metrik === m} onClick=${() => setMetrik(m)}>${METRIKEN[m].titel}<//>`)}</div>
        <div class="chips">${[[90, '3 Monate'], [365, '1 Jahr'], [0, 'Alles']].map(([t, n]) => html`<${Chip} an=${tage === t} onClick=${() => setTage(t)}>${n}<//>`)}</div>
        ${punkte.length ? html`<${Diagramm} key=${metrik + tage} punkte=${punkte} text=${(w) => metrikText(metrik, w)} />` : html`<${Leer}>Keine Werte in diesem Zeitraum.<//>`}
        ${(() => {
          const sei = Rechnung.seiten(id, vm.s.workouts);
          if (!sei) return null;
          const schwach = sei.links < sei.rechts ? 'links' : 'rechts';
          const d = Math.abs(sei.links - sei.rechts);
          return html`<${Abschnitt} titel="Links / rechts">
            <p>Letztes Mal (${Format.datumKurz(sei.start)}): links ${sei.links}, rechts ${sei.rechts} Wdh.</p>
            <${Klein}>${sei.links === sei.rechts ? 'Beide Seiten gleich stark 👍'
              : sei.abstandProzent >= 10 ? `${schwach} ${d} Wdh. weniger (${sei.abstandProzent} %). Tipp: mit der schwächeren Seite anfangen und die stärkere nur so oft wie die schwächere.`
                : `${schwach} ${d} Wdh. weniger, kaum Unterschied.`}<//>
          <//>`;
        })()}
        <${Abschnitt} titel="Bestwerte">
          ${(u.art === 'GEWICHT' || u.art === 'KOERPER') && html`
            ${zeile('1RM geschätzt', r.e1rm, 'E1RM')}
            ${zeile(u.art === 'KOERPER' ? 'Meistes Zusatzgewicht' : 'Schwerstes Gewicht', r.maxGewicht, 'GEWICHT')}
            ${zeile('Meiste Wdh. in einem Satz', r.maxWdh, 'WDH')}
            ${zeile('Meistes Volumen', r.volumen, 'VOLUMEN')}`}
          ${u.art === 'ZEIT' && zeile('Längste Zeit', r.maxSek, 'ZEIT')}
          ${u.art === 'CARDIO' && zeile('Weiteste Strecke', r.meter, 'STRECKE')}
          <${Klein} leise>${anzahl(verlauf.length, 'Training', 'Trainings')} seit ${Format.datumKurz(verlauf[0].start)}<//>
        <//>
        ${std && best > 0 && (() => {
          const v = best / vm.koerper;
          const [stufe, p] = Belastung.punkte(v, std);
          return html`<${Abschnitt} titel="Kraftniveau">
            <p>${Belastung.stufen[stufe]} · ${p} von 100 Punkten</p>
            <${Klein}>1RM ≈ ${Format.zahl(v, 2)} × Körpergewicht (${Format.kg(vm.koerper)}). Nächste Stufe ab ${std[stufe] != null ? Format.kg(std[stufe] * vm.koerper) : '–'}.<//>
          <//>`;
        })()}
        <h3 class="zwischen">Trainings</h3>
        <div class="liste">
          ${[...verlauf].reverse().slice(0, 40).map((p) => {
            const w = vm.s.workouts.find((x) => x.id === p.workoutId);
            const saetze = (w?.bloecke || []).filter((b) => b.uebungId === id).flatMap((b) => b.saetze);
            return html`<button class="zeile-uebung" key=${p.workoutId} onClick=${() => vm.oeffnen({ typ: 'workout', id: p.workoutId })}>
              <strong class="klein">${Format.datum(p.start)}</strong>
              <span class="klein">${saetze.map((x) => (x.typ === 'NORMAL' ? '' : SatzTyp[x.typ].kurz + ' ') + Format.satz(x, u.art)).join(' · ')}</span>
            </button>`;
          })}
        </div>`}
    <//>`;
}

/** Schöne Rasterschritte (1, 2, 2,5, 5 × 10ⁿ). */
function schritt(spanne) {
  if (spanne <= 0) return 1;
  const roh = spanne / 4;
  const p = 10 ** Math.floor(Math.log10(roh));
  return [1, 2, 2.5, 5, 10].map((x) => x * p).find((x) => x >= roh);
}

/** Liniendiagramm über die Zeit; antippen oder wischen zeigt den nächsten Punkt. */
function Diagramm({ punkte, text }) {
  const [gew, setGew] = useState(punkte.length - 1);
  const B = 340, H = 190, links = 44, rechts = 8, oben = 6, unten = H - 20;
  const werte = punkte.map((p) => p[1]);
  const minW = Math.min(...werte), maxW = Math.max(...werte);
  const st = schritt(maxW - minW > 0 ? maxW - minW : Math.max(1, maxW) * 0.2);
  const u0 = Math.floor(minW / st) * st - (maxW === minW ? st : 0);
  const o0 = Math.ceil(maxW / st) * st + (maxW === minW ? st : 0);
  const t0 = punkte[0][0], t1 = Math.max(punkte[punkte.length - 1][0], t0 + 1);
  const x = (t) => links + ((t - t0) / (t1 - t0)) * (B - links - rechts);
  const y = (w) => unten - ((w - u0) / (o0 - u0)) * (unten - oben);
  const p = punkte[Math.min(gew, punkte.length - 1)];
  const raster = [];
  for (let g = u0; g <= o0 + st / 2; g += st) raster.push(g);
  const waehlen = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * B;
    const t = t0 + Math.min(1, Math.max(0, (px - links) / (B - links - rechts))) * (t1 - t0);
    let best = 0;
    punkte.forEach((q, i) => { if (Math.abs(q[0] - t) < Math.abs(punkte[best][0] - t)) best = i; });
    setGew(best);
  };
  const pfad = punkte.map((q, i) => `${i ? 'L' : 'M'}${x(q[0]).toFixed(1)},${y(q[1]).toFixed(1)}`).join('');
  return html`
    <div class="diagramm">
      <div class="kurve-text an">${Format.datumKurz(p[0])}: ${text(p[1])}</div>
      <svg viewBox=${`0 0 ${B} ${H}`} onPointerDown=${waehlen} onPointerMove=${(e) => e.buttons && waehlen(e)} role="img" aria-label=${`Verlauf von ${text(punkte[0][1])} bis ${text(punkte[punkte.length - 1][1])}`}>
        ${raster.map((g) => html`<line class="gitter" x1=${links} x2=${B - rechts} y1=${y(g)} y2=${y(g)} /><text class="achse" x=${links - 5} y=${y(g) + 3.5} text-anchor="end">${Format.zahl(g, 1)}</text>`)}
        <text class="achse" x=${links} y=${H - 4}>${Format.datumKurz(t0)}</text>
        ${punkte.length > 1 && html`<text class="achse" x=${B - rechts} y=${H - 4} text-anchor="end">${Format.datumKurz(t1)}</text>
          <path d=${pfad} class="linie" />`}
        ${punkte.map((q) => html`<circle cx=${x(q[0])} cy=${y(q[1])} r=${punkte.length > 60 ? 2 : 3.2} class="punkt" />`)}
        <circle cx=${x(p[0])} cy=${y(p[1])} r="7" class="wahl-punkt" />
      </svg>
    </div>`;
}

function Saeulen({ werte }) {
  const max = Math.max(1, ...werte.map((w) => w[1]));
  return html`
    <div class="saeulen">
      ${werte.map(([n, w]) => html`<div class="saeule">
        <span class="klein">${w > 0 ? w : ''}</span>
        <div class=${'saeule-balken' + (w > 0 ? ' an' : '')} style=${{ height: Math.max(2, (70 * w) / max) + 'px' }}></div>
        <span class="saeule-text">${n}</span>
      </div>`)}
    </div>`;
}

// ---------- Muskeln ----------

const MODI = { BELASTUNG: 'Belastung', ERHOLUNG: 'Erholung', NIVEAU: 'Kraftniveau' };

function MuskelnTab({ vm }) {
  const { s, ui, uebungen, koerper } = vm;
  const [modus, setModus] = useState('BELASTUNG');
  const e = s.einstellungen;
  const stunde = Math.floor(ui.jetzt / 3_600_000);
  const saetze = useMemo(() => Belastung.saetze(s.workouts, uebungen, ui.jetzt - ui.zeitraum * TAG, ui.jetzt + 60_000), [s.workouts, ui.zeitraum, stunde, uebungen]);
  const erholung = useMemo(() => Belastung.erholung(s.workouts, uebungen, ui.jetzt), [s.workouts, Math.floor(ui.jetzt / 600_000), uebungen]);
  const niveau = useMemo(() => Belastung.kraftniveau(s.workouts, uebungen, koerper), [s.workouts, koerper, uebungen]);
  const saetzeT = useMemo(() => Belastung.saetzeTeile(s.workouts, uebungen, ui.jetzt - ui.zeitraum * TAG, ui.jetzt + 60_000), [s.workouts, ui.zeitraum, stunde, uebungen]);
  const erholungT = useMemo(() => Belastung.erholungTeile(s.workouts, uebungen, ui.jetzt), [s.workouts, Math.floor(ui.jetzt / 600_000), uebungen]);
  const [offen, setOffen] = useState({});
  const f = ui.zeitraum / 7;
  const zielMin = e.wochenzielMin * f, zielMax = e.wochenzielMax * f;
  const intens = Object.fromEntries(MUSKELN.map((m) => [m,
    modus === 'BELASTUNG' ? Math.min(1, Math.max(0, saetze[m] / zielMax)) : modus === 'ERHOLUNG' ? 1 - erholung[m] : (niveau[m]?.punkte || 0) / 100]));
  const intensT = Object.fromEntries(TEILE.map((t) => [t,
    modus === 'BELASTUNG' ? Math.min(1, Math.max(0, saetzeT[t] / zielMax)) : modus === 'ERHOLUNG' ? 1 - erholungT[t] : (niveau[Teil[t].gruppe]?.punkte || 0) / 100]));
  const wertT = (t) => {
    const sz = saetzeT[t];
    return modus === 'BELASTUNG' ? `${Format.zahl(sz, 1)} ${sz === 1 ? 'Satz' : 'Sätze'}${sz === 0 ? '' : sz < zielMin ? ' · wenig' : sz > zielMax ? ' · viel' : ' · im Ziel'}`
      : `${Format.zahl(erholungT[t] * 100, 0)} % erholt`;
  };
  const gesamt = Object.values(niveau).length ? Object.values(niveau).reduce((a, n) => a + n.punkte, 0) / Object.values(niveau).length : null;
  return html`
    <${Page} titel="Muskeln">
      <div class="chips">${Object.entries(MODI).map(([m, t]) => html`<${Chip} an=${modus === m} onClick=${() => setModus(m)}>${t}<//>`)}</div>
      ${modus === 'BELASTUNG' && html`<div class="chips">${[7, 14, 30].map((t) => html`<${Chip} an=${ui.zeitraum === t} onClick=${() => vm.zeitraum(t)}>${t} Tage<//>`)}</div>`}
      <${Klein} leise>${{
        BELASTUNG: `Harte Sätze je Muskel in den letzten ${ui.zeitraum} Tagen. Hauptmuskel zählt ganz, mitarbeitende Muskeln halb. Ziel: ${Format.zahl(zielMin, 0)}–${Format.zahl(zielMax, 0)} Sätze. Gruppe antippen für die Teilmuskeln (z. B. Brust oben, mitte, unten).`,
        ERHOLUNG: 'Wie frisch jeder Muskel gerade ist. Geschätzt aus den Sätzen der letzten Tage; große Muskeln brauchen länger. Gruppe antippen für die Teilmuskeln.',
        NIVEAU: `Bestes geschätztes 1RM der Grundübungen im Verhältnis zu deinem Körpergewicht (${Format.kg(koerper)}). Grobe Einordnung nach gängigen Kraft-Tabellen für Männer.`,
      }[modus]}<//>
      <${Koerperbild} intens=${intensT} fehler=${modus === 'ERHOLUNG'} />
      ${modus === 'NIVEAU' && html`<${Abschnitt} titel="Kraft-Score">
        ${gesamt == null ? html`<p>Noch keine Grundübung (Bankdrücken, Kniebeuge, Kreuzheben, Schulterdrücken, Rudern mit Langhantel, Klimmzug, Dips …) im Verlauf.</p>`
          : html`<p class="gross-wert">${Format.zahl(gesamt, 0)} von 100</p><${Klein}>Punkte im Schnitt über ${Object.keys(niveau).length} Muskelgruppen<//>`}
      <//>`}
      <div class="muskel-liste">
        ${[...MUSKELN].sort((a, b) => intens[b] - intens[a]).map((m) => {
          const sz = saetze[m];
          const wert = modus === 'BELASTUNG' ? `${Format.zahl(sz, 1)} ${sz === 1 ? 'Satz' : 'Sätze'}${sz === 0 ? '' : sz < zielMin ? ' · wenig' : sz > zielMax ? ' · viel' : ' · im Ziel'}`
            : modus === 'ERHOLUNG' ? `${Format.zahl(erholung[m] * 100, 0)} % erholt` : niveau[m] ? `${Belastung.stufen[niveau[m].stufe]} · ${niveau[m].punkte}` : '–';
          const teile = Teile.vonGruppe(m);
          const auf = modus !== 'NIVEAU' && teile.length > 1 && offen[m];
          return html`<div class=${'balken' + (modus === 'ERHOLUNG' ? ' ueber' : '')}>
            <button class="balken-zeile balken-knopf" disabled=${modus === 'NIVEAU' || teile.length < 2} aria-expanded=${modus !== 'NIVEAU' && teile.length > 1 ? !!auf : null}
              onClick=${() => setOffen({ ...offen, [m]: !offen[m] })}>
              <span>${Muskel[m].titel}${modus !== 'NIVEAU' && teile.length > 1 ? html` <span class="leise">${auf ? '▾' : '▸'}</span>` : ''}<span class="klein leise fach">${Muskel[m].fach}</span></span><span>${wert}</span></button>
            <div class="balken-bahn"><div class="balken-fuell" style=${{ width: intens[m] * 100 + '%' }}></div></div>
            ${modus === 'NIVEAU' && niveau[m] && html`<span class="klein leise">aus ${uebungen[niveau[m].uebungId]?.name || niveau[m].uebungId}: 1RM ≈ ${Format.kg(niveau[m].e1rm)}</span>`}
            ${auf && html`<div class="teil-liste">${teile.map((t) => html`<div class="teil">
              <div class="balken-zeile"><span>${Teil[t].titel}<span class="klein leise fach">${Teil[t].fach}</span></span><span>${wertT(t)}</span></div>
              <div class="balken-bahn"><div class="balken-fuell" style=${{ width: intensT[t] * 100 + '%' }}></div></div>
            </div>`)}</div>`}
          </div>`;
        })}
      </div>
    <//>`;
}

// Strichfigur von vorn und hinten (selbst gezeichnet, wie in der Android-App). Pfade für die linke Hälfte einer Figur
// im Raster 200 × 440, die rechte entsteht durch Spiegeln. Teile ohne Muskel sind nur Zeichnung.
// Einträge: [Teilmuskel, Pfad, Höhenband [y0, y1] (optional, teilt einen Pfad, z. B. Brust oben/mitte/unten)].
export const FIGUR = {
  silhouette: 'M100,8 C88,8 81,17 81,31 C81,40 83,48 86,54 C88,58 91,61 93,63 L93,71 C86,74 78,77 70,80 C58,82 48,88 45,100 C42,110 42,124 44,138 C41,152 39,166 40,180 C37,196 34,214 33,232 C32,240 33,248 34,254 C31,260 29,270 30,280 C31,286 35,290 39,288 C43,286 45,280 44,272 C45,264 46,258 46,252 C50,236 54,216 57,198 C59,190 60,184 61,176 C62,168 63,156 64,146 C65,154 66,166 68,178 C70,192 71,202 70,212 C66,224 63,238 62,254 C59,282 60,314 64,344 C64,352 64,360 63,368 C61,384 61,402 64,418 C64,424 62,430 62,434 C64,438 72,440 84,438 C88,436 88,430 85,424 C86,412 88,396 89,380 C90,370 90,360 89,350 C92,330 96,300 99,268 L100,266',
  vorne: [
    [null, 'M93,63 C94,69 96,75 99,81 L96,82 C94,76 93,70 92,66 Z'],
    ['TRAPEZ_OBEN', 'M92,70 C86,75 79,78 71,80 C79,83 87,83 95,81 C94,77 93,74 92,70 Z'],
    ['SCHULTER_VORN', 'M71,82 C63,85 59,93 59,104 C60,111 63,113 66,109 C71,102 76,94 79,88 C77,84 74,82 71,82 Z'],
    ['SCHULTER_SEITE', 'M66,82 C54,84 47,94 45,106 C44,118 46,130 50,138 C52,126 55,116 59,108 C57,96 59,87 66,82 Z'],
    ['BRUST_OBEN', 'M98,86 C90,84 82,86 79,90 C73,98 68,108 66,118 C66,126 70,132 78,134 C86,136 94,134 98,130 Z', [0, 101]],
    ['BRUST_MITTE', 'M98,86 C90,84 82,86 79,90 C73,98 68,108 66,118 C66,126 70,132 78,134 C86,136 94,134 98,130 Z', [101, 118]],
    ['BRUST_UNTEN', 'M98,86 C90,84 82,86 79,90 C73,98 68,108 66,118 C66,126 70,132 78,134 C86,136 94,134 98,130 Z', [118, 440]],
    ['LAT', 'M66,124 C64,134 64,146 68,158 C70,150 71,142 71,134 C69,131 67,128 66,124 Z'],
    ['BAUCH_SCHRAEG', 'M73,136 C76,137 79,138 81,140 L81,145 C78,143 75,142 72,142 Z'],
    ['BAUCH_SCHRAEG', 'M72,146 C76,147 79,148 82,150 L82,155 C78,153 75,152 72,152 Z'],
    ['BAUCH_SCHRAEG', 'M73,156 C77,157 80,158 83,160 L83,165 C79,163 76,162 74,162 Z'],
    ['BAUCH_GERADE', 'M87,138 C91,137 95,137 98,138 L98,154 C94,154 90,155 87,156 C86,150 86,144 87,138 Z'],
    ['BAUCH_GERADE', 'M87,159 C91,158 95,158 98,158 L98,175 C94,175 90,175 87,176 C86,170 86,164 87,159 Z'],
    ['BAUCH_GERADE', 'M87,179 C91,178 95,178 98,178 L98,196 C94,196 90,196 87,197 C86,191 86,185 87,179 Z'],
    ['BAUCH_GERADE', 'M87,200 C91,200 95,200 98,200 L98,238 C93,234 89,224 87,212 C86,208 86,204 87,200 Z'],
    ['BAUCH_SCHRAEG', 'M84,168 C78,170 74,176 72,186 C72,198 76,210 84,222 C84,204 84,186 84,168 Z'],
    ['BIZEPS', 'M52,140 C46,150 44,164 46,178 C48,186 52,189 56,186 C60,174 61,160 60,148 C59,141 55,137 52,140 Z'],
    ['BRACHIALIS', 'M61,152 C63,162 63,174 59,184 C61,186 63,184 64,180 C65,170 64,160 61,152 Z'],
    ['UNTERARM_STRECKER', 'M44,188 C39,202 36,220 35,240 C35,248 37,252 40,252 C42,236 45,220 49,204 C50,196 48,189 44,188 Z'],
    ['UNTERARM_BEUGER', 'M53,190 C51,202 48,222 44,250 C46,252 48,251 49,248 C53,232 57,214 58,202 C58,194 56,190 53,190 Z'],
    [null, 'M36,258 C33,264 32,272 33,280 C34,284 36,284 37,280 C37,272 38,264 36,258 Z'],
    ['QUADRIZEPS', 'M69,232 C62,254 61,284 63,314 C65,332 68,344 73,352 C74,326 74,296 73,270 C72,256 71,244 69,232 Z'],
    ['QUADRIZEPS', 'M75,240 C79,256 83,276 85,298 C86,316 84,334 80,346 C77,336 76,320 76,304 C75,284 75,262 75,240 Z'],
    ['QUADRIZEPS', 'M87,304 C86,318 84,332 83,344 C86,350 91,348 92,340 C92,328 90,314 87,304 Z'],
    [null, 'M72,226 C77,246 84,268 88,290 C91,306 92,322 93,338 L95,336 C95,320 94,304 91,288 C87,266 80,244 75,224 Z'],
    ['ADDUKTOREN', 'M81,246 C85,262 90,278 93,298 C95,288 97,276 98,266 C98,256 92,248 81,246 Z'],
    [null, 'M74,352 C72,358 73,364 77,366 C81,366 83,360 82,354 C80,350 76,350 74,352 Z'],
    ['WADE_SOLEUS', 'M66,366 C62,378 61,392 63,406 C65,410 68,410 69,404 C70,392 70,378 69,368 C68,364 67,364 66,366 Z'],
    ['WADE_GASTRO', 'M86,364 C89,374 90,386 88,398 C87,404 85,404 84,398 C83,388 83,376 84,366 C84,362 85,362 86,364 Z'],
    ['WADE_SOLEUS', 'M73,368 C72,384 72,400 74,418 L78,418 C79,402 80,386 80,370 C78,366 75,366 73,368 Z'],
  ],
  hinten: [
    ['TRAPEZ_OBEN', 'M100,62 L94,64 L93,71 C86,75 77,79 70,82 C78,88 86,102 91,120 C94,134 97,148 100,162 Z', [0, 95]],
    ['TRAPEZ_MITTE', 'M100,62 L94,64 L93,71 C86,75 77,79 70,82 C78,88 86,102 91,120 C94,134 97,148 100,162 Z', [95, 440]],
    ['SCHULTER_HINTEN', 'M66,84 C54,85 47,94 45,106 C44,118 46,130 50,138 C54,124 59,112 67,102 C72,96 72,88 66,84 Z'],
    ['ROTATOREN', 'M73,96 C67,104 65,114 67,124 C74,126 82,122 87,114 C84,106 79,99 73,96 Z'],
    ['LAT', 'M66,126 C72,124 80,122 87,116 C88,120 87,124 85,127 C79,131 72,131 66,128 Z'],
    ['LAT', 'M67,130 C65,148 68,170 76,188 C82,202 90,210 97,214 L97,176 C93,160 90,146 88,126 C82,132 74,134 67,130 Z'],
    ['BAUCH_SCHRAEG', 'M70,182 C70,196 71,206 72,214 C78,212 84,212 88,212 C82,204 76,194 70,182 Z'],
    ['TRIZEPS_LANG', 'M56,138 C60,146 62,158 62,172 C61,182 58,188 54,187 C53,170 53,152 56,138 Z'],
    ['TRIZEPS_SEITE', 'M51,140 C45,150 43,164 45,178 C47,184 49,187 51,186 C50,170 51,152 54,138 C53,137 52,138 51,140 Z'],
    ['UNTERARM_STRECKER', 'M44,188 C39,202 36,220 35,240 C35,248 37,252 40,252 C42,236 45,220 49,204 C50,196 48,189 44,188 Z'],
    ['UNTERARM_STRECKER', 'M53,190 C51,202 48,222 44,250 C46,252 48,251 49,248 C53,232 57,214 58,202 C58,194 56,190 53,190 Z'],
    ['UNTERER_RUECKEN', 'M93,176 C91,192 90,210 91,226 C93,234 96,238 99,238 L99,174 Z'],
    ['GESAESS_MITTEL', 'M72,214 C70,222 70,232 72,240 C78,236 86,234 92,236 C90,226 86,218 80,214 C78,213 74,213 72,214 Z'],
    ['GESAESS_GROSS', 'M99,242 C88,239 75,242 69,254 C65,268 66,282 74,292 C82,298 92,298 99,294 Z'],
    ['BEINBEUGER', 'M68,298 C64,316 64,336 70,354 C74,358 78,358 80,354 C80,336 82,316 84,302 C78,300 72,298 68,298 Z'],
    ['BEINBEUGER', 'M87,302 C86,320 88,340 92,356 C95,358 97,355 97,350 C97,332 96,316 94,303 Z'],
    ['ADDUKTOREN', 'M96,300 C97,312 98,324 99,336 L99,298 Z'],
    ['WADE_GASTRO', 'M68,364 C62,378 62,396 67,410 C71,414 75,412 77,406 C79,392 79,378 77,366 C75,362 70,360 68,364 Z', [0, 396]],
    ['WADE_SOLEUS', 'M68,364 C62,378 62,396 67,410 C71,414 75,412 77,406 C79,392 79,378 77,366 C75,362 70,360 68,364 Z', [396, 440]],
    ['WADE_GASTRO', 'M81,364 C79,378 79,394 82,406 C86,412 90,412 91,404 C93,390 92,376 88,366 C86,362 83,362 81,364 Z', [0, 396]],
    ['WADE_SOLEUS', 'M81,364 C79,378 79,394 82,406 C86,412 90,412 91,404 C93,390 92,376 88,366 C86,362 83,362 81,364 Z', [396, 440]],
    [null, 'M74,416 C76,422 79,426 82,428 L85,424 C82,420 80,416 78,412 Z'],
  ],
};

function Koerperbild({ intens, fehler }) {
  const farbe = (m) => {
    const i = m ? intens[m] || 0 : 0;
    if (i <= 0) return 'var(--background)';
    return `color-mix(in srgb, var(${fehler ? '--error' : '--primary'}) ${Math.round((0.25 + 0.75 * Math.min(1, i)) * 100)}%, var(--background))`;
  };
  const haelfte = (teile) => html`
    <path d=${FIGUR.silhouette} class="figur-umriss" />
    ${teile.map(([m, d, band]) => html`<path d=${d} class="figur-muskel" style=${{ fill: farbe(m) }} clip-path=${band ? `url(#kb-${band[0]}-${band[1]})` : null} />`)}`;
  const figur = (teile, x0) => html`
    <g transform=${`translate(${x0},0)`}>
      ${haelfte(teile)}
      <g transform="translate(200,0) scale(-1,1)">${haelfte(teile)}</g>
    </g>`;
  const top = TEILE.filter((m) => intens[m] > 0).sort((a, b) => intens[b] - intens[a]).slice(0, 3).map((m) => Teil[m].titel).join(', ');
  const baender = [...new Set([...FIGUR.vorne, ...FIGUR.hinten].filter((e) => e[2]).map((e) => e[2].join('-')))];
  return html`
    <svg class="koerper" viewBox="0 0 440 444" role="img" aria-label=${top ? `Körperbild, am stärksten: ${top}` : 'Körperbild, kein Muskel belastet'}>
      <defs>${baender.map((b) => { const [y0, y1] = b.split('-').map(Number); return html`<clipPath id=${'kb-' + b} clipPathUnits="userSpaceOnUse"><rect x="-10" y=${y0} width="220" height=${y1 - y0} /></clipPath>`; })}</defs>
      ${figur(FIGUR.vorne, 13)}${figur(FIGUR.hinten, 227)}
    </svg>`;
}

/** Haupt- und mitarbeitende Muskeln mit Fachbegriff (Übungsansicht). */
function MuskelAngaben({ u }) {
  if (!u.primaer.length) return html`<${Klein}><span class="pflicht-text">${muskelText(u)}</span><//>`;
  const [prim, sek0] = Teile.von(u);
  const sek = sek0.filter((m) => !prim.includes(m));
  const gruppe = (titel, kl, liste) => html`
    <div class="muskel-gruppe"><strong><i class=${'punkt ' + kl}></i>${titel}</strong>
      ${liste.map((m) => html`<div class="muskel-eintrag"><span>${Teil[m].titel}</span><span class="klein leise">${Teil[m].fach}</span></div>`)}
    </div>`;
  return html`<div class="muskel-angaben">${gruppe('Hauptmuskeln', 'p', prim)}${sek.length > 0 && gruppe('Arbeiten mit', 's', sek)}</div>`;
}

// ---------- Daten ----------

function DatenTab({ vm }) {
  const { s } = vm;
  const e = s.einstellungen;
  const datei = useRef();
  const sich = useRef();
  const [letzte, setLetzte] = useState(null);
  useEffect(() => { meta('letzteSicherung').then((v) => setLetzte(v || null)); }, []);
  const E = (f) => vm.einstellungen((x) => f(x));
  const kopieren = () => navigator.clipboard?.writeText(Anleitung.brief).then(() => vm.meldung('Musterbrief kopiert.'), () => vm.oeffnen({ typ: 'anleitung' }));
  return html`
    <${Page} titel="Daten">
      <${Abschnitt} titel="Aus Stronger umziehen">
        <p>Stronger hat keinen Export. Deine Trainings bekommst du über eine Datenauskunft nach DSGVO beim Anbieter (Atlas Smart Technologies). Die Anleitung erklärt die Schritte, der Musterbrief ist fertig zum Kopieren.</p>
        <div class="reihe">
          <${Knopf} art="umriss" onClick=${() => vm.oeffnen({ typ: 'anleitung' })}>Anleitung<//>
          <${Knopf} art="umriss" onClick=${kopieren}>Brief kopieren<//>
        </div>
      <//>
      <${Abschnitt} titel="Trainings importieren">
        <p>CSV-Datei mit einem Satz je Zeile, z. B. aus der Stronger-Auskunft, aus Strong, Hevy oder FitNotes. Erkannt werden Datum, Übung, Gewicht, Wiederholungen und mehr; Spalten lassen sich selbst zuordnen. Schon vorhandene Trainings werden übersprungen.</p>
        <input ref=${datei} type="file" accept=".csv,.txt,text/csv,text/plain,text/comma-separated-values" hidden onChange=${(ev) => { vm.importDatei(ev.target.files[0]); ev.target.value = ''; }} />
        ${vm.ui.laedt ? html`<div class="status"><span class="kreisel"></span>Datei wird gelesen …</div>` : html`<${Knopf} onClick=${() => datei.current.click()}>Datei wählen<//>`}
      <//>
      <${Abschnitt} titel="Einstellungen">
        <div class="reihe-text"><span>Körpergewicht: ${Format.kg(vm.koerper)}${vm.foodKg > 0 ? ' (aus dem Profil)' : ' (Standard, noch kein Profil)'}</span>
          <button class="knopf text" onClick=${vm.profilOeffnen}>👤 Profil</button></div>
        <${Klein}>Für Klimmzüge, Dips, Kraftniveau und Verbrauch. Gewicht, Größe und Alter gelten gemeinsam für Training und Food & Boost.<//>
        <${Zaehler} label="Pausen-Timer" wert=${e.pauseSek === 0 ? 'aus' : Format.dauer(e.pauseSek)}
          minus=${() => E((x) => ({ pauseSek: Math.max(0, x.pauseSek - 15) }))} plus=${() => E((x) => ({ pauseSek: Math.min(600, x.pauseSek + 15) }))} minusAn=${e.pauseSek > 0} plusAn=${e.pauseSek < 600} />
        <${Zaehler} label="Ziel: mindestens Sätze je Woche" wert=${e.wochenzielMin}
          minus=${() => E((x) => ({ wochenzielMin: Math.max(1, x.wochenzielMin - 1) }))} plus=${() => E((x) => ({ wochenzielMin: x.wochenzielMin + 1, wochenzielMax: Math.max(x.wochenzielMax, x.wochenzielMin + 2) }))} minusAn=${e.wochenzielMin > 1} plusAn />
        <${Zaehler} label="Ziel: höchstens Sätze je Woche" wert=${e.wochenzielMax}
          minus=${() => E((x) => ({ wochenzielMax: Math.max(x.wochenzielMin + 1, x.wochenzielMax - 1) }))} plus=${() => E((x) => ({ wochenzielMax: x.wochenzielMax + 1 }))} minusAn=${e.wochenzielMax > e.wochenzielMin + 1} plusAn />
        <${Zaehler} label="Ausdauer-Ziel je Woche" wert=${e.cardioZielMin + ' min'}
          minus=${() => E((x) => ({ cardioZielMin: Math.max(30, x.cardioZielMin - 30) }))} plus=${() => E((x) => ({ cardioZielMin: Math.min(600, x.cardioZielMin + 30) }))} minusAn=${e.cardioZielMin > 30} plusAn=${e.cardioZielMin < 600} />
        <${Klein}>WHO: 150–300 min moderat je Woche (intensive Minuten zählen doppelt, lockere halb), dazu Kraft an 2 Tagen.<//>
      <//>
      <${MobilEinstellungen} vm=${vm} />
      <${Abschnitt} titel="Sicherung">
        <p>${anzahl(s.workouts.length, 'Training', 'Trainings')}, ${anzahl(s.uebungen.length, 'eigene Übung', 'eigene Übungen')}. Alles bleibt auf dem Gerät.</p>
        <${Klein}>Eine Datei für Training und Food & Boost. ${letzte ? `Letzte Sicherung: ${new Date(letzte).toLocaleDateString('de-DE')}.` : 'Noch keine Sicherung gemacht.'} Safari löscht Daten von Web-Apps, die einige Wochen nicht geöffnet wurden. Darum ab und zu sichern.<//>
        <input ref=${sich} type="file" accept="application/json,.json,text/plain" hidden onChange=${async (ev) => {
          const f = ev.target.files[0];
          ev.target.value = '';
          if (!f) return;
          try { vm.sicherungAnbieten(await dateiLesen(f)); } catch (err) { vm.meldung('Die Datei ließ sich nicht lesen: ' + err.message); }
        }} />
        <div class="reihe">
          <${Knopf} art="umriss" onClick=${async () => { if (await sicherungSpeichern({ training: s })) setLetzte(Date.now()); }}>Sichern<//>
          <${Knopf} art="umriss" onClick=${() => sich.current.click()}>Wiederherstellen<//>
        </div>
        <${Klein} leise>Auch Sicherungen aus der Android-App (krafttraining.json) lassen sich laden.<//>
      <//>
    <//>`;
}

function AnleitungScreen({ vm }) {
  return html`
    <${Page} titel="Daten aus Stronger holen" zurueck=${() => history.back()}
      unten=${html`<${Knopf} onClick=${() => navigator.clipboard?.writeText(Anleitung.brief).then(() => vm.meldung('Musterbrief kopiert.'), () => vm.meldung('Kopieren ging nicht. Bitte den Brief unten markieren und kopieren.'))}>Musterbrief kopieren<//>`}>
      ${Anleitung.schritte.map(([t, x]) => html`<${Abschnitt} titel=${t}><p class="mehrzeilig">${x}</p><//>`)}
      <${Abschnitt} titel="Musterbrief (Englisch)"><p class="rohtext waehlbar">${Anleitung.brief}</p><//>
      <${Klein} leise>Praktische Anleitung, keine Rechtsberatung.<//>
    <//>`;
}

function ImportVorschau({ vm }) {
  const lauf = vm.ui.import;
  const e = lauf?.ergebnis;
  if (!e) return html`<${Weg} vm=${vm} />`;
  const neu = e.workouts.length - lauf.doppelt;
  const neuestes = e.workouts[e.workouts.length - 1];
  return html`
    <${Page} titel="Import prüfen" zurueck=${() => { vm.importAbbrechen(); }}
      unten=${html`<${Knopf} deaktiviert=${neu <= 0} onClick=${vm.importUebernehmen}>${neu > 0 ? `${neu} Trainings übernehmen` : 'Nichts Neues'}<//>
        <${Knopf} art="umriss" klasse="flach" onClick=${() => vm.oeffnen({ typ: 'importZuordnung' })}>Spalten anders zuordnen<//>`}>
      <${Abschnitt} titel="Gefunden">
        <p>${e.quelle}: ${anzahl(e.workouts.length, 'Training', 'Trainings')} mit ${anzahl(e.saetze, 'Satz', 'Sätzen')}</p>
        <p>Zeitraum ${Format.datumKurz(e.von)} bis ${Format.datumKurz(e.bis)}</p>
        ${lauf.doppelt > 0 && html`<p>${anzahl(lauf.doppelt, 'Training ist', 'Trainings sind')} schon da und ${lauf.doppelt === 1 ? 'wird' : 'werden'} übersprungen.</p>`}
        ${e.uebersprungen > 0 && html`<${Klein} leise>${e.uebersprungen} von ${e.zeilen} Zeilen ohne Satz übersprungen (z. B. Pausen-Timer, leere Zeilen).<//>`}
        ${e.datumFehler.length > 0 && html`<${Klein}><span class="rot">Datum nicht lesbar in Zeile ${e.datumFehler.join(', ')}.</span><//>`}
        <${Klein} leise>Neuestes: ${neuestes.name}, ${Format.datum(neuestes.start)} ${Format.uhrzeit(neuestes.start)}<//>
      <//>
      <h3 class="zwischen">Übungen (${e.uebungen.length})</h3>
      ${e.ohneMuskeln.length > 0 && html`<${Hinweis} art="info">${anzahl(e.ohneMuskeln.length, 'Übung', 'Übungen')} ohne Muskelgruppen. Nach dem Import unter Verlauf zuordnen.<//>`}
      <div class="liste">
        ${e.uebungen.map((t) => html`<div class="zeile-uebung">
          <span>${t.name}</span>
          <span class="klein">${t.vorhanden ? `→ ${t.uebung.name} (schon vorhanden)` : t.katalog ? `→ ${t.uebung.name}` : 'neu angelegt'} · ${anzahl(t.saetze, 'Satz', 'Sätze')}</span>
          <span class=${'klein ' + (t.uebung.primaer.length ? 'leise' : 'pflicht-text')}>${muskelText(t.uebung)}</span>
        </div>`)}
      </div>
    <//>`;
}

function ImportZuordnung({ vm }) {
  const lauf = vm.ui.import;
  if (!lauf) return html`<${Weg} vm=${vm} />`;
  const z = lauf.zuordnung;
  const optionen = [-1, ...lauf.kopf.map((_, i) => i)];
  const spalte = (i) => (i < 0 ? '–' : lauf.kopf[i] || `Spalte ${i + 1}`);
  const setz = (f, i) => {
    const sp = { ...z.spalten };
    if (i < 0) delete sp[f]; else sp[f] = i;
    vm.importZuordnung({ ...z, spalten: sp });
  };
  const messwertFehlt = !['GEWICHT', 'WDH', 'SEKUNDEN', 'STRECKE'].some((f) => f in z.spalten);
  const beispiel = lauf.text.split(/\r?\n/).slice(1).find((x) => x.trim());
  return html`
    <${Page} titel="Spalten zuordnen" zurueck=${() => history.back()}
      unten=${html`<${Knopf} deaktiviert=${!T.vollstaendig(z)} onClick=${() => vm.importLesen(lauf.text, z)}>Mit dieser Zuordnung lesen<//>`}>
      <p>Welche Spalte der Datei enthält was? Eine Zeile der Datei ist ein Satz.</p>
      ${Object.entries(FELDER).map(([f, titel]) => html`
        <${Auswahl} key=${f} label=${titel + (f === 'DATUM' || f === 'UEBUNG' ? ' *' : '')} optionen=${optionen} wert=${z.spalten[f] ?? -1} text=${spalte} onWahl=${(i) => setz(f, i)} />
        ${(f === 'DATUM' || f === 'UEBUNG') && !(f in z.spalten) && html`<span class="klein pflicht-text">Pflichtfeld</span>`}
        ${f === 'STRECKE' && messwertFehlt && html`<span class="klein pflicht-text">Mindestens Gewicht, Wiederholungen, Zeit oder Strecke</span>`}`)}
      <${Schalter} label="Gewicht steht in Pfund (lb)" an=${z.gewichtLb} onWechsel=${(v) => vm.importZuordnung({ ...z, gewichtLb: v })} />
      <${Auswahl} label="Strecke in" optionen=${[1000, 1, 1609.344]} wert=${z.meterJeEinheit} text=${(x) => (x === 1 ? 'Metern' : x === 1000 ? 'Kilometern' : 'Meilen')} onWahl=${(v) => vm.importZuordnung({ ...z, meterJeEinheit: v })} />
      <${Schalter} label="Trainingsdauer als Sekunden" an=${z.dauerInSekunden} hilfe="Sonst Minuten oder „1h 5m“" onWechsel=${(v) => vm.importZuordnung({ ...z, dauerInSekunden: v })} />
      ${beispiel && html`<${Abschnitt} titel="Erste Datenzeile"><p class="rohtext">${beispiel}</p><//>`}
    <//>`;
}

// ---------- Trainingsplan ----------

/** „Bau mir einen Trainingsplan“ oder, wenn es einen gibt: heute bzw. nächstes Training mit Steigerung. */
function PlanKarte({ vm }) {
  const { s, ui, koerper } = vm;
  const plan = vm.plan;
  const tagNr = Math.floor(ui.jetzt / TAG);
  const heute = P.tagBeginn(ui.jetzt);
  const daten = useMemo(() => {
    if (!plan) return null;
    const n = P.naechster(plan, ui.jetzt);
    const schon = s.workouts.some((w) => w.start >= heute);
    const z = n && n.tagMs === heute ? P.zusammenfassung(s, plan, koerper, ui.jetzt) : null;
    const steig = n ? P.steigerungen(n.tag.uebungen.map((p) => p.uebungId), s, koerper, ui.jetzt) : [];
    const befund = P.Entlastung.pruefen(plan, s.workouts, vm.uebungen, koerper, ui.jetzt);
    return { n, schon, z, steig, befund, danach: P.naechster(plan, P.tagBeginn(ui.jetzt, 1)) };
  }, [plan, s.workouts, tagNr, koerper]);
  const [warum, setWarum] = useState(false);
  const [offen, setOffen] = useState(false);
  if (!plan) return html`<${Knopf} art="umriss" onClick=${() => vm.oeffnen({ typ: 'planFragen' })}>📋 Bau mir einen Trainingsplan<//>`;
  const { n, schon, z, steig, danach, befund } = daten;
  const entlastet = P.Entlastung.aktiv(plan, ui.jetzt);
  const entlastung = entlastet ? html`<div class="tplan-entlastung">
      <strong>😮‍💨 Entlastungswoche bis ${P.WOCHENTAGE_LANG[P.wochentag(P.Entlastung.letzterTag(plan)) - 1]}</strong>
      <p class="klein">Etwa halbe Sätze, rund 10 % weniger Gewicht, 2 Wdh. mehr Reserve. Die Trainings aus dem Plan sind schon angepasst.</p>
      <button class="knopf text" onClick=${() => vm.entlastungBeenden()}>Vorzeitig beenden</button></div>`
    : befund ? html`<div class="tplan-entlastung">
      <strong>😮‍💨 Zeit für eine leichtere Woche?</strong>
      <p class="klein">${befund.text}</p>
      ${warum ? P.Entlastung.WARUM.map((t) => html`<p class="klein" key=${t}>${t}</p>`) : html`<button class="knopf text" onClick=${() => setWarum(true)}>Warum?</button>`}
      <div class="reihe">
        <${Knopf} art="umriss" klasse="flach" onClick=${() => vm.entlastungStarten()}>Ab heute leichter<//>
        <button class="knopf text" onClick=${() => vm.entlastungNichtJetzt()}>Nicht jetzt</button>
      </div></div>` : null;
  if (!n) return html`<button class="karte tplan-karte" onClick=${() => vm.oeffnen({ typ: 'plan' })}><strong>📋 ${plan.name}</strong><span class="klein">Keine Trainingstage im Plan.</span></button>`;
  const istHeute = n.tagMs === heute;
  const wt = (ms) => P.wochentag(ms) - 1;
  const wann = istHeute && schon ? `Heute erledigt ✅ · nächstes: ${danach ? `${P.WOCHENTAGE[wt(danach.tagMs)]} · ${danach.tag.name}` : '–'}`
    : istHeute ? (z?.titel || `Heute: ${n.tag.name}`)
      : n.tagMs === P.tagBeginn(ui.jetzt, 1) ? `Morgen: ${n.tag.name}` : `${P.WOCHENTAGE_LANG[wt(n.tagMs)]}: ${n.tag.name}`;
  const lob = z ? z.lob : steig.slice(0, 2).map((x) => `📈 ${x.text}`);
  return html`
    <div class="karte tplan-karte">
      <button class="tplan-kopf" onClick=${() => vm.oeffnen({ typ: 'plan' })}>
        <span class="klein leise">📋 ${plan.name} ›</span>
        <strong>${wann}</strong>
        <span class="klein">${n.tag.uebungen.length} Übungen · ca. ${P.dauerMinuten(n.tag)} min</span>
      </button>
      ${z && html`<p class="klein">${z.text}</p>`}
      ${(offen ? lob : lob.slice(0, 2)).map((l) => html`<p class="klein">${l}</p>`)}
      ${z && offen && html`<ul class="klein tplan-liste">${z.zeilen.map((x) => html`<li>${x}</li>`)}</ul><p class="klein leise">${z.spruch}</p>`}
      ${z && html`<button class="knopf text" onClick=${() => setOffen(!offen)}>${offen ? 'Weniger' : 'Mehr zur Steigerung und Übungen'}</button>`}
      ${entlastung}
      ${!s.laufend && !(istHeute && schon) && html`<${Knopf} onClick=${() => vm.trainingAusPlan(n.tag)}>${istHeute ? '▶ Heutiges Training starten' : `▶ ${n.tag.name} jetzt starten`}<//>`}
    </div>`;
}

function PlanFragen({ vm }) {
  const alt = vm.plan?.wunsch;
  const [tage, setTage] = useState(alt?.wochentage || P.standardTage(3));
  const [ziel, setZiel] = useState(alt?.ziel || null);
  const [schwer, setSchwer] = useState(alt?.schwerpunkte || []);
  const [minuten, setMinuten] = useState(alt?.minuten || 60);
  const [ausst, setAusst] = useState(alt?.ausstattung || 'STUDIO');
  const [vorlieben, setVorlieben] = useState(alt?.vorlieben || []);
  const [ersetzen, setErsetzen] = useState(false);
  const fertig = !!ziel && tage.length > 0;
  const bauen = () => vm.planBauen({ wochentage: [...tage].sort((a, b) => a - b), ziel, schwerpunkte: schwer, minuten, ausstattung: ausst,
    vorlieben: vorlieben.filter((v) => P.Vorliebe[v].orte.includes(ausst)) });
  return html`
    <${Page} titel="Trainingsplan bauen" zurueck=${() => history.back()}
      unten=${html`<${Knopf} deaktiviert=${!fertig} onClick=${() => (vm.plan ? setErsetzen(true) : bauen())}>Plan bauen<//>`}>
      <p>Ein paar Fragen, dann stellt die App dir einen Wochenplan aus dem Übungskatalog zusammen: so viele Sätze pro Muskel wie sinnvoll, nicht so viele wie in die Zeit passen. Übungen kannst du danach tauschen, die Gewichte schlägt sie aus deinen Trainings vor.</p>
      <${Abschnitt} titel="Wie oft pro Woche?">
        <div class="chips">${[1, 2, 3, 4, 5, 6].map((n) => html`<${Chip} an=${tage.length === n} onClick=${() => setTage(P.standardTage(n))}>${n}×<//>`)}</div>
        <p class="klein">An welchen Tagen?</p>
        <div class="chips">${P.WOCHENTAGE.map((w, i) => {
          const d = i + 1;
          return html`<${Chip} an=${tage.includes(d)} onClick=${() => setTage(tage.includes(d) ? tage.filter((x) => x !== d) : tage.length < 6 ? [...tage, d].sort((a, b) => a - b) : tage)}>${w}<//>`;
        })}</div>
        ${!tage.length && html`<${Hinweis}>Mindestens einen Tag wählen.<//>`}
      <//>
      <${Abschnitt} titel="Was ist dein Ziel?">
        ${P.ZIELE.map((z) => html`<div class="tplan-wahl" key=${z}>
          <${Chip} an=${ziel === z} onClick=${() => setZiel(z)}>${P.Ziel[z].symbol} ${P.Ziel[z].titel}<//>
          <span class="klein leise">${P.Ziel[z].beschreibung}</span></div>`)}
      <//>
      <${Abschnitt} titel="Schwerpunkt (freiwillig)">
        <p class="klein">Bis zu zwei. Bekommt ein höheres Wochenziel an Sätzen und einen Satz mehr je Übung.</p>
        <div class="chips">${P.SCHWERPUNKTE.map((sp) => html`<${Chip} an=${schwer.includes(sp)}
          onClick=${() => setSchwer(schwer.includes(sp) ? schwer.filter((x) => x !== sp) : [...schwer, sp].slice(-2))}>${P.Schwerpunkt[sp].titel}<//>`)}</div>
      <//>
      <${Abschnitt} titel="Wie lange höchstens pro Training?">
        <div class="chips">${[30, 45, 60, 75, 90].map((m) => html`<${Chip} an=${minuten === m} onClick=${() => setMinuten(m)}>${m} min<//>`)}</div>
        <p class="klein">Eine Obergrenze: Reichen die Sätze schon früher, bleibt der Plan kürzer.</p>
      <//>
      <${Abschnitt} titel="Wo trainierst du?">
        ${P.AUSSTATTUNGEN.map((a) => html`<div class="tplan-wahl" key=${a}>
          <${Chip} an=${ausst === a} onClick=${() => setAusst(a)}>${P.Ausstattung[a].titel}<//>
          <span class="klein leise">${P.Ausstattung[a].beschreibung}</span></div>`)}
      <//>
      <${Abschnitt} titel="Am liebsten mit … (freiwillig)">
        <p class="klein">Mehrere möglich. Übungen damit kommen zuerst, wo es eine passende gibt; sonst nimmt die App die nächstbeste.</p>
        <div class="chips">${P.VORLIEBEN.filter((v) => P.Vorliebe[v].orte.includes(ausst)).map((v) => html`<${Chip} key=${v} an=${vorlieben.includes(v)}
          onClick=${() => setVorlieben(vorlieben.includes(v) ? vorlieben.filter((x) => x !== v) : [...vorlieben, v])}>${P.Vorliebe[v].titel}<//>`)}</div>
      <//>
    <//>
    ${ersetzen && html`<${Dialog} text="Den bisherigen Plan durch einen neuen ersetzen? Getauschte Übungen gehen dabei verloren."
      jaText="Neu bauen" ja=${() => { setErsetzen(false); bauen(); }} nein=${() => setErsetzen(false)} />`}`;
}

const satzText = (x) => (Number.isInteger(x) ? String(x) : x.toFixed(1).replace('.', ','));

/** „Warum sieht der Plan so aus?“: Sätze je Muskel und Woche mit Ziel, Begründung und Quellen (aufklappbar). */
function PlanWarum({ plan }) {
  const zeilen = useMemo(() => P.muskelZeilen(plan), [plan]);
  const gruende = useMemo(() => P.begruendung(plan), [plan]);
  return html`<details class="karte tplan-warum">
    <summary><strong>🔬 Warum sieht der Plan so aus?</strong><br /><span class="klein">${gruende[0]}</span></summary>
    <p class="klein stark-farbe">Sätze pro Woche je Muskel</p>
    ${zeilen.map((z) => html`<div class="reihe-text" key=${z.muskel}>
      <span class="klein">${Muskel[z.muskel].titel}</span>
      <span class=${'klein' + (z.saetze < z.ziel * 0.75 ? ' tplan-wenig' : z.saetze > z.bis ? ' leise' : '')}>${satzText(z.saetze)} · Ziel ${satzText(z.ziel)}, sinnvoll bis ${satzText(z.bis)}</span>
    </div>`)}
    ${gruende.slice(1).map((g, i) => html`<p class="klein" key=${i}>${g}</p>`)}
    <p class="klein stark-farbe">Quellen</p>
    ${P.QUELLEN.map((q) => html`<p class="klein leise" key=${q}>• ${q}</p>`)}
  </details>`;
}

function PlanAnsicht({ vm }) {
  const plan = vm.plan;
  const [loeschen, setLoeschen] = useState(false);
  const heute = P.wochentag(Date.now());
  return html`
    <${Page} titel="Trainingsplan" zurueck=${() => history.back()}
      aktionen=${html`<button class="knopf text" onClick=${() => vm.oeffnen({ typ: 'planFragen' })}>Ändern</button>`}>
      <h2 class="zwischen">${plan.name}</h2>
      <${Klein} leise>${plan.wunsch.minuten} min · ${P.Ausstattung[plan.wunsch.ausstattung].titel}${plan.wunsch.vorlieben?.length ? ', am liebsten ' + plan.wunsch.vorlieben.map((v) => P.Vorliebe[v].titel).join(', ') : ''}. Bewusst statt mehr: so viele Sätze wie sinnvoll, nicht so viele wie in die Zeit passen. Die Morgen-Erinnerung gibt es in der Android-App; hier steht die Zusammenfassung oben im Tab Training.<//>
      <${PlanWarum} plan=${plan} />
      ${plan.tage.map((t, i) => html`
        <section class=${'karte' + (t.wochentag === heute ? ' laeuft' : '')} key=${i + '-' + t.wochentag}>
          <div class="reihe-text"><span class="klein stark-farbe">${P.WOCHENTAGE_LANG[t.wochentag - 1]}${t.wochentag === heute ? ' · heute' : ''}</span><span class="klein">ca. ${P.dauerMinuten(t)} min</span></div>
          <h2>${t.name}</h2>
          ${t.uebungen.map((p, j) => {
            const u = vm.uebungen[p.uebungId];
            if (!u) return null;
            return html`<div class="zeile-uebung mit-bild tplan-zeile" key=${j}>
              <${FigurBild} uebung=${u} klein />
              <button class="zeile-text" onClick=${() => vm.oeffnen({ typ: 'uebung', id: u.id })}>
                <span>${u.name}</span>
                <span class="klein leise">${P.vorgabe(p)}${p.pauseSek > 0 ? ` · Pause ${Format.dauer(p.pauseSek)}` : ''}</span>
                ${P.anstrengung(p) && html`<span class="klein leise">💪 ${P.anstrengung(p)}</span>`}
              </button>
              <button class="knopf text" aria-label="Übung tauschen" onClick=${() => vm.planTauschen(i, j)}>↻</button>
            </div>`;
          })}
          ${!vm.s.laufend && html`<${Knopf} art="umriss" klasse="flach" onClick=${() => vm.trainingAusPlan(t)}>▶ Dieses Training starten<//>`}
        </section>`)}
      <div class="reihe">
        <${Knopf} art="umriss" klasse="flach" onClick=${() => vm.planMischen()}>🔀 Neu mischen<//>
        <${Knopf} art="umriss" klasse="flach gefahr" onClick=${() => setLoeschen(true)}>Plan löschen<//>
      </div>
    <//>
    ${loeschen && html`<${Dialog} text="Trainingsplan löschen? Deine Trainings bleiben erhalten." jaText="Löschen"
      ja=${() => { setLoeschen(false); vm.planLoeschen(); }} nein=${() => setLoeschen(false)} />`}`;
}
