<script lang="ts">
	import { t as tr, gebiet } from '#lib/i18n.svelte.ts';
	// Manueller Plan als Interview: gleiche Fenster wie beim KI-Plan, aber alles selbst eingetragen
	import { BTN, BTN_DANGER, BTN_PRIMARY, FIELD, SELECT, HINT } from '#lib/admin/ui.ts';
	import { mitZeit, parseSoll, sollText, type Glutwerk, type Ort, type Schritt } from '#lib/glutwerk.ts';
	import InterviewFenster from './InterviewFenster.svelte';

	let { offen = $bindable(), kammern, busy, fehler, speichern, editor, beispiel }: {
		offen: boolean;
		kammern: { kammerA: string; kammerB: string };
		busy: boolean;
		fehler: string;
		speichern: (p: Glutwerk) => void;
		editor: (p: Glutwerk) => void;
		beispiel: () => void;
	} = $props();

	/** vor = Tage vor dem Servieren */
	type Eintrag = Schritt & { vor: number };
	const iso = (d: Date) => d.toLocaleDateString('sv');
	const in_ = (n: number) => iso(new Date(Date.now() + n * 86_400_000));
	const samstag = in_((6 - new Date().getDay() + 7) % 7 || 7);
	const leer = () => ({ name: '', portionen: '', datum: '', zeit: '18:00', kammerA: kammern.kammerA, kammerB: kammern.kammerB, zutaten: '', zubereitung: '' });
	const leerSchritt = (): Eintrag => ({ vor: 0, zeit: '', ort: 'a', wo: '', soll: '', text: '' });
	let a = $state(leer());
	let liste = $state<Eintrag[]>([]);
	let s = $state(leerSchritt());
	let bearbeitet = $state(-1); // Stelle in der Liste, die gerade geändert wird
	let meldung = $state('');
	let nr = $state(0);

	const FRAGEN = [
		{ titel: 'Wie soll der Plan heißen?', tipp: 'Unter diesem Namen findest du ihn später in der Liste.' },
		{ titel: 'Für wie viele Personen?', tipp: 'Steht später beim Rezept. Darf leer bleiben.' },
		{ titel: 'Wann soll das Essen auf dem Tisch stehen?', tipp: 'Das Datum kannst du auch später eintragen.' },
		{ titel: 'Welche Kammern nutzt du?', tipp: 'So heißen sie im Zeitplan und in den Widgets.' },
		{ titel: 'Was brauchst du an Zutaten?', tipp: 'Eine Zutat je Zeile, dann passt sie auf den Einkaufszettel. Darf leer bleiben.' },
		{ titel: 'Wie wird es zubereitet?', tipp: 'Ein Absatz je Schritt. Darf leer bleiben.' },
		{ titel: 'Was passiert wann?', tipp: 'Trage die Schritte einzeln ein. ViuCore sortiert sie nach Uhrzeit.' },
		{ titel: 'Passt alles so?', tipp: '' }
	];
	const NAMEN = ['Pulled Pork', 'Brisket', 'Spareribs', 'Pollo fino', 'Steaks', 'Lachs'];
	const PERSONEN = ['2 Personen', '4 Personen', '6 Personen', '10 Personen', '15 Personen', '25 Personen'];
	const AUFGABEN = ['Vorheizen', 'Auflegen', 'Wenden', 'Einpacken', 'Ruhen lassen', 'Kammer ausschalten'];
	const CHIP = 'min-h-11 rounded-full border px-4 text-sm font-medium ';
	const chip = (an: boolean) => CHIP + (an ? 'border-glow bg-glow/15' : 'border-[var(--vc-line)] hover:bg-white/[.06]');

	let weiterOk = $derived(nr === 0 ? !!a.name.trim() : nr === 2 ? !!a.zeit : nr === 3 ? !!a.kammerA.trim() && !!a.kammerB.trim() : true);
	let ueberspringen = $derived((nr === 1 && !a.portionen.trim()) || (nr === 4 && !a.zutaten.trim()) || (nr === 5 && !a.zubereitung.trim()) || (nr === 6 && !liste.length && !s.text.trim() && !s.zeit));

	const sortiert = (l: Eintrag[]) => l.toSorted((x, y) => y.vor - x.vor || x.zeit.localeCompare(y.zeit));
	/** Eingetragene Schritte plus Servieren zur Zielzeit */
	let ablauf = $derived(sortiert([...liste, { vor: 0, zeit: a.zeit, ort: '' as Ort, wo: tr('Tisch'), soll: '', text: tr('Servieren') }]));
	function planAus(l: Eintrag[]): Glutwerk {
		const d = new Date((a.datum || '2026-01-10') + 'T12:00');
		d.setDate(d.getDate() - (l[0]?.vor ?? 0));
		return { id: '', name: a.name, datum: a.datum && iso(d), portionen: a.portionen, kammerA: a.kammerA, kammerB: a.kammerB, zutaten: a.zutaten, zubereitung: a.zubereitung, schritte: l.map(({ vor: _, ...x }) => ({ ...x })) };
	}
	// Der Plan kennt nur Uhrzeiten; ein neuer Tag beginnt, wenn sie zurückspringt. Größere Lücken lassen sich nicht speichern.
	let luecke = $derived(mitZeit({ ...planAus(ablauf), datum: '2026-01-10' }).some((x, i) => x.tag !== ablauf[0].vor - ablauf[i].vor));

	function uebernehmen(): boolean {
		meldung = '';
		if (!s.zeit) meldung = 'Bitte eine Uhrzeit eintragen.';
		else if (!s.text.trim()) meldung = 'Bitte eintragen, was zu tun ist.';
		else if (s.ort && s.soll.trim() && parseSoll(s.soll) === undefined) meldung = 'Sollwert bitte als 120, 110-120 oder aus eintragen.';
		else if (bearbeitet < 0 && liste.length >= 59) meldung = 'Mehr als 60 Schritte gehen nicht.';
		if (meldung) return false;
		const neu = { ...$state.snapshot(s), soll: s.ort ? s.soll.trim() : '', wo: s.ort ? '' : s.wo.trim(), text: s.text.trim() };
		if (bearbeitet >= 0) liste[bearbeitet] = neu;
		else liste.push(neu);
		bearbeitet = -1;
		s = { ...leerSchritt(), vor: neu.vor, ort: neu.ort, wo: neu.wo };
		return true;
	}
	function vorWeiter() {
		if (nr !== 6) return true;
		if ((bearbeitet >= 0 || s.text.trim() || s.zeit) && !uebernehmen()) return false; // angefangenen Schritt nicht verlieren
		if (luecke) return false;
		return true;
	}
	function aendern(e: Eintrag) {
		bearbeitet = liste.indexOf(e);
		s = { ...$state.snapshot(e) };
		meldung = '';
	}
	function entfernen(e: Eintrag) {
		liste.splice(liste.indexOf(e), 1);
		if (bearbeitet >= 0) s = leerSchritt();
		bearbeitet = -1;
	}
	const enter = (e: KeyboardEvent) => {
		if (e.key !== 'Enter' || (e.target as HTMLElement).tagName !== 'INPUT') return;
		e.preventDefault(); // Enter fügt den Schritt hinzu, statt zur nächsten Frage zu springen
		uebernehmen();
	};
	export function zuruecksetzen() {
		a = leer();
		liste = [];
		s = leerSchritt();
		bearbeitet = -1;
		meldung = '';
		nr = 0;
	}

	const tag = (d: string) => (d ? new Date(d + 'T12:00').toLocaleDateString(gebiet(), { weekday: 'long', day: 'numeric', month: 'long' }) : tr('Ohne Datum'));
	const tagName = (vor: number) => (vor === 0 ? tr('Grilltag') : vor === 1 ? tr('Tag davor') : tr('{n} Tage davor', { n: vor }));
	const ortName = (x: Schritt) => (x.ort === 'a' ? a.kammerA : x.ort === 'b' ? a.kammerB : x.wo);
	const soll = (x: Schritt) => {
		const w = x.ort ? parseSoll(x.soll) : undefined;
		return w ? ' · ' + sollText(w) : w === null ? ' · ' + tr('aus') : '';
	};
	const zeilen = (t: string) => t.split('\n').filter((z) => z.trim()).length;
	let antworten = $derived([
		[tr('Name'), a.name, 0],
		[tr('Personen'), a.portionen || '–', 1],
		[tr('Servieren'), `${tag(a.datum)}, ${a.zeit}`, 2],
		[tr('Kammern'), `${a.kammerA}, ${a.kammerB}`, 3],
		[tr('Zutaten'), zeilen(a.zutaten) || '–', 4],
		[tr('Zubereitung'), zeilen(a.zubereitung) ? tr('{n} Absätze', { n: zeilen(a.zubereitung) }) : '–', 5],
		[tr('Zeitplan'), tr('{n} Schritte', { n: ablauf.length }), 6]
	] as [string, string, number][]);
</script>

<InterviewFenster bind:offen bind:nr fragen={FRAGEN} {weiterOk} {ueberspringen} {vorWeiter} fertig={() => !busy && speichern(planAus(ablauf))}>
	{#snippet children(id)}
		{#if nr === 0}
			<input data-fokus class="{FIELD} w-full min-w-0" bind:value={a.name} maxlength="60" aria-labelledby={id} placeholder={tr('z. B. Pulled Pork')} />
			<div class="flex flex-wrap gap-2">
				{#each NAMEN as w (w)}<button type="button" aria-pressed={a.name === tr(w)} onclick={() => (a.name = tr(w))} class={chip(a.name === tr(w))}>{tr(w)}</button>{/each}
			</div>
			<div><button type="button" class="min-h-11 text-sm text-glow underline" onclick={beispiel}>{tr('Lieber ein fertiges Beispiel öffnen')}</button></div>
		{:else if nr === 1}
			<input data-fokus class="{FIELD} w-full min-w-0" bind:value={a.portionen} maxlength="40" aria-labelledby={id} placeholder={tr('z. B. 10 Personen')} />
			<div class="flex flex-wrap gap-2">
				{#each PERSONEN as w (w)}<button type="button" aria-pressed={a.portionen === tr(w)} onclick={() => (a.portionen = tr(w))} class={chip(a.portionen === tr(w))}>{tr(w)}</button>{/each}
			</div>
		{:else if nr === 2}
			<div class="flex flex-wrap gap-2">
				{#each [['Heute', in_(0)], ['Morgen', in_(1)], ['Samstag', samstag], ['Noch offen', '']] as [n, d] (n)}
					<button type="button" aria-pressed={a.datum === d} onclick={() => (a.datum = d)} class={chip(a.datum === d)}>{tr(n)}</button>
				{/each}
			</div>
			<div class="grid gap-4 sm:grid-cols-2">
				<label class="grid gap-1 text-sm">{tr('Datum')}<input data-fokus type="date" class="{FIELD} w-full min-w-0" bind:value={a.datum} /></label>
				<label class="grid gap-1 text-sm">{tr('Uhrzeit')}<input type="time" class="{FIELD} w-full min-w-0" bind:value={a.zeit} required /></label>
			</div>
		{:else if nr === 3}
			<div class="grid gap-4 sm:grid-cols-2">
				<label class="grid gap-1 text-sm">{tr('Name der Kammer 1')}<input data-fokus class="{FIELD} w-full min-w-0" bind:value={a.kammerA} maxlength="30" /></label>
				<label class="grid gap-1 text-sm">{tr('Name der Kammer 2')}<input class="{FIELD} w-full min-w-0" bind:value={a.kammerB} maxlength="30" /></label>
			</div>
		{:else if nr === 4}
			<textarea data-fokus class="{FIELD} w-full min-w-0" rows="9" bind:value={a.zutaten} maxlength="4000" aria-labelledby={id} placeholder={tr('3 kg Schweinenacken') + '\n' + tr('2 EL Paprikapulver')}></textarea>
		{:else if nr === 5}
			<textarea data-fokus class="{FIELD} w-full min-w-0" rows="9" bind:value={a.zubereitung} maxlength="8000" aria-labelledby={id}></textarea>
		{:else if nr === 6}
			<!-- svelte-ignore a11y_no_static_element_interactions -->
			<div class="grid gap-3" onkeydown={enter}>
				<div class="grid grid-cols-2 gap-3">
					<label class="grid gap-1 text-sm">{tr('Tag')}
						<select class="{SELECT} w-full min-w-0" bind:value={s.vor}>{#each [0, 1, 2, 3] as v (v)}<option value={v}>{tagName(v)}</option>{/each}</select>
					</label>
					<label class="grid gap-1 text-sm">{tr('Uhrzeit')}<input data-fokus type="time" class="{FIELD} w-full min-w-0" bind:value={s.zeit} /></label>
					<label class="grid gap-1 text-sm">{tr('Ort')}
						<select class="{SELECT} w-full min-w-0" bind:value={s.ort}>
							<option value="a">{a.kammerA}</option>
							<option value="b">{a.kammerB}</option>
							<option value="">{tr('Anderer Ort')}</option>
						</select>
					</label>
					{#if s.ort}
						<label class="grid gap-1 text-sm">{tr('Sollwert (°C)')}<input class="{FIELD} w-full min-w-0" bind:value={s.soll} maxlength="12" placeholder={tr('bleibt gleich')} /></label>
					{:else}
						<label class="grid gap-1 text-sm">{tr('Name des Ortes')}<input class="{FIELD} w-full min-w-0" bind:value={s.wo} maxlength="40" placeholder={tr('z. B. Backofen')} /></label>
					{/if}
				</div>
				<label class="grid gap-1 text-sm">{tr('Was ist zu tun?')}<input class="{FIELD} w-full min-w-0" bind:value={s.text} maxlength="160" /></label>
				<div class="flex flex-wrap gap-2">
					{#each AUFGABEN as w (w)}
						<button type="button" onclick={() => { s.text = tr(w); if (w === 'Kammer ausschalten' && s.ort) s.soll = 'aus'; }} class={chip(s.text === tr(w))}>{tr(w)}</button>
					{/each}
				</div>
				{#if meldung}<p role="alert" data-kein-echo class="rounded-2xl bg-red-400/10 px-4 py-3 text-sm text-red-100">{tr(meldung)}</p>{/if}
				<div class="flex flex-wrap gap-2">
					<button type="button" class={BTN} onclick={uebernehmen}>{bearbeitet >= 0 ? tr('Änderung übernehmen') : tr('Schritt hinzufügen')}</button>
					{#if bearbeitet >= 0}<button type="button" class={BTN} onclick={() => { bearbeitet = -1; s = leerSchritt(); meldung = ''; }}>{tr('Abbrechen')}</button>{/if}
				</div>
			</div>
			<ol class="divide-y divide-[var(--vc-line)] border-t border-[var(--vc-line)] text-sm" aria-label={tr('Zeitplan')}>
				{#each ablauf as x, i (i)}
					{@const eigen = liste.includes(x)}
					<li class="flex items-center gap-3 py-2">
						<span class="w-20 shrink-0"><b class="font-medium tabular-nums">{x.zeit}</b><span class="block text-xs text-muted">{tagName(x.vor)}</span></span>
						<span class="min-w-0 flex-1 break-words">{x.text}<span class="block text-xs text-muted">{ortName(x)}{soll(x)}</span></span>
						{#if eigen}
							<button type="button" class="min-h-10 rounded-lg px-2 text-glow underline" aria-label={tr('{name} ändern', { name: x.text })} onclick={() => aendern(x)}>{tr('Ändern')}</button>
							<button type="button" class="{BTN_DANGER} !px-3" aria-label={tr('{name} löschen', { name: x.text })} onclick={() => entfernen(x)}>×</button>
						{/if}
					</li>
				{/each}
			</ol>
			{#if luecke}<p role="alert" data-kein-echo class="rounded-2xl bg-amber-300/15 px-4 py-3 text-sm">{tr('Zwischen zwei Schritten müssen weniger als 24 Stunden liegen. Bitte einen Schritt dazwischen eintragen, zum Beispiel „Temperatur prüfen“.')}</p>{/if}
		{:else}
			{#if fehler}<p role="alert" data-kein-echo class="rounded-2xl bg-red-400/10 px-4 py-3 text-sm text-red-100">{tr(fehler)}</p>{/if}
			<dl class="divide-y divide-[var(--vc-line)]">
				{#each antworten as [name, wert, n] (n)}
					<div class="flex items-center gap-3 py-1.5">
						<dt class="w-24 shrink-0 text-sm text-muted">{name}</dt>
						<dd class="min-w-0 flex-1 text-sm font-medium break-words">{wert}</dd>
						<button type="button" class="min-h-10 rounded-lg px-2 text-sm text-glow underline" aria-label={tr('{name} ändern', { name })} onclick={() => (nr = n)}>{tr('Ändern')}</button>
					</div>
				{/each}
			</dl>
			{#if !a.datum}<p class={HINT}>{tr('Ohne Datum lässt sich der Plan speichern, aber noch nicht aktivieren.')}</p>{/if}
		{/if}
	{/snippet}
	{#snippet ende()}
		<div class="flex flex-wrap gap-2">
			<button type="button" class={BTN} disabled={busy || luecke} onclick={() => editor(planAus(ablauf))}>{tr('Im Editor öffnen')}</button>
			<button data-fokus class={BTN_PRIMARY} disabled={busy || luecke || !a.name.trim()}>{tr('Plan speichern')}</button>
		</div>
	{/snippet}
</InterviewFenster>
