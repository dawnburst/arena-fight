import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { deflateSync } from 'node:zlib';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  checkImage,
  checkJob,
  DEFAULT_MAX_PARTIAL_PCT,
  formatTable,
} from '../scripts/art/check.mjs';
import { defaultExec, parseArgs, runJob } from '../scripts/art/job.mjs';
import { mainCheckoutRoot, parseOutputs, resolveJobDir } from '../scripts/art/jobFile.mjs';
import { decodePng } from '../scripts/art/png.mjs';
import { evaluateRateLimits, readRateLimits } from '../scripts/autodev/codex-gate.mjs';

// --- tiny PNG encoder for fixtures (8-bit; PNG filter type 0-4, per row) ---
const CRC = (() => {
  const t = [];
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = CRC[(c ^ b) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, body) {
  const out = Buffer.alloc(12 + body.length);
  out.writeUInt32BE(body.length, 0);
  out.write(type, 4, 'latin1');
  body.copy(out, 8);
  out.writeUInt32BE(crc32(out.subarray(4, 8 + body.length)), 8 + body.length);
  return out;
}
function paethPredict(a, b, c) {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  return pb <= pc ? b : c;
}
// pixel(x, y) -> [r,g,b,a]; rgba=false writes colour type 2 (no alpha).
// filter: PNG filter type 0-4 for every row, or a function (y) => type.
function png(w, h, pixel, rgba = true, filter = 0) {
  const ch = rgba ? 4 : 3;
  const stride = w * ch;
  const pix = Buffer.alloc(stride * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const p = pixel(x, y);
      for (let c = 0; c < ch; c++) pix[y * stride + x * ch + c] = p[c];
    }
  }
  const raw = Buffer.alloc((stride + 1) * h);
  for (let y = 0; y < h; y++) {
    const type = typeof filter === 'function' ? filter(y) : filter;
    raw[y * (stride + 1)] = type;
    for (let i = 0; i < stride; i++) {
      const at = (row, col) => (row < 0 || col < 0 ? 0 : pix[row * stride + col]);
      const cur = pix[y * stride + i];
      const left = at(y, i - ch);
      const up = at(y - 1, i);
      const upLeft = at(y - 1, i - ch);
      let pred = 0;
      if (type === 1) pred = left;
      else if (type === 2) pred = up;
      else if (type === 3) pred = (left + up) >> 1;
      else if (type === 4) pred = paethPredict(left, up, upLeft);
      raw[y * (stride + 1) + 1 + i] = (cur - pred) & 255;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8;
  ihdr[9] = rgba ? 6 : 2;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}
// A 64x64 frame: opaque 32x32 square in the middle, transparent elsewhere.
const square = (x, y) =>
  x >= 16 && x < 48 && y >= 16 && y < 48 ? [200, 30, 30, 255] : [0, 0, 0, 0];

let dir;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'art-'));
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

function write(name, buf) {
  const p = join(dir, name);
  writeFileSync(p, buf);
  return p;
}

describe('art:check', () => {
  const spec = { width: 64, height: 64 };

  it('passes a correct 64x64 RGBA frame', () => {
    const r = checkImage(write('ok.png', png(64, 64, square)), spec);
    expect(r.failures).toEqual([]);
    expect(r.size).toBe('64x64');
    expect(r.corners).toBe('clear');
  });

  it('fails on a missing file', () => {
    const r = checkImage(join(dir, 'nope.png'), spec);
    expect(r.failures).toHaveLength(1);
    expect(r.failures[0]).toMatch(/missing file/);
  });

  it('fails on a wrong size', () => {
    const r = checkImage(write('s.png', png(32, 32, square)), spec);
    expect(r.failures.join('\n')).toMatch(/wrong size 32x32, expected 64x64/);
  });

  it('fails when there is no alpha channel', () => {
    const r = checkImage(write('rgb.png', png(64, 64, square, false)), spec);
    expect(r.failures.join('\n')).toMatch(/no alpha channel/);
  });

  it('fails on an opaque background', () => {
    const r = checkImage(
      write(
        'bg.png',
        png(64, 64, () => [10, 10, 10, 255]),
      ),
      spec,
    );
    expect(r.failures.join('\n')).toMatch(/opaque background/);
  });

  it('fails on too many partly transparent pixels', () => {
    // half the image is alpha 128, corners stay clear
    const soft = (x, y) => (x >= 8 && x < 56 && y >= 8 && y < 56 ? [0, 0, 0, 128] : [0, 0, 0, 0]);
    const r = checkImage(write('soft.png', png(64, 64, soft)), spec);
    expect(r.failures.join('\n')).toMatch(/partly transparent pixels/);
    // a generous limit lets it through
    expect(checkImage(join(dir, 'soft.png'), spec, 90).failures).toEqual([]);
  });

  // 64x64 frame: opaque square plus `n` alpha-128 pixels in a row-major run (corners stay clear).
  const withPartial = (n) => (x, y) => {
    const i = y * 64 + x;
    return i >= 1000 && i < 1000 + n ? [0, 0, 0, 128] : square(x, y);
  };

  it('defaults to a 12 % limit', () => {
    expect(DEFAULT_MAX_PARTIAL_PCT).toBe(12);
  });

  it('passes new art with 5-12 % partial alpha and fails above the limit', () => {
    const mid = checkImage(write('mid.png', png(64, 64, withPartial(410))), spec); // ~10 %
    expect(mid.failures).toEqual([]);
    const over = checkImage(write('over.png', png(64, 64, withPartial(570))), spec); // ~14 %
    expect(over.failures.join('\n')).toMatch(/limit 12%/);
    // --max-partial style override
    expect(checkImage(join(dir, 'mid.png'), spec, 5).failures.join('\n')).toMatch(/limit 5%/);
    expect(checkImage(join(dir, 'over.png'), spec, 15).failures).toEqual([]);
  });

  it('exits 1 on a blurry reject at 24.1 % and 0 on a 10 % frame (CLI, no flag)', () => {
    const script = join(__dirname, '..', 'scripts', 'art', 'check.mjs');
    const run = (name, n) => {
      const jobDir = join(dir, name);
      mkdirSync(jobDir);
      const f = join(jobDir, 'out.png');
      writeFileSync(f, png(64, 64, withPartial(n)));
      writeFileSync(join(jobDir, 'job.md'), `# job\n- out: ${f} 64x64\n`);
      return spawnSync(process.execPath, [script, jobDir], { encoding: 'utf8' });
    };
    expect(run('blurry', 987).status).toBe(1); // 987 / 4096 = 24.1 %
    expect(run('fine', 410).status).toBe(0);
  });

  it('reports a file that is not a PNG', () => {
    const r = checkImage(write('bad.png', Buffer.from('hello')), spec);
    expect(r.failures[0]).toMatch(/cannot read PNG/);
  });

  it('checks every output listed in job.md', () => {
    const good = write('a.png', png(64, 64, square));
    const bad = join(dir, 'missing.png');
    writeFileSync(join(dir, 'job.md'), `# job\n- out: ${good} 64x64\n- out: ${bad} 64x64\n`);
    const { error, rows } = checkJob(dir);
    expect(error).toBeNull();
    expect(rows.map((r) => r.failures.length)).toEqual([0, 1]);
    expect(checkJob(join(dir, 'none')).error).toMatch(/no job.md/);
    writeFileSync(join(dir, 'job.md'), '# nothing\n');
    expect(checkJob(dir).error).toMatch(/lists no/);
  });

  it('parses out lines', () => {
    expect(parseOutputs('x\n- out: /a b/c.png 64x32\n* out: /d.png 8 x 8\n- note: no\n')).toEqual([
      { path: '/a b/c.png', width: 64, height: 32 },
      { path: '/d.png', width: 8, height: 8 },
    ]);
  });
});

describe('art:job', () => {
  const noSleep = () => Promise.resolve();
  const quiet = () => {};

  it('returns 1 without a job.md and never calls codex', async () => {
    const calls = [];
    const exec = (...a) => {
      calls.push(a);
      return { status: 0 };
    };
    const r = await runJob(dir, { exec, log: quiet });
    expect(r.code).toBe(1);
    expect(calls).toHaveLength(0);
  });

  it('queues exactly one message and returns 0 when DONE.txt appears', async () => {
    writeFileSync(join(dir, 'job.md'), '# job\n');
    writeFileSync(join(dir, 'DONE.txt'), 'stale\n'); // cleared before queueing
    const calls = [];
    const logs = [];
    let polls = 0;
    const r = await runJob(dir, {
      exec: (cmd, args) => {
        calls.push([cmd, args]);
        return { status: 0, stdout: '', stderr: '' };
      },
      sleep: async () => {
        if (++polls === 2) writeFileSync(join(dir, 'DONE.txt'), 'a.png 64x64 alpha yes\n');
      },
      log: (s) => logs.push(s),
    });
    expect(r.code).toBe(0);
    expect(calls).toHaveLength(1);
    expect(calls[0][0]).toBe('codex');
    expect(calls[0][1]).toEqual([
      'queue',
      '--thread',
      'Arena Fight Codex',
      '--resume',
      '--message',
      `Art job: read ${join(dir, 'job.md')} and do exactly that.`,
    ]);
    expect(logs.join('\n')).toContain('a.png 64x64 alpha yes');
  });

  it('returns 2 on timeout', async () => {
    writeFileSync(join(dir, 'job.md'), '# job\n');
    let t = 0;
    const r = await runJob(dir, {
      exec: () => ({ status: 0 }),
      timeoutMs: 1000,
      pollMs: 100,
      now: () => t,
      sleep: async (ms) => {
        t += ms + 400;
      },
      log: quiet,
    });
    expect(r.code).toBe(2);
    expect(r.message).toMatch(/timeout/);
  });

  it('returns 3 when the session is not found / queue fails', async () => {
    writeFileSync(join(dir, 'job.md'), '# job\n');
    const r = await runJob(dir, {
      exec: () => ({
        status: 1,
        stdout: '',
        stderr: 'Error: no session named "Arena Fight Codex"\n',
      }),
      sleep: noSleep,
      log: quiet,
    });
    expect(r.code).toBe(3);
    expect(r.message).toMatch(/no session named/);
  });

  it('parses --timeout', () => {
    expect(parseArgs(['x', '--timeout', '3'])).toEqual({ dir: 'x', timeoutMin: 3 });
    expect(parseArgs(['x']).timeoutMin).toBe(15);
  });
});

describe('codex gate', () => {
  const resp = (weekly, resetsAt = 2000) => ({
    rateLimitsByLimitId: {
      codex: {
        primary: { usedPercent: 9, windowDurationMins: 300, resetsAt: 1500 },
        secondary: { usedPercent: weekly, windowDurationMins: 10080, resetsAt },
      },
    },
  });

  it('proceeds below 50 % and reports the figure and reset', () => {
    const r = evaluateRateLimits(resp(8), 1000);
    expect(r).toMatchObject({ code: 0, ok: true, weekly: 8, fiveHour: 9, resetsAt: 2000 });
  });

  it('waits at or above 50 %', () => {
    expect(evaluateRateLimits(resp(49), 1000).code).toBe(0);
    const r = evaluateRateLimits(resp(50), 1000);
    expect(r).toMatchObject({ code: 2, ok: false, reason: 'weekly', weekly: 50 });
  });

  it('treats a passed reset as rolled over', () => {
    expect(evaluateRateLimits(resp(90, 900), 1000)).toMatchObject({ code: 0, weekly: 0 });
  });

  it('is unreadable for a response without a weekly window', () => {
    expect(evaluateRateLimits({}, 0).code).toBe(3);
    expect(
      evaluateRateLimits(
        { rateLimits: { primary: { usedPercent: 1, windowDurationMins: 300 } } },
        0,
      ).code,
    ).toBe(3);
  });

  it('falls back to the plain rateLimits snapshot', () => {
    const snap = resp(20).rateLimitsByLimitId.codex;
    expect(evaluateRateLimits({ rateLimits: snap }, 1000).weekly).toBe(20);
  });
});

describe('helpers', () => {
  it('resolves job dirs against the given root and keeps absolute ones', () => {
    expect(resolveJobDir('art-work/X/a', '/root')).toBe('/root/art-work/X/a');
    expect(resolveJobDir('/abs/x', '/root')).toBe('/abs/x');
    expect(mainCheckoutRoot()).toMatch(/^\//);
  });

  it('formats a table with a result column', () => {
    const t = formatTable([
      {
        path: '/a/out/x.png',
        size: '64x64',
        alpha: 'yes',
        corners: 'clear',
        partial: '0.0%',
        failures: [],
      },
      {
        path: '/a/out/y.png',
        size: '-',
        alpha: '-',
        corners: '-',
        partial: '-',
        failures: ['boom'],
      },
    ]);
    expect(t).toMatch(/out\/x\.png\s+64x64\s+yes\s+clear\s+0\.0%\s+ok/);
    expect(t).toMatch(/out\/y\.png.*FAIL/);
  });

  it('defaultExec reports status and output of a real process', () => {
    const ok = defaultExec(process.execPath, ['-e', 'process.stdout.write("hi")']);
    expect(ok).toMatchObject({ status: 0, stdout: 'hi' });
    expect(defaultExec('definitely-not-a-command-xyz', []).status).not.toBe(0);
  });

  it('rejects non-PNG data and decodes RGB', () => {
    expect(() => decodePng(Buffer.from('nope, not a png'))).toThrow(/not a PNG/);
    expect(decodePng(png(2, 2, () => [1, 2, 3, 255], false)).hasAlpha).toBe(false);
  });
});

describe('codex gate child process', () => {
  const server = (body) => {
    const f = join(dir, 'fake.mjs');
    writeFileSync(f, body);
    return { cmd: process.execPath, args: [f], timeoutMs: 3000 };
  };
  const rl = {
    rateLimits: { secondary: { usedPercent: 12, windowDurationMins: 10080, resetsAt: 9 } },
  };

  it('does the handshake and returns the rate limits', async () => {
    const opts = server(`
      import { createInterface } from 'node:readline';
      createInterface({ input: process.stdin }).on('line', (l) => {
        const m = JSON.parse(l);
        if (m.id === 1) console.log(JSON.stringify({ id: 1, result: {} }));
        if (m.id === 2) console.log(JSON.stringify({ id: 2, result: ${JSON.stringify(rl)} }));
      });`);
    expect(await readRateLimits(opts)).toEqual(rl);
  });

  it('rejects on a JSON-RPC error', async () => {
    const opts = server(`
      import { createInterface } from 'node:readline';
      createInterface({ input: process.stdin }).on('line', (l) => {
        const m = JSON.parse(l);
        console.log('not json');
        console.log(JSON.stringify({ id: m.id, error: { message: 'denied' } }));
      });`);
    await expect(readRateLimits(opts)).rejects.toThrow(/initialize: denied/);
  });

  it('rejects when the process exits early, never starts, or hangs', async () => {
    await expect(readRateLimits(server('process.exit(1)'))).rejects.toThrow(/exited/);
    await expect(
      readRateLimits({ cmd: 'definitely-not-a-command-xyz', args: [], timeoutMs: 1000 }),
    ).rejects.toThrow();
    const hang = server('setInterval(() => {}, 1000)');
    await expect(readRateLimits({ ...hang, timeoutMs: 200 })).rejects.toThrow(/within 200 ms/);
  });
});

describe('decodePng filters', () => {
  const W = 7;
  const H = 6;
  // varied colour and alpha (0, 255, mid values) so every filter does real work
  const alphas = [0, 255, 1, 128, 254, 77, 200];
  const pix = (x, y) => [
    (x * 37 + y * 11) & 255,
    (x * 5 + y * 71 + 9) & 255,
    (x * y * 13 + 200) & 255,
    alphas[(x * 3 + y * 5) % alphas.length],
  ];
  const expected = Uint8Array.from({ length: W * H }, (_, i) => pix(i % W, Math.floor(i / W))[3]);
  const names = { 1: 'Sub', 2: 'Up', 3: 'Average', 4: 'Paeth' };

  for (const type of [1, 2, 3, 4]) {
    it(`decodes filter ${type} (${names[type]}) alpha byte for byte`, () => {
      const r = decodePng(png(W, H, pix, true, type));
      expect(r.width).toBe(W);
      expect(r.height).toBe(H);
      expect(r.hasAlpha).toBe(true);
      expect(Array.from(r.alpha)).toEqual(Array.from(expected));
    });
  }

  it('decodes a different filter on every row', () => {
    const r = decodePng(png(W, H, pix, true, (y) => y % 5));
    expect(r.width).toBe(W);
    expect(r.height).toBe(H);
    expect(Array.from(r.alpha)).toEqual(Array.from(expected));
  });
});
