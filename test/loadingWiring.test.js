import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// AF-0093: every first-entry preload must attach the loading indicator, once,
// as the last statement of preload().
describe('loading indicator wiring', () => {
  for (const name of ['IntroScene', 'MainMenuScene', 'GameScene']) {
    it(`${name}.preload calls attachLoadingIndicator once`, () => {
      const src = readFileSync(`src/scenes/${name}.js`, 'utf8');
      expect(src.match(/attachLoadingIndicator\(this\)/g)).toHaveLength(1);
      const start = src.indexOf('  preload() {');
      const end = src.indexOf('\n  }\n', start);
      expect(src.slice(start, end)).toMatch(/attachLoadingIndicator\(this\);\s*$/);
    });
  }
});
