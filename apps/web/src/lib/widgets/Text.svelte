<script lang="ts">
	import { t as tr } from '#lib/i18n.svelte.ts';
	// Textfeld: freier Text mit Symbol und eigener Schrift; Regeln ändern Text, Symbol und Farbe nach dem Zustand einer Entität
	import { useLive } from '#lib/live.svelte.ts';
	import Icon from '#lib/Icon.svelte';
	import { ALLE_FONTS, fontSlug } from '#lib/fonts.ts';
	import { fuelle, passende, regeln as liste } from '#lib/textregeln.ts';
	import { num, fmtNum, nameOf, since, CARD, ACCENTS } from './util';

	let {
		text = tr('Text'), size = 'm', px = 28, align = 'left', weight = 'medium', font = '', farbe = '', icon = '', iconOrt = 'links', iconFarbe = '', iconGroesse = 120, karte = 'nein', entity = '', regeln = [], editing = false
	}: {
		text?: string; size?: string; px?: number; align?: string; weight?: string; font?: string; farbe?: string; icon?: string; iconOrt?: string; iconFarbe?: string; iconGroesse?: number; karte?: string; entity?: string; regeln?: unknown; editing?: boolean;
	} = $props();
	const live = useLive();
	const SIZES: Record<string, number> = { s: 18, m: 28, l: 48, xl: 84 };
	const WEIGHTS: Record<string, number> = { light: 300, medium: 500, bold: 650 };
	const ZUSTAND: Record<string, string> = { on: 'An', off: 'Aus', open: 'Offen', closed: 'Geschlossen', home: 'Zuhause', not_home: 'Unterwegs', unavailable: '–', unknown: '–' };

	let regel = $derived(passende(liste(regeln), entity, (id) => live.get(id)));
	let st = $derived(live.get(regel?.entity || entity));
	let roh = $derived(regel?.text || text);
	// „seit …“ läuft weiter, auch ohne neuen Messwert
	let takt = $state(0);
	$effect(() => {
		if (!/\{seit\}/i.test(roh)) return;
		const id = setInterval(() => takt++, 30_000);
		return () => clearInterval(id);
	});
	let wert = $derived.by(() => {
		if (!st) return '–';
		const n = num(st);
		if (n == null || st.state === '') return st.state in ZUSTAND ? tr(ZUSTAND[st.state]) : st.state;
		const e = String(st.attributes.unit_of_measurement ?? '');
		return fmtNum(n) + (e ? ' ' + e : '');
	});
	let zeigen = $derived((void takt, st || regel || entity ? fuelle(roh, { wert, name: nameOf(st), seit: since(st?.last_changed) }) : roh));
	let schrift = $derived(ALLE_FONTS.includes(font) ? font : '');
	let gr = $derived(size === 'frei' ? Number(px) || 28 : (SIZES[size] ?? 28));
	let c = $derived(ACCENTS[regel?.farbe || farbe] ?? '');
	let sym = $derived(regel?.icon || icon);
	let ic = $derived((regel?.farbe && ACCENTS[regel.farbe]) || ACCENTS[iconFarbe] || c || 'currentColor');
	const SEITE: Record<string, string> = { center: 'center', right: 'flex-end' };
	let platz = $derived(SEITE[align] ?? 'flex-start');
</script>

<svelte:head>
	{#if schrift}<link rel="stylesheet" href="/fonts/{fontSlug(schrift)}/font.css" />{/if}
</svelte:head>

{#if !regel?.weg || editing}
	<div
		class="flex h-full w-full leading-tight {karte === 'ja' ? `px-5 py-3 ${CARD}` : ''}"
		style="font-size:{gr}px;font-weight:{WEIGHTS[weight] ?? 500};text-align:{align};gap:.4em;{iconOrt === 'oben' ? `flex-direction:column;justify-content:center;align-items:${platz}` : `flex-direction:${iconOrt === 'rechts' ? 'row-reverse' : 'row'};align-items:center;justify-content:${iconOrt === 'rechts' && align !== 'center' ? (align === 'right' ? 'flex-start' : 'flex-end') : platz}`};text-shadow:0 2px 14px var(--wd-shadow);{c ? `color:${c};` : ''}{schrift ? `font-family:'${schrift}',var(--font-sans);` : ''}{regel?.weg ? 'opacity:.35' : ''}"
		title={regel?.weg ? tr('Vorschau: wird gerade ausgeblendet') : undefined}
	>
		{#if sym}<span class="shrink-0"><Icon name={sym} size={Math.round((gr * (Number(iconGroesse) || 120)) / 100)} color={ic} /></span>{/if}
		{#if zeigen}<span class="min-w-0 break-words whitespace-pre-line">{zeigen}</span>{/if}
	</div>
{/if}
