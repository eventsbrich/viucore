<script lang="ts">
	// Notizen zu den Fotos ansehen und anpassen: eigener Text hat Vorrang, die KI überschreibt ihn nie
	import { deserialize } from '$app/forms';
	import { t as tr } from '#lib/i18n.svelte.ts';
	import { BTN, FIELD, SELECT, HINT } from '#lib/admin/ui.ts';

	let { quellen }: { quellen: { id: string; name: string }[] } = $props();

	let quelle = $state('');
	let fotos = $state<{ url: string; text: string; eigen: boolean; alt: string }[]>([]);
	let laden = $state(false);
	let meldung = $state('');
	let fehler = $state('');

	async function aktion<T>(name: string, payload: unknown): Promise<T | null> {
		const fd = new FormData();
		fd.set('json', JSON.stringify(payload));
		const r = deserialize(await (await fetch('?/' + name, { method: 'POST', body: fd, headers: { 'x-sveltekit-action': 'true' } })).text());
		if (r.type === 'failure') {
			fehler = String((r.data as { error?: string })?.error ?? tr('Fehler'));
			return null;
		}
		return r.type === 'success' ? ((r.data ?? {}) as T) : null;
	}
	async function zeigen() {
		if (!quelle) return;
		laden = true;
		fehler = meldung = '';
		try {
			const r = await fetch('/api/fotorahmen?quelle=' + encodeURIComponent(quelle));
			const j = (await r.json()) as { items: string[]; hinweis?: string };
			if (!j.items.length) fehler = j.hinweis || tr('Keine Fotos in dieser Quelle.');
			const d = await aktion<{ details: Record<string, { text: string; eigen: boolean }> }>('notizDetails', j.items);
			fotos = j.items.map((url) => ({ url, text: d?.details[url]?.text ?? '', eigen: !!d?.details[url]?.eigen, alt: d?.details[url]?.text ?? '' }));
		} catch (e) {
			fehler = (e as Error).message;
		} finally {
			laden = false;
		}
	}
	async function speichern(f: (typeof fotos)[number]) {
		if (f.text.trim() === f.alt.trim()) return;
		if (await aktion('notizSetzen', { url: f.url, text: f.text })) {
			f.alt = f.text = f.text.trim();
			f.eigen = true;
			meldung = tr('Notiz gespeichert.');
		}
	}
	async function neu(f: (typeof fotos)[number]) {
		if (await aktion('notizNeu', f.url)) {
			f.text = f.alt = '';
			f.eigen = false;
			meldung = tr('Die KI schreibt die Notiz neu – in etwa einer Minute „Anzeigen“ erneut drücken.');
		}
	}
	const klein = (u: string) => u + (u.includes('?') ? '&' : '?') + 'klein=1';
</script>

<div class="grid gap-3 border-t border-white/10 pt-4">
	<h3 class="font-semibold">{tr('Notizen anpassen')}</h3>
	<div class="flex flex-wrap items-end gap-2">
		<label class="grid gap-1 text-sm">{tr('Fotos aus')}
			<select class={SELECT} bind:value={quelle}>
				<option value="">{tr('– bitte wählen –')}</option>
				{#each quellen as q (q.id)}<option value={q.id}>{q.name}</option>{/each}
			</select>
		</label>
		<button class={BTN} disabled={!quelle || laden} onclick={zeigen}>{laden ? tr('Lade …') : tr('Anzeigen')}</button>
	</div>
	<p class={HINT}>{tr('Text ändern und das Feld verlassen – schon gespeichert. Leer lassen = keine Notiz. ↻ lässt die KI neu schreiben.')}</p>
	{#if fehler}<p role="alert" class="text-sm text-amber-100">{fehler}</p>{/if}
	{#if meldung}<p role="status" class="text-sm text-mint">{meldung}</p>{/if}
	{#if fotos.length}
		<div class="grid max-h-[32rem] gap-2 overflow-y-auto pr-1 sm:grid-cols-2">
			{#each fotos as f (f.url)}
				<div class="flex items-center gap-3 rounded-xl bg-white/5 p-2">
					<img src={klein(f.url)} alt="" loading="lazy" class="h-14 w-20 shrink-0 rounded-md object-cover" />
					<input class="{FIELD} min-w-0 flex-1" bind:value={f.text} maxlength="80" placeholder={tr('keine Notiz')} onblur={() => speichern(f)} onkeydown={(e) => e.key === 'Enter' && (e.currentTarget as HTMLInputElement).blur()} />
					{#if f.eigen}<span class="text-xs text-muted" title={tr('von Hand geschrieben')}>✎</span>{/if}
					<button class="rounded-lg px-2 py-1 text-lg text-glow hover:bg-white/10" title={tr('Von der KI neu schreiben lassen')} aria-label={tr('Von der KI neu schreiben lassen')} onclick={() => neu(f)}>↻</button>
				</div>
			{/each}
		</div>
	{/if}
</div>
