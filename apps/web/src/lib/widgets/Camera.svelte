<script lang="ts">
	import { t as tr } from '#lib/i18n.svelte.ts';
	// Kamerabild, regelmäßig aktualisiert (über den ViuCore-Server, ohne HA-Zugang im Browser)
	import { onMount } from 'svelte';
	import { useLive } from '#lib/live.svelte.ts';
	import { nameOf } from './util';

	let { entity = '', name = '', refresh = '10' }: { entity?: string; name?: string; refresh?: string } = $props();
	const live = useLive();
	let label = $derived(name || nameOf(live.get(entity), tr('Kamera')));
	let stamp = $state(Date.now());
	let src = $derived(entity ? `/api/camera/${entity}?t=${stamp}` : '');
	let failed = $state(false);
	let shown = $state('');

	onMount(() => {
		const t = setInterval(() => (stamp = Date.now()), (Number(refresh) || 10) * 1000);
		return () => clearInterval(t);
	});
	// Neues Bild erst tauschen, wenn es geladen ist (kein Flackern)
	$effect(() => {
		if (!src) return;
		const img = new Image();
		img.onload = () => {
			shown = src;
			failed = false;
		};
		img.onerror = () => (failed = true);
		img.src = src;
	});
</script>

<div class="wd-card relative h-full w-full overflow-hidden !bg-black/40">
	{#if shown}
		<img src={shown} alt={tr('Kamerabild {label}', { label: label })} class="h-full w-full object-cover" />
	{:else}
		<div class="grid h-full place-items-center text-sm text-white/70">{failed ? tr('Kein Bild') : entity ? tr('Lade Bild …') : tr('Kamera wählen')}</div>
	{/if}
	<div class="absolute bottom-0 left-0 right-0 flex items-center justify-between bg-gradient-to-t from-black/70 to-transparent px-4 pt-6 pb-3">
		<span class="flex items-center gap-2 text-[15px] font-semibold text-white"><span class="live h-2 w-2 rounded-full bg-[#ff5a5a]" class:stale={failed}></span>{label}</span>
		{#if failed && shown}<span class="text-xs text-amber-200">{tr('Aktualisierung fehlgeschlagen')}</span>{/if}
	</div>
</div>

<style>
	.live {
		box-shadow: 0 0 8px #ff5a5a;
		animation: rec 1.6s ease-in-out infinite;
	}
	.live.stale {
		background: #9aa0b5;
		box-shadow: none;
		animation: none;
	}
	@keyframes rec {
		50% {
			opacity: 0.35;
		}
	}
</style>
