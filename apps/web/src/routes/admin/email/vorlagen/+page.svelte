<script lang="ts">
	import { t as tr } from '#lib/i18n.svelte.ts';
	// E-Mail-Vorlagen: Texte und Aussehen bearbeiten, Live-Vorschau mit Testdaten, Testmail an sich selbst
	import { applyAction, deserialize } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import type { PageProps } from './$types';
	import Head from '#lib/admin/Head.svelte';
	import { PANEL, BTN, BTN_PRIMARY, FIELD, HINT } from '#lib/admin/ui.ts';
	import { DEFAULT_LAYOUT, TEMPLATES, effective, renderTemplate, templateDef, type MailTemplates, type TemplateKey } from '#lib/mailTemplates.ts';

	let { data, form }: PageProps = $props();

	// Arbeitskopie (wird erst mit „Speichern“ übernommen)
	let store = $state<MailTemplates>({ layout: { ...DEFAULT_LAYOUT }, templates: {} });
	let saved = $state('');
	$effect(() => {
		const s = structuredClone(data.store) as MailTemplates;
		s.layout = { ...DEFAULT_LAYOUT, ...s.layout };
		s.templates ??= {};
		store = s;
		saved = JSON.stringify(s);
	});
	let dirty = $derived(JSON.stringify(store) !== saved);

	let key = $state<TemplateKey>('hinweise');
	let def = $derived(templateDef(key));
	let cur = $derived(effective(store, key));
	const setField = (f: 'subject' | 'body' | 'button', v: string) => {
		store.templates[key] = { ...(store.templates[key] ?? {}), [f]: v };
	};
	const isChanged = (k: TemplateKey) => {
		const d = templateDef(k).defaults;
		const t = effective(store, k);
		return t.subject !== d.subject || t.body !== d.body || t.button !== d.button;
	};
	function reset() {
		delete store.templates[key];
		store.templates = { ...store.templates };
	}

	// Testdaten
	let sample = $state(0);
	let vars = $state<Record<string, string>>({});
	$effect(() => {
		vars = { ...def.samples[sample % def.samples.length] };
	});
	const pick = (k: TemplateKey) => {
		key = k;
		sample = 0;
	};

	// Platzhalter an der Cursorposition einfügen
	let lastEl = $state<HTMLInputElement | HTMLTextAreaElement | null>(null);
	let lastField = $state<'subject' | 'body' | 'button'>('body');
	function insertVar(name: string) {
		const tag = `{{${name}}}`;
		const el = lastEl;
		const val = cur[lastField];
		const at = el && el.selectionStart != null ? el.selectionStart : val.length;
		const end = el && el.selectionEnd != null ? el.selectionEnd : at;
		setField(lastField, val.slice(0, at) + tag + val.slice(end));
		queueMicrotask(() => {
			el?.focus();
			el?.setSelectionRange(at + tag.length, at + tag.length);
		});
	}
	const track = (f: 'subject' | 'body' | 'button') => (e: FocusEvent) => {
		lastEl = e.currentTarget as HTMLInputElement;
		lastField = f;
	};

	// Vorschau
	let device = $state<'pc' | 'handy'>('pc');
	let view = $state<'html' | 'text'>('html');
	let preview = $derived(renderTemplate(store, key, vars, { instance: data.instance, url: data.base + '/admin' }));

	// Speichern / Testmail
	let busy = $state(false);
	let testTo = $state('');
	$effect(() => {
		testTo = data.myEmail;
	});
	async function post(action: string, payload: unknown) {
		busy = true;
		const fd = new FormData();
		fd.set('json', JSON.stringify(payload));
		const res = await fetch('?/' + action, { method: 'POST', body: fd, headers: { 'x-sveltekit-action': 'true' } });
		const result = deserialize(await res.text());
		await applyAction(result);
		if (action === 'save' && result.type === 'success') await invalidateAll();
		busy = false;
	}
	const ACCENTS = ['#ffb878', '#7ee8f0', '#8ff0c4', '#c9a7ff', '#ff8a9a', '#2563eb', '#15123a'];
</script>

<svelte:window onbeforeunload={(e) => dirty && e.preventDefault()} />

<Head title={tr('E-Mail-Vorlagen')} desc="Texte und Aussehen der Mails, die ViuCore verschickt. Die Vorschau rechts zeigt die Mail mit Testdaten – genau so, wie sie ankommt.">
	{#snippet actions()}
		<a class={BTN} href="/admin/email">{tr('Zurück zu E-Mail')}</a>
		<button class={BTN_PRIMARY} disabled={!dirty || busy} onclick={() => post('save', store)}>{dirty ? tr('Speichern') : tr('Gespeichert')}</button>
	{/snippet}
</Head>

{#if form && 'error' in form && form.error}<p role="alert" class="mb-5 rounded-2xl bg-red-400/10 px-4 py-3 text-red-100">{tr(form.error ?? '')}</p>{/if}
{#if form && 'ok' in form && form.ok}<p role="status" class="mb-5 rounded-2xl bg-mint/10 px-4 py-3 text-mint">{tr(String(form.ok))}</p>{/if}

<div class="mb-5 flex flex-wrap gap-2" role="tablist" aria-label={tr('Vorlagen')}>
	{#each TEMPLATES as t (t.key)}
		<button role="tab" aria-selected={key === t.key} class="inline-flex min-h-11 items-center gap-2 rounded-xl px-4 text-sm font-medium {key === t.key ? 'bg-white/15 text-ink' : 'bg-white/5 text-white/75 hover:bg-white/10'}" onclick={() => pick(t.key)}>
			{tr(t.label ?? '')}{#if isChanged(t.key)}<span class="h-2 w-2 rounded-full bg-glow" title="angepasst"></span>{/if}
		</button>
	{/each}
</div>

<div class="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
	<!-- Bearbeiten -->
	<div class="grid content-start gap-6">
		<section class="{PANEL} grid gap-4 p-5 sm:p-6" aria-labelledby="h-tpl">
			<div>
				<h2 id="h-tpl" class="text-lg font-semibold">{tr(def.label ?? '')}</h2>
				<p class={HINT}>{def.when}</p>
			</div>
			<label class="grid gap-1 text-sm">{tr('Betreff')}<input class={FIELD} value={cur.subject} oninput={(e) => setField('subject', e.currentTarget.value)} onfocus={track('subject')} /></label>
			<label class="grid gap-1 text-sm">{tr('Text')}<textarea class="{FIELD} min-h-56 font-mono text-[13px] leading-relaxed" value={cur.body} oninput={(e) => setField('body', e.currentTarget.value)} onfocus={track('body')}></textarea></label>
			{#if def.hasButton}
				<label class="grid gap-1 text-sm">{tr('Knopf-Beschriftung (leer = kein Knopf)')}<input class={FIELD} value={cur.button} oninput={(e) => setField('button', e.currentTarget.value)} onfocus={track('button')} /></label>
			{/if}
			<div class="grid gap-2">
				<span class="text-sm">{tr('Platzhalter einfügen')} <span class={HINT}>{tr('(an der Cursor-Position im zuletzt gewählten Feld)')}</span></span>
				<div class="flex flex-wrap gap-2">
					{#each def.vars as v (v.name)}
						<button type="button" class="inline-flex min-h-11 items-center gap-2 rounded-xl bg-white/5 px-3 text-sm hover:bg-white/10" title={tr(v.label ?? '')} onclick={() => insertVar(v.name)}><code class="text-glow">{`{{${v.name}}}`}</code><span class="text-white/60">{tr(v.label ?? '')}</span></button>
					{/each}
				</div>
				<p class={HINT}>{tr('Leerzeile = neuer Absatz ·')} <code>{tr('**fett**')}</code> · <code>{tr('{{#name}}')}…{tr('{{/name}}')}</code> {tr('erscheint nur, wenn der Wert nicht leer ist.')}</p>
			</div>
			<div class="flex justify-end">
				<button class={BTN} disabled={!isChanged(key)} onclick={reset}>{tr('Auf Standard zurücksetzen')}</button>
			</div>
		</section>

		<section class="{PANEL} grid gap-4 p-5 sm:p-6" aria-labelledby="h-look">
			<div>
				<h2 id="h-look" class="text-lg font-semibold">{tr('Aussehen aller Mails')}</h2>
				<p class={HINT}>{tr('Gilt für jede Mail von ViuCore.')}</p>
			</div>
			<div class="grid gap-2 text-sm">
				{tr('Akzentfarbe (Knopf und Punkt in der Kopfzeile)')}
				<div class="flex flex-wrap items-center gap-2">
					{#each ACCENTS as c (c)}
						<button type="button" class="h-11 w-11 rounded-xl border-2 {store.layout.accent === c ? 'border-white' : 'border-transparent'}" style="background:{c}" aria-label={tr('Farbe {c}', { c: c })} aria-pressed={store.layout.accent === c} onclick={() => (store.layout.accent = c)}></button>
					{/each}
					<label class="inline-flex min-h-11 items-center gap-2 rounded-xl bg-white/5 px-3">{tr('Eigene')}<input type="color" class="h-7 w-10 cursor-pointer rounded border-0 bg-transparent" bind:value={store.layout.accent} /></label>
				</div>
			</div>
			<label class="grid gap-1 text-sm">{tr('Anrede vor jedem Text (optional)')}<input class={FIELD} bind:value={store.layout.greeting} placeholder={tr('z. B. Moin aus dem Smart Home,')} /></label>
			<label class="grid gap-1 text-sm">{tr('Fußzeile')}<textarea class="{FIELD} min-h-20" bind:value={store.layout.footer}></textarea></label>
		</section>
	</div>

	<!-- Vorschau -->
	<div class="grid content-start gap-6 xl:sticky xl:top-6">
		<section class="{PANEL} grid gap-3 p-4 sm:p-5" aria-labelledby="h-prev">
			<div class="flex flex-wrap items-center justify-between gap-2">
				<h2 id="h-prev" class="text-lg font-semibold">{tr('Vorschau')}</h2>
				<div class="flex gap-1 rounded-xl bg-black/20 p-1 text-sm" role="group" aria-label={tr('Ansicht')}>
					{#each [['pc', tr('PC')], ['handy', tr('Handy')]] as [k, l] (k)}<button class="min-h-9 rounded-lg px-3 {device === k ? 'bg-white/15 font-medium' : 'text-white/70'}" aria-pressed={device === k} onclick={() => (device = k as 'pc')}>{l}</button>{/each}
					<span class="mx-1 w-px bg-white/10"></span>
					{#each [['html', tr('Gestaltet')], ['text', tr('Nur Text')]] as [k, l] (k)}<button class="min-h-9 rounded-lg px-3 {view === k ? 'bg-white/15 font-medium' : 'text-white/70'}" aria-pressed={view === k} onclick={() => (view = k as 'html')}>{l}</button>{/each}
				</div>
			</div>
			<div class="rounded-xl bg-white/5 px-3 py-2 text-sm">
				<div class="text-white/60">{tr('Betreff')}</div>
				<div class="font-medium break-words">{preview.subject}</div>
			</div>
			<div class="flex justify-center overflow-hidden rounded-xl bg-[#f4f2f7]">
				{#if view === 'html'}
					<iframe title={tr('Vorschau der E-Mail')} sandbox="" srcdoc={preview.html} class="h-[560px] border-0 bg-[#f4f2f7] transition-[width]" style="width:{device === 'pc' ? '100%' : '375px'}"></iframe>
				{:else}
					<pre class="h-[560px] w-full overflow-auto p-5 font-mono text-[13px] whitespace-pre-wrap text-[#1b1830]">{preview.text}</pre>
				{/if}
			</div>
		</section>

		<section class="{PANEL} grid gap-3 p-4 sm:p-5" aria-labelledby="h-data">
			<div class="flex flex-wrap items-center justify-between gap-2">
				<h2 id="h-data" class="text-lg font-semibold">{tr('Testdaten')}</h2>
				{#if def.samples.length > 1}
					<div class="flex gap-1" role="group" aria-label={tr('Beispieldaten')}>
						{#each def.samples as _, i (i)}<button class="min-h-9 rounded-lg px-3 text-sm {sample === i ? 'bg-white/15 font-medium' : 'bg-white/5 text-white/70'}" aria-pressed={sample === i} onclick={() => (sample = i)}>{tr('Beispiel')} {i + 1}</button>{/each}
					</div>
				{/if}
			</div>
			<div class="grid gap-3 sm:grid-cols-2">
				{#each def.vars as v (v.name)}
					<label class="grid gap-1 text-sm {/\n/.test(vars[v.name] ?? '') || v.name === 'neu' || v.name === 'behoben' || v.name === 'nachricht' ? 'sm:col-span-2' : ''}">
						<span>{tr(v.label ?? '')} <code class="text-xs text-white/50">{`{{${v.name}}}`}</code></span>
						{#if v.name === 'neu' || v.name === 'behoben' || v.name === 'nachricht'}
							<textarea class="{FIELD} min-h-16 text-sm" bind:value={vars[v.name]}></textarea>
						{:else}
							<input class={FIELD} bind:value={vars[v.name]} />
						{/if}
					</label>
				{/each}
			</div>
			<div class="flex flex-wrap items-end gap-2 border-t border-white/10 pt-3">
				<label class="grid flex-1 gap-1 text-sm">{tr('Testmail an')}<input type="email" class={FIELD} bind:value={testTo} placeholder={tr('deine@adresse.de')} /></label>
				<button class={BTN} disabled={busy || !data.ready} title={data.ready ? tr('Schickt genau diese Vorschau (auch ungespeichert)') : tr('E-Mail ist noch nicht eingerichtet')} onclick={() => post('test', { store, key, vars, to: testTo })}>{tr('Testmail senden')}</button>
			</div>
			{#if !data.ready}<p class={HINT}>{tr('Zum Senden zuerst unter Verwaltung → E-Mail den Postausgang einrichten. Die Vorschau funktioniert auch ohne.')}</p>{/if}
		</section>
	</div>
</div>
