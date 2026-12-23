// The theme is written down twice, as custom properties in tokens.css and as values for code in
// values.js, under the names of the types library. These tests keep the three in step.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { THEME_TOKENS } from '@acme/bc-types';
import { colors } from '../src/values.js';

const cssOf = (file) => readFileSync(new URL(`../src/${file}`, import.meta.url), 'utf8');
const theWholeTheme = cssOf('tokens.css') + cssOf('rows.css');

const blockOf = (css, selector) => {
  const start = css.indexOf(`${selector} {`);
  assert.notEqual(start, -1, `${selector} is missing`);
  return css.slice(start, css.indexOf('}', start));
};

const valueIn = (block, name) => block.match(new RegExp(`${name}:\\s*([^;]+);`))?.[1].trim();

const kebabCase = (camelCase) => camelCase.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);

test('the theme sets every custom property the types library names', () => {
  for (const name of Object.values(THEME_TOKENS)) {
    assert.match(theWholeTheme, new RegExp(`${name}:`), `${name} has no value in the theme`);
  }
});

test('every custom property the theme sets has a name in the types library', () => {
  const namesOfTheTypesLibrary = new Set(Object.values(THEME_TOKENS));
  for (const [, name] of theWholeTheme.matchAll(/(--bc-[a-z0-9-]+):/g)) {
    assert.ok(namesOfTheTypesLibrary.has(name), `${name} is not in THEME_TOKENS`);
  }
});

test('values.js holds the same colours as tokens.css, in the light and the dark look', () => {
  const tokens = cssOf('tokens.css');
  const looks = { light: blockOf(tokens, ':root'), dark: blockOf(tokens, ":root[data-bc-theme='dark']") };
  for (const [look, block] of Object.entries(looks)) {
    for (const [colour, value] of Object.entries(colors[look])) {
      const inTheCss = valueIn(block, `--bc-color-${kebabCase(colour)}`);
      if (inTheCss !== undefined) {
        assert.equal(inTheCss, value, `${colour} of the ${look} look`);
      }
    }
  }
});
