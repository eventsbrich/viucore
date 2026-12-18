<script lang="ts">
	import { t as tr } from '#lib/i18n.svelte.ts';
	// Saugroboter (vacuum) oder Mähroboter (lawn_mower): Status, Akku, Start/Pause/Station
	import { useLive } from '#lib/live.svelte.ts';
	import { num, nameOf, CARD, photoBgStyle, freeBtnStyle } from './util';

	let { entity = '', batteryEntity = '', chargingEntity = '', roomNames = '', roomChips = 'ja', name = '', photo = '', photoMode = '', photoSize = '', photoX = '', photoY = '', photoOpacity = '', btnFree = 'nein', btnCol = 'nein', btnX = '', btnY = '', btnW = '', h = 170 }: Record<string, string> & { h?: number } = $props();
	let behind = $derived(!!photo && photoMode === 'hinter');
	let ph = $derived(Math.round(Math.max(62, Math.min(150, h - 90)) * ((Number(photoSize) || 100) / 100)));
	const live = useLive();
	let st = $derived(live.get(entity));
	let mower = $derived(entity.startsWith('lawn_mower.'));
	let label = $derived(name || nameOf(st, mower ? tr('Mähroboter') : tr('Saugroboter')));
	// Lädt gerade? (eigener Sensor, Akku-Attribut battery_charging oder Zustand)
	let charging = $derived.by(() => {
		const c = chargingEntity ? live.get(chargingEntity) : undefined;
		if (c) return ['on', 'charging', 'true', 'laden', 'lädt'].includes(String(c.state).toLowerCase());
		const b = batteryEntity ? live.get(batteryEntity) : undefined;
		return b?.attributes.battery_charging === true || st?.attributes.battery_charging === true || st?.state === 'charging';
	});
	// Räume (Ecovacs: Attribut rooms = { kitchen: 0, living_room: 1, default: 2 } oder Listen)
	const ROOM_DE: Record<string, string> = { kitchen: tr('Küche'), living_room: tr('Wohnzimmer'), bedroom: tr('Schlafzimmer'), bathroom: tr('Bad'), corridor: tr('Flur'), study: tr('Arbeitszimmer'), dining_room: tr('Esszimmer'), balcony: tr('Balkon'), laundry: tr('Waschküche'), sunroom: tr('Wintergarten'), lounge: tr('Lounge'), storeroom: tr('Abstellraum'), kids_room: tr('Kinderzimmer'), default: tr('Raum') };
	let rooms = $derived.by(() => {
		if (mower || roomChips === 'nein') return [] as { id: string; name: string }[];
		const raw = st?.attributes.rooms as Record<string, number | number[]> | undefined;
		if (!raw || typeof raw !== 'object') return [];
		const own = new Map(
			roomNames
				.split(/[,;\n]/)
				.map((p) => p.split('=').map((x) => x.trim()))
				.filter((p) => p.length === 2 && p[0] && p[1]) as [string, string][]
		);
		const out: { id: string; name: string }[] = [];
		for (const [key, v] of Object.entries(raw)) {
			const ids = Array.isArray(v) ? v : [v];
			ids.forEach((id, i) => {
				const base = own.get(`${key}${ids.length > 1 ? i + 1 : ''}`) ?? own.get(String(id)) ?? own.get(key) ?? ROOM_DE[key] ?? key.replace(/_/g, ' ');
				out.push({ id: String(id), name: ids.length > 1 && !own.has(`${key}${i + 1}`) ? `${base} ${i + 1}` : base });
			});
		}
		return out;
	});
	let picked = $state<string[]>([]);
	const togglePick = (id: string) => (picked = picked.includes(id) ? picked.filter((x) => x !== id) : [...picked, id]);
	let battery = $derived(num(live.get(batteryEntity)) ?? (st?.attributes.battery_level as number | undefined) ?? null);
	const TEXT: Record<string, string> = {
		cleaning: tr('Saugt'),
		mowing: tr('Mäht'),
		docked: tr('In der Station'),
		returning: tr('Fährt zur Station'),
		paused: tr('Pausiert'),
		idle: tr('Bereit'),
		error: tr('Fehler'),
		unavailable: tr('Nicht erreichbar')
	};
	let s = $derived(st?.state ?? 'unavailable');
	let working = $derived(s === 'cleaning' || s === 'mowing');
	let color = $derived(mower ? '#8FE07A' : '#7EE8F0');

	// Rückmeldung nach dem Tippen: gesendet oder Fehler (z. B. HA nicht verbunden)
	let sending = $state('');
	let note = $state<{ ok: boolean; t: string } | null>(null);
	let noteT: ReturnType<typeof setTimeout> | undefined;
	async function run(what: 'start' | 'pause' | 'stop' | 'home') {
		const domain = mower ? 'lawn_mower' : 'vacuum';
		const service = what === 'start' ? (mower ? 'start_mowing' : 'start') : what === 'pause' ? 'pause' : what === 'stop' ? 'stop' : mower ? 'dock' : 'return_to_base';
		if (!entity) {
			note = { ok: false, t: tr('Kein Gerät gewählt') };
			return;
		}
		sending = what;
		try {
			if (what === 'start' && !mower && picked.length) {
				// nur die gewählten Räume (Ecovacs: spot_area)
				await live.call('vacuum', 'send_command', { entity_id: entity }, { command: 'spot_area', params: { rooms: picked.join(','), cleanings: 1 } });
				note = { ok: true, t: tr('{p0} – gesendet ✓', { p0: rooms.filter((r) => picked.includes(r.id)).map((r) => r.name).join(', ') }) };
				picked = [];
				roomPanel = false;
			} else {
				await live.call(domain, service, { entity_id: entity });
				note = { ok: true, t: tr('Gesendet ✓') };
			}
		} catch (e) {
			let m = (e as Error).message;
			try {
				m = JSON.parse(m).message ?? m;
			} catch {}
			note = { ok: false, t: m || tr('Fehler beim Senden') };
		} finally {
			sending = '';
			clearTimeout(noteT);
			noteT = setTimeout(() => (note = null), note?.ok ? 2500 : 7000);
		}
	}
	const BTN = 'h-11 flex-1 rounded-xl text-[14px] font-semibold disabled:opacity-40';

	// Raumauswahl: langes Drücken auf „Saugen“ öffnet sie; kurzer Tipp saugt alles
	let roomPanel = $state(false);
	let canRooms = $derived(!mower && rooms.length > 0);
	function hold(node: HTMLElement) {
		let t: ReturnType<typeof setTimeout> | undefined;
		let fired = false;
		let x = 0;
		let y = 0;
		const cancel = () => clearTimeout(t);
		const down = (e: PointerEvent) => {
			if (!canRooms) return;
			fired = false;
			x = e.clientX;
			y = e.clientY;
			cancel();
			t = setTimeout(() => {
				fired = true;
				picked = [];
				roomPanel = true;
				navigator.vibrate?.(15);
			}, 450);
		};
		const move = (e: PointerEvent) => {
			if (Math.abs(e.clientX - x) + Math.abs(e.clientY - y) > 12) cancel();
		};
		const click = (e: MouseEvent) => {
			if (fired) {
				fired = false;
				e.preventDefault();
				e.stopImmediatePropagation();
			}
		};
		const menu = (e: Event) => canRooms && e.preventDefault();
		node.addEventListener('pointerdown', down);
		node.addEventListener('pointermove', move);
		node.addEventListener('pointerup', cancel);
		node.addEventListener('pointercancel', cancel);
		node.addEventListener('pointerleave', cancel);
		node.addEventListener('click', click, true);
		node.addEventListener('contextmenu', menu);
		return {
			destroy() {
				cancel();
				node.removeEventListener('pointerdown', down);
				node.removeEventListener('pointermove', move);
				node.removeEventListener('pointerup', cancel);
				node.removeEventListener('pointercancel', cancel);
				node.removeEventListener('pointerleave', cancel);
				node.removeEventListener('click', click, true);
				node.removeEventListener('contextmenu', menu);
			}
		};
	}
	// Tipp außerhalb der Raumauswahl schließt sie
	let panelEl = $state<HTMLElement>();
	$effect(() => {
		if (!roomPanel) return;
		const away = (e: PointerEvent) => {
			if (panelEl && !panelEl.contains(e.target as Node)) roomPanel = false;
		};
		const t = setTimeout(() => document.addEventListener('pointerdown', away, true), 50);
		return () => {
			clearTimeout(t);
			document.removeEventListener('pointerdown', away, true);
		};
	});
</script>

<div class="relative flex h-full w-full {btnCol === 'ja' && btnFree !== 'ja' ? 'flex-row items-center' : 'flex-col justify-center'} gap-3 overflow-hidden px-4 py-3 {CARD}" style="--wd-c:{color}">
	{#if behind}
		<span class="pointer-events-none absolute" style={photoBgStyle(h, photoSize, photoX, photoY, photoOpacity)} aria-hidden="true">
			<span class="glow absolute inset-x-[6%] bottom-[2%] h-[20%] rounded-[50%]" class:lit={working}></span>
			<img src={photo} alt="" class="relative h-full w-auto max-w-none object-contain {working ? 'roam' : ''}" style="filter:drop-shadow(0 6px 10px rgba(0,0,0,.45))" />
		</span>
	{/if}
	{#if roomPanel}
		<div bind:this={panelEl} class="roompop absolute inset-0 z-[5] flex flex-col justify-center gap-2.5 px-4 py-3" role="dialog" tabindex="-1" aria-label={tr('Räume saugen')}>
			<div class="flex items-center justify-between">
				<span class="wd-label text-[15px]">{tr('Welche Räume?')}</span>
				<button type="button" class="wd-sub px-1 text-[13px]" onclick={() => (roomPanel = false)} aria-label={tr('Schließen')}>✕</button>
			</div>
			<div class="flex flex-wrap gap-1.5" role="group" aria-label={tr('Räume')}>
				{#each rooms as rm (rm.id)}
					<button type="button" class="room rounded-full px-3 py-1 text-[14px] font-semibold" class:on={picked.includes(rm.id)} aria-pressed={picked.includes(rm.id)} onclick={() => togglePick(rm.id)}>{rm.name}</button>
				{/each}
			</div>
			<button type="button" class="wd-btn h-10 text-[14px] font-semibold" class:is-on={picked.length > 0} disabled={!picked.length || !!sending} onclick={() => run('start')}>{picked.length ? picked.length === rooms.length ? tr('Alle Räume saugen') : picked.length === 1 ? tr('1 Raum saugen') : tr('{n} Räume saugen', { n: picked.length }) : tr('Räume antippen')}</button>
		</div>
	{/if}
	{#if note}
		<span class="note absolute top-2 right-2 z-[3] max-w-[80%] truncate rounded-full px-2.5 py-0.5 text-[12px] font-semibold" class:bad={!note.ok} role="status">{note.t}</span>
	{/if}
	<div class="relative flex min-w-0 flex-1 items-center gap-4" style={btnCol === 'ja' && btnFree !== 'ja' ? '' : 'flex:none'}>
		{#if behind}
			<!-- Foto liegt hinter dem Inhalt -->
		{:else if photo}
		<span class="relative grid shrink-0 place-items-center" style="height:{ph}px;width:{Math.round(ph * 1.25)}px">
			<span class="glow absolute inset-x-[8%] bottom-[2%] h-[22%] rounded-[50%]" class:lit={working} aria-hidden="true"></span>
			<img src={photo} alt="" class="relative max-h-full max-w-full object-contain {working ? 'roam' : ''}" style="filter:drop-shadow(0 6px 10px rgba(0,0,0,.45))" />
		</span>
		{:else}
		<span class="wd-orb relative grid h-[62px] w-[62px] shrink-0 place-items-center" class:is-on={working}>
			{#if working}<span class="orbit absolute inset-[-5px] rounded-full" aria-hidden="true"></span>{/if}
			<svg aria-hidden="true" width="30" height="30" viewBox="0 0 24 24" fill="none" stroke={working ? 'rgba(10,14,20,.85)' : 'var(--wd-icon)'} stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" class={working ? 'roam' : ''}>
				{#if mower}
					<path d="M3 15h14l3-4h1M5 19a2 2 0 1 0 0-4a2 2 0 1 0 0 4M17 19a2 2 0 1 0 0-4a2 2 0 1 0 0 4M7 15V9h6l2 6" />
				{:else}
					<path d="M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18M12 7a5 5 0 0 0-5 5M9 12h.01M15 12h.01" />
				{/if}
			</svg>
		</span>
		{/if}
		<div class="min-w-0 flex-1">
			<div class="wd-label truncate text-[17px]">{label}</div>
			<div class="wd-ink text-[15px] {working ? 'font-medium' : 'wd-sub'}" style={working ? 'color:var(--wd-c)' : ''}>{TEXT[s] ?? s}{#if charging && !working}<span class="ml-1.5 font-medium" style="color:#8FF0C4">{tr('· lädt')}</span>{/if}</div>
			{#if battery != null}
				{@const bc = battery < 20 ? '#FF8A8A' : battery < 40 ? '#FFD08A' : '#8FF0C4'}
				<div class="mt-1.5 flex items-center gap-1.5" aria-label={tr('Akku {p0} Prozent', { p0: Math.round(battery) })}>
					<span class="wd-well relative h-[12px] w-[24px] rounded-[4px] p-[1.5px]" aria-hidden="true">
						<span class="block h-full rounded-[2px] transition-[width] duration-700" style="width:{battery}%;background:{bc};box-shadow:0 0 6px {bc}"></span>
						<span class="absolute top-1/2 -right-[3px] h-1.5 w-[2px] -translate-y-1/2 rounded-r-sm bg-current opacity-40"></span>
					</span>
					<span class="wd-ink font-mono text-[13px] tabular-nums" style="color:{bc}">{Math.round(battery)}%</span>
				</div>
			{/if}
		</div>
	</div>
	<div class="relative grid gap-2 {btnCol === 'ja' ? 'grid-cols-1' : 'grid-cols-3'}" style={btnFree === 'ja' ? freeBtnStyle(btnX, btnY, btnW) : btnCol === 'ja' ? 'width:7.5rem;flex:none' : ''}>
		<div class="flex min-w-0">
			<button use:hold onclick={() => run('start')} disabled={s === 'unavailable' || working || !!sending} aria-busy={sending === 'start'} title={canRooms ? tr('Tippen: alles saugen · lange drücken: Räume wählen') : ''} class="wd-btn relative min-w-0 flex-1 {canRooms ? 'split-l' : ''} {btnCol === 'ja' ? 'h-10' : 'h-11'} text-[14px] font-semibold" class:is-on={!working && s !== 'unavailable'} class:select-none={canRooms} style={canRooms ? '-webkit-touch-callout:none' : ''}>
				{mower ? tr('Mähen') : tr('Saugen')}
			</button>
			{#if canRooms}
				<button type="button" class="wd-btn split-r grid w-10 shrink-0 place-items-center {btnCol === 'ja' ? 'h-10' : 'h-11'}" class:is-on={!working && s !== 'unavailable'} disabled={s === 'unavailable' || working || !!sending} title={tr('Räume wählen')} aria-label={tr('Räume wählen')} onclick={() => ((picked = []), (roomPanel = true))}>
					<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 4h16v16H4zM4 12h8M12 4v16M12 15h8" /></svg>
				</button>
			{/if}
		</div>
		{#if mower}
			<button onclick={() => run('pause')} disabled={!working} class="wd-btn {btnCol === 'ja' ? 'h-10' : 'h-11'} text-[14px] font-semibold">{tr('Pause')}</button>
		{:else}
			<button onclick={() => run('stop')} disabled={!(working || s === 'paused' || s === 'returning')} class="wd-btn {btnCol === 'ja' ? 'h-10' : 'h-11'} text-[14px] font-semibold">{tr('Stopp')}</button>
		{/if}
		<button onclick={() => run('home')} disabled={s === 'unavailable' || s === 'docked' || charging} class="wd-btn {btnCol === 'ja' ? 'h-10' : 'h-11'} text-[14px] font-semibold">{tr('Nach Hause')}</button>
	</div>
</div>

<style>
	.glow {
		background: radial-gradient(closest-side, rgba(0, 0, 0, 0.45), transparent);
	}
	.glow.lit {
		background: radial-gradient(closest-side, color-mix(in srgb, var(--wd-c) 70%, transparent), transparent);
		animation: breathe 2.4s ease-in-out infinite;
	}
	@keyframes breathe {
		50% {
			opacity: 0.45;
		}
	}
	.roompop {
		background: linear-gradient(var(--wd-card-bg), var(--wd-card-bg)), #10122a;
		border-radius: inherit;
		animation: pop 0.2s ease-out;
	}
	:global(.wd-hell) .roompop {
		background: #fbfbfe;
	}
	.split-l {
		border-top-right-radius: 4px !important;
		border-bottom-right-radius: 4px !important;
	}
	.split-r {
		margin-left: 2px;
		border-top-left-radius: 4px !important;
		border-bottom-left-radius: 4px !important;
	}
	.room {
		background: rgba(var(--wd-rgb, 255, 255, 255), 0.08);
		border: 1px solid rgba(var(--wd-rgb, 255, 255, 255), 0.14);
		transition: background 0.15s;
	}
	.room.on {
		background: color-mix(in srgb, var(--wd-c) 85%, transparent);
		border-color: transparent;
		color: #0b1a14;
	}
	.room:disabled {
		opacity: 0.4;
	}
	.note {
		background: color-mix(in srgb, #8ff0c4 85%, transparent);
		color: #0b1a14;
		animation: pop 0.2s ease-out;
	}
	.note.bad {
		background: #ff8a8a;
		color: #2a0b0b;
	}
	@keyframes pop {
		from {
			opacity: 0;
			transform: translateY(-4px);
		}
	}
	.roam {
		animation: roam 2.6s ease-in-out infinite;
	}
	@keyframes roam {
		0%,
		100% {
			transform: translateX(-3px) rotate(-6deg);
		}
		50% {
			transform: translateX(3px) rotate(6deg);
		}
	}
	.orbit {
		border: 2px solid transparent;
		border-top-color: var(--wd-c);
		border-right-color: color-mix(in srgb, var(--wd-c) 40%, transparent);
		animation: orbit 1.6s linear infinite;
	}
	@keyframes orbit {
		to {
			transform: rotate(360deg);
		}
	}
</style>
