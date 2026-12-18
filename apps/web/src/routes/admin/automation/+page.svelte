<script lang="ts">
	import { t as tr } from '#lib/i18n.svelte.ts';
	// Automationen: Node-RED & n8n – Status, API-Token, Webhooks, Beispiel-Flows
	import { enhance } from '$app/forms';
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import type { PageProps } from './$types';
	import Head from '#lib/admin/Head.svelte';
	import { PANEL, BTN, BTN_PRIMARY, BTN_DANGER, FIELD, SELECT, HINT } from '#lib/admin/ui.ts';

	let { data, form }: PageProps = $props();
	let busy = $state(false);
	const done = (r: { update: (o?: { reset?: boolean }) => Promise<void> }) => r.update({ reset: true }).finally(() => (busy = false));
	let origin = $derived(page.url.origin);
	let host = $derived(page.url.hostname);

	// Erreichbarkeit von Node-RED/n8n auf demselben Rechner prüfen (ohne CORS: no-cors reicht für „antwortet“)
	type St = 'pruefe' | 'laeuft' | 'aus';
	let tools = $state<{ id: string; name: string; port: number; st: St }[]>([
		{ id: 'nodered', name: tr('Node-RED'), port: 1880, st: 'pruefe' },
		{ id: 'n8n', name: 'n8n', port: 5678, st: 'pruefe' }
	]);
	onMount(async () => {
		// Erst der Server (klappt auch über HTTPS), sonst – nur über HTTP möglich – der Browser selbst
		const srv: Record<string, boolean> = await data.dienste.catch(() => ({}));
		for (const t of tools)
			if (srv[t.id]) t.st = 'laeuft';
			else if (location.protocol === 'https:') t.st = 'aus';
			else fetch(`http://${host}:${t.port}/`, { mode: 'no-cors', signal: AbortSignal.timeout(4000) })
				.then(() => (t.st = 'laeuft'))
				.catch(() => (t.st = 'aus'));
	});

	let copied = $state('');
	async function copy(key: string, text: string) {
		try {
			await navigator.clipboard.writeText(text);
		} catch {
			const ta = document.createElement('textarea');
			ta.value = text;
			document.body.append(ta);
			ta.select();
			document.execCommand('copy');
			ta.remove();
		}
		copied = key;
		setTimeout(() => (copied = ''), 2000);
	}
	let token = $derived(form && 'token' in form ? (form.token as string) : '');
	let tok = $derived(token || tr('<DEIN-TOKEN>'));

	let curl = $derived(`curl -X POST ${origin}/api/v1/tablets/all/message \\\n  -H "Authorization: Bearer ${tok}" \\\n  -H "Content-Type: application/json" \\\n  -d '{"text":"Essen ist fertig 🍝","seconds":15}'`);
	// Node-RED: Inject → HTTP Request (Nachricht an alle Tablets)
	let nodered = $derived(
		JSON.stringify(
			[
				{ id: 'wd_inject', type: 'inject', name: tr('Test'), props: [{ p: 'payload' }], payload: '{"text":"Hallo aus Node-RED","seconds":10}', payloadType: 'json', x: 140, y: 80, wires: [['wd_http']] },
				{ id: 'wd_http', type: tr('http request'), name: tr('ViuCore: Nachricht'), method: 'POST', ret: 'obj', url: `${origin}/api/v1/tablets/all/message`, headers: [{ keyType: 'other', keyValue: tr('Authorization'), valueType: 'other', valueValue: tr('Bearer {tok}', { tok }) }], x: 360, y: 80, wires: [['wd_debug']] },
				{ id: 'wd_debug', type: 'debug', name: tr('Antwort'), x: 560, y: 80, wires: [] },
				{ id: 'wd_in', type: tr('http in'), name: tr('Von ViuCore'), url: '/viucore', method: 'post', x: 150, y: 160, wires: [['wd_fn', 'wd_debug2']] },
				{ id: 'wd_fn', type: 'function', name: tr('Antwort'), func: 'msg.payload = { message: "Erledigt: " + (msg.payload.label || "") };\nreturn msg;', outputs: 1, x: 350, y: 160, wires: [['wd_out']] },
				{ id: 'wd_out', type: tr('http response'), name: '', statusCode: '', x: 520, y: 160, wires: [] },
				{ id: 'wd_debug2', type: 'debug', name: tr('ViuCore-Knopf'), x: 360, y: 220, wires: [] }
			],
			null,
			1
		)
	);
	// n8n: Webhook (von ViuCore) → Antwort; dazu HTTP-Request-Knoten an ViuCore
	let n8n = $derived(
		JSON.stringify(
			{
				name: 'ViuCore',
				nodes: [
					{ parameters: { httpMethod: 'POST', path: 'viucore', responseMode: 'lastNode', options: {} }, name: tr('Von ViuCore'), type: 'n8n-nodes-base.webhook', typeVersion: 2, position: [0, 0] },
					{
						parameters: { method: 'POST', url: `${origin}/api/v1/tablets/all/message`, sendHeaders: true, headerParameters: { parameters: [{ name: tr('Authorization'), value: tr('Bearer {tok}', { tok }) }] }, sendBody: true, specifyBody: 'json', jsonBody: '={"text":"n8n: {{ $json.body.label }} erledigt","seconds":10}', options: {} },
						name: tr('ViuCore: Nachricht'),
						type: tr('n8n-nodes-base.httpRequest'),
						typeVersion: 4.2,
						position: [260, 0]
					}
				],
				connections: { 'Von ViuCore': { main: [[{ node: tr('ViuCore: Nachricht'), type: 'main', index: 0 }]] } }
			},
			null,
			1
		)
	);
	const date = (s?: string) => (s ? new Date(s).toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short' }) : '–');
</script>

<Head title={tr('Automationen')} desc="Node-RED, n8n und andere Werkzeuge anbinden: Tablets aus Flows steuern und Flows per Knopf vom Tablet starten." />

{#if form && 'error' in form && form.error}<p role="alert" class="mb-5 rounded-2xl bg-red-400/10 px-4 py-3 text-red-100">{tr(form.error ?? '')}</p>{/if}
{#if form && 'ok' in form && form.ok}<p role="status" class="mb-5 rounded-2xl bg-mint/10 px-4 py-3 text-mint">{tr(String(form.ok))}</p>{/if}

<section class="{PANEL} mb-6 grid gap-4 p-5 sm:p-6" aria-labelledby="h-tools">
	<h2 id="h-tools" class="text-lg font-semibold">Node-RED &amp; n8n</h2>
	<div class="grid gap-3 sm:grid-cols-2">
		{#each tools as t (t.id)}
			<div class="flex items-center gap-3 rounded-2xl bg-white/5 p-4">
				<span class="h-3 w-3 shrink-0 rounded-full {t.st === 'laeuft' ? 'bg-mint' : t.st === 'aus' ? 'bg-white/30' : 'animate-pulse bg-glow'}"></span>
				<div class="min-w-0 flex-1">
					<div class="font-medium">{t.name}</div>
					<div class={HINT}>{t.st === 'laeuft' ? tr('läuft auf Port {port}', { port: t.port }) : t.st === 'aus' ? tr('nicht gestartet') : tr('prüfe …')}</div>
				</div>
				{#if t.st === 'laeuft'}<a class={BTN} href="http://{host}:{t.port}/" target="_blank" rel="noopener">{tr('Öffnen')}</a>{/if}
			</div>
		{/each}
	</div>
	<details class="rounded-2xl bg-white/5 p-4 text-sm">
		<summary class="cursor-pointer font-medium">{tr('Installieren und Lizenzen')}</summary>
		<div class="mt-3 grid gap-3 text-white/80">
			<p>{tr('Beide laufen als eigene Container neben ViuCore. Im ViuCore-Ordner auf dem Rechner:')}</p>
			<pre class="overflow-x-auto rounded-xl bg-black/40 p-3 font-mono text-xs">{tr('docker compose --profile nodered up -d # Node-RED → Port 1880 docker compose --profile n8n up -d # n8n → Port 5678')}</pre>
			<p><b>{tr('Node-RED')}</b> {tr('steht unter der Apache-Lizenz 2.0 und darf frei genutzt und mitgeliefert werden. Ein Administrator-Passwort setzt du beim ersten Start (siehe README).')}</p>
			<p><b>n8n</b> {tr('(Community Edition) steht unter der „Sustainable Use License“: kostenlos für eigene, interne oder private Zwecke. ViuCore enthält n8n nicht – das offizielle Image wird erst geladen, wenn du es selbst startest. Wer n8n als Teil eines Angebots für Kunden betreibt, braucht ggf. eine Vereinbarung mit n8n.')}</p>
			<p>{tr('Tipp: Läuft Home Assistant OS, kann Node-RED auch als HA-Add-on laufen – die Anbindung an ViuCore ist dieselbe.')}</p>
		</div>
	</details>
</section>

<section class="{PANEL} mb-6 grid gap-4 p-5 sm:p-6" aria-labelledby="h-api">
	<div class="flex flex-wrap items-center justify-between gap-3">
		<h2 id="h-api" class="text-lg font-semibold">{tr('Flows steuern ViuCore (API)')}</h2>
		<span class="rounded-full px-3 py-1 text-sm {data.api.enabled ? 'bg-mint/15 text-mint' : 'bg-white/10'}">{data.api.enabled ? tr('Token aktiv') : tr('Kein Token')}</span>
	</div>
	<p class={HINT}>{tr('Mit dem Token können Node-RED, n8n oder Skripte Nachrichten auf Tablets zeigen, Seiten umschalten, neu laden und den Bildschirm schalten.')}{data.api.enabled ? tr(' Erstellt {p0}, zuletzt benutzt {p1}.', { p0: date(data.api.created), p1: date(data.api.lastUsed) }) : ''}</p>
	{#if token}
		<div class="grid gap-2 rounded-2xl border border-glow/40 bg-glow/5 p-4">
			<p class="text-sm font-medium">{tr('Neuer Token – wird nur jetzt angezeigt:')}</p>
			<div class="flex gap-2"><code class="min-w-0 flex-1 truncate rounded-lg bg-black/40 px-3 py-2 font-mono text-xs">{token}</code><button class={BTN} onclick={() => copy('tok', token)}>{copied === 'tok' ? tr('Kopiert ✓') : tr('Kopieren')}</button></div>
		</div>
	{/if}
	<div class="flex flex-wrap gap-2">
		<form method="POST" action="?/token" use:enhance={() => ((busy = true), done)}><button class={BTN_PRIMARY} disabled={busy}>{data.api.enabled ? tr('Neuen Token erzeugen') : tr('Token erzeugen')}</button></form>
		{#if data.api.enabled}<form method="POST" action="?/revoke" use:enhance={() => ((busy = true), done)}><button class={BTN_DANGER} disabled={busy}>{tr('Widerrufen')}</button></form>{/if}
	</div>
	<div class="grid gap-2 text-sm">
		<div class="font-medium">{tr('Befehle')}</div>
		<ul class="grid gap-1 font-mono text-xs text-white/80">
			<li>POST /api/v1/tablets/&lt;id|name|all&gt;/message &nbsp;{'{'}{tr('"text":"…","seconds":10')}{'}'}</li>
			<li>POST /api/v1/tablets/&lt;…&gt;/show &nbsp;{'{'}{tr('"page":"')}{data.pages[0]?.slug ?? 'start'}"{'}'}</li>
			<li>POST /api/v1/tablets/&lt;…&gt;/reload · /screen {'{'}{tr('"on":true')}{'}'}</li>
			<li>{tr('GET /api/v1/tablets · GET /api/v1/pages')}</li>
		</ul>
		<p class={HINT}>{tr('Tablets:')} {data.tablets.map((t) => `${t.name} (${t.id})`).join(', ') || tr('noch keine gekoppelt')}</p>
	</div>
	<div class="grid gap-2">
		<div class="flex items-center justify-between text-sm"><span class="font-medium">{tr('Ausprobieren (Terminal)')}</span><button class={BTN} onclick={() => copy('curl', curl)}>{copied === 'curl' ? tr('Kopiert ✓') : tr('Kopieren')}</button></div>
		<pre class="overflow-x-auto rounded-xl bg-black/40 p-3 font-mono text-xs">{curl}</pre>
	</div>
</section>

<section class="{PANEL} mb-6 grid gap-4 p-5 sm:p-6" aria-labelledby="h-hooks">
	<h2 id="h-hooks" class="text-lg font-semibold">{tr('Tablets starten Flows (Webhooks)')}</h2>
	<p class={HINT}>{tr('Ein Webhook ist die Adresse eines Flows. Auf einer Seite legst du dazu das Widget „Flow starten“ ab. ViuCore ruft die Adresse vom Server aus auf – sie ist auf den Tablets nicht sichtbar. Antwortet der Flow mit Text oder')} {'{'}{tr('"message":"…"')}{'}'}{tr(', erscheint das auf dem Knopf.')}</p>
	<ul class="grid gap-2">
		{#each data.hooks as h (h.id)}
			<li class="flex flex-wrap items-center gap-3 rounded-2xl bg-white/5 px-4 py-3">
				<div class="min-w-0 flex-1">
					<div class="font-medium">{h.name}</div>
					<div class="truncate font-mono text-xs text-white/60">{h.method} {h.url}</div>
					{#if h.lastAt}<div class={HINT}>{tr('Zuletzt')} {date(h.lastAt)} · {h.lastStatus ? tr('Antwort {lastStatus}', { lastStatus: h.lastStatus }) : tr('nicht erreichbar')}</div>{/if}
				</div>
				<form method="POST" action="?/test" use:enhance={() => ((busy = true), done)}><input type="hidden" name="id" value={h.id} /><button class={BTN} disabled={busy}>{tr('Testen')}</button></form>
				<form method="POST" action="?/del" use:enhance={() => ((busy = true), done)}><input type="hidden" name="id" value={h.id} /><button class={BTN_DANGER} disabled={busy}>{tr('Löschen')}</button></form>
			</li>
		{:else}
			<li class={HINT}>{tr('Noch keine Webhooks.')}</li>
		{/each}
	</ul>
	<form method="POST" action="?/hook" use:enhance={() => ((busy = true), done)} class="grid gap-3 sm:grid-cols-[1fr_2fr_auto_auto] sm:items-end">
		<label class="grid gap-1.5 text-sm">{tr('Name')}<input name="name" required class={FIELD} placeholder={tr('z. B. Gute Nacht')} /></label>
		<label class="grid gap-1.5 text-sm">{tr('Adresse')}<input name="url" required class={FIELD} placeholder="http://{host}:1880/viucore oder http://{host}:5678/webhook/viucore" /></label>
		<label class="grid gap-1.5 text-sm">{tr('Methode')}<select name="method" class={SELECT}><option>{tr('POST')}</option><option>{tr('GET')}</option></select></label>
		<button class={BTN_PRIMARY} disabled={busy}>{tr('Hinzufügen')}</button>
	</form>
</section>

<section class="{PANEL} grid gap-4 p-5 sm:p-6" aria-labelledby="h-ex">
	<h2 id="h-ex" class="text-lg font-semibold">{tr('Beispiel-Flows')}</h2>
	<p class={HINT}>{tr('Zum Importieren kopieren. Sie enthalten')} {token ? tr('deinen neuen Token') : tr('einen Platzhalter für den Token')} {tr('und die Adresse dieses ViuCore. Beide zeigen: Nachricht an alle Tablets senden und auf einen „Flow starten“-Knopf antworten.')}</p>
	<div class="grid gap-3 lg:grid-cols-2">
		<div class="grid gap-2">
			<div class="flex items-center justify-between text-sm"><span class="font-medium">{tr('Node-RED (Menü → Import)')}</span><button class={BTN} onclick={() => copy('nr', nodered)}>{copied === 'nr' ? tr('Kopiert ✓') : tr('Kopieren')}</button></div>
			<p class={HINT}>{tr('Webhook-Adresse dafür: http://')}{host}{tr(':1880/viucore')}</p>
		</div>
		<div class="grid gap-2">
			<div class="flex items-center justify-between text-sm"><span class="font-medium">{tr('n8n (Workflow → Import from clipboard)')}</span><button class={BTN} onclick={() => copy('n8n', n8n)}>{copied === 'n8n' ? tr('Kopiert ✓') : tr('Kopieren')}</button></div>
			<p class={HINT}>{tr('Webhook-Adresse dafür: http://')}{host}{tr(':5678/webhook/viucore (Workflow aktivieren)')}</p>
		</div>
	</div>
</section>
