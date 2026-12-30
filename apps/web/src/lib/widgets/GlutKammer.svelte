<script lang="ts">
	import { t as tr, gebiet } from '#lib/i18n.svelte.ts';
	// Glutwerk-Kammer: Istwert groß, Sollbereich auf der Skala, Abweichung und nächster Schritt
	import { onMount } from 'svelte';
	import { useLive } from '#lib/live.svelte.ts';
	import { glut } from '#lib/glutwerk.svelte.ts';
	import { abschnitte, abweichung, kernStand, kernZiel, mitZeit, sollBei, sollText } from '#lib/glutwerk.ts';
	import AkkuBild from './AkkuBild.svelte';
	import { akkuText, dauer, gradZahl } from './glut';
	import { num, CARD, ACCENTS } from './util';

	let { kammer = 'a', entity = '', toleranz = 10, color = 'orange', kernBogen = '', kernFarbe = 'lila', zahlFarbe = '', editing = false }: { kammer?: string; entity?: string; toleranz?: number | string; color?: string; kernBogen?: string; kernFarbe?: string; zahlFarbe?: string; editing?: boolean } = $props();
	const live = useLive();
	onMount(glut.start);

	let ort = $derived<'a' | 'b'>(kammer === 'b' ? 'b' : 'a');
	let name = $derived(ort === 'b' ? glut.plan.kammerB : glut.plan.kammerA);
	let c = $derived(ACCENTS[color] ?? ACCENTS.orange);
	let probe = $derived(glut.testVerlauf(ort));
	let ist = $derived(probe ? (probe.at(-1)?.v ?? null) : num(live.get(entity)));
	let liste = $derived(mitZeit(glut.plan));
	let alle = $derived(abschnitte(liste, ort));
	// Kernfühler ohne Messwert (nicht eingesteckt, ausgeschaltet) erscheinen nur im Editor
	let kern = $derived(glut.kern(ort).filter((f) => editing || f.ist != null || f.garIst != null));
	// Die Kammer erscheint erst, wenn einer ihrer Fühler (Kammertemperatur oder Kernfühler) einen Wert liefert – im Editor bleibt sie blass sichtbar
	let gebraucht = $derived(!(ort === 'b' && glut.plan.anzahl === 1) && (ist != null || kern.some((f) => f.ist != null || f.garIst != null)));
	let soll = $derived(sollBei(alle, glut.jetzt));
	let spaeter = $derived(alle.find((a) => a.von > glut.jetzt));
	let naechster = $derived(liste.find((s) => s.ort === ort && s.t > glut.jetzt));
	let diff = $derived(ist == null || !soll ? null : abweichung(ist, soll));
	let status = $derived.by(() => {
		if (!soll) return { text: spaeter ? tr('Startet um {zeit}', { zeit: new Date(spaeter.von).toLocaleTimeString(gebiet(), { hour: '2-digit', minute: '2-digit' }) }) : tr('Kein Sollwert'), farbe: 'rgba(var(--wd-rgb), .7)', d: 'M12 7v5l3 2M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18' };
		if (diff == null) return { text: tr('Kein Messwert'), farbe: 'rgba(var(--wd-rgb), .7)', d: 'M5 12h14' };
		if (Math.abs(diff) <= (soll.hi > soll.lo ? 0 : Number(toleranz))) return { text: tr('Im Soll'), farbe: ACCENTS.gruen, d: 'M5 12.5l4.5 4.5L19 7.5' };
		return diff > 0 ? { text: tr('{n}° zu heiß', { n: Math.round(diff) }), farbe: ACCENTS.rot, d: 'M12 19V5M6 11l6-6 6 6' } : { text: tr('{n}° zu kalt', { n: Math.round(-diff) }), farbe: ACCENTS.blau, d: 'M12 5v14M6 13l6 6 6-6' };
	});

	const FUEHLER_ICON = { kabel: 'M9 2v6M15 2v6M6 8h12v3a6 6 0 0 1-12 0zM12 17v5', funk: 'M12 20h.01M8.5 16.4a5 5 0 0 1 7 0M5 12.9a10 10 0 0 1 14 0M2 9.3a15 15 0 0 1 20 0' };
	// Skala: Halbkreis wie bei der Rundanzeige
	const LEN = Math.PI * 86;
	let max = $derived(Math.max(200, Math.ceil((Math.max(0, ist ?? 0, ...alle.map((a) => a.hi)) + 20) / 50) * 50));
	const anteil = (v: number) => Math.max(0, Math.min(1, v / max));
	// Kernfühler als innere Halbkreise mit eigener Skala: höchstens drei, mit jedem wird die Zahl in der Mitte etwas kleiner
	const BOGEN = [{ r: 70, w: 8 }, { r: 60, w: 7 }, { r: 50.5, w: 6 }];
	const ZAHL = [42, 40, 35, 29];
	const bogenPfad = (r: number) => `M${100 - r} 106 A${r} ${r} 0 0 1 ${100 + r} 106`;
	const kernMax = (ziel: number) => (ziel > 95 ? 120 : 100);
	const kernAnteil = (v: number | null, ziel: number) => Math.max(0, Math.min(1, (v ?? 0) / kernMax(ziel)));
	const kernFarbeStand = (f: { ist: number | null; ziel: number; spanne?: number }, sonst: string) => ({ '': sonst, fertig: ACCENTS.gruen, heiss: ACCENTS.rot })[kernStand(f)];
	let boegen = $derived(kernBogen === 'nein' ? 0 : Math.min(BOGEN.length, kern.length));
	// jeder Fühler hat seine Farbe, das Symbol in der Liste trägt dieselbe. Grün bleibt frei für „Ziel erreicht“
	let kernFarben = $derived([kernFarbe, ...['lila', 'gelb', 'blau', 'orange'].filter((k) => k !== kernFarbe && k !== color)].map((k) => ACCENTS[k] ?? ACCENTS.lila));
	const bogenFarbe = (i: number) => kernFarben[i];
	// Zahlen tragen die Farbe ihres Halbkreises; ohne eigenen Halbkreis bleibt die Schriftfarbe
	let komma = $derived(glut.plan.komma === true);
	// Nachkommastelle kleiner, sonst stößt die Zahl an die inneren Halbkreise
	let ganz = $derived(komma ? gradZahl(ist, true).slice(0, ist == null ? undefined : -2) : gradZahl(ist));
	let nach = $derived(komma && ist != null ? gradZahl(ist, true).slice(-2) : '');
	let bunt = $derived(zahlFarbe !== 'nein');
	// Sollmarke mindestens 5° breit, damit auch ein einzelner Wert zu sehen ist
	let marke = $derived.by(() => {
		if (!soll) return null;
		const mitte = (soll.lo + soll.hi) / 2, halb = Math.max(2.5, (soll.hi - soll.lo) / 2);
		return { von: anteil(mitte - halb), bis: anteil(mitte + halb) };
	});
</script>

{#if editing || ((glut.geladen || glut.fehler) && gebraucht)}
<div class="flex h-full w-full flex-col items-center justify-between overflow-hidden px-4 py-3 {gebraucht ? '' : 'opacity-40'} {CARD}">
	<div class="flex w-full items-center justify-between gap-2">
		<span class="wd-label truncate text-[15px]">{#if glut.test}<span class="mr-2 rounded-full px-2 py-0.5 text-[12px] font-semibold" style="background:#ffb878;color:#1d1a33">{tr('Testlauf')}</span>{/if}{name}</span>
		<span class="wd-sub shrink-0 text-[14px]">{tr('Soll')} <b class="text-[16px]" style="color:var(--wd-fg)">{soll ? sollText(soll) : '–'}</b></span>
	</div>
	<svg role="img" aria-label="{name}: {tr('Ist')} {gradZahl(ist, komma)} °C, {tr('Soll')} {soll ? sollText(soll) : '–'}" viewBox="0 0 200 116" class="min-h-0 w-full max-w-[260px] flex-1">
		<path d="M14 106 A86 86 0 0 1 186 106" fill="none" stroke="rgba(var(--wd-rgb), .12)" stroke-width="14" stroke-linecap="round" />
		<path d="M14 106 A86 86 0 0 1 186 106" fill="none" stroke={c} stroke-width="14" stroke-linecap="round" stroke-dasharray="{LEN} {LEN + 20}" stroke-dashoffset={LEN * (1 - anteil(ist ?? 0))} opacity={ist == null ? 0 : 1} style="transition:stroke-dashoffset 1s ease-out" />
		{#if marke}<path d="M14 106 A86 86 0 0 1 186 106" fill="none" stroke={soll && soll.hi > soll.lo ? ACCENTS.gruen : 'var(--wd-fg)'} stroke-width="22" stroke-dasharray="{(marke.bis - marke.von) * LEN} {LEN * 2}" stroke-dashoffset={-marke.von * LEN} opacity={soll && soll.hi > soll.lo ? 0.6 : 0.85} />{/if}
		{#each kern.slice(0, boegen) as f, i (i)}
			{@const b = BOGEN[i]}
			{@const l = Math.PI * b.r}
			<path d={bogenPfad(b.r)} fill="none" stroke="rgba(var(--wd-rgb), .1)" stroke-width={b.w} stroke-linecap="round" />
			<path d={bogenPfad(b.r)} fill="none" stroke={kernFarbeStand(f, bogenFarbe(i))} stroke-width={b.w} stroke-linecap="round" stroke-dasharray="{l} {l + 20}" stroke-dashoffset={l * (1 - kernAnteil(f.ist, f.ziel))} opacity={f.ist == null ? 0 : 1} style="transition:stroke-dashoffset 1s ease-out" />
			{#if f.ziel}
				{@const breit = Math.max(3, ((2 * (f.spanne ?? 0)) / kernMax(f.ziel)) * l)}
				<path d={bogenPfad(b.r)} fill="none" stroke={f.spanne ? ACCENTS.gruen : 'var(--wd-fg)'} stroke-width={b.w + 3} stroke-dasharray="{breit} {l * 2}" stroke-dashoffset={breit / 2 - kernAnteil(f.ziel, f.ziel) * l} opacity={f.spanne ? 0.75 : 1} />
			{/if}
		{/each}
		<text x="100" y="92" text-anchor="middle" fill={bunt && ist != null ? c : 'var(--wd-fg)'} font-size={ZAHL[boegen] * (komma ? 0.86 : 1)} font-weight="500" style="font-family:var(--font-mono)">{ganz}{#if nach}<tspan font-size={ZAHL[boegen] * 0.55}>{nach}</tspan>{/if}</text>
		<text x="100" y="110" text-anchor="middle" fill="rgba(var(--wd-rgb), .65)" font-size="13">°C</text>
	</svg>
	{#if kern.length}
		<ul class="mb-1.5 grid w-full shrink-0 gap-y-1 {kern.length === 3 ? 'grid-cols-3 gap-x-1' : kern.length > 1 ? 'grid-cols-2 gap-x-3' : ''}" aria-label={tr('Kerntemperatur')}>
			{#each kern as f, i (i)}
				{@const stand = kernStand(f)}
				<li class="min-w-0 text-center">
					<span class="flex min-w-0 items-center justify-center gap-1.5 text-[13px] leading-4">
					<svg role="img" aria-label={f.typ === 'funk' ? tr('kabellos') : tr('mit Kabel')} class="shrink-0" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke={i < boegen ? kernFarbeStand(f, bogenFarbe(i)) : 'rgba(var(--wd-rgb), .65)'} stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d={FUEHLER_ICON[f.typ]} /></svg>
					<span class="wd-sub min-w-0 truncate">{f.name}</span></span>
					<span class="block text-[15px] leading-5 whitespace-nowrap tabular-nums" style="color:{kernFarbeStand(f, bunt && i < boegen ? bogenFarbe(i) : 'var(--wd-fg)')}"><b class="font-semibold">{stand === 'fertig' ? '✓ ' : stand ? '↑ ' : ''}{f.ist == null ? '–' : gradZahl(f.ist, komma) + '°'}</b>{#if f.ziel && !(kern.length === 3 && (stand || f.spanne))}<span class="wd-sub {f.spanne && kern.length > 1 ? 'text-[13px] tracking-tight' : ''}">{` / ${kernZiel(f)}°`}</span>{/if}</span>
					{#if f.garraum}<span class="wd-sub block truncate {kern.length === 3 ? 'text-[12px] tracking-tight' : 'text-[13px]'} leading-4 tabular-nums">{tr('Garraum')} {f.garIst == null ? '–' : gradZahl(f.garIst, komma) + '°'}</span>{/if}
					{#if f.akkuIst != null}<span class="wd-sub flex items-center justify-center gap-1 {kern.length === 3 ? 'text-[12px] tracking-tight' : 'text-[13px]'} leading-4 whitespace-nowrap tabular-nums"><span class="sr-only">{tr('Akku')}</span>{#if kern.length < 3}<AkkuBild prozent={f.akkuIst} />{/if}{akkuText(f)}</span>{/if}
				</li>
			{/each}
		</ul>
	{/if}
	<div class="flex items-center gap-1.5 text-[16px] font-semibold" style="color:{status.farbe}">
		<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d={status.d} /></svg>{status.text}
	</div>
	<div class="wd-sub w-full truncate text-center text-[13px]">{!gebraucht ? tr('Ohne aktiven Fühler ausgeblendet') : glut.plan.manuell ? tr('Manuell seit {zeit}', { zeit: new Date(glut.plan.manuell.seit).toLocaleTimeString(gebiet(), { hour: '2-digit', minute: '2-digit' }) }) : naechster ? `${tr('in {dauer}', { dauer: dauer(naechster.t - glut.jetzt) })} · ${naechster.text}` : liste.length ? tr('Keine weiteren Schritte') : tr('Kein Plan')}</div>
</div>
{/if}
