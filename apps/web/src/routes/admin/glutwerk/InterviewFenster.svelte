<script lang="ts">
	import { t as tr } from '#lib/i18n.svelte.ts';
	// Rahmen für die Glutwerk-Interviews: Fenster, Fortschritt, eine Frage je Schritt, Zurück/Weiter
	import { tick, type Snippet } from 'svelte';
	import { BTN, BTN_PRIMARY } from '#lib/admin/ui.ts';

	let { offen = $bindable(), nr = $bindable(), fragen, weiterOk, ueberspringen = false, vorWeiter, fertig, laeuft = false, warten, ende, children }: {
		offen: boolean;
		nr: number;
		fragen: { titel: string; tipp: string }[];
		weiterOk: boolean;
		ueberspringen?: boolean;
		/** false = noch nicht weitergehen, z. B. weil eine Eingabe fehlt */
		vorWeiter?: () => boolean;
		fertig: () => void;
		laeuft?: boolean;
		warten?: Snippet<[string]>;
		/** Knöpfe auf der letzten Seite */
		ende: Snippet;
		children: Snippet<[string]>;
	} = $props();
	const id = $props.id();
	let dialog: HTMLDialogElement | undefined = $state();

	$effect(() => {
		if (offen && !dialog?.open) dialog?.showModal();
		if (!offen && dialog?.open) dialog.close();
	});
	$effect(() => {
		void nr;
		if (offen) tick().then(() => dialog?.querySelector<HTMLElement>('[data-fokus]')?.focus());
	});
	function absenden(e: SubmitEvent) {
		e.preventDefault();
		if (laeuft) return;
		if (nr === fragen.length - 1) fertig();
		else if (weiterOk && (vorWeiter?.() ?? true)) nr++;
	}
</script>

<dialog bind:this={dialog} onclose={() => (offen = false)} aria-labelledby={id} class="m-auto w-[min(40rem,calc(100vw-2rem))] rounded-3xl border border-[var(--vc-line)] bg-[var(--vc-surface)] p-0 text-ink shadow-2xl backdrop:bg-black/50">
	<form class="grid min-h-[27rem] grid-cols-[minmax(0,1fr)] grid-rows-[auto_1fr_auto] gap-5 p-6 sm:p-8" onsubmit={absenden}>
		<div class="flex items-center gap-4">
			<div class="flex flex-1 gap-1.5" role="progressbar" aria-label={tr('Fortschritt')} aria-valuemin="1" aria-valuemax={fragen.length} aria-valuenow={nr + 1}>
				{#each fragen as f, i (f.titel)}<i class="h-1.5 flex-1 rounded-full {i <= nr ? 'bg-glow' : 'bg-[var(--vc-line)]'}"></i>{/each}
			</div>
			<button type="button" class="{BTN} !px-3.5 text-xl leading-none" aria-label={tr('Schließen')} onclick={() => (offen = false)}>×</button>
		</div>
		{#if laeuft && warten}
			{@render warten(id)}
			<span></span>
		{:else}
			<div class="grid grid-cols-[minmax(0,1fr)] content-start gap-4">
				<div>
					<h2 {id} class="text-2xl font-semibold tracking-tight">{tr(fragen[nr].titel)}</h2>
					{#if fragen[nr].tipp}<p class="mt-1 text-sm text-muted">{tr(fragen[nr].tipp)}</p>{/if}
				</div>
				{@render children(id)}
			</div>
			<div class="flex flex-wrap items-center justify-between gap-3">
				<button type="button" class="{BTN} {nr ? '' : 'invisible'}" onclick={() => nr--}>{tr('Zurück')}</button>
				{#if nr < fragen.length - 1}
					<button class={BTN_PRIMARY} disabled={!weiterOk}>{ueberspringen ? tr('Überspringen') : tr('Weiter')}</button>
				{:else}{@render ende()}{/if}
			</div>
		{/if}
	</form>
</dialog>
