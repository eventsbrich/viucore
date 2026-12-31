<script lang="ts">
	import { t as tr, gebiet } from '#lib/i18n.svelte.ts';
	// Glutwerk: Manuell – Solltemperaturen und Timer am Tablet einstellen, der Zeitplan ruht solange
	import { onMount } from 'svelte';
	import { useLive } from '#lib/live.svelte.ts';
	import { glut } from '#lib/glutwerk.svelte.ts';
	import { KERN_MAX, KERN_MIN, KERN_SPANNE_MAX, MANUELL_MAX, MANUELL_MIN, SPANNE, SPANNE_MAX, mitSpanne, parseSoll, sollText } from '#lib/glutwerk.ts';
	import GlutTimer from './GlutTimer.svelte';
	import { gradZahl } from './glut';
	import { num, CARD, ACCENTS } from './util';

	let { kammerAEntity = '', kammerBEntity = '', timerEntity = '', farbeA = 'orange', farbeB = 'tuerkis', w = 604, editing = false }: { kammerAEntity?: string; kammerBEntity?: string; timerEntity?: string; farbeA?: string; farbeB?: string; w?: number; editing?: boolean } = $props();
	const live = useLive();
	type Kammer = 'a' | 'b';

	const istKammer = (key: string): key is Kammer => key === 'a' || key === 'b'; // sonst Sensor eines Kernfühlers

	let entwurf = $state<Record<string, number | undefined>>({}); // getippt, aber noch nicht gesendet
	let fehler = $state('');
	let sicher = $state(false); // „Beenden“ braucht einen zweiten Tipp
	const warten: Record<string, ReturnType<typeof setTimeout>> = {};
	let sicherUhr: ReturnType<typeof setTimeout> | undefined;
	onMount(() => {
		const stop = glut.start();
		return () => {
			stop();
			clearTimeout(sicherUhr);
			// Fenster direkt nach dem Tippen geschlossen: Wert trotzdem noch setzen
			for (const key of Object.keys(warten)) void senden(key);
			for (const key of Object.keys(spanneUhr)) void spanneSenden(key);
		};
	});

	/** Der Server liefert den Bereich, eingestellt wird die Mitte */
	function mitte(s: string) {
		const b = parseSoll(s);
		return b ? String(Math.round((b.lo + b.hi) / 2)) : s;
	}
	// ---------- Sollbereich (±) je Kammer und Kernfühler ----------
	let bereichOffen = $state(''); // Zeile, deren Bereich gerade eingestellt wird
	let spanneEntwurf = $state<Record<string, number | undefined>>({});
	const spanneUhr: Record<string, ReturnType<typeof setTimeout>> = {};
	async function spanneSenden(key: string) {
		clearTimeout(spanneUhr[key]);
		delete spanneUhr[key];
		const n = spanneEntwurf[key];
		if (n == null) return;
		fehler = await glut.sende({ wo: key, spanne: n });
		if (spanneEntwurf[key] === n) delete spanneEntwurf[key];
	}
	function spanneStufe(key: string, war: number, d: number) {
		if (editing) return;
		spanneEntwurf[key] = Math.max(0, Math.min(istKammer(key) ? SPANNE_MAX : KERN_SPANNE_MAX, war + d));
		clearTimeout(spanneUhr[key]);
		spanneUhr[key] = setTimeout(() => spanneSenden(key), 900);
	}
	const bereich = (v: string | number, spanne: number) => {
		const b = parseSoll(mitSpanne(String(v), spanne));
		return b ? sollText(b) : '';
	};
	let an = $derived(!!glut.plan.manuell);
	let kammern = $derived(
		(glut.plan.anzahl === 1 ? (['a'] as const) : (['a', 'b'] as const)).map((ort) => ({
			key: ort as string,
			kern: false,
			spanne: glut.plan.spanne?.[ort] ?? SPANNE,
			name: ort === 'a' ? glut.plan.kammerA : glut.plan.kammerB,
			farbe: ACCENTS[ort === 'a' ? farbeA : farbeB] ?? ACCENTS.orange,
			ist: num(live.get(ort === 'a' ? kammerAEntity : kammerBEntity)),
			mitIst: !!(ort === 'a' ? kammerAEntity : kammerBEntity),
			soll: an ? mitte(glut.plan.schritte.findLast((s) => s.ort === ort)?.soll ?? '') : ''
		}))
	);
	// Wie die Kammer-Kachel: sichtbar, sobald die Kammertemperatur oder einer ihrer Kernfühler einen Wert liefert.
	// Ohne gewählten Kammerfühler lässt sich das nicht erkennen, dann bleibt sie stehen; im Editor sind immer alle da.
	const aktiv = (k: { key: string; ist: number | null; mitIst: boolean }) => editing || !k.mitIst || k.ist != null || (glut.plan.fuehler ?? []).some((f) => f.ort === k.key && (f.ist != null || f.garIst != null));
	// unter jeder Kammer ihre Kernfühler, die gerade Werte liefern
	let felder = $derived(
		kammern.filter(aktiv).flatMap((k) => [
			k,
			...(glut.plan.fuehler ?? [])
				.filter((f) => f.ort === k.key && f.entity && f.ist != null)
				.map((f) => ({ key: f.entity, kern: true, spanne: f.spanne ?? 0, name: f.name, farbe: k.farbe, ist: f.ist, mitIst: true, soll: f.ziel ? String(f.ziel) : '' }))
		])
	);
	const klemme = (key: string, n: number) => (istKammer(key) ? Math.max(MANUELL_MIN, Math.min(MANUELL_MAX, Math.round(n))) : Math.max(KERN_MIN, Math.min(KERN_MAX, Math.round(n))));

	async function senden(key: string) {
		clearTimeout(warten[key]);
		delete warten[key];
		const soll = entwurf[key];
		if (soll == null) return;
		fehler = await glut.sende(istKammer(key) ? { ort: key, soll } : { fuehler: key, ziel: soll });
		if (entwurf[key] === soll) delete entwurf[key];
	}
	/** Stufenknöpfe: sofort anzeigen, erst nach kurzer Pause senden */
	function stufe(key: string, soll: string, d: number) {
		if (editing) return;
		const war = entwurf[key] ?? (Number(soll) || null);
		entwurf[key] = war == null ? (istKammer(key) ? 120 : 70) : klemme(key, war + d);
		clearTimeout(warten[key]);
		warten[key] = setTimeout(() => senden(key), 900);
	}
	function eingabe(key: string, el: HTMLInputElement, bisher: string) {
		const n = Number(el.value.replace(/[^\d]/g, ''));
		if (editing || !n) return void (el.value = bisher);
		entwurf[key] = klemme(key, n);
		el.value = String(entwurf[key]);
		void senden(key);
	}
	async function aus(key: string) {
		if (editing) return;
		clearTimeout(warten[key]);
		delete warten[key];
		delete entwurf[key];
		fehler = await glut.sende(istKammer(key) ? { ort: key, soll: 'aus' } : { fuehler: key, ziel: 0 });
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
	const ZAHL = 'wd-well h-12 min-w-0 rounded-xl text-center font-mono text-[22px] font-medium tabular-nums outline-none focus:ring-2 focus:ring-current';
</script>

<div class="flex h-full w-full flex-col gap-3 overflow-x-hidden overflow-y-auto p-4 {CARD}">
	<div class="flex items-baseline justify-between gap-3">
		<span class="wd-label truncate text-[17px]">{tr('Manueller Modus')}</span>
		<span class="wd-sub shrink-0 text-[14px]">{glut.fehler ? tr('Glutwerk nicht erreichbar') : an ? tr('an seit {zeit}', { zeit: zeit(glut.plan.manuell!.seit) }) : tr('aus')}</span>
	</div>

	{#if !felder.length && glut.geladen}<p class="wd-sub text-[15px]" role="status">{tr('Kein Fühler aktiv. Sobald einer einen Wert liefert, erscheint hier seine Kammer.')}</p>{/if}
	{#each felder as f (f.key)}
		{@const wert = entwurf[f.key] ?? f.soll}
		{@const sollName = f.kern ? tr('Zieltemperatur {name}', { name: f.name }) : tr('Solltemperatur {name}', { name: f.name })}
		{@const grad = f.kern ? 1 : 5}
		{@const spanne = spanneEntwurf[f.key] ?? f.spanne}
		{@const sollZeile = bereich(wert, spanne) ? `${f.kern ? tr('Ziel') : tr('Soll')} ${bereich(wert, spanne)}` : ''}
		<div class="flex shrink-0 items-center justify-between gap-x-3 gap-y-2 {schmal ? 'flex-wrap' : ''}">
			<div class="min-w-0 flex-1 {schmal ? 'basis-full' : ''} {f.kern ? 'pl-5' : ''}">
				<span class="flex items-center gap-2"><i class="h-3 w-3 shrink-0 rounded-full" style={f.kern ? `border:2.5px solid ${f.farbe}` : `background:${f.farbe}`}></i><span class="truncate text-[16px] font-semibold" style="color:var(--wd-fg)">{f.name}</span></span>
				{#if f.mitIst || sollZeile}<span class="wd-sub block pl-5 text-[14px]">{#if f.mitIst}{tr('Ist')} {f.ist == null ? '–' : gradZahl(f.ist, glut.plan.komma) + ' °C'}{/if}{f.mitIst && sollZeile ? ' · ' : ''}{sollZeile}</span>{/if}
			</div>
			<div class="flex shrink-0 items-center gap-2" role="group" aria-label={sollName}>
				<button class={RUND} aria-label={tr('{n} Grad weniger', { n: grad })} onclick={() => stufe(f.key, f.soll, -grad)}>−</button>
				<input class="{ZAHL} {schmal ? 'w-[62px] !px-0' : 'w-[84px]'}" style="color:var(--wd-fg)" inputmode="numeric" enterkeyhint="done" maxlength="3" value={wert === 'aus' ? '' : wert} placeholder={wert === 'aus' ? tr('aus') : schmal ? '–' : '– °C'} aria-label={sollName} onfocus={(e) => e.currentTarget.select()} onkeydown={(e) => e.key === 'Enter' && e.currentTarget.blur()} onchange={(e) => eingabe(f.key, e.currentTarget, String(wert === 'aus' ? '' : wert))} />
				<button class={RUND} aria-label={tr('{n} Grad mehr', { n: grad })} onclick={() => stufe(f.key, f.soll, grad)}>+</button>
				<button class="wd-btn h-12 w-[58px] !px-1 font-mono text-[16px] font-medium tabular-nums {bereichOffen === f.key ? 'is-on' : ''}" aria-expanded={bereichOffen === f.key} aria-label={tr('Sollbereich {name}: ± {n} Grad', { name: f.name, n: spanne })} onclick={() => !editing && (bereichOffen = bereichOffen === f.key ? '' : f.key)}>±{spanne}°</button>
				<button class="wd-btn h-12 {schmal ? 'px-3' : 'px-4'} text-[15px] font-semibold disabled:opacity-40" disabled={!wert || wert === 'aus'} onclick={() => aus(f.key)}>{tr('Aus')}</button>
			</div>
		</div>
		{#if bereichOffen === f.key}
			<div class="wd-well flex shrink-0 items-center justify-between gap-3 rounded-2xl py-2 pr-2 pl-4" role="group" aria-label={tr('Sollbereich {name}', { name: f.name })}>
				<span class="min-w-0 flex-1 text-[15px] font-semibold" style="color:var(--wd-fg)">{tr('Sollbereich')}<span class="wd-sub block text-[13px] leading-snug font-normal">{f.kern ? tr('Unten fertig, darüber zu heiß') : tr('gilt auch für den Zeitplan')}</span></span>
				<button class={RUND} aria-label={tr('Bereich enger')} onclick={() => spanneStufe(f.key, spanne, -grad)}>−</button>
				<span class="w-[54px] text-center font-mono text-[20px] font-medium tabular-nums" style="color:var(--wd-fg)" aria-live="polite">±{spanne}°</span>
				<button class={RUND} aria-label={tr('Bereich weiter')} onclick={() => spanneStufe(f.key, spanne, grad)}>+</button>
			</div>
		{/if}
	{/each}

	{#if timerEntity}
		<div class="shrink-0 border-t pt-3" style="border-color:rgba(var(--wd-rgb),.12)"><GlutTimer entity={timerEntity} {schmal} {editing} /></div>
	{:else if editing}<p class="wd-sub text-[14px]">{tr('Für den Timer rechts einen Timer-Helfer aus Home Assistant wählen.')}</p>{/if}

	<div class="mt-auto flex min-h-12 shrink-0 items-center justify-between gap-3">
		<span class="wd-sub min-w-0 text-[14px] leading-snug" role="status">{fehler ? tr(fehler) : an ? tr('Der Zeitplan ruht, bis du den manuellen Modus beendest.') : felder.length ? tr('Stelle eine Temperatur ein, dann gilt sie statt des Zeitplans.') : ''}</span>
		{#if an}<button class="wd-btn h-12 shrink-0 px-4 text-[15px] font-semibold {sicher ? 'is-on' : ''}" onclick={beenden}>{sicher ? tr('Wirklich beenden?') : tr('Beenden')}</button>{/if}
	</div>
</div>
