<script lang="ts">
	import { t as tr } from '#lib/i18n.svelte.ts';
	// Feedback ohne Token: der Browser öffnet ein vorausgefülltes Issue auf GitHub oder eine E-Mail
	import type { PageProps } from './$types';
	import Head from '#lib/admin/Head.svelte';
	import { PANEL, FIELD, BTN, BTN_PRIMARY, LABEL, LABEL_TEXT, HINT } from '#lib/admin/ui.ts';

	let { data }: PageProps = $props();
	let kind = $state('wunsch');
	let title = $state('');
	let text = $state('');
	let info = $state(true);
	let hinweis = $state('');

	let art = $derived(data.kinds.find((k) => k.key === kind)?.label ?? tr('Wunsch'));
	let ok = $derived(title.trim().length >= 4);
	// Inhalt für Issue bzw. Mail (GitHub-Adressen dürfen nicht beliebig lang werden)
	let koerper = $derived(
		(text.trim() || tr('(ohne Beschreibung)')).slice(0, 4000) +
			(info ? tr('\n\n---\nViuCore {version} · {p1}', { version: data.version, p1: typeof navigator === 'undefined' ? '' : navigator.userAgent.slice(0, 160) }) : tr('\n\n---\nGesendet aus ViuCore'))
	);
	let githubUrl = $derived(
		`https://github.com/${data.repo}/issues/new?` +
			new URLSearchParams({ title: `[${art}] ${title.trim()}`, body: koerper, labels: kind }).toString()
	);
	let mailUrl = $derived(
		tr('mailto:{mail}?subject={p1}&body={p2}', { mail: data.mail, p1: encodeURIComponent(`ViuCore – ${art}: ${title.trim()}`), p2: encodeURIComponent(koerper) })
	);
	function gesendet(weg: string) {
		hinweis = weg === 'github' ? tr('GitHub ist in einem neuen Fenster geöffnet – dort noch auf „Create“ tippen.') : tr('Dein Mailprogramm ist geöffnet – dort noch auf „Senden“ tippen.');
	}
	const date = (s: string) => new Date(s).toLocaleDateString('de-DE', { dateStyle: 'medium' });
</script>

<Head title={tr('Feedback & Wünsche')} desc="Fehler melden, Ideen einbringen, für Wünsche abstimmen – öffentlich auf GitHub oder per E-Mail direkt an den Entwickler." />

<div class="mb-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
	<section class="{PANEL} grid content-start gap-4 p-5 sm:p-6" aria-labelledby="h-send">
		<h2 id="h-send" class="text-lg font-semibold">{tr('Etwas mitteilen')}</h2>
		<div class="grid grid-cols-3 gap-2" role="radiogroup" aria-label={tr('Art')}>
			{#each data.kinds as k (k.key)}
				<label class="cursor-pointer rounded-xl border px-3 py-2.5 text-center text-sm {kind === k.key ? 'border-glow bg-glow/10 text-glow' : 'border-white/15 hover:bg-white/5'}" title={tr(k.desc ?? '')}>
					<input type="radio" name="kind" value={k.key} bind:group={kind} class="sr-only" />{tr(k.label ?? '')}
				</label>
			{/each}
		</div>
		<label class={LABEL}><span class={LABEL_TEXT}>{tr('Titel')}</span><input bind:value={title} maxlength="120" placeholder={kind === 'fehler' ? tr('z. B. Timer zeigt falsche Restzeit') : kind === 'wunsch' ? tr('z. B. Widget für Waschmaschine') : tr('Was gefällt dir?')} class={FIELD} /></label>
		<label class={LABEL}><span class={LABEL_TEXT}>{tr('Beschreibung')}</span><textarea bind:value={text} rows="5" maxlength="4000" placeholder={kind === 'fehler' ? tr('Was hast du gemacht, was ist passiert, was hättest du erwartet?') : tr('Gern ausführlich.')} class={FIELD}></textarea></label>
		<label class="flex items-center gap-2 text-sm"><input type="checkbox" bind:checked={info} class="rounded border-white/30 bg-white/5 text-glow" />{tr('Version und Browser mitschicken (ohne Namen)')}</label>
		<div class="flex flex-wrap gap-2">
			<a href={ok ? githubUrl : undefined} target="_blank" rel="noopener noreferrer" aria-disabled={!ok} class="{BTN_PRIMARY} {ok ? '' : 'pointer-events-none opacity-40'}" onclick={() => gesendet('github')}>{tr('Auf GitHub melden')}</a>
			<a href={ok ? mailUrl : undefined} aria-disabled={!ok} class="{BTN} {ok ? '' : 'pointer-events-none opacity-40'}" onclick={() => gesendet('mail')}>{tr('Per E-Mail senden')}</a>
		</div>
		{#if hinweis}<p role="status" class="rounded-xl bg-mint/10 px-3 py-2 text-sm text-mint">{hinweis}</p>{/if}
		<p class={HINT}>
			<b>{tr('GitHub:')}</b> {tr('öffentlich sichtbar, andere können abstimmen – braucht ein kostenloses GitHub-Konto.')} <b>{tr('E-Mail:')}</b> {tr('geht nur an den Entwickler (')}{data.mail}).
			{#if !ok}{tr('Titel mit mindestens 4 Zeichen eingeben.')}{/if}
		</p>
	</section>

	<section class="{PANEL} p-5 sm:p-6" aria-labelledby="h-wishes">
		<div class="flex flex-wrap items-baseline justify-between gap-2">
			<h2 id="h-wishes" class="text-lg font-semibold">{tr('Wunschliste')}</h2>
			<a href="https://github.com/{data.repo}/issues" target="_blank" rel="noopener noreferrer" class="text-sm text-glow hover:underline">{tr('Alle auf GitHub')}</a>
		</div>
		{#if data.error}<p role="alert" class="mt-3 rounded-xl bg-red-400/10 px-3 py-2 text-sm text-red-100">{tr(data.error ?? '')}</p>{/if}
		{#if data.wishes.length}
			<ul class="mt-3 divide-y divide-white/[.07]">
				{#each data.wishes as w (w.number)}
					<li class="flex items-center gap-3 py-3">
						<a
							href={w.url}
							target="_blank"
							rel="noopener noreferrer"
							title={tr('Auf GitHub mit 👍 abstimmen')}
							aria-label={tr('Für „{p0}“ auf GitHub abstimmen, bisher {p1} Stimmen', { p0: w.title, p1: w.votes })}
							class="flex w-14 shrink-0 flex-col items-center rounded-xl border border-white/15 py-1.5 hover:bg-white/5 {w.state === 'closed' ? 'pointer-events-none opacity-50' : ''}"
						>
							<span aria-hidden="true">👍</span>
							<span class="font-mono text-sm">{w.votes}</span>
						</a>
						<div class="min-w-0 flex-1">
							<a href={w.url} target="_blank" rel="noopener noreferrer" class="font-medium hover:underline {w.state === 'closed' ? 'text-muted line-through' : ''}">{w.title}</a>
							<div class="text-xs text-muted">#{w.number} · {date(w.created)}{w.comments ? tr(' · {comments} Kommentare', { comments: w.comments }) : ''}{w.state === 'closed' ? tr(' · erledigt') : ''}</div>
						</div>
					</li>
				{/each}
			</ul>
			<p class="{HINT} mt-3">{tr('Abstimmen: Wunsch öffnen und auf GitHub mit 👍 reagieren.')}</p>
		{:else if !data.error}
			<p class="mt-2 text-sm text-muted">{tr('Noch keine Wünsche – sei der Erste.')}</p>
		{/if}
	</section>
</div>
