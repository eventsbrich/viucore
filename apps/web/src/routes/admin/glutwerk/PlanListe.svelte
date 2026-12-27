<script lang="ts">
	import { t as tr, gebiet } from '#lib/i18n.svelte.ts';
	// Alle Pläne auf einen Blick: Favoriten, meist gegrillt und zuletzt bearbeitet (je bis zu fünf), darunter auf Wunsch alle
	import { PANEL, FIELD, HINT } from '#lib/admin/ui.ts';
	import type { Glutwerk, PlanStat } from '#lib/glutwerk.ts';

	let { plaene, stat, aktiv, gewaehlt, waehle, favorit }: { plaene: Glutwerk[]; stat: Record<string, PlanStat>; aktiv: string; gewaehlt: string; waehle: (p: Glutwerk) => void; favorit: (p: Glutwerk) => void } = $props();
	const TOP = 5;
	let alleOffen = $state(false);
	let suche = $state('');
	const n = (p: Glutwerk) => stat[p.id]?.gegrillt?.length ?? 0;
	let neueste = $derived(plaene.map((p, i) => ({ p, t: stat[p.id]?.geaendert ?? i })).sort((a, b) => b.t - a.t).map((x) => x.p));
	let gruppen = $derived([
		{ titel: 'Favoriten', leer: 'Mit dem Stern an einem Plan merkst du dir deine Lieblinge.', liste: neueste.filter((p) => stat[p.id]?.favorit).slice(0, TOP) },
		{ titel: 'Meist gegrillt', leer: 'Zählt von selbst mit, sobald ein aktiver Plan zu Ende gelaufen ist.', liste: neueste.filter((p) => n(p)).sort((a, b) => n(b) - n(a)).slice(0, TOP) },
		{ titel: 'Letzte Pläne', leer: 'Noch kein Plan gespeichert.', liste: neueste.slice(0, TOP) }
	]);
	let treffer = $derived([...plaene].sort((a, b) => a.name.localeCompare(b.name)).filter((p) => p.name.toLowerCase().includes(suche.trim().toLowerCase())));
	const kurz = (d: string) => new Date(d + 'T12:00').toLocaleDateString(gebiet(), { day: 'numeric', month: 'short', year: 'numeric' });
</script>

{#snippet zeile(p: Glutwerk)}
	<li class="flex items-center rounded-xl {p.id === gewaehlt ? 'bg-glow/15' : 'hover:bg-white/[.06]'}">
		<button class="min-h-12 min-w-0 flex-1 px-3 py-1.5 text-left" aria-current={p.id === gewaehlt ? 'true' : undefined} onclick={() => waehle(p)}>
			<span class="flex items-center gap-2 text-sm font-medium"><span class="truncate">{p.name}</span>{#if p.id === aktiv}<span class="shrink-0 rounded-full bg-mint/15 px-2 py-0.5 text-[11px] font-medium text-mint">{tr('Aktiv')}</span>{/if}</span>
			<span class={HINT}>{p.datum ? kurz(p.datum) : tr('Ohne Datum')}{n(p) ? ' · ' + tr('{n}× gegrillt', { n: n(p) }) : ''}</span>
		</button>
		<button class="grid h-11 w-11 shrink-0 place-items-center" aria-pressed={!!stat[p.id]?.favorit} aria-label={tr('„{name}“ als Favorit', { name: p.name })} onclick={() => favorit(p)}>
			<svg width="18" height="18" viewBox="0 0 24 24" fill={stat[p.id]?.favorit ? 'currentColor' : 'none'} stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" class={stat[p.id]?.favorit ? 'text-glow' : 'text-muted'} aria-hidden="true"><path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01z" /></svg>
		</button>
	</li>
{/snippet}

<aside class="{PANEL} grid min-w-0 grid-cols-[minmax(0,1fr)] content-start gap-5 p-4" aria-label={tr('Gespeicherte Pläne')}>
	{#each gruppen as g (g.titel)}
		<section>
			<h2 class="mb-1 px-3 text-xs font-semibold tracking-wide text-muted uppercase">{tr(g.titel)}</h2>
			{#if g.liste.length}<ul>{#each g.liste as p (p.id)}{@render zeile(p)}{/each}</ul>
			{:else}<p class="px-3 {HINT}">{tr(g.leer)}</p>{/if}
		</section>
	{/each}
	{#if plaene.length > TOP}
		<section class="border-t border-[var(--vc-line)] pt-3">
			<button class="min-h-11 w-full px-3 text-left text-sm font-medium" aria-expanded={alleOffen} onclick={() => (alleOffen = !alleOffen)}>{alleOffen ? tr('Weniger anzeigen') : tr('Alle {n} Pläne anzeigen', { n: plaene.length })}</button>
			{#if alleOffen}
				<input type="search" class="{FIELD} my-2 w-full min-w-0 text-sm" bind:value={suche} placeholder={tr('Plan suchen')} aria-label={tr('Plan suchen')} />
				<ul class="max-h-96 overflow-y-auto">{#each treffer as p (p.id)}{@render zeile(p)}{:else}<li class="px-3 {HINT}">{tr('Nichts gefunden.')}</li>{/each}</ul>
			{/if}
		</section>
	{/if}
</aside>
