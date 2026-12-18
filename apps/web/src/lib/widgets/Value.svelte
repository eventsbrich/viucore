<script lang="ts">
	import { t as tr, gebiet } from '#lib/i18n.svelte.ts';
	// Einzelwert eines Sensors (z. B. Temperatur, Leistung), groß und lesbar
	import { useLive } from '#lib/live.svelte.ts';
	import Icon from '#lib/Icon.svelte';

	let { entity, name = '', decimals = '1' }: { entity: string; name?: string; decimals?: string } = $props();
	const live = useLive();
	let st = $derived(live.get(entity));
	let unit = $derived(String(st?.attributes.unit_of_measurement ?? ''));
	let label = $derived(name || String(st?.attributes.friendly_name ?? entity ?? tr('Wert')));
	// passendes Symbol aus Einheit / Geräteklasse
	let sym = $derived.by(() => {
		const dc = String(st?.attributes.device_class ?? '');
		if (unit.includes('°') || dc === 'temperature') return 'thermo';
		if (/W|Wh|V|A$/.test(unit) || ['power', 'energy', 'voltage', 'current'].includes(dc)) return 'blitz';
		if (unit === 'lx' || dc === 'illuminance') return 'sonne';
		if (dc === 'humidity' || dc === 'moisture') return 'wetter';
		return '';
	});
	let value = $derived.by(() => {
		if (!st) return '–';
		if (st.state === 'on') return tr('An');
		if (st.state === 'off') return tr('Aus');
		if (st.state === 'unavailable' || st.state === 'unknown') return '–';
		const n = Number(st.state);
		if (Number.isNaN(n)) return st.state;
		return n.toLocaleString(gebiet(), { maximumFractionDigits: Number(decimals), minimumFractionDigits: 0 });
	});
</script>

<div class="wd-card flex h-full w-full items-center gap-3.5 px-5 py-3">
	{#if sym}<span class="wd-chip h-12 w-12 shrink-0"><Icon name={sym} size={24} color="var(--color-glow)" /></span>{/if}
	<div class="min-w-0">
		<div class="wd-sub truncate text-[14px]">{label}</div>
		<div class="mt-0.5 font-mono text-[38px] leading-none font-medium tabular-nums">
			{value}{#if unit && value !== '–'}<span class="wd-sub ml-1 text-[17px]">{unit}</span>{/if}
		</div>
	</div>
</div>
