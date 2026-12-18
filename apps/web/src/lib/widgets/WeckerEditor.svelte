<script lang="ts">
	import { t as tr } from '#lib/i18n.svelte.ts';
	// Wecker einer Person bearbeiten – im Familien-Board (Tablet) und in der Verwaltung.
	// ViuCore hält die Wecker; zur Zeit spielt der Echo der Person Weckton, Ansage oder Musik.
	import { uid } from '#lib/util.ts';
	import { WECKARTEN, WECKTOENE, addDays, dayKey, naechstesKlingeln, type Wecker } from '#lib/familie.ts';

	let {
		wecker = $bindable([]),
		person,
		farbe = '#7ee8f0',
		onprobe
	}: { wecker: Wecker[]; person: string; farbe?: string; onprobe?: (w: Wecker) => Promise<string | void> } = $props();

	const DAYS: [number, string][] = [[1, 'Mo'], [2, 'Di'], [3, 'Mi'], [4, 'Do'], [5, 'Fr'], [6, 'Sa'], [0, 'So']];
	const QUELLEN = ['Spotify', 'Amazon Music', 'TuneIn', 'Apple Music', 'Deezer'];
	let now = new Date();
	let probeMsg = $state<Record<string, string>>({});

	function add(zeit: string, tage: number[]) {
		const w: Wecker = { id: uid(), person, zeit, tage, an: true, art: 'ton', ton: WECKTOENE[0].value };
		if (!tage.length) w.am = dayKey(addDays(now, new Date().getHours() * 60 + new Date().getMinutes() >= toMin(zeit) ? 1 : 0));
		wecker = [...wecker, w];
	}
	const toMin = (z: string) => Number(z.slice(0, 2)) * 60 + Number(z.slice(3, 5));
	const toggleDay = (w: Wecker, d: number) => {
		w.tage = w.tage.includes(d) ? w.tage.filter((x) => x !== d) : [...w.tage, d];
		if (!w.tage.length && !w.am) w.am = dayKey(now);
	};
	/** Nächstes Klingeln ohne „auslassen“ – das ist der Tag, den „nächstes Mal aus“ überspringt */
	const naechsterTag = (w: Wecker) => {
		const at = naechstesKlingeln({ ...w, an: true, aus: undefined }, new Date());
		return at ? dayKey(at) : '';
	};
	const skipped = (w: Wecker) => !!w.aus && w.aus >= dayKey(new Date());
	function toggleSkip(w: Wecker) {
		w.aus = skipped(w) ? undefined : naechsterTag(w) || undefined;
	}
	const wann = (w: Wecker) => {
		const at = naechstesKlingeln(w, new Date());
		if (!at) return tr('klingelt nicht');
		const d = Math.round((new Date(at.getFullYear(), at.getMonth(), at.getDate()).getTime() - new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()) / 86400000);
		const tag = d === 0 ? tr('heute') : d === 1 ? tr('morgen') : tr(['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'][at.getDay()]);
		return tr('nächstes Mal {tag} {zeit}', { tag, zeit: w.zeit });
	};
	async function probe(w: Wecker) {
		if (!onprobe) return;
		probeMsg = { ...probeMsg, [w.id]: tr('spielt …') };
		const r = await onprobe(w).catch((e) => (e as Error).message);
		probeMsg = { ...probeMsg, [w.id]: r || tr('gesendet') };
		setTimeout(() => (probeMsg = { ...probeMsg, [w.id]: '' }), 4000);
	}
</script>

<div class="grid gap-2">
	{#each wecker as w, i (w.id)}
		<div class="grid gap-2 rounded-2xl p-3 {w.an ? '' : 'opacity-60'}" style="background:color-mix(in srgb,currentColor 5%,transparent);border:1px solid color-mix(in srgb,currentColor 12%,transparent)">
			<div class="flex flex-wrap items-center gap-2">
				<button type="button" class="relative h-8 w-14 shrink-0 rounded-full transition-colors" style="background:{w.an ? farbe : 'color-mix(in srgb,currentColor 22%,transparent)'}" role="switch" aria-checked={w.an} aria-label={tr('Wecker an')} onclick={() => (w.an = !w.an)}>
					<span class="absolute top-1 h-6 w-6 rounded-full transition-[left]" style="background:#fff;left:{w.an ? '30px' : '4px'}"></span>
				</button>
				<input type="time" class="h-11 rounded-xl border-0 bg-current/10 px-2 text-[20px] font-semibold tabular-nums" bind:value={w.zeit} aria-label={tr('Weckzeit')} />
				<span class="min-w-0 flex-1 text-[13px] opacity-75">{w.an ? (skipped(w) ? tr('nächstes Mal ausgelassen') + ' · ' : '') + wann(w) : tr('aus')}</span>
				<button type="button" class="h-11 rounded-xl bg-current/10 px-3 text-[14px]" onclick={() => (wecker = wecker.filter((_, j) => j !== i))}>{tr('Löschen')}</button>
			</div>
			<div class="flex flex-wrap items-center gap-1" role="group" aria-label={tr('An welchen Tagen')}>
				{#each DAYS as [d, l] (d)}<button type="button" class="h-11 w-11 rounded-xl text-[14px] font-medium {w.tage.includes(d) ? 'text-[#14112a]' : 'bg-current/10'}" style={w.tage.includes(d) ? 'background:' + farbe : ''} aria-pressed={w.tage.includes(d)} onclick={() => toggleDay(w, d)}>{tr(l)}</button>{/each}
				{#if !w.tage.length}<input type="date" class="h-11 rounded-xl border-0 bg-current/10 px-2 text-[14px]" bind:value={w.am} aria-label={tr('Datum (einmalig)')} />{/if}
				{#if w.tage.length}<button type="button" class="h-11 rounded-xl px-3 text-[13px] {skipped(w) ? 'text-[#14112a]' : 'bg-current/10'}" style={skipped(w) ? 'background:' + farbe : ''} aria-pressed={skipped(w)} onclick={() => toggleSkip(w)}>{tr('Nächstes Mal aus')}</button>{/if}
			</div>
			<div class="flex flex-wrap items-center gap-2">
				<select class="h-11 rounded-xl border-0 bg-current/10 px-2 text-[14px]" bind:value={w.art} aria-label={tr('Weckart')}>
					{#each WECKARTEN as a (a.value)}<option value={a.value} class="text-black">{tr(a.label)}</option>{/each}
				</select>
				{#if w.art === 'ton'}
					<select class="h-11 rounded-xl border-0 bg-current/10 px-2 text-[14px]" bind:value={w.ton} aria-label={tr('Weckton')}>
						{#each WECKTOENE as t (t.value)}<option value={t.value} class="text-black">{tr(t.label)}</option>{/each}
					</select>
				{:else if w.art === 'ansage'}
					<input class="h-11 min-w-40 flex-1 rounded-xl border-0 bg-current/10 px-3 text-[14px] placeholder:text-current/50" bind:value={w.text} maxlength="200" placeholder={tr('Guten Morgen! Zeit zum Aufstehen.')} aria-label={tr('Ansage')} />
				{:else}
					<input class="h-11 min-w-40 flex-1 rounded-xl border-0 bg-current/10 px-3 text-[14px] placeholder:text-current/50" bind:value={w.text} maxlength="100" placeholder={tr('z. B. Kinderlieder')} aria-label={tr('Was soll laufen?')} />
					<select class="h-11 rounded-xl border-0 bg-current/10 px-2 text-[14px]" bind:value={w.quelle} aria-label={tr('Musikdienst')}>
						{#each QUELLEN as q (q)}<option value={q} class="text-black">{q}</option>{/each}
					</select>
				{/if}
				<label class="flex items-center gap-1 text-[13px] opacity-80">{tr('Lautstärke')}<input type="number" min="0" max="100" step="10" class="h-11 w-20 rounded-xl border-0 bg-current/10 px-2 text-[14px]" bind:value={w.laut} placeholder="–" aria-label={tr('Lautstärke in % (leer = nicht ändern)')} /></label>
				{#if onprobe}<button type="button" class="h-11 rounded-xl bg-current/10 px-3 text-[14px]" onclick={() => probe(w)}>▶ {probeMsg[w.id] || tr('Probe')}</button>{/if}
			</div>
		</div>
	{:else}
		<p class="text-[14px] opacity-70">{tr('Noch kein Wecker.')}</p>
	{/each}
	<div class="flex flex-wrap gap-2">
		<button type="button" class="h-11 rounded-xl bg-current/10 px-3 text-[14px]" onclick={() => add('06:45', [1, 2, 3, 4, 5])}>+ {tr('Mo–Fr 6:45')}</button>
		<button type="button" class="h-11 rounded-xl bg-current/10 px-3 text-[14px]" onclick={() => add('08:30', [6, 0])}>+ {tr('Wochenende 8:30')}</button>
		<button type="button" class="h-11 rounded-xl bg-current/10 px-3 text-[14px]" onclick={() => add('07:00', [])}>+ {tr('Einmalig')}</button>
	</div>
</div>
