<script lang="ts">
	// Anmeldung per Gerätecode (Microsoft, Google) als Popup – vorher stand der Code unten auf der Seite und ging leicht unter.
	import { t as tr } from '#lib/i18n.svelte.ts';
	import { BTN, BTN_PRIMARY } from './ui.ts';

	let {
		anbieter,
		url,
		code,
		info = '',
		fehler = false,
		ok = false,
		okText = '',
		onschliessen,
		onneu
	}: { anbieter: string; url: string; code: string; info?: string; fehler?: boolean; ok?: boolean; okText?: string; onschliessen: () => void; onneu?: () => void } = $props();

	let kopiert = $state(false);
	const kannKopieren = typeof navigator !== 'undefined' && !!navigator.clipboard && typeof window !== 'undefined' && window.isSecureContext;
	async function kopieren() {
		try {
			await navigator.clipboard.writeText(code);
			kopiert = true;
			setTimeout(() => (kopiert = false), 2000);
		} catch {
			kopiert = false;
		}
	}
	function taste(e: KeyboardEvent) {
		if (e.key === 'Escape') onschliessen();
	}
</script>

<svelte:window onkeydown={taste} />

<div class="fixed inset-0 z-50 grid place-items-center bg-black/60 p-4" role="presentation" onclick={(e) => e.target === e.currentTarget && onschliessen()}>
	<div class="grid w-full max-w-md gap-4 rounded-3xl border border-[var(--vc-line)] bg-[var(--vc-surface)] p-6 shadow-2xl" role="dialog" aria-modal="true" aria-labelledby="ga-titel">
		<div class="flex items-start justify-between gap-3">
			<h2 id="ga-titel" class="text-lg font-semibold">{tr('Bei {p0} anmelden', { p0: anbieter })}</h2>
			<button class="-m-2 grid h-10 w-10 place-items-center rounded-full text-muted hover:text-ink" aria-label={tr('Schließen')} onclick={onschliessen}>✕</button>
		</div>

		{#if ok}
			<div class="grid place-items-center gap-3 py-4 text-center" role="status">
				<span class="grid h-16 w-16 place-items-center rounded-full bg-mint/15 text-3xl text-mint" aria-hidden="true">✓</span>
				<p class="text-lg font-semibold">{okText || tr('Verbunden')}</p>
				<p class="text-sm text-muted">{tr('Das Fenster kann geschlossen werden.')}</p>
			</div>
			<div class="flex justify-end"><button class={BTN_PRIMARY} onclick={onschliessen}>{tr('Fertig')}</button></div>
		{:else}
		<ol class="grid list-decimal gap-1 pl-5 text-sm">
			<li>{tr('Anmeldeseite öffnen (am PC oder Handy)')}</li>
			<li>{tr('Diesen Code eingeben und mit deinem Konto bestätigen')}</li>
		</ol>

		<div class="grid place-items-center gap-2 rounded-2xl bg-glow/10 px-4 py-5">
			<span class="select-all font-mono text-4xl font-semibold tracking-[8px]">{code}</span>
			{#if kannKopieren}
				<button class="text-sm text-glow underline underline-offset-2" onclick={kopieren}>{kopiert ? tr('✓ kopiert') : tr('Code kopieren')}</button>
			{/if}
		</div>

		<a class="{BTN_PRIMARY} justify-center text-center" href={url} target="_blank" rel="noopener">{tr('Anmeldeseite öffnen')} ↗</a>
		<p class="-mt-2 text-center text-xs text-muted">{url}</p>

		{#if fehler}
			<div class="rounded-xl bg-red-500/10 p-3 text-sm text-red-100" role="alert">{info}</div>
			<div class="flex flex-wrap justify-end gap-2">
				<button class={BTN} onclick={onschliessen}>{tr('Schließen')}</button>
				{#if onneu}<button class={BTN_PRIMARY} onclick={onneu}>{tr('Erneut versuchen')}</button>{/if}
			</div>
		{:else}
			<div class="flex items-center gap-3 text-sm text-muted" role="status">
				<span class="h-4 w-4 animate-spin rounded-full border-2 border-glow border-t-transparent" aria-hidden="true"></span>
				{info || tr('Warte auf Bestätigung …')}
			</div>
			<div class="flex justify-end"><button class={BTN} onclick={onschliessen}>{tr('Abbrechen')}</button></div>
		{/if}
		{/if}
	</div>
</div>
