<script lang="ts">
	import { t as tr, gebiet } from '#lib/i18n.svelte.ts';
	// „Mein Wecker“ fürs Kinder-Tablet: zeigt den nächsten Wecker der Person, der dieses Tablet
	// in der Verwaltung (Familie) zugeordnet ist, groß an – Antippen öffnet die Wecker zum Stellen.
	import { onMount } from 'svelte';
	import { CARD } from './util';
	import WeckerEditor from './WeckerEditor.svelte';
	import { EMPTY_FAMILIE, naechsterWecker, type Familie, type Person, type Wecker } from '#lib/familie.ts';

	let { title = tr('Mein Wecker') }: { title?: string } = $props();
	let f = $state<Familie & { ich?: string; alexaWecker?: Record<string, string> }>(EMPTY_FAMILIE);
	let status = $state<'laden' | 'ok' | 'fehlt' | 'fehler'>('laden');
	let now = $state(new Date());
	let edit = $state<{ list: Wecker[]; busy: boolean; err: string } | null>(null);

	async function load() {
		try {
			const r = await fetch('/api/familie');
			if (r.status === 403) return void (status = 'fehlt');
			if (!r.ok) throw new Error();
			f = await r.json();
			status = 'ok';
		} catch {
			status = 'fehler';
		}
	}
	onMount(() => {
		load();
		const a = setInterval(load, 60_000);
		const b = setInterval(() => (now = new Date()), 30_000);
		return () => (clearInterval(a), clearInterval(b));
	});
	// Tablet → Person; in der Verwaltungs-Vorschau (ohne Tablet) die erste Person mit Echo
	let ich = $derived<Person | undefined>(f.personen.find((p) => p.id === f.ich) ?? (f.ich === undefined && status === 'ok' ? f.personen.find((p) => p.echo) : undefined));
	let nw = $derived(ich ? naechsterWecker(f, ich.id, now) : null);
	let anzahl = $derived(ich ? (f.wecker ?? []).filter((w) => w.person === ich!.id && w.an).length : 0);
	const zeit = (d: Date) => d.toLocaleTimeString(gebiet(), { hour: 'numeric', minute: '2-digit' });
	function tag(d: Date) {
		const n = Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() - new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()) / 86400000);
		return n === 0 ? tr('heute') : n === 1 ? tr('morgen') : d.toLocaleDateString(gebiet(), { weekday: 'long' });
	}
	const open = () => ich && (edit = { list: $state.snapshot(f.wecker ?? []).filter((w) => w.person === ich!.id), busy: false, err: '' });
	async function save() {
		if (!edit || !ich) return;
		edit.busy = true;
		try {
			const r = await fetch('/api/familie', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'wecker', person: ich.id, wecker: edit.list }) });
			if (!r.ok) throw new Error((await r.json().catch(() => null))?.message ?? tr('Speichern fehlgeschlagen'));
			f = { ...(await r.json()), ich: f.ich };
			edit = null;
		} catch (e) {
			if (edit) (edit.err = (e as Error).message), (edit.busy = false);
		}
	}
	async function probe(w: Wecker): Promise<string | void> {
		const r = await fetch('/api/familie', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'weckerTest', person: w.person, wecker: [w] }) });
		if (!r.ok) return (await r.json().catch(() => null))?.message ?? tr('Fehler');
	}
</script>

<div class="relative flex h-full w-full flex-col overflow-hidden p-4 {CARD}">
	<div class="wd-eyebrow">{title}</div>
	{#if !ich}
		<div class="wd-sub grid flex-1 place-items-center text-center text-sm">{status === 'laden' ? '' : status === 'fehler' ? tr('Familien-Board nicht erreichbar') : tr('Diesem Tablet ist niemand zugeordnet – in der Verwaltung unter „Familie“ bei der Person das Tablet wählen.')}</div>
	{:else}
		<button class="flex min-h-0 flex-1 flex-col items-center justify-center gap-1 rounded-2xl text-center" onclick={open} aria-label={tr('Wecker stellen')}>
			<span class="text-[15px] font-semibold" style="color:{ich.farbe}">{ich.emoji} {ich.name}</span>
			{#if nw}
				<span class="text-[64px] leading-none font-bold tabular-nums">{zeit(nw.at)}</span>
				<span class="wd-sub text-[15px]">⏰ {tag(nw.at)}{anzahl > 1 ? ' · ' + tr('{n} Wecker an', { n: anzahl }) : ''}</span>
			{:else}
				<span class="text-[28px] font-semibold opacity-80">{tr('kein Wecker')}</span>
			{/if}
			<span class="wd-btn mt-2 rounded-xl px-4 py-2 text-[15px]" style="--wd-c:{ich.farbe}">{tr('Wecker stellen')}</span>
			{#if !ich.echo}<span class="wd-sub text-[12px]">{tr('Kein Echo zugeordnet – Wecker klingelt nicht.')}</span>{/if}
		</button>
	{/if}
	{#if edit && ich}
		<div class="fixed inset-0 z-50 grid place-items-center bg-black/60 p-3" role="dialog" aria-label={tr('Wecker von {name}', { name: ich.name })}>
			<div class="grid max-h-full w-full max-w-[640px] gap-3 overflow-y-auto rounded-2xl p-4 shadow-2xl" style="background:#1d1a3a;border:1px solid rgba(255,255,255,.15);color:#fff">
				<div class="text-[17px] font-semibold">{tr('Wecker von {name}', { name: ich.name })}</div>
				<WeckerEditor bind:wecker={edit.list} person={ich.id} farbe={ich.farbe} onprobe={ich.echo ? probe : undefined} />
				{#if edit.err}<p class="text-[14px] text-[#ff8a9a]" role="alert">{edit.err}</p>{/if}
				<div class="flex justify-end gap-2">
					<button class="wd-btn min-h-12 rounded-xl px-4 text-[15px]" onclick={() => (edit = null)}>{tr('Abbrechen')}</button>
					<button class="wd-btn is-on min-h-12 rounded-xl px-5 text-[15px] font-semibold" style="--wd-c:{ich.farbe}" disabled={edit.busy} onclick={save}>{tr('Speichern')}</button>
				</div>
			</div>
		</div>
	{/if}
</div>
