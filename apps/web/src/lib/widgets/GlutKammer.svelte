<script lang="ts">
	import { t as tr, gebiet } from '#lib/i18n.svelte.ts';
	// Glutwerk-Kammer: Istwert groß, Sollbereich auf der Skala, Abweichung und nächster Schritt
	import { onMount } from 'svelte';
	import { useLive } from '#lib/live.svelte.ts';
	import { glut } from '#lib/glutwerk.svelte.ts';
	import { abschnitte, abweichung, mitZeit, sollBei, sollText } from '#lib/glutwerk.ts';
	import { dauer } from './glut';
	import { num, fmtNum, CARD, ACCENTS } from './util';

	let { kammer = 'a', entity = '', toleranz = 10, color = 'orange', editing = false }: { kammer?: string; entity?: string; toleranz?: number | string; color?: string; editing?: boolean } = $props();
	const live = useLive();
	onMount(glut.start);

	let ort = $derived<'a' | 'b'>(kammer === 'b' ? 'b' : 'a');
	let name = $derived(ort === 'b' ? glut.plan.kammerB : glut.plan.kammerA);
	let c = $derived(ACCENTS[color] ?? ACCENTS.orange);
	let probe = $derived(glut.testVerlauf(ort));
	let ist = $derived(probe ? (probe.at(-1)?.v ?? null) : num(live.get(entity)));
	let liste = $derived(mitZeit(glut.plan));
	let alle = $derived(abschnitte(liste, ort));
	// Gibt der Plan dieser Kammer keinen Sollwert, wird sie nicht gebraucht – im Editor bleibt sie blass sichtbar
	let gebraucht = $derived(!liste.length || alle.length > 0);
	let soll = $derived(sollBei(alle, glut.jetzt));
	let spaeter = $derived(alle.find((a) => a.von > glut.jetzt));
	let naechster = $derived(liste.find((s) => s.ort === ort && s.t > glut.jetzt));
	let diff = $derived(ist == null || !soll ? null : abweichung(ist, soll));
	let status = $derived.by(() => {
		if (!soll) return { text: spaeter ? tr('Startet um {zeit}', { zeit: new Date(spaeter.von).toLocaleTimeString(gebiet(), { hour: '2-digit', minute: '2-digit' }) }) : tr('Kein Sollwert'), farbe: 'rgba(var(--wd-rgb), .7)', d: 'M12 7v5l3 2M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18' };
		if (diff == null) return { text: tr('Kein Messwert'), farbe: 'rgba(var(--wd-rgb), .7)', d: 'M5 12h14' };
		if (Math.abs(diff) <= Number(toleranz)) return { text: tr('Im Soll'), farbe: ACCENTS.gruen, d: 'M5 12.5l4.5 4.5L19 7.5' };
		return diff > 0 ? { text: tr('{n}° zu heiß', { n: Math.round(diff) }), farbe: ACCENTS.rot, d: 'M12 19V5M6 11l6-6 6 6' } : { text: tr('{n}° zu kalt', { n: Math.round(-diff) }), farbe: ACCENTS.blau, d: 'M12 5v14M6 13l6 6 6-6' };
	});

	// Skala: Halbkreis wie bei der Rundanzeige
	const LEN = Math.PI * 86;
	let max = $derived(Math.max(200, Math.ceil((Math.max(0, ist ?? 0, ...alle.map((a) => a.hi)) + 20) / 50) * 50));
	const anteil = (v: number) => Math.max(0, Math.min(1, v / max));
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
	<svg role="img" aria-label="{name}: {tr('Ist')} {fmtNum(ist, 0)} °C, {tr('Soll')} {soll ? sollText(soll) : '–'}" viewBox="0 0 200 116" class="min-h-0 w-full max-w-[260px] flex-1">
		<path d="M14 106 A86 86 0 0 1 186 106" fill="none" stroke="rgba(var(--wd-rgb), .12)" stroke-width="14" stroke-linecap="round" />
		<path d="M14 106 A86 86 0 0 1 186 106" fill="none" stroke={c} stroke-width="14" stroke-linecap="round" stroke-dasharray="{LEN} {LEN + 20}" stroke-dashoffset={LEN * (1 - anteil(ist ?? 0))} opacity={ist == null ? 0 : 1} style="transition:stroke-dashoffset 1s ease-out" />
		{#if marke}<path d="M14 106 A86 86 0 0 1 186 106" fill="none" stroke="var(--wd-fg)" stroke-width="22" stroke-dasharray="{(marke.bis - marke.von) * LEN} {LEN * 2}" stroke-dashoffset={-marke.von * LEN} opacity=".85" />{/if}
		<text x="100" y="92" text-anchor="middle" fill="var(--wd-fg)" font-size="42" font-weight="500" style="font-family:var(--font-mono)">{fmtNum(ist, 0)}</text>
		<text x="100" y="110" text-anchor="middle" fill="rgba(var(--wd-rgb), .65)" font-size="13">°C</text>
	</svg>
	<div class="flex items-center gap-1.5 text-[16px] font-semibold" style="color:{status.farbe}">
		<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d={status.d} /></svg>{status.text}
	</div>
	<div class="wd-sub w-full truncate text-center text-[13px]">{!gebraucht ? tr('Ohne Sollwert auf dem Tablet ausgeblendet') : glut.plan.manuell ? tr('Manuell seit {zeit}', { zeit: new Date(glut.plan.manuell.seit).toLocaleTimeString(gebiet(), { hour: '2-digit', minute: '2-digit' }) }) : naechster ? `${tr('in {dauer}', { dauer: dauer(naechster.t - glut.jetzt) })} · ${naechster.text}` : liste.length ? tr('Keine weiteren Schritte') : tr('Kein Plan')}</div>
</div>
{/if}
