<script lang="ts">
	import { t as tr } from '#lib/i18n.svelte.ts';
	// „ViuCore unterstützen“: schlichter Link zu PayPal – kein PayPal-Skript, beim Laden geht nichts an PayPal
	import { PANEL, HINT } from './ui.ts';

	const SPENDEN_URL = 'https://www.paypal.me/DennisBrich';
	let { kompakt = false }: { kompakt?: boolean } = $props();
</script>

<section class="{PANEL} flex flex-wrap items-center gap-4 p-5 sm:p-6" aria-labelledby="h-spenden">
	<span class="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-[#ffc439]/15 text-[#ffc439]" aria-hidden="true">
		<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 21s-7.5-4.6-9.5-9.2C1.2 8.6 3.3 5 6.8 5c2.1 0 3.6 1.2 5.2 3 1.6-1.8 3.1-3 5.2-3 3.5 0 5.6 3.6 4.3 6.8C19.5 16.4 12 21 12 21z" /></svg>
	</span>
	<div class="min-w-0 flex-1">
		<h2 id="h-spenden" class="font-semibold">{tr('ViuCore unterstützen')}</h2>
		{#if !kompakt}
			<p class="{HINT} mt-0.5">{tr('ViuCore ist derzeit kostenlos. Wenn es dir gefällt, freue ich mich über eine Spende – sie hilft bei Weiterentwicklung und Hardware für Tests.')}</p>
		{:else}
			<p class="{HINT} mt-0.5">{tr('Gefällt dir ViuCore? Über eine kleine Spende freue ich mich.')}</p>
		{/if}
	</div>
	<a
		href={SPENDEN_URL}
		target="_blank"
		rel="noopener noreferrer"
		class="inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-[#ffc439] px-5 py-2.5 text-sm font-semibold text-[#111] shadow-sm hover:brightness-105"
	>
		<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7.1 21.5H3.9a.6.6 0 0 1-.6-.7L5.9 3.3a.9.9 0 0 1 .9-.8h6.3c3.2 0 5.3 1.7 4.8 4.9-.6 3.7-3 5.4-6.4 5.4H9.1l-1.1 7.9a.9.9 0 0 1-.9.8z" /><path d="M19.4 8.1c-.6 3.8-3.3 5.9-7 5.9h-1.5l-1 6.6a.6.6 0 0 0 .6.7h2.6a.8.8 0 0 0 .8-.6l.6-3.9a.8.8 0 0 1 .8-.6h.5c3 0 5.3-1.2 6-4.8.3-1.5.1-2.6-.6-3.4z" opacity=".55" /></svg>
		{tr('Mit PayPal spenden')}
	</a>
</section>
