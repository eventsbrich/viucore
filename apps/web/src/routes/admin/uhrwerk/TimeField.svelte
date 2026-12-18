<script lang="ts">
	import { t as tr } from '#lib/i18n.svelte.ts';
	// Zeitpunkt für das Uhrwerk: feste Uhrzeit oder Sonnenaufgang/-untergang ± Minuten
	import { FIELD, SELECT } from '#lib/admin/ui.ts';
	import { SUN } from '#lib/uhrwerk.ts';

	let { label, value = $bindable(''), optional = false }: { label: string; value?: string; optional?: boolean } = $props();

	let kind = $derived(!value ? 'leer' : SUN.exec(value)?.[1] ?? 'zeit');
	let offset = $derived(Number(SUN.exec(value ?? '')?.[2] ?? 0));
	const OFFS = [-60, -45, -30, -15, 0, 15, 30, 45, 60, 90, 120];
	const sign = (n: number) => (n >= 0 ? '+' + n : String(n));

	function setKind(k: string) {
		value = k === 'leer' ? '' : k === 'zeit' ? '19:00' : `@${k}${sign(offset)}`;
	}
</script>

<div class="grid gap-1 text-sm">
	<span>{label}</span>
	<div class="flex flex-wrap gap-2">
		<select class={SELECT} value={kind} onchange={(e) => setKind(e.currentTarget.value)} aria-label={tr('{label}: Art', { label: label })}>
			{#if optional}<option value="leer">{tr('kein Ende')}</option>{/if}
			<option value="zeit">{tr('Uhrzeit')}</option>
			<option value="auf">{tr('Sonnenaufgang')}</option>
			<option value="unter">{tr('Sonnenuntergang')}</option>
		</select>
		{#if kind === 'zeit'}
			<input type="time" class="{FIELD} flex-1" bind:value aria-label={tr('{label}: Uhrzeit', { label: label })} />
		{:else if kind === 'auf' || kind === 'unter'}
			<select class="{SELECT} flex-1" value={offset} onchange={(e) => (value = `@${kind}${sign(Number(e.currentTarget.value))}`)} aria-label={tr('{label}: Versatz', { label: label })}>
				{#each OFFS as o (o)}<option value={o}>{o === 0 ? tr('genau dann') : `${Math.abs(o)} min ${o < 0 ? 'vorher' : 'danach'}`}</option>{/each}
			</select>
		{/if}
	</div>
</div>
