#!/usr/bin/env node
// Schreibt docs/SICHERHEIT.md aus src/lib/sicherheit.ts (Node ≥ 22.18 liest TypeScript direkt).
// Aufruf in apps/web:  node scripts/sicherheit-doc.mjs
import { writeFileSync } from 'node:fs';
import { sicherheitsBericht } from '../src/lib/sicherheitBericht.ts';

writeFileSync('../../docs/SICHERHEIT.md', sicherheitsBericht());
console.log('docs/SICHERHEIT.md geschrieben');
