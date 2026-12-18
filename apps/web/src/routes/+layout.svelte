<script lang="ts">
	import './layout.css';
	import '@fontsource-variable/inter';
	import '@fontsource-variable/sora';
	import favicon from '#lib/assets/favicon.svg';
	import { page, updated } from '$app/state';
	import { beforeNavigate } from '$app/navigation';
	import type { LayoutProps } from './$types';
	import { vcTheme } from '#lib/vcTheme.svelte.ts';
	import PinDialog from '#lib/PinDialog.svelte';
	import { setzeSprache } from '#lib/i18n.svelte.ts';

	// Nach einem Update: beim nächsten Seitenwechsel die Seite ganz neu laden (sonst alte Oberfläche + neue Daten)
	beforeNavigate(({ willUnload, to }) => {
		if (updated.current && !willUnload && to?.url) location.href = to.url.href;
	});

	// Scrollbalken nur beim Scrollen zeigen: das gerade gescrollte Element bekommt kurz die Klasse vc-rollt (siehe layout.css)
	$effect(() => {
		const uhr = new Map<Element, ReturnType<typeof setTimeout>>();
		const rollt = (e: Event) => {
			const el = e.target === document ? document.documentElement : (e.target as Element);
			if (!(el instanceof Element)) return;
			if (!uhr.has(el)) el.classList.add('vc-rollt');
			clearTimeout(uhr.get(el));
			uhr.set(
				el,
				setTimeout(() => {
					el.classList.remove('vc-rollt');
					uhr.delete(el);
				}, 900)
			);
		};
		addEventListener('scroll', rollt, { capture: true, passive: true });
		return () => {
			removeEventListener('scroll', rollt, { capture: true });
			for (const t of uhr.values()) clearTimeout(t);
		};
	});

	let { data, children }: LayoutProps = $props();
	// Sprache der Oberfläche (vom Server bestimmt) – vor dem ersten Zeichnen setzen, auch beim Rendern auf dem Server
	setzeSprache(data.sprache);
	$effect.pre(() => setzeSprache(data.sprache));
	// Design aus der Verwaltung (Schriften, Farben) – vom Server erzeugt, nur geprüfte Werte
	let style = $derived(data.design ? `<style id="wd-design">${data.design}</style>` : '');
	// ViuCore-Oberfläche (hell/dunkel) für Verwaltung, Anmeldung, Einrichtung – nicht für Tablet-Seiten und den Editor
	const VC = /^\/(admin|login|logout|setup|konto|app|passwort-vergessen|passwort-neu)(\/|$)/;
	let vc = $derived(VC.test(page.url.pathname));
	$effect.pre(() => {
		vcTheme.init(data.vcTheme);
	});
	// Übergang: Browser-Speicher aus der WallDeck-Zeit (walldeck:*) einmalig übernehmen
	$effect(() => {
		try {
			for (let i = localStorage.length - 1; i >= 0; i--) {
				const k = localStorage.key(i);
				if (!k?.startsWith('walldeck:')) continue;
				const neu = 'viucore:' + k.slice(9);
				if (localStorage.getItem(neu) === null) localStorage.setItem(neu, localStorage.getItem(k) ?? '');
				localStorage.removeItem(k);
			}
		} catch {}
	});
</script>

<svelte:head>
	<link rel="icon" href={favicon} type="image/svg+xml" />
	<link rel="icon" href="/favicon.ico" sizes="any" />
	<link rel="apple-touch-icon" href="/brand/apple-touch-icon.png" />
	<link rel="manifest" href="/manifest.webmanifest" />
	<!-- eslint-disable-next-line svelte/no-at-html-tags -->
	{@html style}
</svelte:head>

{#if vc}
	<div class="vc-ui vc-{vcTheme.value}" style="display:contents">{@render children()}</div>
{:else}
	{@render children()}
{/if}
<!-- PIN-Abfrage für geschützte Geräte (Schloss, Tor, Alarm) – erscheint nur bei Bedarf -->
<PinDialog />
{#if data.dev}
	<!-- Test-Instanz deutlich kennzeichnen, damit sie nicht mit der echten verwechselt wird -->
	<div class="pointer-events-none fixed bottom-2 left-2 z-[200] rounded-full px-3 py-1 text-[11px] font-bold tracking-[.14em] text-[#1a1206] shadow-lg" style="background:#ffb547" role="note" aria-label="Test-Umgebung">DEV · Test-Umgebung</div>
{/if}
