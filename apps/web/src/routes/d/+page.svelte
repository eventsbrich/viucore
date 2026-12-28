<script lang="ts">
	import { t as tr } from '#lib/i18n.svelte.ts';
	// Tablet-Kiosk: läuft direkt im Browser des Tablets (kein Fully Kiosk nötig)
	import { onMount, untrack } from 'svelte';
	import { fade } from 'svelte/transition';
	import { invalidate } from '$app/navigation';
	import type { PageProps } from './$types';
	import { Live, provideLive } from '#lib/live.svelte.ts';
	import PageStage from '#lib/PageStage.svelte';
	import SeitenKarussell from '#lib/SeitenKarussell.svelte';
	import { geraetKlasse } from '#lib/geraet.ts';
	import Logo from '#lib/Logo.svelte';
	import MenuView from '#lib/MenuView.svelte';
	import { BAR_SIZE } from '#lib/menu.ts';
	import { inMenuCorner } from '#lib/types.ts';
	import { menuSuppressed } from '#lib/menuGuard.ts';
	import { installKeyboardLift } from '#lib/keyboardLift.ts';
	import { provideNav, type Menu } from '#lib/menu.ts';
	import { useTheme } from '#lib/theme.svelte.ts';
	import EventLayer from '#lib/EventLayer.svelte';
	import RandAlarm from '#lib/RandAlarm.svelte';
	import type { GlutAlarm } from '#lib/glutwerk.ts';
	import VoiceLayer from '#lib/VoiceLayer.svelte';
	import { zettel } from '#lib/einkauf.svelte.ts';
	import UpdateSchild from '#lib/UpdateSchild.svelte';
	import type { EventShow } from '#lib/ereignisse.ts';

	let { data }: PageProps = $props();

	// svelte-ignore state_referenced_locally
	const live = new Live(data.mode === 'active' ? data.states : [], data.mode === 'active' ? data.ids : []);
	provideLive(live);
	const theme = useTheme();

	// ViuCore-App (Android): echte Helligkeit, Bildschirm aus/an, Update – im Browser nicht vorhanden
	type AppBridge = {
		info(): string;
		setBrightness(pct: number): void;
		screenOff(wakeAt: number): boolean;
		screenOn(): void;
		allowScreenOff(): void;
		update(): void;
		// ab App 1.0.x mit Sensoren – ältere Apps haben sie nicht
		setAutoBrightness?(on: boolean, min: number, max: number): void;
		setMotionWake?(mode: string, sens: number): void;
		setVoice?(on: boolean): void;
	};
	// $state.raw: kein Proxy um das Java-Objekt der App
	let app = $state.raw<AppBridge | null>(null);

	let current = $state('');
	let mode = $state<'seite' | 'schoner' | 'nacht'>('seite');
	let black = $state(false); // ganz schwarz: Befehl „Bildschirm aus“ oder Ausschalten nicht erlaubt
	let offSent = false;
	let identify = $state(false);
	let message = $state<{ text: string; id: number } | null>(null);
	let events = $state<EventLayer | null>(null);
	let voice = $state<VoiceLayer | null>(null);
	let rand = $state<RandAlarm | null>(null);
	let msgTimer: ReturnType<typeof setTimeout> | undefined;
	let showNav = $state(false);
	// Handy (schmaler Bildschirm): Kopplungsansicht ohne QR-Code, Code kleiner
	let breite = $state(typeof window === 'undefined' ? 1280 : window.innerWidth);
	let schmal = $derived(breite < 600);
	let hinweisZu = $state(false);
	let lastTouch = Date.now();
	let started = false;
	let prevMain = '';

	// Menüs (Leiste und Menü-Widgets): wechseln die Seite auf diesem Tablet
	const go = (slug: string) => {
		if (data.mode !== 'active' || !data.pages[slug]) return;
		current = slug;
		mode = 'seite';
		touched();
	};
	let pageTitles = $derived(data.mode === 'active' ? Object.fromEntries(Object.entries(data.pages).map(([s, p]) => [s, p.title])) : {});
	provideNav({
		get current() {
			return current;
		},
		get menus() {
			return data.mode === 'active' ? data.menus : {};
		},
		get pages() {
			return pageTitles;
		},
		go,
		fenster: (slug) => (data.mode === 'active' ? data.pages[slug]?.layout : undefined)
	});
	let barMenu = $derived<Menu | null>(
		data.mode === 'active' && data.config.menu && data.config.menu !== 'aus' ? (data.menus[data.config.menu] ?? null) : null
	);
	let barPos = $derived(data.mode === 'active' ? data.config.menuPos : 'unten');
	let barAlways = $derived(!!barMenu && data.mode === 'active' && data.config.menuShow === 'immer');
	// dauerhafte Leiste bekommt eigenen Platz, die Seite wird entsprechend kleiner
	let inset = $derived.by(() => {
		const z = { top: 0, right: 0, bottom: 0, left: 0 };
		if (!barAlways || !barMenu) return z;
		const side = barPos === 'links' || barPos === 'rechts';
		const size = (BAR_SIZE[barMenu.look] ?? [116, 200])[side ? 1 : 0];
		z[barPos === 'unten' ? 'bottom' : barPos === 'oben' ? 'top' : barPos === 'links' ? 'left' : 'right'] = size;
		return z;
	});
	// Leiste nur bei Berührung: schiebt sich vom Rand herein, die Seite rückt um ihre Größe weiter
	let barOpen = $derived(!!barMenu && !barAlways && showNav && mode === 'seite');
	let barSize = $derived(barMenu ? (BAR_SIZE[barMenu.look] ?? [116, 200])[barPos === 'links' || barPos === 'rechts' ? 1 : 0] : 0);
	const SHIFT: Record<string, [string, number]> = { links: ['X', 1], rechts: ['X', -1], oben: ['Y', 1], unten: ['Y', -1] };
	const SIDE: Record<string, 'top' | 'right' | 'bottom' | 'left'> = { links: 'left', rechts: 'right', oben: 'top', unten: 'bottom' };
	// eingeschobene Leiste: Inhalt rückt zusammen (wird kleiner), statt aus dem Bild zu fahren
	let squeeze = $derived({ top: 0, right: 0, bottom: 0, left: 0, ...(barOpen ? { [SIDE[barPos] ?? 'bottom']: barSize } : {}) });
	let hide = $derived(`translate${SHIFT[barPos]?.[0] ?? 'Y'}(${-(SHIFT[barPos]?.[1] ?? -1) * 140}%)`);
	const POS: Record<string, string> = {
		unten: 'bottom-3 left-1/2 -translate-x-1/2',
		oben: 'top-3 left-1/2 -translate-x-1/2',
		links: 'left-3 top-1/2 -translate-y-1/2',
		rechts: 'right-3 top-1/2 -translate-y-1/2'
	};

	// Neue Daten (gekoppelt, Einstellungen geändert, Seite bearbeitet)
	$effect(() => {
		if (data.mode !== 'active') return;
		const { states, ids, main, pages } = data;
		untrack(() => {
			for (const s of states) live.states.set(s.entity_id, s);
			live.watch(ids);
			if (!started) {
				live.start();
				started = true;
			}
			if (main !== prevMain || !pages[current]) {
				prevMain = main;
				current = main;
				mode = 'seite';
			}
		});
	});

	function inNight(from: string, to: string) {
		if (!from) return false;
		const n = new Date();
		const m = n.getHours() * 60 + n.getMinutes();
		const [fh, fm] = from.split(':').map(Number);
		const [th, tm] = (to || '06:00').split(':').map(Number);
		const f = fh * 60 + fm;
		const t = th * 60 + tm;
		return f < t ? m >= f && m < t : m >= f || m < t;
	}

	// Bildschirmschoner, Nachtmodus, zurück zur Hauptseite
	function tick() {
		if (data.mode !== 'active' || black) return;
		const c = data.config;
		const idle = Date.now() - lastTouch;
		const saverOn = !!data.saver && c.saverAfter > 0;
		const night = c.nightDim > 0 && inNight(c.nightFrom, c.nightTo);
		if (night && idle > Math.max(60_000, saverOn ? c.saverAfter * 60_000 : 0)) {
			mode = 'nacht';
			if (data.saver) current = data.saver;
		} else if (saverOn && idle > c.saverAfter * 60_000) {
			mode = 'schoner';
			current = data.saver;
		} else if (mode !== 'seite') {
			mode = 'seite';
			current = data.main;
		} else if (current !== data.main && c.backAfter > 0 && idle > c.backAfter * 60_000) {
			current = data.main;
		}
	}

	function wake() {
		lastTouch = Date.now();
		black = false;
		if (data.mode === 'active') {
			mode = 'seite';
			current = data.main;
		}
	}

	/** Nächstes Ende der Nacht (für den Wecker der App) */
	function nightEnd(to: string) {
		const [h, m] = (to || '06:00').split(':').map(Number);
		const d = new Date();
		d.setHours(h, m, 0, 0);
		if (d.getTime() <= Date.now()) d.setDate(d.getDate() + 1);
		return d.getTime();
	}

	// Mit App: echte Helligkeit tagsüber/nachts, Bildschirm aus
	function applyScreen() {
		if (!app || data.mode !== 'active') return;
		const c = data.config;
		if (mode !== 'nacht') {
			offSent = false;
			if (c.autoBright && app.setAutoBrightness) app.setAutoBrightness(true, 5, c.brightness > 0 ? c.brightness : 100);
			else {
				app.setAutoBrightness?.(false, 0, 0);
				app.setBrightness(c.brightness > 0 ? c.brightness : -1);
			}
			return;
		}
		app.setAutoBrightness?.(false, 0, 0);
		if ((black || c.nightMode === 'off') && !offSent) {
			offSent = true;
			if (app.screenOff(black ? 0 : nightEnd(c.nightTo))) return;
			black = true; // Ausschalten am Tablet nicht erlaubt → wenigstens schwarz und ganz dunkel
		}
		const day = c.brightness > 0 ? c.brightness : 60;
		app.setBrightness(black ? 0 : Math.round((day * (100 - c.nightDim)) / 100));
	}
	$effect(() => {
		void mode;
		void black;
		void data;
		void app;
		untrack(applyScreen);
	});
	// Aufwecken bei Annäherung: die App meldet Bewegung/Nähe als Ereignis „viucore-motion“
	$effect(() => {
		if (!app?.setMotionWake || data.mode !== 'active') return;
		app.setMotionWake(data.config.wakeMotion ?? 'aus', data.config.wakeSens ?? 2);
	});
	// Sprachsteuerung: die App schickt das Mikrofon an ViuCore (nur wenn für dieses Tablet eingeschaltet)
	$effect(() => {
		if (!app?.setVoice || data.mode !== 'active') return;
		app.setVoice(data.config.voice === true);
	});
	$effect(() => {
		const onMotion = () => {
			if (mode !== 'seite' || black) wake();
			else lastTouch = Date.now();
		};
		window.addEventListener('viucore-motion', onMotion);
		return () => window.removeEventListener('viucore-motion', onMotion);
	});

	// Abdunkeln über die Seite: ohne App stufenweise, mit App nur bei „schwarz“ (sonst echte Helligkeit)
	let veil = $derived.by(() => {
		if (mode !== 'nacht' || data.mode !== 'active') return 0;
		if (black) return 1;
		if (app) return data.config.nightDim >= 100 ? 1 : 0;
		return data.config.nightDim / 100;
	});

	let navTimer: ReturnType<typeof setTimeout> | undefined;
	function touched(e?: PointerEvent) {
		lastTouch = Date.now();
		if (menuSuppressed()) return;
		// „Nur Ecke“: das Menü erscheint nur bei Berührung oben links (offenes Menü bleibt bedienbar)
		const ecke = data.mode === 'active' && data.pages[current]?.layout.menu?.trigger === 'ecke';
		if (ecke && !showNav && e && !inMenuCorner(e.clientX, e.clientY)) return;
		showNav = true;
		clearTimeout(navTimer);
		navTimer = setTimeout(() => (showNav = false), 4000);
	}
	// Vollbild braucht eine echte Berührung (pointerup zählt, pointerdown bei Touch nicht)
	function wantFullscreen() {
		if (!app && data.mode === 'active' && data.config.fullscreen && !document.fullscreenElement) {
			document.documentElement.requestFullscreen?.({ navigationUI: 'hide' }).catch(() => {});
		}
	}

	// Dem Server melden, was gerade zu sehen ist
	function appInfo() {
		try {
			return app ? JSON.parse(app.info()) : null;
		} catch {
			return null;
		}
	}
	// Bildrate messen (je Sekunde, letzte 15 s) – zeigt, ob 3D & Co. auf dem Tablet flüssig laufen
	let fpsWin: number[] = [];
	let frames = 0;
	let fpsT = 0;
	let fpsRaf = 0;
	function countFrame(now: number) {
		frames++;
		if (!fpsT) fpsT = now;
		if (now - fpsT >= 1000) {
			fpsWin.push((frames * 1000) / (now - fpsT));
			if (fpsWin.length > 15) fpsWin.shift();
			frames = 0;
			fpsT = now;
		}
		fpsRaf = requestAnimationFrame(countFrame);
	}

	function report() {
		if (data.mode !== 'active') return;
		fetch('/api/device/state', {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({
				page: current,
				mode,
				w: innerWidth,
				h: innerHeight,
				fullscreen: !!document.fullscreenElement || !!app,
				app: appInfo(),
				fps: fpsWin.length ? fpsWin.reduce((a, b) => a + b, 0) / fpsWin.length : 0,
				fpsMin: fpsWin.length ? Math.min(...fpsWin) : 0
			})
		}).catch(() => {});
	}
	$effect(() => {
		void current;
		void mode;
		untrack(report);
	});

	// Bildschirm wach halten, wo der Browser es erlaubt (nur HTTPS/localhost)
	let lock: { release(): Promise<void> } | null = null;
	async function keepAwake() {
		try {
			const wl = (navigator as unknown as { wakeLock?: { request(t: 'screen'): Promise<{ release(): Promise<void> }> } }).wakeLock;
			if (wl && document.visibilityState === 'visible') lock = await wl.request('screen');
		} catch {}
	}

	onMount(() => {
		const w = window as unknown as { ViuCoreApp?: AppBridge; WallDeckApp?: AppBridge };
		app = w.ViuCoreApp ?? w.WallDeckApp ?? null; // WallDeckApp = alte App bis zum Umstieg
		if (app) report(); // Akku/Version gleich an die Verwaltung
		const lift = installKeyboardLift();
		// Einkaufszettel auch dann mit der App abgleichen, wenn gerade eine andere Seite zu sehen ist
		const zettelAus = data.mode === 'active' && Object.values(data.pages).some((p) => p.layout.widgets.some((x) => x.type === 'einkaufszettel')) ? zettel.start() : null;
		// Befehlskanal vom Server
		let es: EventSource | null = null;
		let reloadTimer: ReturnType<typeof setTimeout> | undefined;
		const open = () => {
			es = new EventSource('/api/device/stream');
			es.addEventListener('hello', (e) => {
				const h = JSON.parse((e as MessageEvent).data) as { version?: string; stamp?: string };
				if (data.mode !== 'active') return;
				if (h.version && h.version !== data.version) location.reload();
				else if (h.stamp && h.stamp !== data.stamp) invalidate('viucore:device');
			});
			es.addEventListener('cmd', (e) => {
				const c = JSON.parse((e as MessageEvent).data) as { type: string; on?: boolean; pct?: number; page?: string; text?: string; seconds?: number; event?: EventShow; alarm?: GlutAlarm; rule?: string; voice?: { phase: string; text?: string; url?: string } };
				if (c.type === 'paired' || c.type === 'config') invalidate('viucore:device');
				else if (c.type === 'reload') location.reload();
				else if (c.type === 'show' && c.page) {
					app?.screenOn();
					wake();
					go(c.page);
				} else if (c.type === 'voice' && c.voice) {
					if (c.voice.phase === 'hoere') {
						app?.screenOn();
						wake();
					}
					voice?.push(c.voice);
				} else if (c.type === 'event' && c.event) {
					// nur auf bestimmten Seiten? Dann auf anderen Seiten nichts zeigen
					const nurHier = !!c.event.seiten?.length;
					if (nurHier && !c.event.seiten!.includes(current)) return;
					if (c.event.wake) {
						app?.screenOn();
						// gezielt für diese Seite (z. B. Fotoalbum als Bildschirmschoner): Bildschirm an, Seite bleiben
						if (nurHier) black = false;
						else wake();
					}
					events?.push(c.event);
				} else if (c.type === 'glutalarm' && c.alarm) {
					rand?.push(c.alarm);
				} else if (c.type === 'eventClose' && c.rule) {
					events?.closeRule(c.rule);
				} else if (c.type === 'message' && c.text) {
					app?.screenOn();
					wake();
					message = { text: c.text, id: Date.now() };
					clearTimeout(msgTimer);
					msgTimer = setTimeout(() => (message = null), (c.seconds ?? 15) * 1000);
				}
				else if (c.type === 'identify') {
					app?.screenOn();
					wake();
					identify = true;
					setTimeout(() => (identify = false), 8000);
				} else if (c.type === 'screen') {
					if (c.on) {
						app?.screenOn();
						wake();
					} else {
						offSent = false;
						black = true;
						mode = 'nacht';
					}
				} else if (c.type === 'brightness') {
					// −1 = zurück zur Einstellung (Uhrwerk-Ende)
					if ((c.pct ?? -1) < 0) applyScreen();
					else {
						app?.setAutoBrightness?.(false, 0, 0);
						app?.setBrightness(Math.max(1, Math.min(100, c.pct ?? 50)));
					}
				} else if (c.type === 'update') app?.update();
				else if (c.type === 'allowScreenOff') app?.allowScreenOff();
			});
			// Tablet wurde entfernt o. Ä. → neu laden zeigt wieder den Kopplungscode
			es.onerror = () => {
				if (es?.readyState === EventSource.CLOSED) reloadTimer = setTimeout(() => location.reload(), 10_000);
			};
		};
		open();
		fpsRaf = requestAnimationFrame(countFrame);
		const t = setInterval(tick, 5000);
		const r = setInterval(report, 60_000);
		const onVis = () => {
			if (document.visibilityState !== 'visible') return;
			keepAwake();
			// Bildschirm wurde (per Taste oder Wecker) wieder eingeschaltet → aufwachen
			if (mode === 'nacht') wake();
			report();
		};
		document.addEventListener('visibilitychange', onVis);
		document.addEventListener('fullscreenchange', report);
		keepAwake();
		return () => {
			lift();
			zettelAus?.();
			es?.close();
			cancelAnimationFrame(fpsRaf);
			live.stop();
			clearInterval(t);
			clearInterval(r);
			clearTimeout(reloadTimer);
			clearTimeout(navTimer);
			document.removeEventListener('visibilitychange', onVis);
			document.removeEventListener('fullscreenchange', report);
			lock?.release().catch(() => {});
		};
	});

	const fmtCode = (c: string) => c.split('').join(' ');
</script>

<svelte:head>
	<title>{data.mode === 'active' ? data.device.name || tr('Tablet') : tr('Tablet koppeln')} {tr('– ViuCore')}</title>
	<meta name="theme-color" content="#0b0e13" />
</svelte:head>
<svelte:window bind:innerWidth={breite} onpointerdown={touched} onpointerup={wantFullscreen} oncontextmenu={(e) => e.preventDefault()} />

{#if data.mode === 'pending'}
	<main class="fixed inset-0 overflow-auto bg-[radial-gradient(ellipse_at_top,#2a1f4a,#0b0e13_70%)] px-6 py-8 select-none">
		<div class="mx-auto flex min-h-full max-w-5xl flex-wrap items-center justify-center gap-x-16 gap-y-10">
			<div class="text-center">
				<Logo size={40} wordmark dark={true} />
				<h1 class="mt-3 text-3xl font-semibold">{schmal ? tr('Neues Gerät') : tr('Neues Tablet')}</h1>
				<p class="mt-3 text-lg text-muted">{tr('In ViuCore unter')} <b class="text-ink">{tr('Tablets & Handys')}</b> {tr('diesen Code bestätigen')}{schmal ? tr(' – am PC oder an einem anderen Gerät') : ''}:</p>
				<div class="code mt-7 font-mono leading-none font-semibold whitespace-nowrap text-ink" style="font-size:{schmal ? 'clamp(44px, 16vw, 72px)' : '88px'};letter-spacing:{schmal ? '.06em' : '.12em'}" aria-label={tr('Kopplungscode {p0}', { p0: data.code })}>{fmtCode(data.code)}</div>
				<p class="mt-7 font-mono text-sm break-all text-muted">{data.origin}{tr('/admin/tablets')}</p>
				<p class="mt-5 flex items-center justify-center gap-2 text-sm text-muted"><span class="dot"></span> {tr('Warte auf Bestätigung …')}</p>
			</div>
			<!-- QR-Code zum Scannen mit einem zweiten Gerät – auf dem Handy selbst sinnlos -->
			{#if !schmal}
			<figure class="flex flex-col items-center gap-4">
				<div class="qr h-[250px] w-[250px] overflow-hidden rounded-3xl bg-white p-3">
					<!-- eigenes SVG vom Server (uqr), keine fremden Inhalte -->
					<!-- eslint-disable-next-line svelte/no-at-html-tags -->
					{@html data.qr}
				</div>
				<figcaption class="max-w-[260px] text-center text-[15px] text-muted">
					<b class="text-ink">{tr('Schneller:')}</b> {tr('mit dem Handy scannen – Name und Seite wählen, fertig.')}
				</figcaption>
			</figure>
			{/if}
		</div>
	</main>
{:else if data.pages[current]}
	<div class="kiosk fixed inset-0 bg-black select-none {theme.light ? 'wd-hell' : ''}">
		{#key current}
			<div transition:fade={{ duration: 350 }}>
				<PageStage layout={data.pages[current].layout} interactive={!data.config.readOnly} {inset} {squeeze} />
			</div>
		{/key}

		{#if mode !== 'seite'}
			<!-- Bildschirmschoner/Nacht: Tippen irgendwo weckt auf, ohne ein Widget auszulösen -->
			<button
				aria-label={tr('Aufwecken')}
				onclick={wake}
				class="fixed inset-0 z-20 cursor-default transition-colors duration-[1500ms]"
				style="background:rgba(0,0,0,{veil})"
			></button>
		{/if}

		{#if mode === 'seite' && data.pages[current]?.layout.menu?.trigger === 'ecke' && !showNav}
			<span class="menu-corner pointer-events-none fixed top-3 left-3 z-10" aria-hidden="true"><i></i><i></i><i></i></span>
		{/if}
		{#if barMenu && mode === 'seite'}
			<div class="fixed z-10 max-h-full max-w-full {POS[barPos]} {barAlways || barOpen ? '' : 'pointer-events-none'}">
				<div inert={!(barAlways || barOpen)} style="transform:{barAlways || barOpen ? 'none' : hide};opacity:{barAlways || barOpen ? 1 : 0};transition:transform .5s cubic-bezier(.22,1,.36,1),opacity .35s">
					<MenuView menu={barMenu} bar dir={barPos === 'links' || barPos === 'rechts' ? 'spalte' : 'zeile'} {current} pages={pageTitles} {go} />
				</div>
			</div>
		{:else if data.config.menu !== 'aus' && data.nav.length > 1 && mode === 'seite'}
			<nav aria-label={tr('Seiten')} class="fixed bottom-3 left-1/2 z-10 flex -translate-x-1/2 gap-2 transition-opacity duration-500 {showNav ? 'opacity-100' : 'pointer-events-none opacity-0'}">
				{#each data.nav as p (p.slug)}
					<button
						onclick={() => (current = p.slug)}
						aria-current={p.slug === current ? 'page' : undefined}
						class="rounded-full bg-black/60 px-5 py-3 text-[15px] font-medium {p.slug === current ? 'text-glow' : 'text-white/90'}"
					>
						{p.title}
					</button>
				{/each}
			</nav>
		{/if}

		{#if message}
			<button transition:fade class="fixed inset-0 z-30 grid cursor-default place-items-center bg-black/60 p-10" onclick={() => (message = null)} aria-label={tr('Nachricht schließen')}>
				<div class="msg max-w-[80%] rounded-[2rem] px-12 py-10 text-center" role="alert">
					<p class="text-sm font-semibold tracking-[4px] text-glow">{tr('NACHRICHT')}</p>
					<p class="mt-4 text-[56px] leading-tight font-semibold text-balance text-white">{message.text}</p>
				</div>
			</button>
		{/if}

		<!-- Handy zeigt eine Tablet-Seite: alles winzig – Hinweis, wie es richtig geht -->
		{#if schmal && !hinweisZu && mode === 'seite' && geraetKlasse(data.pages[current].layout.canvas) !== 'handy'}
			<div role="alert" class="fixed inset-x-3 bottom-3 z-30 flex items-start gap-3 rounded-2xl bg-[#1c1a10]/95 px-4 py-3 text-sm text-amber-100 shadow-xl">
				<span class="flex-1">{tr('Diese Seite ist für Tablets gemacht und deshalb hier sehr klein. In ViuCore unter')} <b>{tr('Tablets & Handys')}</b> {tr('diesem Handy eine')} <b>{tr('Handy-Seite')}</b> {tr('zuweisen.')}</span>
				<button class="rounded-lg px-2 py-1 text-amber-100/80" aria-label={tr('Hinweis schließen')} onclick={() => (hinweisZu = true)}>✕</button>
			</div>
		{/if}

		<!-- Wischen links/rechts: Seiten-Karussell mit Vorschau -->
		{#if data.nav.length > 1}
			<SeitenKarussell pages={data.nav.filter((p) => data.pages[p.slug]).map((p) => ({ slug: p.slug, title: p.title, layout: data.pages[p.slug].layout }))} {current} {go} ansicht={data.config.wischAnsicht} aktiv={mode === 'seite' && data.config.wischen !== false && !message} />
		{/if}

		<EventLayer bind:this={events} />
		<VoiceLayer bind:this={voice} />
		<RandAlarm bind:this={rand} />

		{#if identify}
			<div transition:fade class="ident fixed inset-0 z-30 grid place-items-center bg-black/70" role="status">
				<div class="text-center">
					<p class="text-sm font-semibold tracking-[4px] text-glow">{tr('DIESES TABLET')}</p>
					<p class="mt-3 text-[72px] leading-tight font-semibold">{data.device.name || tr('Tablet')}</p>
				</div>
			</div>
		{/if}
	</div>
	<!-- außerhalb der Bühne (heller Modus ändert dort die Farben) -->
	<UpdateSchild {app} an={!!data.config.updateHinweis} sichtbar={mode === 'seite' && !message && !identify} />
{:else}
	<main class="fixed inset-0 grid place-items-center bg-night text-center text-muted">
		<p>{tr('Für dieses Tablet ist noch keine Seite angelegt.')}</p>
	</main>
{/if}

<style>
	.kiosk {
		-webkit-touch-callout: none;
		touch-action: manipulation;
	}
	.code {
		text-shadow: 0 0 40px rgba(255, 184, 120, 0.35);
	}
	.qr {
		box-shadow:
			0 0 0 6px rgba(255, 184, 120, 0.25),
			0 20px 60px rgba(0, 0, 0, 0.45);
	}
	.dot {
		width: 10px;
		height: 10px;
		border-radius: 50%;
		background: var(--color-glow);
		animation: blink 1.4s ease-in-out infinite;
	}
	@keyframes blink {
		50% {
			opacity: 0.25;
		}
	}
	.msg {
		background: linear-gradient(180deg, rgba(40, 36, 80, 0.95), rgba(20, 18, 44, 0.95));
		border: 1px solid rgba(255, 255, 255, 0.15);
		box-shadow:
			inset 0 1px 0 rgba(255, 255, 255, 0.12),
			0 30px 80px -20px rgba(0, 0, 0, 0.8),
			0 0 80px -20px var(--color-glow);
		animation: pop 0.45s cubic-bezier(0.2, 1.4, 0.4, 1);
	}
	@keyframes pop {
		from {
			transform: scale(0.85);
			opacity: 0;
		}
	}
	.ident {
		box-shadow: inset 0 0 0 10px var(--color-glow);
	}
	.menu-corner {
		display: grid;
		gap: 3px;
		padding: 6px;
		opacity: 0.28;
	}
	.menu-corner i {
		display: block;
		width: 14px;
		height: 2px;
		border-radius: 2px;
		background: rgba(var(--wd-rgb, 255, 255, 255), 0.9);
	}
</style>
