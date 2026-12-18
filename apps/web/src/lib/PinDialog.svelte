<script lang="ts">
	import { t as tr } from '#lib/i18n.svelte.ts';
	// Tastenfeld für die Schalt-PIN – groß genug für Wandtablets, auch per Tastatur bedienbar
	import { pinAbfrage } from '#lib/pinDialog.svelte.ts';

	let pin = $state('');
	let a = $derived(pinAbfrage.offen);
	$effect(() => {
		if (a) pin = '';
	});
	const tippe = (z: string) => {
		if (pin.length < 8) pin += z;
	};
	const ok = () => pin.length >= 4 && a?.fertig(pin);
	function taste(e: KeyboardEvent) {
		if (!a) return;
		if (/^\d$/.test(e.key)) tippe(e.key);
		else if (e.key === 'Backspace') pin = pin.slice(0, -1);
		else if (e.key === 'Enter') ok();
		else if (e.key === 'Escape') a.fertig(null);
		else return;
		e.preventDefault();
	}
</script>

<svelte:window onkeydown={taste} />

{#if a}
	<div class="fixed inset-0 z-[300] grid place-items-center bg-black/60 p-4" role="dialog" aria-modal="true" aria-labelledby="pin-titel">
		<div class="w-full max-w-xs rounded-3xl border border-white/10 bg-[#141924] p-6 text-white shadow-2xl">
			<p id="pin-titel" class="text-center text-lg font-semibold">{tr('PIN eingeben')}</p>
			<p class="mt-1 min-h-5 text-center text-sm {a.hinweis ? 'text-red-300' : 'text-white/60'}">{a.hinweis || tr('Für dieses Gerät ist eine PIN nötig.')}</p>
			<div class="my-5 flex justify-center gap-3" aria-live="polite" aria-label={tr('{p0} Ziffern eingegeben', { p0: pin.length })}>
				{#each Array(Math.max(4, pin.length)) as _, i (i)}
					<span class="size-3.5 rounded-full {i < pin.length ? 'bg-white' : 'bg-white/20'}"></span>
				{/each}
			</div>
			<div class="grid grid-cols-3 gap-2.5">
				{#each ['1', '2', '3', '4', '5', '6', '7', '8', '9'] as z (z)}
					<button type="button" class="h-16 rounded-2xl bg-white/[.08] text-2xl font-semibold active:bg-white/20" onclick={() => tippe(z)}>{z}</button>
				{/each}
				<button type="button" class="h-16 rounded-2xl text-sm text-white/70 active:bg-white/10" onclick={() => a?.fertig(null)}>{tr('Abbrechen')}</button>
				<button type="button" class="h-16 rounded-2xl bg-white/[.08] text-2xl font-semibold active:bg-white/20" onclick={() => tippe('0')}>0</button>
				<button type="button" class="h-16 rounded-2xl text-xl active:bg-white/10" aria-label={tr('Löschen')} onclick={() => (pin = pin.slice(0, -1))}>⌫</button>
			</div>
			<button type="button" class="mt-3 h-14 w-full rounded-2xl bg-[#a8f0d6] text-lg font-semibold text-[#0b0e14] disabled:opacity-40" disabled={pin.length < 4} onclick={ok}>{tr('Bestätigen')}</button>
		</div>
	</div>
{/if}
