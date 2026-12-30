<script lang="ts">
	import { t as tr, gebiet } from '#lib/i18n.svelte.ts';
	// Glutwerk: Manuell – Solltemperaturen und Timer am Tablet einstellen, der Zeitplan ruht solange
	import { onMount } from 'svelte';
	import { useLive } from '#lib/live.svelte.ts';
	import { glut } from '#lib/glutwerk.svelte.ts';
	import { MANUELL_MAX, MANUELL_MIN, SPANNE, SPANNE_MAX, mitSpanne, parseSoll, sollText } from '#lib/glutwerk.ts';
	import GlutTimer from './GlutTimer.svelte';
	import { gradZahl } from './glut';
	import { num, CARD, ACCENTS } from './util';

	let { kammerAEntity = '', kammerBEntity = '', timerEntity = '', farbeA = 'orange', farbeB = 'tuerkis', w = 604, editing = false }: { kammerAEntity?: string; kammerBEntity?: string; timerEntity?: string; farbeA?: string; farbeB?: string; w?: number; editing?: boolean } = $props();
	const live = useLive();
	type Kammer = 'a' | 'b';

	let entwurf = $state<Partial<Record<Kammer, number>>>({}); // getippt, aber noch nicht gesendet
	let fehler = $state('');
	let sicher = $state(false); // „Beenden“ braucht einen zweiten Tipp
	const warten: Partial<Record<Kammer, ReturnType<typeof setTimeout>>> = {};
	let sicherUhr: ReturnType<typeof setTimeout> | undefined;
	onMount(() => {
		const stop = glut.start();
		return () => {
			stop();
			clearTimeout(sicherUhr);
			// Fenster direkt nach dem Tippen geschlossen: Wert trotzdem noch setzen
			for (const ort of ['a', 'b'] as const) if (warten[ort]) void senden(ort);
			if (spanneUhr) void spanneSenden();
		};
	});

	/** Der Server liefert den Bereich, eingestellt wird die Mitte */
	function mitte(s: string) {
		const b = parseSoll(s);
		return b ? String(Math.round((b.lo + b.hi) / 2)) : s;
	}
	let spanneEntwurf = $state<number | null>(null);
	let spanne = $derived(spanneEntwurf ?? glut.plan.spanne ?? SPANNE);
	let spanneUhr: ReturnType<typeof setTimeout> | undefined;
	async function spanneSenden() {
		clearTimeout(spanneUhr);
		spanneUhr = undefined;
		const n = spanneEntwurf;
		if (n == null) return;
		fehler = await glut.sende({ spanne: n });
		if (spanneEntwurf === n) spanneEntwurf = null;
	}
	function spanneStufe(d: number) {
		if (editing) return;
		spanneEntwurf = Math.max(0, Math.min(SPANNE_MAX, spanne + d));
		clearTimeout(spanneUhr);
		spanneUhr = setTimeout(spanneSenden, 900);
	}
	const bereich = (v: string | number) => {
		const b = parseSoll(mitSpanne(String(v), spanne));
		return b ? sollText(b) : '';
	};
	let an = $derived(!!glut.plan.manuell);
	let felder = $derived(
		(glut.plan.anzahl === 1 ? (['a'] as const) : (['a', 'b'] as const)).map((ort) => ({
			ort,
			name: ort === 'a' ? glut.plan.kammerA : glut.plan.kammerB,
			farbe: ACCENTS[ort === 'a' ? farbeA : farbeB] ?? ACCENTS.orange,
			ist: num(live.get(ort === 'a' ? kammerAEntity : kammerBEntity)),
			mitIst: !!(ort === 'a' ? kammerAEntity : kammerBEntity),
			soll: an ? mitte(glut.plan.schritte.findLast((s) => s.ort === ort)?.soll ?? '') : ''
		}))
	);
	const klemme = (n: number) => Math.max(MANUELL_MIN, Math.min(MANUELL_MAX, Math.round(n)));

	async function senden(ort: Kammer) {
		clearTimeout(warten[ort]);
		delete warten[ort];
		const soll = entwurf[ort];
		if (soll == null) return;
		fehler = await glut.sende({ ort, soll });
		if (entwurf[ort] === soll) delete entwurf[ort];
	}
	/** Stufenknöpfe: sofort anzeigen, erst nach kurzer Pause senden */
	function stufe(ort: Kammer, soll: string, d: number) {
		if (editing) return;
		const war = entwurf[ort] ?? (Number(soll) || null);
		entwurf[ort] = war == null ? 120 : klemme(war + d);
		clearTimeout(warten[ort]);
		warten[ort] = setTimeout(() => senden(ort), 900);
	}
	function eingabe(ort: Kammer, el: HTMLInputElement, bisher: string) {
		const n = Number(el.value.replace(/[^\d]/g, ''));
		if (editing || !n) return void (el.value = bisher);
		entwurf[ort] = klemme(n);
		el.value = String(entwurf[ort]);
		void senden(ort);
	}
	async function aus(ort: Kammer) {
		if (editing) return;
		clearTimeout(warten[ort]);
		delete warten[ort];
		delete entwurf[ort];
		fehler = await glut.sende({ ort, soll: 'aus' });
	}
	async function beenden() {
		if (editing) return;
		clearTimeout(sicherUhr);
		if (!sicher) {
			sicher = true;
			sicherUhr = setTimeout(() => (sicher = false), 4000);
			return;
		}
		sicher = false;
		for (const ort of ['a', 'b'] as const) {
			clearTimeout(warten[ort]);
			delete warten[ort];
			delete entwurf[ort];
		}
		fehler = await glut.sende({ ende: true });
	}

	const zeit = (t: number) => new Date(t).toLocaleTimeString(gebiet(), { hour: '2-digit', minute: '2-digit' });

	let schmal = $derived(w < 480);
	const RUND = 'wd-btn grid h-12 w-12 shrink-0 place-items-center text-[24px] leading-none disabled:opacity-40';
	const ZAHL = 'wd-well h-12 w-[84px] min-w-0 rounded-xl text-center font-mono text-[22px] font-medium tabular-nums outline-none focus:ring-2 focus:ring-current';
</script>

<div class="flex h-full w-full flex-col gap-3 overflow-x-hidden overflow-y-auto p-4 {CARD}">
	<div class="flex items-baseline justify-between gap-3">
		<span class="wd-label truncate text-[17px]">{tr('Manueller Modus')}</span>
		<span class="wd-sub shrink-0 text-[14px]">{glut.fehler ? tr('Glutwerk nicht erreichbar') : an ? tr('an seit {zeit}', { zeit: zeit(glut.plan.manuell!.seit) }) : tr('aus')}</span>
	</div>

	{#each felder as f (f.ort)}
		{@const wert = entwurf[f.ort] ?? f.soll}
		<div class="flex shrink-0 items-center justify-between gap-x-3 gap-y-2 {schmal ? 'flex-wrap' : ''}">
			<div class="min-w-0 flex-1 {schmal ? 'basis-full' : ''}">
				<span class="flex items-center gap-2"><i class="h-3 w-3 shrink-0 rounded-full" style="background:{f.farbe}"></i><span class="truncate text-[16px] font-semibold" style="color:var(--wd-fg)">{f.name}</span></span>
				{#if f.mitIst || bereich(wert)}<span class="wd-sub block pl-5 text-[14px]">{#if f.mitIst}{tr('Ist')} {f.ist == null ? '–' : gradZahl(f.ist, glut.plan.komma) + ' °C'}{/if}{f.mitIst && bereich(wert) ? ' · ' : ''}{bereich(wert) ? tr('Soll') + ' ' + bereich(wert) : ''}</span>{/if}
			</div>
			<div class="flex shrink-0 items-center gap-2" role="group" aria-label={tr('Solltemperatur {name}', { name: f.name })}>
				<button class={RUND} aria-label={tr('5 Grad weniger')} onclick={() => stufe(f.ort, f.soll, -5)}>−</button>
				<input class={ZAHL} style="color:var(--wd-fg)" inputmode="numeric" enterkeyhint="done" maxlength="3" value={wert === 'aus' ? '' : wert} placeholder={wert === 'aus' ? tr('aus') : '– °C'} aria-label={tr('Solltemperatur {name}', { name: f.name })} onfocus={(e) => e.currentTarget.select()} onkeydown={(e) => e.key === 'Enter' && e.currentTarget.blur()} onchange={(e) => eingabe(f.ort, e.currentTarget, String(wert === 'aus' ? '' : wert))} />
				<button class={RUND} aria-label={tr('5 Grad mehr')} onclick={() => stufe(f.ort, f.soll, 5)}>+</button>
				<button class="wd-btn h-12 px-4 text-[15px] font-semibold disabled:opacity-40" disabled={!wert || wert === 'aus'} onclick={() => aus(f.ort)}>{tr('Aus')}</button>
			</div>
		</div>
	{/each}

	<div class="flex shrink-0 items-center justify-between gap-x-3 gap-y-2 {schmal ? 'flex-wrap' : ''}">
		<span class="min-w-0 flex-1 text-[16px] font-semibold {schmal ? 'basis-full' : ''}" style="color:var(--wd-fg)">{tr('Sollbereich')}<span class="wd-sub block text-[14px] font-normal">{tr('gilt auch für den Zeitplan')}</span></span>
		<div class="flex shrink-0 items-center gap-2" role="group" aria-label={tr('Sollbereich')}>
			<button class={RUND} aria-label={tr('Bereich enger')} onclick={() => spanneStufe(-5)}>−</button>
			<span class="w-[84px] text-center font-mono text-[20px] font-medium tabular-nums" style="color:var(--wd-fg)" aria-live="polite">±{spanne}°</span>
			<button class={RUND} aria-label={tr('Bereich weiter')} onclick={() => spanneStufe(5)}>+</button>
			<span class="w-[62px]"></span>
		</div>
	</div>

	{#if timerEntity}
		<div class="shrink-0 border-t pt-3" style="border-color:rgba(var(--wd-rgb),.12)"><GlutTimer entity={timerEntity} {schmal} {editing} /></div>
	{:else if editing}<p class="wd-sub text-[14px]">{tr('Für den Timer rechts einen Timer-Helfer aus Home Assistant wählen.')}</p>{/if}

	<div class="mt-auto flex min-h-12 shrink-0 items-center justify-between gap-3">
		<span class="wd-sub min-w-0 text-[14px] leading-snug" role="status">{fehler ? tr(fehler) : an ? tr('Der Zeitplan ruht, bis du den manuellen Modus beendest.') : tr('Stelle eine Temperatur ein, dann gilt sie statt des Zeitplans.')}</span>
		{#if an}<button class="wd-btn h-12 shrink-0 px-4 text-[15px] font-semibold {sicher ? 'is-on' : ''}" onclick={beenden}>{sicher ? tr('Wirklich beenden?') : tr('Beenden')}</button>{/if}
	</div>
</div>
