<script lang="ts">
	import { t as tr } from '#lib/i18n.svelte.ts';
	import { enhance } from '$app/forms';
	import type { PageProps } from './$types';
	import Head from '#lib/admin/Head.svelte';
	import { PANEL, BTN, BTN_PRIMARY, BTN_DANGER, HINT } from '#lib/admin/ui.ts';

	let { data, form }: PageProps = $props();
	let busy = $state(false);
	let copied = $state('');
	let token = $derived(form && 'token' in form ? (form.token as string) : '');
	let shownToken = $derived(token || tr('DEIN_TOKEN'));
	let url = $derived(`${data.origin}/mcp`);
	let cmdCode = $derived(tr('claude mcp add --transport http viucore {url} --header "Authorization: Bearer {shownToken}"', { url, shownToken }));
	let cmdDesktop = $derived(
		JSON.stringify({ mcpServers: { viucore: { command: 'npx', args: ['-y', 'mcp-remote', url, '--allow-http', '--header', tr('Authorization: Bearer {shownToken}', { shownToken })] } } }, null, 2)
	);
	async function copy(text: string, what: string) {
		try {
			await navigator.clipboard.writeText(text);
		} catch {
			const t = document.createElement('textarea');
			t.value = text;
			document.body.append(t);
			t.select();
			document.execCommand('copy');
			t.remove();
		}
		copied = what;
		setTimeout(() => (copied = ''), 2000);
	}
	const done = (r: { update: (o?: { reset?: boolean }) => Promise<void> }) => r.update({ reset: false }).finally(() => (busy = false));
	const TOOLS = [
		['viucore_overview', tr('Seiten und Tablets abfragen')],
		['show_page', tr('Seite auf einem Tablet zeigen')],
		['show_message', tr('Nachricht groß einblenden')],
		['find_entities / get_state', tr('Geräte suchen und abfragen')],
		['call_service', tr('Licht, Rollos, Heizung … schalten (Schlösser/Alarm gesperrt)')],
		['ask_home_assistant', tr('Satz an Home Assistant Assist')],
		['announce_alexa', tr('Durchsage auf einem Echo')]
	];
	const claude = $derived(data.agents.find((a) => /claude|anthropic/i.test(a.id + a.name)));
</script>

<Head title={tr('Sprache & KI')} desc="Claude und andere KI-Programme mit ViuCore verbinden, Sprachassistent und Alexa einrichten." />

{#if form && 'ok' in form && form.ok}<p role="status" class="mb-5 rounded-2xl bg-mint/10 px-4 py-3 text-mint">{tr(String(form.ok))}</p>{/if}

<section class="{PANEL} mb-6 grid gap-4 p-5 sm:p-6" aria-labelledby="h-mcp">
	<div class="flex flex-wrap items-center justify-between gap-3">
		<div>
			<h2 id="h-mcp" class="text-lg font-semibold">{tr('Claude über MCP')}</h2>
			<p class="text-sm text-muted">{tr('Claude (Code oder Desktop) kann ViuCore dann direkt steuern: Seiten auf Tablets zeigen, Nachrichten einblenden, Geräte schalten.')}</p>
		</div>
		<span class="rounded-full px-3 py-1 text-sm {data.mcp.enabled ? 'bg-mint/15 text-mint' : 'bg-white/10 text-muted'}">{data.mcp.enabled ? tr('Aktiv') : tr('Aus')}</span>
	</div>

	{#if token}
		<div class="rounded-2xl border border-glow/40 bg-glow/[.07] p-4">
			<p class="text-sm font-semibold text-glow">{tr('Dein Token – wird nur jetzt angezeigt')}</p>
			<div class="mt-2 flex flex-wrap items-center gap-2">
				<code class="min-w-0 flex-1 rounded-lg bg-black/30 px-3 py-2 font-mono text-sm break-all">{token}</code>
				<button type="button" class={BTN} onclick={() => copy(token, 'token')}>{copied === 'token' ? tr('Kopiert ✓') : tr('Kopieren')}</button>
			</div>
			<p class="mt-2 {HINT}">{tr('Gut aufheben – ViuCore speichert nur einen Fingerabdruck davon. Wer das Token hat, kann deine Geräte schalten.')}</p>
		</div>
	{/if}

	<div class="flex flex-wrap gap-2">
		<form method="POST" action="?/token" use:enhance={() => ((busy = true), done)}>
			<button class={BTN_PRIMARY} disabled={busy}>{data.mcp.enabled ? tr('Neues Token erzeugen') : tr('MCP einschalten')}</button>
		</form>
		{#if data.mcp.enabled}
			<form method="POST" action="?/revoke" use:enhance={() => ((busy = true), done)}>
				<button class={BTN_DANGER} disabled={busy}>{tr('Zugang widerrufen')}</button>
			</form>
		{/if}
	</div>
	{#if data.mcp.enabled && !token}
		<p class={HINT}>{tr('Token erzeugt am')} {new Date(data.mcp.created ?? '').toLocaleString('de-DE')}{data.mcp.lastUsed ? tr(' · zuletzt benutzt {p0}', { p0: new Date(data.mcp.lastUsed).toLocaleString('de-DE') }) : tr(' · noch nicht benutzt')}{tr('. Ein neues Token ersetzt das alte.')}</p>
	{/if}

	<div class="grid gap-4 lg:grid-cols-2">
		<div class="grid content-start gap-2">
			<h3 class="font-semibold">{tr('Claude Code')}</h3>
			<p class={HINT}>{tr('Im Terminal ausführen:')}</p>
			<pre class="overflow-x-auto rounded-xl bg-black/30 p-3 font-mono text-xs leading-relaxed whitespace-pre-wrap">{cmdCode}</pre>
			<div><button type="button" class={BTN} onclick={() => copy(cmdCode, 'code')}>{copied === 'code' ? tr('Kopiert ✓') : tr('Befehl kopieren')}</button></div>
		</div>
		<div class="grid content-start gap-2">
			<h3 class="font-semibold">{tr('Claude Desktop')}</h3>
			<p class={HINT}>{tr('In')} <code>{tr('claude_desktop_config.json')}</code> {tr('eintragen (braucht Node.js), dann Claude neu starten:')}</p>
			<pre class="overflow-x-auto rounded-xl bg-black/30 p-3 font-mono text-xs leading-relaxed">{cmdDesktop}</pre>
			<div><button type="button" class={BTN} onclick={() => copy(cmdDesktop, 'desktop')}>{copied === 'desktop' ? tr('Kopiert ✓') : tr('Eintrag kopieren')}</button></div>
		</div>
	</div>
	{#if !token}<p class={HINT}>{tr('Statt')} <code>{tr('DEIN_TOKEN')}</code> {tr('das Token einsetzen – oder ein neues erzeugen, dann stehen die Befehle hier fertig.')}</p>{/if}

	<details class="rounded-xl bg-white/[.03] p-3">
		<summary class="cursor-pointer text-sm font-medium">{tr('Was Claude damit kann')}</summary>
		<ul class="mt-2 grid gap-1 text-sm">
			{#each TOOLS as [n, t] (n)}<li><code class="text-glow">{n}</code> <span class="text-muted">– {t}</span></li>{/each}
		</ul>
		<p class="mt-2 {HINT}">{tr('Beispiel: „Zeig auf dem Küchentablet die Grill-Seite“ oder „Blende auf allen Tablets ‚Essen ist fertig‘ ein“.')}</p>
	</details>
</section>

<div class="grid gap-6 lg:grid-cols-2">
	<section class="{PANEL} grid content-start gap-3 p-5 sm:p-6" aria-labelledby="h-assist">
		<h2 id="h-assist" class="text-lg font-semibold">{tr('Sprachassistent am Tablet')}</h2>
		<p class="text-sm text-muted">{tr('Das Widget „Sprachassistent“ schickt Fragen an Home Assistant Assist. Mit Claude als Gesprächsagent versteht es freie Sätze.')}</p>
		<div class="grid gap-1.5 text-sm">
			<div class="font-medium">{tr('Gesprächsagenten in Home Assistant')}</div>
			{#each data.agents as a (a.id)}
				<div class="flex items-center gap-2"><span class="h-2 w-2 rounded-full bg-mint"></span><code>{a.id}</code><span class="text-muted">{a.name}</span></div>
			{:else}
				<div class="text-muted">{tr('Keine gefunden – ist Home Assistant verbunden?')}</div>
			{/each}
		</div>
		{#if !claude}
			<p class="rounded-xl bg-white/[.04] p-3 text-sm">
				<b>{tr('Claude fehlt noch:')}</b> In Home Assistant unter Einstellungen → Geräte & Dienste → „Anthropic“ hinzufügen (API-Schlüssel von console.anthropic.com), „Home Assistant steuern“ erlauben. Danach erscheint Claude hier und im Widget als Agent.
			</p>
		{/if}
		<p class={HINT}>{tr('Mikrofon: Browser erlauben es nur über HTTPS (oder localhost). Über http://… im Heimnetz geht Tippen und Antippen der Vorschläge; vorgelesen wird trotzdem.')}</p>
	</section>

	<section class="{PANEL} grid content-start gap-3 p-5 sm:p-6" aria-labelledby="h-alexa">
		<h2 id="h-alexa" class="text-lg font-semibold">{tr('Alexa')}</h2>
		<p class="text-sm text-muted">{tr('Das Widget „Alexa“ zeigt Musik, Wecker und Timer eines Echos und macht Durchsagen.')}</p>
		{#if data.echos.length}
			<div class="grid gap-1 text-sm">{#each data.echos as e (e)}<div class="flex items-center gap-2"><span class="h-2 w-2 rounded-full bg-mint"></span><code>{e}</code></div>{/each}</div>
		{:else}
			<p class="rounded-xl bg-white/[.04] p-3 text-sm"><b>{tr('Noch keine Echos gefunden.')}</b> {tr('In Home Assistant über HACS „Alexa Media Player“ installieren und mit dem Amazon-Konto verbinden. Die Echos erscheinen dann als')} <code>{tr('media_player.…')}</code>{tr(', Wecker und Timer als')} <code>{tr('sensor.…_next_alarm')}</code> / <code>{tr('_next_timer')}</code>.</p>
		{/if}
		<h3 class="mt-2 font-semibold">{tr('Fahrzeuge')}</h3>
		<p class="text-sm text-muted">{tr('Das Widget „Fahrzeug“ passt zu „Volkswagen Connect“ (VW ID.) und „FordPass“. Im Editor „Suchbegriff“ eintragen (z. B.')} <code>{tr('id7')}</code> {tr('oder')} <code>{tr('fordpass')}</code>{tr(') und „Automatisch zuordnen“ tippen.')}</p>
	</section>
</div>
