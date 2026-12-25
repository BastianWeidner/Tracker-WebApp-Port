// Reiter „Mobil“: Aufwärmen, Dehnen und Stabilisierung mit Haltetimer (Port von ui/MobilScreens.kt der Android-App).
import { useState, useMemo } from '../vendor/preact-htm.js';
import * as M from './mobil-logik.js';
import { Format, anzahl, Muskel } from './training-logik.js';
import { FigurBild } from './figuren.js';
import FIGUREN from './figuren-daten.js';
import { html, Page, Abschnitt, Klein, Leer, Knopf, Eingabe, Zaehler, Chip, Chips, Dialog, Schalter, useWachBleiben } from './teile.js';

const neueId = () => (crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2) + Date.now()).replace(/-/g, '').slice(0, 16);

export const mobilDauer = (r) => `ca. ${Math.max(1, Math.floor((M.dauer(r) + 30) / 60))} min`;
const zeitText = (e) => {
  const u = M.uebung(e.uebungId);
  return u ? `${M.sek(e)} s${u.seiten ? ' je Seite' : ''}` : '';
};
const geraetText = (u) => (u.geraet === 'OHNE' ? '' : ' · ' + M.MobilGeraet[u.geraet].titel);
const muskelnText = (u) => u.muskeln.map((m) => Muskel[m].titel).join(', ');
const artKurz = (a) => M.MobilArt[a].titel.replace('Stabilisierung', 'Stabi');

// ---------- Ton ----------

let audio = null;
/** Ton freischalten: Safari spielt nur nach einer Berührung, darum beim Starten aufrufen. */
function tonBereit() {
  try { audio ??= new (window.AudioContext || window.webkitAudioContext)(); audio.resume?.(); } catch { /* ohne Ton */ }
}
function ton(freq, sek, mal = 1) {
  try {
    tonBereit();
    for (let i = 0; i < mal; i++) {
      const t0 = audio.currentTime + i * (sek + 0.12);
      const o = audio.createOscillator(), g = audio.createGain();
      o.frequency.value = freq;
      g.gain.setValueAtTime(0.25, t0);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + sek);
      o.connect(g).connect(audio.destination);
      o.start(t0);
      o.stop(t0 + sek);
    }
  } catch { /* ohne Ton */ }
}

// ---------- Aktionen (werden in das vm der Trainings-App gemischt) ----------

/** Haltetimer und eigene Abläufe. ui.mobilLauf = { routine, schritte, index, endetUm, restMs, start }. */
export function mobilAktionen({ standRef, uiRef, aendern, upd, vm }) {
  const lauf = () => uiRef.current.mobilLauf;
  const piep = (schritt) => {
    if (!standRef.current.einstellungen.mobilTon) return;
    if (schritt.vorbereitung) ton(660, 0.15); else ton(880, 0.4);
    navigator.vibrate?.(schritt.vorbereitung ? 80 : [120, 60, 120]);
  };
  /** Geschaffte Übungen als Einheit speichern; gibt die Meldung zurück (oder null). */
  const merken = (l, bis) => {
    const g = M.geschafft(l.schritte, bis);
    if (!g.length) return null;
    const e = { id: neueId(), name: l.routine.name, art: l.routine.art, start: l.start, dauerSek: Math.round((Date.now() - l.start) / 1000), uebungen: g };
    aendern((x) => ({ ...x, mobil: [...(x.mobil || []), e].sort((a, b) => a.start - b.start) }));
    const art = M.MobilArt[l.routine.art];
    return `${art.symbol} ${art.titel} geschafft: ${anzahl(g.length, 'Übung', 'Übungen')} in ${Format.dauer(e.dauerSek)}.` +
      (l.routine.art === 'AUFWAERMEN' && standRef.current.laufend ? '\n\nJetzt kann das Training losgehen 💪' : '');
  };
  const a = {
    mobilStarten(r) {
      const sch = M.schritte(r);
      if (!sch.length) { vm.meldung('Der Ablauf hat noch keine Übungen.'); return; }
      tonBereit();
      const j = Date.now();
      upd(() => ({ mobilLauf: { routine: r, schritte: sch, index: 0, endetUm: j + sch[0].sek * 1000, restMs: null, start: j } }));
      vm.oeffnen({ typ: 'mobilLauf' });
      piep(sch[0]);
    },
    mobilSchritt(i) {
      const l = lauf();
      if (!l) return;
      if (i >= l.schritte.length) { a.mobilBeenden(true, true); return; }
      const ziel = Math.max(0, i);
      const s = l.schritte[ziel];
      const j = Date.now();
      upd((u) => ({ mobilLauf: u.mobilLauf && { ...u.mobilLauf, index: ziel, endetUm: j + s.sek * 1000, restMs: u.mobilLauf.restMs != null ? s.sek * 1000 : null } }));
      piep(s);
    },
    /** Vom Uhrtakt: Schritt zu Ende → nächster. */
    mobilTick() {
      const l = lauf();
      if (l && l.restMs == null && Date.now() >= l.endetUm) a.mobilSchritt(l.index + 1);
    },
    mobilVor() {
      const l = lauf();
      if (!l) return;
      let j = l.index + 1;
      while (j < l.schritte.length && l.schritte[j].vorbereitung) j++;
      a.mobilSchritt(j);
    },
    mobilZurueckSchritt() {
      const l = lauf();
      if (!l) return;
      let j = l.index - 1;
      while (j > 0 && l.schritte[j].vorbereitung) j--;
      a.mobilSchritt(Math.max(0, j));
    },
    mobilPause() {
      const j = Date.now();
      upd((u) => {
        const l = u.mobilLauf;
        if (!l) return {};
        return { mobilLauf: l.restMs == null ? { ...l, restMs: Math.max(0, l.endetUm - j) } : { ...l, endetUm: j + l.restMs, restMs: null } };
      });
    },
    mobilZeit(sek) {
      const j = Date.now();
      upd((u) => {
        const l = u.mobilLauf;
        if (!l) return {};
        return { mobilLauf: l.restMs != null ? { ...l, restMs: Math.max(1000, l.restMs + sek * 1000) } : { ...l, endetUm: Math.max(l.endetUm + sek * 1000, j + 1000) } };
      });
    },
    /** Timer beenden; speichern: geschaffte Übungen merken. Geht zurück dorthin, wo gestartet wurde. */
    mobilBeenden(speichern, fertig = false) {
      const l = lauf();
      if (!l) return;
      const text = speichern ? merken(l, fertig ? l.schritte.length : l.index) : null;
      if (fertig && standRef.current.einstellungen.mobilTon) { ton(990, 0.25, 3); navigator.vibrate?.([200, 100, 200, 100, 200]); }
      uiRef.current = { ...uiRef.current, mobilLauf: null };
      upd(() => ({ mobilLauf: null, meldung: text }));
      const st = uiRef.current.stapel;
      if (st[st.length - 1]?.typ === 'mobilLauf') history.back();
    },
    /** Zurück-Geste mitten im Timer: Geschafftes speichern (wie „Fertig, bis hier speichern“). */
    mobilAbbruch(l) {
      const text = merken(l, l.index);
      upd(() => ({ mobilAbbruch: null, meldung: text }));
    },
    mobilEinheitLoeschen: (id) => aendern((x) => ({ ...x, mobil: x.mobil.filter((m) => m.id !== id) })),
    mobilMischen: (schluessel) => upd((u) => ({ mischen: { ...u.mischen, [schluessel]: (u.mischen?.[schluessel] || 0) + 1 } })),
    mobilNein: (schluessel) => upd((u) => ({ mobilNein: { ...u.mobilNein, [schluessel]: true } })),
    neueRoutineId: () => 'e:' + neueId().slice(0, 8),
    routineSpeichern(r) {
      if (!r.name.trim() || !r.eintraege.length) return;
      aendern((x) => ({ ...x, routinen: [...(x.routinen || []).filter((y) => y.id !== r.id), r] }));
      // Formular schließen, Ablauf zeigen
      upd((u) => ({ stapel: [...u.stapel.slice(0, -1).filter((s) => !(s.typ === 'mobilDetail' && s.routine.id === r.id)), { typ: 'mobilDetail', routine: r }] }));
    },
    routineLoeschen(id) {
      aendern((x) => ({ ...x, routinen: (x.routinen || []).filter((y) => y.id !== id) }));
      history.back();
    },
  };
  return a;
}

// ---------- Vorschläge ----------

/** Passender, täglich wechselnder Vorschlag; „Mischen“ stellt neu zusammen (bleibt beim Zurückkommen gleich). */
function usePassend(art, w, vm) {
  const schluessel = `${art}-${w?.id || ''}`;
  const mischen = vm.ui.mischen?.[schluessel] || 0;
  const tag = M.epochTag(vm.ui.jetzt);
  const s = vm.s;
  const r = useMemo(() => M.passend(art, M.kontext(art, w, s, vm.uebungen, vm.ui.jetzt, mischen)),
    [art, w?.bloecke.map((b) => b.uebungId).join(), mischen, (s.einstellungen.mobilGeraete || []).join(), s.plan, (s.mobil || []).length, tag]);
  return [r, () => vm.mobilMischen(schluessel)];
}

function VorschlagKarte({ titel, r, vm, nein, mischen, hinweis }) {
  const namen = r.eintraege.map((e) => M.uebung(e.uebungId)?.name).filter(Boolean).join(', ');
  return html`
    <div class="karte mobil-vorschlag">
      <button class="mobil-vorschlag-kopf" onClick=${() => vm.oeffnen({ typ: 'mobilDetail', routine: r })}>
        <strong>${titel}</strong>
        <span>${r.name} · ${anzahl(r.eintraege.length, 'Übung', 'Übungen')} · ${mobilDauer(r)}</span>
        <span class="klein leise zwei-zeilen">${namen}</span>
        ${hinweis && html`<span class="klein">💡 ${hinweis}</span>`}
      </button>
      <div class="reihe-text">
        <button class="knopf text" onClick=${mischen}>🔀 Mischen</button>
        <span class="mobil-luecke"></span>
        <button class="knopf text" onClick=${nein}>Nein danke</button>
        <button class="knopf text stark" onClick=${() => vm.mobilStarten(r)}>▶ Starten</button>
      </div>
    </div>`;
}

/** Im laufenden Training vor dem ersten Satz: „Erst aufwärmen?“ */
export function AufwaermenVorschlag({ w, vm }) {
  const e = vm.s.einstellungen;
  const [r, mischen] = usePassend('AUFWAERMEN', w, vm);
  const key = `auf-${w.id}`;
  if (vm.ui.mobilNein?.[key] || !e.mobilTab || !e.mobilVorschlag) return null;
  if (w.bloecke.some((b) => b.saetze.some((x) => x.erledigt)) || M.aufgewaermt(vm.s.mobil || [], w.start)) return null;
  return html`<${VorschlagKarte} titel="🔥 Erst aufwärmen?" r=${r} vm=${vm} mischen=${mischen}
    hinweis="Danach 1–2 leichte Sätze der ersten Übung, das wärmt am gezieltesten auf." nein=${() => vm.mobilNein(key)} />`;
}

/** Nach dem Training (bis 3 Stunden, wenn noch nicht gedehnt): „Jetzt dehnen?“ */
export function DehnenVorschlag({ w, vm }) {
  const e = vm.s.einstellungen;
  const [r, mischen] = usePassend('DEHNEN', w, vm);
  const key = `dehn-${w.id}`;
  const ende = w.start + w.dauerSek * 1000;
  if (vm.ui.mobilNein?.[key] || !e.mobilTab || !e.mobilVorschlag) return null;
  if (vm.ui.jetzt - ende > 3 * 3_600_000 || vm.ui.jetzt < w.start || M.gedehnt(vm.s.mobil || [], ende)) return null;
  return html`<${VorschlagKarte} titel="🧘 Jetzt dehnen?" r=${r} vm=${vm} mischen=${mischen} nein=${() => vm.mobilNein(key)} />`;
}

// ---------- Bilder ----------

export function MobilFigur({ u, animiert = true, klein = false }) {
  const f = M.figur(u.id);
  if (!f || !FIGUREN.muster[f.muster]) return null;
  return html`<${FigurBild} uebung=${u} wahl=${{ muster: FIGUREN.muster[f.muster], geraet: f.geraet }} teile=${M.teile(u)} animiert=${animiert} klein=${klein} />`;
}

// ---------- Reiter ----------

function RoutineKarte({ r, zusatz, hervor, mischen, vm }) {
  const ger = M.geraete(r);
  return html`
    <div class=${'karte mobil-routine' + (hervor ? ' hervor' : '')}>
      <button class="mobil-routine-text" onClick=${() => vm.oeffnen({ typ: 'mobilDetail', routine: r })}>
        ${zusatz && html`<span class="klein stark-farbe">${zusatz}</span>`}
        <strong>${M.MobilArt[r.art].symbol} ${r.name}</strong>
        <span class="klein leise">${[anzahl(r.eintraege.length, 'Übung', 'Übungen'), r.runden > 1 && `${r.runden} Runden`, mobilDauer(r), ger.length && ger.map((g) => M.MobilGeraet[g].titel).join(', ')].filter(Boolean).join(' · ')}</span>
      </button>
      ${mischen && html`<button class="knopf text" onClick=${mischen} aria-label="Neu mischen">🔀</button>`}
      <button class="knopf text stark-farbe mobil-play" onClick=${() => vm.oeffnen({ typ: 'mobilDetail', routine: r })} aria-label="Ansehen und starten">▶</button>
    </div>`;
}

function PassendKarte({ art, vm, laufend, eben }) {
  const w = art === 'AUFWAERMEN' ? laufend : art === 'DEHNEN' ? eben : null;
  const [r, mischen] = usePassend(art, w, vm);
  const s = vm.s;
  const zusatz = w && w === laufend ? 'Passend zum laufenden Training'
    : w ? 'Passend zum Training eben'
      : art !== 'STABI' && vm.plan && M.kontext(art, null, s, vm.uebungen, vm.ui.jetzt).muskeln.length ? 'Gemischt für den heutigen Plantag' : 'Heute gemischt';
  return html`<${RoutineKarte} r=${r} zusatz=${zusatz} hervor mischen=${mischen} vm=${vm} />`;
}

function montag(ms) {
  const d = new Date(ms);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d.getTime();
}

export function MobilTab({ vm }) {
  const { s, ui } = vm;
  const e = s.einstellungen;
  const mobil = s.mobil || [];
  const woche = M.zaehlen(mobil, montag(ui.jetzt), Infinity);
  const stabi = woche.STABI || 0;
  const laufend = s.laufend;
  const letztes = s.workouts[s.workouts.length - 1];
  const eben = !laufend && letztes && ui.jetzt - (letztes.start + letztes.dauerSek * 1000) >= 0 && ui.jetzt - (letztes.start + letztes.dauerSek * 1000) <= 3 * 3_600_000
    && !M.gedehnt(mobil, letztes.start + letztes.dauerSek * 1000) ? letztes : null;
  const zuletzt = [...mobil].sort((a, b) => b.start - a.start).slice(0, 15);
  return html`
    <${Page} titel="Aufwärmen, Dehnen, Stabi">
      <div class="karte">
        <h2>Diese Woche</h2>
        <div class="mobil-woche">
          ${M.MOBIL_ARTEN.map((a) => html`<div><span class="gross-wert">${M.MobilArt[a].symbol} ${woche[a] || 0}</span><span class="klein">${M.MobilArt[a].titel}</span></div>`)}
        </div>
        <p>Stabi-Ziel: ${stabi} von ${e.stabiZiel}${stabi >= e.stabiZiel ? ' ✓' : ''}</p>
        <div class="mobil-balken"><div style=${{ width: `${Math.min(100, (100 * stabi) / Math.max(1, e.stabiZiel))}%` }}></div></div>
      </div>
      ${M.MOBIL_ARTEN.map((a) => html`
        <h3 class="zwischen">${M.MobilArt[a].symbol} ${M.MobilArt[a].titel} · ${M.MobilArt[a].kurz}</h3>
        <${PassendKarte} art=${a} vm=${vm} laufend=${laufend} eben=${eben} />
        ${M.ROUTINEN.filter((r) => r.art === a).map((r) => html`<${RoutineKarte} key=${r.id} r=${M.anpassen(r, e.mobilGeraete)} vm=${vm} />`)}
        ${(s.routinen || []).filter((r) => r.art === a).map((r) => html`<${RoutineKarte} key=${r.id} r=${r} zusatz="eigener Ablauf" vm=${vm} />`)}
      `)}
      <${Knopf} art="umriss" onClick=${() => vm.oeffnen({ typ: 'mobilForm', vorlage: null })}>+ Eigenen Ablauf zusammenstellen<//>
      <h3 class="zwischen">Zuletzt</h3>
      ${!zuletzt.length && html`<${Leer}>Noch nichts erledigt. Such dir oben einen Ablauf aus, der Timer führt dich durch.<//>`}
      ${zuletzt.map((m) => html`<div class="reihe-text mobil-zuletzt" key=${m.id}>
        <span><span>${M.MobilArt[m.art].symbol} ${m.name}</span><br />
          <span class="klein leise">${Format.datum(m.start)}, ${Format.uhrzeit(m.start)} · ${anzahl(m.uebungen.length, 'Übung', 'Übungen')} · ${Format.dauer(m.dauerSek)}</span></span>
        <button class="knopf text" onClick=${() => vm.mobilEinheitLoeschen(m.id)} aria-label="Löschen">✕</button>
      </div>`)}
      <${Klein} leise>Ausblenden lässt sich dieser Reiter unter Daten → Einstellungen.<//>
    <//>`;
}

// ---------- Ablauf ansehen ----------

export function MobilDetail({ vm, routine }) {
  const eigen = routine.id.startsWith('e:');
  const [runden, setRunden] = useState(Math.min(5, Math.max(1, routine.runden)));
  const [loeschen, setLoeschen] = useState(false);
  const r = { ...routine, runden };
  return html`
    <${Page} titel=${routine.name} zurueck=${() => history.back()}
      unten=${html`<${Knopf} onClick=${() => vm.mobilStarten(r)}>▶ Starten (${mobilDauer(r)})<//>
        <div class="reihe">
          <${Knopf} art="umriss" onClick=${() => vm.oeffnen({ typ: 'mobilForm', vorlage: eigen ? routine : { ...routine, id: vm.neueRoutineId(), name: routine.name + ' (eigen)' } })}>${eigen ? 'Bearbeiten' : 'Anpassen'}<//>
          ${eigen && html`<${Knopf} art="umriss" onClick=${() => setLoeschen(true)}>Löschen<//>`}
        </div>`}>
      <p>${M.MobilArt[routine.art].symbol} ${M.MobilArt[routine.art].titel} · ${anzahl(routine.eintraege.length, 'Übung', 'Übungen')}</p>
      <${Zaehler} label="Runden" wert=${runden} minus=${() => setRunden(Math.max(1, runden - 1))} plus=${() => setRunden(Math.min(5, runden + 1))} minusAn=${runden > 1} plusAn=${runden < 5} />
      <${Klein} leise>Vor jeder Übung ${M.VORBEREITUNG_SEK} s zum Hinlegen, bei „je Seite“ erst links, dann nach ${M.SEITENWECHSEL_SEK} s rechts.${vm.s.einstellungen.mobilTon ? ' Ein Ton meldet jeden Wechsel.' : ''}<//>
      ${routine.eintraege.map((e, i) => {
        const u = M.uebung(e.uebungId);
        if (!u) return null;
        return html`<div class="mobil-uebung" key=${i}>
          <${MobilFigur} u=${u} klein />
          <div>
            <div class="reihe-text"><strong>${i + 1}. ${u.name}</strong><span class="stark-farbe mobil-zeit">${zeitText(e)}</span></div>
            <p class="klein">${u.anleitung}${u.hinweis ? ` (${u.hinweis})` : ''}</p>
            ${u.muskeln.length > 0 && html`<p class="klein leise">${muskelnText(u)}${geraetText(u)}</p>`}
          </div>
        </div>`;
      })}
      <${Klein} leise>Sanft bleiben: Dehnen zieht, tut aber nicht weh. Bei Schmerzen abbrechen.<//>
      ${loeschen && html`<${Dialog} text=${`Eigenen Ablauf „${routine.name}“ löschen?`} jaText="Löschen" ja=${() => { setLoeschen(false); vm.routineLoeschen(routine.id); }} nein=${() => setLoeschen(false)} />`}
    <//>`;
}

// ---------- Haltetimer ----------

export function MobilLauf({ vm }) {
  const l = vm.ui.mobilLauf;
  const [abbrechen, setAbbrechen] = useState(false);
  useWachBleiben(!!l);
  if (!l) return null;
  const schritt = l.schritte[l.index];
  if (!schritt) return null;
  const u = M.uebung(schritt.uebungId);
  const rest = l.restMs ?? Math.max(0, l.endetUm - vm.ui.jetzt);
  const restSek = Math.ceil(rest / 1000);
  const nr = l.routine.eintraege.findIndex((e) => e.uebungId === schritt.uebungId) + 1;
  const naechste = l.schritte.slice(l.index + 1).find((x) => !x.vorbereitung && x.uebungId !== schritt.uebungId);
  const art = M.MobilArt[l.routine.art];
  const kopf = schritt.rundenPause ? `Kurz durchatmen, gleich Runde ${schritt.runde}:`
    : schritt.vorbereitung && schritt.seite ? 'Seite wechseln'
      : schritt.vorbereitung ? 'Gleich:'
        : schritt.seite ? `${art.symbol} ${schritt.seite[0].toUpperCase()}${schritt.seite.slice(1)}` : art.symbol;
  return html`
    <${Page} titel=${l.routine.name} zurueck=${() => setAbbrechen(true)}
      unten=${html`<div class="reihe mobil-steuer">
          <${Knopf} art="umriss" onClick=${vm.mobilZurueckSchritt}>⏮<//>
          <${Knopf} onClick=${vm.mobilPause}>${l.restMs != null ? '▶ Weiter' : '⏸ Pause'}<//>
          <${Knopf} art="umriss" onClick=${vm.mobilVor}>⏭<//>
        </div>
        <${Knopf} art="umriss" onClick=${() => vm.mobilBeenden(true)}>Fertig, bis hier speichern<//>`}>
      <div class="mobil-lauf">
        <p class="leise">${[`Übung ${nr} von ${l.routine.eintraege.length}`, l.routine.runden > 1 && `Runde ${schritt.runde} von ${l.routine.runden}`].filter(Boolean).join(' · ')}</p>
        <div class="mobil-balken"><div style=${{ width: `${(100 * l.index) / l.schritte.length}%` }}></div></div>
        <p class=${'mobil-kopf' + (schritt.vorbereitung ? ' leise' : ' stark-farbe')}>${kopf}</p>
        <h2>${u?.name || '?'}</h2>
        ${u && html`<div class="mobil-gross"><${MobilFigur} u=${u} /></div>`}
        <div class=${'mobil-uhr' + (schritt.vorbereitung ? ' leise' : '')}>${restSek >= 60 ? `${Math.floor(restSek / 60)}:${String(restSek % 60).padStart(2, '0')}` : restSek}</div>
        ${l.restMs != null && html`<p class="mobil-pausiert">Pausiert</p>`}
        <div class="reihe-text mobil-plusminus">
          <button class="knopf text" onClick=${() => vm.mobilZeit(-10)}>−10 s</button>
          <button class="knopf text" onClick=${() => vm.mobilZeit(10)}>+10 s</button>
        </div>
        ${u && html`<p>${u.anleitung}</p>${u.hinweis && html`<p class="klein leise">${u.hinweis}</p>`}`}
        ${naechste && html`<p class="klein leise">Danach: ${M.uebung(naechste.uebungId)?.name}</p>`}
      </div>
      ${abbrechen && html`<${Dialog} text="Einheit beenden? Geschaffte Übungen kannst du speichern." neinText="Weitermachen" nein=${() => setAbbrechen(false)}
        jaText="Speichern" ja=${() => { setAbbrechen(false); vm.mobilBeenden(true); }}>
        <button class="knopf text" onClick=${() => { setAbbrechen(false); vm.mobilBeenden(false); }}>Verwerfen</button>
      <//>`}
    <//>`;
}

// ---------- Eigener Ablauf ----------

export function MobilForm({ vm, vorlage }) {
  const [name, setName] = useState(vorlage?.name || '');
  const [art, setArt] = useState(vorlage?.art || 'STABI');
  const [runden, setRunden] = useState(vorlage?.runden || 1);
  const [eintraege, setEintraege] = useState(vorlage?.eintraege || []);
  const [filter, setFilter] = useState(vorlage?.art || 'STABI');
  const [id] = useState(() => vorlage?.id || vm.neueRoutineId());
  const fertig = name.trim() && eintraege.length;
  const bearbeiten = vorlage?.id?.startsWith('e:') && (vm.s.routinen || []).some((r) => r.id === vorlage.id);
  const aendernBei = (i, f) => setEintraege(eintraege.map((x, j) => (j === i ? f(x) : x)));
  return html`
    <${Page} titel=${bearbeiten ? 'Ablauf bearbeiten' : 'Eigener Ablauf'} zurueck=${() => history.back()}
      unten=${html`<${Knopf} deaktiviert=${!fertig} onClick=${() => vm.routineSpeichern({ id, name: name.trim(), art, eintraege, runden, rundenPauseSek: 30 })}>Speichern<//>`}>
      <${Eingabe} label="Name" wert=${name} onInput=${setName} pflicht />
      <h3 class="zwischen">Art</h3>
      <${Chips}>${M.MOBIL_ARTEN.map((a) => html`<${Chip} an=${art === a} onClick=${() => setArt(a)}>${M.MobilArt[a].symbol} ${artKurz(a)}<//>`)}<//>
      <${Zaehler} label="Runden" wert=${runden} minus=${() => setRunden(Math.max(1, runden - 1))} plus=${() => setRunden(Math.min(5, runden + 1))} minusAn=${runden > 1} plusAn=${runden < 5} />
      <${Abschnitt} titel=${`Ablauf (${eintraege.length}) · ${mobilDauer({ eintraege, runden, rundenPauseSek: 30 })}`}>
        ${!eintraege.length && html`<${Klein} leise>Unten Übungen antippen, um sie hinzuzufügen.<//>`}
        ${eintraege.map((e, i) => {
          const u = M.uebung(e.uebungId);
          if (!u) return null;
          return html`<div class="mobil-form-zeile" key=${i + e.uebungId}>
            <span>${i + 1}. ${u.name}</span>
            <button class="knopf text" onClick=${() => aendernBei(i, (x) => ({ ...x, sek: Math.max(10, M.sek(x) - 5) }))} aria-label="kürzer">−</button>
            <span class="klein">${M.sek(e)} s</span>
            <button class="knopf text" onClick=${() => aendernBei(i, (x) => ({ ...x, sek: Math.min(300, M.sek(x) + 5) }))} aria-label="länger">+</button>
            <button class="knopf text" disabled=${i === 0} onClick=${() => { const n = [...eintraege]; n.splice(i - 1, 0, n.splice(i, 1)[0]); setEintraege(n); }} aria-label="nach oben">↑</button>
            <button class="knopf text" onClick=${() => setEintraege(eintraege.filter((_, j) => j !== i))} aria-label="entfernen">✕</button>
          </div>`;
        })}
      <//>
      <h3 class="zwischen">Übungen hinzufügen</h3>
      <${Chips}>
        <${Chip} an=${filter == null} onClick=${() => setFilter(null)}>Alle<//>
        ${M.MOBIL_ARTEN.map((a) => html`<${Chip} an=${filter === a} onClick=${() => setFilter(a)}>${M.MobilArt[a].symbol} ${artKurz(a)}<//>`)}
      <//>
      ${M.UEBUNGEN.filter((u) => filter == null || u.art === filter).map((u) => {
        const drin = eintraege.some((x) => x.uebungId === u.id);
        return html`<label class="mobil-wahl" key=${u.id}>
          <input type="checkbox" checked=${drin} onChange=${() => setEintraege(drin ? eintraege.filter((x) => x.uebungId !== u.id) : [...eintraege, { uebungId: u.id }])} />
          <span><span>${M.MobilArt[u.art].symbol} ${u.name}</span><br />
            <span class="klein leise">${u.sek} s${u.seiten ? ' je Seite' : ''}${u.muskeln.length ? ' · ' + muskelnText(u) : ''}${geraetText(u)}</span></span>
        </label>`;
      })}
    <//>`;
}

// ---------- Einstellungen ----------

export function MobilEinstellungen({ vm }) {
  const e = vm.s.einstellungen;
  const E = (f) => vm.einstellungen((x) => f(x));
  const ger = e.mobilGeraete || [];
  return html`
    <${Abschnitt} titel="Aufwärmen, Dehnen & Stabi">
      <${Schalter} label="Reiter „Mobil“ zeigen" an=${e.mobilTab} onWechsel=${(an) => E(() => ({ mobilTab: an }))}
        hilfe="Abläufe mit Haltetimer für Aufwärmen, Dehnen und Stabilisierung. Aus: Reiter und Vorschläge verschwinden, erledigte Einheiten bleiben gespeichert." />
      ${e.mobilTab && html`
        <${Schalter} label="Im Training vorschlagen" an=${e.mobilVorschlag} onWechsel=${(an) => E(() => ({ mobilVorschlag: an }))}
          hilfe="Vor dem ersten Satz „Erst aufwärmen?“, nach dem Training „Jetzt dehnen?“, passend zu den Muskeln." />
        <${Schalter} label="Ton beim Wechsel" an=${e.mobilTon} onWechsel=${(an) => E(() => ({ mobilTon: an }))} />
        <${Zaehler} label="Stabi-Ziel je Woche" wert=${e.stabiZiel + '×'} minus=${() => E((x) => ({ stabiZiel: Math.max(1, x.stabiZiel - 1) }))}
          plus=${() => E((x) => ({ stabiZiel: Math.min(7, x.stabiZiel + 1) }))} minusAn=${e.stabiZiel > 1} plusAn=${e.stabiZiel < 7} />
        <h3 class="zwischen">Was hab ich da?</h3>
        <${Chips}>${M.WAEHLBARE_GERAETE.map((g) => html`<${Chip} an=${ger.includes(g)}
          onClick=${() => E((x) => ({ mobilGeraete: (x.mobilGeraete || []).includes(g) ? x.mobilGeraete.filter((y) => y !== g) : [...(x.mobilGeraete || []), g] }))}>${M.MobilGeraet[g].titel}<//>`)}<//>
        <${Klein}>Vorschläge nehmen nur Übungen ohne Gerät, mit Wand oder mit dem, was hier angehakt ist. In fertigen Abläufen wird Fehlendes durch Ähnliches ersetzt.<//>`}
    <//>`;
}
