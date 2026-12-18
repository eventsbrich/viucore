<script lang="ts">
	import { t as tr } from '#lib/i18n.svelte.ts';
	import type { PageProps } from './$types';
	import { page } from '$app/state';
	import Logo from '#lib/Logo.svelte';
	let { data, form }: PageProps = $props();
	const INPUT = 'min-h-12 rounded-xl border-[var(--vc-line)] bg-[var(--vc-surface)] text-ink focus:border-glow focus:ring-glow';
	// Zweiter Schritt: Passwort war richtig, jetzt der Code aus der Authenticator-App
	let zweiter = $derived(form ? !!(form as { zweiFaktor?: boolean }).zweiFaktor : data.zweiFaktor);
	let next = $derived(page.url.searchParams.get('next'));
	// Aktionen immer ausdrücklich angeben – nach einem Formular steht z. B. „?/code“ in der Adresse
	const ziel = (aktion: string) => `?${aktion ? '/' + aktion : ''}${next ? (aktion ? '&' : '') + 'next=' + encodeURIComponent(next) : ''}`;
</script>

<svelte:head><title>{tr('Anmelden – ViuCore')}</title></svelte:head>

<main class="relative grid min-h-screen place-items-center overflow-hidden bg-[var(--vc-bg)] px-4">
	<div aria-hidden="true" class="pointer-events-none absolute inset-0" style="background:radial-gradient(circle at 85% 15%, color-mix(in srgb, var(--vc-mint) 28%, transparent), transparent 45%), radial-gradient(circle at 10% 90%, color-mix(in srgb, var(--vc-violet) 22%, transparent), transparent 50%)"></div>
	{#if zweiter}
		<div class="relative flex w-full max-w-md flex-col gap-4 rounded-2xl border border-[var(--vc-line)] bg-[var(--vc-surface)] p-8 shadow-[var(--vc-shadow-float)] sm:p-10">
			<Logo size={34} wordmark />
			<p class="mt-4 text-[11px] font-semibold tracking-[.18em] text-muted uppercase">{tr('Zwei-Faktor-Anmeldung')}</p>
			<h1 class="-mt-2 text-3xl font-bold">{tr('Noch ein Code.')}</h1>
			<p class="-mt-2 text-muted">{tr('Gib den 6-stelligen Code aus deiner Authenticator-App ein – oder einen Wiederherstellungscode.')}</p>
			{#if form?.error}<p role="alert" class="rounded-xl bg-red-400/10 px-3 py-2 text-red-100">{tr(form.error ?? '')}</p>{/if}
			<form method="POST" action={ziel('code')} class="flex flex-col gap-4">
				<label class="flex flex-col gap-1.5">
					<span class="text-sm font-medium">{tr('Code')}</span>
					<!-- svelte-ignore a11y_autofocus -->
					<input name="code" required autofocus autocomplete="one-time-code" maxlength="11" placeholder="123456" class="{INPUT} text-center font-mono text-2xl tracking-[.3em]" />
				</label>
				<button class="h-12 rounded-xl bg-glow font-semibold text-night hover:brightness-110">{tr('Bestätigen')}</button>
			</form>
			<form method="POST" action="?/abbrechen" class="text-center">
				<button class="text-sm text-muted hover:text-ink">{tr('Abbrechen und neu anmelden')}</button>
			</form>
		</div>
	{:else}
		<form method="POST" action={ziel('anmelden')} class="relative flex w-full max-w-md flex-col gap-4 rounded-2xl border border-[var(--vc-line)] bg-[var(--vc-surface)] p-8 shadow-[var(--vc-shadow-float)] sm:p-10">
			<Logo size={34} wordmark />
			<p class="mt-4 text-[11px] font-semibold tracking-[.18em] text-muted uppercase">{tr('Willkommen zurück')}</p>
			<h1 class="-mt-2 text-3xl font-bold">{tr('Dein Core wartet.')}</h1>
			<p class="-mt-2 text-muted">{tr('Melde dich an, um deine Ansichten zu öffnen.')}</p>
			{#if data.reset}<p role="status" class="rounded-xl bg-mint/10 px-3 py-2 text-mint">{tr('Neues Passwort gespeichert – jetzt damit anmelden.')}</p>{/if}
			{#if form?.error}<p role="alert" class="rounded-xl bg-red-400/10 px-3 py-2 text-red-100">{tr(form.error ?? '')}</p>{/if}
			<label class="flex flex-col gap-1.5">
				<span class="text-sm font-medium">{tr('Benutzername')}</span>
				<input name="name" required autocomplete="username" value={(form as { name?: string } | null)?.name ?? ''} class={INPUT} />
			</label>
			<label class="flex flex-col gap-1.5">
				<span class="text-sm font-medium">{tr('Passwort')}</span>
				<input name="pw" type="password" required autocomplete="current-password" class={INPUT} />
			</label>
			<button class="h-12 rounded-xl bg-glow font-semibold text-night hover:brightness-110">{tr('Anmelden')}</button>
			{#if data.canReset}<a href="/passwort-vergessen" class="text-center text-sm text-muted hover:text-ink">{tr('Passwort vergessen?')}</a>{/if}
		</form>
	{/if}
</main>
