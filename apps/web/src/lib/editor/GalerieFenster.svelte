<script lang="ts">
	// Auswahlfenster: eigenes Bild oder Symbol aus der Galerie nehmen
	import { onMount } from 'svelte';
	import { t as tr, sprache } from '#lib/i18n.svelte.ts';
	import { BTN, FIELD } from '#lib/admin/ui.ts';
	import Icon from '#lib/Icon.svelte';
	import { SYMBOLE } from '#lib/icons/symbole.generated.ts';
	import BilderListe from './BilderListe.svelte';

	let { art, value = '', onwahl, onschliessen }: { /** bild = nur Bilder, symbol = Symbole und eigene Bilder */ art: 'bild' | 'symbol'; value?: string; onwahl: (v: string) => void; onschliessen: () => void } = $props();
	const id = $props.id();
	let dialog: HTMLDialogElement;
	// svelte-ignore state_referenced_locally
	let reiter = $state<'symbole' | 'bilder'>(art === 'bild' || value.startsWith('/') ? 'bilder' : 'symbole');
	let suche = $state('');
	onMount(() => dialog.showModal());

	const nenne = (s: (typeof SYMBOLE)[number]) => (sprache() === 'en' ? s[0].replace(/-/g, ' ') : s[1]);
	let gruppen = $derived.by(() => {
		const q = suche.trim().toLowerCase();
		const m = new Map<string, (typeof SYMBOLE)[number][]>();
		for (const s of SYMBOLE) if (!q || `${s[0]} ${s[1]} ${s[2]} ${tr(s[2])}`.toLowerCase().includes(q)) m.set(s[2], [...(m.get(s[2]) ?? []), s]);
		return [...m];
	});
	function nimm(v: string) {
		onwahl(v);
		dialog.close();
	}
</script>

<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<dialog bind:this={dialog} onkeydown={(e) => e.stopPropagation()} onclose={(e) => e.target === dialog && onschliessen()} aria-labelledby={id} class="m-auto h-[min(46rem,calc(100dvh-1rem))] w-[min(52rem,calc(100vw-1rem))] overflow-hidden rounded-3xl border border-[var(--vc-line)] bg-[var(--vc-surface)] p-0 text-ink shadow-2xl backdrop:bg-black/60">
	<div class="grid h-full grid-cols-[minmax(0,1fr)] grid-rows-[auto_minmax(0,1fr)]">
		<div class="grid gap-3 border-b border-[var(--vc-line)] p-4 sm:px-6">
			<div class="flex items-center justify-between gap-3">
				<h2 {id} class="text-xl font-semibold tracking-tight">{art === 'bild' ? tr('Bild wählen') : tr('Symbol wählen')}</h2>
				<button type="button" class="{BTN} !px-3.5 text-xl leading-none" aria-label={tr('Schließen')} onclick={() => dialog.close()}>×</button>
			</div>
			{#if art === 'symbol'}
				<div class="grid grid-cols-2 gap-1 rounded-xl bg-black/15 p-1" role="tablist">
					{#each [{ v: 'symbole', n: 'Symbole' }, { v: 'bilder', n: 'Eigene Bilder' }] as const as r (r.v)}
						<button type="button" role="tab" aria-selected={reiter === r.v} class="rounded-lg px-3 py-2 text-sm font-medium {reiter === r.v ? 'bg-glow/20 text-ink' : 'text-muted hover:text-ink'}" onclick={() => (reiter = r.v)}>{tr(r.n)}</button>
					{/each}
				</div>
			{/if}
		</div>
		<div class="overflow-y-auto p-4 sm:px-6">
			{#if reiter === 'bilder'}
				<BilderListe {value} ontipp={(b) => nimm(b.url)} onneu={nimm} />
			{:else}
				<input type="search" bind:value={suche} placeholder={tr('Symbol suchen, z. B. Lampe …')} aria-label={tr('Symbol suchen, z. B. Lampe …')} class="{FIELD} w-full" />
				{#each gruppen as [g, liste] (g)}
					<h3 class="mt-5 mb-2 text-sm font-semibold text-muted">{tr(g)}</h3>
					<div class="grid grid-cols-[repeat(auto-fill,minmax(5.25rem,1fr))] gap-2">
						{#each liste as s (s[0])}
							{@const v = `sym:${s[0]}`}
							<button type="button" aria-pressed={value === v} onclick={() => nimm(v)} class="grid justify-items-center gap-1.5 rounded-xl border px-1 py-3 {value === v ? 'border-glow bg-glow/15' : 'border-[var(--vc-line)] hover:border-glow/60'}">
								<Icon name={v} size={28} />
								<span class="w-full truncate text-center text-[11px] text-muted" title={nenne(s)}>{nenne(s)}</span>
							</button>
						{/each}
					</div>
				{:else}
					<p class="py-8 text-center text-sm text-muted">{tr('Nichts gefunden.')}</p>
				{/each}
			{/if}
		</div>
	</div>
</dialog>
