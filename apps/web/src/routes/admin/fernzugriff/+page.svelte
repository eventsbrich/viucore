<script lang="ts">
	import { t as tr } from '#lib/i18n.svelte.ts';
	import { onMount, untrack } from 'svelte';
	import { enhance } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import type { PageProps } from './$types';
	import Head from '#lib/admin/Head.svelte';
	import { PANEL, FIELD, SELECT, BTN, BTN_PRIMARY, BTN_DANGER, LABEL, LABEL_TEXT, HINT } from '#lib/admin/ui.ts';

	let { data, form }: PageProps = $props();
	let s = $state({ ...untrack(() => data.settings) });
	let name = $state('');
	let busy = $state('');
	const msg = (sc: string) => (form && 'scope' in form && form.scope === sc ? (form as { ok?: string; error?: string }) : null);
	let created = $derived(form && 'config' in form ? (form as { config: string; qr: string; file: string; ok: string }) : null);
	let ip = $derived(form && 'ip' in form ? String(form.ip) : '');
	// CGNAT (z. B. Starlink, manche Kabel-/LTE-Anschlüsse): 100.64.0.0/10 ist von außen nicht erreichbar
	let cgnat = $derived(/^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./.test(ip));
	const run = (n: string, reset?: () => void) => () => {
		busy = n;
		return ({ result, update }: { result: { type: string }; update: (o?: { reset?: boolean }) => Promise<void> }) => {
			if (result.type === 'success') reset?.();
			return update({ reset: false }).finally(() => (busy = ''));
		};
	};
	const ago = (t: number) => {
		if (!t) return tr('noch nie verbunden');
		const m = Math.round((Date.now() - t) / 60000);
		return m < 1 ? tr('gerade eben') : m < 60 ? tr('vor {m} Min', { m }) : m < 2880 ? tr('vor {p0} Std', { p0: Math.round(m / 60) }) : tr('vor {p0} Tagen', { p0: Math.round(m / 1440) });
	};
	const mb = (n: number) => (n < 1048576 ? tr('{p0} KB', { p0: Math.round(n / 1024) }) : `${(n / 1048576).toFixed(1).replace('.', ',')} MB`);
	const download = (text: string, file: string) => {
		const a = document.createElement('a');
		a.href = URL.createObjectURL(new Blob([text], { type: 'text/plain' }));
		a.download = `${file}.conf`;
		a.click();
		URL.revokeObjectURL(a.href);
	};
	onMount(() => {
		const t = setInterval(() => invalidateAll(), 10_000);
		return () => clearInterval(t);
	});
	let stateText = $derived(
		!data.status.agent
			? tr('Helfer läuft nicht – ViuCore braucht das neue Docker-Image mit NET_ADMIN (compose.yaml).')
			: data.status.state === 'ok'
				? tr('Tunnel aktiv · ViuCore im Tunnel: http://{tunnelAddress}:8080', { tunnelAddress: data.status.tunnelAddress })
				: data.status.state === 'aus' || !data.status.state
					? tr('Ausgeschaltet')
					: data.status.state
	);
</script>

{#snippet note(m: { ok?: string; error?: string } | null)}
	{#if m?.error}<p role="alert" class="rounded-xl bg-red-400/10 px-3 py-2 text-sm text-red-100">{tr(m.error ?? '')}</p>{/if}
	{#if m?.ok}<p role="status" class="rounded-xl bg-mint/10 px-3 py-2 text-sm text-mint">{m.ok}</p>{/if}
{/snippet}

<Head title={tr('Fernzugriff')} desc="Von unterwegs per WireGuard auf ViuCore – verschlüsselt, ohne Cloud. Geräte bekommen einen eigenen Schlüssel per QR-Code." />

<section class="{PANEL} mb-6 p-5 sm:p-6" aria-labelledby="h-st">
	<h2 id="h-st" class="text-sm text-muted">{tr('Zustand')}</h2>
	<div class="mt-1 flex items-center gap-2 text-lg font-semibold">
		<span class="h-3 w-3 rounded-full {data.status.up ? 'bg-mint shadow-[0_0_12px_#8ff0c4]' : data.status.agent ? 'bg-white/30' : 'bg-red-400'}" aria-hidden="true"></span>
		{stateText}
	</div>
</section>

<form method="POST" action="?/save" use:enhance={run('save')} class="{PANEL} mb-6 grid gap-4 p-5 sm:p-6">
	<div class="flex flex-wrap items-center justify-between gap-3">
		<h2 class="text-lg font-semibold">{tr('Einstellungen')}</h2>
		<label class="flex items-center gap-2 font-medium"><input type="checkbox" name="enabled" value="ja" bind:checked={s.enabled} class="rounded border-white/30 bg-white/5 text-glow" />{tr('Fernzugriff an')}</label>
	</div>
	{@render note(msg('save'))}
	<div class="grid gap-4 sm:grid-cols-[1fr_130px]">
		<label class={LABEL}>
			<span class={LABEL_TEXT}>{tr('Öffentliche Adresse (DynDNS oder IP)')}</span>
			<input name="endpoint" bind:value={s.endpoint} placeholder={tr('z. B. meinzuhause.ddns.net')} class="{FIELD} font-mono" />
		</label>
		<label class={LABEL}><span class={LABEL_TEXT}>{tr('UDP-Port')}</span><input name="port" type="number" bind:value={s.port} min="1" max="65535" class="{FIELD} font-mono" /></label>
	</div>
	<div class="flex flex-wrap items-center gap-3 text-sm">
		<button type="submit" formaction="?/ip" formnovalidate class={BTN} disabled={busy === 'save'}>{tr('Meine öffentliche IP ermitteln')}</button>
		{#if ip}<span class="font-mono">{ip}</span>{#if !cgnat}<button type="button" class="text-glow underline" onclick={() => (s.endpoint = ip)}>{tr('übernehmen')}</button>{/if}{/if}
		{@render note(msg('ip'))}
	</div>
	{#if cgnat}
		<p role="alert" class="rounded-xl bg-amber-300/10 px-3 py-2 text-sm text-amber-100">
			{tr('Diese Adresse (')}{ip}{tr(') ist eine geteilte Provider-Adresse (CGNAT, typisch bei Starlink). Von außen kommt man so nicht herein – dann braucht es einen Umweg über einen eigenen Server mit fester IP oder eine öffentliche IPv4 vom Anbieter.')}
		</p>
	{/if}
	<div class="grid gap-4 sm:grid-cols-3">
		<label class={LABEL}>
			<span class={LABEL_TEXT}>{tr('Was ist erreichbar?')}</span>
			<select name="mode" bind:value={s.mode} class={SELECT}><option value="viucore">{tr('Nur ViuCore')}</option><option value="heimnetz">{tr('Das ganze Heimnetz')}</option></select>
		</label>
		<label class={LABEL}><span class={LABEL_TEXT}>{tr('Heimnetz')}</span><input name="lan" bind:value={s.lan} disabled={s.mode !== 'heimnetz'} class="{FIELD} font-mono" /></label>
		<label class={LABEL}><span class={LABEL_TEXT}>{tr('DNS (optional)')}</span><input name="dns" bind:value={s.dns} disabled={s.mode !== 'heimnetz'} placeholder="192.168.178.1" class="{FIELD} font-mono" /></label>
		{#if s.mode !== 'heimnetz'}<input type="hidden" name="lan" value={s.lan} />{/if}
	</div>
	<p class={HINT}>
		{tr('Im Router (z. B. FRITZ!Box → Internet → Freigaben)')} <b>{tr('UDP')} {s.port}</b> {tr('auf diesen Rechner weiterleiten. „Nur ViuCore“ ist am sichersten; mit „Heimnetz“ erreichst du auch Home Assistant und alles andere zu Hause. Änderungen hier gelten für neu angelegte Geräte – bestehende bei Bedarf neu anlegen.')}
	</p>
	<div><button class={BTN_PRIMARY} disabled={busy === 'save'}>{tr('Speichern')}</button></div>
</form>

<section class="{PANEL} p-5 sm:p-6" aria-labelledby="h-peers">
	<h2 id="h-peers" class="text-lg font-semibold">{tr('Geräte')}</h2>
	{@render note(msg('list'))}
	<form method="POST" action="?/add" use:enhance={run('add', () => (name = ''))} class="mt-4 flex flex-wrap items-end gap-3">
		<label class="{LABEL} min-w-56 flex-1"><span class={LABEL_TEXT}>{tr('Neues Gerät')}</span><input name="name" bind:value={name} required minlength="2" maxlength="40" placeholder={tr('z. B. Handy Max')} class={FIELD} /></label>
		<button class="{BTN_PRIMARY} h-[42px]" disabled={busy === 'add'}>{tr('Anlegen')}</button>
	</form>
	{#if msg('add')?.error}<div class="mt-3">{@render note(msg('add'))}</div>{/if}

	{#if created}
		<div class="mt-5 grid gap-5 rounded-2xl border border-glow/50 bg-glow/[.06] p-5 md:grid-cols-[220px_1fr]">
			<div class="h-[220px] w-[220px] overflow-hidden rounded-2xl bg-white p-2">
				<!-- eigenes SVG vom Server (uqr) -->
				<!-- eslint-disable-next-line svelte/no-at-html-tags -->
				{@html created.qr}
			</div>
			<div class="grid content-start gap-3">
				<p class="font-semibold text-mint">{created.ok}</p>
				<p class="text-sm">{tr('In der')} <b>{tr('WireGuard-App')}</b> {tr('auf „+“ → „QR-Code scannen“. Oder die Datei herunterladen und importieren.')}</p>
				<p class="text-sm text-amber-100">{tr('Nur jetzt sichtbar – der private Schlüssel wird nicht gespeichert.')}</p>
				<div><button type="button" class={BTN} onclick={() => download(created.config, created.file)}>{tr('Als .conf herunterladen')}</button></div>
				<details class="text-sm"><summary class="cursor-pointer text-muted">{tr('Konfiguration anzeigen')}</summary><pre class="mt-2 overflow-x-auto rounded-xl bg-black/40 p-3 font-mono text-xs">{created.config}</pre></details>
			</div>
		</div>
	{/if}

	{#if data.status.peers.length}
		<ul class="mt-5 divide-y divide-white/[.07]">
			{#each data.status.peers as p (p.id)}
				<li class="flex flex-wrap items-center gap-x-4 gap-y-1 py-3">
					<span class="h-2.5 w-2.5 rounded-full {p.handshake && Date.now() - p.handshake < 180_000 ? 'bg-mint' : 'bg-white/25'}" aria-hidden="true"></span>
					<div class="min-w-48 flex-1">
						<div class="font-medium">{p.name}</div>
						<div class="text-xs text-muted"><span class="font-mono">{p.address}</span> · {ago(p.handshake)}{p.rx || p.tx ? ` · ↓ ${mb(p.tx)} ↑ ${mb(p.rx)}` : ''}</div>
					</div>
					<form method="POST" action="?/remove" use:enhance={({ cancel }) => { if (!confirm(tr('„{name}“ entfernen? Das Gerät kommt danach nicht mehr hinein.', { name: p.name }))) cancel(); }}>
						<input type="hidden" name="id" value={p.id} /><button class={BTN_DANGER}>{tr('Entfernen')}</button>
					</form>
				</li>
			{/each}
		</ul>
	{:else if !created}
		<p class="mt-3 text-sm text-muted">{tr('Noch keine Geräte.')}</p>
	{/if}
</section>
