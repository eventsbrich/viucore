<script lang="ts" module>
	import { SCHACHBRETT, ACCENTS, ICONS } from '#lib/widgets/util.ts';
	type Opt = { value: string; label: string };
	export type Control = 'switch' | 'color' | 'icon' | 'segment' | 'chips' | 'select';

	/** Passendes Bedienelement für eine Auswahl – ohne dass jedes Widget es angeben muss */
	export function controlFor(options: Opt[]): Control {
		const vals = options.map((o) => o.value);
		if (vals.length === 2 && vals.includes('ja') && vals.includes('nein')) return 'switch';
		if (vals.filter((v) => v !== '').every((v) => v in ACCENTS || v === 'transparent')) return 'color';
		if (vals.filter((v) => v in ICONS).length >= 6) return 'icon';
		const chars = options.reduce((n, o) => n + o.label.length, 0);
		// Knopfreihe nur, wenn jede Beschriftung in ihre Spalte passt (sonst wird sie abgeschnitten)
		if (options.length <= 3 && chars <= 30 && options.every((o) => o.label.length <= (options.length === 2 ? 14 : 9))) return 'segment';
		if (options.length <= 8 && options.every((o) => o.label.length <= 22)) return 'chips';
		return 'select';
	}
</script>

<script lang="ts">
	import { t as tr } from '#lib/i18n.svelte.ts';
	// Bedienelement für eine Auswahl-Einstellung im Editor: Schalter, Farbtupfer, Symbolraster, Segmente, Chips oder Liste
	import Icon from '#lib/Icon.svelte';
	import { istGalerieSymbol } from '#lib/icons/galerie.ts';
	import GalerieFenster from './GalerieFenster.svelte';

	let { label, options, value, onchange }: { label: string; options: Opt[]; value: string; onchange: (v: string) => void } = $props();
	let control = $derived(controlFor(options));
	let galerie = $state(false);
	const short = (l: string) => l.replace(/\s*\(.*\)$/, '').replace(/ – .*$/, '');
</script>

{#if control === 'switch'}
	<button type="button" role="switch" aria-checked={value === 'ja'} onclick={() => onchange(value === 'ja' ? 'nein' : 'ja')} class="flex w-full items-center justify-between gap-3 rounded-xl py-1 text-left">
		<span class="text-sm font-medium">{label}</span>
		<span class="relative h-7 w-12 shrink-0 rounded-full transition-colors duration-200 {value === 'ja' ? 'bg-glow' : 'bg-white/15'}">
			<span class="absolute top-1 h-5 w-5 rounded-full bg-white shadow-md transition-[left] duration-200" style="left:{value === 'ja' ? 24 : 4}px"></span>
		</span>
	</button>
{:else}
	<div class="flex flex-col gap-2">
		<span class="text-sm font-medium">{label}</span>
		{#if control === 'color'}
			<div class="flex flex-wrap gap-2.5" role="radiogroup" aria-label={label}>
				{#each options as o (o.value)}
					<button
						type="button"
						role="radio"
						aria-checked={value === o.value}
						aria-label={tr(o.label ?? '')}
						title={tr(o.label ?? '')}
						onclick={() => onchange(o.value)}
						class="grid h-9 w-9 place-items-center rounded-full transition-transform hover:scale-110"
						style="background:{o.value === 'transparent' ? SCHACHBRETT : o.value ? `radial-gradient(circle at 35% 30%, color-mix(in srgb, ${ACCENTS[o.value]}, #fff 35%), ${ACCENTS[o.value]} 70%)` : 'conic-gradient(#ff8a8a,#ffb878,#8ff0c4,#7ee8f0,#9db8ff,#c9a7ff,#ff8a8a)'};box-shadow:{value === o.value ? `0 0 0 2px #15142a, 0 0 0 4px ${ACCENTS[o.value] ?? '#fff'}` : '0 2px 6px rgba(0,0,0,.4)'}"
					>
						{#if value === o.value}<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#1a1206" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12l5 5L20 7" /></svg>{/if}
					</button>
				{/each}
			</div>
		{:else if control === 'icon'}
			<div class="grid grid-cols-6 gap-1.5" role="radiogroup" aria-label={label}>
				{#each options as o (o.value)}
					<button
						type="button"
						role="radio"
						aria-checked={value === o.value}
						aria-label={tr(o.label ?? '')}
						title={tr(o.label ?? '')}
						onclick={() => onchange(o.value)}
						class="grid aspect-square place-items-center rounded-xl border transition-colors {value === o.value ? 'border-glow bg-glow/15 text-glow' : 'border-white/10 bg-white/[.04] text-ink/80 hover:bg-white/10'}"
					>
						{#if o.value in ICONS}
							<Icon name={o.value} size={20} color="currentColor" />
						{:else}
							<span class="text-[10px] leading-none font-semibold">{o.label === 'Kein Symbol' ? '–' : tr('Auto')}</span>
						{/if}
					</button>
				{/each}
				{#if istGalerieSymbol(value)}
					<span class="grid aspect-square place-items-center rounded-xl border border-glow bg-glow/15 text-glow" title={tr('Aus der Galerie')}><Icon name={value} size={20} color="currentColor" /></span>
				{/if}
			</div>
			<button type="button" class="self-start rounded-lg bg-white/10 px-3 py-1.5 text-sm font-medium hover:bg-white/15" onclick={() => (galerie = true)}>{tr('Mehr Symbole …')}</button>
			{#if galerie}<GalerieFenster art="symbol" {value} onwahl={onchange} onschliessen={() => (galerie = false)} />{/if}
		{:else if control === 'segment'}
			<div class="grid gap-1 rounded-xl bg-black/30 p-1" style="grid-template-columns:repeat({options.length},minmax(0,1fr))" role="radiogroup" aria-label={label}>
				{#each options as o (o.value)}
					<button
						type="button"
						role="radio"
						aria-checked={value === o.value}
						onclick={() => onchange(o.value)}
						class="truncate rounded-lg px-2 py-1.5 text-sm transition-all {value === o.value ? 'bg-white/15 font-medium text-ink shadow-[inset_0_1px_0_rgba(255,255,255,.12),0_2px_6px_rgba(0,0,0,.35)]' : 'text-muted hover:text-ink'}"
					>
						{short(o.label)}
					</button>
				{/each}
			</div>
		{:else if control === 'chips'}
			<div class="flex flex-wrap gap-1.5" role="radiogroup" aria-label={label}>
				{#each options as o (o.value)}
					<button
						type="button"
						role="radio"
						aria-checked={value === o.value}
						onclick={() => onchange(o.value)}
						title={tr(o.label ?? '')}
						class="rounded-full border px-3 py-1.5 text-[13px] transition-colors {value === o.value ? 'border-glow bg-glow/15 font-medium text-glow' : 'border-white/12 bg-white/[.04] text-ink/85 hover:bg-white/10'}"
					>
						{short(o.label)}
					</button>
				{/each}
			</div>
		{:else}
			<select class="w-full rounded-xl border-white/15 bg-[#1a1930] text-sm text-ink" {value} aria-label={label} onchange={(e) => onchange(e.currentTarget.value)}>
				{#each options as o (o.value)}<option value={o.value}>{tr(o.label ?? '')}</option>{/each}
			</select>
		{/if}
	</div>
{/if}
