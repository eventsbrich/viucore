<script lang="ts">
	// Zeigt Bestätigungen und Fehlermeldungen, die nach „Speichern“ & Co. außerhalb des sichtbaren Bereichs erscheinen
	// (meist ganz oben auf der Seite), zusätzlich unten im Blick – für alle Verwaltungsseiten, ohne jede Seite anzupassen.
	// Erkannt werden neue/geänderte Elemente mit role="status" oder role="alert" kurz nach einem Klick oder Absenden.
	import { onMount } from 'svelte';
	import { fly } from 'svelte/transition';
	import { t as tr } from '#lib/i18n.svelte.ts';

	let { ziel }: { ziel: () => HTMLElement | undefined } = $props();

	let meldung = $state<{ text: string; fehler: boolean; el: Element; nr: number } | null>(null);
	let nr = 0;
	let timer: ReturnType<typeof setTimeout> | undefined;
	let letzteAktion = 0;
	const SEL = '[role="status"],[role="alert"]';

	function schliessen() {
		clearTimeout(timer);
		meldung = null;
	}
	function pruefen(el: Element) {
		if (el.closest('[data-kein-echo]')) return;
		const text = (el.textContent ?? '').replace(/\s+/g, ' ').trim();
		if (!text || text.length > 400) return;
		const r = el.getBoundingClientRect();
		if (!r.width && !r.height) return; // versteckt
		const sichtbar = r.top >= 0 && r.bottom <= innerHeight;
		if (sichtbar) return;
		const fehler = el.getAttribute('role') === 'alert' || /\b(text-red|bg-red)/.test(el.className?.toString() ?? '');
		meldung = { text, fehler, el, nr: ++nr };
		clearTimeout(timer);
		timer = setTimeout(schliessen, fehler ? 12_000 : 6_000);
	}
	function hinspringen() {
		meldung?.el.scrollIntoView({ behavior: 'smooth', block: 'center' });
		schliessen();
	}

	onMount(() => {
		const root = ziel();
		if (!root) return;
		const merken = (e: Event) => {
			const t = e.target as Element | null;
			if (e.type === 'submit' || t?.closest?.('button,[type="submit"]')) letzteAktion = Date.now();
		};
		document.addEventListener('submit', merken, true);
		document.addEventListener('click', merken, true);
		const mo = new MutationObserver((liste) => {
			if (Date.now() - letzteAktion > 30_000) return;
			const kandidaten = new Set<Element>();
			for (const m of liste) {
				const basis = m.type === 'characterData' ? m.target.parentElement : (m.target as Element);
				const nah = basis?.closest?.(SEL);
				if (nah) kandidaten.add(nah);
				for (const n of m.addedNodes) {
					if (!(n instanceof Element)) continue;
					if (n.matches(SEL)) kandidaten.add(n);
					n.querySelectorAll(SEL).forEach((x) => kandidaten.add(x));
				}
			}
			// Layout erst nach dem Rendern messen
			if (kandidaten.size) requestAnimationFrame(() => [...kandidaten].filter((k) => k.isConnected).forEach(pruefen));
		});
		mo.observe(root, { childList: true, subtree: true, characterData: true });
		return () => {
			mo.disconnect();
			document.removeEventListener('submit', merken, true);
			document.removeEventListener('click', merken, true);
			clearTimeout(timer);
		};
	});
</script>

{#if meldung}
	{#key meldung.nr}
		<div
			data-kein-echo
			transition:fly={{ y: 24, duration: 220 }}
			class="fixed inset-x-3 bottom-4 lg:left-[276px] z-[60] mx-auto flex max-w-xl items-start gap-3 rounded-2xl border px-4 py-3 text-sm shadow-[0_18px_50px_rgba(0,0,0,.35)] sm:bottom-6 {meldung.fehler
				? 'border-red-400/40 bg-[#3a1418] text-red-100'
				: 'border-mint/40 bg-[var(--vc-surface)] text-ink'}"
		>
			<span class="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full text-xs font-bold {meldung.fehler ? 'bg-red-400/25' : 'bg-mint/25 text-mint'}">{meldung.fehler ? '!' : '✓'}</span>
			<button type="button" class="min-w-0 flex-1 text-left leading-snug" onclick={hinspringen} title={tr('Zur Meldung springen')}>{meldung.text}</button>
			<button type="button" class="-my-1 -mr-1 grid h-8 w-8 shrink-0 place-items-center rounded-lg opacity-70 hover:bg-white/10 hover:opacity-100" aria-label={tr('Schließen')} onclick={schliessen}>✕</button>
		</div>
	{/key}
{/if}
