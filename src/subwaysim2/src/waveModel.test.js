import test from 'node:test';
import assert from 'node:assert/strict';
import { packApertureEmitters, sampleApertureField } from './waveModel.js';
import { Euler, Vector3 } from 'three';
import { computeTransverseWignerGrid, DETECTOR_PHASE_VALUE_TOLERANCE, DETECTOR_TRANSVERSE_SPAN, DOUBLE_SLIT_SCREEN_THICKNESS, filterWavesByPhase, getApertureTotalAmplitude, getSlitScreenPlane, sampleApertureFieldCombined, sampleApertureFieldFast, samplePilotWaveCurrent, sampleTransverseWignerFunction, sampleWignerMechanics, slitScreenPlaneDepth, WIGNER_MECHANICS_QUANTITIES, WIGNER_TRANSVERSE_INTEGRATION_RANGE } from './waveModel.js';
import { advanceDetectorResponse, calculateDoubleSlitField, calculateElectromagneticField, calculateOcclusionTransmission, calculatePinholeField, calculateWaveDerivative, calculateWaveDisplacement, calculateWaveDisplacementAndTensorGaussian, calculateWaveEnvelope, calculateWaveFrame, calculateWaveOrbitalPhase, calculateWaveSample, calculateWaveTensorGaussian, cloneWaveState, combineWaves, createApertureSamplePoints, createOcclusionEdgeSamplePoints, DEFAULT_APERTURE_SETTINGS, DEFAULT_SIGNAL_DIRECTION, DEFAULT_SIGNAL_ORIGIN, DEFAULT_SIGNAL_ROTATION, DEFAULT_WAVE_COUNT, DEFAULT_WAVE_STATES, DEFAULT_WAVES, diffractionObliquityFactor, DOUBLE_SLIT_CENTERS, DOUBLE_SLIT_DETECTOR_X, detectorDistanceForSlitScreenPosition, EDGE_COMBINATION_MODES, EDGE_DIFFRACTION_MODES, GRATING_SLIT_CENTERS, GRATING_SLIT_SPACING, getSlitGeometry, HELICAL_TOPOLOGICAL_CHARGE, INTERFERENCE_MODES, isCoherentEdgeCombination, isNormalizedEdgeCombination, MAX_WAVES, normalizeApertureSettings, normalizeInterferenceModes, OBSTACLE_OCCLUSION_PRESETS, OCCLUSION_PRESETS, PHASE_MODES, PINHOLE_RADIUS, POLARIZATION_MODES, prepareApertureField, prepareOcclusionEdgeField, readSavedWaveStates, SIGNAL_SOURCE_PRESETS, slitScreenLocalToWorld, slitScreenWorldToLocal, writeSavedWaveStates } from './waveModel.js';

test('wave configuration exposes eight phase modes and eight defaults', () => {
  assert.equal(MAX_WAVES, 8);
  assert.equal(DEFAULT_WAVES.length, MAX_WAVES);
  assert.equal(DEFAULT_WAVE_COUNT, 6);
  assert.equal(DEFAULT_WAVES.find((wave) => wave.phaseMode === 'Circular-Left').enabled, false);
  assert.equal(DEFAULT_WAVES.find((wave) => wave.phaseMode === 'Helical-Right').enabled, false);
  assert.deepEqual(PHASE_MODES.slice(-4), ['Circular-Left', 'Circular-Right', 'Helical-Left', 'Helical-Right']);
  assert.deepEqual(Object.keys(INTERFERENCE_MODES), ['constructive', 'superposition']);
});

test('detector phase filter matches phase mode and wrapped phase-offset value', () => {
  const waves = [
    { phaseMode: 'Standard', phaseOffset: 0.75 },
    { phaseMode: 'Standard', phaseOffset: -0.4 },
    { phaseMode: 'Helical-Left', phaseOffset: 0.75 }
  ];
  assert.equal(filterWavesByPhase(waves, 'all', 0), waves);
  assert.deepEqual(filterWavesByPhase(waves, 'Standard', 0.75), [waves[0]]);
  assert.deepEqual(filterWavesByPhase(waves, 'Helical-Left', 0.75), [waves[2]]);
  assert.deepEqual(filterWavesByPhase([{ phaseMode: 'Standard', phaseOffset: -Math.PI + DETECTOR_PHASE_VALUE_TOLERANCE / 2 }], 'Standard', Math.PI), [
    { phaseMode: 'Standard', phaseOffset: -Math.PI + DETECTOR_PHASE_VALUE_TOLERANCE / 2 }
  ]);
  assert.deepEqual(filterWavesByPhase(waves, 'Standard', 1), []);
});

test('pilot-wave detector current follows forward phase flow', () => {
  const wave = { wavelength: 2, amplitude: 1, phaseMode: 'Standard', phaseOffset: 0, phaseRate: 1, enabled: true, origin: { x: 0, y: 0, z: 0 }, direction: { x: 1, y: 0, z: 0 }, polarization: 'Scalar' };
  const forward = samplePilotWaveCurrent([wave], 1, 0, 0, 0);
  assert.ok(forward.currentX > 0);
  assert.ok(Math.abs(forward.forwardFlux - forward.density) < 0.00001);
  const standing = samplePilotWaveCurrent([{ ...wave, phaseMode: 'Standing' }], 0.5, 0, 0, 0);
  assert.equal(standing.currentX, 0);
  const backward = samplePilotWaveCurrent([{ ...wave, direction: { x: -1, y: 0, z: 0 } }], 1, 0, 0, 0);
  assert.ok(backward.currentX < 0);
  assert.equal(backward.forwardFlux, 0);
  const aperture = samplePilotWaveCurrent([], 1, 0, 0, 0, { emitters: [{ x: 0, y: 0, z: 0, waveNumber: Math.PI * 2, phase: 0, phaseRate: 1, amplitude: 1, transverse: { x: 0, y: 1, z: 0 }, side: { x: 0, y: 0, z: 1 } }] });
  assert.ok(aperture.currentX > 0);
  assert.ok(Math.abs(aperture.forwardFlux - aperture.density) < 1e-10);
});

test('pilot-wave current distinguishes standing and circular modes from traveling modes', () => {
  const wave = { wavelength: 4, amplitude: 1, phaseOffset: 0, phaseRate: 0, enabled: true, origin: { x: 0, y: 0, z: 0 }, direction: { x: 1, y: 0, z: 0 }, polarization: 'Scalar' };
  const sample = (phaseMode) => samplePilotWaveCurrent([{ ...wave, phaseMode }], 1, 0, 0, 0);

  for (const phaseMode of ['Standard', 'Inverted', 'Quadrature']) {
    const traveling = sample(phaseMode);
    assert.ok(Math.abs(traveling.density - 1) < 1e-10, `${phaseMode} should preserve the unit-density carrier`);
    assert.ok(Math.abs(traveling.currentX - Math.PI / 2) < 1e-5, `${phaseMode} should carry forward phase current`);
  }
  for (const phaseMode of ['Standing', 'Circular-Left', 'Circular-Right']) {
    const nonTraveling = sample(phaseMode);
    assert.ok(Math.abs(nonTraveling.density - 1) < 1e-10, `${phaseMode} should retain finite unit density`);
    assert.ok(Math.abs(nonTraveling.currentX) < 1e-10, `${phaseMode} should have no x-directed phase current here`);
  }

  const wavelengthFallback = samplePilotWaveCurrent([{ ...wave, wavelength: 0, phaseMode: 'Standard' }], 0, 0, 0, 0);
  assert.ok(Number.isFinite(wavelengthFallback.currentX));
  assert.ok(wavelengthFallback.forwardFlux > 0.99);
});

test('aperture field supports transverse, longitudinal, and mixed guided polarization', () => {
  const field = (longitudinalFraction) => sampleApertureField({ emitters: [{
    x: 0,
    y: 0,
    z: 0,
    waveNumber: 0,
    phase: Math.PI / 2,
    phaseRate: 0,
    amplitude: 1,
    transverse: { x: 0, y: 1, z: 0 },
    side: { x: 0, y: 0, z: 1 },
    longitudinalFraction
  }] }, 1, 0, 0, 0).electric;
  const transverse = field(0);
  const longitudinal = field(1);
  const hybrid = field(0.5);
  assert.ok(Math.abs(transverse.x) < 1e-12 && transverse.y > 0);
  assert.ok(longitudinal.x > 0 && Math.abs(longitudinal.y) < 1e-12);
  assert.ok(hybrid.x > 0 && hybrid.y > 0);
});

test('Wigner mechanics reports position, phase momentum, rotation, shear, and received OAM', () => {
  assert.deepEqual(WIGNER_MECHANICS_QUANTITIES, ['position', 'momentum', 'rotation', 'shear']);
  const wave = { wavelength: 2, amplitude: 1, phaseMode: 'Standard', phaseOffset: 0, phaseRate: 0, enabled: true, origin: { x: 0, y: 0, z: 0 }, direction: { x: 1, y: 0, z: 0 }, polarization: 'Scalar' };
  const sample = sampleWignerMechanics([wave], 1, 0, 0, 0);
  assert.deepEqual(sample.position, { x: 1, y: 0, z: 0 });
  assert.ok(Math.abs(sample.momentum.x - Math.PI) < 0.01);
  assert.ok(Math.abs(sample.rotation.x) < 0.01 && Math.abs(sample.rotation.y) < 0.01 && Math.abs(sample.rotation.z) < 0.01);
  assert.ok(Math.abs(sample.shear.xx) < 0.01 && Math.abs(sample.shear.xy) < 0.01);
  const helicalSample = sampleWignerMechanics([
    { ...wave, phaseMode: 'Helical-Left' },
    { ...wave, phaseMode: 'Helical-Right', enabled: false }
  ], 1, 0, 0, 0);
  assert.deepEqual(helicalSample.oamStates, [{ index: 1, charge: 1, phaseMode: 'Helical-Left' }]);
  const limited = sampleWignerMechanics([wave], 1, 0, 0, 0, null, ['position', 'rotation']);
  assert.equal(limited.momentum, null);
  assert.equal(limited.shear, null);
  assert.deepEqual(limited.position, { x: 1, y: 0, z: 0 });
  const shearOnly = sampleWignerMechanics([wave], 1, 0, 0, 0, null, ['shear']);
  assert.equal(shearOnly.momentum, null);
  assert.ok(Number.isFinite(shearOnly.shear.xx));

  const aperture = prepareApertureField([wave], 'double-slit');
  const apertureSample = sampleWignerMechanics([wave], 2, 0.4, -0.3, 0.2, aperture, ['position', 'momentum']);
  assert.ok(Number.isFinite(apertureSample.density));
  assert.ok(Number.isFinite(apertureSample.momentum.x));
});

test('transverse Wigner function returns the finite-window plane-wave slice', () => {
  const wave = { wavelength: 2, amplitude: 1, phaseMode: 'Standard', phaseOffset: 0, phaseRate: 0, enabled: true, origin: { x: 0, y: 0, z: 0 }, direction: { x: 1, y: 0, z: 0 }, polarization: 'Scalar' };
  const value = sampleTransverseWignerFunction([wave], 1, 0, 0, 0);
  assert.ok(Math.abs(value - (2 * WIGNER_TRANSVERSE_INTEGRATION_RANGE / Math.PI)) < 1e-10);
});

test('transverse Wigner function applies nonzero transverse momentum', () => {
  const wave = { wavelength: 2, amplitude: 1, phaseMode: 'Standard', phaseOffset: 0, phaseRate: 0, enabled: true, origin: { x: 0, y: 0, z: 0 }, direction: { x: 1, y: 0, z: 0 }, polarization: 'Scalar' };
  const zeroMomentum = sampleTransverseWignerFunction([wave], 1, 0, 0, 0);
  const nonzeroMomentum = sampleTransverseWignerFunction([wave], 1, 0, 0, 0, null, 1);
  assert.ok(Number.isFinite(nonzeroMomentum));
  assert.notEqual(nonzeroMomentum, zeroMomentum);
});

test('helical orbital-phase sampling respects handedness and ignores inactive modes', () => {
  const helical = {
    wavelength: 4,
    amplitude: 1,
    phaseMode: 'Helical-Left',
    phaseOffset: 0,
    phaseRate: 0,
    enabled: true,
    polarization: 'EM-Tensor-Gaussian',
    origin: { x: 0, y: 0, z: 0 },
    direction: { x: 1, y: 0, z: 0 }
  };
  const leftPhase = calculateWaveOrbitalPhase([helical], 0, 1, 0);
  const rightPhase = calculateWaveOrbitalPhase([{ ...helical, phaseMode: 'Helical-Right' }], 0, 1, 0);
  assert.ok(Math.abs(leftPhase - Math.PI / 2) < 1e-12);
  assert.ok(Math.abs(rightPhase + Math.PI / 2) < 1e-12);
  assert.ok(Number.isFinite(calculateWaveOrbitalPhase([{ ...helical, wavelength: 0 }], 0, 1, 0)));
  assert.equal(calculateWaveOrbitalPhase([{ ...helical, phaseMode: 'Standard' }], 0, 1, 0), null);
  assert.equal(calculateWaveOrbitalPhase([{ ...helical, amplitude: 0 }], 0, 1, 0), null);
});

test('empty and zero-density wave fields return finite empty Wigner measurements', () => {
  const silent = { wavelength: 4, amplitude: 0, phaseMode: 'Standard', phaseOffset: 0, phaseRate: 0 };
  const noQuantities = sampleWignerMechanics([silent], 0, 0, 0, 0, null, []);
  assert.equal(noQuantities.position, null);
  assert.equal(noQuantities.momentum, null);
  assert.equal(noQuantities.density, 0);

  const zeroDensity = sampleWignerMechanics([silent], 0, 0, 0, 0, null, ['momentum']);
  assert.equal(zeroDensity.momentum, null);
  assert.equal(zeroDensity.density, 0);
  assert.equal(sampleTransverseWignerFunction([], 0, 0, 0, 0), 0);
  assert.equal(getApertureTotalAmplitude(null), 0);

  const grid = computeTransverseWignerGrid([], null, 0, 2, 2, 0);
  assert.ok([...grid].every((value) => Number.isFinite(value) && value === 0));
});

test('named wave states teach the modeled phase concepts and retain all slots', () => {
  assert.ok(DEFAULT_WAVE_STATES.length >= 8);
  assert.deepEqual(DEFAULT_WAVE_STATES.map((state) => state.name), [
    'Single traveling wave', 'Cancellation pair', 'Constructive pair', 'Standing wave',
    'Quadrature pair', 'Circular wave', 'Counter-rotating rings', 'Helical pair', 'Double-slit experiment', 'Single-slit experiment', 'Pinhole experiment', 'Diffraction grating', 'Two coherent sources', 'Mixed phase field'
  ]);
  for (const state of DEFAULT_WAVE_STATES) {
    assert.equal(state.waves.length, MAX_WAVES);
    assert.ok(state.waveCount >= 1 && state.waveCount <= MAX_WAVES);
    assert.deepEqual(Object.keys(state.interferenceModes), ['constructive', 'superposition']);
  }
  const clone = cloneWaveState(DEFAULT_WAVE_STATES[1]);
  clone.waves[0].amplitude = 0;
  assert.notEqual(clone.waves[0].amplitude, DEFAULT_WAVE_STATES[1].waves[0].amplitude);
  assert.deepEqual(cloneWaveState({ name: 'legacy', waveCount: 1, interferenceMode: 'constructive', waves: [] }).interferenceModes, { constructive: true, superposition: false });
});

test('all phase modes produce finite samples', () => {
  for (const phaseMode of PHASE_MODES) {
    const sample = calculateWaveSample({ wavelength: 4, phaseMode, phaseOffset: 0.7, phaseRate: 1.2 }, 2, -1, 0.5);
    assert.ok(Number.isFinite(sample), `${phaseMode} should produce a finite sample`);
  }
});

test('constructive mode removes cancellation while superposition preserves it', () => {
  const waves = [
    { wavelength: 4, amplitude: 1, phaseMode: 'Standard', phaseOffset: 0, phaseRate: 0 },
    { wavelength: 4, amplitude: 1, phaseMode: 'Inverted', phaseOffset: 0, phaseRate: 0 }
  ];
  assert.equal(combineWaves(waves, 1, 0, 0, 'superposition'), 0);
  assert.ok(combineWaves(waves, 1, 0, 0, 'constructive') > 0);
});

test('interference layers can be enabled independently or together', () => {
  const waves = [
    { wavelength: 4, amplitude: 1, phaseMode: 'Standard', phaseOffset: 0, phaseRate: 0 },
    { wavelength: 4, amplitude: 1, phaseMode: 'Inverted', phaseOffset: 0, phaseRate: 0 }
  ];
  const constructive = combineWaves(waves, 1, 0, 0, { constructive: true, superposition: false });
  const superposition = combineWaves(waves, 1, 0, 0, { constructive: false, superposition: true });
  assert.ok(constructive > 0);
  assert.equal(superposition, 0);
  assert.equal(combineWaves(waves, 1, 0, 0, { constructive: false, superposition: false }), 0);
  assert.equal(combineWaves(waves, 1, 0, 0, { constructive: true, superposition: true }), constructive + superposition);
});

test('disabled waves do not contribute to the field', () => {
  const wave = { wavelength: 4, amplitude: 1, phaseMode: 'Standard', phaseOffset: 0, phaseRate: 0 };
  assert.equal(combineWaves([{ ...wave, enabled: false }], 1, 0, 0), 0);
  assert.notEqual(combineWaves([{ ...wave, enabled: true }], 1, 0, 0), 0);
});

test('wave motion derivative follows the selected order', () => {
  const wave = { wavelength: 4, amplitude: 1, phaseMode: 'Standard', phaseOffset: 0.2, phaseRate: 0 };
  assert.equal(calculateWaveDerivative([wave], 1, 0, 0, 0), combineWaves([wave], 1, 0, 0));
  assert.ok(Number.isFinite(calculateWaveDerivative([wave], 1, 0, 0, 1)));
  assert.ok(Number.isFinite(calculateWaveDerivative([wave], 1, 0, 0, 4)));
  assert.ok(Number.isFinite(calculateWaveDerivative([wave], 1, 0, 0, 5)));
});

test('wave states normalize origin and direction defaults', () => {
  const state = cloneWaveState({ name: 'legacy', waveCount: 1, waves: [{}] });
  assert.deepEqual(state.waves[0].origin, DEFAULT_SIGNAL_ORIGIN);
  assert.deepEqual(state.waves[0].direction, DEFAULT_SIGNAL_DIRECTION);
  assert.deepEqual(state.waves[0].rotation, DEFAULT_SIGNAL_ROTATION);
  assert.equal(state.waves[0].decayRate, 0);
  assert.equal(state.waves[0].polarization, 'Scalar');
});

test('wave state fallbacks cover missing storage, EM defaults, and invalid phase values', () => {
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: undefined });
  try {
    assert.deepEqual(readSavedWaveStates(), {});
    assert.doesNotThrow(() => writeSavedWaveStates({}));
  } finally {
    if (descriptor) Object.defineProperty(globalThis, 'localStorage', descriptor);
    else delete globalThis.localStorage;
  }

  const state = cloneWaveState({
    name: 'EM fallback',
    waveCount: 0,
    waves: [{ polarization: 'EM-Proca-Longitudinal' }]
  });
  assert.equal(state.waveCount, 1);
  assert.ok(state.waves[0].emParams);
  assert.equal(filterWavesByPhase([{ phaseMode: 'Standard', phaseOffset: 0 }], 'Standard', Number.NaN).length, 1);
  assert.equal(calculateOcclusionTransmission('unknown-mask', -1, 0), 1);
  assert.equal(calculateOcclusionTransmission('unknown-mask', 1, 0), 1);
});

test('legacy interference presets and browser wave-state storage normalize safely', () => {
  assert.deepEqual(normalizeInterferenceModes('constructive'), { constructive: true, superposition: false });
  assert.deepEqual(normalizeInterferenceModes({ constructive: 1 }), { constructive: true, superposition: false });

  const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const values = new Map();
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (key) => values.get(key) ?? null,
      setItem: (key, value) => values.set(key, value)
    }
  });
  try {
    assert.deepEqual(readSavedWaveStates(), {});
    writeSavedWaveStates({ Example: DEFAULT_WAVE_STATES[0] });
    const saved = readSavedWaveStates();
    assert.equal(saved.Example.name, 'Example');
    assert.equal(saved.Example.waves.length, MAX_WAVES);
    values.set([...values.keys()][0], '{invalid');
    assert.deepEqual(readSavedWaveStates(), {});
  } finally {
    if (descriptor) Object.defineProperty(globalThis, 'localStorage', descriptor);
    else delete globalThis.localStorage;
  }
});

test('zero propagation direction falls back to the default wave frame', () => {
  const frame = calculateWaveFrame({ direction: { x: 0, y: 0, z: 0 } });
  assert.deepEqual(frame.direction, DEFAULT_SIGNAL_DIRECTION);
  const vertical = calculateWaveFrame({ direction: { x: 0, y: 1, z: 0 } });
  assert.deepEqual(vertical.direction, { x: 0, y: 1, z: 0 });
  assert.ok(Number.isFinite(vertical.side.x) && Number.isFinite(vertical.transverse.z));
});

test('empty aperture inputs return empty packed fields without inventing samples', () => {
  const packed = packApertureEmitters(null);
  assert.equal(packed.count, 0);
  assert.equal(packed.totalAmplitude, 0);
  assert.equal(getApertureTotalAmplitude(null), 0);
  assert.deepEqual(createApertureSamplePoints('unsupported'), []);
  assert.equal(sampleApertureField(null, 1, 0, 0, 0).intensity, 0);
});

test('aperture preparation skips disabled waves and applies phase and wavelength fallbacks', () => {
  const field = prepareApertureField([
    { wavelength: 0, amplitude: 1, phaseMode: 'Inverted', enabled: true },
    { wavelength: 2, amplitude: 1, phaseMode: 'Quadrature', enabled: true },
    { wavelength: 2, amplitude: 1, phaseMode: 'Standard', enabled: false }
  ], 'two-source');
  assert.equal(field.emitters.length, 4);
  assert.ok(Math.abs(field.emitters[0].waveNumber - 20 * Math.PI) < 1e-12);
  assert.ok(Math.abs(field.emitters[0].phase - Math.PI) < 1e-12);
  assert.ok(Math.abs(field.emitters[2].phase - Math.PI / 2) < 1e-12);
});

test('wave phase follows the configured origin and direction', () => {
  const wave = { wavelength: 4, phaseMode: 'Standard', phaseOffset: 0, phaseRate: 0, origin: { x: 2, y: 0, z: 0 }, direction: { x: 1, y: 0, z: 0 } };
  assert.equal(calculateWaveSample(wave, 3, 0, 0), calculateWaveSample({ ...wave, origin: { x: 0, y: 0, z: 0 } }, 1, 0, 0));

  const zDirected = { ...wave, origin: { x: 0, y: 0, z: 0 }, direction: { x: 0, y: 0, z: 1 } };
  assert.equal(calculateWaveSample(zDirected, 0, 1, 0), 1);
  assert.equal(calculateWaveSample(zDirected, 1, 0, 0), 0);
});

test('signal source frame exposes propagation direction for source vectors', () => {
  const frame = calculateWaveFrame({
    origin: { x: -8, y: 1, z: 2 },
    direction: { x: 0, y: 1, z: 1 },
    rotation: { x: 0, y: 0, z: 0 }
  });
  const length = Math.hypot(frame.direction.x, frame.direction.y, frame.direction.z);
  assert.deepEqual(frame.origin, { x: -8, y: 1, z: 2 });
  assert.ok(Math.abs(length - 1) < 1e-12);
  assert.ok(Math.abs(frame.direction.x) < 1e-12);
  assert.ok(Math.abs(frame.direction.y - Math.SQRT1_2) < 1e-12);
  assert.ok(Math.abs(frame.direction.z - Math.SQRT1_2) < 1e-12);
});

test('helical phase winds once around its directed propagation axis', () => {
  const wave = { wavelength: 8, phaseMode: 'Helical-Left', phaseOffset: 0, phaseRate: 0, origin: { x: 0, y: 0, z: 0 }, direction: { x: 1, y: 0, z: 0 } };
  assert.equal(HELICAL_TOPOLOGICAL_CHARGE, 1);
  assert.ok(Math.abs(calculateWaveSample(wave, 0, 0, 0, 1)) < 1e-12);
  assert.ok(Math.abs(calculateWaveSample(wave, 0, 1, 0, 0) - 1) < 1e-12);
  assert.ok(Math.abs(calculateWaveSample(wave, 0, 0, 0, -1)) < 1e-12);
  assert.ok(Math.abs(calculateWaveSample(wave, 0, -1, 0, 0) + 1) < 1e-12);
});

test('helical orbital angular momentum controls signed phase winding', () => {
  const wave = { wavelength: 8, phaseMode: 'Helical-Left', phaseOffset: 0, phaseRate: 0, origin: { x: 0, y: 0, z: 0 }, direction: { x: 1, y: 0, z: 0 }, orbitalAngularMomentum: 2 };
  const theta = Math.PI / 4;
  assert.ok(Math.abs(calculateWaveSample(wave, 0, Math.sin(theta), 0, Math.cos(theta)) - 1) < 1e-12);
  assert.ok(Math.abs(calculateWaveSample({ ...wave, orbitalAngularMomentum: -2 }, 0, Math.sin(theta), 0, Math.cos(theta) ) + 1) < 1e-12);

  const normalized = cloneWaveState({ name: 'OAM defaults', waveCount: 2, waves: [
    { phaseMode: 'Helical-Right' },
    { phaseMode: 'Helical-Left', orbitalAngularMomentum: 9 }
  ] });
  assert.equal(normalized.waves[0].orbitalAngularMomentum, -1);
  assert.equal(normalized.waves[1].orbitalAngularMomentum, 3);
});

test('tensor-Gaussian orbital phase samples the configured OAM winding', () => {
  const wave = { wavelength: 8, amplitude: 1, phaseMode: 'Helical-Left', phaseOffset: 0, phaseRate: 0, polarization: 'EM-Tensor-Gaussian', orbitalAngularMomentum: 2 };
  const theta = Math.PI / 4;
  const phase = calculateWaveOrbitalPhase([wave], 0, Math.sin(theta), 0, Math.cos(theta));
  assert.ok(Math.abs(phase - Math.PI / 2) < 1e-12);
  assert.ok(Math.abs(calculateWaveOrbitalPhase([{ ...wave, orbitalAngularMomentum: -2 }], 0, Math.sin(theta), 0, Math.cos(theta)) + Math.PI / 2) < 1e-12);
  assert.equal(calculateWaveOrbitalPhase([{ ...wave, polarization: 'Electromagnetic' }], 0, 1, 0), null);
});

test('signal rotation rotates the complete directed frame', () => {
  const wave = { wavelength: 4, phaseMode: 'Standard', phaseOffset: 0, phaseRate: 0, rotation: { x: 0, y: 0, z: Math.PI / 2 } };
  assert.ok(Math.abs(calculateWaveSample(wave, 1, 0, 0)) < 1e-12);
  assert.ok(Math.abs(calculateWaveSample(wave, 0, 0, 0, 1) - 1) < 1e-12);
});

test('decay attenuates a wave only downstream of its origin', () => {
  const wave = { wavelength: 4, phaseMode: 'Standard', phaseOffset: 0, phaseRate: 0, decayRate: Math.log(2) };
  assert.ok(Math.abs(calculateWaveSample(wave, 1, 0, 0) - 0.5) < 1e-12);
  assert.ok(Math.abs(calculateWaveSample(wave, -1, 0, 0) + 1) < 1e-12);
  assert.equal(calculateWaveEnvelope({ decayRate: -1 }, 4), 1);
});

test('polarization maps scalar, transverse, and longitudinal displacement vectors', () => {
  assert.deepEqual(POLARIZATION_MODES.slice(0, 5), ['Scalar', 'Transverse', 'Longitudinal', 'Electromagnetic', 'EM-Tensor-Gaussian']);
  assert.ok(POLARIZATION_MODES.includes('EM-Riemann-Silberstein-Helical'));
  assert.ok(POLARIZATION_MODES.includes('EM-Twistor-Gauss-Ez'));
  assert.ok(POLARIZATION_MODES.includes('EM-ENZ-Hyperbolic'));
  assert.ok(POLARIZATION_MODES.includes('EM-Proca-Longitudinal'));
  assert.ok(POLARIZATION_MODES.includes('EM-Stratton-Chu-Bateman'));
  assert.ok(POLARIZATION_MODES.includes('EM-Time-Reflection-PTC'));
  assert.ok(POLARIZATION_MODES.includes('EM-Dual-Schubert-19ab'));
  const baseWave = { wavelength: 4, amplitude: 1, phaseMode: 'Standard', phaseOffset: 0, phaseRate: 0, direction: { x: 0, y: 0, z: 1 } };
  assert.deepEqual(calculateWaveDisplacement([{ ...baseWave, polarization: 'Scalar' }], 0, 1, 0), { x: 0, y: 1, z: 0 });
  assert.deepEqual(calculateWaveDisplacement([{ ...baseWave, polarization: 'Longitudinal' }], 0, 1, 0), { x: 0, y: 0, z: 1 });
  assert.deepEqual(calculateWaveDisplacement([{ ...baseWave, polarization: 'Transverse' }], 0, 1, 0), { x: 0, y: 1, z: 0 });
  const circular = { ...baseWave, phaseMode: 'Circular-Left', polarization: 'Electromagnetic' };
  const electromagnetic = calculateWaveDisplacement([circular], 0, 0, 0);
  assert.ok(Math.hypot(electromagnetic.x, electromagnetic.y, electromagnetic.z) > 0);
  const apertureWithEz = prepareApertureField([{ ...baseWave, polarization: 'EM-Twistor-Gauss-Ez', emParams: { transverseFocusNA: 0.7 } }], 'double-slit');
  assert.ok(Math.abs(apertureWithEz.emitters[0].longitudinalFraction - 0.7) < 1e-12);
});

test('electromagnetic plane wave is transverse, null, and derives B from k cross E', () => {
  const wave = { wavelength: 4, amplitude: 1, phaseMode: 'Circular-Left', phaseOffset: 0, phaseRate: 0, direction: { x: 0, y: 0, z: 1 } };
  const field = calculateElectromagneticField(wave, 0, 0, 0);
  const dotWithDirection = field.electric.z;
  const electricMagneticDot = field.electric.x * field.magnetic.x + field.electric.y * field.magnetic.y + field.electric.z * field.magnetic.z;
  const nullFieldInvariant = 2 * (field.magnetic.x ** 2 + field.magnetic.y ** 2 + field.magnetic.z ** 2 - field.electric.x ** 2 - field.electric.y ** 2 - field.electric.z ** 2);
  const magneticMagnitude = Math.hypot(field.magnetic.x, field.magnetic.y, field.magnetic.z);
  const electricMagnitude = Math.hypot(field.electric.x, field.electric.y, field.electric.z);
  assert.ok(Math.abs(dotWithDirection) < 1e-12);
  assert.ok(Math.abs(electricMagneticDot) < 1e-12, 'E dot B is a vanishing electromagnetic invariant for this plane wave');
  assert.ok(Math.abs(nullFieldInvariant) < 1e-12, 'B squared minus E squared vanishes in the model c=1 units');
  assert.ok(Math.abs(magneticMagnitude - electricMagnitude) < 1e-12);
  assert.ok(Math.abs(field.tensor.reduce((sum, value) => sum + value * value, 0) - 1) < 1e-12);
});

test('zero-energy and signal-polarized tensor paths stay finite', () => {
  const zeroWave = {
    wavelength: 0,
    amplitude: 0,
    phaseMode: 'Standard',
    beamWaist: 0,
    polarization: 'EM-Tensor-Gaussian',
    enabled: true
  };
  const field = calculateElectromagneticField(zeroWave, 0, 6, 0);
  assert.ok(Math.abs(field.gaussian - Math.exp(-0.5)) < 1e-12);
  assert.equal(field.intensity, 0);
  assert.ok(field.tensor.every((value) => value === 0));
  assert.equal(field.tensorGaussian, 0);
  assert.equal(calculateWaveTensorGaussian([zeroWave], 0, 6, 0), 0);

  const signalWave = { ...zeroWave, wavelength: 4, amplitude: 0.7, polarization: 'EM-Proca-Longitudinal' };
  assert.ok(Number.isFinite(calculateWaveTensorGaussian([signalWave], 0, 1, 0)));
  const noLayers = { constructive: false, superposition: false };
  assert.deepEqual(
    calculateWaveDisplacementAndTensorGaussian([{ ...signalWave, enabled: false }], 0, 1, 0, noLayers),
    { displacement: { x: 0, y: 0, z: 0 }, tensorGaussian: 0 }
  );
  assert.deepEqual(
    calculateWaveDisplacementAndTensorGaussian([signalWave], 0, 1, 0, noLayers),
    { displacement: { x: 0, y: 0, z: 0 }, tensorGaussian: 0 }
  );
  assert.equal(calculateWaveTensorGaussian([signalWave], 0, 1, 0, noLayers), 0);
});

test('double-slit field coherently produces a bright center and a dark first fringe', () => {
  const wave = {
    wavelength: 1.5,
    amplitude: 1,
    phaseMode: 'Standard',
    phaseOffset: 0,
    phaseRate: 1,
    origin: { x: -8, y: 0, z: 0 },
    direction: { x: 1, y: 0, z: 0 },
    polarization: 'Electromagnetic',
    enabled: true
  };
  const period = Math.PI * 2;
  const averageIntensity = (z, field = 'intensity') => Array.from({ length: 120 }, (_, index) => {
    const time = period * index / 120;
    return calculateDoubleSlitField([wave], DOUBLE_SLIT_DETECTOR_X, z, time)[field];
  }).reduce((total, intensity) => total + intensity, 0) / 120;
  const center = averageIntensity(0);
  const firstMinimum = averageIntensity(1.4);
  const constructiveMinimum = averageIntensity(1.4, 'constructiveIntensity');
  assert.ok(center > firstMinimum * 8, `central intensity ${center} should dominate first minimum ${firstMinimum}`);
  assert.ok(constructiveMinimum > firstMinimum * 20, 'constructive mode should remove the first dark fringe from the field view');
  assert.ok(Number.isFinite(calculateDoubleSlitField([wave], DOUBLE_SLIT_DETECTOR_X, 0, 0).electric.y));
});

test('pinhole propagation samples a circular aperture and a two-dimensional detector', () => {
  const aperturePoints = createApertureSamplePoints('pinhole');
  assert.equal(aperturePoints.length, 96);
  assert.ok(aperturePoints.some((point) => Math.abs(point.y) > 0.5));
  assert.ok(aperturePoints.some((point) => Math.abs(point.z) > 0.5));
  assert.ok(aperturePoints.every((point) => point.y ** 2 + point.z ** 2 <= PINHOLE_RADIUS ** 2));

  const wave = { wavelength: 0.95, amplitude: 1, phaseMode: 'Standard', phaseOffset: 0, phaseRate: 1, origin: { x: -8, y: 0, z: 0 }, direction: { x: 1, y: 0, z: 0 }, enabled: true };
  const averageIntensity = (y, z) => Array.from({ length: 60 }, (_, index) => {
    const time = Math.PI * 2 * index / 60;
    return calculatePinholeField([wave], DOUBLE_SLIT_DETECTOR_X, y, z, time).intensity;
  }).reduce((total, intensity) => total + intensity, 0) / 60;
  const center = averageIntensity(0, 0);
  const vertical = averageIntensity(2, 0);
  const horizontal = averageIntensity(0, 2);
  const firstDarkRing = averageIntensity(4.9, 0);
  assert.ok(center > vertical && center > horizontal, 'the on-axis detector pixel should be brightest');
  assert.ok(Math.abs(vertical - horizontal) < center * 0.08, 'a circular aperture should be nearly radially symmetric near its center');
  assert.ok(center > firstDarkRing * 4, 'the circular aperture should produce a dark first Airy ring');
});

test('grating and two-source experiments prepare their distinct coherent emitters', () => {
  const gratingPoints = createApertureSamplePoints('grating');
  assert.equal(GRATING_SLIT_CENTERS.length, 5);
  assert.equal(gratingPoints.length, 5 * 5 * 7);
  assert.ok(Math.abs(gratingPoints.reduce((total, point) => total + point.weight, 0) - 5.5) < 1e-12);
  const sourcePoints = createApertureSamplePoints('two-source');
  assert.deepEqual(sourcePoints.map(({ y, z }) => [y, z]), [[0, -2.1], [0, 2.1]]);
});

test('slit widths and shared position stay synchronized between mask and field sampling', () => {
  const settings = { slitPosition: 1, slitWidthA: 0.4, slitWidthB: 1.4, slitWidthsLinked: false };
  const samples = createApertureSamplePoints('double-slit', settings);
  const leftSlit = samples.slice(0, 35);
  const rightSlit = samples.slice(35);
  const mean = (points) => points.reduce((total, point) => total + point.z, 0) / points.length;
  assert.ok(Math.abs(mean(leftSlit) - -1.1) < 1e-12);
  assert.ok(Math.abs(mean(rightSlit) - 3.1) < 1e-12);
  assert.ok(Math.abs(leftSlit.at(-1).z - leftSlit[0].z) < 0.4);
  assert.ok(Math.abs(rightSlit.at(-1).z - rightSlit[0].z) < 1.4);
  assert.equal(calculateOcclusionTransmission('double-slit', 0, -1.1, 0, settings), 1);
  assert.equal(calculateOcclusionTransmission('double-slit', 0, -1.5, 0, settings), 0);
  assert.equal(calculateOcclusionTransmission('double-slit', 0, 3.7, 0, settings), 1);
  assert.equal(calculateOcclusionTransmission('double-slit', 0, 3.9, 0, settings), 0);
});

test('slit count, spacing, wall margins, and opacity share screen and field geometry', () => {
  const defaultDouble = getSlitGeometry('double-slit');
  const defaultGrating = getSlitGeometry('grating');
  assert.deepEqual(defaultDouble.centers, DOUBLE_SLIT_CENTERS);
  assert.equal(defaultDouble.spacing, 4.2);
  assert.equal(defaultGrating.centers.length, GRATING_SLIT_CENTERS.length);
  assert.equal(defaultGrating.spacing, GRATING_SLIT_SPACING);
  assert.equal(defaultDouble.opacity, 0.2);

  const settings = normalizeApertureSettings({
    slitPosition: 1,
    slitCount: 4,
    slitSpacing: 2.5,
    slitWidthA: 0.4,
    slitWallMargin: 0.5,
    slitOpacity: 0.65
  });
  const geometry = getSlitGeometry('double-slit', settings);
  assert.deepEqual(geometry.centers, [-2.75, -0.25, 2.25, 4.75]);
  assert.deepEqual(geometry.widths, [0.4, 0.4, 0.4, 0.4]);
  assert.equal(geometry.openingHeight, 2.2);
  assert.equal(geometry.opacity, 0.65);

  const samples = createApertureSamplePoints('double-slit', settings);
  assert.equal(samples.length, 4 * 5 * 7);
  assert.ok(samples.every((sample) => Math.abs(sample.y) < geometry.openingHeight / 2));
  assert.equal(calculateOcclusionTransmission('double-slit', 0, geometry.centers[0], 1, settings), 1);
  assert.equal(calculateOcclusionTransmission('double-slit', 0, geometry.centers[0], 1.2, settings), 0);
});

test('slit screen XYZ pose is invertible and drives the rotated occlusion aperture', () => {
  assert.equal(DEFAULT_APERTURE_SETTINGS.detectorDistance, DOUBLE_SLIT_DETECTOR_X);
  assert.equal(detectorDistanceForSlitScreenPosition({ x: 1, y: 2, z: 2 }), Math.hypot(DOUBLE_SLIT_DETECTOR_X - 1, 2, 2));
  assert.equal(normalizeApertureSettings({ slitScreenPositionX: 1 }).detectorDistance, DOUBLE_SLIT_DETECTOR_X - 1);
  const settings = normalizeApertureSettings({
    slitCount: 3,
    slitSpacing: 2,
    slitWallMargin: 0.4,
    slitScreenPositionX: 1.25,
    slitScreenPositionY: -0.75,
    slitScreenPositionZ: 2.5,
    slitScreenRotationX: 0.35,
    slitScreenRotationY: -0.6,
    slitScreenRotationZ: 0.2
  });
  const geometry = getSlitGeometry('double-slit', settings);
  assert.deepEqual(geometry.screenPosition, { x: 1.25, y: -0.75, z: 2.5 });
  assert.deepEqual(geometry.screenRotation, { x: 0.35, y: -0.6, z: 0.2 });
  const localOpening = { x: 0, y: 0.8, z: 0 };
  const worldOpening = slitScreenLocalToWorld(localOpening, settings);
  const roundTrip = slitScreenWorldToLocal(worldOpening, settings);
  const threeWorldOpening = new Vector3(localOpening.x, localOpening.y, localOpening.z)
    .applyEuler(new Euler(settings.slitScreenRotationX, settings.slitScreenRotationY, settings.slitScreenRotationZ, 'ZYX'))
    .add(new Vector3(settings.slitScreenPositionX, settings.slitScreenPositionY, settings.slitScreenPositionZ));
  assert.ok(Math.abs(roundTrip.x - localOpening.x) < 1e-12);
  assert.ok(Math.abs(roundTrip.y - localOpening.y) < 1e-12);
  assert.ok(Math.abs(roundTrip.z - localOpening.z) < 1e-12);
  assert.ok(Math.hypot(worldOpening.x - threeWorldOpening.x, worldOpening.y - threeWorldOpening.y, worldOpening.z - threeWorldOpening.z) < 1e-12);
  assert.equal(calculateOcclusionTransmission('double-slit', worldOpening.x, worldOpening.z, worldOpening.y, settings), 1);

  const plane = getSlitScreenPlane(settings);
  const movedSettings = normalizeApertureSettings({ ...settings, slitScreenPositionX: -0.8 });
  const movedPlane = getSlitScreenPlane(movedSettings);
  assert.ok(Math.abs(slitScreenPlaneDepth(movedPlane, -0.8, -0.75, 2.5)) < 1e-12);
  assert.ok(Math.abs(slitScreenPlaneDepth(movedPlane, -0.8, -0.75, 2.5) - slitScreenPlaneDepth(plane, -0.8, -0.75, 2.5)) > 0.1);
  assert.equal(slitScreenPlaneDepth(plane, 0.1, -0.75, 2.5) > DOUBLE_SLIT_SCREEN_THICKNESS / 2, false);
  assert.equal(slitScreenPlaneDepth(movedPlane, 0.1, -0.75, 2.5) > DOUBLE_SLIT_SCREEN_THICKNESS / 2, true);

  const localWall = { x: 0, y: 1.5, z: 0 };
  const worldWall = slitScreenLocalToWorld(localWall, settings);
  assert.equal(calculateOcclusionTransmission('double-slit', worldWall.x, worldWall.z, worldWall.y, settings), 0);
  const offScreen = slitScreenLocalToWorld({ x: 0.3, y: 0.8, z: 0 }, settings);
  assert.equal(calculateOcclusionTransmission('double-slit', offScreen.x, offScreen.z, offScreen.y, settings), 1);

  const aperture = prepareApertureField([{
    wavelength: 2,
    amplitude: 1,
    phaseMode: 'Standard',
    phaseOffset: 0,
    phaseRate: 0,
    enabled: true
  }], 'double-slit', settings);
  const expectedEmitter = slitScreenLocalToWorld({ x: 0, y: -geometry.openingHeight * 0.4, z: geometry.centers[0] - geometry.widths[0] * 3 / 7 }, settings);
  assert.ok(Math.abs(aperture.emitters[0].x - expectedEmitter.x) < 1e-12);
  assert.ok(Math.abs(aperture.emitters[0].y - expectedEmitter.y) < 1e-12);
  assert.ok(Math.abs(aperture.emitters[0].z - expectedEmitter.z) < 1e-12);
});

test('detector response integrates exposure and retains configurable glow', () => {
  let response = { average: 0, glow: 0 };
  for (let step = 0; step < 100; step += 1) response = advanceDetectorResponse(response, 1, 0.1, 0.5, 2);
  assert.ok(response.average > 0.99);
  assert.ok(response.glow > 0.99);
  for (let step = 0; step < 20; step += 1) response = advanceDetectorResponse(response, 0, 0.1, 0.5, 2);
  assert.ok(response.glow > 0.3 && response.glow < 0.5);
  assert.deepEqual(advanceDetectorResponse({ average: 0.5, glow: 0.4 }, 1, 0, 0, 0), { average: 0.5, glow: 0.5 });
  assert.deepEqual(advanceDetectorResponse({ average: 0.5, glow: 0.4 }, -1, -1, 0, 0), { average: 0.5, glow: 0.5 });
});

test('aperture samplers handle missing fields, source points, and signed emitter weights', () => {
  assert.equal(sampleApertureFieldFast(null, 1, 0, 0, 0), 0);
  assert.deepEqual(sampleApertureFieldCombined(null, 1, 0, 0, 0), {
    classical: 0, pilotWave: 0, density: 0, currentX: 0, referenceWaveNumber: 1
  });
  const field = {
    emitters: [{
      x: 0,
      y: 0,
      z: 0,
      waveNumber: 2,
      phase: 0,
      phaseRate: 0,
      amplitude: -1,
      transverse: { x: 0, y: 1, z: 0 },
      side: { x: 0, y: 0, z: 1 }
    }]
  };
  assert.equal(sampleApertureFieldFast(field, 0, 0, 0, 0), 0);
  assert.equal(sampleApertureField(field, 0, 0, 0, 0).intensity, 0);
  assert.deepEqual(sampleApertureFieldCombined(field, 0, 0, 0, 0), {
    classical: 0, pilotWave: 0, density: 0, currentX: 0, referenceWaveNumber: 1
  });
  assert.equal(sampleApertureFieldCombined(field, 1, 0, 0, 0).referenceWaveNumber, 2);
});

test('packed aperture kernels match reference intensity, pilot flux, and longitudinal emitters', () => {
  const state = DEFAULT_WAVE_STATES.find((s) => s.name === 'Double-slit experiment');
  const activeWaves = state.waves.slice(0, state.waveCount);
  const field = prepareApertureField(activeWaves, 'double-slit');
  const expectedTotal = field.emitters.reduce((sum, emitter) => sum + Math.abs(emitter.amplitude), 0);
  assert.ok(Math.abs(getApertureTotalAmplitude(field) - expectedTotal) < 1e-12);

  const combined = {};
  for (let y = -6; y <= 6; y += 3) {
    for (let z = -6; z <= 6; z += 3) {
      const refC = sampleApertureField(field, DOUBLE_SLIT_DETECTOR_X, y, z, 0.41).intensity;
      const refP = samplePilotWaveCurrent(activeWaves, DOUBLE_SLIT_DETECTOR_X, y, z, 0.41, field).forwardFlux;
      const fastC = sampleApertureFieldFast(field, DOUBLE_SLIT_DETECTOR_X, y, z, 0.41);
      sampleApertureFieldCombined(field, DOUBLE_SLIT_DETECTOR_X, y, z, 0.41, combined);
      assert.ok(Math.abs(fastC - refC) < 1e-14);
      assert.ok(Math.abs(combined.classical - refC) < 1e-14);
      assert.ok(Math.abs(combined.pilotWave - refP) < 1e-14);
    }
  }

  // Hand-constructed field with longitudinalFraction and multi-wavelength emitters
  const mixedField = {
    emitters: [
      { x: 0, y: -1, z: 0, waveNumber: (2 * Math.PI) / 1.2, phase: 0.2, phaseRate: 1.0, amplitude: 0.7, transverse: { x: 0, y: 1, z: 0 }, side: { x: 0, y: 0, z: 1 }, longitudinalFraction: 0.4 },
      { x: 0, y: 1, z: 0, waveNumber: (2 * Math.PI) / 2.4, phase: -0.5, phaseRate: 0.5, amplitude: 0.5, transverse: { x: 0, y: 1, z: 0 }, side: { x: 0, y: 0, z: 1 }, longitudinalFraction: 0 }
    ]
  };
  const refMixed = sampleApertureField(mixedField, 5, 0.3, -0.4, 0.7).intensity;
  assert.ok(Math.abs(sampleApertureFieldFast(mixedField, 5, 0.3, -0.4, 0.7) - refMixed) < 1e-14);
  sampleApertureFieldCombined(mixedField, 5, 0.3, -0.4, 0.7, combined);
  assert.ok(Math.abs(combined.classical - refMixed) < 1e-14);

  const darkScalarField = prepareApertureField([
    { ...DEFAULT_WAVES[0], amplitude: 0, polarization: 'Scalar' }
  ], 'double-slit');
  assert.equal(getApertureTotalAmplitude(darkScalarField), 0);
  assert.equal(sampleApertureFieldFast(darkScalarField, DOUBLE_SLIT_DETECTOR_X, 0, 0, 0), 0);
  sampleApertureFieldCombined(darkScalarField, DOUBLE_SLIT_DETECTOR_X, 0, 0, 0, combined);
  assert.equal(combined.classical, 0);
  assert.equal(combined.pilotWave, 0);
});

test('packed aperture kernels recover side polarization and blend a longitudinal component', () => {
  const field = {
    emitters: [{
      y: 0,
      z: 0,
      waveNumber: Math.PI / 4,
      phase: 0,
      phaseRate: 0,
      amplitude: 1,
      transverse: { x: 1, y: 0, z: 0 },
      side: { x: 0, y: 1, z: 0 },
      longitudinalFraction: 0.5
    }]
  };
  const reference = sampleApertureField(field, 2, 0, 0, 0);
  assert.ok(Math.abs(reference.electric.x - 0.25) < 1e-12);
  assert.ok(Math.abs(reference.electric.y - 0.25) < 1e-12);
  assert.ok(Math.abs(reference.intensity - 0.125) < 1e-12);

  assert.ok(Math.abs(sampleApertureFieldFast(field, 2, 0, 0, 0) - reference.intensity) < 1e-12);
  const combined = sampleApertureFieldCombined(field, 2, 0, 0, 0);
  assert.ok(Math.abs(combined.classical - reference.intensity) < 1e-12);
  const pilot = samplePilotWaveCurrent([], 2, 0, 0, 0, field);
  assert.ok(pilot.currentX > 0);
  assert.ok(Math.abs(combined.pilotWave - pilot.forwardFlux) < 1e-12);
});

test('packed emitter current is sign-invariant and regularized at the source', () => {
  const fieldFor = (amplitude) => ({
    emitters: [{
      x: 0,
      y: 0,
      z: 0,
      waveNumber: Math.PI / 4,
      phase: 0,
      phaseRate: 0,
      amplitude,
      transverse: { x: 0, y: 1, z: 0 },
      side: { x: 0, y: 0, z: 1 }
    }]
  });
  const positive = samplePilotWaveCurrent([], 2, 0, 0, 0, fieldFor(1));
  const negative = samplePilotWaveCurrent([], 2, 0, 0, 0, fieldFor(-1));
  assert.ok(positive.currentX > 0);
  assert.ok(Math.abs(positive.density - negative.density) < 1e-12);
  assert.ok(Math.abs(positive.currentX - negative.currentX) < 1e-12);
  assert.ok(Math.abs(positive.forwardFlux - negative.forwardFlux) < 1e-12);

  const atSource = samplePilotWaveCurrent([], 0, 0, 0, 0, fieldFor(1));
  assert.ok(Number.isFinite(atSource.density));
  assert.ok(Number.isFinite(atSource.currentX));
  assert.ok(atSource.density > 0);

  const silent = samplePilotWaveCurrent([], 2, 0, 0, 0, fieldFor(0));
  assert.deepEqual(silent, { density: 0, currentX: 0, forwardFlux: 0 });
  assert.deepEqual(samplePilotWaveCurrent([], 2, 0, 0, 0, { emitters: [] }), { density: 0, currentX: 0, forwardFlux: 0 });
});

test('computeTransverseWignerGrid matches sampleTransverseWignerFunction across aligned and non-aligned grids', () => {
  for (const [stateName, mode, resolution] of [
    ['Double-slit experiment', 'double-slit', 16],
    ['Diffraction grating', 'grating', 24],
    ['Pinhole experiment', 'pinhole', 18]
  ]) {
    const state = DEFAULT_WAVE_STATES.find((s) => s.name === stateName);
    const activeWaves = state.waves.slice(0, state.waveCount);
    const field = prepareApertureField(activeWaves, mode);
    const grid = computeTransverseWignerGrid(activeWaves, field, DOUBLE_SLIT_DETECTOR_X, DETECTOR_TRANSVERSE_SPAN, resolution, 0.25);
    let maxErr = 0;
    let peak = 0;
    for (let yBin = 0; yBin < resolution; yBin += 1) {
      const y = ((yBin + 0.5) / resolution - 0.5) * DETECTOR_TRANSVERSE_SPAN;
      for (let zBin = 0; zBin < resolution; zBin += 1) {
        const z = ((zBin + 0.5) / resolution - 0.5) * DETECTOR_TRANSVERSE_SPAN;
        const ref = sampleTransverseWignerFunction(activeWaves, DOUBLE_SLIT_DETECTOR_X, y, z, 0.25, field);
        peak = Math.max(peak, Math.abs(ref));
        maxErr = Math.max(maxErr, Math.abs(ref - grid[yBin * resolution + zBin]));
      }
    }
    assert.ok(maxErr / Math.max(peak, 1e-12) < 1e-4, `${stateName} ${resolution}x${resolution}: relative error ${maxErr / peak}`);
  }
});

test('transverse Wigner grid reuses caller buffers and grows undersized scratch arrays', () => {
  const undersizedScratch = {
    colReal: new Float64Array(1),
    colImag: new Float64Array(1)
  };
  const output = new Float64Array(4);
  const first = computeTransverseWignerGrid(
    [DEFAULT_WAVES[0]],
    null,
    0,
    2,
    2,
    0,
    output,
    undersizedScratch
  );
  assert.equal(first, output);
  assert.ok(undersizedScratch.colReal.length > 1);
  assert.ok(undersizedScratch.colImag.length > 1);
  assert.ok(undersizedScratch.offsetSteps instanceof Int32Array);
  assert.ok(undersizedScratch.simpsonWeights instanceof Float64Array);

  const retainedReal = undersizedScratch.colReal;
  const retainedOutput = computeTransverseWignerGrid(
    [DEFAULT_WAVES[0]],
    null,
    0,
    2,
    2,
    0,
    output,
    undersizedScratch
  );
  assert.equal(retainedOutput, output);
  assert.equal(undersizedScratch.colReal, retainedReal);
  assert.ok([...output].every(Number.isFinite));
});

test('tensor Gaussian splatters are strongest on-axis and vanish toward the beam edge', () => {
  const wave = { wavelength: 4, amplitude: 1, phaseMode: 'Standard', phaseOffset: Math.PI / 2, phaseRate: 0, beamWaist: 2, polarization: 'EM-Tensor-Gaussian' };
  const center = calculateWaveTensorGaussian([wave], 0, 0, 0);
  const edge = calculateWaveTensorGaussian([wave], 0, 6, 0);
  assert.ok(center > edge);
  assert.ok(center > 0);
  assert.ok(edge < 0.02);
});

test('tensor Gaussian uses electric energy consistently across phase and direction modes', () => {
  const interferenceModes = { constructive: false, superposition: true };
  const modes = ['Standard', 'Quadrature', 'Inverted', 'Standing', 'Circular-Left', 'Circular-Right', 'Helical-Left', 'Helical-Right'];
  for (const phaseMode of modes) {
    const wave = {
      wavelength: 3.7,
      amplitude: 0.82,
      phaseMode,
      phaseOffset: 0.31,
      phaseRate: -0.4,
      beamWaist: 2.3,
      origin: { x: -0.7, y: 0.4, z: 0.2 },
      direction: { x: 0.3, y: 0.6, z: -0.2 },
      rotation: { x: 0.2, y: -0.4, z: 0.1 },
      polarization: 'EM-Tensor-Gaussian'
    };
    const x = 1.3;
    const y = -0.5;
    const z = 2.1;
    const time = 0.73;
    const field = calculateElectromagneticField(wave, x, z, time, y);
    const electricEnergy = field.electric.x ** 2 + field.electric.y ** 2 + field.electric.z ** 2;
    const expected = Math.min(1, electricEnergy) * field.gaussian;
    const waveSlots = [{ polarization: 'Scalar', enabled: true }, wave];
    const optimized = calculateWaveTensorGaussian(waveSlots, x, z, time, interferenceModes, y);
    const combined = calculateWaveDisplacementAndTensorGaussian(waveSlots, x, z, time, interferenceModes, y);
    assert.ok(Math.abs(optimized - expected) < 1e-12, `${phaseMode}: ${optimized} should match ${expected}`);
    assert.ok(Math.abs(combined.tensorGaussian - expected) < 1e-12, `${phaseMode}: fused tensor response should match ${expected}`);
    assert.deepEqual(combined.displacement, calculateWaveDisplacement(waveSlots, x, z, time, interferenceModes, y));
    const normalizedTensorNorm = Math.sqrt(field.tensor.reduce((sum, value) => sum + value * value, 0));
    if (electricEnergy > 1e-12) assert.ok(Math.abs(normalizedTensorNorm - 1) < 1e-12, `${phaseMode}: normalized tensor norm should be one`);
  }
});

test('signal source presets provide coherent laser configurations', () => {
  assert.deepEqual(SIGNAL_SOURCE_PRESETS.map((preset) => preset.name), [
    'Continuous-wave laser',
    'Continuous-wave laser w/ Helical-L and Helical-R'
  ]);
  const [laser, helicalLaser] = SIGNAL_SOURCE_PRESETS;
  assert.equal(laser.waveCount, 1);
  assert.equal(helicalLaser.waveCount, 3);
  assert.deepEqual(helicalLaser.waves.slice(0, 3).map((wave) => wave.phaseMode), ['Standard', 'Helical-Left', 'Helical-Right']);
  for (const preset of SIGNAL_SOURCE_PRESETS) {
    assert.equal(preset.waves.length, MAX_WAVES);
    assert.ok(preset.waves.every((wave) => wave.origin && wave.direction));
  }
});

test('occlusion presets expose aperture, fractal, room, and obstacle masks', () => {
  assert.deepEqual(OCCLUSION_PRESETS.map((preset) => preset.id), [
    'none', 'pinhole', 'single-slit', 'double-slit', 'diffraction-grating', 'sierpinski-carpet', 'unilluminable-room', 'boulder'
  ]);
  assert.equal(calculateOcclusionTransmission('none', 4, 8), 1);
  assert.equal(calculateOcclusionTransmission('pinhole', 2, 0), 1);
  assert.equal(calculateOcclusionTransmission('pinhole', 2, 2), 1);
  assert.equal(calculateOcclusionTransmission('pinhole', 0, 0), 1);
  assert.equal(calculateOcclusionTransmission('pinhole', 0, 1), 0);
  assert.equal(calculateOcclusionTransmission('pinhole', 0, 0, 0.5), 1);
  assert.equal(calculateOcclusionTransmission('pinhole', 0, 0, 0.7), 1);
  assert.equal(calculateOcclusionTransmission('pinhole', 0, 0.7, 0.7), 0);
  assert.equal(calculateOcclusionTransmission('single-slit', 2, 1), 1);
  assert.equal(calculateOcclusionTransmission('double-slit', 2, 2.1), 1);
  assert.equal(calculateOcclusionTransmission('double-slit', 2, 0), 1);
  assert.equal(calculateOcclusionTransmission('double-slit', 0, 0), 0);
  assert.equal(calculateOcclusionTransmission('double-slit', 0, 2.1), 1);
  assert.equal(calculateOcclusionTransmission('double-slit', -1, 0), 1);
  assert.equal(calculateOcclusionTransmission('diffraction-grating', 0, GRATING_SLIT_CENTERS[0]), 1);
  assert.equal(calculateOcclusionTransmission('diffraction-grating', 0, 0.8), 0);
  assert.equal(calculateOcclusionTransmission('sierpinski-carpet', 1, -8), 1);
  assert.equal(calculateOcclusionTransmission('sierpinski-carpet', 1.5, 0), 0);
  assert.equal(calculateOcclusionTransmission('unilluminable-room', 4, 0), 0);
  assert.equal(calculateOcclusionTransmission('unilluminable-room', 4, 6), 1);
  assert.equal(calculateOcclusionTransmission('boulder', 2.8, 0), 0);
  assert.equal(calculateOcclusionTransmission('boulder', 6, 3), 1);
  assert.equal(calculateOcclusionTransmission('boulder', -1, 0), 1);
  assert.deepEqual(getSlitGeometry('unsupported-mode'), { centers: [], widths: [] });
});

test('double-slit EM-Dual-Schubert-19ab varies with helical and circular phase modes and keeps kernel parity', () => {
  const baseWave = {
    wavelength: 1.5,
    amplitude: 0.95,
    phaseOffset: 0,
    phaseRate: 1,
    decayRate: 0,
    polarization: 'EM-Dual-Schubert-19ab',
    emParams: { ddfBeta: 0, chiralSlip: 0.45 },
    origin: { x: -8, y: 0, z: 0 },
    direction: { x: 1, y: 0, z: 0 },
    enabled: true
  };
  const modes = ['Standard', 'Helical-Left', 'Helical-Right', 'Circular-Left', 'Circular-Right'];
  const samplePoints = [
    [0, 0],
    [0.9, 1.3],
    [-0.9, 1.3]
  ];
  const signatures = new Map();
  for (const phaseMode of modes) {
    const field = prepareApertureField([{ ...baseWave, phaseMode }], 'double-slit');
    const values = [];
    for (const [y, z] of samplePoints) {
      const ref = sampleApertureField(field, DOUBLE_SLIT_DETECTOR_X, y, z, 0.25).intensity;
      const fast = sampleApertureFieldFast(field, DOUBLE_SLIT_DETECTOR_X, y, z, 0.25);
      const combined = sampleApertureFieldCombined(field, DOUBLE_SLIT_DETECTOR_X, y, z, 0.25);
      assert.ok(Math.abs(fast - ref) < 1e-12, `${phaseMode}: fast kernel should match reference`);
      assert.ok(Math.abs(combined.classical - ref) < 1e-12, `${phaseMode}: combined kernel should match reference`);
      values.push(ref);
    }
    signatures.set(phaseMode, values);
  }
  const distinct = (a, b) => a.some((v, idx) => Math.abs(v - b[idx]) > 1e-4);
  assert.ok(distinct(signatures.get('Standard'), signatures.get('Helical-Left')), 'Helical-Left must differ from Standard');
  assert.ok(distinct(signatures.get('Helical-Left'), signatures.get('Helical-Right')), 'Helical-Left must differ from Helical-Right');
  assert.ok(distinct(signatures.get('Standard'), signatures.get('Circular-Right')), 'Circular-Right must differ from Standard');
  assert.ok(distinct(signatures.get('Circular-Left'), signatures.get('Circular-Right')), 'Circular-Left must differ from Circular-Right');
});

test('Huygens edge-diffraction emitters illuminate geometric shadows for obstacle occlusion presets', () => {
  const wave = {
    wavelength: 1.5,
    amplitude: 1,
    phaseMode: 'Standard',
    phaseOffset: 0,
    phaseRate: 1,
    decayRate: 0,
    polarization: 'Electromagnetic',
    origin: { x: -8, y: 0, z: 0 },
    direction: { x: 1, y: 0, z: 0 },
    enabled: true
  };
  for (const preset of OBSTACLE_OCCLUSION_PRESETS) {
    const points = createOcclusionEdgeSamplePoints(preset);
    assert.ok(points.length > 0 && points.length <= 140, `${preset}: edge emitter count should stay bounded`);
    const field = prepareOcclusionEdgeField([wave], preset);
    assert.equal(field.emitters.length, points.length);
    const shadowSample = sampleApertureField(field, DOUBLE_SLIT_DETECTOR_X, 0, 0, 0.25);
    assert.ok(shadowSample.intensity > 1e-5, `${preset}: edge diffraction should produce nonzero intensity inside the shadow`);
  }
  assert.equal(calculateOcclusionTransmission('boulder', DOUBLE_SLIT_DETECTOR_X, 0), 0);
  assert.equal(calculateOcclusionTransmission('unilluminable-room', DOUBLE_SLIT_DETECTOR_X, 0), 0);
});

test('all five edge diffraction modes obey Model 19 obliquity identities and kernel parity', () => {
  assert.deepEqual(
    EDGE_DIFFRACTION_MODES.map((m) => m.id),
    ['none', 'huygens', 'fraunhofer', 'fresnel-kirchhoff', 'rs-1', 'rs-2']
  );
  for (const cosTheta of [0, 0.25, 0.5, 0.85, 1]) {
    const rs1 = diffractionObliquityFactor('rs-1', cosTheta);
    const rs2 = diffractionObliquityFactor('rs-2', cosTheta);
    const fk = diffractionObliquityFactor('fresnel-kirchhoff', cosTheta);
    assert.ok(Math.abs(fk - 0.5 * (rs1 + rs2)) < 1e-12, `K_FK should equal (K_RS1 + K_RS2)/2 at cosθ=${cosTheta}`);
  }
  assert.equal(diffractionObliquityFactor('rs-1', 0), 0);
  assert.equal(diffractionObliquityFactor('rs-1', -0.5), 0);

  const wave = {
    wavelength: 1.5,
    amplitude: 1,
    phaseMode: 'Standard',
    phaseOffset: 0,
    phaseRate: 1,
    decayRate: 0,
    polarization: 'EM-Dual-Schubert-19ab',
    origin: { x: -8, y: 0, z: 0 },
    direction: { x: 1, y: 0, z: 0 },
    enabled: true
  };
  const field = prepareOcclusionEdgeField([wave], 'boulder');
  const values = {};
  for (const mode of ['huygens', 'fraunhofer', 'fresnel-kirchhoff', 'rs-1', 'rs-2']) {
    const ref = sampleApertureField(field, DOUBLE_SLIT_DETECTOR_X, 1.5, 2.2, 0.25, mode).intensity;
    const fast = sampleApertureFieldFast(field, DOUBLE_SLIT_DETECTOR_X, 1.5, 2.2, 0.25, mode);
    const combined = sampleApertureFieldCombined(field, DOUBLE_SLIT_DETECTOR_X, 1.5, 2.2, 0.25, undefined, mode);
    assert.ok(Math.abs(fast - ref) < 1e-12, `${mode}: fast kernel should match reference`);
    assert.ok(Math.abs(combined.classical - ref) < 1e-12, `${mode}: combined kernel should match reference`);
    assert.ok(ref > 0, `${mode}: should produce positive diffracted intensity`);
    values[mode] = ref;
  }
  assert.ok(values['rs-1'] < values['fresnel-kirchhoff'], 'RS-I should attenuate off-axis more than Fresnel–Kirchhoff');
  assert.ok(values['fresnel-kirchhoff'] < values['rs-2'], 'Fresnel–Kirchhoff should attenuate off-axis more than RS-II');
  assert.ok(Math.abs(values.fraunhofer - values.huygens) > 1e-5, 'Fraunhofer paraxial phase should differ from exact Huygens');
});

test('edge combination modes normalize total emitter weight and distinguish coherent vs incoherent sums', () => {
  assert.deepEqual(
    EDGE_COMBINATION_MODES.map((m) => m.id),
    ['normalized-coherent', 'coherent', 'normalized-incoherent', 'incoherent']
  );
  assert.equal(isNormalizedEdgeCombination('normalized-coherent'), true);
  assert.equal(isNormalizedEdgeCombination('normalized-incoherent'), true);
  assert.equal(isNormalizedEdgeCombination('coherent'), false);
  assert.equal(isCoherentEdgeCombination('normalized-coherent'), true);
  assert.equal(isCoherentEdgeCombination('incoherent'), false);

  const wave = {
    wavelength: 1.5,
    amplitude: 1,
    phaseMode: 'Standard',
    phaseOffset: 0,
    phaseRate: 1,
    decayRate: 0,
    beamWaist: 50,
    polarization: 'Electromagnetic',
    origin: { x: -8, y: 0, z: 0 },
    direction: { x: 1, y: 0, z: 0 },
    enabled: true
  };
  const raw = prepareOcclusionEdgeField([wave], 'boulder', DEFAULT_APERTURE_SETTINGS, false);
  const norm = prepareOcclusionEdgeField([wave], 'boulder', DEFAULT_APERTURE_SETTINGS, true);
  const rawSum = raw.emitters.reduce((sum, e) => sum + Math.abs(e.amplitude), 0);
  const normSum = norm.emitters.reduce((sum, e) => sum + Math.abs(e.amplitude), 0);
  assert.ok(normSum < rawSum, 'normalized edge emitters should have lower total amplitude than raw emitters');
  assert.ok(normSum <= 1.0 + 1e-9, 'normalized edge emitters should be bounded by single-wave amplitude');
});
