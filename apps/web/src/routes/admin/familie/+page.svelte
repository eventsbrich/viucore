<script lang="ts">
	import { t as tr } from '#lib/i18n.svelte.ts';
	// Familien-Board einrichten: Personen, wiederkehrende Aufgaben mit Sternen, Belohnung
	import { applyAction, deserialize } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import type { PageProps } from './$types';
	import Head from '#lib/admin/Head.svelte';
	import { uid } from '#lib/util.ts'; // ohne HTTPS gibt es crypto.randomUUID nicht (Zugriff über http://IP)
	import { PANEL, BTN, BTN_PRIMARY, BTN_DANGER, FIELD, SELECT, HINT } from '#lib/admin/ui.ts';
	import { ALTER, AUFWAND, BADGES, FARBEN, WDH, badges, dayKey, level, taskXp, totalXp, weekGoal, weekXp, type Aufgabe, type Person, type Termin, type Wecker } from '#lib/familie.ts';
	import WeckerEditor from '#lib/widgets/WeckerEditor.svelte';

	let { data, form }: PageProps = $props();
	let busy = $state(false);
	let personen = $state<Person[]>([]);
	let aufgaben = $state<Aufgabe[]>([]);
	let ziel = $state(0);
	let belohnung = $state('');
	let termine = $state<Termin[]>([]);
	let wecker = $state<Record<string, Wecker[]>>({});
	let saved = $state('');
	$effect(() => {
		const f = data.familie;
		personen = structuredClone(f.personen);
		aufgaben = structuredClone(f.aufgaben);
		ziel = f.ziel;
		belohnung = f.belohnung;
		const t = structuredClone(f.termine ?? []).sort((a, b) => a.datum.localeCompare(b.datum));
		termine = t;
		const wk: Record<string, Wecker[]> = {};
		for (const p of f.personen) wk[p.id] = structuredClone((f.wecker ?? []).filter((w) => w.person === p.id));
		wecker = wk;
		saved = JSON.stringify([f.personen, f.aufgaben, f.ziel, f.belohnung, t, wk]);
	});
	let dirty = $derived(JSON.stringify([personen, aufgaben, ziel, belohnung, termine, wecker]) !== saved);
	/** Wecker aller (noch vorhandenen) Personen für das Speichern */
	const alleWecker = () => personen.flatMap((p) => (wecker[p.id] ?? []).map((w) => ({ ...w, person: p.id })));
	async function probe(w: Wecker): Promise<string | void> {
		const r = await fetch('/api/familie', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'weckerTest', person: w.person, wecker: [w] }) });
		if (!r.ok) return (await r.json().catch(() => null))?.message ?? tr('Fehler');
	}

	async function post(action: string, payload: unknown = null) {
		busy = true;
		const fd = new FormData();
		fd.set('json', JSON.stringify(payload));
		const res = await fetch('?/' + action, { method: 'POST', body: fd, headers: { 'x-sveltekit-action': 'true' } });
		await applyAction(deserialize(await res.text()));
		await invalidateAll();
		busy = false;
	}
	const addPerson = () => (personen = [...personen, { id: uid(), name: '', farbe: FARBEN[personen.length % FARBEN.length], emoji: '', alter: 'kind', ziel: 0 }]);
	const addTask = () => (aufgaben = [...aufgaben, { id: uid(), titel: '', emoji: '', person: personen[0]?.id ?? '', sterne: 1, tage: [1, 2, 3, 4, 5], done: {} }]);
	const now = new Date();
	const DAYS: [number, string][] = [[1, tr('Mo')], [2, tr('Di')], [3, tr('Mi')], [4, tr('Do')], [5, tr('Fr')], [6, tr('Sa')], [0, tr('So')]];
	const toggleDay = (a: Aufgabe, d: number) => (a.tage = a.tage.includes(d) ? a.tage.filter((x) => x !== d) : [...a.tage, d]);
	const addTermin = () => (termine = [...termine, { id: uid(), titel: '', datum: dayKey(now), personen: [], wdh: 'nie' }]);
	const toggleWer = (t: Termin, id: string) => (t.personen = t.personen.includes(id) ? t.personen.filter((x) => x !== id) : [...t.personen, id]);
	const IDEEN = [tr('Zimmer aufräumen'), tr('Tisch decken'), tr('Spülmaschine ausräumen'), tr('Müll rausbringen'), tr('Hausaufgaben'), tr('Zähne putzen'), tr('Pflanzen gießen'), tr('Haustier füttern')];
</script>

<svelte:window onbeforeunload={(e) => dirty && e.preventDefault()} />

<Head title={tr('Familie')} desc="Aufgaben als Spiel – fair nach Alter, mit Leveln, Serien, Abzeichen und gemeinsamem Team-Ziel. Dazu Termine und Essensplan. Auf den Tablets mit den Widgets „Familien-Board“, „Familienkalender“ und „Essensplan“.">
	{#snippet actions()}<button class={BTN_PRIMARY} disabled={!dirty || busy} onclick={() => post('save', { personen, aufgaben, ziel, belohnung, termine, wecker: alleWecker() })}>{dirty ? tr('Speichern') : tr('Gespeichert')}</button>{/snippet}
</Head>

{#if form && 'ok' in form && form.ok}<p role="status" class="mb-5 rounded-2xl bg-mint/10 px-4 py-3 text-mint">{tr(String(form.ok))}</p>{/if}

<section class="{PANEL} mb-6 grid gap-4 p-5 sm:p-6" aria-labelledby="h-pers">
	<h2 id="h-pers" class="text-lg font-semibold">{tr('Personen')}</h2>
	{#each personen as p, i (p.id)}
		<div class="flex flex-wrap items-center gap-2">
			<span class="grid h-11 w-11 shrink-0 place-items-center rounded-full text-[18px] font-semibold text-[#14112a]" style="background:{p.farbe}">{p.emoji || p.name.slice(0, 1).toUpperCase() || '?'}</span>
			<input class="{FIELD} min-w-40 flex-1" bind:value={p.name} placeholder={tr('Name')} aria-label={tr('Name')} />
			<input class="{FIELD} w-20 text-center" bind:value={p.emoji} placeholder="🙂" aria-label={tr('Emoji (optional)')} maxlength="4" />
			<div class="flex gap-1" role="group" aria-label={tr('Farbe')}>
				{#each FARBEN as c (c)}<button type="button" class="h-11 w-11 rounded-xl border-2 {p.farbe === c ? 'border-white' : 'border-transparent'}" style="background:{c}" aria-label={tr('Farbe {c}', { c: c })} aria-pressed={p.farbe === c} onclick={() => (p.farbe = c)}></button>{/each}
			</div>
			<select class={SELECT} bind:value={p.alter} aria-label={tr('Altersgruppe')}>
				{#each ALTER as al (al.value)}<option value={al.value}>{tr(al.label ?? '')}</option>{/each}
			</select>
			<select class={SELECT} bind:value={p.echo} aria-label={tr('Echo im Zimmer (für Wecker)')} title={tr('Echo im Zimmer (für Wecker)')}>
				<option value={undefined}>{tr('kein Echo')}</option>
				{#each data.echos as e (e.id)}<option value={e.id}>🔊 {e.name}{e.online ? '' : ' ' + tr('(offline)')}</option>{/each}
				{#if p.echo && !data.echos.some((e) => e.id === p.echo)}<option value={p.echo}>{p.echo}</option>{/if}
			</select>
			<select class={SELECT} bind:value={p.tablet} aria-label={tr('Eigenes Tablet (Wecker dort selbst stellen)')} title={tr('Eigenes Tablet (Wecker dort selbst stellen)')}>
				<option value={undefined}>{tr('kein Tablet')}</option>
				{#each data.tablets as d (d.id)}<option value={d.id}>📱 {d.name}</option>{/each}
			</select>
			<label class="flex items-center gap-1 text-xs text-muted">{tr('Wochenziel')}<input type="number" min="0" max="2000" step="10" class="{FIELD} w-24" bind:value={p.ziel} placeholder={String(weekGoal({ ...p, ziel: 0 }))} aria-label={tr('Eigenes Wochenziel in XP (leer = nach Alter)')} /></label>
			{#if data.familie.personen.some((x) => x.id === p.id)}
				{@const lv = level(totalXp(data.familie, p.id))}
				{@const bg = badges(data.familie, p.id, now)}
				<span class="text-sm text-muted tabular-nums" title={BADGES.filter((b) => bg.has(b.id)).map((b) => b.emoji + ' ' + b.name).join(', ')}>{tr('Lv')} {lv.n} {tr(lv.titel ?? '')} · {Math.round((weekXp(data.familie, p.id, now) / weekGoal(p)) * 100)} {tr('% der Woche ·')} {bg.size} 🏅</span>
			{/if}
			<button class={BTN_DANGER} onclick={() => (personen = personen.filter((_, j) => j !== i))} aria-label="{p.name || tr('Person')} entfernen">{tr('Entfernen')}</button>
		</div>
	{/each}
	<div><button class={BTN} onclick={addPerson}>{tr('Person hinzufügen')}</button></div>
</section>

<section class="{PANEL} mb-6 grid gap-4 p-5 sm:p-6" aria-labelledby="h-auf">
	<div>
		<h2 id="h-auf" class="text-lg font-semibold">{tr('Aufgaben')}</h2>
		<p class={HINT}>{tr('„Wer will“ = jeder darf sie erledigen; auf dem Tablet wird dann gefragt, wer es war.')}</p>
	</div>
	{#each aufgaben as a, i (a.id)}
		<div class="grid gap-2 rounded-2xl bg-white/5 p-3">
			<div class="flex flex-wrap items-center gap-2">
				<input class="{FIELD} min-w-48 flex-1" bind:value={a.titel} placeholder={tr('z. B. Zimmer aufräumen')} aria-label={tr('Aufgabe')} list="ideen" />
				<select class={SELECT} bind:value={a.person} aria-label={tr('Für wen')}>
					<option value="">{tr('Wer will')}</option>
					{#each personen as p (p.id)}<option value={p.id}>{p.name || tr('ohne Namen')}</option>{/each}
				</select>
				<input class="{FIELD} w-16 text-center" bind:value={a.emoji} placeholder="🧹" maxlength="4" aria-label={tr('Emoji für kleine Kinder (optional)')} />
				<select class={SELECT} bind:value={a.sterne} aria-label={tr('Aufwand')}>
					{#each AUFWAND as w (w.value)}<option value={w.value}>{tr(w.label ?? '')}</option>{/each}
				</select>
				<span class="text-xs text-muted" title={tr('Punkte je Altersgruppe')}>{ALTER.map((al) => `${al.label.split(' ')[0]} ${taskXp({ ...a, sterne: Math.min(3, a.sterne) }, { id: '', name: '', farbe: '', emoji: '', alter: al.value })}`).join(' · ')} {tr('XP')}</span>
				<button class={BTN_DANGER} onclick={() => (aufgaben = aufgaben.filter((_, j) => j !== i))}>{tr('Entfernen')}</button>
			</div>
			<div class="flex flex-wrap gap-1" role="group" aria-label={tr('An welchen Tagen')}>
				{#each DAYS as [d, l] (d)}<button type="button" class="h-11 w-11 rounded-xl text-sm font-medium {a.tage.includes(d) ? 'bg-glow text-night' : 'bg-white/10 text-white/80'}" aria-pressed={a.tage.includes(d)} onclick={() => toggleDay(a, d)}>{l}</button>{/each}
			</div>
		</div>
	{/each}
	<datalist id="ideen">{#each IDEEN as x (x)}<option value={x}></option>{/each}</datalist>
	<div><button class={BTN} onclick={addTask} disabled={!personen.length}>{tr('Aufgabe hinzufügen')}</button>{#if !personen.length}<span class="ml-2 {HINT}">{tr('Zuerst eine Person anlegen.')}</span>{/if}</div>
</section>

<section class="{PANEL} mb-6 grid gap-4 p-5 sm:p-6" aria-labelledby="h-weck">
	<div>
		<h2 id="h-weck" class="text-lg font-semibold">{tr('Wecker')}</h2>
		<p class={HINT}>{tr('ViuCore weckt über den Echo, der oben bei der Person eingetragen ist: Weckton, Ansage oder Musik. Die Wecker lassen sich auch am Tablet stellen: im Familien-Board (Wecker-Knopf unter dem Namen) oder auf dem eigenen Tablet der Person mit dem Widget „Mein Wecker“. Klingelt nur, solange ViuCore läuft und der Echo erreichbar ist; „Alexa, stopp“ beendet Musik.')}</p>
		{#if !data.echos.length}<p class="{HINT} mt-1">{tr('Keine Echos gefunden – in Home Assistant die Integration „Alexa Devices“ einrichten.')}</p>{/if}
	</div>
	{#each personen.filter((p) => p.name) as p (p.id)}
		<div class="grid gap-2">
			<div class="flex items-center gap-2 font-semibold"><span class="grid h-8 w-8 place-items-center rounded-full text-[14px] text-[#14112a]" style="background:{p.farbe}">{p.emoji || p.name.slice(0, 1).toUpperCase()}</span>{p.name}<span class="text-xs font-normal text-muted">{p.echo ? '🔊 ' + (data.echos.find((e) => e.id === p.echo)?.name ?? p.echo) : tr('kein Echo – Wecker klingeln nicht')}</span></div>
			<WeckerEditor bind:wecker={() => wecker[p.id] ?? [], (v) => (wecker[p.id] = v)} person={p.id} farbe={p.farbe} onprobe={data.familie.personen.find((x) => x.id === p.id)?.echo ? probe : undefined} />
		</div>
	{/each}
</section>

<section class="{PANEL} mb-6 grid gap-4 p-5 sm:p-6" aria-labelledby="h-term">
	<div>
		<h2 id="h-term" class="text-lg font-semibold">{tr('Termine')}</h2>
		<p class={HINT}>{tr('Für das Widget „Familienkalender“ – lassen sich auch direkt am Tablet eintragen. Ohne Uhrzeit = ganztägig, ohne Person = ganze Familie. Bei „jedes Jahr“ zeigt der Kalender die Jahre seit dem ersten Datum (z. B. Geburtsjahr → Alter).')}</p>
	</div>
	{#each termine as t, i (t.id)}
		<div class="grid gap-2 rounded-2xl bg-white/5 p-3">
			<div class="flex flex-wrap items-center gap-2">
				<input class="{FIELD} w-16 text-center" bind:value={t.emoji} placeholder="🎂" maxlength="4" aria-label={tr('Symbol (optional)')} />
				<input class="{FIELD} min-w-48 flex-1" bind:value={t.titel} placeholder={tr('z. B. Zahnarzt Ben')} aria-label={tr('Titel')} />
				<input type="date" class={FIELD} bind:value={t.datum} aria-label={tr('Datum')} />
				<input type="date" class={FIELD} bind:value={t.bis} min={t.datum} aria-label={tr('bis (mehrtägig, optional)')} title={tr('bis (mehrtägig, optional)')} />
				<input type="time" class={FIELD} bind:value={t.zeit} aria-label={tr('Uhrzeit (leer = ganztägig)')} />
				<input type="time" class={FIELD} bind:value={t.ende} aria-label={tr('Ende (optional)')} />
				<select class={SELECT} bind:value={t.wdh} aria-label={tr('Wiederholen')}>
					{#each WDH as w (w.value)}<option value={w.value}>{tr(w.label ?? '')}</option>{/each}
				</select>
				<button class={BTN_DANGER} onclick={() => (termine = termine.filter((_, j) => j !== i))}>{tr('Entfernen')}</button>
			</div>
			<div class="flex flex-wrap items-center gap-1" role="group" aria-label={tr('Wer')}>
				{#each personen as p (p.id)}<button type="button" class="min-h-11 rounded-xl px-3 text-sm font-medium {t.personen.includes(p.id) ? 'text-night' : 'bg-white/10 text-white/80'}" style={t.personen.includes(p.id) ? 'background:' + p.farbe : ''} aria-pressed={t.personen.includes(p.id)} onclick={() => toggleWer(t, p.id)}>{p.emoji} {p.name || tr('ohne Namen')}</button>{/each}
				<input class="{FIELD} ml-auto min-w-40" bind:value={t.ort} placeholder={tr('Ort (optional)')} aria-label={tr('Ort')} />
			</div>
		</div>
	{/each}
	<div><button class={BTN} onclick={addTermin}>{tr('Termin hinzufügen')}</button></div>
</section>

<section class="{PANEL} grid gap-4 p-5 sm:p-6" aria-labelledby="h-ziel">
	<div>
		<h2 id="h-ziel" class="text-lg font-semibold">{tr('So funktioniert das Spiel')}</h2>
		<ul class="mt-2 grid gap-1 text-sm text-white/80">
			<li>• <b>{tr('Fair nach Alter:')}</b> {tr('XP = Aufwand × Altersfaktor (Klein ×1,5 · Kind ×1,25 · Teen/Erwachsen ×1). Jede Altersgruppe hat ein eigenes Wochenziel – gezeigt wird „% vom eigenen Ziel“.')}</li>
			<li>• <b>{tr('Serie 🔥:')}</b> {tr('an einem Tag alle eigenen Aufgaben geschafft → Serie +1. Ab 3 Tagen +10 %, ab 7 +25 %, ab 14 +50 % XP.')}</li>
			<li>• <b>{tr('Level & Titel:')}</b> {tr('Entdecker → Helfer → Macher → Profi → Held → Champion → Legende. Dazu Abzeichen zum Sammeln.')}</li>
			<li>• <b>{tr('Helfen lohnt sich:')}</b> {tr('„Wer will“-Aufgaben geben +25 % – das Tablet zeigt, wer gerade dran ist.')}</li>
			<li>• <b>{tr('Kleine Kinder')}</b> {tr('sehen Sterne 🌟 statt Zahlen und das Emoji der Aufgabe.')}</li>
		</ul>
	</div>
	<label class="grid gap-1 text-sm">{tr('Team-Belohnung – wenn alle ihr Wochenziel schaffen')}<input class={FIELD} bind:value={belohnung} placeholder={tr('z. B. Pizza-Abend')} /></label>
	<div class="flex flex-wrap items-center gap-2">
		<button class={BTN} disabled={busy} onclick={() => confirm(tr('Neue Runde: Level, XP und Serien aller Personen beginnen von vorn. Fortfahren?')) && post('reset')}>{tr('Neue Runde starten')}</button>
		<span class={HINT}>{tr('z. B. zu Schuljahresbeginn – erledigte Aufgaben bleiben gespeichert, zählen aber nicht mehr.')}</span>
	</div>
</section>
