<script lang="ts">
	import { t as tr } from '#lib/i18n.svelte.ts';
	import { enhance } from '$app/forms';
	import type { PageProps } from './$types';
	import Head from '#lib/admin/Head.svelte';
	import { PANEL, BTN, BTN_PRIMARY, FIELD, HINT } from '#lib/admin/ui.ts';
	import { BETREIBER_CHECKLISTE, CONTROLS, EINORDNUNG, MASSNAHMEN, SCHUTZGUETER, STAND, STATUS, VERBINDUNGEN, type Control, type Status } from '#lib/sicherheit.ts';
	import { geprueftAm } from '#lib/sicherheitBericht.ts';

	let { data, form }: PageProps = $props();
	let busy = $state('');
	let norm = $state<Control['norm']>('ISO 27001');
	let filter = $state<Status | 'alle'>('alle');
	let offen = $state<string | null>(null);

	const datum = (iso: string) => new Date(iso.length === 10 ? iso + 'T12:00:00' : iso).toLocaleDateString('de-DE');
	const zeit = (iso: string) => new Date(iso).toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short' });
	const FARBE: Record<string, string> = {
		gruen: 'bg-mint/15 text-mint',
		gelb: 'bg-amber-300/15 text-amber-200',
		rot: 'bg-red-400/15 text-red-200',
		grau: 'bg-white/[.07] text-muted',
		info: 'bg-glow/15 text-glow'
	};
	const PUNKT: Record<string, string> = { gruen: 'bg-mint', gelb: 'bg-amber-300', rot: 'bg-red-400', info: 'bg-glow' };
	const STUFE: Record<string, [string, string]> = {
		aktuell: ['aktuell', FARBE.gruen],
		patch: [tr('Patch'), FARBE.info],
		minor: [tr('Minor'), FARBE.gelb],
		major: [tr('Major'), FARBE.gelb],
		unbekannt: ['?', FARBE.grau]
	};
	const ART: Record<string, string> = { laufzeit: tr('im Image'), 'gebündelt': tr('gebündelt'), werkzeug: tr('Bauwerkzeug'), plattform: tr('Plattform') };
	const SCHWERE: Record<string, string> = { low: FARBE.grau, moderate: FARBE.gelb, high: FARBE.rot, critical: FARBE.rot };

	let liste = $derived(CONTROLS.filter((c) => c.norm === norm && (filter === 'alle' || c.status === filter)));
	const zaehl = (n: Control['norm'], s: Status) => CONTROLS.filter((c) => c.norm === n && c.status === s).length;
	let faellig = $derived(CONTROLS.filter((c) => Date.now() - Date.parse(geprueftAm(c, data.vermerke).am) > 365 * 864e5).length);
	let massnahmenOffen = $derived(MASSNAHMEN.filter((m) => m.status === 'offen'));
	let komp = $derived(data.pruefung.komponenten);
	let hinweiseGesamt = $derived(komp.reduce((s, k) => s + k.hinweise.length, 0) + data.pruefung.indirekt.length);

	const absenden = (name: string) => () => {
		busy = name;
		return async ({ update }: { update: (o?: { reset?: boolean }) => Promise<void> }) => {
			await update({ reset: true });
			busy = '';
		};
	};
</script>

<Head title={tr('Sicherheit')} desc="Bewertung nach ISO/IEC 27001 und NIS-2, Live-Prüfungen und Komponenten mit Updates und Sicherheitshinweisen.">
	{#snippet actions()}
		<a href="/admin/sicherheit/bericht" class={BTN} download>{tr('Bericht herunterladen (.md)')}</a>
	{/snippet}
</Head>

{#if form?.error}<p role="alert" class="mb-5 rounded-2xl bg-red-400/10 px-4 py-3 text-red-100">{tr(form.error ?? '')}</p>{/if}
{#if form && 'ok' in form && form.ok}<p role="status" class="mb-5 rounded-2xl bg-mint/10 px-4 py-3 text-mint">{tr(String(form.ok))}</p>{/if}

<!-- Überblick -->
<section class="mb-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
	{#each [['ISO 27001', 'ISO/IEC 27001'], ['NIS-2', 'NIS-2']] as [n, label] (n)}
		<div class="{PANEL} p-5">
			<p class={HINT}>{label}</p>
			<p class="mt-1 text-2xl font-bold">{zaehl(n as Control['norm'], 'umgesetzt')}<span class="text-base font-medium text-muted"> / {CONTROLS.filter((c) => c.norm === n).length} {tr('umgesetzt')}</span></p>
			<p class="mt-1 text-sm text-muted">{zaehl(n as Control['norm'], 'teilweise')} {tr('teilweise ·')} {zaehl(n as Control['norm'], 'offen')} {tr('offen ·')} {zaehl(n as Control['norm'], 'betreiber')} {tr('Betreiber')}</p>
		</div>
	{/each}
	<div class="{PANEL} p-5">
		<p class={HINT}>{tr('Maßnahmenplan')}</p>
		<p class="mt-1 text-2xl font-bold">{massnahmenOffen.length}<span class="text-base font-medium text-muted"> {tr('offen')}</span></p>
		<p class="mt-1 text-sm text-muted">{massnahmenOffen.filter((m) => m.prio === 'hoch').length} {tr('mit hoher Priorität')}</p>
	</div>
	<div class="{PANEL} p-5">
		<p class={HINT}>{tr('Prüfung')}</p>
		<p class="mt-1 text-2xl font-bold">{faellig ? faellig : 'aktuell'}<span class="text-base font-medium text-muted">{faellig ? tr(' fällig') : ''}</span></p>
		<p class="mt-1 text-sm text-muted">{tr('Bewertung vom')} {datum(STAND)} {tr('· Controls jährlich prüfen')}</p>
	</div>
</section>

<!-- Live-Prüfungen -->
<section class="{PANEL} mb-6 p-5 sm:p-6" aria-labelledby="h-live">
	<h2 id="h-live" class="text-lg font-semibold">{tr('Aktueller Zustand')}</h2>
	<p class="{HINT} mt-1">{tr('Wird bei jedem Aufruf neu ermittelt.')}</p>
	<ul class="mt-4 grid gap-2 lg:grid-cols-2">
		{#each data.checks as c (c.id)}
			<li class="flex items-start gap-3 rounded-xl border border-[var(--vc-line)] px-4 py-3">
				<span class="mt-1.5 size-2.5 flex-none rounded-full {PUNKT[c.ampel]}" aria-hidden="true"></span>
				<div class="min-w-0 flex-1">
					<p class="text-sm font-semibold">{tr(c.titel ?? '')} <span class="font-normal text-muted">· {c.control}</span></p>
					<p class="text-sm text-muted">{c.text}</p>
				</div>
				{#if c.href}<a href={c.href} class="text-sm text-glow hover:underline">{tr('Öffnen')}</a>{/if}
			</li>
		{/each}
	</ul>
</section>

<!-- Komponenten -->
<section id="komponenten" class="{PANEL} mb-6 p-5 sm:p-6" aria-labelledby="h-komp">
	<div class="flex flex-wrap items-start justify-between gap-3">
		<div>
			<h2 id="h-komp" class="text-lg font-semibold">{tr('Komponenten')}</h2>
			<p class="{HINT} mt-1">
				{#if data.pruefung.am}{tr('Zuletzt geprüft')} {zeit(data.pruefung.am)} ({data.pruefung.quelle}) · {hinweiseGesamt} {tr('Sicherheitshinweis')}{hinweiseGesamt === 1 ? '' : 'e'}{:else}{tr('Noch nicht geprüft')}{/if}
				{tr('· täglich automatisch gegen npm und nodejs.org (nur Paketnamen und Versionen)')}
			</p>
			{#if data.pruefung.fehler}<p class="mt-1 text-sm text-amber-200">{tr('Letzter Versuch:')} {data.pruefung.fehler}</p>{/if}
		</div>
		<form method="POST" action="?/pruefen" use:enhance={absenden('pruefen')}>
			<button class={BTN_PRIMARY} disabled={!!busy}>{busy === 'pruefen' ? tr('Prüft …') : tr('Jetzt prüfen')}</button>
		</form>
	</div>
	{#if komp.length}
		<div class="mt-4 overflow-x-auto">
			<table class="w-full text-sm">
				<thead class="text-left text-xs text-muted">
					<tr><th class="py-2 pr-3 font-medium">{tr('Baustein')}</th><th class="py-2 pr-3 font-medium">{tr('Art')}</th><th class="py-2 pr-3 font-medium">{tr('eingebaut')}</th><th class="py-2 pr-3 font-medium">{tr('neueste')}</th><th class="py-2 pr-3 font-medium">{tr('Update')}</th><th class="py-2 font-medium">{tr('Sicherheit')}</th></tr>
				</thead>
				<tbody>
					{#each komp as k (k.name)}
						<tr class="border-t border-[var(--vc-line)] align-top">
							<td class="py-2 pr-3 font-medium"><a href={k.name === 'Node.js' ? 'https://nodejs.org/en/blog/release' : `https://www.npmjs.com/package/${k.name}?activeTab=versions`} target="_blank" rel="noopener noreferrer" class="hover:underline">{k.name}</a></td>
							<td class="py-2 pr-3 text-muted">{ART[k.art] ?? k.art}</td>
							<td class="py-2 pr-3 font-mono text-xs">{k.version}</td>
							<td class="py-2 pr-3 font-mono text-xs">{k.neueste ?? '–'}</td>
							<td class="py-2 pr-3"><span class="rounded-full px-2 py-0.5 text-xs font-medium {STUFE[k.stufe][1]}">{STUFE[k.stufe][0]}</span></td>
							<td class="py-2">
								{#if k.hinweise.length}
									<ul class="grid gap-1">
										{#each k.hinweise as h (h.url + h.titel)}
											<li><span class="mr-1 rounded-full px-2 py-0.5 text-xs font-medium {SCHWERE[h.schwere]}">{h.schwere}</span><a href={h.url} target="_blank" rel="noopener noreferrer" class="hover:underline">{tr(h.titel ?? '')}</a> <span class="text-xs text-muted">({h.betroffen})</span></li>
										{/each}
									</ul>
								{:else}<span class="text-muted">–</span>{/if}
							</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
		{#if data.pruefung.indirekt.length}
			<h3 class="mt-5 text-sm font-semibold">{tr('Indirekte Pakete im Image')}</h3>
			<ul class="mt-2 grid gap-1 text-sm">
				{#each data.pruefung.indirekt as h (h.paket + h.url)}
					<li><span class="mr-1 rounded-full px-2 py-0.5 text-xs font-medium {SCHWERE[h.schwere]}">{h.schwere}</span><b>{h.paket}</b> {h.version}: <a href={h.url} target="_blank" rel="noopener noreferrer" class="hover:underline">{tr(h.titel ?? '')}</a></li>
				{/each}
			</ul>
		{/if}
	{/if}
	<p class="{HINT} mt-4">
		{tr('Docker-Image:')} {data.bau.basisImage} {tr('mit')} {data.bau.debianPakete.join(', ') || '–'} {tr('(Debian-Pakete werden noch nicht automatisch geprüft, M9) · Liste erzeugt beim Bau am')} {zeit(data.bau.erzeugt)}{tr('. Neuere Versionen kommen mit dem nächsten ViuCore-Update – einzelne Bausteine lassen sich nicht getrennt aktualisieren.')}
	</p>
</section>

<!-- Controls -->
<section class="{PANEL} mb-6 p-5 sm:p-6" aria-labelledby="h-ctrl">
	<div class="flex flex-wrap items-center justify-between gap-3">
		<h2 id="h-ctrl" class="text-lg font-semibold">{tr('Controls')}</h2>
		<form method="POST" action="?/geprueft" use:enhance={absenden('alle')}>
			<input type="hidden" name="alle" value="ja" />
			<button class={BTN} disabled={!!busy}>{tr('Alle als heute geprüft markieren')}</button>
		</form>
	</div>
	<div class="mt-4 flex flex-wrap gap-2">
		{#each ['ISO 27001', 'NIS-2'] as n (n)}
			<button onclick={() => (norm = n as Control['norm'])} class="h-9 rounded-xl px-3.5 text-sm font-semibold {norm === n ? 'bg-glow text-night' : 'border border-[var(--vc-line)] text-muted hover:text-ink'}">{n === 'ISO 27001' ? tr('ISO/IEC 27001 Anhang A') : tr('NIS-2 Art. 21/23')}</button>
		{/each}
		<span class="mx-1 w-px bg-[var(--vc-line)]"></span>
		{#each ['alle', 'umgesetzt', 'teilweise', 'offen', 'betreiber'] as s (s)}
			<button onclick={() => (filter = s as Status | 'alle')} class="h-9 rounded-xl px-3 text-sm {filter === s ? 'bg-white/[.1] font-semibold text-ink' : 'text-muted hover:text-ink'}">{s === 'alle' ? tr('Alle') : STATUS[s as Status].label}</button>
		{/each}
	</div>
	<ul class="mt-4 grid gap-2">
		{#each liste as c (c.id)}
			{@const g = geprueftAm(c, data.vermerke)}
			{@const v = data.vermerke[c.id]}
			<li class="rounded-xl border border-[var(--vc-line)]">
				<button class="flex w-full flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3 text-left" onclick={() => (offen = offen === c.id ? null : c.id)} aria-expanded={offen === c.id}>
					<span class="w-24 flex-none font-mono text-xs text-muted">{c.id}</span>
					<span class="min-w-40 flex-1 text-sm font-semibold">{tr(c.titel ?? '')}</span>
					<span class="rounded-full px-2.5 py-0.5 text-xs font-medium {FARBE[STATUS[c.status].farbe]}">{tr(STATUS[c.status].label ?? '')}</span>
					<span class="w-44 text-right text-xs text-muted">{tr('geprüft am')} {datum(g.am)}</span>
				</button>
				{#if offen === c.id}
					<div class="grid gap-3 border-t border-[var(--vc-line)] px-4 py-4 text-sm">
						<div><p class={HINT}>{tr('Umsetzung in ViuCore')}</p><p>{c.umsetzung}</p></div>
						<div class="grid gap-3 sm:grid-cols-2">
							<div><p class={HINT}>{tr('Nachweis')}</p><p class="text-muted">{c.nachweis}</p></div>
							{#if c.betreiber}<div><p class={HINT}>{tr('Betreiber')}</p><p class="text-muted">{c.betreiber}</p></div>{/if}
						</div>
						{#if c.massnahmen?.length}
							<p class={HINT}>{tr('Maßnahmen:')} {c.massnahmen.map((m) => `${m} ${MASSNAHMEN.find((x) => x.id === m)?.titel ?? ''}`).join(' · ')}</p>
						{/if}
						<div class="flex flex-wrap items-end justify-between gap-3 rounded-xl bg-white/[.03] px-3 py-3">
							<p class="text-xs text-muted">
								{tr('Dokumentiert geprüft am')} {datum(c.geprueft)} {tr('(Hersteller)')}{#if v}<br />{tr('Zuletzt geprüft am')} {zeit(v.am)} {tr('von')} {v.von}{#if v.notiz} – „{v.notiz}“{/if}{/if}
							</p>
							<form method="POST" action="?/geprueft" use:enhance={absenden(c.id)} class="flex flex-wrap items-center gap-2">
								<input type="hidden" name="id" value={c.id} />
								<input name="notiz" placeholder={tr('Notiz (optional)')} maxlength="500" class="{FIELD} h-10 w-56 text-sm" />
								<button class={BTN_PRIMARY} disabled={!!busy}>{busy === c.id ? tr('Speichert …') : tr('Heute geprüft')}</button>
							</form>
						</div>
					</div>
				{/if}
			</li>
		{/each}
	</ul>
</section>

<!-- PIN-Schutz (M12) -->
<section id="pin" class="{PANEL} mb-6 p-5 sm:p-6" aria-labelledby="h-pin">
	<div class="flex flex-wrap items-start justify-between gap-3">
		<div>
			<h2 id="h-pin" class="text-lg font-semibold">{tr('PIN für Schlösser, Tore und Alarm')}</h2>
			<p class="{HINT} mt-1">{tr('Geschützte Geräte lassen sich auf Tablets und im Browser nur nach PIN-Eingabe schalten – geprüft auf dem Server, egal welches Widget schaltet. Nach richtiger PIN bleibt das Gerät 60 Sekunden frei. Jeder Vorgang steht im Änderungsprotokoll.')}</p>
		</div>
		<span class="rounded-full px-2.5 py-0.5 text-xs font-medium {data.pin.gesetzt ? FARBE.gruen : FARBE.grau}">{data.pin.gesetzt ? 'aktiv' : 'aus'}</span>
	</div>
	<form method="POST" action="?/pinSpeichern" use:enhance={absenden('pin')} class="mt-4 grid gap-4">
		<label class="grid max-w-xs gap-1.5">
			<span class="text-sm font-medium">{data.pin.gesetzt ? tr('Neue PIN (leer lassen = bisherige behalten)') : tr('PIN (4–8 Ziffern)')}</span>
			<input name="pin" type="password" inputmode="numeric" pattern="[0-9]{'{4,8}'}" maxlength="8" autocomplete="new-password" class="{FIELD} font-mono tracking-[.3em]" />
		</label>
		<label class="flex items-center gap-3 text-sm">
			<input type="checkbox" name="alleSchloesser" value="ja" checked={data.pin.schutz.alleSchloesser} class="size-5 rounded border-[var(--vc-line)] bg-transparent text-glow focus:ring-glow" />
			{tr('Alle Schlösser und Alarmanlagen automatisch schützen')}
		</label>
		{#if data.pin.vorschlaege.length}
			<fieldset class="grid gap-1.5">
				<legend class="mb-1 text-sm font-medium">{tr('Geräte aus Home Assistant')}</legend>
				{#each data.pin.vorschlaege as v (v.id)}
					<label class="flex items-center gap-3 text-sm">
						<input type="checkbox" name="entitaet" value={v.id} checked={data.pin.schutz.entitaeten.includes(v.id)} class="size-5 rounded border-[var(--vc-line)] bg-transparent text-glow focus:ring-glow" />
						<span>{v.name} <span class="font-mono text-xs text-muted">{v.id}</span></span>
					</label>
				{/each}
			</fieldset>
		{/if}
		<label class="grid gap-1.5">
			<span class="text-sm font-medium">{tr('Weitere Entitäten (eine pro Zeile)')}</span>
			<textarea name="weitere" rows="2" spellcheck="false" placeholder="switch.tueroeffner" class="{FIELD} font-mono text-sm">{data.pin.schutz.entitaeten.filter((e) => !data.pin.vorschlaege.some((v) => v.id === e)).join('\n')}</textarea>
		</label>
		<div class="flex flex-wrap gap-2">
			<button class={BTN_PRIMARY} disabled={!!busy}>{tr('Speichern')}</button>
			{#if data.pin.gesetzt}<button formaction="?/pinEntfernen" formnovalidate class={BTN} disabled={!!busy}>{tr('PIN-Schutz ausschalten')}</button>{/if}
		</div>
	</form>
</section>

<!-- Änderungsprotokoll (M8) -->
<section id="aenderungen" class="{PANEL} mb-6 p-5 sm:p-6" aria-labelledby="h-aend">
	<div class="flex flex-wrap items-start justify-between gap-3">
		<div>
			<h2 id="h-aend" class="text-lg font-semibold">{tr('Änderungsprotokoll')}</h2>
			<p class="{HINT} mt-1">{tr('Wer hat wann was in Verwaltung, Editor und Haus geändert – ohne Formularinhalte.')} {data.aenderungenGesamt} {tr('Einträge, ein Jahr aufbewahrt, nicht löschbar.')}</p>
		</div>
		<a href="/admin/sicherheit/aenderungen.csv" class={BTN} download>{tr('Als CSV')}</a>
	</div>
	<form method="GET" action="#aenderungen" class="mt-4 flex flex-wrap gap-2">
		<input name="wer" value={data.filter.wer} placeholder={tr('Benutzer')} class="{FIELD} h-10 w-40 text-sm" />
		<input name="suche" value={data.filter.suche} placeholder={tr('Bereich oder Aktion, z. B. benutzer')} class="{FIELD} h-10 min-w-56 flex-1 text-sm" />
		<button class={BTN}>{tr('Filtern')}</button>
		{#if data.filter.wer || data.filter.suche}<a href="/admin/sicherheit#aenderungen" class={BTN}>{tr('Alle')}</a>{/if}
	</form>
	{#if data.aenderungen.length}
		<div class="mt-4 max-h-[28rem] overflow-auto">
			<table class="w-full text-sm">
				<thead class="sticky top-0 bg-[var(--vc-surface)] text-left text-xs text-muted">
					<tr><th class="py-2 pr-3 font-medium">{tr('Zeit')}</th><th class="py-2 pr-3 font-medium">{tr('Benutzer')}</th><th class="py-2 pr-3 font-medium">{tr('Bereich')}</th><th class="py-2 pr-3 font-medium">{tr('Aktion')}</th><th class="py-2 pr-3 font-medium">{tr('Ergebnis')}</th><th class="py-2 font-medium">{tr('Adresse')}</th></tr>
				</thead>
				<tbody>
					{#each data.aenderungen as e (e.id)}
						<tr class="border-t border-[var(--vc-line)] align-top">
							<td class="py-1.5 pr-3 whitespace-nowrap text-muted">{zeit(new Date(e.at).toISOString())}</td>
							<td class="py-1.5 pr-3 font-medium">{e.user}</td>
							<td class="py-1.5 pr-3 font-mono text-xs">{e.pfad}</td>
							<td class="py-1.5 pr-3">{e.aktion}{#if e.text}<span class="text-muted"> · {e.text}</span>{/if}</td>
							<td class="py-1.5 pr-3">{#if e.status && e.status < 400}<span class="text-mint">ok</span>{:else}<span class="text-red-200">{tr('abgelehnt (')}{e.status})</span>{/if}</td>
							<td class="py-1.5 text-xs text-muted">{e.ip}</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
	{:else}<p class="{HINT} mt-4">{tr('Noch keine Einträge.')}</p>{/if}
</section>

<!-- Maßnahmenplan -->
<section class="{PANEL} mb-6 p-5 sm:p-6" aria-labelledby="h-mass">
	<h2 id="h-mass" class="text-lg font-semibold">{tr('Maßnahmenplan')}</h2>
	<ul class="mt-4 grid gap-2">
		{#each [...MASSNAHMEN].sort((a, b) => (a.status === b.status ? ['hoch', 'mittel', 'niedrig'].indexOf(a.prio) - ['hoch', 'mittel', 'niedrig'].indexOf(b.prio) : a.status === 'offen' ? -1 : 1)) as m (m.id)}
			<li class="rounded-xl border border-[var(--vc-line)] px-4 py-3 {m.status === 'erledigt' ? 'opacity-70' : ''}">
				<div class="flex flex-wrap items-center gap-2">
					<span class="font-mono text-xs text-muted">{m.id}</span>
					<span class="flex-1 text-sm font-semibold">{tr(m.titel ?? '')}</span>
					{#if m.status === 'erledigt'}<span class="rounded-full px-2.5 py-0.5 text-xs font-medium {FARBE.gruen}">{tr('erledigt in')} {m.version}</span>
					{:else}<span class="rounded-full px-2.5 py-0.5 text-xs font-medium {m.prio === 'hoch' ? FARBE.rot : m.prio === 'mittel' ? FARBE.gelb : FARBE.grau}">{m.prio}</span>{/if}
				</div>
				<p class="mt-1 text-sm text-muted"><b class="font-medium text-ink">{tr('Risiko:')}</b> {m.risiko}</p>
				<p class="text-sm text-muted"><b class="font-medium text-ink">{tr('Vorgehen:')}</b> {m.vorgehen}</p>
			</li>
		{/each}
	</ul>
</section>

<!-- Einordnung, Schutzgüter, Verbindungen, Checkliste -->
<section class="{PANEL} mb-6 grid gap-5 p-5 sm:p-6" aria-labelledby="h-einord">
	<h2 id="h-einord" class="text-lg font-semibold">{tr('Einordnung')}</h2>
	{#each EINORDNUNG as p, i (i)}<p class="text-sm leading-relaxed text-muted">{p}</p>{/each}
	<details class="rounded-xl border border-[var(--vc-line)] px-4 py-3">
		<summary class="cursor-pointer text-sm font-semibold">{tr('Schutzgüter')}</summary>
		<div class="mt-3 overflow-x-auto"><table class="w-full text-sm"><tbody>
			{#each SCHUTZGUETER as [a, b, c] (a)}<tr class="border-t border-[var(--vc-line)] align-top"><td class="py-2 pr-3 font-medium">{a}</td><td class="py-2 pr-3 text-muted">{b}</td><td class="py-2 text-muted">{c}</td></tr>{/each}
		</tbody></table></div>
	</details>
	<details class="rounded-xl border border-[var(--vc-line)] px-4 py-3">
		<summary class="cursor-pointer text-sm font-semibold">{tr('Verbindungen nach außen')}</summary>
		<div class="mt-3 overflow-x-auto"><table class="w-full text-sm"><tbody>
			{#each VERBINDUNGEN as [a, b, c] (a)}<tr class="border-t border-[var(--vc-line)] align-top"><td class="py-2 pr-3 font-medium">{a}</td><td class="py-2 pr-3 text-muted">{b}</td><td class="py-2 text-muted">{c}</td></tr>{/each}
		</tbody></table></div>
	</details>
	<details class="rounded-xl border border-[var(--vc-line)] px-4 py-3" open>
		<summary class="cursor-pointer text-sm font-semibold">{tr('Checkliste für Betreiber')}</summary>
		<ul class="mt-3 grid list-disc gap-1.5 pl-5 text-sm text-muted">{#each BETREIBER_CHECKLISTE as p (p)}<li>{p}</li>{/each}</ul>
	</details>
</section>
