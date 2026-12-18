<script lang="ts">
	import { t as tr } from '#lib/i18n.svelte.ts';
	// Weitere Systeme überwachen: HA-Host, Synology, FRITZ!Box, Glances … – Werte kommen aus Home Assistant
	import { applyAction, deserialize } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import { onMount } from 'svelte';
	import EntityPicker from '#lib/editor/EntityPicker.svelte';
	import { PANEL, BTN, BTN_PRIMARY, BTN_DANGER, FIELD, HINT } from '#lib/admin/ui.ts';
	import { KENNZAHLEN, TYP_NAME, type HwSystem, type Kennzahl } from '#lib/systeme.ts';

	type Live = { id: string; name: string; ok: boolean; cpu: number | null; ram: number | null; disk: number | null; temp: number | null; rx: number; tx: number; netPct: number | null; uptime: number };
	let { systeme, erkannt, live }: { systeme: HwSystem[]; erkannt: HwSystem[]; live: Live[] } = $props();

	let busy = $state(false);
	async function post(action: string, payload: unknown) {
		busy = true;
		const fd = new FormData();
		fd.set('json', JSON.stringify(payload));
		const res = await fetch('?/' + action, { method: 'POST', body: fd, headers: { 'x-sveltekit-action': 'true' } });
		await applyAction(deserialize(await res.text()));
		await invalidateAll();
		busy = false;
	}
	// Werte alle 30 s auffrischen (solange nichts bearbeitet wird)
	onMount(() => {
		const t = setInterval(() => !edit && !busy && invalidateAll(), 30_000);
		return () => clearInterval(t);
	});

	let edit = $state<HwSystem | null>(null);
	const open = (s: HwSystem) => (edit = JSON.parse(JSON.stringify(s)) as HwSystem);
	const addTo = (k: Kennzahl, id: string) => edit && id && (edit.s = { ...edit.s, [k]: [...new Set([...(edit.s[k] ?? []), id])] });
	const delFrom = (k: Kennzahl, id: string) => edit && (edit.s = { ...edit.s, [k]: (edit.s[k] ?? []).filter((x) => x !== id) });

	const de = (n: number, d = 0) => n.toLocaleString('de-DE', { maximumFractionDigits: d, minimumFractionDigits: d });
	const mbit = (b: number) => (b * 8 >= 1e6 ? de((b * 8) / 1e6, 1) + ' Mbit/s' : de((b * 8) / 1e3) + ' kbit/s');
	const lv = (v: number | null, warn: number, bad: number) => (v == null ? '' : v >= bad ? 'text-red-300' : v >= warn ? 'text-amber-200' : '');
	const liveOf = (id: string) => live.find((l) => l.id === id);
	const dauer = (s: number) => (s >= 86400 ? tr('{p0} Tg.', { p0: Math.floor(s / 86400) }) : s >= 3600 ? tr('{p0} Std.', { p0: Math.floor(s / 3600) }) : tr('{p0} Min.', { p0: Math.floor(s / 60) }));
</script>

<section class="{PANEL} mb-6 grid gap-4 p-5 sm:p-6" aria-labelledby="h-sys">
	<div>
		<h2 id="h-sys" class="text-lg font-semibold">{tr('Weitere Systeme')}</h2>
		<p class={HINT}>{tr('Home-Assistant-Host, NAS, FRITZ!Box, Server … – die Werte kommen aus den Home-Assistant-Integrationen (System Monitor, Synology DSM, FRITZ!Box Tools, Glances). Im Widget „Server-Hardware“ wählbar, Warnungen erscheinen in der Übersicht.')}</p>
	</div>

	{#each systeme as s (s.id)}
		{@const l = liveOf(s.id)}
		<article class="grid gap-2 rounded-xl border border-[var(--vc-line)] p-3 sm:p-4 {s.enabled ? '' : 'opacity-60'}">
			<div class="flex flex-wrap items-center gap-3">
				<div class="min-w-0 flex-1">
					<h3 class="font-semibold">{s.name} <span class="text-xs font-normal text-muted">· {TYP_NAME[s.typ]}</span></h3>
					{#if l}
						<p class="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm tabular-nums">
							{#if l.cpu != null}<span class={lv(l.cpu, 70, 90)}>{tr('Prozessor')} {de(l.cpu)} %</span>{/if}
							{#if l.ram != null}<span class={lv(l.ram, 85, 93)}>{tr('Speicher')} {de(l.ram)} %</span>{/if}
							{#if l.disk != null}<span class={lv(l.disk, 85, 95)}>{tr('Platte')} {de(l.disk, 1)} %</span>{/if}
							{#if l.temp != null}<span class={lv(l.temp, 70, 80)}>{de(l.temp)} °C</span>{/if}
							{#if l.rx || l.tx}<span>↓ {mbit(l.rx)} · ↑ {mbit(l.tx)}{l.netPct != null ? tr(' ({p0} % der Leitung)', { p0: de(l.netPct, 1) }) : ''}</span>{/if}
							{#if l.uptime}<span class="text-muted">{tr('läuft seit')} {dauer(l.uptime)}</span>{/if}
						</p>
					{/if}
				</div>
				<label class="flex min-h-11 items-center gap-2 px-2 text-sm"><input type="checkbox" class="h-5 w-5 rounded border-[var(--vc-line)] text-glow" checked={s.enabled} disabled={busy} onchange={(e) => post('sysSave', { ...s, enabled: e.currentTarget.checked })} /> {tr('Überwachen')}</label>
				<button class={BTN} onclick={() => open(s)}>{tr('Sensoren')}</button>
			</div>
			{#if edit && edit.id === s.id}
				<div class="mt-2 grid gap-3 border-t border-[var(--vc-line)] pt-3">
					<label class="grid gap-1 text-sm sm:max-w-sm">{tr('Name')}<input class={FIELD} bind:value={edit.name} /></label>
					<div class="grid gap-3 md:grid-cols-2">
						{#each KENNZAHLEN as kz (kz.k)}
							<div class="grid gap-1.5 text-sm">
								<span>{tr(kz.label ?? '')} <span class="text-xs text-muted">· {tr(kz.hint ?? '')}</span></span>
								{#each edit.s[kz.k] ?? [] as id (id)}
									<span class="flex items-center gap-2 rounded-lg bg-white/[.04] px-2 py-1 font-mono text-xs"><span class="min-w-0 flex-1 truncate">{id}</span><button class="px-1 text-red-300" aria-label="{id} entfernen" onclick={() => delFrom(kz.k, id)}>✕</button></span>
								{/each}
								{#if !(edit.s[kz.k]?.length) || kz.k === 'disk' || kz.k === 'temp'}
									<EntityPicker value="" domains={['sensor']} onpick={(id) => addTo(kz.k, id)} />
								{/if}
							</div>
						{/each}
					</div>
					<div class="flex flex-wrap gap-2">
						<button class={BTN_PRIMARY} disabled={busy} onclick={async () => edit && (await post('sysSave', edit), (edit = null))}>{tr('Speichern')}</button>
						<button class={BTN} onclick={() => (edit = null)}>{tr('Abbrechen')}</button>
						<button class="{BTN_DANGER} ml-auto" disabled={busy} onclick={async () => confirm(tr('„{name}“ nicht mehr überwachen?', { name: s.name })) && (await post('sysDel', s.id), (edit = null))}>{tr('Entfernen')}</button>
					</div>
				</div>
			{/if}
		</article>
	{/each}

	{#if erkannt.length}
		<div class="grid gap-2">
			<p class="text-sm font-medium">{tr('In Home Assistant gefunden:')}</p>
			{#each erkannt as e (e.id)}
				<div class="flex flex-wrap items-center gap-3 rounded-xl bg-white/[.03] px-3 py-2">
					<span class="min-w-0 flex-1"><b>{e.name}</b> <span class="text-xs text-muted">· {TYP_NAME[e.typ]} · {Object.keys(e.s).length} {tr('Werte')}</span></span>
					<button class={BTN} disabled={busy} onclick={() => post('sysAdd', e)}>{tr('Überwachen')}</button>
				</div>
			{/each}
		</div>
	{:else if !systeme.length}
		<p class="text-sm text-muted">{tr('Noch nichts gefunden. In Home Assistant z. B. „System Monitor“ (für den HA-Rechner), „Synology DSM“, „FRITZ!Box Tools“ oder „Glances“ einrichten.')}</p>
	{/if}
	<div>
		<button class={BTN} onclick={() => open({ id: 'sys' + Date.now().toString(36), name: tr('Neues System'), typ: 'andere', enabled: true, s: {} })}>{tr('System von Hand anlegen')}</button>
		{#if edit && !systeme.some((s) => s.id === edit!.id)}
			<div class="mt-3 grid gap-3 rounded-xl border border-[var(--vc-line)] p-3">
				<label class="grid gap-1 text-sm sm:max-w-sm">{tr('Name')}<input class={FIELD} bind:value={edit.name} /></label>
				<div class="grid gap-3 md:grid-cols-2">
					{#each KENNZAHLEN as kz (kz.k)}
						<div class="grid gap-1.5 text-sm">
							<span>{tr(kz.label ?? '')} <span class="text-xs text-muted">· {tr(kz.hint ?? '')}</span></span>
							{#each edit.s[kz.k] ?? [] as id (id)}<span class="flex items-center gap-2 rounded-lg bg-white/[.04] px-2 py-1 font-mono text-xs"><span class="min-w-0 flex-1 truncate">{id}</span><button class="px-1 text-red-300" aria-label="{id} entfernen" onclick={() => delFrom(kz.k, id)}>✕</button></span>{/each}
							<EntityPicker value="" domains={['sensor']} onpick={(id) => addTo(kz.k, id)} />
						</div>
					{/each}
				</div>
				<div class="flex gap-2"><button class={BTN_PRIMARY} disabled={busy} onclick={async () => edit && (await post('sysAdd', edit), (edit = null))}>{tr('Anlegen')}</button><button class={BTN} onclick={() => (edit = null)}>{tr('Abbrechen')}</button></div>
			</div>
		{/if}
	</div>
</section>
