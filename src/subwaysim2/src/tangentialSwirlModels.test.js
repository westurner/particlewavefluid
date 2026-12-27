import assert from 'node:assert/strict';
import test from 'node:test';
import {
  GEOMETRIC_SWIRL_MODE_OPTIONS,
  PHYSICAL_SWIRL_CORRELATE_OPTIONS,
  TURNER_MODEL_18_BRANCH_OPTIONS,
  geometricSwirlModeIndex,
  isSwirlModeAdmissibleForTurnerBranch,
  qfimFromFubiniStudy,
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

test('three-mode geometric swirl selector and Drori/QT-4/QT-7 checks pass', () => {
  assert.equal(GEOMETRIC_SWIRL_MODE_OPTIONS.length, 4);
  assert.equal(geometricSwirlModeIndex('off'), 0);
  assert.equal(geometricSwirlModeIndex('berry-gyro'), 1);
  assert.equal(geometricSwirlModeIndex('plucker-vortex'), 2);
  assert.equal(geometricSwirlModeIndex('dual-schubert-torque'), 3);
  assert.equal(qfimFromFubiniStudy(0.75), 3.0);

  const b = runJsTangentialSwirlBenchmark();
  assert.ok(Math.abs(b.berryGyroWorkDotProduct) < 1e-12);
  assert.ok(b.lambOseenCircRatio > 0.0 && b.lambOseenCircRatio < 1.0);
  assert.equal(b.kahlerCushionAtNode, 2.5);
  assert.equal(b.dualSchubertTorqueSum, 0);
  assert.ok(Math.abs(b.droriKerrThreePhotonRelErr - 0.5) < 1e-12);
  assert.ok(Math.abs(b.droriMcGuireThreeBodyRelErr - 1.0 / 3.0) < 1e-12);
  assert.equal(b.droriTeLambdaBoostRatio, 4.0);
  assert.equal(TURNER_MODEL_18_BRANCH_OPTIONS.length, 2);
  assert.equal(isSwirlModeAdmissibleForTurnerBranch('model18a', 'off'), true);
  assert.equal(isSwirlModeAdmissibleForTurnerBranch('model18a', 'berry-gyro'), true);
  assert.equal(isSwirlModeAdmissibleForTurnerBranch('model18a', 'plucker-vortex'), false);
  assert.equal(isSwirlModeAdmissibleForTurnerBranch('model18a', 'dual-schubert-torque'), false);
  assert.equal(isSwirlModeAdmissibleForTurnerBranch('model18b', 'berry-gyro'), true);
  assert.equal(isSwirlModeAdmissibleForTurnerBranch('model18b', 'plucker-vortex'), true);
  assert.equal(isSwirlModeAdmissibleForTurnerBranch('model18b', 'dual-schubert-torque'), true);
});

test('swirl selectors safely reject unknown modes and branches', () => {
  assert.equal(geometricSwirlModeIndex('unknown'), 0);
  assert.equal(isSwirlModeAdmissibleForTurnerBranch('model18b', 'off'), true);
  assert.equal(isSwirlModeAdmissibleForTurnerBranch('unknown', 'berry-gyro'), false);
});
