<script lang="ts">
	import { t as tr } from '#lib/i18n.svelte.ts';
	// Müllabfuhr aus einem Kalender: nächste Abholungen mit Tonnen-Bildern
	import { onMount } from 'svelte';
	import { CARD, ICONS } from './util';

	let { entity = '', count = '2', title = tr('Müllabfuhr'), h = 300 }: { entity?: string; count?: string; title?: string; h?: number } = $props();

	type Ev = { start: string; summary: string };
	let events = $state<Ev[]>([]);
	let failed = $state(false);

	async function load() {
		if (!entity) return;
		try {
			const r = await fetch(`/api/calendar?entity=${encodeURIComponent(entity)}&days=60`);
			failed = !r.ok;
			if (r.ok) events = await r.json();
		} catch {
			failed = true;
		}
	}
	$effect(() => {
		void entity;
		load();
	});
	onMount(() => {
		const t = setInterval(load, 30 * 60_000);
		return () => clearInterval(t);
	});

	// Tonne anhand des Namens erkennen
	function bin(summary: string): string | null {
		const s = summary.toLowerCase();
		if (/bio|grün|gruen|kompost|organic|green|garden|food/.test(s)) return 'bio';
		if (/gelb|verpack|wertstoff|plastik|yellow|recycl|packag|plastic/.test(s)) return 'gelb';
		if (/papier|pappe|blau|karton|paper|cardboard|blue/.test(s)) return 'papier';
		if (/rest|grau|schwarz|haus|residual|general|black|grey|gray|landfill|household/.test(s)) return 'restmuell';
		return null;
	}
	const TAGE = [tr('Sonntag'), tr('Montag'), tr('Dienstag'), tr('Mittwoch'), tr('Donnerstag'), tr('Freitag'), tr('Samstag')];
	let list = $derived.by(() => {
		const today = new Date();
		today.setHours(0, 0, 0, 0);
		return events
			.map((e) => {
				const d = new Date(e.start.length <= 10 ? e.start + 'T00:00:00' : e.start);
				d.setHours(0, 0, 0, 0);
				const n = Math.round((d.getTime() - today.getTime()) / 864e5);
				return { ...e, d, n };
			})
			.filter((e) => e.n >= 0)
			.slice(0, Number(count) || 2)
			.map((e) => ({
				...e,
				img: bin(e.summary),
				rel: e.n === 0 ? tr('Heute') : e.n === 1 ? tr('Morgen') : tr('in {n} Tagen', { n: e.n }),
				hot: e.n <= 1,
				date: `${TAGE[e.d.getDay()]}, ${e.d.getDate()}.${e.d.getMonth() + 1}.`
			}));
	});
	let imgH = $derived(Math.max(48, Math.min(96, (h - 60) / Math.max(1, list.length) - 30)));
</script>

<div class="flex h-full w-full flex-col gap-3 p-4 {CARD}">
	<div class="wd-eyebrow">{title}</div>
	{#each list as e (e.start + e.summary)}
		<div
			class="row flex flex-1 items-center gap-4 rounded-[calc(var(--wd-radius)*0.67)] px-4 py-2"
			class:hot={e.hot}
		>
			{#if e.img}
				<img src="/tonnen/{e.img}.png" alt="" style="height:{imgH}px" class="w-auto shrink-0 drop-shadow-[0_6px_8px_rgba(0,0,0,.45)]" />
			{:else}
				<svg aria-hidden="true" width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="#C9C2DA" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" class="shrink-0"><path d={ICONS.muell} /></svg>
			{/if}
			<div class="min-w-0">
				<div class="truncate text-[20px] font-semibold">{e.summary}</div>
				<div class="text-[15px] text-white/80">{e.date}</div>
				<div class="text-[14px] {e.hot ? 'wd-ink font-semibold text-[#FFB878]' : 'text-white/65'}">{e.rel}</div>
			</div>
		</div>
	{:else}
		<div class="grid flex-1 place-items-center text-sm text-white/60">{failed ? tr('Kalender nicht erreichbar') : entity ? tr('Keine Termine in den nächsten 60 Tagen') : tr('Kalender wählen')}</div>
	{/each}
</div>

<style>
	.row {
		background: linear-gradient(180deg, rgba(var(--wd-rgb), 0.07), rgba(var(--wd-rgb), 0.02));
		border: 1px solid rgba(var(--wd-rgb), 0.08);
		box-shadow:
			inset 0 1px 0 rgba(255, 255, 255, calc(0.08 * var(--wd-d))),
			0 calc(6px * var(--wd-d)) calc(14px * var(--wd-d)) calc(-8px * var(--wd-d)) var(--wd-drop);
	}
	.row.hot {
		background: linear-gradient(100deg, rgba(255, 184, 120, 0.24), rgba(255, 184, 120, 0.08));
		border-color: rgba(255, 184, 120, 0.55);
		box-shadow:
			inset 0 1px 0 rgba(255, 255, 255, calc(0.12 * var(--wd-d))),
			0 0 22px -6px rgba(255, 184, 120, 0.55);
	}
	/* Rahmen im Editor abgeschaltet: auch die innere Fläche weg (heute/morgen bleibt an der orangen Schrift erkennbar) */
	:global(.wd-ohne-kachel) .row {
		background: none;
		border-color: transparent;
		box-shadow: none;
	}
	:global(.wd-ohne-linie) .row:not(.hot) {
		border-color: transparent;
		box-shadow: none;
	}
</style>
