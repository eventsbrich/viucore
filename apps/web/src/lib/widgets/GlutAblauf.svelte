<script lang="ts">
	import { t as tr } from '#lib/i18n.svelte.ts';
	// Glutwerk-Ablauf: alle Schritte, der laufende hervorgehoben und immer im Blick
	import { onMount } from 'svelte';
	import { glut } from '#lib/glutwerk.svelte.ts';
	import { mitZeit, parseSoll, sollText, type SchrittZeit } from '#lib/glutwerk.ts';
	import { dauer } from './glut';
	import GlutTimer from './GlutTimer.svelte';
	import { CARD, ACCENTS } from './util';

	let { farbeA = 'orange', farbeB = 'tuerkis', timerEntity = '' }: { farbeA?: string; farbeB?: string; timerEntity?: string } = $props();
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
	let box = $state<HTMLElement | null>(null);
	$effect(() => {
		const el = box?.children[Math.max(0, aktiv)] as HTMLElement | undefined;
		if (el && box) box.scrollTo({ top: Math.max(0, el.offsetTop - box.offsetTop - 60) });
	});
</script>

<div class="flex h-full w-full flex-col gap-2 overflow-hidden p-4 {CARD}">
	<div class="flex items-baseline justify-between gap-3">
		<span class="wd-label truncate text-[16px]">{#if glut.test}<span class="mr-2 rounded-full px-2 py-0.5 text-[12px] font-semibold" style="background:#ffb878;color:#1d1a33">{tr('Testlauf')}</span>{/if}{glut.name}</span>
		<span class="wd-sub shrink-0 text-[14px]">{naechster && !glut.plan.manuell ? tr('Nächster Schritt in {dauer}', { dauer: dauer(naechster.t - glut.jetzt) }) : liste.length && !glut.plan.manuell ? tr('Fertig') : ''}</span>
	</div>
	{#if glut.plan.manuell && timerEntity}
		<GlutTimer entity={timerEntity} gross farbe={ACCENTS[farbeA]} />
	{:else if liste.length}
		<ol bind:this={box} class="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto">
			{#each liste as s, i (i)}
				<li class="flex shrink-0 items-center gap-3 rounded-xl px-3 py-2 {i === aktiv ? 'wd-well' : ''} {i < aktiv ? 'opacity-50' : ''}" aria-current={i === aktiv ? 'step' : undefined}>
					<span class="w-12 shrink-0 font-mono text-[15px]" style="color:var(--wd-fg)">{s.zeit}</span>
					<span class="h-9 w-1 shrink-0 rounded-full" style="background:{farbe(s)}"></span>
					<span class="min-w-0 flex-1">
						<span class="block text-[15px] leading-tight {i === aktiv ? 'font-semibold' : ''}" style="color:var(--wd-fg)">{s.text || (glut.plan.manuell ? tr('Sollwert gesetzt') : '')}</span>
						<span class="wd-sub block truncate text-[13px]">{ort(s)}</span>
					</span>
					<span class="wd-sub shrink-0 text-[14px]">{soll(s)}</span>
				</li>
			{/each}
		</ol>
	{:else}
		<div class="wd-sub grid flex-1 place-items-center p-4 text-center text-sm">{glut.geladen ? tr('Noch kein Plan aktiv – in der Verwaltung unter „Glutwerk“ anlegen.') : glut.fehler ? tr('Glutwerk nicht erreichbar') : tr('Lade …')}</div>
	{/if}
</div>
