// Tells a reader failure (Fireworks Nexus could not be reached) apart from other errors.

import { ReaderError } from '../core/nexus.ts';

/** Whether an error means the reader could not be reached: an HTTP error, a network error or a timeout. */
export function isReaderError(err: unknown): boolean {
  return err instanceof ReaderError || (err instanceof Error && err.name === 'ReaderError');
}
