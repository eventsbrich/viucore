<script lang="ts">
	import { t as tr } from '#lib/i18n.svelte.ts';
	import { t } from '#lib/i18n.svelte.ts';
	// Admin-Backend: Seitenleiste (Desktop) bzw. ausklappbares Menü (Handy)
	import { page } from '$app/state';
	import type { LayoutProps } from './$types';
	import { ROLES, isRole } from '#lib/roles.ts';
	import Logo from '#lib/Logo.svelte';
	import MeldungEcho from '#lib/admin/MeldungEcho.svelte';
	import { vcTheme, type VcTheme } from '#lib/vcTheme.svelte.ts';
	const MODES: [VcTheme, string, string][] = [
		['light', tr('Hell'), 'M12 4V2M12 22v-2M4 12H2M22 12h-2M5.6 5.6 4.2 4.2M19.8 19.8l-1.4-1.4M5.6 18.4l-1.4 1.4M19.8 4.2l-1.4 1.4M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8'],
		['dark', tr('Dunkel'), 'M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z'],
		['auto', tr('Wie System'), 'M4 5h16v11H4zM9 20h6M12 16v4']
	];

	let { data, children }: LayoutProps = $props();
	let open = $state(false);
	let mainEl = $state<HTMLElement>();

	const active = (href: string) => (href === '/admin' ? page.url.pathname === '/admin' : page.url.pathname === href || page.url.pathname.startsWith(href + '/'));
	// Nach dem Navigieren Menü schließen
	$effect(() => {
		void page.url.pathname;
		open = false;
	});
	let roleLabel = $derived(data.user && isRole(data.user.role) ? ROLES[data.user.role].label : '');
</script>

{#snippet brand()}
	<a href="/admin" class="flex flex-col gap-1.5" aria-label={tr('ViuCore Verwaltung – Übersicht')}>
		<Logo size={30} wordmark />
		{#if data.instance && data.instance !== 'ViuCore'}<span class="block truncate text-[11px] font-semibold tracking-[.16em] text-muted uppercase">{data.instance}</span>{/if}
	</a>
{/snippet}

<div class="min-h-screen bg-[var(--vc-bg)] text-ink lg:grid lg:grid-cols-[264px_minmax(0,1fr)]">
	<!-- Handy: Kopfleiste -->
	<header class="sticky top-0 z-30 flex items-center gap-3 border-b border-[var(--vc-line)] bg-[var(--vc-side)] px-4 py-3 lg:hidden">
		<button
			aria-label={open ? tr('Menü schließen') : tr('Menü öffnen')}
			aria-expanded={open}
			aria-controls="admin-nav"
			onclick={() => (open = !open)}
			class="grid h-11 w-11 place-items-center rounded-xl bg-white/10"
		>
			<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d={open ? 'M6 6l12 12M18 6L6 18' : 'M4 7h16M4 12h16M4 17h16'} /></svg>
		</button>
		{@render brand()}
	</header>
	{#if open}
		<button class="fixed inset-0 z-30 bg-black/55 lg:hidden" aria-label={tr('Menü schließen')} onclick={() => (open = false)}></button>
	{/if}

	<aside
		id="admin-nav"
		class="fixed inset-y-0 left-0 z-40 flex w-[264px] flex-col border-r border-[var(--vc-line)] bg-[var(--vc-side)] transition-transform duration-200 lg:sticky lg:top-0 lg:h-screen lg:translate-x-0 {open ? 'translate-x-0' : '-translate-x-full'}"
	>
		<div class="px-5 pt-6 pb-4">{@render brand()}</div>
		<nav aria-label={tr('Verwaltung')} class="flex-1 overflow-y-auto px-3 pb-4 [scrollbar-color:rgba(255,255,255,.15)_transparent] [scrollbar-width:thin]">
			{#each data.nav as g (g.label)}
				{#if g.label}<div class="mt-5 mb-1.5 px-3 text-[11px] font-semibold tracking-[2px] text-muted uppercase">{t(g.label)}</div>{/if}
				<ul class="grid gap-0.5">
					{#each g.items as it (it.href)}
						{@const on = active(it.href)}
						{@const badge = it.badge ? data.badges[it.badge] : 0}
						<li>
							<a
								href={it.href}
								aria-current={on ? 'page' : undefined}
								class="group relative flex min-h-11 items-center gap-3 rounded-xl px-3 py-2.5 text-[15px] transition-colors {on ? 'bg-[var(--vc-mint)] font-semibold text-[#0b0e14]' : 'text-white/75 hover:bg-white/[.06] hover:text-ink'}"
							>
								<svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d={it.icon} /></svg>
								<span class="flex-1">{t(it.label)}</span>
								{#if badge}<span class="rounded-full bg-glow px-2 py-0.5 text-xs font-semibold text-night" aria-label="{badge} offen">{badge}</span>{/if}
							</a>
						</li>
					{/each}
				</ul>
			{/each}
		</nav>
		<div class="border-t border-[var(--vc-line)] p-4">
			<div class="mb-3 grid grid-cols-3 gap-1 rounded-xl bg-white/[.05] p-1" role="group" aria-label={tr('Farbmodus')}>
				{#each MODES as [m, l, icon] (m)}
					<button type="button" class="flex min-h-9 items-center justify-center gap-1.5 rounded-lg text-xs font-medium {vcTheme.value === m ? 'bg-[var(--vc-surface)] text-ink shadow-[var(--vc-shadow)]' : 'text-muted hover:text-ink'}" aria-pressed={vcTheme.value === m} title={l} onclick={() => vcTheme.set(m)}>
						<svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d={icon} /></svg>{m === 'auto' ? tr('Auto') : l}
					</button>
				{/each}
			</div>
			<div class="flex items-center gap-3">
				<span class="grid h-9 w-9 place-items-center rounded-full bg-[var(--vc-lavender)] font-semibold text-[#5744c7]" aria-hidden="true">{data.user?.name.slice(0, 1).toUpperCase()}</span>
				<div class="min-w-0 leading-tight">
					<div class="truncate font-medium">{data.user?.name}</div>
					<div class="text-xs text-muted">{roleLabel}</div>
				</div>
			</div>
			<div class="mt-3 flex flex-wrap gap-1.5 text-sm">
				<a href="/" class="inline-flex min-h-11 items-center rounded-lg bg-white/[.06] px-3 hover:bg-white/10">{tr('Zur Ansicht')}</a>
				<a href="/konto" class="inline-flex min-h-11 items-center rounded-lg bg-white/[.06] px-3 hover:bg-white/10">{tr('Mein Konto')}</a>
				<form method="POST" action="/logout"><button class="inline-flex min-h-11 items-center rounded-lg px-3 text-muted hover:bg-white/[.06] hover:text-ink">{tr('Abmelden')}</button></form>
			</div>
		</div>
	</aside>

	<main bind:this={mainEl} class="min-w-0 px-5 py-8 sm:px-8 lg:px-10 lg:py-10">
		<div class="mx-auto max-w-5xl">{@render children()}</div>
	</main>
	<MeldungEcho ziel={() => mainEl} />
</div>
