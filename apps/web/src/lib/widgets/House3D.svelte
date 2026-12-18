<script lang="ts">
	import { t as tr } from '#lib/i18n.svelte.ts';
	// Haus in 3D: Lampen leuchten live, PV glüht nach Leistung, WLAN-Mesh mit Ausleuchtung je Etage
	import { onMount } from 'svelte';
	import { useLive } from '#lib/live.svelte.ts';
	import { useTheme } from '#lib/theme.svelte.ts';
	import View3D from '#lib/house/View3D.svelte';
	import { area, houseEntities, isOnline, rssiColor, sortedFloors, type HouseModel } from '#lib/house/model.ts';
	import type { DeviceHit, Mode, Paper } from '#lib/house/scene.ts';
	import { WIDGETS } from './registry';
	import { suppressMenu } from '#lib/menuGuard.ts';
	import { inkGain, lineInk, type LineStyle } from '#lib/house/lineStyles.ts';

	// Ansichten zum Umschalten auf dem Tablet: Foto, Skizze (Papier) und die Bleistift-Stile
	const VIEWS: { k: string; l: string }[] = [
		{ k: 'foto', l: tr('Foto') },
		{ k: 'skizze', l: tr('Skizze') },
		{ k: 'architektur', l: tr('Architektur') },
		{ k: 'handskizze', l: tr('Handzeichnung') },
		{ k: 'blaupause', l: tr('Blaupause') },
		{ k: 'konstruktion', l: tr('Konstruktion') }
	];
	const STORE = 'viucore:haus-ansicht';

	let { mode = 'haus', rotate = 'ja', floor = '', explode = '', title = '', legend = 'ja', quality = 'hoch', paper = 'tinte', licht = 'echtzeit', lineStyle = 'architektur', inkDark = '50', inkSat = '100', umschalter = 'ja', etiketten = 'leitlinie', kachel = 'ja' }: { kachel?: string; etiketten?: string; umschalter?: string; lineStyle?: LineStyle; inkDark?: string; inkSat?: string; licht?: string; mode?: Mode; rotate?: string; floor?: string; explode?: string; title?: string; legend?: string; quality?: 'hoch' | 'sparsam'; paper?: Paper } = $props();
	const live = useLive();
	// gewählte Ansicht (null = wie im Editor eingestellt), merkt sich das Tablet
	let view = $state<string | null>(null);
	let menu = $state(false);
	$effect(() => {
		try {
			const v = localStorage.getItem(STORE);
			if (v && VIEWS.some((x) => x.k === v)) view = v;
		} catch {}
	});
	function pick(k: string) {
		view = k;
		menu = false;
		try {
			localStorage.setItem(STORE, k);
		} catch {}
	}
	let switchable = $derived(umschalter === 'ja' && (mode === 'haus' || mode === 'skizze' || mode === 'linien'));
	let effMode = $derived<Mode>(!switchable || view === null ? mode : view === 'foto' ? 'haus' : view === 'skizze' ? 'skizze' : 'linien');
	let effStyle = $derived<LineStyle>(switchable && view && view !== 'foto' && view !== 'skizze' ? (view as LineStyle) : lineStyle);
	let current = $derived(effMode === 'haus' ? 'foto' : effMode === 'skizze' ? 'skizze' : effMode === 'linien' ? effStyle : '');
	const theme = useTheme();
	let model = $state<HouseModel | null>(null);
	let missing = $state(false);
	let clients = $state<Record<string, { clients: number }>>({});

	async function load() {
		try {
			const r = await fetch('/api/house');
			if (r.ok) {
				const m = (await r.json()) as HouseModel | null;
				missing = !m;
				if (m && m.updated !== model?.updated) model = m;
			}
		} catch {}
	}
	async function loadNet() {
		if (mode !== 'netz') return;
		try {
			const r = await fetch('/api/house/net');
			if (r.ok) clients = await r.json();
		} catch {}
	}
	onMount(() => {
		load();
		loadNet();
		const a = setInterval(load, 5 * 60_000);
		const b = setInterval(loadNet, 30_000);
		return () => (clearInterval(a), clearInterval(b));
	});

	let ids = $derived(houseEntities(model));
	let stamp = $derived(ids.map((id) => live?.get(id)?.last_updated ?? '').join('|'));
	const get = (id: string) => live?.get(id);
	let opts = $derived({
		mode: effMode,
		light: theme.light,
		autoRotate: rotate === 'ja',
		explode: explode === '' ? undefined : Number(explode),
		floor,
		quality,
		paper,
		day: licht === 'tag',
		interactive: true,
		lineStyle: effStyle,
		ink: lineInk(effStyle, !theme.light, Number(inkSat)),
		inkGain: inkGain(Number(inkDark)),
		floorTags: etiketten === 'aus',
		backdrop: kachel !== 'nein',
		// keine Schilder an Mäher, Sauger, Grill – Gerät antippen öffnet sein Widget
		deviceTags: false
	});

	// ---------- Gerät angetippt → passendes Widget als Fenster ----------
	let dev = $state<DeviceHit | null>(null);
	// Nach dem Öffnen kurz keine Berührungen annehmen: Touch-Geräte schicken nach dem Tipp noch einen Klick nach,
	// der sonst sofort wieder schließt – oder im Fenster einen Schalter trifft.
	let devReady = $state(false);
	let devTimer: ReturnType<typeof setTimeout> | undefined;
	function openDev(d: DeviceHit) {
		dev = d;
		devReady = false;
		clearTimeout(devTimer);
		devTimer = setTimeout(() => (devReady = true), 450);
	}
	const dom = (e: string) => e.split('.')[0];
	const steuer = (e: string, name: string) => (!e ? [] : dom(e) === 'light' ? [{ type: 'lightplus', props: { entity: e, name } }] : ['switch', 'input_boolean', 'fan', 'valve'].includes(dom(e)) ? [{ type: 'toggle', props: { entity: e, name } }] : dom(e) === 'cover' ? [{ type: 'cover', props: { entity: e, name } }] : dom(e) === 'event' ? [] : [{ type: 'value', props: { entity: e, name, decimals: '0' } }]);
	let devWidgets = $derived.by(() => {
		const d = dev;
		if (!d) return [];
		const name = d.name || String(live?.get(d.entity)?.attributes.friendly_name ?? '');
		const list: { type: string; props: Record<string, unknown> }[] =
			d.kind === 'maeher' ? [{ type: 'mower', props: { entity: d.entity, name } }]
			: d.kind === 'sauger' ? [{ type: 'vacuum', props: { entity: d.entity, name } }]
			: d.kind === 'grill' ? [{ type: 'value', props: { entity: d.entity, name, decimals: '0' } }, ...steuer(d.entity2, name + tr(' · Licht'))]
			: d.kind === 'garage' ? [...steuer(d.entity, name), ...steuer(d.entity2, name + tr(' · Licht'))]
			: [...steuer(d.entity, name), ...steuer(d.entity2, name)];
		return list.filter((x) => WIDGETS[x.type]).map((x) => {
			const def = WIDGETS[x.type];
			const w = Math.min(def.size.w, 460);
			return { def, props: { ...def.defaults, ...x.props }, w, h: Math.max(150, Math.min(def.size.h, 380)) };
		});
	});
	// Etiketten hell (Action-Violett) auf hellem Grund: heller Modus oder Papier-Skizze
	// Zusammenfassung für die Ecke
	let net = $derived.by(() => {
		if (!model) return { total: 0, off: 0, clients: 0 };
		const devs = model.floors.flatMap((f) => f.net);
		void stamp;
		const off = devs.filter((d) => d.statusEntity && isOnline(live?.get(d.statusEntity)?.state, d.statusEntity) === false).length;
		const cl = devs.reduce((s, d) => s + (d.clientsEntity ? Number(live?.get(d.clientsEntity)?.state) || 0 : clients[d.id]?.clients ?? 0), 0);
		return { total: devs.length, off, clients: cl };
	});
	// Etagen-Explorer (Haus/Energie): Auswahl über Leiste oder Antippen
	let sel = $state<string | null>(null);
	let explorer = $derived((effMode === 'haus' || effMode === 'energie' || effMode === 'skizze' || effMode === 'linien') && !!model && model.floors.length > 1);
	let floors = $derived(model ? sortedFloors(model).toReversed() : []);
	let selFloor = $derived(floors.find((f) => f.id === sel));
	let selInfo = $derived.by(() => {
		void stamp;
		const f = selFloor;
		if (!f) return null;
		const on = f.lamps.filter((l) => live?.get(l.entity)?.state === 'on').length;
		return { name: f.name, m2: Math.round(area(f.outline)), lamps: f.lamps.length, on, rooms: f.walls.length, net: f.net.length };
	});
	// Geräte der gewählten Etage – beim Erdgeschoss zusätzlich alles vom Grundstück
	const OBJ_DE: Record<string, string> = { ueberdachung: tr('Überdachung'), grill: tr('Grill'), regner: tr('Regner'), garage: tr('Garage'), carport: tr('Carport'), gartenhaus: tr('Gartenhütte'), treppe: tr('Treppe') };
	let selDevices = $derived.by(() => {
		void stamp;
		const f = selFloor;
		if (!f || !model) return [];
		const nm = (e: string) => String(live?.get(e)?.attributes.friendly_name ?? e);
		const list: (DeviceHit & { on: boolean | null })[] = [];
		const lamp = (l: { name: string; entity: string }) => l.entity && list.push({ kind: 'lampe', name: l.name || nm(l.entity), entity: l.entity, entity2: '', on: live?.get(l.entity)?.state === 'on' });
		for (const l of f.lamps) lamp(l);
		for (const r of model.robots ?? []) if (r.entity && (r.kind === 'sauger' ? r.floor === f.id : f.level === 0)) list.push({ kind: r.kind, name: r.name || nm(r.entity), entity: r.entity, entity2: '', on: null });
		if (f.level === 0) {
			for (const l of model.lamps ?? []) lamp(l);
			for (const o of model.objects ?? []) if (o.entity || o.entity2) list.push({ kind: o.kind, name: o.name || OBJ_DE[o.kind] || o.kind, entity: o.entity, entity2: o.entity2, on: null });
		}
		return list;
	});
	let hint = $state(true);
	$effect(() => {
		const t = setTimeout(() => (hint = false), 7000);
		return () => clearTimeout(t);
	});
	let lampsOn = $derived.by(() => {
		void stamp;
		return model ? model.floors.flatMap((f) => f.lamps).filter((l) => live?.get(l.entity)?.state === 'on').length : 0;
	});
</script>

<div class="{kachel === 'nein' ? '' : 'wd-card'} relative h-full w-full overflow-hidden">
	{#if missing}
		<div class="grid h-full place-items-center p-6 text-center">
			<div>
				<div class="wd-label text-[18px]">{tr('Noch kein Hausmodell')}</div>
				<div class="wd-sub mt-1 text-[14px]">In der Verwaltung unter „Haus &amp; Netzwerk“ anlegen – per Foto-Assistent oder im Editor.</div>
			</div>
		</div>
	{:else}
		<View3D {model} {opts} {get} {clients} {stamp} bind:selected={sel} ondevice={openDev} labels={etiketten} labelsLight={theme.light || (effMode === 'skizze' && paper !== 'blaupause') || (kachel !== 'nein' && (effMode === 'haus' || effMode === 'energie') && quality === 'hoch' && (licht === 'tag' || live?.get('sun.sun')?.state === 'above_horizon'))} />
		{#if explorer}
			<nav class="absolute right-3 flex flex-col gap-1.5 {switchable ? 'bottom-3' : 'top-1/2 -translate-y-1/2'}" aria-label={tr('Etagen')}>
				<button class="chip {sel === null ? 'on' : ''}" onclick={() => (sel = null)}>{tr('Haus')}</button>
				{#each floors as f (f.id)}
					<button class="chip {sel === f.id ? 'on' : ''}" onclick={() => (sel = sel === f.id ? null : f.id)}>{f.name.replace(/geschoss.*$/i, 'G').replace(/^Erd/, 'E').replace(/^Ober/, 'O').replace(/^Dach/, 'D').replace(/^Keller.*/i, 'KG')}</button>
				{/each}
			</nav>
			{#if selInfo}
				<div class="info pointer-events-none absolute bottom-3 left-3 max-w-[min(560px,calc(100%-90px))] rounded-2xl px-4 py-3">
					<div class="wd-label text-[17px] font-semibold">{selInfo.name}</div>
					<div class="wd-sub mt-0.5 flex flex-wrap gap-x-3 text-[13px]">
						<span>{selInfo.m2} m²</span>
						{#if selInfo.lamps}<span>💡 {selInfo.on}/{selInfo.lamps} {tr('an')}</span>{/if}
						{#if selInfo.net}<span>📶 {selInfo.net} {tr('Geräte')}</span>{/if}
					</div>
					{#if selDevices.length}
						<div class="pointer-events-auto mt-2.5 flex flex-wrap gap-1.5" role="group" aria-label={tr('Geräte')}>
							{#each selDevices as d, i (i)}
								<button class="dev" class:on={d.on === true} onpointerdown={() => suppressMenu()} onclick={() => openDev(d)}><i aria-hidden="true"></i>{d.name}</button>
							{/each}
						</div>
					{/if}
				</div>
			{:else if hint}
				<div class="plate pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 text-[12px]">{tr('Reinzoomen oder Etage antippen')}</div>
			{/if}
		{/if}
		<div class="pointer-events-none absolute top-3 left-4 flex flex-col gap-1">
			{#if title}<div class="wd-eyebrow">{title}</div>{/if}
			{#if mode === 'netz' && net.total}
				<div class="plate self-start text-[15px]">{net.total} {tr('Geräte im Mesh ·')} {net.clients} {tr('verbunden')}</div>
				{#if net.off}<div class="wd-ink text-[14px] font-semibold text-[#FF8A9A]">{net.off} {tr('offline')}</div>{/if}
			{:else if (mode === 'haus' || mode === 'grundriss') && model}
				<div class="plate self-start text-[13px]">{lampsOn ? lampsOn === 1 ? tr('1 Licht an') : tr('{lampsOn} Lichter an', { lampsOn }) : tr('Alle Lichter aus')}</div>
			{/if}
		</div>
		{#if switchable}
			<div class="absolute top-3 right-3 flex flex-col items-end gap-1.5">
				<button class="chip" aria-expanded={menu} aria-haspopup="true" onclick={() => (menu = !menu)}>{VIEWS.find((v) => v.k === current)?.l ?? tr('Ansicht')} ▾</button>
				{#if menu}
					<div class="menu flex flex-col gap-1 rounded-2xl p-1.5" role="menu" aria-label={tr('Ansicht')}>
						{#each VIEWS as v (v.k)}
							<button class="chip text-left {current === v.k ? 'on' : ''}" role="menuitemradio" aria-checked={current === v.k} onclick={() => pick(v.k)}>{v.l}</button>
						{/each}
					</div>
				{/if}
			</div>
		{/if}
		{#if mode === 'netz' && legend === 'ja'}
			<div class="pointer-events-none absolute right-3 bottom-3 plate flex items-center gap-1.5 py-1.5 text-[11px]">
				{#each [[-55, tr('sehr gut')], [-65, tr('gut')], [-72, tr('mittel')], [-80, tr('schwach')], [-90, tr('kein Empfang')]] as [r, l] (l)}
					<span class="flex items-center gap-1"><i class="h-2.5 w-2.5 rounded-full" style="background:{rssiColor(Number(r))}"></i>{l}</span>
				{/each}
			</div>
		{/if}
	{/if}
	{#if dev && devWidgets.length}
		<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
		<div class="devpop fixed inset-0 z-40 grid place-items-center p-6" style:pointer-events={devReady ? 'auto' : 'none'} onclick={() => (dev = null)}>
			<div class="flex max-h-full flex-col gap-3 overflow-y-auto" role="dialog" aria-modal="true" aria-label={dev.name || tr('Gerät')} tabindex="-1" onclick={(e) => e.stopPropagation()}>
				{#each devWidgets as x, i (i)}
					<div class="relative" style="width:{x.w}px;height:{x.h}px"><x.def.component {...x.props} w={x.w} h={x.h} /></div>
				{/each}
				<button class="chip self-center" onclick={() => (dev = null)}>{tr('Schließen')}</button>
			</div>
		</div>
	{/if}
</div>

<style>
	.devpop {
		background: rgba(6, 8, 18, 0.74);
		backdrop-filter: none;
		animation: devin 0.18s ease-out;
	}
	@keyframes devin {
		from {
			opacity: 0;
		}
	}
	.plate {
		padding: 3px 10px;
		border-radius: 999px;
		color: rgba(255, 255, 255, 0.9);
		background: rgba(10, 12, 26, 0.45);
	}
	.dev {
		display: inline-flex;
		align-items: center;
		gap: 7px;
		min-height: 40px;
		padding: 6px 12px;
		border-radius: 999px;
		font-size: 13px;
		font-weight: 600;
		color: rgba(255, 255, 255, 0.92);
		background: rgba(255, 255, 255, 0.1);
		box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.14);
	}
	.dev i {
		width: 7px;
		height: 7px;
		border-radius: 50%;
		background: rgba(255, 255, 255, 0.35);
	}
	.dev.on i {
		background: #ffd36e;
		box-shadow: 0 0 8px #ffd36e;
	}
	.chip {
		min-width: 48px;
		min-height: 44px;
		padding: 8px 12px;
		border-radius: 999px;
		font-size: 13px;
		font-weight: 600;
		color: rgba(255, 255, 255, 0.85);
		background: rgba(12, 12, 28, 0.55);
		box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.14);
		transition: all 0.25s;
	}
	.chip.on {
		color: #0b1016;
		background: linear-gradient(180deg, #a6f4ff, #6fd8e8);
		box-shadow:
			0 0 18px rgba(126, 232, 240, 0.55),
			inset 0 1px 0 rgba(255, 255, 255, 0.6);
		transform: scale(1.06);
	}
	.menu {
		background: rgba(12, 12, 28, 0.72);
		box-shadow: 0 12px 30px rgba(0, 0, 0, 0.35);
		animation: rise 0.2s ease-out;
	}
	.info {
		background: linear-gradient(135deg, rgba(14, 16, 34, 0.78), rgba(14, 16, 34, 0.55));
		box-shadow:
			inset 0 0 0 1px rgba(126, 232, 240, 0.35),
			0 10px 30px rgba(0, 0, 0, 0.35);
		animation: rise 0.35s ease-out;
	}
	@keyframes rise {
		from {
			opacity: 0;
			transform: translateY(8px);
		}
	}
</style>
