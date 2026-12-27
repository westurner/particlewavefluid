import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createSolitonSolverState,
  computeSolitonTelemetry,
  DEFAULT_SOLITON_CONFIG,
  deriveSolitonPhysicsParameters,
  evaluateBathymetryAt,
  getBathymetryProfileDetails,
  evaluateAnalyticSolitonProfile,
  evaluateOamSolitonTransverseProfile,
  evaluateSolitonCheckFigures,
  evaluateSolitonTelemetryDiagnostics,
  evaluateTubularCrestAt,
  getSolitonEquationDetails,
  normalizeSolitonConfig,
  normalizeSolitonPulse,
  sampleSolitonFieldAt,
  SOLITON_BATHYMETRY_OPTIONS,
  SOLITON_DOMAIN_OPTIONS,
  SOLITON_EQUATION_DETAILS,
  SOLITON_EQUATION_OPTIONS,
  SOLITON_FLUIDS,
  SOLITON_VALIDATION_CHECK_FIGURES,
  getWaterHdlLdlPathwayDetails,
  stepSolitonSolver,
  triggerSolitonLauncherImpulse,
  WATER_HDL_LDL_PATHWAY_OPTIONS
} from './solitonWaveModel.js';

test('all 9 Signals soliton/NS equations step stably with finite fields', () => {
  const signalEqs = [
    'signals-kp2-plabic-kn',
    'signals-kdv-hirota-n',
    'signals-akns-bright-dark',
    'signals-ns-bateman-if4',
    'signals-nsk-compressible-1d',
    'signals-cole-hopf-burgers',
    'signals-bbm-boussinesq',
    'signals-lhat-spiking-lif',
    'signals-semi-dirac-tautochrone'
  ];
  for (const equation of signalEqs) {
    assert.ok(SOLITON_EQUATION_OPTIONS.some((o) => o.value === equation), `missing ${equation}`);
    const cfg = normalizeSolitonConfig({ enabled: true, equation });
    const state = createSolitonSolverState(cfg);
    for (let i = 0; i < 6; i += 1) stepSolitonSolver(state, cfg, 1 / 60);
    for (let i = 0; i < state.size; i += 1) {
      assert.ok(Number.isFinite(state.u1[i]), `non-finite u1 in ${equation}`);
    }
  }
});

test('soliton fluid catalog includes all required fluids and HDL+LDL pathways', () => {
  const expectedFluidIds = [
    'water',
    'glycerin',
    'hydrogen',
    'helium-3',
    'helium-4',
    'argon',
    'water-hdl-ldl'
  ];
  expectedFluidIds.forEach((fluidId) => {
    assert.ok(SOLITON_FLUIDS[fluidId], `missing fluid preset: ${fluidId}`);
  });
  assert.equal(SOLITON_DOMAIN_OPTIONS.length, 2);
  assert.ok(SOLITON_EQUATION_OPTIONS.some((option) => option.value === 'kdv'));
  assert.ok(SOLITON_EQUATION_OPTIONS.some((option) => option.value === 'boussinesq'));
  assert.ok(SOLITON_EQUATION_OPTIONS.some((option) => option.value === 'vector-coupled'));
  assert.ok(SOLITON_EQUATION_OPTIONS.some((option) => option.value === 'cfd-2d'));
  SOLITON_EQUATION_OPTIONS.forEach(({ value }) => {
    const details = getSolitonEquationDetails(value);
    assert.ok(SOLITON_EQUATION_DETAILS[value], `missing equation details for ${value}`);
    assert.ok(details.formula.length > 5 && details.summary.length > 10 && details.poolUse.length > 10 && details.plasmaUse.length > 10);
  });
  assert.ok(WATER_HDL_LDL_PATHWAY_OPTIONS.some((option) => option.value === 'near-boundary-3-saddle' && option.saddlePoints === 3));
  assert.ok(WATER_HDL_LDL_PATHWAY_OPTIONS.some((option) => option.value === 'ambient-1-saddle' && option.saddlePoints === 1));
});

test('pulse normalization honors explicit polarity and side overrides while bounding pulse inputs', () => {
  const defaults = { ...DEFAULT_SOLITON_CONFIG.solitons[0], sideOverride: 'left' };
  const explicit = normalizeSolitonPulse({
    enabled: false,
    polarity: -2,
    amplitude: 4,
    width: 0.1,
    positionOffset: 10,
    vectorAngleDeg: 120,
    oamCharge: 9,
    sideOverride: 'right'
  }, defaults);
  assert.equal(explicit.enabled, false);
  assert.equal(explicit.polarity, -1);
  assert.equal(explicit.amplitude, 1.5);
  assert.equal(explicit.width, 0.45);
  assert.equal(explicit.positionOffset, 7.5);
  assert.equal(explicit.vectorAngleDeg, 90);
  assert.equal(explicit.oamCharge, 3);
  assert.equal(explicit.sideOverride, 'right');

  const fallback = normalizeSolitonPulse({ polarity: 0, sideOverride: 'invalid' }, defaults);
  assert.equal(fallback.polarity, 1);
  assert.equal(fallback.sideOverride, 'left');

  const inherited = normalizeSolitonPulse({}, {
    ...DEFAULT_SOLITON_CONFIG.solitons[0],
    polarity: -1,
    oamCharge: -2,
    sideOverride: 'auto'
  });
  assert.equal(inherited.polarity, -1);
  assert.equal(inherited.oamCharge, -2);
  assert.equal(inherited.sideOverride, 'auto');

  const defaultsWithoutCharge = { ...DEFAULT_SOLITON_CONFIG.solitons[0] };
  delete defaultsWithoutCharge.oamCharge;
  assert.equal(normalizeSolitonPulse({}, defaultsWithoutCharge).oamCharge, 0);
  assert.equal(
    normalizeSolitonPulse({ oamCharge: null }, { ...defaultsWithoutCharge, oamCharge: null }).oamCharge,
    0
  );
});

test('KdV single soliton propagates forward and Glycerin dissipates more energy than Water', () => {
  const baseConfig = normalizeSolitonConfig({
    ...DEFAULT_SOLITON_CONFIG,
    enabled: true,
    domain: 'wave-pool',
    equation: 'kdv',
    emissionSide: 'left',
    solitonCount: 1,
    boundaryCondition: 'periodic',
    viscosityScale: 1.5,
    solitons: [
      { enabled: true, amplitude: 0.85, width: 1.4, positionOffset: -3.5, polarity: 1, vectorAngleDeg: 0, sideOverride: 'left' },
      { enabled: false, amplitude: 0.4, width: 1.5, positionOffset: 3.5, polarity: 1, vectorAngleDeg: 0, sideOverride: 'right' }
    ]
  });

  const waterState = createSolitonSolverState({ ...baseConfig, fluidId: 'water' });
  const glycerinState = createSolitonSolverState({ ...baseConfig, fluidId: 'glycerin' });
  const initialPeakX = waterState.telemetry.peakX;

  for (let step = 0; step < 35; step += 1) {
    stepSolitonSolver(waterState, { ...baseConfig, fluidId: 'water' }, 1 / 60);
    stepSolitonSolver(glycerinState, { ...baseConfig, fluidId: 'glycerin' }, 1 / 60);
  }

  assert.ok(waterState.telemetry.peakX > initialPeakX + 0.4, `expected KdV soliton to translate rightwards: ${initialPeakX} -> ${waterState.telemetry.peakX}`);
  assert.ok(
    glycerinState.telemetry.peakAmplitude < waterState.telemetry.peakAmplitude,
    `expected Glycerin peak (${glycerinState.telemetry.peakAmplitude}) < Water peak (${waterState.telemetry.peakAmplitude})`
  );
  assert.ok(
    glycerinState.telemetry.viscousEnergyLossFraction > waterState.telemetry.viscousEnergyLossFraction,
    'expected Glycerin to exhibit higher viscous energy loss than Water'
  );
});

test('bidirectional Boussinesq supports emitting two solitons from both sides and head-on collision', () => {
  const bothConfig = normalizeSolitonConfig({
    ...DEFAULT_SOLITON_CONFIG,
    enabled: true,
    domain: 'wave-pool',
    equation: 'boussinesq',
    fluidId: 'water',
    emissionSide: 'both',
    solitonCount: 2,
    solitons: [
      { enabled: true, amplitude: 0.7, width: 1.3, positionOffset: -4.2, polarity: 1, vectorAngleDeg: 0, sideOverride: 'left' },
      { enabled: true, amplitude: 0.65, width: 1.3, positionOffset: 4.2, polarity: 1, vectorAngleDeg: 0, sideOverride: 'right' }
    ]
  });
  const state = createSolitonSolverState(bothConfig);
  const leftSampleInitial = sampleSolitonFieldAt(state, bothConfig, -4.2, 0);
  const rightSampleInitial = sampleSolitonFieldAt(state, bothConfig, 4.2, 0);
  assert.ok(leftSampleInitial.u1 > 0.5);
  assert.ok(rightSampleInitial.u1 > 0.5);
  assert.ok(leftSampleInitial.velocityX > 0, 'left-emitted soliton should move rightward (+x)');
  assert.ok(rightSampleInitial.velocityX < 0, 'right-emitted soliton should move leftward (-x)');

  for (let step = 0; step < 40; step += 1) {
    stepSolitonSolver(state, bothConfig, 1 / 60);
  }
  assert.ok(Number.isFinite(state.telemetry.peakAmplitude) && state.telemetry.peakAmplitude > 0.2);
});

test('coupled vector soliton mode evolves two components and decouples when vectorCoupling is zero', () => {
  const coupledConfig = normalizeSolitonConfig({
    ...DEFAULT_SOLITON_CONFIG,
    enabled: true,
    equation: 'vector-coupled',
    solitonCount: 1,
    vectorCoupling: 0.85,
    solitons: [
      { enabled: true, amplitude: 0.8, width: 1.3, positionOffset: -3.0, polarity: 1, vectorAngleDeg: 35, sideOverride: 'left' },
      { enabled: false, amplitude: 0.4, width: 1.5, positionOffset: 3.0, polarity: 1, vectorAngleDeg: 0, sideOverride: 'right' }
    ]
  });
  const stateCoupled = createSolitonSolverState(coupledConfig);
  const stateUncoupled = createSolitonSolverState({ ...coupledConfig, vectorCoupling: 0 });

  for (let step = 0; step < 30; step += 1) {
    stepSolitonSolver(stateCoupled, coupledConfig, 1 / 60);
    stepSolitonSolver(stateUncoupled, { ...coupledConfig, vectorCoupling: 0 }, 1 / 60);
  }

  assert.ok(stateCoupled.telemetry.secondaryEnergy > 0.01, 'expected active secondary component energy in vector soliton');
  const diff = stateCoupled.u1.reduce((acc, val, idx) => acc + Math.abs(val - stateUncoupled.u1[idx]), 0);
  assert.ok(diff > 1e-3, 'expected cross-phase vector coupling to alter component evolution');
});

test('plasma wave mode computes ion-acoustic speed ordering across Hydrogen, Helium-3, Helium-4, and Argon', () => {
  const hPhysics = deriveSolitonPhysicsParameters({ domain: 'plasma-wave', fluidId: 'hydrogen', electronTempEv: 3 });
  const he3Physics = deriveSolitonPhysicsParameters({ domain: 'plasma-wave', fluidId: 'helium-3', electronTempEv: 3 });
  const he4Physics = deriveSolitonPhysicsParameters({ domain: 'plasma-wave', fluidId: 'helium-4', electronTempEv: 3 });
  const arPhysics = deriveSolitonPhysicsParameters({ domain: 'plasma-wave', fluidId: 'argon', electronTempEv: 3 });

  assert.ok(hPhysics.ionSoundSpeedMS > he3Physics.ionSoundSpeedMS);
  assert.ok(he3Physics.ionSoundSpeedMS > he4Physics.ionSoundSpeedMS);
  assert.ok(he4Physics.ionSoundSpeedMS > arPhysics.ionSoundSpeedMS);
  assert.ok(arPhysics.debyeLengthM > 0);
});

test('Water (HDL+LDL) tracks local structural fractions and pathway saddle points', () => {
  const nearBoundaryConfig = normalizeSolitonConfig({
    ...DEFAULT_SOLITON_CONFIG,
    enabled: true,
    fluidId: 'water-hdl-ldl',
    hdlLdlPathway: 'near-boundary-3-saddle',
    hdlLdlCoupling: 0.75
  });
  const ambientConfig = normalizeSolitonConfig({
    ...nearBoundaryConfig,
    hdlLdlPathway: 'ambient-1-saddle'
  });

  const stateNear = createSolitonSolverState(nearBoundaryConfig);
  const stateAmbient = createSolitonSolverState(ambientConfig);
  stepSolitonSolver(stateNear, nearBoundaryConfig, 1 / 30);
  stepSolitonSolver(stateAmbient, ambientConfig, 1 / 30);

  assert.equal(stateNear.telemetry.hdlLdlSaddlePoints, 3);
  assert.equal(stateAmbient.telemetry.hdlLdlSaddlePoints, 1);
  assert.ok(stateNear.telemetry.meanLdlFraction > stateAmbient.telemetry.meanLdlFraction);
  assert.ok(Math.abs(stateNear.telemetry.meanLdlFraction + stateNear.telemetry.meanHdlFraction - 1) < 1e-9);

  const confined2004Config = normalizeSolitonConfig({
    ...nearBoundaryConfig,
    hdlLdlPathway: 'confined-hdl-2004'
  });
  const stateConfined = createSolitonSolverState(confined2004Config);
  assert.equal(stateConfined.telemetry.hdlLdlLoopTopology, 'interfacial-confined');
  assert.ok(stateConfined.telemetry.meanHdlFraction > 0.8);
});

test('right-side soliton emission, Gardner/mKdV rarefactive pulses, and Sine-Gordon kinks evolve stably', () => {
  const rightGardnerConfig = normalizeSolitonConfig({
    ...DEFAULT_SOLITON_CONFIG,
    enabled: true,
    equation: 'gardner-mkdv',
    emissionSide: 'right',
    solitonCount: 1,
    cubicNonlinearity: -0.6,
    solitons: [
      { enabled: true, amplitude: 0.75, width: 1.3, positionOffset: 3.8, polarity: -1, vectorAngleDeg: 0, sideOverride: 'right' },
      { enabled: false, amplitude: 0.4, width: 1.5, positionOffset: -3.5, polarity: 1, vectorAngleDeg: 0, sideOverride: 'left' }
    ]
  });
  const gardnerState = createSolitonSolverState(rightGardnerConfig);
  assert.ok(gardnerState.telemetry.minAmplitude < -0.5, 'expected rarefactive depression soliton');
  for (let step = 0; step < 20; step += 1) {
    stepSolitonSolver(gardnerState, rightGardnerConfig, 1 / 60);
  }
  assert.ok(Number.isFinite(gardnerState.telemetry.peakAmplitude));

  const sineGordonConfig = normalizeSolitonConfig({
    ...DEFAULT_SOLITON_CONFIG,
    enabled: true,
    equation: 'sine-gordon',
    emissionSide: 'both',
    solitonCount: 2
  });
  const sgState = createSolitonSolverState(sineGordonConfig);
  for (let step = 0; step < 20; step += 1) {
    stepSolitonSolver(sgState, sineGordonConfig, 1 / 60);
  }
  assert.ok(Number.isFinite(sgState.telemetry.peakAmplitude) && sgState.telemetry.peakAmplitude > 0.1);
});

test('2D CFD cross-section solver advances velocity and pressure fields with bounded divergence', () => {
  const cfdConfig = normalizeSolitonConfig({
    ...DEFAULT_SOLITON_CONFIG,
    enabled: true,
    equation: 'cfd-2d',
    fluidId: 'water',
    emissionSide: 'both'
  });
  const state = createSolitonSolverState(cfdConfig);
  for (let step = 0; step < 15; step += 1) {
    stepSolitonSolver(state, cfdConfig, 1 / 60);
  }
  triggerSolitonLauncherImpulse(state, cfdConfig, 'both');
  stepSolitonSolver(state, cfdConfig, 1 / 60);

  assert.ok(Number.isFinite(state.telemetry.cfdMaxDivergence));
  assert.ok(state.telemetry.cfdMaxDivergence < 5, `expected bounded CFD divergence, got ${state.telemetry.cfdMaxDivergence}`);
  assert.ok(state.actuatorPulseTimerLeft > 0 && state.actuatorPulseTimerRight > 0);
});

test('floor bathymetry shoaling and tubular wave curl tool compute reef depth, breaker index, and barrel lip offsets', () => {
  assert.equal(SOLITON_BATHYMETRY_OPTIONS.length, 5);
  const flatBathy = evaluateBathymetryAt(1.0, 0, { poolDepthM: 2.0, bathymetryProfile: 'flat', bathymetryRelief: 0.6 });
  const reefBathy = evaluateBathymetryAt(1.0, 0, { poolDepthM: 2.0, bathymetryProfile: 'surf-reef', bathymetryRelief: 0.6, bathymetryCenterX: 1.0 });
  assert.equal(flatBathy.elevationM, 0);
  assert.equal(flatBathy.localDepthM, 2.0);
  assert.ok(reefBathy.elevationM > 0.5, 'expected submerged surfing reef to elevate seabed');
  assert.ok(reefBathy.localDepthM < flatBathy.localDepthM, 'expected reef to reduce local water depth');

  const tubularConfig = normalizeSolitonConfig({
    ...DEFAULT_SOLITON_CONFIG,
    enabled: true,
    domain: 'wave-pool',
    equation: 'boussinesq',
    bathymetryProfile: 'surf-reef',
    bathymetryRelief: 0.62,
    bathymetryCenterX: 1.0,
    tubularBreakerEnabled: true,
    tubularCurlStrength: 1.0,
    showStillWaterDepth: true,
    showFloorBathymetry: true,
    solitonCount: 1,
    solitons: [
      { enabled: true, amplitude: 0.9, width: 1.2, positionOffset: 0.8, polarity: 1, vectorAngleDeg: 0, sideOverride: 'left' },
      { enabled: false, amplitude: 0.4, width: 1.5, positionOffset: 3.5, polarity: 1, vectorAngleDeg: 0, sideOverride: 'right' }
    ]
  });
  const state = createSolitonSolverState(tubularConfig);
  stepSolitonSolver(state, tubularConfig, 1 / 60);
  const crest = evaluateTubularCrestAt(state, tubularConfig, 0.8, 0, 0.8);
  assert.ok(crest.plungeIntensity > 0.2, `expected active plunging intensity over surfing reef, got ${crest.plungeIntensity}`);
  assert.ok(Math.abs(crest.curlOffsetX) > 0.01, 'expected horizontal lip curl projection');
  assert.equal(state.telemetry.breakerRegime, 'Plunging / Tubular barrel');
  assert.ok(state.telemetry.minLocalDepthM < state.telemetry.poolDepthM);
});

test('remaining bathymetry profiles and both launcher sides produce bounded physical state', () => {
  for (const bathymetryProfile of ['double-sandbar', 'canyon-focus']) {
    const nearshore = evaluateBathymetryAt(3, 0, {
      poolDepthM: 4,
      bathymetryProfile,
      bathymetryRelief: 0.6,
      bathymetryCenterX: 0
    });
    assert.ok(nearshore.elevationM >= 0 && nearshore.localDepthM > 0);
    assert.ok(nearshore.depthRatio >= 0.22 && nearshore.depthRatio <= 1);
  }
  assert.equal(getSolitonEquationDetails('unknown').id, SOLITON_EQUATION_DETAILS.boussinesq.id);

  const leftConfig = normalizeSolitonConfig({
    ...DEFAULT_SOLITON_CONFIG,
    enabled: true,
    emissionSide: 'left',
    solitonCount: 1,
    equation: 'vector-coupled'
  });
  const leftState = createSolitonSolverState(leftConfig);
  leftState.oamField = null;
  triggerSolitonLauncherImpulse(leftState, leftConfig);
  assert.equal(leftState.actuatorPulseTimerLeft, 0.65);
  assert.equal(leftState.actuatorPulseTimerRight, 0);
  assert.equal(leftState.oamField.length, leftState.size);

  const bothConfig = normalizeSolitonConfig({
    ...DEFAULT_SOLITON_CONFIG,
    enabled: true,
    emissionSide: 'both',
    solitonCount: 2,
    equation: 'oam-vortex',
    fluidId: 'water-hdl-ldl'
  });
  const bothState = createSolitonSolverState(bothConfig);
  triggerSolitonLauncherImpulse(bothState, bothConfig);
  assert.equal(bothState.actuatorPulseTimerLeft, 0.65);
  assert.equal(bothState.actuatorPulseTimerRight, 0.65);
  assert.ok(bothState.ldlFraction.some((fraction) => fraction !== bothConfig.hdlLdlFraction));
});

test('OAM vortex soliton mode evolves helical topological charges, doughnut ring radius, and azimuthal petal count', () => {
  const coreSample = evaluateOamSolitonTransverseProfile(0, 0, 2, 2.2, 0);
  const peakRadius = 2.2 * Math.sqrt(2 / 2);
  const peakSample = evaluateOamSolitonTransverseProfile(peakRadius, Math.PI / 4, 2, 2.2, 0);
  assert.equal(coreSample.radialEnvelope, 0);
  assert.ok(Math.abs(peakSample.radialEnvelope - 1) < 1e-12);
  assert.ok(Math.abs(peakSample.peakRadius - 2.2) < 1e-12);

  const oamConfig = normalizeSolitonConfig({
    ...DEFAULT_SOLITON_CONFIG,
    enabled: true,
    domain: 'wave-pool',
    equation: 'oam-vortex',
    emissionSide: 'both',
    solitonCount: 2,
    oamWaist: 2.2,
    oamHelicalTwist: 1.15,
    solitons: [
      { enabled: true, amplitude: 0.78, width: 1.35, positionOffset: -4.2, polarity: 1, vectorAngleDeg: 22, oamCharge: 2, sideOverride: 'left' },
      { enabled: true, amplitude: 0.56, width: 1.55, positionOffset: 4.2, polarity: 1, vectorAngleDeg: 68, oamCharge: -1, sideOverride: 'right' }
    ]
  });
  const state = createSolitonSolverState(oamConfig);
  assert.equal(state.telemetry.netOamCharge, 1);
  assert.equal(state.telemetry.oamPetalCount, 3);
  assert.ok(Math.abs(state.telemetry.oamVortexRadiusU - 2.2) < 1e-9);

  for (let step = 0; step < 20; step += 1) {
    stepSolitonSolver(state, oamConfig, 1 / 60);
  }
  const offAxisSample = sampleSolitonFieldAt(state, oamConfig, -2.5, 2.2);
  assert.ok(offAxisSample.oamRingEnvelope > 0.5);
  assert.ok(Number.isFinite(offAxisSample.oamPhase));
});

test('field sampling defaults absent OAM and depth arrays and uses configured charge for a quiet vector field', () => {
  const config = normalizeSolitonConfig({
    ...DEFAULT_SOLITON_CONFIG,
    enabled: true,
    equation: 'vector-coupled',
    solitonCount: 1,
    solitons: [
      { ...DEFAULT_SOLITON_CONFIG.solitons[0], enabled: false, oamCharge: -2 },
      { ...DEFAULT_SOLITON_CONFIG.solitons[1], enabled: false }
    ]
  });
  const state = createSolitonSolverState(config);
  state.oamField = null;
  state.depthRatio = null;

  const sample = sampleSolitonFieldAt(state, config, 0, 1.2);
  assert.equal(sample.depthRatio, 1);
  assert.equal(sample.localOamCharge, -2);
  assert.equal(sample.height, 0);
  assert.equal(sample.vectorAngle, 0);
  assert.ok(Number.isFinite(sample.oamPhase));
});

test('soliton helper fallbacks cover zero-charge vortices, unknown profiles, and unmagnetized plasma', () => {
  const zeroCharge = evaluateOamSolitonTransverseProfile(0.5, 1, 0, Number.NaN, 0);
  assert.equal(zeroCharge.oamCharge, 0);
  assert.equal(zeroCharge.peakRadius, 0);
  assert.equal(zeroCharge.azimuthalCurrent, 0);
  assert.ok(zeroCharge.radialEnvelope > 0);
  assert.equal(evaluateOamSolitonTransverseProfile(0, 0, 2).radialEnvelope, 0);

  assert.equal(getBathymetryProfileDetails('unknown').value, SOLITON_BATHYMETRY_OPTIONS[0].value);
  assert.equal(getWaterHdlLdlPathwayDetails('unknown').value, WATER_HDL_LDL_PATHWAY_OPTIONS[0].value);

  const unmagnetized = deriveSolitonPhysicsParameters({
    domain: 'plasma-wave',
    magneticFieldT: 0
  });
  assert.equal(unmagnetized.alfvenSpeedMS, 0);
  assert.equal(unmagnetized.ionSoundGyroradiusM, 0);
});

test('solver restores derived scratch arrays when resuming an incomplete state', () => {
  const config = normalizeSolitonConfig({ equation: 'kdv', bathymetryProfile: 'linear-shoal' });
  const state = createSolitonSolverState(config);
  state.depthRatio = null;
  state.oamField = null;
  state._scratch = null;
  stepSolitonSolver(state, config, Number.NaN);
  assert.equal(state.depthRatio.length, state.size);
  assert.equal(state.oamField.length, state.size);
  assert.equal(state._scratch.nextU1.length, state.size);
  assert.ok(Number.isFinite(state.telemetry.peakAmplitude));
});

test('researched validation check figures pass across Russell/KdV, Su-Mirie, Keulegan, Washimi-Taniuti, Green/McCowan, HDL+LDL, Chorin/Manakov, and OAM vortex benchmarks', () => {
  assert.equal(SOLITON_VALIDATION_CHECK_FIGURES.length, 9);
  const report = evaluateSolitonCheckFigures(DEFAULT_SOLITON_CONFIG);
  assert.equal(report.totalCount, 9);
  assert.equal(report.passedCount, 9);
  assert.equal(report.allPassed, true);
  report.results.forEach((result) => {
    assert.equal(result.passed, true, `check figure ${result.id} failed: model=${result.modelValue}, ref=${result.referenceValue}, err=${result.error}, tol=${result.tolerance}`);
    assert.ok(result.citation.length > 10, `expected citation for ${result.id}`);
    assert.ok(result.liveNote.length > 5, `expected liveNote for ${result.id}`);
  });
});

test('check figure notes use live telemetry and default missing breaker and OAM values', () => {
  const liveTelemetry = {
    machOrFroudeNumber: 1.75,
    effectiveViscosity: 0.125,
    viscousEnergyLossFraction: 0.2,
    breakerRegime: 'test regime',
    cfdGridLabel: '12x8',
    cfdMaxDivergence: 0.375
  };
  const report = evaluateSolitonCheckFigures(DEFAULT_SOLITON_CONFIG, { telemetry: liveTelemetry });
  const notesById = Object.fromEntries(report.results.map(({ id, liveNote }) => [id, liveNote]));

  assert.match(notesById['russell-kdv-celerity'], /Fr = 1\.75$/);
  assert.match(notesById['keulegan-kdv-burgers-viscosity'], /ν_eff = 0\.0120, loss = 20\.0%$/);
  assert.match(notesById['greens-law-mccowan-iribarren-surf'], /Active γ = 0\.00, ξ0 = 0\.00 \(test regime\)$/);
  assert.match(notesById['chorin-cfd-projection-manakov-vector'], /Active 2D CFD \(12x8\) max \|∇·u\| = 0\.375$/);
  assert.match(notesById['laguerre-gauss-oam-vortex-soliton'], /Active OAM ℓ_net = 0, r_peak = 0\.00 u/);
});

test('standard telemetry diagnostics: all default wave-pool models stay bounded, finite, and energy non-increasing', () => {
  const equations = ['kdv', 'boussinesq', 'vector-coupled', 'oam-vortex', 'gardner-mkdv', 'sine-gordon', 'cfd-2d', 'signals-bbm-boussinesq'];
  for (const equation of equations) {
    const diag = evaluateSolitonTelemetryDiagnostics(
      { ...DEFAULT_SOLITON_CONFIG, enabled: true, domain: 'wave-pool', equation },
      { frames: 300, clampCeiling: 2.48, energyDriftTol: 1e-3 }
    );
    assert.equal(diag.allFinite, true, `${equation}: non-finite field/telemetry`);
    assert.equal(diag.boundedPeak, true, `${equation}: peak hit clamp (${diag.maxPeak})`);
    assert.equal(diag.energyNonIncreasing, true, `${equation}: spurious energy gain maxRet=${diag.maxEnergyRetention}`);
    assert.equal(diag.reflectiveWallZeroFlux, true, `${equation}: non-zero reflective wall velocity`);
    assert.equal(diag.passed, true, `${equation}: telemetry diagnostic failed`);
  }
});

test('standard telemetry diagnostics: inviscid Hamiltonian BBM-Boussinesq conserves mass and energy across periodic & reflective walls', () => {
  const periodic = evaluateSolitonTelemetryDiagnostics(
    { ...DEFAULT_SOLITON_CONFIG, enabled: true, domain: 'wave-pool', equation: 'boussinesq', viscosityScale: 0, boundaryCondition: 'periodic' },
    { frames: 600, clampCeiling: 2.48, energyDriftTol: 1e-5, massDriftTol: 1e-10 }
  );
  assert.equal(periodic.passed, true, `periodic inviscid failed: ${JSON.stringify(periodic)}`);
  assert.ok(periodic.maxRelMassDrift < 1e-12, `periodic mass drift ${periodic.maxRelMassDrift}`);
  assert.ok(periodic.maxRelEnergyDrift < 1e-9, `periodic energy drift ${periodic.maxRelEnergyDrift}`);

  const reflective = evaluateSolitonTelemetryDiagnostics(
    { ...DEFAULT_SOLITON_CONFIG, enabled: true, domain: 'wave-pool', equation: 'boussinesq', viscosityScale: 0, boundaryCondition: 'reflective' },
    { frames: 600, clampCeiling: 2.48, energyDriftTol: 1e-4, massDriftTol: 1e-3 }
  );
  assert.equal(reflective.passed, true, `reflective inviscid failed: ${JSON.stringify(reflective)}`);
  assert.equal(reflective.reflectiveWallZeroFlux, true);
  assert.ok(reflective.maxRelEnergyDrift < 1e-5, `reflective energy drift ${reflective.maxRelEnergyDrift}`);

  // Driven/analytical Signals soliton models: finite, bounded, zero-flux wall parity
  for (const eq of ['signals-lhat-spiking-lif', 'signals-semi-dirac-tautochrone']) {
    const diag = evaluateSolitonTelemetryDiagnostics(
      { ...DEFAULT_SOLITON_CONFIG, enabled: true, domain: 'wave-pool', equation: eq },
      { frames: 180, clampCeiling: 2.48, energyDriftTol: 10 }
    );
    assert.equal(diag.allFinite, true, `${eq}: non-finite`);
    assert.equal(diag.boundedPeak, true, `${eq}: peak ${diag.maxPeak}`);
    assert.equal(diag.reflectiveWallZeroFlux, true, `${eq}: wall flux`);
  }
});

test('telemetry diagnostics report failed peak and energy limits without stepping', () => {
  const config = {
    ...DEFAULT_SOLITON_CONFIG,
    enabled: true,
    domain: 'wave-pool',
    equation: 'boussinesq'
  };
  const unbounded = evaluateSolitonTelemetryDiagnostics(config, {
    frames: 0,
    clampCeiling: 0
  });
  assert.equal(unbounded.boundedPeak, false);
  assert.equal(unbounded.passed, false);

  const energyLimit = evaluateSolitonTelemetryDiagnostics(config, {
    frames: 0,
    clampCeiling: Number.POSITIVE_INFINITY,
    energyDriftTol: -1,
    massDriftTol: -1
  });
  assert.equal(energyLimit.energyNonIncreasing, false);
  assert.equal(energyLimit.massConserved, false);
  assert.equal(energyLimit.passed, false);
});

test('automatic pulse launch sides follow left, right, and bidirectional emission settings', () => {
  for (const [emissionSide, expectedDirections] of [
    ['left', [1, 1]],
    ['right', [-1, -1]],
    ['both', [1, -1]]
  ]) {
    const config = normalizeSolitonConfig({
      ...DEFAULT_SOLITON_CONFIG,
      enabled: true,
      domain: 'wave-pool',
      equation: 'boussinesq',
      emissionSide,
      solitonCount: 2,
      solitons: [
        { ...DEFAULT_SOLITON_CONFIG.solitons[0], sideOverride: 'auto', positionOffset: -4.2 },
        { ...DEFAULT_SOLITON_CONFIG.solitons[1], sideOverride: 'auto', positionOffset: 4.2 }
      ]
    });
    const state = createSolitonSolverState(config);

    for (let i = 0; i < expectedDirections.length; i += 1) {
      const sample = sampleSolitonFieldAt(state, config, i === 0 ? -4.2 : 4.2, 0);
      assert.equal(Math.sign(sample.velocityX), expectedDirections[i], `${emissionSide} pulse ${i + 1}`);
    }
  }
});

test('right launcher repairs a stale OAM array and telemetry tolerates absent bathymetry arrays', () => {
  const config = normalizeSolitonConfig({
    ...DEFAULT_SOLITON_CONFIG,
    enabled: true,
    equation: 'vector-coupled',
    emissionSide: 'left',
    solitonCount: 1
  });
  const state = createSolitonSolverState(config);
  state.oamField = new Float64Array(1);

  triggerSolitonLauncherImpulse(state, config, 'right');
  assert.equal(state.actuatorPulseTimerLeft, 0);
  assert.equal(state.actuatorPulseTimerRight, 0.65);
  assert.equal(state.oamField.length, state.size);

  state.localDepthM = null;
  state.bathymetryM = null;
  state.depthRatio = null;
  const telemetry = computeSolitonTelemetry(state, config);
  assert.equal(telemetry.minLocalDepthM, config.poolDepthM);
  assert.equal(telemetry.maxBathymetryElevationM, 0);
});

test('absorbing Boussinesq walls retain finite fields through an absorbing-boundary step', () => {
  const config = normalizeSolitonConfig({
    ...DEFAULT_SOLITON_CONFIG,
    enabled: true,
    domain: 'wave-pool',
    equation: 'boussinesq',
    boundaryCondition: 'absorbing'
  });
  const state = createSolitonSolverState(config);

  stepSolitonSolver(state, config, 1 / 60);

  assert.ok(state.u1.every(Number.isFinite));
  assert.ok(state.u2.every(Number.isFinite));
  assert.ok(state.v1.every(Number.isFinite));
});

test('plasma-domain Boussinesq steps report plasma telemetry and tolerate missing depth ratios', () => {
  const plasmaConfig = normalizeSolitonConfig({
    ...DEFAULT_SOLITON_CONFIG,
    enabled: true,
    domain: 'plasma-wave',
    equation: 'boussinesq',
    fluidId: 'helium-3'
  });
  const plasmaState = createSolitonSolverState(plasmaConfig);
  stepSolitonSolver(plasmaState, plasmaConfig, 1 / 60);
  const plasmaPhysics = deriveSolitonPhysicsParameters(plasmaConfig);
  assert.equal(plasmaState.telemetry.stateSummary, plasmaPhysics.fluid.plasmaSummary);
  assert.equal(plasmaState.telemetry.characteristicWaveSpeedMS, plasmaPhysics.ionSoundSpeedMS);
  assert.ok(plasmaState.u1.every(Number.isFinite));

  for (const equation of ['boussinesq', 'sine-gordon']) {
    const config = normalizeSolitonConfig({
      ...DEFAULT_SOLITON_CONFIG,
      enabled: true,
      domain: 'wave-pool',
      equation
    });
    const state = createSolitonSolverState(config);
    state.depthRatio = null;
    state.initialHamiltonianEnergy = null;

    const telemetry = computeSolitonTelemetry(state, config);
    assert.ok(Number.isFinite(telemetry.hamiltonianEnergy), `${equation} fallback energy`);
    assert.equal(telemetry.energyRetention, 1);
  }
});

test('right-emitted KdV and a single Signals metaplectic pulse keep their intended direction and count', () => {
  const rightKdV = normalizeSolitonConfig({
    ...DEFAULT_SOLITON_CONFIG,
    enabled: true,
    domain: 'wave-pool',
    equation: 'kdv',
    emissionSide: 'right',
    solitonCount: 1,
    solitons: [
      { ...DEFAULT_SOLITON_CONFIG.solitons[0], sideOverride: 'auto', positionOffset: 3.5 },
      DEFAULT_SOLITON_CONFIG.solitons[1]
    ]
  });
  const kdvState = createSolitonSolverState(rightKdV);
  assert.ok(sampleSolitonFieldAt(kdvState, rightKdV, 3.5, 0).velocityX < 0);
  stepSolitonSolver(kdvState, rightKdV, 1 / 60);
  assert.ok(Number.isFinite(kdvState.telemetry.peakAmplitude));

  const singlePulse = normalizeSolitonConfig({
    ...DEFAULT_SOLITON_CONFIG,
    enabled: true,
    equation: 'signals-semi-dirac-tautochrone',
    solitonCount: 1,
    solitons: [
      { ...DEFAULT_SOLITON_CONFIG.solitons[0], enabled: true },
      { ...DEFAULT_SOLITON_CONFIG.solitons[1], enabled: false }
    ]
  });
  const metaplecticState = createSolitonSolverState(singlePulse);
  stepSolitonSolver(metaplecticState, singlePulse, 1 / 60);
  assert.ok(metaplecticState.u1.every(Number.isFinite));
  assert.ok(metaplecticState.u2.every(Number.isFinite));
});

test('rarefactive Hamiltonian waves stay finite when local depth is clamped', () => {
  const config = normalizeSolitonConfig({
    ...DEFAULT_SOLITON_CONFIG,
    enabled: true,
    domain: 'wave-pool',
    equation: 'boussinesq',
    nonlinearScale: 3,
    solitonCount: 1,
    solitons: [
      { ...DEFAULT_SOLITON_CONFIG.solitons[0], amplitude: 1.5, polarity: -1, positionOffset: 0 },
      DEFAULT_SOLITON_CONFIG.solitons[1]
    ]
  });
  const state = createSolitonSolverState(config);

  stepSolitonSolver(state, config, 1 / 60);

  assert.ok(state.telemetry.peakAmplitude > 0);
  assert.ok(state.u1.every(Number.isFinite));
  assert.ok(state.v1.every(Number.isFinite));
});

test('Sine-Gordon HDL plasma mode steps with plasma depth and viscosity terms', () => {
  const config = normalizeSolitonConfig({
    ...DEFAULT_SOLITON_CONFIG,
    enabled: true,
    domain: 'plasma-wave',
    equation: 'sine-gordon',
    fluidId: 'water-hdl-ldl'
  });
  const state = createSolitonSolverState(config);

  stepSolitonSolver(state, config, 1 / 60);

  assert.ok(state.u1.every(Number.isFinite));
  assert.ok(state.v1.every(Number.isFinite));
  assert.ok(Number.isFinite(state.telemetry.characteristicWaveSpeedMS));
});

test('analytic OAM profiles retain defaults when optional waist and twist are absent', () => {
  const physics = deriveSolitonPhysicsParameters({
    ...DEFAULT_SOLITON_CONFIG,
    equation: 'oam-vortex'
  });
  physics.config.oamHelicalTwist = null;
  physics.config.oamWaist = null;

  const profile = evaluateAnalyticSolitonProfile(
    0.5,
    { amplitude: 0.8, width: 1.2, positionOffset: 0, polarity: 1, oamCharge: 2, vectorAngleDeg: 0 },
    1,
    physics
  );

  assert.ok(Number.isFinite(profile.u1));
  assert.ok(Number.isFinite(profile.u2));
  assert.ok(Number.isFinite(profile.velocity));
  assert.ok(profile.u1 > 0);
});

test('tubular crest evaluation handles reverse travel and disabled breaker mode', () => {
  const config = normalizeSolitonConfig({
    ...DEFAULT_SOLITON_CONFIG,
    enabled: true,
    domain: 'wave-pool',
    equation: 'boussinesq',
    emissionSide: 'right',
    bathymetryProfile: 'surf-reef',
    bathymetryRelief: 0.62,
    tubularBreakerEnabled: true,
    tubularCurlStrength: 1,
    solitonCount: 1,
    solitons: [
      { ...DEFAULT_SOLITON_CONFIG.solitons[0], sideOverride: 'right', positionOffset: 0, amplitude: 0.9 },
      DEFAULT_SOLITON_CONFIG.solitons[1]
    ]
  });
  const state = createSolitonSolverState(config);
  const reverseCrest = evaluateTubularCrestAt(state, config, 0, 0, 0.35);

  assert.equal(reverseCrest.travelDir, -1);
  assert.ok(reverseCrest.plungeIntensity > 0);
  assert.ok(reverseCrest.curlOffsetX < 0);

  const disabled = evaluateTubularCrestAt(state, { ...config, tubularBreakerEnabled: false }, 0, 0, 0.35);
  assert.equal(disabled.plungeIntensity, 0);
  assert.ok(Math.abs(disabled.curlOffsetX) < 1e-12);
});

test('field sampling derives active OAM charge from a non-quiet public state', () => {
  const config = normalizeSolitonConfig({
    ...DEFAULT_SOLITON_CONFIG,
    enabled: true,
    equation: 'oam-vortex',
    solitonCount: 1
  });
  const state = createSolitonSolverState(config);
  state.u1.fill(0.5);
  state.u2.fill(0);
  state.oamField.fill(1);

  const sample = sampleSolitonFieldAt(state, config, 0, 0.5);
  assert.equal(sample.localOamCharge, 2);
});
