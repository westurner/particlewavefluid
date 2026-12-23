import assert from 'node:assert/strict';
import test from 'node:test';
import {
  PHYSICAL_SWIRL_CORRELATE_OPTIONS,
  runJsTangentialSwirlBenchmark,
  superfluidVortexSpeed,
  oamJzOverEnergy,
} from './tangentialSwirlModels.js';

test('six physical tangential swirl correlates are registered', () => {
  assert.equal(PHYSICAL_SWIRL_CORRELATE_OPTIONS.length, 6);
  const ids = new Set(PHYSICAL_SWIRL_CORRELATE_OPTIONS.map((o) => o.id));
  assert.equal(ids.size, 6);
});

test('JS benchmark matches Rust/Python literature check figures', () => {
  const b = runJsTangentialSwirlBenchmark();
  assert.ok(b.faradayCirculationErr < 1e-12);
  assert.equal(b.betatronResidual, 0);
  assert.ok(Math.abs(b.he4KappaM2S - 9.969297641679733e-8) < 1e-19);
  assert.ok(Math.abs(b.prLifetime1AuBeta1Yr - 400.49392668784685) < 1e-9);
  assert.ok(Math.abs(b.gpbLtPredictedMasYr - 41.062890948443574) < 1e-9);
  assert.ok(Math.abs(b.ltWorkDotProduct) < 1e-12);
  assert.ok(Math.abs(b.ltDoubleRadiusRatio - 8.0) < 1e-12);
  assert.ok(Math.abs(b.coriolisF45NSInv - 1.0312607931384281e-4) < 1e-16);
  assert.ok(Math.abs(b.coriolisWorkDotProduct) < 1e-12);
  assert.ok(b.ss73ContinuityRelErr < 1e-12);
});

test('superfluid vortex velocity and OAM ratio obey exact scaling laws', () => {
  const v1 = superfluidVortexSpeed(1, 6.6464764e-27, 1.0e-3);
  const v2 = superfluidVortexSpeed(1, 6.6464764e-27, 2.0e-3);
  assert.ok(Math.abs(v1 / v2 - 2.0) < 1e-12);
  const omega = 2.0 * Math.PI * (299792458.0 / 532e-9);
  assert.ok(Math.abs(oamJzOverEnergy(5, omega) * omega - 5.0) < 1e-12);
});
