import { calculateDdfMobility, calculateTensorGaussianWeight, evaluateGeneralRelativityPair as evaluateSharedGeneralRelativityPair, evaluateMechanicsResponse, evaluateRotationalGravityPair, GRAVITY_MODEL_LIBRARY } from './lib/simulationMechanics.js';
import { DEFAULT_FIELD_MECHANICS, evaluateFieldModel, FIELD_MODEL_OPTIONS, sanitizeFieldMechanics } from './mechanicsModels.js';
import { evaluateTurnerGravityFactor, TURNER_GRAVITY_MODEL_IDS, TURNER_GRAVITY_MODEL_OPTIONS } from './lib/signalsSimultrWasmAdapter.js';
import { propagateKeplerianTwoBody } from './keplerianModel.js';
import { INTEGRATOR_OPTIONS, integrateNBodyCsYoshida4 } from './lib/csYoshida4Integrator.js';

export { INTEGRATOR_OPTIONS };

export const AMPLITUDE_GRAVITY_MODES = [
  ...FIELD_MODEL_OPTIONS.slice(0, 2),
  { value: 'keplerian', label: 'Keplerian (two-body central inverse-square)' },
  ...FIELD_MODEL_OPTIONS.slice(2),
  { value: 'general-relativity', label: 'GR (General Relativity)' },
  { value: 'gr-normed-tensor-gaussian', label: GRAVITY_MODEL_LIBRARY['gr-normed-tensor-gaussian'].label },
  { value: 'spin2-tree', label: 'Spin-2 EFT tree proxy' },
  { value: 'gravituhedron', label: GRAVITY_MODEL_LIBRARY.gravituhedron.label }
];

export const DIFFERENCE_REFERENCE_OPTIONS = Object.freeze([
  Object.freeze({ value: 'none', label: 'Off' }),
  Object.freeze({ value: 'newtonian', label: 'Show acceleration difference from Newtonian' }),
  Object.freeze({ value: 'gr-1-5pn', label: 'Show acceleration difference from GR 1.5 PN' })
]);

const DIFFERENCE_REFERENCE_IDS = new Set(DIFFERENCE_REFERENCE_OPTIONS.map(({ value }) => value));

export const DEFAULT_AMPLITUDE_GRAVITY = Object.freeze({
  mode: 'spin2-tree',
  integrator: 'velocity-verlet',
  cellGaps: [0.8, 1.1, 0.9],
  fourthColumnWeight: 1,
  coupling: 0.35,
  correctionRange: 4,
  tensorGaussianWaist: 3,
  fieldCoreRadius: 0.8,
  quantumPressure: 0.35,
  compressibility: 0.45,
  geometryCoupling: 0.15,
  grassmannianPoleWeight: 0.72,
  spinPhaseCoupling: 0.15,
  geometrySpinCoupling: 0.1,
  turnerAlphaQg: 0,
  turnerKappaIr: 0,
  fieldSpinStrength: 0.02,
  ddfStrength: 0.5,
  ddfSpeedLimitMS: 8,
  ddfBaseViscosity: 0.02,
  softening: 0.18,
  gravitationalConstant: 1,
  speedOfLight: 20,
  grSpeedOfLight: 63241.077,
  grTensorGaussianWaist: 0.75,
  includeRotationalEffects: false,
  showDifference: false,
  differenceReference: 'none',
  showStreamlines: false,
  streamlineLength: 9,
  streamlineColor: '#59dbe0',
  streamlineOpacity: 0.55,
  showAttractorPaths: false,
  attractorPathLength: 6
});

export const AMPLITUDE_GRAVITY_STREAMLINES_PER_BODY = 8;
export const AMPLITUDE_GRAVITY_STREAMLINE_SEGMENTS = 40;
export const AMPLITUDE_GRAVITY_PATH_SAMPLE_RATE = 24;
export const AMPLITUDE_GRAVITY_PATH_HISTORY_CAPACITY = AMPLITUDE_GRAVITY_PATH_SAMPLE_RATE * 12 + 1;
export const AMPLITUDE_GRAVITY_MAX_INTEGRATION_STEP_YEARS = 0.001;

const MODE_IDS = new Set(AMPLITUDE_GRAVITY_MODES.map(({ value }) => value));
const FIELD_MODEL_IDS = new Set(FIELD_MODEL_OPTIONS.map(({ value }) => value));

function finiteOr(value, fallback) {
  return Number.isFinite(value) ? value : fallback;
}

function clamp(value, minimum, maximum) {
  return Math.min(maximum, Math.max(minimum, value));
}

function positive(value, fallback) {
  return Math.max(1e-6, finiteOr(value, fallback));
}

function positiveMass(value, fallback = 1) {
  return Math.max(Number.MIN_VALUE, finiteOr(value, fallback));
}

function vectorCross(first, second) {
  return [
    first[1] * second[2] - first[2] * second[1],
    first[2] * second[0] - first[0] * second[2],
    first[0] * second[1] - first[1] * second[0]
  ];
}

function normalizedAxis(axis) {
  if (!Array.isArray(axis) || axis.length !== 3) return [0, 1, 0];
  const magnitude = Math.hypot(...axis);
  return magnitude > 1e-15 ? axis.map((component) => component / magnitude) : [0, 1, 0];
}

function pairSpinAxis(first, second) {
  const firstAxis = first?.spinAxis;
  const secondAxis = second?.spinAxis;
  if (!firstAxis && !secondAxis) return [0, 1, 0];
  const firstNormalized = normalizedAxis(firstAxis ?? secondAxis);
  const secondNormalized = normalizedAxis(secondAxis ?? firstAxis);
  const sum = firstNormalized.map((component, axis) => component + secondNormalized[axis]);
  return Math.hypot(...sum) > 1e-15 ? normalizedAxis(sum) : firstNormalized;
}

function pairPhaseVorticity(first, second) {
  const firstSpin = first?.spinAngularVelocity ?? [0, 0, 0];
  const secondSpin = second?.spinAngularVelocity ?? [0, 0, 0];
  return [0, 1, 2].map((axis) => ((firstSpin[axis] ?? 0) + (secondSpin[axis] ?? 0)) * 43200);
}

function amplitudeFieldMechanics(settings) {
  return sanitizeFieldMechanics({
    ...DEFAULT_FIELD_MECHANICS,
    model: settings.mode,
    coreRadius: settings.fieldCoreRadius,
    quantumPressure: settings.quantumPressure,
    compressibility: settings.compressibility,
    dilatancy: settings.ddfStrength,
    speedLimit: settings.mode === 'signals-ddf' ? settings.grSpeedOfLight : settings.ddfSpeedLimitMS,
    baseViscosity: settings.ddfBaseViscosity,
    grSpeedOfLight: settings.grSpeedOfLight,
    tensorGaussianWaist: settings.tensorGaussianWaist,
    grassmannianPoleWeight: settings.grassmannianPoleWeight,
    geometryCoupling: settings.geometryCoupling,
    spinPhaseCoupling: settings.spinPhaseCoupling,
    geometrySpinCoupling: settings.geometrySpinCoupling,
    turnerAlphaQg: settings.turnerAlphaQg,
    turnerKappaIr: settings.turnerKappaIr
  });
}

const INTEGRATOR_IDS = new Set(INTEGRATOR_OPTIONS.map(({ value }) => value));

export function sanitizeAmplitudeGravity(value = {}) {
  const gaps = Array.isArray(value.cellGaps) ? value.cellGaps : DEFAULT_AMPLITUDE_GRAVITY.cellGaps;
  return {
    mode: MODE_IDS.has(value.mode) ? value.mode : DEFAULT_AMPLITUDE_GRAVITY.mode,
    integrator: INTEGRATOR_IDS.has(value.integrator) ? value.integrator : DEFAULT_AMPLITUDE_GRAVITY.integrator,
    cellGaps: [0, 1, 2].map((index) => positive(gaps[index], DEFAULT_AMPLITUDE_GRAVITY.cellGaps[index])),
    fourthColumnWeight: positive(value.fourthColumnWeight, DEFAULT_AMPLITUDE_GRAVITY.fourthColumnWeight),
    coupling: clamp(finiteOr(value.coupling, DEFAULT_AMPLITUDE_GRAVITY.coupling), 0, 4),
    correctionRange: positive(value.correctionRange, DEFAULT_AMPLITUDE_GRAVITY.correctionRange),
    tensorGaussianWaist: positive(value.tensorGaussianWaist, DEFAULT_AMPLITUDE_GRAVITY.tensorGaussianWaist),
    fieldCoreRadius: clamp(finiteOr(value.fieldCoreRadius, DEFAULT_AMPLITUDE_GRAVITY.fieldCoreRadius), 0.05, 20),
    quantumPressure: clamp(finiteOr(value.quantumPressure, DEFAULT_AMPLITUDE_GRAVITY.quantumPressure), 0, 20),
    compressibility: clamp(finiteOr(value.compressibility, DEFAULT_AMPLITUDE_GRAVITY.compressibility), 0, 4),
    geometryCoupling: clamp(finiteOr(value.geometryCoupling, DEFAULT_AMPLITUDE_GRAVITY.geometryCoupling), 0, 0.25),
    grassmannianPoleWeight: clamp(finiteOr(value.grassmannianPoleWeight, DEFAULT_AMPLITUDE_GRAVITY.grassmannianPoleWeight), 0, 1),
    spinPhaseCoupling: clamp(finiteOr(value.spinPhaseCoupling, DEFAULT_AMPLITUDE_GRAVITY.spinPhaseCoupling), 0, 1),
    geometrySpinCoupling: clamp(finiteOr(value.geometrySpinCoupling, DEFAULT_AMPLITUDE_GRAVITY.geometrySpinCoupling), 0, 0.25),
    turnerAlphaQg: clamp(finiteOr(value.turnerAlphaQg, DEFAULT_AMPLITUDE_GRAVITY.turnerAlphaQg), 0, 10),
    turnerKappaIr: clamp(finiteOr(value.turnerKappaIr, DEFAULT_AMPLITUDE_GRAVITY.turnerKappaIr), 0, 10),
    fieldSpinStrength: clamp(finiteOr(value.fieldSpinStrength, DEFAULT_AMPLITUDE_GRAVITY.fieldSpinStrength), 0, 1),
    ddfStrength: clamp(finiteOr(value.ddfStrength, DEFAULT_AMPLITUDE_GRAVITY.ddfStrength), 0, 20),
    ddfSpeedLimitMS: clamp(finiteOr(value.ddfSpeedLimitMS, DEFAULT_AMPLITUDE_GRAVITY.ddfSpeedLimitMS), 0.1, 1e6),
    ddfBaseViscosity: clamp(finiteOr(value.ddfBaseViscosity, DEFAULT_AMPLITUDE_GRAVITY.ddfBaseViscosity), 0, 1),
    softening: clamp(finiteOr(value.softening, DEFAULT_AMPLITUDE_GRAVITY.softening), 1e-9, 10),
    gravitationalConstant: clamp(finiteOr(value.gravitationalConstant, DEFAULT_AMPLITUDE_GRAVITY.gravitationalConstant), 0, 100),
    speedOfLight: clamp(finiteOr(value.speedOfLight, DEFAULT_AMPLITUDE_GRAVITY.speedOfLight), 1, 1e6),
    grSpeedOfLight: clamp(finiteOr(value.grSpeedOfLight, DEFAULT_AMPLITUDE_GRAVITY.grSpeedOfLight), 1, 1e9),
    grTensorGaussianWaist: positive(value.grTensorGaussianWaist, DEFAULT_AMPLITUDE_GRAVITY.grTensorGaussianWaist),
    includeRotationalEffects: Boolean(value.includeRotationalEffects),
    ...(() => {
      const explicitRef = DIFFERENCE_REFERENCE_IDS.has(value.differenceReference)
        ? value.differenceReference
        : null;
      const differenceReference = explicitRef ?? (value.showDifference ? 'newtonian' : DEFAULT_AMPLITUDE_GRAVITY.differenceReference);
      return {
        differenceReference,
        showDifference: differenceReference !== 'none'
      };
    })(),
    showStreamlines: Boolean(value.showStreamlines),
    streamlineLength: clamp(finiteOr(value.streamlineLength, DEFAULT_AMPLITUDE_GRAVITY.streamlineLength), 1, 24),
    streamlineColor: typeof value.streamlineColor === 'string' && /^#[\da-f]{6}$/i.test(value.streamlineColor)
      ? value.streamlineColor.toLowerCase()
      : DEFAULT_AMPLITUDE_GRAVITY.streamlineColor,
    streamlineOpacity: clamp(finiteOr(value.streamlineOpacity, DEFAULT_AMPLITUDE_GRAVITY.streamlineOpacity), 0, 1),
    showAttractorPaths: Boolean(value.showAttractorPaths),
    attractorPathLength: clamp(finiteOr(value.attractorPathLength, DEFAULT_AMPLITUDE_GRAVITY.attractorPathLength), 1, 12)
  };
}

export function updateAmplitudeGravityStreamlines(target, bodies, configuration = DEFAULT_AMPLITUDE_GRAVITY) {
  const settings = sanitizeAmplitudeGravity(configuration);
  const sourceMasses = bodies.map((body) => positiveMass(body.mass, 1));
  const field = new Float64Array(3);
  const segmentLength = settings.streamlineLength / AMPLITUDE_GRAVITY_STREAMLINE_SEGMENTS;
  const softeningSquared = settings.softening * settings.softening;
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));

  for (let bodyIndex = 0; bodyIndex < bodies.length; bodyIndex += 1) {
    const body = bodies[bodyIndex];
    const seedRadius = Math.max(finiteOr(body.radius, 0.2) * 1.6, 0.42);
    for (let seedIndex = 0; seedIndex < AMPLITUDE_GRAVITY_STREAMLINES_PER_BODY; seedIndex += 1) {
      const vertical = 1 - 2 * (seedIndex + 0.5) / AMPLITUDE_GRAVITY_STREAMLINES_PER_BODY;
      const radial = Math.sqrt(1 - vertical * vertical);
      const angle = seedIndex * goldenAngle + bodyIndex * 0.37;
      let x = body.position[0] + Math.cos(angle) * radial * seedRadius;
      let y = body.position[1] + vertical * seedRadius;
      let z = body.position[2] + Math.sin(angle) * radial * seedRadius;
      const streamlineIndex = bodyIndex * AMPLITUDE_GRAVITY_STREAMLINES_PER_BODY + seedIndex;

      for (let segmentIndex = 0; segmentIndex < AMPLITUDE_GRAVITY_STREAMLINE_SEGMENTS; segmentIndex += 1) {
        const outputOffset = (streamlineIndex * AMPLITUDE_GRAVITY_STREAMLINE_SEGMENTS + segmentIndex) * 6;
        target[outputOffset] = x;
        target[outputOffset + 1] = y;
        target[outputOffset + 2] = z;
        field[0] = 0;
        field[1] = 0;
        field[2] = 0;

        for (let sourceIndex = 0; sourceIndex < bodies.length; sourceIndex += 1) {
          const sourcePosition = bodies[sourceIndex].position;
          const dx = sourcePosition[0] - x;
          const dy = sourcePosition[1] - y;
          const dz = sourcePosition[2] - z;
          const distanceSquared = dx * dx + dy * dy + dz * dz;
          if (distanceSquared < 1e-12) continue;
          const distance = Math.sqrt(distanceSquared);
          const source = bodies[sourceIndex];
          const sourceAxis = normalizedAxis(source.spinAxis);
          const channels = evaluateAmplitudeChannels({
            distance,
            massProduct: sourceMasses[sourceIndex],
            fieldMagnitude: settings.gravitationalConstant * sourceMasses[sourceIndex],
            radialDirection: [x - sourcePosition[0], y - sourcePosition[1], z - sourcePosition[2]],
            spinAxis: sourceAxis,
            phaseVorticity: (source.spinAngularVelocity ?? [0, 0, 0]).map((component) => component * 86400),
            rotation: settings.fieldSpinStrength
          }, settings);
          const direction = [dx, dy, dz].map((component) => component / distance);
          const tangent = vectorCross(sourceAxis, direction);
          const tangentMagnitude = Math.hypot(...tangent);
          const tangentDirection = tangentMagnitude > 1e-15 ? tangent.map((component) => component / tangentMagnitude) : [0, 0, 0];
          for (let axis = 0; axis < 3; axis += 1) {
            field[axis] += direction[axis] * channels.selectedKernel
              + tangentDirection[axis] * channels.selectedTangentialKernel;
          }
        }

        const fieldMagnitude = Math.hypot(field[0], field[1], field[2]);
        if (fieldMagnitude > 1e-12) {
          x -= field[0] / fieldMagnitude * segmentLength;
          y -= field[1] / fieldMagnitude * segmentLength;
          z -= field[2] / fieldMagnitude * segmentLength;
        }
        target[outputOffset + 3] = x;
        target[outputOffset + 4] = y;
        target[outputOffset + 5] = z;
      }
    }
  }
  return target;
}

export function appendAmplitudeGravityPathSample(history, bodies, nextIndex) {
  const sampleIndex = nextIndex % AMPLITUDE_GRAVITY_PATH_HISTORY_CAPACITY;
  for (let bodyIndex = 0; bodyIndex < bodies.length; bodyIndex += 1) {
    const outputOffset = (bodyIndex * AMPLITUDE_GRAVITY_PATH_HISTORY_CAPACITY + sampleIndex) * 3;
    history[outputOffset] = bodies[bodyIndex].position[0];
    history[outputOffset + 1] = bodies[bodyIndex].position[1];
    history[outputOffset + 2] = bodies[bodyIndex].position[2];
  }
  return (sampleIndex + 1) % AMPLITUDE_GRAVITY_PATH_HISTORY_CAPACITY;
}

export function writeAmplitudeGravityPathSegments(target, history, nextIndex, sampleCount, bodyCount, visiblePointCount) {
  const pointCount = Math.min(sampleCount, visiblePointCount, AMPLITUDE_GRAVITY_PATH_HISTORY_CAPACITY);
  if (pointCount < 2) return 0;
  const firstSample = (nextIndex - pointCount + AMPLITUDE_GRAVITY_PATH_HISTORY_CAPACITY) % AMPLITUDE_GRAVITY_PATH_HISTORY_CAPACITY;
  let outputOffset = 0;

  for (let bodyIndex = 0; bodyIndex < bodyCount; bodyIndex += 1) {
    const historyOffset = bodyIndex * AMPLITUDE_GRAVITY_PATH_HISTORY_CAPACITY * 3;
    for (let pointIndex = 1; pointIndex < pointCount; pointIndex += 1) {
      const previousSample = (firstSample + pointIndex - 1) % AMPLITUDE_GRAVITY_PATH_HISTORY_CAPACITY;
      const currentSample = (firstSample + pointIndex) % AMPLITUDE_GRAVITY_PATH_HISTORY_CAPACITY;
      const previousOffset = historyOffset + previousSample * 3;
      const currentOffset = historyOffset + currentSample * 3;
      target[outputOffset] = history[previousOffset];
      target[outputOffset + 1] = history[previousOffset + 1];
      target[outputOffset + 2] = history[previousOffset + 2];
      target[outputOffset + 3] = history[currentOffset];
      target[outputOffset + 4] = history[currentOffset + 1];
      target[outputOffset + 5] = history[currentOffset + 2];
      outputOffset += 6;
    }
  }
  return outputOffset / 3;
}

export function createPositiveGrassmannianCell(configuration = DEFAULT_AMPLITUDE_GRAVITY) {
  const settings = sanitizeAmplitudeGravity(configuration);
  const [gapA, gapB, gapC] = settings.cellGaps;
  const parameters = [0, gapA, gapA + gapB, gapA + gapB + gapC];
  const weights = [1, 1, 1, settings.fourthColumnWeight];
  const matrix = [
    weights,
    parameters.map((parameter, index) => parameter * weights[index])
  ];
  const minors = {};
  for (let first = 0; first < 4; first += 1) {
    for (let second = first + 1; second < 4; second += 1) {
      minors[`${first + 1}${second + 1}`] = matrix[0][first] * matrix[1][second]
        - matrix[0][second] * matrix[1][first];
    }
  }
  const values = Object.values(minors);
  const minimumMinor = Math.min(...values);
  const maximumMinor = Math.max(...values);
  const pluckerResidual = minors['12'] * minors['34']
    - minors['13'] * minors['24']
    + minors['14'] * minors['23'];
  const adjacentPole = ['12', '23', '34', '14']
    .reduce((sum, key) => sum + 1 / Math.max(minors[key], 1e-9), 0);
  return {
    matrix,
    minors,
    positive: minimumMinor > 0,
    pluckerResidual,
    boundaryProximity: minimumMinor / Math.max(maximumMinor, 1e-9),
    canonicalPoleWeight: adjacentPole / (1 + adjacentPole)
  };
}

export function evaluateAmplitudeChannels({
  distance,
  massProduct = 1,
  reducedMass = 1,
  fieldMagnitude,
  chargeProduct = 0,
  speedMS = 0,
  radialDirection = [1, 0, 0],
  spinAxis = [0, 1, 0],
  phaseGradient = [0, 0, 0],
  phaseVorticity = [0, 0, 0],
  rotation
}, configuration = DEFAULT_AMPLITUDE_GRAVITY) {
  const settings = sanitizeAmplitudeGravity(configuration);
  const cell = createPositiveGrassmannianCell(settings);
  const radius = Math.sqrt(distance * distance + settings.softening * settings.softening);
  const momentumTransferSquared = 1 / (radius * radius);
  const photonExchange = chargeProduct * momentumTransferSquared;
  const spin2Tree = settings.gravitationalConstant * massProduct * momentumTransferSquared;
  const gaussianWeight = settings.mode === 'ddf-tensor-gaussian' || settings.mode === 'sqg-tensor-gaussian'
    ? calculateTensorGaussianWeight(radius, settings.tensorGaussianWaist)
    : Math.exp(-radius / settings.correctionRange);
  const ddfMobility = settings.mode === 'ddf' || settings.mode === 'ddf-tensor-gaussian'
    ? calculateDdfMobility({ radiusM: radius, speedMS, coreRadiusM: settings.softening, speedLimitMS: settings.ddfSpeedLimitMS, dilatancy: settings.ddfStrength, baseViscosity: settings.ddfBaseViscosity })
    : 1;
  const ddfResponse = settings.mode === 'ddf' || settings.mode === 'ddf-tensor-gaussian'
    ? evaluateMechanicsResponse({ regime: 'ddf-tensor-gaussian', gaussianWeight, ddfMobility })
    : null;
  const geometricResponse = settings.mode === 'gravituhedron'
    ? evaluateMechanicsResponse({ regime: 'grassmannian-amplituhedron', gaussianWeight, grassmannianWeight: cell.canonicalPoleWeight, geometryCoupling: settings.coupling, geometryCouplingMax: 4 })
    : null;
  const fieldResponse = FIELD_MODEL_IDS.has(settings.mode)
    ? evaluateFieldModel(settings.mode, {
      radius,
      speed: speedMS,
      magnitude: Math.max(0, finiteOr(fieldMagnitude, settings.gravitationalConstant * massProduct)),
      rotation: finiteOr(rotation, settings.fieldSpinStrength),
      spinAxis,
      radialDirection,
      phaseGradient,
      phaseVorticity
    }, amplitudeFieldMechanics(settings))
    : null;
  const geometricCorrection = fieldResponse?.geometricCorrection
    ?? (geometricResponse ? geometricResponse.accelerationScale - 1 : 0);
  const selectedKernel = settings.mode === 'newtonian' || settings.mode === 'keplerian'
    ? spin2Tree
    : settings.mode === 'spin2-tree'
      ? spin2Tree * (1 + settings.coupling / radius)
      : settings.mode === 'gravituhedron'
        ? spin2Tree * (1 + geometricCorrection)
        : fieldResponse
          ? -fieldResponse.radialAcceleration * Math.max(0, reducedMass)
          : spin2Tree;
  const selectedTangentialKernel = fieldResponse
    ? fieldResponse.tangentialAcceleration * Math.max(0, reducedMass)
    : 0;
  return {
    cell,
    radius,
    momentumTransferSquared,
    photonExchange,
    spin2Tree,
    selectedKernel,
    selectedTangentialKernel,
    fieldResponse,
    geometricCorrection,
    ddfMobility: fieldResponse?.ddfMobility ?? ddfMobility,
    tensorGaussian: fieldResponse?.tensorGaussian ?? ddfResponse?.splatWeight ?? geometricResponse?.splatWeight ?? 0,
    relativeDifference: spin2Tree === 0 ? 0 : Math.hypot(selectedKernel - spin2Tree, selectedTangentialKernel) / Math.abs(spin2Tree)
  };
}

/**
 * Pairwise GR 1PN + 1.5PN Kidder (1995) spin-orbit reference accelerations for the
 * "Show acceleration difference from GR 1.5 PN" overlay in AmplitudeGravitySim.
 */
export function evaluateNBodyGr15PnReference(bodies, configuration = DEFAULT_AMPLITUDE_GRAVITY) {
  const settings = sanitizeAmplitudeGravity({
    ...configuration,
    mode: 'general-relativity',
    includeRotationalEffects: true
  });
  return evaluateGeneralRelativityNBody(bodies, settings);
}

/**
 * Quantitative model-comparison scorer ranking gravity models against the
 * pairwise GR 1PN + 1.5PN Kidder (1995) spin-orbit reference across real N-body states.
 * Returns entries sorted best-first by `maxRelativeError`.
 */
export function scoreGravityModelsAgainstGr15Pn(bodies, modelIds = [], configuration = DEFAULT_AMPLITUDE_GRAVITY) {
  const reference = evaluateNBodyGr15PnReference(bodies, configuration);
  const candidates = modelIds.length > 0
    ? modelIds
    : ['general-relativity', 'newtonian', 'signals-ddf', ...TURNER_GRAVITY_MODEL_OPTIONS.map(({ value }) => value)];

  return candidates.map((mode) => {
    const out = evaluateNBodyAmplitudeGravity(bodies, { ...configuration, mode });
    let maxRelativeError = 0;
    let sumSq = 0;
    let count = 0;
    let worstBody = null;
    for (let i = 0; i < bodies.length; i += 1) {
      const refMag = Math.hypot(...reference.accelerations[i]);
      if (refMag < 1e-18) continue;
      const diff = Math.hypot(
        out.accelerations[i][0] - reference.accelerations[i][0],
        out.accelerations[i][1] - reference.accelerations[i][1],
        out.accelerations[i][2] - reference.accelerations[i][2]
      );
      const rel = diff / refMag;
      sumSq += rel * rel;
      count += 1;
      if (rel >= maxRelativeError) {
        maxRelativeError = rel;
        worstBody = bodies[i].name ?? `body-${i}`;
      }
    }
    const rmsRelativeError = count > 0 ? Math.sqrt(sumSq / count) : 0;
    const scoreLog10 = -Math.log10(Math.max(maxRelativeError, 1e-16));
    return {
      mode,
      maxRelativeError,
      rmsRelativeError,
      worstBody,
      scoreLog10,
      forceResidualNorm: Math.hypot(...out.forceResidual)
    };
  }).sort((a, b) => a.maxRelativeError - b.maxRelativeError);
}

export function evaluateNBodyAmplitudeGravity(bodies, configuration = DEFAULT_AMPLITUDE_GRAVITY) {
  const settings = sanitizeAmplitudeGravity(configuration);
  if (
    settings.mode === 'general-relativity'
    || settings.mode === 'gr-normed-tensor-gaussian'
    || settings.mode === 'signals-ddf'
    || TURNER_GRAVITY_MODEL_IDS.has(settings.mode)
  ) {
    return evaluateGeneralRelativityNBody(bodies, settings);
  }
  const accelerations = bodies.map(() => [0, 0, 0]);
  let potential = 0;
  let photonDiagnostic = 0;
  let maximumDifference = 0;

  for (let first = 0; first < bodies.length; first += 1) {
    // Pure two-body Keplerian gravity keeps central-body interactions only (no planet-planet perturbations).
    if (settings.mode === 'keplerian' && first > 0) continue;
    for (let second = first + 1; second < bodies.length; second += 1) {
      const offset = [0, 1, 2].map((axis) => bodies[second].position[axis] - bodies[first].position[axis]);
      const distance = Math.hypot(...offset);
      if (distance === 0) continue;
      const firstMass = positiveMass(bodies[first].mass, 1);
      const secondMass = positiveMass(bodies[second].mass, 1);
      const firstVelocity = bodies[first].velocity ?? [0, 0, 0];
      const secondVelocity = bodies[second].velocity ?? [0, 0, 0];
      const totalMass = firstMass + secondMass;
      const reducedMass = firstMass * secondMass / totalMass;
      const relativeVelocity = secondVelocity.map((value, axis) => value - (firstVelocity[axis] ?? 0));
      const spinAxis = pairSpinAxis(bodies[first], bodies[second]);
      const phaseGradientProjection = Math.abs(spinAxis.reduce(
        (sum, component, axis) => sum + component * relativeVelocity[axis],
        0
      ));
      const channels = evaluateAmplitudeChannels({
        distance,
        massProduct: firstMass * secondMass,
        reducedMass,
        fieldMagnitude: settings.gravitationalConstant * totalMass,
        chargeProduct: finiteOr(bodies[first].charge, 0) * finiteOr(bodies[second].charge, 0),
        speedMS: Math.hypot(...relativeVelocity),
        radialDirection: offset.map((component) => -component / distance),
        spinAxis,
        phaseGradient: spinAxis.map((component) => component * phaseGradientProjection),
        phaseVorticity: pairPhaseVorticity(bodies[first], bodies[second]),
        rotation: settings.fieldSpinStrength
      }, settings);
      const direction = offset.map((component) => component / distance);
      const forceMagnitude = channels.selectedKernel;
      const tangent = vectorCross(spinAxis, direction);
      const tangentMagnitude = Math.hypot(...tangent);
      const tangentDirection = tangentMagnitude > 1e-15 ? tangent.map((component) => component / tangentMagnitude) : [0, 0, 0];
      for (let axis = 0; axis < 3; axis += 1) {
        const force = direction[axis] * forceMagnitude + tangentDirection[axis] * channels.selectedTangentialKernel;
        accelerations[first][axis] += force / firstMass;
        accelerations[second][axis] -= force / secondMass;
      }
      if (settings.includeRotationalEffects) {
        const rotational = evaluateRotationalGravityPair({
          positionFirst: bodies[first].position,
          positionSecond: bodies[second].position,
          velocityFirst: firstVelocity,
          velocitySecond: secondVelocity,
          massFirst: firstMass,
          massSecond: secondMass,
          bodyFirst: bodies[first],
          bodySecond: bodies[second]
        }, {
          gravitationalConstant: settings.gravitationalConstant,
          softening: settings.softening,
          includeSpinOrbit: false,
          includeSpinSpin: false,
          includeJ2: true
        });
        const totalMass = firstMass + secondMass;
        for (let axis = 0; axis < 3; axis += 1) {
          accelerations[first][axis] += rotational.j2[axis] * secondMass / totalMass;
          accelerations[second][axis] -= rotational.j2[axis] * firstMass / totalMass;
        }
        maximumDifference = Math.max(maximumDifference, vectorMagnitude(rotational.j2) / Math.max(Math.abs(forceMagnitude / firstMass), 1e-30));
      }
      potential -= forceMagnitude * channels.radius;
      photonDiagnostic += channels.photonExchange;
      maximumDifference = Math.max(maximumDifference, channels.relativeDifference);
    }
  }

  const forceResidual = [0, 1, 2].map((axis) => bodies.reduce(
    (sum, body, index) => sum + positiveMass(body.mass, 1) * accelerations[index][axis],
    0
  ));
  return { accelerations, potential, photonDiagnostic, maximumDifference, forceResidual };
}

function integrateNBodyRungeKutta4(bodies, elapsedYears, computeAccelerations, {
  fixedBodyIndices,
  initialAccelerations,
  afterDrift,
  maximumStepYears
}) {
  const stepCount = Math.max(1, Math.ceil(Math.abs(elapsedYears) / positive(
    maximumStepYears,
    AMPLITUDE_GRAVITY_MAX_INTEGRATION_STEP_YEARS
  )));
  const step = elapsedYears / stepCount;
  const snapshot = () => bodies.map((body) => ({
    position: [...body.position],
    velocity: [...body.velocity]
  }));
  const advanceVectors = (base, derivative, scale) => base.map((vector, index) => (
    fixedBodyIndices.has(index)
      ? [...vector]
      : vector.map((value, axis) => value + scale * derivative[index][axis])
  ));
  const stageBodies = (positions, velocities, baseState) => bodies.map((body, index) => ({
    ...body,
    position: fixedBodyIndices.has(index) ? baseState[index].position : positions[index],
    velocity: fixedBodyIndices.has(index) ? baseState[index].velocity : velocities[index]
  }));
  let forceEvals = 0;
  let lastAccelerations = null;

  for (let stepIndex = 0; stepIndex < stepCount; stepIndex += 1) {
    const start = snapshot();
    const q0 = start.map(({ position }) => position);
    const v0 = start.map(({ velocity }) => velocity);
    const hasInitialAccelerations = stepIndex === 0 && initialAccelerations?.length === bodies.length;
    const a1 = hasInitialAccelerations ? initialAccelerations : computeAccelerations(bodies);
    if (!hasInitialAccelerations) forceEvals += 1;
    const q2 = advanceVectors(q0, v0, step / 2);
    const v2 = advanceVectors(v0, a1, step / 2);
    const a2 = computeAccelerations(stageBodies(q2, v2, start));
    forceEvals += 1;

    const q3 = advanceVectors(q0, v2, step / 2);
    const v3 = advanceVectors(v0, a2, step / 2);
    const a3 = computeAccelerations(stageBodies(q3, v3, start));
    forceEvals += 1;

    const q4 = advanceVectors(q0, v3, step);
    const v4 = advanceVectors(v0, a3, step);
    const a4 = computeAccelerations(stageBodies(q4, v4, start));
    forceEvals += 1;

    for (let index = 0; index < bodies.length; index += 1) {
      if (fixedBodyIndices.has(index)) continue;
      for (let axis = 0; axis < 3; axis += 1) {
        bodies[index].position[axis] = q0[index][axis] + step * (
          v0[index][axis] + 2 * v2[index][axis] + 2 * v3[index][axis] + v4[index][axis]
        ) / 6;
        bodies[index].velocity[axis] = v0[index][axis] + step * (
          a1[index][axis] + 2 * a2[index][axis] + 2 * a3[index][axis] + a4[index][axis]
        ) / 6;
      }
    }
    lastAccelerations = a4;
    afterDrift(step * (stepIndex + 1), stepIndex);
  }

  return {
    substeps: stepCount,
    forceEvals,
    accelerations: lastAccelerations,
    integrator: 'rk4-fallback'
  };
}

export function integrateNBodyVelocityVerlet(bodies, elapsedYears, configuration = DEFAULT_AMPLITUDE_GRAVITY, {
  fixedBodyIndices = new Set(),
  initialAccelerations = null,
  afterDrift = () => {},
  maximumStepYears = AMPLITUDE_GRAVITY_MAX_INTEGRATION_STEP_YEARS
} = {}) {
  if (!Number.isFinite(elapsedYears) || elapsedYears === 0 || bodies.length === 0) return { substeps: 0 };
  const settings = sanitizeAmplitudeGravity(configuration);
  // Analytic Keplerian orbital-element propagation (exact single step, zero truncation drift).
  if (settings.mode === 'keplerian' && bodies.length >= 2) {
    const central = bodies[0];
    const centralMass = positiveMass(central.mass, 1);
    const totalMass = bodies.reduce((sum, b) => sum + positiveMass(b.mass, 1), 0);
    const centralPos0 = [...central.position];
    const centralVel0 = [...central.velocity];
    let momentumSum = [0, 0, 0];
    for (let i = 1; i < bodies.length; i += 1) {
      if (fixedBodyIndices.has(i)) continue;
      const body = bodies[i];
      const relPos = [
        body.position[0] - centralPos0[0],
        body.position[1] - centralPos0[1],
        body.position[2] - centralPos0[2]
      ];
      const relVel = [
        body.velocity[0] - centralVel0[0],
        body.velocity[1] - centralVel0[1],
        body.velocity[2] - centralVel0[2]
      ];
      const mu = settings.gravitationalConstant * (centralMass + positiveMass(body.mass, 1));
      const propagated = propagateKeplerianTwoBody(relPos, relVel, mu, elapsedYears);
      if (propagated) {
        for (let axis = 0; axis < 3; axis += 1) {
          body.position[axis] = centralPos0[axis] + centralVel0[axis] * elapsedYears + propagated.position[axis];
          body.velocity[axis] = centralVel0[axis] + propagated.velocity[axis];
        }
      }
      const m = positiveMass(body.mass, 1);
      for (let axis = 0; axis < 3; axis += 1) {
        momentumSum[axis] += m * (body.velocity[axis] - centralVel0[axis]);
      }
    }
    if (!fixedBodyIndices.has(0)) {
      for (let axis = 0; axis < 3; axis += 1) {
        central.position[axis] = centralPos0[axis] + centralVel0[axis] * elapsedYears;
        central.velocity[axis] = centralVel0[axis] - momentumSum[axis] / totalMass;
      }
    }
    afterDrift(elapsedYears, 0);
    return {
      substeps: 1,
      accelerations: evaluateNBodyAmplitudeGravity(bodies, configuration).accelerations
    };
  }
  const velocityDependentGravity = settings.mode === 'general-relativity'
    || settings.mode === 'gr-normed-tensor-gaussian'
    || settings.mode === 'signals-ddf'
    || TURNER_GRAVITY_MODEL_IDS.has(settings.mode);
  if (settings.integrator === 'cs-yoshida4' && velocityDependentGravity) {
    return integrateNBodyRungeKutta4(
      bodies,
      elapsedYears,
      (bs) => evaluateNBodyAmplitudeGravity(bs, configuration).accelerations,
      { fixedBodyIndices, initialAccelerations, afterDrift, maximumStepYears }
    );
  }
  if (settings.integrator === 'cs-yoshida4') {
    return integrateNBodyCsYoshida4(
      bodies,
      elapsedYears,
      (bs) => evaluateNBodyAmplitudeGravity(bs, configuration).accelerations,
      { fixedBodyIndices, afterDrift, maximumStepYears }
    );
  }
  const stepCount = Math.max(1, Math.ceil(Math.abs(elapsedYears) / positive(maximumStepYears, AMPLITUDE_GRAVITY_MAX_INTEGRATION_STEP_YEARS)));
  const step = elapsedYears / stepCount;
  let accelerations = initialAccelerations?.length === bodies.length
    ? initialAccelerations
    : evaluateNBodyAmplitudeGravity(bodies, configuration).accelerations;

  for (let stepIndex = 0; stepIndex < stepCount; stepIndex += 1) {
    bodies.forEach((body, bodyIndex) => {
      if (fixedBodyIndices.has(bodyIndex)) return;
      for (let axis = 0; axis < 3; axis += 1) {
        body.velocity[axis] += 0.5 * accelerations[bodyIndex][axis] * step;
        body.position[axis] += body.velocity[axis] * step;
      }
    });
    afterDrift(step * (stepIndex + 1), stepIndex);
    const nextAccelerations = evaluateNBodyAmplitudeGravity(bodies, configuration).accelerations;
    bodies.forEach((body, bodyIndex) => {
      if (fixedBodyIndices.has(bodyIndex)) return;
      for (let axis = 0; axis < 3; axis += 1) body.velocity[axis] += 0.5 * nextAccelerations[bodyIndex][axis] * step;
    });
    accelerations = nextAccelerations;
  }
  return { substeps: stepCount, accelerations };
}

function vectorMagnitude(vector) {
  return Math.hypot(...vector);
}

export function evaluateGeneralRelativityPair({
  positionFirst,
  positionSecond,
  velocityFirst = [0, 0, 0],
  velocitySecond = [0, 0, 0],
  massFirst = 1,
  massSecond = 1
}, configuration = DEFAULT_AMPLITUDE_GRAVITY) {
  return evaluateSharedGeneralRelativityPair({ positionFirst, positionSecond, velocityFirst, velocitySecond, massFirst, massSecond }, sanitizeAmplitudeGravity(configuration));
}

function evaluateGeneralRelativityNBody(bodies, settings) {
  const accelerations = bodies.map(() => [0, 0, 0]);
  let potential = 0;
  let maximumDifference = 0;
  for (let first = 0; first < bodies.length; first += 1) {
    for (let second = first + 1; second < bodies.length; second += 1) {
      const firstMass = positiveMass(bodies[first].mass, 1);
      const secondMass = positiveMass(bodies[second].mass, 1);
      const pairSettings = settings.mode === 'gr-normed-tensor-gaussian'
        ? settings
        : { ...settings, mode: 'general-relativity' };
      const pair = evaluateGeneralRelativityPair({
        positionFirst: bodies[first].position,
        positionSecond: bodies[second].position,
        velocityFirst: bodies[first].velocity,
        velocitySecond: bodies[second].velocity,
        massFirst: firstMass,
        massSecond: secondMass
      }, pairSettings);
      const turnerFactor = TURNER_GRAVITY_MODEL_IDS.has(settings.mode)
        ? evaluateTurnerGravityFactor(settings.mode, settings.turnerAlphaQg, 1.0, settings.turnerKappaIr)
        : 1;
      const rotational = settings.includeRotationalEffects
        ? evaluateRotationalGravityPair({
          positionFirst: bodies[first].position,
          positionSecond: bodies[second].position,
          velocityFirst: bodies[first].velocity,
          velocitySecond: bodies[second].velocity,
          massFirst: firstMass,
          massSecond: secondMass,
          spinFirst: bodies[first].spinAngularMomentum,
          spinSecond: bodies[second].spinAngularMomentum,
          bodyFirst: bodies[first],
          bodySecond: bodies[second]
        }, {
          gravitationalConstant: settings.gravitationalConstant,
          speedOfLight: settings.grSpeedOfLight,
          softening: settings.softening,
          includeSpinOrbit: true,
          includeSpinSpin: true,
          includeJ2: true
        })
        : { total: [0, 0, 0] };
      const pairAcceleration = pair.generalRelativity.map((value, axis) => value * turnerFactor + rotational.total[axis]);
      const totalMass = firstMass + secondMass;
      for (let axis = 0; axis < 3; axis += 1) {
        accelerations[first][axis] += pairAcceleration[axis] * secondMass / totalMass;
        accelerations[second][axis] -= pairAcceleration[axis] * firstMass / totalMass;
      }
      const newtonianMagnitude = Math.max(vectorMagnitude(pair.newtonian), 1e-30);
      const totalCorrection = pair.pnCorrection.map((value, axis) => value + rotational.total[axis]);
      maximumDifference = Math.max(maximumDifference, vectorMagnitude(totalCorrection) / newtonianMagnitude);
      const distance = vectorMagnitude(bodies[first].position.map((value, axis) => value - bodies[second].position[axis]));
      potential -= settings.gravitationalConstant * firstMass * secondMass / Math.sqrt(distance ** 2 + settings.softening ** 2);
    }
  }
  const forceResidual = [0, 1, 2].map((axis) => bodies.reduce(
    (sum, body, index) => sum + positiveMass(body.mass, 1) * accelerations[index][axis],
    0
  ));
  return { accelerations, potential, photonDiagnostic: 0, maximumDifference, forceResidual };
}

export function calculateSystemInvariants(bodies, potential = 0) {
  const momentum = [0, 0, 0];
  const angularMomentum = [0, 0, 0];
  let kinetic = 0;
  bodies.forEach((body) => {
    const mass = positiveMass(body.mass, 1);
    const velocity = body.velocity ?? [0, 0, 0];
    const position = body.position ?? [0, 0, 0];
    kinetic += 0.5 * mass * velocity.reduce((sum, component) => sum + component * component, 0);
    for (let axis = 0; axis < 3; axis += 1) momentum[axis] += mass * velocity[axis];
    angularMomentum[0] += mass * (position[1] * velocity[2] - position[2] * velocity[1]);
    angularMomentum[1] += mass * (position[2] * velocity[0] - position[0] * velocity[2]);
    angularMomentum[2] += mass * (position[0] * velocity[1] - position[1] * velocity[0]);
  });
  return { momentum, angularMomentum, kinetic, potential, totalEnergy: kinetic + potential };
}

export function compareSystemInvariants(current, baseline) {
  const relative = (value, reference) => (value - reference) / Math.max(Math.abs(reference), 1e-12);
  const vectorDifference = (first, second) => Math.hypot(...first.map((value, index) => value - second[index]));
  return {
    energyDrift: relative(current.totalEnergy, baseline.totalEnergy),
    momentumResidual: vectorDifference(current.momentum, baseline.momentum),
    angularMomentumResidual: vectorDifference(current.angularMomentum, baseline.angularMomentum)
  };
}

export function calculateWeakFieldObservables(input = {}, configuration = DEFAULT_AMPLITUDE_GRAVITY) {
  const settings = sanitizeAmplitudeGravity(configuration);
  const centralMass = positive(input.centralMass, 1);
  const semiMajorAxis = positive(input.semiMajorAxis, 1);
  const eccentricity = clamp(finiteOr(input.eccentricity, 0), 0, 0.999);
  const impactParameter = positive(input.impactParameter, semiMajorAxis);
  const asymptoticSpeed = clamp(finiteOr(input.asymptoticSpeed, 1), 1e-6, settings.speedOfLight * 0.999);
  const cSquared = settings.speedOfLight ** 2;
  const periapsisAdvanceRadians = 6 * Math.PI * settings.gravitationalConstant * centralMass
    / (semiMajorAxis * (1 - eccentricity ** 2) * cSquared);
  const scatteringAngleRadians = 2 * settings.gravitationalConstant * centralMass
    / (impactParameter * asymptoticSpeed ** 2)
    * (1 + asymptoticSpeed ** 2 / cSquared);
  return {
    periapsisAdvanceRadians,
    scatteringAngleRadians,
    sources: {
      periapsis: 'Standard 1PN Schwarzschild test-particle periapsis advance: 6πGM/[a(1-e²)c²].',
      scattering: 'Leading weak-field 1PM massive test-particle scattering estimate; displayed as an analytic observable, not an N-body force term.'
    }
  };
}