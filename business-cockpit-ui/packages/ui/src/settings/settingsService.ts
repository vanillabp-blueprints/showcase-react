// The one place that reads and writes the settings of the user. Every setting is kept on the
// server, in `customSettings` of the user, so it follows the user into every browser. Nothing goes
// into `localStorage`, `sessionStorage` or a cookie, because those stay in one browser.
import { GuiApiError } from '../api/client';
import { UserSettingsApi } from '../api/clients';
import type { SettingKey } from './settingKeys';

const notFound = 404;

// How the service talks to the server. The unit test puts a fake in its place.
export interface SettingsOnTheServer {
  read(key: SettingKey): Promise<unknown>;
  write(key: SettingKey, value: unknown): Promise<void>;
}

const userSettings = new UserSettingsApi();

const theCockpit: SettingsOnTheServer = {
  async read(key) {
    try {
      return await userSettings.getSettingOfCurrentUser({ key });
    } catch (error) {
      if (error instanceof GuiApiError && error.status === notFound) {
        return undefined;
      }
      throw error;
    }
  },
  async write(key, value) {
    await userSettings.putSettingOfCurrentUser({ key, body: value });
  },
};

// A setting that changes often, like the width of a column while the user drags it, is written
// only after it has stopped changing for this long.
const pauseBeforeWriting = 500;

export class SettingsService {
  // The answer of the server for each key read so far, or the value written since. A key the user
  // has no setting for is kept as `undefined`, so it is not asked again either.
  private readonly cache = new Map<SettingKey, Promise<unknown>>();
  private readonly writesAfterAPause = new Map<SettingKey, ReturnType<typeof setTimeout>>();

  constructor(
    private readonly server: SettingsOnTheServer = theCockpit,
    private readonly pause = pauseBeforeWriting,
  ) {}

  // Reads a setting from the server the first time, and from the cache every later time.
  read<T>(key: SettingKey): Promise<T | undefined> {
    let value = this.cache.get(key);
    if (!value) {
      value = this.server.read(key);
      this.cache.set(key, value);
      // A failed read is asked again the next time.
      value.catch(() => this.cache.delete(key));
    }
    return value as Promise<T | undefined>;
  }

  // Keeps a change at once and writes it to the server at once. The page does not wait for the
  // server.
  write(key: SettingKey, value: unknown) {
    this.forgetTheWriteAfterAPause(key);
    this.cache.set(key, Promise.resolve(value));
    this.sendToTheServer(key, value);
  }

  // Keeps a change at once, but writes it to the server only after it has stopped changing for a
  // moment. Each change in the meantime starts the pause again.
  writeAfterAPause(key: SettingKey, value: unknown) {
    this.forgetTheWriteAfterAPause(key);
    this.cache.set(key, Promise.resolve(value));
    this.writesAfterAPause.set(key, setTimeout(() => {
      this.writesAfterAPause.delete(key);
      this.sendToTheServer(key, value);
    }, this.pause));
  }

  private forgetTheWriteAfterAPause(key: SettingKey) {
    clearTimeout(this.writesAfterAPause.get(key));
    this.writesAfterAPause.delete(key);
  }

  private sendToTheServer(key: SettingKey, value: unknown) {
    this.server.write(key, value).catch((error: unknown) => {
      console.error(`The setting ${key} could not be written. It stays in this page until the next reload.`, error);
    });
  }
}

// The one settings service of the user interface.
export const settings = new SettingsService();
