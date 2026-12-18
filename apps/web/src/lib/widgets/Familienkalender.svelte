<script lang="ts">
	import { t as tr, gebiet } from '#lib/i18n.svelte.ts';
	// Familien-Terminkalender: Woche, Monat oder Liste – Farben der Personen, direkt am Tablet eintragen.
	// Optional kommen Termine aus bis zu zwei Home-Assistant-Kalendern dazu (nur lesen).
	import { onMount } from 'svelte';
	import { uid } from '#lib/util.ts';
	import { CARD } from './util';
	import { EMPTY_FAMILIE, WDH, addDays, dayKey, jahre, parseDay, terminFarben, termineIn, weekStart, type Familie, type Termin, type Vorkommen } from '#lib/familie.ts';

	let {
		title = tr('Familienkalender'),
		ansicht = 'woche',
		tage = '14',
		kalender = '',
		kalender2 = '',
		w = 900
	}: { title?: string; ansicht?: string; tage?: string; kalender?: string; kalender2?: string; w?: number } = $props();

	let f = $state.raw<Familie>(EMPTY_FAMILIE);
	let now = $state(new Date());
	let offset = $state(0); // Wochen bzw. Monate vor/zurück
	let filter = $state(''); // Personen-ID
	type HaEv = { tag: string; zeit: string; titel: string; cal: number };
	let ha = $state.raw<HaEv[]>([]);
	let edit = $state<(Termin & { neu: boolean; ganztag: boolean }) | null>(null);
	let busy = $state(false);
	let fehler = $state('');
	let titelEl = $state<HTMLInputElement | null>(null);

	async function load() {
		try {
			const r = await fetch('/api/familie');
			if (r.ok) f = await r.json();
		} catch {}
	}
	async function loadHa() {
		const cals = [kalender, kalender2].filter((c) => c.startsWith('calendar.'));
		if (!cals.length) return void (ha = []);
		const out: HaEv[] = [];
		await Promise.all(
			cals.map(async (id, cal) => {
				try {
					const r = await fetch(`/api/calendar?entity=${encodeURIComponent(id)}&days=62`);
					if (!r.ok) return;
					for (const e of (await r.json()) as { start: string; end: string; summary: string }[]) {
						const ganz = e.start.length <= 10;
						const s = new Date(ganz ? e.start + 'T00:00:00' : e.start);
						const en = new Date(ganz ? e.end + 'T00:00:00' : e.end);
						// mehrtägige HA-Termine an jedem Tag zeigen (Ende bei ganztägigen exklusiv)
						for (let d = new Date(s.getFullYear(), s.getMonth(), s.getDate()); d < en || dayKey(d) === dayKey(s); d = addDays(d, 1)) {
							out.push({ tag: dayKey(d), zeit: !ganz && dayKey(d) === dayKey(s) ? s.toTimeString().slice(0, 5) : '', titel: e.summary, cal });
							if (out.length > 600) break;
						}
					}
				} catch {}
			})
		);
		ha = out;
	}
	onMount(() => {
		load();
		loadHa();
		const a = setInterval(load, 2 * 60_000);
		const b = setInterval(loadHa, 15 * 60_000);
		const c = setInterval(() => (now = new Date()), 60_000);
		return () => (clearInterval(a), clearInterval(b), clearInterval(c));
	});
	$effect(() => {
		if (edit?.neu && titelEl) titelEl.focus();
	});

	const today = $derived(dayKey(now));
	// Zeitraum je Ansicht
	let range = $derived.by(() => {
		if (ansicht === 'monat') {
			const m = new Date(now.getFullYear(), now.getMonth() + offset, 1);
			const from = weekStart(m);
			const last = new Date(m.getFullYear(), m.getMonth() + 1, 0);
			const weeks = Math.ceil((Math.round((last.getTime() - from.getTime()) / 86400000) + 1) / 7);
			return { from, days: weeks * 7, month: m.getMonth(), label: m.toLocaleDateString(gebiet(), { month: 'long', year: 'numeric' }) };
		}
		if (ansicht === 'liste') {
			const from = addDays(new Date(now.getFullYear(), now.getMonth(), now.getDate()), offset * (Number(tage) || 14));
			return { from, days: Number(tage) || 14, month: -1, label: offset === 0 ? tr('Demnächst') : from.toLocaleDateString(gebiet(), { day: 'numeric', month: 'long' }) + ' ff.' };
		}
		const from = addDays(weekStart(now), offset * 7);
		const to = addDays(from, 6);
		const kw = isoWeek(from);
		return { from, days: 7, month: -1, label: tr('KW {kw} · {p1}.{p2}–{p3}. {p4}', { kw, p1: from.getDate(), p2: from.getMonth() !== to.getMonth() ? ' ' + from.toLocaleDateString(gebiet(), { month: 'short' }) : '', p3: to.getDate(), p4: to.toLocaleDateString(gebiet(), { month: 'short' }) }) };
	});
	function isoWeek(d: Date) {
		const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
		t.setUTCDate(t.getUTCDate() + 4 - (t.getUTCDay() || 7));
		return Math.ceil(((t.getTime() - Date.UTC(t.getUTCFullYear(), 0, 1)) / 86400000 + 1) / 7);
	}

	type Item = { key: string; zeit: string; titel: string; farben: string[]; teil: Vorkommen['teil']; v?: Vorkommen; extra?: string };
	let byDay = $derived.by(() => {
		const m = new Map<string, Item[]>();
		const push = (tag: string, it: Item) => (m.get(tag) ?? m.set(tag, []).get(tag)!).push(it);
		for (const v of termineIn(f, range.from, range.days, filter || undefined)) {
			const j = jahre(v.t, v.start);
			push(v.tag, { key: v.key, zeit: v.teil === 'ganz' || v.teil === 'start' ? (v.t.zeit ?? '') : '', titel: (v.t.emoji ? v.t.emoji + ' ' : '') + v.t.titel, farben: terminFarben(f, v.t), teil: v.teil, v, extra: j > 0 ? tr('{j} Jahre', { j }) : v.t.ort });
		}
		if (!filter) {
			const lo = dayKey(range.from);
			const hi = dayKey(addDays(range.from, range.days));
			for (const e of ha) if (e.tag >= lo && e.tag < hi) push(e.tag, { key: 'ha' + e.cal + e.tag + e.zeit + e.titel, zeit: e.zeit, titel: e.titel, farben: [e.cal ? '#9fb3ff' : '#c0c6d8'], teil: 'ganz' });
		}
		for (const l of m.values()) l.sort((a, b) => (a.zeit || '').localeCompare(b.zeit || ''));
		return m;
	});
	let days = $derived(Array.from({ length: range.days }, (_, i) => addDays(range.from, i)));
	const stripe = (c: string[]) => (c.length <= 1 ? (c[0] ?? '#c0c6d8') : `linear-gradient(180deg,${c.map((x, i) => `${x} ${(i / c.length) * 100}% ${((i + 1) / c.length) * 100}%`).join(',')})`);

	function neu(tag = today) {
		fehler = '';
		edit = { id: uid(), titel: '', datum: tag, personen: filter ? [filter] : [], wdh: 'nie', neu: true, ganztag: true, zeit: '', ende: '' };
	}
	function open(v?: Vorkommen) {
		if (!v) return;
		fehler = '';
		edit = { ...v.t, personen: [...v.t.personen], zeit: v.t.zeit ?? '', ende: v.t.ende ?? '', bis: v.t.bis ?? '', neu: false, ganztag: !v.t.zeit };
	}
	async function post(body: unknown) {
		busy = true;
		fehler = '';
		try {
			const r = await fetch('/api/familie', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
			if (!r.ok) {
				const txt = await r.text();
				let msg = txt || tr('Speichern fehlgeschlagen');
				try {
					msg = JSON.parse(txt).message ?? msg;
				} catch {}
				throw new Error(msg);
			}
			f = await r.json();
			edit = null;
		} catch (e) {
			fehler = (e as Error).message;
		} finally {
			busy = false;
		}
	}
	function save() {
		if (!edit) return;
		const { neu: _n, ganztag, ...t } = edit;
		post({ action: 'termin', termin: { ...t, zeit: ganztag ? '' : t.zeit, ende: ganztag ? '' : t.ende, bis: t.bis && t.bis > t.datum ? t.bis : '' } });
	}
	const togglePerson = (id: string) => edit && (edit.personen = edit.personen.includes(id) ? edit.personen.filter((x) => x !== id) : [...edit.personen, id]);
	const dayName = (d: Date) => d.toLocaleDateString(gebiet(), { weekday: 'short' }).replace('.', '');
	const listName = (d: Date) => {
		const k = dayKey(d);
		if (k === today) return tr('Heute');
		if (k === dayKey(addDays(now, 1))) return tr('Morgen');
		return d.toLocaleDateString(gebiet(), { weekday: 'long', day: 'numeric', month: 'long' });
	};
</script>

{#snippet chip(it: Item, small = false)}
	<button
		type="button"
		class="chip {small ? 'small' : ''} {it.teil}"
		style="--s:{stripe(it.farben)};--c:{it.farben[0] ?? '#c0c6d8'}"
		disabled={!it.v}
		onclick={(e) => (e.stopPropagation(), open(it.v))}
		title={it.titel}
	>
		{#if it.zeit}<span class="t">{it.zeit}</span>{/if}
		<span class="n">{it.titel}</span>
		{#if it.extra && !small}<span class="x">{it.extra}</span>{/if}
	</button>
{/snippet}

<div class="relative flex h-full w-full flex-col gap-2 overflow-hidden p-4 {CARD}">
	<div class="flex items-center gap-2">
		<div class="min-w-0 flex-1">
			<div class="wd-eyebrow">{title}</div>
			<div class="truncate text-[17px] font-semibold capitalize">{range.label}</div>
		</div>
		{#if f.personen.length > 1 && w >= 640}
			<div class="flex gap-1" role="group" aria-label={tr('Nur Termine von')}>
				{#each f.personen as p (p.id)}
					<button type="button" class="pfilter {filter === p.id ? 'on' : ''} {filter && filter !== p.id ? 'off' : ''}" style="--c:{p.farbe}" aria-pressed={filter === p.id} aria-label={tr('Nur {p0}', { p0: p.name })} onclick={() => (filter = filter === p.id ? '' : p.id)}>
						{p.emoji || p.name.slice(0, 1).toUpperCase()}
					</button>
				{/each}
			</div>
		{/if}
		<div class="flex gap-1">
			<button type="button" class="wd-btn nav" aria-label={tr('Zurück')} onclick={() => offset--}>‹</button>
			{#if offset !== 0}<button type="button" class="wd-btn nav px-3 text-[14px]" onclick={() => (offset = 0)}>{tr('Heute')}</button>{/if}
			<button type="button" class="wd-btn nav" aria-label={tr('Weiter')} onclick={() => offset++}>›</button>
			<button type="button" class="wd-btn is-on nav" aria-label={tr('Termin eintragen')} onclick={() => neu()}>+</button>
		</div>
	</div>

	{#if ansicht === 'monat'}
		<div class="grid grid-cols-7 gap-1 text-center text-[12px] font-semibold uppercase tracking-wide wd-sub">
			{#each days.slice(0, 7) as d (dayKey(d))}<div>{dayName(d)}</div>{/each}
		</div>
		<div class="grid min-h-0 flex-1 grid-cols-7 gap-1" style="grid-template-rows:repeat({range.days / 7},minmax(0,1fr))">
			{#each days as d (dayKey(d))}
				{@const k = dayKey(d)}
				{@const items = byDay.get(k) ?? []}
				<div role="button" tabindex="0" class="mcell {k === today ? 'today' : ''} {d.getMonth() !== range.month ? 'other' : ''}" onclick={() => neu(k)} onkeydown={(e) => e.key === 'Enter' && neu(k)} aria-label={tr('{p0} – Termin eintragen', { p0: d.toLocaleDateString(gebiet()) })}>
					<span class="dn">{d.getDate()}</span>
					{#each items.slice(0, 3) as it (it.key)}{@render chip(it, true)}{/each}
					{#if items.length > 3}<span class="more">+{items.length - 3}</span>{/if}
				</div>
			{/each}
		</div>
	{:else if ansicht === 'liste'}
		<div class="min-h-0 flex-1 overflow-y-auto pr-1">
			{#each days.filter((d) => byDay.has(dayKey(d))) as d (dayKey(d))}
				<div class="mb-2">
					<div class="mb-1 text-[13px] font-semibold {dayKey(d) === today ? 'text-glow' : 'wd-sub'}">{listName(d)}</div>
					<div class="grid gap-1">{#each byDay.get(dayKey(d)) ?? [] as it (it.key)}{@render chip(it)}{/each}</div>
				</div>
			{:else}
				<p class="mt-6 text-center wd-sub">{tr('Keine Termine – mit + eintragen.')}</p>
			{/each}
		</div>
	{:else}
		<div class="grid min-h-0 flex-1 grid-cols-7 gap-1.5">
			{#each days as d (dayKey(d))}
				{@const k = dayKey(d)}
				<div role="button" tabindex="0" class="wcol {k === today ? 'today' : ''}" onclick={() => neu(k)} onkeydown={(e) => e.key === 'Enter' && neu(k)} aria-label={tr('{p0} – Termin eintragen', { p0: d.toLocaleDateString(gebiet()) })}>
					<div class="wh">
						<span class="text-[12px] font-semibold uppercase tracking-wide">{dayName(d)}</span>
						<span class="dnum">{d.getDate()}</span>
					</div>
					<div class="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto">
						{#each byDay.get(k) ?? [] as it (it.key)}{@render chip(it)}{/each}
					</div>
				</div>
			{/each}
		</div>
	{/if}

	{#if edit}
		<!-- fixed: deckt die ganze Seite ab (Bezug ist die skalierte Bühne), passt also auch bei kleinen Widgets -->
		<form class="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-black/55 p-3" onsubmit={(e) => (e.preventDefault(), save())}>
			<div class="dlg grid w-full max-w-lg gap-3 rounded-2xl p-4 shadow-2xl">
				<input bind:this={titelEl} bind:value={edit.titel} maxlength="60" required class="field text-[18px] font-semibold" placeholder={tr('Was steht an? z. B. Zahnarzt')} aria-label={tr('Titel')} />
				<div class="flex flex-wrap gap-2">
					<label class="grid flex-1 gap-1 text-[13px]">{tr('Datum')}<input type="date" bind:value={edit.datum} required class="field" /></label>
					<label class="grid flex-1 gap-1 text-[13px]">{tr('bis (mehrtägig)')}<input type="date" bind:value={edit.bis} min={edit.datum} class="field" /></label>
				</div>
				<div class="flex flex-wrap items-end gap-2">
					<button type="button" class="seg {edit.ganztag ? 'on' : ''}" aria-pressed={edit.ganztag} onclick={() => edit && (edit.ganztag = !edit.ganztag)}>{tr('Ganztägig')}</button>
					{#if !edit.ganztag}
						<label class="grid gap-1 text-[13px]">{tr('von')}<input type="time" bind:value={edit.zeit} required class="field" /></label>
						<label class="grid gap-1 text-[13px]">{tr('bis')}<input type="time" bind:value={edit.ende} class="field" /></label>
					{/if}
				</div>
				{#if f.personen.length}
					<div class="grid gap-1 text-[13px]">
						{tr('Wer?')} <span class="opacity-60">{tr('(keiner gewählt = ganze Familie)')}</span>
						<div class="flex flex-wrap gap-1.5">
							{#each f.personen as p (p.id)}
								<button type="button" class="seg person {edit.personen.includes(p.id) ? 'on' : ''}" style="--c:{p.farbe}" aria-pressed={edit.personen.includes(p.id)} onclick={() => togglePerson(p.id)}>{p.emoji} {p.name}</button>
							{/each}
						</div>
					</div>
				{/if}
				<div class="flex flex-wrap gap-1.5" role="group" aria-label={tr('Wiederholen')}>
					{#each WDH as w (w.value)}
						<button type="button" class="seg {edit.wdh === w.value ? 'on' : ''}" aria-pressed={edit.wdh === w.value} onclick={() => edit && (edit.wdh = w.value)}>{w.label}</button>
					{/each}
				</div>
				<div class="flex gap-2">
					<input bind:value={edit.emoji} maxlength="4" class="field w-20 text-center" placeholder="🎂" aria-label={tr('Symbol (optional)')} />
					<input bind:value={edit.ort} maxlength="60" class="field flex-1" placeholder={tr('Ort (optional)')} aria-label={tr('Ort')} />
				</div>
				{#if fehler}<p role="alert" class="text-[14px] text-red-300">{fehler}</p>{/if}
				<div class="flex gap-2">
					<button disabled={busy} class="wd-btn is-on min-h-12 flex-1 rounded-xl text-[15px] font-semibold">{tr('Speichern')}</button>
					{#if !edit.neu}
						<button type="button" disabled={busy} class="wd-btn min-h-12 rounded-xl px-4 text-[15px] text-red-300" onclick={() => edit && confirm(tr('„{titel}“ löschen{p1}?', { titel: edit.titel, p1: edit.wdh !== 'nie' ? tr(' (alle Wiederholungen)') : '' })) && post({ action: 'terminDel', id: edit.id })}>{tr('Löschen')}</button>
					{/if}
					<button type="button" class="wd-btn min-h-12 rounded-xl px-4 text-[15px]" onclick={() => (edit = null)}>{tr('Abbrechen')}</button>
				</div>
			</div>
		</form>
	{/if}
</div>

<style>
	.nav {
		min-width: 44px;
		min-height: 44px;
		display: flex;
		align-items: center;
		justify-content: center;
		border-radius: 12px;
		font-size: 22px;
		line-height: 1;
	}
	.pfilter {
		width: 36px;
		height: 36px;
		border-radius: 999px;
		background: var(--c);
		color: #14112a;
		font-size: 15px;
		font-weight: 700;
		transition:
			opacity 0.2s,
			transform 0.2s;
	}
	.pfilter.on {
		box-shadow:
			0 0 0 2px rgba(var(--wd-rgb), 0.9),
			0 0 14px var(--c);
		transform: scale(1.08);
	}
	.pfilter.off {
		opacity: 0.35;
	}
	.wcol {
		display: flex;
		min-width: 0;
		flex-direction: column;
		gap: 6px;
		border-radius: 14px;
		padding: 6px;
		background: rgba(var(--wd-rgb), 0.04);
		cursor: pointer;
	}
	.wcol.today {
		background: color-mix(in srgb, var(--color-glow) 12%, transparent);
		box-shadow: inset 0 0 0 1.5px color-mix(in srgb, var(--color-glow) 60%, transparent);
	}
	.wh {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		padding: 0 4px;
		color: rgba(var(--wd-rgb), 0.6);
	}
	.dnum {
		font-size: 20px;
		font-weight: 650;
		color: rgba(var(--wd-rgb), 0.95);
		font-variant-numeric: tabular-nums;
	}
	.today .dnum,
	.today .wh {
		color: var(--color-glow);
	}
	.chip {
		position: relative;
		display: flex;
		min-width: 0;
		flex-direction: column;
		gap: 1px;
		border-radius: 9px;
		padding: 5px 7px 5px 11px;
		text-align: left;
		background: color-mix(in srgb, var(--c) 18%, rgba(var(--wd-rgb), 0.04));
		color: rgba(var(--wd-rgb), 0.95);
		font-size: 14px;
		line-height: 1.2;
		overflow: hidden;
	}
	.chip::before {
		content: '';
		position: absolute;
		left: 0;
		top: 0;
		bottom: 0;
		width: 4px;
		background: var(--s);
	}
	.chip:disabled {
		cursor: default;
		opacity: 0.85;
	}
	.chip.mitte,
	.chip.ende {
		border-top-left-radius: 2px;
		border-bottom-left-radius: 2px;
	}
	.chip.mitte .n,
	.chip.ende .n {
		opacity: 0.7;
	}
	.chip .t {
		font-size: 12px;
		font-weight: 650;
		font-variant-numeric: tabular-nums;
		color: rgba(var(--wd-rgb), 0.7);
	}
	.chip .n {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		font-weight: 550;
	}
	.chip .x {
		font-size: 12px;
		color: rgba(var(--wd-rgb), 0.6);
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.chip.small {
		flex-direction: row;
		gap: 4px;
		padding: 1px 4px 1px 7px;
		border-radius: 5px;
		font-size: 11px;
	}
	.chip.small::before {
		width: 3px;
	}
	.chip.small .t {
		font-size: 10px;
	}
	.mcell {
		display: flex;
		min-height: 0;
		min-width: 0;
		flex-direction: column;
		gap: 2px;
		overflow: hidden;
		border-radius: 10px;
		padding: 3px 4px;
		background: rgba(var(--wd-rgb), 0.04);
		cursor: pointer;
	}
	.mcell.other {
		opacity: 0.4;
	}
	.mcell.today {
		background: color-mix(in srgb, var(--color-glow) 14%, transparent);
		box-shadow: inset 0 0 0 1.5px color-mix(in srgb, var(--color-glow) 60%, transparent);
	}
	.mcell .dn {
		font-size: 13px;
		font-weight: 650;
		color: rgba(var(--wd-rgb), 0.85);
	}
	.mcell.today .dn {
		color: var(--color-glow);
	}
	.more {
		font-size: 10px;
		color: rgba(var(--wd-rgb), 0.6);
	}
	.dlg {
		background: #1d1a3a;
		border: 1px solid rgba(255, 255, 255, 0.15);
		color: #fff;
	}
	.field {
		min-height: 46px;
		border-radius: 12px;
		border: 0;
		background: rgba(0, 0, 0, 0.3);
		padding: 0 12px;
		color: #fff;
		font-size: 16px;
		color-scheme: dark;
	}
	.seg {
		min-height: 44px;
		border-radius: 12px;
		padding: 0 14px;
		background: rgba(255, 255, 255, 0.08);
		color: rgba(255, 255, 255, 0.85);
		font-size: 14px;
		font-weight: 550;
	}
	.seg.on {
		background: var(--color-glow);
		color: #14112a;
	}
	.seg.person.on {
		background: var(--c);
	}
</style>
