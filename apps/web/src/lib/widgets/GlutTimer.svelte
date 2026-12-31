<script lang="ts">
	import { t as tr, gebiet } from '#lib/i18n.svelte.ts';
	// Grill-Timer (timer.* aus Home Assistant) für Glutwerk: als Zeile im Einstellfenster oder groß statt des Zeitplans
	import { onMount } from 'svelte';
	import { useLive } from '#lib/live.svelte.ts';

	let { entity, gross = false, schmal = false, editing = false, farbe = '#FF9F43' }: { entity: string; gross?: boolean; schmal?: boolean; editing?: boolean; farbe?: string } = $props();
	const live = useLive();
	let jetzt = $state(Date.now());
	onMount(() => {
		const t = setInterval(() => (jetzt = Date.now()), 1000);
		return () => clearInterval(t);
	});

	let timer = $derived(live.get(entity));
	let da = $derived(!!timer && timer.state !== 'unavailable');
	let minuten = $state(30);
	let laeuft = $derived(timer?.state === 'active' || timer?.state === 'paused');
	const sek = (hms: unknown) => (typeof hms === 'string' ? hms.split(':').reduce((s, x) => s * 60 + (Number(x) || 0), 0) : 0);
	let rest = $derived(timer?.state === 'active' && typeof timer.attributes.finishes_at === 'string' ? Math.max(0, Math.ceil((new Date(timer.attributes.finishes_at).getTime() - jetzt) / 1000)) : timer?.state === 'paused' ? sek(timer.attributes.remaining) : 0);
	let anteil = $derived(laeuft ? Math.min(1, rest / Math.max(1, sek(timer?.attributes.duration))) : 0);
	const zwei = (n: number) => String(n).padStart(2, '0');
	const hms = (s: number) => `${zwei(Math.floor(s / 3600))}:${zwei(Math.floor((s % 3600) / 60))}:${zwei(s % 60)}`;
	const uhr = (s: number) => (s >= 3600 ? `${Math.floor(s / 3600)}:${zwei(Math.floor((s % 3600) / 60))}:${zwei(s % 60)}` : `${Math.floor(s / 60)}:${zwei(s % 60)}`);
	const ruf = (dienst: string, daten: Record<string, unknown> = {}) => !editing && live.call('timer', dienst, { entity_id: entity }, daten);
	const min = (n: number) => Math.max(1, Math.min(1440, Math.round(n)));
	// − und + in groben Schritten, sonst tippt man sich bei langen Zeiten wund
	const schritt = (n: number) => (n < 60 ? 5 : n < 180 ? 15 : 30);
	const mehr = () => (minuten = min(minuten < 5 ? 5 : minuten + schritt(minuten)));
	const weniger = () => (minuten = min(minuten - schritt(minuten - 1)));
	/** Eingabe in Stunden oder Minuten; mehr als 59 Minuten werden zu Stunden */
	function eingabe(el: HTMLInputElement, teil: 'std' | 'min') {
		const z = el.value.replace(/[^\d]/g, '');
		if (z) minuten = min(teil === 'std' ? Number(z) * 60 + (minuten % 60) : Math.floor(minuten / 60) * 60 + Number(z));
		el.value = teil === 'std' ? String(Math.floor(minuten / 60)) : zwei(minuten % 60);
	}
	let ende = $derived(new Date(jetzt + rest * 1000).toLocaleTimeString(gebiet(), { hour: '2-digit', minute: '2-digit' }));
	let status = $derived(!da ? tr('Nicht verfügbar') : timer?.state === 'active' ? tr('klingelt um {zeit}', { zeit: ende }) : timer?.state === 'paused' ? tr('Pause') : tr('Stunden und Minuten'));
	const RUND = 'wd-btn grid h-12 w-12 shrink-0 place-items-center text-[24px] leading-none';
	const KNOPF = 'wd-btn h-12 px-3 whitespace-nowrap text-[15px] font-semibold disabled:opacity-40';
	const UMFANG = 2 * Math.PI * 88;
</script>

{#snippet bedienung()}
	{#if laeuft}
		<div class="flex max-w-full shrink-0 items-center gap-2 {gross ? 'flex-wrap justify-center' : ''}">
			{#if !gross && !schmal}<span class="px-1 font-mono text-[26px] font-medium tabular-nums" style="color:var(--wd-fg)">{uhr(rest)}</span>{/if}
			{#if timer?.state === 'active'}<button class={KNOPF} aria-label={tr('5 Minuten verlängern')} onclick={() => ruf('start', { duration: hms(Math.min(86400, rest + 300)) })}>+5</button>
				<button class={KNOPF} aria-label={tr('1 Stunde verlängern')} onclick={() => ruf('start', { duration: hms(Math.min(86400, rest + 3600)) })}>+1 {tr('Std')}</button>{/if}
			<button class={KNOPF} onclick={() => ruf(timer?.state === 'active' ? 'pause' : 'start')}>{timer?.state === 'active' ? tr('Pause') : tr('Weiter')}</button>
			<button class={KNOPF} onclick={() => ruf('cancel')}>{tr('Stopp')}</button>
		</div>
	{:else}
		<div class="flex max-w-full shrink-0 items-center {gross ? 'flex-wrap justify-center gap-1.5' : 'gap-2'}" role="group" aria-label={tr('Timer')}>
			<button class={RUND} aria-label={tr('Weniger Zeit')} onclick={weniger}>−</button>
			<div class="wd-well flex h-12 w-[104px] shrink-0 items-stretch rounded-xl px-1" style="color:var(--wd-fg)">
				{#each [['std', tr('Std'), tr('Stunden')], ['min', tr('Min'), tr('Minuten')]] as const as [teil, kurz, lang] (teil)}
					<label class="flex min-w-0 flex-1 flex-col items-center justify-center rounded-lg focus-within:ring-2 focus-within:ring-current">
						<input class="w-full border-0 bg-transparent p-0 text-center font-mono text-[21px] leading-6 font-medium tabular-nums outline-none focus:ring-0" inputmode="numeric" enterkeyhint="done" maxlength={teil === 'std' ? 2 : 4} value={teil === 'std' ? Math.floor(minuten / 60) : zwei(minuten % 60)} aria-label={lang} onfocus={(e) => e.currentTarget.select()} onkeydown={(e) => e.key === 'Enter' && e.currentTarget.blur()} onchange={(e) => eingabe(e.currentTarget, teil)} />
						<span class="wd-sub text-[11px] leading-3">{kurz}</span>
					</label>
				{/each}
			</div>
			<button class={RUND} aria-label={tr('Mehr Zeit')} onclick={mehr}>+</button>
			<button class="{KNOPF} is-on" disabled={!da} onclick={() => ruf('start', { duration: hms(minuten * 60) })}>{tr('Start')}</button>
		</div>
	{/if}
{/snippet}

{#if gross}
	<div class="flex min-h-0 w-full flex-1 flex-col items-center justify-between gap-3">
		<svg role="img" aria-label="{tr('Timer')}: {laeuft ? uhr(rest) : tr('bereit')}" viewBox="0 0 200 200" class="min-h-0 w-full flex-1">
			<circle cx="100" cy="100" r="88" fill="none" stroke="rgba(var(--wd-rgb), .12)" stroke-width="12" />
			<circle cx="100" cy="100" r="88" fill="none" stroke={farbe} stroke-width="12" stroke-linecap="round" stroke-dasharray={UMFANG} stroke-dashoffset={UMFANG * (1 - anteil)} opacity={anteil ? 1 : 0} transform="rotate(-90 100 100)" style="transition:stroke-dashoffset 1s linear" />
			<text x="100" y="108" text-anchor="middle" fill="var(--wd-fg)" font-size={(laeuft ? rest : minuten * 60) >= 3600 ? 33 : 46} font-weight="500" style="font-family:var(--font-mono)">{laeuft ? uhr(rest) : uhr(minuten * 60)}</text>
			<text x="100" y="134" text-anchor="middle" fill="rgba(var(--wd-rgb), .7)" font-size="14">{laeuft || !da ? status : tr('bereit')}</text>
		</svg>
		{@render bedienung()}
	</div>
{:else}
	<div class="flex shrink-0 items-center justify-between gap-x-3 gap-y-2 {schmal ? 'flex-wrap' : ''}">
		<div class="relative min-w-0 flex-1 {schmal ? 'basis-full' : ''}">
			<span class="block text-[16px] font-semibold" style="color:var(--wd-fg)">{tr('Timer')}</span>
			<span class="wd-sub block text-[14px]">{status}</span>
			{#if schmal && laeuft}<span class="absolute top-0 right-0 font-mono text-[28px] font-medium tabular-nums" style="color:var(--wd-fg)">{uhr(rest)}</span>{/if}
		</div>
		{@render bedienung()}
	</div>
{/if}
