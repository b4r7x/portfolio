export type PrimaryFailure = { readonly error: unknown };

export function completeCleanup(
  cleanups: readonly (() => void)[],
  primaryFailure?: PrimaryFailure,
): void {
  let failure = primaryFailure?.error;
  let hasFailure = primaryFailure !== undefined;

  for (const cleanup of cleanups) {
    try {
      cleanup();
    } catch (error: unknown) {
      if (!hasFailure) {
        failure = error;
        hasFailure = true;
      }
    }
  }

  if (hasFailure) throw failure;
}
