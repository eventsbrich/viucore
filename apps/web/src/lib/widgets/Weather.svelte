<script lang="ts">
	import { t as tr } from '#lib/i18n.svelte.ts';
	// Wetter jetzt + morgen (Vorhersage über /api/forecast)
	import WxIcon from './WxIcon.svelte';
	import { onMount } from 'svelte';
	import { useLive } from '#lib/live.svelte.ts';
	import { WX_TEXT, wxIcon } from './weather';

	let { entity }: { entity: string } = $props();
	const live = useLive();
	let st = $derived(live.get(entity));
	let cond = $derived(st?.state ?? 'unknown');
	let temp = $derived(st?.attributes.temperature as number | undefined);
	let icon = $derived(wxIcon(cond));

	type F = { datetime: string; condition: string; temperature: number; templow?: number };
	let tomorrow = $state<F | null>(null);

	async function loadForecast() {
		try {
			const r = await fetch('/api/forecast?entity=' + encodeURIComponent(entity));
			if (!r.ok) return;
			const list = (await r.json()) as F[];
			const d = new Date();
			d.setDate(d.getDate() + 1);
			const key = d.toLocaleDateString('sv-SE'); // YYYY-MM-DD
			tomorrow = list.find((f) => f.datetime.startsWith(key)) ?? list[1] ?? null;
		} catch {}
	}
	onMount(() => {
		loadForecast();
		const t = setInterval(loadForecast, 30 * 60_000);
		return () => clearInterval(t);
	});
	const n = (x: number | undefined) => (x == null || isNaN(x) ? '–' : String(Math.round(x)).replace('-', '−'));
	let ticon = $derived(wxIcon(tomorrow?.condition ?? ''));
</script>

<div class="flex h-full w-full items-start justify-end gap-7 text-right" style="text-shadow: 0 2px 18px var(--wd-shadow)">
	<div>
		<div class="wd-eyebrow">{tr('Jetzt')}</div>
		<div class="mt-1.5 flex items-center justify-end gap-3">
			<WxIcon condition={cond} size={54} />
			<span class="text-[56px] leading-none font-light tracking-[-2px]">{n(temp)}°</span>
		</div>
		<div class="wd-sub mt-1.5">{WX_TEXT[cond] ?? cond}</div>
	</div>
	{#if tomorrow}
		<div class="w-px self-stretch" style="background:linear-gradient(180deg,transparent,rgba(var(--wd-rgb),.3),transparent)"></div>
		<div>
			<div class="wd-eyebrow">{tr('Morgen')}</div>
			<div class="mt-1.5 flex items-center justify-end gap-3">
				<WxIcon condition={tomorrow.condition} size={54} />
				<span class="text-[56px] leading-none font-light tracking-[-2px]">{n(tomorrow.temperature)}°</span>
				<span class="wd-sub text-[22px]">/ {n(tomorrow.templow)}°</span>
			</div>
			<div class="wd-sub mt-1.5">{WX_TEXT[tomorrow.condition] ?? tomorrow.condition}</div>
		</div>
	{/if}
</div>
