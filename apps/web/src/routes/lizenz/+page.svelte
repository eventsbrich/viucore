<script lang="ts">
	import { t as tr } from '#lib/i18n.svelte.ts';
	import type { PageProps } from './$types';
	import Logo from '#lib/Logo.svelte';
	let { data }: PageProps = $props();
	// svelte-ignore state_referenced_locally
	let tab = $state<'lizenz' | 'fremd' | 'melden' | 'datenschutz'>(data.tab as 'lizenz' | 'fremd' | 'melden' | 'datenschutz');
	const TABS = [['lizenz', tr('Lizenz')], ['fremd', tr('Fremdlizenzen')], ['datenschutz', tr('Datenschutz')], ['melden', tr('Schwachstelle melden')]] as const;
</script>

<svelte:head><title>{tr('Lizenz – ViuCore')}</title></svelte:head>

<main class="min-h-screen bg-[var(--vc-bg)] px-4 py-8 text-ink sm:py-12">
	<div class="mx-auto max-w-3xl">
		<div class="flex items-center justify-between gap-4">
			<Logo size={30} wordmark />
			<span class="text-sm text-muted">{tr('Version')} {data.version}</span>
		</div>
		<div class="mt-8 flex flex-wrap gap-2" role="tablist">
			{#each TABS as [id, label] (id)}
				<button role="tab" aria-selected={tab === id} onclick={() => (tab = id)} class="h-10 rounded-xl px-4 text-sm font-semibold {tab === id ? 'bg-glow text-night' : 'border border-[var(--vc-line)] text-muted hover:text-ink'}">{label}</button>
			{/each}
		</div>
		<article class="doc mt-6 rounded-2xl border border-[var(--vc-line)] bg-[var(--vc-surface)] p-6 sm:p-10">
			{#if tab === 'lizenz'}
				{#if data.lizenz}{@html data.lizenz}{:else}<p>{tr('Lizenztext nicht gefunden.')}</p>{/if}
				{#if data.agpl}<h2>{tr('Vollständiger Lizenztext')}</h2><pre class="agpl">{data.agpl}</pre>{/if}
			{:else if tab === 'fremd'}
				{#if data.fremd}{@html data.fremd}{:else}<p>{tr('Fremdlizenzen nicht gefunden.')}</p>{/if}
			{:else if tab === 'datenschutz'}
				{#if data.datenschutz}{@html data.datenschutz}{:else}<p>{tr('Datenschutzhinweise nicht gefunden.')}</p>{/if}
			{:else if data.melden}{@html data.melden}{:else}<p>{tr('Sicherheitslücken bitte an events@brich.me melden.')}</p>{/if}
		</article>
	</div>
</main>

<style>
	.doc :global(h2) { font-family: var(--vc-font-heading); font-size: 1.75rem; font-weight: 700; margin: 0 0 1rem; }
	.doc :global(h3) { font-family: var(--vc-font-heading); font-size: 1.2rem; font-weight: 700; margin: 2rem 0 0.6rem; }
	.doc :global(h4) { font-weight: 700; margin: 1.6rem 0 0.5rem; }
	.doc :global(p) { margin: 0.6rem 0; line-height: 1.6; }
	.doc :global(ol), .doc :global(ul) { margin: 0.6rem 0; padding-left: 1.4rem; line-height: 1.6; }
	.doc :global(ol) { list-style: decimal; }
	.doc :global(ul) { list-style: disc; }
	.doc :global(li) { margin: 0.35rem 0; }
	.doc :global(code) { font-size: 0.9em; padding: 0.1em 0.35em; border-radius: 6px; background: color-mix(in srgb, var(--vc-line) 45%, transparent); }
	.doc :global(pre) { white-space: pre-wrap; font-size: 0.75rem; line-height: 1.5; padding: 1rem; border-radius: 12px; background: color-mix(in srgb, var(--vc-line) 30%, transparent); max-height: 22rem; overflow: auto; }
	.doc :global(.tw) { overflow-x: auto; margin: 0.8rem 0; }
	.agpl { white-space: pre-wrap; font-size: 0.8rem; line-height: 1.5; opacity: 0.85; }
	.doc :global(table) { border-collapse: collapse; font-size: 0.875rem; width: 100%; }
	.doc :global(th), .doc :global(td) { text-align: left; padding: 0.45rem 0.6rem; border-bottom: 1px solid var(--vc-line); vertical-align: top; overflow-wrap: anywhere; }
	.doc :global(a) { text-decoration: underline; }
</style>
