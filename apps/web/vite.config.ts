import tailwindcss from '@tailwindcss/vite';
import adapter from '@sveltejs/adapter-node';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vite';

export default defineConfig({
	plugins: [
		tailwindcss(),
		sveltekit({
			compilerOptions: {
				// Force runes mode for the project, except for libraries. Can be removed in svelte 6.
				runes: ({ filename }) =>
					filename.split(/[/\\]/).includes('node_modules') ? undefined : true
			},
			adapter: adapter(),
			// Neue Version auf dem Server erkennen (jede Minute) – geöffnete Seiten laden beim nächsten Seitenwechsel neu,
			// statt alte Oberfläche mit neuen Daten zu mischen (siehe routes/+layout.svelte)
			version: { pollInterval: 60_000 }
		})
	]
});
