<script lang="ts">
	import { t as tr } from '#lib/i18n.svelte.ts';
	// Amazon Echo über „Alexa Devices“ (Core) oder „Alexa Media Player“ (HACS): Durchsagen, Musik, nächster Wecker und Timer.
	// Durchsage geht über /api/alexa (notify.*_durchsagen bzw. notify.alexa_media).
	import { onMount } from 'svelte';
	import { useLive } from '#lib/live.svelte.ts';
	import { nameOf, CARD } from './util';

	let {
		entity = '',
		name = '',
		alarmEntity = '',
		timerEntity = '',
		phrases = tr('Essen ist fertig, Bitte runterkommen, Gute Nacht'),
		w = 480
	}: { entity?: string; name?: string; alarmEntity?: string; timerEntity?: string; phrases?: string; w?: number; h?: number } = $props();

	const live = useLive();
	let st = $derived(live.get(entity));
	let a = $derived(st?.attributes ?? {});
	let label = $derived(name || nameOf(st, 'Echo'));
	let playing = $derived(st?.state === 'playing');
	let offline = $derived(!st || st.state === 'unavailable');
	let title = $derived(String(a.media_title ?? ''));
	let artist = $derived(String(a.media_artist ?? ''));
	let volDrag = $state<number | null>(null);
	let vol = $derived(volDrag ?? Math.round(((a.volume_level as number | undefined) ?? 0) * 100));
	// Alexa legt sensor.<echo>_next_alarm / _next_timer an (deutsch: _nachster_wecker / _nachster_timer) – wenn nicht gewählt, so ableiten
	let base = $derived(entity.split('.')[1] ?? '');
	let alarm = $derived(live.get(alarmEntity || `sensor.${base}_next_alarm`) ?? (alarmEntity ? undefined : live.get(`sensor.${base}_nachster_wecker`)));
	let timer = $derived(live.get(timerEntity || `sensor.${base}_next_timer`) ?? (timerEntity ? undefined : live.get(`sensor.${base}_nachster_timer`)));
	let feat = $derived(Number(a.supported_features ?? 0));
	let kannSpringen = $derived((feat & 48) === 48);
	let kannPause = $derived((feat & 1) === 1 || (feat & 16384) === 16384);
	let list = $derived(
		phrases
			.split(',')
			.map((p) => p.trim())
			.filter(Boolean)
			.slice(0, 4)
	);

	let now = $state(Date.now());
	onMount(() => {
		const t = setInterval(() => (now = Date.now()), 1000);
		return () => clearInterval(t);
	});
	const when = (s: string | undefined) => {
		if (!s || ['unknown', 'unavailable', 'None', ''].includes(s)) return null;
		const t = Date.parse(s);
		return Number.isNaN(t) ? null : t;
	};
	let alarmAt = $derived(when(alarm?.state));
	let timerAt = $derived(when(timer?.state));
	let alarmTxt = $derived.by(() => {
		if (!alarmAt) return '';
		const d = new Date(alarmAt);
		const hm = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
		const days = Math.round((new Date(d).setHours(0, 0, 0, 0) - new Date(now).setHours(0, 0, 0, 0)) / 864e5);
		return days === 0 ? tr('heute {hm}', { hm }) : days === 1 ? tr('morgen {hm}', { hm }) : `${[tr('So'), tr('Mo'), tr('Di'), tr('Mi'), tr('Do'), tr('Fr'), tr('Sa')][d.getDay()]} ${hm}`;
	});
	let timerTxt = $derived.by(() => {
		if (!timerAt) return '';
		const r = Math.max(0, Math.round((timerAt - now) / 1000));
		const m = Math.floor(r / 60);
		return m >= 60 ? `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}:${String(r % 60).padStart(2, '0')}` : `${m}:${String(r % 60).padStart(2, '0')}`;
	});

	const call = (service: string, data: Record<string, unknown> = {}) => live.call('media_player', service, { entity_id: entity }, data);
	async function setVol(v: number) {
		await call('volume_set', { volume_level: v / 100 });
		setTimeout(() => (volDrag = null), 1500);
	}

	// Durchsage
	let text = $state('');
	let typing = $state(false);
	let sent = $state('');
	let speaking = $state(false);
	let err = $state('');
	async function announce(msg: string) {
		msg = msg.trim();
		if (!msg || !entity) return;
		err = '';
		speaking = true;
		try {
			const r = await fetch('/api/alexa', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ entity, message: msg }) });
			if (!r.ok) throw new Error(await r.text());
			sent = msg;
			text = '';
			typing = false;
			setTimeout(() => (sent = ''), 4000);
		} catch (e) {
			err = (e as Error).message || tr('Durchsage fehlgeschlagen');
			setTimeout(() => (err = ''), 5000);
		} finally {
			setTimeout(() => (speaking = false), 2500);
		}
	}
	let wide = $derived(w >= 440);
</script>

<div class="flex h-full w-full flex-col gap-3 p-4 {CARD}">
	<div class="flex items-center gap-4">
		<!-- Echo in 3D -->
		<div class="echo relative shrink-0" aria-hidden="true">
			<span class="ring absolute inset-x-[6px] top-[6px] h-[10px] rounded-full" class:lit={playing || speaking} class:talk={speaking}></span>
			<span class="dots absolute inset-x-[16px] bottom-[10px] h-[18px]"></span>
		</div>
		<div class="min-w-0 flex-1">
			<div class="wd-eyebrow flex items-center gap-1.5">{label}{#if offline}<span class="text-amber-300 normal-case">{tr('· offline')}</span>{/if}</div>
			{#if sent}
				<div class="wd-label truncate text-[17px]">„{sent}“</div>
				<div class="wd-sub text-[13px]">{tr('wird durchgesagt')}</div>
			{:else if title}
				<div class="wd-label truncate text-[17px]">{title}</div>
				{#if artist}<div class="wd-sub truncate text-[14px]">{artist}</div>{/if}
			{:else}
				<div class="wd-label text-[17px]">{offline ? tr('Nicht erreichbar') : tr('Bereit')}</div>
				<div class="wd-sub text-[13px]">{tr('Nichts läuft')}</div>
			{/if}
		</div>
		<div class="flex shrink-0 items-center gap-1.5">
			{#if kannSpringen}<button class="wd-btn h-10 w-10 !rounded-full" aria-label={tr('Zurück')} disabled={offline} onclick={() => call('media_previous_track')}><svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M6 6h2v12H6zM9.5 12 18 6v12z" /></svg></button>{/if}
			{#if kannPause}<button class="wd-btn is-on h-11 w-11 !rounded-full" style="--wd-c:#7ec8ff" aria-label={playing ? tr('Pause') : tr('Abspielen')} disabled={offline} onclick={() => call('media_play_pause')}>
				{#if playing}<svg width="17" height="17" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M6 5h4v14H6zM14 5h4v14h-4z" /></svg>{:else}<svg width="17" height="17" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 5v14l12-7z" /></svg>{/if}
			</button>{:else if playing}<button class="wd-btn is-on h-11 w-11 !rounded-full" style="--wd-c:#7ec8ff" aria-label={tr('Stopp')} onclick={() => call('media_stop')}><svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M6 6h12v12H6z" /></svg></button>{/if}
			{#if kannSpringen}<button class="wd-btn h-10 w-10 !rounded-full" aria-label={tr('Weiter')} disabled={offline} onclick={() => call('media_next_track')}><svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M16 6h2v12h-2zM6 18l8.5-6L6 6z" /></svg></button>{/if}
		</div>
	</div>

	<div class="flex items-center gap-3">
		<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="wd-sub shrink-0" aria-hidden="true"><path d="M11 5 6 9H2v6h4l5 4zM15.5 8.5a5 5 0 0 1 0 7" /></svg>
		<input type="range" min="0" max="100" value={vol} disabled={offline} aria-label={tr('Lautstärke {label}', { label: label })} oninput={(e) => (volDrag = Number(e.currentTarget.value))} onchange={(e) => setVol(Number(e.currentTarget.value))} class="wd-range min-w-0 flex-1" style="--fill:{vol}%;--wd-c:#7ec8ff;height:22px" />
		{#if alarmTxt}<span class="chip" title={tr('Nächster Wecker')}><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 21a8 8 0 1 0 0-16a8 8 0 0 0 0 16zM12 9v4l2 2M5 3 2 6M22 6l-3-3" /></svg>{alarmTxt}</span>{/if}
		{#if timerTxt}<span class="chip hot" title={tr('Laufender Timer')}><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 2h4M12 14l3-3M12 22a8 8 0 1 0 0-16a8 8 0 0 0 0 16z" /></svg><span class="font-mono tabular-nums">{timerTxt}</span></span>{/if}
	</div>

	<!-- Durchsagen -->
	<div class="flex flex-1 flex-col justify-end gap-2">
		{#if typing}
			<form class="flex gap-2" onsubmit={(e) => (e.preventDefault(), announce(text))}>
				<!-- svelte-ignore a11y_autofocus -->
				<input bind:value={text} autofocus maxlength="200" placeholder={tr('Was soll Alexa sagen?')} aria-label={tr('Text für die Durchsage')} class="wd-well min-w-0 flex-1 rounded-xl border-0 px-3 text-[15px] text-[color:var(--wd-fg)] placeholder:opacity-50" />
				<button type="submit" class="wd-btn is-on h-11 px-4 text-[14px] font-semibold" style="--wd-c:#7ec8ff" disabled={!text.trim() || speaking}>{tr('Sagen')}</button>
				<button type="button" class="wd-btn h-11 w-11" aria-label={tr('Abbrechen')} onclick={() => (typing = false)}>✕</button>
			</form>
		{:else}
			<div class="flex flex-wrap gap-2">
				{#each list.slice(0, wide ? 4 : 2) as p (p)}
					<button class="wd-btn h-10 gap-1.5 px-3 text-[13px] font-semibold" style="display:flex" disabled={offline || speaking} onclick={() => announce(p)}>
						<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 11v2a1 1 0 0 0 1 1h2l5 4V6L6 10H4a1 1 0 0 0-1 1zM16 9a3 3 0 0 1 0 6" /></svg>{p}
					</button>
				{/each}
				<button class="wd-btn h-10 px-3 text-[13px] font-semibold" disabled={offline} onclick={() => (typing = true)}>{tr('+ Eigener Text')}</button>
			</div>
		{/if}
		{#if err}<div class="text-[12px] text-amber-300" role="alert">{err}</div>{/if}
	</div>
</div>

<style>
	.echo {
		width: 64px;
		height: 72px;
		border-radius: 14px 14px 18px 18px / 10px 10px 16px 16px;
		background:
			linear-gradient(90deg, rgba(0, 0, 0, 0.35), rgba(255, 255, 255, 0.08) 35%, rgba(255, 255, 255, 0.02) 60%, rgba(0, 0, 0, 0.4)),
			#2b2e3a;
		box-shadow:
			inset 0 2px 0 rgba(255, 255, 255, 0.15),
			0 calc(12px * var(--wd-d)) calc(18px * var(--wd-d)) calc(-6px * var(--wd-d)) var(--wd-drop);
	}
	:global(.wd-hell) .echo {
		background:
			linear-gradient(90deg, rgba(0, 0, 0, 0.12), rgba(255, 255, 255, 0.6) 35%, rgba(255, 255, 255, 0.2) 60%, rgba(0, 0, 0, 0.15)),
			#dfe2ea;
	}
	.ring {
		background: #1b1d26;
		box-shadow: inset 0 1px 2px rgba(0, 0, 0, 0.6);
		transition:
			background 0.4s,
			box-shadow 0.4s;
	}
	.ring.lit {
		background: linear-gradient(90deg, #2aa3ff, #7ee8f0, #2aa3ff);
		box-shadow:
			0 0 14px #2aa3ff,
			0 0 4px #7ee8f0;
	}
	.ring.talk {
		animation: talk 0.7s ease-in-out infinite;
	}
	@keyframes talk {
		50% {
			filter: brightness(1.5);
			box-shadow: 0 0 22px #2aa3ff;
		}
	}
	.dots {
		background: radial-gradient(circle, rgba(0, 0, 0, 0.45) 1.2px, transparent 1.6px) 0 0 / 6px 6px;
		opacity: 0.8;
	}
	.chip {
		display: inline-flex;
		align-items: center;
		gap: 5px;
		height: 32px;
		padding: 0 10px;
		border-radius: 10px;
		font-size: 12px;
		font-weight: 600;
		white-space: nowrap;
		color: rgba(var(--wd-rgb), 0.8);
		background: var(--wd-well);
	}
	.chip.hot {
		color: #0b1a2a;
		background: linear-gradient(180deg, #a8dcff, #6ab8ff);
	}
</style>
