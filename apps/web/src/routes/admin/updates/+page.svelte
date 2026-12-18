<script lang="ts">
	import { t as tr } from '#lib/i18n.svelte.ts';
	import { onMount, untrack } from 'svelte';
	import { enhance } from '$app/forms';
	import type { PageProps } from './$types';
	import Head from '#lib/admin/Head.svelte';
	import { PANEL, BTN, BTN_PRIMARY, FIELD, SELECT, LABEL, LABEL_TEXT, HINT } from '#lib/admin/ui.ts';

	let { data, form }: PageProps = $props();
	let auto = $state(untrack(() => data.settings.auto));
	let channel = $state(untrack(() => data.settings.channel));
	let image = $state(untrack(() => data.settings.image));
	let user = $state(untrack(() => data.settings.user));
	let token = $state('');
	let removeToken = $state(false);
	let busy = $state('');
	let st = $derived(data.statistik);

	// Fortschritt: läuft, solange der Helfer arbeitet oder ein Auftrag wartet
	type Live = { version: string; present: boolean; pending: boolean; status: { state: string; text: string; version: string; at: number } | null };
	let live = $state<Live | null>(null);
	let offline = $state(false);
	let target = $derived(form && 'started' in form ? String(form.started) : '');
	let status = $derived(live?.status ?? data.helper.status);
	let active = $derived(!!target || !!live?.pending || data.helper.pending || status?.state === 'läuft');

	onMount(() => {
		const t = setInterval(async () => {
			if (!active) return;
			try {
				const r = await fetch('/api/admin/update', { cache: 'no-store' });
				if (!r.ok) throw new Error();
				const l = (await r.json()) as Live;
				live = l;
				offline = false;
				// neue Version läuft und der Helfer ist fertig → Seite neu laden
				if (l.version !== data.current && !l.pending && l.status?.state !== 'läuft') location.reload();
				if (!l.pending && l.status && l.status.state !== 'läuft' && l.status.at > Date.now() - 60_000 && target) location.reload();
			} catch {
				offline = true; // ViuCore startet gerade neu
			}
		}, 2500);
		return () => clearInterval(t);
	});

	const when = (t: number) => (t ? new Date(t).toLocaleString('de-DE', { dateStyle: 'medium', timeStyle: 'short' }) : tr('noch nie'));
	const day = (d: string) => (d ? new Date(d).toLocaleDateString('de-DE', { dateStyle: 'long' }) : '');
	const done = (r: { result: { type: string }; update: (o?: { reset?: boolean }) => Promise<void> }) => r.update({ reset: false }).finally(() => (busy = ''));
	const RESULT: Record<string, string> = {
		fertig: 'bg-mint/10 text-mint',
		zurück: 'bg-amber-300/10 text-amber-100',
		fehler: 'bg-red-400/10 text-red-100'
	};
</script>

<Head title={tr('Updates')} desc="Neue ViuCore-Versionen mit allen Änderungen. Ein Klick spielt sie ein – vorher wird automatisch gesichert." />

{#if form?.error}<p role="alert" class="mb-5 rounded-2xl bg-red-400/10 px-4 py-3 text-red-100">{tr(form.error ?? '')}</p>{/if}
{#if form && 'warn' in form && form.warn}<p role="alert" class="mb-5 rounded-2xl bg-amber-300/10 px-4 py-3 text-amber-100">{tr(String(form.warn))}</p>{/if}
{#if form && 'ok' in form && form.ok && !target}<p role="status" class="mb-5 rounded-2xl bg-mint/10 px-4 py-3 text-mint">{tr(String(form.ok))}</p>{/if}

<section class="{PANEL} mb-6 flex flex-wrap items-center gap-x-8 gap-y-4 p-5 sm:p-6" aria-label={tr('Versionen')}>
	<div>
		<div class="text-sm text-muted">{tr('Installiert')}</div>
		<div class="font-mono text-2xl font-semibold">{data.current}</div>
	</div>
	<div>
		<div class="text-sm text-muted">{tr('Neueste')}{data.settings.channel === 'beta' ? tr(' (inkl. Vorabversionen)') : ''}</div>
		<div class="font-mono text-2xl font-semibold {data.available ? 'text-glow' : ''}">{data.latest || '–'}</div>
	</div>
	<div class="ml-auto flex flex-col items-end gap-1">
		<form method="POST" action="?/check" use:enhance={() => ((busy = 'check'), done)}>
			<button class={BTN} disabled={busy === 'check'}>{busy === 'check' ? tr('Prüfe …') : tr('Jetzt prüfen')}</button>
		</form>
		<span class={HINT}>{tr('Zuletzt geprüft:')} {when(data.checked)}</span>
	</div>
	{#if data.error}<p class="w-full rounded-xl bg-amber-300/10 px-3 py-2 text-sm text-amber-100">{tr('Letzte Prüfung:')} {tr(data.error ?? '')}</p>{/if}
</section>

{#if active}
	<section class="{PANEL} mb-6 border-glow/50 p-5 sm:p-6" role="status" aria-live="polite">
		<div class="flex items-center gap-3 text-lg font-semibold">
			<span class="h-5 w-5 animate-spin rounded-full border-2 border-glow border-t-transparent" aria-hidden="true"></span>
			{tr('Update auf')} {target || status?.version || data.latest} {tr('läuft')}
		</div>
		<p class="mt-2 text-sm">
			{offline ? tr('ViuCore startet gerade neu …') : status?.state === 'läuft' ? status.text : tr('Warte auf den Update-Helfer …')}
		</p>
		<p class="mt-1 {HINT}">{tr('Die Seite lädt von selbst neu, sobald die neue Version läuft. Tablets verbinden sich danach automatisch wieder.')}</p>
	</section>
{:else if status && status.state !== 'läuft' && status.at > Date.now() - 7 * 86400_000}
	<p class="mb-6 rounded-2xl px-4 py-3 text-sm {RESULT[status.state] ?? 'bg-white/5'}">
		<b>{tr('Letztes Update (')}{when(status.at)}):</b>
		{status.text}
	</p>
{/if}

{#if data.available && !active}
	<section class="{PANEL} mb-6 overflow-hidden" aria-labelledby="h-new">
		<div class="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 bg-glow/[.07] p-5 sm:p-6">
			<div>
				<h2 id="h-new" class="text-xl font-semibold">ViuCore {data.latest} {tr('ist verfügbar')}</h2>
				<p class="text-sm text-muted">
					{data.releases.length > 1 ? tr('{length} neue Versionen seit {current}', { length: data.releases.length, current: data.current }) : tr('Aktualisierung von {current}', { current: data.current })} {tr('· Tablet-Apps werden danach automatisch mit aktualisiert')}
				</p>
			</div>
			{#if data.helper.present}
				<form method="POST" action="?/install" use:enhance={({ cancel }) => { if (!confirm(tr('Jetzt auf ViuCore {latest} aktualisieren? ViuCore ist dabei etwa eine Minute nicht erreichbar.', { latest: data.latest }))) return cancel(); busy = 'install'; return done; }}>
					<input type="hidden" name="version" value={data.latest} />
					<button class={BTN_PRIMARY} disabled={busy === 'install'}>{tr('Jetzt aktualisieren')}</button>
				</form>
			{/if}
		</div>
		{#if !data.helper.present}
			<div class="border-b border-white/10 p-5 text-sm sm:px-6">
				<p class="font-medium text-amber-100">{tr('Der Update-Helfer läuft nicht – dann bitte von Hand aktualisieren:')}</p>
				<pre class="mt-2 overflow-x-auto rounded-xl bg-black/40 p-3 font-mono text-xs">cd ~/viucore && docker compose pull && docker compose up -d</pre>
				<p class="mt-2 {HINT}">{tr('Mit der aktuellen compose.yaml läuft der Helfer mit, dann geht es hier per Klick.')}</p>
			</div>
		{/if}
		<div class="divide-y divide-white/[.07]">
			{#each data.releases as r (r.version)}
				<article class="p-5 sm:px-6">
					<h3 class="flex flex-wrap items-baseline gap-x-3 font-semibold">
						<span class="font-mono text-glow">{r.version}</span>
						{#if r.name && r.name !== r.version && r.name !== 'v' + r.version}<span>{r.name}</span>{/if}
						{#if r.pre}<span class="rounded-full bg-amber-300/15 px-2 py-0.5 text-xs text-amber-100">{tr('Vorabversion')}</span>{/if}
						<span class="text-xs font-normal text-muted">{day(r.date)}</span>
					</h3>
					<!-- eigener, sicherer Markdown-Umwandler (#lib/markdown.ts) -->
					<!-- eslint-disable-next-line svelte/no-at-html-tags -->
					<div class="changelog mt-2 text-sm">{@html r.html || tr('<p>Keine Beschreibung.</p>')}</div>
				</article>
			{/each}
		</div>
	</section>
{:else if !active && data.latest}
	<section class="{PANEL} mb-6 p-5 sm:p-6" aria-labelledby="h-cur">
		<h2 id="h-cur" class="text-lg font-semibold">{tr('Auf dem neuesten Stand')}</h2>
		{#each data.releases as r (r.version)}
			<p class="mt-1 text-sm text-muted">{tr('Änderungen in')} {r.version}{r.date ? ` vom ${day(r.date)}` : ''}:</p>
			<!-- eslint-disable-next-line svelte/no-at-html-tags -->
			<div class="changelog mt-2 text-sm">{@html r.html || tr('<p>Keine Beschreibung.</p>')}</div>
		{/each}
	</section>
{/if}

<form method="POST" action="?/settings" use:enhance={() => ((busy = 'settings'), async (r) => {
		await done(r);
		token = '';
		removeToken = false;
	})} class="{PANEL} grid gap-4 p-5 sm:p-6">
	<h2 class="text-lg font-semibold">{tr('Einstellungen')}</h2>
	<label class="flex items-center gap-2"><input type="checkbox" name="auto" value="ja" bind:checked={auto} class="rounded border-white/30 bg-white/5 text-glow" />{tr('Automatisch nach neuen Versionen sehen (alle 6 Stunden)')}</label>
	<label class="{LABEL} max-w-sm">
		<span class={LABEL_TEXT}>{tr('Welche Versionen?')}</span>
		<select name="channel" bind:value={channel} class={SELECT}><option value="stable">{tr('Nur stabile Versionen')}</option><option value="beta">{tr('Auch Vorabversionen (Beta)')}</option></select>
	</label>
	<fieldset class="grid gap-4 rounded-2xl border border-white/10 p-4">
		<legend class="px-1 text-sm font-medium">{tr('Update-Quelle')}</legend>
		<label class={LABEL}>
			<span class={LABEL_TEXT}>{tr('Image')}</span>
			<input name="image" bind:value={image} required class="{FIELD} font-mono" placeholder={data.defaultImage} />
		</label>
		<div class="grid gap-4 sm:grid-cols-2">
			<label class={LABEL}><span class={LABEL_TEXT}>{tr('Benutzer (nur private Quelle)')}</span><input name="user" bind:value={user} autocomplete="off" class={FIELD} placeholder={tr('GitHub-Benutzername')} /></label>
			<label class={LABEL}>
				<span class={LABEL_TEXT}>{tr('Token')} {data.hasToken ? tr('(gespeichert)') : ''}</span>
				<input name="token" type="password" bind:value={token} autocomplete="new-password" class={FIELD} placeholder={data.hasToken ? tr('•••••• – leer lassen = unverändert') : tr('Token mit read:packages')} />
			</label>
		</div>
		{#if data.hasToken}<label class="flex items-center gap-2 text-sm"><input type="checkbox" name="removeToken" value="ja" bind:checked={removeToken} class="rounded border-white/30 bg-white/5 text-glow" />{tr('Token löschen')}</label>{/if}
		<p class={HINT}>
			{tr('Bei ghcr.io: GitHub → Settings → Developer settings →')} <b>{tr('Personal access tokens (classic)')}</b>{tr(', nur Recht')} <b>{tr('read:packages')}</b>{tr('. Der Token wird verschlüsselt übertragen, nur für Updates genutzt und landet nur in Sicherungen „mit Zugangsdaten“.')}
		</p>
	</fieldset>
	<p class={HINT}>
		{tr('Updates werden nie von selbst eingespielt – nur angeboten (in der Übersicht und auf Wunsch per E-Mail). Vor jedem Update entsteht eine Sicherung; startet die neue Version nicht sauber, kehrt der Helfer automatisch zur alten zurück.')}
	</p>
	<div><button class={BTN_PRIMARY} disabled={busy === 'settings'}>{tr('Speichern')}</button></div>
</form>

<section id="statistik" class="{PANEL} mt-6 grid gap-4 p-5 sm:p-6" aria-labelledby="h-stat">
	<div class="flex flex-wrap items-start justify-between gap-3">
		<div class="min-w-0 flex-1">
			<h2 id="h-stat" class="text-lg font-semibold">{tr('Anonyme Nutzungsstatistik')}</h2>
		</div>
		<span class="rounded-full px-3 py-1 text-sm font-medium {st.teilen === true ? 'bg-mint/15 text-mint' : 'bg-white/[.07] text-muted'}">
			{st.aus ? tr('abgeschaltet') : st.teilen === true ? tr('eingeschaltet') : st.teilen === false ? tr('ausgeschaltet') : tr('noch nicht entschieden')}
		</span>
		<p class="w-full text-sm text-muted">{tr('Hilft zu sehen, wie viele Installationen es gibt und auf welchen Tablets ViuCore läuft. Keine Namen, keine Daten aus deinem Zuhause, keine IP-Adressen.')}</p>
	</div>
	{#if st.aus}
		<p class={HINT}>{tr('Per Umgebungsvariable VIUCORE_STATS_URL=aus komplett abgeschaltet – es wird nichts gesendet, auch keine Versionsabfrage.')}</p>
	{:else}
		<form method="POST" action="?/statistik" use:enhance={() => ((busy = 'statistik'), done)} class="flex flex-wrap gap-3">
			{#if st.teilen === true}
				<button name="teilen" value="nein" class={BTN} disabled={busy === 'statistik'}>{tr('Ausschalten und Daten löschen')}</button>
			{:else}
				<button name="teilen" value="ja" class={BTN} disabled={busy === 'statistik'}>{tr('Ja, anonym teilen')}</button>
				{#if st.teilen === null}<button name="teilen" value="nein" class={BTN} disabled={busy === 'statistik'}>{tr('Nein danke')}</button>{/if}
			{/if}
		</form>
		{#if st.teilen === true}<p class={HINT}>{tr('Zuletzt gesendet:')} {when(st.letzterBericht)}{st.fehler ? ' · ' + tr(st.fehler) : ''}</p>{/if}
		<details class="rounded-2xl border border-white/10 p-4 text-sm">
			<summary class="cursor-pointer font-medium">{tr('Was wird gesendet?')}</summary>
			<p class="mt-3">
				<b>{tr('Immer (für die Update-Prüfung, ohne Kennung):')}</b>
				{tr('einmal am Tag Version, Update-Kanal und Prozessor-Art an')} <span class="font-mono break-all">{st.url}</span>.
				{tr('Daraus entsteht nur eine grobe Gesamtzahl.')}
			</p>
			<p class="mt-1 font-mono text-xs break-all text-muted">GET {st.versionsUrl}</p>
			<p class="mt-3"><b>{tr('Nur wenn eingeschaltet, einmal am Tag – genau dieser Inhalt:')}</b></p>
			<pre class="mt-2 max-h-80 overflow-auto rounded-xl bg-black/40 p-3 font-mono text-xs">{JSON.stringify(st.vorschau, null, 2)}</pre>
			<p class="mt-2 {HINT}"><a href="/lizenz?tab=datenschutz" class="underline underline-offset-2">{tr('Datenschutzhinweise')}</a> · {tr('Die Kennung ist zufällig und wird beim Ausschalten hier gelöscht; der Statistikdienst löscht dann auch den Eintrag. Ganz abschalten (auch die Versionsabfrage): Umgebungsvariable VIUCORE_STATS_URL=aus.')}</p>
		</details>
	{/if}
</section>

<style>
	.changelog :global(h4) {
		margin: 0.75rem 0 0.25rem;
		font-weight: 600;
	}
	.changelog :global(ul) {
		list-style: disc;
		padding-left: 1.25rem;
	}
	.changelog :global(li) {
		margin: 0.15rem 0;
	}
	.changelog :global(p) {
		margin: 0.35rem 0;
	}
	.changelog :global(code) {
		border-radius: 0.35rem;
		background: rgb(255 255 255 / 0.08);
		padding: 0 0.3rem;
		font-family: var(--font-mono, monospace);
	}
	.changelog :global(a) {
		color: var(--color-glow);
		text-decoration: underline;
	}
</style>
