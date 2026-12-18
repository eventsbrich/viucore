<script lang="ts">
	import { t as tr } from '#lib/i18n.svelte.ts';
	// Halbkreis-Anzeige für einen Zahlenwert (z. B. Autarkie, Luftfeuchte, CO₂)
	import { useLive } from '#lib/live.svelte.ts';
	import { num, fmtNum, nameOf, CARD, ACCENTS } from './util';

	let { entity = '', name = '', min = '0', max = '100', color = 'gruen' }: { entity?: string; name?: string; min?: string; max?: string; color?: string } = $props();
	const live = useLive();
	let st = $derived(live.get(entity));
	let v = $derived(num(st));
	let lo = $derived(Number(min) || 0);
	let hi = $derived(Number(max) || 100);
	let frac = $derived(v == null || hi === lo ? 0 : Math.max(0, Math.min(1, (v - lo) / (hi - lo))));
	let unit = $derived(String(st?.attributes.unit_of_measurement ?? ''));
	let label = $derived(name || nameOf(st, tr('Anzeige')));
	let c = $derived(ACCENTS[color] ?? ACCENTS.gruen);
	const LEN = Math.PI * 86;
	const uid = Math.random().toString(36).slice(2, 8);
</script>

<div class="flex h-full w-full flex-col items-center justify-center gap-1 px-4 py-3 {CARD}">
	<svg role="img" aria-label="{label}: {fmtNum(v)} {unit}" viewBox="0 0 200 122" class="w-full max-w-[260px] overflow-visible">
		<defs>
			<linearGradient id="g{uid}" x1="0" x2="1"><stop offset="0" stop-color={c} stop-opacity=".55" /><stop offset="1" stop-color={c} /></linearGradient>
		</defs>
		<!-- eingelassene Spur -->
		<path d="M14 106 A86 86 0 0 1 186 106" fill="none" stroke="rgba(0,0,0,calc(.28 * var(--wd-d)))" stroke-width="20" stroke-linecap="round" transform="translate(0 1.5)" />
		<path d="M14 106 A86 86 0 0 1 186 106" fill="none" stroke="rgba(var(--wd-rgb), .09)" stroke-width="18" stroke-linecap="round" />
		{#each Array(11) as _, i (i)}
			<line x1="100" y1="6" x2="100" y2={i % 5 ? 10 : 13} stroke="rgba(var(--wd-rgb), .35)" stroke-width={i % 5 ? 1 : 2} transform="rotate({-90 + i * 18} 100 106)" />
		{/each}
		<path d="M14 106 A86 86 0 0 1 186 106" fill="none" stroke="url(#g{uid})" stroke-width="18" stroke-linecap="round" stroke-dasharray={LEN} stroke-dashoffset={LEN * (1 - frac)} style="transition:stroke-dashoffset 1.2s cubic-bezier(.2,.8,.2,1);filter:drop-shadow(0 0 8px {c}66)" />
		<!-- Knauf am Ende -->
		<g style="transform:rotate({-90 + frac * 180}deg);transform-origin:100px 106px;transition:transform 1.2s cubic-bezier(.2,.8,.2,1)">
			<circle cx="100" cy="20" r="11" fill="url(#k{uid})" stroke={c} stroke-width="2" style="filter:drop-shadow(0 3px 4px rgba(0,0,0,.45))" />
		</g>
		<radialGradient id="k{uid}" cx=".4" cy=".3" r=".8"><stop offset="0" stop-color="#fff" /><stop offset=".6" stop-color="#e6e8f0" /><stop offset="1" stop-color="#c3c6d3" /></radialGradient>
		<text x="100" y="92" text-anchor="middle" fill="var(--wd-fg)" font-size="38" font-weight="500" style="font-family:var(--font-mono)">{fmtNum(v)}</text>
		<text x="100" y="112" text-anchor="middle" fill="rgba(var(--wd-rgb), .65)" font-size="13">{unit}</text>
		<text x="14" y="122" text-anchor="middle" fill="rgba(var(--wd-rgb), .45)" font-size="10">{lo}</text>
		<text x="186" y="122" text-anchor="middle" fill="rgba(var(--wd-rgb), .45)" font-size="10">{hi}</text>
	</svg>
	<div class="wd-label truncate text-[15px]">{label}</div>
</div>
