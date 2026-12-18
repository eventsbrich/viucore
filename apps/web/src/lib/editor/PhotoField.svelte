<script lang="ts">
	import { t as tr } from '#lib/i18n.svelte.ts';
	// Eigenes Produktfoto für ein Widget: verkleinern, auf Wunsch einfarbigen Hintergrund entfernen, hochladen
	let { label, value, onchange }: { label: string; value: string; onchange: (v: string) => void } = $props();
	let busy = $state(false);
	let err = $state('');
	let cutout = $state(true);
	let input: HTMLInputElement;

	/** Hintergrund von den Rändern aus wegfluten (für Produktfotos auf weißem/einfarbigem Grund) */
	function removeBg(d: ImageData) {
		const { width: w, height: h, data } = d;
		// Referenzfarbe = Mittel der vier Ecken
		const corners = [0, w - 1, (h - 1) * w, h * w - 1];
		const ref = [0, 1, 2].map((c) => corners.reduce((s, i) => s + data[i * 4 + c], 0) / 4);
		const tol = 46;
		const near = (i: number) => {
			const p = i * 4;
			return Math.abs(data[p] - ref[0]) + Math.abs(data[p + 1] - ref[1]) + Math.abs(data[p + 2] - ref[2]) < tol * 1.6 && data[p + 3] > 0;
		};
		const seen = new Uint8Array(w * h);
		const stack: number[] = [];
		for (let x = 0; x < w; x++) stack.push(x, (h - 1) * w + x);
		for (let y = 0; y < h; y++) stack.push(y * w, y * w + w - 1);
		while (stack.length) {
			const i = stack.pop()!;
			if (seen[i] || !near(i)) continue;
			seen[i] = 1;
			const x = i % w;
			if (x > 0) stack.push(i - 1);
			if (x < w - 1) stack.push(i + 1);
			if (i >= w) stack.push(i - w);
			if (i < w * (h - 1)) stack.push(i + w);
		}
		// weiche Kante: Randpixel halb durchsichtig
		for (let i = 0; i < w * h; i++) {
			if (seen[i]) data[i * 4 + 3] = 0;
			else {
				const x = i % w;
				const n = (x > 0 && seen[i - 1]) || (x < w - 1 && seen[i + 1]) || (i >= w && seen[i - w]) || (i < w * (h - 1) && seen[i + w]);
				if (n) data[i * 4 + 3] = 120;
			}
		}
	}

	async function pick(file: File) {
		err = '';
		busy = true;
		try {
			// SVG bleibt Vektor: unverändert hochladen (Prüfung auf dem Server)
			if (file.type === 'image/svg+xml' || /\.svg$/i.test(file.name)) {
				const res = await fetch('/api/photo', { method: 'POST', headers: { 'Content-Type': tr('image/svg+xml') }, body: file });
				if (!res.ok) throw new Error((await res.json().catch(() => null))?.message ?? tr('Fehler {status}', { status: res.status }));
				onchange((await res.json()).url);
				return;
			}
			const bmp = await createImageBitmap(file);
			const k = Math.min(1, 900 / Math.max(bmp.width, bmp.height));
			const c = document.createElement('canvas');
			c.width = Math.round(bmp.width * k);
			c.height = Math.round(bmp.height * k);
			const ctx = c.getContext('2d', { willReadFrequently: true })!;
			ctx.drawImage(bmp, 0, 0, c.width, c.height);
			if (cutout) {
				const d = ctx.getImageData(0, 0, c.width, c.height);
				removeBg(d);
				ctx.putImageData(d, 0, 0);
			}
			const blob = await new Promise<Blob | null>((r) => c.toBlob(r, 'image/webp', 0.88));
			if (!blob) throw new Error(tr('Bild konnte nicht umgewandelt werden'));
			const res = await fetch('/api/photo', { method: 'POST', headers: { 'Content-Type': blob.type || 'image/webp' }, body: blob });
			if (!res.ok) throw new Error((await res.json().catch(() => null))?.message ?? tr('Fehler {status}', { status: res.status }));
			onchange((await res.json()).url);
		} catch (e) {
			err = (e as Error).message;
		} finally {
			busy = false;
			input.value = '';
		}
	}
</script>

<div class="flex flex-col gap-1.5">
	<span class="text-sm font-medium">{label}</span>
	<div class="flex items-center gap-3">
		<div class="checker grid h-20 w-28 shrink-0 place-items-center overflow-hidden rounded-xl border border-white/10">
			{#if value}<img src={value} alt="" class="max-h-full max-w-full object-contain" />{:else}<span class="text-xs text-muted">{tr('kein Foto')}</span>{/if}
		</div>
		<div class="flex flex-col gap-2">
			<button type="button" class="rounded-lg bg-white/10 px-3 py-1.5 text-sm font-medium hover:bg-white/15 disabled:opacity-50" disabled={busy} onclick={() => input.click()}>{busy ? tr('Lädt hoch …') : value ? tr('Anderes Foto') : tr('Foto hochladen')}</button>
			{#if value}<button type="button" class="text-left text-xs text-muted hover:text-white" onclick={() => onchange('')}>{tr('Foto entfernen (Zeichnung zeigen)')}</button>{/if}
		</div>
	</div>
	<label class="flex items-center gap-2 text-xs text-muted"><input type="checkbox" bind:checked={cutout} /> {tr('Einfarbigen Hintergrund entfernen (z. B. weißes Herstellerfoto)')}</label>
	{#if err}<span class="text-xs text-red-300">{err}</span>{/if}
	<input bind:this={input} type="file" accept="image/jpeg,image/png,image/webp,image/svg+xml,.svg" class="hidden" onchange={(e) => e.currentTarget.files?.[0] && pick(e.currentTarget.files[0])} />
</div>

<style>
	.checker {
		background: repeating-conic-gradient(#2a2944 0 25%, #20203a 0 50%) 0 0 / 14px 14px;
	}
</style>
