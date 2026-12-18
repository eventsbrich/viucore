<script lang="ts">
	import { t as tr } from '#lib/i18n.svelte.ts';
	import { page } from '$app/state';
	// Kopf einer Backend-Seite: Titel, Erklärung, Knöpfe rechts
	import type { Snippet } from 'svelte';
	let { title, desc = '', actions }: { title: string; desc?: string; actions?: Snippet } = $props();
</script>

<svelte:head><title>{page.data.dev ? '[DEV] ' : ''}{tr(title)} {tr('– ViuCore')}</title></svelte:head>

<header class="mb-8 flex flex-wrap items-end justify-between gap-4">
	<div class="min-w-0">
		<p class="mb-2 text-[11px] font-semibold tracking-[.18em] text-muted uppercase">{tr('ViuCore / Verwaltung')}</p>
		<h1 class="text-3xl font-bold tracking-tight sm:text-4xl">{tr(title)}</h1>
		{#if desc}<p class="mt-1 max-w-2xl text-muted">{tr(desc)}</p>{/if}
	</div>
	{#if actions}<div class="flex flex-wrap gap-2">{@render actions()}</div>{/if}
</header>
