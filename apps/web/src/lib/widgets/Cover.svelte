<script lang="ts">
	import { t as tr } from '#lib/i18n.svelte.ts';
	// Rollo – Stil wählbar: Fenster mit fahrendem Behang (3D-Rahmen, Lamellen, Himmel nach Tageszeit),
	// Kachel mit Positionsregler, kompakte Zeile (mit oder ohne Bild) oder schlicht ohne Bild (nur Name, Zustand, Knöpfe)
	import { useLive } from '#lib/live.svelte.ts';
	import DynIcon from '#lib/DynIcon.svelte';
	import { ui } from '#lib/ui-current.ts';
	import type { CoverLook } from '#lib/ui.ts';
	import { nameOf, CARD, freeBtnStyle } from './util';

	let { entity = '', name = '', look = '', icon = '', btnFree = 'nein', btnCol = 'nein', btnStil = '', btnX = 100, btnY = 50, btnW = 50, kartenRahmen = '', h = 170 }: { entity?: string; name?: string; look?: CoverLook | ''; icon?: string; btnFree?: string; btnCol?: string; btnStil?: string; btnX?: number | string; btnY?: number | string; btnW?: number | string; kartenRahmen?: string; w?: number; h?: number } = $props();
	const live = useLive();
	let st = $derived(live.get(entity));
	let label = $derived(name || nameOf(st, tr('Rollo')));
	let style = $derived(look || ui().cover);
	let offline = $derived(!st || st.state === 'unavailable');
	// HA: current_position 100 = offen, 0 = zu
	let posLive = $derived.by(() => {
		const p = st?.attributes.current_position;
		if (typeof p === 'number') return p;
		return st?.state === 'closed' ? 0 : st?.state === 'open' ? 100 : 50;
	});
	let drag = $state<number | null>(null);
	let pos = $derived(drag ?? posLive);
	let closed = $derived(100 - pos);
	let moving = $derived(st?.state === 'opening' ? 'up' : st?.state === 'closing' ? 'down' : '');
	let canSet = $derived((Number(st?.attributes.supported_features ?? 0) & 4) === 4);
	let stateTxt = $derived(
		moving === 'up' ? tr('fährt hoch … {p} %', { p: pos }) : moving === 'down' ? tr('fährt runter … {p} %', { p: closed }) : offline ? tr('nicht erreichbar') : pos >= 99 ? tr('Offen') : pos <= 1 ? tr('Geschlossen') : tr('{closed} % zu', { closed })
	);
	const call = (service: string, data: Record<string, unknown> = {}) => live.call('cover', service, { entity_id: entity }, data);
	async function setPos(openPct: number) {
		await call('set_cover_position', { position: openPct });
		setTimeout(() => (drag = null), 2500);
	}
	// Himmel hinter dem Fenster nach Tageszeit
	const hour = new Date().getHours();
	const sky = hour >= 7 && hour < 17 ? 'linear-gradient(180deg,#6fa8ff,#bfe0ff 70%,#e9f4ff)' : hour >= 17 && hour < 21 ? 'linear-gradient(180deg,#3b3f8c,#c46a7a 70%,#ffb36b)' : 'linear-gradient(180deg,#0d1030,#27306a 75%,#3d3a78)';
	// Knöpfe wie beim Saugroboter: im Stil vorgesehen, untereinander rechts oder frei verschoben
	let frei = $derived(btnFree === 'ja');
	let spalte = $derived(btnCol === 'ja' && !frei);
	// Beschriftet wie beim Saugroboter (Hoch, Stopp, Runter); automatisch, sobald die Knöpfe untereinander stehen
	let worte = $derived(btnStil === 'worte' || (!btnStil && btnCol === 'ja'));
	// untereinander: volle Höhe der Saugroboter-Knöpfe (40 px), auf flachen Kacheln so viel, wie hineinpasst
	let btnH = $derived(btnCol === 'ja' ? Math.max(20, Math.min(40, Math.floor((h - 28) / 3))) : Math.min(44, h - 24));
	let bezug = $derived(moving || (pos >= 99 ? 'down' : 'up')); // farbig: fährt gerade, sonst die sinnvolle Richtung
	// Symbol links: in den Zeilen (kompakt oder „Ohne Bild“ mit Knöpfen rechts) immer so groß wie bei den Schaltern im Stil „Pille“, auch wenn die Kachel höher ist
	let flach = $derived(h <= 84 || style === 'kompakt' || style === 'kompaktohne' || (style === 'ohnebild' && (spalte || frei)));
	let buendig = $derived(h <= 84 || kartenRahmen === 'frei'); // Symbol am selben linken Rand wie die Schalter
	let chip = $derived(flach ? Math.min(h, 72) - 14 : 44);
	const ARROW = { up: 'm18 15-6-6-6 6', down: 'm6 9 6 6 6-6' };
</script>

{#snippet buttons(size: number, hoehe = 46)}
	{#if worte}{@render beschriftet(size ? hoehe : hoehe === 46 ? 44 : hoehe, size)}{:else}{@render pfeile(size, hoehe)}{/if}
{/snippet}

<!-- blass heißt „gerade nichts zu tun“, tippen geht trotzdem: manche Rollos melden ihre Stellung ungenau -->
{#snippet beschriftet(hoehe: number, size: number)}
	{#each [{ k: 'up', t: tr('Hoch'), a: tr('{label} hoch', { label }), s: 'open_cover', aus: pos >= 99 && !moving }, { k: 'stop', t: tr('Stopp'), a: tr('{label} stoppen', { label }), s: 'stop_cover', aus: !moving }, { k: 'down', t: tr('Runter'), a: tr('{label} runter', { label }), s: 'close_cover', aus: pos <= 1 && !moving }] as b (b.k)}
		<button class="wd-btn worte min-w-0 text-[14px] font-semibold {size ? 'px-3' : ''}" class:is-on={!offline && bezug === b.k} class:blass={b.aus} style="height:{Math.min(hoehe, 44)}px" aria-label={b.a} disabled={offline} onclick={() => call(b.s)}>{b.t}</button>
	{/each}
{/snippet}

{#snippet pfeile(size: number, hoehe: number)}
	<button class="wd-btn" style={size ? `width:${size}px;height:${size}px` : `height:${hoehe}px`} class:is-on={moving === 'up'} aria-label={tr('{label} hoch', { label })} disabled={offline} onclick={() => call('open_cover')}>
		<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d={ARROW.up} /></svg>
	</button>
	<button class="wd-btn" style={size ? `width:${size}px;height:${size}px` : `height:${hoehe}px`} aria-label={tr('{label} stoppen', { label })} disabled={offline} onclick={() => call('stop_cover')}>
		<svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><rect x="5" y="5" width="14" height="14" rx="3" /></svg>
	</button>
	<button class="wd-btn" style={size ? `width:${size}px;height:${size}px` : `height:${hoehe}px`} class:is-on={moving === 'down'} aria-label={tr('{label} runter', { label })} disabled={offline} onclick={() => call('close_cover')}>
		<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d={ARROW.down} /></svg>
	</button>
{/snippet}

{#snippet slider()}
	<input
		type="range"
		min="0"
		max="100"
		value={closed}
		disabled={offline}
		aria-label={tr('{label}: wie weit geschlossen', { label: label })}
		oninput={(e) => (drag = 100 - Number(e.currentTarget.value))}
		onchange={(e) => setPos(100 - Number(e.currentTarget.value))}
		class="wd-range w-full disabled:opacity-40"
		style="--fill:{closed}%"
	/>
{/snippet}

<!-- Knöpfe außerhalb des normalen Ablaufs: Spalte rechts bzw. frei verschoben -->
{#snippet extra()}
	{#if frei}
		<div class="grid gap-2 {btnCol === 'ja' ? 'grid-cols-1' : 'grid-cols-3'}" style={freeBtnStyle(btnX, btnY, btnW)}>{@render buttons(0, btnH)}</div>
	{:else if spalte}
		<div class="grid shrink-0 grid-cols-1 gap-2" style="width:{style === 'fenster' ? 'min(7.5rem,27%)' : 'min(7.5rem,40%)'}">{@render buttons(0, btnH)}</div>
	{/if}
{/snippet}

{#snippet symbol()}
	<span class="wd-chip shrink-0 !rounded-full" style="width:{chip}px;height:{chip}px"><DynIcon name={icon} {pos} moving={moving as 'up' | 'down' | ''} size={flach ? Math.round(Math.min(h, 72) * 0.4) : 24} color="var(--wd-icon)" /></span>
{/snippet}

{#if style === 'kachel'}
	<div class="relative flex h-full w-full flex-col {frei ? 'justify-start' : 'justify-between'} gap-3 p-4 {CARD}">
		<div class="flex items-center gap-3">
			<span class="wd-chip h-11 w-11 shrink-0" class:is-on={pos <= 1}><DynIcon name={icon || 'fenster'} {pos} moving={moving as 'up' | 'down' | ''} size={24} color={pos <= 1 ? '#1a1206' : 'var(--wd-icon)'} /></span>
			<div class="min-w-0 flex-1">
				<div class="wd-label truncate text-[17px] leading-tight">{label}</div>
				<div class="text-[14px] wd-sub">{stateTxt}</div>
			</div>
			<span class="font-mono text-[15px] tabular-nums wd-sub">{closed}%</span>
		</div>
		{#if canSet}
			{@render slider()}
		{:else}
			<div class="wd-well h-2.5 overflow-hidden rounded-full" role="img" aria-label={tr('{closed} Prozent geschlossen', { closed: closed })}>
				<div class="h-full rounded-full transition-[width] duration-700" style="width:{closed}%;background:var(--color-glow);box-shadow:0 0 10px var(--color-glow)"></div>
			</div>
		{/if}
		{#if frei}{@render extra()}{:else}<div class="grid grid-cols-3 gap-2">{@render buttons(0)}</div>{/if}
	</div>
{:else if style === 'ohnebild'}
	<div class="relative flex h-full w-full justify-center pr-4 {icon && buendig && (spalte || frei) ? 'pl-1.5' : 'pl-4'} {h < 130 ? 'gap-2 py-1.5' : 'gap-3 py-3'} {spalte ? 'items-center' : 'flex-col'} {CARD}">
		<div class="flex min-w-0 items-center gap-3 {spalte ? 'flex-1' : ''}">
			{#if icon}{@render symbol()}{/if}
			<div class="min-w-0">
				<div class="wd-label truncate leading-tight {icon && flach ? 'text-[16px]' : 'text-[17px]'}">{label}</div>
				<div class="wd-sub {icon && flach ? 'text-[13px] leading-tight' : 'text-[14px]'}">{stateTxt}</div>
			</div>
		</div>
		{#if frei || spalte}{@render extra()}{:else}<div class="grid grid-cols-3 gap-2">{@render buttons(0)}</div>{/if}
	</div>
{:else if style === 'kompakt' || style === 'kompaktohne'}
	<div class="relative flex h-full w-full items-center gap-3 pr-4 {icon && buendig ? 'pl-1.5' : 'pl-4'} {CARD}">
		{#if icon}
			{@render symbol()}
		{:else if style === 'kompakt'}
			<span class="mini relative h-10 w-8 shrink-0 overflow-hidden rounded-md" style="background:{sky}" aria-hidden="true">
				<span class="slats absolute inset-x-0 top-0 transition-[height] duration-700" style="height:{closed}%"></span>
			</span>
		{/if}
		<div class="min-w-0 flex-1">
			<div class="wd-label truncate text-[16px] leading-tight">{label}</div>
			<div class="text-[13px] leading-tight wd-sub">{stateTxt}</div>
		</div>
		{#if frei || spalte}{@render extra()}{:else}<div class="flex shrink-0 gap-1.5">{@render buttons(42)}</div>{/if}
	</div>
{:else}
	<div class="relative flex h-full w-full items-center gap-4 px-4 py-3 {CARD}">
		<div class="frame relative h-full max-h-[150px] w-[96px] shrink-0" aria-hidden="true">
			<div class="pane absolute inset-[6px] overflow-hidden rounded-[6px]" style="background:{sky}">
				<span class="glare absolute inset-0"></span>
				<div class="slats absolute inset-x-0 top-0 transition-[height] duration-700 ease-out" style="height:{closed}%">
					<span class="bar absolute inset-x-0 bottom-0 h-[5px]"></span>
				</div>
				<span class="absolute inset-y-0 left-1/2 w-[3px] -translate-x-1/2 mullion"></span>
				{#if moving}<span class="move absolute right-1 bottom-1 grid h-5 w-5 place-items-center rounded-full bg-black/45 text-white"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d={ARROW[moving as 'up' | 'down']} /></svg></span>{/if}
			</div>
			<span class="sill absolute -right-[5px] -bottom-[7px] -left-[5px] h-[8px] rounded-[3px]"></span>
		</div>
		<div class="flex min-w-0 flex-1 flex-col gap-2.5">
			<div>
				<div class="wd-label truncate text-[17px]">{label}</div>
				<div class="text-[14px] wd-sub">{stateTxt}</div>
			</div>
			{#if !frei && !spalte}<div class="flex gap-2">{@render buttons(48)}</div>{/if}
		</div>
		{@render extra()}
	</div>
{/if}

<style>
	/* Farbe wie beim Saugroboter; die Knopffarbe der Seite geht vor */
	.worte {
		--wd-c: #7ee8f0;
	}
	.worte.blass {
		opacity: 0.4;
	}
	.frame {
		border-radius: 10px;
		background: linear-gradient(180deg, #f3eee6, #d8d0c3);
		box-shadow:
			inset 0 1px 0 #fff,
			inset 0 -2px 0 rgba(0, 0, 0, 0.12),
			0 calc(10px * var(--wd-d)) calc(18px * var(--wd-d)) calc(-6px * var(--wd-d)) var(--wd-drop);
	}
	.pane {
		box-shadow: inset 0 2px 6px rgba(0, 0, 0, 0.35);
	}
	.glare {
		background: linear-gradient(125deg, rgba(255, 255, 255, 0.35) 0 18%, rgba(255, 255, 255, 0) 19% 46%, rgba(255, 255, 255, 0.15) 47% 52%, rgba(255, 255, 255, 0) 53%);
		pointer-events: none;
		z-index: 1;
	}
	.slats {
		background:
			repeating-linear-gradient(180deg, #efe5d4 0 6px, #d9cbb4 6px 8px, #b9a98f 8px 9px),
			#e7dccb;
		box-shadow: 0 4px 8px rgba(0, 0, 0, 0.35);
	}
	.bar {
		background: linear-gradient(180deg, #cfc2ad, #8e7f68);
	}
	.mullion {
		background: linear-gradient(90deg, #d9d1c4, #f6f1e9, #cfc6b8);
		z-index: 2;
	}
	.sill {
		background: linear-gradient(180deg, #f6f2ec, #cfc6b8);
		box-shadow: 0 4px 8px -2px var(--wd-drop);
	}
	.mini {
		box-shadow:
			0 0 0 3px #e9e2d7,
			0 4px 10px -3px var(--wd-drop);
	}
	.move {
		z-index: 3;
		animation: bob 1s ease-in-out infinite;
	}
	@keyframes bob {
		50% {
			transform: translateY(-2px);
		}
	}
</style>
