import assert from 'node:assert/strict';
import test from 'node:test';
import {
  calculateFocusBeamDirection,
  calculatePlasmaFocusBeam,
  PLASMA_FOCUS_ION_SPECIES,
  samplePlasmaFocusTrajectory
} from './plasmaFocusModel.js';

test('focus-beam direction composes bounded flow and tube cant angles', () => {
  const direction = calculateFocusBeamDirection({
    inward: [1, 0, 0],
    flowTangent: [0, 1, 0],
    tubeDirection: [0, 0, 1],
    flowRelativeCantDegrees: 30,
    tubeAxisCantDegrees: 20
  });
  assert.ok(Math.abs(Math.hypot(...direction) - 1) < 1e-12);
  assert.ok(direction[0] > 0 && direction[1] > 0 && direction[2] > 0);
  assert.deepEqual(calculateFocusBeamDirection({
    inward: [0, 0, 0],
    flowTangent: [0, 0, 0],
    tubeDirection: [0, 0, 0]
  }), [0, 0, 0]);
});

test('plasma focus beam applies defaults, species fallback, and launcher bounds', () => {
  const defaults = calculatePlasmaFocusBeam();
  assert.equal(defaults.ionSpecies, 'deuteron');
  assert.equal(defaults.ionMassAMU, PLASMA_FOCUS_ION_SPECIES.deuteron.massAMU);
  assert.equal(defaults.launcherCount, 16);
  assert.equal(defaults.waveModulationEnabled, true);

  const fallback = calculatePlasmaFocusBeam({
    acceleratorVoltageKV: null,
    ionSpecies: 'unknown',
    launcherCount: 0,
    waveModulationDepth: 0,
    wavePosition: {}
  });
  assert.equal(fallback.acceleratorVoltageKV, 30);
  assert.equal(fallback.ionMassAMU, PLASMA_FOCUS_ION_SPECIES.deuteron.massAMU);
  assert.equal(fallback.launcherCount, 1);
  assert.equal(fallback.waveModulationEnabled, false);
  assert.ok(Number.isFinite(fallback.instantaneousVoltageKV));
});

test('trajectory sampling handles zero travel length and inactive over-range ages', () => {
  const beam = calculatePlasmaFocusBeam();
  const origin = { x: 1, y: 2, z: 3 };
  const direction = { x: 1, y: 0, z: 0 };
  const zeroLength = samplePlasmaFocusTrajectory({
    origin,
    direction,
    beam,
    ageSeconds: 0,
    travelLengthM: 0
  });
  assert.equal(zeroLength.progress, 0);
  assert.deepEqual(zeroLength.position, origin);

  const expired = samplePlasmaFocusTrajectory({
    origin,
    direction,
    beam,
    ageSeconds: 10,
    travelLengthM: 0.1
  });
  assert.equal(expired.active, false);
  assert.equal(expired.progress, 1);
});
