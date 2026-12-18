<script lang="ts">
	import { t as tr, gebiet } from '#lib/i18n.svelte.ts';
	// Strompreis: Preis jetzt, Balken für die nächsten Stunden (grün = günstig, rot = teuer), günstigstes Zeitfenster
	import { onMount } from 'svelte';
	import { CARD } from './util';
	import { cheapestWindow, levelOf, priceAt, type Slot } from '#lib/strompreis.ts';

	let { title = tr('Strompreis'), hours = '2', span = '24' }: { title?: string; hours?: string; span?: string } = $props();
	let slots = $state<Slot[]>([]);
	let err = $state('');
	let off = $state(false);
	let now = $state(Date.now());

	async function load() {
		try {
			const r = await fetch('/api/strompreis');
			if (!r.ok) throw new Error();
			const j = (await r.json()) as { slots: Slot[]; error: string | null; quelle: string };
			slots = j.slots;
			err = j.error ?? '';
			off = j.quelle === 'aus';
		} catch {
			err = tr('Strompreis nicht erreichbar');
		}
	}
	onMount(() => {
		load();
		const a = setInterval(load, 10 * 60_000);
		const b = setInterval(() => (now = Date.now()), 60_000);
		return () => (clearInterval(a), clearInterval(b));
	});

	const H = 3600_000;
	let from = $derived(Math.floor(now / H) * H);
	let to = $derived(from + (Number(span) || 24) * H);
	let view = $derived(slots.filter((s) => s.end > from && s.start < to));
	let cur = $derived(priceAt(slots, now));
	let lvl = $derived(cur === null ? 1 : levelOf(cur, view));
	let best = $derived(cheapestWindow(slots, now, to, (Number(hours) || 2) * 60));
	let max = $derived(Math.max(1, ...view.map((s) => s.ct)));
	let min = $derived(Math.min(0, ...view.map((s) => s.ct)));
	const COL = ['#8FF0C4', '#FFD27A', '#FF8A8A'];
	const fmt = (ct: number) => ct.toLocaleString(gebiet(), { maximumFractionDigits: 1, minimumFractionDigits: 1 });
	const hm = (t: number) => new Date(t).toLocaleTimeString(gebiet(), { hour: '2-digit', minute: '2-digit' });
	const day = (t: number) => (new Date(t).getDate() !== new Date(now).getDate() ? tr('morgen') + ' ' : '');
</script>

<div class="flex h-full w-full flex-col gap-2 p-4 {CARD}">
	<div class="flex items-start justify-between gap-3">
		<div class="min-w-0">
			<div class="wd-eyebrow">{title}</div>
			{#if cur !== null}
				<div class="mt-1 flex items-baseline gap-2">
					<span class="wd-ink text-[38px] leading-none font-semibold tabular-nums" style="color:{COL[lvl]}">{fmt(cur)}</span>
					<span class="wd-sub text-[15px]">{tr('ct/kWh ·')} {[tr('günstig'), tr('mittel'), tr('teuer')][lvl]}</span>
				</div>
			{/if}
		</div>
		{#if best}
			<div class="wd-well shrink-0 rounded-xl px-3 py-2 text-right">
				<div class="wd-sub text-[12px]">{tr('Günstigste')} {hours} {tr('Std')}</div>
				<div class="text-[16px] font-semibold tabular-nums">{day(best.start)}{hm(best.start)}–{hm(best.start + (Number(hours) || 2) * H)}</div>
				<div class="wd-sub text-[12px] tabular-nums">Ø {fmt(best.avg)} ct</div>
			</div>
		{/if}
	</div>
	{#if view.length}
		<div class="relative flex min-h-0 flex-1 items-end gap-[2px]" aria-label={tr('Preisverlauf der nächsten Stunden')} role="img">
			{#each view as s (s.start)}
				{@const inBest = best && s.start >= best.start && s.start < best.start + (Number(hours) || 2) * H}
				<div
					class="relative flex-1 rounded-t-[3px]"
					style="height:{Math.max(4, ((s.ct - min) / (max - min || 1)) * 100)}%;background:{COL[levelOf(s.ct, view)]};opacity:{s.end <= now ? 0.35 : inBest ? 1 : 0.7};{inBest ? 'box-shadow:0 0 10px ' + COL[0] : ''}"
					title={tr('{p0} · {p1} ct', { p0: hm(s.start), p1: fmt(s.ct) })}
				>
					{#if s.start <= now && now < s.end}<span class="absolute -top-2 left-1/2 h-1.5 w-1.5 -translate-x-1/2 rounded-full bg-[var(--wd-fg,#fff)]"></span>{/if}
				</div>
			{/each}
		</div>
		<div class="wd-sub flex justify-between text-[11px] tabular-nums">
			<span>{hm(view[0].start)}</span><span>{hm(view[Math.floor(view.length / 2)].start)}</span><span>{hm(view[view.length - 1].end)}</span>
		</div>
	{:else}
		<div class="wd-sub grid flex-1 place-items-center text-center text-sm">
			{off ? tr('Strompreis-Quelle in Verwaltung → Uhrwerk einrichten') : err || tr('Lade Preise …')}
		</div>
	{/if}
</div>
