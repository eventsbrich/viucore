<script lang="ts">
	import { t as tr } from '#lib/i18n.svelte.ts';
	// Ein Benutzerkonto: Rolle, E-Mail, Passwort, Abmelden, Löschen
	import { enhance } from '$app/forms';
	import { ROLES, isRole, type Role } from '#lib/roles.ts';
	import { PANEL, FIELD, SELECT, BTN, BTN_PRIMARY, BTN_DANGER, LABEL, LABEL_TEXT } from '#lib/admin/ui.ts';

	type U = { id: string; name: string; role: string; email: string; last: string; sessions: number; zf: number };
	let { u, me, msg }: { u: U; me: boolean; msg: { ok?: string; error?: string } | null } = $props();

	let open = $state(false);
	// svelte-ignore state_referenced_locally
	let role = $state(u.role);
	// svelte-ignore state_referenced_locally
	let email = $state(u.email);
	let pw = $state('');
	const label = (r: string) => (isRole(r) ? ROLES[r].label : r);
	const BADGE: Record<Role, string> = { admin: 'bg-glow/15 text-glow', bearbeiter: 'bg-sky-300/15 text-sky-200', bewohner: 'bg-mint/15 text-mint' };
	$effect(() => {
		if (msg) open = true;
	});
</script>

<article class={PANEL}>
	<button type="button" onclick={() => (open = !open)} aria-expanded={open} class="flex w-full flex-wrap items-center gap-3 px-5 py-4 text-left">
		<span class="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-white/10 text-lg font-semibold" aria-hidden="true">{u.name.slice(0, 1).toUpperCase()}</span>
		<span class="min-w-0 flex-1">
			<span class="flex flex-wrap items-center gap-2 font-semibold">
				{u.name}
				{#if me}<span class="text-xs font-normal text-muted">{tr('(du)')}</span>{/if}
				<span class="rounded-full px-2.5 py-0.5 text-xs font-semibold {isRole(u.role) ? BADGE[u.role] : 'bg-white/10'}">{label(u.role)}</span>
				{#if u.zf}<span class="rounded-full bg-mint/15 px-2.5 py-0.5 text-xs font-semibold text-mint" title={tr('Zwei-Faktor-Anmeldung aktiv')}>{tr('2FA')}</span>{/if}
			</span>
			<span class="block truncate text-sm text-muted">{u.email || tr('keine E-Mail')} {tr('· zuletzt angemeldet')} {u.last} · {u.sessions} {u.sessions === 1 ? tr('Anmeldung') : tr('Anmeldungen')}</span>
		</span>
		<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="text-muted transition-transform {open ? 'rotate-180' : ''}"><path d="M6 9l6 6 6-6" /></svg>
	</button>

	{#if open}
		<div class="grid gap-5 border-t border-white/10 px-5 py-5">
			{#if msg?.error}<p role="alert" class="rounded-xl bg-red-400/10 px-3 py-2 text-sm text-red-100">{tr(msg.error ?? '')}</p>{/if}
			{#if msg?.ok}<p role="status" class="rounded-xl bg-mint/10 px-3 py-2 text-sm text-mint">{msg.ok}</p>{/if}

			<form method="POST" action="?/update" use:enhance={() => ({ update }) => update({ reset: false })} class="grid gap-3 sm:grid-cols-[180px_1fr_auto] sm:items-end">
				<input type="hidden" name="id" value={u.id} />
				<label class={LABEL}>
					<span class={LABEL_TEXT}>{tr('Rolle')}</span>
					<select name="role" bind:value={role} class={SELECT} disabled={me}>
						{#each Object.entries(ROLES) as [k, r] (k)}<option value={k}>{tr(r.label ?? '')}</option>{/each}
					</select>
					{#if me}<input type="hidden" name="role" value={role} />{/if}
				</label>
				<label class={LABEL}>
					<span class={LABEL_TEXT}>{tr('E-Mail (für Benachrichtigungen und „Passwort vergessen“)')}</span>
					<input name="email" type="email" bind:value={email} placeholder={tr('name@beispiel.de')} class={FIELD} autocomplete="off" />
				</label>
				<button class={BTN_PRIMARY}>{tr('Speichern')}</button>
			</form>

			<form method="POST" action="?/password" use:enhance={() => ({ update }) => { pw = ''; return update({ reset: false }); }} class="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
				<input type="hidden" name="id" value={u.id} />
				<label class={LABEL}>
					<span class={LABEL_TEXT}>{tr('Neues Passwort setzen')}</span>
					<input name="pw" type="password" bind:value={pw} minlength="8" required placeholder={tr('mindestens 8 Zeichen')} class={FIELD} autocomplete="new-password" />
				</label>
				<button class={BTN}>{tr('Passwort setzen')}</button>
			</form>

			<div class="flex flex-wrap gap-2">
				<form method="POST" action="?/logout" use:enhance={() => ({ update }) => update({ reset: false })}>
					<input type="hidden" name="id" value={u.id} />
					<button class={BTN} disabled={!u.sessions || (me && u.sessions <= 1)}>{tr('Überall abmelden')}</button>
				</form>
				{#if u.zf && !me}
					<form
						method="POST"
						action="?/zfReset"
						use:enhance={({ cancel }) => {
							if (!confirm(tr('Zwei-Faktor-Anmeldung für „{name}“ zurücksetzen? Nur tun, wenn das Handy verloren ist – danach reicht wieder das Passwort.', { name: u.name }))) cancel();
							return ({ update }) => update({ reset: false });
						}}
					>
						<input type="hidden" name="id" value={u.id} />
						<button class={BTN}>{tr('Zwei-Faktor zurücksetzen')}</button>
					</form>
				{/if}
				{#if !me}
					<form
						method="POST"
						action="?/remove"
						use:enhance={({ cancel }) => {
							if (!confirm(tr('Konto „{name}“ wirklich löschen?', { name: u.name }))) cancel();
							return ({ update }) => update({ reset: false });
						}}
					>
						<input type="hidden" name="id" value={u.id} />
						<button class={BTN_DANGER}>{tr('Konto löschen')}</button>
					</form>
				{/if}
			</div>
		</div>
	{/if}
</article>
