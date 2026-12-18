<script lang="ts">
	import { t as tr } from '#lib/i18n.svelte.ts';
	// Menü als Widget auf einer Seite, z. B. Kacheln auf der Startseite
	import MenuView from '#lib/MenuView.svelte';
	import { useNav, type MenuDir, type MenuLook } from '#lib/menu.ts';

	let { menu = '', dir = 'zeile', look = '' }: { menu?: string; dir?: MenuDir; look?: MenuLook | ''; w?: number; h?: number } = $props();
	const nav = useNav();
	let m = $derived(nav?.menus[menu]);
</script>

{#if m}
	<MenuView menu={m} {dir} look={look || undefined} current={nav?.current} pages={nav?.pages} go={(s) => nav?.go(s)} />
{:else}
	<div class="grid h-full place-items-center rounded-2xl border border-dashed border-white/25 p-4 text-center text-sm text-white/60">
		{menu ? tr('Dieses Menü gibt es nicht mehr.') : tr('Menü wählen (rechts) – Menüs entstehen unter Verwaltung → Menüs.')}
	</div>
{/if}
