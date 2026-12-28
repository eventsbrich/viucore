<script lang="ts">
	import { t as tr } from '#lib/i18n.svelte.ts';
	// Ein gekoppeltes Tablet: Seiten, Bildschirmschoner, Nachtmodus – jede Änderung kommt sofort am Tablet an
	import { enhance } from '$app/forms';
	import EntityPicker from '#lib/editor/EntityPicker.svelte';
	import AutoBereich from './AutoBereich.svelte';

	type Cfg = {
		page: string;
		pages: string[];
		saver: string;
		saverAfter: number;
		backAfter: number;
		fullscreen: boolean;
		nightFrom: string;
		nightTo: string;
		nightDim: number;
		brightness: number;
		autoBright?: boolean;
		wakeMotion?: 'aus' | 'nah' | 'kamera';
		wakeSens?: number;
		voice?: boolean;
		nightMode: 'dim' | 'off';
		readOnly: boolean;
		wischen?: boolean;
		wischAnsicht?: 'karussell' | 'kacheln' | 'beides';
		updateHinweis?: boolean;
		updatePin?: boolean;
		sprache?: '' | 'de' | 'en';
		menu: string;
		menuPos: 'unten' | 'oben' | 'links' | 'rechts';
		menuShow: 'tippen' | 'immer';
		chargeSwitch?: string;
		chargeMin?: number;
		chargeMax?: number;
		auto?: { e: string; n: string }[];
	};
	type AppReport = { version: string; versionCode: number; model: string; android: string; battery: number; charging: boolean; screenOff: boolean; light?: boolean; proximity?: boolean; camera?: boolean; mic?: boolean; handy?: boolean };
	type Dev = {
		id: string;
		name: string;
		config: Cfg;
		what: string;
		handy?: boolean;
		ip: string;
		lastSeen: number;
		online: boolean;
		showing: { page: string; mode: string; w: number; h: number; fullscreen: boolean; app: AppReport | null } | null;
	};
	let {
		device,
		pages,
		latest,
		origin,
		menus = [],
		haEntities = null,
		pinGesetzt = false
	}: {
		device: Dev;
		pages: { slug: string; title: string; klasse?: string }[];
		latest: { versionCode: number; versionName: string } | null;
		origin: string;
		menus?: { id: string; name: string }[];
		haEntities?: Record<string, string> | null;
		pinGesetzt?: boolean;
	} = $props();
	let app = $derived(device.showing?.app ?? null);
	let canUpdate = $derived(!!app && !!latest && latest.versionCode > app.versionCode);

	// Server-Stand, lokal sofort überschreibbar (nächste Aktualisierung gleicht wieder ab)
	let cfg = $derived(device.config);
	let err = $state('');
	let sent = $state('');

	async function patch(body: { name?: string; config?: Partial<Cfg> }) {
		if (body.config) cfg = { ...cfg, ...body.config };
		err = '';
		try {
			const r = await fetch(`/api/devices/${device.id}`, {
				method: tr('PATCH'),
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify(body)
			});
			if (!r.ok) err = tr('Speichern fehlgeschlagen');
		} catch {
			err = tr('Speichern fehlgeschlagen');
		}
	}
	const SENT = {
		identify: tr('Name wird auf dem Tablet angezeigt'),
		reload: tr('Tablet lädt neu'),
		update: tr('Update startet – am Tablet „Installieren“ antippen'),
		allowScreenOff: tr('Am Tablet erscheint die Abfrage „Geräteadministrator aktivieren“'),
		screenOff: tr('Bildschirm wird ausgeschaltet'),
		screenOn: tr('Bildschirm wird eingeschaltet')
	};
	async function cmd(type: keyof typeof SENT) {
		await fetch(`/api/devices/${device.id}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ type }) });
		sent = SENT[type];
		setTimeout(() => (sent = ''), 4000);
	}

	const title = (s: string) => pages.find((p) => p.slug === s)?.title ?? s;
	const MIN = [1, 2, 5, 10, 15, 30, 60];
	function ago(t: number) {
		const m = Math.round((Date.now() - t) / 60_000);
		if (m < 1) return tr('gerade eben');
		if (m < 60) return tr('vor {m} Min', { m });
		const h = Math.round(m / 60);
		return h < 48 ? tr('vor {h} Std', { h }) : tr('vor {p0} Tagen', { p0: Math.round(h / 24) });
	}
	let extra = $derived(pages.filter((p) => p.slug !== cfg.page));
	let status = $derived.by(() => {
		if (!device.online) return tr('offline · zuletzt {p0}', { p0: ago(device.lastSeen) });
		const s = device.showing;
		if (!s) return 'online';
		const what = s.mode === 'nacht' ? tr('Nachtmodus') : s.mode === 'schoner' ? tr('Bildschirmschoner') : tr('zeigt „{p0}“', { p0: title(s.page) });
		return ['online', what, s.w ? `${s.w}×${s.h}` : '', s.fullscreen ? tr('Vollbild') : ''].filter(Boolean).join(' · ');
	});
	const SEL = 'rounded-xl border-white/15 bg-[var(--vc-surface)] py-2 text-ink';
</script>

<article class="rounded-3xl border border-white/10 bg-white/[.04]">
	<header class="flex flex-wrap items-start gap-3 border-b border-white/10 px-5 py-4">
		<span class="mt-3 h-3 w-3 shrink-0 rounded-full {device.online ? 'bg-mint shadow-[0_0_12px_#8ff0c4]' : 'bg-white/25'}" aria-hidden="true"></span>
		<div class="min-w-0 flex-1">
			<input
				value={device.name}
				aria-label={tr('Name des Tablets')}
				maxlength="40"
				onchange={(e) => patch({ name: e.currentTarget.value })}
				class="w-full max-w-sm rounded-lg border-transparent bg-transparent px-1.5 py-1 text-xl font-semibold text-ink hover:border-white/15 focus:border-white/25"
			/>
			<div class="px-1.5 text-sm {device.online ? 'text-mint' : 'text-muted'}">{status}</div>
			<div class="truncate px-1.5 text-xs text-muted">{[device.what, device.ip].filter(Boolean).join(' · ')}</div>
		</div>
		<div class="flex flex-wrap gap-2">
			<button onclick={() => cmd('identify')} disabled={!device.online} class="rounded-xl bg-white/10 px-3.5 py-2 text-sm font-medium hover:bg-white/15 disabled:opacity-40">{tr('Erkennen')}</button>
			<button onclick={() => cmd('reload')} disabled={!device.online} class="rounded-xl bg-white/10 px-3.5 py-2 text-sm font-medium hover:bg-white/15 disabled:opacity-40">{tr('Neu laden')}</button>
			<form
				method="POST"
				action="?/remove"
				use:enhance={({ cancel }) => {
					if (!confirm(tr('Tablet „{name}“ entfernen? Es zeigt danach wieder einen Kopplungscode.', { name: device.name }))) cancel();
				}}
			>
				<input type="hidden" name="id" value={device.id} />
				<button class="rounded-xl px-3.5 py-2 text-sm text-red-200 hover:bg-red-400/10">{tr('Entfernen')}</button>
			</form>
		</div>
	</header>

	<div class="grid gap-5 px-5 py-5 md:grid-cols-2">
		{#if (app?.handy || device.handy) && pages.find((p) => p.slug === cfg.page)?.klasse !== 'handy'}
			{@const handySeiten = pages.filter((p) => p.klasse === 'handy')}
			<div role="alert" class="rounded-xl bg-amber-300/15 px-4 py-3 text-sm text-ink md:col-span-2">
				<b>{tr('Handy mit Tablet-Seite:')}</b> „{title(cfg.page)}{tr('“ ist für Tablets gebaut und erscheint auf dem Handy winzig – Knöpfe sind kaum zu treffen.')}
				{#if handySeiten.length}
					<button type="button" class="ml-1 font-semibold text-glow underline" onclick={() => patch({ config: { page: handySeiten[0].slug, pages: handySeiten.slice(1).map((p) => p.slug) } })}>{tr('Handy-Seiten zuweisen (')}{handySeiten.length})</button>
				{:else}
					<a href="/admin/seiten" class="ml-1 font-semibold text-glow underline">{tr('Erst Handy-Versionen der Seiten anlegen')}</a>
				{/if}
			</div>
		{/if}
		<label class="flex flex-col gap-1.5">
			<span class="text-sm font-medium">{tr('Hauptseite')}</span>
			<select value={cfg.page} onchange={(e) => patch({ config: { page: e.currentTarget.value, pages: cfg.pages.filter((s) => s !== e.currentTarget.value) } })} class={SEL}>
				{#each pages as p (p.slug)}<option value={p.slug}>{p.title}</option>{/each}
			</select>
		</label>

		<label class="flex flex-col gap-1.5">
			<span class="text-sm font-medium">{tr('Zurück zur Hauptseite nach')}</span>
			<select value={String(cfg.backAfter)} onchange={(e) => patch({ config: { backAfter: Number(e.currentTarget.value) } })} class={SEL}>
				<option value="0">{tr('nie')}</option>
				{#each MIN as m (m)}<option value={String(m)}>{m} {tr('Min ohne Berührung')}</option>{/each}
			</select>
		</label>

		<fieldset class="md:col-span-2">
			<legend class="mb-1.5 text-sm font-medium">{tr('Weitere Seiten zum Umschalten')}</legend>
			<div class="flex flex-wrap gap-2">
				{#if pages.some((p) => p.slug === cfg.page)}
					<!-- Hauptseite ist immer dabei – fest angehakt, damit sie nicht „fehlt“ -->
					<span class="cursor-default rounded-full border border-glow/40 bg-glow/10 px-4 py-1.5 text-sm font-medium text-glow/80" title={tr('Die Hauptseite gehört immer dazu – ändern über „Hauptseite“ oben')}>
						✓ {pages.find((p) => p.slug === cfg.page)?.title} <span class="font-normal opacity-75">{tr('· Hauptseite')}</span>
					</span>
				{/if}
				{#each extra as p (p.slug)}
					{@const on = cfg.pages.includes(p.slug)}
					<button
						type="button"
						aria-pressed={on}
						onclick={() => patch({ config: { pages: on ? cfg.pages.filter((s) => s !== p.slug) : [...cfg.pages, p.slug] } })}
						class="rounded-full border px-4 py-1.5 text-sm font-medium transition-colors {on ? 'border-glow bg-glow/15 text-glow' : 'border-white/15 text-muted hover:text-ink'}"
					>
						{on ? '✓ ' : ''}{p.title}
					</button>
				{:else}
					<span class="text-sm text-muted">{tr('Keine weiteren Seiten vorhanden.')}</span>
				{/each}
			</div>
			<p class="mt-1.5 text-xs text-muted">{tr('Am Tablet erscheinen die Seiten als Knöpfe, sobald man den Bildschirm berührt.')}</p>
		</fieldset>

		<div class="flex flex-col gap-1.5">
			<span class="text-sm font-medium">{tr('Bildschirmschoner')}</span>
			<div class="flex flex-wrap gap-2">
				<select value={cfg.saver} aria-label={tr('Bildschirmschoner-Seite')} onchange={(e) => patch({ config: { saver: e.currentTarget.value, saverAfter: cfg.saverAfter || 5 } })} class="{SEL} min-w-40 flex-1">
					<option value="">{tr('Aus')}</option>
					{#each pages as p (p.slug)}<option value={p.slug}>{p.title}</option>{/each}
				</select>
				{#if cfg.saver}
					<select value={String(cfg.saverAfter || 5)} aria-label={tr('Bildschirmschoner nach')} onchange={(e) => patch({ config: { saverAfter: Number(e.currentTarget.value) } })} class={SEL}>
						{#each MIN as m (m)}<option value={String(m)}>{tr('nach')} {m} {tr('Min')}</option>{/each}
					</select>
				{/if}
			</div>
		</div>

		<div class="flex flex-col gap-1.5">
			<label class="flex items-center gap-2 text-sm font-medium">
				<input
					type="checkbox"
					checked={!!cfg.nightFrom}
					onchange={(e) => patch({ config: { nightFrom: e.currentTarget.checked ? '22:00' : '' } })}
					class="rounded border-white/30 bg-white/5 text-glow"
				/>
				{tr('Nachts abdunkeln')}
			</label>
			{#if cfg.nightFrom}
				<div class="flex flex-wrap items-center gap-2 text-sm">
					<span class="text-muted">{tr('von')}</span>
					<input type="time" value={cfg.nightFrom} aria-label={tr('Nachtmodus ab')} onchange={(e) => e.currentTarget.value && patch({ config: { nightFrom: e.currentTarget.value } })} class="{SEL} [color-scheme:dark]" />
					<span class="text-muted">{tr('bis')}</span>
					<input type="time" value={cfg.nightTo} aria-label={tr('Nachtmodus bis')} onchange={(e) => e.currentTarget.value && patch({ config: { nightTo: e.currentTarget.value } })} class="{SEL} [color-scheme:dark]" />
					<select value={String(cfg.nightDim)} aria-label={tr('Stärke der Abdunklung')} onchange={(e) => patch({ config: { nightDim: Number(e.currentTarget.value) } })} class={SEL}>
						{#each [50, 70, 85, 95, 100] as d (d)}<option value={String(d)}>{d === 100 ? 'schwarz' : tr('{d} % dunkler', { d })}</option>{/each}
					</select>
				</div>
				{#if app}
					<select value={cfg.nightMode} aria-label={tr('Nachts')} onchange={(e) => patch({ config: { nightMode: e.currentTarget.value === 'off' ? 'off' : 'dim' } })} class="{SEL} text-sm">
						<option value="dim">{tr('Bildschirm abdunkeln')}</option>
						<option value="off">{tr('Bildschirm ausschalten (Ein-Taste oder Ende der Nacht weckt)')}</option>
					</select>
				{/if}
				<p class="text-xs text-muted">
					{tr('Nach')} {cfg.saver ? Math.max(1, cfg.saverAfter) : 1} {tr('Min ohne Berührung.')}
					{app && cfg.nightMode === 'off' ? tr('Morgens schaltet die App den Bildschirm wieder ein.') : tr('Tippen weckt auf.')}
				</p>
			{/if}
		</div>

		<fieldset class="grid gap-3 md:col-span-2 md:grid-cols-3">
			<legend class="mb-1.5 text-sm font-medium">{tr('Menüleiste')}</legend>
			<select value={cfg.menu ?? ''} aria-label={tr('Menü')} onchange={(e) => patch({ config: { menu: e.currentTarget.value } })} class={SEL}>
				<option value="">{tr('Automatisch (zugewiesene Seiten)')}</option>
				{#each menus as m (m.id)}<option value={m.id}>{tr('Menü „')}{m.name}“</option>{/each}
				<option value="aus">{tr('Keine Leiste')}</option>
			</select>
			{#if cfg.menu && cfg.menu !== 'aus'}
				<select value={cfg.menuPos ?? 'unten'} aria-label={tr('Position')} onchange={(e) => patch({ config: { menuPos: e.currentTarget.value as Cfg['menuPos'] } })} class={SEL}>
					<option value="unten">{tr('unten')}</option><option value="oben">{tr('oben')}</option><option value="links">{tr('links')}</option><option value="rechts">{tr('rechts')}</option>
				</select>
				<select value={cfg.menuShow ?? 'tippen'} aria-label={tr('Sichtbarkeit')} onchange={(e) => patch({ config: { menuShow: e.currentTarget.value as Cfg['menuShow'] } })} class={SEL}>
					<option value="tippen">{tr('nach Berührung einblenden')}</option><option value="immer">{tr('immer sichtbar')}</option>
				</select>
			{/if}
			<p class="text-xs text-muted md:col-span-3">{tr('Seiten aus dem Menü (und aus Menü-Widgets auf den Seiten) darf das Tablet automatisch zeigen. Menüs gestalten:')} <a href="/admin/menues" class="text-glow underline">{tr('Verwaltung → Menüs')}</a>.</p>
		</fieldset>

		<label class="flex items-center gap-2 text-sm font-medium md:col-span-2">
			<input type="checkbox" checked={cfg.readOnly} onchange={(e) => patch({ config: { readOnly: e.currentTarget.checked } })} class="rounded border-white/30 bg-white/5 text-glow" />
			{tr('Nur anzeigen – auf diesem Tablet lässt sich nichts schalten')}
		</label>
		<label class="flex items-center gap-2 text-sm font-medium md:col-span-2">
			<input type="checkbox" checked={cfg.wischen !== false} onchange={(e) => patch({ config: { wischen: e.currentTarget.checked } })} class="rounded border-white/30 bg-white/5 text-glow" />
			{tr('Seiten per Wischen wechseln (links/rechts, mit Vorschau)')}
		</label>
		{#if cfg.wischen !== false}
			<label class="ml-6 flex flex-wrap items-center gap-2 text-sm md:col-span-2">
				{tr('Beim Wischen zeigen:')}
				<select class={SEL} value={cfg.wischAnsicht ?? 'karussell'} onchange={(e) => patch({ config: { wischAnsicht: e.currentTarget.value as 'karussell' | 'kacheln' | 'beides' } })}>
					<option value="karussell">{tr('Karussell')}</option>
					<option value="kacheln">{tr('Kachelübersicht (4×3, Seite antippen)')}</option>
					<option value="beides">{tr('Karussell mit Knopf „Alle Seiten“')}</option>
				</select>
			</label>
		{/if}
		<label class="flex items-center gap-2 text-sm font-medium md:col-span-2">
			<input type="checkbox" checked={!!cfg.updateHinweis} onchange={(e) => patch({ config: { updateHinweis: e.currentTarget.checked } })} class="rounded border-white/30 bg-white/5 text-glow" />
			{tr('Updates am Tablet anbieten – Schild „Update verfügbar“ oben rechts, Update per Tippen starten')}
		</label>
		{#if cfg.updateHinweis}
			<label class="ml-6 flex items-center gap-2 text-sm md:col-span-2">
				<input type="checkbox" checked={!!cfg.updatePin} onchange={(e) => patch({ config: { updatePin: e.currentTarget.checked } })} class="rounded border-white/30 bg-white/5 text-glow" />
				{tr('Dafür die Schalt-PIN verlangen')}
				{#if !pinGesetzt}<a href="/admin/sicherheit" class="text-xs text-glow underline">{tr('(noch keine PIN gesetzt)')}</a>{/if}
			</label>
		{/if}
		<label class="flex flex-wrap items-center gap-2 text-sm font-medium md:col-span-2">
			{tr('Sprache')}
			<select class="rounded-xl border-[var(--vc-line)] bg-[var(--vc-surface)] py-1.5 text-sm" value={cfg.sprache ?? ''} onchange={(e) => patch({ config: { sprache: e.currentTarget.value as '' | 'de' | 'en' } })}>
				<option value="">{tr('Wie die Installation (Verwaltung → Design)')}</option>
				<option value="de">{tr('Deutsch')}</option>
				<option value="en">{tr('English')}</option>
			</select>
		</label>
		{#if !app}
			<label class="flex items-center gap-2 text-sm font-medium md:col-span-2">
				<input type="checkbox" checked={cfg.fullscreen} onchange={(e) => patch({ config: { fullscreen: e.currentTarget.checked } })} class="rounded border-white/30 bg-white/5 text-glow" />
				{tr('Vollbild beim ersten Tippen (blendet Browserleiste aus)')}
			</label>
		{/if}
	</div>

	{#if app}
		<section class="grid gap-4 border-t border-white/10 px-5 py-5 md:grid-cols-2" aria-label={tr('ViuCore-App')}>
			<div class="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm md:col-span-2">
				<span class="rounded-full bg-glow/15 px-3 py-1 font-semibold text-glow">{tr('ViuCore-App')} {app.version}</span>
				<span class="text-muted">{app.model} {tr('· Android')} {app.android}{app.handy ? tr(' · Handy') : ''}</span>
				{#if app.handy}<span class="block text-xs text-muted">{tr('Android-Widgets zeigen Geräte von den Seiten dieses Handys.')}</span>{/if}
				{#if app.battery >= 0}
					<span class={app.battery < 20 && !app.charging ? 'text-red-200' : 'text-mint'}>{tr('Akku')} {app.battery} %{app.charging ? tr(' · lädt') : ''}</span>
				{/if}
				{#if canUpdate}
					<button onclick={() => cmd('update')} disabled={!device.online} class="ml-auto rounded-xl bg-glow px-3.5 py-2 text-sm font-semibold text-night disabled:opacity-40">
						{tr('Update auf')} {latest?.versionName}
					</button>
				{/if}
			</div>
			<label class="flex flex-col gap-1.5">
				<span class="text-sm font-medium">{tr('Helligkeit tagsüber')}</span>
				<select value={String(cfg.brightness)} onchange={(e) => patch({ config: { brightness: Number(e.currentTarget.value) } })} class={SEL}>
					<option value="0">{tr('wie im Tablet eingestellt')}</option>
					{#each [10, 20, 30, 40, 50, 60, 70, 80, 90, 100] as b (b)}<option value={String(b)}>{b} %</option>{/each}
				</select>
			</label>
			{#if app.light}
				<label class="flex min-h-11 items-center gap-3 text-sm">
					<input type="checkbox" class="h-5 w-5 rounded border-white/30 bg-white/5 text-glow" checked={cfg.autoBright} onchange={(e) => patch({ config: { autoBright: e.currentTarget.checked } })} />
					{tr('Automatisch nach Umgebungslicht')}{cfg.brightness > 0 ? tr(' (höchstens {brightness} %)', { brightness: cfg.brightness }) : ''}
				</label>
			{/if}
			{#if app.mic}
				<label class="flex min-h-11 items-center gap-3 text-sm">
					<input type="checkbox" class="h-5 w-5 rounded border-white/30 bg-white/5 text-glow" checked={cfg.voice === true} onchange={(e) => patch({ config: { voice: e.currentTarget.checked } })} />
					{tr('Sprachsteuerung mit Aktivierungswort')}
				</label>
				{#if cfg.voice}<p class="text-xs text-muted">{tr('Das Mikrofon geht an ViuCore und weiter an die Sprach-Pipeline von Home Assistant (Aktivierungswort z. B. „Okay Nabu“). Dafür braucht HA ein Aktivierungswort (openWakeWord) und eine Spracherkennung (z. B. Home Assistant Cloud). Beim ersten Mal fragt das Tablet nach der Mikrofon-Erlaubnis.')}</p>{/if}
			{/if}
			<fieldset class="flex flex-col gap-2 rounded-xl bg-white/5 p-3">
				<legend class="sr-only">{tr('Akku-Schonung')}</legend>
				<span class="text-sm font-medium">{tr('Akku-Schonung über eine Steckdose')}</span>
				<p class="text-xs text-muted">{tr('Das Ladegerät hängt an einer schaltbaren Steckdose in Home Assistant. ViuCore lädt bis zur Obergrenze, schaltet dann ab und ab der Untergrenze wieder ein – Akkus im Dauerbetrieb blähen sich sonst auf. Ist das Tablet offline, wird zur Sicherheit geladen.')}</p>
				<EntityPicker value={cfg.chargeSwitch ?? ''} domains={['switch']} onpick={(id) => patch({ config: { chargeSwitch: id } })} />
				{#if cfg.chargeSwitch}
					<div class="flex flex-wrap items-center gap-3 text-sm">
						<label class="flex items-center gap-2">{tr('laden ab')} <input type="number" min="5" max="90" value={cfg.chargeMin ?? 20} onchange={(e) => patch({ config: { chargeMin: Number(e.currentTarget.value), chargeMax: cfg.chargeMax ?? 80 } })} class="{SEL} w-20" aria-label={tr('Untergrenze in Prozent')} /> %</label>
						<label class="flex items-center gap-2">{tr('bis')} <input type="number" min="15" max="100" value={cfg.chargeMax ?? 80} onchange={(e) => patch({ config: { chargeMin: cfg.chargeMin ?? 20, chargeMax: Number(e.currentTarget.value) } })} class="{SEL} w-20" aria-label={tr('Obergrenze in Prozent')} /> %</label>
						<button type="button" class="text-xs text-glow underline" onclick={() => patch({ config: { chargeSwitch: '' } })}>{tr('Akku-Schonung aus')}</button>
					</div>
					{#if app.battery >= 0}<p class="text-xs text-muted">{tr('Jetzt:')} {app.battery} %{app.charging ? tr(' · lädt') : tr(' · lädt nicht')}</p>{/if}
				{/if}
			</fieldset>
			{#if app.proximity || app.camera}
				<label class="flex flex-col gap-1.5">
					<span class="text-sm font-medium">{tr('Aufwecken, wenn jemand davorsteht')}</span>
					<select value={cfg.wakeMotion ?? 'aus'} onchange={(e) => patch({ config: { wakeMotion: e.currentTarget.value as 'aus' } })} class={SEL}>
						<option value="aus">{tr('Aus – nur Tippen weckt auf')}</option>
						{#if app.proximity}<option value="nah">{tr('Annäherungssensor')}</option>{/if}
						{#if app.camera}<option value="kamera">{tr('Kamera (Bewegung)')}</option>{/if}
					</select>
				</label>
				{#if cfg.wakeMotion === 'kamera'}
					<label class="flex flex-col gap-1.5">
						<span class="text-sm font-medium">{tr('Empfindlichkeit')}</span>
						<select value={String(cfg.wakeSens ?? 2)} onchange={(e) => patch({ config: { wakeSens: Number(e.currentTarget.value) } })} class={SEL}>
							<option value="1">{tr('gering – nur deutliche Bewegung')}</option>
							<option value="2">{tr('mittel')}</option>
							<option value="3">{tr('hoch – auch kleine Bewegungen')}</option>
						</select>
					</label>
					<p class="text-xs text-muted">{tr('Die Kamera vergleicht nur grobe Helligkeitsmuster direkt auf dem Tablet – es werden keine Bilder gespeichert oder verschickt. Beim ersten Mal fragt das Tablet nach der Kamera-Erlaubnis. Ist der Bildschirm ganz aus (Geräteadministrator), schläft auch die Kamera.')}</p>
				{/if}
			{/if}
			<div class="flex flex-col gap-1.5">
				<span class="text-sm font-medium">{tr('Bildschirm')}</span>
				<div class="flex flex-wrap gap-2">
					<button onclick={() => cmd('screenOff')} disabled={!device.online} class="rounded-xl bg-white/10 px-3.5 py-2 text-sm font-medium hover:bg-white/15 disabled:opacity-40">{tr('Ausschalten')}</button>
					<button onclick={() => cmd('screenOn')} disabled={!device.online} class="rounded-xl bg-white/10 px-3.5 py-2 text-sm font-medium hover:bg-white/15 disabled:opacity-40">{tr('Einschalten')}</button>
				</div>
				{#if !app.screenOff}
					<p class="text-xs text-muted">
						{tr('Wirklich ausschalten braucht einmalig die Erlaubnis am Tablet.')}
						<button onclick={() => cmd('allowScreenOff')} disabled={!device.online} class="font-semibold text-glow underline disabled:opacity-40">{tr('Erlaubnis anfragen')}</button>
						{tr('– bis dahin wird der Bildschirm nur schwarz.')}
					</p>
				{/if}
			</div>
		</section>
	{:else}
		<p class="border-t border-white/10 px-5 py-3 text-xs text-muted">
			{tr('Mit der ViuCore-App geht mehr: Bildschirm nachts wirklich aus, Helligkeit, Autostart. Am Tablet öffnen:')} <span class="font-mono text-glow">{origin}{tr('/app')}</span>
		</p>
	{/if}

	{#if app?.handy || device.handy || cfg.auto?.length}
		<AutoBereich liste={cfg.auto ?? []} readOnly={cfg.readOnly} onsave={(l) => patch({ config: { auto: l } })} />
	{/if}

	{#if err || sent}
		<p role="status" class="px-5 pb-4 text-sm {err ? 'text-red-200' : 'text-mint'}">{err || sent}</p>
	{/if}
</article>
