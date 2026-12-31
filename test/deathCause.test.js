import { readFileSync } from 'node:fs';
import { resolve as resolvePath } from 'node:path';
import { describe, expect, it } from 'vitest';
import { deathCauseLabel, RUNTIME_ENEMY_TYPES } from '../src/deathCause.js';
import { ENEMY_BESTIARY } from '../src/enemies.js';

const PREFIX = 'Killed by: ';
const SRC = readFileSync(resolvePath(process.cwd(), 'src/scenes/GameScene.js'), 'utf8');
const ENEMY_TYPES = [
  ...ENEMY_BESTIARY.map((e) => e.id).filter((id) => !id.startsWith('boss')),
  'splitter-child',
];

// Every literal source passed to damagePlayer(...) plus every
// `lastDamageSource = ` assignment, as literal strings or `prefix:${...}` templates.
function scanSources() {
  const found = new Set();
  const grab = (chunk) => {
    for (const m of chunk.matchAll(/'([a-z]+:[A-Za-z]+)'/g)) found.add(m[1]);
    for (const m of chunk.matchAll(/`([a-z]+:)\$\{/g)) found.add(`${m[1]}<type>`);
  };
  for (const m of SRC.matchAll(/damagePlayer\(([^;]*?)\);/gs)) grab(m[1]);
  for (const m of SRC.matchAll(/lastDamageSource\s*=\s*([^;]+);/g)) grab(m[1]);
  return [...found];
}

const resolve = (s) => (s.endsWith('<type>') ? s.replace('<type>', 'swarmer') : s);

describe('deathCauseLabel', () => {
  it('finds the known damage sources in GameScene', () => {
    expect(scanSources()).toEqual(
      expect.arrayContaining([
        'boss:nova',
        'boss:beamSweep',
        'boss:gravityWell',
        'boss:dotField',
        'boss:charge',
        'explosion:bomber',
        'hazard:poison',
        'contact:<type>',
        'projectile:<type>',
      ]),
    );
  });

  it('maps every source found in GameScene', () => {
    for (const s of scanSources()) {
      const label = deathCauseLabel(resolve(s));
      expect(label, s).toBeTruthy();
      expect(typeof label).toBe('string');
    }
  });

  it('maps contact and projectile sources for every enemy type and the boss', () => {
    for (const t of [...ENEMY_TYPES, 'boss']) {
      expect(deathCauseLabel(`contact:${t}`), t).toBeTruthy();
      expect(deathCauseLabel(`projectile:${t}`), t).toBeTruthy();
    }
    expect(deathCauseLabel('contact:boss')).toBe('the boss');
  });

  it('labels the runtime-only types', () => {
    expect(deathCauseLabel('contact:missile')).toBe('Homing missile');
    expect(deathCauseLabel('contact:decoy')).toBe('Boss clone');
    expect(deathCauseLabel('projectile:decoy')).toBe('Clone fireball');
  });

  it('labels every bestiary id and runtime type for contact and projectile', () => {
    const ids = [
      ...ENEMY_BESTIARY.map((e) => e.id).filter((id) => !id.startsWith('boss')),
      ...(RUNTIME_ENEMY_TYPES ?? []),
    ];
    expect(RUNTIME_ENEMY_TYPES).toEqual(
      expect.arrayContaining(['missile', 'decoy', 'splitter-child']),
    );
    for (const id of ids) {
      for (const kind of ['contact', 'projectile']) {
        const label = deathCauseLabel(`${kind}:${id}`);
        expect(label, `${kind}:${id}`).toBeTruthy();
        expect((PREFIX + label).length, `${kind}:${id}`).toBeLessThanOrEqual(34);
      }
    }
  });

  it('returns null for unknown, test, empty and non-string sources', () => {
    for (const s of [
      undefined,
      null,
      '',
      'unknown',
      'test',
      'projectile:unknown',
      'contact:unknown',
      'foo:bar',
      42,
      {},
    ]) {
      expect(deathCauseLabel(s), String(s)).toBeNull();
    }
  });

  it('keeps every label, with the Killed by prefix, within 34 characters', () => {
    const all = [
      ...scanSources().map(resolve),
      ...ENEMY_TYPES.flatMap((t) => [`contact:${t}`, `projectile:${t}`]),
      'contact:boss',
      'projectile:boss',
    ];
    for (const s of all) {
      const label = deathCauseLabel(s);
      expect(label, s).toBeTruthy();
      expect((PREFIX + label).length, s).toBeLessThanOrEqual(34);
    }
  });
});
