<script lang="ts">
	import { t as tr } from '#lib/i18n.svelte.ts';
	// Auswahl einer Home-Assistant-Entität mit Suche, gefiltert nach Domains.
	// Mehrfachauswahl (mehrfach): Liste bleibt offen, Antippen hakt an/ab (onpick bzw. onweg), „Alle Treffer“ über onmehrere
	let {
		value = '',
		domains = [],
		onpick,
		mehrfach = false,
		gewaehlt = [],
		onweg,
		onmehrere
	}: {
		value?: string;
		domains: string[];
		onpick: (id: string) => void;
		mehrfach?: boolean;
		gewaehlt?: string[];
		onweg?: (id: string) => void;
		onmehrere?: (ids: string[]) => void;
	} = $props();

	type E = { id: string; name: string; state: string; unit: string };
	let open = $state(false);
	let q = $state('');
	let list = $state<E[]>([]);
	let loading = $state(false);
	let failed = $state(false);

	// Liste schwebt über der Seite: bündig unter dem Feld; bei schmalen Feldern (Editor-Seitenleiste) breiter und rechts bündig, notfalls nach oben
	let btnEl = $state<HTMLButtonElement | null>(null);
	let pos = $state({ left: 0, top: 0, width: 0, up: false });
	function place() {
		if (!btnEl) return;
		const r = btnEl.getBoundingClientRect();
		const width = Math.min(window.innerWidth - 32, Math.max(r.width, 600));
		const left = r.width >= width ? r.left : Math.max(16, Math.min(r.right - width, window.innerWidth - width - 16));
		const up = window.innerHeight - r.bottom < 380 && r.top > window.innerHeight - r.bottom;
		pos = { left, top: up ? r.top - 6 : r.bottom + 6, width, up };
	}
	$effect(() => {
		if (!open) return;
		place();
		const onScroll = () => place();
		const onDown = (e: PointerEvent) => {
			const t = e.target as Node;
			if (!btnEl?.contains(t) && !panelEl?.contains(t)) open = false;
		};
		const onKey = (e: KeyboardEvent) => e.key === 'Escape' && (open = false);
		window.addEventListener('scroll', onScroll, true);
		window.addEventListener('resize', onScroll);
		window.addEventListener('pointerdown', onDown, true);
		window.addEventListener('keydown', onKey);
		return () => {
			window.removeEventListener('scroll', onScroll, true);
			window.removeEventListener('resize', onScroll);
			window.removeEventListener('pointerdown', onDown, true);
			window.removeEventListener('keydown', onKey);
		};
	});
	let panelEl = $state<HTMLDivElement | null>(null);

	async function toggle() {
		open = !open;
		if (open && !list.length) await laden(false);
	}
	/** Liste holen – mit neu = true vorher alle Zustände frisch aus Home Assistant */
	async function laden(neu: boolean) {
		loading = true;
		failed = false;
		if (neu) list = [];
		try {
			const r = await fetch('/api/entities?domains=' + encodeURIComponent(domains.join(',')) + (neu ? '&neu=1' : ''));
			list = r.ok ? await r.json() : [];
			failed = !r.ok;
		} catch {
			failed = true;
		}
		loading = false;
	}
	let filtered = $derived(
		list.filter((e) => !q || (e.name + ' ' + e.id).toLowerCase().includes(q.trim().toLowerCase())).slice(0, 150)
	);
	let current = $derived(list.find((e) => e.id === value));

	// Suchfeld beim Öffnen direkt fokussieren (autofocus greift bei nachträglich eingeblendeten Feldern nicht)
	let searchEl = $state<HTMLInputElement | null>(null);
	$effect(() => {
		if (open && searchEl) searchEl.focus();
	});

	function pick(id: string) {
		if (mehrfach) {
			if (gewaehlt.includes(id)) onweg?.(id);
			else onpick(id);
			return;
		}
		onpick(id);
		open = false;
		q = '';
	}
	let neueTreffer = $derived(mehrfach ? filtered.filter((e) => !gewaehlt.includes(e.id)) : []);
	function alleTreffer() {
		const ids = neueTreffer.map((e) => e.id);
		if (onmehrere) onmehrere(ids);
		else ids.forEach(onpick);
	}
</script>

<div class="flex flex-col gap-2">
	<button
		bind:this={btnEl}
		type="button"
		onclick={toggle}
		aria-expanded={open}
		class="flex w-full items-center justify-between gap-2 rounded-xl border border-white/15 bg-white/5 px-3 py-2.5 text-left hover:bg-white/10"
	>
		<span class="min-w-0">
			{#if mehrfach}
				<span class="block truncate text-sm font-medium">{tr('Geräte wählen …')}{#if gewaehlt.length}<span class="ml-1 font-normal text-muted">{tr('({n} gewählt)', { n: gewaehlt.length })}</span>{/if}</span>
			{:else}
				<span class="block truncate text-sm font-medium">{current?.name ?? (value || tr('Entität wählen …'))}</span>
				{#if value}<span class="block truncate font-mono text-xs text-muted">{value}</span>{/if}
			{/if}
		</span>
		<svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="shrink-0 transition-transform {open ? 'rotate-180' : ''}"><path d="m6 9 6 6 6-6" /></svg>
	</button>
	{#if value && !open && !mehrfach}
		<button type="button" onclick={() => onpick('')} class="self-start rounded-lg px-2 py-1 text-xs text-muted hover:bg-white/10">{tr('Auswahl entfernen')}</button>
	{/if}
	{#if open}
		<div bind:this={panelEl} class="picker fixed z-[100] rounded-xl border p-2 text-ink" style="left:{pos.left}px;width:{pos.width}px;{pos.up ? 'bottom:' + (window.innerHeight - pos.top) + 'px' : 'top:' + pos.top + 'px'}">
			<div class="flex gap-2">
				<input bind:this={searchEl} bind:value={q} placeholder={tr('Suchen …')} aria-label={tr('Entität suchen')} class="min-w-0 flex-1 rounded-lg border-white/15 bg-white/5 text-sm text-ink" />
				<button type="button" onclick={() => laden(true)} disabled={loading} title={tr('Entitäten neu aus Home Assistant laden')} class="flex shrink-0 items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-3 text-sm hover:bg-white/10 disabled:opacity-50">
					<svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class={loading ? 'animate-spin' : ''}><path d="M21 12a9 9 0 1 1-2.6-6.4M21 3v6h-6" /></svg>
					{tr('Neu laden')}
				</button>
			</div>
			<ul class="mt-2 max-h-[min(420px,60vh)] overflow-y-auto" role="listbox" aria-label={tr('Entitäten')}>
				{#if loading}<li class="px-2 py-2 text-sm text-muted">{tr('Lade …')}</li>{/if}
				{#if failed}<li class="px-2 py-2 text-sm text-red-200">{tr('Konnte die Liste nicht laden.')}</li>{/if}
				{#each filtered as e (e.id)}
					{@const an = mehrfach ? gewaehlt.includes(e.id) : e.id === value}
					<li role="option" aria-selected={an}>
						<button
							type="button"
							onclick={() => pick(e.id)}
							class="flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left hover:bg-white/10 {an ? 'bg-glow/15' : ''}"
						>
							{#if mehrfach}
								<span class="grid h-5 w-5 shrink-0 place-items-center rounded-md border {an ? 'border-glow bg-glow text-night' : 'border-white/30'}" aria-hidden="true">
									{#if an}<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12l5 5L20 7" /></svg>{/if}
								</span>
							{/if}
							<span class="min-w-0 flex-1">
								<span class="block truncate text-sm">{e.name}</span>
								<span class="block truncate font-mono text-[11px] text-muted">{e.id}</span>
							</span>
							<span class="shrink-0 text-xs text-muted">{e.state}{e.unit ? ' ' + e.unit : ''}</span>
						</button>
					</li>
				{/each}
				{#if !loading && !failed && filtered.length === 0}<li class="px-2 py-2 text-sm text-muted">{tr('Nichts gefunden.')}</li>{/if}
			</ul>
			{#if mehrfach}
				<div class="mt-2 flex flex-wrap items-center gap-2 border-t border-white/10 pt-2">
					{#if q.trim() && neueTreffer.length > 1}<button type="button" onclick={alleTreffer} class="rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-sm hover:bg-white/10">{tr('Alle {n} Treffer auswählen', { n: neueTreffer.length })}</button>{/if}
					<span class="flex-1 text-xs text-muted">{tr('{n} gewählt · antippen zum An- und Abwählen', { n: gewaehlt.length })}</span>
					<button type="button" onclick={() => ((open = false), (q = ''))} class="rounded-lg bg-glow px-4 py-1.5 text-sm font-medium text-night">{tr('Fertig')}</button>
				</div>
			{/if}
		</div>
	{/if}
</div>

<style>
	/* Liste folgt dem Design der Verwaltung (hell/dunkel); ohne Verwaltung (Editor, Tablets) dunkel */
	.picker {
		background: var(--vc-picker, #16152c);
		border-color: var(--vc-picker-line, rgba(255, 255, 255, 0.15));
		box-shadow: var(--vc-picker-shadow, 0 18px 50px rgba(0, 0, 0, 0.55));
	}
</style>
