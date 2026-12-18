<script lang="ts">
	import { t as tr } from '#lib/i18n.svelte.ts';
	// Webseite einbetten (z. B. Abfahrtsmonitor, Regenradar, Grafana) – mit Zoom und Neuladen
	import { onMount } from 'svelte';

	let { url = '', zoom = '100', refresh = '0', interactive = 'ja' }: { url?: string; zoom?: string; refresh?: string; interactive?: string } = $props();
	let z = $derived((Number(zoom) || 100) / 100);
	let ok = $derived(/^https?:\/\//i.test(url.trim()));
	let n = $state(0);
	onMount(() => {
		const sec = Number(refresh);
		if (!sec) return;
		const t = setInterval(() => n++, sec * 1000);
		return () => clearInterval(t);
	});
</script>

<div class="wd-card relative h-full w-full overflow-hidden">
	{#if ok}
		{#key n}
			<iframe
				src={url.trim()}
				title={tr('Eingebettete Webseite')}
				loading="lazy"
				referrerpolicy="no-referrer"
				sandbox="allow-scripts allow-same-origin allow-forms"
				class="absolute top-0 left-0 border-0 bg-white {interactive === 'ja' ? '' : 'pointer-events-none'}"
				style="width:{100 / z}%;height:{100 / z}%;transform:scale({z});transform-origin:0 0"
			></iframe>
		{/key}
	{:else}
		<div class="wd-sub grid h-full place-items-center p-4 text-center text-sm">{tr('Adresse eintragen (https://…).')}<br />{tr('Manche Seiten verbieten das Einbetten.')}</div>
	{/if}
</div>
