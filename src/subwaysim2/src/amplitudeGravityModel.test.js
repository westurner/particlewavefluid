import assert from 'node:assert/strict';
import test from 'node:test';
import {
  AMPLITUDE_GRAVITY_MODES,
  DIFFERENCE_REFERENCE_OPTIONS,
  AMPLITUDE_GRAVITY_PATH_HISTORY_CAPACITY,
  AMPLITUDE_GRAVITY_STREAMLINE_SEGMENTS,
  AMPLITUDE_GRAVITY_STREAMLINES_PER_BODY,
  appendAmplitudeGravityPathSample,
  calculateSystemInvariants,
  calculateWeakFieldObservables,
  compareSystemInvariants,
  createPositiveGrassmannianCell,
  evaluateAmplitudeChannels,
  evaluateGeneralRelativityPair,
  evaluateNBodyAmplitudeGravity,
  evaluateNBodyGr15PnReference,
  integrateNBodyVelocityVerlet,
  sanitizeAmplitudeGravity,
  scoreGravityModelsAgainstGr15Pn,
  writeAmplitudeGravityPathSegments,
  updateAmplitudeGravityStreamlines
} from './amplitudeGravityModel.js';
import { createSolarSystemBodies } from './solarSystemModel.js';
import { propagateKeplerianTwoBody, stateToKeplerianElements } from './keplerianModel.js';

test('streamline settings are bounded and colors are validated', () => {
  const settings = sanitizeAmplitudeGravity({ showStreamlines: true, streamlineLength: 100, streamlineColor: 'red', streamlineOpacity: -1 });
  assert.equal(settings.showStreamlines, true);
  assert.equal(settings.streamlineLength, 24);
  assert.equal(settings.streamlineColor, '#59dbe0');
  assert.equal(settings.streamlineOpacity, 0);
});

test('gravity softening preserves sub-AU physical scales while clamping singular zero input', () => {
  assert.equal(sanitizeAmplitudeGravity({ softening: 1e-8 }).softening, 1e-8);
  assert.equal(sanitizeAmplitudeGravity({ softening: 0 }).softening, 1e-9);
});

test('acceleration difference reference dropdown supports Newtonian and GR 1.5 PN', () => {
  assert.deepEqual(
    DIFFERENCE_REFERENCE_OPTIONS.map(({ value, label }) => [value, label]),
    [
      ['none', 'Off'],
      ['newtonian', 'Show acceleration difference from Newtonian'],
      ['gr-1-5pn', 'Show acceleration difference from GR 1.5 PN']
    ]
  );
  assert.equal(sanitizeAmplitudeGravity({ showDifference: true }).differenceReference, 'newtonian');
  assert.equal(sanitizeAmplitudeGravity({ differenceReference: 'gr-1-5pn' }).showDifference, true);
  assert.equal(sanitizeAmplitudeGravity({ differenceReference: 'none' }).showDifference, false);

  const bodies = [
    { mass: 10, position: [0, 0, 0], velocity: [0, 0, 0], spinAxis: [0, 1, 0], spinAngularVelocity: [0, 1e-3, 0] },
    { mass: 0.01, position: [1, 0, 0], velocity: [0, 0, 3], spinAxis: [0, 1, 0], spinAngularVelocity: [0, 0, 0] }
  ];
  const gr15 = evaluateNBodyGr15PnReference(bodies, { grSpeedOfLight: 20 });
  const newt = evaluateNBodyAmplitudeGravity(bodies, { mode: 'newtonian', grSpeedOfLight: 20 });
  assert.ok(gr15.accelerations[1].every(Number.isFinite));
  const delta = Math.hypot(
    gr15.accelerations[1][0] - newt.accelerations[1][0],
    gr15.accelerations[1][1] - newt.accelerations[1][1],
    gr15.accelerations[1][2] - newt.accelerations[1][2]
  );
  assert.ok(delta > 1e-6);
});

test('all Turner models and signals-ddf score tightly against GR 1.5PN on real solar system bodies', () => {
  const bodies = createSolarSystemBodies();
  const scoreboard = scoreGravityModelsAgainstGr15Pn(bodies);
  const byMode = Object.fromEntries(scoreboard.map((row) => [row.mode, row]));
  for (const id of ['turner-3-6', 'turner-12', 'turner-14a', 'turner-15a', 'turner-16a', 'turner-17a']) {
    assert.ok(byMode[id].maxRelativeError < 5e-10, `${id}: ${byMode[id].maxRelativeError}`);
    assert.ok(byMode[id].maxRelativeError < byMode.newtonian.maxRelativeError, `${id} should beat Newtonian vs GR 1.5PN`);
    assert.ok(byMode[id].scoreLog10 > 9.5);
  }
  for (const id of ['signals-ddf', 'turner-13', 'turner-14b', 'turner-15b', 'turner-16b', 'turner-17b']) {
    assert.ok(byMode[id].maxRelativeError < 5e-9, `${id}: ${byMode[id].maxRelativeError}`);
    assert.ok(byMode[id].scoreLog10 > 8.5);
  }
});

test('evaluateNBodyAmplitudeGravity actually dispatches distinct Turner UV/IR factors (and documents shared 1PN baselines)', () => {
  const bodies = [
    { name: 'Sun', mass: 1, position: [0, 0, 0], velocity: [0, 0, 0] },
    { name: 'Mercury', mass: 1.66e-7, position: [0.39, 0, 0], velocity: [0, 1.6, 0] }
  ];
  const cfg = { gravitationalConstant: 1, grSpeedOfLight: 63241.077, softening: 1e-9, turnerAlphaQg: 0.05, turnerKappaIr: 0.1 };
  const accelMag = (mode) => Math.hypot(...evaluateNBodyAmplitudeGravity(bodies, { ...cfg, mode }).accelerations[1]);
  const aGr = accelMag('general-relativity');
  const ratio = (mode) => accelMag(mode) / aGr;

  // Baseline / non-UV-running models share exact GR 1PN factor = 1.0 in N-body mode
  for (const id of ['signals-ddf', 'turner-3-6', 'turner-12', 'turner-13']) {
    assert.ok(Math.abs(ratio(id) - 1.0) < 1e-12, `${id} ratio=${ratio(id)}`);
  }
  // Tier 14: 1 + 0.04 * alpha_QG (unscreened by kappa_IR)
  for (const id of ['turner-14a', 'turner-14b']) {
    assert.ok(Math.abs(ratio(id) - (1 + 0.04 * 0.05)) < 1e-12, `${id} ratio=${ratio(id)}`);
  }
  // Tier 15: 1 + 0.0958 * alpha_QG (unscreened by kappa_IR)
  for (const id of ['turner-15a', 'turner-15b']) {
    assert.ok(Math.abs(ratio(id) - (1 + 0.0958 * 0.05)) < 1e-12, `${id} ratio=${ratio(id)}`);
  }
  // Tier 16: (1 + 0.0958 * alpha_QG) * exp(-kappa_IR)
  const expected16 = (1 + 0.0958 * 0.05) * Math.exp(-0.1);
  for (const id of ['turner-16a', 'turner-16b']) {
    assert.ok(Math.abs(ratio(id) - expected16) < 1e-12, `${id} ratio=${ratio(id)}`);
  }
  // Tier 17: exact eq-p1-g17-full = W_Cayley(0) * F_17(alpha_QG; 1) * (1 + kappa_IR) * exp(-kappa_IR)
  const expected17 = ((1 + (41 / (10 * Math.PI)) * 0.05) / (1 + 0.05 * 0.05)) * (1 + 0.1) * Math.exp(-0.1);
  for (const id of ['turner-17a', 'turner-17b']) {
    assert.ok(Math.abs(ratio(id) - expected17) < 1e-12, `${id} ratio=${ratio(id)}`);
  }
  // All four distinct UV/IR tiers must differ from each other and from bare GR 1PN
  assert.ok(ratio('turner-14a') !== ratio('general-relativity'));
  assert.ok(ratio('turner-15a') > ratio('turner-14a'));
  assert.ok(ratio('turner-16a') < ratio('turner-15a'));
  assert.ok(Math.abs(ratio('turner-17a') - ratio('turner-16a')) > 1e-2);
});

test('keplerian appears right after newtonian, matches 2-body newtonian, and omits planet-planet perturbations', () => {
  const newtIdx = AMPLITUDE_GRAVITY_MODES.findIndex((m) => m.value === 'newtonian');
  const kepIdx = AMPLITUDE_GRAVITY_MODES.findIndex((m) => m.value === 'keplerian');
  assert.equal(kepIdx, newtIdx + 1);

  const twoBody = [
    { name: 'Sun', mass: 1, position: [0, 0, 0], velocity: [0, 0, 0] },
    { name: 'Mercury', mass: 1.66e-7, position: [0.39, 0, 0], velocity: [0, 1.6, 0] }
  ];
  const k2 = evaluateNBodyAmplitudeGravity(twoBody, { mode: 'keplerian', gravitationalConstant: 1, softening: 1e-9 });
  const n2 = evaluateNBodyAmplitudeGravity(twoBody, { mode: 'newtonian', gravitationalConstant: 1, softening: 1e-9 });
  assert.deepEqual(k2.accelerations, n2.accelerations);

  const threeBody = [
    ...twoBody,
    { name: 'Jupiter', mass: 9.5e-4, position: [0.5, 0.2, 0], velocity: [0, 0.8, 0] }
  ];
  const k3 = evaluateNBodyAmplitudeGravity(threeBody, { mode: 'keplerian', gravitationalConstant: 1, softening: 1e-9 });
  const n3 = evaluateNBodyAmplitudeGravity(threeBody, { mode: 'newtonian', gravitationalConstant: 1, softening: 1e-9 });
  assert.deepEqual(k3.accelerations[1], k2.accelerations[1]); // ignores Jupiter
  assert.notDeepEqual(k3.accelerations[1], n3.accelerations[1]); // differs from full N-body Newtonian
  assert.ok(k3.forceResidual.every((v) => Math.abs(v) < 1e-12)); // still conserves momentum
});

test('analytic Keplerian solver propagates exact period and eccentric ellipse in one step', () => {
  const mu = 4 * Math.PI * Math.PI;
  const a = 1.5;
  const e = 0.5;
  const rPeri = a * (1 - e);
  const vPeri = Math.sqrt(mu * (1 + e) / (a * (1 - e)));
  const r0 = [rPeri, 0, 0];
  const v0 = [0, vPeri, 0];

  const el = stateToKeplerianElements(r0, v0, mu);
  assert.ok(Math.abs(el.semiMajorAxis - a) < 1e-12);
  assert.ok(Math.abs(el.eccentricity - e) < 1e-12);
  const period = 2 * Math.PI * Math.sqrt((a * a * a) / mu);

  // Exact half-period reaches apoapsis r_max = a(1+e) in ONE analytic step
  const half = propagateKeplerianTwoBody(r0, v0, mu, period / 2);
  assert.ok(Math.abs(half.position[0] + a * (1 + e)) < 1e-10);
  assert.ok(Math.abs(half.position[1]) < 1e-10);

  // Exact 10 periods return to initial (r0, v0) to machine precision (G*(M+m) == mu)
  const bodies = [
    { name: 'Sun', mass: 1, position: [0, 0, 0], velocity: [0, 0, 0] },
    { name: 'Eccentric', mass: 1e-9, position: [...r0], velocity: [...v0] }
  ];
  const res = integrateNBodyVelocityVerlet(bodies, period * 10, { mode: 'keplerian', gravitationalConstant: mu / (1 + 1e-9) });
  assert.equal(res.substeps, 1);
  assert.ok(Math.hypot(bodies[1].position[0] - r0[0], bodies[1].position[1] - r0[1]) < 1e-11);
  assert.ok(Math.hypot(bodies[1].velocity[0] - v0[0], bodies[1].velocity[1] - v0[1]) < 1e-11);
});

test('streamline sampling reuses its buffer and honors configured length', () => {
  const bodies = [{ mass: 10, radius: 0.5, position: [0, 0, 0] }];
  const positions = new Float32Array(AMPLITUDE_GRAVITY_STREAMLINES_PER_BODY * AMPLITUDE_GRAVITY_STREAMLINE_SEGMENTS * 6);
  const result = updateAmplitudeGravityStreamlines(positions, bodies, { mode: 'newtonian', streamlineLength: 4 });
  assert.equal(result, positions);
  for (let index = 0; index < positions.length; index += 1) assert.ok(Number.isFinite(positions[index]));
  const firstSegmentLength = Math.hypot(positions[3] - positions[0], positions[4] - positions[1], positions[5] - positions[2]);
  assert.ok(Math.abs(firstSegmentLength - 4 / AMPLITUDE_GRAVITY_STREAMLINE_SEGMENTS) < 1e-6);
});

test('streamline sampling skips coincident sources and leaves zero-field seeds stationary', () => {
  const vertical = 0.875;
  const radial = Math.sqrt(1 - vertical * vertical);
  const seedRadius = 0.42;
  const bodies = [
    { mass: 10, position: [0, 0, 0], spinAxis: [radial, vertical, 0] },
    { mass: 1, position: [radial * seedRadius, vertical * seedRadius, 0] }
  ];
  const positions = new Float32Array(AMPLITUDE_GRAVITY_STREAMLINES_PER_BODY * AMPLITUDE_GRAVITY_STREAMLINE_SEGMENTS * 6);
  updateAmplitudeGravityStreamlines(positions, bodies, { mode: 'newtonian', gravitationalConstant: 0 });
  assert.equal(positions[3], positions[0]);
  assert.equal(positions[4], positions[1]);
  assert.equal(positions[5], positions[2]);
});

test('attractor path segments stay chronological when the history buffer wraps', () => {
  const history = new Float32Array(AMPLITUDE_GRAVITY_PATH_HISTORY_CAPACITY * 3);
  const target = new Float32Array((AMPLITUDE_GRAVITY_PATH_HISTORY_CAPACITY - 1) * 6);
  const bodies = [{ position: [0, 0, 0] }];
  let nextIndex = 0;
  let sampleCount = 0;
  for (let sample = 0; sample < AMPLITUDE_GRAVITY_PATH_HISTORY_CAPACITY + 2; sample += 1) {
    bodies[0].position[0] = sample;
    nextIndex = appendAmplitudeGravityPathSample(history, bodies, nextIndex);
    sampleCount = Math.min(sampleCount + 1, AMPLITUDE_GRAVITY_PATH_HISTORY_CAPACITY);
  }
  const vertexCount = writeAmplitudeGravityPathSegments(target, history, nextIndex, sampleCount, 1, 3);
  assert.equal(vertexCount, 4);
  assert.deepEqual(Array.from(target.slice(0, 12)), [
    AMPLITUDE_GRAVITY_PATH_HISTORY_CAPACITY - 1, 0, 0,
    AMPLITUDE_GRAVITY_PATH_HISTORY_CAPACITY, 0, 0,
    AMPLITUDE_GRAVITY_PATH_HISTORY_CAPACITY, 0, 0,
    AMPLITUDE_GRAVITY_PATH_HISTORY_CAPACITY + 1, 0, 0
  ]);
  assert.equal(writeAmplitudeGravityPathSegments(target, history, nextIndex, 1, 1, 1), 0);
});

test('positive cell has positive minors and satisfies the Plucker relation', () => {
  const cell = createPositiveGrassmannianCell({ cellGaps: [0.2, 0.7, 1.4], fourthColumnWeight: 1.3 });
  assert.equal(cell.positive, true);
  Object.values(cell.minors).forEach((minor) => assert.ok(minor > 0));
  assert.ok(Math.abs(cell.pluckerResidual) < 1e-12);
});

test('weak-field observables decrease with the relativistic scale', () => {
  const slowScale = calculateWeakFieldObservables({ centralMass: 12, semiMajorAxis: 3.2, eccentricity: 0.2, impactParameter: 4, asymptoticSpeed: 2 }, { speedOfLight: 20 });
  const largeScale = calculateWeakFieldObservables({ centralMass: 12, semiMajorAxis: 3.2, eccentricity: 0.2, impactParameter: 4, asymptoticSpeed: 2 }, { speedOfLight: 200 });
  assert.ok(slowScale.periapsisAdvanceRadians > largeScale.periapsisAdvanceRadians);
  assert.ok(slowScale.scatteringAngleRadians > largeScale.scatteringAngleRadians);
  assert.match(slowScale.sources.periapsis, /1PN/);
  assert.match(slowScale.sources.scattering, /1PM/);
});

test('system invariant comparison reports no drift for identical states', () => {
  const bodies = [{ mass: 2, position: [1, 0, 0], velocity: [0, 1, 0] }];
  const invariants = calculateSystemInvariants(bodies, -1);
  assert.deepEqual(compareSystemInvariants(invariants, invariants), {
    energyDrift: 0,
    momentumResidual: 0,
    angularMomentumResidual: 0
  });
});

test('all 11 Turner gravity models through 17a and 17b are registered and evaluate cleanly', () => {
  const modeValues = new Set(AMPLITUDE_GRAVITY_MODES.map(({ value }) => value));
  for (const id of [
    'turner-3-6',
    'turner-12',
    'turner-13',
    'turner-14a',
    'turner-14b',
    'turner-15a',
    'turner-15b',
    'turner-16a',
    'turner-16b',
    'turner-17a',
    'turner-17b'
  ]) {
    assert.ok(modeValues.has(id), `missing Turner mode ${id} in AMPLITUDE_GRAVITY_MODES`);
    const ch = evaluateAmplitudeChannels({ distance: 2.0, massProduct: 4.0, speedMS: 1.5 }, { mode: id });
    assert.ok(Number.isFinite(ch.selectedKernel) && ch.selectedKernel > 0, `invalid kernel for ${id}`);
  }
  const m17a = evaluateAmplitudeChannels({ distance: 2.0, massProduct: 4.0, speedMS: 1.5 }, { mode: 'turner-17a' });
  const m17b = evaluateAmplitudeChannels({ distance: 2.0, massProduct: 4.0, speedMS: 1.5 }, { mode: 'turner-17b' });
  assert.equal(m17a.ddfMobility, 1);
  assert.ok(m17b.ddfMobility <= 1 && m17b.ddfMobility > 0);
});

test('Newtonian mode matches the spin-2 reference kernel', () => {
  const channels = evaluateAmplitudeChannels(
    { distance: 2, massProduct: 6, chargeProduct: -2 },
    { mode: 'newtonian', gravitationalConstant: 1, softening: 0.1 }
  );
  assert.equal(channels.selectedKernel, channels.spin2Tree);
  assert.ok(channels.photonExchange < 0);
});

test('gravity channels cover Signals.DDF, Turner fallback, aligned spin axes, and unnamed scoring bodies', () => {
  const pair = {
    distance: 1,
    massProduct: 1,
    fieldMagnitude: 1,
    radialDirection: [1, 0, 0],
    spinAxis: [1, 0, 0]
  };
  const signalsDdf = evaluateAmplitudeChannels(pair, { mode: 'signals-ddf' });
  assert.ok(Number.isFinite(signalsDdf.fieldResponse.radialAcceleration));
  const turnerFallback = evaluateAmplitudeChannels(pair, { mode: 'turner-3-6' });
  assert.ok(Math.abs(turnerFallback.selectedKernel - turnerFallback.spin2Tree) < 1e-8);
  const noFieldFallback = evaluateAmplitudeChannels(pair, { mode: 'general-relativity' });
  assert.equal(noFieldFallback.fieldResponse, null);
  assert.equal(noFieldFallback.selectedKernel, noFieldFallback.spin2Tree);
  assert.equal(noFieldFallback.tensorGaussian, 0);

  const bodies = [
    { mass: 1, position: [0, 0, 0], velocity: [0, 0, 0], spinAxis: [1, 0, 0] },
    { mass: 0.1, position: [1, 0, 0], velocity: [0, 0, 0], spinAxis: [1, 0, 0] }
  ];
  assert.ok(evaluateNBodyAmplitudeGravity(bodies, { mode: 'newtonian' }).accelerations.flat().every(Number.isFinite));
  const score = scoreGravityModelsAgainstGr15Pn(bodies, ['newtonian']);
  assert.match(score[0].worstBody, /^body-/);
});

test('gravity calculations handle coincident bodies, missing spin data, and empty comparison references', () => {
  const coincident = [
    { mass: 1, position: [0, 0, 0] },
    { mass: 2, position: [0, 0, 0] }
  ];
  const coincidentResult = evaluateNBodyAmplitudeGravity(coincident, { mode: 'newtonian' });
  assert.deepEqual(coincidentResult.accelerations, [[0, 0, 0], [0, 0, 0]]);
  const emptyScore = scoreGravityModelsAgainstGr15Pn(coincident, ['newtonian']);
  assert.equal(emptyScore.length, 1);
  assert.equal(emptyScore[0].rmsRelativeError, 0);
  assert.equal(emptyScore[0].worstBody, null);

  const sparseSpinPair = [
    { mass: 1, position: [0, 0, 0], velocity: [undefined, 0, 0], spinAxis: [0, 1, 0], spinAngularVelocity: [0, 0, 0] },
    { mass: 1, position: [1, 0, 0], velocity: [0, 1, 0], spinAxis: [0, -1, 0] }
  ];
  const spinResult = evaluateNBodyAmplitudeGravity(sparseSpinPair, {
    mode: 'newtonian',
    includeRotationalEffects: false
  });
  assert.ok(spinResult.accelerations.flat().every(Number.isFinite));
  const firstAxisOnly = evaluateNBodyAmplitudeGravity([
    { ...sparseSpinPair[0], spinAxis: [0, 1, 0] },
    { ...sparseSpinPair[1], spinAxis: undefined, spinAngularVelocity: [null, 0, undefined] }
  ], { mode: 'newtonian' });
  const secondAxisOnly = evaluateNBodyAmplitudeGravity([
    { ...sparseSpinPair[0], spinAxis: undefined, spinAngularVelocity: [null, 0, undefined] },
    { ...sparseSpinPair[1], spinAxis: [0, -1, 0] }
  ], { mode: 'newtonian' });
  assert.ok(firstAxisOnly.accelerations.flat().every(Number.isFinite));
  assert.ok(secondAxisOnly.accelerations.flat().every(Number.isFinite));
});

test('gravity edge states normalize malformed spin axes and default absent invariant vectors', () => {
  const missingSpinAxes = [
    { mass: 2, position: [0, 0, 0], velocity: [0, 0, 0] },
    { mass: 1, position: [1, 0, 0], velocity: [0, 0.1, 0] }
  ];
  const defaultSpin = evaluateNBodyAmplitudeGravity(missingSpinAxes, {
    mode: 'newtonian',
    includeRotationalEffects: true
  });
  assert.ok(defaultSpin.accelerations.flat().every(Number.isFinite));

  const malformedAxes = missingSpinAxes.map((body, index) => ({
    ...body,
    spinAxis: index === 0 ? [0, 0, 0] : [1, 2]
  }));
  const fallbackSpin = evaluateNBodyAmplitudeGravity(malformedAxes, {
    mode: 'newtonian',
    includeRotationalEffects: true
  });
  assert.ok(fallbackSpin.accelerations.flat().every(Number.isFinite));

  assert.deepEqual(calculateSystemInvariants([{ mass: 2 }]), {
    momentum: [0, 0, 0],
    angularMomentum: [0, 0, 0],
    kinetic: 0,
    potential: 0,
    totalEnergy: 0
  });
  assert.equal(integrateNBodyVelocityVerlet(missingSpinAxes, Number.NaN).substeps, 0);
  assert.equal(integrateNBodyVelocityVerlet([], 1).substeps, 0);
});

test('RK4 uses provided first-step accelerations for velocity-dependent gravity', () => {
  const bodies = [
    { mass: 1, position: [0, 0, 0], velocity: [0, 0, 0] },
    { mass: 0.1, position: [1, 0, 0], velocity: [0, 0.2, 0] }
  ];
  const configuration = { mode: 'general-relativity', integrator: 'cs-yoshida4' };
  const initialAccelerations = evaluateNBodyAmplitudeGravity(bodies, configuration).accelerations;
  const result = integrateNBodyVelocityVerlet(bodies, 0.01, configuration, {
    initialAccelerations,
    maximumStepYears: 0.01
  });
  assert.equal(result.integrator, 'rk4-fallback');
  assert.equal(result.forceEvals, 3);
});

test('Kepler integration skips a fixed orbiting body and Verlet accepts only matching initial accelerations', () => {
  const fixedBodies = [
    { mass: 1, position: [0, 0, 0], velocity: [0, 0, 0] },
    { mass: 0.1, position: [1, 0, 0], velocity: [0, 1, 0] }
  ];
  const fixedOrbitingBody = structuredClone(fixedBodies[1]);
  integrateNBodyVelocityVerlet(fixedBodies, 0.1, { mode: 'keplerian' }, {
    fixedBodyIndices: new Set([1])
  });
  assert.deepEqual(fixedBodies[1], fixedOrbitingBody);

  const makeBodies = () => [
    { mass: 1, position: [0, 0, 0], velocity: [0, 0, 0] },
    { mass: 1, position: [1, 0, 0], velocity: [0, 0, 0] }
  ];
  const configuration = { mode: 'newtonian', gravitationalConstant: 1, softening: 0 };
  const withInitial = makeBodies();
  integrateNBodyVelocityVerlet(withInitial, 0.1, configuration, {
    initialAccelerations: [[0, 0, 0], [0, 0, 0]],
    maximumStepYears: 0.1
  });
  assert.equal(withInitial[1].position[0], 1);
  const withWrongShape = makeBodies();
  integrateNBodyVelocityVerlet(withWrongShape, 0.1, configuration, {
    initialAccelerations: [[0, 0, 0]],
    maximumStepYears: 0.1
  });
  assert.ok(withWrongShape[1].position[0] < 1);
});

test('AmplitudeGravitySim evaluates every SimpleAttractorSim field model as a pair force', () => {
  const fieldModels = [
    'default', 'newtonian', 'ns-compressible', 'ns-incompressible',
    'sqg', 'sqg-tensor-gaussian', 'ddf', 'ddf-tensor-gaussian', 'grassmannian-amplituhedron'
  ];
  const registeredModes = new Set(AMPLITUDE_GRAVITY_MODES.map(({ value }) => value));
  fieldModels.forEach((model) => assert.ok(registeredModes.has(model), `${model} is selectable`));

  const configuration = {
    gravitationalConstant: 1,
    softening: 1e-6,
    fieldCoreRadius: 0.8,
    quantumPressure: 0.35,
    compressibility: 0.45,
    grSpeedOfLight: 100,
    tensorGaussianWaist: 2,
    geometryCoupling: 0.2,
    spinPhaseCoupling: 0.2,
    geometrySpinCoupling: 0.1
  };
  const bodies = [
    { position: [0, 0, 0], velocity: [0, 0.1, 0], mass: 2, spinAxis: [0, 0, 1], spinAngularVelocity: [0, 0, 0.02] },
    { position: [1.2, 0.3, 0], velocity: [0, -0.2, 0], mass: 1, spinAxis: [0, 1, 0], spinAngularVelocity: [0, 0.01, 0] }
  ];
  const newtonian = evaluateNBodyAmplitudeGravity(bodies, { ...configuration, mode: 'newtonian' });

  for (const mode of fieldModels) {
    const result = evaluateNBodyAmplitudeGravity(bodies, { ...configuration, mode });
    assert.ok(result.accelerations.flat().every(Number.isFinite), `${mode} acceleration is finite`);
    result.forceResidual.forEach((component) => assert.ok(Math.abs(component) < 1e-12, `${mode} conserves pair momentum`));
    const channels = evaluateAmplitudeChannels({
      distance: 1.2,
      massProduct: 2,
      reducedMass: 2 / 3,
      fieldMagnitude: 3,
      speedMS: 0.3,
      radialDirection: [1, 0, 0],
      spinAxis: [0, 0, 1],
      phaseGradient: [0, 0, 0.3],
      phaseVorticity: [0, 0, 0.5]
    }, { ...configuration, mode });
    assert.ok(Number.isFinite(channels.selectedKernel), `${mode} channel is finite`);
  }

  const defaultMechanics = evaluateNBodyAmplitudeGravity(bodies, { ...configuration, mode: 'default', fieldSpinStrength: 0.2 });
  assert.notDeepEqual(defaultMechanics.accelerations, newtonian.accelerations);
  const compressed = evaluateNBodyAmplitudeGravity(bodies, { ...configuration, mode: 'ns-compressible' });
  const sqg = evaluateNBodyAmplitudeGravity(bodies, { ...configuration, mode: 'sqg' });
  assert.notDeepEqual(compressed.accelerations, newtonian.accelerations);
  assert.notDeepEqual(sqg.accelerations, newtonian.accelerations);
});

test('GR pair acceleration has the Newtonian limit and the standard 1PN circular correction', () => {
  const input = { positionFirst: [2, 0, 0], positionSecond: [0, 0, 0], velocityFirst: [0, 1, 0], velocitySecond: [0, 0, 0], massFirst: 1, massSecond: 0 };
  const newtonianLimit = evaluateGeneralRelativityPair(input, { mode: 'general-relativity', gravitationalConstant: 1, grSpeedOfLight: 1e9, softening: 1e-9 });
  const expectedNewtonian = evaluateGeneralRelativityPair(input, { mode: 'general-relativity', gravitationalConstant: 1, grSpeedOfLight: 1e9, softening: 1e-9 }).newtonian;
  assert.ok(Math.hypot(...newtonianLimit.generalRelativity.map((value, axis) => value - expectedNewtonian[axis])) < 1e-15);

  const circularSpeed = Math.sqrt(1 / 2);
  const circular = evaluateGeneralRelativityPair({ ...input, velocityFirst: [0, circularSpeed, 0] }, {
    mode: 'general-relativity', gravitationalConstant: 1, grSpeedOfLight: 1000, softening: 0
  });
  const expectedRadialCorrection = -circular.newtonian[0] * 3 / (2 * 1000 ** 2);
  assert.ok(Math.abs(circular.pnCorrection[0] - expectedRadialCorrection) < 1e-12);
  assert.equal(circular.pnCorrection[1], 0);
});

test('GR normed tensor-Gaussian splatter is trace-normalized, bounded, and tends to 1PN GR at the core', () => {
  const input = { positionFirst: [0.5, 0, 0], positionSecond: [0, 0, 0], velocityFirst: [0.2, 0.4, 0], velocitySecond: [0, 0, 0], massFirst: 1, massSecond: 0 };
  const gr = evaluateGeneralRelativityPair(input, { mode: 'general-relativity', gravitationalConstant: 1, grSpeedOfLight: 100, softening: 0.001 });
  const splatter = evaluateGeneralRelativityPair(input, { mode: 'gr-normed-tensor-gaussian', gravitationalConstant: 1, grSpeedOfLight: 100, grTensorGaussianWaist: 2, softening: 0.001 });
  assert.ok(Math.abs(splatter.normalizedTensor.flat().filter((_, index) => index % 4 === 0).reduce((sum, value) => sum + value, 0) - 3) < 1e-12);
  assert.ok(splatter.tensorGaussian > 0 && splatter.tensorGaussian <= 1);
  assert.ok(Math.hypot(...splatter.pnCorrection) <= Math.hypot(...gr.pnCorrection) * 1.01);
  const far = evaluateGeneralRelativityPair({ ...input, positionFirst: [20, 0, 0] }, { mode: 'gr-normed-tensor-gaussian', gravitationalConstant: 1, grSpeedOfLight: 100, grTensorGaussianWaist: 0.1, softening: 0.001 });
  assert.ok(Math.hypot(...far.pnCorrection) < 1e-12);
});

test('pairwise GR corrections preserve total momentum in the N-body model', () => {
  const result = evaluateNBodyAmplitudeGravity([
    { position: [-1, 0, 0], velocity: [0, -0.2, 0], mass: 1 },
    { position: [1, 0, 0], velocity: [0, 0.2, 0], mass: 1e-6 }
  ], { mode: 'general-relativity', gravitationalConstant: 1, grSpeedOfLight: 100 });
  result.forceResidual.forEach((component) => assert.ok(Math.abs(component) < 1e-12));
  assert.ok(result.maximumDifference > 0);
});

test('rotational forces are opt-in, finite, and conserve pair momentum', () => {
  const bodies = [
    {
      position: [0, 0, 0], velocity: [0, 0.2, 0], mass: 1,
      spinAngularMomentum: [0, 0, 0.02], spinAxis: [0, 0, 1], j2: 0.01, equatorialRadius: 0.1
    },
    {
      position: [1, 0.2, 0], velocity: [0, -0.1, 0], mass: 0.1,
      spinAngularMomentum: [0, 0.01, 0], spinAxis: [0, 1, 0], j2: 0.02, equatorialRadius: 0.08
    }
  ];
  const configuration = { mode: 'general-relativity', gravitationalConstant: 1, grSpeedOfLight: 100, softening: 1e-6 };
  const baseline = evaluateNBodyAmplitudeGravity(bodies, configuration);
  const explicitlyDisabled = evaluateNBodyAmplitudeGravity(bodies, { ...configuration, includeRotationalEffects: false });
  assert.deepEqual(explicitlyDisabled, baseline);

  const rotational = evaluateNBodyAmplitudeGravity(bodies, { ...configuration, includeRotationalEffects: true });
  assert.ok(rotational.accelerations.flat().every(Number.isFinite));
  assert.ok(rotational.accelerations.some((acceleration, index) =>
    Math.hypot(...acceleration.map((component, axis) => component - baseline.accelerations[index][axis])) > 0
  ));
  rotational.forceResidual.forEach((component) => assert.ok(Math.abs(component) < 1e-12));
});

test('substepped velocity-Verlet keeps a Newtonian circular orbit energy-bounded', () => {
  const gravitationalConstant = 4 * Math.PI ** 2;
  const bodies = [
    { position: [0, 0, 0], velocity: [0, 0, 0], mass: 1 },
    { position: [1, 0, 0], velocity: [0, 2 * Math.PI, 0], mass: 1e-6 }
  ];
  const configuration = { mode: 'newtonian', gravitationalConstant, softening: 1e-6 };
  const initialPotential = evaluateNBodyAmplitudeGravity(bodies, configuration).potential;
  const initialInvariants = calculateSystemInvariants(bodies, initialPotential);
  let callbacks = 0;
  const integration = integrateNBodyVelocityVerlet(bodies, 1, configuration, { afterDrift: () => { callbacks += 1; } });
  const finalPotential = evaluateNBodyAmplitudeGravity(bodies, configuration).potential;
  const finalInvariants = calculateSystemInvariants(bodies, finalPotential);
  assert.equal(integration.substeps, 1000);
  assert.equal(callbacks, integration.substeps);
  assert.ok(Math.abs((finalInvariants.totalEnergy - initialInvariants.totalEnergy) / initialInvariants.totalEnergy) < 1e-5);
});

test('optional cs-yoshida4 integrator beats velocity-Verlet on a coarse eccentric orbit', () => {
  const gravitationalConstant = 4 * Math.PI ** 2;
  const e = 0.4;
  const vPeri = Math.sqrt((gravitationalConstant * (1 + e)) / (1 - e));
  const makeBodies = () => [
    { position: [0, 0, 0], velocity: [0, 0, 0], mass: 1 },
    { position: [1 - e, 0, 0], velocity: [0, vPeri, 0], mass: 1e-6 }
  ];
  const baseCfg = { mode: 'newtonian', gravitationalConstant, softening: 1e-9 };
  const verletBodies = makeBodies();
  const yoshidaBodies = makeBodies();
  const stepMax = 1 / 50;
  const rV = integrateNBodyVelocityVerlet(verletBodies, 1.0, { ...baseCfg, integrator: 'velocity-verlet' }, { fixedBodyIndices: new Set([0]), maximumStepYears: stepMax });
  const rY = integrateNBodyVelocityVerlet(yoshidaBodies, 1.0, { ...baseCfg, integrator: 'cs-yoshida4' }, { fixedBodyIndices: new Set([0]), maximumStepYears: stepMax });
  const verletErr = Math.hypot(verletBodies[1].position[0] - (1 - e), verletBodies[1].position[1]);
  const yoshidaErr = Math.hypot(yoshidaBodies[1].position[0] - (1 - e), yoshidaBodies[1].position[1]);
  assert.equal(rV.substeps, 50);
  assert.equal(rY.substeps, 50);
  assert.equal(rY.forceEvals, 150, '3 force evaluations per step (25% fewer than RK4)');
  assert.ok(yoshidaErr * 20 < verletErr, `expected CS-Yoshida4 >20x better than Verlet (y=${yoshidaErr}, v=${verletErr})`);
});

test('CS-Yoshida4 selection uses RK4 for velocity-dependent Turner 18a orbits', () => {
  const gravitationalConstant = 4 * Math.PI ** 2;
  const semiMajorAxis = 0.4;
  const eccentricity = 0.2;
  const speedOfLight = 800;
  const orbitalPeriod = 2 * Math.PI * Math.sqrt(semiMajorAxis ** 3 / gravitationalConstant);
  const makeBodies = () => [
    { position: [0, 0, 0], velocity: [0, 0, 0], mass: 1 },
    {
      position: [semiMajorAxis * (1 - eccentricity), 0, 0],
      velocity: [0, Math.sqrt(gravitationalConstant * (1 + eccentricity) / (semiMajorAxis * (1 - eccentricity))), 0],
      mass: 1e-12
    }
  ];
  const configuration = {
    mode: 'turner-18a',
    gravitationalConstant,
    grSpeedOfLight: speedOfLight,
    softening: 1e-12,
    turnerAlphaQg: 0,
    turnerKappaIr: 0
  };
  const run = (integrator, steps) => {
    const bodies = makeBodies();
    const result = integrateNBodyVelocityVerlet(
      bodies,
      orbitalPeriod,
      { ...configuration, integrator },
      { fixedBodyIndices: new Set([0]), maximumStepYears: orbitalPeriod / steps }
    );
    return { body: bodies[1], result };
  };
  const reference = run('cs-yoshida4', 4000).body;
  const verlet = run('velocity-verlet', 50).body;
  const coarse = run('cs-yoshida4', 50);
  const fine = run('cs-yoshida4', 100);
  const positionError = (body) => Math.hypot(...body.position.map(
    (value, axis) => value - reference.position[axis]
  ));
  const coarseError = positionError(coarse.body);
  const fineError = positionError(fine.body);

  assert.equal(coarse.result.integrator, 'rk4-fallback');
  assert.equal(coarse.result.forceEvals, 200);
  assert.ok(coarseError * 100 < positionError(verlet), `RK4 fallback err=${coarseError}, Verlet err=${positionError(verlet)}`);
  assert.ok(coarseError / fineError > 10, `expected approximately 16x 4th-order convergence, got ${(coarseError / fineError).toFixed(2)}x`);
});

test('the 1PN two-body orbit advances periapsis in the direction predicted by GR', () => {
  const gravitationalConstant = 4 * Math.PI ** 2;
  const semiMajorAxis = 0.4;
  const eccentricity = 0.2;
  const speedOfLight = 800;
  const orbitalPeriod = 2 * Math.PI * Math.sqrt(semiMajorAxis ** 3 / gravitationalConstant);
  const stepCountPerOrbit = 1000;
  const step = orbitalPeriod / stepCountPerOrbit;
  const bodies = [
    { position: [0, 0, 0], velocity: [0, 0, 0], mass: 1 },
    {
      position: [semiMajorAxis * (1 - eccentricity), 0, 0],
      velocity: [0, Math.sqrt(gravitationalConstant * (1 + eccentricity) / (semiMajorAxis * (1 - eccentricity))), 0],
      mass: 1e-12
    }
  ];
  const configuration = { mode: 'general-relativity', gravitationalConstant, grSpeedOfLight: speedOfLight, softening: 1e-12 };
  let acceleration = evaluateNBodyAmplitudeGravity(bodies, configuration).accelerations[1];
  let previousRadialVelocity = 0;
  let periapsisAngles = [];
  const orbitCount = 4;
  for (let index = 0; index < stepCountPerOrbit * orbitCount; index += 1) {
    const position = bodies[1].position;
    const velocity = bodies[1].velocity;
    const positionBefore = [...position];
    const velocityBefore = [...velocity];
    for (let axis = 0; axis < 3; axis += 1) {
      position[axis] += velocity[axis] * step + 0.5 * acceleration[axis] * step ** 2;
      velocity[axis] += 0.5 * acceleration[axis] * step;
    }
    const nextAcceleration = evaluateNBodyAmplitudeGravity(bodies, configuration).accelerations[1];
    for (let axis = 0; axis < 3; axis += 1) velocity[axis] += 0.5 * nextAcceleration[axis] * step;
    const radiusNow = Math.hypot(...position);
    const radialVelocity = position.reduce((sum, component, axis) => sum + component * velocity[axis], 0) / radiusNow;
    if (previousRadialVelocity < 0 && radialVelocity >= 0) {
      const fraction = previousRadialVelocity / (previousRadialVelocity - radialVelocity);
      const periapsis = positionBefore.map((component, axis) => component + (position[axis] - component) * fraction);
      let angle = Math.atan2(periapsis[1], periapsis[0]);
      const previousAngle = periapsisAngles.at(-1) ?? 0;
      while (angle <= previousAngle + Math.PI) angle += 2 * Math.PI;
      periapsisAngles.push(angle);
    }
    previousRadialVelocity = radialVelocity;
    acceleration = nextAcceleration;
  }
  assert.equal(periapsisAngles.length, orbitCount - 1);
  const measuredAdvance = periapsisAngles.at(-1) / (orbitCount - 1) - 2 * Math.PI;
  const expectedAdvance = 6 * Math.PI * gravitationalConstant / (semiMajorAxis * (1 - eccentricity ** 2) * speedOfLight ** 2);
  assert.ok(measuredAdvance > 0, `expected prograde periapsis advance, received ${measuredAdvance}`);
  assert.ok(Math.abs(measuredAdvance - expectedAdvance) / expectedAdvance < 0.08, `expected ${expectedAdvance}, received ${measuredAdvance}`);
});

test('gravituhedron hypothesis approaches the reference at long range', () => {
  const configuration = { mode: 'gravituhedron', coupling: 1, correctionRange: 2 };
  const near = evaluateAmplitudeChannels({ distance: 1 }, configuration);
  const far = evaluateAmplitudeChannels({ distance: 20 }, configuration);
  assert.ok(near.relativeDifference > far.relativeDifference);
});

test('DDF tensor-Gaussian amplitude mode is normalized and reverts to SQG outside its waist', () => {
  const configuration = { mode: 'ddf-tensor-gaussian', tensorGaussianWaist: 2, ddfStrength: 1, ddfSpeedLimitMS: 8, ddfBaseViscosity: 0.02 };
  const near = evaluateAmplitudeChannels({ distance: 0.5, speedMS: 7 }, configuration);
  const far = evaluateAmplitudeChannels({ distance: 20, speedMS: 7 }, configuration);
  const sqgFar = evaluateAmplitudeChannels({ distance: 20, speedMS: 7 }, { ...configuration, mode: 'sqg' });
  assert.ok(near.tensorGaussian > far.tensorGaussian);
  assert.ok(near.ddfMobility < 1);
  assert.ok(Math.abs(far.selectedKernel - sqgFar.selectedKernel) < 1e-12);
  assert.ok(near.tensorGaussian <= 1);
});

test('DDF amplitude settings sanitize hypothesis inputs', () => {
  const settings = sanitizeAmplitudeGravity({ mode: 'ddf-tensor-gaussian', tensorGaussianWaist: 0, ddfStrength: 100, ddfSpeedLimitMS: 0, ddfBaseViscosity: -2, fieldSpinStrength: 10 });
  assert.equal(settings.tensorGaussianWaist, 1e-6);
  assert.equal(settings.ddfStrength, 20);
  assert.equal(settings.ddfSpeedLimitMS, 0.1);
  assert.equal(settings.ddfBaseViscosity, 0);
  assert.equal(settings.fieldSpinStrength, 1);
});

test('N-body pair forces conserve total momentum', () => {
  const result = evaluateNBodyAmplitudeGravity([
    { position: [-2, 0, 0], mass: 2, charge: 1 },
    { position: [1, 0.5, 0], mass: 3, charge: -1 },
    { position: [0, -1, 1], mass: 0.5, charge: 0 }
  ], { mode: 'gravituhedron', coupling: 0.8 });
  result.forceResidual.forEach((component) => assert.ok(Math.abs(component) < 1e-12));
  assert.equal(result.accelerations.length, 3);
  assert.ok(Number.isFinite(result.potential));
});