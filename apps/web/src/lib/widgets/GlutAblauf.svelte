<script lang="ts">
	import { t as tr } from '#lib/i18n.svelte.ts';
	// Glutwerk-Ablauf: alle Schritte, der laufende hervorgehoben und immer im Blick
	import { onMount } from 'svelte';
	import { glut } from '#lib/glutwerk.svelte.ts';
	import { mitZeit, parseSoll, sollText, type SchrittZeit } from '#lib/glutwerk.ts';
	import { dauer } from './glut';
	import GlutTimer from './GlutTimer.svelte';
	import { CARD, ACCENTS } from './util';

	let { farbeA = 'orange', farbeB = 'tuerkis', timerEntity = '', w = 420 }: { farbeA?: string; farbeB?: string; timerEntity?: string; w?: number } = $props();
	onMount(glut.start);

	// im manuellen Modus stehen hier die gesetzten Sollwerte; der Endpunkt ohne Kammer ist nur für das Diagramm da
	let liste = $derived(mitZeit(glut.plan).filter((s) => !glut.plan.manuell || s.ort));
	let aktiv = $derived(liste.findLastIndex((s) => s.t <= glut.jetzt));
	let naechster = $derived(liste[aktiv + 1]);
	const ort = (s: SchrittZeit) => (s.ort === 'a' ? glut.plan.kammerA : s.ort === 'b' ? glut.plan.kammerB : s.wo);
	const farbe = (s: SchrittZeit) => (s.ort === 'a' ? ACCENTS[farbeA] : s.ort === 'b' ? ACCENTS[farbeB] : '') || 'rgba(var(--wd-rgb), .45)';
	const soll = (s: SchrittZeit) => {
		const w = parseSoll(s.soll);
		return w === undefined ? '' : w === null ? tr('aus') : sollText(w);
	};
	// genug Platz: Sollwert als eigene Spalte, sonst beim Ort in der zweiten Zeile
	let breit = $derived(w >= 460);
	let box = $state<HTMLElement | null>(null);
	$effect(() => {
		const el = box?.children[Math.max(0, aktiv)] as HTMLElement | undefined;
		if (el && box) box.scrollTo({ top: Math.max(0, el.offsetTop - box.offsetTop - 60) });
	});
</script>

<div class="flex h-full w-full flex-col gap-2 overflow-hidden p-4 {CARD}">
	{#if !glut.plan.manuell || glut.test || glut.plan.warten}<div class="flex items-baseline justify-between gap-3 px-2">
		<span class="wd-label truncate text-[16px]">{#if glut.test}<span class="mr-2 rounded-full px-2 py-0.5 text-[12px] font-semibold" style="background:#ffb878;color:#1d1a33">{tr('Testlauf')}</span>{/if}{glut.name}</span>
		<span class="wd-sub shrink-0 text-[14px]">{glut.plan.warten && !glut.test ? tr('Wartet auf {n} °C', { n: glut.plan.warten.ab }) : naechster && !glut.plan.manuell ? tr('Nächster Schritt in {dauer}', { dauer: dauer(naechster.t - glut.jetzt) }) : liste.length && !glut.plan.manuell ? tr('Fertig') : ''}</span>
	</div>{/if}
	{#if glut.plan.manuell && timerEntity}
		<GlutTimer entity={timerEntity} gross farbe={ACCENTS[farbeA]} />
	{:else if liste.length}
		<ol bind:this={box} class="flex min-h-0 flex-1 flex-col overflow-y-auto">
			{#each liste as s, i (i)}
				<li class="grid shrink-0 items-stretch gap-x-3 rounded-xl px-2 py-2.5 {breit ? 'grid-cols-[50px_4px_minmax(0,1fr)_104px]' : 'grid-cols-[50px_4px_minmax(0,1fr)]'} {i === aktiv ? 'wd-well' : i ? 'linie' : ''} {i < aktiv ? 'opacity-50' : ''}" aria-current={i === aktiv ? 'step' : undefined}>
					<span class="font-mono text-[15px] leading-5 tabular-nums" style="color:var(--wd-fg)">{s.zeit}</span>
					<span class="rounded-full" style="background:{farbe(s)}"></span>
					<span class="min-w-0">
						<span class="block text-[15px] leading-5 break-words {i === aktiv ? 'font-semibold' : ''}" style="color:var(--wd-fg)">{s.text || (glut.plan.manuell ? tr('Sollwert gesetzt') : '')}</span>
						<span class="wd-sub mt-0.5 block text-[13px] leading-[18px]">{ort(s)}{!breit && soll(s) ? (ort(s) ? ' · ' : '') + soll(s) : ''}</span>
					</span>
					{#if breit}<span class="text-right text-[14px] leading-5 whitespace-nowrap tabular-nums" style="color:rgba(var(--wd-rgb),.8)">{soll(s)}</span>{/if}
				</li>
			{/each}
		</ol>
	{:else}
		<div class="wd-sub grid flex-1 place-items-center p-4 text-center text-sm">{glut.geladen ? tr('Noch kein Plan aktiv – in der Verwaltung unter „Glutwerk“ anlegen.') : glut.fehler ? tr('Glutwerk nicht erreichbar') : tr('Lade …')}</div>
	{/if}
</div>

<style>
	.linie {
		box-shadow: 0 -1px 0 rgba(var(--wd-rgb), 0.08);
	}
</style>
