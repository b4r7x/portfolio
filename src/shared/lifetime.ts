// Register each resource as it becomes available. Its dependencies outlive it.
export class Lifetime {
  private readonly cleanups: Array<() => void> = [];

  own<T extends { dispose(): void }>(resource: T): T {
    this.defer(() => resource.dispose());
    return resource;
  }

  defer(cleanup: () => void): void {
    this.cleanups.push(cleanup);
  }

  // An enclosing owner took responsibility for these resources.
  release(): void {
    this.cleanups.length = 0;
  }

  dispose(): void {
    // Always release the remaining resources, even if a cleanup fails.
    let failure: { error: unknown } | undefined;
    for (const cleanup of this.cleanups.splice(0).reverse()) {
      try {
        cleanup();
      } catch (error: unknown) {
        failure ??= { error };
      }
    }
    if (failure) throw failure.error;
  }

  rollback(): void {
    try {
      this.dispose();
    } catch {
      // The caller rethrows the original construction error.
    }
  }
}

// On success the returned owner takes over disposal. If construction stops
// early, unwind only the part that was actually built.
export function constructWithRollback<Value>(build: (scope: Lifetime) => Value): Value {
  const scope = new Lifetime();
  try {
    const value = build(scope);
    scope.release();
    return value;
  } catch (error: unknown) {
    scope.rollback();
    throw error;
  }
}
