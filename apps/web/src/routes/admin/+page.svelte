<script lang="ts">
	import { t as tr } from '#lib/i18n.svelte.ts';
	import { onMount } from 'svelte';
	import { invalidate } from '$app/navigation';
	import type { PageProps } from './$types';
	import Head from '#lib/admin/Head.svelte';
	import Spenden from '#lib/admin/Spenden.svelte';
	import { PANEL, BTN, BTN_PRIMARY } from '#lib/admin/ui.ts';

	let { data }: PageProps = $props();
	const DOT = { rot: 'bg-red-400', gelb: 'bg-amber-300', info: 'bg-sky-300' } as const;
	const HA_TEXT: Record<string, string> = { verbunden: tr('Verbunden'), verbinde: tr('Verbinde …'), getrennt: tr('Getrennt'), fehler: tr('Fehler') };
	let online = $derived(data.tablets.filter((t) => t.online).length);
	const hour = new Date().getHours();
	const hello = hour < 11 ? tr('Guten Morgen') : hour < 18 ? tr('Hallo') : tr('Guten Abend');

	onMount(() => {
		const t = setInterval(() => invalidate('viucore:admin'), 10_000);
		return () => clearInterval(t);
	});
</script>

<Head title={tr('Übersicht')} desc={tr('{hello}, {name}. So steht es um {instance}.', { hello, name: data.user?.name ?? '', instance: data.instance })}>
	{#snippet actions()}
		<a href="/admin/seiten" class={BTN_PRIMARY}>{tr('Neue Seite')}</a>
		{#if data.admin}<a href="/admin/tablets" class={BTN}>{tr('Tablet hinzufügen')}</a>{/if}
	{/snippet}
</Head>

<!-- Beta-Hinweis -->
<aside class="mb-6 flex flex-wrap items-start gap-3 rounded-2xl border border-amber-300/30 bg-amber-300/10 p-4 sm:items-center sm:p-5" aria-label={tr('Beta-Hinweis')}>
	<span class="rounded-full bg-amber-300 px-2.5 py-0.5 text-xs font-bold tracking-wider text-[#1a1206] uppercase">{tr('Beta')}</span>
	<p class="min-w-0 flex-1 text-sm">
		{tr('ViuCore ist eine')} <strong>{tr('Beta-Version')}</strong>{tr(': Funktionen können sich noch ändern, Fehler sind möglich. Bitte regelmäßig')}
		<a href="/admin/sicherung" class="font-medium underline underline-offset-2">{tr('sichern')}</a> {tr('und Probleme oder Wünsche unter')}
		<a href="/admin/feedback" class="font-medium underline underline-offset-2">Feedback &amp; Wünsche</a> {tr('melden.')}
	</p>
</aside>

<section class="{PANEL} mb-6 p-5" aria-labelledby="h-warn">
	<h2 id="h-warn" class="sr-only">{tr('Hinweise')}</h2>
	{#if data.warnings.length}
		<ul class="grid gap-2">
			{#each data.warnings as w (w.key)}
				<li>
					<svelte:element this={w.href ? 'a' : 'div'} href={w.href || undefined} class="flex items-center gap-3 rounded-xl px-2 py-1.5 {w.href ? 'hover:bg-white/[.05]' : ''}">
						<span class="h-2.5 w-2.5 shrink-0 rounded-full {DOT[w.level]}" aria-hidden="true"></span>
						<span class="flex-1">{w.text}</span>
						{#if w.href}<span class="text-sm text-muted" aria-hidden="true">→</span>{/if}
					</svelte:element>
				</li>
			{/each}
		</ul>
	{:else}
		<p class="flex items-center gap-3 px-2 text-mint">
			<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6L9 17l-5-5" /></svg>
			{tr('Alles in Ordnung – keine offenen Hinweise.')}
		</p>
	{/if}
</section>

<div class="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
	<a href={data.admin ? '/admin/ha' : undefined} class="{PANEL} block p-5 {data.admin ? 'hover:bg-white/[.06]' : ''}">
		<div class="text-sm text-muted">Home Assistant</div>
		<div class="mt-1 flex items-center gap-2 text-xl font-semibold">
			<span class="h-2.5 w-2.5 rounded-full {data.ha.status === 'verbunden' ? 'bg-mint' : 'bg-red-400'}" aria-hidden="true"></span>
			{HA_TEXT[data.ha.status] ?? data.ha.status}
		</div>
		<div class="mt-1 truncate text-sm text-muted">{data.ha.url || tr('nicht eingerichtet')} · {data.ha.entities} {tr('Entitäten')}</div>
	</a>

	{#if data.admin}
		<a href="/admin/tablets" class="{PANEL} block p-5 hover:bg-white/[.06]">
			<div class="text-sm text-muted">{tr('Tablets & Handys')}</div>
			<div class="mt-1 text-xl font-semibold">{tr('{a} von {b} online', { a: online, b: data.tablets.length })}</div>
			<div class="mt-1 text-sm text-muted">{data.pending ? tr('{pending} warten auf Kopplung', { pending: data.pending }) : tr('keine wartenden')}</div>
		</a>
	{/if}

	<a href="/admin/seiten" class="{PANEL} block p-5 hover:bg-white/[.06]">
		<div class="text-sm text-muted">{tr('Seiten')}</div>
		<div class="mt-1 text-xl font-semibold">{data.pages.count} {data.pages.count === 1 ? tr('Seite') : tr('Seiten')}</div>
		<div class="mt-1 truncate text-sm text-muted">{data.pages.recent[0] ? tr('zuletzt „{title}“ {when}', { title: data.pages.recent[0].title, when: data.pages.recent[0].when }) : tr('noch keine')}</div>
	</a>

	{#if data.admin}
		<a href="/app" class="{PANEL} block p-5 hover:bg-white/[.06]">
			<div class="text-sm text-muted">{tr('Tablet-App')}</div>
			<div class="mt-1 text-xl font-semibold">{data.app ? tr('Version {versionName}', { versionName: data.app.versionName }) : tr('nicht vorhanden')}</div>
			<div class="mt-1 text-sm text-muted">{tr('Download-Seite für neue Tablets')}</div>
		</a>
		<a href="/admin/benutzer" class="{PANEL} block p-5 hover:bg-white/[.06]">
			<div class="text-sm text-muted">{tr('Benutzer')}</div>
			<div class="mt-1 text-xl font-semibold">{data.users} {data.users === 1 ? tr('Konto') : tr('Konten')}</div>
			<div class="mt-1 text-sm text-muted">{tr('Rollen: Admin, Bearbeiter, Bewohner')}</div>
		</a>
		<a href="/admin/system" class="{PANEL} block p-5 hover:bg-white/[.06]">
			<div class="text-sm text-muted">{tr('System')}</div>
			<div class="mt-1 text-xl font-semibold">ViuCore {data.version}</div>
			<div class="mt-1 text-sm text-muted">{tr('läuft seit')} {data.uptime}</div>
		</a>
	{/if}
</div>

{#if data.tablets.length}
	<section class="{PANEL} mt-6 p-5" aria-labelledby="h-tab">
		<h2 id="h-tab" class="mb-3 text-lg font-semibold">{tr('Tablets & Handys')}</h2>
		<ul class="divide-y divide-white/[.07]">
			{#each data.tablets as t (t.id)}
				<li class="flex flex-wrap items-center gap-x-4 gap-y-1 py-3">
					<span class="h-2.5 w-2.5 rounded-full {t.online ? 'bg-mint' : 'bg-white/25'}" aria-hidden="true"></span>
					<span class="min-w-32 flex-1 font-medium">{t.name}</span>
					<span class="text-sm text-muted">{t.online ? (t.mode === 'nacht' ? tr('Nachtmodus') : t.mode === 'schoner' ? tr('Bildschirmschoner') : 'online') : tr('offline · {seen}', { seen: t.seen })}</span>
					{#if t.battery != null}
						<span class="flex items-center gap-2 text-sm" title={tr('Akku')}>
							<span class="relative h-2 w-16 overflow-hidden rounded-full bg-white/10" aria-hidden="true">
								<span class="absolute inset-y-0 left-0 {t.battery < 20 ? 'bg-red-400' : 'bg-mint'}" style="width:{t.battery}%"></span>
							</span>
							{t.battery} %{t.charging ? ' ⚡' : ''}
						</span>
					{/if}
				</li>
			{/each}
		</ul>
	</section>
{/if}

{#if data.pages.recent.length}
	<section class="{PANEL} mt-6 p-5" aria-labelledby="h-pages">
		<h2 id="h-pages" class="mb-3 text-lg font-semibold">{tr('Zuletzt bearbeitet')}</h2>
		<ul class="grid gap-1">
			{#each data.pages.recent as p (p.slug)}
				<li class="flex items-center gap-3 rounded-xl px-2 py-1.5 hover:bg-white/[.05]">
					<a href="/edit/{p.slug}" class="flex min-h-11 flex-1 items-center font-medium">{p.title}</a>
					<span class="text-sm text-muted">{p.when}</span>
					<a href="/p/{p.slug}" class="inline-flex min-h-11 items-center px-2 text-sm text-glow">{tr('Ansehen')}</a>
				</li>
			{/each}
		</ul>
	</section>
{/if}

<div class="mt-6"><Spenden kompakt /></div>
