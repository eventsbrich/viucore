<script lang="ts">
	import { t as tr } from '#lib/i18n.svelte.ts';
	// Darstellung eines Menüs in zehn Stilen – als Zeile, Spalte oder Raster.
	// Genutzt von der Menüleiste am Tablet, vom Menü-Widget und von der Vorschau im Designer.
	// Kein backdrop-filter (Fire-Tablet): „Glas“ entsteht über Verläufe und Lichtkanten.
	import { ALWAYS_LABELS, type Menu, type MenuDir, type MenuLook } from '#lib/menu.ts';
	import { ACCENTS, ICONS } from '#lib/widgets/util.ts';
	import { istGalerieSymbol } from '#lib/icons/galerie.ts';
	import Icon from '#lib/Icon.svelte';

	let {
		menu,
		current = '',
		dir = 'zeile',
		look,
		pages,
		go,
		bar = false
	}: {
		menu: Menu;
		current?: string;
		dir?: MenuDir;
		look?: MenuLook; // überschreibt die Darstellung des Menüs
		pages?: Record<string, string>; // erreichbare Seiten; fehlt eine, wird der Eintrag ausgeblendet
		go?: (slug: string) => void;
		bar?: boolean; // als Leiste: eigener Hintergrund
	} = $props();

	let style = $derived(look ?? menu.look);
	let accent = $derived(ACCENTS[menu.color] ?? ACCENTS.bernstein);
	let items = $derived(menu.items.filter((i) => !pages || i.page in pages));
	let showLabel = $derived(ALWAYS_LABELS.includes(style) || menu.labels);
	const name = (i: { label: string; page: string }) => i.label || pages?.[i.page] || i.page;

	// gleitender Marker (Segmente, Minimal): Position des aktiven Eintrags messen
	let nav = $state<HTMLElement>();
	let mark = $state<{ x: number; y: number; w: number; h: number } | null>(null);
	let slides = $derived(style === 'segment' || style === 'minimal');
	$effect(() => {
		void current;
		void items.length;
		void dir;
		if (!nav || !slides) return void (mark = null);
		const measure = () => {
			const el = nav?.querySelector<HTMLElement>('.item.on');
			mark = el ? { x: el.offsetLeft, y: el.offsetTop, w: el.offsetWidth, h: el.offsetHeight } : null;
		};
		measure();
		const ro = new ResizeObserver(measure);
		ro.observe(nav);
		return () => ro.disconnect();
	});
</script>

<nav bind:this={nav} aria-label={menu.name} class="menu {dir} {style} {bar ? 'bar' : ''}" style="--accent:{accent}">
	{#if mark}
		<span class="mark" aria-hidden="true" style="transform:translate({mark.x}px,{mark.y}px);width:{mark.w}px;height:{mark.h}px"></span>
	{/if}
	{#each items as i (i.id)}
		{@const on = i.page === current}
		<button type="button" class="item" class:on aria-current={on ? 'page' : undefined} aria-label={showLabel ? undefined : name(i)} onclick={() => go?.(i.page)}>
			{#if i.icon && (ICONS[i.icon] || istGalerieSymbol(i.icon))}
				<span class="ic" aria-hidden="true">
					<Icon name={i.icon} size={64} class="h-full w-full" />
				</span>
			{/if}
			{#if showLabel}<span class="lb">{name(i)}</span>{/if}
			{#if style === 'dock' || style === 'tabs'}<span class="dot" aria-hidden="true"></span>{/if}
		</button>
	{:else}
		<span class="empty">{tr('Noch keine Einträge')}</span>
	{/each}
</nav>

<style>
	.menu {
		position: relative;
		display: flex;
		gap: 10px;
		width: 100%;
		height: 100%;
		align-items: center;
		justify-content: center;
		font-family: inherit;
	}
	.menu.spalte {
		flex-direction: column;
	}
	.menu.raster {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
		grid-auto-rows: 1fr;
		align-items: stretch;
	}
	.menu.bar {
		width: auto;
		height: auto;
		padding: 8px;
		border-radius: 999px;
		background: var(--wd-bar-bg);
		box-shadow: 0 10px 30px rgba(0, 0, 0, 0.35);
	}
	.menu.bar.spalte {
		border-radius: 28px;
	}
	.item {
		position: relative;
		z-index: 1;
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 8px;
		color: rgba(var(--wd-rgb), 0.88);
		cursor: pointer;
		transition:
			background 0.25s,
			color 0.25s,
			transform 0.25s cubic-bezier(0.3, 1.5, 0.5, 1),
			box-shadow 0.25s;
	}
	.item:active {
		transform: scale(0.95);
	}
	.ic {
		display: grid;
		place-items: center;
	}
	.ic :global(svg) {
		width: 100%;
		height: 100%;
	}
	.lb {
		white-space: nowrap;
	}
	.empty {
		font-size: 14px;
		color: rgba(var(--wd-rgb), 0.5);
	}
	.dot {
		display: none;
	}
	.mark {
		position: absolute;
		top: 0;
		left: 0;
		z-index: 0;
		pointer-events: none;
		transition:
			transform 0.45s cubic-bezier(0.3, 1.25, 0.45, 1),
			width 0.45s cubic-bezier(0.3, 1.25, 0.45, 1),
			height 0.45s;
	}

	/* ---------- Pillen ---------- */
	.pillen .item {
		min-height: 48px;
		padding: 0 22px;
		border-radius: 999px;
		background: rgba(var(--wd-rgb), 0.08);
		font-size: 16px;
		font-weight: 500;
	}
	.pillen .ic {
		width: 20px;
		height: 20px;
	}
	.pillen .item.on {
		background: var(--accent);
		color: #12101f;
		font-weight: 600;
	}
	.pillen.spalte .item {
		width: 100%;
		justify-content: flex-start;
	}

	/* ---------- Symbole ---------- */
	.symbole .item {
		flex-direction: column;
		gap: 6px;
		min-width: 72px;
		font-size: 13px;
		font-weight: 500;
	}
	.symbole .ic {
		width: 56px;
		height: 56px;
		padding: 15px;
		border-radius: 50%;
		background: rgba(var(--wd-rgb), 0.08);
	}
	.symbole .item.on {
		color: var(--accent);
	}
	.symbole .item.on .ic {
		background: color-mix(in srgb, var(--accent) 22%, transparent);
		box-shadow: 0 0 0 2px var(--accent);
	}

	/* ---------- Kacheln ---------- */
	.kacheln .item {
		flex-direction: column;
		gap: 10px;
		flex: 1;
		align-self: stretch;
		min-width: 0;
		border-radius: var(--wd-radius, 22px);
		background: var(--wd-card-bg, rgba(var(--wd-rgb), 0.06));
		border: 1px solid var(--wd-card-border, rgba(var(--wd-rgb), 0.1));
		font-size: 16px;
		font-weight: 600;
	}
	.kacheln .ic {
		width: 36px;
		height: 36px;
		color: var(--accent);
	}
	.kacheln .item.on {
		border-color: var(--accent);
		box-shadow: inset 0 0 0 1px var(--accent);
	}
	.bar.kacheln .item {
		flex: none;
		min-width: 120px;
		min-height: 80px;
		padding: 0 14px;
	}
	.bar.kacheln.spalte .item {
		min-height: 56px;
	}
	.kacheln.spalte .item {
		flex-direction: row;
		justify-content: flex-start;
		padding: 0 20px;
	}

	/* ---------- Dock: glänzende App-Symbole, aktives vergrößert mit Punkt ---------- */
	.dock {
		gap: 14px;
		align-items: flex-end;
	}
	.bar.dock {
		border-radius: 30px;
		padding: 12px 16px 10px;
		background: linear-gradient(180deg, rgba(var(--wd-rgb), 0.16), rgba(var(--wd-rgb), 0.06)), var(--wd-bar-bg);
		box-shadow:
			inset 0 1px 0 rgba(255, 255, 255, 0.25),
			0 18px 40px rgba(0, 0, 0, 0.45);
	}
	.dock .item {
		flex-direction: column;
		gap: 5px;
		font-size: 12px;
		font-weight: 500;
		transform-origin: 50% 100%;
	}
	.dock .ic {
		width: 64px;
		height: 64px;
		padding: 16px;
		border-radius: 18px;
		color: #fff;
		background:
			linear-gradient(180deg, rgba(255, 255, 255, 0.35), rgba(255, 255, 255, 0) 52%),
			linear-gradient(160deg, color-mix(in srgb, var(--accent), #fff 18%), color-mix(in srgb, var(--accent), #1a1033 55%));
		box-shadow:
			inset 0 1px 0 rgba(255, 255, 255, 0.5),
			inset 0 -2px 6px rgba(0, 0, 0, 0.25),
			0 8px 16px rgba(0, 0, 0, 0.35);
	}
	.dock .item:not(.on) .ic {
		filter: saturate(0.25) brightness(0.85);
	}
	.dock .item.on {
		transform: translateY(-6px) scale(1.14);
		color: rgba(var(--wd-rgb), 1);
	}
	.dock .item.on .ic {
		box-shadow:
			inset 0 1px 0 rgba(255, 255, 255, 0.5),
			0 0 24px color-mix(in srgb, var(--accent) 60%, transparent),
			0 10px 20px rgba(0, 0, 0, 0.4);
	}
	.dock .dot {
		display: block;
		width: 5px;
		height: 5px;
		border-radius: 50%;
		background: transparent;
	}
	.dock .item.on .dot {
		background: rgba(var(--wd-rgb), 0.9);
	}
	.dock.spalte {
		align-items: center;
	}

	/* ---------- Segmente: eine Spur, aktiver Eintrag mit gleitendem Marker ---------- */
	.segment {
		gap: 2px;
		padding: 5px;
		border-radius: 18px;
		background: rgba(var(--wd-rgb), 0.08);
		box-shadow: inset 0 1px 3px rgba(0, 0, 0, 0.35);
		width: auto;
		height: auto;
		align-self: center;
	}
	.bar.segment {
		border-radius: 20px;
		padding: 6px;
		background: var(--wd-bar-bg);
	}
	.segment .item {
		min-height: 44px;
		padding: 0 20px;
		border-radius: 13px;
		font-size: 15px;
		font-weight: 600;
		color: rgba(var(--wd-rgb), 0.7);
	}
	.segment .ic {
		width: 18px;
		height: 18px;
	}
	.segment .item.on {
		color: #12101f;
	}
	.segment .mark {
		border-radius: 13px;
		background: linear-gradient(180deg, color-mix(in srgb, var(--accent), #fff 25%), var(--accent));
		box-shadow:
			0 4px 14px color-mix(in srgb, var(--accent) 45%, transparent),
			inset 0 1px 0 rgba(255, 255, 255, 0.55);
	}
	.segment.spalte .item {
		width: 100%;
		justify-content: flex-start;
	}

	/* ---------- Neon: leuchtende Linien, aktiver Eintrag glüht ---------- */
	.neon {
		gap: 12px;
	}
	.bar.neon {
		background: rgba(6, 6, 16, 0.78);
		box-shadow:
			0 0 0 1px color-mix(in srgb, var(--accent) 35%, transparent),
			0 10px 30px rgba(0, 0, 0, 0.5);
	}
	.neon .item {
		flex-direction: column;
		gap: 6px;
		min-width: 76px;
		padding: 10px 12px;
		border-radius: 16px;
		font-size: 12px;
		font-weight: 600;
		letter-spacing: 0.06em;
		text-transform: uppercase;
		color: rgba(var(--wd-rgb), 0.55);
		box-shadow: inset 0 0 0 1px rgba(var(--wd-rgb), 0.12);
	}
	.neon .ic {
		width: 30px;
		height: 30px;
	}
	.neon .item.on {
		color: var(--accent);
		box-shadow:
			inset 0 0 0 1.5px var(--accent),
			0 0 18px color-mix(in srgb, var(--accent) 55%, transparent),
			inset 0 0 14px color-mix(in srgb, var(--accent) 30%, transparent);
		text-shadow: 0 0 10px var(--accent);
	}
	.neon .item.on .ic {
		filter: drop-shadow(0 0 6px var(--accent));
	}

	/* ---------- Kugeln: 3D-Glaskugeln wie die Lichtschalter ---------- */
	.kugeln {
		gap: 16px;
	}
	.kugeln .item {
		flex-direction: column;
		gap: 7px;
		font-size: 13px;
		font-weight: 600;
	}
	.kugeln .ic {
		width: 70px;
		height: 70px;
		padding: 20px;
		border-radius: 50%;
		color: rgba(var(--wd-rgb), 0.8);
		background:
			radial-gradient(circle at 34% 26%, rgba(255, 255, 255, 0.45) 0 8%, rgba(255, 255, 255, 0) 42%),
			radial-gradient(circle at 50% 60%, rgba(var(--wd-rgb), 0.1), rgba(var(--wd-rgb), 0.03));
		box-shadow:
			inset 0 -6px 12px rgba(0, 0, 0, 0.3),
			inset 0 1px 0 rgba(255, 255, 255, 0.3),
			0 calc(10px * var(--wd-d, 1)) calc(20px * var(--wd-d, 1)) rgba(0, 0, 0, 0.35);
	}
	.kugeln .item.on .ic {
		color: rgba(20, 14, 8, 0.85);
		background:
			radial-gradient(circle at 34% 26%, rgba(255, 255, 255, 0.75) 0 8%, rgba(255, 255, 255, 0) 42%),
			radial-gradient(circle at 50% 45%, color-mix(in srgb, var(--accent), #fff 30%) 0%, var(--accent) 60%, color-mix(in srgb, var(--accent), #000 35%) 100%);
		box-shadow:
			inset 0 -6px 12px rgba(0, 0, 0, 0.2),
			0 0 28px color-mix(in srgb, var(--accent) 55%, transparent),
			0 12px 22px rgba(0, 0, 0, 0.35);
	}
	.kugeln .item.on {
		color: var(--accent);
	}

	/* ---------- App-Leiste: wie am Smartphone, Strich über dem aktiven Eintrag ---------- */
	.tabs {
		gap: 0;
	}
	.bar.tabs {
		align-items: stretch;
	}
	.bar.tabs {
		border-radius: 24px;
		padding: 0 6px;
	}
	.tabs .item {
		flex-direction: column;
		gap: 4px;
		min-width: 84px;
		padding: 14px 10px 12px;
		font-size: 12px;
		font-weight: 600;
		color: rgba(var(--wd-rgb), 0.55);
	}
	.tabs .ic {
		width: 28px;
		height: 28px;
	}
	.tabs .item.on {
		color: var(--accent);
	}
	.tabs .dot {
		display: block;
		position: absolute;
		top: 0;
		left: 30%;
		right: 30%;
		height: 3px;
		border-radius: 0 0 3px 3px;
		background: transparent;
		transition: background 0.25s;
	}
	.tabs .item.on .dot {
		background: var(--accent);
		box-shadow: 0 0 10px var(--accent);
	}
	.tabs.spalte .dot {
		top: 25%;
		bottom: 25%;
		left: 0;
		right: auto;
		width: 3px;
		height: auto;
		border-radius: 0 3px 3px 0;
	}

	/* ---------- Karten: große Glaskarten mit Symbol im Verlauf ---------- */
	.karten {
		gap: 14px;
	}
	.karten .item {
		flex: 1;
		align-self: stretch;
		min-width: 0;
		flex-direction: column;
		align-items: flex-start;
		justify-content: space-between;
		gap: 12px;
		padding: 16px 18px;
		border-radius: 22px;
		font-size: 17px;
		font-weight: 600;
		text-align: left;
		background: linear-gradient(150deg, rgba(var(--wd-rgb), 0.12), rgba(var(--wd-rgb), 0.03));
		box-shadow:
			inset 0 1px 0 rgba(255, 255, 255, 0.14),
			inset 0 0 0 1px rgba(var(--wd-rgb), 0.08),
			0 calc(10px * var(--wd-d, 1)) calc(24px * var(--wd-d, 1)) rgba(0, 0, 0, 0.3);
	}
	.karten .ic {
		width: 46px;
		height: 46px;
		padding: 11px;
		border-radius: 14px;
		color: #fff;
		background: linear-gradient(140deg, color-mix(in srgb, var(--accent), #fff 15%), color-mix(in srgb, var(--accent), #2a1050 50%));
		box-shadow: 0 6px 14px color-mix(in srgb, var(--accent) 35%, transparent);
	}
	.karten .item.on {
		color: #12101f;
		background: linear-gradient(150deg, color-mix(in srgb, var(--accent), #fff 35%), var(--accent));
		box-shadow:
			inset 0 1px 0 rgba(255, 255, 255, 0.5),
			0 12px 28px color-mix(in srgb, var(--accent) 40%, transparent);
		transform: translateY(-3px);
	}
	.karten .item.on .ic {
		background: rgba(20, 14, 30, 0.85);
		box-shadow: none;
	}
	.bar.karten {
		border-radius: 30px;
		padding: 10px;
	}
	.bar.karten .item {
		flex: none;
		min-width: 150px;
		min-height: 112px;
	}
	.karten.spalte .item {
		flex-direction: row;
		align-items: center;
		justify-content: flex-start;
		min-height: 64px;
	}

	/* ---------- Minimal: nur Text, wandernder Unterstrich ---------- */
	.minimal {
		gap: 26px;
	}
	.bar.minimal {
		padding: 12px 28px;
	}
	.minimal .item {
		padding: 8px 2px 12px;
		font-size: 18px;
		font-weight: 500;
		letter-spacing: 0.01em;
		color: rgba(var(--wd-rgb), 0.55);
	}
	.minimal .ic {
		width: 18px;
		height: 18px;
	}
	.minimal .item.on {
		color: rgba(var(--wd-rgb), 1);
		font-weight: 650;
	}
	.minimal .mark {
		border-bottom: 3px solid var(--accent);
		filter: drop-shadow(0 2px 6px color-mix(in srgb, var(--accent) 60%, transparent));
	}
	.minimal.spalte .mark {
		border-bottom: 0;
		border-left: 3px solid var(--accent);
	}
	.minimal.spalte .item {
		padding: 8px 14px;
	}
</style>
