<script lang="ts">
	import { t as tr } from '#lib/i18n.svelte.ts';
	// Einkaufsliste / Aufgaben (todo.*): abhaken per Tipp, Schnell-Einträge und eigener Text
	import { useLive } from '#lib/live.svelte.ts';
	import { nameOf, ACCENTS, akzent } from './util';

	let { entity = '', name = '', quick = '', done = 'ausblenden', color = 'gruen' }: { entity?: string; name?: string; quick?: string; done?: string; color?: string } = $props();
	const live = useLive();
	let st = $derived(live.get(entity));
	let label = $derived(name || nameOf(st, tr('Liste')));
	let c = $derived(akzent(color, ACCENTS.gruen));
	let chips = $derived(quick.split(',').map((s) => s.trim()).filter(Boolean));

	type Item = { uid: string; summary: string; status: 'needs_action' | 'completed' };
	let items = $state<Item[]>([]);
	let failed = $state(false);
	let text = $state('');
	let adding = $state(false);
	let leaving = $state<Set<string>>(new Set());

	async function load() {
		if (!entity) return;
		try {
			const r = await fetch(`/api/todo?entity=${encodeURIComponent(entity)}`);
			failed = !r.ok;
			if (r.ok) items = await r.json();
		} catch {
			failed = true;
		}
	}
	// Zustand der todo-Entität = Anzahl offener Einträge → ändert sich bei jeder Änderung (auch aus der HA-App)
	$effect(() => {
		void st?.state;
		void st?.last_updated;
		load();
	});

	let open = $derived(items.filter((i) => i.status === 'needs_action'));
	let closed = $derived(done === 'anzeigen' ? items.filter((i) => i.status === 'completed').slice(0, 5) : []);

	async function toggle(i: Item) {
		const next = i.status === 'completed' ? 'needs_action' : 'completed';
		if (next === 'completed') {
			leaving = new Set(leaving).add(i.uid);
			await new Promise((r) => setTimeout(r, 380));
		}
		items = items.map((x) => (x.uid === i.uid ? { ...x, status: next } : x));
		leaving.delete(i.uid);
		leaving = new Set(leaving);
		try {
			await live.call('todo', 'update_item', { entity_id: entity }, { item: i.uid, status: next });
		} catch {
			load();
		}
	}
	async function add(summary: string) {
		const s = summary.trim();
		if (!s || !entity || adding) return;
		if (open.some((i) => i.summary.toLowerCase() === s.toLowerCase())) return void (text = '');
		adding = true;
		items = [{ uid: 'neu-' + s, summary: s, status: 'needs_action' }, ...items];
		text = '';
		try {
			await live.call('todo', 'add_item', { entity_id: entity }, { item: s });
		} finally {
			adding = false;
			load();
		}
	}
	async function clearDone() {
		items = items.filter((i) => i.status !== 'completed');
		await live.call('todo', 'remove_completed_items', { entity_id: entity }).catch(load);
	}
</script>

<div class="wd-card flex h-full w-full flex-col gap-3 overflow-hidden p-4" style="--c:{c}">
	<div class="flex items-center justify-between gap-2">
		<div class="wd-eyebrow truncate">{label}</div>
		<span class="wd-chip is-on h-7 min-w-7 px-2 text-[13px] font-semibold" style="--wd-c:{c}">{open.length}</span>
	</div>

	<form class="flex gap-2" onsubmit={(e) => (e.preventDefault(), add(text))}>
		<input bind:value={text} enterkeyhint="done" placeholder={tr('Hinzufügen …')} aria-label={tr('Neuer Eintrag')} class="wd-well min-w-0 flex-1 rounded-xl border-0 px-3 py-2 text-[15px] placeholder:opacity-50 focus:ring-2 focus:ring-[var(--c)]" />
		<button class="wd-btn is-on h-10 w-10 shrink-0 rounded-xl text-[22px] leading-none" style="--wd-c:{c}" aria-label={tr('Hinzufügen')} disabled={!text.trim()}>+</button>
	</form>
	{#if chips.length}
		<div class="flex flex-wrap gap-1.5">
			{#each chips as q (q)}
				<button class="wd-btn rounded-full px-3 py-1 text-[13px]" onclick={() => add(q)}>+ {q}</button>
			{/each}
		</div>
	{/if}

	<ul class="flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto overscroll-contain">
		{#if !entity}
			<li class="wd-sub m-auto text-sm">{tr('Liste wählen')}</li>
		{:else if failed}
			<li class="wd-sub m-auto text-sm">{tr('Liste nicht erreichbar')}</li>
		{:else if !open.length && !closed.length}
			<li class="wd-sub m-auto text-[15px]">{tr('Alles erledigt ✓')}</li>
		{/if}
		{#each open as i (i.uid)}
			<li class="item" class:out={leaving.has(i.uid)}>
				<button class="flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left" onclick={() => toggle(i)}>
					<span class="box grid h-6 w-6 shrink-0 place-items-center rounded-lg" class:tick={leaving.has(i.uid)}>
						<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12l5 5L20 7" /></svg>
					</span>
					<span class="wd-label min-w-0 flex-1 truncate text-[16px]">{i.summary}</span>
				</button>
			</li>
		{/each}
		{#if closed.length}
			<li class="mt-1 flex items-center justify-between">
				<span class="wd-sub text-[12px]">{tr('Erledigt')}</span>
				<button class="wd-sub text-[12px] underline" onclick={clearDone}>{tr('leeren')}</button>
			</li>
			{#each closed as i (i.uid)}
				<li>
					<button class="flex w-full items-center gap-3 rounded-xl px-2 py-1.5 text-left opacity-55" onclick={() => toggle(i)}>
						<span class="box tick grid h-6 w-6 shrink-0 place-items-center rounded-lg"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12l5 5L20 7" /></svg></span>
						<span class="wd-sub min-w-0 flex-1 truncate text-[15px] line-through">{i.summary}</span>
					</button>
				</li>
			{/each}
		{/if}
	</ul>
</div>

<style>
	.item {
		transition:
			opacity 0.35s,
			transform 0.35s;
	}
	.item.out {
		opacity: 0;
		transform: translateX(24px);
	}
	.box {
		background: var(--wd-well);
		box-shadow: inset 0 1px 3px rgba(0, 0, 0, 0.35);
		color: transparent;
		transition: all 0.2s;
	}
	.box.tick {
		background: radial-gradient(circle at 35% 30%, color-mix(in srgb, var(--c), #fff 35%), var(--c));
		color: rgba(10, 20, 16, 0.85);
		box-shadow: 0 0 12px color-mix(in srgb, var(--c) 55%, transparent);
	}
	li > button:active {
		background: var(--wd-well);
	}
</style>
