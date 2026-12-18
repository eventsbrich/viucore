<script lang="ts">
	import { t as tr } from '#lib/i18n.svelte.ts';
	// Android Auto: Favoriten dieses Handys (Reihenfolge = Reihenfolge im Auto). Zählen als Freigabe für dieses Gerät.
	import EntityPicker from '#lib/editor/EntityPicker.svelte';

	type Fav = { e: string; n: string };
	let { liste = [], readOnly = false, onsave }: { liste?: Fav[]; readOnly?: boolean; onsave: (l: Fav[]) => void } = $props();

	const MAX = 12;
	const DOMAINS = ['light', 'switch', 'fan', 'input_boolean', 'cover', 'climate', 'scene', 'script', 'button', 'input_button', 'select', 'input_select', 'lock', 'sensor', 'binary_sensor'];

	function setze(l: Fav[]) {
		onsave(l);
	}
	function verschieben(i: number, d: number) {
		const l = [...liste];
		const j = i + d;
		if (j < 0 || j >= l.length) return;
		[l[i], l[j]] = [l[j], l[i]];
		setze(l);
	}
</script>

<section class="flex flex-col gap-3 border-t border-white/10 px-5 py-5" aria-label={tr('Android Auto')}>
	<div>
		<h3 class="text-sm font-medium">{tr('Android Auto')}</h3>
		<p class="text-xs text-muted">
			{tr('Diese Geräte zeigt die ViuCore-App im Auto als Kacheln – mit deinem Namen, in dieser Reihenfolge. Lichter, Schalter und Szenen schalten beim Antippen, Tore, Heizung und Auswahlen öffnen eine kurze Detailansicht. Während der Fahrt zeigt Android Auto oft nur die ersten 6. Türschlösser bleiben nur lesbar, PIN-geschützte Geräte nur am Handy.')}
			{#if readOnly}<strong>{tr('Dieses Gerät darf nur anzeigen – im Auto wird nichts geschaltet.')}</strong>{/if}
		</p>
	</div>
	{#if liste.length}
		<ol class="flex flex-col gap-2">
			{#each liste as f, i (f.e)}
				<li class="flex flex-wrap items-center gap-2 rounded-xl bg-white/5 px-3 py-2">
					<span class="w-5 text-xs text-muted">{i + 1}</span>
					<input
						value={f.n}
						maxlength="30"
						placeholder={tr('Name wie in Home Assistant')}
						aria-label={tr('Name im Auto für {e}', { e: f.e })}
						onchange={(ev) => setze(liste.map((x, k) => (k === i ? { ...x, n: ev.currentTarget.value } : x)))}
						class="min-w-40 flex-1 rounded-lg border-white/15 bg-[var(--vc-surface)] py-1.5 text-sm text-ink"
					/>
					<span class="truncate font-mono text-xs text-muted">{f.e}</span>
					<span class="ml-auto flex gap-1">
						<button type="button" class="rounded-lg bg-white/10 px-2 py-1 text-xs disabled:opacity-30" disabled={i === 0} onclick={() => verschieben(i, -1)} aria-label={tr('nach oben')}>↑</button>
						<button type="button" class="rounded-lg bg-white/10 px-2 py-1 text-xs disabled:opacity-30" disabled={i === liste.length - 1} onclick={() => verschieben(i, 1)} aria-label={tr('nach unten')}>↓</button>
						<button type="button" class="rounded-lg bg-white/10 px-2 py-1 text-xs" onclick={() => setze(liste.filter((_, k) => k !== i))} aria-label={tr('entfernen')}>✕</button>
					</span>
				</li>
			{/each}
		</ol>
	{/if}
	{#if liste.length < MAX}
		<div class="flex flex-col gap-1.5">
			<span class="text-xs text-muted">{tr('Gerät hinzufügen ({n} von {max})', { n: liste.length, max: MAX })}</span>
			<EntityPicker value="" domains={DOMAINS} onpick={(id) => id && !liste.some((x) => x.e === id) && setze([...liste, { e: id, n: '' }])} />
		</div>
	{/if}
</section>
