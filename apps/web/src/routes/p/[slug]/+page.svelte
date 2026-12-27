<script lang="ts">
	import { t as tr } from '#lib/i18n.svelte.ts';
	import { onMount, untrack } from 'svelte';
	import type { PageProps } from './$types';
	import { Live, provideLive } from '#lib/live.svelte.ts';
	import PageStage from '#lib/PageStage.svelte';
	import SeitenKarussell from '#lib/SeitenKarussell.svelte';
	import { goto } from '$app/navigation';
	import { provideNav } from '#lib/menu.ts';
	import { canEdit } from '#lib/roles.ts';
	import { inMenuCorner } from '#lib/types.ts';
	import { menuSuppressed } from '#lib/menuGuard.ts';
	import { installKeyboardLift } from '#lib/keyboardLift.ts';

	let { data }: PageProps = $props();

	// svelte-ignore state_referenced_locally
	const live = new Live(data.states, data.ids);
	provideLive(live);
	const titles = $derived({ ...data.fensterTitel, ...Object.fromEntries(data.pages.map((p) => [p.slug, p.title])) } as Record<string, string>);
	provideNav({
		get current() {
			return data.page.slug;
		},
		get menus() {
			return data.menus;
		},
		get pages() {
			return titles;
		},
		go: (slug) => goto(`/p/${slug}`),
		fenster: (slug) => data.fenster[slug]
	});
	// Seitenwechsel innerhalb der Ansicht: neue Entitäten beobachten
	$effect(() => {
		const { states, ids } = data;
		untrack(() => {
			for (const s of states) live.states.set(s.entity_id, s);
			live.watch(ids);
		});
	});

	// Seitenwechsel und „Bearbeiten“ nur kurz nach Berührung/Mausbewegung zeigen
	let showUi = $state(false);
	let uiTimer: ReturnType<typeof setTimeout> | undefined;
	function poke(e?: PointerEvent) {
		if (menuSuppressed()) return;
		// „Nur Ecke“: Menü nur aus der Ecke oben links öffnen
		if (data.layout.menu?.trigger === 'ecke' && !showUi && e && !inMenuCorner(e.clientX, e.clientY)) return;
		showUi = true;
		clearTimeout(uiTimer);
		uiTimer = setTimeout(() => (showUi = false), 4000);
	}
	// Menü schiebt sich von links herein, die Seite rückt um die Breite nach rechts
	const PANEL_W = 248;
	const EASE = 'cubic-bezier(.22,1,.36,1)';
	function key(e: KeyboardEvent) {
		if (e.key === 'Escape') {
			clearTimeout(uiTimer);
			showUi = false;
		}
	}

	onMount(() => {
		live.start();
		const lift = installKeyboardLift();
		return () => {
			lift();
			live.stop();
			clearTimeout(uiTimer);
		};
	});
</script>

<svelte:head><title>{data.page.title} {tr('– ViuCore')}</title></svelte:head>
<svelte:window onpointerdown={poke} onpointermove={poke} onkeydown={key} />

<!-- nur die Widgets rücken zur Seite, der Hintergrund bleibt stehen -->
<PageStage layout={data.layout} squeeze={{ top: 0, right: 0, bottom: 0, left: showUi ? PANEL_W : 0 }} />
<!-- Wischen links/rechts: Seiten-Karussell mit Vorschau -->
<SeitenKarussell pages={data.pages.map((p) => ({ slug: p.slug, title: p.title, layout: p.vorschau }))} current={data.page.slug} go={(slug) => goto(`/p/${slug}`)} />

<nav
	aria-label={tr('Seiten')}
	inert={!showUi}
	class="fixed inset-y-0 left-0 z-10 flex flex-col gap-1.5 overflow-y-auto border-r border-white/10 bg-[#0d0c1a] p-4 pt-6 {showUi ? 'shadow-[8px_0_40px_rgba(0,0,0,.45)]' : ''}"
	style="width:{PANEL_W}px;transform:translateX({showUi ? 0 : -100}%);transition:transform .55s {EASE}"
>
	<p class="mb-2 px-3 text-xs font-semibold uppercase tracking-[.14em] text-white/45">{tr('Seiten')}</p>
	{#if data.pages.length > 1}
		{#each data.pages as p (p.slug)}
			<a
				href="/p/{p.slug}"
				aria-current={p.slug === data.page.slug ? 'page' : undefined}
				class="flex min-h-11 items-center rounded-xl px-3 text-[15px] font-medium {p.slug === data.page.slug ? 'bg-glow/15 text-glow' : 'text-white/85 hover:bg-white/10'}"
			>
				{p.title}
			</a>
		{/each}
	{/if}
	<div class="mt-auto flex flex-col gap-1.5 border-t border-white/10 pt-3">
		{#if canEdit(data.user?.role)}
			<a href="/edit/{data.page.slug}" class="flex min-h-11 items-center rounded-xl px-3 text-sm font-medium text-white/85 hover:bg-white/10">{tr('Bearbeiten')}</a>
			<a href="/admin" class="flex min-h-11 items-center rounded-xl px-3 text-sm font-medium text-white/85 hover:bg-white/10">{tr('Verwaltung')}</a>
		{:else}
			<a href="/konto" class="flex min-h-11 items-center rounded-xl px-3 text-sm font-medium text-white/85 hover:bg-white/10">{tr('Mein Konto')}</a>
		{/if}
	</div>
</nav>
