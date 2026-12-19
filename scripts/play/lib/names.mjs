// Names the play harness accepts, kept free of Playwright imports so args.mjs
// can validate against them. BOT_NAMES must match the keys of `bots` in
// runtime.js (that file is serialised into the page, so it cannot import this;
// test/playArgsValidation.test.js keeps the two in step).

export const BOT_NAMES = ['fighter', 'idle'];

export const VIEWPORTS = {
  desktop: { viewport: { width: 800, height: 600 } },
  mobile: { viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true },
};
