<script lang="ts">
	import { t as tr } from '#lib/i18n.svelte.ts';
	import type { PageProps } from './$types';
	import { enhance } from '$app/forms';
	import type { SubmitFunction } from '$app/forms';
	import Logo from '#lib/Logo.svelte';

	let { data, form }: PageProps = $props();

	const STEPS = [
		{ id: 'admin', label: tr('Konto') },
		{ id: 'ha', label: 'Home Assistant' },
		{ id: 'fertig', label: tr('Seiten') },
		{ id: 'design', label: tr('Aussehen') },
		{ id: 'tablet', label: tr('Tablet') },
		{ id: 'ende', label: tr('Fertig') }
	];
	let idx = $derived(STEPS.findIndex((s) => s.id === data.step));
	let busy = $state(false);
	// Formulare per fetch absenden (fortschrittlich verbessert), Knopf solange sperren
	const submitting: SubmitFunction = () => {
		busy = true;
		return async ({ update }) => {
			await update({ reset: false });
			busy = false;
		};
	};

	// Eingabe im HA-Feld festhalten (sonst setzt das Neuzeichnen beim Absenden den Wert zurück)
	let haUrl = $state('');
	let theme = $state('dunkel');
	let accent = $state('#ffb878');
	$effect.pre(() => {
		theme = data.design.theme;
		accent = data.design.accent;
	});
	// erste zwei aus dem Brand Kit, dann die Farben aus Verwaltung → Design
	const ACCENTS = [
		['#8B7DFF', tr('ViuCore-Violett')],
		['#A8F0D6', tr('Mint')],
		['#9db8ff', tr('Himmel')],
		['#7ee8f0', tr('Türkis')],
		['#ffb878', tr('Bernstein')],
		['#ff9cc5', tr('Rosé')]
	];
	const FIELD = 'min-h-12 rounded-xl border-[var(--vc-line)] bg-[var(--vc-surface)] text-ink focus:border-glow focus:ring-glow';
	const BTN = 'h-12 w-full rounded-xl bg-glow font-semibold text-night hover:brightness-110 disabled:opacity-60';
	const TILE = 'rounded-xl border border-[var(--vc-line)] bg-[var(--vc-bg)] px-4 py-3';
	// Statistik-Frage: beide Antworten gleich gewichtet (kein Vorzug für „Ja“)
	const BTN_WAHL = 'h-12 rounded-xl border border-[var(--vc-line)] bg-[var(--vc-surface)] font-semibold hover:border-glow disabled:opacity-60';
	let origin = $state('');
	$effect(() => {
		origin = location.origin;
	});
	$effect.pre(() => {
		haUrl = form?.url || data.haUrl;
	});
</script>

<svelte:head><title>{tr('ViuCore einrichten')}</title></svelte:head>

<main class="relative grid min-h-screen place-items-center overflow-hidden bg-[var(--vc-bg)] px-4 py-10">
	<div aria-hidden="true" class="pointer-events-none absolute inset-0" style="background:radial-gradient(circle at 85% 12%, color-mix(in srgb, var(--vc-mint) 28%, transparent), transparent 45%), radial-gradient(circle at 8% 92%, color-mix(in srgb, var(--vc-violet) 22%, transparent), transparent 50%)"></div>

	<div class="relative w-full max-w-xl">
		<section class="rounded-2xl border border-[var(--vc-line)] bg-[var(--vc-surface)] p-7 shadow-[var(--vc-shadow-float)] sm:p-10">
			<div class="flex flex-wrap items-center justify-between gap-3">
				<Logo size={32} wordmark />
				<span class="text-xs font-medium text-muted">{tr('Einrichtung')}</span>
			</div>

			<div class="mt-7">
				<p class="text-[11px] font-semibold tracking-[.18em] text-muted uppercase">{tr('Schritt')} {idx + 1} {tr('von')} {STEPS.length} · {tr(STEPS[idx]?.label ?? '')}</p>
				<ol class="mt-2 grid gap-1.5" style="grid-template-columns:repeat({STEPS.length},minmax(0,1fr))" aria-label={tr('Schritte')}>
					{#each STEPS as s, i (s.id)}
						<li class="h-1.5 rounded-full {i < idx ? 'bg-mint' : i === idx ? 'bg-glow' : 'bg-[var(--vc-line)]'}" aria-current={i === idx ? 'step' : undefined} title="{i + 1}. {tr(s.label ?? '')}"><span class="sr-only">{i + 1}. {tr(s.label ?? '')}{i < idx ? tr(' (erledigt)') : ''}</span></li>
					{/each}
				</ol>
			</div>

			<div class="mt-7">
			{#if form?.error}
				<p role="alert" class="mb-5 rounded-xl bg-red-400/10 px-4 py-3 text-red-100">{tr(form.error ?? '')}</p>
			{/if}

			{#if data.step === 'admin'}
				<h1 class="text-3xl font-bold tracking-tight">{tr('Willkommen!')}</h1>
				<p class="mt-1 text-muted">{tr('Lege zuerst dein Admin-Konto an. Damit meldest du dich später am Editor an.')}</p>
				<form method="POST" action="?/admin" class="mt-6 flex flex-col gap-4" use:enhance={submitting}>
					<label class="flex flex-col gap-1.5">
						<span class="text-sm font-medium">{tr('Einrichtungscode')}</span>
						<input name="code" required autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder={tr('XXXX-XXXX')} maxlength="12" class="{FIELD} font-mono tracking-widest uppercase" />
						<span class="text-xs text-muted">{tr('Schützt die Einrichtung vor anderen im Netz. Der Code steht im Log des Servers (')}<code>{tr('docker logs viucore')}</code>{tr(') und in der Datei')} <code>{tr('data/einrichtungscode.txt')}</code>.</span>
					</label>
					<label class="flex flex-col gap-1.5">
						<span class="text-sm font-medium">{tr('Benutzername')}</span>
						<input name="name" required autocomplete="username" value={form?.name ?? ''} class={FIELD} />
					</label>
					<label class="flex flex-col gap-1.5">
						<span class="text-sm font-medium">{tr('Passwort')} <span class="text-muted">{tr('(mind. 8 Zeichen)')}</span></span>
						<input name="pw" type="password" required minlength="8" autocomplete="new-password" class={FIELD} />
					</label>
					<label class="flex flex-col gap-1.5">
						<span class="text-sm font-medium">{tr('Passwort wiederholen')}</span>
						<input name="pw2" type="password" required minlength="8" autocomplete="new-password" class={FIELD} />
					</label>
					<label class="flex flex-col gap-1.5">
						<span class="text-sm font-medium">{tr('Wie soll ViuCore euch begrüßen?')}</span>
						<input name="names" placeholder={tr('z. B. Familie Müller')} value={form?.names ?? ''} class={FIELD} />
					</label>
					<p class="rounded-xl border border-[var(--vc-line)] px-4 py-3 text-sm">
						{tr('ViuCore ist freie Software und kostenlos (GNU AGPL-3.0), ohne Gewährleistung.')} <a href="/lizenz" target="_blank" rel="noopener" class="font-semibold underline">{tr('Lizenz ansehen')}</a>
					</p>
					<button disabled={busy} class="mt-2 {BTN}">{tr('Konto anlegen')}</button>
				</form>
			{:else if data.step === 'ha'}
				<h1 class="text-3xl font-bold tracking-tight">{tr('Home Assistant verbinden')}</h1>
				{#if data.envMode}
					<p class="mt-2 text-muted">
						{tr('ViuCore nutzt die Verbindung aus den Umgebungsvariablen (VIUCORE_HA_URL / _TOKEN). Status:')} <b>{data.haStatus}</b>
						{#if data.haError}– {data.haError}{/if}
					</p>
					<a href="/setup" class="mt-6 inline-flex h-12 items-center rounded-xl border border-[var(--vc-line)] px-5 font-semibold hover:bg-white/[.06]">{tr('Erneut prüfen')}</a>
				{:else}
					<p class="mt-1 text-muted">
						{tr('Gib die Adresse ein. Danach meldest du dich ganz normal bei Home Assistant an – ViuCore bekommt so einen eigenen, jederzeit widerrufbaren Zugang. Kein Token kopieren nötig.')}
					</p>
					{#if data.haStatus === 'fehler' || data.haError}
						<p class="mt-4 rounded-xl bg-amber-300/15 px-4 py-3 text-ink">{tr('Letzter Versuch:')} {data.haError || data.haStatus}</p>
					{/if}
					<form method="POST" action="?/ha" class="mt-6 flex flex-col gap-4" onsubmit={() => (busy = true)}>
						<label class="flex flex-col gap-1.5">
							<span class="text-sm font-medium">{tr('Adresse von Home Assistant')}</span>
							<input name="url" required bind:value={haUrl} placeholder="http://homeassistant.local:8123" class="{FIELD} font-mono" />
							<span class="text-xs text-muted">
								{data.haFound ? tr('Automatisch gefunden – bei Bedarf anpassen.') : tr('Meist http://homeassistant.local:8123 oder http://<IP-Adresse>:8123')}
							</span>
						</label>
						<button disabled={busy} class={BTN}>
							{busy ? tr('Weiter zu Home Assistant …') : tr('Bei Home Assistant anmelden')}
						</button>
					</form>
				{/if}
			{:else if data.step === 'design'}
				<h1 class="text-3xl font-bold tracking-tight">{tr('Wie soll es aussehen?')}</h1>
				<p class="mt-1 text-muted">{tr('Lässt sich später unter Verwaltung → Design jederzeit ändern.')}</p>
				<form method="POST" action="?/design" class="mt-6 flex flex-col gap-5" use:enhance={submitting}>
					<fieldset class="grid gap-2">
						<legend class="mb-2 text-sm font-medium">{tr('Dashboards auf den Tablets: hell oder dunkel')}</legend>
						<div class="grid grid-cols-3 gap-2">
							{#each [['dunkel', tr('Dunkel')], ['hell', tr('Hell')], ['auto', tr('Automatisch')]] as [v, l] (v)}
								<label class="flex cursor-pointer flex-col gap-2 rounded-xl border-2 p-2 {theme === v ? 'border-glow' : 'border-[var(--vc-line)]'}">
									<input type="radio" name="theme" value={v} bind:group={theme} class="sr-only" />
									<!-- Mini-Vorschau: Bühne mit zwei Kacheln in der gewählten Akzentfarbe -->
									<svg viewBox="0 0 96 60" class="w-full rounded-lg" aria-hidden="true">
										<defs><linearGradient id="hd-{v}" x1="0" x2="1"><stop offset=".5" stop-color="#151a2b" /><stop offset=".5" stop-color="#eef1f6" /></linearGradient></defs>
										<rect width="96" height="60" fill={v === 'dunkel' ? '#151a2b' : v === 'hell' ? '#eef1f6' : `url(#hd-${v})`} />
										<rect x="8" y="8" width="38" height="44" rx="6" fill={v === 'hell' ? '#ffffff' : 'rgba(255,255,255,.09)'} />
										<rect x="52" y="8" width="36" height="20" rx="6" fill={v === 'dunkel' ? 'rgba(255,255,255,.09)' : '#ffffff'} />
										<rect x="52" y="32" width="36" height="20" rx="6" fill={v === 'dunkel' ? 'rgba(255,255,255,.09)' : '#ffffff'} />
										<circle cx="27" cy="26" r="8" fill={accent} />
										<rect x="16" y="40" width="22" height="4" rx="2" fill={accent} opacity=".7" />
										<rect x="58" y="15" width="18" height="4" rx="2" fill={v === 'dunkel' ? 'rgba(255,255,255,.5)' : '#9aa3b5'} />
									</svg>
									<span class="text-center text-sm font-medium">{l}</span>
								</label>
							{/each}
						</div>
						<p class="text-xs text-muted">{tr('Automatisch: tagsüber hell (7:30–18:30), abends dunkel. Die Verwaltung richtet sich nach deinem Gerät.')}</p>
					</fieldset>
					<fieldset class="grid gap-2">
						<legend class="mb-2 text-sm font-medium">{tr('Akzentfarbe')} <span class="text-muted">– {ACCENTS.find(([c]) => c.toLowerCase() === accent.toLowerCase())?.[1] ?? 'eigene'}</span></legend>
						<div class="flex flex-wrap gap-2">
							{#each ACCENTS as [c, n] (c)}
								<label class="grid h-12 w-12 cursor-pointer place-items-center rounded-full ring-offset-2 ring-offset-[var(--vc-surface)] {accent.toLowerCase() === c.toLowerCase() ? 'ring-2 ring-ink' : ''}" style="background:{c}" title={n}>
									<input type="radio" name="accent" value={c} bind:group={accent} class="sr-only" aria-label={n} />
									{#if accent.toLowerCase() === c.toLowerCase()}<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#0b0e14" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12l5 5 9-10" /></svg>{/if}
								</label>
							{/each}
						</div>
					</fieldset>
					<button disabled={busy} class={BTN}>{tr('Weiter')}</button>
				</form>
			{:else if data.step === 'tablet'}
				<h1 class="text-3xl font-bold tracking-tight">{tr('Tablet an die Wand')}</h1>
				<p class="mt-1 text-muted">{tr('So kommt ViuCore auf dein Wandtablet:')}</p>
				<ol class="mt-5 grid gap-3">
					<li class={TILE}><b>1.</b> {tr('Auf dem Tablet die App „ViuCore Display“ laden:')} <a class="font-semibold text-glow underline underline-offset-2" href="/app">{origin}{tr('/app')}</a> <span class="text-muted">(Android & Fire-Tablets)</span> {tr('– oder im Browser')} <span class="font-mono">{origin}/d</span> {tr('öffnen.')}</li>
					<li class={TILE}><b>2.</b> {tr('Die App findet ViuCore im Heimnetz selbst und zeigt einen')} <b>{tr('4-stelligen Code')}</b>.</li>
					<li class={TILE}><b>3.</b> {tr('Den Code unter')} <b>{tr('Verwaltung → Tablets & Handys')}</b> {tr('eingeben und eine Seite zuweisen – fertig.')}</li>
				</ol>
				<p class="mt-4 text-sm text-muted">{tr('Das geht auch später – überspringen ist kein Problem.')}</p>
				<form method="POST" action="?/tablet" class="mt-6" use:enhance={submitting}>
					<button disabled={busy} class={BTN}>{tr('Weiter')}</button>
				</form>
			{:else if data.step === 'ende'}
				<h1 class="text-3xl font-bold tracking-tight">{tr('Geschafft.')}</h1>
				<p class="mt-1 text-muted">{tr('ViuCore ist eingerichtet. Was du als Nächstes tun kannst:')}</p>
				<ul class="mt-5 grid gap-2">
					<li class={TILE}><b>{tr('Seiten gestalten')}</b> <span class="text-muted">{tr('– Verwaltung → Seiten, Widgets per Ziehen platzieren')}</span></li>
					<li class={TILE}><b>{tr('Sicherung in die Cloud')}</b> <span class="text-muted">{tr('– Verwaltung → Sicherung (Synology, OneDrive, Google Drive)')}</span></li>
					<li class={TILE}><b>{tr('E-Mail-Hinweise')}</b> <span class="text-muted">{tr('– Verwaltung → E-Mail, wenn ein Tablet ausfällt')}</span></li>
					<li class={TILE}><b>Familie & Fotos</b> <span class="text-muted">{tr('– Familien-Board, Fotorahmen als Bildschirmschoner')}</span></li>
				</ul>
				<form method="POST" action="?/ende" class="mt-6 rounded-xl border border-[var(--vc-line)] bg-[var(--vc-bg)] p-4" use:enhance={submitting}>
					<h2 class="font-semibold">{tr('Hilf mit, ViuCore zu verbessern')}</h2>
					<p class="mt-1 text-sm text-muted">{tr('Darf ViuCore einmal am Tag anonym melden, welche Tablet-Modelle und welche Version du nutzt? Keine Namen, keine Daten aus deinem Zuhause, keine IP-Adressen. Jederzeit änderbar unter Verwaltung → Updates.')}</p>
					<details class="mt-2 text-sm">
						<summary class="cursor-pointer text-glow">{tr('Was wird gesendet?')}</summary>
						<ul class="mt-2 list-disc pl-5 text-muted">
							<li>{tr('eine zufällige Kennung dieser Installation (keine Rückschlüsse auf dich)')}</li>
							<li>{tr('ViuCore-Version, Update-Kanal, Art der Installation, Server-Hardware (z. B. Raspberry Pi 5)')}</li>
							<li>{tr('je Tablet: Modell, Android-Version, App/Fully/Browser, Bildschirmgröße')}</li>
						</ul>
						<a href="/lizenz?tab=datenschutz" target="_blank" class="mt-2 inline-block text-glow underline underline-offset-2">{tr('Datenschutzhinweise')}</a>
					</details>
					<div class="mt-4 grid grid-cols-2 gap-3">
						<button name="teilen" value="ja" disabled={busy} class={BTN_WAHL}>{tr('Ja, anonym teilen')}</button>
						<button name="teilen" value="nein" disabled={busy} class={BTN_WAHL}>{tr('Nein danke')}</button>
					</div>
				</form>
			{:else}
				<h1 class="text-3xl font-bold tracking-tight">{tr('Verbunden!')}</h1>
				<p class="mt-1 text-muted">{tr('ViuCore hat in Home Assistant gefunden:')}</p>
				<ul class="mt-5 grid grid-cols-2 gap-3">
					<li class={TILE}><b class="text-2xl">{data.counts.light}</b> <span class="text-muted">{tr('Lichter')}</span></li>
					<li class={TILE}><b class="text-2xl">{data.counts.switch}</b> <span class="text-muted">{tr('Schalter')}</span></li>
					<li class={TILE}><b class="text-2xl">{data.counts.cover}</b> <span class="text-muted">{tr('Rollos')}</span></li>
					<li class={TILE}><b class="text-2xl">{data.counts.weather}</b> <span class="text-muted">{tr('Wetter')}</span></li>
				</ul>
				<p class="mt-5 text-muted">{tr('Daraus baut ViuCore eine erste Startseite mit lebendigem Himmel, Uhr, Wetter und Schaltern.')}</p>
				<form method="POST" action="?/fertig" class="mt-6 flex flex-col gap-4" use:enhance={submitting}>
					{#if data.rooms.length}
						<fieldset class="grid gap-2">
							<legend class="mb-2 text-sm font-medium">{tr('Dazu je Raum eine eigene Seite?')} <span class="text-muted">{tr('(aus den Bereichen in Home Assistant)')}</span></legend>
							<div class="grid max-h-60 grid-cols-2 gap-2 overflow-y-auto">
								{#each data.rooms as r (r.id)}
									<label class="flex min-h-12 cursor-pointer items-center gap-2 rounded-xl border border-[var(--vc-line)] bg-[var(--vc-bg)] px-3 py-2 text-sm">
										<input type="checkbox" name="raum" value={r.id} checked class="h-5 w-5 rounded border-[var(--vc-line)] bg-[var(--vc-surface)] text-glow checked:border-glow checked:bg-glow" />
										<span class="min-w-0 truncate">{r.name}</span><span class="ml-auto text-xs text-muted">{r.n}</span>
									</label>
								{/each}
							</div>
						</fieldset>
					{/if}
					<button disabled={busy} class={BTN}>{tr('Seiten erstellen')}</button>
				</form>
			{/if}
			</div>
		</section>
		<p class="mt-5 text-center text-xs text-muted">ViuCore {data.version} {tr('· Alles lässt sich später in der Verwaltung ändern.')}</p>
	</div>
</main>
