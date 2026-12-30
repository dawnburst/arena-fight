import { describe, expect, it } from 'vitest';
import {
  beamFirstNode,
  extendSegment,
  nearestOnSegment,
  nearSideNodes,
  segmentCircleT,
  sweptNodeHit,
} from '../src/weakPointSweep.js';

const R = 8; // CFG.boss.weakPoint.hitRadius

describe('segmentCircleT', () => {
  it('finds a fast bullet that passes through a node between two steps', () => {
    // 60 px step (far faster than 520 px/s): both ends are outside the node.
    const t = segmentCircleT(-30, 0, 30, 0, 0, 0, R);
    expect(t).toBeCloseTo((30 - R) / 60, 5);
    // The old point test at either end would have missed.
    expect(Math.hypot(-30, 0)).toBeGreaterThan(R);
    expect(Math.hypot(30, 0)).toBeGreaterThan(R);
  });

  it('misses a node that is further than the radius from the segment', () => {
    expect(segmentCircleT(-30, 0, 30, 0, 0, R + 0.5, R)).toBeNull();
  });

  it('misses when the node is beyond either end of the segment', () => {
    expect(segmentCircleT(0, 0, 10, 0, 30, 0, R)).toBeNull();
    expect(segmentCircleT(0, 0, 10, 0, -30, 0, R)).toBeNull();
  });

  it('counts a grazing hit and returns 0 when the start is already inside', () => {
    expect(segmentCircleT(-30, 0, 30, 0, 0, R - 0.01, R)).not.toBeNull();
    expect(segmentCircleT(-30, 0, 30, 0, 0, R, R)).not.toBeNull(); // tangent
    expect(segmentCircleT(2, 1, 30, 0, 0, 0, R)).toBe(0);
  });

  it('handles a zero-length segment as a point test', () => {
    expect(segmentCircleT(3, 0, 3, 0, 0, 0, R)).toBe(0);
    expect(segmentCircleT(20, 0, 20, 0, 0, 0, R)).toBeNull();
  });
});

describe('nearestOnSegment', () => {
  it('clamps to the segment ends and projects inside', () => {
    expect(nearestOnSegment(5, 3, 0, 0, 10, 0)).toEqual({ x: 5, y: 0 });
    expect(nearestOnSegment(-4, 3, 0, 0, 10, 0)).toEqual({ x: 0, y: 0 });
    expect(nearestOnSegment(40, 3, 0, 0, 10, 0)).toEqual({ x: 10, y: 0 });
  });
});

describe('extendSegment', () => {
  it('extends along the direction of travel', () => {
    expect(extendSegment(0, 0, 10, 0, 6)).toEqual({ x: 16, y: 0 });
    const d = extendSegment(0, 0, 3, 4, 5);
    expect(d.x).toBeCloseTo(6, 6);
    expect(d.y).toBeCloseTo(8, 6);
  });
  it('leaves a zero-length segment where it is', () => {
    expect(extendSegment(5, 5, 5, 5, 6)).toEqual({ x: 5, y: 5 });
  });
});

describe('sweptNodeHit', () => {
  const nodes = [
    { x: 0, y: 58 },
    { x: 58, y: 0 },
  ];
  it('finds an aligned near-side node when the body overlap fires first', () => {
    // The bullet first overlaps the body (radius 66 + 4) at y = 69 and moves 8.7
    // px per step: the node (y 58, radius 8) is out of reach of that step alone.
    const hit = sweptNodeHit({ px: 0, py: 77.7, x: 0, y: 69, nodes, radius: R, ahead: 16 });
    expect(hit?.index).toBe(0);
    // Without the look-ahead the same step misses (the AF-0016 defect).
    expect(sweptNodeHit({ px: 0, py: 77.7, x: 0, y: 69, nodes, radius: R, ahead: 0 })).toBeNull();
  });
  it('misses a node more than the radius off the line', () => {
    expect(
      sweptNodeHit({ px: 12, py: 77.7, x: 12, y: 69, nodes, radius: R, ahead: 16 }),
    ).toBeNull();
  });
  it('takes the nearest of several nodes along the path', () => {
    const two = [
      { x: 0, y: 40 },
      { x: 0, y: 58 },
    ];
    const hit = sweptNodeHit({ px: 0, py: 77.7, x: 0, y: 69, nodes: two, radius: R, ahead: 40 });
    expect(hit?.index).toBe(1);
  });
});

describe('beamFirstNode', () => {
  it('reports the first node along the beam only, once', () => {
    const nodes = [
      { x: 200, y: 4 },
      { x: 120, y: -3 },
      { x: 300, y: 0 },
    ];
    const hit = beamFirstNode({ ax: 0, ay: 0, bx: 1000, by: 0, nodes, radius: R });
    expect(hit.index).toBe(1);
    expect(hit.x).toBeGreaterThan(110);
    expect(hit.x).toBeLessThan(125);
  });
  it('reports nothing when the beam misses every node', () => {
    const nodes = [{ x: 100, y: R + 1 }];
    expect(beamFirstNode({ ax: 0, ay: 0, bx: 1000, by: 0, nodes, radius: R })).toBeNull();
  });
  it('ignores nodes behind the shooter', () => {
    expect(
      beamFirstNode({ ax: 0, ay: 0, bx: 1000, by: 0, nodes: [{ x: -50, y: 0 }], radius: R }),
    ).toBeNull();
  });
});

describe('nearSideNodes (beam near-side rule)', () => {
  // Beam from the west along +x through a boss centred at (500, 0).
  const beam = [0, 0, 1000, 0];
  const near = { x: 500 - 58, y: 0 };
  const far = { x: 500 + 58, y: 0 };
  it('keeps a node on the shooter side of the centre and the beam hits it', () => {
    const nodes = nearSideNodes([near, far], 500, 0, ...beam);
    expect(nodes).toEqual([near]);
    const hit = beamFirstNode({ ax: 0, ay: 0, bx: 1000, by: 0, nodes, radius: R });
    expect(hit.node).toBe(near);
  });
  it('drops a far-side node that the beam crosses, so it is not hit', () => {
    const nodes = nearSideNodes([far], 500, 0, ...beam);
    expect(nodes).toEqual([]);
    expect(beamFirstNode({ ax: 0, ay: 0, bx: 1000, by: 0, nodes, radius: R })).toBeNull();
  });
  it('splits at the perpendicular through the centre, a node on it is near', () => {
    expect(nearSideNodes([{ x: 500, y: 58 }], 500, 0, ...beam)).toHaveLength(1);
    expect(nearSideNodes([{ x: 500.5, y: 58 }], 500, 0, ...beam)).toHaveLength(0);
  });
  it('follows the beam direction', () => {
    // Beam from the east: the node at x = 558 is now the near one.
    expect(nearSideNodes([near, far], 500, 0, 1000, 0, 0, 0)).toEqual([far]);
  });
});
