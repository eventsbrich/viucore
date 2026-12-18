<script lang="ts">
	import { t as tr, gebiet } from '#lib/i18n.svelte.ts';
	// Familien-Board als Spiel: je Person Wochen-Ring (% vom eigenen Ziel), Level, Tages-Serie, Abzeichen;
	// Antippen hakt ab, gibt XP (fair nach Alter) mit Konfetti; unten das gemeinsame Team-Ziel.
	import { onMount } from 'svelte';
	import { CARD } from './util';
	import { BADGES, EMPTY_FAMILIE, badges, dayKey, level, streak, streakBonus, taskXp, tasksFor, teamProgress, totalXp, weekGoal, weekXp, whoseTurn, naechsterWecker, type Aufgabe, type Familie, type Person, type Wecker } from '#lib/familie.ts';
	import WeckerEditor from './WeckerEditor.svelte';

	let { title = tr('Heute zu tun') }: { title?: string } = $props();
	let f = $state<Familie & { alexaWecker?: Record<string, string> }>(EMPTY_FAMILIE);
	let failed = $state(false);
	let now = $state(new Date());
	let ask = $state<Aufgabe | null>(null); // „wer hat es gemacht?“
	let pop = $state<{ id: string; text: string; color: string } | null>(null); // +XP über der Aufgabe
	let party = $state<{ name: string; text: string; color: string } | null>(null); // Level-Aufstieg / Abzeichen
	// Wecker einer Person bearbeiten (Kopie, gespeichert wird mit „Speichern“)
	let weck = $state<{ p: Person; list: Wecker[]; busy: boolean; err: string } | null>(null);
	const openWecker = (p: Person) => (weck = { p, list: structuredClone($state.snapshot(f.wecker ?? []).filter((w) => w.person === p.id)), busy: false, err: '' });
	async function saveWecker() {
		if (!weck) return;
		weck.busy = true;
		try {
			const r = await fetch('/api/familie', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'wecker', person: weck.p.id, wecker: weck.list }) });
			if (!r.ok) throw new Error((await r.json().catch(() => null))?.message ?? tr('Speichern fehlgeschlagen'));
			f = await r.json();
			weck = null;
		} catch (e) {
			if (weck) (weck.err = (e as Error).message), (weck.busy = false);
		}
	}
	async function probeWecker(w: Wecker): Promise<string | void> {
		const r = await fetch('/api/familie', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'weckerTest', person: w.person, wecker: [w] }) });
		if (!r.ok) return (await r.json().catch(() => null))?.message ?? tr('Fehler');
	}
	/** „6:45“, „morgen 6:45“, „Mo 6:45“ */
	function weckKurz(at: Date) {
		const zeit = at.toLocaleTimeString(gebiet(), { hour: 'numeric', minute: '2-digit' });
		const d = Math.round((new Date(at.getFullYear(), at.getMonth(), at.getDate()).getTime() - new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()) / 86400000);
		return d === 0 ? zeit : d === 1 ? tr('morgen {zeit}', { zeit }) : `${tr(['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'][at.getDay()])} ${zeit}`;
	}

	async function load() {
		try {
			const r = await fetch('/api/familie');
			if (!r.ok) throw new Error();
			f = await r.json();
			failed = false;
		} catch {
			failed = true;
		}
	}
	async function toggle(a: Aufgabe, person = '') {
		const day = dayKey(now);
		if (!a.done[day] && !a.person && !person) {
			ask = a;
			return;
		}
		ask = null;
		const who = a.person || person;
		const wasDone = !!a.done[day];
		const p = f.personen.find((x) => x.id === (a.done[day] || who));
		const before = p ? { lv: level(totalXp(f, p.id)).n, b: badges(f, p.id, now) } : null;
		try {
			const r = await fetch('/api/familie', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'toggle', task: a.id, day, person }) });
			if (!r.ok) return;
			f = await r.json();
			if (wasDone || !p || !before) return;
			const bonus = streakBonus(streak(f, p.id, new Date(now.getTime() - 86_400_000)));
			const xp = Math.round(taskXp(a, p) * (1 + bonus));
			pop = { id: a.id, text: kid(p) ? '🌟'.repeat(Math.min(3, Math.ceil(xp / 15))) : tr('+{xp} XP', { xp }), color: p.farbe };
			setTimeout(() => (pop = null), 1100);
			const lv = level(totalXp(f, p.id));
			const newBadge = [...badges(f, p.id, now)].find((x) => !before.b.has(x));
			if (lv.n > before.lv) celebrate(p, tr('Level {n} · {titel}!', { n: lv.n, titel: tr(lv.titel) }));
			else if (newBadge) {
				const b = BADGES.find((x) => x.id === newBadge)!;
				celebrate(p, `${b.emoji} ${tr(b.name)}`);
			}
		} catch {}
	}
	function celebrate(p: Person, text: string) {
		party = { name: p.name, text, color: p.farbe };
		setTimeout(() => (party = null), 3200);
	}
	onMount(() => {
		load();
		const a = setInterval(load, 60_000);
		const b = setInterval(() => (now = new Date()), 60_000);
		return () => (clearInterval(a), clearInterval(b));
	});
	let today = $derived(dayKey(now));
	let open = $derived(f.aufgaben.filter((a) => a.person === '' && tasksFor(f, now).includes(a)));
	let turn = $derived(whoseTurn(f, now));
	let team = $derived(teamProgress(f, now));
	const who = (id: string) => f.personen.find((p) => p.id === id);
	const kid = (p: Person) => p.alter === 'klein';
	const R = 22;
	const C = 2 * Math.PI * R;
	// Konfetti-Teilchen (fest, damit nichts neu würfelt)
	const BITS = Array.from({ length: 26 }, (_, i) => ({ x: (i * 37) % 100, d: (i * 13) % 9, c: ['#ffb878', '#7ee8f0', '#8ff0c4', '#c9a7ff', '#ff8a9a', '#ffd27a'][i % 6], r: (i * 47) % 360 }));
</script>

<div class="relative flex h-full w-full flex-col gap-3 overflow-hidden p-4 {CARD}">
	<div class="flex items-baseline justify-between gap-3">
		<div class="wd-eyebrow">{title}</div>
		<div class="wd-sub text-[12px]">{tr('fair nach Alter · jeder hat sein eigenes Wochenziel')}</div>
	</div>
	{#if !f.personen.length}
		<div class="wd-sub grid flex-1 place-items-center text-center text-sm">{failed ? tr('Familien-Board nicht erreichbar') : tr('Personen und Aufgaben in der Verwaltung unter „Familie“ anlegen')}</div>
	{:else}
		<div class="grid min-h-0 flex-1 gap-3" style="grid-template-columns:repeat({f.personen.length + (open.length ? 1 : 0)},minmax(0,1fr))">
			{#each f.personen as p (p.id)}
				{@const list = f.aufgaben.filter((a) => a.person === p.id && tasksFor(f, now).includes(a))}
				{@const wk = weekXp(f, p.id, now)}
				{@const pct = Math.min(1, wk / weekGoal(p))}
				{@const lv = level(totalXp(f, p.id))}
				{@const st = streak(f, p.id, now)}
				{@const bg = badges(f, p.id, now)}
				<div class="flex min-h-0 flex-col gap-2">
					<div class="flex items-center gap-2.5">
						<!-- Wochen-Ring um den Avatar -->
						<span class="relative grid h-14 w-14 shrink-0 place-items-center" title={tr('{p0} % vom Wochenziel', { p0: Math.round(pct * 100) })}>
							<svg viewBox="0 0 56 56" class="absolute inset-0 -rotate-90" aria-hidden="true">
								<circle cx="28" cy="28" r={R} fill="none" stroke="rgba(var(--wd-rgb),.12)" stroke-width="5" />
								<circle cx="28" cy="28" r={R} fill="none" stroke={p.farbe} stroke-width="5" stroke-linecap="round" stroke-dasharray={C} stroke-dashoffset={C * (1 - pct)} style="transition:stroke-dashoffset .8s ease" />
							</svg>
							<span class="grid h-10 w-10 place-items-center rounded-full text-[18px] font-semibold text-[#14112a]" style="background:{p.farbe}">{p.emoji || p.name.slice(0, 1).toUpperCase()}</span>
							{#if pct >= 1}<span class="absolute -right-1 -bottom-1 text-[16px]" aria-hidden="true">🏆</span>{/if}
						</span>
						<div class="min-w-0">
							<div class="truncate text-[16px] font-semibold">{p.name}</div>
							<div class="wd-sub flex flex-wrap items-center gap-x-2 text-[12px]">
								<span class="rounded-full px-1.5 font-semibold text-[#14112a]" style="background:{p.farbe}">{tr('Lv')} {lv.n}</span>
								<span>{tr(lv.titel)}</span>
								{#if st > 0}<span title={tr('{st} Tage am Stück alles erledigt', { st: st })}>🔥 {st}</span>{/if}
							</div>
							{#if p.echo || (f.wecker ?? []).some((w) => w.person === p.id)}
								{@const nw = naechsterWecker(f, p.id, now)}
								{@const aw = f.alexaWecker?.[p.id] ? new Date(f.alexaWecker[p.id]) : null}
								<button class="weck mt-1 flex min-h-8 items-center gap-1 rounded-full px-2.5 text-[13px] font-semibold tabular-nums" style="--c:{p.farbe}" onclick={() => openWecker(p)} aria-label={tr('Wecker von {name}', { name: p.name })}>
									<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 21a8 8 0 1 0 0-16a8 8 0 0 0 0 16zM12 9v4l2 2M5 3 2 6M22 6l-3-3" /></svg>
									{#if nw && (!aw || nw.at <= aw)}{weckKurz(nw.at)}{:else if aw}{weckKurz(aw)} <span class="font-normal opacity-70">Alexa</span>{:else}<span class="font-normal opacity-70">{tr('kein Wecker')}</span>{/if}
								</button>
							{/if}
						</div>
					</div>
					<!-- Fortschritt zum nächsten Level -->
					<div class="wd-well h-1.5 overflow-hidden rounded-full" role="img" aria-label={tr('Level {p0}: {p1} % bis zum nächsten', { p0: lv.n, p1: Math.round(lv.pct * 100) })}>
						<div class="h-full rounded-full transition-[width] duration-700" style="width:{lv.pct * 100}%;background:{p.farbe}"></div>
					</div>
					{#if bg.size}<div class="flex flex-wrap gap-0.5 text-[15px] leading-none" aria-label={tr('Abzeichen')}>{#each BADGES.filter((b) => bg.has(b.id)) as b (b.id)}<span title="{tr(b.name)}: {tr(b.hint)}">{b.emoji}</span>{/each}</div>{/if}
					<ul class="flex min-h-0 flex-col gap-1.5 overflow-y-auto">
						{#each list as a (a.id)}
							{@const done = !!a.done[today]}
							{@const xp = taskXp(a, p)}
							<li class="relative">
								<button class="wd-btn min-h-12 w-full gap-2 rounded-xl px-3 text-left text-[15px] {done ? 'is-on' : ''}" style="--wd-c:{p.farbe};display:flex;flex-direction:row;align-items:center;justify-content:flex-start" onclick={() => toggle(a)} aria-pressed={done}>
									<span class="grid h-7 w-7 shrink-0 place-items-center rounded-full border-2 text-[14px]" style="border-color:{p.farbe};{done ? 'background:' + p.farbe + ';color:#14112a' : ''}">{done ? '✓' : a.emoji || ''}</span>
									<span class="min-w-0 flex-1 truncate {done ? 'line-through opacity-60' : ''}">{a.titel}</span>
									<span class="shrink-0 text-[12px] font-semibold opacity-80">{kid(p) ? '🌟'.repeat(Math.min(3, Math.ceil(xp / 15))) : `${xp} XP`}</span>
								</button>
								{#if pop?.id === a.id}<span class="xp pointer-events-none absolute top-1/2 right-3 text-[17px] font-bold" style="color:{pop.color}" aria-hidden="true">{pop.text}</span>{/if}
							</li>
						{:else}
							<li class="wd-sub px-1 text-[13px]">{tr('Heute nichts – frei! 🎉')}</li>
						{/each}
					</ul>
				</div>
			{/each}
			{#if open.length}
				<div class="flex min-h-0 flex-col gap-2">
					<div class="flex h-14 flex-col justify-center">
						<div class="text-[16px] font-semibold">{tr('Wer hilft mit?')}</div>
						<div class="wd-sub text-[12px]">{tr('+25 % Bonus')}{#if turn && who(turn)} · {who(turn)?.name} {tr('ist dran')}{/if}</div>
					</div>
					<ul class="flex min-h-0 flex-col gap-1.5 overflow-y-auto">
						{#each open as a (a.id)}
							{@const by = who(a.done[today] ?? '')}
							<li class="relative">
								<button class="wd-btn min-h-12 w-full gap-2 rounded-xl px-3 text-left text-[15px] {by ? 'is-on' : ''}" style="--wd-c:{by?.farbe ?? 'var(--color-glow)'};display:flex;flex-direction:row;align-items:center;justify-content:flex-start" onclick={() => toggle(a)} aria-pressed={!!by}>
									<span class="w-6 shrink-0 text-center text-[16px]">{a.emoji || '🤝'}</span>
									<span class="min-w-0 flex-1 truncate {by ? 'line-through opacity-60' : ''}">{a.titel}</span>
									<span class="shrink-0 text-[12px] opacity-80">{by ? by.name : '+25 %'}</span>
								</button>
								{#if pop?.id === a.id}<span class="xp pointer-events-none absolute top-1/2 right-3 text-[17px] font-bold" style="color:{pop.color}" aria-hidden="true">{pop.text}</span>{/if}
							</li>
						{/each}
					</ul>
				</div>
			{/if}
		</div>
		<!-- Team-Ziel: alle zusammen -->
		<div class="flex items-center gap-3">
			<span class="shrink-0 text-[13px] font-semibold">{tr('Team')}</span>
			<div class="wd-well relative h-3 flex-1 overflow-hidden rounded-full" role="img" aria-label={tr('Team-Ziel {p0} %', { p0: Math.round(team * 100) })}>
				<div class="team h-full rounded-full transition-[width] duration-700" style="width:{team * 100}%"></div>
			</div>
			<span class="wd-sub shrink-0 text-[12px] tabular-nums">{Math.round(team * 100)} %{#if f.belohnung} · 🎁 {f.belohnung}{/if}</span>
		</div>
	{/if}
	{#if ask}
		{@const a = ask}
		<div class="absolute inset-0 z-10 grid place-items-center bg-black/55 p-4" role="dialog" aria-label={tr('Wer hat es gemacht?')}>
			<div class="grid gap-3 rounded-2xl p-4 shadow-2xl" style="background:#1d1a3a;border:1px solid rgba(255,255,255,.15);color:#fff">
				<div class="text-[16px] font-semibold">„{a.titel}{tr('“ – wer war\'s?')}</div>
				<div class="flex flex-wrap gap-2">
					{#each f.personen as p (p.id)}<button class="wd-btn min-h-12 rounded-xl px-4 text-[15px] font-semibold" style="--wd-c:{p.farbe}" onclick={() => toggle(a, p.id)}>{p.emoji} {p.name} <span class="ml-1 text-[12px] opacity-70">+{taskXp(a, p)}</span></button>{/each}
					<button class="wd-btn min-h-12 rounded-xl px-4 text-[15px]" onclick={() => (ask = null)}>{tr('Abbrechen')}</button>
				</div>
			</div>
		</div>
	{/if}
	{#if weck}
		<div class="absolute inset-0 z-10 grid place-items-center bg-black/55 p-3" role="dialog" aria-label={tr('Wecker von {name}', { name: weck.p.name })}>
			<div class="grid max-h-full w-full max-w-[640px] gap-3 overflow-y-auto rounded-2xl p-4 shadow-2xl" style="background:#1d1a3a;border:1px solid rgba(255,255,255,.15);color:#fff">
				<div class="flex items-center gap-2">
					<span class="grid h-9 w-9 place-items-center rounded-full text-[16px] font-semibold text-[#14112a]" style="background:{weck.p.farbe}">{weck.p.emoji || weck.p.name.slice(0, 1).toUpperCase()}</span>
					<div class="min-w-0 flex-1">
						<div class="text-[17px] font-semibold">{tr('Wecker von {name}', { name: weck.p.name })}</div>
						<div class="text-[12px] opacity-70">{weck.p.echo ? tr('klingelt auf dem Echo im Zimmer') : tr('Kein Echo zugeordnet – in der Verwaltung unter „Familie“ eintragen.')}</div>
					</div>
				</div>
				<WeckerEditor bind:wecker={weck.list} person={weck.p.id} farbe={weck.p.farbe} onprobe={weck.p.echo ? probeWecker : undefined} />
				{#if weck.err}<p class="text-[14px] text-[#ff8a9a]" role="alert">{weck.err}</p>{/if}
				<div class="flex justify-end gap-2">
					<button class="wd-btn min-h-12 rounded-xl px-4 text-[15px]" onclick={() => (weck = null)}>{tr('Abbrechen')}</button>
					<button class="wd-btn is-on min-h-12 rounded-xl px-5 text-[15px] font-semibold" style="--wd-c:{weck.p.farbe}" disabled={weck.busy} onclick={saveWecker}>{tr('Speichern')}</button>
				</div>
			</div>
		</div>
	{/if}
	{#if party}
		<div class="pointer-events-none absolute inset-0 z-20 grid place-items-center" role="status">
			{#each BITS as b, i (i)}<span class="bit absolute top-0 h-3 w-2 rounded-sm" style="left:{b.x}%;background:{b.c};animation-delay:{b.d * 0.06}s;--r:{b.r}deg"></span>{/each}
			<div class="party rounded-3xl px-8 py-5 text-center shadow-2xl" style="background:#1d1a3a;border:2px solid {party.color};color:#fff">
				<div class="text-[15px] opacity-80">{party.name}</div>
				<div class="mt-1 text-[28px] font-bold" style="color:{party.color}">{party.text}</div>
			</div>
		</div>
	{/if}
</div>

<style>
	.xp {
		animation: xp 1.1s ease-out forwards;
		text-shadow: 0 0 10px currentColor;
	}
	@keyframes xp {
		from {
			transform: translateY(-50%) scale(0.6);
			opacity: 1;
		}
		to {
			transform: translateY(-240%) scale(1.25);
			opacity: 0;
		}
	}
	.weck {
		color: var(--c);
		background: color-mix(in srgb, var(--c) 16%, transparent);
		border: 1px solid color-mix(in srgb, var(--c) 40%, transparent);
	}
	.team {
		background: linear-gradient(90deg, #ff8a9a, #ffd27a, #8ff0c4, #7ee8f0);
	}
	.bit {
		animation: fall 2.6s cubic-bezier(0.2, 0.6, 0.4, 1) forwards;
	}
	@keyframes fall {
		from {
			transform: translateY(-20px) rotate(0);
			opacity: 1;
		}
		to {
			transform: translateY(460px) rotate(var(--r));
			opacity: 0;
		}
	}
	.party {
		animation: party 0.5s cubic-bezier(0.2, 1.4, 0.4, 1);
	}
	@keyframes party {
		from {
			transform: scale(0.6);
			opacity: 0;
		}
	}
</style>
