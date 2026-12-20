import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { columnWidthSetting, languageSetting, primaryFilterSetting, settingKey, type SettingKey } from './settingKeys';
import { SettingsService, type SettingsOnTheServer } from './settingsService';

// A server in memory that counts the calls of the service.
function aServer(stored: Record<string, unknown> = {}) {
  const reads: string[] = [];
  const writes: Array<[string, unknown]> = [];
  const server: SettingsOnTheServer = {
    read: async (key: SettingKey) => {
      reads.push(key);
      return stored[key];
    },
    write: async (key: SettingKey, value: unknown) => {
      writes.push([key, value]);
    },
  };
  return { server, reads, writes };
}

const pause = 500;
const width = columnWidthSetting('all-tasks', 'details.customer.name');

describe('the settings service', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('SET-002 reads a setting once and answers every later question from its cache', async () => {
    const { server, reads } = aServer({ [languageSetting]: 'de' });
    const service = new SettingsService(server, pause);

    const [first, second] = await Promise.all([service.read(languageSetting), service.read(languageSetting)]);
    expect([first, second, await service.read(languageSetting)]).toEqual(['de', 'de', 'de']);
    // A key the user has no setting for is not asked again either.
    expect(await service.read(primaryFilterSetting('cases'))).toBeUndefined();
    expect(await service.read(primaryFilterSetting('cases'))).toBeUndefined();
    expect(reads).toEqual([languageSetting, primaryFilterSetting('cases')]);
  });

  it('SET-006 writes a change to the server and to the cache at once', async () => {
    const { server, reads, writes } = aServer();
    const service = new SettingsService(server, pause);

    service.write(languageSetting, 'fr');

    expect(writes).toEqual([[languageSetting, 'fr']]);
    expect(await service.read(languageSetting)).toBe('fr');
    expect(reads).toEqual([]);
  });

  it('SET-006 writes a setting that changes often only once it has stopped changing for a moment', async () => {
    const { server, writes } = aServer();
    const service = new SettingsService(server, pause);

    // The user drags the border of a column.
    for (const pixels of [120, 135, 150, 170]) {
      service.writeAfterAPause(width, pixels);
      await vi.advanceTimersByTimeAsync(pause / 2);
    }
    // The cache has the newest width at once, the server nothing yet.
    expect(await service.read(width)).toBe(170);
    expect(writes).toEqual([]);

    await vi.advanceTimersByTimeAsync(pause);
    expect(writes).toEqual([[width, 170]]);

    // Nothing more comes later.
    await vi.advanceTimersByTimeAsync(10 * pause);
    expect(writes).toEqual([[width, 170]]);
  });

  it('SET-006 a change written at once replaces a change that waits for the pause', async () => {
    const { server, writes } = aServer();
    const service = new SettingsService(server, pause);

    service.writeAfterAPause(width, 200);
    service.write(width, 80);
    await vi.advanceTimersByTimeAsync(10 * pause);

    expect(writes).toEqual([[width, 80]]);
  });

  it('SET-005 a key joins its parts with a colon and turns the dots of a path into colons', () => {
    expect(languageSetting).toBe('bc:language');
    expect(primaryFilterSetting('all-tasks')).toBe('bc:all-tasks:primaryFilter');
    expect(width).toBe('bc:columns:all-tasks:width:details:customer:name');
    expect(() => settingKey('with space')).toThrow(/no key the cockpit can store/);
  });
});
