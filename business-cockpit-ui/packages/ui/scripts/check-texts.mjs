// Runs before every build. Each language file must have every key of the file of the default
// language (`Q-LANGUAGE-DEFAULT`). A missing key ends the build with an error that names the file
// and the key, so a text never goes missing without anybody noticing.
// A test points BC_TEXTS_FOLDER to a copy of the files with a key taken out.
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';

const folderOfTheTexts = process.env.BC_TEXTS_FOLDER ?? join(import.meta.dirname, '..', 'src', 'i18n');
const fileOfTheDefaultLanguage = 'en.json';

const readTexts = (file) => JSON.parse(readFileSync(join(folderOfTheTexts, file), 'utf8'));
const keysOfTheDefaultLanguage = Object.keys(readTexts(fileOfTheDefaultLanguage));

const missingKeys = readdirSync(folderOfTheTexts)
  .filter((file) => file.endsWith('.json') && file !== fileOfTheDefaultLanguage)
  .flatMap((file) => {
    const texts = readTexts(file);
    return keysOfTheDefaultLanguage
      .filter((key) => typeof texts[key] !== 'string' || texts[key] === '')
      .map((key) => `${relative(process.cwd(), join(folderOfTheTexts, file))} misses the key "${key}"`);
  });

if (missingKeys.length > 0) {
  console.error(`A language file misses texts of ${fileOfTheDefaultLanguage}:\n${missingKeys.map((line) => `- ${line}`).join('\n')}`);
  process.exit(1);
}
console.log(`Every language file has all ${keysOfTheDefaultLanguage.length} keys of ${fileOfTheDefaultLanguage}.`);
