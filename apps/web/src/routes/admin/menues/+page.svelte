<script lang="ts">
	import { t as tr } from '#lib/i18n.svelte.ts';
	import { untrack } from 'svelte';
	import { enhance } from '$app/forms';
	import type { PageProps } from './$types';
	import Head from '#lib/admin/Head.svelte';
	import MenuView from '#lib/MenuView.svelte';
	import Scaled from '#lib/admin/Scaled.svelte';
	import { PANEL, FIELD, SELECT, BTN, BTN_PRIMARY, BTN_DANGER, LABEL, LABEL_TEXT, HINT } from '#lib/admin/ui.ts';
	import Icon from '#lib/Icon.svelte';
	import { istGalerieSymbol } from '#lib/icons/galerie.ts';
	import GalerieFenster from '#lib/editor/GalerieFenster.svelte';
	import { LOOKS, ALWAYS_LABELS, MENU_ICONS, type Menu, type MenuItem, type MenuDir } from '#lib/menu.ts';
	import { ACCENTS, ACCENT_OPTIONS, ICONS } from '#lib/widgets/util.ts';

	let { data, form }: PageProps = $props();
	let menus = $state<Menu[]>(structuredClone(untrack(() => data.menus)));
	let savedJson = $state(JSON.stringify(untrack(() => data.menus)));
	let dirty = $derived(JSON.stringify(menus) !== savedJson);
	let selId = $state(untrack(() => data.menus[0]?.id ?? ''));
	let sel = $derived(menus.find((m) => m.id === selId) ?? null);
	let busy = $state(false);

	// Vorschau
	let previewPage = $state('');
	let previewDir = $state<MenuDir>('raster');
	let titles = $derived(Object.fromEntries(data.pages.map((p) => [p.slug, p.title])));

	const uid = () => Math.random().toString(36).slice(2, 10);
	let symbolFuer = $state<MenuItem | null>(null);
	const guessIcon = (slug: string, title: string) => {
		const t = (slug + ' ' + title).toLowerCase();
		const map: [RegExp, string][] = [
			[/home|start|haus|wohn/, 'haus'],
			[/energ|strom|pv|solar/, 'blitz'],
			[/grill|bbq|küche|kueche/, 'flamme'],
			[/betty|camper|wohnwagen|womo/, 'wohnwagen'],
			[/garten|rasen/, 'blatt'],
			[/licht/, 'licht'],
			[/kamera|camera/, 'kamera'],
			[/klima|heiz|temp/, 'thermo'],
			[/auto|garage/, 'auto'],
			[/musik|medien|tv/, 'musik'],
			[/wetter/, 'wetter']
		];
		return map.find(([re]) => re.test(t))?.[1] ?? 'raster';
	};
	const itemFor = (slug: string): MenuItem => ({ id: uid(), page: slug, label: titles[slug] ?? slug, icon: guessIcon(slug, titles[slug] ?? '') });

	function addMenu(fromAll = false) {
		const m: Menu = {
			id: uid(),
			name: fromAll ? tr('Hauptmenü') : tr('Menü {p0}', { p0: menus.length + 1 }),
			items: fromAll ? data.pages.slice(0, 8).map((p) => itemFor(p.slug)) : [],
			look: 'symbole',
			color: 'bernstein',
			labels: true
		};
		menus.push(m);
		selId = m.id;
	}
	function removeMenu() {
		if (!sel || !confirm(tr('Menü „{name}“ löschen? Tablets mit dieser Leiste zeigen danach wieder die automatische.', { name: sel.name }))) return;
		menus = menus.filter((m) => m.id !== selId);
		selId = menus[0]?.id ?? '';
	}
	function addItem() {
		if (!sel) return;
		const used = new Set(sel.items.map((i) => i.page));
		const next = data.pages.find((p) => !used.has(p.slug)) ?? data.pages[0];
		if (next) sel.items.push(itemFor(next.slug));
	}
	function move(i: number, d: -1 | 1) {
		if (!sel) return;
		const j = i + d;
		if (j < 0 || j >= sel.items.length) return;
		[sel.items[i], sel.items[j]] = [sel.items[j], sel.items[i]];
	}
	function setPage(item: MenuItem, slug: string) {
		// Beschriftung mitziehen, solange sie dem alten Seitentitel entsprach
		if (!item.label || item.label === titles[item.page]) item.label = titles[slug] ?? slug;
		if (!item.icon || item.icon === guessIcon(item.page, titles[item.page] ?? '')) item.icon = guessIcon(slug, titles[slug] ?? '');
		item.page = slug;
	}
</script>

<Head title={tr('Menüs')} desc="Eigene Navigation gestalten: als Leiste am Tablet oder als Menü-Widget direkt auf einer Seite, z. B. Kacheln auf der Startseite." />

{#if form?.error}<p role="alert" class="mb-5 rounded-2xl bg-red-400/10 px-4 py-3 text-red-100">{tr(form.error ?? '')}</p>{/if}
{#if form && 'ok' in form && form.ok && !dirty}<p role="status" class="mb-5 rounded-2xl bg-mint/10 px-4 py-3 text-mint">{tr(String(form.ok))}</p>{/if}

<form
	method="POST"
	action="?/save"
	use:enhance={() => {
		busy = true;
		return async ({ result, update }) => {
			if (result.type === 'success') savedJson = JSON.stringify(menus);
			await update({ reset: false, invalidateAll: false });
			busy = false;
		};
	}}
	class="grid gap-6 lg:grid-cols-[240px_1fr]"
>
	<input type="hidden" name="menus" value={JSON.stringify(menus)} />

	<!-- Liste der Menüs -->
	<aside class="{PANEL} flex h-fit flex-col gap-2 p-3" aria-label={tr('Menüs')}>
		{#each menus as m (m.id)}
			<button
				type="button"
				onclick={() => (selId = m.id)}
				aria-current={m.id === selId ? 'true' : undefined}
				class="rounded-xl px-3 py-2.5 text-left {m.id === selId ? 'bg-glow/15 text-glow' : 'hover:bg-white/5'}"
			>
				<div class="font-medium">{m.name || tr('Ohne Namen')}</div>
				<div class="text-xs text-muted">
					{m.items.length} {tr('Einträge')}{data.usedBy[m.id]?.length ? tr(' · Leiste auf {p0}', { p0: data.usedBy[m.id].join(', ') }) : ''}
				</div>
			</button>
		{:else}
			<p class="px-2 py-3 text-sm text-muted">{tr('Noch keine Menüs.')}</p>
		{/each}
		<button type="button" class={BTN} onclick={() => addMenu()}>{tr('+ Neues Menü')}</button>
		{#if !menus.length && data.pages.length}
			<button type="button" class={BTN} onclick={() => addMenu(true)}>{tr('Aus allen Seiten erstellen')}</button>
		{/if}
	</aside>

	{#if sel}
		<div class="grid min-w-0 gap-6">
			<!-- Vorschau -->
			<section class="{PANEL} grid gap-4 p-5 sm:p-6" aria-labelledby="h-prev">
				<div class="flex flex-wrap items-center justify-between gap-3">
					<h2 id="h-prev" class="text-lg font-semibold">{tr('Vorschau')}</h2>
					<p class={HINT}>{tr('Antippen wechselt die Seite in der Vorschau')}</p>
				</div>
				<div class="grid gap-5 xl:grid-cols-2">
					<figure class="flex flex-col gap-2">
						<Scaled w={1280} h={800} class="rounded-2xl border-[6px] border-[#0b0a18]">
							<div class="relative h-full w-full bg-[radial-gradient(120%_90%_at_30%_0%,#2b2466,#100f24_70%)]">
								<div class="absolute top-10 left-12 text-6xl font-semibold text-white/85">{titles[previewPage] ?? titles[sel.items[0]?.page] ?? tr('Seite')}</div>
								<div class="absolute bottom-3 left-1/2 -translate-x-1/2">
									<MenuView menu={sel} bar current={previewPage || sel.items[0]?.page} pages={titles} go={(s) => (previewPage = s)} />
								</div>
							</div>
						</Scaled>
						<figcaption class={HINT}>{tr('Als Leiste am Tablet (unten)')}</figcaption>
					</figure>
					<figure class="flex flex-col gap-2">
						<Scaled w={1280} h={800} class="rounded-2xl border-[6px] border-[#0b0a18]">
							<div class="h-full w-full bg-[var(--vc-surface)] p-6">
								<div class="text-5xl font-semibold text-white/85">{titles[previewPage] ?? titles[sel.items[0]?.page] ?? tr('Seite')}</div>
								<div class="mt-6 {previewDir === 'zeile' ? 'h-[160px]' : 'h-[560px]'} {previewDir === 'spalte' ? 'w-[360px]' : 'w-full'}">
									<MenuView menu={sel} dir={previewDir} current={previewPage || sel.items[0]?.page} pages={titles} go={(s) => (previewPage = s)} />
								</div>
							</div>
						</Scaled>
						<figcaption class="flex items-center gap-2 {HINT}">
							{tr('Als Widget auf einer Seite:')}
							<select bind:value={previewDir} class="{SELECT} py-1 text-xs" aria-label={tr('Anordnung in der Vorschau')}>
								<option value="raster">{tr('Raster')}</option><option value="zeile">{tr('Nebeneinander')}</option><option value="spalte">{tr('Untereinander')}</option>
							</select>
						</figcaption>
					</figure>
				</div>
			</section>

			<!-- Aussehen -->
			<section class="{PANEL} grid gap-5 p-5 sm:p-6" aria-labelledby="h-look">
				<div class="flex flex-wrap items-end gap-4">
					<label class="{LABEL} min-w-56 flex-1">
						<span class={LABEL_TEXT}>{tr('Name')}</span>
						<input bind:value={sel.name} maxlength="40" required class={FIELD} />
					</label>
					<button type="button" class={BTN_DANGER} onclick={removeMenu}>{tr('Menü löschen')}</button>
				</div>
				<h2 id="h-look" class="sr-only">{tr('Aussehen')}</h2>
				<fieldset>
					<legend class="mb-2 {LABEL_TEXT}">{tr('Darstellung')}</legend>
					<div class="grid grid-cols-3 gap-3">
						{#each LOOKS as l (l.value)}
							<label class="flex cursor-pointer flex-col items-center gap-2 rounded-2xl border p-3 text-sm {sel.look === l.value ? 'border-glow bg-glow/10' : 'border-white/10 hover:bg-white/5'}">
								<input type="radio" class="sr-only" value={l.value} bind:group={sel.look} />
								<span class="pointer-events-none w-full" aria-hidden="true">
									<Scaled w={520} h={140}>
										<MenuView menu={{ ...sel, items: sel.items.slice(0, 3) }} look={l.value} current={sel.items[0]?.page} pages={titles} />
									</Scaled>
								</span>
								{tr(l.label ?? '')}
							</label>
						{/each}
					</div>
				</fieldset>
				<div class="flex flex-wrap items-center gap-6">
					<fieldset class="flex items-center gap-2">
						<legend class="mb-2 {LABEL_TEXT}">{tr('Farbe')}</legend>
						{#each ACCENT_OPTIONS as c (c.value)}
							<label class="cursor-pointer" title={tr(c.label ?? '')}>
								<input type="radio" class="peer sr-only" value={c.value} bind:group={sel.color} />
								<span class="block h-8 w-8 rounded-full ring-offset-2 ring-offset-[#14132b] peer-checked:ring-2 peer-checked:ring-white peer-focus-visible:ring-2" style="background:{ACCENTS[c.value]}"></span>
								<span class="sr-only">{tr(c.label ?? '')}</span>
							</label>
						{/each}
					</fieldset>
					{#if !ALWAYS_LABELS.includes(sel.look)}
						<label class="mt-6 flex items-center gap-2 text-sm"><input type="checkbox" bind:checked={sel.labels} class="rounded border-white/30 bg-white/5 text-glow" />{tr('Beschriftung zeigen')}</label>
					{/if}
				</div>
			</section>

			<!-- Einträge -->
			<section class="{PANEL} p-5 sm:p-6" aria-labelledby="h-items">
				<div class="flex items-center justify-between">
					<h2 id="h-items" class="text-lg font-semibold">{tr('Einträge')}</h2>
					<button type="button" class={BTN} onclick={addItem} disabled={sel.items.length >= 12 || !data.pages.length}>{tr('+ Eintrag')}</button>
				</div>
				<ol class="mt-4 grid gap-3">
					{#each sel.items as item, i (item.id)}
						<li class="flex flex-wrap items-center gap-3 rounded-2xl border border-white/10 bg-white/[.03] p-3">
							<span class="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-white/5" style="color:{ACCENTS[sel.color]}" aria-hidden="true">
								{#if item.icon}<Icon name={item.icon} size={24} />{/if}
							</span>
							<select bind:value={item.icon} class="{SELECT} w-36" aria-label={tr('Symbol für Eintrag {p0}', { p0: i + 1 })}>
								<option value="">{tr('ohne Symbol')}</option>
								{#each MENU_ICONS as ic (ic)}<option value={ic}>{ic}</option>{/each}
								{#if istGalerieSymbol(item.icon)}<option value={item.icon}>{tr('Aus der Galerie')}</option>{/if}
							</select>
							<button type="button" class={BTN} onclick={() => (symbolFuer = item)}>{tr('Mehr Symbole …')}</button>
							<input bind:value={item.label} maxlength="30" placeholder={titles[item.page]} class="{FIELD} min-w-36 flex-1" aria-label={tr('Beschriftung für Eintrag {p0}', { p0: i + 1 })} />
							<select value={item.page} onchange={(e) => setPage(item, e.currentTarget.value)} class="{SELECT} min-w-40" aria-label={tr('Seite für Eintrag {p0}', { p0: i + 1 })}>
								{#each data.pages as p (p.slug)}<option value={p.slug}>{p.title}</option>{/each}
							</select>
							<div class="flex gap-1">
								<button type="button" class="rounded-lg px-2.5 py-2 hover:bg-white/10 disabled:opacity-30" disabled={i === 0} onclick={() => move(i, -1)} aria-label={tr('Eintrag {p0} nach oben', { p0: i + 1 })}>↑</button>
								<button type="button" class="rounded-lg px-2.5 py-2 hover:bg-white/10 disabled:opacity-30" disabled={i === sel.items.length - 1} onclick={() => move(i, 1)} aria-label={tr('Eintrag {p0} nach unten', { p0: i + 1 })}>↓</button>
								<button type="button" class="rounded-lg px-2.5 py-2 text-red-200 hover:bg-red-400/10" onclick={() => sel.items.splice(i, 1)} aria-label={tr('Eintrag {p0} entfernen', { p0: i + 1 })}>✕</button>
							</div>
						</li>
					{:else}
						<li class="text-sm text-muted">{tr('Noch keine Einträge – mit „+ Eintrag“ Seiten hinzufügen.')}</li>
					{/each}
				</ol>
				<p class="mt-4 {HINT}">
					{tr('Verwenden: am Tablet unter')} <a href="/admin/tablets" class="text-glow underline">{tr('Tablets & Handys → Menüleiste')}</a>{tr(', oder im Seiten-Editor das Widget „Menü“ (Gruppe Navigation) auf eine Seite ziehen.')}
				</p>
			</section>
		</div>
	{:else}
		<section class="{PANEL} grid place-items-center p-10 text-center">
			<div class="max-w-md">
				<h2 class="text-lg font-semibold">{tr('Noch kein Menü')}</h2>
				<p class="mt-2 text-sm text-muted">{tr('Ein Menü ist eine Reihe von Knöpfen zu deinen Seiten. Es erscheint als Leiste am Tablet oder als Widget direkt auf einer Seite.')}</p>
				<div class="mt-5 flex justify-center gap-3">
					<button type="button" class={BTN_PRIMARY} onclick={() => addMenu(true)} disabled={!data.pages.length}>{tr('Aus allen Seiten erstellen')}</button>
					<button type="button" class={BTN} onclick={() => addMenu()}>{tr('Leeres Menü')}</button>
				</div>
			</div>
		</section>
	{/if}

	{#if dirty || menus.length}
		<div class="sticky bottom-4 z-10 flex items-center justify-end gap-3 lg:col-span-2">
			{#if dirty}<span class="rounded-full bg-black/60 px-3 py-1.5 text-sm text-amber-100">{tr('Ungespeicherte Änderungen')}</span>{/if}
			<button class="{BTN_PRIMARY} shadow-lg" disabled={busy || !dirty}>{tr('Speichern')}</button>
		</div>
	{/if}
</form>

{#if symbolFuer}<GalerieFenster art="symbol" value={symbolFuer.icon} onwahl={(v) => symbolFuer && (symbolFuer.icon = v)} onschliessen={() => (symbolFuer = null)} />{/if}
