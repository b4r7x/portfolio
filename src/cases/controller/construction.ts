export function rollbackCaseConstruction(
  constructionError: unknown,
  acquiredCleanups: readonly (() => void)[],
): never {
  try {
    completeCaseCleanup(acquiredCleanups.slice().reverse());
  } catch {
    // The construction failure remains authoritative.
  }
  throw constructionError;
}

export function completeCaseCleanup(cleanups: readonly (() => void)[]): void {
  let firstFailure: { readonly error: unknown } | undefined;
  for (const cleanup of cleanups) {
    try {
      cleanup();
    } catch (error: unknown) {
      firstFailure ??= { error };
    }
  }
  if (firstFailure !== undefined) throw firstFailure.error;
}
