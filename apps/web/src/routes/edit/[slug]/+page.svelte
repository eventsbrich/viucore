<script lang="ts">
	import { t as tr } from '#lib/i18n.svelte.ts';
	// Seiten-Editor: Widgets ablegen, verschieben, Größe ändern, einstellen; Rückgängig/Wiederholen; Speichern
	import { onMount, untrack } from 'svelte';
	import { goto } from '$app/navigation';
	import { inkGain, lineInk, LINE_STYLES } from '#lib/house/lineStyles.ts';
	import HouseSketchBg from '#lib/house/HouseSketchBg.svelte';
	import type { PageProps } from './$types';
	import { Live, provideLive } from '#lib/live.svelte.ts';
	import { WIDGETS, GROUPS } from '#lib/widgets/registry.ts';
	import Sky from '#lib/widgets/Sky.svelte';
	import Motiv from '#lib/backgrounds/Motiv.svelte';
	import { MOTIVE, motivDef, motivFarbe } from '#lib/backgrounds/motive.ts';
	import EntityPicker from '#lib/editor/EntityPicker.svelte';
	import FieldInput from '#lib/editor/FieldInput.svelte';
	import RegelListe from '#lib/editor/RegelListe.svelte';
	import { KACHEL_MAX, KNOPF_MAX, KNOPF_STANDARD, hatKachel, rahmenKlasse, rundungStil } from '#lib/rundung.ts';
	import KnopfFarbe from '#lib/editor/KnopfFarbe.svelte';
	import KnopfFrage from '#lib/editor/KnopfFrage.svelte';
	import { eigeneFarbe, hatKnopf, knopfFarbe, setzeEigene, widgetProps } from '#lib/knopffarbe.ts';
	import PhotoField from '#lib/editor/PhotoField.svelte';
	import { provideNav } from '#lib/menu.ts';
	import { useTheme } from '#lib/theme.svelte.ts';
	import { layoutEntities, type BgHouse, type PageLayout, type WidgetInstance } from '#lib/types.ts';
	import { uid } from '#lib/util.ts';

	let { data }: PageProps = $props();

	// svelte-ignore state_referenced_locally
	let layout = $state<PageLayout>(structuredClone(data.layout));
	// svelte-ignore state_referenced_locally
	let title = $state(data.page.title);
	let selectedId = $state<string | null>(null);
	let selected = $derived(layout.widgets.find((w) => w.id === selectedId) ?? null);
	let selDef = $derived(selected ? WIDGETS[selected.type] : null);

	// svelte-ignore state_referenced_locally
	const live = new Live(data.states, layoutEntities(data.layout, data.houseIds, data.listenIds));
	provideLive(live);
	const theme = useTheme();
	// Menü-Widgets zeigen im Editor ihre Einträge, wechseln aber nicht die Seite
	provideNav({
		get current() {
			return data.page.slug;
		},
		get menus() {
			return data.menus;
		},
		get pages() {
			return data.pageTitles;
		},
		go: () => {}
	});
	$effect(() => live.watch(layoutEntities(layout, data.houseIds, data.listenIds)));

	// ---------- Verlauf ----------
	const snap = () => JSON.stringify($state.snapshot(layout));
	let past: string[] = [];
	let future: string[] = [];
	let pastN = $state(0);
	let futureN = $state(0);
	// svelte-ignore state_referenced_locally
	let saved = $state(JSON.stringify({ title: data.page.title, layout: data.layout }));
	let dirty = $derived(JSON.stringify({ title, layout }) !== saved);

	function commit(before: string) {
		if (before === snap()) return;
		past.push(before);
		if (past.length > 100) past.shift();
		future = [];
		pastN = past.length;
		futureN = 0;
	}
	function change(fn: () => void) {
		const before = snap();
		fn();
		commit(before);
	}
	// ---------- Knopffarbe der Seite ----------
	let knopfFrage = $state<{ farbe: string; widgets: { id: string; name: string; farbe: string }[] } | null>(null);
	function seitenFarbe(farbe: string) {
		const widgets = layout.widgets.filter((w) => eigeneFarbe(w)).map((w) => ({ id: w.id, name: [w.props.label, w.props.name, w.props.title, live.get(String(w.props.entity ?? ''))?.attributes.friendly_name].find((x): x is string => typeof x === 'string' && !!x) ?? tr(WIDGETS[w.type].name), farbe: eigeneFarbe(w) }));
		if (widgets.length) knopfFrage = { farbe, widgets };
		else setzeSeitenFarbe(farbe, false);
	}
	function knopfAntwort(ueberschreiben: boolean | null) {
		const farbe = knopfFrage?.farbe ?? '';
		knopfFrage = null;
		if (ueberschreiben !== null) setzeSeitenFarbe(farbe, ueberschreiben);
	}
	function setzeSeitenFarbe(farbe: string, ueberschreiben: boolean) {
		change(() => {
			if (farbe) layout.knopf = farbe;
			else delete layout.knopf;
			if (ueberschreiben) for (const w of layout.widgets) if (eigeneFarbe(w)) setzeEigene(w, '');
		});
	}
	// ---------- Widget-Suche ----------
	let wq = $state('');
	const norm = (t: string) => t.toLowerCase().normalize(tr('NFD')).replace(/[\u0300-\u036f]/g, '').replace(/ß/g, 'ss');
	// zusätzliche Suchbegriffe (Alltagswörter, die nicht im Namen stehen)
	const EXTRA: Record<string, string> = { vacuum: tr('staubsauger dobby deebot roboter'), mower: tr('maher rasenmaher landroid roboter garten'), vehicle: 'auto e-auto id7 ford wallbox laden', toggle: tr('licht lampe schalter steckdose dimmer'), climate: tr('heizung thermostat temperatur'), camera: tr('kamera video'), weather: tr('regen sonne'), forecast: tr('wetter regen woche'), clock: tr('zeit datum begruessung'), waste: tr('muell tonne abfall'), persons: tr('familie anwesend zuhause'), house3d: tr('haus 3d grundriss etage'), energy: tr('strom pv solar netz'), media: tr('musik spotify sonos radio') };
	let wHits = $derived.by(() => {
		const q = norm(wq.trim());
		if (!q) return null;
		const words = q.split(/\s+/);
		return Object.values(WIDGETS).filter((d) => {
			const hay = norm(`${d.name} ${d.description} ${d.type} ${d.group} ${EXTRA[d.type] ?? ''}`);
			return words.every((w) => hay.includes(w));
		});
	});

	// Regler in Widget-Einstellungen: live beim Ziehen, ein Rückgängig-Schritt
	let slidePropBefore: string | null = null;
	function slideProp(key: string, v: number, final = false) {
		if (!selected) return;
		if (slidePropBefore === null) slidePropBefore = snap();
		selected.props[key] = v;
		if (final) {
			commit(slidePropBefore);
			slidePropBefore = null;
		}
	}
	// Regler fürs Hintergrund-Haus: beim Ziehen live, als ein Rückgängig-Schritt
	let slideBefore: string | null = null;
	function slideHouse(patch: Partial<BgHouse>, final = false) {
		if (!layout.background.house) return;
		if (slideBefore === null) slideBefore = snap();
		layout.background = { ...layout.background, house: { ...layout.background.house, ...patch } };
		if (final) {
			commit(slideBefore);
			slideBefore = null;
		}
	}
	// Deckkraft des Hintergrunds: beim Ziehen live, als ein Rückgängig-Schritt
	let slideBgBefore: string | null = null;
	function slideBg(opacity: number, final = false) {
		if (slideBgBefore === null) slideBgBefore = snap();
		layout.background = { ...layout.background, opacity };
		if (final) {
			commit(slideBgBefore);
			slideBgBefore = null;
		}
	}
	// Eckenrundung der Seite: beim Ziehen live, als ein Rückgängig-Schritt
	let rundVorher: string | null = null;
	let kachelStandard = $state(24); // Rundung aus Verwaltung → Design
	onMount(() => {
		const v = getComputedStyle(document.documentElement).getPropertyValue('--wd-radius').trim();
		const n = parseFloat(v) * (v.endsWith('rem') ? 16 : 1);
		if (Number.isFinite(n)) kachelStandard = n;
	});
	function slideRund(key: 'kachel' | 'knopf', v: number, final = false) {
		if (rundVorher === null) rundVorher = snap();
		layout.rundung = { ...layout.rundung, [key]: v };
		if (final) {
			commit(rundVorher);
			rundVorher = null;
		}
	}
	// Systeme für das Widget „Server-Hardware“ (einmal laden)
	let sysList = $state<{ id: string; name: string }[] | null>(null);
	async function loadSysteme() {
		if (sysList) return;
		try {
			const r = await fetch('/api/hardware/systeme');
			sysList = r.ok ? ((await r.json()) as { id: string; name: string }[]).map((x) => ({ id: x.id, name: x.name })) : [];
		} catch {
			sysList = [];
		}
	}
	function restore(s: string) {
		layout = JSON.parse(s);
		if (selectedId && !layout.widgets.some((w) => w.id === selectedId)) selectedId = null;
	}
	function undo() {
		if (!past.length) return;
		future.push(snap());
		restore(past.pop()!);
		pastN = past.length;
		futureN = future.length;
	}
	function redo() {
		if (!future.length) return;
		past.push(snap());
		restore(future.pop()!);
		pastN = past.length;
		futureN = future.length;
	}
	let editBefore = '';
	const beginEdit = () => (editBefore = snap());
	const endEdit = () => commit(editBefore);

	// ---------- Bühne ----------
	let areaW = $state(800);
	let areaH = $state(600);
	let scale = $derived(Math.max(0.1, Math.min((areaW - 48) / layout.canvas.w, (areaH - 48) / layout.canvas.h)));
	let bg = $derived(layout.background);
	// „Kern hell“ ist immer hell – dann auch die Widgets (dunkle Schrift), unabhängig vom Design
	let pageLight = $derived(theme.light || (layout.background.type === 'motiv' && layout.background.motiv === 'kernhell'));
	let skyCond = $derived(bg.type === 'sky' && bg.weather ? live.get(bg.weather)?.state : undefined);
	const GRID = 8;
	const snapTo = (v: number, free: boolean) => (free ? Math.round(v) : Math.round(v / GRID) * GRID);
	const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

	let drag: { id: string; mode: 'move' | 'resize'; sx: number; sy: number; ox: number; oy: number; ow: number; oh: number; before: string } | null = null;
	function startDrag(e: PointerEvent, w: WidgetInstance, mode: 'move' | 'resize') {
		e.stopPropagation();
		e.preventDefault();
		selectedId = w.id;
		drag = { id: w.id, mode, sx: e.clientX, sy: e.clientY, ox: w.x, oy: w.y, ow: w.w, oh: w.h, before: snap() };
		(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
	}
	function onMove(e: PointerEvent) {
		if (!drag) return;
		const w = layout.widgets.find((x) => x.id === drag!.id);
		if (!w) return;
		const dx = (e.clientX - drag.sx) / scale;
		const dy = (e.clientY - drag.sy) / scale;
		const C = layout.canvas;
		if (drag.mode === 'move') {
			w.x = clamp(snapTo(drag.ox + dx, e.altKey), 0, C.w - w.w);
			w.y = clamp(snapTo(drag.oy + dy, e.altKey), 0, C.h - w.h);
		} else {
			w.w = clamp(snapTo(drag.ow + dx, e.altKey), 40, C.w - w.x);
			w.h = clamp(snapTo(drag.oh + dy, e.altKey), 40, C.h - w.y);
		}
	}
	function endDrag() {
		if (drag) commit(drag.before);
		drag = null;
	}

	// ---------- Aktionen ----------
	function add(type: string) {
		const def = WIDGETS[type];
		const C = layout.canvas;
		const w = Math.min(def.size.w, C.w - 32);
		const h = Math.min(def.size.h, C.h - 32);
		const id = uid();
		change(() => {
			layout.widgets.push({ id, type, x: snapTo((C.w - w) / 2, false), y: snapTo((C.h - h) / 2, false), w, h, props: structuredClone(def.defaults) });
		});
		selectedId = id;
	}
	function remove() {
		if (!selectedId) return;
		const id = selectedId;
		change(() => (layout.widgets = layout.widgets.filter((w) => w.id !== id)));
		selectedId = null;
	}
	function duplicate() {
		if (!selected) return;
		const copy = { ...structuredClone($state.snapshot(selected)), id: uid() };
		copy.x = clamp(copy.x + 24, 0, layout.canvas.w - copy.w);
		copy.y = clamp(copy.y + 24, 0, layout.canvas.h - copy.h);
		change(() => layout.widgets.push(copy));
		selectedId = copy.id;
	}
	// ---------- Zwischenablage (über Seiten hinweg, im Browser gespeichert) ----------
	const CLIP = 'viucore:widget-clip';
	type Clip = { widgets: WidgetInstance[]; from: string; title: string; at: number };
	let clip = $state.raw<Clip | null>(null); // raw: wird mit structuredClone kopiert (kein Proxy)
	function readClip() {
		try {
			const c = JSON.parse(localStorage.getItem(CLIP) ?? 'null') as Clip | null;
			clip = c && Array.isArray(c.widgets) && c.widgets.length ? c : null;
		} catch {
			clip = null;
		}
	}
	function flash(t: string) {
		message = t;
		setTimeout(() => message === t && (message = ''), 3000);
	}
	function copyWidget(cut = false) {
		if (!selected) return;
		const c: Clip = { widgets: [structuredClone($state.snapshot(selected)) as WidgetInstance], from: data.page.slug, title, at: Date.now() };
		try {
			localStorage.setItem(CLIP, JSON.stringify(c));
		} catch {
			flash(tr('Kopieren nicht möglich'));
			return;
		}
		clip = c;
		const name = WIDGETS[selected.type]?.name ?? tr('Widget');
		if (cut) remove();
		flash(tr('„{name}“ {p1} – mit Strg+V einfügen', { name, p1: cut ? 'ausgeschnitten' : 'kopiert' }));
	}
	function pasteWidget() {
		readClip();
		if (!clip) return;
		const C = layout.canvas;
		const ids: string[] = [];
		change(() => {
			for (const src of clip!.widgets) {
				if (!WIDGETS[src.type]) continue;
				const w = { ...structuredClone(src), id: uid() };
				w.w = Math.min(w.w, C.w);
				w.h = Math.min(w.h, C.h);
				// gleiche Stelle wie im Original – liegt dort schon eines (z. B. auf derselben Seite), etwas versetzt
				let x = w.x, y = w.y;
				while (layout.widgets.some((o) => o.x === x && o.y === y && o.type === w.type)) {
					x += 24;
					y += 24;
				}
				w.x = clamp(x, 0, C.w - w.w);
				w.y = clamp(y, 0, C.h - w.h);
				layout.widgets.push(w);
				ids.push(w.id);
			}
		});
		if (ids.length) {
			selectedId = ids[ids.length - 1];
			flash(clip.from === data.page.slug ? tr('Eingefügt') : tr('Eingefügt aus „{title}“', { title: clip.title }));
		}
	}
	onMount(() => {
		readClip();
		const onStorage = (e: StorageEvent) => e.key === CLIP && readClip();
		window.addEventListener('storage', onStorage);
		window.addEventListener('focus', readClip);
		return () => (window.removeEventListener('storage', onStorage), window.removeEventListener('focus', readClip));
	});

	function reorder(dir: 1 | -1) {
		const i = layout.widgets.findIndex((w) => w.id === selectedId);
		const j = i + dir;
		if (i < 0 || j < 0 || j >= layout.widgets.length) return;
		change(() => {
			const [w] = layout.widgets.splice(i, 1);
			layout.widgets.splice(j, 0, w);
		});
	}

	let saving = $state(false);
	let message = $state('');
	async function save() {
		saving = true;
		message = '';
		try {
			const body = JSON.stringify({ title, layout: $state.snapshot(layout) });
			const r = await fetch(`/api/pages/${data.page.slug}`, { method: tr('PUT'), headers: { 'Content-Type': 'application/json' }, body });
			if (!r.ok) throw new Error(await r.text());
			saved = JSON.stringify({ title, layout });
			message = tr('Gespeichert');
			setTimeout(() => (message = ''), 2500);
		} catch (e) {
			message = tr('Speichern fehlgeschlagen: ') + (e as Error).message;
		} finally {
			saving = false;
		}
	}

	function onKey(e: KeyboardEvent) {
		const mod = e.ctrlKey || e.metaKey;
		if (mod && e.key.toLowerCase() === 's') {
			e.preventDefault();
			save();
			return;
		}
		const tag = (e.target as HTMLElement)?.tagName;
		if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
		if (mod && e.key.toLowerCase() === 'z') {
			e.preventDefault();
			if (e.shiftKey) redo();
			else undo();
		} else if (mod && e.key.toLowerCase() === 'y') {
			e.preventDefault();
			redo();
		} else if (mod && e.key.toLowerCase() === 'c' && selected) {
			e.preventDefault();
			copyWidget();
		} else if (mod && e.key.toLowerCase() === 'x' && selected) {
			e.preventDefault();
			copyWidget(true);
		} else if (mod && e.key.toLowerCase() === 'v') {
			e.preventDefault();
			pasteWidget();
		} else if (mod && e.key.toLowerCase() === 'd') {
			e.preventDefault();
			duplicate();
		} else if (e.key === 'Delete' || e.key === 'Backspace') {
			remove();
		} else if (e.key === 'Escape') {
			selectedId = null;
		} else if (selected && e.key.startsWith('Arrow')) {
			e.preventDefault();
			const step = e.shiftKey ? GRID : 1;
			const w = selected;
			change(() => {
				if (e.key === 'ArrowLeft') w.x = Math.max(0, w.x - step);
				if (e.key === 'ArrowRight') w.x = Math.min(layout.canvas.w - w.w, w.x + step);
				if (e.key === 'ArrowUp') w.y = Math.max(0, w.y - step);
				if (e.key === 'ArrowDown') w.y = Math.min(layout.canvas.h - w.h, w.y + step);
			});
		}
	}

	// ---------- Reiter: mehrere Seiten offen, Entwürfe je Seite ----------
	const TABS = 'viucore:editor-tabs';
	const DRAFT = 'viucore:draft:';
	const ls = {
		get: <T,>(k: string, d: T): T => {
			try {
				return (JSON.parse(localStorage.getItem(k) ?? 'null') as T) ?? d;
			} catch {
				return d;
			}
		},
		set: (k: string, v: unknown) => {
			try {
				if (v === null) localStorage.removeItem(k);
				else localStorage.setItem(k, JSON.stringify(v));
			} catch {}
		}
	};
	type Draft = { title: string; layout: PageLayout; base: string };
	let tabs = $state<string[]>([]);
	let drafts = $state<Record<string, boolean>>({});
	let tabMenu = $state(false);
	let tabMsg = $state('');
	const tabTitle = (slug: string) => (slug === data.page.slug ? title : data.pageTitles[slug] ?? slug);
	function refreshDrafts() {
		const d: Record<string, boolean> = {};
		for (const t of tabs) d[t] = !!ls.get<Draft | null>(DRAFT + t, null);
		drafts = d;
	}
	/** aktuelle Seite als Entwurf merken (beim Wechseln) – oder Entwurf löschen, wenn nichts geändert ist */
	function keepDraft() {
		if (dirty) ls.set(DRAFT + data.page.slug, { title, layout: $state.snapshot(layout), base: saved } satisfies Draft);
		else ls.set(DRAFT + data.page.slug, null);
	}
	function openTab(slug: string) {
		tabMenu = false;
		if (slug === data.page.slug) return;
		keepDraft();
		if (!tabs.includes(slug)) tabs = [...tabs, slug];
		ls.set(TABS, tabs);
		goto('/edit/' + slug);
	}
	function closeTab(slug: string) {
		const isCur = slug === data.page.slug;
		const hasChanges = isCur ? dirty : !!ls.get<Draft | null>(DRAFT + slug, null);
		if (hasChanges && !confirm(tr('„{p0}“ hat ungespeicherte Änderungen. Reiter trotzdem schließen und Änderungen verwerfen?', { p0: tabTitle(slug) }))) return;
		ls.set(DRAFT + slug, null);
		const i = tabs.indexOf(slug);
		tabs = tabs.filter((t) => t !== slug);
		ls.set(TABS, tabs);
		refreshDrafts();
		if (isCur) {
			saved = JSON.stringify({ title, layout }); // nicht mehr nach „ungespeichert“ fragen
			const next = tabs[Math.min(i, tabs.length - 1)];
			goto(next ? '/edit/' + next : '/admin/seiten');
		}
	}
	/** Seite (neu) laden: Zustand zurücksetzen, ggf. Entwurf wiederherstellen */
	function initPage() {
		const base = JSON.stringify({ title: data.page.title, layout: data.layout });
		const draft = ls.get<Draft | null>(DRAFT + data.page.slug, null);
		let src = { title: data.page.title, layout: data.layout };
		tabMsg = '';
		if (draft && draft.base === base) {
			src = { title: draft.title, layout: draft.layout };
			tabMsg = tr('Ungespeicherte Änderungen wiederhergestellt');
		} else if (draft) {
			ls.set(DRAFT + data.page.slug, null);
			tabMsg = tr('Die Seite wurde inzwischen anderswo geändert – dein Entwurf wurde verworfen');
		}
		layout = structuredClone(src.layout);
		title = src.title;
		saved = base;
		past = [];
		future = [];
		pastN = futureN = 0;
		selectedId = null;
		const list = ls.get<string[]>(TABS, []).filter((t) => t in data.pageTitles);
		tabs = list.includes(data.page.slug) ? list : [...list, data.page.slug];
		ls.set(TABS, tabs);
		refreshDrafts();
		if (tabMsg) setTimeout(() => (tabMsg = ''), 5000);
	}
	$effect(() => {
		void data.page.slug;
		untrack(initPage);
	});
	// gespeichert → Entwurf weg
	$effect(() => {
		if (!dirty) untrack(() => drafts[data.page.slug] && (ls.set(DRAFT + data.page.slug, null), refreshDrafts()));
	});

	onMount(() => {
		live.start();
		const warn = (e: BeforeUnloadEvent) => {
			// Entwurf sichern; Warnung nur, wenn der Entwurf nicht gespeichert werden konnte
			keepDraft();
			if (dirty && !ls.get<Draft | null>(DRAFT + data.page.slug, null)) e.preventDefault();
		};
		window.addEventListener('beforeunload', warn);
		return () => {
			live.stop();
			window.removeEventListener('beforeunload', warn);
		};
	});

	const fieldCls = 'w-full rounded-xl border-white/15 bg-white/5 text-sm text-ink';

	// Gesprächsagenten (für den Sprachassistenten), einmal laden
	let agentList = $state<{ id: string; name: string }[] | null>(null);
	let hookList = $state<{ id: string; name: string }[] | null>(null);
	function loadHooks() {
		if (hookList) return;
		hookList = [];
		fetch('/api/webhooks')
			.then((r) => (r.ok ? r.json() : []))
			.then((l) => (hookList = l))
			.catch(() => {});
	}
	$effect(() => {
		if (selected?.type === 'flow') loadHooks();
	});
	function loadAgents() {
		if (agentList) return;
		agentList = [];
		fetch('/api/agents')
			.then((r) => (r.ok ? r.json() : []))
			.then((l) => (agentList = l))
			.catch(() => {});
	}
	// „Automatisch zuordnen“ (z. B. Fahrzeug): Entitäten anhand des Suchbegriffs füllen
	let autoMsg = $state('');
	async function runAutofill() {
		if (!selected || !selDef?.autofill) return;
		const list = await fetch('/api/entities').then((r) => (r.ok ? r.json() : []));
		const found = Object.entries(selDef.autofill(String(selected.props.prefix ?? ''), list)).filter(([, v]) => v);
		change(() => {
			for (const [k, v] of found) selected!.props[k] = v;
		});
		autoMsg = found.length ? tr('{length} Entitäten zugeordnet – bitte kurz prüfen.', { length: found.length }) : tr('Nichts gefunden – Suchbegriff ändern (Teil der Entitäts-ID).');
		setTimeout(() => (autoMsg = ''), 6000);
	}
</script>

<svelte:head><title>{title} {tr('bearbeiten – ViuCore')}</title></svelte:head>
<svelte:window onkeydown={onKey} />

<div class="fixed inset-0 flex flex-col bg-[#0c0d1a] text-ink" style="--vc-surface:#171c28;--vc-line:#353c4c">
	<header class="flex items-center gap-3 border-b border-white/10 px-4 py-2.5">
		<a href="/admin/seiten" class="rounded-xl px-3 py-2 text-sm hover:bg-white/10">{tr('← Seiten')}</a>
		<input bind:value={title} aria-label={tr('Seitenname')} class="w-56 rounded-xl border-white/10 bg-white/5 text-sm font-semibold text-ink" />
		<span class="text-xs text-muted">{layout.canvas.w}×{layout.canvas.h}</span>
		<div class="ml-auto flex items-center gap-2">
			<button onclick={undo} disabled={pastN === 0} class="rounded-xl px-3 py-2 text-sm hover:bg-white/10 disabled:opacity-35" title={tr('Rückgängig (Strg+Z)')}>{tr('↶ Rückgängig')}</button>
			<button onclick={redo} disabled={futureN === 0} class="rounded-xl px-3 py-2 text-sm hover:bg-white/10 disabled:opacity-35" title={tr('Wiederholen (Strg+Y)')}>{tr('↷ Wiederholen')}</button>
			{#if clip}<button onclick={pasteWidget} class="rounded-xl px-3 py-2 text-sm hover:bg-white/10" title={tr('Einfügen (Strg+V) – {p0} aus „{p1}“', { p0: WIDGETS[clip.widgets[0].type]?.name ?? 'Widget', p1: clip.title })}>{tr('⎘ Einfügen')}</button>{/if}
			<a href="/p/{data.page.slug}" target="_blank" rel="noopener" class="rounded-xl px-3 py-2 text-sm hover:bg-white/10">{tr('Ansehen')}</a>
			<span role="status" class="min-w-24 text-right text-sm {message.startsWith('Speichern') ? 'text-red-200' : 'text-mint'}">{message || (dirty ? tr('Nicht gespeichert') : '')}</span>
			<button onclick={save} disabled={saving || !dirty} class="h-10 rounded-xl bg-glow px-5 text-sm font-semibold text-night disabled:opacity-50">{tr('Speichern')}</button>
		</div>
	</header>
	<nav class="flex items-end gap-1 overflow-x-auto border-b border-white/10 bg-[#0a0b17] px-3 pt-1.5" aria-label={tr('Geöffnete Seiten')}>
		{#each tabs as t (t)}
			{@const cur = t === data.page.slug}
			{@const changed = cur ? dirty : drafts[t]}
			<div class="group flex max-w-56 shrink-0 items-center rounded-t-xl border border-b-0 {cur ? 'border-white/15 bg-[#0c0d1a]' : 'border-transparent bg-white/[.03] hover:bg-white/[.06]'}">
				<button class="flex min-h-10 min-w-0 items-center gap-2 py-2 pr-1 pl-3 text-sm {cur ? 'font-semibold text-ink' : 'text-white/70'}" aria-current={cur ? 'page' : undefined} onclick={() => openTab(t)} title={tabTitle(t)}>
					<span class="truncate">{tabTitle(t)}</span>
					{#if changed}<span class="h-2 w-2 shrink-0 rounded-full bg-glow" title={tr('ungespeicherte Änderungen')}></span>{/if}
				</button>
				<button class="mr-1 grid h-8 w-8 shrink-0 place-items-center rounded-lg text-white/50 hover:bg-white/10 hover:text-ink" aria-label={tr('{p0} schließen', { p0: tabTitle(t) })} onclick={() => closeTab(t)}>×</button>
			</div>
		{/each}
		<div class="relative shrink-0">
			<button class="mb-1 grid h-9 w-9 place-items-center rounded-lg text-lg text-white/70 hover:bg-white/10" aria-label={tr('Seite öffnen')} aria-expanded={tabMenu} onclick={() => (tabMenu = !tabMenu)}>+</button>
			{#if tabMenu}
				<ul class="fixed z-50 mt-1 max-h-80 w-64 overflow-y-auto rounded-xl border border-white/15 bg-[#16152c] p-1.5 shadow-2xl" role="menu">
					{#each Object.entries(data.pageTitles) as [slug, t] (slug)}
						<li role="none"><button role="menuitem" class="flex min-h-10 w-full items-center justify-between gap-2 rounded-lg px-3 text-left text-sm hover:bg-white/10" onclick={() => openTab(slug)}><span class="truncate">{t}</span>{#if tabs.includes(slug)}<span class="text-xs text-muted">{tr('offen')}</span>{/if}</button></li>
					{/each}
				</ul>
			{/if}
		</div>
		{#if tabMsg}<span role="status" class="mb-2 ml-2 shrink-0 text-xs text-glow">{tabMsg}</span>{/if}
	</nav>

	<div class="flex min-h-0 flex-1">
		<aside class="w-60 shrink-0 overflow-y-auto border-r border-white/10 p-3" aria-label={tr('Widgets')}>
			<h2 class="mb-1 px-1 text-xs font-semibold tracking-widest text-muted">{tr('WIDGETS')}</h2>
			<div class="sticky -top-3 z-10 -mx-3 mb-2 bg-[#0f0e1d] px-3 pt-1 pb-2">
				<input
					type="search"
					bind:value={wq}
					placeholder={tr('Widget suchen …')}
					aria-label={tr('Widget suchen')}
					class="w-full rounded-xl border-white/15 bg-white/5 px-3 py-2 text-sm placeholder:text-muted"
					onkeydown={(e) => {
						if (e.key === 'Enter' && wHits?.length) {
							add(wHits[0].type);
							wq = '';
						} else if (e.key === 'Escape') wq = '';
					}}
				/>
			</div>
			{#if wHits}
				{#if !wHits.length}<p class="px-1 py-2 text-sm text-muted">{tr('Kein Widget gefunden.')}</p>{/if}
				<div class="flex flex-col gap-1">
					{#each wHits as def, i (def.type)}
						<button onclick={() => { add(def.type); wq = ''; }} class="flex items-start gap-3 rounded-xl px-2.5 py-2 text-left hover:bg-white/10 {i === 0 ? 'bg-white/[.06]' : ''}">
							<span class="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-white/10">
								<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d={def.icon} /></svg>
							</span>
							<span><span class="block text-sm font-medium">{def.name} <span class="text-[11px] font-normal text-muted">· {def.group}</span></span><span class="block text-xs leading-snug text-muted">{def.description}</span></span>
						</button>
					{/each}
				</div>
				{#if wHits.length}<p class="mt-2 px-1 text-[11px] text-muted">{tr('Enter fügt das erste hinzu · Esc leert die Suche')}</p>{/if}
			{:else}
			{#each GROUPS as g (g)}
			<h3 class="mt-3 mb-1 px-1 text-[11px] font-semibold tracking-widest text-muted/80 first:mt-0">{g.toUpperCase()}</h3>
			<div class="flex flex-col gap-1">
				{#each Object.values(WIDGETS).filter((d) => d.group === g) as def (def.type)}
					<button onclick={() => add(def.type)} class="flex items-start gap-3 rounded-xl px-2.5 py-2 text-left hover:bg-white/10">
						<span class="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-white/10">
							<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d={def.icon} /></svg>
						</span>
						<span><span class="block text-sm font-medium">{def.name}</span><span class="block text-xs leading-snug text-muted">{def.description}</span></span>
					</button>
				{/each}
			</div>
			{/each}
			{/if}
			<p class="mt-4 px-1 text-xs leading-relaxed text-muted">{tr('Ziehen zum Verschieben, Ecke unten rechts für die Größe. Raster 8 px, mit Alt frei. Entf löscht, Strg+D verdoppelt, Pfeiltasten schieben.')}</p>
		</aside>

		<div class="relative min-w-0 flex-1 overflow-hidden" bind:clientWidth={areaW} bind:clientHeight={areaH}>
			<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
			<div class="absolute inset-0" onclick={() => (selectedId = null)}></div>
			<div
				class="absolute top-1/2 left-1/2 overflow-hidden rounded-lg shadow-2xl ring-1 ring-white/15"
				style="width:{layout.canvas.w * scale}px;height:{layout.canvas.h * scale}px;transform:translate(-50%,-50%)"
			>
				<div class="absolute top-0 left-0 origin-top-left {pageLight ? 'wd-hell' : ''}" style="width:{layout.canvas.w}px;height:{layout.canvas.h}px;transform:scale({scale}){rundungStil(layout.rundung)}">
					<div class="absolute inset-0" style="background:{pageLight ? '#F6F7F9' : '#0B0E14'}"></div>
					<div class="absolute inset-0" style="opacity:{(bg.opacity ?? 100) / 100}">
					{#if bg.type === 'sky'}
						<Sky condition={skyCond} width={layout.canvas.w} height={layout.canvas.h} light={pageLight} sketch={bg.house ? { ink: lineInk(bg.house.style, !pageLight, bg.house.sat ?? 100), opacity: bg.house.opacity ?? 60, gain: inkGain(bg.house.dark ?? 50) } : undefined} />
					{:else if bg.type === 'motiv'}
						<Motiv motiv={bg.motiv === 'kernhell' ? 'kern' : bg.motiv} c1={bg.c1} c2={bg.c2} c3={bg.c3} tempo={bg.tempo} width={layout.canvas.w} height={layout.canvas.h} light={pageLight} />
					{:else}
						<div class="absolute inset-0" style="background:{bg.color}"></div>
					{/if}
					{#if bg.house}<HouseSketchBg cfg={bg.house} light={pageLight} w={layout.canvas.w} h={layout.canvas.h} />{/if}
					</div>
					<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
					<div class="absolute inset-0" onclick={() => (selectedId = null)}></div>
					{#each layout.widgets as w (w.id)}
						{@const def = WIDGETS[w.type]}
						{@const kf = knopfFarbe(w, layout.knopf)}
						<div class="absolute {kf ? 'wd-knopf' : ''} {rahmenKlasse(w)}" style="left:{w.x}px;top:{w.y}px;width:{w.w}px;height:{w.h}px{kf ? ';--wd-knopf:' + kf : ''}">
							<div class="pointer-events-none h-full w-full">
								{#if def}<def.component {...widgetProps(w, layout.knopf)} w={w.w} h={w.h} editing={true} />{:else}<div class="h-full rounded-xl border border-dashed border-white/30"></div>{/if}
							</div>
							<!-- svelte-ignore a11y_no_static_element_interactions -->
							<div
								class="absolute inset-0 cursor-move rounded-md"
								style="outline:{(selectedId === w.id ? 3 : 1.5) / scale}px {selectedId === w.id ? tr('solid #FFB878') : 'dashed rgba(255,255,255,.28)'};outline-offset:{2 / scale}px"
								onpointerdown={(e) => startDrag(e, w, 'move')}
								onpointermove={onMove}
								onpointerup={endDrag}
								onpointercancel={endDrag}
							></div>
							{#if selectedId === w.id}
								<!-- svelte-ignore a11y_no_static_element_interactions -->
								<div
									class="absolute cursor-nwse-resize rounded-sm bg-glow"
									style="width:{16 / scale}px;height:{16 / scale}px;right:{-8 / scale}px;bottom:{-8 / scale}px"
									onpointerdown={(e) => startDrag(e, w, 'resize')}
									onpointermove={onMove}
									onpointerup={endDrag}
									onpointercancel={endDrag}
								></div>
							{/if}
						</div>
					{/each}
				</div>
			</div>
		</div>

		<aside class="w-80 shrink-0 overflow-y-auto border-l border-white/10 p-4" aria-label={tr('Einstellungen')}>
			{#if selected && selDef}
				<div class="flex items-start gap-3">
					<span class="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-glow/15 text-glow">
						<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d={selDef.icon} /></svg>
					</span>
					<div class="min-w-0 flex-1">
						<h2 class="text-base leading-tight font-semibold">{selDef.name}</h2>
						<p class="mt-0.5 text-xs leading-snug text-muted">{selDef.description}</p>
					</div>
					<button onclick={() => (selectedId = null)} class="rounded-lg px-2 py-1 text-sm text-muted hover:bg-white/10">{tr('Fertig')}</button>
				</div>
				<div class="mt-3 flex flex-wrap gap-1.5">
					<button onclick={() => copyWidget()} class="rounded-lg bg-white/[.06] px-2.5 py-1.5 text-xs hover:bg-white/10" title={tr('Strg+C – auf dieser oder einer anderen Seite mit Strg+V einfügen')}>{tr('Kopieren')}</button>
					<button onclick={() => copyWidget(true)} class="rounded-lg bg-white/[.06] px-2.5 py-1.5 text-xs hover:bg-white/10" title={tr('Strg+X')}>{tr('Ausschneiden')}</button>
					<button onclick={duplicate} class="rounded-lg bg-white/[.06] px-2.5 py-1.5 text-xs hover:bg-white/10" title={tr('Strg+D')}>{tr('Duplizieren')}</button>
					<button onclick={remove} class="rounded-lg px-2.5 py-1.5 text-xs text-red-200 hover:bg-red-400/10" title={tr('Entf')}>{tr('Löschen')}</button>
				</div>
				<div class="mt-5 flex flex-col gap-5">
					{#each [{ title: tr('Inhalt'), list: selDef.fields.filter((f) => f.kind !== 'select' && f.kind !== 'range' && (!f.show || f.show(selected!.props))) }, { title: tr('Darstellung'), list: selDef.fields.filter((f) => (f.kind === 'select' || f.kind === 'range') && !(f.key === 'color' && hatKnopf(selected!.type)) && (!f.show || f.show(selected!.props))) }] as sec (sec.title)}
						{#if sec.list.length}
							<section class="flex flex-col gap-4 rounded-2xl border border-white/[.07] bg-white/[.025] p-3.5">
								<h3 class="text-[11px] font-semibold tracking-[.14em] text-muted uppercase">{sec.title}</h3>
								{#each sec.list as f (f.key)}
									{#if f.kind === 'select'}
										<FieldInput
											label={tr(f.label ?? '')}
											options={f.options}
											value={String(selected.props[f.key] ?? selDef.defaults?.[f.key] ?? f.options[0]?.value ?? '')}
											onchange={(v) => change(() => (selected!.props[f.key] = v))}
										/>
									{:else if f.kind === 'entity'}
										<div class="flex flex-col gap-1.5">
											<span class="text-sm font-medium">{tr(f.label ?? '')}</span>
											<EntityPicker
												value={String(selected.props[f.key] ?? '')}
												domains={f.domains}
												onpick={(id) => change(() => (selected!.props[f.key] = id))}
											/>
										</div>
									{:else if f.kind === 'agent'}
										<label class="flex flex-col gap-1.5">
											<span class="text-sm font-medium">{tr(f.label ?? '')}</span>
											<select
												class="{fieldCls} bg-[#1a1930]"
												value={String(selected.props[f.key] ?? '')}
												onfocus={loadAgents}
												onpointerdown={loadAgents}
												onchange={(e) => change(() => (selected!.props[f.key] = e.currentTarget.value))}
											>
												<option value="">{tr('Standard von Home Assistant')}</option>
												{#each agentList ?? [] as a (a.id)}<option value={a.id}>{a.name} ({a.id})</option>{/each}
												{#if selected.props[f.key] && !(agentList ?? []).some((a) => a.id === selected!.props[f.key])}<option value={String(selected.props[f.key])}>{String(selected.props[f.key])}</option>{/if}
											</select>
											<span class="text-xs text-muted">{tr('Für Claude: in Home Assistant die Integration „Anthropic“ hinzufügen.')}</span>
										</label>
									{:else if f.kind === 'range'}
										{@const rv = Number(selected.props[f.key] ?? f.def)}
										<label class="flex flex-col gap-1.5">
											<span class="flex items-center justify-between text-sm font-medium">{tr(f.label ?? '')}<span class="text-xs text-muted tabular-nums">{Number.isFinite(rv) ? rv : f.def}{f.unit ? ' ' + f.unit : ''}</span></span>
											<input type="range" min={f.min} max={f.max} step={f.step} value={Number.isFinite(rv) ? rv : f.def} oninput={(e) => slideProp(f.key, Number(e.currentTarget.value))} onchange={(e) => slideProp(f.key, Number(e.currentTarget.value), true)} />
										</label>
									{:else if f.kind === 'hwsystem'}
										<label class="flex flex-col gap-1.5">
											<span class="text-sm font-medium">{tr(f.label ?? '')}</span>
											<select class="{fieldCls} bg-[#1a1930]" value={String(selected.props[f.key] ?? '')} onfocus={loadSysteme} onpointerdown={loadSysteme} onchange={(e) => change(() => (selected!.props[f.key] = e.currentTarget.value))}>
												{#each sysList ?? [{ id: '', name: tr('ViuCore-Rechner') }] as sy (sy.id)}<option value={sy.id}>{sy.name}</option>{/each}
												{#if selected.props[f.key] && !(sysList ?? []).some((sy) => sy.id === selected!.props[f.key])}<option value={String(selected.props[f.key])}>{String(selected.props[f.key])}</option>{/if}
											</select>
											<a href="/admin/system" target="_blank" rel="noopener" class="text-xs text-glow underline">{tr('Systeme verwalten')}</a>
										</label>
									{:else if f.kind === 'photo'}
										<PhotoField label={tr(f.label ?? '')} value={String(selected.props[f.key] ?? '')} onchange={(v) => change(() => (selected!.props[f.key] = v))} />
									{:else if f.kind === 'regeln'}
										<RegelListe label={tr(f.label ?? '')} value={selected.props[f.key]} entity={String(selected.props.entity ?? '')} feldCls={fieldCls} aendern={(r) => change(() => (selected!.props[f.key] = r))} tippen={(r) => (selected!.props[f.key] = r)} beginn={beginEdit} ende={endEdit} />
									{:else if f.kind === 'webhook'}
										<label class="flex flex-col gap-1.5">
											<span class="text-sm font-medium">{tr(f.label ?? '')}</span>
											<select class="{fieldCls} bg-[#1a1930]" value={String(selected.props[f.key] ?? '')} onfocus={loadHooks} onpointerdown={loadHooks} onchange={(e) => change(() => (selected!.props[f.key] = e.currentTarget.value))}>
												<option value="">{tr('Bitte wählen …')}</option>
												{#each hookList ?? [] as h (h.id)}<option value={h.id}>{h.name}</option>{/each}
												{#if selected.props[f.key] && !(hookList ?? []).some((h) => h.id === selected!.props[f.key])}<option value={String(selected.props[f.key])}>{String(selected.props[f.key])}</option>{/if}
											</select>
											<span class="text-xs text-muted">{tr('Webhooks legst du unter Verwaltung → Automationen an.')}</span>
										</label>
									{:else if f.kind === 'seite'}
										<label class="flex flex-col gap-1.5">
											<span class="text-sm font-medium">{tr(f.label ?? '')}</span>
											<select class="{fieldCls} bg-[#1a1930]" value={String(selected.props[f.key] ?? '')} onchange={(e) => change(() => (selected!.props[f.key] = e.currentTarget.value))}>
												<option value="">{tr('– Seite wählen –')}</option>
												{#each Object.entries(data.pageTitles).filter(([s]) => s !== data.page.slug) as [s, name] (s)}<option value={s}>{name}</option>{/each}
											</select>
											<span class="text-xs text-muted">{tr('Geräte mit diesem Knopf dürfen die gewählte Seite automatisch anzeigen und bedienen.')}</span>
										</label>
									{:else if f.kind === 'menu'}
										<label class="flex flex-col gap-1.5">
											<span class="text-sm font-medium">{tr(f.label ?? '')}</span>
											<select
												class="{fieldCls} bg-[#1a1930]"
												value={String(selected.props[f.key] ?? '')}
												onchange={(e) => change(() => (selected!.props[f.key] = e.currentTarget.value))}
											>
												<option value="">{tr('– Menü wählen –')}</option>
												{#each Object.values(data.menus) as m (m.id)}<option value={m.id}>{m.name}</option>{/each}
											</select>
											<a href="/admin/menues" target="_blank" rel="noopener" class="text-xs text-glow underline">{tr('Menüs gestalten')}</a>
										</label>
									{:else}
										<label class="flex flex-col gap-1.5">
											<span class="text-sm font-medium">{tr(f.label ?? '')}</span>
											{#if f.multiline}
												<textarea
													class={fieldCls}
													rows="3"
													value={String(selected.props[f.key] ?? '')}
													onfocus={beginEdit}
													oninput={(e) => (selected!.props[f.key] = e.currentTarget.value)}
													onblur={endEdit}
												></textarea>
											{:else}
												<input
													class={fieldCls}
													placeholder={f.placeholder ?? ''}
													value={String(selected.props[f.key] ?? '')}
													onfocus={beginEdit}
													oninput={(e) => (selected!.props[f.key] = e.currentTarget.value)}
													onblur={endEdit}
												/>
											{/if}
										</label>
									{/if}
								{/each}
								{#if sec.title === tr('Inhalt') && selDef.autofill}
									<button type="button" onclick={runAutofill} class="rounded-xl bg-glow/15 px-3 py-2 text-sm font-medium text-glow hover:bg-glow/25">{tr('Entitäten automatisch zuordnen')}</button>
									{#if autoMsg}<p class="text-xs text-muted" role="status">{autoMsg}</p>{/if}
								{/if}
							</section>
						{/if}
					{/each}

					{#if hatKachel(selected.type)}
						<section class="flex flex-col gap-3 rounded-2xl border border-white/[.07] bg-white/[.025] p-3.5">
							<h3 class="text-[11px] font-semibold tracking-[.14em] text-muted uppercase">{tr('Rahmen')}</h3>
							<div class="grid grid-cols-3 gap-1 rounded-xl bg-black/20 p-1" role="group" aria-label={tr('Rahmen')}>
								{#each [{ v: '', n: tr('Mit Rahmen') }, { v: 'ohne', n: tr('Ohne Linie') }, { v: 'frei', n: tr('Ohne Kachel') }] as o (o.v)}
									{@const an = (selected.props.kartenRahmen ?? '') === o.v}
									<button type="button" class="min-h-9 rounded-lg px-1 text-xs {an ? 'bg-white/15 font-medium' : 'text-white/70'}" aria-pressed={an} onclick={() => change(() => { if (o.v) selected!.props.kartenRahmen = o.v; else delete selected!.props.kartenRahmen; })}>{o.n}</button>
								{/each}
							</div>
							<span class="text-xs text-muted">{tr('„Ohne Linie“ behält die Fläche, „Ohne Kachel“ zeigt nur den Inhalt auf dem Seitenhintergrund.')}</span>
						</section>
					{/if}
					{#if hatKnopf(selected.type)}
						<section class="flex flex-col gap-3 rounded-2xl border border-white/[.07] bg-white/[.025] p-3.5">
							<h3 class="text-[11px] font-semibold tracking-[.14em] text-muted uppercase">{tr('Knopffarbe')}</h3>
							<KnopfFarbe value={eigeneFarbe(selected)} wahl={[{ value: '', label: tr('Wie die Seite') }, { value: 'auto', label: tr('Standard') }]} onwahl={(v) => change(() => setzeEigene(selected!, v))} />
							<span class="text-xs text-muted">{tr('Färbt hervorgehobene Knöpfe und eingeschaltete Schalter. „Standard“ ist die übliche Farbe dieses Widgets, bei Lampen die echte Lampenfarbe.')}</span>
						</section>
					{/if}

					<fieldset class="grid grid-cols-4 gap-2">
						<legend class="mb-1.5 text-sm font-medium">{tr('Position und Größe')}</legend>
						{#each ['x', 'y', 'w', 'h'] as const as k (k)}
							<label class="flex flex-col gap-1 text-xs text-muted">
								{k === 'w' ? tr('Breite') : k === 'h' ? tr('Höhe') : k.toUpperCase()}
								<input
									type="number"
									class="{fieldCls} px-2"
									value={selected[k]}
									onfocus={beginEdit}
									oninput={(e) => {
										const n = Number(e.currentTarget.value);
										if (!Number.isNaN(n)) selected![k] = Math.max(k === 'w' || k === 'h' ? 40 : 0, Math.round(n));
									}}
									onblur={endEdit}
								/>
							</label>
						{/each}
					</fieldset>

					<div class="flex flex-wrap gap-2">
						<button onclick={duplicate} class="rounded-xl bg-white/10 px-3 py-2 text-sm hover:bg-white/15">{tr('Verdoppeln')}</button>
						<button onclick={() => reorder(1)} class="rounded-xl bg-white/10 px-3 py-2 text-sm hover:bg-white/15">{tr('Nach vorne')}</button>
						<button onclick={() => reorder(-1)} class="rounded-xl bg-white/10 px-3 py-2 text-sm hover:bg-white/15">{tr('Nach hinten')}</button>
						<button onclick={remove} class="rounded-xl bg-red-400/15 px-3 py-2 text-sm text-red-100 hover:bg-red-400/25">{tr('Löschen')}</button>
					</div>
				</div>
			{:else}
				<h2 class="text-lg font-semibold">{tr('Seite')}</h2>
				<p class="mt-1 text-sm text-muted">{tr('Wähle ein Widget auf der Bühne oder füge links eins hinzu.')}</p>
				<div class="mt-5 flex flex-col gap-4">
					<label class="flex flex-col gap-1.5">
						<span class="text-sm font-medium">{tr('Menü einblenden')}</span>
						<select
							class="{fieldCls} bg-[#1a1930]"
							value={layout.menu?.trigger ?? 'ganz'}
							onchange={(e) => change(() => (layout.menu = { ...layout.menu, trigger: e.currentTarget.value === 'ecke' ? 'ecke' : 'ganz' }))}
						>
							<option value="ganz">{tr('Berührung irgendwo auf der Seite')}</option>
							<option value="ecke">{tr('Nur Ecke oben links (2×2 cm)')}</option>
						</select>
						<span class="text-xs text-muted">{tr('„Nur Ecke“: Tippen auf Widgets öffnet kein Menü – gut für Seiten mit vielen Schaltern.')}</span>
					</label>
					<div class="flex flex-col gap-2">
						<span class="text-sm font-medium">{tr('Knopffarbe')}</span>
						<KnopfFarbe value={layout.knopf ?? ''} wahl={[{ value: '', label: tr('Standard je Widget') }]} onwahl={seitenFarbe} />
						<span class="text-xs text-muted">{tr('Gilt für alle Knöpfe und Schalter dieser Seite. Alarm, Schlösser und Familie behalten ihre Farben, weil sie dort eine Bedeutung haben.')}</span>
					</div>
					<div class="flex flex-col gap-3">
						<span class="flex items-center justify-between text-sm font-medium">{tr('Eckenrundung')}
							{#if layout.rundung}<button type="button" class="text-xs font-normal text-glow underline" onclick={() => change(() => delete layout.rundung)}>{tr('Wie im Design')}</button>{/if}
						</span>
						{#each [{ k: 'kachel', n: tr('Kacheln'), max: KACHEL_MAX, std: kachelStandard }, { k: 'knopf', n: tr('Knöpfe'), max: KNOPF_MAX, std: KNOPF_STANDARD }] as const as r (r.k)}
							{@const v = layout.rundung?.[r.k] ?? r.std}
							<label class="flex flex-col gap-1.5">
								<span class="flex items-center justify-between text-sm">{r.n}<span class="text-xs text-muted tabular-nums">{v} px</span></span>
								<input type="range" min="0" max={r.max} step="2" value={v} oninput={(e) => slideRund(r.k, Number(e.currentTarget.value))} onchange={(e) => slideRund(r.k, Number(e.currentTarget.value), true)} class="w-full accent-[var(--color-glow)]" />
							</label>
						{/each}
						<span class="text-xs text-muted">{tr('Gilt für alle Kacheln und Knöpfe dieser Seite, auch für Schalter im Stil „Pille“. Runde Knöpfe wie „Abspielen“ bleiben rund.')}</span>
					</div>
					<label class="flex flex-col gap-1.5">
						<span class="text-sm font-medium">{tr('Hintergrund')}</span>
						<select
							class="{fieldCls} bg-[#1a1930]"
							value={bg.type}
							onchange={(e) =>
								change(() => {
									const v = e.currentTarget.value;
									layout.background = { ...(v === 'sky' ? { type: 'sky' as const } : v === 'motiv' ? { type: 'motiv' as const, motiv: 'kern' } : { type: 'color' as const, color: '#14132a' }), opacity: layout.background.opacity, house: layout.background.house };
								})}
						>
							<option value="sky">{tr('Lebendiger Himmel')}</option>
							<option value="motiv">{tr('Bewegtes Motiv')}</option>
							<option value="color">{tr('Farbe')}</option>
						</select>
					</label>
					<label class="flex flex-col gap-1.5">
						<span class="flex items-center justify-between text-sm font-medium">{tr('Deckkraft')}<span class="text-xs text-muted tabular-nums">{bg.opacity ?? 100} %</span></span>
						<input type="range" min="10" max="100" step="5" value={bg.opacity ?? 100} oninput={(e) => slideBg(Number(e.currentTarget.value))} onchange={(e) => slideBg(Number(e.currentTarget.value), true)} class="w-full accent-[var(--color-glow)]" aria-label={tr('Deckkraft des Hintergrunds')} />
						<span class="text-xs text-muted">{tr('Weniger = ruhiger; darunter liegt die Grundfarbe des Designs (hell oder Nachtblau).')}</span>
					</label>
					{#if bg.type === 'sky'}
						<div class="flex flex-col gap-1.5">
							<span class="text-sm font-medium">{tr('Wetter für Wolken und Regen')}</span>
							<EntityPicker
								value={bg.weather ?? ''}
								domains={['weather']}
								onpick={(id) => change(() => (layout.background = { type: 'sky', weather: id, house: layout.background.house }))}
							/>
						</div>
					{:else if bg.type === 'motiv'}
						{@const mb = bg}
						<div class="flex flex-col gap-2">
							<span class="text-sm font-medium">{tr('Motiv')}</span>
							{#each [['marke', tr('Marke')], ['freundlich', tr('Hell & freundlich')], ['technisch', tr('Technisch')]] as [g, gl] (g)}
								<span class="text-xs text-muted">{gl}</span>
								<div class="grid grid-cols-2 gap-1.5">
									{#each MOTIVE.filter((m) => m.gruppe === g) as m (m.id)}
										<button
											type="button"
											class="flex min-h-11 items-center gap-2 rounded-xl border px-2 text-left text-sm {mb.motiv === m.id ? 'border-glow bg-glow/10' : 'border-white/10 bg-white/5 hover:bg-white/10'}"
											aria-pressed={mb.motiv === m.id}
											onclick={() => change(() => (layout.background = { type: 'motiv', motiv: m.id, tempo: mb.tempo, house: layout.background.house }))}
										>
											<span class="flex h-6 w-6 shrink-0 overflow-hidden rounded-md" style="background:{m.grund}">{#each m.farben as [, c] (c)}<i class="flex-1" style="background:{c}"></i>{/each}</span>
											<span class="min-w-0 truncate">{m.name}</span>
										</button>
									{/each}
								</div>
							{/each}
						</div>
						<div class="flex flex-wrap gap-2">
							{#each motivDef(mb.motiv).farben as [lbl], i (lbl)}
								{@const key = (['c1', 'c2', 'c3'] as const)[i]}
								<label class="flex flex-1 flex-col gap-1 text-xs text-muted">
									{lbl}
									<input
										type="color"
										value={motivFarbe(mb.motiv, i, mb[key])}
										onfocus={beginEdit}
										oninput={(e) => (layout.background = { ...mb, [key]: e.currentTarget.value })}
										onblur={endEdit}
										class="h-10 w-full min-w-14 rounded-lg border-white/15 bg-white/5"
									/>
								</label>
							{/each}
						</div>
						{#if mb.c1 || mb.c2 || mb.c3}<button type="button" class="self-start text-xs text-glow underline" onclick={() => change(() => (layout.background = { type: 'motiv', motiv: mb.motiv, tempo: mb.tempo, house: layout.background.house }))}>{tr('Farben zurücksetzen')}</button>{/if}
						<label class="flex flex-col gap-1.5">
							<span class="text-sm font-medium">{tr('Tempo ·')} {(mb.tempo ?? 1).toFixed(1).replace('.', ',')}×</span>
							<input type="range" min="0.3" max="3" step="0.1" value={mb.tempo ?? 1} onfocus={beginEdit} oninput={(e) => (layout.background = { ...mb, tempo: Number(e.currentTarget.value) })} onblur={endEdit} class="accent-[var(--color-glow)]" />
						</label>
					{:else}
						<label class="flex flex-col gap-1.5">
							<span class="text-sm font-medium">{tr('Farbe')}</span>
							<input
								type="color"
								value={bg.color}
								onfocus={beginEdit}
								oninput={(e) => (layout.background = { type: 'color', color: e.currentTarget.value, house: layout.background.house })}
								onblur={endEdit}
								class="h-11 w-full rounded-xl border-white/15 bg-white/5"
							/>
						</label>
					{/if}
					<div class="flex flex-col gap-2 rounded-xl bg-white/5 p-3">
						<label class="flex items-center gap-2 text-sm font-medium">
							<input type="checkbox" class="rounded border-white/30 bg-white/5 text-glow" checked={!!bg.house} onchange={(e) => change(() => (layout.background = { ...layout.background, house: e.currentTarget.checked ? { pos: 'rechts', size: 70, opacity: 55, rotate: false } : undefined }))} />
							{tr('Haus als Bleistift-Skizze im Hintergrund')}
						</label>
						{#if bg.house}
							{@const hs = bg.house}
							<div class="grid grid-cols-3 gap-1 rounded-lg bg-black/20 p-1 text-sm" role="group" aria-label={tr('Position')}>
								{#each [['links', tr('Links'), 0], ['mitte', tr('Mitte'), 50], ['rechts', tr('Rechts'), 100]] as [v, l, x] (v)}
									{@const cur = hs.x ?? (hs.pos === 'links' ? 0 : hs.pos === 'mitte' ? 50 : 100)}
									<button class="rounded-md py-1 {cur === x ? 'bg-white/15 font-medium' : 'text-white/70'}" onclick={() => change(() => (layout.background = { ...layout.background, house: { ...hs, pos: v as 'links', x: Number(x) } }))}>{l}</button>
								{/each}
							</div>
							<label class="flex flex-col gap-1 text-xs">{tr('Größe')} {hs.size} %<input type="range" min="30" max="100" step="5" value={hs.size} onchange={(e) => change(() => (layout.background = { ...layout.background, house: { ...hs, size: Number(e.currentTarget.value) } }))} /></label>
							{@const hx = hs.x ?? (hs.pos === 'links' ? 0 : hs.pos === 'mitte' ? 50 : 100)}
							<label class="flex flex-col gap-1 text-xs">{tr('Links ↔ rechts')} {hx} %<input type="range" min="-50" max="150" step="1" value={hx} oninput={(e) => slideHouse({ x: Number(e.currentTarget.value) })} onchange={(e) => slideHouse({ x: Number(e.currentTarget.value) }, true)} /></label>
							<label class="flex flex-col gap-1 text-xs">{tr('Unten ↕ oben')} {(hs.lift ?? 0) > 0 ? '+' : ''}{hs.lift ?? 0} % {(hs.lift ?? 0) === 0 ? tr('(auf dem Hügel)') : ''}<input type="range" min="-60" max="100" step="1" value={hs.lift ?? 0} oninput={(e) => slideHouse({ lift: Number(e.currentTarget.value) })} onchange={(e) => slideHouse({ lift: Number(e.currentTarget.value) }, true)} /></label>
							<label class="flex flex-col gap-1 text-xs">{tr('Deckkraft')} {hs.opacity} %<input type="range" min="15" max="100" step="5" value={hs.opacity} onchange={(e) => change(() => (layout.background = { ...layout.background, house: { ...hs, opacity: Number(e.currentTarget.value) } }))} /></label>
							<div class="flex flex-col gap-1 text-xs">{tr('Zeichenstil')}
								<div class="grid grid-cols-2 gap-1 rounded-lg bg-black/20 p-1 text-sm" role="group" aria-label={tr('Zeichenstil')}>
									{#each LINE_STYLES as st (st.value)}
										<button title={tr(st.hint ?? '')} class="min-h-9 rounded-md px-2 py-1 text-left {(hs.style ?? 'standard') === st.value ? 'bg-white/15 font-medium' : 'text-white/70'}" onclick={() => change(() => (layout.background = { ...layout.background, house: { ...hs, style: st.value } }))}>{tr(st.label ?? '')}</button>
									{/each}
								</div>
							</div>
							<label class="flex flex-col gap-1 text-xs">{tr('Dunkelheit der Striche')} {hs.dark ?? 50} %<input type="range" min="0" max="100" step="5" value={hs.dark ?? 50} onchange={(e) => change(() => (layout.background = { ...layout.background, house: { ...hs, dark: Number(e.currentTarget.value) } }))} /></label>
							<label class="flex flex-col gap-1 text-xs">{tr('Sättigung')} {hs.sat ?? 100} %<input type="range" min="0" max="100" step="5" value={hs.sat ?? 100} onchange={(e) => change(() => (layout.background = { ...layout.background, house: { ...hs, sat: Number(e.currentTarget.value) } }))} /></label>
							<label class="flex items-center gap-2 text-xs"><input type="checkbox" class="rounded border-white/30 bg-white/5 text-glow" checked={hs.rotate} onchange={(e) => change(() => (layout.background = { ...layout.background, house: { ...hs, rotate: e.currentTarget.checked } }))} /> {tr('Langsam drehen')}</label>
							<p class="text-xs text-muted">Nutzt das Hausmodell aus Verwaltung → Haus &amp; Netzwerk.</p>
						{/if}
					</div>
					<p class="text-sm text-muted">{layout.widgets.length} {tr('Widgets · Bühne')} {layout.canvas.w}×{layout.canvas.h}</p>
				</div>
			{/if}
		</aside>
	</div>
	{#if knopfFrage}
		<KnopfFrage widgets={knopfFrage.widgets} onantwort={knopfAntwort} />
	{/if}
</div>
