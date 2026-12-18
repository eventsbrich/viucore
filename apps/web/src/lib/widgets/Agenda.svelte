<script lang="ts">
	import { t as tr, gebiet } from '#lib/i18n.svelte.ts';
	// Termine aus bis zu drei Kalendern, nach Tagen gruppiert – jede Quelle mit eigener Farbe
	import { onMount } from 'svelte';
	import { useLive } from '#lib/live.svelte.ts';
	import { ACCENTS, nameOf } from './util';

	let {
		entity = '',
		calendar2Entity = '',
		calendar3Entity = '',
		days = '7',
		title = tr('Termine'),
		h = 400
	}: { entity?: string; calendar2Entity?: string; calendar3Entity?: string; days?: string; title?: string; h?: number } = $props();
	const live = useLive();
	const COLORS = [ACCENTS.blau, ACCENTS.bernstein, ACCENTS.gruen];

	type Ev = { start: string; end: string; summary: string; cal: number };
	let events = $state<Ev[]>([]);
	let failed = $state(false);
	let cals = $derived([entity, calendar2Entity, calendar3Entity].filter(Boolean));

	async function load() {
		if (!cals.length) return;
		const all: Ev[] = [];
		let bad = false;
		await Promise.all(
			cals.map(async (id, i) => {
				try {
					const r = await fetch(`/api/calendar?entity=${encodeURIComponent(id)}&days=${Number(days) || 7}`);
					if (!r.ok) return void (bad = true);
					for (const e of (await r.json()) as Ev[]) all.push({ ...e, cal: i });
				} catch {
					bad = true;
				}
			})
		);
		failed = bad && !all.length;
		events = all.sort((a, b) => a.start.localeCompare(b.start));
	}
	$effect(() => {
		void cals.join();
		void days;
		load();
	});
	onMount(() => {
		const t = setInterval(load, 10 * 60_000);
		return () => clearInterval(t);
	});

	const allDay = (s: string) => s.length <= 10;
	const parse = (s: string) => new Date(allDay(s) ? s + 'T00:00:00' : s);
	const TAGE = [tr('So'), tr('Mo'), tr('Di'), tr('Mi'), tr('Do'), tr('Fr'), tr('Sa')];
	const MON = [tr('Jan'), tr('Feb'), tr('Mär'), tr('Apr'), tr('Mai'), tr('Jun'), tr('Jul'), tr('Aug'), tr('Sep'), tr('Okt'), tr('Nov'), tr('Dez')];
	const hm = (d: Date) => d.toLocaleTimeString(gebiet(), { hour: '2-digit', minute: '2-digit' });

	let groups = $derived.by(() => {
		const today = new Date();
		today.setHours(0, 0, 0, 0);
		const now = Date.now();
		const out: { key: string; label: string; sub: string; today: boolean; items: (Ev & { time: string; running: boolean })[] }[] = [];
		for (const e of events) {
			const s = parse(e.start);
			const en = parse(e.end);
			if (en.getTime() <= now && !allDay(e.start)) continue;
			const d = new Date(s);
			d.setHours(0, 0, 0, 0);
			const day = d < today ? today : d;
			const n = Math.round((day.getTime() - today.getTime()) / 864e5);
			const key = day.toDateString();
			let g = out.find((x) => x.key === key);
			if (!g) {
				g = { key, label: n === 0 ? tr('Heute') : n === 1 ? tr('Morgen') : TAGE[day.getDay()], sub: `${day.getDate()}. ${MON[day.getMonth()]}`, today: n === 0, items: [] };
				out.push(g);
			}
			g.items.push({ ...e, time: allDay(e.start) ? tr('ganztägig') : `${hm(s)}–${hm(en)}`, running: s.getTime() <= now && en.getTime() > now });
		}
		return out;
	});
	// grob begrenzen, damit nichts abgeschnitten wirkt: ~44 px je Termin, ~30 px je Tageskopf
	let visible = $derived.by(() => {
		let room = h - 70;
		const res: typeof groups = [];
		for (const g of groups) {
			if (room < 30 + 44) break;
			room -= 30;
			const n = Math.max(1, Math.min(g.items.length, Math.floor(room / 44)));
			res.push({ ...g, items: g.items.slice(0, n) });
			room -= n * 44;
		}
		return res;
	});
</script>

<div class="wd-card flex h-full w-full flex-col overflow-hidden p-4">
	<div class="mb-2 flex items-center justify-between gap-2">
		<div class="wd-eyebrow">{title}</div>
		{#if cals.length > 1}
			<div class="flex min-w-0 gap-2">
				{#each cals as id, i (id)}
					<span class="wd-sub flex min-w-0 items-center gap-1 text-[11px]"><i class="h-2 w-2 shrink-0 rounded-full" style="background:{COLORS[i]}"></i><span class="truncate">{nameOf(live.get(id), id.split('.')[1])}</span></span>
				{/each}
			</div>
		{/if}
	</div>
	{#if !cals.length}
		<p class="wd-sub m-auto text-sm">{tr('Kalender wählen')}</p>
	{:else if failed}
		<p class="wd-sub m-auto text-sm">{tr('Kalender nicht erreichbar')}</p>
	{:else if !visible.length}
		<p class="wd-sub m-auto text-center text-[15px]">{tr('Keine Termine in den nächsten')} {days} {tr('Tagen 🎉')}</p>
	{:else}
		<div class="flex min-h-0 flex-1 flex-col gap-1.5">
			{#each visible as g (g.key)}
				<div class="flex items-baseline gap-2 pt-1">
					<span class="text-[15px] font-semibold {g.today ? 'wd-ink text-glow' : 'wd-label'}">{g.label}</span>
					<span class="wd-sub text-[12px]">{g.sub}</span>
				</div>
				{#each g.items as e (e.start + e.summary + e.cal)}
					<div class="ev flex h-[40px] shrink-0 items-center gap-3 rounded-xl pr-3 pl-0" class:run={e.running} style="--c:{COLORS[e.cal]}">
						<span class="bar h-full w-[5px] shrink-0 rounded-l-xl"></span>
						<span class="wd-label min-w-0 flex-1 truncate text-[15px]">{e.summary}</span>
						<span class="wd-sub shrink-0 font-mono text-[12px] tabular-nums">{e.running ? tr('läuft') : e.time}</span>
					</div>
				{/each}
			{/each}
		</div>
	{/if}
</div>

<style>
	.ev {
		background: linear-gradient(90deg, color-mix(in srgb, var(--c) 14%, transparent), transparent 70%), var(--wd-well);
	}
	.bar {
		background: linear-gradient(180deg, color-mix(in srgb, var(--c), #fff 25%), var(--c));
		box-shadow: 0 0 10px color-mix(in srgb, var(--c) 60%, transparent);
	}
	.run {
		box-shadow: inset 0 0 0 1.5px color-mix(in srgb, var(--c) 70%, transparent);
	}
</style>
