<script lang="ts">
	import { t as tr } from '#lib/i18n.svelte.ts';
	// Glutwerk: Kammer zu heiß → roter Rand blinkt über jeder Seite, auch über dem Bildschirmschoner
	import type { GlutAlarm } from '#lib/glutwerk.ts';

	const RUHE = 10 * 60_000;
	let alarm = $state<GlutAlarm | null>(null);
	let ruheBis = 0;
	let uhr: ReturnType<typeof setTimeout> | undefined;
	export function push(a: GlutAlarm) {
		clearTimeout(uhr);
		if (!a.kammern.length) ruheBis = 0; // Entwarnung: der nächste Alarm blinkt sofort wieder
		alarm = a.kammern.length && (a.test || Date.now() >= ruheBis) ? a : null;
		if (alarm) uhr = setTimeout(() => (alarm = null), a.sekunden * 1000);
	}
	function stumm() {
		if (!alarm?.test) ruheBis = Date.now() + RUHE;
		alarm = null;
	}
	$effect(() => () => clearTimeout(uhr));
</script>

{#if alarm}
	<div class="rand pointer-events-none fixed inset-0 z-40" aria-hidden="true"></div>
	<button class="fixed top-7 left-1/2 z-40 max-w-[calc(100vw-56px)] -translate-x-1/2 rounded-2xl bg-[#b3141c] px-5 py-3 text-center text-white shadow-xl" onclick={stumm}>
		<span role="alert">{#each alarm.kammern as k (k.name)}<span class="block text-[18px] leading-snug font-semibold">{alarm.test ? tr('Test') + ': ' : ''}{tr('{name} zu heiß: {ist} °C', { name: k.name, ist: k.ist })}<span class="font-normal">{' · '}{tr('Soll')} {k.soll}</span></span>{/each}</span>
		<span class="block text-[14px]">{tr('Antippen: 10 Minuten Ruhe')}</span>
	</button>
{/if}

<style>
	.rand {
		box-shadow:
			inset 0 0 0 14px #ff2630,
			inset 0 0 70px 10px rgba(255, 38, 48, 0.75);
		animation: blinken 1.1s ease-in-out infinite;
	}
	@keyframes blinken {
		50% {
			opacity: 0.1;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.rand {
			animation: none;
		}
	}
</style>
