<script lang="ts">
	import { t as tr } from '#lib/i18n.svelte.ts';
	import { untrack } from 'svelte';
	import { enhance } from '$app/forms';
	import type { PageProps } from './$types';
	import Head from '#lib/admin/Head.svelte';
	import { PANEL, FIELD, SELECT, BTN, BTN_PRIMARY, LABEL, LABEL_TEXT, HINT } from '#lib/admin/ui.ts';

	let { data, form }: PageProps = $props();
	const init = untrack(() => data);
	let host = $state(init.mail.host);
	let port = $state(init.mail.port);
	let security = $state(init.mail.security);
	let user = $state(init.mail.user);
	let password = $state('');
	let from = $state(init.mail.from);
	let fromName = $state(init.mail.fromName);
	let to = $state(init.myEmail);
	let a = $state({ ...init.alerts });
	let busy = $state('');

	// Übliche Postausgangsserver (Benutzer = E-Mail-Adresse)
	const PRESETS: [string, string, number, 'starttls' | 'ssl'][] = [
		[tr('GMX'), 'mail.gmx.net', 587, 'starttls'],
		[tr('WEB.DE'), 'smtp.web.de', 587, 'starttls'],
		[tr('T-Online'), 'securesmtp.t-online.de', 465, 'ssl'],
		[tr('IONOS'), 'smtp.ionos.de', 587, 'starttls'],
		[tr('Strato'), 'smtp.strato.de', 465, 'ssl'],
		[tr('Gmail'), 'smtp.gmail.com', 587, 'starttls'],
		[tr('Outlook'), 'smtp-mail.outlook.com', 587, 'starttls']
	];
	const preset = (p: (typeof PRESETS)[number]) => {
		host = p[1];
		port = p[2];
		security = p[3];
	};
	const msg = (sc: string) => (form && 'scope' in form && form.scope === sc ? (form as { ok?: string; error?: string }) : null);
	const run = (name: string) => () => {
		busy = name;
		return ({ update }: { update: (o?: { reset?: boolean }) => Promise<void> }) => update({ reset: false }).finally(() => (busy = ''));
	};
	const EVENTS: [keyof typeof a, string][] = [
		['ha', tr('Home Assistant nicht erreichbar')],
		['offline', tr('Tablet offline')],
		['akku', tr('Tablet-Akku unter 20 % ohne Ladekabel')],
		['pending', tr('Neues Tablet wartet auf Kopplung')],
		['hardware', tr('Server: Platte fast voll, RAM knapp, Überlastung oder Hitze')],
		['update', tr('Update bereit (ViuCore oder Tablet-App)')],
		['resolved', tr('Entwarnung, wenn es wieder in Ordnung ist')]
	];
</script>

{#snippet note(m: { ok?: string; error?: string } | null)}
	{#if m?.error}<p role="alert" class="rounded-xl bg-red-400/10 px-3 py-2 text-sm text-red-100">{tr(m.error ?? '')}</p>{/if}
	{#if m?.ok}<p role="status" class="rounded-xl bg-mint/10 px-3 py-2 text-sm text-mint">{m.ok}</p>{/if}
{/snippet}

<Head title={tr('E-Mail')} desc="Für Benachrichtigungen und „Passwort vergessen“. ViuCore verschickt über dein eigenes Postfach.">
	{#snippet actions()}<a class={BTN} href="/admin/email/vorlagen">{tr('Vorlagen bearbeiten')}</a>{/snippet}
</Head>

<form method="POST" action="?/smtp" use:enhance={run('smtp')} class="{PANEL} mb-6 grid gap-4 p-5 sm:p-6">
	<div class="flex flex-wrap items-center justify-between gap-2">
		<h2 class="text-lg font-semibold">{tr('Postausgang (SMTP)')}</h2>
		<span class="flex items-center gap-2 text-sm {data.ready ? 'text-mint' : 'text-muted'}"><span class="h-2 w-2 rounded-full {data.ready ? 'bg-mint' : 'bg-white/30'}"></span>{data.ready ? 'eingerichtet' : tr('noch nicht eingerichtet')}</span>
	</div>
	{@render note(msg('smtp'))}
	<div class="flex flex-wrap gap-1.5" aria-label={tr('Vorlagen')}>
		{#each PRESETS as p (p[0])}<button type="button" onclick={() => preset(p)} class="rounded-full border border-white/15 px-3 py-1 text-sm hover:bg-white/10">{p[0]}</button>{/each}
	</div>
	<div class="grid gap-4 sm:grid-cols-[1fr_110px_170px]">
		<label class={LABEL}><span class={LABEL_TEXT}>{tr('Server')}</span><input name="host" bind:value={host} required placeholder="mail.gmx.net" class="{FIELD} font-mono" /></label>
		<label class={LABEL}><span class={LABEL_TEXT}>{tr('Port')}</span><input name="port" type="number" bind:value={port} required min="1" max="65535" class="{FIELD} font-mono" /></label>
		<label class={LABEL}>
			<span class={LABEL_TEXT}>{tr('Verschlüsselung')}</span>
			<select name="security" bind:value={security} class={SELECT}><option value="starttls">{tr('STARTTLS')}</option><option value="ssl">{tr('SSL/TLS')}</option><option value="keine">{tr('keine')}</option></select>
		</label>
	</div>
	<div class="grid gap-4 sm:grid-cols-2">
		<label class={LABEL}><span class={LABEL_TEXT}>{tr('Benutzer')}</span><input name="user" bind:value={user} autocomplete="off" placeholder={tr('meist die E-Mail-Adresse')} class={FIELD} /></label>
		<label class={LABEL}>
			<span class={LABEL_TEXT}>{tr('Passwort')}</span>
			<input name="password" type="password" bind:value={password} autocomplete="new-password" placeholder={data.hasPassword ? tr('•••••••• (gespeichert – leer lassen)') : tr('App-Passwort des Postfachs')} class={FIELD} />
		</label>
		<label class={LABEL}><span class={LABEL_TEXT}>{tr('Absenderadresse')}</span><input name="from" type="email" bind:value={from} required placeholder={tr('viucore@beispiel.de')} class={FIELD} /></label>
		<label class={LABEL}><span class={LABEL_TEXT}>{tr('Absendername')}</span><input name="fromName" bind:value={fromName} placeholder="ViuCore" class={FIELD} /></label>
	</div>
	<p class={HINT}>Bei Gmail, Outlook & Co. ein „App-Passwort“ verwenden. Das Passwort bleibt auf dem Gerät und wird nie angezeigt; in Sicherungen nur, wenn „mit Zugangsdaten“ gewählt ist.</p>
	<div class="flex flex-wrap items-center gap-3">
		<button class={BTN_PRIMARY} disabled={busy === 'smtp'}>{tr('Speichern')}</button>
		{#if data.hasPassword}<label class="flex items-center gap-2 text-sm text-muted"><input type="checkbox" name="clearPassword" value="ja" class="rounded border-white/30 bg-white/5 text-glow" />{tr('gespeichertes Passwort entfernen')}</label>{/if}
	</div>
</form>

<form method="POST" action="?/test" use:enhance={run('test')} class="{PANEL} mb-6 grid gap-3 p-5 sm:p-6">
	<h2 class="text-lg font-semibold">{tr('Testmail')}</h2>
	{@render note(msg('test'))}
	<div class="flex flex-wrap items-end gap-3">
		<label class="{LABEL} min-w-64 flex-1"><span class={LABEL_TEXT}>{tr('An')}</span><input name="to" type="email" bind:value={to} required placeholder={tr('du@beispiel.de')} class={FIELD} /></label>
		<button class="{BTN} h-[42px]" disabled={!data.ready || busy === 'test'}>{busy === 'test' ? tr('Sende …') : tr('Testmail senden')}</button>
	</div>
</form>

<form method="POST" action="?/alerts" use:enhance={run('alerts')} class="{PANEL} grid gap-4 p-5 sm:p-6">
	<div class="flex flex-wrap items-center justify-between gap-3">
		<h2 class="text-lg font-semibold">{tr('Benachrichtigungen')}</h2>
		<label class="flex items-center gap-2 font-medium"><input type="checkbox" name="enabled" value="ja" bind:checked={a.enabled} class="rounded border-white/30 bg-white/5 text-glow" />{tr('Aktiv')}</label>
	</div>
	{@render note(msg('alerts'))}
	<fieldset class="grid gap-2 sm:grid-cols-2">
		<legend class="sr-only">{tr('Wann melden')}</legend>
		{#each EVENTS as [k, label] (k)}
			<label class="flex items-center gap-2 text-sm {a.enabled ? '' : 'opacity-50'}"><input type="checkbox" name={k} value="ja" bind:checked={a[k] as boolean} class="rounded border-white/30 bg-white/5 text-glow" />{label}</label>
		{/each}
	</fieldset>
	<div class="grid gap-4 sm:grid-cols-[180px_1fr]">
		<label class={LABEL}><span class={LABEL_TEXT}>{tr('Melden nach')}</span>
			<select name="delay" bind:value={a.delay} class={SELECT}>{#each [1, 5, 10, 15, 30, 60] as m (m)}<option value={m}>{m} {tr('Min')}</option>{/each}</select>
		</label>
		<label class={LABEL}><span class={LABEL_TEXT}>{tr('Weitere Empfänger')}</span><input name="extra" bind:value={a.extra} placeholder={tr('bine@beispiel.de, …')} class={FIELD} /></label>
	</div>
	<p class={HINT}>
		{tr('Empfänger: alle Admins mit E-Mail')}{data.recipients.length ? ` (${data.recipients.join(', ')})` : tr(' – noch keiner hat eine hinterlegt (Benutzer & Rollen)')}{tr('. Mehrere Hinweise kommen gesammelt in einer Mail.')}
	</p>
	<div><button class={BTN_PRIMARY} disabled={busy === 'alerts'}>{tr('Speichern')}</button></div>
</form>
