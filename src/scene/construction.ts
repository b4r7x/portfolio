export class ConstructionScope {
  private cleanups: Array<() => void> = [];

  acquire<Value>(create: () => Value, dispose: (value: Value) => void): Value {
    const value = create();
    this.cleanups.push(() => dispose(value));
    return value;
  }

  defer(cleanup: () => void): void {
    this.cleanups.push(cleanup);
  }

  release(): void {
    this.cleanups.length = 0;
  }

  rollback(): void {
    const cleanups = this.cleanups.slice().reverse();
    this.cleanups.length = 0;
    try {
      completeCleanup(cleanups);
    } catch {
      // The construction failure remains authoritative.
    }
  }
}

export function completeCleanup(cleanups: readonly (() => void)[]): void {
  let failure: { readonly error: unknown } | undefined;
  for (const cleanup of cleanups) {
    try {
      cleanup();
    } catch (error: unknown) {
      failure ??= { error };
    }
  }
  if (failure !== undefined) throw failure.error;
}

export function constructWithRollback<Value>(
  build: (scope: ConstructionScope) => Value,
): Value {
  const scope = new ConstructionScope();
  try {
    const value = build(scope);
    scope.release();
    return value;
  } catch (error: unknown) {
    scope.rollback();
    throw error;
  }
}

type DisposableResource = {
  dispose(): void;
};

export class ConstructionResources {
  private readonly scope = new ConstructionScope();

  own<T extends DisposableResource>(resource: T): T {
    return this.scope.acquire(() => resource, (owned) => owned.dispose());
  }

  release(): void {
    this.scope.release();
  }

  rollback(): void {
    this.scope.rollback();
  }
}
