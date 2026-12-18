<script lang="ts">
	import { t as tr } from '#lib/i18n.svelte.ts';
	// Fahrzeug (z. B. VW ID über „Volkswagen Connect“, Ford über „FordPass“): 3D-Auto, Akku/Reichweite, Laden,
	// Schloss, Türen, Fenster, Klima, optional Standort und km-Stand. Entitäten frei wählbar oder automatisch zugeordnet.
	import { useLive } from '#lib/live.svelte.ts';
	import Icon from '#lib/Icon.svelte';
	import { num, fmtNum, fmtPower, since, CARD, photoBgStyle, freeBtnStyle } from './util';

	let {
		name = '',
		brand = 'vw',
		paint = 'weiss',
		socEntity = '',
		rangeEntity = '',
		chargingEntity = '',
		powerEntity = '',
		timeEntity = '',
		plugEntity = '',
		lockEntity = '',
		doorsEntity = '',
		windowsEntity = '',
		climateEntity = '',
		tempEntity = '',
		odometerEntity = '',
		trackerEntity = '',
		location = 'ja',
		photo = '',
		photoMode = '',
		photoSize = '',
		photoX = '',
		photoY = '',
		photoOpacity = '',
		btnFree = 'nein',
		btnCol = 'nein',
		btnX = '',
		btnY = '',
		btnW = '',
		w = 640,
		h = 260
	}: Record<string, string> & { w?: number; h?: number } = $props();

	const live = useLive();
	const uid = Math.random().toString(36).slice(2, 8);
	const g = (id: string) => (id ? live.get(id) : undefined);
	const PAINT: Record<string, [string, string]> = {
		weiss: ['#f4f5f8', '#b9bfcc'],
		schwarz: ['#3a3d48', '#101218'],
		grau: ['#a9aebb', '#5d6372'],
		silber: ['#e3e6ee', '#8e95a6'],
		blau: ['#5d8cff', '#1d3f9e'],
		rot: ['#ff6b6b', '#a3202b'],
		gruen: ['#6fdcae', '#1f7a57'],
		gelb: ['#ffd66b', '#b88a12']
	};
	let col = $derived(PAINT[paint] ?? PAINT.weiss);

	let soc = $derived(num(g(socEntity)));
	let range = $derived(num(g(rangeEntity)));
	let power = $derived.by(() => {
		const s = g(powerEntity);
		const v = num(s);
		if (v == null) return null;
		return String(s?.attributes.unit_of_measurement ?? '') === 'kW' ? v * 1000 : v;
	});
	const ON = /^(on|true|charging|laden|lädt|charge|plugged|connected|open|offen|unlocked|heating|cooling|active|running)$/i;
	let charging = $derived.by(() => {
		const s = g(chargingEntity);
		if (s && ON.test(s.state.replace(/[\s_-]/g, ''))) return true;
		if (s && /charg/i.test(s.state) && !/not|no|dis|complete|finish/i.test(s.state)) return true;
		return (power ?? 0) > 50;
	});
	let plugged = $derived.by(() => {
		const s = g(plugEntity);
		if (!s) return charging;
		return ON.test(s.state) || /connected|plugged|verbunden|eingesteckt/i.test(s.state);
	});
	let timeLeft = $derived.by(() => {
		const s = g(timeEntity);
		if (!s || ['unknown', 'unavailable', ''].includes(s.state)) return '';
		const t = Date.parse(s.state);
		let min: number | null = null;
		if (!Number.isNaN(t) && /T|-/.test(s.state)) min = Math.round((t - Date.now()) / 60000);
		else {
			const v = Number(s.state);
			if (Number.isFinite(v)) min = String(s.attributes.unit_of_measurement ?? 'min').startsWith('h') ? v * 60 : v;
		}
		if (min == null || min <= 0) return '';
		return min >= 60 ? tr('{p0} Std {p1} Min', { p0: Math.floor(min / 60), p1: Math.round(min % 60) }) : tr('{p0} Min', { p0: Math.round(min) });
	});

	// Schloss: lock.* (locked/unlocked) oder binary_sensor (an = offen)
	let lockSt = $derived(g(lockEntity));
	let locked = $derived(lockSt ? (lockEntity.startsWith('lock.') ? lockSt.state === 'locked' : !ON.test(lockSt.state)) : null);
	const isOpen = (id: string) => {
		const s = g(id);
		if (!s) return null;
		return ON.test(s.state) || /open|offen|ajar|auf/i.test(s.state);
	};
	let doorsOpen = $derived(isOpen(doorsEntity));
	let windowsOpen = $derived(isOpen(windowsEntity));
	let climSt = $derived(g(climateEntity));
	let climOn = $derived(climSt ? climSt.state !== 'off' && climSt.state !== 'unavailable' && (climateEntity.startsWith('climate.') || ON.test(climSt.state)) : false);
	let inside = $derived(num(g(tempEntity)));
	let odo = $derived(num(g(odometerEntity)));
	let tracker = $derived(g(trackerEntity));
	let place = $derived(
		!tracker ? '' : tracker.state === 'home' ? tr('Zuhause') : tracker.state === 'not_home' ? tr('Unterwegs') : ['unknown', 'unavailable'].includes(tracker.state) ? tr('Standort unbekannt') : tracker.state
	);
	let label = $derived(name || String(g(socEntity)?.attributes.friendly_name ?? '').replace(/\s*(state of charge|battery level|ladestand|akku|soc|battery).*$/i, '') || (brand === 'ford' ? 'Ford' : tr('Mein Auto')));
	let socColor = $derived(soc == null ? 'rgba(var(--wd-rgb),.4)' : soc < 20 ? '#FF8A8A' : soc < 40 ? '#FFD08A' : '#8FF0C4');

	async function climateToggle() {
		if (!climateEntity) return;
		const d = climateEntity.split('.')[0];
		if (d === 'button' || d === 'input_button') return live.call(d, 'press', { entity_id: climateEntity });
		if (d === 'climate') return live.call('climate', climOn ? 'turn_off' : 'turn_on', { entity_id: climateEntity });
		return live.call('homeassistant', climOn ? 'turn_off' : 'turn_on', { entity_id: climateEntity });
	}
	let compact = $derived(w < 520);
	let behind = $derived(!!photo && photoMode === 'hinter');
	let pScale = $derived((Number(photoSize) || 100) / 100);
</script>

<div class="relative flex h-full w-full gap-4 overflow-hidden p-4 {CARD} {compact || behind ? 'flex-col' : 'items-center'}" style="--wd-c:{socColor}">
	{#if behind}
		<span class="pointer-events-none absolute" style={photoBgStyle(h, photoSize, photoX, photoY, photoOpacity)}>
			<span class="road absolute inset-x-[4%] bottom-[1%] h-[16%] rounded-[50%]" class:charge={charging} aria-hidden="true"></span>
			<img src={photo} alt={label} class="relative h-full w-auto max-w-none object-contain" style="filter:drop-shadow(0 8px 12px rgba(0,0,0,.5))" />
		</span>
	{/if}
	<!-- Auto -->
	<div class="relative flex shrink-0 flex-col justify-center {behind ? 'items-start' : 'items-center'} {compact ? 'w-full' : ''}" style="width:{compact || behind ? 'auto' : Math.min(300, w * 0.46) + 'px'}">
		{#if behind}
			<!-- Foto liegt hinter dem Inhalt -->
		{:else if photo}
			<div class="relative grid w-full place-items-center" style="height:{(compact ? h * 0.45 : h - 60) * pScale}px">
				<span class="road absolute inset-x-[4%] bottom-[2%] h-[16%] rounded-[50%]" class:charge={charging} aria-hidden="true"></span>
				<img src={photo} alt={label} class="relative max-h-full max-w-full object-contain" style="filter:drop-shadow(0 8px 12px rgba(0,0,0,.5))" />
				{#if plugged}<span class="absolute top-1 left-1 grid h-7 w-7 place-items-center rounded-full {charging ? 'pulse' : ''}" style="background:{charging ? '#8FF0C4' : '#9DB8FF'}" title={charging ? tr('Lädt') : tr('Angesteckt')}><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#0b1a14" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M13 2L4 14h7l-1 8 9-12h-7z" /></svg></span>{/if}
				{#if locked === false}<span class="absolute top-1 right-1 grid h-7 w-7 place-items-center rounded-full" style="background:#FFB878" title={tr('Entriegelt')}><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#1a1206" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 11V7a5 5 0 0 1 9.9-1M5 11h14v10H5z" /></svg></span>{/if}
			</div>
		{:else}
		<svg viewBox="0 0 320 150" class="car w-full" style="max-height:{compact ? h * 0.45 : h - 60}px" role="img" aria-label="{label}{charging ? tr(', lädt') : ''}{locked === false ? tr(', entriegelt') : ''}">
			<defs>
				<linearGradient id="body-{uid}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color={col[0]} /><stop offset=".55" stop-color={col[0]} /><stop offset="1" stop-color={col[1]} /></linearGradient>
				<linearGradient id="glass-{uid}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#9fc3ff" stop-opacity=".9" /><stop offset=".5" stop-color="#28345c" /><stop offset="1" stop-color="#151a30" /></linearGradient>
				<radialGradient id="tyre-{uid}" cx=".5" cy=".45" r=".55"><stop offset=".55" stop-color="#6b7080" /><stop offset=".62" stop-color="#2b2e38" /><stop offset="1" stop-color="#0f1016" /></radialGradient>
				<radialGradient id="shadow-{uid}" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#000" stop-opacity=".55" /><stop offset="1" stop-color="#000" stop-opacity="0" /></radialGradient>
			</defs>
			<ellipse cx="160" cy="132" rx="150" ry="12" fill="url(#shadow-{uid})" />
			{#if brand === 'ford'}
				<!-- SUV: hoch, kantig, steile Front -->
				<path d="M20 110c-6 0-9-4-9-9V80c0-7 4-12 11-13l14-2 22-30c4-5 9-8 16-8h112c7 0 12 2 17 7l30 30 32 5c9 1 15 8 15 17v14c0 6-4 10-10 10z" fill="url(#body-{uid})" />
				<path d="M72 36c3-4 6-5 10-5h46v32H50zM136 31h52c5 0 9 2 12 5l26 27h-90z" fill="url(#glass-{uid})" />
				<rect x="60" y="22" width="150" height="5" rx="2.5" fill={col[1]} opacity=".8" />
			{:else}
				<!-- Elektro-Crossover: kurze Haube, flach abfallendes Dach -->
				<path d="M24 110c-8 0-12-4-12-11V86c0-8 6-14 14-16l34-8c18-20 40-30 70-30h62c20 0 34 6 48 18l20 16c22 3 38 8 42 18 2 4 2 10 2 15 0 7-4 11-10 11z" fill="url(#body-{uid})" />
				<path d="M70 62c16-15 34-23 58-23h28v23zM164 39h32c14 0 25 5 35 13l12 10h-79z" fill="url(#glass-{uid})" />
			{/if}
			<!-- Radkästen -->
			{#each [78, 246] as x (x)}
				<path d="M{x - 30} 110a30 30 0 0 1 60 0z" fill="#000" opacity=".28" />
			{/each}
			<!-- Lichtkante oben, Seitenlinie, Türfuge -->
			<path d="M40 74c40-5 90-7 130-7s96 3 126 9" stroke="#fff" stroke-opacity=".5" stroke-width="2" fill="none" />
			<path d="M24 98h272" stroke="#000" stroke-opacity=".18" stroke-width="2" />
			<path d="M160 40v66" stroke="#000" stroke-opacity=".18" stroke-width="1.5" /><rect x="132" y="76" width="14" height="3" rx="1.5" fill="#000" opacity=".25" /><rect x="186" y="76" width="14" height="3" rx="1.5" fill="#000" opacity=".25" />
			<!-- Scheinwerfer / Rücklicht -->
			<path d="M276 80h28" stroke="#fff" stroke-width="4" stroke-linecap="round" style="filter:drop-shadow(0 0 6px #cfe3ff)" />
			<path d="M14 82h22" stroke="#ff4d5a" stroke-width="4" stroke-linecap="round" style="filter:drop-shadow(0 0 5px #ff4d5a)" />
			<!-- Räder -->
			{#each [78, 246] as x (x)}
				<circle cx={x} cy="110" r="22" fill="url(#tyre-{uid})" />
				<circle cx={x} cy="110" r="10" fill="#c9ccd6" />
				<circle cx={x - 2} cy="108" r="3" fill="#fff" opacity=".7" />
			{/each}
			<!-- Marke -->
			<g transform="translate(292 90)">
				<circle r="7" fill="rgba(255,255,255,.85)" stroke={col[1]} stroke-width="1.5" />
				<text y="3.2" text-anchor="middle" font-size={brand === 'ford' ? 4.5 : 6.5} font-weight="700" fill="#1d2a5a">{brand === 'ford' ? 'FORD' : brand === 'vw' ? 'VW' : '•'}</text>
			</g>
			<!-- Ladeklappe + Kabel -->
			{#if plugged}
				<circle cx="40" cy="74" r="4" fill={charging ? '#8FF0C4' : '#9DB8FF'} class={charging ? 'pulse' : ''} />
				<path d="M40 74c-22 0-28 20-32 40s-6 24-10 30" stroke={charging ? '#8FF0C4' : '#9DB8FF'} stroke-width="3.5" fill="none" stroke-linecap="round" class={charging ? 'flow' : ''} />
			{/if}
			{#if locked === false}
				<g transform="translate(118 30)"><circle r="11" fill="#FFB878" /><path d="M-4 -1v-3a4 4 0 0 1 8 0M-5.5 -1h11v8h-11z" stroke="#1a1206" stroke-width="1.8" fill="none" stroke-linecap="round" /></g>
			{/if}
			{#if climOn}
				<g class="breeze" stroke="#7EE8F0" stroke-width="2" fill="none" stroke-linecap="round"><path d="M126 62c6-4 10 4 16 0" /><path d="M150 58c6-4 10 4 16 0" /></g>
			{/if}
		</svg>
		{/if}
		<div class="mt-1 flex max-w-full items-center gap-2">
			<span class="wd-label truncate text-[17px]">{label}</span>
			{#if location === 'ja' && place}
				<span class="wd-sub flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[12px]" style="background:rgba(var(--wd-rgb),.07)" title={since(tracker?.last_changed)}>
					<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.8 12 21 12 21zM12 12a2.5 2.5 0 1 0 0-5a2.5 2.5 0 0 0 0 5" /></svg>
					{place}
				</span>
			{/if}
			{#if odo != null}<span class="wd-sub shrink-0 text-[12px] tabular-nums">{fmtNum(odo, 0)} km</span>{/if}
		</div>
	</div>

	<!-- Werte und Bedienung -->
	<div class="relative flex min-w-0 flex-1 flex-col justify-center gap-2.5" style={behind ? `max-width:62%;${Number(photoX || 100) < 50 ? 'margin-left:auto' : ''}` : ''}>
		<div class="flex items-end justify-between gap-3">
			<div>
				<div class="wd-eyebrow">{charging ? tr('Lädt') : plugged ? tr('Angesteckt') : tr('Akku')}</div>
				<div class="wd-ink font-mono text-[40px] leading-none font-medium tabular-nums" style="color:var(--wd-c)">{soc == null ? '–' : Math.round(soc)}<span class="wd-sub text-[20px]"> %</span></div>
			</div>
			{#if range != null}
				<div class="text-right">
					<div class="wd-eyebrow">{tr('Reichweite')}</div>
					<div class="font-mono text-[26px] leading-none font-medium tabular-nums">{fmtNum(range, 0)}<span class="wd-sub text-[15px]"> km</span></div>
				</div>
			{/if}
		</div>
		<div class="wd-well relative h-3 overflow-hidden rounded-full" role="img" aria-label={tr('Ladestand {p0} Prozent', { p0: soc ?? tr('unbekannt') })}>
			<div class="absolute inset-y-0 left-0 overflow-hidden rounded-full transition-[width] duration-1000" style="width:{soc ?? 0}%;background:linear-gradient(90deg,color-mix(in srgb,var(--wd-c),#000 25%),var(--wd-c));box-shadow:0 0 10px var(--wd-c)">
				{#if charging}<span class="sweep absolute inset-0"></span>{/if}
			</div>
		</div>
		{#if charging || timeLeft}
			<div class="wd-sub flex flex-wrap gap-x-3 text-[14px]">
				{#if power != null && charging}<span><b class="wd-ink font-semibold" style="color:#8FF0C4">{fmtPower(power)}</b></span>{/if}
				{#if timeLeft}<span>{tr('voll in')} {timeLeft}</span>{/if}
			</div>
		{/if}
		{#if btnFree !== 'ja' && btnCol !== 'ja'}<div class="flex flex-wrap gap-2">{@render controls()}</div>{/if}
	</div>
	{#if btnFree !== 'ja' && btnCol === 'ja'}<div class="relative flex shrink-0 flex-col items-stretch justify-center gap-2">{@render controls()}</div>{/if}
	{#if btnFree === 'ja'}<div class="flex {btnCol === 'ja' ? 'flex-col items-stretch' : 'flex-wrap justify-center'} gap-2" style={freeBtnStyle(btnX, btnY, btnW)}>{@render controls()}</div>{/if}
</div>

{#snippet controls()}
			{#if lockEntity}
				<!-- Schlösser sind in ViuCore nur lesbar: Zustand anzeigen, nicht schalten -->
				<span class="wd-btn h-9 gap-1.5 px-3 text-[13px] font-semibold" style="display:flex;align-items:center;cursor:default;{locked === false ? '--wd-c:#FFB878' : ''}" title={tr('Schloss – nur Anzeige')} aria-label={tr('Schloss {p0}', { p0: locked == null ? 'unbekannt' : locked ? 'verriegelt' : 'entriegelt' })}>
					<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d={locked ? 'M7 11V7a5 5 0 0 1 10 0v4M5 11h14v10H5z' : 'M7 11V7a5 5 0 0 1 9.9-1M5 11h14v10H5z'} /></svg>
					{locked == null ? '–' : locked ? tr('Zu') : tr('Offen')}
				</span>
			{/if}
			{#if doorsEntity}
				<span class="chip" class:warn={doorsOpen}><Icon name="tuer" size={15} color="currentColor" />{doorsOpen ? tr('Tür offen') : tr('Türen zu')}</span>
			{/if}
			{#if windowsEntity}
				<span class="chip" class:warn={windowsOpen}><Icon name="fenster" size={15} color="currentColor" />{windowsOpen ? tr('Fenster offen') : tr('Fenster zu')}</span>
			{/if}
			{#if climateEntity}
				<button onclick={climateToggle} class="wd-btn h-9 gap-1.5 px-3 text-[13px] font-semibold" class:is-on={climOn} style="display:flex;--wd-c:#7EE8F0">
					<Icon name="thermo" size={16} color="currentColor" />{climOn ? tr('Klima an') : tr('Klima')}{#if inside != null}<span class="opacity-70">· {fmtNum(inside)}°</span>{/if}
				</button>
			{:else if inside != null}
				<span class="chip"><Icon name="thermo" size={15} color="currentColor" />{fmtNum(inside)}°</span>
			{/if}
{/snippet}

<style>
	.road {
		background: radial-gradient(closest-side, rgba(0, 0, 0, 0.5), transparent);
	}
	.road.charge {
		background: radial-gradient(closest-side, rgba(143, 240, 196, 0.55), transparent);
		animation: breathe 2.4s ease-in-out infinite;
	}
	@keyframes breathe {
		50% {
			opacity: 0.5;
		}
	}
	.car {
		filter: drop-shadow(0 calc(10px * var(--wd-d)) calc(14px * var(--wd-d)) var(--wd-drop));
	}
	.chip {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		height: 36px;
		padding: 0 11px;
		border-radius: 14px;
		font-size: 13px;
		font-weight: 500;
		color: rgba(var(--wd-rgb), 0.75);
		background: var(--wd-well);
	}
	.chip.warn {
		color: #1a1206;
		background: linear-gradient(180deg, #ffd08a, #ffb070);
	}
	.pulse {
		animation: pulse 1.4s ease-in-out infinite;
	}
	@keyframes pulse {
		50% {
			opacity: 0.35;
		}
	}
	.flow {
		stroke-dasharray: 6 8;
		animation: flow 0.8s linear infinite;
		filter: drop-shadow(0 0 4px #8ff0c4);
	}
	@keyframes flow {
		to {
			stroke-dashoffset: -14;
		}
	}
	.sweep {
		background: linear-gradient(90deg, transparent, rgba(255, 255, 255, 0.55), transparent);
		animation: sweep 1.8s ease-in-out infinite;
	}
	@keyframes sweep {
		from {
			transform: translateX(-100%);
		}
		to {
			transform: translateX(100%);
		}
	}
	.breeze {
		animation: pulse 1.6s ease-in-out infinite;
	}
</style>
