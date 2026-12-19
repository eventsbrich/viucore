// Mögliche Zustände einer Entität (nur Admins/Bearbeiter, siehe hooks)
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { zustaende } from '#lib/server/zustaende.ts';

export const GET: RequestHandler = async ({ url }) => json({ zustaende: await zustaende(url.searchParams.get('entity') ?? '') });
