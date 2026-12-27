<script lang="ts">
	import { t as tr, gebiet } from '#lib/i18n.svelte.ts';
	// KI-Plan als kurzes Interview: eine Frage je Schritt, am Ende Zusammenfassung und Anfrage an die KI
	import { tick } from 'svelte';
	import { BTN, BTN_PRIMARY, FIELD, SELECT, HINT } from '#lib/admin/ui.ts';
	import type { GlutKi } from '#lib/server/glutwerkki.ts';

	let { offen = $bindable(), ki, aufgaben, laeuft, fehler, fragen }: {
		offen: boolean;
		ki: GlutKi;
		aufgaben: { id: string; name: string; da: boolean }[];
		laeuft: boolean;
		fehler: string;
		fragen: (a: GlutKi & { wunsch: string; portionen: string; datum: string; zeit: string }) => void;
	} = $props();

	const iso = (d: Date) => d.toLocaleDateString('sv');
	const in_ = (n: number) => iso(new Date(Date.now() + n * 86_400_000));
	const samstag = in_((6 - new Date().getDay() + 7) % 7 || 7);
	const leer = { gericht: '', personen: '', geschmack: '', beilagen: '', datum: '', zeit: '18:00' };
	let a = $state({ ...leer });
	// svelte-ignore state_referenced_locally
	let grill = $state({ ...ki });
	let nr = $state(0);
	let dialog: HTMLDialogElement | undefined = $state();
	let kiDa = $derived(aufgaben.some((k) => k.da));

	const FRAGEN = [
		{ titel: 'Was soll auf den Grill?', tipp: 'Gern mit Fleischstück und Menge, auch mehrere Gerichte.', wahl: ['Pulled Pork', 'Brisket', 'Spareribs', 'Pollo fino', 'Steaks', 'Lachs'] },
		{ titel: 'Für wie viele Personen?', tipp: 'Danach richten sich die Mengen auf dem Einkaufszettel.', wahl: ['2 Personen', '4 Personen', '6 Personen', '10 Personen', '15 Personen', '25 Personen'] },
		{ titel: 'Wann soll das Essen auf dem Tisch stehen?', tipp: 'Von dieser Uhrzeit wird alles zurückgerechnet.', wahl: [] },
		{ titel: 'Wie soll es schmecken?', tipp: 'Auch Unverträglichkeiten oder Zutaten, die nicht hinein sollen. Darf leer bleiben.', wahl: ['mild', 'scharf', 'rauchig', 'süßlich', 'ohne Schweinefleisch', 'glutenfrei'] },
		{ titel: 'Welche Beilagen gehören dazu?', tipp: 'Sie kommen mit in Rezept und Zeitplan. Darf leer bleiben.', wahl: ['Krautsalat', 'Kartoffelsalat', 'Maiskolben', 'Grillgemüse', 'Baguette', 'keine Beilagen'] },
		{ titel: 'Womit grillst du?', tipp: 'Das merkt sich ViuCore für das nächste Mal.', wahl: [] },
		{ titel: 'Passt alles so?', tipp: '', wahl: [] }
	];
	const TEXTE = ['gericht', 'personen', '', 'geschmack', 'beilagen'] as const;
	let feld = $derived(TEXTE[nr] || null);
	let weiterOk = $derived(nr === 0 ? !!a.gericht.trim() : nr === 1 ? !!a.personen.trim() : nr === 2 ? !!a.datum && !!a.zeit : true);

	$effect(() => {
		if (offen && !dialog?.open) dialog?.showModal();
		if (!offen && dialog?.open) dialog.close();
	});
	async function gehe(n: number) {
		nr = n;
		await tick();
		dialog?.querySelector<HTMLElement>('[data-fokus]')?.focus();
	}
	const teile = (s: string) => s.split(',').map((x) => x.trim()).filter(Boolean);
	/** Vorschlag antippen: Personen ersetzen, sonst an die Aufzählung anhängen oder wieder entfernen */
	function waehle(w: string) {
		if (!feld) return;
		if (feld === 'personen') return void (a.personen = w);
		const da = teile(a[feld]);
		a[feld] = (da.includes(w) ? da.filter((x) => x !== w) : [...da, w]).join(', ');
	}
	function absenden() {
		const wunsch = [a.gericht.trim(), a.geschmack.trim() && 'Geschmack und Vorgaben: ' + a.geschmack.trim(), a.beilagen.trim() && 'Beilagen: ' + a.beilagen.trim()].filter(Boolean).join('. ');
		fragen({ ...$state.snapshot(grill), wunsch, portionen: a.personen.trim(), datum: a.datum, zeit: a.zeit });
	}
	/** Nach einem fertigen Plan beim nächsten Mal wieder vorn anfangen */
	export function zuruecksetzen() {
		a = { ...leer };
		nr = 0;
	}
	const tag = (d: string) => (d ? new Date(d + 'T12:00').toLocaleDateString(gebiet(), { weekday: 'long', day: 'numeric', month: 'long' }) : '');
	let antworten = $derived([
		[tr('Gericht'), a.gericht, 0],
		[tr('Personen'), a.personen, 1],
		[tr('Servieren'), `${tag(a.datum)}, ${a.zeit}`, 2],
		[tr('Geschmack'), a.geschmack || '–', 3],
		[tr('Beilagen'), a.beilagen || '–', 4],
		[tr('Grill'), grill.grill || '–', 5]
	] as [string, string, number][]);
</script>

<dialog bind:this={dialog} onclose={() => (offen = false)} aria-labelledby="ki-frage" class="m-auto w-[min(40rem,calc(100vw-2rem))] rounded-3xl border border-[var(--vc-line)] bg-[var(--vc-surface)] p-0 text-ink shadow-2xl backdrop:bg-black/50">
	<form class="grid min-h-[27rem] grid-rows-[auto_1fr_auto] gap-5 p-6 sm:p-8" onsubmit={(e) => { e.preventDefault(); if (laeuft) return; if (nr < FRAGEN.length - 1) { if (weiterOk) gehe(nr + 1); } else absenden(); }}>
		<div class="flex items-center gap-4">
			<div class="flex flex-1 gap-1.5" role="progressbar" aria-label={tr('Fortschritt')} aria-valuemin="1" aria-valuemax={FRAGEN.length} aria-valuenow={nr + 1}>
				{#each FRAGEN as f, i (f.titel)}<i class="h-1.5 flex-1 rounded-full {i <= nr ? 'bg-glow' : 'bg-[var(--vc-line)]'}"></i>{/each}
			</div>
			<button type="button" class="{BTN} !px-3.5 text-xl leading-none" aria-label={tr('Schließen')} onclick={() => (offen = false)}>×</button>
		</div>

		{#if laeuft}
			<div class="grid place-content-center justify-items-center gap-4 text-center" role="status" data-kein-echo>
				<span class="h-10 w-10 animate-spin rounded-full border-4 border-[var(--vc-line)] border-t-glow motion-reduce:animate-none" aria-hidden="true"></span>
				<h2 id="ki-frage" class="text-xl font-semibold">{tr('Die KI plant deinen Grilltag …')}</h2>
				<p class="max-w-sm text-sm text-muted">{tr('Das kann bis zu drei Minuten dauern. Du kannst das Fenster schließen, der Plan öffnet sich danach von selbst.')}</p>
			</div>
			<span></span>
		{:else}
			<div class="grid content-start gap-4">
				<div>
					<h2 id="ki-frage" class="text-2xl font-semibold tracking-tight">{tr(FRAGEN[nr].titel)}</h2>
					{#if FRAGEN[nr].tipp}<p class="mt-1 text-sm text-muted">{tr(FRAGEN[nr].tipp)}</p>{/if}
				</div>
				{#if feld}
					{#if feld === 'personen'}
						<input data-fokus class="{FIELD} w-full min-w-0" bind:value={a.personen} maxlength="40" aria-labelledby="ki-frage" placeholder={tr('z. B. 10 Personen')} />
					{:else}
						<textarea data-fokus class="{FIELD} w-full min-w-0" rows="3" bind:value={a[feld]} maxlength={feld === 'gericht' ? 300 : 120} aria-labelledby="ki-frage" placeholder={feld === 'gericht' ? tr('z. B. 3 kg Pulled Pork und 4 Leitern Spareribs') : ''}></textarea>
					{/if}
					<div class="flex flex-wrap gap-2">
						{#each FRAGEN[nr].wahl as w (w)}
							{@const an = feld === 'personen' ? a.personen === tr(w) : teile(a[feld]).includes(tr(w))}
							<button type="button" aria-pressed={an} onclick={() => waehle(tr(w))} class="min-h-11 rounded-full border px-4 text-sm font-medium {an ? 'border-glow bg-glow/15' : 'border-[var(--vc-line)] hover:bg-white/[.06]'}">{tr(w)}</button>
						{/each}
					</div>
				{:else if nr === 2}
					<div class="flex flex-wrap gap-2">
						{#each [['Heute', in_(0)], ['Morgen', in_(1)], ['Samstag', samstag]] as [n, d] (n)}
							<button type="button" aria-pressed={a.datum === d} onclick={() => (a.datum = d)} class="min-h-11 rounded-full border px-4 text-sm font-medium {a.datum === d ? 'border-glow bg-glow/15' : 'border-[var(--vc-line)] hover:bg-white/[.06]'}">{tr(n)}</button>
						{/each}
					</div>
					<div class="grid gap-4 sm:grid-cols-2">
						<label class="grid gap-1 text-sm">{tr('Datum')}<input data-fokus type="date" min={in_(0)} class="{FIELD} w-full min-w-0" bind:value={a.datum} required /></label>
						<label class="grid gap-1 text-sm">{tr('Uhrzeit')}<input type="time" class="{FIELD} w-full min-w-0" bind:value={a.zeit} required /></label>
					</div>
				{:else if nr === 5}
					<label class="grid gap-1 text-sm">{tr('Dein Grill')}<input data-fokus class="{FIELD} w-full min-w-0" bind:value={grill.grill} maxlength="300" placeholder={tr('z. B. Gasgrill mit großer und kleiner Kammer')} /></label>
					<div class="grid gap-4 sm:grid-cols-2">
						<label class="grid gap-1 text-sm">{tr('Name der Kammer 1')}<input class="{FIELD} w-full min-w-0" bind:value={grill.kammerA} maxlength="30" /></label>
						<label class="grid gap-1 text-sm">{tr('Name der Kammer 2')}<input class="{FIELD} w-full min-w-0" bind:value={grill.kammerB} maxlength="30" /></label>
					</div>
					{#if aufgaben.length > 1}
						<label class="grid gap-1 text-sm">{tr('KI-Aufgabe in Home Assistant')}
							<select class="{SELECT} w-full min-w-0" bind:value={grill.entity}>
								<option value="">{tr('Automatisch')}</option>
								{#each aufgaben as k (k.id)}<option value={k.id}>{k.name}{k.da ? '' : ' – ' + tr('nicht erreichbar')}</option>{/each}
							</select>
						</label>
					{/if}
				{:else}
					{#if fehler}<p role="alert" data-kein-echo class="rounded-2xl bg-red-400/10 px-4 py-3 text-sm text-red-100">{tr(fehler)}</p>{/if}
					<dl class="divide-y divide-[var(--vc-line)]">
						{#each antworten as [name, wert, n] (n)}
							<div class="flex items-center gap-3 py-1.5">
								<dt class="w-24 shrink-0 text-sm text-muted">{name}</dt>
								<dd class="min-w-0 flex-1 text-sm font-medium break-words">{wert}</dd>
								<button type="button" class="min-h-10 rounded-lg px-2 text-sm text-glow underline" aria-label={tr('{name} ändern', { name })} onclick={() => gehe(n)}>{tr('Ändern')}</button>
							</div>
						{/each}
					</dl>
					<p class={HINT}>{kiDa ? tr('Deine Angaben gehen über Home Assistant an den dort eingerichteten KI-Dienst.') : tr('Keine KI-Aufgabe in Home Assistant erreichbar. Bitte dort die KI-Integration prüfen.')}</p>
				{/if}
			</div>
			<div class="flex items-center justify-between gap-3">
				<button type="button" class="{BTN} {nr ? '' : 'invisible'}" onclick={() => gehe(nr - 1)}>{tr('Zurück')}</button>
				{#if nr < FRAGEN.length - 1}
					<button class={BTN_PRIMARY} disabled={!weiterOk}>{(nr === 3 && !a.geschmack.trim()) || (nr === 4 && !a.beilagen.trim()) ? tr('Überspringen') : tr('Weiter')}</button>
				{:else}
					<button data-fokus class={BTN_PRIMARY} disabled={!kiDa || !a.gericht.trim() || !a.datum}>{tr('KI-Plan erstellen')}</button>
				{/if}
			</div>
		{/if}
	</form>
</dialog>
