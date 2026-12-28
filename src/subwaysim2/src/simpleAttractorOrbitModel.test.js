import test from 'node:test';
import assert from 'node:assert/strict';
import {
  advanceAttractorOrbit,
  createSolarSystemAttractorPreset,
  createSolarSystemAttractorSeeds,
  normalizeAttractorSpinAxis,
  sanitizeSimpleAttractorOrbitSettings,
  SIMPLE_ATTRACTOR_ORBIT_DEFAULTS
} from './simpleAttractorOrbitModel.js';
import { createSolarSystemBodies } from './solarSystemModel.js';

test('solar-system attractor presets carry ephemeris states and scene-scaled PN settings', () => {
  const date = new Date('2026-01-01T00:00:00Z');
  const bodies = createSolarSystemBodies(date);
  const seeds = createSolarSystemAttractorSeeds(date);
  const preset = createSolarSystemAttractorPreset({ attractors: [] }, 'gr-1-5pn', date);

  assert.equal(seeds.length, bodies.length);
  assert.deepEqual(seeds.map(({ name }) => name), bodies.map(({ name }) => name));
  assert.deepEqual(seeds[1].position, bodies[1].position);
  assert.deepEqual(seeds[1].velocity, bodies[1].velocity);
  assert.deepEqual(seeds[1].spinAxis, bodies[1].spinAxis);
  assert.ok(Math.abs(Math.hypot(...seeds[1].spinAxis) - 1) < 1e-12);
  assert.equal(seeds[1].magnitude, bodies[1].mass);
  assert.equal(preset.fixedAttractors, false);
  assert.equal(preset.orbitalDynamicsModel, 'gr-1-5pn');
  assert.equal(preset.orbitalGravitationalConstant, SIMPLE_ATTRACTOR_ORBIT_DEFAULTS.orbitalGravitationalConstant);
  assert.equal(preset.orbitalSpeedOfLight, SIMPLE_ATTRACTOR_ORBIT_DEFAULTS.orbitalSpeedOfLight);
  assert.equal(preset.timeScale, 0.42);
  assert.equal(preset.attractorPathsVisible, true);
});

test('spin axes are normalized and invalid or zero axes use the scene-up fallback', () => {
  assert.deepEqual(normalizeAttractorSpinAxis([0, 3, 4]), [0, 0.6, 0.8]);
  assert.deepEqual(normalizeAttractorSpinAxis([0, 0, 0]), [0, 1, 0]);
  assert.deepEqual(normalizeAttractorSpinAxis([1, NaN, 0]), [0, 1, 0]);
});

test('orbital settings sanitize to supported physical ranges', () => {
  assert.deepEqual(sanitizeSimpleAttractorOrbitSettings({
    orbitalDynamicsModel: 'unsupported',
    orbitalGravitationalConstant: -1,
    orbitalSpeedOfLight: Infinity,
    orbitalSoftening: 0,
    orbitalMaximumStepYears: 1
  }), {
    ...SIMPLE_ATTRACTOR_ORBIT_DEFAULTS,
    orbitalGravitationalConstant: 0,
    orbitalSoftening: 1e-9,
    orbitalMaximumStepYears: 0.01
  });
});

test('1.5PN orbit stepping advances bodies and respects the selected speed of light', () => {
  const initial = [
    { name: 'Sun', mass: 1, pos: [0, 0, 0], vel: [0, 0, 0], spinAxis: [0, 1, 0], spinAngularMomentum: [0, 0, 0], j2: 0, equatorialRadius: 0 },
    { name: 'Planet', mass: 0.001, pos: [1, 0, 0], vel: [0, 5, 0], spinAxis: [0, 1, 0], spinAngularMomentum: [0, 0, 0], j2: 0, equatorialRadius: 0 }
  ];
  const fastLight = structuredClone(initial);
  const slowLight = structuredClone(initial);

  const fastResult = advanceAttractorOrbit(fastLight, 0.001, {
    orbitalDynamicsModel: 'gr-1-5pn',
    orbitalGravitationalConstant: 1,
    orbitalSpeedOfLight: 100,
    orbitalSoftening: 1e-9,
    orbitalMaximumStepYears: 0.001
  });
  advanceAttractorOrbit(slowLight, 0.001, {
    orbitalDynamicsModel: 'gr-1-5pn',
    orbitalGravitationalConstant: 1,
    orbitalSpeedOfLight: 10,
    orbitalSoftening: 1e-9,
    orbitalMaximumStepYears: 0.001
  });

  assert.ok(fastResult.substeps >= 1);
  assert.notDeepEqual(fastLight[1].pos, initial[1].pos);
  assert.notDeepEqual(fastLight[1].vel, slowLight[1].vel);
});
