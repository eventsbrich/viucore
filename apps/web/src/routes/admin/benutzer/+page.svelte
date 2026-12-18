<script lang="ts">
	import { t as tr } from '#lib/i18n.svelte.ts';
	import { enhance } from '$app/forms';
	import type { PageProps } from './$types';
	import Head from '#lib/admin/Head.svelte';
	import UserCard from './UserCard.svelte';
	import { ROLES, DEVICE_ROLE } from '#lib/roles.ts';
	import { PANEL, FIELD, SELECT, BTN, BTN_PRIMARY, LABEL, LABEL_TEXT, HINT } from '#lib/admin/ui.ts';

	let { data, form }: PageProps = $props();
	let name = $state('');
	let role = $state('bewohner');
	let email = $state('');
	let pw = $state('');
	let showPw = $state(false);

	// Zufälliges, gut lesbares Passwort (ohne verwechselbare Zeichen)
	function generate() {
		const abc = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
		const a = crypto.getRandomValues(new Uint32Array(14));
		pw = Array.from(a, (n) => abc[n % abc.length]).join('').replace(/(.{4})(?=.)/g, '$1-');
		showPw = true;
	}

	// Wer darf was: ✓ ja, – nein, ◐ eingeschränkt
	const MATRIX: [string, string, string, string, string][] = [
		[tr('Seiten ansehen und Geräte schalten'), '✓', '✓', '✓', '◐'],
		[tr('Seiten gestalten'), '✓', '✓', '–', '–'],
		[tr('Design und Bildschirmgrößen'), '✓', '✓', '–', '–'],
		[tr('Feedback und Wünsche'), '✓', '✓', '–', '–'],
		[tr('Tablets verwalten'), '✓', '–', '–', '–'],
		[tr('Benutzer, Home Assistant, E-Mail'), '✓', '–', '–', '–'],
		[tr('Fernzugriff, Sicherung, System'), '✓', '–', '–', '–']
	];
	let createMsg = $derived(form && form.scope === 'create' ? form : null);
	const msgFor = (id: string) => (form && form.scope === id ? (form as { ok?: string; error?: string }) : null);
</script>

<Head title={tr('Benutzer & Rollen')} desc="Wer sich anmelden darf – und was er dann darf. Tablets melden sich ohne Passwort über ihren Kopplungscode an." />

<section class="{PANEL} mb-6 p-5 sm:p-6" aria-labelledby="h-new">
	<h2 id="h-new" class="text-lg font-semibold">{tr('Neues Konto')}</h2>
	{#if createMsg?.error}<p role="alert" class="mt-3 rounded-xl bg-red-400/10 px-3 py-2 text-sm text-red-100">{tr(createMsg.error ?? '')}</p>{/if}
	{#if createMsg?.ok}<p role="status" class="mt-3 rounded-xl bg-mint/10 px-3 py-2 text-sm text-mint">{createMsg.ok}</p>{/if}
	<form
		method="POST"
		action="?/create"
		use:enhance={() =>
			({ result, update }) => {
				if (result.type === 'success') {
					name = '';
					email = '';
					pw = '';
					showPw = false;
				}
				return update({ reset: false });
			}}
		class="mt-4 grid gap-4 sm:grid-cols-2"
	>
		<label class={LABEL}>
			<span class={LABEL_TEXT}>{tr('Benutzername')}</span>
			<input name="name" bind:value={name} required minlength="2" maxlength="32" autocomplete="off" placeholder={tr('z. B. bine')} class={FIELD} />
		</label>
		<label class={LABEL}>
			<span class={LABEL_TEXT}>{tr('Rolle')}</span>
			<select name="role" bind:value={role} class={SELECT}>
				{#each Object.entries(ROLES) as [k, r] (k)}<option value={k}>{tr(r.label ?? '')}</option>{/each}
			</select>
			<span class={HINT}>{tr(ROLES[role as keyof typeof ROLES]?.desc ?? '')}</span>
		</label>
		<label class={LABEL}>
			<span class={LABEL_TEXT}>{tr('E-Mail')} <span class="font-normal text-muted">{tr('(optional)')}</span></span>
			<input name="email" type="email" bind:value={email} autocomplete="off" placeholder={tr('name@beispiel.de')} class={FIELD} />
		</label>
		<div class={LABEL}>
			<label for="new-pw" class={LABEL_TEXT}>{tr('Passwort')}</label>
			<div class="flex gap-2">
				<input id="new-pw" name="pw" type={showPw ? 'text' : 'password'} bind:value={pw} required minlength="8" autocomplete="new-password" placeholder={tr('mindestens 8 Zeichen')} class="{FIELD} min-w-0 flex-1 font-mono" />
				<button type="button" onclick={generate} class={BTN}>{tr('Erzeugen')}</button>
			</div>
			{#if showPw && pw}<span class={HINT}>{tr('Passwort jetzt notieren oder weitergeben – es wird später nicht mehr angezeigt.')}</span>{/if}
		</div>
		<div class="sm:col-span-2"><button class={BTN_PRIMARY}>{tr('Konto anlegen')}</button></div>
	</form>
</section>

<section class="{PANEL} mb-6 p-5 sm:p-6" aria-labelledby="h-zf">
	<div class="flex flex-wrap items-center justify-between gap-3">
		<div class="min-w-0 flex-1">
			<h2 id="h-zf" class="text-lg font-semibold">{tr('Zwei-Faktor-Anmeldung')}</h2>
			<p class="{HINT} mt-1">{tr('Jeder kann sie unter')} <a href="/konto#zwei-faktor" class="underline">{tr('Mein Konto')}</a> {tr('einrichten.')} {data.users.filter((u) => u.zf).length} {tr('von')} {data.users.length} {tr('Konten nutzen sie')}{data.users.some((u) => u.role === 'admin' && !u.zf) ? tr(' – Admins ohne: ') + data.users.filter((u) => u.role === 'admin' && !u.zf).map((u) => u.name).join(', ') : ''}.</p>
		</div>
		<form method="POST" action="?/zfPflicht" use:enhance={() => ({ update }) => update({ reset: false })}>
			<input type="hidden" name="an" value={data.zfPflicht ? 'nein' : 'ja'} />
			<button class={data.zfPflicht ? BTN : BTN_PRIMARY}>{data.zfPflicht ? tr('Pflicht für Admins aufheben') : tr('Für Admins zur Pflicht machen')}</button>
		</form>
	</div>
	{#if data.zfPflicht}<p class="mt-3 rounded-xl bg-mint/10 px-3 py-2 text-sm text-mint">{tr('Pflicht für Admins ist an: Admins ohne zweiten Faktor müssen ihn nach der Anmeldung zuerst einrichten.')}</p>{/if}
	{#if msgFor('zf')?.error}<p role="alert" class="mt-3 rounded-xl bg-red-400/10 px-3 py-2 text-sm text-red-100">{tr(msgFor('zf')?.error ?? '')}</p>{/if}
	{#if msgFor('zf')?.ok}<p role="status" class="mt-3 rounded-xl bg-mint/10 px-3 py-2 text-sm text-mint">{msgFor('zf')?.ok}</p>{/if}
</section>

<section class="mb-8 grid gap-3" aria-label={tr('Konten')}>
	{#each data.users as u (u.id)}
		<UserCard {u} me={u.id === data.me} msg={msgFor(u.id)} />
	{/each}
</section>

<section class="{PANEL} overflow-x-auto p-5 sm:p-6" aria-labelledby="h-roles">
	<h2 id="h-roles" class="text-lg font-semibold">{tr('Wer darf was?')}</h2>
	<table class="mt-4 w-full min-w-[560px] text-sm">
		<thead>
			<tr class="text-left text-muted">
				<th scope="col" class="py-2 pr-3 font-medium">{tr('Bereich')}</th>
				<th scope="col" class="px-2 py-2 text-center font-medium">{tr(ROLES.admin.label ?? '')}</th>
				<th scope="col" class="px-2 py-2 text-center font-medium">{tr(ROLES.bearbeiter.label ?? '')}</th>
				<th scope="col" class="px-2 py-2 text-center font-medium">{tr(ROLES.bewohner.label ?? '')}</th>
				<th scope="col" class="px-2 py-2 text-center font-medium">{tr(DEVICE_ROLE.label ?? '')}</th>
			</tr>
		</thead>
		<tbody class="divide-y divide-white/[.07]">
			{#each MATRIX as [area, ...cells] (area)}
				<tr>
					<th scope="row" class="py-2.5 pr-3 text-left font-normal">{area}</th>
					{#each cells as c, i (i)}
						<td class="px-2 py-2.5 text-center {c === '✓' ? 'text-mint' : c === '◐' ? 'text-glow' : 'text-white/30'}" aria-label={c === '✓' ? 'ja' : c === '◐' ? tr('eingeschränkt') : 'nein'}>{c}</td>
					{/each}
				</tr>
			{/each}
		</tbody>
	</table>
	<p class="mt-4 {HINT}">{tr('◐ Tablets sehen nur ihre zugewiesenen Seiten und schalten nur Geräte darauf; pro Tablet lässt sich „nur anzeigen“ einstellen.')} {tr(DEVICE_ROLE.desc ?? '')}</p>
</section>
