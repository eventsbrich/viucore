// Clients je Netzwerkgerät (aus device_tracker-Attributen gezählt)
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { netClients } from '#lib/server/house.ts';

export const GET: RequestHandler = async () => json(netClients());
