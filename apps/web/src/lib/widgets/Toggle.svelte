<script lang="ts">
	import { t as tr } from '#lib/i18n.svelte.ts';
	// Licht/Schalter – Stil wählbar: Leuchtkugel, flacher Kreis, Kachel oder Schalter (Standard aus Verwaltung → Design)
	// Lichter leuchten in ihrer echten Farbe, dimmbare zeigen die Helligkeit.
	import { useLive } from '#lib/live.svelte.ts';
	import DynIcon from '#lib/DynIcon.svelte';
	import { ui } from '#lib/ui-current.ts';
	import type { ToggleLook } from '#lib/ui.ts';
	import { ACCENTS, akzent } from './util';
	import DimSlider from './DimSlider.svelte';

	let { entity, name = '', icon = '', look = '', color = '', dimmer = 'auto', statusEntity: status = '', textOn = '', textOff = '', iconOn = '', iconOff = '', colorOn = '', confirm = 'nein', orb = 0, progress = 'auto', travel = 15, zielEntity = '', zielZustand = '', w = 200, h = 170 }: { entity: string; name?: string; icon?: string; look?: ToggleLook | ''; color?: string; dimmer?: string; statusEntity?: string; textOn?: string; textOff?: string; iconOn?: string; iconOff?: string; colorOn?: string; confirm?: string; orb?: number; progress?: string; travel?: number; zielEntity?: string; zielZustand?: string; w?: number; h?: number } = $props();
	const live = useLive();
	// Sicherheitsabfrage (optional): erster Tipp scharf schalten, zweiter innerhalb von 3 s löst aus
	let armed = $state(false);
	let armT: ReturnType<typeof setTimeout> | undefined;
	let st = $derived(live.get(entity));
	let on = $derived(st?.state === 'on' || (st?.attributes.viucore_rollo === true && ['open', 'opening'].includes(st.state)));
	let off = $derived(!st || st.state === 'unavailable');
	// Optional: Anzeige (Text, Symbol, Hervorhebung, Schalterstellung) folgt einer zweiten Entität, z. B. dem Garagentor-Kontakt.
	// Ein Tipp schaltet weiterhin die eigentliche Entität.
	let sst = $derived(status ? live.get(status) : undefined);
	let sUnknown = $derived(!!status && (!sst || sst.state === 'unavailable' || sst.state === 'unknown'));
	let active = $derived(!!status && ['on', 'open', 'opening'].includes(sst?.state ?? ''));
	/** sichtbarer Zustand: mit Status-Entität deren Zustand, sonst die geschaltete Entität */
	let lit = $derived(status ? active : on);
	// ---------- Fortschritt beim Fahren (Garagentor, Rollo) ----------
	// Modus „auto“: cover.* zeigt die echte Stellung, ein Kontakt-Sensor ohne Stellung schätzt über die Fahrzeit.
	// Modi „schleife“ / „puls“: Ring bzw. Balken läuft in Schleife oder pulsiert, bis Entität X (Standard: Status-Entität)
	// den Zustand Y erreicht (mehrere mit Komma; leer = der Status wechselt in die Zielrichtung).
	let coverSt = $derived(status.startsWith('cover.'));
	let dynOn = $derived(!!status && progress !== 'nein');
	let indet = $derived(progress === 'schleife' || progress === 'puls');
	let run = $state<{ dir: 'up' | 'down'; t0: number } | null>(null);
	let now = $state(Date.now());
	let zst = $derived(zielEntity ? live.get(zielEntity) : sst);
	let zielListe = $derived(
		String(zielZustand ?? '')
			.split(',')
			.map((x) => x.trim().toLowerCase())
			.filter(Boolean)
	);
	let travelMs = $derived(Math.max(3, Number(travel) || 15) * 1000);
	let runFrac = $derived(run ? Math.max(0, Math.min(1, (now - run.t0) / travelMs)) : 0);
	/** Ziel erreicht? Nur Zustandswechsel nach dem Start zählen (sonst wäre „schon zu“ sofort fertig). */
	let zielErreicht = $derived.by(() => {
		if (!run) return false;
		// Schließen endet immer auch, wenn die Status-Entität nach dem Start „zu“ meldet
		if (run.dir === 'down' && sst && !active && (Date.parse(String(sst.last_changed ?? '')) || 0) >= run.t0 - 500) return true;
		if (!zst) return false;
		const seit = Date.parse(String(zst.last_changed ?? '')) || 0;
		if (seit < run.t0 - 500) return false;
		const s = String(zst.state ?? '').toLowerCase();
		if (zielListe.length) return zielListe.includes(s);
		const aktiv = ['on', 'open', 'opening'].includes(s);
		// ohne Ziel-Zustand: auf → aktiv und nicht mehr „opening“, zu → inaktiv
		return run.dir === 'up' ? aktiv && s !== 'opening' : !aktiv && s !== 'closing';
	});
	// Takt nur während einer Fahrt (oder während ein cover.* fährt)
	let coverFaehrt = $derived(coverSt && (sst?.state === 'opening' || sst?.state === 'closing'));
	$effect(() => {
		if (!run && !(indet && coverFaehrt)) return;
		const id = setInterval(() => (now = Date.now()), indet ? 100 : 250);
		return () => clearInterval(id);
	});
	$effect(() => {
		if (!run) return;
		if (indet ? zielErreicht || now - run.t0 > 180_000 : runFrac >= 1) run = null;
	});
	// Sensor zu → offen ohne eigenen Tipp (z. B. Handsender) = Öffnen läuft; im Schätz-Modus beendet offen → zu eine Schließfahrt
	let prevActive: boolean | undefined;
	$effect(() => {
		const a = active;
		if (!dynOn || (coverSt && !indet) || sUnknown) {
			prevActive = a;
			return;
		}
		if (prevActive === false && a && !run) {
			now = Date.now();
			run = { dir: 'up', t0: now };
		}
		if (!indet && prevActive === true && !a && run?.dir === 'down') run = null;
		prevActive = a;
	});
	let movingDir = $derived<'up' | 'down' | ''>(
		!dynOn ? '' : run ? run.dir : coverSt ? (sst?.state === 'opening' ? 'up' : sst?.state === 'closing' ? 'down' : '') : ''
	);
	/** Schleife: 0…1 im 1,8-s-Takt */
	let loop = $derived(movingDir && indet ? ((now - (run?.t0 ?? 0)) % 1800) / 1800 : 0);
	/** Stellung 0 = zu … 100 = offen (Symbol) */
	let dynPos = $derived.by(() => {
		if (!dynOn || sUnknown) return null;
		if (indet && movingDir) {
			if (progress === 'puls') return movingDir === 'up' ? 0 : 100;
			return Math.round(movingDir === 'up' ? loop * 100 : 100 - loop * 100);
		}
		if (coverSt) {
			const p = sst?.attributes.current_position;
			return typeof p === 'number' ? p : active ? 100 : 0;
		}
		if (run) return Math.round(run.dir === 'up' ? runFrac * 100 : 100 - runFrac * 100);
		return active ? 100 : 0;
	});
	/** Füllung von Balken/Ring während der Fahrt (0…100) */
	let fill = $derived(!movingDir || dynPos == null ? 0 : progress === 'puls' ? 100 : progress === 'schleife' ? Math.round(loop * 100) : dynPos);
	let pulsing = $derived(!!movingDir && progress === 'puls');
	let baseLabel = $derived(name || String(st?.attributes.friendly_name ?? entity));
	let label = $derived(status ? (active ? textOn : textOff) || baseLabel : baseLabel);
	// Tür-/Tor-artige Sensoren und Abdeckungen zeigen Offen/Geschlossen, alles andere An/Aus
	let doorish = $derived(status.startsWith('cover.') || ['door', 'garage_door', 'window', 'opening', 'gate', 'garage'].includes(String(sst?.attributes.device_class ?? '')));
	let statusTxt = $derived.by(() => {
		const s = sst?.state ?? '';
		if (sUnknown) return tr('Status unbekannt');
		if (movingDir && dynPos != null && indet) return movingDir === 'up' ? tr('Öffnet …') : tr('Schließt …');
		if (movingDir && dynPos != null) return movingDir === 'up' ? tr('Öffnet … {p} %', { p: dynPos }) : tr('Schließt … {p} %', { p: 100 - dynPos });
		if (s === 'opening') return tr('Öffnet …');
		if (s === 'closing') return tr('Schließt …');
		if (doorish || s === 'open' || s === 'closed') return active ? tr('Offen') : tr('Geschlossen');
		return active ? tr('An') : tr('Aus');
	});
	let isLight = $derived(entity?.startsWith('light.') || st?.attributes.viucore_licht === true);
	let bri = $derived(on && typeof st?.attributes.brightness === 'number' ? Math.round(((st.attributes.brightness as number) / 255) * 100) : null);
	let stateTxt = $derived(armed ? tr('Sicher? Nochmal tippen') : off ? tr('Nicht erreichbar') : status ? statusTxt : on ? (bri != null ? tr('An · {bri} %', { bri }) : tr('An')) : tr('Aus'));
	let style = $derived(look || ui().toggle);
	let sym = $derived((status ? (active ? iconOn : iconOff) : '') || icon || (isLight ? 'licht' : 'power'));
	/** eigene Hervorhebung im aktiven Zustand (nur mit Status-Entität) */
	let hi = $derived(!!status && active);
	// Farbe: feste Wahl > echte Lampenfarbe > Akzent
	let tint = $derived.by(() => {
		if (hi && colorOn && ACCENTS[colorOn]) return ACCENTS[colorOn];
		if (color && akzent(color, '')) return akzent(color, '');
		const rgb = st?.attributes.rgb_color as number[] | undefined;
		if (isLight && on && rgb?.length === 3 && st?.attributes.color_mode !== 'color_temp') return `rgb(${rgb.join(',')})`;
		const k = st?.attributes.color_temp_kelvin as number | undefined;
		if (isLight && on && k) return k >= 5000 ? '#EAF1FF' : k >= 3800 ? '#FFE9C9' : '#FFC98A';
		return isLight ? '#FFC97E' : 'var(--color-glow)';
	});
	let busy = $state(false);
	/** zählt Auslösungen – Taster zeigt dazu einen kurzen Ring-Puls */
	let pulse = $state(0);
	/** Kugel-/Kreisgröße in px (Stil Kugel/Flach), höchstens so groß, dass Text darunter noch passt */
	let ob = $derived(Number(orb) ? Math.max(48, Math.min(Number(orb), w - 8, h - 56)) : 104);
	// dimmbar = Licht mit Helligkeit (nicht nur an/aus)
	let dimmable = $derived.by(() => {
		if (!isLight || dimmer === 'nein') return false;
		const modes = st?.attributes.supported_color_modes as string[] | undefined;
		return modes ? modes.some((m) => m !== 'onoff') : typeof st?.attributes.brightness === 'number';
	});
	let level = $derived(on ? (bri ?? 100) : 0);
	// Regler immer sichtbar – oder (Standard) erst nach langem Drücken als Einblendung
	let always = $derived(dimmable && dimmer === 'immer');
	// neue Stile (Taster, Wippe, Ring, Pille) haben keinen festen Regler – dort öffnet langes Drücken immer die Einblendung
	let holdable = $derived(dimmable && (dimmer !== 'immer' || ['taster', 'wippe', 'ring', 'pille'].includes(style)));
	let panel = $state(false);
	let closeT: ReturnType<typeof setTimeout> | undefined;
	function keepOpen() {
		clearTimeout(closeT);
		closeT = setTimeout(() => (panel = false), 5000);
	}
	function openPanel() {
		if (off) return;
		panel = true;
		keepOpen();
		navigator.vibrate?.(15);
	}
	/** Langes Drücken (450 ms) öffnet den Regler; der folgende Klick schaltet dann nicht */
	function hold(node: HTMLElement) {
		let t: ReturnType<typeof setTimeout> | undefined;
		let x = 0;
		let y = 0;
		let fired = false;
		const cancel = () => clearTimeout(t);
		const down = (e: PointerEvent) => {
			if (!holdable || panel) return;
			fired = false;
			x = e.clientX;
			y = e.clientY;
			cancel();
			t = setTimeout(() => {
				fired = true;
				openPanel();
			}, 450);
		};
		const move = (e: PointerEvent) => {
			if (Math.abs(e.clientX - x) + Math.abs(e.clientY - y) > 12) cancel();
		};
		const click = (e: MouseEvent) => {
			if (fired) {
				fired = false;
				e.preventDefault();
				e.stopPropagation();
			}
		};
		const menu = (e: Event) => holdable && e.preventDefault();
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
				clearTimeout(closeT);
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
	// Tipp außerhalb schließt die Einblendung
	let box = $state<HTMLElement>();
	$effect(() => {
		if (!panel) return;
		const away = (e: PointerEvent) => {
			if (box && !box.contains(e.target as Node)) panel = false;
		};
		document.addEventListener('pointerdown', away, true);
		return () => document.removeEventListener('pointerdown', away, true);
	});
	function dim(pct: number) {
		if (off) return;
		if (pct <= 0) live.call('light', 'turn_off', { entity_id: entity }, {}, { id: entity, state: 'off' }).catch(() => {});
		else live.call('light', 'turn_on', { entity_id: entity }, { brightness_pct: pct }, { id: entity, state: 'on' }).catch(() => {});
	}

	async function toggle() {
		if (off || busy) return;
		if (confirm === 'ja' && !armed) {
			armed = true;
			clearTimeout(armT);
			armT = setTimeout(() => (armed = false), 3000);
			return;
		}
		clearTimeout(armT);
		armed = false;
		pulse++;
		// geschätzte Fahrt starten; ein Tipp während der Fahrt hält das Tor meist an → Schätzung beenden
		if (dynOn && !coverSt && !sUnknown) {
			if (run) run = null;
			else {
				now = Date.now();
				run = { dir: active ? 'down' : 'up', t0: now };
			}
		}
		busy = true;
		try {
			await live.call('homeassistant', 'toggle', { entity_id: entity }, {}, { id: entity, state: on ? 'off' : 'on' });
		} finally {
			busy = false;
		}
	}
	const aria = $derived(armed ? tr('{label}: zum Bestätigen nochmal tippen', { label }) : status ? label : tr(on ? '{label} ausschalten' : '{label} einschalten', { label }));
</script>

{#snippet caption()}
	<div class="max-w-full px-1 text-center" style="text-shadow: 0 1px 10px var(--wd-shadow)">
		<div class="wd-label line-clamp-2 text-[16px] leading-tight">{label}</div>
		<div class="wd-ink text-[14px] {lit ? 'font-medium' : 'wd-sub'}" style={lit ? `color:${tint}` : ''}>{stateTxt}</div>
	</div>
{/snippet}

<div bind:this={box} use:hold class="relative h-full w-full" class:select-none={holdable} style={holdable ? '-webkit-touch-callout:none' : ''}>
{#if style === 'kachel' && always}
	<div class="wd-card tile relative flex h-full w-full flex-col justify-between gap-2 overflow-hidden p-4" class:on={lit} class:hi class:opacity-40={off} style="--wd-c:{tint}">
		<button onclick={toggle} aria-pressed={lit} aria-label={aria} disabled={off} class="flex min-h-0 flex-1 flex-col justify-between text-left transition-transform active:scale-[.98]">
			<span class="flex items-start justify-between">
				<span class="wd-chip h-12 w-12 transition-all duration-300" class:is-on={lit}>
					<DynIcon name={sym} pos={dynPos} moving={movingDir} pulse={pulsing} size={26} color={lit ? '#1a1206' : 'var(--wd-icon)'} />
				</span>
				<span class="dot mt-1 h-2.5 w-2.5 rounded-full" class:lit={lit} aria-hidden="true"></span>
			</span>
			<span class="wd-label block truncate text-[17px] leading-tight">{label}</span>
		</button>
		<DimSlider value={level} color={tint} disabled={off} label={tr('{label} Helligkeit', { label: label })} compact={h < 200} onchange={dim} />
	</div>
{:else if style === 'kachel'}
	<button onclick={toggle} aria-pressed={lit} aria-label={aria} disabled={off} class="wd-card tile relative flex h-full w-full flex-col justify-between overflow-hidden p-4 text-left transition-transform active:scale-[.98] disabled:opacity-40" class:on={lit} class:hi style="--wd-c:{tint}">
		<span class="flex items-start justify-between">
			<span class="wd-chip h-12 w-12 transition-all duration-300" class:is-on={lit}>
				<DynIcon name={sym} pos={dynPos} moving={movingDir} pulse={pulsing} size={26} color={lit ? '#1a1206' : 'var(--wd-icon)'} />
			</span>
			<span class="dot mt-1 h-2.5 w-2.5 rounded-full" class:lit={lit} aria-hidden="true"></span>
		</span>
		<span class="min-w-0">
			<span class="wd-label block truncate text-[17px] leading-tight">{label}</span>
			<span class="wd-ink block text-[14px] {lit ? 'font-medium' : 'wd-sub'}" style={lit ? 'color:var(--wd-c)' : ''}>{stateTxt}</span>
		</span>
		{#if movingDir && dynPos != null}<span class="absolute inset-x-0 bottom-0 h-1" aria-hidden="true"><span class="block h-full transition-[width] duration-100" class:pulsing style="width:{fill}%;background:var(--wd-c);box-shadow:0 0 10px var(--wd-c)"></span></span>{/if}
		{#if bri != null}
			<span class="absolute inset-x-0 bottom-0 h-1" aria-hidden="true"><span class="block h-full transition-[width] duration-500" style="width:{bri}%;background:var(--wd-c);box-shadow:0 0 10px var(--wd-c)"></span></span>
		{/if}
	</button>
{:else if style === 'schalter' && always && h >= 120}
	<div class="wd-card flex h-full w-full flex-col justify-center gap-3 px-4 py-3" class:hi class:opacity-40={off} style="--wd-c:{tint}">
		<button onclick={toggle} aria-pressed={lit} aria-label={aria} disabled={off} class="flex w-full items-center gap-3 text-left">
			<span class="wd-chip h-11 w-11 shrink-0 transition-all duration-300" class:is-on={lit}>
				<DynIcon name={sym} pos={dynPos} moving={movingDir} pulse={pulsing} size={24} color={lit ? '#1a1206' : 'var(--wd-icon)'} />
			</span>
			<span class="min-w-0 flex-1">
				<span class="wd-label block truncate text-[17px] leading-tight">{label}</span>
				<span class="block text-[14px] wd-sub">{stateTxt}</span>
			</span>
			<span class="wd-well relative h-9 w-[62px] shrink-0 rounded-full transition-colors duration-300" style={lit ? 'background:color-mix(in srgb, var(--wd-c) 85%, transparent)' : ''} aria-hidden="true">
				<span class="knob absolute top-[3px] h-[30px] w-[30px] rounded-full transition-[left] duration-300" style="left:{lit ? 29 : 3}px"></span>
			</span>
		</button>
		<DimSlider value={level} color={tint} disabled={off} label={tr('{label} Helligkeit', { label: label })} compact onchange={dim} />
	</div>
{:else if style === 'schalter'}
	<button onclick={toggle} aria-pressed={lit} aria-label={aria} disabled={off} class="wd-card relative flex h-full w-full items-center gap-3 overflow-hidden px-4 text-left disabled:opacity-40" class:hi style="--wd-c:{tint}">
		{#if movingDir && dynPos != null}<span class="absolute inset-x-0 bottom-0 h-1" aria-hidden="true"><span class="block h-full transition-[width] duration-100" class:pulsing style="width:{fill}%;background:var(--wd-c);box-shadow:0 0 10px var(--wd-c)"></span></span>{/if}
		<span class="wd-chip h-11 w-11 shrink-0 transition-all duration-300" class:is-on={lit}>
			<DynIcon name={sym} pos={dynPos} moving={movingDir} pulse={pulsing} size={24} color={lit ? '#1a1206' : 'var(--wd-icon)'} />
		</span>
		<span class="min-w-0 flex-1">
			<span class="wd-label block truncate text-[17px] leading-tight">{label}</span>
			<span class="block text-[14px] wd-sub">{stateTxt}</span>
		</span>
		<span class="wd-well relative h-9 w-[62px] shrink-0 rounded-full transition-colors duration-300" style={lit ? 'background:color-mix(in srgb, var(--wd-c) 85%, transparent)' : ''} aria-hidden="true">
			<span class="knob absolute top-[3px] h-[30px] w-[30px] rounded-full transition-[left] duration-300" style="left:{lit ? 29 : 3}px"></span>
		</span>
	</button>
{:else if style === 'taster'}
	<!-- Taster: Druckknopf in einer Fassung, LED zeigt den Zustand, Ring-Puls nach dem Auslösen -->
	<div class="flex h-full w-full flex-col items-center justify-center gap-3" style="--wd-c:{tint}">
		<span class="bezel wd-well relative grid shrink-0 place-items-center rounded-full" class:lit style="width:{ob + 18}px;height:{ob + 18}px">
			{#key pulse}{#if pulse}<span class="puls absolute inset-0 rounded-full" aria-hidden="true"></span>{/if}{/key}
			<button onclick={toggle} aria-pressed={lit} aria-label={aria} disabled={off} class="cap wd-btn relative !rounded-full" style="width:{ob}px;height:{ob}px">
				<DynIcon name={sym} pos={dynPos} moving={movingDir} pulse={pulsing} size={Math.round(ob * 0.34)} color={lit ? tint : 'var(--wd-icon)'} />
				<span class="led absolute rounded-full" class:lit style="bottom:{Math.round(ob * 0.12)}px" aria-hidden="true"></span>
			</button>
		</span>
		{@render caption()}
	</div>
{:else if style === 'wippe'}
	<!-- Wippe: Wandschalter, die Wippe kippt, ein Leuchtstreifen zeigt „an“ -->
	{@const ph = Math.max(70, Math.min(Number(orb) || 120, h - 60, (w - 16) / 0.78))}
	<div class="flex h-full w-full flex-col items-center justify-center gap-2.5" style="--wd-c:{tint}">
		<button onclick={toggle} aria-pressed={lit} aria-label={aria} disabled={off} class="plate wd-btn relative shrink-0 !rounded-[18px] disabled:opacity-40" style="width:{Math.round(ph * 0.78)}px;height:{ph}px">
			<span class="rocker absolute grid place-items-center" class:lit>
				<DynIcon name={sym} pos={dynPos} moving={movingDir} pulse={pulsing} size={Math.round(ph * 0.24)} color={lit ? tint : 'var(--wd-icon)'} />
			</span>
			<span class="strip absolute rounded-full" class:lit aria-hidden="true"></span>
		</button>
		{@render caption()}
	</div>
{:else if style === 'ring'}
	<!-- Ring: Symbol im Leuchtring; dimmbare Lichter zeigen die Helligkeit als Bogen -->
	<div class="flex h-full w-full flex-col items-center justify-center gap-3" style="--wd-c:{tint}">
		<button onclick={toggle} aria-pressed={lit} aria-label={aria} disabled={off} class="relative grid shrink-0 place-items-center rounded-full transition-transform active:scale-95 disabled:opacity-40" style="width:{ob}px;height:{ob}px">
			<svg class="absolute inset-0 -rotate-90" viewBox="0 0 100 100" aria-hidden="true">
				<circle cx="50" cy="50" r="45" fill="none" stroke="rgba(var(--wd-rgb),.13)" stroke-width="5" />
				<circle class="arc" class:lit={lit || !!movingDir} class:pulsing class:schleife={!!movingDir && progress === 'schleife'} cx="50" cy="50" r="45" fill="none" stroke="var(--wd-c)" stroke-width="5" stroke-linecap="round" pathLength="100" stroke-dasharray="{movingDir && dynPos != null ? fill : lit ? (bri ?? 100) : 0} 100" />
			</svg>
			<span class="disc grid place-items-center rounded-full" class:lit style="width:{ob - 22}px;height:{ob - 22}px">
				<DynIcon name={sym} pos={dynPos} moving={movingDir} pulse={pulsing} size={Math.round(ob * 0.34)} color={lit ? tint : 'var(--wd-icon)'} />
			</span>
		</button>
		{@render caption()}
	</div>
{:else if style === 'pille'}
	<!-- Pille: flache Kapsel, Symbol und Text in einer Zeile -->
	<div class="flex h-full w-full items-center">
		<button onclick={toggle} aria-pressed={lit} aria-label={aria} disabled={off} class="pill wd-card relative flex w-full items-center gap-3 overflow-hidden !rounded-[var(--wd-pille,9999px)] py-1.5 pr-5 pl-1.5 text-left transition-transform active:scale-[.98] disabled:opacity-40" class:lit style="--wd-c:{tint};height:{Math.min(h, 72)}px">
			{#if movingDir && dynPos != null}<span class="absolute inset-x-0 bottom-0 h-1" aria-hidden="true"><span class="block h-full transition-[width] duration-100" class:pulsing style="width:{fill}%;background:var(--wd-c);box-shadow:0 0 10px var(--wd-c)"></span></span>{/if}
			<span class="wd-chip aspect-square h-full shrink-0 !rounded-full transition-all duration-300" class:is-on={lit}>
				<DynIcon name={sym} pos={dynPos} moving={movingDir} pulse={pulsing} size={Math.round(Math.min(h, 72) * 0.4)} color={lit ? '#1a1206' : 'var(--wd-icon)'} />
			</span>
			<span class="min-w-0 flex-1">
				<span class="wd-label block truncate text-[16px] leading-tight">{label}</span>
				<span class="wd-ink block truncate text-[13px] {lit ? 'font-medium' : 'wd-sub'}" style={lit ? 'color:var(--wd-c)' : ''}>{stateTxt}</span>
			</span>
		</button>
	</div>
{:else}
	<div class="flex h-full w-full flex-col items-center justify-center gap-3">
		<span class="relative grid shrink-0 place-items-center">
			{#if lit && style !== 'flach'}<span class="halo absolute rounded-full" style="width:{Math.round(ob * 1.83)}px;height:{Math.round(ob * 1.83)}px;background:radial-gradient(circle, color-mix(in srgb, {tint} 45%, transparent), transparent 68%)" aria-hidden="true"></span>{/if}
			<button
				onclick={toggle}
				aria-pressed={lit}
				aria-label={aria}
				disabled={off}
				style:width="{ob}px"
				style:height="{ob}px"
				class="relative grid place-items-center disabled:opacity-40 {style === 'flach' ? 'wd-btn wd-eigen !rounded-full' : 'wd-orb'}"
				class:is-on={lit}
				style="--wd-c:{tint}"
			>
				<DynIcon name={sym} pos={dynPos} moving={movingDir} pulse={pulsing} size={Math.round(ob * 0.35)} color={lit ? (style === 'flach' ? '#1a1206' : 'rgba(40,22,8,.85)') : 'var(--wd-icon)'} />
			</button>
		</span>
		<div class="max-w-full px-1 text-center" style="text-shadow: 0 1px 10px var(--wd-shadow)">
			<div class="wd-label line-clamp-2 text-[16px] leading-tight">{label}</div>
			{#if !(always && h >= 220)}<div class="wd-ink text-[14px] {lit ? 'font-medium' : 'wd-sub'}" style={lit ? `color:${tint}` : ''}>{stateTxt}</div>{/if}
		</div>
		{#if always && h >= 220}
			<div class="w-full px-3" style="max-width:{Math.max(160, w - 16)}px">
				<DimSlider value={level} color={tint} disabled={off} label={tr('{label} Helligkeit', { label: label })} onchange={dim} />
			</div>
		{/if}
	</div>
{/if}
{#if panel}
	<div class="dimpop wd-card absolute inset-0 z-20 flex flex-col justify-center gap-2 px-4 py-3" style="--wd-c:{tint}" role="dialog" tabindex="-1" aria-label={tr('{label} Helligkeit', { label: label })} onpointerdown={keepOpen}>
		<div class="flex items-baseline justify-between gap-2">
			<span class="wd-label truncate text-[15px]">{label}</span>
			<span class="wd-ink ml-auto shrink-0 font-mono text-[15px] font-medium tabular-nums" style="color:var(--wd-c)">{level} %</span>
			<button type="button" class="wd-sub shrink-0 px-1 text-[13px]" onclick={() => (panel = false)} aria-label={tr('Schließen')}>✕</button>
		</div>
		<DimSlider value={level} color={tint} disabled={off} label={tr('{label} Helligkeit', { label: label })} compact={h < 140} onchange={(v) => (keepOpen(), dim(v))} />
	</div>
{/if}
</div>

<style>
	.dimpop {
		background: linear-gradient(var(--wd-card-bg), var(--wd-card-bg)), #10122a;
		animation: pop 0.22s cubic-bezier(0.2, 0.9, 0.3, 1.2);
		box-shadow: 0 10px 40px rgba(0, 0, 0, 0.45), 0 0 0 1px color-mix(in srgb, var(--wd-c) 40%, transparent);
	}
	:global(.wd-hell) .dimpop {
		background: #fbfbfe;
	}
	@keyframes pop {
		from {
			opacity: 0;
			transform: scale(0.94);
		}
	}
	.tile.on {
		background:
			radial-gradient(120% 90% at 0% 0%, color-mix(in srgb, var(--wd-c) 22%, transparent), transparent 60%),
			var(--wd-card-bg);
		border-color: color-mix(in srgb, var(--wd-c) 45%, transparent);
	}
	/* Status-Entität aktiv (z. B. Tor offen): deutliche Hervorhebung in der gewählten Farbe, auch im hellen Design */
	.hi,
	.tile.on.hi {
		background:
			radial-gradient(120% 120% at 0% 0%, color-mix(in srgb, var(--wd-c) 34%, transparent), transparent 70%),
			linear-gradient(color-mix(in srgb, var(--wd-c) 12%, transparent), color-mix(in srgb, var(--wd-c) 12%, transparent)),
			var(--wd-card-bg);
		border-color: color-mix(in srgb, var(--wd-c) 60%, transparent);
		box-shadow: 0 0 18px color-mix(in srgb, var(--wd-c) 22%, transparent);
	}
	/* ---------- Taster ---------- */
	.bezel {
		transition: box-shadow 0.4s ease;
	}
	.bezel.lit {
		box-shadow:
			inset 0 2px 5px rgba(0, 0, 0, 0.35),
			0 0 0 2px color-mix(in srgb, var(--wd-c) 75%, transparent),
			0 0 26px color-mix(in srgb, var(--wd-c) 45%, transparent);
	}
	.cap:active:not(:disabled) {
		transform: translateY(2px) scale(0.95);
	}
	.led {
		left: 50%;
		width: 10px;
		height: 4px;
		margin-left: -5px;
		background: rgba(var(--wd-rgb), 0.18);
		transition: all 0.3s;
	}
	.led.lit {
		background: var(--wd-c);
		box-shadow: 0 0 8px var(--wd-c);
	}
	.puls {
		border: 2px solid var(--wd-c);
		animation: puls 0.7s ease-out forwards;
		pointer-events: none;
	}
	@keyframes puls {
		from {
			opacity: 0.9;
			transform: scale(1);
		}
		to {
			opacity: 0;
			transform: scale(1.35);
		}
	}
	/* ---------- Wippe ---------- */
	.rocker {
		inset: 12% 14%;
		border-radius: 12px;
		background:
			linear-gradient(180deg, rgba(255, 255, 255, calc(0.06 * var(--wd-d))), rgba(0, 0, 0, calc(0.22 * var(--wd-d)))),
			linear-gradient(180deg, var(--wd-btn-top), var(--wd-btn-bot));
		border: 1px solid rgba(var(--wd-rgb), 0.08);
		box-shadow:
			inset 0 1px 0 rgba(255, 255, 255, calc(0.14 * var(--wd-d))),
			0 6px 10px -4px var(--wd-drop);
		transform: perspective(240px) rotateX(-14deg);
		transition:
			transform 0.25s cubic-bezier(0.3, 1.4, 0.5, 1),
			background 0.25s;
	}
	.rocker.lit {
		transform: perspective(240px) rotateX(14deg);
		background:
			linear-gradient(180deg, rgba(0, 0, 0, calc(0.22 * var(--wd-d))), rgba(255, 255, 255, calc(0.06 * var(--wd-d)))),
			linear-gradient(180deg, var(--wd-btn-top), var(--wd-btn-bot));
	}
	:global(.wd-hell) .rocker {
		background:
			linear-gradient(180deg, rgba(255, 255, 255, 0.6), rgba(29, 26, 51, 0.08)),
			linear-gradient(180deg, var(--wd-btn-top), var(--wd-btn-bot));
	}
	:global(.wd-hell) .rocker.lit {
		background:
			linear-gradient(180deg, rgba(29, 26, 51, 0.08), rgba(255, 255, 255, 0.6)),
			linear-gradient(180deg, var(--wd-btn-top), var(--wd-btn-bot));
	}
	.strip {
		left: 50%;
		bottom: 5%;
		width: 34%;
		height: 4px;
		transform: translateX(-50%);
		background: rgba(var(--wd-rgb), 0.16);
		transition: all 0.3s;
	}
	.strip.lit {
		background: var(--wd-c);
		box-shadow: 0 0 10px var(--wd-c);
	}
	/* ---------- Ring ---------- */
	.pulsing {
		animation: pulsieren 1.1s ease-in-out infinite;
	}
	@keyframes pulsieren {
		50% {
			opacity: 0.3;
		}
	}
	.arc {
		opacity: 0;
		transition:
			stroke-dasharray 0.5s ease,
			opacity 0.3s;
	}
	.arc.lit {
		opacity: 1;
	}
	.arc.schleife {
		transition: opacity 0.3s;
	}
	.arc.lit {
		filter: drop-shadow(0 0 4px var(--wd-c));
	}
	.disc {
		background: linear-gradient(180deg, var(--wd-btn-top), var(--wd-btn-bot));
		box-shadow:
			inset 0 1px 0 rgba(255, 255, 255, calc(0.14 * var(--wd-d))),
			0 8px 16px -8px var(--wd-drop);
		transition: background 0.3s;
	}
	.disc.lit {
		background:
			radial-gradient(circle at 50% 50%, color-mix(in srgb, var(--wd-c) 22%, transparent), transparent 70%),
			linear-gradient(180deg, var(--wd-btn-top), var(--wd-btn-bot));
	}
	/* ---------- Pille ---------- */
	.pill.lit {
		background:
			linear-gradient(90deg, color-mix(in srgb, var(--wd-c) 24%, transparent), color-mix(in srgb, var(--wd-c) 6%, transparent)),
			var(--wd-card-bg);
		border-color: color-mix(in srgb, var(--wd-c) 55%, transparent);
	}
	.dot {
		background: rgba(var(--wd-rgb), 0.18);
		transition: all 0.3s;
	}
	.dot.lit {
		background: var(--wd-c);
		box-shadow: 0 0 10px var(--wd-c);
	}
	.knob {
		background: radial-gradient(circle at 40% 30%, #fff, #e8eaf2 60%, #c9ccd8);
		box-shadow:
			0 3px 8px rgba(0, 0, 0, 0.45),
			inset 0 -2px 3px rgba(0, 0, 0, 0.12);
	}
	.halo {
		animation: breathe 4s ease-in-out infinite;
		pointer-events: none;
	}
	@keyframes breathe {
		50% {
			transform: scale(1.08);
			opacity: 0.8;
		}
	}
</style>
