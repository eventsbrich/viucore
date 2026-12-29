<script lang="ts">
	import { t as tr } from '#lib/i18n.svelte.ts';
	// Dimmbares Licht: Der Farbverlauf füllt die Kachel bis zur Helligkeit. Ziehen dimmt, Tippen schaltet.
	import { onDestroy } from 'svelte';
	import { useLive } from '#lib/live.svelte.ts';
	import { suppressMenu } from '#lib/menuGuard.ts';
	import Icon from '#lib/Icon.svelte';
	import { nameOf, akzent, CARD } from './util';
	import { weichMaske } from '#lib/effekt.ts';

	let { entity = '', name = '', icon = 'licht', color = '', richtung = '', farbe2 = '', staerke = 50, weich = 70, kanten = 30, linie = '', kartenRahmen = '', w = 300, h = 110 }: { entity?: string; name?: string; icon?: string; color?: string; richtung?: string; /** Farbe am Anfang: '' = passend, transparent oder Akzent */ farbe2?: string; /** Deckkraft in % */ staerke?: number; /** Auslaufen am Dimmwert in % */ weich?: number; /** weiche Außenkanten in %, nur ohne Kachel */ kanten?: number; linie?: string; kartenRahmen?: string; w?: number; h?: number } = $props();
	const live = useLive();
	let st = $derived(live.get(entity));
	let weg = $derived(!st || st.state === 'unavailable');
	let an = $derived(st?.state === 'on');
	let label = $derived(name || nameOf(st, tr('Licht')));
	let dimmbar = $derived(((st?.attributes.supported_color_modes as string[] | undefined) ?? []).some((m) => m !== 'onoff'));
	let hoch = $derived(richtung === 'hoch' || (!richtung && h > w * 1.1));
	let stapel = $derived(h >= 150);
	// Zeile wie die Schalter daneben: flach wie Stil „Pille“, höher wie Stil „Schalter“ (gleiche Maße für Symbol und Schrift)
	let flach = $derived(h <= 84);
	let chip = $derived(stapel ? 46 : flach ? Math.min(h, 72) - 14 : 44);
	let symbol = $derived(stapel ? 26 : flach ? Math.round(Math.min(h, 72) * 0.4) : 24);

	// manche Lampen melden keine Helligkeit: eingeschaltet = voll
	let roh = $derived(st?.attributes.brightness as number | null | undefined);
	let ist = $derived(an && !weg ? (roh == null ? 100 : Math.max(1, Math.round((roh / 255) * 100))) : 0);
	let wunsch = $state<number | null>(null); // beim Ziehen und bis die Lampe den neuen Wert meldet
	let zieht = $state(false);
	let wert = $derived(wunsch ?? ist);
	let text = $derived(weg ? tr('Nicht verfügbar') : wert <= 0 ? tr('Aus') : !dimmbar || (wunsch === null && roh == null) ? tr('An') : wert + ' %');

	// Farbe der Lampe (oder gewählte), so weit aufgehellt, dass dunkle Schrift darauf lesbar bleibt
	const hexRgb = (s: string) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16));
	const leucht = (c: number[]) => c.map((v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
	const hell = (c: number[]) => {
		for (let i = 0; i < 12 && leucht(c) < 0.42; i++) c = c.map((v) => v + (255 - v) * 0.12);
		return c.map(Math.round);
	};
	let farbe = $derived(hell(akzent(color, '') ? hexRgb(akzent(color, '')) : ((st?.attributes.rgb_color as number[] | undefined) ?? [255, 201, 126])));
	// kräftige Füllung: Schrift darauf dunkel. Zarte Füllung: Schrift bleibt wie bei den Schaltern
	let kraft = $derived(Math.max(10, Math.min(100, Number(staerke) || 50)));
	let durchsichtig = $derived(farbe2 === 'transparent');
	let dunkel = $derived(kraft > 55 && !durchsichtig);
	let deck = $derived((durchsichtig ? kraft * 0.55 : kraft) / 100);
	let anfang = $derived.by(() => {
		if (durchsichtig) return `rgba(${farbe.join(',')},0)`;
		const c = akzent(farbe2, '');
		return c ? `rgb(${hell(hexRgb(c)).join(',')})` : `rgba(${farbe.join(',')},${dunkel ? 0.8 : 0.3})`;
	});
	// --v = Dimmwert (0–100, bewegt sich weich). Übergang mittig auf dem Wert, bei 0 und 100 % wird er schmaler, damit „Aus“ leer und 100 % voll ist
	let achse = $derived(hoch ? 'to top' : 'to right');
	let verlauf = $derived(`linear-gradient(${achse},${anfang},rgb(${farbe.join(',')}) calc(var(--v) * 1%))`);
	let auslauf = $derived.by(() => {
		const s = Math.max(0, Math.min(100, Number(weich) || 0)) / 200;
		const halb = `min(var(--v), (100 - var(--v)) * ${s})`;
		return `linear-gradient(${achse},${[[-1, 1], [-0.5, 0.84], [0, 0.5], [0.5, 0.16], [1, 0]].map(([x, a]) => `rgba(0,0,0,${a}) calc((var(--v) + ${x} * ${halb}) * 1%)`).join(',')})`;
	});
	let maske = $derived(hoch ? 'inset(calc((100 - var(--v)) * 1%) 0 0 0)' : 'inset(0 calc((100 - var(--v)) * 1%) 0 0)');
	let rest = $derived(hoch ? 'inset(0 0 calc(var(--v) * 1%) 0)' : 'inset(0 0 0 calc(var(--v) * 1%))'); // Gegenstück, damit die helle Schrift nicht unter der dunklen durchscheint
	let aussen = $derived(kartenRahmen === 'frei' || kartenRahmen === 'ohne' ? weichMaske(kanten) : '');

	let warten: ReturnType<typeof setTimeout> | undefined;
	let tasten: ReturnType<typeof setTimeout> | undefined;
	onDestroy(() => (clearTimeout(warten), clearTimeout(tasten)));
	const loslassen = (ms: number) => {
		clearTimeout(warten);
		warten = setTimeout(() => (wunsch = null), ms);
	};
	async function setze(v: number) {
		wunsch = v;
		clearTimeout(warten);
		try {
			await live.call('light', v <= 0 ? 'turn_off' : 'turn_on', { entity_id: entity }, v <= 0 ? {} : { brightness_pct: v });
			loslassen(2000);
		} catch {
			loslassen(0);
		}
	}
	const schalte = () => !weg && live.call('light', 'toggle', { entity_id: entity }, {}, { id: entity, state: an ? 'off' : 'on' }).catch(() => {});

	// Tippen und Ziehen unterscheiden: erst ab 8 px Bewegung wird gedimmt, geschickt wird beim Loslassen
	let start: { x: number; y: number; id: number } | null = null;
	function runter(e: PointerEvent) {
		if (weg || !e.isPrimary || (e.pointerType === 'mouse' && e.button !== 0)) return;
		suppressMenu();
		start = { x: e.clientX, y: e.clientY, id: e.pointerId };
		(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
	}
	function bewegen(e: PointerEvent) {
		if (!start || e.pointerId !== start.id || !dimmbar) return;
		if (!zieht && Math.abs(hoch ? e.clientY - start.y : e.clientX - start.x) < 8) return;
		zieht = true;
		clearTimeout(warten);
		const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
		const p = hoch ? (r.bottom - e.clientY) / r.height : (e.clientX - r.left) / r.width;
		// kleiner Rand an beiden Enden, damit sich „Aus“ und 100 % sicher treffen lassen
		wunsch = Math.min(100, Math.max(0, Math.round(((p - 0.04) / 0.92) * 100)));
	}
	function hochNehmen(e: PointerEvent) {
		if (!start || e.pointerId !== start.id) return;
		const getippt = Math.hypot(e.clientX - start.x, e.clientY - start.y) < 12;
		start = null;
		if (zieht) {
			zieht = false;
			suppressMenu();
			setze(wunsch ?? ist);
		} else if (getippt) schalte();
	}
	function abbruch() {
		start = null;
		if (zieht) wunsch = null;
		zieht = false;
	}
	function taste(e: KeyboardEvent) {
		if (weg) return;
		if (e.key === 'Enter' || e.key === ' ') {
			e.preventDefault();
			return void schalte();
		}
		const v = { ArrowRight: wert + 5, ArrowUp: wert + 5, ArrowLeft: wert - 5, ArrowDown: wert - 5, Home: 0, End: 100 }[e.key];
		if (v === undefined || !dimmbar) return;
		e.preventDefault();
		clearTimeout(warten);
		wunsch = Math.min(100, Math.max(0, v));
		clearTimeout(tasten);
		tasten = setTimeout(() => setze(wunsch ?? ist), 500);
	}
</script>

{#snippet inhalt(voll: boolean)}
	<span class="wd-chip shrink-0 !rounded-full" style="width:{chip}px;height:{chip}px"><Icon name={icon || 'licht'} size={symbol} color={voll ? 'currentColor' : 'var(--wd-icon)'} /></span>
	{#if stapel}
		<span class="mt-auto w-full min-w-0">
			<span class="block truncate text-[17px] font-semibold">{label}</span>
			<span class="block text-[26px] leading-tight font-semibold tabular-nums">{text}</span>
		</span>
	{:else}
		<span class="min-w-0 flex-1">
			<span class="wd-label block truncate leading-tight {flach ? 'text-[16px]' : 'text-[17px]'}">{label}</span>
			<span class="stand block truncate tabular-nums {flach ? 'text-[13px]' : 'text-[14px]'} {wert > 0 && !weg ? 'wd-label an' : 'wd-sub'}">{text}</span>
		</span>
	{/if}
{/snippet}

<div
	class="kachel relative h-full w-full cursor-pointer overflow-hidden select-none {CARD}"
	class:zieht
	class:weg
	style="--v:{wert};--licht:rgb({farbe.join(',')});touch-action:{!dimmbar ? 'manipulation' : hoch ? 'none' : 'pan-y'}"
	role="slider"
	tabindex="0"
	aria-label={tr('Helligkeit {label}', { label })}
	aria-orientation={hoch ? 'vertical' : 'horizontal'}
	aria-valuemin="0"
	aria-valuemax="100"
	aria-valuenow={wert}
	aria-valuetext={text}
	aria-disabled={weg}
	onpointerdown={runter}
	onpointermove={bewegen}
	onpointerup={hochNehmen}
	onpointercancel={abbruch}
	onkeydown={taste}
>
	<div class="pointer-events-none absolute inset-0" style={aussen} aria-hidden="true">
		<div class="farbe absolute inset-0" style="background:{verlauf};opacity:{wert > 0 && !weg ? deck : 0};-webkit-mask-image:{auslauf};mask-image:{auslauf}"></div>
	</div>
	<div class="lage" class:stapel class:flach style={dunkel ? `clip-path:${rest}` : ''}>{@render inhalt(false)}</div>
	<!-- gleiche Beschriftung in dunkler Schrift, nur im gefüllten Teil sichtbar -->
	{#if dunkel}<div class="lage voll" class:stapel class:flach aria-hidden="true" style="clip-path:{maske}">{@render inhalt(true)}</div>{/if}
	{#if linie === 'ja' && wert > 0 && wert < 100}<i class="kante" class:hoch aria-hidden="true" style="{hoch ? 'bottom' : 'left'}:calc(var(--v) * 1%)"></i>{/if}
</div>

<style>
	@property --v {
		syntax: '<number>';
		inherits: true;
		initial-value: 0;
	}
	.kachel {
		transition: --v 0.35s cubic-bezier(0.22, 1, 0.36, 1);
	}
	.farbe {
		transition: opacity 0.35s ease;
	}
	.lage {
		position: absolute;
		inset: 0;
		display: flex;
		align-items: center;
		gap: 12px;
		padding: 0 16px;
		pointer-events: none;
	}
	.lage.flach {
		padding: 0 20px 0 6px;
	}
	.lage.stapel {
		flex-direction: column;
		align-items: flex-start;
		padding: 16px;
	}
	.voll {
		color: #14100a;
	}
	.an {
		opacity: 0.85;
	}
	.voll :is(.wd-label, .stand) {
		color: inherit;
		filter: none;
	}
	.voll .wd-chip {
		background: rgba(255, 255, 255, 0.35);
	}
	/* feine helle Kante am Ende der Füllung */
	.kante {
		position: absolute;
		top: 0;
		bottom: 0;
		width: 2px;
		margin-left: -1px;
		background: rgba(255, 255, 255, 0.75);
		box-shadow: 0 0 12px 2px var(--licht);
		pointer-events: none;
	}
	.kante.hoch {
		inset: auto 0 auto 0;
		width: auto;
		height: 2px;
		margin: 0 0 -1px;
	}
	.kachel.zieht {
		transition: none;
	}
	.weg {
		opacity: 0.55;
		cursor: default;
	}
	@media (prefers-reduced-motion: reduce) {
		.kachel,
		.farbe {
			transition: none;
		}
	}
</style>
