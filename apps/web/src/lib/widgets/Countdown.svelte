<script lang="ts">
	import { t as tr, gebiet } from '#lib/i18n.svelte.ts';
	// Countdown bis zu einem Datum (Urlaub, Geburtstag, Weihnachten) – optional jährlich wiederkehrend
	import { onMount } from 'svelte';
	import Icon from '#lib/Icon.svelte';
	import { ACCENTS } from './util';

	let { title = tr('Urlaub'), date = '', yearly = 'nein', icon = 'stern', color = 'lila', h = 200 }: { title?: string; date?: string; yearly?: string; icon?: string; color?: string; h?: number } = $props();
	let c = $derived(ACCENTS[color] ?? ACCENTS.lila);
	let now = $state(Date.now());
	onMount(() => {
		const t = setInterval(() => (now = Date.now()), 1000);
		return () => clearInterval(t);
	});

	// akzeptiert 2026-12-24, 24.12.2026, 24.12. und optional Uhrzeit „… 18:00“
	let target = $derived.by(() => {
		const m = date.trim().match(/^(?:(\d{4})-(\d{1,2})-(\d{1,2})|(\d{1,2})\.(\d{1,2})\.(\d{4})?)(?:[ T](\d{1,2}):(\d{2}))?$/);
		if (!m) return null;
		const [y, mo, d] = m[1] ? [+m[1], +m[2], +m[3]] : [m[6] ? +m[6] : new Date(now).getFullYear(), +m[5], +m[4]];
		const hh = m[7] ? +m[7] : 0;
		const mm = m[8] ? +m[8] : 0;
		const at = (yr: number) => new Date(yr, mo - 1, d, hh, mm).getTime();
		// vorbei = Zeitpunkt (mit Uhrzeit) bzw. ganzer Tag (ohne) ist um
		const over = (t: number) => (m[7] ? t : t + 864e5) <= now;
		let t = at(y);
		if ((yearly === 'ja' || (!m[1] && !m[6])) && over(t)) t = at(new Date(now).getFullYear() + (over(at(new Date(now).getFullYear())) ? 1 : 0));
		return { t, timed: !!m[7] };
	});
	let diff = $derived(target ? target.t - now : 0);
	let today = $derived(target ? new Date(target.t).toDateString() === new Date(now).toDateString() : false);
	let days = $derived(target ? Math.ceil((new Date(target.t).setHours(0, 0, 0, 0) - new Date(now).setHours(0, 0, 0, 0)) / 864e5) : 0);
	let parts = $derived.by(() => {
		const s = Math.max(0, Math.floor(diff / 1000));
		return { d: Math.floor(s / 86400), h: Math.floor((s % 86400) / 3600), m: Math.floor((s % 3600) / 60), s: s % 60 };
	});
	let big = $derived(h >= 170);
	let when = $derived(target ? new Date(target.t).toLocaleDateString(gebiet(), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) : '');
</script>

<div class="wd-card relative flex h-full w-full items-center gap-4 overflow-hidden px-5 py-4" style="--c:{c}">
	<span class="glow pointer-events-none absolute -top-10 -right-10 h-40 w-40 rounded-full"></span>
	<span class="wd-orb is-on grid h-14 w-14 shrink-0 place-items-center" style="--wd-c:var(--c)"><Icon name={icon || 'stern'} size={28} color="rgba(20,14,30,.85)" /></span>
	<div class="relative min-w-0 flex-1">
		<div class="wd-label truncate text-[17px]">{title}</div>
		{#if !target}
			<div class="wd-sub text-[14px]">{tr('Datum eintragen, z. B. 24.12. oder 2027-07-01')}</div>
		{:else if today && (!target.timed || diff <= 0)}
			<div class="wd-ink text-[34px] leading-tight font-semibold" style="color:var(--c)">{tr('Heute! 🎉')}</div>
		{:else if diff <= 0}
			<div class="wd-sub text-[15px]">{tr('vorbei')}</div>
		{:else if days > 1 || !target.timed}
			<div class="flex items-baseline gap-2">
				<span class="wd-ink font-mono font-semibold tabular-nums {big ? 'text-[54px]' : 'text-[38px]'} leading-none" style="color:var(--c)">{days}</span>
				<span class="wd-label text-[18px]">{days === 1 ? tr('Tag') : tr('Tage')}</span>
			</div>
			{#if big}<div class="wd-sub mt-1 truncate text-[13px]">{when}</div>{/if}
		{:else}
			<div class="flex gap-2 font-mono tabular-nums">
				{#each [[parts.d * 24 + parts.h, tr('Std')], [parts.m, tr('Min')], [parts.s, tr('Sek')]] as [v, l] (l)}
					<span class="wd-well flex flex-col items-center rounded-xl px-2.5 py-1.5"><b class="text-[28px] leading-none font-semibold" style="color:var(--c)">{String(v).padStart(2, '0')}</b><span class="wd-sub text-[10px]">{l}</span></span>
				{/each}
			</div>
		{/if}
	</div>
</div>

<style>
	.glow {
		background: radial-gradient(circle, color-mix(in srgb, var(--c) 30%, transparent), transparent 70%);
	}
</style>
