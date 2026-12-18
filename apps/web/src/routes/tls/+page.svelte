<script lang="ts">
	import { t as tr } from '#lib/i18n.svelte.ts';
	import type { PageProps } from './$types';
	import Logo from '#lib/Logo.svelte';
	let { data }: PageProps = $props();

	let SYSTEME = $derived([
		{
			id: 'windows',
			name: tr('Windows (Edge, Chrome)'),
			schritte: [
				tr('CA-Zertifikat herunterladen und die Datei doppelklicken.'),
				tr('„Zertifikat installieren …“ → „Aktueller Benutzer“ → Weiter.'),
				tr('„Alle Zertifikate in folgendem Speicher speichern“ → Durchsuchen → „Vertrauenswürdige Stammzertifizierungsstellen“.'),
				tr('Weiter → Fertig stellen → die Sicherheitswarnung mit „Ja“ bestätigen (Fingerabdruck vergleichen).'),
				tr('Browser komplett schließen und neu öffnen.')
			]
		},
		{
			id: 'mac',
			name: tr('macOS (Safari, Chrome)'),
			schritte: [
				tr('CA-Zertifikat herunterladen und doppelklicken – die Schlüsselbundverwaltung öffnet sich, Schlüsselbund „Anmeldung“ oder „System“.'),
				tr('Das Zertifikat „') + (data.ca?.name ?? tr('ViuCore CA')) + tr('“ doppelklicken → „Vertrauen“ aufklappen.'),
				tr('„Bei Verwendung dieses Zertifikats“ auf „Immer vertrauen“ stellen, Fenster schließen und mit dem Mac-Passwort bestätigen.')
			]
		},
		{
			id: 'ios',
			name: tr('iPhone / iPad'),
			schritte: [
				tr('Diese Seite in Safari öffnen und „CA-Zertifikat herunterladen“ tippen → „Erlauben“.'),
				tr('Einstellungen → „Profil geladen“ (oder Allgemein → VPN & Geräteverwaltung) → Profil → Installieren.'),
				tr('Einstellungen → Allgemein → Info → ganz unten „Zertifikatsvertrauenseinstellungen“ → „') + (data.ca?.name ?? tr('ViuCore CA')) + tr('“ einschalten.')
			]
		},
		{
			id: 'android',
			name: tr('Android (Chrome)'),
			schritte: [
				tr('„CA-Zertifikat herunterladen“ tippen.'),
				tr('Einstellungen → Sicherheit (ggf. „Weitere Sicherheitseinstellungen“) → „Verschlüsselung & Anmeldedaten“ → „Zertifikat installieren“ → „CA-Zertifikat“.'),
				tr('„Trotzdem installieren“ → die Datei viucore-ca.crt aus „Downloads“ wählen.'),
				tr('Fire-Tablets: Einstellungen → Sicherheit & Datenschutz → Anmeldedaten bzw. „Zertifikat installieren“. Die ViuCore-Tablet-App braucht das nicht – sie bleibt bei HTTP.')
			]
		},
		{
			id: 'firefox',
			name: tr('Firefox'),
			schritte: [
				tr('Firefox nutzt eine eigene Liste: Einstellungen → Datenschutz & Sicherheit → ganz unten „Zertifikate anzeigen …“.'),
				tr('Reiter „Zertifizierungsstellen“ → Importieren → viucore-ca.crt wählen.'),
				tr('„Dieser CA vertrauen, um Websites zu identifizieren“ anhaken → OK.')
			]
		}
	]);
	let offen = $state('');
	$effect(() => {
		const ua = navigator.userAgent;
		offen = /iPhone|iPad/.test(ua) ? 'ios' : /Android/.test(ua) ? 'android' : /Firefox/.test(ua) ? 'firefox' : /Mac OS X/.test(ua) ? 'mac' : 'windows';
	});
</script>

<svelte:head><title>{tr('HTTPS einrichten – ViuCore')}</title></svelte:head>

<main class="min-h-screen bg-[var(--vc-bg)] px-4 py-8 text-ink sm:py-12">
	<div class="mx-auto grid max-w-2xl gap-5">
		<Logo size={30} wordmark />
		<div>
			<h1 class="text-3xl font-bold tracking-tight">{tr('Sichere Verbindung einrichten')}</h1>
			<p class="mt-2 text-muted">{tr('ViuCore verschlüsselt die Verbindung im Heimnetz mit einer eigenen Zertifizierungsstelle. Damit dein Gerät ihr vertraut, installierst du einmal das CA-Zertifikat dieser Installation.')}</p>
		</div>

		{#if !data.ca}
			<p class="rounded-2xl border border-[var(--vc-line)] bg-[var(--vc-surface)] p-5">{tr('HTTPS ist auf dieser ViuCore noch nicht eingerichtet (Verwaltung → HTTPS).')}</p>
		{:else}
			<section class="grid gap-3 rounded-2xl border border-[var(--vc-line)] bg-[var(--vc-surface)] p-5">
				<a href="/tls/viucore-ca.crt" download class="inline-flex h-12 items-center justify-center rounded-xl bg-glow px-5 font-semibold text-night hover:brightness-110">{tr('CA-Zertifikat herunterladen')}</a>
				<p class="text-sm text-muted">„{data.ca.name}{tr('“, gültig bis')} {new Date(data.ca.bis).toLocaleDateString('de-DE')}{tr('. Vergleiche beim Installieren den SHA-256-Fingerabdruck:')}</p>
				<p class="font-mono text-xs break-all">{data.ca.fingerabdruck}</p>
				<p class="text-xs text-muted">{tr('Das Zertifikat gilt nur für diese ViuCore. Installiere nur Zertifikate, deren Herkunft du kennst.')}</p>
			</section>

			<section class="grid gap-2">
				{#each SYSTEME as s (s.id)}
					<div class="rounded-2xl border border-[var(--vc-line)] bg-[var(--vc-surface)]">
						<button class="flex w-full items-center justify-between px-5 py-4 text-left font-semibold" onclick={() => (offen = offen === s.id ? '' : s.id)} aria-expanded={offen === s.id}>
							{s.name}<span class="text-muted">{offen === s.id ? '–' : '+'}</span>
						</button>
						{#if offen === s.id}
							<ol class="grid list-decimal gap-2 px-5 pb-5 pl-10 text-sm text-muted">{#each s.schritte as t, i (i)}<li>{t}</li>{/each}</ol>
						{/if}
					</div>
				{/each}
			</section>

			{#if data.test}
				<section class="grid gap-2 rounded-2xl border border-[var(--vc-line)] bg-[var(--vc-surface)] p-5">
					<p class="font-semibold">{data.https ? tr('Diese Seite ist bereits verschlüsselt. ✓') : tr('Danach testen:')}</p>
					{#if !data.https}<a href={data.test} class="text-glow underline">{data.test}</a><p class="text-sm text-muted">{tr('Öffnet sich die Seite ohne Warnung und mit Schloss-Symbol, ist alles eingerichtet.')}</p>{/if}
				</section>
			{/if}
		{/if}
	</div>
</main>
