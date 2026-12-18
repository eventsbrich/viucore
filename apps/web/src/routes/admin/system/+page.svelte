<script lang="ts">
	import { t as tr } from '#lib/i18n.svelte.ts';
	import { enhance } from '$app/forms';
	import type { PageProps } from './$types';
	import Head from '#lib/admin/Head.svelte';
	import Hardware from './Hardware.svelte';
	import Systeme from './Systeme.svelte';
	import { PANEL, FIELD, BTN, BTN_PRIMARY, LABEL, LABEL_TEXT, HINT } from '#lib/admin/ui.ts';

	let { data, form }: PageProps = $props();
	// svelte-ignore state_referenced_locally
	let name = $state(data.name);
	const mb = (n: number) => (n < 1048576 ? tr('{p0} KB', { p0: Math.max(0, Math.round(n / 1024)) }) : `${(n / 1048576).toFixed(1).replace('.', ',')} MB`);
	let rows = $derived([
		['ViuCore', data.info.version],
		[tr('Tablet-App'), data.info.app],
		[tr('Node.js'), data.info.node],
		[tr('System'), data.info.system],
		[tr('Läuft seit'), data.info.uptime],
		[tr('Arbeitsspeicher'), data.info.memory],
		[tr('Zeitzone'), data.info.tz],
		[tr('Datenordner'), data.info.data]
	]);
</script>

<Head title={tr('System')} desc="Name, Versionen, Hardware und Speicher dieser ViuCore-Installation." />

{#if form?.error}<p role="alert" class="mb-5 rounded-2xl bg-red-400/10 px-4 py-3 text-red-100">{tr(form.error ?? '')}</p>{/if}
{#if form && 'ok' in form && form.ok}<p role="status" class="mb-5 rounded-2xl bg-mint/10 px-4 py-3 text-mint">{tr(String(form.ok))}</p>{/if}

<section class="{PANEL} mb-6 p-5 sm:p-6" aria-labelledby="h-name">
	<h2 id="h-name" class="text-lg font-semibold">{tr('Name der Installation')}</h2>
	<form method="POST" action="?/name" use:enhance={() => ({ update }) => update({ reset: false })} class="mt-4 flex flex-wrap items-end gap-3">
		<label class="{LABEL} min-w-64 flex-1">
			<span class={LABEL_TEXT}>{tr('Erscheint in der Verwaltung und in E-Mails')}</span>
			<input name="name" bind:value={name} required minlength="2" maxlength="40" placeholder={tr('z. B. ViuCore Brich')} class={FIELD} />
		</label>
		<button class="{BTN_PRIMARY} h-[42px]">{tr('Speichern')}</button>
	</form>
</section>

<Hardware />

<Systeme systeme={data.systeme} erkannt={data.erkannt} live={data.sysLive} />

<div class="grid gap-6 md:grid-cols-2">
	<section class="{PANEL} p-5 sm:p-6" aria-labelledby="h-info">
		<h2 id="h-info" class="text-lg font-semibold">{tr('Versionen')}</h2>
		<dl class="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
			{#each rows as [k, v] (k)}
				<dt class="text-muted">{k}</dt>
				<dd class="min-w-0 truncate font-mono">{v}</dd>
			{/each}
		</dl>
	</section>

	<section class="{PANEL} p-5 sm:p-6" aria-labelledby="h-size">
		<h2 id="h-size" class="text-lg font-semibold">{tr('Speicher')}</h2>
		<dl class="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
			<dt class="text-muted">{tr('Datenbank')}</dt><dd class="font-mono">{mb(data.sizes.db)}</dd>
			<dt class="text-muted">{tr('Sicherungen')}</dt><dd class="font-mono">{mb(data.sizes.backups)}</dd>
			<dt class="text-muted">{tr('Schriften')}</dt><dd class="font-mono">{mb(data.sizes.fonts)}</dd>
			<dt class="text-muted">{tr('Datenordner gesamt')}</dt><dd class="font-mono">{mb(data.sizes.total)}</dd>
		</dl>
		<div class="mt-5 border-t border-white/10 pt-4">
			<form method="POST" action="?/restart" use:enhance={({ cancel }) => { if (!confirm(tr('ViuCore jetzt neu starten? Tablets verbinden sich danach selbst wieder.'))) cancel(); }}>
				<button class={BTN} disabled={!data.canRestart}>{tr('ViuCore neu starten')}</button>
			</form>
			<p class="mt-2 {HINT}">{data.canRestart ? tr('Der Container startet automatisch wieder.') : tr('Nur im Docker-Betrieb verfügbar.')} {tr('Updates von ViuCore kommen über ein neues Docker-Image.')}</p>
		</div>
	</section>
</div>
