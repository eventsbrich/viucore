<script lang="ts">
	import { t as tr } from '#lib/i18n.svelte.ts';
	// Hinweis, der nur erscheint, wenn eine Bedingung zutrifft (z. B. „Garage offen“, „Vorgartenlicht an“)
	import { useLive } from '#lib/live.svelte.ts';
	import Icon from '#lib/Icon.svelte';
	import { num, since, fmtNum, CARD, ACCENTS } from './util';

	let {
		entity = '',
		condition = 'an',
		value = '',
		text = tr('Hinweis'),
		sub = 'seit',
		icon = 'warnung',
		color = 'bernstein',
		blink = 'nein',
		action = 'keine',
		editing = false
	}: {
		entity?: string;
		condition?: string;
		value?: string;
		text?: string;
		sub?: string;
		icon?: string;
		color?: string;
		blink?: string;
		action?: string;
		editing?: boolean;
	} = $props();
	const live = useLive();
	let st = $derived(live.get(entity));
	const ON = ['on', 'open', 'opening', 'home', 'playing', 'unlocked', 'heat', 'cool'];

	let active = $derived.by(() => {
		if (!st) return false;
		const n = num(st), v = Number(value);
		switch (condition) {
			case 'an': return ON.includes(st.state);
			case 'aus': return !ON.includes(st.state) && st.state !== 'unavailable';
			case 'ueber': return n != null && n > v;
			case 'unter': return n != null && n < v;
			case 'gleich': return st.state === value;
			case 'nicht': return st.state !== value && st.state !== 'unavailable';
			default: return false;
		}
	});
	let c = $derived(ACCENTS[color] ?? ACCENTS.bernstein);
	let line2 = $derived(
		sub === 'seit' ? since(st?.last_changed) : sub === 'wert' ? `${fmtNum(num(st)) === '–' ? st?.state ?? '' : fmtNum(num(st))} ${String(st?.attributes.unit_of_measurement ?? '')}` : ''
	);

	// Schnellaktion direkt im Hinweis
	const ACT: Record<string, { label: string; domain: string; service: string }> = {
		ausschalten: { label: tr('Ausschalten'), domain: 'homeassistant', service: 'turn_off' },
		schliessen: { label: tr('Schließen'), domain: 'cover', service: 'close_cover' },
		umschalten: { label: tr('Umschalten'), domain: 'homeassistant', service: 'toggle' }
	};
	let act = $derived(ACT[action]);
	let busy = $state(false);
	async function run() {
		if (!act || busy) return;
		busy = true;
		try {
			await live.call(act.domain, act.service, { entity_id: entity });
		} finally {
			busy = false;
		}
	}
</script>

{#if active || editing}
	<div
		class="flex h-full w-full items-center gap-4 px-4 {CARD} transition-opacity"
		style="background:linear-gradient(100deg, {c}33, {c}12 55%), var(--wd-card-bg);border-color:{c}80;opacity:{active ? 1 : 0.45};--wd-c:{c}"
		title={active ? '' : tr('Vorschau: wird nur angezeigt, wenn die Bedingung zutrifft')}
	>
		<span class="relative grid h-[54px] w-[54px] shrink-0 place-items-center">
			{#if blink === 'ja' && active}<span class="ping absolute inset-0 rounded-full" style="border:2px solid {c}" aria-hidden="true"></span>{/if}
			<span class="wd-orb is-on grid h-full w-full place-items-center">
				<Icon name={icon || 'warnung'} size={26} color="rgba(20,10,10,.85)" class={blink === 'ja' && active ? 'blink' : ''} />
			</span>
		</span>
		<span class="min-w-0 flex-1">
			<span class="wd-label block truncate text-[19px]">{text}</span>
			{#if line2}<span class="wd-sub block truncate text-[15px]">{line2}</span>{/if}
		</span>
		{#if act}
			<button onclick={run} disabled={busy} class="wd-btn is-on h-12 shrink-0 !rounded-full px-5 text-[15px] font-semibold">{act.label}</button>
		{/if}
	</div>
{/if}

<style>
	.ping {
		animation: ping 1.6s ease-out infinite;
	}
	@keyframes ping {
		from {
			transform: scale(1);
			opacity: 0.8;
		}
		to {
			transform: scale(1.6);
			opacity: 0;
		}
	}
	.blink {
		animation: blink 1.1s ease-in-out infinite;
	}
	@keyframes blink {
		50% {
			opacity: 0.2;
		}
	}
</style>
