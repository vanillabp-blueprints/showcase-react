// The settings service of the dev shell. The cockpit keeps the settings of a user on the server,
// but the simulator has no settings. So the dev shell keeps them in memory only: a reload of the
// page starts again with the defaults, and nothing is written to the browser's storage either.
export class MemorySettings {
  readonly #values = new Map<string, unknown>();

  read<Value>(key: string, fallback: Value): Value {
    return this.#values.has(key) ? (this.#values.get(key) as Value) : fallback;
  }

  write(key: string, value: unknown): void {
    this.#values.set(key, value);
  }
}
