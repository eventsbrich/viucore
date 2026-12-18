<script lang="ts">
	import { t as tr } from '#lib/i18n.svelte.ts';
	// Fenster & Türen: bis zu 8 Kontakte – großer Status „Alles zu“ oder Liste der offenen mit Dauer
	import { useLive } from '#lib/live.svelte.ts';
	import { nameOf, since, ICONS } from './util';

	let props: Record<string, unknown> & { title?: string; show?: string } = $props();
	const live = useLive();
	let ids = $derived([1, 2, 3, 4, 5, 6, 7, 8].map((i) => String(props[`contact${i}Entity`] ?? '')).filter(Boolean));
	const OPEN = ['on', 'open', 'opened', 'unlocked', 'opening', 'tilted', 'gekippt', 'offen'];
	let rows = $derived(
		ids.map((id) => {
			const st = live.get(id);
			const s = st?.state ?? 'unknown';
			const dc = String(st?.attributes.device_class ?? '');
			const kind = /door|garage|tuer|tür/i.test(dc + id) ? (/garage/i.test(dc + id) ? 'garage' : 'tuer') : 'fenster';
			const tilted = /tilt|kipp/i.test(s);
			return { id, name: nameOf(st, id.split('.')[1]), open: OPEN.includes(s.toLowerCase()), tilted, kind, since: since(st?.last_changed), na: !st || s === 'unavailable' };
		})
	);
	let open = $derived(rows.filter((r) => r.open));
	let title = $derived(props.title || tr('Fenster & Türen'));
	let all = $derived(props.show === 'alle');
</script>

<div class="wd-card flex h-full w-full flex-col gap-3 overflow-hidden p-4" style="--s:{open.length ? '#FFB878' : '#8FF0C4'}">
	<div class="flex items-center gap-3">
		<span class="wd-orb is-on grid h-12 w-12 shrink-0 place-items-center" style="--wd-c:var(--s)">
			<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="rgba(15,12,25,.8)" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
				{#if open.length}<path d={ICONS.fenster} />{:else}<path d="M5 12l5 5L20 7" />{/if}
			</svg>
		</span>
		<div class="min-w-0">
			<div class="wd-sub truncate text-[13px]">{title}</div>
			<div class="wd-ink text-[22px] leading-tight font-semibold" style="color:var(--s)">
				{!ids.length ? tr('Kontakte wählen') : open.length ? tr('{n} offen', { n: open.length }) : tr('Alles zu')}
			</div>
		</div>
	</div>
	<ul class="flex min-h-0 flex-1 flex-col gap-1.5 overflow-hidden">
		{#each all ? rows : open as r (r.id)}
			<li class="wd-well flex items-center gap-3 rounded-xl px-3 py-2" class:hot={r.open}>
				<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" class="shrink-0 {r.open ? 'text-[#FFB878]' : 'opacity-60'}" aria-hidden="true"><path d={ICONS[r.kind]} /></svg>
				<span class="wd-label min-w-0 flex-1 truncate text-[15px]">{r.name}</span>
				<span class="shrink-0 text-[12px] {r.open ? 'wd-ink text-[#FFB878]' : 'wd-sub'}">{r.na ? '–' : r.open ? (r.tilted ? tr('gekippt · ') : '') + r.since.replace('seit ', '') : 'zu'}</span>
			</li>
		{/each}
	</ul>
</div>

<style>
	.hot {
		box-shadow: inset 3px 0 0 #ffb878;
	}
</style>
