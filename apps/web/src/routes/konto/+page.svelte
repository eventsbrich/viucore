<script lang="ts">
	import { t as tr } from '#lib/i18n.svelte.ts';
	import { enhance } from '$app/forms';
	import type { PageProps } from './$types';
	import { ROLES, isRole, canEdit } from '#lib/roles.ts';
	import { PANEL, FIELD, BTN, BTN_PRIMARY, LABEL, LABEL_TEXT } from '#lib/admin/ui.ts';

	let { data, form }: PageProps = $props();
	// svelte-ignore state_referenced_locally
	let email = $state(data.me.email);
	let old = $state('');
	let pw = $state('');
	const msg = (s: string) => (form && form.scope === s ? (form as { ok?: string; error?: string }) : null);
	const zeit = (t: number) => new Date(t).toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short' });
	/** Grobe Gerätebeschreibung aus dem User-Agent */
	function geraet(ua: string): string {
		if (!ua) return tr('Unbekanntes Gerät (Anmeldung vor 0.79)');
		const sys = /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Android/.test(ua) ? tr('Android') : /Windows/.test(ua) ? tr('Windows') : /Mac OS X/.test(ua) ? tr('Mac') : /Linux/.test(ua) ? tr('Linux') : tr('Gerät');
		const br = /ViuCoreDisplay/.test(ua) ? tr('ViuCore-App') : /Edg\//.test(ua) ? tr('Edge') : /Firefox\//.test(ua) ? tr('Firefox') : /Chrome\//.test(ua) ? tr('Chrome') : /Safari\//.test(ua) ? tr('Safari') : tr('Browser');
		return `${br} auf ${sys}`;
	}
	let zfCodes = $derived(form && form.scope === 'zf' && 'codes' in form ? (form.codes as string[]) : null);
	const keep = () =>({ update }: { update: (o?: { reset?: boolean }) => Promise<void> }) => update({ reset: false });
</script>

<svelte:head><title>{tr('Mein Konto – ViuCore')}</title></svelte:head>

<main class="min-h-screen bg-[var(--vc-bg)] px-5 py-10 text-ink">
	<div class="mx-auto grid max-w-xl gap-5">
		<header class="flex flex-wrap items-center justify-between gap-3">
			<div>
				<h1 class="text-3xl font-semibold tracking-tight">{tr('Mein Konto')}</h1>
				<p class="text-muted">{data.me.name} · {isRole(data.me.role) ? ROLES[data.me.role].label : data.me.role}</p>
			</div>
			<nav class="flex gap-2">
				<a href="/" class={BTN}>{tr('Zur Ansicht')}</a>
				{#if canEdit(data.me.role)}<a href="/admin" class={BTN}>{tr('Verwaltung')}</a>{/if}
			</nav>
		</header>

		{#snippet note(m: { ok?: string; error?: string } | null)}
			{#if m?.error}<p role="alert" class="rounded-xl bg-red-400/10 px-3 py-2 text-sm text-red-100">{tr(m.error ?? '')}</p>{/if}
			{#if m?.ok}<p role="status" class="rounded-xl bg-mint/10 px-3 py-2 text-sm text-mint">{m.ok}</p>{/if}
		{/snippet}

		<form method="POST" action="?/email" use:enhance={keep} class="{PANEL} grid gap-3 p-5">
			<h2 class="text-lg font-semibold">{tr('E-Mail')}</h2>
			{@render note(msg('email'))}
			<label class={LABEL}>
				<span class={LABEL_TEXT}>{tr('Für Benachrichtigungen und „Passwort vergessen“')}</span>
				<input name="email" type="email" bind:value={email} placeholder={tr('name@beispiel.de')} class={FIELD} autocomplete="email" />
			</label>
			<div><button class={BTN_PRIMARY}>{tr('Speichern')}</button></div>
		</form>

		<form method="POST" action="?/password" use:enhance={() => ({ update }) => { old = ''; pw = ''; return update({ reset: false }); }} class="{PANEL} grid gap-3 p-5">
			<h2 class="text-lg font-semibold">{tr('Passwort ändern')}</h2>
			{@render note(msg('pw'))}
			<label class={LABEL}>
				<span class={LABEL_TEXT}>{tr('Bisheriges Passwort')}</span>
				<input name="old" type="password" bind:value={old} required autocomplete="current-password" class={FIELD} />
			</label>
			<label class={LABEL}>
				<span class={LABEL_TEXT}>{tr('Neues Passwort')}</span>
				<input name="pw" type="password" bind:value={pw} required minlength="8" autocomplete="new-password" placeholder={tr('mindestens 8 Zeichen')} class={FIELD} />
			</label>
			<div><button class={BTN_PRIMARY}>{tr('Passwort ändern')}</button></div>
		</form>

		<section id="zwei-faktor" class="{PANEL} grid gap-3 p-5">
			<div class="flex flex-wrap items-center justify-between gap-2">
				<h2 class="text-lg font-semibold">{tr('Zwei-Faktor-Anmeldung')}</h2>
				<span class="rounded-full px-2.5 py-0.5 text-xs font-medium {data.zf.aktiv ? 'bg-mint/15 text-mint' : 'bg-white/[.07] text-muted'}">{data.zf.aktiv ? 'aktiv' : 'aus'}</span>
			</div>
			{#if data.zf.hinweis || (data.zf.pflicht && !data.zf.aktiv)}
				<p role="alert" class="rounded-xl bg-amber-300/15 px-3 py-2 text-sm text-ink">{tr('Für Admins ist die Zwei-Faktor-Anmeldung Pflicht. Bitte jetzt einrichten – bis dahin ist nur diese Seite erreichbar.')}</p>
			{/if}
			{@render note(msg('zf'))}
			{#if zfCodes}
				<div class="grid gap-3 rounded-xl border border-glow/40 bg-glow/[.06] p-4">
					<p class="text-sm font-semibold">{tr('Wiederherstellungscodes – nur jetzt sichtbar')}</p>
					<p class="text-sm text-muted">{tr('Ausdrucken oder im Passwort-Manager speichern. Jeder Code gilt einmal, falls das Handy fehlt.')}</p>
					<ol class="grid grid-cols-2 gap-x-6 gap-y-1 font-mono text-sm">{#each zfCodes as c (c)}<li>{c}</li>{/each}</ol>
					<div><button type="button" class={BTN} onclick={() => navigator.clipboard?.writeText(zfCodes!.join('\n'))}>{tr('Kopieren')}</button></div>
				</div>
			{/if}
			{#if data.zf.aktiv}
				<p class="text-sm text-muted">{tr('Bei jeder Anmeldung fragt ViuCore zusätzlich nach dem Code aus deiner Authenticator-App. Noch')} {data.zf.restcodes} {tr('Wiederherstellungscode')}{data.zf.restcodes === 1 ? '' : 's'} {tr('übrig.')}</p>
				<form method="POST" action="?/zfCodes" use:enhance={keep} class="flex flex-wrap items-end gap-2">
					<input name="pw" type="password" required autocomplete="current-password" placeholder={tr('Passwort zur Bestätigung')} class="{FIELD} min-w-56 flex-1" />
					<button class={BTN}>{tr('Neue Wiederherstellungscodes')}</button>
					{#if !data.zf.pflicht}<button formaction="?/zfAus" class="rounded-xl px-3.5 py-2 text-sm text-red-200 hover:bg-red-400/10">{tr('Ausschalten')}</button>{/if}
				</form>
			{:else if data.zf.einrichtung}
				<ol class="grid list-decimal gap-1 pl-5 text-sm text-muted">
					<li>{tr('Authenticator-App öffnen (z. B. Google oder Microsoft Authenticator, Aegis, 1Password, Bitwarden).')}</li>
					<li>{tr('QR-Code scannen – oder den Schlüssel von Hand eintragen.')}</li>
					<li>{tr('Den 6-stelligen Code aus der App hier eingeben.')}</li>
				</ol>
				<div class="flex flex-wrap items-center gap-5">
					<div class="size-44 flex-none overflow-hidden rounded-xl bg-white p-1">{@html data.zf.einrichtung.qr}</div>
					<div class="min-w-0 flex-1">
						<p class="text-xs text-muted">{tr('Schlüssel')}</p>
						<p class="font-mono text-sm break-all select-all">{data.zf.einrichtung.geheimnis}</p>
					</div>
				</div>
				<form method="POST" action="?/zfBestaetigen" use:enhance={keep} class="flex flex-wrap items-end gap-2">
					<input name="code" required autocomplete="one-time-code" inputmode="numeric" maxlength="7" placeholder="123456" class="{FIELD} w-40 text-center font-mono text-lg tracking-[.2em]" />
					<button class={BTN_PRIMARY}>{tr('Bestätigen')}</button>
					<button formaction="?/zfAbbrechen" formnovalidate class={BTN}>{tr('Abbrechen')}</button>
				</form>
			{:else}
				<p class="text-sm text-muted">{tr('Schützt dein Konto, falls jemand dein Passwort kennt: Zur Anmeldung braucht es zusätzlich einen Code aus einer Authenticator-App auf deinem Handy.')}</p>
				<form method="POST" action="?/zfStart" use:enhance={keep}><button class={BTN_PRIMARY}>{tr('Einrichten')}</button></form>
			{/if}
		</section>

		<div class="{PANEL} grid gap-3 p-5">
			<h2 class="text-lg font-semibold">{tr('Anmeldungen')}</h2>
			{@render note(msg('others'))}
			<p class="text-sm text-muted">{tr('Du bist auf')} {data.me.sessions} {data.me.sessions === 1 ? tr('Gerät') : tr('Geräten')} {tr('angemeldet.')}{data.me.role === 'admin' ? tr(' Als Admin wirst du nach 30 Tagen ohne Nutzung automatisch abgemeldet.') : ''}</p>
			<ul class="grid gap-2">
				{#each data.sitzungen as s (s.kennung)}
					<li class="flex flex-wrap items-center gap-3 rounded-xl border border-[var(--vc-line)] px-3 py-2.5 text-sm">
						<div class="min-w-0 flex-1">
							<p class="font-medium">{geraet(s.agent)}{#if s.aktuell}<span class="ml-2 rounded-full bg-mint/15 px-2 py-0.5 text-xs text-mint">{tr('dieses Gerät')}</span>{/if}</p>
							<p class="text-xs text-muted">{s.ip || tr('Adresse unbekannt')} {tr('· zuletzt')} {s.lastSeen ? zeit(s.lastSeen) : '–'}{s.created ? tr(' · angemeldet ') + zeit(s.created) : ''}</p>
						</div>
						{#if !s.aktuell}
							<form method="POST" action="?/sitzungEnde" use:enhance={keep}><input type="hidden" name="kennung" value={s.kennung} /><button class="rounded-xl px-3 py-1.5 text-sm text-red-200 hover:bg-red-400/10">{tr('Abmelden')}</button></form>
						{/if}
					</li>
				{/each}
			</ul>
			<div class="flex flex-wrap gap-2">
				<form method="POST" action="?/others" use:enhance={keep}><button class={BTN} disabled={data.me.sessions <= 1}>{tr('Auf anderen Geräten abmelden')}</button></form>
				<form method="POST" action="/logout"><button class={BTN}>{tr('Hier abmelden')}</button></form>
			</div>
		</div>
	</div>
</main>
