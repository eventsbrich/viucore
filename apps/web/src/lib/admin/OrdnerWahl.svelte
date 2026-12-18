<script lang="ts">
	// Ordner in OneDrive / Google Drive auswählen (oder neu anlegen) – als Popup
	import { onMount, untrack } from 'svelte';
	import { t as tr } from '#lib/i18n.svelte.ts';
	import { BTN, BTN_PRIMARY, FIELD, HINT } from './ui.ts';
	import { kontenApi, type KontoArt, type Ordner } from './kontenApi.ts';

	let { konto, titel, onwaehlen, onschliessen }: { konto: KontoArt; titel: string; onwaehlen: (o: { id: string; pfad: string }) => void; onschliessen: () => void } = $props();

	const STAMM: Ordner = untrack(() => (konto === 'google' ? { id: 'root', name: 'Meine Ablage' } : { id: '', name: 'OneDrive' }));
	let weg = $state<Ordner[]>([STAMM]);
	let liste = $state<Ordner[]>([]);
	let laden = $state(false);
	let fehler = $state('');
	let neu = $state('');
	const hier = $derived(weg[weg.length - 1]);
	const pfad = $derived(weg.slice(1).map((o) => o.name).join('/'));

	async function oeffnen(o: Ordner, tiefe: number) {
		laden = true;
		fehler = '';
		try {
			const r = await kontenApi<{ ordner: Ordner[] }>({ tun: 'ordner', konto, parent: o.id });
			weg = [...weg.slice(0, tiefe), o];
			liste = r.ordner;
		} catch (e) {
			fehler = (e as Error).message;
		} finally {
			laden = false;
		}
	}
	async function anlegen() {
		if (!neu.trim()) return;
		laden = true;
		fehler = '';
		try {
			const r = await kontenApi<{ ordner: Ordner }>({ tun: 'anlegen', konto, parent: hier.id, name: neu });
			neu = '';
			laden = false;
			await oeffnen(r.ordner, weg.length);
		} catch (e) {
			fehler = (e as Error).message;
			laden = false;
		}
	}
	onMount(() => oeffnen(STAMM, 0));
	function taste(e: KeyboardEvent) {
		if (e.key === 'Escape') onschliessen();
	}
</script>

<svelte:window onkeydown={taste} />
<div class="fixed inset-0 z-50 grid place-items-center bg-black/60 p-4" role="presentation" onclick={(e) => e.target === e.currentTarget && onschliessen()}>
	<div class="grid max-h-[85vh] w-full max-w-lg grid-rows-[auto_auto_1fr_auto_auto] gap-3 rounded-2xl bg-[var(--vc-surface)] p-5 shadow-2xl" role="dialog" aria-modal="true" aria-labelledby="ow-titel">
		<div class="flex items-start justify-between gap-3">
			<h2 id="ow-titel" class="text-lg font-semibold">{titel}</h2>
			<button class="rounded-lg px-2 text-xl leading-none text-muted hover:bg-white/10" aria-label={tr('Schließen')} onclick={onschliessen}>×</button>
		</div>
		<nav class="flex flex-wrap items-center gap-1 text-sm" aria-label={tr('Pfad')}>
			{#each weg as o, i (o.id + i)}
				{#if i}<span class="text-muted">/</span>{/if}
				<button class="rounded px-1 {i === weg.length - 1 ? 'font-semibold' : 'text-glow underline'}" disabled={laden || i === weg.length - 1} onclick={() => oeffnen(o, i)}>{o.name}</button>
			{/each}
		</nav>
		<div class="min-h-40 overflow-y-auto rounded-xl bg-black/20 p-1 text-sm">
			{#if laden}
				<p class="flex items-center gap-2 p-3 text-muted"><span class="h-4 w-4 animate-spin rounded-full border-2 border-white/20 border-t-glow"></span>{tr('Lade …')}</p>
			{:else}
				{#each liste as o (o.id)}
					<button class="flex min-h-11 w-full items-center gap-2 rounded-lg px-3 text-left hover:bg-white/10" onclick={() => oeffnen(o, weg.length)}>📁 {o.name}<span class="ml-auto text-muted">›</span></button>
				{:else}
					{#if !fehler}<p class="p-3 text-muted">{tr('Keine Unterordner.')}</p>{/if}
				{/each}
			{/if}
		</div>
		{#if konto === 'google'}<p class={HINT}>{tr('Google zeigt ViuCore nur Ordner, die ViuCore selbst angelegt hat – lege hier bei Bedarf einen neuen an.')}</p>{/if}
		{#if fehler}<p role="alert" class="rounded-xl bg-red-400/10 px-3 py-2 text-sm text-red-100">{fehler}</p>{/if}
		<div class="grid gap-3">
			<form class="flex gap-2" onsubmit={(e) => (e.preventDefault(), anlegen())}>
				<input class="{FIELD} min-w-0 flex-1" bind:value={neu} placeholder={tr('Neuer Ordner hier')} maxlength="100" />
				<button class={BTN} disabled={laden || !neu.trim()}>{tr('Anlegen')}</button>
			</form>
			<div class="flex flex-wrap justify-end gap-2">
				<button class={BTN} onclick={onschliessen}>{tr('Abbrechen')}</button>
				<button class={BTN_PRIMARY} disabled={laden || !!fehler} onclick={() => onwaehlen({ id: hier.id, pfad })}>{tr('Diesen Ordner wählen')}</button>
			</div>
		</div>
	</div>
</div>
