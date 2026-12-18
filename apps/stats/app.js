// ViuCore-Statistik – Auswertung im Browser.
// Lädt /api/daten einmal (Tagesverlauf je Installation mit laufender Nummer statt Kennung + Tageszählungen der
// Versionsabfrage), filtert und zählt hier. Kacheln öffnen per Klick eine Vollansicht mit Verlauf, Verteilung und Tabelle.
// Alle Texte aus den Daten gehen nur über textContent ins DOM.

// ---------- DOM-Helfer ----------
const SVGNS = 'http://www.w3.org/2000/svg';
function h(tag, attrs, ...kinder) {
	const el = document.createElement(tag);
	for (const [k, v] of Object.entries(attrs || {})) {
		if (v == null || v === false) continue;
		if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
		else if (k === 'class') el.className = v;
		else el.setAttribute(k, v === true ? '' : v);
	}
	for (const k of kinder.flat(Infinity)) if (k != null && k !== false) el.append(k instanceof Node ? k : String(k));
	return el;
}
function s(tag, attrs, ...kinder) {
	const el = document.createElementNS(SVGNS, tag);
	for (const [k, v] of Object.entries(attrs || {})) if (v != null) el.setAttribute(k, v);
	for (const k of kinder.flat()) if (k != null) el.append(k instanceof Node ? k : String(k));
	return el;
}
const zahl = (n) => Number(n).toLocaleString('de-DE', { maximumFractionDigits: 1 });

// ---------- Datum (Tage als 'JJJJ-MM-TT', UTC) ----------
const T = 86400_000;
const ms = (t) => Date.parse(t + 'T00:00:00Z');
const tagVon = (m) => new Date(m).toISOString().slice(0, 10);
const plusTage = (t, n) => tagVon(ms(t) + n * T);
const wochenStart = (t) => plusTage(t, -((new Date(ms(t)).getUTCDay() + 6) % 7));
const fmt = (t, o) => new Date(ms(t)).toLocaleDateString('de-DE', { timeZone: 'UTC', ...o });
const bucketKurz = (b) => fmt(b, { day: '2-digit', month: '2-digit' });
const bucketLang = (b, woche) => (woche ? 'Woche ab ' + fmt(b, { day: '2-digit', month: '2-digit', year: 'numeric' }) : fmt(b, { weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric' }));

// ---------- Bezeichnungen ----------
const FIRE = {
	KFTRWI: 'Fire HD 10 (2021)', KFTRPWI: 'Fire HD 10 Plus (2021)', KFMAWI: 'Fire HD 10 (2019)', KFSUWI: 'Fire HD 10 (2017)',
	KFTUWI: 'Fire HD 10 (2023)', KFRAWI: 'Fire HD 8 (2022)', KFRAPWI: 'Fire HD 8 Plus (2022)', KFONWI: 'Fire HD 8 (2020)',
	KFKAWI: 'Fire HD 8 (2018)', KFDOWI: 'Fire HD 8 (2017)', KFQUWI: 'Fire 7 (2022)', KFMUWI: 'Fire 7 (2019)',
	KFSNWI: 'Fire Max 11 (2023)', KFTUPWI: 'Fire HD 10 Plus (2023)', KFQAWI: 'Fire HD 8 (2024)'
};
const modellName = (g) => FIRE[g.modell] ?? (g.hersteller && !String(g.modell).toLowerCase().startsWith(g.hersteller.toLowerCase()) ? `${g.hersteller} ${g.modell}` : g.modell || 'unbekannt');
const CLIENT = { app: 'ViuCore-App', fully: 'Fully Kiosk', browser: 'Browser' };
const ART = { docker: 'Docker', 'ha-addon': 'Home-Assistant-Add-on', node: 'direkt (Node)' };
const KANAL = { stable: 'Stabil', beta: 'Beta' };
const semverAb = (a, b) => {
	const pa = String(a).split(/[.-]/).map(Number);
	const pb = String(b).split(/[.-]/).map(Number);
	for (let i = 0; i < 3; i++) if ((pa[i] || 0) !== (pb[i] || 0)) return (pb[i] || 0) - (pa[i] || 0);
	return 0;
};

// ---------- Zustand ----------
let D = { heute: tagVon(Date.now()), pruefungen: [], verlauf: [] };
const SPEICHER = 'viucore-stats-filter';
const zustand = { zeitraum: '30', kanal: '', art: '', client: '', version: '', ...JSON.parse(localStorage.getItem(SPEICHER) || '{}') };
let offen = null; // { id, panel, schleier, inhalt }
const farbCache = new Map();

const ZEITRAUM = [['7', '7 Tage'], ['30', '30 Tage'], ['90', '90 Tage'], ['365', '1 Jahr'], ['alle', 'Alles']];
const SLOTS = ['var(--series-1)', 'var(--series-2)', 'var(--series-3)', 'var(--series-4)'];

function periode() {
	const bis = D.heute;
	const erster = [D.verlauf[0]?.tag, D.pruefungen[0]?.tag].filter(Boolean).sort()[0] ?? bis;
	const von = zustand.zeitraum === 'alle' ? (erster < bis ? erster : plusTage(bis, -6)) : plusTage(bis, -(Number(zustand.zeitraum) - 1));
	const tage = Math.round((ms(bis) - ms(von)) / T) + 1;
	const woche = tage > 92;
	const buckets = [];
	for (let t = von; t <= bis; t = plusTage(t, 1)) {
		const b = woche ? wochenStart(t) : t;
		if (buckets[buckets.length - 1] !== b) buckets.push(b);
	}
	return { von, bis, tage, woche, buckets, bucket: (t) => (woche ? wochenStart(t) : t) };
}

// ---------- Filtern und Zählen ----------
const geraeteVon = (r) => (r.geraete || []).filter((g) => !zustand.client || g.client === zustand.client);
const passt = (r) =>
	(!zustand.kanal || r.kanal === zustand.kanal) &&
	(!zustand.art || r.art === zustand.art) &&
	(!zustand.version || r.version === zustand.version) &&
	(!zustand.client || geraeteVon(r).length > 0);
const zeilen = (P) => D.verlauf.filter((r) => r.tag >= P.von && r.tag <= P.bis && passt(r));
/** je Installation der letzte Stand (Verlauf ist nach Tag sortiert) */
function letzte(liste) {
	const m = new Map();
	for (const r of liste) m.set(r.i, r);
	return [...m.values()];
}
function proBucket(liste, P) {
	const m = new Map(P.buckets.map((b) => [b, []]));
	for (const r of liste) m.get(P.bucket(r.tag))?.push(r);
	return m;
}
const pruefZeilen = (P) => D.pruefungen.filter((r) => r.tag >= P.von && r.tag <= P.bis && (!zustand.kanal || r.kanal === zustand.kanal) && (!zustand.version || r.version === zustand.version));
let erstTagCache = null;
function erstTag() {
	if (!erstTagCache) {
		erstTagCache = new Map();
		for (const r of D.verlauf) if (!erstTagCache.has(r.i)) erstTagCache.set(r.i, r.tag);
	}
	return erstTagCache;
}

// ---------- Merkmale (Dimensionen) ----------
const DIMS = [
	{ id: 'modelle', titel: 'Tablet-Modelle', geraet: true, wert: (g) => modellName(g) },
	{ id: 'client', titel: 'Anzeige auf dem Tablet', geraet: true, wert: (g) => CLIENT[g.client] ?? g.client },
	{ id: 'groesse', titel: 'Bildschirmgröße (CSS-Pixel)', geraet: true, wert: (g) => (g.breite && g.hoehe ? `${Math.max(g.breite, g.hoehe)} × ${Math.min(g.breite, g.hoehe)}` : null) },
	{ id: 'android', titel: 'Android-Version', geraet: true, wert: (g) => (g.android ? 'Android ' + g.android : null) },
	{ id: 'version', titel: 'ViuCore-Version', wert: (r) => r.version || '?', sort: (a, b) => semverAb(a[0], b[0]) },
	{ id: 'art', titel: 'Installationsart', wert: (r) => ART[r.art] ?? r.art ?? '?' },
	{ id: 'hardware', titel: 'Server-Hardware', wert: (r) => r.plattform || r.arch || '?' },
	{ id: 'tabletzahl', titel: 'Tablets je Installation', wert: (r) => { const n = geraeteVon(r).length; return `${n} ${n === 1 ? 'Tablet' : 'Tablets'}`; }, sort: (a, b) => parseInt(a[0]) - parseInt(b[0]) },
	{ id: 'sprache', titel: 'Sprache', wert: (r) => (r.sprache === 'en' ? 'Englisch' : 'Deutsch') }
];
const werteVon = (dim, r) => (dim.geraet ? geraeteVon(r).map(dim.wert) : [dim.wert(r)]).filter((w) => w != null);
function zaehle(dim, liste) {
	const m = new Map();
	for (const r of letzte(liste)) for (const w of werteVon(dim, r)) m.set(w, (m.get(w) ?? 0) + 1);
	return [...m.entries()].sort(dim.sort ?? ((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0]))));
}
/** Farbe folgt dem Wert, nicht dem Rang im Filter: die vier häufigsten Werte über ALLE Daten bekommen feste Plätze */
function farbe(id, rangliste) {
	if (!farbCache.has(id)) farbCache.set(id, new Map(rangliste().slice(0, 4).map(([k], i) => [k, SLOTS[i]])));
	return farbCache.get(id);
}
const dimFarben = (dim) =>
	farbe(dim.id, () => {
		const m = new Map();
		for (const r of letzte(D.verlauf)) for (const w of (dim.geraet ? (r.geraete || []).map(dim.wert) : [dim.wert(r)]).filter((w) => w != null)) m.set(w, (m.get(w) ?? 0) + 1);
		return [...m.entries()].sort((a, b) => b[1] - a[1]);
	});
const versionFarben = () =>
	farbe('pruef-version', () => {
		const m = new Map();
		for (const r of D.pruefungen) m.set(r.version, (m.get(r.version) ?? 0) + r.n);
		return [...m.entries()].sort((a, b) => b[1] - a[1]);
	});

/** Serien für einen Verlauf: Werte mit festem Farbplatz einzeln, der Rest als „Andere“ (grau) */
function serienBilden(farben, buckets, werteProBucket) {
	const einzeln = [...farben.entries()].map(([k, f]) => ({ name: k, farbe: f, werte: buckets.map((b) => werteProBucket(b).get(k) ?? 0) }));
	const andere = { name: 'Andere', farbe: 'var(--andere)', werte: buckets.map((b) => [...werteProBucket(b).entries()].filter(([k]) => !farben.has(k)).reduce((a, [, n]) => a + n, 0)) };
	return [...einzeln, andere].filter((se) => se.werte.some((v) => v > 0));
}

// ---------- Kennzahlen (Kacheln oben) ----------
const KPIS = [
	{
		id: 'aktiv',
		titel: 'Aktive Installationen',
		text: 'mit Einwilligung, im Zeitraum gemeldet',
		wert: (P) => letzte(zeilen(P)).length,
		reihe: (P) => { const m = proBucket(zeilen(P), P); return P.buckets.map((b) => letzte(m.get(b)).length); }
	},
	{
		id: 'neu',
		titel: 'Neue Installationen',
		text: 'erste Meldung im Zeitraum',
		wert: (P) => letzte(zeilen(P)).filter((r) => erstTag().get(r.i) >= P.von).length,
		reihe: (P) => { const neu = new Map(); for (const r of letzte(zeilen(P))) { const e = erstTag().get(r.i); if (e >= P.von) neu.set(P.bucket(e), (neu.get(P.bucket(e)) ?? 0) + 1); } return P.buckets.map((b) => neu.get(b) ?? 0); },
		saeulen: true
	},
	{
		id: 'tablets',
		titel: 'Tablets',
		text: 'in aktiven Installationen',
		wert: (P) => letzte(zeilen(P)).reduce((a, r) => a + geraeteVon(r).length, 0),
		reihe: (P) => { const m = proBucket(zeilen(P), P); return P.buckets.map((b) => letzte(m.get(b)).reduce((a, r) => a + geraeteVon(r).length, 0)); }
	},
	{
		id: 'pruefungen',
		titel: 'Update-Prüfungen',
		text: 'Ø pro Tag – alle Installationen, grob',
		wert: (P) => pruefZeilen(P).reduce((a, r) => a + r.n, 0) / P.tage,
		reihe: (P) => { const m = new Map(); for (const r of pruefZeilen(P)) m.set(P.bucket(r.tag), (m.get(P.bucket(r.tag)) ?? 0) + r.n); return P.buckets.map((b) => m.get(b) ?? 0); }
	}
];

// ---------- Diagramm (Linie oder Säulen) mit Fadenkreuz und Tooltip ----------
function skala(max) {
	const roh = Math.max(1, max) / 4;
	const p = 10 ** Math.floor(Math.log10(roh));
	const schritt = Math.max(1, [1, 2, 5, 10].map((f) => f * p).find((x) => x >= roh));
	const ymax = Math.ceil(Math.max(1, max) / schritt) * schritt;
	const ticks = [];
	for (let t = 0; t <= ymax + 1e-9; t += schritt) ticks.push(t);
	return { ymax, ticks };
}
function diagramm({ titel, buckets, woche, serien, saeulen = false, einheit = '' }) {
	const H = 240;
	const mehrere = serien.length > 1;
	const box = h('div', { class: 'diagramm', tabindex: '0', role: 'img', 'aria-label': `${titel}: Verlauf über ${buckets.length} ${woche ? 'Wochen' : 'Tage'}. Werte in der Tabelle darunter.` });
	const tip = h('div', { class: 'tip', hidden: true });
	box.append(tip);
	let ui = null;
	let aktiv = -1;

	function zeichne() {
		const W = box.clientWidth;
		if (!W) return;
		box.querySelector('svg')?.remove();
		const direkt = !saeulen && mehrere && serien.length <= 4;
		const m = { l: 40, r: direkt ? 120 : 14, t: 12, b: 28 };
		const iw = Math.max(40, W - m.l - m.r);
		const ih = H - m.t - m.b;
		const n = buckets.length;
		const { ymax, ticks } = skala(Math.max(...serien.flatMap((se) => se.werte)));
		const x = saeulen ? (i) => m.l + ((i + 0.5) * iw) / n : (i) => m.l + (n === 1 ? iw / 2 : (i * iw) / (n - 1));
		const y = (v) => m.t + ih - (v / ymax) * ih;
		const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, height: H, 'aria-hidden': 'true' });
		for (const t of ticks) svg.append(s('line', { class: 'gitter', x1: m.l, x2: m.l + iw, y1: y(t), y2: y(t) }), s('text', { class: 'achse', x: m.l - 8, y: y(t) + 4, 'text-anchor': 'end' }, zahl(t)));
		const jede = Math.max(1, Math.ceil(n / Math.max(2, Math.floor(iw / 64))));
		for (let i = 0; i < n; i += jede) svg.append(s('text', { class: 'achse', x: x(i), y: H - 8, 'text-anchor': !saeulen && n > 1 && i === 0 ? 'start' : 'middle' }, bucketKurz(buckets[i])));

		const marken = [];
		if (saeulen) {
			const bw = Math.max(2, iw / n - 2); // 2px Abstand zwischen Säulen
			serien[0].werte.forEach((v, i) => {
				if (!v) return marken.push(null);
				const x0 = x(i) - bw / 2;
				const y0 = y(v);
				const yb = m.t + ih;
				const r = Math.min(4, bw / 2, yb - y0);
				const p = s('path', { fill: serien[0].farbe, d: `M${x0},${yb}L${x0},${y0 + r}Q${x0},${y0} ${x0 + r},${y0}L${x0 + bw - r},${y0}Q${x0 + bw},${y0} ${x0 + bw},${y0 + r}L${x0 + bw},${yb}Z` });
				svg.append(p);
				marken.push(p);
			});
		} else {
			for (const se of serien) {
				if (n === 1) svg.append(s('circle', { class: 'punkt', cx: x(0), cy: y(se.werte[0]), r: 5, fill: se.farbe }));
				else svg.append(s('path', { class: 'linie', stroke: se.farbe, d: se.werte.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join('') }));
			}
			if (direkt) {
				// Namen direkt am Linienende, Überlappungen auseinanderschieben
				const lab = serien.map((se) => ({ se, y: y(se.werte[n - 1]) })).sort((a, b) => a.y - b.y);
				for (let k = 1; k < lab.length; k++) lab[k].y = Math.max(lab[k].y, lab[k - 1].y + 15);
				const ueber = lab.length ? lab[lab.length - 1].y - (m.t + ih) : 0;
				if (ueber > 0) for (const l of lab) l.y -= ueber;
				for (const l of lab) svg.append(s('text', { class: 'achse', x: m.l + iw + 10, y: l.y + 4, fill: 'var(--text-primary)' }, l.se.name.length > 16 ? l.se.name.slice(0, 15) + '…' : l.se.name));
			}
		}
		const faden = s('line', { class: 'faden', y1: m.t, y2: m.t + ih, visibility: 'hidden' });
		const punkte = serien.map((se) => s('circle', { class: 'punkt', r: 5, fill: se.farbe, visibility: 'hidden' }));
		if (!saeulen) svg.append(faden, ...punkte);
		const flaeche = s('rect', { x: m.l - 6, y: 0, width: iw + 12, height: H, fill: 'transparent' });
		svg.append(flaeche);
		box.prepend(svg);
		ui = { x, y, n, iw, m, W, faden, punkte, marken };
		flaeche.addEventListener('pointermove', (e) => {
			const px = e.clientX - svg.getBoundingClientRect().left;
			const i = saeulen ? Math.floor(((px - m.l) / iw) * n) : n === 1 ? 0 : Math.round(((px - m.l) / iw) * (n - 1));
			zeigen(Math.max(0, Math.min(n - 1, i)));
		});
		flaeche.addEventListener('pointerleave', verstecken);
		if (aktiv >= 0) zeigen(aktiv);
	}
	function zeigen(i) {
		if (!ui) return;
		aktiv = i;
		const px = ui.x(i);
		if (saeulen) ui.marken.forEach((p, k) => p?.setAttribute('opacity', k === i ? '1' : '0.55'));
		else {
			ui.faden.setAttribute('x1', px);
			ui.faden.setAttribute('x2', px);
			ui.faden.setAttribute('visibility', 'visible');
			serien.forEach((se, k) => {
				ui.punkte[k].setAttribute('cx', px);
				ui.punkte[k].setAttribute('cy', ui.y(se.werte[i]));
				ui.punkte[k].setAttribute('visibility', 'visible');
			});
		}
		tip.replaceChildren(
			h('div', { class: 't' }, bucketLang(buckets[i], woche)),
			...serien
				.map((se) => ({ se, v: se.werte[i] }))
				.sort((a, b) => b.v - a.v)
				.map(({ se, v }) => {
					const key = h('i');
					key.style.background = se.farbe;
					return h('div', { class: 'r' }, key, h('b', null, zahl(v) + einheit), h('span', null, se.name));
				})
		);
		tip.hidden = false;
		const tw = tip.offsetWidth;
		tip.style.left = `${px + 14 + tw > ui.W ? px - 14 - tw : px + 14}px`;
		tip.style.top = '8px';
	}
	function verstecken() {
		aktiv = -1;
		tip.hidden = true;
		if (!ui) return;
		ui.faden.setAttribute('visibility', 'hidden');
		ui.punkte.forEach((p) => p.setAttribute('visibility', 'hidden'));
		ui.marken.forEach((p) => p?.setAttribute('opacity', '1'));
	}
	box.addEventListener('keydown', (e) => {
		if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
		e.preventDefault();
		zeigen(Math.max(0, Math.min(buckets.length - 1, (aktiv < 0 ? buckets.length : aktiv) + (e.key === 'ArrowLeft' ? -1 : 1))));
	});
	box.addEventListener('focus', () => zeigen(aktiv >= 0 ? aktiv : buckets.length - 1));
	box.addEventListener('blur', verstecken);
	new ResizeObserver(zeichne).observe(box);

	const teile = [];
	if (mehrere)
		teile.push(
			h('div', { class: 'legende' }, serien.map((se) => { const i = h('i'); i.style.background = se.farbe; return h('span', null, i, se.name); }))
		);
	teile.push(box);
	teile.push(
		h('details', null, h('summary', null, 'Als Tabelle anzeigen'),
			h('table', null,
				h('thead', null, h('tr', null, h('th', null, woche ? 'Woche ab' : 'Tag'), serien.map((se) => h('th', { class: 'z' }, se.name)))),
				h('tbody', null, buckets.map((b, i) => h('tr', null, h('td', null, fmt(b, { day: '2-digit', month: '2-digit', year: 'numeric' })), serien.map((se) => h('td', { class: 'z' }, zahl(se.werte[i]))))).reverse())
			)
		)
	);
	return h('div', null, teile);
}

function balkenListe(eintraege, max = Infinity) {
	if (!eintraege.length) return h('p', { class: 'leer' }, 'Keine Daten im Zeitraum.');
	const gesamt = eintraege.reduce((a, e) => a + e[1], 0);
	const top = Math.max(1, ...eintraege.map((e) => e[1]));
	const zeilen = eintraege.slice(0, max).map(([k, n]) => {
		const balken = h('i');
		balken.style.width = `${Math.max(1, (n / top) * 100)}%`;
		return h('div', { class: 'zeile' }, h('span', { class: 'k', title: k }, k), h('span', { class: 'b' }, balken), h('span', { class: 'n' }, zahl(n), ' ', h('small', null, `${Math.round((n / gesamt) * 100)} %`)));
	});
	if (eintraege.length > max) zeilen.push(h('p', { class: 'hinweis' }, `+ ${eintraege.length - max} weitere`));
	return h('div', null, zeilen);
}

function sparkline(werte) {
	if (werte.length < 2 || !werte.some((v) => v)) return null;
	const W = 160, H = 34;
	const max = Math.max(1, ...werte);
	const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, width: '100%', height: H, preserveAspectRatio: 'none', 'aria-hidden': 'true' });
	svg.append(s('path', { fill: 'none', stroke: 'var(--series-1)', 'stroke-width': 2, 'vector-effect': 'non-scaling-stroke', 'stroke-linejoin': 'round', d: werte.map((v, i) => `${i ? 'L' : 'M'}${((i / (werte.length - 1)) * W).toFixed(1)},${(H - 2 - (v / max) * (H - 4)).toFixed(1)}`).join('') }));
	return svg;
}

// ---------- Filterleiste ----------
function optionen(werte, alle) {
	return [h('option', { value: '' }, alle), ...werte.map(([v, t]) => h('option', { value: v }, t))];
}
function filterLeiste() {
	const setze = (k, v) => {
		zustand[k] = v;
		localStorage.setItem(SPEICHER, JSON.stringify(zustand));
		zeichneAlles();
	};
	const sel = (k, label, werte, alle) => {
		const el = h('select', { 'aria-label': label, onchange: (e) => setze(k, e.target.value) }, optionen(werte, alle));
		el.value = zustand[k];
		return el;
	};
	const versionen = [...new Set([...D.verlauf.map((r) => r.version), ...D.pruefungen.map((r) => r.version)].filter(Boolean))].sort(semverAb);
	const gesetzt = zustand.kanal || zustand.art || zustand.client || zustand.version;
	return h('div', { class: 'filter', role: 'group', 'aria-label': 'Filter' },
		h('div', { class: 'seg', role: 'group', 'aria-label': 'Zeitraum' },
			ZEITRAUM.map(([v, t]) => h('button', { type: 'button', 'aria-pressed': String(zustand.zeitraum === v), onclick: () => setze('zeitraum', v) }, t))
		),
		sel('kanal', 'Update-Kanal', Object.entries(KANAL), 'Alle Kanäle'),
		sel('version', 'ViuCore-Version', versionen.map((v) => [v, v]), 'Alle Versionen'),
		sel('art', 'Installationsart', Object.entries(ART), 'Alle Installationsarten'),
		sel('client', 'Anzeige', Object.entries(CLIENT), 'Alle Anzeigen'),
		gesetzt ? h('button', { type: 'button', class: 'zur', onclick: () => { Object.assign(zustand, { kanal: '', art: '', client: '', version: '' }); setze('zeitraum', zustand.zeitraum); } }, 'Filter zurücksetzen') : null
	);
}

// ---------- Übersicht ----------
const ANSICHTEN = new Map();
function karte(id, titel, inhalt) {
	return h('div', { class: 'karte', role: 'button', tabindex: '0', 'data-id': id, 'aria-label': `${titel} – groß anzeigen`,
		onclick: (e) => oeffnen(e.currentTarget, id),
		onkeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); oeffnen(e.currentTarget, id); } }
	}, h('span', { class: 'mehr', 'aria-hidden': 'true' }, 'Details ⤢'), h('h2', null, titel), inhalt);
}
function uebersicht() {
	const P = periode();
	const z = zeilen(P);
	const kpis = KPIS.map((k) => karte(k.id, k.titel, h('div', { class: 'kpi' }, h('b', null, zahl(k.wert(P))), h('span', null, k.text), sparkline(k.reihe(P)))));
	const dims = DIMS.map((d) => karte(d.id, d.titel, balkenListe(zaehle(d, z), 6)));
	const pv = new Map();
	for (const r of pruefZeilen(P)) pv.set(r.version, (pv.get(r.version) ?? 0) + r.n);
	const pruef = karte('pruefungen', 'Update-Prüfungen je Version', balkenListe([...pv.entries()].sort((a, b) => b[1] - a[1]), 6));
	return [h('div', { class: 'kpis' }, kpis), h('div', { class: 'grid' }, dims.slice(0, 4), pruef, dims.slice(4))];
}

// ---------- Vollansicht-Inhalte ----------
function abschnitt(titel, ...inhalt) {
	return h('section', { class: 'abschnitt' }, h('h3', null, titel), inhalt);
}
function inhaltFuer(id) {
	const P = periode();
	const z = zeilen(P);
	const kpi = KPIS.find((k) => k.id === id);
	const dim = DIMS.find((d) => d.id === id);
	if (id === 'pruefungen') {
		const pz = pruefZeilen(P);
		const m = new Map(P.buckets.map((b) => [b, new Map()]));
		for (const r of pz) { const b = m.get(P.bucket(r.tag)); b?.set(r.version, (b.get(r.version) ?? 0) + r.n); }
		const serien = serienBilden(versionFarben(), P.buckets, (b) => m.get(b));
		const gesamt = new Map();
		for (const r of pz) gesamt.set(r.version, (gesamt.get(r.version) ?? 0) + r.n);
		return {
			titel: 'Update-Prüfungen',
			teile: [
				h('div', { class: 'kpis' }, h('div', { class: 'kpi' }, h('b', null, zahl(KPIS[3].wert(P))), h('span', null, 'Ø pro Tag im Zeitraum')), h('div', { class: 'kpi' }, h('b', null, zahl(pz.reduce((a, r) => a + r.n, 0))), h('span', null, 'Prüfungen insgesamt'))),
				abschnitt(`Verlauf je Version (${P.woche ? 'pro Woche' : 'pro Tag'})`, serien.length ? diagramm({ titel: 'Update-Prüfungen', buckets: P.buckets, woche: P.woche, serien }) : h('p', { class: 'leer' }, 'Keine Daten im Zeitraum.')),
				abschnitt('Verteilung nach Version', balkenListe([...gesamt.entries()].sort((a, b) => b[1] - a[1]))),
				h('p', { class: 'hinweis' }, 'Jede Installation fragt einmal am Tag – auch ohne Einwilligung, ohne Kennung. Die Zahl entspricht grob den laufenden Installationen. Filter „Installationsart“ und „Anzeige“ gelten hier nicht.')
			]
		};
	}
	if (kpi) {
		const reihe = kpi.reihe(P);
		const extra =
			id === 'aktiv' ? [abschnitt('Update-Kanal', balkenListe(zaehle({ wert: (r) => KANAL[r.kanal] ?? r.kanal ?? '?' }, z))), abschnitt('ViuCore-Version', balkenListe(zaehle(DIMS[4], z)))]
			: id === 'neu' ? [abschnitt('Version bei der ersten Meldung', balkenListe(zaehle(DIMS[4], z.filter((r) => erstTag().get(r.i) === r.tag && r.tag >= P.von)))), abschnitt('Installationsart', balkenListe(zaehle(DIMS[5], letzte(z).filter((r) => erstTag().get(r.i) >= P.von))))]
			: [abschnitt('Tablets je Installation', balkenListe(zaehle(DIMS[7], z))), abschnitt('Anzeige auf dem Tablet', balkenListe(zaehle(DIMS[1], z)))];
		return {
			titel: kpi.titel,
			teile: [
				h('div', { class: 'kpis' }, h('div', { class: 'kpi' }, h('b', null, zahl(kpi.wert(P))), h('span', null, kpi.text))),
				abschnitt(`Verlauf (${P.woche ? 'pro Woche' : 'pro Tag'})`, reihe.some((v) => v) ? diagramm({ titel: kpi.titel, buckets: P.buckets, woche: P.woche, saeulen: kpi.saeulen, serien: [{ name: kpi.titel, farbe: 'var(--series-1)', werte: reihe }] }) : h('p', { class: 'leer' }, 'Keine Daten im Zeitraum.')),
				extra
			]
		};
	}
	// Merkmal: Verlauf je Wert + vollständige Verteilung
	const m = proBucket(z, P);
	const proB = new Map(P.buckets.map((b) => [b, new Map(zaehle(dim, m.get(b)))]));
	const serien = serienBilden(dimFarben(dim), P.buckets, (b) => proB.get(b));
	const verteilung = zaehle(dim, z);
	return {
		titel: dim.titel,
		teile: [
			abschnitt(`Verlauf (${dim.geraet ? 'Tablets' : 'Installationen'} ${P.woche ? 'pro Woche' : 'pro Tag'})`, serien.length ? diagramm({ titel: dim.titel, buckets: P.buckets, woche: P.woche, serien }) : h('p', { class: 'leer' }, 'Keine Daten im Zeitraum.')),
			abschnitt(`Verteilung im Zeitraum (${zahl(verteilung.reduce((a, e) => a + e[1], 0))} ${dim.geraet ? 'Tablets' : 'Installationen'}, je letzter Stand)`, balkenListe(verteilung)),
			h('p', { class: 'hinweis' }, 'Die vier häufigsten Werte über alle Daten haben feste Farben, alle übrigen sind unter „Andere“ zusammengefasst.')
		]
	};
}

// ---------- Vollansicht mit Animation (FLIP: von der Kachel auf volle Größe) ----------
const bewegung = () => !matchMedia('(prefers-reduced-motion: reduce)').matches;
function oeffnen(karteEl, id) {
	if (offen) return;
	const schleier = h('div', { class: 'schleier', onclick: schliessen });
	const titel = h('h2', { id: 'gross-titel' });
	const inhalt = h('div', { class: 'inhalt' });
	const zu = h('button', { type: 'button', class: 'zu', 'aria-label': 'Schließen', onclick: schliessen }, '×');
	const panel = h('div', { class: 'gross', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'gross-titel' }, h('header', null, titel, zu), inhalt);
	document.querySelector('.viz-root').append(schleier, panel);
	document.body.style.overflow = 'hidden';
	offen = { id, panel, schleier, inhalt, titel };
	fuelleOffen();
	const von = karteEl.getBoundingClientRect();
	const nach = panel.getBoundingClientRect();
	if (bewegung()) {
		panel.style.transform = `translate(${von.left - nach.left}px, ${von.top - nach.top}px) scale(${von.width / nach.width}, ${von.height / nach.height})`;
		panel.getBoundingClientRect();
		panel.style.transition = 'transform 0.45s cubic-bezier(0.2, 0.8, 0.2, 1)';
		panel.style.transform = '';
		const fertig = () => panel.classList.add('bereit');
		panel.addEventListener('transitionend', fertig, { once: true });
		setTimeout(fertig, 600);
	} else panel.classList.add('bereit');
	requestAnimationFrame(() => schleier.classList.add('offen'));
	zu.focus({ preventScroll: true });
}
function fuelleOffen() {
	const { titel, teile } = inhaltFuer(offen.id);
	offen.titel.textContent = titel;
	offen.inhalt.replaceChildren(filterLeiste(), ...teile.flat());
}
function schliessen() {
	if (!offen) return;
	const { panel, schleier, id } = offen;
	offen = null;
	const karteEl = document.querySelector(`.karte[data-id="${id}"]`);
	const ende = () => {
		panel.remove();
		schleier.remove();
		document.body.style.overflow = '';
		karteEl?.focus({ preventScroll: true });
	};
	schleier.classList.remove('offen');
	panel.classList.remove('bereit');
	if (!bewegung() || !karteEl) return ende();
	const von = panel.getBoundingClientRect();
	const nach = karteEl.getBoundingClientRect();
	panel.style.transition = 'transform 0.36s cubic-bezier(0.4, 0, 0.6, 1)';
	panel.style.transform = `translate(${nach.left - von.left}px, ${nach.top - von.top}px) scale(${nach.width / von.width}, ${nach.height / von.height})`;
	panel.addEventListener('transitionend', ende, { once: true });
	setTimeout(ende, 500);
}
document.addEventListener('keydown', (e) => {
	if (!offen) return;
	if (e.key === 'Escape') schliessen();
	if (e.key === 'Tab') {
		// Fokus im Dialog halten
		const f = [...offen.panel.querySelectorAll('button, select, summary, [tabindex="0"]')].filter((el) => el.offsetParent !== null);
		if (!f.length) return;
		if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
		else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
	}
});

// ---------- Seite ----------
const main = document.getElementById('app');
function zeichneAlles() {
	const stand = new Date().toLocaleString('de-DE', { timeZone: 'Europe/Berlin', dateStyle: 'medium', timeStyle: 'short' });
	main.replaceChildren(
		h('div', { class: 'kopf' },
			h('div', null, h('h1', null, 'ViuCore – Nutzungsstatistik'), h('p', { class: 'sub' }, `Stand ${stand} · anonym, ohne IP-Adressen · Kacheln antippen für Details`)),
			h('button', { type: 'button', class: 'knopf', onclick: laden }, 'Aktualisieren'),
			h('form', { method: 'post', action: '/abmelden' }, h('button', { class: 'knopf' }, 'Abmelden'))
		),
		filterLeiste(),
		...uebersicht(),
		h('p', { class: 'hinweis' }, '„Update-Prüfungen“ zählt die tägliche Versionsabfrage aller Installationen (auch ohne Einwilligung). Alle übrigen Werte stammen nur von Installationen, die dem Teilen zugestimmt haben; je Installation zählt der letzte Stand im Zeitraum.')
	);
	if (offen) fuelleOffen();
}
async function laden() {
	main.setAttribute('aria-busy', 'true');
	try {
		const r = await fetch('/api/daten', { cache: 'no-store' });
		if (r.status === 401) return location.assign('/login');
		D = await r.json();
		farbCache.clear();
		erstTagCache = null;
		zeichneAlles();
	} catch {
		main.prepend(h('p', { class: 'leer' }, 'Daten konnten nicht geladen werden.'));
	} finally {
		main.setAttribute('aria-busy', 'false');
	}
}
laden();
