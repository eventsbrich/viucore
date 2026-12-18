<script lang="ts">
	import { t as tr } from '#lib/i18n.svelte.ts';
	import CloudBackup from './CloudBackup.svelte';
	import { enhance } from '$app/forms';
	import { page } from '$app/state';
	import type { PageProps } from './$types';
	import Head from '#lib/admin/Head.svelte';
	import { PANEL, BTN, BTN_PRIMARY, BTN_DANGER, HINT } from '#lib/admin/ui.ts';

	let { data, form }: PageProps = $props();
	let secrets = $state(false);
	let restored = $derived(page.url.searchParams.get('wiederhergestellt') === '1');
	const KIND: Record<string, string> = { auto: tr('Automatisch'), manuell: tr('Von Hand'), vorher: tr('Vor Wiederherstellung'), hochgeladen: tr('Hochgeladen') };
	const kb = (n: number) => (n < 1024 * 1024 ? tr('{p0} KB', { p0: Math.max(1, Math.round(n / 1024)) }) : `${(n / 1048576).toFixed(1).replace('.', ',')} MB`);
	const date = (t: number) => new Date(t).toLocaleString('de-DE', { dateStyle: 'medium', timeStyle: 'short' });
	const keep = () => ({ update }: { update: (o?: { reset?: boolean }) => Promise<void> }) => update({ reset: false });
</script>

<Head title={tr('Sicherung')} desc="Seiten, Tablets, Benutzer und Einstellungen in einer Datei. Automatisch jeden Tag – die letzten 14 bleiben auf dem Gerät." />

{#if form?.error}<p role="alert" class="mb-5 rounded-2xl bg-red-400/10 px-4 py-3 text-red-100">{tr(form.error ?? '')}</p>{/if}
{#if form && 'ok' in form && form.ok}<p role="status" class="mb-5 rounded-2xl bg-mint/10 px-4 py-3 text-mint">{tr(String(form.ok))}</p>{/if}
{#if restored}<p role="status" class="mb-5 rounded-2xl bg-mint/10 px-4 py-3 text-mint">{tr('Wiederhergestellt. Der vorherige Stand liegt unten als „Vor Wiederherstellung“ bereit.')}</p>{/if}

{#if data.check}
	<section class="{PANEL} mb-6 border-glow/50 p-5 sm:p-6" aria-labelledby="h-check">
		<h2 id="h-check" class="text-lg font-semibold">{tr('Hochgeladene Sicherung prüfen')}</h2>
		<p class="mt-2 text-sm text-muted">{tr('vom')} {date(data.check.created)} {tr('· ViuCore')} {data.check.version}</p>
		<ul class="mt-3 flex flex-wrap gap-2 text-sm">
			<li class="rounded-full bg-white/[.06] px-3 py-1">{data.check.pages} {tr('Seiten')}</li>
			<li class="rounded-full bg-white/[.06] px-3 py-1">{data.check.devices} {tr('Tablets')}</li>
			<li class="rounded-full bg-white/[.06] px-3 py-1">{data.check.users} {tr('Benutzer')}</li>
			<li class="rounded-full bg-white/[.06] px-3 py-1">{data.check.secrets ? tr('mit Zugangsdaten') : tr('ohne Zugangsdaten')}</li>
		</ul>
		<p class="mt-3 text-sm text-amber-100">{tr('Beim Wiederherstellen werden Seiten, Tablets, Benutzer und Einstellungen ersetzt. Der jetzige Stand wird vorher automatisch gesichert.')}</p>
		<div class="mt-4 flex flex-wrap gap-2">
			<form method="POST" action="?/restore" use:enhance={({ cancel }) => { if (!confirm(tr('Jetzt wiederherstellen? Der aktuelle Stand wird ersetzt (aber vorher gesichert).'))) cancel(); }}>
				<input type="hidden" name="name" value={data.check.name} />
				<button class={BTN_PRIMARY}>{tr('Wiederherstellen')}</button>
			</form>
			<a href="/admin/sicherung" class={BTN}>{tr('Abbrechen')}</a>
		</div>
	</section>
{/if}

<div class="mb-6 grid gap-4 md:grid-cols-2">
	<section class="{PANEL} p-5 sm:p-6" aria-labelledby="h-dl">
		<h2 id="h-dl" class="text-lg font-semibold">{tr('Herunterladen')}</h2>
		<p class="mt-2 text-sm text-muted">{tr('Für die Ablage auf dem PC oder einen Umzug auf ein anderes Gerät.')}</p>
		<label class="mt-3 flex items-start gap-2 text-sm">
			<input type="checkbox" bind:checked={secrets} class="mt-0.5 rounded border-white/30 bg-white/5 text-glow" />
			<span>{tr('Mit Zugangsdaten (HA-Anmeldung, E-Mail-, GitHub- und WireGuard-Zugang) –')} <b>{tr('die Datei dann sicher aufbewahren')}</b></span>
		</label>
		<div class="mt-4 flex flex-wrap gap-2">
			<a href="/admin/sicherung/download{secrets ? '?geheim=1' : ''}" class={BTN_PRIMARY} data-sveltekit-reload>{tr('Sicherung herunterladen')}</a>
			<form method="POST" action="?/now" use:enhance={keep}><button class={BTN}>{tr('Jetzt auf dem Gerät sichern')}</button></form>
		</div>
	</section>

	<section class="{PANEL} p-5 sm:p-6" aria-labelledby="h-up">
		<h2 id="h-up" class="text-lg font-semibold">{tr('Wiederherstellen aus Datei')}</h2>
		<p class="mt-2 text-sm text-muted">{tr('Die Datei wird zuerst geprüft – erst danach entscheidest du.')}</p>
		<form method="POST" action="?/upload" enctype="multipart/form-data" use:enhance class="mt-4 flex flex-wrap items-center gap-3">
			<input type="file" name="datei" accept=".json,.viucore,application/json" required class="max-w-full text-sm file:mr-3 file:rounded-xl file:border-0 file:bg-white/10 file:px-4 file:py-2.5 file:text-sm file:font-medium file:text-ink hover:file:bg-white/15" />
			<input type="password" name="pass" autocomplete="off" placeholder={tr('Passwort (nur bei .viucore-Dateien)')} class="rounded-xl border-white/15 bg-white/5 text-sm text-ink" />
			<button class={BTN}>{tr('Prüfen')}</button>
		</form>
	</section>
</div>

<section class="{PANEL} p-5 sm:p-6" aria-labelledby="h-files">
	<h2 id="h-files" class="text-lg font-semibold">{tr('Sicherungen auf dem Gerät')}</h2>
	{#if data.files.length}
		<ul class="mt-3 divide-y divide-white/[.07]">
			{#each data.files as f (f.name)}
				<li class="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
					<div class="min-w-48 flex-1">
						<div class="font-medium">{date(f.at)}</div>
						<div class="text-sm text-muted">{KIND[f.kind]} · {kb(f.size)} · {f.when}</div>
					</div>
					<a href="/admin/sicherung/download?datei={encodeURIComponent(f.name)}" class="rounded-lg px-3 py-1.5 text-sm hover:bg-white/10" data-sveltekit-reload>{tr('Herunterladen')}</a>
					<a href="/admin/sicherung?pruefen={encodeURIComponent(f.name)}" class="rounded-lg px-3 py-1.5 text-sm hover:bg-white/10">{tr('Wiederherstellen …')}</a>
					<form method="POST" action="?/remove" use:enhance={({ cancel }) => { if (!confirm(tr('Diese Sicherung löschen?'))) cancel(); return keep(); }}>
						<input type="hidden" name="name" value={f.name} /><button class={BTN_DANGER}>{tr('Löschen')}</button>
					</form>
				</li>
			{/each}
		</ul>
	{:else}
		<p class="mt-2 text-sm text-muted">{tr('Noch keine – die erste automatische Sicherung entsteht kurz nach dem Start.')}</p>
	{/if}
	<p class="mt-3 {HINT}">{tr('Gespeichert im Datenordner unter')} <span class="font-mono">{tr('backups/')}</span>{tr('. Gegen Ausfall der Speicherkarte zusätzlich regelmäßig herunterladen.')}</p>
</section>

<CloudBackup cfg={data.cloud} connected={data.cloudConnected} status={data.cloudStatus} konten={data.konten} />

