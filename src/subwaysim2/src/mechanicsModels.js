import { calculateDdfMobility, calculateTensorGaussianWeight, evaluateMechanicsResponse, evaluateGpeResponse, evaluateRadialGeneralRelativity, evaluateSpinPhaseResponse, evaluateSqgGpeResponse, GRAVITY_MODEL_LIBRARY } from './lib/simulationMechanics.js';
import { evaluateTurnerGravityFactor, TURNER_GRAVITY_MODEL_IDS, TURNER_GRAVITY_MODEL_OPTIONS } from './lib/signalsSimultrWasmAdapter.js';

export { evaluateGpeResponse } from './lib/simulationMechanics.js';

export const FIELD_MODEL_OPTIONS = [
  { value: 'default', label: 'Default particle mechanics' },
  { value: 'newtonian', label: 'Newtonian response' },
  { value: 'ns-compressible', label: 'NS compressible fluid' },
  { value: 'ns-incompressible', label: 'NS incompressible fluid' },
  { value: 'sqg', label: GRAVITY_MODEL_LIBRARY.sqg.label },
  { value: 'sqg-tensor-gaussian', label: GRAVITY_MODEL_LIBRARY['sqg-tensor-gaussian'].label },
  { value: 'ddf', label: 'DDF hypothesis' },
  { value: 'ddf-tensor-gaussian', label: 'DDF + normed tensor-Gaussian' },
  { value: 'grassmannian-amplituhedron', label: GRAVITY_MODEL_LIBRARY['grassmannian-amplituhedron'].label },
  { value: 'signals-ddf', label: 'Signals.DDF (MovingSheath + RiverExterior)' },
  ...TURNER_GRAVITY_MODEL_OPTIONS.map(({ value, label }) => ({ value, label }))
];

const SHARED_FIELD_SOLVER_DESCRIPTION = 'All choices use the same per-particle GPU compute passes: explicit Euler position and velocity updates, a speed cap, and configured damping. Particles do not exchange pressure or density with neighbors, so these are response-field experiments, not full fluid solvers.';

export const FIELD_MODEL_DETAILS = Object.freeze({
  default: {
    status: 'Legacy visual model · Default particle mechanics',
    description: 'Legacy inverse-square attraction with synthetic tangential swirl force (tangentialSwirlEnabled / spinningStrength) and per-particle mass weighting.',
    equation: 'inverse-square attraction + synthetic tangential swirl',
    solver: SHARED_FIELD_SOLVER_DESCRIPTION
  },
  newtonian: {
    status: 'Newtonian response reference',
    description: 'A central inverse-square response without fluid pressure, compressibility, viscosity, or synthetic tangential swirl.',
    equation: 'a = -GM r / |r|^3',
    solver: SHARED_FIELD_SOLVER_DESCRIPTION
  },
  'ns-compressible': {
    status: 'Legacy visual model · Reduced Navier-Stokes experiment',
    description: 'Adds a compressible radial sink, synthetic tangential swirl, and a nonzero divergence/volume-change diagnostic; it does not evolve a density field or capture shocks.',
    equation: 'd rho/dt + div(rho u) = 0',
    solver: SHARED_FIELD_SOLVER_DESCRIPTION
  },
  'ns-incompressible': {
    status: 'Legacy visual model · Reduced Navier-Stokes experiment',
    description: 'Uses a zero-divergence response field with synthetic tangential swirl. It does not perform a global pressure projection to enforce incompressibility.',
    equation: 'div(u) = 0',
    solver: SHARED_FIELD_SOLVER_DESCRIPTION
  },
  sqg: {
    status: 'Legacy visual model · Speculative SQG / GR + GPE hypothesis (Signals.DDF Madelung-Bohm aligned)',
    description: 'Combines 1PN GR response, GPE term, synthetic tangential swirl, and exact Signals.DDF radial Madelung-Bohm potential Q(r) = (3 - (r/r_c)²) / r_c² (core repulsion Q(0) = 3/r_c²) plus bounded spin-axis phase/vorticity projection.',
    equation: '1PN GR + GPE + Q_Bohm(r) + k_phi [s·g/(1+|g|) + s·w/(1+|w|)]',
    solver: SHARED_FIELD_SOLVER_DESCRIPTION
  },
  'sqg-tensor-gaussian': {
    status: 'Legacy visual model · Speculative SQG / normed tensor-Gaussian hypothesis (Signals.DDF aligned)',
    description: 'Applies a normalized tensor-Gaussian window to the GPE, radial Madelung-Bohm potential Q(r) = (3 - (r/r_c)²)/r_c², and bounded phase/vorticity spin response while retaining the GR baseline and optional synthetic tangential swirl.',
    equation: '1PN GR + normed Gaussian × (GPE + Q_Bohm + spin-phase term)',
    solver: SHARED_FIELD_SOLVER_DESCRIPTION
  },
  ddf: {
    status: 'Legacy visual model · Speculative DDF hypothesis (Signals.DDF MovingSheath + RiverExterior telemetry)',
    description: 'Applies speed-dependent dilatant mobility to the entire SQG response (with optional synthetic tangential swirl) and reports exact Signals.DDF MovingSheath and RiverExterior diagnostics.',
    equation: 'DDF mobility × (GR + GPE + spin-phase), r_H = 2GM/c², η_act^γ = 0',
    solver: SHARED_FIELD_SOLVER_DESCRIPTION
  },
  'ddf-tensor-gaussian': {
    status: 'Legacy visual model · Speculative DDF / normed tensor-Gaussian hypothesis (Signals.DDF aligned)',
    description: 'Localizes the DDF mobility modulation of the full SQG response with a normalized tensor-Gaussian window (with optional synthetic tangential swirl) while reporting exact Signals.DDF diagnostics.',
    equation: '(GR + GPE + spin-phase) × localized DDF mobility, η_act^γ = 0',
    solver: SHARED_FIELD_SOLVER_DESCRIPTION
  },
  'grassmannian-amplituhedron': {
    status: 'Legacy visual model · Exploratory geometric hypothesis',
    description: 'Legacy visual model adding the bounded quadrupole (3(s·rhat)^2 - 1)/2 and optional synthetic tangential swirl near a tensor-Gaussian splat; not derived from amplituhedron theory.',
    equation: 'Newtonian × [1 + Gaussian × (Gr(2,4) weight + k_s(3(s·rhat)^2 - 1)/2)]',
    solver: SHARED_FIELD_SOLVER_DESCRIPTION
  },
  'signals-ddf': {
    status: 'Lean-verified Signals.DDF constitutive model',
    description: 'Implements Signals.DDF MovingSheath Lorentz jamming γ_φ(v) = (1 - v²/c²)^(-1/2), RiverExterior Painlevé-Gullstrand inflow v_φ = -√(2GM/r), acoustic horizon r_H = 2GM/c², and ActiveRadiationSourcing discriminator η_act^γ = 0. In N-body AmplitudeGravitySim it uses full 3D harmonic-coordinate 1PN (+4(r·v)v) to avoid double-counting -v²/c²; in SimpleAttractorSim it applies speedLimit as the fluid acoustic speed c. Simulator limitation (not a DDF limitation): in finite-aperture double-slit detector rankings, small non-zero Win Δ% values (e.g. +0.1% at half-span H=12, +1.9% at H=3) arise strictly from truncating the outer fringes on a finite sensor window while Env Δ% = 0.0% confirms DDF conserves integrated intensity (visibility V = √(1 - |β|²) damps only fringe contrast).',
    equation: 'N-body: a_GR,1PN (+4(r·v)v); fluid: a_r = a_GR,1PN · √(1 - v²/c²), η_act^γ = 0',
    solver: SHARED_FIELD_SOLVER_DESCRIPTION
  },
  ...Object.fromEntries(
    TURNER_GRAVITY_MODEL_OPTIONS.map((m) => [
      m.value,
      {
        status: `Signals.QuantumGravitySufficiency (score ${m.score}/10)`,
        description: `${m.desc} Uses full 3D harmonic-coordinate 1PN (+4(r·v)v) in N-body AmplitudeGravitySim scaled by F_Turner(α_QG, κ_IR); at planetary scale (turnerAlphaQg = 0, turnerKappaIr = 0) it matches GR 1PN identically (+42.987″/cy Mercury perihelion, E_rel = 0).${m.hasDdf ? ' DDF branch (η_act^γ = 0; SimpleAttractorSim shader applies relativistic jamming via grSpeedOfLight).' : ' Active-radiation branch (η_act^γ = 1).'}`,
        equation: m.value.startsWith('turner-17') || m.value.startsWith('turner-18')
          ? 'a = a_GR,1PN · [(1 + (41/(10π))α_QG)/(1 + α_QG²)] · e^(-κ_IR)'
          : 'a = a_GR,1PN · F_Turner(α_QG, κ_IR)',
        solver: SHARED_FIELD_SOLVER_DESCRIPTION
      }
    ])
  )
});

export const FIELD_MECHANICS_PARAMETER_FIELDS = Object.freeze({
  coreRadius: { label: 'Core radius', min: 0.05, max: 5, step: 0.05, description: 'Characteristic inner length scale; it regularizes radial response and sets how quickly the SQG GPE correction decays away from the core.' },
  quantumPressure: { label: 'Quantum pressure', min: 0, max: 5, step: 0.01, description: 'Coefficient of the Laplacian/dispersion term in the reduced GPE response; this is not a pressure-Poisson solve.' },
  compressibility: { label: 'Compressibility', min: 0, max: 4, step: 0.01, description: 'Nonlinear GPE coupling in SQG and radial sink/divergence strength in the reduced compressible response.' },
  baseViscosity: { label: 'Base viscosity', min: 0, max: 0.5, step: 0.005, description: 'Baseline viscosity used by reduced NS responses and DDF mobility; higher values lower DDF mobility.' },
  dilatancy: { label: 'Dilatancy', min: 0, max: 10, step: 0.05, description: 'Coefficient of the speed- and strain-dependent viscosity increase in the DDF mobility model.' },
  speedLimit: { label: 'Speed limit', min: 0.1, max: 10, step: 0.1, description: 'Reference speed for DDF mobility; as particle speed approaches this value, the dilatant penalty rises sharply.' },
  grSpeedOfLight: { label: 'Normalized speed of light', min: 5, max: 1000, step: 1, description: 'Speed scale used in the 1PN-inspired radial correction; increasing it weakens that relativistic correction.' },
  tensorGaussianWaist: { label: 'Tensor-Gaussian waist', min: 0.1, max: 20, step: 0.1, description: 'Radial width of the Gaussian localization, exp(-r²/(2 waist²)), applied by tensor-Gaussian variants.' },
  grassmannianPoleWeight: { label: 'Positive-cell pole weight', min: 0, max: 1, step: 0.01 },
  geometryCoupling: { label: 'Amplituhedron acceleration coupling', min: 0, max: 0.25, step: 0.005 },
  spinPhaseCoupling: { label: 'SQG phase/vorticity spin coupling', min: 0, max: 1, step: 0.01, description: 'Strength of the bounded spin-axis projection of phase-gradient and vorticity alignment in the SQG response.' },
  geometrySpinCoupling: { label: 'Gr(2,4) spin-axis coupling', min: 0, max: 0.25, step: 0.005 },
  turnerAlphaQg: { label: 'Turner UV coupling α_QG', min: 0, max: 1, step: 0.001, description: 'Effective dimensionless quantum-gravity coupling (E/M_Pl)². Defaults to 0 so planetary orbits match GR 1PN identically; raise to explore UV transfer deviations.' },
  turnerKappaIr: { label: 'Turner IR screening κ_IR', min: 0, max: 1, step: 0.001, description: 'Dimensionless IR screening exponent r/L_IR for Turner 16a/16b/17a/17b. Defaults to 0 at planetary scale; raise to explore horizon-scale Yukawa screening.' },
  tangentialSwirlScale: { label: 'Synthetic tangential swirl scale', min: 0, max: 5, step: 0.05, description: 'Multiplier on the legacy non-physical tangential swirl term (rotation * M / r). Set to 0 or disable tangentialSwirlEnabled for physically grounded radial gravity.' },
  lenseThirringSpinParam: { label: 'Kerr spin a_* (1.5PN Lense-Thirring)', min: 0, max: 0.998, step: 0.005, description: 'Dimensionless Kerr spin parameter a_* = Jc/(GM²) for opt-in 1.5PN Lense-Thirring frame dragging (v·a_LT = 0, decays as r⁻³).' },
  geometricSwirlScale: { label: 'Geometric swirl strength', min: 0, max: 5, step: 0.05, description: 'Strength of the selected Gr(2,4)/QFIM/iGPE geometric swirl mode (berry-gyro, plucker-vortex, or dual-schubert-torque).' },
  pluckerVortexCoreRadius: { label: 'Lamb–Oseen core radius ξ', min: 0.05, max: 4, step: 0.05, description: 'Healing-length core radius ξ for the regularized plucker-vortex mode: (1 - exp(-r²/ξ²)).' }
});

export const FIELD_MODEL_PARAMETER_DEPENDENCIES = Object.freeze({
  default: [],
  newtonian: [],
  'ns-compressible': ['coreRadius', 'compressibility'],
  'ns-incompressible': [],
  sqg: ['coreRadius', 'compressibility', 'quantumPressure', 'grSpeedOfLight', 'spinPhaseCoupling'],
  'sqg-tensor-gaussian': ['coreRadius', 'compressibility', 'quantumPressure', 'grSpeedOfLight', 'tensorGaussianWaist', 'spinPhaseCoupling'],
  ddf: ['coreRadius', 'compressibility', 'quantumPressure', 'grSpeedOfLight', 'baseViscosity', 'dilatancy', 'speedLimit', 'spinPhaseCoupling'],
  'ddf-tensor-gaussian': ['coreRadius', 'compressibility', 'quantumPressure', 'grSpeedOfLight', 'baseViscosity', 'dilatancy', 'speedLimit', 'tensorGaussianWaist', 'spinPhaseCoupling'],
  'grassmannian-amplituhedron': ['tensorGaussianWaist', 'grassmannianPoleWeight', 'geometryCoupling', 'geometrySpinCoupling'],
  'signals-ddf': ['coreRadius', 'speedLimit', 'grSpeedOfLight'],
  ...Object.fromEntries(
    TURNER_GRAVITY_MODEL_OPTIONS.map((m) => [
      m.value,
      m.value === 'turner-18b'
        ? ['grSpeedOfLight', 'turnerAlphaQg', 'turnerKappaIr', 'geometricSwirlScale', 'pluckerVortexCoreRadius']
        : m.value === 'turner-18a'
          ? ['grSpeedOfLight', 'turnerAlphaQg', 'turnerKappaIr', 'geometricSwirlScale']
          : m.value.startsWith('turner-16') || m.value.startsWith('turner-17')
            ? ['grSpeedOfLight', 'turnerAlphaQg', 'turnerKappaIr']
            : ['grSpeedOfLight', 'turnerAlphaQg']
    ])
  )
});

export const FLUID_MODEL_OPTIONS = [
  { value: 'baseline', label: 'Baseline Newtonian' },
  { value: 'hbn-farnesane', label: 'h-BN farnesane hypothesis' },
  { value: 'ddf', label: 'DDF dilatant hypothesis' },
  { value: 'dual-schubert-ns', label: 'Signals: Dual-Schubert QFIM NS (navier_stokes.rs)' }
];

export const QUANTUM_TRANSPORT_OPTIONS = [
  { value: 'classical', label: 'Classical transport' },
  { value: 'gpe', label: 'GPE / Euler-Korteweg response' },
  { value: 'ddf', label: 'DDF dilatant response' },
  { value: 'plucker-3ch-qfim', label: 'Signals: 3-Ch Plücker-Madelung-QFIM (F = 4 g_FS)' },
  { value: 'rgo-polycbd-ptc', label: 'Signals: rGO-polyCBD PTC / RTG Floquet DTC' }
];

export const WAVE_EVOLUTION_OPTIONS = [
  { value: 'linear', label: 'Linear superposition' },
  { value: 'gpe', label: 'GPE response hypothesis' },
  { value: 'signals-ptc-floquet', label: 'Signals: PTC Floquet k-Gap (time_crystals.rs)' }
];

export const DEFAULT_FIELD_MECHANICS = Object.freeze({
  enabled: true,
  model: 'default',
  comparisonEnabled: false,
  comparisonModel: 'sqg',
  differenceScale: 1,
  coreRadius: 0.8,
  quantumPressure: 0.35,
  compressibility: 0.45,
  dilatancy: 1,
  speedLimit: 8,
  grSpeedOfLight: 20,
  baseViscosity: 0.02,
  tensorGaussianWaist: 2.5,
  grassmannianPoleWeight: 0.72,
  geometryCoupling: 0.15,
  spinPhaseCoupling: 0.15,
  geometrySpinCoupling: 0.1,
  turnerAlphaQg: 0,
  turnerKappaIr: 0,
  tangentialSwirlEnabled: true,
  tangentialSwirlScale: 1,
  lenseThirringEnabled: false,
  lenseThirringSpinParam: 0,
  geometricSwirlMode: 'off',
  geometricSwirlScale: 0,
  pluckerVortexCoreRadius: 0.4
});

const MODEL_IDS = new Set(FIELD_MODEL_OPTIONS.map(({ value }) => value));
const GEOMETRIC_SWIRL_MODES = new Set(['off', 'berry-gyro', 'plucker-vortex', 'dual-schubert-torque']);

function finiteOr(value, fallback) {
  return Number.isFinite(value) ? value : fallback;
}

function clamp(value, minimum, maximum) {
  return Math.min(maximum, Math.max(minimum, value));
}

export function sanitizeFieldMechanics(value = {}, defaults = DEFAULT_FIELD_MECHANICS) {
  return {
    enabled: Boolean(value.enabled ?? defaults.enabled),
    model: MODEL_IDS.has(value.model) ? value.model : defaults.model,
    comparisonEnabled: Boolean(value.comparisonEnabled ?? defaults.comparisonEnabled),
    comparisonModel: MODEL_IDS.has(value.comparisonModel) ? value.comparisonModel : defaults.comparisonModel,
    differenceScale: clamp(finiteOr(value.differenceScale, defaults.differenceScale), 0, 10),
    coreRadius: clamp(finiteOr(value.coreRadius, defaults.coreRadius), 0.05, 20),
    quantumPressure: clamp(finiteOr(value.quantumPressure, defaults.quantumPressure), 0, 20),
    compressibility: clamp(finiteOr(value.compressibility, defaults.compressibility), 0, 4),
    dilatancy: clamp(finiteOr(value.dilatancy, defaults.dilatancy), 0, 20),
    speedLimit: clamp(finiteOr(value.speedLimit, defaults.speedLimit), 0.1, 1e6),
    grSpeedOfLight: clamp(finiteOr(value.grSpeedOfLight, defaults.grSpeedOfLight), 5, 1e6),
    baseViscosity: clamp(finiteOr(value.baseViscosity, defaults.baseViscosity), 0, 1),
    tensorGaussianWaist: clamp(finiteOr(value.tensorGaussianWaist, defaults.tensorGaussianWaist), 0.1, 100),
    grassmannianPoleWeight: clamp(finiteOr(value.grassmannianPoleWeight, defaults.grassmannianPoleWeight), 0, 1),
    geometryCoupling: clamp(finiteOr(value.geometryCoupling, defaults.geometryCoupling), 0, 0.25),
    spinPhaseCoupling: clamp(finiteOr(value.spinPhaseCoupling, defaults.spinPhaseCoupling), 0, 1),
    geometrySpinCoupling: clamp(finiteOr(value.geometrySpinCoupling, defaults.geometrySpinCoupling), 0, 0.25),
    turnerAlphaQg: clamp(finiteOr(value.turnerAlphaQg, defaults.turnerAlphaQg), 0, 10),
    turnerKappaIr: clamp(finiteOr(value.turnerKappaIr, defaults.turnerKappaIr), 0, 10),
    tangentialSwirlEnabled: Boolean(value.tangentialSwirlEnabled ?? defaults.tangentialSwirlEnabled),
    tangentialSwirlScale: clamp(finiteOr(value.tangentialSwirlScale, defaults.tangentialSwirlScale), 0, 5),
    lenseThirringEnabled: Boolean(value.lenseThirringEnabled ?? defaults.lenseThirringEnabled),
    lenseThirringSpinParam: clamp(finiteOr(value.lenseThirringSpinParam, defaults.lenseThirringSpinParam), 0, 0.998),
    geometricSwirlMode: GEOMETRIC_SWIRL_MODES.has(value.geometricSwirlMode) ? value.geometricSwirlMode : defaults.geometricSwirlMode,
    geometricSwirlScale: clamp(finiteOr(value.geometricSwirlScale, defaults.geometricSwirlScale), 0, 5),
    pluckerVortexCoreRadius: clamp(finiteOr(value.pluckerVortexCoreRadius, defaults.pluckerVortexCoreRadius), 0.05, 4)
  };
}

export function fieldModelIndex(model) {
  return Math.max(0, FIELD_MODEL_OPTIONS.findIndex(({ value }) => value === model));
}

export function evaluateFieldModel(model, state = {}, mechanics = DEFAULT_FIELD_MECHANICS) {
  const settings = sanitizeFieldMechanics(mechanics);
  const radius = Math.max(0.05, finiteOr(state.radius, 1));
  const speed = Math.max(0, finiteOr(state.speed, 0));
  const magnitude = Math.max(0, finiteOr(state.magnitude, 1));
  const rotation = finiteOr(state.rotation, 1);
  const spinAxis = state.spinAxis ?? [0, 1, 0];
  const spinAxisMagnitude = Math.hypot(...spinAxis);
  const normalizedSpinAxis = spinAxisMagnitude > 1e-15 ? spinAxis.map((component) => component / spinAxisMagnitude) : [0, 1, 0];
  const phaseGradient = state.phaseGradient ?? state.velocityVector ?? [0, speed, 0];
  const phaseVorticity = state.phaseVorticity ?? normalizedSpinAxis.map((component) => 2 * rotation * component);
  const spinPhase = evaluateSpinPhaseResponse({
    phaseGradient,
    phaseVorticity,
    spinAxis,
    coupling: settings.spinPhaseCoupling
  });
  const inverseSquare = magnitude / (radius * radius);
  const coreRatio = radius / settings.coreRadius;
  const tangentialAcceleration = settings.tangentialSwirlEnabled
    ? (rotation * magnitude / radius) * settings.tangentialSwirlScale
    : 0;

  if (model === 'default' || model === 'newtonian') {
    return {
      radialAcceleration: -inverseSquare,
      tangentialAcceleration: model === 'default' ? tangentialAcceleration : 0,
      quantumPressure: 0,
      effectiveViscosity: 0,
      mobility: 1,
      divergence: null,
      volumeChangeRate: null
    };
  }

  if (model === 'ns-incompressible') {
    return {
      radialAcceleration: -inverseSquare,
      tangentialAcceleration,
      quantumPressure: 0,
      effectiveViscosity: settings.baseViscosity,
      mobility: 1,
      divergence: 0,
      volumeChangeRate: 0
    };
  }

  const divergence = -settings.compressibility * magnitude
    / (settings.coreRadius ** 3 * (1 + coreRatio) ** 2);
  const compressibleSink = inverseSquare * (1 + settings.compressibility / (1 + coreRatio));
  const gaussianWeight = calculateTensorGaussianWeight(radius, settings.tensorGaussianWaist);

  if (model === 'ns-compressible') {
    return {
      radialAcceleration: -compressibleSink,
      tangentialAcceleration,
      quantumPressure: 0,
      effectiveViscosity: settings.baseViscosity,
      mobility: 1,
      divergence,
      volumeChangeRate: divergence
    };
  }

  if (model === 'sqg' || model === 'sqg-tensor-gaussian' || model === 'ddf' || model === 'ddf-tensor-gaussian') {
    const grAcceleration = evaluateRadialGeneralRelativity({ radius, speed, magnitude, grSpeedOfLight: settings.grSpeedOfLight });
    const boundedMagnitude = magnitude / (1 + magnitude);
    const gpeAmplitude = Math.sqrt(boundedMagnitude) * Math.exp(-0.5 * coreRatio * coreRatio);
    const gpeLaplacian = gpeAmplitude * (coreRatio * coreRatio - 3) / (settings.coreRadius ** 2);
    // Exact Signals.DDF radial Madelung-Bohm quantum potential: Q = -(ΔA / A) = (3 - (r/r_c)^2) / r_c^2
    const bohmPotentialCore = 3 / (settings.coreRadius ** 2);
    const bohmPotential = (3 - coreRatio * coreRatio) / (settings.coreRadius ** 2);
    const sqgResponse = evaluateSqgGpeResponse({
      generalRelativityAcceleration: grAcceleration,
      amplitude: gpeAmplitude,
      laplacian: gpeLaplacian,
      nonlinearCoupling: settings.compressibility,
      dispersion: settings.quantumPressure,
      tensorGaussianWeight: model === 'sqg-tensor-gaussian' ? gaussianWeight : 1,
      rotationalResponse: spinPhase.response,
      responseScale: inverseSquare,
      maximumResponse: 0.5
    });
    if (model === 'sqg' || model === 'sqg-tensor-gaussian') {
      return {
        radialAcceleration: sqgResponse.acceleration,
        tangentialAcceleration,
        generalRelativityAcceleration: grAcceleration,
        gpeResponse: sqgResponse.gpeResponse,
        sqgCorrection: sqgResponse.correction,
        bohmPotential,
        bohmPotentialCore,
        rotationalResponse: sqgResponse.rotationalResponse * sqgResponse.tensorGaussianWeight,
        phaseAlignment: spinPhase.phaseAlignment,
        vorticityAlignment: spinPhase.vorticityAlignment,
        quantumPressure: sqgResponse.gpeResponse,
        effectiveViscosity: 0,
        mobility: 1,
        tensorGaussian: model === 'sqg-tensor-gaussian' ? sqgResponse.tensorGaussianWeight : 0,
        divergence: null,
        volumeChangeRate: null
      };
    }
    const cRef = Math.max(0.5, settings.speedLimit);
    const beta = Math.min(0.99, speed / cRef);
    const gammaPhi = 1 / Math.sqrt(1 - beta * beta);
    const kineticEnergyDdf = cRef * cRef * (gammaPhi - 1);
    const riverInflowSpeed = Math.sqrt(2 * magnitude / radius);
    const bernoulliPotential = -0.5 * riverInflowSpeed * riverInflowSpeed;
    const acousticHorizonRadius = (2 * magnitude) / (cRef * cRef);
    const horizonSurfaceGravity = magnitude > 0 ? (cRef ** 4) / (4 * magnitude) : 0;
    const inflowBeta = riverInflowSpeed / cRef;
    const mobility = calculateDdfMobility({ radiusM: radius, speedMS: speed, coreRadiusM: settings.coreRadius, speedLimitMS: settings.speedLimit, dilatancy: settings.dilatancy, baseViscosity: settings.baseViscosity });
    const effectiveViscosity = 1 / mobility - 1;
    const response = evaluateMechanicsResponse({
      regime: 'ddf-tensor-gaussian',
      gaussianWeight: model === 'ddf-tensor-gaussian' ? gaussianWeight : 1,
      ddfMobility: mobility
    });
    return {
      radialAcceleration: sqgResponse.acceleration * response.accelerationScale,
      tangentialAcceleration: tangentialAcceleration * response.accelerationScale,
      generalRelativityAcceleration: grAcceleration,
      gpeResponse: sqgResponse.gpeResponse,
      sqgCorrection: sqgResponse.correction,
      bohmPotential,
      bohmPotentialCore,
      gammaPhi,
      kineticEnergyDdf,
      riverInflowSpeed,
      bernoulliPotential,
      acousticHorizonRadius,
      horizonSurfaceGravity,
      inflowBeta,
      activeRadiationEta: 0,
      rotationalResponse: sqgResponse.rotationalResponse * response.accelerationScale,
      phaseAlignment: spinPhase.phaseAlignment,
      vorticityAlignment: spinPhase.vorticityAlignment,
      quantumPressure: sqgResponse.gpeResponse,
      effectiveViscosity,
      mobility: response.accelerationScale,
      ddfMobility: mobility,
      divergence: null,
      volumeChangeRate: null,
      tensorGaussian: model === 'ddf-tensor-gaussian' ? response.splatWeight : 0
    };
  }

  if (model === 'signals-ddf') {
    const cRef = Math.max(0.5, settings.speedLimit);
    const beta = Math.min(0.99, speed / cRef);
    const gammaPhi = 1 / Math.sqrt(1 - beta * beta);
    const kineticEnergyDdf = cRef * cRef * (gammaPhi - 1);
    const mobility = 1 / gammaPhi; // exact reciprocal of MovingSheath Lorentz jamming
    const riverInflowSpeed = Math.sqrt(2 * magnitude / radius);
    const bernoulliPotential = -0.5 * riverInflowSpeed * riverInflowSpeed;
    const acousticHorizonRadius = (2 * magnitude) / (cRef * cRef);
    const horizonSurfaceGravity = magnitude > 0 ? (cRef ** 4) / (4 * magnitude) : 0;
    const inflowBeta = riverInflowSpeed / cRef;
    const grAcceleration = evaluateRadialGeneralRelativity({ radius, speed, magnitude, grSpeedOfLight: settings.grSpeedOfLight });
    return {
      radialAcceleration: grAcceleration * mobility,
      tangentialAcceleration: 0,
      generalRelativityAcceleration: grAcceleration,
      bohmPotential: 0,
      bohmPotentialCore: 0,
      gammaPhi,
      kineticEnergyDdf,
      riverInflowSpeed,
      bernoulliPotential,
      acousticHorizonRadius,
      horizonSurfaceGravity,
      inflowBeta,
      activeRadiationEta: 0,
      quantumPressure: 0,
      effectiveViscosity: gammaPhi - 1,
      mobility,
      ddfMobility: mobility,
      divergence: null,
      volumeChangeRate: null,
      tensorGaussian: 0
    };
  }

  if (TURNER_GRAVITY_MODEL_IDS.has(model)) {
    const spec = TURNER_GRAVITY_MODEL_OPTIONS.find(({ value }) => value === model);
    // Physical planetary limit: turnerAlphaQg = (E/M_Pl)^2 = 0 and turnerKappaIr = r/L_IR = 0
    // reproduce GR 1PN identically; never substitute exploratory geometryCoupling/correctionRange.
    const alphaQg = settings.turnerAlphaQg;
    const kappaIr = settings.turnerKappaIr;
    const turnerFactor = evaluateTurnerGravityFactor(model, alphaQg, 1.0, kappaIr);
    // Relativistic DDF jamming uses grSpeedOfLight (NOT non-relativistic fluid speedLimit = 8)
    // so planetary orbits (e.g. Earth v ≈ 6.28 AU/yr << c_GR ≈ 63,241 AU/yr) match GR 1PN.
    const cGr = Math.max(1, settings.grSpeedOfLight);
    const beta = Math.min(0.99, speed / cGr);
    const ddfMobility = spec?.hasDdf ? Math.sqrt(1 - beta * beta) : 1;
    const scale = turnerFactor * ddfMobility;
    const grAcceleration = evaluateRadialGeneralRelativity({ radius, speed, magnitude, grSpeedOfLight: settings.grSpeedOfLight });
    return {
      radialAcceleration: grAcceleration * scale,
      tangentialAcceleration: 0,
      generalRelativityAcceleration: grAcceleration,
      turnerFactor,
      quantumPressure: 0,
      effectiveViscosity: spec?.hasDdf ? 1 / ddfMobility - 1 : 0,
      mobility: scale,
      ddfMobility,
      geometricCorrection: scale - 1,
      activeRadiationEta: spec?.hasDdf ? 0 : 1,
      divergence: null,
      volumeChangeRate: null,
      tensorGaussian: 0
    };
  }

  const geometry = evaluateMechanicsResponse({
    regime: 'grassmannian-amplituhedron',
    gaussianWeight,
    grassmannianWeight: settings.grassmannianPoleWeight,
    geometryCoupling: settings.geometryCoupling,
    spinAxis,
    radialDirection: state.radialDirection ?? [1, 0, 0],
    spinAxisCoupling: settings.geometrySpinCoupling
  });
  return {
    radialAcceleration: -inverseSquare * geometry.accelerationScale,
    tangentialAcceleration: tangentialAcceleration * geometry.accelerationScale,
    quantumPressure: 0,
    effectiveViscosity: 0,
    mobility: geometry.accelerationScale,
    divergence: null,
    volumeChangeRate: null,
    tensorGaussian: geometry.splatWeight,
    geometricCorrection: geometry.geometricCorrection,
    spinAxisTensor: geometry.axisTensor,
    spinAxisCorrection: geometry.spinAxisCorrection
  };
}

export function compareFieldModels(primaryModel, comparisonModel, state, mechanics) {
  const primary = evaluateFieldModel(primaryModel, state, mechanics);
  const comparison = evaluateFieldModel(comparisonModel, state, mechanics);
  const accelerationDifference = Math.hypot(
    primary.radialAcceleration - comparison.radialAcceleration,
    primary.tangentialAcceleration - comparison.tangentialAcceleration
  );
  const referenceAcceleration = Math.max(1e-9, Math.hypot(
    comparison.radialAcceleration,
    comparison.tangentialAcceleration
  ));
  return {
    primary,
    comparison,
    absoluteDifference: accelerationDifference,
    relativeDifference: accelerationDifference / referenceAcceleration
  };
}

export function fluidModelIndex(model) {
  return Math.max(0, FLUID_MODEL_OPTIONS.findIndex(({ value }) => value === model));
}

export function quantumTransportIndex(model) {
  return Math.max(0, QUANTUM_TRANSPORT_OPTIONS.findIndex(({ value }) => value === model));
}

export function evaluateEffectiveViscosity(model, state = {}) {
  const baseViscosity = Math.max(0, finiteOr(state.baseViscosity, 0.012));
  const speed = Math.max(0, finiteOr(state.speed, 0));
  const lengthScale = Math.max(0.05, finiteOr(state.lengthScale, 0.85));
  const temperature = finiteOr(state.temperature, 72);
  const strength = clamp(finiteOr(state.strength, 1), 0, 20);
  if (model === 'hbn-farnesane') {
    const temperatureFactor = Math.exp(-0.02 * (temperature - 72));
    const shearFactor = Math.pow(Math.max(1, speed / lengthScale), -0.35 * strength);
    return baseViscosity * temperatureFactor * shearFactor;
  }
  if (model === 'ddf') {
    const speedLimit = Math.max(0.1, finiteOr(state.speedLimit, 8));
    const mobility = calculateDdfMobility({
      radiusM: lengthScale,
      speedMS: speed,
      coreRadiusM: lengthScale,
      speedLimitMS: speedLimit,
      dilatancy: strength,
      baseViscosity
    });
    return 1 / mobility - 1;
  }
  return baseViscosity;
}
