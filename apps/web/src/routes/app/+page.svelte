<script lang="ts">
	import { t as tr } from '#lib/i18n.svelte.ts';
	// Download-Seite für die Tablet-App – wird auf dem Tablet selbst geöffnet
	import type { PageProps } from './$types';
	import Logo from '#lib/Logo.svelte';

	let { data }: PageProps = $props();
	const mb = (b: number) => (b / 1048576).toLocaleString('de-DE', { maximumFractionDigits: 1 }) + ' MB';
	const STEPS = [
		[tr('Herunterladen'), tr('Den Knopf oben antippen.')],
		[tr('Installieren'), tr('Beim ersten Mal fragt Android, ob der Browser Apps installieren darf – erlauben. Fire-Tablet: Einstellungen → Sicherheit → „Apps aus unbekannten Quellen“.')],
		[tr('Öffnen'), tr('Die App sucht deinen ViuCore-Server im WLAN von selbst und zeigt einen 4-stelligen Code.')],
		[tr('Koppeln'), tr('Am PC in ViuCore unter „Tablets“ den Code bestätigen und eine Seite zuweisen.')]
	];
</script>

<svelte:head>
	<title>{tr('Tablet-App – ViuCore')}</title>
	<meta name="theme-color" content="#0b0e13" />
</svelte:head>

<main class="min-h-screen bg-[radial-gradient(ellipse_at_top,#2a1f4a,#0b0e13_65%)] px-5 py-10 text-ink">
	<div class="mx-auto max-w-2xl">
		<Logo size={44} wordmark />
		<h1 class="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">{tr('Die App für dein Wandtablet')}</h1>

		<section class="mt-8 flex flex-wrap items-center gap-5 rounded-3xl border border-white/10 bg-white/[.05] p-6">
			<Logo size={72} />
			<div class="min-w-48 flex-1">
				<h2 class="text-xl font-semibold">{tr('ViuCore Display')}</h2>
				{#if data.app}
					<p class="text-sm text-muted">{tr('Version')} {data.app.versionName} · {mb(data.app.size)} {tr('· Android 7 oder neuer, auch Fire-Tablets')}</p>
				{:else}
					<p class="text-sm text-amber-200">{tr('Die App ist auf diesem Server noch nicht hinterlegt.')}</p>
				{/if}
			</div>
			{#if data.app}
				<a href="/app/viucore-display.apk" download class="w-full rounded-2xl bg-glow px-6 py-4 text-center text-lg font-semibold text-night sm:w-auto">{tr('App herunterladen')}</a>
			{/if}
		</section>

		<ol class="mt-8 grid gap-4">
			{#each STEPS as [title, text], i (title)}
				<li class="flex gap-4">
					<span class="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-glow/20 font-semibold text-glow">{i + 1}</span>
					<div>
						<div class="font-semibold">{title}</div>
						<p class="text-[15px] text-muted">{text}</p>
					</div>
				</li>
			{/each}
		</ol>

		<section class="mt-8 rounded-3xl border border-white/10 bg-white/[.04] p-6">
			<h2 class="font-semibold">{tr('Was die App mehr kann als der Browser')}</h2>
			<ul class="mt-3 grid gap-2 text-[15px] text-muted">
				<li>{tr('✓ Bildschirm nachts wirklich aus – und morgens wieder an')}</li>
				<li>{tr('✓ Helligkeit tagsüber und nachts, vom PC aus eingestellt')}</li>
				<li>{tr('✓ Startet nach einem Neustart von selbst, Vollbild ohne Browserleiste')}</li>
				<li>{tr('✓ Akkustand in der Tablet-Verwaltung, Updates mit einem Tipp')}</li>
			</ul>
			<p class="mt-4 text-sm text-muted">{tr('Menü in der App: 3 Sekunden in die linke obere Ecke drücken.')}</p>
		</section>

		<p class="mt-8 text-sm text-muted">{tr('Ohne App geht es auch: im Browser')} <a href="/d" class="font-mono text-glow underline">{data.origin}/d</a> {tr('öffnen.')}</p>
	</div>
</main>
