<script lang="ts">
	import { t as tr } from '#lib/i18n.svelte.ts';
	// Dimmbares Licht: Der Farbverlauf füllt die Kachel bis zur Helligkeit. Ziehen dimmt, Tippen schaltet.
	import { onDestroy } from 'svelte';
	import { useLive } from '#lib/live.svelte.ts';
	import { suppressMenu } from '#lib/menuGuard.ts';
	import Icon from '#lib/Icon.svelte';
	import { nameOf, ACCENTS, CARD } from './util';

	let { entity = '', name = '', icon = 'licht', color = '', richtung = '', w = 300, h = 110 }: { entity?: string; name?: string; icon?: string; color?: string; richtung?: string; w?: number; h?: number } = $props();
	const live = useLive();
	let st = $derived(live.get(entity));
	let weg = $derived(!st || st.state === 'unavailable');
	let an = $derived(st?.state === 'on');
	let label = $derived(name || nameOf(st, tr('Licht')));
	let dimmbar = $derived(((st?.attributes.supported_color_modes as string[] | undefined) ?? []).some((m) => m !== 'onoff'));
	let hoch = $derived(richtung === 'hoch' || (!richtung && h > w * 1.1));
	let stapel = $derived(h >= 150);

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
	let farbe = $derived.by(() => {
		let c = /^#[0-9a-f]{6}$/i.test(ACCENTS[color] ?? '') ? hexRgb(ACCENTS[color]) : ((st?.attributes.rgb_color as number[] | undefined) ?? [255, 201, 126]);
		for (let i = 0; i < 12 && leucht(c) < 0.42; i++) c = c.map((v) => v + (255 - v) * 0.12);
		return c.map(Math.round);
	});
	let verlauf = $derived(`linear-gradient(${hoch ? 'to top' : 'to right'}, rgb(${farbe.map((v) => Math.round(v * 0.72)).join(',')}), rgb(${farbe.join(',')}) 70%, rgb(${farbe.map((v) => Math.round(v + (255 - v) * 0.45)).join(',')}))`);
	let maske = $derived(hoch ? `inset(${100 - wert}% 0 0 0)` : `inset(0 ${100 - wert}% 0 0)`);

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

{#snippet inhalt()}
	<span class="chip grid shrink-0 place-items-center rounded-full"><Icon name={icon || 'licht'} size={stapel ? 26 : 22} color="currentColor" /></span>
	<span class="min-w-0 {stapel ? 'mt-auto w-full' : 'flex flex-1 items-center justify-between gap-3'}">
		<span class="block truncate text-[17px] font-semibold">{label}</span>
		<span class="block shrink-0 font-semibold tabular-nums {stapel ? 'text-[26px] leading-tight' : 'text-[19px]'}">{text}</span>
	</span>
{/snippet}

<div
	class="kachel relative h-full w-full cursor-pointer overflow-hidden select-none {CARD}"
	class:zieht
	class:weg
	style="--licht:rgb({farbe.join(',')});touch-action:{!dimmbar ? 'manipulation' : hoch ? 'none' : 'pan-y'}"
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
	<div class="lage wd-ink" class:stapel>{@render inhalt()}</div>
	<!-- gleiche Beschriftung in dunkler Schrift, nur im gefüllten Teil sichtbar -->
	<div class="lage voll" class:stapel aria-hidden="true" style="background:{verlauf};clip-path:{maske}">{@render inhalt()}</div>
	{#if wert > 0 && wert < 100}<i class="kante" class:hoch aria-hidden="true" style={hoch ? `bottom:${wert}%` : `left:${wert}%`}></i>{/if}
</div>

<style>
	.lage {
		position: absolute;
		inset: 0;
		display: flex;
		align-items: center;
		gap: 14px;
		padding: 12px 18px;
		pointer-events: none;
	}
	.lage.stapel {
		flex-direction: column;
		align-items: flex-start;
		padding: 16px;
	}
	.voll {
		color: #14100a;
		transition: clip-path 0.35s cubic-bezier(0.22, 1, 0.36, 1);
	}
	.chip {
		width: 46px;
		height: 46px;
		background: rgba(var(--wd-rgb), 0.1);
	}
	.voll .chip {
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
		transition: left 0.35s cubic-bezier(0.22, 1, 0.36, 1), bottom 0.35s cubic-bezier(0.22, 1, 0.36, 1);
	}
	.kante.hoch {
		inset: auto 0 auto 0;
		width: auto;
		height: 2px;
		margin: 0 0 -1px;
	}
	.zieht .voll,
	.zieht .kante {
		transition: none;
	}
	.weg {
		opacity: 0.55;
		cursor: default;
	}
	@media (prefers-reduced-motion: reduce) {
		.voll,
		.kante {
			transition: none;
		}
	}
</style>
