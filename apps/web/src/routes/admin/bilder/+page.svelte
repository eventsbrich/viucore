<script lang="ts">
	// Galerie: alle Bilder für Kacheln und Menüs an einem Ort – hochladen, benennen, bearbeiten, austauschen, löschen
	import { t as tr } from '#lib/i18n.svelte.ts';
	import Head from '#lib/admin/Head.svelte';
	import { BTN, BTN_DANGER, BTN_PRIMARY, FIELD, PANEL } from '#lib/admin/ui.ts';
	import BilderListe from '#lib/editor/BilderListe.svelte';
	import BildEditor from '#lib/editor/BildEditor.svelte';
	import { benenne, bildName, loesche, tausche, type Bild } from '#lib/editor/bilderApi.ts';

	let wahl = $state<Bild | null>(null);
	let name = $state('');
	let editor = $state(false);
	let ersetzen = $state(true);
	let sicher = $state(false);
	let neu = $state(0);
	let ok = $state('');
	let fehler = $state('');
	let laeuft = $state(false);
	let dialog: HTMLDialogElement | undefined = $state();
	const id = $props.id();

	function oeffne(b: Bild) {
		wahl = b;
		name = b.titel;
		ok = fehler = '';
		sicher = false;
		ersetzen = true;
		dialog?.showModal();
	}
	async function tu(fn: () => Promise<unknown>, meldung: string, zu = true) {
		fehler = '';
		laeuft = true;
		try {
			await fn();
			ok = meldung;
			neu++;
			if (zu) dialog?.close();
		} catch (e) {
			fehler = (e as Error).message;
		} finally {
			laeuft = false;
		}
	}
	async function bearbeitet(url: string) {
		if (!wahl) return;
		const alt = wahl;
		if (alt.orte.length && ersetzen) await tausche(alt.name, bildName(url));
		ok = alt.orte.length && ersetzen ? tr('Bild gespeichert und in den Kacheln ausgetauscht.') : tr('Bild in der Galerie gespeichert.');
		neu++;
		dialog?.close();
	}
	const kb = (n: number) => (n > 1e6 ? (n / 1e6).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1000)) + ' KB');
</script>

<Head title="Galerie" desc="Alle Bilder für Kacheln und Menüs an einem Ort. Einmal hochgeladen, überall verwendbar." />

{#if ok}<p class="mb-4 rounded-xl border border-mint/30 bg-mint/10 px-4 py-3 text-sm" role="status">{ok}</p>{/if}
<section class="{PANEL} p-4 sm:p-6">
	<BilderListe ontipp={oeffne} aktualisieren={neu} />
</section>

<dialog bind:this={dialog} aria-labelledby={id} class="m-auto w-[min(34rem,calc(100vw-1rem))] rounded-3xl border border-[var(--vc-line)] bg-[var(--vc-surface)] p-0 text-ink shadow-2xl backdrop:bg-black/60">
	{#if wahl}
		<div class="grid gap-4 p-5 sm:p-6">
			<div class="flex items-center justify-between gap-3">
				<h2 {id} class="text-xl font-semibold tracking-tight">{tr('Bild')}</h2>
				<button type="button" class="{BTN} !px-3.5 text-xl leading-none" aria-label={tr('Schließen')} onclick={() => dialog?.close()}>×</button>
			</div>
			<div class="karo grid h-60 place-items-center overflow-hidden rounded-2xl p-2"><img src={wahl.url} alt="" class="max-h-56 max-w-full object-contain" /></div>
			<form class="flex flex-wrap items-end gap-2" onsubmit={(e) => (e.preventDefault(), tu(() => benenne(wahl!.name, name), tr('Name gespeichert.')))}>
				<label class="grid min-w-40 flex-1 gap-1 text-sm">{tr('Name')}<input type="text" maxlength="60" bind:value={name} class="{FIELD} w-full min-w-0" /></label>
				<button class={BTN} disabled={laeuft || name.trim() === wahl.titel}>{tr('Umbenennen')}</button>
			</form>
			<p class="text-sm text-muted">
				{kb(wahl.bytes)} · {wahl.orte.length ? tr('Verwendet auf: {wo}', { wo: wahl.orte.map((o) => (o.kachel ? o.wo + ' (' + o.kachel + ')' : o.wo)).join(', ') }) : tr('Nicht verwendet')}
			</p>
			{#if wahl.orte.length}
				<label class="flex items-start gap-2 text-sm"><input type="checkbox" bind:checked={ersetzen} class="mt-0.5 rounded" /> {tr('Nach dem Bearbeiten auch dort austauschen, wo das Bild verwendet wird')}</label>
			{/if}
			{#if fehler}<p class="text-sm text-red-300" role="alert">{fehler}</p>{/if}
			<div class="flex flex-wrap items-center justify-between gap-2">
				{#if wahl.orte.length || wahl.album}
					<span class="max-w-64 text-xs text-muted">{wahl.album ? tr('Gehört zum Fotoalbum, löschen unter „Fotos“.') : tr('Löschen geht erst, wenn das Bild nirgends mehr verwendet wird.')}</span>
				{:else if sicher}
					<span class="flex items-center gap-1"><button type="button" class={BTN_DANGER} disabled={laeuft} onclick={() => tu(() => loesche(wahl!.name), tr('Bild gelöscht.'))}>{tr('Endgültig löschen')}</button><button type="button" class="px-2 text-sm text-muted" onclick={() => (sicher = false)}>{tr('Abbrechen')}</button></span>
				{:else}
					<button type="button" class={BTN_DANGER} onclick={() => (sicher = true)}>{tr('Löschen')}</button>
				{/if}
				<button type="button" class={BTN_PRIMARY} onclick={() => (editor = true)}>{tr('Bearbeiten')}</button>
			</div>
		</div>
	{/if}
</dialog>
{#if editor && wahl}<BildEditor quelle={wahl.url} titel={wahl.titel} onfertig={bearbeitet} onschliessen={() => (editor = false)} />{/if}

<style>
	.karo {
		background: repeating-conic-gradient(#33405c 0 25%, #29344d 0 50%) 0 0 / 16px 16px;
	}
</style>
