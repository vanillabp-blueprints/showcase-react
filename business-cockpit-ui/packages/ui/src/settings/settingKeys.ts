// The keys of the user settings. Every key starts with the prefix of the user interface and joins
// its parts with `:`. The cockpit refuses a key with a `.`, because MongoDB reads a dot as a step
// into a nested document. So the dots of a path become `:` as well, for example
// `bc:columns:tasks:width:details:customer:name`.

const prefixOfTheUserInterface = 'bc';
const separator = ':';
const allowedKey = /^[A-Za-z0-9_:-]{1,200}$/;

export type SettingKey = string & { readonly isASettingKey: true };

export function settingKey(...parts: string[]): SettingKey {
  const key = [prefixOfTheUserInterface, ...parts].join(separator).replaceAll('.', separator);
  if (!allowedKey.test(key)) {
    throw new Error(`"${key}" is no key the cockpit can store: it may hold letters, digits, "-", "_" and ":" only, and at most 200 of them.`);
  }
  return key as SettingKey;
}

// The lists that keep settings of their own.
export type ListOfSettings = 'my-tasks' | 'all-tasks' | 'cases';

// The language the user chose in the menu.
export const languageSetting = settingKey('language');

// The primary filter the user chose last, once per list.
export function primaryFilterSetting(list: ListOfSettings) {
  return settingKey(list, 'primaryFilter');
}

// The width of a column the user resized, by the path of its field.
export function columnWidthSetting(list: ListOfSettings, pathOfTheField: string) {
  return settingKey('columns', list, 'width', pathOfTheField);
}

// The look the user chose in the menu: `system`, `light` or `dark`.
export const themeSetting = settingKey('theme');
