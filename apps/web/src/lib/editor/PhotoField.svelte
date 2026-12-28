<script lang="ts">
	import { t as tr } from '#lib/i18n.svelte.ts';
	// Eigenes Bild für ein Widget: aus der Galerie nehmen oder hochladen, freistellen und zuschneiden
	import GalerieFenster from './GalerieFenster.svelte';
	import BildEditor from './BildEditor.svelte';
	let { label, value, onchange }: { label: string; value: string; onchange: (v: string) => void } = $props();
	let galerie = $state(false);
	let editor = $state(false);
	const KNOPF = 'rounded-lg bg-white/10 px-3 py-1.5 text-sm font-medium hover:bg-white/15';
</script>

<div class="flex flex-col gap-1.5">
	<span class="text-sm font-medium">{label}</span>
	<div class="flex items-center gap-3">
		<div class="checker grid h-24 w-28 shrink-0 place-items-center overflow-hidden rounded-xl border border-white/10">
			{#if value}<img src={value} alt="" class="max-h-full max-w-full object-contain" />{:else}<span class="text-xs text-muted">{tr('kein Foto')}</span>{/if}
		</div>
		<div class="flex flex-col items-start gap-2">
			<button type="button" class={KNOPF} onclick={() => (galerie = true)}>{value ? tr('Anderes Bild') : tr('Bild wählen')}</button>
			{#if value}
				<button type="button" class={KNOPF} onclick={() => (editor = true)}>{tr('Bearbeiten')}</button>
				<button type="button" class="text-left text-xs text-muted hover:text-ink" onclick={() => onchange('')}>{tr('Foto entfernen (Zeichnung zeigen)')}</button>
			{/if}
		</div>
	</div>
</div>
{#if galerie}<GalerieFenster art="bild" {value} onwahl={onchange} onschliessen={() => (galerie = false)} />{/if}
{#if editor}<BildEditor quelle={value} onfertig={onchange} onschliessen={() => (editor = false)} />{/if}

<style>
	.checker {
		background: repeating-conic-gradient(#2a2944 0 25%, #20203a 0 50%) 0 0 / 14px 14px;
	}
</style>
