/* ============================================================
   Pult. — Einstellungen
   ------------------------------------------------------------
   Eine Seite mit Unterseiten (route.setPage). Breit: links die Liste,
   rechts der Inhalt. Schmal: erst die Liste, dann die Unterseite.

   Jede Einstellung wird sofort gespeichert (kein Speichern-Knopf), damit
   nichts verloren geht, wenn man die Seite einfach verlässt.

   Wird vor pult.js geladen: hier stehen nur Definitionen.
   ============================================================ */
'use strict';

const SET_PAGES = [
  { key: 'schuljahr',   title: 'Schuljahr',        sub: 'Ferien, Zeugniskonferenz, Halbjahr' },
  { key: 'stundenplan', title: 'Stundenplan',      sub: 'Rhythmus und Stundenzeiten' },
  { key: 'darstellung', title: 'Darstellung',      sub: 'Hell/Dunkel, Notentabelle, Planung' },
  { key: 'noten',       title: 'Noten',            sub: 'Kategorien, Bewertungsbögen, Vorgaben' },
  { key: 'raster',      title: 'Bewertungsraster', sub: 'Vorlagen für Einschätzungen' },
  { key: 'sicherheit',  title: 'Sicherheit',       sub: 'App-Sperre' },
  { key: 'daten',       title: 'Daten',            sub: 'Backup, Sicherungsstände, Speicher' },
  { key: 'ueber',       title: 'Über Pult.',       sub: 'Version, Updates, Datenschutz, Lizenz' },
];

/* Vorgaben für neue Kurse */
function courseDefaults() {
  const d = Object.assign({ scale: 'punkte', weightWritten: 40, weightHY1: 30 }, data.meta.courseDefaults || {});
  /* Gewichte je Kategorie; ältere Vorgaben kennen nur „% schriftlich" */
  const cw = Object.assign({}, d.catWeights || {});
  if (cw.schriftlich == null && cw.muendlich == null) { cw.schriftlich = d.weightWritten; cw.muendlich = 100 - d.weightWritten; }
  d.catWeights = cw;
  return d;
}

function renderSettings() {
  if (route.setPage === 'kategorien') route.setPage = 'noten';   // frühere Seite „Notenkategorien"
  const page = SET_PAGES.some(p => p.key === route.setPage) ? route.setPage : null;
  const shown = page || 'schuljahr';
  const nav = SET_PAGES.map(p => {
    const dot = p.key === 'ueber' && updateInfo ? '<span class="upd-dot"></span>' : '';
    const warn = p.key === 'daten' && backupIsOverdue() ? '<span class="upd-dot warn"></span>' : '';
    return `<button class="set-nav-item ${p.key === shown ? 'active' : ''}" data-sp="${p.key}">
      <span><b>${p.title}${dot}${warn}</b><small>${p.sub}</small></span><span class="set-nav-chev">›</span></button>`;
  }).join('');
  const meta = SET_PAGES.find(p => p.key === shown);

  app().innerHTML = `
    <div class="page-head"><div><h1>Einstellungen</h1></div></div>
    <div class="set-layout ${page ? 'has-page' : 'no-page'}">
      <nav class="set-nav" aria-label="Bereiche">${nav}</nav>
      <div class="set-content ${shown === 'raster' ? 'wide' : ''}">
        <button class="set-back" id="setBack">‹ Alle Einstellungen</button>
        <h2 class="set-title">${meta.title}</h2>
        <div id="setBody"></div>
      </div>
    </div>`;

  app().querySelectorAll('[data-sp]').forEach(b => b.onclick = () => go({ name: 'settings', setPage: b.dataset.sp, rasterId: null }));
  document.getElementById('setBack').onclick = () => go({ name: 'settings', setPage: null });

  const body = document.getElementById('setBody');
  ({ schuljahr: setSchuljahr, stundenplan: setStundenplan, darstellung: setDarstellung, noten: setNoten, raster: setRaster,
     sicherheit: setSicherheit, daten: setDaten, ueber: setUeber })[shown](body);
}
const setSaved = () => { save(); toast('Gespeichert.'); };

/* ---------- Schuljahr ---------- */
function setSchuljahr(body) {
  const m = data.meta;
  const today = todayISO();
  const list = freeDays().slice().sort((a, b) => (a.from || '').localeCompare(b.from || ''));
  const past = list.filter(f => (f.to || f.from) < today);
  const nf = nextFerien();
  const rows = list.map(f => {
    const over = (f.to || f.from) < today, now = !over && f.from <= today;
    const n = freeLen(f);
    /* „Ferien" mit nur einem Tag — meist aus dem früheren Feld „Nächster Ferienbeginn" */
    const noEnd = !over && n === 1 && /ferien/i.test(f.label || '') ? '<span class="pl-off">Ende eintragen?</span>' : '';
    const sub = [fmtFreeRange(f), n > 1 ? `${n} Tage` : '', over ? 'vorbei' : now ? 'läuft' : '', nf && nf.id === f.id ? 'Countdown' : '', noEnd].filter(Boolean).join(' · ');
    return `<div class="chip ${over ? 'fd-past' : ''}">
      <div class="chip-main"><b>${esc(f.label || 'Frei')}</b><span>${sub}</span></div>
      <div style="display:flex;gap:8px">
        <button class="btn small" data-fdedit="${f.id}">Ändern</button>
        <button class="btn small danger" data-fddel="${f.id}" aria-label="Löschen">×</button>
      </div></div>`;
  }).join('');
  body.innerHTML = `
    <section class="set-card">
      <h2>Ferien und freie Tage</h2>
      <div class="chip-list">${rows || '<div class="notice">Noch nichts eingetragen.</div>'}</div>
      <div class="set-buttons" style="margin-top:12px">
        <button class="btn small primary" id="fdNew">+ Ferien / freier Tag</button>
        <button class="btn small" id="fdIcs">Aus Kalenderdatei (.ics) …</button>
        ${past.length ? `<button class="btn small" id="fdPast">Vergangene entfernen (${past.length})</button>` : ''}
        <input type="file" id="fdFile" accept=".ics,text/calendar" hidden>
      </div>
      <div class="hint" style="margin-top:8px">An diesen Tagen gibt es keinen Unterricht: Die Planung überspringt sie, der Stundenplan zeigt sie grau. Der Countdown auf der Startseite zählt bis zu den nächsten Ferien (Einträge mit „Ferien“ im Namen oder ab drei Tagen).
        Ferientermine deines Bundeslands gibt es als Kalenderdatei (.ics) z. B. bei schulferien.org.</div>
    </section>
    <section class="set-card">
      <div class="field"><label>Nächste Zeugniskonferenz</label><input id="mZeugnis" type="date" value="${m.zeugnisDatum || ''}"></div>
      <div class="field"><label>Halbjahr beim Öffnen eines Kurses</label>
        ${pdSeg('mHalfYear', [['auto', 'Automatisch'], ['1', '1. Halbjahr'], ['2', '2. Halbjahr']], m.halfYear || 'auto')}
        <div class="hint">Automatisch: das 2. Halbjahr, sobald dort Noten stehen.</div>
      </div>
    </section>`;
  document.getElementById('fdNew').onclick = () => openFreeDayForm(null);
  body.querySelectorAll('[data-fdedit]').forEach(b => b.onclick = () => openFreeDayForm(b.dataset.fdedit));
  body.querySelectorAll('[data-fddel]').forEach(b => b.onclick = () => {
    const f = freeDays().find(x => x.id === b.dataset.fddel); if (!f) return;
    m.freeDays = freeDays().filter(x => x !== f); save(); renderSettings();
    toast(`„${f.label || 'Frei'}“ entfernt.`, { label: 'Rückgängig', fn: () => { m.freeDays.push(f); save(); renderSettings(); } });
  });
  const fp = document.getElementById('fdPast');
  if (fp) fp.onclick = () => {
    const keep = freeDays().filter(f => (f.to || f.from) >= today);
    const removed = freeDays().filter(f => (f.to || f.from) < today);
    m.freeDays = keep; save(); renderSettings();
    toast(`${removed.length} entfernt.`, { label: 'Rückgängig', fn: () => { m.freeDays = m.freeDays.concat(removed); save(); renderSettings(); } });
  };
  const file = document.getElementById('fdFile');
  document.getElementById('fdIcs').onclick = () => file.click();
  file.onchange = () => { const f = file.files[0]; if (f) f.text().then(importFreeDaysICS, () => toast('Die Datei konnte nicht gelesen werden.')); };
  document.getElementById('mZeugnis').onchange = e => { m.zeugnisDatum = e.target.value; setSaved(); };
  pdBindSeg('mHalfYear', v => { m.halfYear = v || 'auto'; setSaved(); });
}

/* Ferien / freien Tag anlegen oder ändern */
function openFreeDayForm(id) {
  const f = id ? freeDays().find(x => x.id === id) : null;
  modal(f ? 'Ferien / freier Tag' : 'Ferien oder freien Tag eintragen', `
    <div class="field"><label>Bezeichnung</label><input id="fdLabel" type="text" value="${esc(f ? f.label : '')}" placeholder="z. B. Herbstferien, Brückentag, Studientag" maxlength="80"></div>
    <div class="row2">
      <div class="field"><label>Von</label><input id="fdFrom" type="date" value="${f ? f.from : ''}"></div>
      <div class="field"><label>Bis (einschließlich)</label><input id="fdTo" type="date" value="${f ? f.to || f.from : ''}"></div>
    </div>
    <div class="hint">Ein einzelner Tag: „Bis“ leer lassen oder gleich „Von“.</div>`, [
    { label: 'Abbrechen', onClick: closeModal },
    { label: 'Speichern', cls: 'primary', onClick: () => {
      const from = val('fdFrom'); let to = val('fdTo') || from;
      if (!from) return toast('Bitte ein Datum angeben.');
      if (to < from) return toast('„Bis“ liegt vor „Von“.');
      const label = val('fdLabel').trim() || (to === from ? 'Freier Tag' : 'Ferien');
      if (f) Object.assign(f, { label, from, to });
      else data.meta.freeDays = freeDays().concat([{ id: uid(), label, from, to }]);
      save(); closeModal(); renderSettings();
    }},
  ]);
  /* „Bis" folgt „Von", solange es leer oder davor ist */
  const fromEl = document.getElementById('fdFrom'), toEl = document.getElementById('fdTo');
  fromEl.addEventListener('change', () => { if (!toEl.value || toEl.value < fromEl.value) toEl.value = fromEl.value; });
  setTimeout(() => { const el = document.getElementById('fdLabel'); if (el && !f) el.focus(); }, 50);
}

/* Ferien aus einer Kalenderdatei: jeder Termin ist ein Kandidat. Vorschau
   mit Häkchen — vorausgewählt ist, was noch nicht vorbei und noch nicht
   eingetragen ist. Ganztägige Termine enden in iCalendar am Folgetag. */
function importFreeDaysICS(text) {
  let evs = [];
  try { evs = parseICS(text); } catch (e) {}
  const prevDay = iso => { const d = new Date(iso + 'T00:00:00'); d.setDate(d.getDate() - 1); return dateToISO(d); };
  const seen = new Set();
  const items = evs.filter(e => e.date).map(e => {
    let to = e.endDate || e.date;
    if (e.endDate && e.endAllDay && e.endDate > e.date) to = prevDay(e.endDate);
    if (to < e.date) to = e.date;
    return { label: String(e.title || 'Ferien').trim().slice(0, 80), from: e.date, to };
  }).filter(x => { const k = `${x.from}|${x.to}|${x.label}`; if (seen.has(k)) return false; seen.add(k); return true; })
    .sort((a, b) => a.from.localeCompare(b.from));
  if (!items.length) return toast('Keine Termine in der Datei gefunden.');
  const today = todayISO();
  const have = x => freeDays().some(f => f.from === x.from && (f.to || f.from) === x.to);
  const rows = items.map((x, i) => {
    const dup = have(x), over = x.to < today;
    return `<label class="check-row fd-imp ${dup || over ? 'fd-past' : ''}"><input type="checkbox" data-i="${i}" ${dup || over ? '' : 'checked'}>
      <span><b>${esc(x.label)}</b><small>${fmtFreeRange(x)}${dup ? ' · schon eingetragen' : over ? ' · vorbei' : ''}</small></span></label>`;
  }).join('');
  modal('Ferien aus Kalenderdatei', `
    <p class="cs-sub" style="margin-top:0">${items.length} ${items.length === 1 ? 'Termin' : 'Termine'} gefunden. Jeder ausgewählte Termin wird als Ferien bzw. freier Tag übernommen — die Bezeichnung lässt sich danach ändern.</p>
    <div class="fd-imp-list">${rows}</div>`, [
    { label: 'Abbrechen', onClick: closeModal },
    { label: 'Übernehmen', cls: 'primary', onClick: () => {
      const pick = [...document.querySelectorAll('.fd-imp input:checked')].map(i => items[+i.dataset.i]).filter(x => !have(x));
      if (!pick.length) return toast('Nichts ausgewählt.');
      data.meta.freeDays = freeDays().concat(pick.map(x => ({ id: uid(), label: x.label, from: x.from, to: x.to })));
      save(); closeModal(); renderSettings();
      toast(`${pick.length} ${pick.length === 1 ? 'Eintrag' : 'Einträge'} übernommen.`);
    }},
  ]);
}

/* ---------- Stundenplan ---------- */
function setStundenplan(body) {
  const periods = data.timetable.periods || [];
  body.innerHTML = `
    <section class="set-card">
      <div class="field"><label>Rhythmus</label>
        ${pdSeg('mAB', [['0', 'Jede Woche gleich'], ['1', 'Woche A und B im Wechsel']], abActive() ? '1' : '0')}
      </div>
      <div class="field" id="mABWeekWrap" style="${abActive() ? '' : 'display:none'}"><label>Diese Woche ist</label>
        ${pdSeg('mABWeek', [['1', 'Woche A'], ['2', 'Woche B']], abActive() && abWeekOf() === 2 ? '2' : '1')}
        <div class="hint">Danach wechselt es jede Woche automatisch. Einzelne Stunden setzt du im Plan auf A oder B.</div>
      </div>
      <div class="field" id="mABSkipWrap" style="${abActive() ? '' : 'display:none'}"><label>In den Ferien</label>
        ${pdSeg('mABSkip', [['0', 'Weiter wechseln'], ['1', 'Pausieren']], data.timetable.abSkipFree ? '1' : '0')}
        <div class="hint">Pausieren: Nach den Ferien geht es mit der Woche weiter, mit der es aufgehört hat. Als Ferien zählt eine Woche, die Montag bis Freitag frei ist (Einstellungen → Schuljahr).</div>
      </div>
      <div class="field"><label>Stundenzeiten</label>
        <div class="set-buttons"><button class="btn" id="mPeriods">Zeiten bearbeiten</button></div>
        <div class="hint">${periods.length} Stunden, ${periods[0] ? periods[0].start : '–'} bis ${periods.length ? periods[periods.length - 1].end : '–'} Uhr.</div>
      </div>
      <div class="field"><label>Im Kalender des Geräts</label>
        <div class="set-buttons"><button class="btn" id="mTtIcs">Als Kalenderdatei sichern (.ics)</button></div>
      </div>
    </section>`;
  const abWrap = document.getElementById('mABWeekWrap'), skipWrap = document.getElementById('mABSkipWrap');
  let wantAB = abActive(), abWeek = abActive() && abWeekOf() === 2 ? 2 : 1;
  const applyAB = () => {
    abWrap.style.display = wantAB ? '' : 'none';
    skipWrap.style.display = wantAB ? '' : 'none';
    data.timetable.abWeeks = wantAB;
    if (wantAB) abSetCurrentWeek(abWeek);
    planWeek = 0;                          // Stundenplan wieder auf die laufende Woche
    setSaved();
  };
  pdBindSeg('mAB', v => { wantAB = v === '1'; applyAB(); });
  pdBindSeg('mABWeek', v => { abWeek = Number(v) || 1; applyAB(); });
  /* Umschalten lässt die laufende Woche, wie sie ist */
  pdBindSeg('mABSkip', v => {
    const cur = abWeekOf();
    data.timetable.abSkipFree = v === '1';
    abSetCurrentWeek(cur);
    planWeek = 0;
    setSaved();
  });
  document.getElementById('mPeriods').onclick = openPeriodsEditor;
  document.getElementById('mTtIcs').onclick = exportTimetableICS;
}

/* Farben für Termine im Stundenplan — '' ist das Standard-Orange (--amber) */
const TERMIN_COLORS = [
  ['', 'Orange (Standard)'], ['#c0392b', 'Rot'], ['#b04a6a', 'Beere'], ['#7a4fb0', 'Violett'],
  ['#2a6fb0', 'Blau'], ['#2a7f9a', 'Petrol'], ['#5f7f22', 'Oliv'], ['#6b6f78', 'Grau'],
];
/* ---------- Darstellung ---------- */
function setDarstellung(body) {
  const m = data.meta;
  body.innerHTML = `
    <section class="set-card">
      <div class="field"><label>Erscheinungsbild</label>
        ${pdSeg('mTheme', [['auto', 'Automatisch'], ['light', 'Hell'], ['dark', 'Dunkel']], m.theme || 'auto')}
        <div class="hint">Automatisch folgt der Einstellung des Geräts.</div>
      </div>
      <div class="field"><label>Notentabelle</label>
        ${pdSeg('mLayout', [['invers', 'Gesamt zuerst'], ['standard', 'Von links nach rechts']], m.tableLayout === 'standard' ? 'standard' : 'invers')}
        <div class="hint">Gesamt zuerst: Gesamtnote und neueste Noten stehen links. Von links nach rechts: Noten in zeitlicher Folge, Gesamt rechts.</div>
      </div>
      <div class="field"><label>Farbe der Termine im Stundenplan</label>
        <div class="cat-colors" id="mTmColor" role="radiogroup" aria-label="Farbe der Termine">${TERMIN_COLORS.map(([v, name]) =>
          `<button type="button" class="cat-color tm-swatch ${(m.terminColor || '') === v ? 'active' : ''}" data-c="${v}" style="background:${v || 'var(--amber)'}" role="radio" aria-checked="${(m.terminColor || '') === v}" aria-label="${name}" title="${name}"></button>`).join('')}</div>
        <div class="hint">Für das Kalenderzeichen am Tag und die Termine im Raster.</div>
      </div>
      <div class="field"><label>Planung</label>
        ${pdSeg('mPlan', [['show', 'Anzeigen'], ['hide', 'Ausblenden']], m.hidePlanning ? 'hide' : 'show')}
        <div class="hint">Ausgeblendet verschwindet die Planung aus dem Menü, dem Kurs-Dashboard, dem Stundenplan und der Suche. Bereits Geplantes bleibt gespeichert und ist beim Einblenden wieder da.</div>
      </div>
      <div class="field"><label>Hinweis „keine aktuelle mündliche Note"</label>
        <select id="mBlind">${[14, 21, 28, 42].map(d => `<option value="${d}" ${blindDays() === d ? 'selected' : ''}>nach ${d} Tagen</option>`).join('')}</select>
        <div class="hint">Markiert Schüler:innen mit einem Punkt, deren letzte mündliche Note länger zurückliegt.</div>
      </div>
    </section>`;
  pdBindSeg('mTheme', v => { m.theme = v; applyTheme(); setSaved(); });
  pdBindSeg('mLayout', v => { m.tableLayout = v || 'invers'; setSaved(); });
  pdBindSeg('mPlan', v => {
    if (v === 'hide') m.hidePlanning = true; else delete m.hidePlanning;
    setSaved(); renderTopNav();
  });
  document.querySelectorAll('#mTmColor button').forEach(b => b.onclick = () => {
    m.terminColor = b.dataset.c; applyTheme(); setSaved();
    document.querySelectorAll('#mTmColor button').forEach(x => {
      x.classList.toggle('active', x === b); x.setAttribute('aria-checked', String(x === b));
    });
  });
  document.getElementById('mBlind').onchange = e => { m.blindDays = Number(e.target.value) || 21; setSaved(); };
}

/* ---------- Noten ----------
   Kategorien und Vorgaben für neue Kurse (die Notentabelle steht unter Darstellung).
   Eigene Kategorien gelten für alle Kurse; welche ein Kurs führt und wie
   stark sie dort zählen, steht im Kurs (Kurs bearbeiten). */
function setNoten(body) {
  const m = data.meta, cd0 = courseDefaults();
  const list = customCats();
  const usage = id => {
    let courses = 0, cols = 0;
    data.courses.forEach(c => {
      const n = catUseInCourse(c, id);
      if (n || (c.cats || []).some(x => x.id === id)) courses++;
      cols += n;
    });
    return { courses, cols };
  };
  const rows = list.map(k => {
    const u = usage(k.id);
    const sub = [u.courses ? `in ${u.courses} ${u.courses === 1 ? 'Kurs' : 'Kursen'}` : 'noch in keinem Kurs', u.cols ? `${u.cols} ${u.cols === 1 ? 'Leistung' : 'Leistungen'}` : ''].filter(Boolean).join(' · ');
    return `<div class="chip">
      <div class="chip-main"><b><i class="cat-dot" style="background:${k.color}"></i>${esc(k.name)}</b><span>${sub}</span></div>
      <div style="display:flex;gap:8px">
        <button class="btn small" data-kedit="${esc(k.id)}">Ändern</button>
        <button class="btn small danger" data-kdel="${esc(k.id)}">Löschen</button>
      </div></div>`;
  }).join('');
  body.innerHTML = `
    <section class="set-card">
      <h2>Kategorien</h2>
      <div class="chip-list">
        ${STD_CATS.map(k => `<div class="chip"><div class="chip-main"><b><i class="cat-dot" style="background:${k.color}"></i>${k.name}</b><span>fest eingebaut</span></div></div>`).join('')}
        ${rows}
      </div>
      <div style="margin-top:12px"><button class="btn small" id="kNew">+ Neue Kategorie</button></div>
      <div class="hint" style="margin-top:8px">Eigene Kategorien stehen allen Kursen zur Verfügung. Im Kurs nimmst du sie unter <b>Mehr → Kurs bearbeiten</b> auf und legst die Gewichtung fest — oder direkt über <b>+ Leistung → Kategorie-Note</b>.</div>
    </section>
    <section class="set-card">
      <h2>Bewertungsbögen</h2>
      <div class="chip-list" id="stList">${schemeTplListHtml()}</div>
      <div style="margin-top:12px"><button class="btn small" id="stNew">+ Neue Vorlage</button></div>
      <div class="hint" style="margin-top:8px">Ab wie viel Prozent welche Note gilt. Neue Klassenarbeiten und Tests starten mit der Standard-Vorlage; im Bewertungsbogen lässt sich jederzeit eine andere einsetzen. Änderungen an einer Vorlage betreffen bestehende Klassenarbeiten nicht.</div>
    </section>
    <section class="set-card">
      <h2>Vorgaben für neue Kurse</h2>
      <div class="field"><label>Notensystem</label>
        ${pdSeg('mScale', [['punkte', 'Punkte 0–15'], ['noten', 'Noten 1–6 mit Tendenz']], cd0.scale === 'noten' ? 'noten' : 'punkte')}</div>
      <div class="field"><label>Gewichtung der Kategorien</label><div id="kDefaults"></div></div>
      <div class="field"><label>1. Halbjahr % (Endjahr)</label><input id="mWH" type="number" min="0" max="100" value="${cd0.weightHY1}"></div>
      <div class="hint" style="margin-top:6px">Eigene Kategorien mit 0 % werden in neuen Kursen nicht angelegt. Bestehende Kurse bleiben unverändert — dort unter <b>Mehr → Kurs bearbeiten</b>.</div>
    </section>`;
  let scale = cd0.scale === 'noten' ? 'noten' : 'punkte';
  const keepDefaults = () => {
    m.courseDefaults = Object.assign({}, m.courseDefaults || {}, {
      scale,
      weightHY1: clamp(parseInt(val('mWH'), 10) || 0, 0, 100),
    });
    setSaved();
  };
  pdBindSeg('mScale', v => { scale = v || 'punkte'; keepDefaults(); });
  document.getElementById('mWH').onchange = keepDefaults;
  document.getElementById('kNew').onclick = () => openCategoryForm(null, () => { closeModal(); renderSettings(); }, closeModal);
  body.querySelectorAll('[data-kedit]').forEach(b => b.onclick = () => openCategoryForm(b.dataset.kedit, () => { closeModal(); renderSettings(); }, closeModal));
  body.querySelectorAll('[data-kdel]').forEach(b => b.onclick = () => openCategoryDelete(b.dataset.kdel));
  bindSchemeTplList();

  const cd = courseDefaults();
  const wl = STD_CATS.concat(list).map(k => ({ id: k.id, weight: cd.catWeights[k.id] || 0 }));
  const r = catWeightRows(document.getElementById('kDefaults'), wl, {
    onChange: () => {
      if (Math.abs(r.total() - 100) > 1e-9) return;      // erst speichern, wenn es aufgeht
      const cw = {}; wl.forEach(x => cw[x.id] = x.weight);
      data.meta.courseDefaults = Object.assign({}, data.meta.courseDefaults || {}, { catWeights: cw, weightWritten: cw.schriftlich || 0 });
      save();
    },
  });
}
/* Vorlagen für Bewertungsbögen (Prozent → Note). Der eingebaute Standard
   ist fest, lässt sich aber duplizieren; Standard für neue Klassenarbeiten
   kann jede Vorlage sein. */
function schemeTplListHtml() {
  const defId = defaultSchemeTemplate().id;
  return allSchemeTemplates().map(t => {
    const isDef = t.id === defId;
    const bad = schemeOrderIssues(t.scheme).length;
    return `<div class="chip rs-tpl">
      <div class="chip-main"><b>${esc(t.name)}${isDef ? ' <span class="pill">Standard</span>' : ''}</b>
        <span>${t.builtin ? 'fest eingebaut · ' : ''}${schemeSummary(t.scheme)}${bad ? ' · <span style="color:var(--amber)">Reihenfolge prüfen</span>' : ''}</span></div>
      <div class="set-buttons">
        ${isDef ? '' : `<button class="btn small" data-st="def" data-id="${esc(t.id)}">Als Standard</button>`}
        ${t.builtin ? '' : `<button class="btn small" data-st="edit" data-id="${esc(t.id)}">Ändern</button>`}
        <button class="btn small" data-st="dup" data-id="${esc(t.id)}">Duplizieren</button>
        ${t.builtin ? '' : `<button class="btn small danger" data-st="del" data-id="${esc(t.id)}">Löschen</button>`}
      </div></div>`;
  }).join('');
}
function bindSchemeTplList() {
  const refresh = () => { const el = document.getElementById('stList'); if (!el) return; el.innerHTML = schemeTplListHtml(); bindSchemeTplList(); };
  document.getElementById('stNew').onclick = () => openSchemeTemplateForm(null, { onDone: refresh });
  document.querySelectorAll('#stList [data-st]').forEach(b => b.onclick = () => {
    const t = allSchemeTemplates().find(x => x.id === b.dataset.id); if (!t) return;
    const act = b.dataset.st;
    if (act === 'def') {
      if (t.builtin) delete data.meta.defaultSchemeId; else data.meta.defaultSchemeId = t.id;
      save(); refresh(); toast(`„${t.name}" ist jetzt Standard für neue Klassenarbeiten.`);
    } else if (act === 'edit') openSchemeTemplateForm(t.id, { onDone: refresh });
    else if (act === 'dup') openSchemeTemplateForm(null, { scheme: t.scheme, name: t.name + ' (Kopie)', onDone: refresh });
    else if (act === 'del') {
      const wasDef = data.meta.defaultSchemeId === t.id;
      modal('Vorlage löschen?', `<p><b>${esc(t.name)}</b> wird gelöscht. Bestehende Klassenarbeiten und Tests behalten ihren Bewertungsbogen.${wasDef ? ' Neue starten danach wieder mit dem eingebauten Standard.' : ''}</p>`, [
        { label: 'Abbrechen', onClick: closeModal },
        { label: 'Löschen', cls: 'danger', onClick: () => {
          data.meta.schemeTemplates = schemeTemplates().filter(x => x.id !== t.id);
          if (wasDef) delete data.meta.defaultSchemeId;
          save(); closeModal(); refresh(); toast(`„${t.name}" gelöscht.`);
        }},
      ]);
    }
  });
}
/* Eigene Kategorie löschen. Was darin steht (Noten, Bonus, Zwischenstände)
   und ihr Gewicht wandern in eine andere Kategorie — es geht nichts verloren. */
function openCategoryDelete(id) {
  const k = customCats().find(x => x.id === id); if (!k) return;
  let cols = 0, courses = 0;
  data.courses.forEach(c => { const n = catUseInCourse(c, id); cols += n; if (n || (c.cats || []).some(x => x.id === id && x.weight > 0)) courses++; });
  const targets = STD_CATS.concat(customCats().filter(x => x.id !== id));
  modal(`„${esc(k.name)}“ löschen?`, `
    ${cols || courses ? `<p>Die Kategorie wird in <b>${courses} ${courses === 1 ? 'Kurs' : 'Kursen'}</b> verwendet${cols ? ` (${cols} ${cols === 1 ? 'Leistung' : 'Leistungen'})` : ''}. Leistungen und Gewichtsanteil gehen über an:</p>
      <div class="field"><select id="kTarget">${targets.map(x => `<option value="${esc(x.id)}" ${x.id === 'muendlich' ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></div>`
      : '<p>Die Kategorie wird in keinem Kurs verwendet.</p>'}`, [
    { label: 'Abbrechen', onClick: closeModal },
    { label: 'Löschen', cls: 'danger', onClick: () => {
      const tgt = document.getElementById('kTarget') ? val('kTarget') : 'muendlich';
      moveCategory(id, tgt);
      data.meta.categories = customCats().filter(x => x.id !== id);
      save(); closeModal(); renderSettings();
      toast(`„${k.name}“ gelöscht.`);
    }},
  ]);
}
/* Alles einer Kategorie in eine andere verschieben (Kurse, individuelle
   Gewichte, Vorgaben) */
function moveCategory(from, to) {
  data.courses.forEach(c => {
    ['1', '2'].forEach(h => {
      const hy = c.halfYears[h];
      hy.columns.forEach(col => {
        if (col.type === from) col.type = to;
        if (col.type === 'zwischenstand' && col.source === from) col.source = to;
      });
      hy.sonstige.forEach(so => { if (so.scope === from) so.scope = to; });
    });
    if (Array.isArray(c.cats) && c.cats.some(x => x.id === from)) {
      const list = courseCats(c).map(x => ({ id: x.id, weight: x.weight }));
      const f = list.find(x => x.id === from), t = list.find(x => x.id === to);
      if (t) t.weight += f ? f.weight : 0; else list.push({ id: to, weight: f ? f.weight : 0 });
      setCourseCats(c, list.filter(x => x.id !== from));
    }
    ['1', '2'].forEach(h => {
      const hw = hyCatWeights(c, h);
      if (!hw || hw[from] == null) return;
      hw[to] = (Number(hw[to]) || 0) + (Number(hw[from]) || 0); delete hw[from];
    });
  });
  Object.values(data.weightOverride || {}).forEach(byHy => Object.values(byHy || {}).forEach(ov => {
    if (!ov || typeof ov !== 'object' || ov[from] == null) return;
    ov[to] = (Number(ov[to]) || 0) + (Number(ov[from]) || 0); delete ov[from];
  }));
  const cd = data.meta.courseDefaults;
  if (cd && cd.catWeights && cd.catWeights[from] != null) {
    cd.catWeights[to] = (cd.catWeights[to] || 0) + cd.catWeights[from]; delete cd.catWeights[from];
    cd.weightWritten = cd.catWeights.schriftlich || 0;
  }
}

/* ---------- Bewertungsraster: Liste bzw. Editor (raster.js) ---------- */
function setRaster(body) {
  if (route.rasterId) renderRasterEdit(body); else renderRasterVorlagen(body);
}

/* ---------- Sicherheit ---------- */
function setSicherheit(body) {
  body.innerHTML = lockSettingsHtml() + `
    <div class="notice">Die Sperre ist ein Sichtschutz. Zum Schutz bei Verlust des Geräts: Gerätecode setzen und Backups <b>verschlüsselt</b> sichern (Einstellungen → Daten).</div>`;
  bindLockSettings();
}

/* ---------- Daten ---------- */
function setDaten(body) {
  const m = data.meta;
  const usage = (localStorage.getItem(STORE_KEY) || '').length;
  const demo = m.demo ? `
    <section class="set-card">
      <h2>Beispieldaten</h2>
      <div class="field">
        <button class="btn" id="mDemoClear">Beispieldaten löschen …</button>
        <div class="hint">Die Kurse, Noten und Termine beim ersten Start sind fiktiv. Einstellungen und Bewertungsraster-Vorlagen bleiben beim Löschen erhalten.</div>
      </div>
    </section>` : '';
  body.innerHTML = demo + `
    <section class="set-card">
      <h2>Backup als Datei</h2>
      <div class="field">
        <div class="set-buttons">
          <button class="btn primary" id="mBackup">Backup sichern</button>
          <button class="btn" id="mBackupEnc">Verschlüsselt sichern</button>
          <button class="btn" id="mBackupImport">Backup einlesen</button>
          <input type="file" id="mBackupFile" accept="application/json,.json" hidden>
        </div>
        <div class="hint">${m.lastBackup ? 'Letztes Backup: ' + fmtDateLong(m.lastBackup) + '.' : 'Noch kein Backup gesichert.'} Die Daten liegen nur auf diesem Gerät — ein Backup als Datei ist die einzige Sicherung gegen Verlust. Es enthält auch die Schuljahres-Archive. Beim Einlesen lässt sich ein Backup ersetzen oder nur als Archiv ablegen.</div>
      </div>
      <div class="field"><label>Erinnern, wenn das letzte Backup älter ist als</label>
        <select id="mRemind">${[[3, '3 Tage'], [7, '1 Woche'], [14, '2 Wochen'], [30, '1 Monat'], [0, 'nie erinnern']].map(([v, l]) =>
          `<option value="${v}" ${backupRemindDays() === v ? 'selected' : ''}>${l}</option>`).join('')}</select>
      </div>
      <details class="set-more"><summary>Pseudonymes Backup</summary>
        <div class="hint">Namen werden durch Nummern ersetzt (je Kurs alphabetisch), Kurzinfos, Raster-Rückmeldungen und Notenprotokoll entfallen. Zum Teilen oder Ablegen ohne Namen — keine vollwertige Sicherung, ohne Schuljahres-Archive. Freitext in Notizen, Todos, Terminen und der Planung bleibt.</div>
        <button class="btn small" id="mBackupPseudo" style="margin-top:8px">Pseudonym sichern</button>
      </details>
    </section>

    <section class="set-card">
      <h2>Interne Sicherungsstände</h2>
      <div class="hint" style="margin-bottom:10px">Täglich automatisch sowie vor Updates, dem Einlesen eines Backups und dem Löschen. Die letzten ${SNAP_MAX} bleiben erhalten, Schuljahres-Archive dauerhaft. „Ansehen" öffnet einen Stand, ohne etwas zu verändern. Liegen auf diesem Gerät — ersetzen kein Backup als Datei; nur die Schuljahres-Archive sind darin enthalten.</div>
      <div id="snapList"><div class="cs-sub">Wird geladen …</div></div>
      <button class="btn small" id="mSnapNow" style="margin-top:10px">Jetzt Stand sichern</button>
    </section>

    <section class="set-card">
      <h2>Speicher</h2>
      <div class="store-stats">
        <div class="store-stat main"><div class="store-val">${fmtBytes(usage)}</div><div class="store-lbl">Datenbestand</div></div>
        <div class="store-stat"><div class="store-val">${data.courses.length}</div><div class="store-lbl">${data.courses.length === 1 ? 'Kurs' : 'Kurse'}</div></div>
        <div class="store-stat"><div class="store-val">${data.courses.reduce((a, c) => a + c.students.length, 0)}</div><div class="store-lbl">Schüler:innen</div></div>
      </div>
      <div id="mPersist" class="cs-sub" style="margin-top:12px">Wird geprüft …</div>
    </section>

    <section class="set-card">
      <h2>Notenprotokoll</h2>
      <div class="field">
        <button class="btn" id="mLog">Protokoll öffnen</button>
        <div class="hint">Die letzten ${HISTORY_MAX} Änderungen an Noten — einzeln rückgängig zu machen.</div>
      </div>
    </section>

    <section class="set-card">
      <h2>Schuljahr</h2>
      <div class="field">
        <button class="btn" id="mYear">Neues Schuljahr beginnen …</button>
        <div class="hint">Archiviert das laufende Jahr und übernimmt Kurse samt Schüler:innen ohne Noten.</div>
      </div>
    </section>

    <section class="set-card set-danger">
      <h2>Alles löschen</h2>
      <div class="field">
        <button class="btn danger" id="mReset">Alle Daten löschen …</button>
      </div>
    </section>`;

  document.getElementById('mBackup').onclick = exportBackup;
  document.getElementById('mBackupEnc').onclick = exportBackupEncrypted;
  document.getElementById('mBackupPseudo').onclick = exportBackupPseudonym;
  const fileInput = document.getElementById('mBackupFile');
  document.getElementById('mBackupImport').onclick = () => fileInput.click();
  fileInput.onchange = () => { if (fileInput.files[0]) importBackupFile(fileInput.files[0]); fileInput.value = ''; };
  document.getElementById('mRemind').onchange = e => { data.meta.backupRemind = Number(e.target.value); setSaved(); };
  document.getElementById('mLog').onclick = () => openHistory(null);
  document.getElementById('mReset').onclick = confirmResetAll;
  if (m.demo) document.getElementById('mDemoClear').onclick = confirmClearDemoData;
  document.getElementById('mYear').onclick = openYearChange;

  const snapHost = document.getElementById('snapList');
  renderSnapshotList(snapHost);
  document.getElementById('mSnapNow').onclick = async () => {
    try { await takeSnapshot('Manuell'); toast('Stand gesichert.'); renderSnapshotList(snapHost); }
    catch (e) { toast('Interne Sicherung ist in diesem Browser nicht möglich.'); }
  };

  /* Dauerhaften Speicher gewähren Browser vor allem installierten Web-Apps —
     als Web-App fragt Pult. beim Start selbst danach (pult.js) */
  const persistEl = document.getElementById('mPersist');
  const showPersist = st => {
    if (!persistEl.isConnected) return;
    const app = isStandalone();
    /* „Dauerhaft anfordern" nur, wenn der Browser die Abfrage kennt (st === false) */
    const ask = st === false ? '<button class="btn small" id="mPersistAsk">Dauerhaft anfordern</button>' : '';
    const how = app ? '' : '<button class="btn small" id="mPersistHow">So geht\'s</button>';
    const buttons = ask || how ? `<div class="set-buttons" style="margin-top:8px">${ask}${how}</div>` : '';
    persistEl.innerHTML = (st === true
      ? '<b style="color:var(--g-top)">Dauerhaft gespeichert</b> — der Browser räumt die Daten nicht von selbst weg.'
      : app
        ? (st === null ? 'Pult. läuft als Web-App. Dieser Browser gibt keine Auskunft, ob die Daten dauerhaft bleiben — sichere regelmäßig ein Backup.'
          : '<b style="color:var(--amber)">Nicht dauerhaft</b> — der Browser könnte bei Speichermangel aufräumen. Sichere regelmäßig ein Backup.')
        : '<b style="color:var(--amber)">Füge Pult. als Web-App hinzu, um keine Daten zu verlieren.</b> Im Browser-Tab kann der Browser die Daten bei Speichermangel oder längerer Nichtnutzung löschen.')
      + (st === true ? '' : buttons);
    const h = document.getElementById('mPersistHow');
    if (h) h.onclick = openWelcome;
    const a = document.getElementById('mPersistAsk');
    if (a) a.onclick = async () => {
      const r = await storagePersist(true);
      showPersist(r);
      toast(r ? 'Daten werden jetzt dauerhaft gespeichert.' : app ? 'Der Browser hat abgelehnt.' : 'Der Browser hat abgelehnt — als Web-App hinzufügen hilft meist.');
    };
  };
  storagePersist(false).then(showPersist);
}

/* ---------- Über Pult. ---------- */
const REPO_URL = 'https://github.com/kieselwiesel/pult';
const LICENSE_HOLDER = 'Alexander Schrickel';
const LICENSE_SINCE = 2026;
/* mitgelieferte Bibliotheken (js/vendor) — ihre vollständigen Lizenzhinweise
   stehen im Kopf der jeweiligen Datei und bleiben dort erhalten */
const VENDOR_LIBS = [
  { name: 'jsPDF', version: '2.5.2', license: 'MIT', url: 'https://github.com/parallax/jsPDF',
    holder: ['(c) 2010-2025 James Hall, https://github.com/MrRio/jsPDF', '(c) 2015-2025 yWorks GmbH, https://www.yworks.com/'], use: 'PDF erstellen' },
  { name: 'html2canvas', version: '1.4.1', license: 'MIT', url: 'https://github.com/niklasvh/html2canvas',
    holder: ['Copyright (c) 2012 Niklas von Hertzen'], use: 'Seiten für das PDF abbilden' },
];
const MIT_TEXT = `Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.`;

function licenseCardHtml() {
  const y = new Date().getFullYear();
  const years = y > LICENSE_SINCE ? `${LICENSE_SINCE}–${y}` : `${LICENSE_SINCE}`;
  return `
    <section class="set-card">
      <h2>Lizenz</h2>
      <div class="lic-own"><b>© ${years} ${esc(LICENSE_HOLDER)}</b>
        <span class="cs-sub">Pult. ist freie Software unter der MIT-Lizenz — der Quellcode ist offen einsehbar.</span></div>
      <div class="set-buttons" style="margin-top:12px">
        <a class="btn" href="${REPO_URL}" target="_blank" rel="noopener">Quellcode auf GitHub</a>
        <button class="btn" id="mSupport" aria-expanded="false" aria-controls="supportNote">Pult. unterstützen</button>
      </div>
      <div class="hint" id="supportNote" hidden style="margin-top:8px">Zur Zeit ist noch keine Unterstützungsmöglichkeit eingebaut, aber danke!</div>
      <details class="upd-log"><summary>Lizenztext (MIT)</summary>
        <pre class="lic-text">MIT License

Copyright (c) ${years} ${esc(LICENSE_HOLDER)}

${esc(MIT_TEXT)}</pre>
      </details>
      <details class="upd-log"><summary>Verwendete Bibliotheken (${VENDOR_LIBS.length})</summary>
        <ul class="lic-libs">${VENDOR_LIBS.map(l => `<li>
          <a href="${l.url}" target="_blank" rel="noopener"><b>${esc(l.name)}</b></a> ${esc(l.version)} · ${esc(l.license)}-Lizenz
          <span class="cs-sub">${esc(l.use)}</span>${l.holder.map(h => `<span class="cs-sub">${esc(h)}</span>`).join('')}</li>`).join('')}</ul>
      </details>
    </section>`;
}

function setUeber(body) {
  body.innerHTML = `
    <section class="set-card">
      ${updateSectionHtml()}
    </section>
    <section class="set-card">
      <h2>Pult.</h2>
      <div class="hint" style="font-size:13px">Ein Lehreralltagshelfer für Noten, Stundenplan, Todos und Termine. Es werden alle Daten auf dem Gerät gespeichert und nicht übertragen.</div>
      <div class="set-buttons" style="margin-top:12px">
        <a class="btn" href="${LEGAL_URL}" target="_blank" rel="noopener">Datenschutz &amp; Impressum</a>
        <button class="btn" id="mWelcome">Hinweise zur Installation</button>
      </div>
    </section>
    ${licenseCardHtml()}`;
  bindUpdateSection();
  document.getElementById('mWelcome').onclick = openWelcome;
  document.getElementById('mSupport').onclick = e => {
    const note = document.getElementById('supportNote');
    note.hidden = !note.hidden;
    e.currentTarget.setAttribute('aria-expanded', String(!note.hidden));
  };
}
