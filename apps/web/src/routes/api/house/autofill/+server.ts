// Entitäten für ein Netzwerkgerät vorschlagen: /api/house/autofill?term=fritz_box_6590
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { netAutofill } from '#lib/server/house.ts';

export const GET: RequestHandler = async ({ url }) => json(netAutofill(url.searchParams.get('term') ?? ''));
