<script lang="ts">
	import { t as tr } from '#lib/i18n.svelte.ts';
	// Alarmanlage (alarm_control_panel): Schild in Zustandsfarbe, Modus-Knöpfe, Ziffernblock bei Code
	import { useLive } from '#lib/live.svelte.ts';
	import { nameOf, since } from './util';

	let { entity = '', name = '' }: { entity?: string; name?: string } = $props();
	const live = useLive();
	let st = $derived(live.get(entity));
	let label = $derived(name || nameOf(st, tr('Alarmanlage')));
	let s = $derived(st?.state ?? '');
	let feat = $derived(Number(st?.attributes.supported_features ?? 0));
	let codeFormat = $derived(st?.attributes.code_format as string | null | undefined);
	let codeArm = $derived(st?.attributes.code_arm_required !== false);

	const INFO: Record<string, [string, string]> = {
		disarmed: [tr('Unscharf'), '#8FF0C4'],
		armed_home: [tr('Scharf · Zuhause'), '#FFB878'],
		armed_away: [tr('Scharf · Abwesend'), '#FF8A8A'],
		armed_night: [tr('Scharf · Nacht'), '#C9A7FF'],
		armed_vacation: [tr('Scharf · Urlaub'), '#FF8A8A'],
		armed_custom_bypass: [tr('Scharf · Eigene'), '#FFB878'],
		arming: [tr('Wird scharf …'), '#FFB878'],
		disarming: [tr('Wird unscharf …'), '#9DB8FF'],
		pending: [tr('Verzögerung …'), '#FFB878'],
		triggered: [tr('ALARM!'), '#FF5A5A']
	};
	let info = $derived(INFO[s] ?? [st ? tr('Unbekannt') : tr('Alarmanlage wählen'), '#9DB8FF']);
	let alarm = $derived(s === 'triggered');
	let armed = $derived(s.startsWith('armed'));

	// verfügbare Modi laut supported_features
	let modes = $derived(
		[
			{ svc: 'alarm_arm_home', st: 'armed_home', bit: 1, label: tr('Zuhause'), icon: 'M3 11l9-8 9 8M5 10v10h14V10' },
			{ svc: 'alarm_arm_away', st: 'armed_away', bit: 2, label: tr('Abwesend'), icon: 'M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9' },
			{ svc: 'alarm_arm_night', st: 'armed_night', bit: 4, label: tr('Nacht'), icon: 'M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z' },
			{ svc: 'alarm_arm_vacation', st: 'armed_vacation', bit: 32, label: tr('Urlaub'), icon: 'M2 22h20M6.36 17.4 4 17l-2-4 1.1-.55a2 2 0 0 1 1.8 0l.17.1a2 2 0 0 0 1.8 0L8 12 5 6l.9-.45a2 2 0 0 1 2.09.2l4.02 3a2 2 0 0 0 2.1.2l4.19-2.06a2.41 2.41 0 0 1 1.73-.17L21 7a1.4 1.4 0 0 1 .87 1.99l-.38.76c-.23.46-.6.84-1.07 1.08L7.58 17.2a2 2 0 0 1-1.22.18Z' }
		].filter((m) => !st || feat & m.bit)
	);

	// Code-Eingabe: nur im Speicher, nach Gebrauch gelöscht
	let pending = $state<{ svc: string; label: string } | null>(null);
	let code = $state('');
	let busy = $state(false);
	let error = $state('');
	function ask(svc: string, label: string) {
		error = '';
		const needs = codeFormat && (svc === 'alarm_disarm' || codeArm);
		if (needs) {
			pending = { svc, label };
			code = '';
		} else send(svc);
	}
	async function send(svc: string, c?: string) {
		busy = true;
		try {
			await live.call('alarm_control_panel', svc, { entity_id: entity }, c ? { code: c } : {});
			pending = null;
		} catch {
			error = tr('Falscher Code oder nicht möglich');
		} finally {
			busy = false;
			code = '';
		}
	}
	const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '⌫', '0', '✓'];
	function key(k: string) {
		if (k === '⌫') code = code.slice(0, -1);
		else if (k === '✓') pending && code && send(pending.svc, code);
		else if (code.length < 12) code += k;
	}
</script>

<div class="wd-card relative flex h-full w-full flex-col gap-3 overflow-hidden p-4" class:alarm style="--s:{info[1]}">
	<div class="flex items-center gap-4">
		<span class="shield relative grid h-[76px] w-[68px] shrink-0 place-items-center" class:on={armed || alarm}>
			<svg viewBox="0 0 24 24" class="absolute inset-0 h-full w-full" aria-hidden="true"><path d="M12 2 4 5v6c0 5 3.4 9.3 8 11 4.6-1.7 8-6 8-11V5l-8-3Z" fill="var(--s)" /><path d="M12 2 4 5v6c0 5 3.4 9.3 8 11V2Z" fill="#fff" opacity=".22" /></svg>
			<svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="rgba(15,12,25,.8)" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" class="relative" aria-hidden="true">
				{#if armed || alarm}<rect x="7" y="11" width="10" height="8" rx="2" /><path d="M9 11V8a3 3 0 0 1 6 0v3" />{:else}<path d="M7 12l3.5 3.5L17 9" />{/if}
			</svg>
		</span>
		<div class="min-w-0">
			<div class="wd-sub truncate text-[14px]">{label}</div>
			<div class="wd-ink truncate text-[24px] leading-tight font-semibold" style="color:var(--s)">{info[0]}</div>
			<div class="wd-sub truncate text-[12px]">{st ? since(st.last_changed) : ''}</div>
		</div>
	</div>

	{#if pending}
		<div class="flex min-h-0 flex-1 flex-col gap-2">
			<div class="flex items-center justify-between">
				<span class="wd-sub text-[13px]">{tr('Code für „')}{pending.label}“</span>
				<button class="wd-sub text-[13px] underline" onclick={() => ((pending = null), (code = ''))}>{tr('Abbrechen')}</button>
			</div>
			{#if codeFormat === 'number'}
				<div class="wd-well flex h-9 items-center justify-center gap-2 rounded-xl" aria-live="polite">
					{#each code.split('') as _, i (i)}<i class="h-3 w-3 rounded-full bg-current"></i>{:else}<span class="wd-sub text-[13px]">{error || tr('Code eingeben')}</span>{/each}
				</div>
				<div class="grid min-h-0 flex-1 grid-cols-3 gap-1.5">
					{#each KEYS as k (k)}
						<button class="wd-btn rounded-xl text-[20px] font-medium {k === '✓' ? 'is-on' : ''}" style="--wd-c:var(--s)" disabled={busy || (k === '✓' && !code)} onclick={() => key(k)} aria-label={k === '⌫' ? tr('Löschen') : k === '✓' ? tr('Bestätigen') : k}>{k}</button>
					{/each}
				</div>
			{:else}
				<form class="flex gap-2" onsubmit={(e) => (e.preventDefault(), pending && code && send(pending.svc, code))}>
					<input type="password" bind:value={code} autocomplete="off" aria-label={tr('Code')} class="wd-well min-w-0 flex-1 rounded-xl border-0 px-3 py-2" />
					<button class="wd-btn is-on rounded-xl px-4" style="--wd-c:var(--s)" disabled={busy || !code}>OK</button>
				</form>
				{#if error}<p class="text-[13px] text-red-300">{error}</p>{/if}
			{/if}
		</div>
	{:else}
		<div class="mt-auto grid gap-2" style="grid-template-columns:repeat({Math.min(4, modes.length + 1)},minmax(0,1fr))">
			<button class="wd-btn flex flex-col items-center gap-1 rounded-xl py-2.5 text-[13px] {s === 'disarmed' ? 'is-on' : ''}" style="--wd-c:#8FF0C4" disabled={!st || busy || s === 'disarmed'} onclick={() => ask('alarm_disarm', tr('Unscharf'))}>
				<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 7.5-2" /></svg>
				{tr('Aus')}
			</button>
			{#each modes.slice(0, 3) as m (m.svc)}
				<button class="wd-btn flex flex-col items-center gap-1 rounded-xl py-2.5 text-[13px] {s === m.st ? 'is-on' : ''}" style="--wd-c:{INFO[m.st][1]}" disabled={!st || busy || s === m.st} onclick={() => ask(m.svc, m.label)}>
					<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d={m.icon} /></svg>
					{m.label}
				</button>
			{/each}
		</div>
	{/if}
</div>

<style>
	.shield {
		filter: drop-shadow(0 calc(8px * var(--wd-d)) calc(10px * var(--wd-d)) rgba(0, 0, 0, 0.35));
	}
	.shield.on {
		filter: drop-shadow(0 0 14px color-mix(in srgb, var(--s) 70%, transparent));
	}
	.alarm {
		animation: alarm 1s ease-in-out infinite;
	}
	@keyframes alarm {
		50% {
			box-shadow:
				inset 0 0 0 3px #ff5a5a,
				0 0 40px rgba(255, 90, 90, 0.5);
		}
	}
</style>
