<script lang="ts">
	import { t as tr } from '#lib/i18n.svelte.ts';
	// Kleines grünes Schild „Update verfügbar“ oben rechts im Tablet-Kiosk (/d) – nur, wenn das Tablet dafür
	// freigeschaltet ist (Verwaltung → Tablets). Tippen → Bestätigen (optional Schalt-PIN) → Fortschritt.
	// ViuCore-Updates laufen über den Update-Helfer; nach dem Neustart lädt /d über den Befehlskanal selbst neu.
	// App-Updates (APK) installiert die App-Brücke – Android fragt dann noch einmal nach („Installieren“).
	import { onMount } from 'svelte';
	import { fade } from 'svelte/transition';
	import { pinAbfrage } from '#lib/pinDialog.svelte.ts';

	type Bridge = { info(): string; update(): void };
	type HelperStatus = { state: string; text: string; version: string; at: number };
	type Stand = {
		aktiv: boolean;
		pin?: boolean;
		current?: string;
		viucore?: { version: string } | null;
		app?: { versionCode: number; versionName: string } | null;
		helper?: { present: boolean; pending: boolean; status: HelperStatus | null };
	};

	let { app = null, sichtbar = true, an = true }: { app?: Bridge | null; sichtbar?: boolean; an?: boolean } = $props();

	let stand = $state<Stand>({ aktiv: false });
	let offen = $state(false);
	let fehler = $state('');
	let busy = $state(false);
	// Nach dem Start: Fortschritt eines ViuCore-Updates bzw. Hinweis zum App-Update
	// altAt: Zeitstempel der letzten Helfer-Meldung vor dem Start – ältere Meldungen (z. B. ein früherer Fehler) zählen nicht
	let laeuft = $state<{ ziel: string; text: string; neustart: boolean; altAt: number; ende?: 'fehler' | 'zurück' } | null>(null);
	let appGestartet = $state(false);

	function appVersion(): { versionCode: number; version: string } | null {
		try {
			const i = app ? (JSON.parse(app.info()) as { versionCode?: number; version?: string }) : null;
			return i ? { versionCode: Number(i.versionCode) || 0, version: String(i.version ?? '') } : null;
		} catch {
			return null;
		}
	}
	let appIst = $derived(app ? appVersion() : null);
	let appNeu = $derived(!!appIst && !!stand.app && stand.app.versionCode > appIst.versionCode);
	let viucoreNeu = $derived(stand.aktiv && !!stand.viucore);
	let zeigen = $derived(stand.aktiv && (viucoreNeu || appNeu || !!laeuft));

	async function laden() {
		try {
			const r = await fetch('/api/device/update', { cache: 'no-store' });
			if (!r.ok) throw new Error(String(r.status));
			const s = (await r.json()) as Stand;
			stand = s;
			if (laeuft) fortschritt(s);
		} catch {
			// während des Neustarts ist ViuCore kurz nicht erreichbar
			if (laeuft && !laeuft.ende) laeuft = { ...laeuft, neustart: true, text: tr('ViuCore startet neu …') };
		}
	}

	function fortschritt(s: Stand) {
		if (!laeuft) return;
		// neue Version läuft schon → Seite neu laden (falls der Befehlskanal es nicht schon getan hat)
		if (s.current && s.current === laeuft.ziel) {
			location.reload();
			return;
		}
		const st = s.helper?.status && s.helper.status.at > laeuft.altAt ? s.helper.status : null;
		if (st?.state === 'fehler' || st?.state === 'zurück') laeuft = { ...laeuft, ende: st.state, text: st.text || tr('Das Update ist fehlgeschlagen.') };
		else if (st?.state === 'läuft' && st.text) laeuft = { ...laeuft, text: st.text };
	}

	/** POST mit PIN-Abfrage, falls das Tablet sie verlangt */
	async function senden(body: Record<string, unknown>): Promise<{ ok?: boolean; fehler?: string } | null> {
		let pin = '';
		let hinweis = '';
		for (;;) {
			const r = await fetch('/api/device/update', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...body, ...(pin ? { pin } : {}) }) });
			const j = (await r.json().catch(() => ({}))) as { ok?: boolean; fehler?: string; pin?: boolean };
			if (!j.pin) return r.ok ? j : { fehler: j.fehler ?? tr('Das Update ließ sich nicht starten.') };
			if (pin || r.status === 429) hinweis = j.fehler ?? '';
			const p = await pinAbfrage.frage(hinweis ? tr(hinweis) : '');
			if (!p) return null;
			pin = p;
		}
	}

	async function viucoreStarten() {
		if (!stand.viucore || busy) return;
		busy = true;
		fehler = '';
		try {
			const ziel = stand.viucore.version;
			const altAt = stand.helper?.status?.at ?? 0;
			const j = await senden({ art: 'viucore', version: ziel });
			if (!j) return;
			if (j.fehler) {
				fehler = tr(j.fehler);
				return;
			}
			laeuft = { ziel, text: tr('Update wird geladen …'), neustart: false, altAt };
		} catch {
			fehler = tr('ViuCore ist nicht erreichbar.');
		} finally {
			busy = false;
		}
	}

	async function appStarten() {
		if (!app || busy) return;
		busy = true;
		fehler = '';
		try {
			const j = await senden({ art: 'app' });
			if (!j) return;
			if (j.fehler) {
				fehler = tr(j.fehler);
				return;
			}
			app.update();
			appGestartet = true;
		} catch {
			fehler = tr('ViuCore ist nicht erreichbar.');
		} finally {
			busy = false;
		}
	}

	function schliessen() {
		if (laeuft && !laeuft.ende) return; // während des Updates bleibt die Anzeige stehen
		offen = false;
		laeuft = null;
		fehler = '';
		appGestartet = false;
	}

	// in der Verwaltung ein-/ausgeschaltet → gleich nachsehen
	$effect(() => {
		void an;
		laden();
	});
	onMount(() => {
		// selten nachsehen – das Update selbst prüft der Server höchstens alle 6 Stunden
		const t = setInterval(() => {
			if (!laeuft) laden();
		}, 15 * 60_000);
		return () => clearInterval(t);
	});
	// während des Updates alle 3 s Fortschritt holen
	$effect(() => {
		if (!laeuft || laeuft.ende) return;
		const t = setInterval(laden, 3000);
		return () => clearInterval(t);
	});
</script>

{#if zeigen && (sichtbar || laeuft)}
	<button
		transition:fade={{ duration: 300 }}
		type="button"
		class="schild fixed top-3 right-3 z-[25] flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[13px] font-semibold"
		onclick={() => (offen = true)}
		aria-haspopup="dialog"
	>
		<span class="punkt" aria-hidden="true"></span>
		{laeuft && !laeuft.ende ? tr('Update läuft …') : tr('Update verfügbar')}
	</button>
{/if}

{#if offen}
	<div transition:fade={{ duration: 200 }} class="fixed inset-0 z-[60] grid place-items-center bg-black/60 p-4" role="dialog" aria-modal="true" aria-labelledby="upd-titel">
		<div class="dialog w-full max-w-md rounded-3xl p-6 shadow-2xl">
			{#if laeuft}
				<p id="upd-titel" class="text-lg font-semibold">{tr('Update auf {v}', { v: laeuft.ziel })}</p>
				{#if laeuft.ende}
					<p class="mt-3 text-sm text-red-300" role="alert">{laeuft.text}</p>
					{#if laeuft.ende === 'zurück'}<p class="mt-2 text-sm text-white/60">{tr('Die bisherige Version läuft weiter.')}</p>{/if}
					<button type="button" class="mt-5 h-12 w-full rounded-2xl bg-white/[.08] font-semibold" onclick={schliessen}>{tr('Schließen')}</button>
				{:else}
					<div class="mt-4 flex items-center gap-3" role="status" aria-live="polite">
						<span class="spinner" aria-hidden="true"></span>
						<span class="text-sm text-white/80">{laeuft.text}</span>
					</div>
					<p class="mt-4 text-xs text-white/50">{tr('ViuCore startet dabei neu. Das Tablet lädt danach von selbst neu – meist nach 1–3 Minuten.')}</p>
				{/if}
			{:else if appGestartet}
				<p id="upd-titel" class="text-lg font-semibold">{tr('App-Update')}</p>
				<p class="mt-3 text-sm text-white/80">{tr('Die neue App wird geladen. Danach am Tablet „Installieren“ antippen.')}</p>
				<button type="button" class="mt-5 h-12 w-full rounded-2xl bg-white/[.08] font-semibold" onclick={schliessen}>{tr('Schließen')}</button>
			{:else}
				<p id="upd-titel" class="text-lg font-semibold">{tr('Update verfügbar')}</p>
				<div class="mt-4 space-y-3">
					{#if viucoreNeu && stand.viucore}
						<div class="zeile rounded-2xl p-4">
							<p class="text-sm text-white/60">{tr('ViuCore')}</p>
							<p class="mt-0.5 font-semibold">{stand.current} → {stand.viucore.version}</p>
							{#if stand.helper && !stand.helper.present}
								<p class="mt-2 text-xs text-amber-200">{tr('Der Update-Helfer läuft nicht – bitte in der Verwaltung unter „Updates“ nachsehen.')}</p>
							{:else}
								<p class="mt-1 text-xs text-white/50">{tr('Vorher wird automatisch gesichert. ViuCore startet neu, alle Tablets laden danach neu.')}</p>
								<button type="button" class="los mt-3 h-12 w-full rounded-2xl font-semibold disabled:opacity-40" disabled={busy} onclick={viucoreStarten}>{tr('Jetzt aktualisieren')}</button>
							{/if}
						</div>
					{/if}
					{#if appNeu && stand.app}
						<div class="zeile rounded-2xl p-4">
							<p class="text-sm text-white/60">{tr('Tablet-App')}</p>
							<p class="mt-0.5 font-semibold">{appIst?.version || '?'} → {stand.app.versionName}</p>
							<button type="button" class="los mt-3 h-12 w-full rounded-2xl font-semibold disabled:opacity-40" disabled={busy} onclick={appStarten}>{tr('App aktualisieren')}</button>
						</div>
					{/if}
				</div>
				{#if stand.pin}<p class="mt-3 text-xs text-white/50">{tr('Zum Starten ist die PIN nötig.')}</p>{/if}
				{#if fehler}<p class="mt-3 text-sm text-red-300" role="alert">{fehler}</p>{/if}
				<button type="button" class="mt-4 h-12 w-full rounded-2xl text-white/70 active:bg-white/10" onclick={schliessen}>{tr('Später')}</button>
			{/if}
		</div>
	</div>
{/if}

<style>
	/* feste Farben: liegt außerhalb der Bühne, auch im hellen Modus gleich */
	.schild {
		background: rgba(16, 64, 44, 0.88);
		color: #b9f5d8;
		border: 1px solid rgba(74, 222, 128, 0.45);
		box-shadow: 0 4px 14px -4px rgba(0, 0, 0, 0.6);
		touch-action: manipulation;
	}
	.punkt {
		width: 7px;
		height: 7px;
		border-radius: 50%;
		background: #4ade80;
		box-shadow: 0 0 6px #4ade80;
	}
	.dialog {
		background: #141924;
		color: #fff;
		border: 1px solid rgba(255, 255, 255, 0.1);
	}
	.zeile {
		background: rgba(255, 255, 255, 0.05);
		border: 1px solid rgba(255, 255, 255, 0.08);
	}
	.los {
		background: #4ade80;
		color: #06210f;
	}
	.spinner {
		width: 20px;
		height: 20px;
		border-radius: 50%;
		border: 3px solid rgba(255, 255, 255, 0.15);
		border-top-color: #4ade80;
		animation: dreh 0.9s linear infinite;
	}
	@keyframes dreh {
		to {
			transform: rotate(360deg);
		}
	}
</style>
