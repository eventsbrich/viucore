<script lang="ts">
	// Alle hochgeladenen Bilder als Raster: suchen, hochladen, antippen. Für das Auswahlfenster und die Galerie-Seite.
	import { onMount } from 'svelte';
	import { t as tr } from '#lib/i18n.svelte.ts';
	import { BTN, FIELD } from '#lib/admin/ui.ts';
	import BildEditor from './BildEditor.svelte';
	import { dateiTitel, holeBilder, istSvg, lade, type Bild } from './bilderApi.ts';

	let { value = '', ontipp, onneu, aktualisieren = 0 }: { value?: string; ontipp: (b: Bild) => void; /** frisch hochgeladenes Bild */ onneu?: (url: string) => void; /** hochzählen = neu laden */ aktualisieren?: number } = $props();

	let bilder = $state<Bild[] | null>(null);
	let suche = $state('');
	let art = $state<'alle' | 'verwendet' | 'frei' | 'album'>('alle');
	let fehler = $state('');
	let laedt = $state(false);
	let input: HTMLInputElement;
	let schlange = $state<File[]>([]);

	const anzeige = (b: Bild) => b.titel || b.orte.find((o) => o.kachel)?.kachel || (b.album ? tr('Fotoalbum') : tr('Ohne Namen'));

	let gefiltert = $derived.by(() => {
		const s = suche.trim().toLowerCase();
		return (bilder ?? []).filter(
			(b) =>
				(art === 'album' ? b.album : art === 'verwendet' ? b.orte.length > 0 : art === 'frei' ? !b.orte.length && !b.album : !b.album || b.orte.length > 0) &&
				(!s || [anzeige(b), ...b.orte.flatMap((o) => [o.wo, o.kachel])].join(' ').toLowerCase().includes(s))
		);
	});
	let hatAlbum = $derived(!!bilder?.some((b) => b.album));

	async function laden() {
		try {
			bilder = await holeBilder();
		} catch (e) {
			fehler = (e as Error).message;
		}
	}
	$effect(() => {
		if (aktualisieren) laden();
	});
	onMount(laden);

	async function dateien(l: FileList | null) {
		if (!l?.length) return;
		const alle = [...l];
		input.value = '';
		fehler = '';
		// Vektorgrafiken gehen unverändert in die Galerie, Fotos zuerst in den Editor
		laedt = true;
		for (const f of alle.filter(istSvg)) {
			try {
				const url = await lade(f, dateiTitel(f), 'image/svg+xml');
				await laden();
				if (alle.length === 1) onneu?.(url);
			} catch (e) {
				fehler = `${f.name}: ${(e as Error).message}`;
			}
		}
		laedt = false;
		schlange = alle.filter((f) => !istSvg(f));
		einzeln = alle.length === 1;
	}
	let einzeln = false;
	const CHIP = 'rounded-full border px-3 py-1.5 text-[13px] font-medium transition-colors';
</script>

<div class="grid gap-4">
	<div class="flex flex-wrap items-center gap-2">
		<input type="search" bind:value={suche} placeholder={tr('Bilder suchen …')} aria-label={tr('Bilder suchen …')} class="{FIELD} min-w-0 flex-1" />
		<button type="button" class={BTN} disabled={laedt} onclick={() => input.click()}>{laedt ? tr('Lädt hoch …') : tr('Neu hochladen')}</button>
		<input bind:this={input} type="file" multiple accept="image/jpeg,image/png,image/webp,image/svg+xml,.svg" class="hidden" onchange={(e) => dateien(e.currentTarget.files)} />
	</div>
	<div class="flex flex-wrap gap-1.5" role="radiogroup" aria-label={tr('Anzeigen')}>
		{#each [{ v: 'alle', n: 'Alle' }, { v: 'verwendet', n: 'In Verwendung' }, { v: 'frei', n: 'Nicht verwendet' }, { v: 'album', n: 'Fotoalbum' }] as const as f (f.v)}
			{#if f.v !== 'album' || hatAlbum}
				<button type="button" role="radio" aria-checked={art === f.v} class="{CHIP} {art === f.v ? 'border-glow bg-glow/15 text-ink' : 'border-[var(--vc-line)] text-muted hover:text-ink'}" onclick={() => (art = f.v)}>{tr(f.n)}</button>
			{/if}
		{/each}
	</div>
	{#if fehler}<p class="text-sm text-red-300" role="alert">{fehler}</p>{/if}
	{#if !bilder}
		{#if !fehler}<p class="py-8 text-center text-sm text-muted">{tr('Lädt …')}</p>{/if}
	{:else if !gefiltert.length}
		<p class="py-8 text-center text-sm text-muted">{bilder.length ? tr('Keine passenden Bilder.') : tr('Noch keine Bilder. Lade das erste hoch.')}</p>
	{:else}
		<ul class="grid grid-cols-[repeat(auto-fill,minmax(8.5rem,1fr))] gap-3">
			{#each gefiltert as b (b.name)}
				<li>
					<button type="button" aria-pressed={value ? value === b.url : undefined} onclick={() => ontipp(b)} class="grid w-full gap-1.5 rounded-2xl border p-2 text-left transition-colors {value === b.url ? 'border-glow bg-glow/10' : 'border-[var(--vc-line)] hover:border-glow/60'}">
						<span class="karo block aspect-[4/3] overflow-hidden rounded-xl"><img src={b.url} alt="" loading="lazy" class="h-full w-full object-contain p-1" /></span>
						<span class="truncate px-1 text-[13px] font-medium">{anzeige(b)}</span>
						<span class="truncate px-1 text-[11px] text-muted">{b.orte.length ? b.orte.map((o) => o.wo).filter((x, i, a) => a.indexOf(x) === i).join(', ') : b.album ? tr('Fotoalbum') : tr('Nicht verwendet')}</span>
					</button>
				</li>
			{/each}
		</ul>
	{/if}
</div>

{#if schlange[0]}
	{#key schlange[0]}
		<BildEditor
			quelle={schlange[0]}
			titel={dateiTitel(schlange[0])}
			onfertig={async (url) => {
				await laden();
				if (einzeln) onneu?.(url);
			}}
			onschliessen={() => (schlange = schlange.slice(1))}
		/>
	{/key}
{/if}

<style>
	.karo {
		background: repeating-conic-gradient(#33405c 0 25%, #29344d 0 50%) 0 0 / 16px 16px;
	}
</style>
