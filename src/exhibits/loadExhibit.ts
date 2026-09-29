/**
 * Loads an exhibit's code chunk with one retry (eng review 5A). A second failure is
 * rethrown for the exhibit's error boundary, which shows an in-world "Out of order" sign
 * instead of crashing the whole canvas.
 */
export async function loadWithRetry<T>(load: () => Promise<T>, retries = 1, delayMs = 400): Promise<T> {
  try {
    return await load();
  } catch (error) {
    if (retries <= 0) throw error;
    await new Promise((r) => setTimeout(r, delayMs));
    return loadWithRetry(load, retries - 1, delayMs);
  }
}

/**
 * True when a dynamic import failed because the chunk no longer exists on the server,
 * which is what happens to an open tab after a redeploy (hashed file names changed).
 */
export function isStaleChunkError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return /dynamically imported module|Importing a module script failed|error loading dynamically imported module|Failed to fetch/i.test(message);
}
