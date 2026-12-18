<script lang="ts">
	import { t as tr, gebiet } from '#lib/i18n.svelte.ts';
	// Essensplan: die nächsten Tage, Antippen eines Tages zum Eintragen
	import { onMount } from 'svelte';
	import { CARD } from './util';
	import { EMPTY_FAMILIE, addDays, dayKey, type Familie } from '#lib/familie.ts';

	let { title = tr('Essensplan'), tage = '7' }: { title?: string; tage?: string } = $props();
	let f = $state<Familie>(EMPTY_FAMILIE);
	let now = $state(new Date());
	let edit = $state<{ day: string; text: string } | null>(null);
	let inputEl = $state<HTMLInputElement | null>(null);

	async function load() {
		try {
			const r = await fetch('/api/familie');
			if (r.ok) f = await r.json();
		} catch {}
	}
	async function save() {
		if (!edit) return;
		const e = edit;
		edit = null;
		try {
			const r = await fetch('/api/familie', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'meal', day: e.day, text: e.text }) });
			if (r.ok) f = await r.json();
		} catch {}
	}
	onMount(() => {
		load();
		const a = setInterval(load, 5 * 60_000);
		const b = setInterval(() => (now = new Date()), 60_000);
		return () => (clearInterval(a), clearInterval(b));
	});
	$effect(() => {
		if (edit && inputEl) inputEl.focus();
	});
	let days = $derived(Array.from({ length: Number(tage) || 7 }, (_, i) => addDays(now, i)));
	const name = (d: Date, i: number) => (i === 0 ? tr('Heute') : i === 1 ? tr('Morgen') : d.toLocaleDateString(gebiet(), { weekday: 'long' }));
</script>

<div class="relative flex h-full w-full flex-col gap-2 overflow-hidden p-4 {CARD}">
	<div class="wd-eyebrow">{title}</div>
	<ul class="flex min-h-0 flex-1 flex-col justify-between gap-1">
		{#each days as d, i (dayKey(d))}
			{@const meal = f.essen[dayKey(d)] ?? ''}
			<li>
				<button class="flex min-h-11 w-full items-center gap-3 rounded-xl px-2 text-left hover:bg-white/5 {i === 0 ? 'wd-well' : ''}" onclick={() => (edit = { day: dayKey(d), text: meal })}>
					<span class="w-24 shrink-0 text-[14px] {i === 0 ? 'font-semibold text-glow' : 'wd-sub'}">{name(d, i)}</span>
					<span class="min-w-0 flex-1 truncate text-[16px] {meal ? '' : 'wd-sub italic opacity-60'}">{meal || tr('antippen zum Eintragen')}</span>
				</button>
			</li>
		{/each}
	</ul>
	{#if edit}
		<form class="absolute inset-0 z-10 grid place-items-center bg-black/55 p-4" onsubmit={(e) => (e.preventDefault(), save())}>
			<div class="grid w-full max-w-md gap-3 rounded-2xl p-4 shadow-2xl" style="background:#1d1a3a;border:1px solid rgba(255,255,255,.15);color:#fff">
				<label class="grid gap-2 text-[15px] font-semibold">
					{tr('Was gibt es?')}
					<input bind:this={inputEl} bind:value={edit.text} maxlength="80" class="rounded-xl border-0 bg-black/30 px-3 py-3 text-[17px] font-normal text-white" placeholder={tr('z. B. Spaghetti Bolognese')} />
				</label>
				<div class="flex gap-2">
					<button class="wd-btn is-on min-h-12 flex-1 rounded-xl text-[15px] font-semibold">{tr('Speichern')}</button>
					<button type="button" class="wd-btn min-h-12 rounded-xl px-4 text-[15px]" onclick={() => (edit = null)}>{tr('Abbrechen')}</button>
				</div>
			</div>
		</form>
	{/if}
</div>
