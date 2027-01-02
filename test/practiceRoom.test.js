import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { WEAPONS } from '../src/catalog.js';
import { CFG } from '../src/config.js';

// AF-0371: the practice room is a sandbox. Its code must not draw random numbers
// (the seeded run stays put), start scene-clock timers, or touch the save.
const src = readFileSync(join(import.meta.dirname, '..', 'src/scenes/GameScene.js'), 'utf8');
const room = src.slice(src.indexOf('  startPractice() {'), src.indexOf('  spawnDemoEnemy() {'));
const store = readFileSync(join(import.meta.dirname, '..', 'src/scenes/StoreScene.js'), 'utf8');
const tryStart = store.slice(
  store.indexOf('  startPractice(index) {'),
  store.indexOf('  setTab(tab) {'),
);

describe('practice room source rules', () => {
  it('finds the room code', () => {
    expect(room.length).toBeGreaterThan(1000);
    expect(tryStart.length).toBeGreaterThan(200);
  });

  it('draws no random numbers and sets no scene-clock deadline', () => {
    for (const code of [room, tryStart]) {
      expect(code).not.toMatch(/Math\.random|Phaser\.Math\.(Between|FloatBetween)|\.RND\b/);
      expect(code).not.toMatch(/delayedCall|addEvent|time\.now\s*\+/);
    }
  });

  it('never writes the save', () => {
    for (const code of [room, tryStart]) {
      expect(code).not.toMatch(/Save\.(?!get\b)\w+\(/);
      expect(code).not.toMatch(/localStorage/);
    }
  });

  it('skips the shard burst (it draws Math.random) and coins on a kill', () => {
    const feedback = room.slice(
      room.indexOf('practiceKillFeedback('),
      room.indexOf('setPracticeWeapon('),
    );
    expect(feedback).not.toMatch(/spawnKillBurst|dropCoins|killEnemyScoring/);
  });
});

describe('CFG.practice', () => {
  it('places every dummy inside the canvas and keeps walkers in bounds', () => {
    for (const d of CFG.practice.dummies) {
      expect(d.fx).toBeGreaterThan(0);
      expect(d.fx).toBeLessThan(1);
      expect(d.fy).toBeGreaterThan(0);
      expect(d.fy).toBeLessThan(1);
      // The narrowest canvas is 800 wide: a walker's whole lane stays on it.
      if (d.walk) {
        expect(d.fx * 800 - d.walk.amp).toBeGreaterThan(24);
        expect(d.fx * 800 + d.walk.amp).toBeLessThan(800 - 24);
      }
    }
  });

  it('has a weapon for each digit key', () => {
    expect(WEAPONS.length).toBeLessThanOrEqual(10);
  });
});
