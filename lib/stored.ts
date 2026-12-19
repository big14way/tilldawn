// Readings Fireworks Nexus produced on 19 December 2026 for the 70 listed ads, when the server
// holds the file. It is not in the repository. When the reader cannot be reached, these stand in.

import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import type { Flag, Reading } from '@/core/read.ts';
import type { CallInfo } from '@/core/nexus.ts';

export const STORED_ON = '2026-12-19';

export interface StoredReading {
  reading: Reading;
  flags: Flag[];
  call: CallInfo;
}

let stored: Map<string, StoredReading> | null = null;

export function storedRead(url: string): StoredReading | null {
  if (stored === null) {
    stored = new Map();
    const file = path.join(process.cwd(), 'dev', 'readings.json');
    if (existsSync(file)) {
      const data = JSON.parse(readFileSync(file, 'utf8')) as { wallMs: number; reads: ({ url: string } & StoredReading)[] };
      for (const r of data.reads) stored.set(r.url, { reading: r.reading, flags: r.flags, call: r.call });
    }
  }
  return stored.get(url) ?? null;
}
