<script lang="ts">
	// Plastische Wettersymbole (3D-Look mit Verläufen und Glanzlicht) für Wetter und Vorhersage.
	// Bedingungen wie in Home Assistant: sunny, clear-night, partlycloudy, cloudy, rainy, pouring, snowy, …
	import { WX_TEXT } from './weather';

	let { condition = 'cloudy', size = 48, night = false }: { condition?: string; size?: number; night?: boolean } = $props();
	const id = 'wx' + Math.random().toString(36).slice(2, 8);
	let c = $derived(condition === 'sunny' && night ? 'clear-night' : condition);
	let partly = $derived(c === 'partlycloudy');
	let sun = $derived(c === 'sunny' || (partly && !night));
	let moon = $derived(c === 'clear-night' || (partly && night));
	let cloud = $derived(!['sunny', 'clear-night'].includes(c));
	let dark = $derived(['lightning', 'lightning-rainy', 'pouring', 'hail', 'exceptional'].includes(c));
	let drops = $derived(c === 'rainy' ? 3 : c === 'pouring' || c === 'lightning-rainy' ? 5 : c === 'snowy-rainy' ? 2 : 0);
	let flakes = $derived(c === 'snowy' ? 3 : c === 'snowy-rainy' ? 2 : 0);
	let hail = $derived(c === 'hail');
	let bolt = $derived(c === 'lightning' || c === 'lightning-rainy' || c === 'exceptional');
	let fog = $derived(c === 'fog');
	let wind = $derived(c === 'windy' || c === 'windy-variant');
	// Wolke kleiner/versetzt, wenn Sonne oder Mond dahinter sind
	let cloudT = $derived(partly ? 'translate(6 6) scale(.86)' : 'translate(0 2)');
	const CLOUD = 'M17 46a9 9 0 0 1-1.2-17.9A13 13 0 0 1 40.6 22a10.5 10.5 0 0 1 8.4 24z';
</script>

<svg role="img" aria-label={WX_TEXT[condition] ?? condition} width={size} height={size} viewBox="0 0 64 64" class="shrink-0 overflow-visible">
	<defs>
		<radialGradient id="{id}s" cx=".38" cy=".32" r=".75"><stop offset="0" stop-color="#FFF6C2" /><stop offset=".45" stop-color="#FFC54D" /><stop offset="1" stop-color="#F0801F" /></radialGradient>
		<radialGradient id="{id}h" cx=".5" cy=".5" r=".5"><stop offset=".55" stop-color="#FFC54D" stop-opacity=".45" /><stop offset="1" stop-color="#FFC54D" stop-opacity="0" /></radialGradient>
		<radialGradient id="{id}m" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#FFFBEA" /><stop offset=".6" stop-color="#EADFB4" /><stop offset="1" stop-color="#B5A776" /></radialGradient>
		<linearGradient id="{id}c" x1="0" y1="0" x2="0" y2="1">
			{#if dark}<stop offset="0" stop-color="#C3CADB" /><stop offset="1" stop-color="#6D7894" />{:else}<stop offset="0" stop-color="#FFFFFF" /><stop offset="1" stop-color="#C9D3EA" />{/if}
		</linearGradient>
		<linearGradient id="{id}d" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#B9E0FF" /><stop offset="1" stop-color="#3D7BE0" /></linearGradient>
		<linearGradient id="{id}b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFF08A" /><stop offset="1" stop-color="#FF9F1C" /></linearGradient>
		<filter id="{id}f" x="-30%" y="-30%" width="160%" height="170%"><feDropShadow dx="0" dy="3" stdDeviation="2.4" flood-color="#000" flood-opacity=".35" /></filter>
	</defs>

	{#if sun}
		<g transform={partly ? 'translate(-8 -8)' : 'translate(32 32) scale(1.3) translate(-32 -32)'}>
			<circle cx="32" cy="32" r="24" fill="url(#{id}h)" class="pulse" />
			<circle cx="32" cy="32" r="14" fill="url(#{id}s)" filter="url(#{id}f)" />
			<ellipse cx="27" cy="26" rx="5" ry="3.2" fill="#fff" opacity=".55" />
		</g>
	{/if}
	{#if moon}
		<g transform={partly ? 'translate(-8 -9)' : 'translate(32 32) scale(1.15) translate(-32 -32)'} filter="url(#{id}f)">
			<path d="M38 14a17 17 0 1 0 14 26A14 14 0 0 1 38 14z" fill="url(#{id}m)" />
			<circle cx="31" cy="33" r="2.2" fill="#B5A776" opacity=".45" />
			<circle cx="37" cy="42" r="1.5" fill="#B5A776" opacity=".4" />
		</g>
	{/if}

	{#if cloud}
		{#if drops || flakes || hail}
			<g>
				{#each Array(drops) as _, i (i)}
					<path d="M0 0c2 3.5 3.2 5.4 3.2 7a3.2 3.2 0 0 1-6.4 0c0-1.6 1.2-3.5 3.2-7z" fill="url(#{id}d)" transform="translate({20 + i * (drops > 3 ? 6 : 10) - (drops > 3 ? 2 : 0)} {48 + (i % 2) * 4})" class="fall" style="animation-delay:{i * 0.22}s" />
				{/each}
				{#each Array(flakes) as _, i (i)}
					<g transform="translate({26 + i * 10 + (drops ? 8 : 0)} {52 + (i % 2) * 4})" class="fall slow" style="animation-delay:{i * 0.4}s">
						<circle r="3" fill="#fff" />
						<circle r="1.4" cx="-.8" cy="-.8" fill="#fff" opacity=".9" />
						<circle r="3" fill="none" stroke="#B9D4F5" stroke-width=".8" />
					</g>
				{/each}
				{#if hail}
					{#each [22, 32, 42] as x, i (x)}
						<circle cx={x} cy={52 + (i % 2) * 4} r="3" fill="#F3F7FF" stroke="#9FB4D8" stroke-width="1" class="fall" style="animation-delay:{i * 0.2}s" />
					{/each}
				{/if}
			</g>
		{/if}
		<g transform={cloudT} filter="url(#{id}f)">
			<path d={CLOUD} fill="url(#{id}c)" />
			<path d="M20 30a9 9 0 0 1 5-5" stroke="#fff" stroke-width="2.4" stroke-linecap="round" fill="none" opacity={dark ? 0.35 : 0.8} />
		</g>
		{#if bolt}
			<path d="M34 40l-7 11h6l-3 9 10-13h-6l3-7z" fill="url(#{id}b)" stroke="#E07B00" stroke-width=".8" stroke-linejoin="round" class="flash" filter="url(#{id}f)" />
		{/if}
		{#if fog}
			{#each [50, 56] as y, i (y)}
				<rect x={14 + i * 6} y={y} width={36 - i * 8} height="3.6" rx="1.8" fill="#DDE4F2" opacity=".85" />
			{/each}
		{/if}
		{#if wind}
			<path d="M10 54h26a4 4 0 1 0-4-4M14 60h18" stroke="#DDE4F2" stroke-width="2.6" stroke-linecap="round" fill="none" />
		{/if}
	{/if}
</svg>

<style>
	.pulse {
		animation: pulse 4s ease-in-out infinite;
		transform-origin: 32px 32px;
	}
	@keyframes pulse {
		50% {
			transform: scale(1.1);
			opacity: 0.7;
		}
	}
	.fall {
		animation: fall 1.4s ease-in infinite;
	}
	.fall.slow {
		animation-duration: 2.6s;
	}
	@keyframes fall {
		0% {
			opacity: 0;
			translate: 0 -4px;
		}
		30% {
			opacity: 1;
		}
		100% {
			opacity: 0;
			translate: 0 6px;
		}
	}
	.flash {
		animation: flash 2.8s infinite;
	}
	@keyframes flash {
		0%,
		60%,
		100% {
			opacity: 1;
		}
		64%,
		70% {
			opacity: 0.25;
		}
	}
</style>
