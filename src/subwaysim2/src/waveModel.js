import { calculateMaxwellStressTensor, normalizeTensorGaussian } from './lib/simulationMechanics.js';
import {
  applySignalsEmPolarization,
  computeWaveLongitudinalFraction,
  DEFAULT_SIGNALS_EM_PARAMS,
  isAnyEmPolarization,
  isSignalsEmPolarization,
  normalizeEmParams,
  SIGNALS_EM_MODE_METADATA,
  SIGNALS_EM_POLARIZATION_MODES
} from './emSignalsModels.js';

export {
  DEFAULT_SIGNALS_EM_PARAMS,
  isAnyEmPolarization,
  isSignalsEmPolarization,
  normalizeEmParams,
  SIGNALS_EM_MODE_METADATA,
  SIGNALS_EM_POLARIZATION_MODES
};

export const MAX_WAVES = 8;
export const DEFAULT_WAVE_COUNT = 6;
export const DEFAULT_SIGNAL_ORIGIN = { x: 0, y: 0, z: 0 };
export const DEFAULT_SIGNAL_DIRECTION = { x: 1, y: 0, z: 0 };
export const DEFAULT_SIGNAL_ROTATION = { x: 0, y: 0, z: 0 };
export const HELICAL_TOPOLOGICAL_CHARGE = 1;
export const OAM_CHARGE_MIN = -3;
export const OAM_CHARGE_MAX = 3;
export const DEFAULT_BEAM_WAIST = 6;
export const DOUBLE_SLIT_SCREEN_X = 0;
export const DOUBLE_SLIT_CENTERS = [-2.1, 2.1];
export const DOUBLE_SLIT_WIDTH = 1.1;
export const DOUBLE_SLIT_SCREEN_THICKNESS = 0.4;
export const APERTURE_SCREEN_DEPTH = 0.22;
export const DOUBLE_SLIT_DETECTOR_X = 7.2;
export const DOUBLE_SLIT_DETECTOR_SPAN = 16;
export const APERTURE_SCREEN_HEIGHT = 3.2;
export const DETECTOR_TRANSVERSE_SPAN = 16;
export const PINHOLE_RADIUS = 0.85;
export const SINGLE_SLIT_WIDTH = 3.6;
export const GRATING_SLIT_COUNT = 5;
export const GRATING_SLIT_SPACING = 1.6;
export const GRATING_SLIT_WIDTH = 0.55;
export const GRATING_SLIT_CENTERS = Array.from({ length: GRATING_SLIT_COUNT }, (_, index) => (index - (GRATING_SLIT_COUNT - 1) / 2) * GRATING_SLIT_SPACING);
export const TWO_SOURCE_CENTERS = [-2.1, 2.1];
export const DEFAULT_APERTURE_SETTINGS = {
  slitPosition: 0,
  slitWidthA: DOUBLE_SLIT_WIDTH,
  slitWidthB: DOUBLE_SLIT_WIDTH,
  slitWidthsLinked: true,
  slitCount: null,
  slitSpacing: null,
  slitWallMargin: 0,
  slitOpacity: 0.2,
  slitScreenPositionX: DOUBLE_SLIT_SCREEN_X,
  slitScreenPositionY: 0,
  slitScreenPositionZ: 0,
  slitScreenRotationX: 0,
  slitScreenRotationY: 0,
  slitScreenRotationZ: 0,
  detectorDistance: DOUBLE_SLIT_DETECTOR_X - DOUBLE_SLIT_SCREEN_X
};
export const POLARIZATION_MODES = ['Scalar', 'Transverse', 'Longitudinal', 'Electromagnetic', 'EM-Tensor-Gaussian', ...SIGNALS_EM_POLARIZATION_MODES];

export const PHASE_MODES = [
  'Standard',
  'Inverted',
  'Quadrature',
  'Standing',
  'Circular-Left',
  'Circular-Right',
  'Helical-Left',
  'Helical-Right'
];
export const WAVE_SIGNALS_MODELS = Object.freeze([
  Object.freeze({ value: 'segal-2026-fdtd', label: 'Signals: Segal 2026 Yee (D, B) Time-Reflection FDTD' }),
  Object.freeze({ value: 'ptc-floquet-k-gap', label: 'Signals: PTC Floquet k-Gap (time_crystals.rs)' })
]);
export const WIGNER_MECHANICS_QUANTITIES = Object.freeze(['position', 'momentum', 'rotation', 'shear']);
export const WIGNER_TRANSVERSE_INTEGRATION_RANGE = 2;
export const WIGNER_TRANSVERSE_INTEGRATION_INTERVALS = 8;
export const DETECTOR_PHASE_VALUE_TOLERANCE = 0.011;

export function filterWavesByPhase(waves, phaseMode = 'all', phaseValue = 0) {
  if (phaseMode === 'all') return waves;
  const target = Number(phaseValue) || 0;
  return waves.filter((wave) => {
    if (wave.phaseMode !== phaseMode) return false;
    const offset = Number(wave.phaseOffset) || 0;
    const difference = Math.atan2(Math.sin(offset - target), Math.cos(offset - target));
    return Math.abs(difference) <= DETECTOR_PHASE_VALUE_TOLERANCE;
  });
}

export const INTERFERENCE_MODES = {
  constructive: {
    label: 'Constructive interference',
    description: 'Displays the positive magnitude of every wave contribution.'
  },
  superposition: {
    label: 'Superposition',
    description: 'Adds signed wave amplitudes, preserving cancellation.'
  }
};

export const DEFAULT_INTERFERENCE_MODES = { constructive: false, superposition: true };

export const OCCLUSION_PRESETS = [
  { id: 'none', name: 'Open field', description: 'No occluding geometry; every sampled particle receives the field.' },
  { id: 'pinhole', name: 'Pinhole', description: 'A circular aperture in a transverse screen, sampled across both transverse dimensions.' },
  { id: 'single-slit', name: 'Single slit', description: 'One wider aperture for a single-slit transmission pattern.' },
  { id: 'double-slit', name: 'Double slit', description: 'Two separated apertures in an otherwise blocking screen.' },
  { id: 'diffraction-grating', name: 'Diffraction grating', description: 'Five coherent slits in a transverse screen.' },
  { id: 'sierpinski-carpet', name: 'Sierpinski carpet', description: 'A recursive fractal transmission mask across the downstream field.' },
  { id: 'unilluminable-room', name: 'Unilluminable room', description: 'A closed room region that remains outside the source field.' },
  { id: 'boulder', name: 'Boulder', description: 'A rounded obstacle with a widening downstream shadow.' }
];

export function normalizeInterferenceModes(value) {
  if (typeof value === 'string') {
    return { constructive: value === 'constructive', superposition: value === 'superposition' };
  }
  return {
    constructive: Boolean(value?.constructive),
    superposition: Boolean(value?.superposition)
  };
}

export function getOrbitalAngularMomentum(wave) {
  const fallback = wave.phaseMode === 'Helical-Right'
    ? -HELICAL_TOPOLOGICAL_CHARGE
    : wave.phaseMode === 'Helical-Left'
      ? HELICAL_TOPOLOGICAL_CHARGE
      : 0;
  const requested = Number(wave.orbitalAngularMomentum);
  const charge = Number.isFinite(requested) ? Math.round(requested) : fallback;
  return Math.max(OAM_CHARGE_MIN, Math.min(OAM_CHARGE_MAX, charge));
}

function cloneWave(wave) {
  const polarization = POLARIZATION_MODES.includes(wave.polarization) ? wave.polarization : 'Scalar';
  const hasEmParams = wave.emParams !== undefined || isSignalsEmPolarization(polarization);
  return {
    ...wave,
    origin: { ...DEFAULT_SIGNAL_ORIGIN, ...(wave.origin || {}) },
    direction: { ...DEFAULT_SIGNAL_DIRECTION, ...(wave.direction || {}) },
    rotation: { ...DEFAULT_SIGNAL_ROTATION, ...(wave.rotation || {}) },
    decayRate: Math.max(0, Number(wave.decayRate) || 0),
    beamWaist: Math.max(0.1, Number(wave.beamWaist) || DEFAULT_BEAM_WAIST),
    orbitalAngularMomentum: getOrbitalAngularMomentum(wave),
    polarization,
    ...(hasEmParams ? { emParams: normalizeEmParams(wave.emParams) } : {})
  };
}

export const DEFAULT_WAVES = [
  { wavelength: 3.8, amplitude: 0.85, phaseMode: 'Standard', phaseOffset: 0, phaseRate: 1, enabled: true },
  { wavelength: 4.4, amplitude: 0.3, phaseMode: 'Standing', phaseOffset: 1.4, phaseRate: 0.35, enabled: true },
  { wavelength: 6.8, amplitude: 0.25, phaseMode: 'Quadrature', phaseOffset: 0.3, phaseRate: 0.9, enabled: true },
  { wavelength: 3.2, amplitude: 0.2, phaseMode: 'Inverted', phaseOffset: 2.1, phaseRate: 0.6, enabled: true },
  { wavelength: 5.6, amplitude: 0.55, phaseMode: 'Circular-Left', phaseOffset: 0.8, phaseRate: 0.75, enabled: false },
  { wavelength: 7.2, amplitude: 0.38, phaseMode: 'Helical-Right', phaseOffset: -0.6, phaseRate: 0.5, enabled: false },
  { wavelength: 8.4, amplitude: 0.18, phaseMode: 'Circular-Right', phaseOffset: -1.2, phaseRate: 0.45, enabled: true },
  { wavelength: 5.1, amplitude: 0.15, phaseMode: 'Helical-Left', phaseOffset: 0.5, phaseRate: 0.7, enabled: true }
].map(cloneWave);

const WAVE_STATE_STORAGE_KEY = 'sqgsim-wave-states';

function waveState(name, description, waveCount, interferenceMode, waves) {
  return { name, description, waveCount, interferenceModes: normalizeInterferenceModes(interferenceMode), waves: waves.map(cloneWave) };
}

const SILENT_WAVE = cloneWave({ wavelength: 4, amplitude: 0, phaseMode: 'Standard', phaseOffset: 0, phaseRate: 0, decayRate: 0, enabled: false });
const SINGLE_TRAVELING = cloneWave({ wavelength: 4, amplitude: 0.9, phaseMode: 'Standard', phaseOffset: 0, phaseRate: 1, decayRate: 0, enabled: true });
const DOUBLE_SLIT_SOURCE = cloneWave({ wavelength: 1.5, amplitude: 0.95, phaseMode: 'Standard', phaseOffset: 0, phaseRate: 1, decayRate: 0, polarization: 'Electromagnetic', origin: { x: -8, y: 0, z: 0 }, direction: { x: 1, y: 0, z: 0 }, enabled: true });
const PINHOLE_SOURCE = cloneWave({ wavelength: 0.95, amplitude: 0.95, phaseMode: 'Standard', phaseOffset: 0, phaseRate: 1, decayRate: 0, polarization: 'Electromagnetic', origin: { x: -8, y: 0, z: 0 }, direction: { x: 1, y: 0, z: 0 }, enabled: true });
const SINGLE_SLIT_SOURCE = cloneWave({ wavelength: 1.5, amplitude: 0.95, phaseMode: 'Standard', phaseOffset: 0, phaseRate: 1, decayRate: 0, polarization: 'Electromagnetic', origin: { x: -8, y: 0, z: 0 }, direction: { x: 1, y: 0, z: 0 }, enabled: true });
const GRATING_SOURCE = cloneWave({ wavelength: 0.95, amplitude: 0.95, phaseMode: 'Standard', phaseOffset: 0, phaseRate: 1, decayRate: 0, polarization: 'Electromagnetic', origin: { x: -8, y: 0, z: 0 }, direction: { x: 1, y: 0, z: 0 }, enabled: true });
const TWO_SOURCE_WAVE = cloneWave({ wavelength: 1.5, amplitude: 0.95, phaseMode: 'Standard', phaseOffset: 0, phaseRate: 1, decayRate: 0, polarization: 'Electromagnetic', origin: { x: -8, y: 0, z: 0 }, direction: { x: 1, y: 0, z: 0 }, enabled: true });

function waveSlots(waves) {
  return Array.from({ length: MAX_WAVES }, (_, index) => cloneWave(waves[index] || SILENT_WAVE));
}

export const SIGNAL_SOURCE_PRESETS = [
  {
    id: 'continuous-wave-laser',
    name: 'Continuous-wave laser',
    description: 'A coherent traveling wave with a fixed source origin and forward propagation direction.',
    waveCount: 1,
    interferenceModes: { constructive: false, superposition: true },
    waves: waveSlots([{ wavelength: 3, amplitude: 0.95, phaseMode: 'Standard', phaseOffset: 0, phaseRate: 1, origin: { x: -8, y: 0, z: 0 }, direction: { x: 1, y: 0, z: 0 }, enabled: true }])
  },
  {
    id: 'continuous-wave-laser-helical-pair',
    name: 'Continuous-wave laser w/ Helical-L and Helical-R',
    description: 'A coherent carrier with matching left- and right-handed helical phase components.',
    waveCount: 3,
    interferenceModes: { constructive: false, superposition: true },
    waves: waveSlots([
      { wavelength: 3, amplitude: 0.8, phaseMode: 'Standard', phaseOffset: 0, phaseRate: 1, origin: { x: -8, y: 0, z: 0 }, direction: { x: 1, y: 0, z: 0 }, enabled: true },
      { wavelength: 3, amplitude: 0.55, phaseMode: 'Helical-Left', phaseOffset: 0, phaseRate: 1, origin: { x: -8, y: 0, z: 0 }, direction: { x: 1, y: 0, z: 0 }, enabled: true },
      { wavelength: 3, amplitude: 0.55, phaseMode: 'Helical-Right', phaseOffset: 0, phaseRate: 1, origin: { x: -8, y: 0, z: 0 }, direction: { x: 1, y: 0, z: 0 }, enabled: true }
    ])
  }
];

export const DEFAULT_WAVE_STATES = [
  waveState('Single traveling wave', 'Begin with one clean sinusoid: wavelength controls spacing, while phase rate moves the pattern.', 1, 'superposition', [SINGLE_TRAVELING, SILENT_WAVE, SILENT_WAVE, SILENT_WAVE, SILENT_WAVE, SILENT_WAVE, SILENT_WAVE, SILENT_WAVE]),
  waveState('Cancellation pair', 'Two equal waves with opposite phase cancel in superposition. Switch to constructive to reveal their magnitudes.', 2, 'superposition', [
    { ...SINGLE_TRAVELING },
    { ...SINGLE_TRAVELING, phaseMode: 'Inverted' },
    SILENT_WAVE, SILENT_WAVE, SILENT_WAVE, SILENT_WAVE, SILENT_WAVE, SILENT_WAVE
  ]),
  waveState('Constructive pair', 'Identical waves add together, making a taller field without changing the wavelength.', 2, 'constructive', [
    { ...SINGLE_TRAVELING, amplitude: 0.55 },
    { ...SINGLE_TRAVELING, amplitude: 0.55, phaseOffset: 0.15 },
    SILENT_WAVE, SILENT_WAVE, SILENT_WAVE, SILENT_WAVE, SILENT_WAVE, SILENT_WAVE
  ]),
  waveState('Standing wave', 'A standing wave keeps nodes in place while its antinodes oscillate in time.', 1, 'superposition', [
    { wavelength: 4.6, amplitude: 0.95, phaseMode: 'Standing', phaseOffset: 0, phaseRate: 1, enabled: true },
    SILENT_WAVE, SILENT_WAVE, SILENT_WAVE, SILENT_WAVE, SILENT_WAVE, SILENT_WAVE, SILENT_WAVE
  ]),
  waveState('Quadrature pair', 'A quarter-cycle phase shift places two waves in quadrature, a useful bridge toward circular motion.', 2, 'superposition', [
    { wavelength: 5.2, amplitude: 0.62, phaseMode: 'Standard', phaseOffset: 0, phaseRate: 0.8, enabled: true },
    { wavelength: 5.2, amplitude: 0.62, phaseMode: 'Quadrature', phaseOffset: 0, phaseRate: 0.8, enabled: true },
    SILENT_WAVE, SILENT_WAVE, SILENT_WAVE, SILENT_WAVE, SILENT_WAVE, SILENT_WAVE
  ]),
  waveState('Circular wave', 'A radial wave expands from the origin; left and right variants reverse the angular phase.', 1, 'superposition', [
    { wavelength: 4.8, amplitude: 0.9, phaseMode: 'Circular-Left', phaseOffset: 0, phaseRate: 0.65, enabled: true },
    SILENT_WAVE, SILENT_WAVE, SILENT_WAVE, SILENT_WAVE, SILENT_WAVE, SILENT_WAVE, SILENT_WAVE
  ]),
  waveState('Counter-rotating rings', 'Opposite circular modes interfere to expose angular phase and symmetry.', 2, 'superposition', [
    { wavelength: 5.8, amplitude: 0.56, phaseMode: 'Circular-Left', phaseOffset: 0, phaseRate: 0.55, enabled: true },
    { wavelength: 5.8, amplitude: 0.56, phaseMode: 'Circular-Right', phaseOffset: 0, phaseRate: 0.55, enabled: true },
    SILENT_WAVE, SILENT_WAVE, SILENT_WAVE, SILENT_WAVE, SILENT_WAVE, SILENT_WAVE
  ]),
  waveState('Helical pair', 'Opposite helical handedness twists the phase around the field instead of only translating it.', 2, 'superposition', [
    { wavelength: 4.4, amplitude: 0.54, phaseMode: 'Helical-Left', phaseOffset: 0, phaseRate: 0.7, enabled: true },
    { wavelength: 4.4, amplitude: 0.54, phaseMode: 'Helical-Right', phaseOffset: 0, phaseRate: 0.7, enabled: true },
    SILENT_WAVE, SILENT_WAVE, SILENT_WAVE, SILENT_WAVE, SILENT_WAVE, SILENT_WAVE
  ]),
  waveState('Double-slit experiment', 'A monochromatic transverse electromagnetic wave illuminates two finite apertures; the detector records coherent field intensity.', 1, 'superposition', [
    DOUBLE_SLIT_SOURCE, SILENT_WAVE, SILENT_WAVE, SILENT_WAVE, SILENT_WAVE, SILENT_WAVE, SILENT_WAVE, SILENT_WAVE
  ]),
  waveState('Single-slit experiment', 'A monochromatic transverse electromagnetic wave forms a single-slit diffraction envelope on the detector.', 1, 'superposition', [
    SINGLE_SLIT_SOURCE, SILENT_WAVE, SILENT_WAVE, SILENT_WAVE, SILENT_WAVE, SILENT_WAVE, SILENT_WAVE, SILENT_WAVE
  ]),
  waveState('Pinhole experiment', 'A coherent electromagnetic wave passes through a circular aperture and forms a two-dimensional diffraction pattern.', 1, 'superposition', [
    PINHOLE_SOURCE, SILENT_WAVE, SILENT_WAVE, SILENT_WAVE, SILENT_WAVE, SILENT_WAVE, SILENT_WAVE, SILENT_WAVE
  ]),
  waveState('Diffraction grating', 'Five coherent slits produce narrow principal maxima on the two-dimensional detector.', 1, 'superposition', [
    GRATING_SOURCE, SILENT_WAVE, SILENT_WAVE, SILENT_WAVE, SILENT_WAVE, SILENT_WAVE, SILENT_WAVE, SILENT_WAVE
  ]),
  waveState('Two coherent sources', 'Two in-phase point sources interfere without an intervening screen.', 1, 'superposition', [
    TWO_SOURCE_WAVE, SILENT_WAVE, SILENT_WAVE, SILENT_WAVE, SILENT_WAVE, SILENT_WAVE, SILENT_WAVE, SILENT_WAVE
  ]),
  waveState('Mixed phase field', 'A compact study set: traveling, standing, quadrature, and inverted contributions share one field.', DEFAULT_WAVE_COUNT, 'superposition', DEFAULT_WAVES)
];

export function cloneWaveState(state) {
  return {
    name: state.name,
    description: state.description || '',
    waveCount: Math.max(1, Math.min(MAX_WAVES, Number(state.waveCount) || 1)),
    interferenceModes: normalizeInterferenceModes(state.interferenceModes ?? state.interferenceMode ?? DEFAULT_INTERFERENCE_MODES),
    waves: Array.from({ length: MAX_WAVES }, (_, index) => cloneWave(state.waves?.[index] || SILENT_WAVE))
  };
}

export function readSavedWaveStates() {
  if (typeof localStorage === 'undefined') return {};
  try {
    const saved = JSON.parse(localStorage.getItem(WAVE_STATE_STORAGE_KEY) || '{}');
    return Object.fromEntries(Object.entries(saved).map(([name, state]) => [name, cloneWaveState({ ...state, name })]));
  } catch {
    return {};
  }
}

export function writeSavedWaveStates(states) {
  if (typeof localStorage === 'undefined') return;
  localStorage.setItem(WAVE_STATE_STORAGE_KEY, JSON.stringify(states));
}

function sierpinskiCarpetPass(x, z) {
  let cellX = Math.floor(Math.min(0.999999, Math.max(0, x / 9)) * 81);
  let cellZ = Math.floor(Math.min(0.999999, Math.max(0, (z + 9) / 18)) * 81);
  for (let level = 0; level < 4; level += 1) {
    if (cellX % 3 === 1 && cellZ % 3 === 1) return false;
    cellX = Math.floor(cellX / 3);
    cellZ = Math.floor(cellZ / 3);
  }
  return true;
}

export function calculateOcclusionTransmission(presetId, x, z, y = 0, apertureSettings = DEFAULT_APERTURE_SETTINGS) {
  const aperturePreset = ['pinhole', 'single-slit', 'double-slit', 'diffraction-grating'].includes(presetId);
  if (presetId === 'none') return 1;
  if (presetId === 'pinhole') {
    if (Math.abs(x - DOUBLE_SLIT_SCREEN_X) > DOUBLE_SLIT_SCREEN_THICKNESS / 2) return 1;
    return y ** 2 + z ** 2 <= PINHOLE_RADIUS ** 2 ? 1 : 0;
  }
  if (['single-slit', 'double-slit', 'diffraction-grating'].includes(presetId)) {
    const mode = presetId === 'diffraction-grating' ? 'grating' : presetId;
    const geometry = getSlitGeometry(mode, apertureSettings);
    const point = slitScreenWorldToLocal({ x, y, z }, apertureSettings);
    if (Math.abs(point.x) > DOUBLE_SLIT_SCREEN_THICKNESS / 2) return 1;
    if (Math.abs(point.y) > geometry.openingHeight / 2) return 0;
    return geometry.centers.some((center, index) => Math.abs(point.z - center) <= geometry.widths[index] / 2) ? 1 : 0;
  }
  if (!aperturePreset && x <= 0) return 1;
  if (presetId === 'sierpinski-carpet') return sierpinskiCarpetPass(x, z) ? 1 : 0;
  if (presetId === 'unilluminable-room') return x > 1.5 && x < 8.2 && Math.abs(z) < 4.2 ? 0 : 1;
  if (presetId === 'boulder') {
    const distanceFromBoulder = Math.hypot(x - 2.8, z);
    const shadowWidth = 1.8 + Math.max(0, x - 2.8) * 0.32;
    return distanceFromBoulder < 1.8 || (x > 2.8 && Math.abs(z) < shadowWidth) ? 0 : 1;
  }
  return 1;
}

export function normalizeApertureSettings(settings = {}) {
  const finiteValue = (value, fallback) => Number.isFinite(Number(value)) ? Number(value) : fallback;
  const optionalInteger = (value, minimum, maximum) => value === null || value === undefined
    ? null
    : Math.min(maximum, Math.max(minimum, Math.round(finiteValue(value, minimum))));
  const slitScreenPosition = {
    x: Math.min(9, Math.max(-9, finiteValue(settings.slitScreenPositionX, DEFAULT_APERTURE_SETTINGS.slitScreenPositionX))),
    y: Math.min(9, Math.max(-9, finiteValue(settings.slitScreenPositionY, DEFAULT_APERTURE_SETTINGS.slitScreenPositionY))),
    z: Math.min(9, Math.max(-9, finiteValue(settings.slitScreenPositionZ, DEFAULT_APERTURE_SETTINGS.slitScreenPositionZ)))
  };
  const detectorDistance = settings.detectorDistance === null || settings.detectorDistance === undefined
    ? detectorDistanceForSlitScreenPosition(slitScreenPosition)
    : Math.min(21, Math.max(0.5, finiteValue(settings.detectorDistance, DEFAULT_APERTURE_SETTINGS.detectorDistance)));
  return {
    slitPosition: Math.min(3, Math.max(-3, finiteValue(settings.slitPosition, DEFAULT_APERTURE_SETTINGS.slitPosition))),
    slitWidthA: Math.min(3.6, Math.max(0.2, finiteValue(settings.slitWidthA, DEFAULT_APERTURE_SETTINGS.slitWidthA))),
    slitWidthB: Math.min(3.6, Math.max(0.2, finiteValue(settings.slitWidthB, DEFAULT_APERTURE_SETTINGS.slitWidthB))),
    slitWidthsLinked: settings.slitWidthsLinked ?? DEFAULT_APERTURE_SETTINGS.slitWidthsLinked,
    slitCount: optionalInteger(settings.slitCount, 1, 12),
    slitSpacing: settings.slitSpacing === null || settings.slitSpacing === undefined
      ? null
      : Math.min(8, Math.max(0.5, finiteValue(settings.slitSpacing, 4.2))),
    slitWallMargin: Math.min(APERTURE_SCREEN_HEIGHT / 2 - 0.05, Math.max(0, finiteValue(settings.slitWallMargin, DEFAULT_APERTURE_SETTINGS.slitWallMargin))),
    slitOpacity: Math.min(1, Math.max(0, finiteValue(settings.slitOpacity, DEFAULT_APERTURE_SETTINGS.slitOpacity))),
    slitScreenPositionX: slitScreenPosition.x,
    slitScreenPositionY: slitScreenPosition.y,
    slitScreenPositionZ: slitScreenPosition.z,
    slitScreenRotationX: Math.min(Math.PI, Math.max(-Math.PI, finiteValue(settings.slitScreenRotationX, DEFAULT_APERTURE_SETTINGS.slitScreenRotationX))),
    slitScreenRotationY: Math.min(Math.PI, Math.max(-Math.PI, finiteValue(settings.slitScreenRotationY, DEFAULT_APERTURE_SETTINGS.slitScreenRotationY))),
    slitScreenRotationZ: Math.min(Math.PI, Math.max(-Math.PI, finiteValue(settings.slitScreenRotationZ, DEFAULT_APERTURE_SETTINGS.slitScreenRotationZ))),
    detectorDistance
  };
}

export function getSlitGeometry(experimentMode, apertureSettings = DEFAULT_APERTURE_SETTINGS) {
  const settings = normalizeApertureSettings(apertureSettings);
  if (!['single-slit', 'double-slit', 'grating'].includes(experimentMode)) {
    return { centers: [], widths: [] };
  }
  const defaultCount = experimentMode === 'single-slit' ? 1 : experimentMode === 'grating' ? GRATING_SLIT_COUNT : DOUBLE_SLIT_CENTERS.length;
  const defaultSpacing = experimentMode === 'grating' ? GRATING_SLIT_SPACING : Math.abs(DOUBLE_SLIT_CENTERS[1] - DOUBLE_SLIT_CENTERS[0]);
  const count = settings.slitCount ?? defaultCount;
  const spacing = settings.slitSpacing ?? defaultSpacing;
  const centers = Array.from({ length: count }, (_, index) => (index - (count - 1) / 2) * spacing);
  const maximumSlitWidth = Math.max(0.2, spacing - 0.1);
  const widths = centers.map((_, index) => {
    const requestedWidth = experimentMode === 'double-slit' && index === 1 && !settings.slitWidthsLinked
      ? settings.slitWidthB
      : settings.slitWidthA;
    return Math.min(requestedWidth, maximumSlitWidth);
  });
  return {
    centers: centers.map((center) => center + settings.slitPosition),
    widths,
    count,
    spacing,
    openingHeight: APERTURE_SCREEN_HEIGHT - settings.slitWallMargin * 2,
    wallMargin: settings.slitWallMargin,
    opacity: settings.slitOpacity,
    screenPosition: slitScreenPosition(settings),
    screenRotation: slitScreenRotation(settings),
    detectorDistance: settings.detectorDistance
  };
}

function rotateVector(vector, rotation) {
  const sinX = Math.sin(rotation.x);
  const cosX = Math.cos(rotation.x);
  const sinY = Math.sin(rotation.y);
  const cosY = Math.cos(rotation.y);
  const sinZ = Math.sin(rotation.z);
  const cosZ = Math.cos(rotation.z);
  const xRotated = vector.x;
  const yRotated = cosX * vector.y - sinX * vector.z;
  const zRotated = sinX * vector.y + cosX * vector.z;
  const xTurned = cosY * xRotated + sinY * zRotated;
  const yTurned = yRotated;
  const zTurned = -sinY * xRotated + cosY * zRotated;
  return {
    x: cosZ * xTurned - sinZ * yTurned,
    y: sinZ * xTurned + cosZ * yTurned,
    z: zTurned
  };
}

function slitScreenRotation(settings) {
  return {
    x: settings.slitScreenRotationX,
    y: settings.slitScreenRotationY,
    z: settings.slitScreenRotationZ
  };
}

function slitScreenPosition(settings) {
  return {
    x: settings.slitScreenPositionX,
    y: settings.slitScreenPositionY,
    z: settings.slitScreenPositionZ
  };
}

export function slitScreenLocalToWorld(point, apertureSettings = DEFAULT_APERTURE_SETTINGS) {
  const settings = normalizeApertureSettings(apertureSettings);
  const rotated = rotateVector(point, slitScreenRotation(settings));
  const position = slitScreenPosition(settings);
  return { x: position.x + rotated.x, y: position.y + rotated.y, z: position.z + rotated.z };
}

export function slitScreenWorldToLocal(point, apertureSettings = DEFAULT_APERTURE_SETTINGS) {
  const settings = normalizeApertureSettings(apertureSettings);
  const position = slitScreenPosition(settings);
  const relative = { x: point.x - position.x, y: point.y - position.y, z: point.z - position.z };
  const rotation = slitScreenRotation(settings);
  return {
    x: dot(relative, rotateVector({ x: 1, y: 0, z: 0 }, rotation)),
    y: dot(relative, rotateVector({ x: 0, y: 1, z: 0 }, rotation)),
    z: dot(relative, rotateVector({ x: 0, y: 0, z: 1 }, rotation))
  };
}

export function getSlitScreenPlane(apertureSettings = DEFAULT_APERTURE_SETTINGS) {
  const settings = normalizeApertureSettings(apertureSettings);
  return {
    position: slitScreenPosition(settings),
    normal: rotateVector({ x: 1, y: 0, z: 0 }, slitScreenRotation(settings))
  };
}

export function slitScreenPlaneDepth(plane, x, y, z) {
  return (x - plane.position.x) * plane.normal.x
    + (y - plane.position.y) * plane.normal.y
    + (z - plane.position.z) * plane.normal.z;
}

export function detectorDistanceForSlitScreenPosition(position) {
  return Math.hypot(
    DOUBLE_SLIT_DETECTOR_X - position.x,
    -position.y,
    -position.z
  );
}

function dot(left, right) {
  return left.x * right.x + left.y * right.y + left.z * right.z;
}

export function calculateWaveFrame(wave, x = 0, y = 0, z = 0) {
  const rawOrigin = { ...DEFAULT_SIGNAL_ORIGIN, ...(wave.origin || {}) };
  const origin = { x: Number(rawOrigin.x) || 0, y: Number(rawOrigin.y) || 0, z: Number(rawOrigin.z) || 0 };
  const rawDirection = { ...DEFAULT_SIGNAL_DIRECTION, ...(wave.direction || {}) };
  const numericDirection = { x: Number(rawDirection.x) || 0, y: Number(rawDirection.y) || 0, z: Number(rawDirection.z) || 0 };
  const directionLength = Math.hypot(numericDirection.x, numericDirection.y, numericDirection.z);
  const direction = directionLength > 0 ? {
    x: numericDirection.x / directionLength,
    y: numericDirection.y / directionLength,
    z: numericDirection.z / directionLength
  } : DEFAULT_SIGNAL_DIRECTION;
  const reference = Math.abs(direction.y) < 0.95 ? { x: 0, y: 1, z: 0 } : { x: 0, y: 0, z: 1 };
  const referenceProjection = reference.x * direction.x + reference.y * direction.y + reference.z * direction.z;
  const upRaw = {
    x: reference.x - referenceProjection * direction.x,
    y: reference.y - referenceProjection * direction.y,
    z: reference.z - referenceProjection * direction.z
  };
  const upLength = Math.hypot(upRaw.x, upRaw.y, upRaw.z) || 1;
  const up = { x: upRaw.x / upLength, y: upRaw.y / upLength, z: upRaw.z / upLength };
  const side = {
    x: direction.y * up.z - direction.z * up.y,
    y: direction.z * up.x - direction.x * up.z,
    z: direction.x * up.y - direction.y * up.x
  };
  const rawRotation = { ...DEFAULT_SIGNAL_ROTATION, ...(wave.rotation || {}) };
  const rotation = {
    x: Number(rawRotation.x) || 0,
    y: Number(rawRotation.y) || 0,
    z: Number(rawRotation.z) || 0
  };
  const rotatedDirection = rotateVector(direction, rotation);
  const rotatedUp = rotateVector(up, rotation);
  const rotatedSide = rotateVector(side, rotation);
  const relative = { x: x - origin.x, y: y - origin.y, z: z - origin.z };
  const longitudinal = dot(relative, rotatedDirection);
  const upCoordinate = dot(relative, rotatedUp);
  const sideCoordinate = dot(relative, rotatedSide);
  return {
    origin,
    longitudinal,
    transverseRadius: Math.hypot(upCoordinate, sideCoordinate),
    angle: Math.atan2(sideCoordinate, upCoordinate),
    direction: rotatedDirection,
    transverse: rotatedUp,
    side: rotatedSide
  };
}

function calculateHelicalPhase(wave, travel, angle) {
  return travel + getOrbitalAngularMomentum(wave) * angle;
}

export function calculateWaveOrbitalPhase(waves, x, z, time, y = 0) {
  let real = 0;
  let imaginary = 0;
  for (let index = 0; index < Math.min(waves.length, MAX_WAVES); index += 1) {
    const wave = waves[index];
    if (wave.enabled === false || (wave.polarization !== 'EM-Tensor-Gaussian' && !isSignalsEmPolarization(wave.polarization))) continue;
    if (wave.phaseMode !== 'Helical-Left' && wave.phaseMode !== 'Helical-Right') continue;
    const wavelength = Math.max(0.1, Number(wave.wavelength) || 0.1);
    const waveNumber = (Math.PI * 2) / wavelength;
    const temporalPhase = time * (Number(wave.phaseRate) || 0);
    const frame = calculateWaveFrame(wave, x, y, z);
    const travel = waveNumber * frame.longitudinal - temporalPhase + (Number(wave.phaseOffset) || 0);
    const gaussian = Math.exp(-(frame.transverseRadius * frame.transverseRadius) / (2 * Math.max(0.1, Number(wave.beamWaist) || DEFAULT_BEAM_WAIST) ** 2));
    const amplitude = (Number(wave.amplitude) || 0) * calculateWaveEnvelope(wave, frame.longitudinal) * gaussian;
    const phase = calculateHelicalPhase(wave, travel, frame.angle);
    real += amplitude * Math.cos(phase);
    imaginary += amplitude * Math.sin(phase);
  }
  return Math.hypot(real, imaginary) > 0 ? Math.atan2(imaginary, real) : null;
}

export function calculateWaveEnvelope(wave, longitudinal) {
  const decayRate = Math.max(0, Number(wave.decayRate) || 0);
  return Math.exp(-decayRate * Math.max(0, longitudinal));
}

export function calculateWaveSample(wave, x, z, time, y = 0) {
  const wavelength = Math.max(0.1, Number(wave.wavelength) || 0.1);
  const phase = Number(wave.phaseOffset) || 0;
  const rate = Number(wave.phaseRate) || 0;
  const waveNumber = (Math.PI * 2) / wavelength;
  const temporalPhase = time * rate;
  const { longitudinal, transverseRadius, angle } = calculateWaveFrame(wave, x, y, z);
  const travel = waveNumber * longitudinal - temporalPhase + phase;
  const envelope = calculateWaveEnvelope(wave, longitudinal);

  switch (wave.phaseMode) {
    case 'Inverted':
      return -Math.sin(travel) * envelope;
    case 'Quadrature':
      return Math.cos(travel) * envelope;
    case 'Standing':
      return Math.sin(waveNumber * longitudinal + phase) * Math.cos(temporalPhase) * envelope;
    case 'Circular-Left':
      return Math.sin(waveNumber * transverseRadius - temporalPhase + phase + angle) * envelope;
    case 'Circular-Right':
      return Math.sin(waveNumber * transverseRadius - temporalPhase + phase - angle) * envelope;
    case 'Helical-Left':
    case 'Helical-Right':
      return Math.sin(calculateHelicalPhase(wave, travel, angle)) * envelope;
    case 'Standard':
    default:
      return Math.sin(travel) * envelope;
  }
}

function complexWaveField(waves, x, y, z, time) {
  let real = 0;
  let imaginary = 0;
  let weightedWaveNumber = 0;
  let referenceWeight = 0;
  for (const wave of waves) {
    if (wave.enabled === false) continue;
    const wavelength = Math.max(0.1, Number(wave.wavelength) || 0.1);
    const waveNumber = (Math.PI * 2) / wavelength;
    const phaseRate = Number(wave.phaseRate) || 0;
    const phaseOffset = Number(wave.phaseOffset) || 0;
    const frame = calculateWaveFrame(wave, x, y, z);
    const amplitude = (Number(wave.amplitude) || 0) * calculateWaveEnvelope(wave, frame.longitudinal);
    let phase = waveNumber * frame.longitudinal - phaseRate * time + phaseOffset;
    if (wave.phaseMode === 'Standing') {
      real += amplitude * Math.sin(waveNumber * frame.longitudinal + phaseOffset) * Math.cos(phaseRate * time);
      continue;
    }
    if (wave.phaseMode === 'Inverted') phase += Math.PI;
    else if (wave.phaseMode === 'Quadrature') phase += Math.PI / 2;
    else if (wave.phaseMode === 'Circular-Left') phase = waveNumber * frame.transverseRadius - phaseRate * time + phaseOffset + frame.angle;
    else if (wave.phaseMode === 'Circular-Right') phase = waveNumber * frame.transverseRadius - phaseRate * time + phaseOffset - frame.angle;
    else if (wave.phaseMode === 'Helical-Left' || wave.phaseMode === 'Helical-Right') phase += getOrbitalAngularMomentum(wave) * frame.angle;
    const beamWeight = wave.polarization === 'Scalar'
      ? 1
      : Math.exp(-(frame.transverseRadius ** 2) / (2 * Math.max(0.1, Number(wave.beamWaist) || DEFAULT_BEAM_WAIST) ** 2));
    const weightedAmplitude = amplitude * beamWeight;
    real += weightedAmplitude * Math.cos(phase);
    imaginary += weightedAmplitude * Math.sin(phase);
    const weight = Math.abs(weightedAmplitude);
    weightedWaveNumber += weight * waveNumber;
    referenceWeight += weight;
  }
  return { real, imaginary, referenceWaveNumber: referenceWeight > 0 ? weightedWaveNumber / referenceWeight : 1 };
}

const packedFieldCache = new WeakMap();

export function packApertureEmitters(emitters) {
  const count = Array.isArray(emitters) ? emitters.length : 0;
  const x = new Float64Array(count);
  const y = new Float64Array(count);
  const z = new Float64Array(count);
  const waveNumber = new Float64Array(count);
  const phaseRate = new Float64Array(count);
  const phase = new Float64Array(count);
  const amplitude = new Float64Array(count);
  const tx = new Float64Array(count);
  const ty = new Float64Array(count);
  const tz = new Float64Array(count);
  const sx = new Float64Array(count);
  const sy = new Float64Array(count);
  const sz = new Float64Array(count);
  const longitudinalFraction = new Float64Array(count);
  const sourcePolarizationMag = new Float64Array(count);
  const circularHandedness = new Float64Array(count);
  let totalAmplitude = 0;
  let maxWaveNumber = 0;
  let hasLongitudinal = false;
  let hasCircular = false;
  for (let i = 0; i < count; i += 1) {
    const e = emitters[i];
    x[i] = e.x ?? DOUBLE_SLIT_SCREEN_X;
    y[i] = e.y;
    z[i] = e.z;
    const k = e.waveNumber;
    waveNumber[i] = k;
    if (k > maxWaveNumber) maxWaveNumber = k;
    phaseRate[i] = e.phaseRate;
    phase[i] = e.phase;
    const amp = e.amplitude;
    amplitude[i] = amp;
    totalAmplitude += Math.abs(amp);
    const etx = e.transverse.x;
    const ety = e.transverse.y;
    const etz = e.transverse.z;
    tx[i] = etx;
    ty[i] = ety;
    tz[i] = etz;
    sx[i] = e.side.x;
    sy[i] = e.side.y;
    sz[i] = e.side.z;
    const lf = Math.min(1, Math.max(0, Number(e.longitudinalFraction) || 0));
    longitudinalFraction[i] = lf;
    if (lf > 0) {
      hasLongitudinal = true;
      sourcePolarizationMag[i] = Math.hypot(etx, ety, etz);
    }
    const ch = Number(e.circularHandedness) || 0;
    circularHandedness[i] = ch;
    if (ch !== 0) hasCircular = true;
  }
  return {
    count,
    totalAmplitude,
    maxWaveNumber,
    hasLongitudinal,
    hasCircular,
    x,
    y,
    z,
    waveNumber,
    phaseRate,
    phase,
    amplitude,
    tx,
    ty,
    tz,
    sx,
    sy,
    sz,
    longitudinalFraction,
    sourcePolarizationMag,
    circularHandedness
  };
}

function getPackedApertureEmitters(preparedField) {
  if (!preparedField) return null;
  if (preparedField.packed) return preparedField.packed;
  const emitters = preparedField.emitters;
  if (!Array.isArray(emitters) || emitters.length === 0) return null;
  let packed = packedFieldCache.get(emitters);
  if (!packed) {
    packed = packApertureEmitters(emitters);
    packedFieldCache.set(emitters, packed);
  }
  return packed;
}

export function getApertureTotalAmplitude(preparedField) {
  const packed = getPackedApertureEmitters(preparedField);
  return packed ? packed.totalAmplitude : 0;
}

function apertureComplexWaveFieldPacked(packed, x, y, z, time, out, includeDerivative = true) {
  const { count, hasLongitudinal, x: ex, y: ey, z: ez, waveNumber, phaseRate, phase: ephase, amplitude: eamp, tx, ty, tz, sx, sy, sz, longitudinalFraction, sourcePolarizationMag } = packed;
  let real = 0;
  let imaginary = 0;
  let derivativeReal = 0;
  let derivativeImaginary = 0;
  let weightedWaveNumber = 0;
  let referenceWeight = 0;
  for (let i = 0; i < count; i += 1) {
    const offsetX = x - ex[i];
    const offsetY = y - ey[i];
    const offsetZ = z - ez[i];
    const distSq = offsetX * offsetX + offsetY * offsetY + offsetZ * offsetZ;
    const distance = distSq > 1e-12 ? Math.sqrt(distSq) : 1e-6;
    const invDist = 1 / distance;
    const directionX = offsetX * invDist;
    const directionY = offsetY * invDist;
    const directionZ = offsetZ * invDist;
    const etx = tx[i];
    const ety = ty[i];
    const etz = tz[i];
    const transverseAlongRay = etx * directionX + ety * directionY + etz * directionZ;
    let polarizationX = etx - transverseAlongRay * directionX;
    let polarizationY = ety - transverseAlongRay * directionY;
    let polarizationZ = etz - transverseAlongRay * directionZ;
    let polarizationLength = Math.sqrt(polarizationX * polarizationX + polarizationY * polarizationY + polarizationZ * polarizationZ);
    if (polarizationLength < 1e-6) {
      const esx = sx[i];
      const esy = sy[i];
      const esz = sz[i];
      const sideAlongRay = esx * directionX + esy * directionY + esz * directionZ;
      polarizationX = esx - sideAlongRay * directionX;
      polarizationY = esy - sideAlongRay * directionY;
      polarizationZ = esz - sideAlongRay * directionZ;
      polarizationLength = Math.sqrt(polarizationX * polarizationX + polarizationY * polarizationY + polarizationZ * polarizationZ);
    }
    if (hasLongitudinal) {
      const lf = longitudinalFraction[i];
      if (lf > 0) {
        const srcMag = sourcePolarizationMag[i];
        polarizationX = polarizationX * (1 - lf) + directionX * srcMag * lf;
        polarizationY = polarizationY * (1 - lf) + directionY * srcMag * lf;
        polarizationZ = polarizationZ * (1 - lf) + directionZ * srcMag * lf;
        polarizationLength = Math.sqrt(polarizationX * polarizationX + polarizationY * polarizationY + polarizationZ * polarizationZ);
      }
    }
    const k = waveNumber[i];
    const amp = eamp[i] * polarizationLength * invDist;
    const ph = k * distance + ephase[i] - phaseRate[i] * time;
    const cosine = Math.cos(ph);
    const sine = Math.sin(ph);
    real += amp * cosine;
    imaginary += amp * sine;
    if (includeDerivative) {
      const amplitudeDerivative = -amp * directionX * invDist;
      const phaseDerivative = k * directionX;
      derivativeReal += amplitudeDerivative * cosine - amp * sine * phaseDerivative;
      derivativeImaginary += amplitudeDerivative * sine + amp * cosine * phaseDerivative;
      const weight = amp >= 0 ? amp : -amp;
      weightedWaveNumber += weight * k;
      referenceWeight += weight;
    }
  }
  out.real = real;
  out.imaginary = imaginary;
  if (includeDerivative) {
    out.derivativeReal = derivativeReal;
    out.derivativeImaginary = derivativeImaginary;
    out.referenceWaveNumber = referenceWeight > 0 ? weightedWaveNumber / referenceWeight : 1;
  }
  return out;
}

function apertureComplexWaveField(emitters, x, y, z, time) {
  let packed = packedFieldCache.get(emitters);
  if (!packed) {
    packed = packApertureEmitters(emitters);
    packedFieldCache.set(emitters, packed);
  }
  return apertureComplexWaveFieldPacked(packed, x, y, z, time, {
    real: 0,
    imaginary: 0,
    derivativeReal: 0,
    derivativeImaginary: 0,
    referenceWaveNumber: 1
  }, true);
}

function sampleComplexWaveField(waves, x, y, z, time, apertureField) {
  const packed = getPackedApertureEmitters(apertureField);
  return packed
    ? apertureComplexWaveFieldPacked(packed, x, y, z, time, { real: 0, imaginary: 0, derivativeReal: 0, derivativeImaginary: 0, referenceWaveNumber: 1 }, true)
    : complexWaveField(waves, x, y, z, time);
}

export function sampleWignerMechanics(waves, x, y, z, time, apertureField = null, quantities = WIGNER_MECHANICS_QUANTITIES) {
  const requested = new Set(quantities.filter((quantity) => WIGNER_MECHANICS_QUANTITIES.includes(quantity)));
  const position = { x, y, z };
  const activeOamStates = waves.slice(0, MAX_WAVES).flatMap((wave, index) => (
    wave.enabled !== false && (wave.phaseMode === 'Helical-Left' || wave.phaseMode === 'Helical-Right')
      ? [{ index: index + 1, charge: getOrbitalAngularMomentum(wave), phaseMode: wave.phaseMode }]
      : []
  ));
  if (requested.size === 0) return { position: null, momentum: null, rotation: null, shear: null, density: 0, oamStates: activeOamStates };

  const step = 0.002;
  const point = { x, y, z };
  const center = sampleComplexWaveField(waves, x, y, z, time, apertureField);
  const density = center.real ** 2 + center.imaginary ** 2;
  const result = {
    position: requested.has('position') ? position : null,
    momentum: null,
    rotation: null,
    shear: null,
    density,
    oamStates: activeOamStates
  };
  if (!(requested.has('momentum') || requested.has('rotation') || requested.has('shear')) || density < 1e-12) return result;

  const axes = ['x', 'y', 'z'];
  const firstDerivatives = axes.map((axis) => {
    const ahead = sampleComplexWaveField(waves, x + (axis === 'x' ? step : 0), y + (axis === 'y' ? step : 0), z + (axis === 'z' ? step : 0), time, apertureField);
    const behind = sampleComplexWaveField(waves, x - (axis === 'x' ? step : 0), y - (axis === 'y' ? step : 0), z - (axis === 'z' ? step : 0), time, apertureField);
    return {
      real: (ahead.real - behind.real) / (2 * step),
      imaginary: (ahead.imaginary - behind.imaginary) / (2 * step)
    };
  });
  const momentum = firstDerivatives.map(({ real, imaginary }) => (
    (center.real * imaginary - center.imaginary * real) / density
  ));
  if (requested.has('momentum')) result.momentum = { x: momentum[0], y: momentum[1], z: momentum[2] };
  if (requested.has('rotation')) {
    result.rotation = {
      x: y * momentum[2] - z * momentum[1],
      y: z * momentum[0] - x * momentum[2],
      z: x * momentum[1] - y * momentum[0]
    };
  }
  if (!requested.has('shear')) return result;

  const hessian = Array.from({ length: 3 }, () => Array(3));
  for (let firstAxis = 0; firstAxis < 3; firstAxis += 1) {
    const axis = axes[firstAxis];
    const ahead = sampleComplexWaveField(waves, x + (axis === 'x' ? step : 0), y + (axis === 'y' ? step : 0), z + (axis === 'z' ? step : 0), time, apertureField);
    const behind = sampleComplexWaveField(waves, x - (axis === 'x' ? step : 0), y - (axis === 'y' ? step : 0), z - (axis === 'z' ? step : 0), time, apertureField);
    hessian[firstAxis][firstAxis] = {
      real: (ahead.real - 2 * center.real + behind.real) / step ** 2,
      imaginary: (ahead.imaginary - 2 * center.imaginary + behind.imaginary) / step ** 2
    };
    for (let secondAxis = firstAxis + 1; secondAxis < 3; secondAxis += 1) {
      const other = axes[secondAxis];
      const samples = [
        [1, 1], [1, -1], [-1, 1], [-1, -1]
      ].map(([firstSign, secondSign]) => sampleComplexWaveField(
        waves,
        x + (axis === 'x' ? firstSign * step : 0),
        y + (axis === 'y' ? firstSign * step : other === 'y' ? secondSign * step : 0),
        z + (other === 'z' ? secondSign * step : 0),
        time,
        apertureField
      ));
      const crossDerivative = {
        real: (samples[0].real - samples[1].real - samples[2].real + samples[3].real) / (4 * step ** 2),
        imaginary: (samples[0].imaginary - samples[1].imaginary - samples[2].imaginary + samples[3].imaginary) / (4 * step ** 2)
      };
      hessian[firstAxis][secondAxis] = crossDerivative;
      hessian[secondAxis][firstAxis] = crossDerivative;
    }
  }
  const densityGradient = firstDerivatives.map(({ real, imaginary }) => 2 * (center.real * real + center.imaginary * imaginary));
  const momentumGradient = firstDerivatives.map((derivative, axis) => firstDerivatives.map((componentDerivative, component) => (
    (derivative.real * componentDerivative.imaginary + center.real * hessian[axis][component].imaginary
      - derivative.imaginary * componentDerivative.real - center.imaginary * hessian[axis][component].real) / density
      - momentum[component] * densityGradient[axis] / density
  )));
  result.shear = {
    xx: momentumGradient[0][0],
    yy: momentumGradient[1][1],
    zz: momentumGradient[2][2],
    xy: (momentumGradient[0][1] + momentumGradient[1][0]) / 2,
    xz: (momentumGradient[0][2] + momentumGradient[2][0]) / 2,
    yz: (momentumGradient[1][2] + momentumGradient[2][1]) / 2
  };
  return result;
}

const _wignerPlusScratch = { real: 0, imaginary: 0, derivativeReal: 0, derivativeImaginary: 0, referenceWaveNumber: 1 };
const _wignerMinusScratch = { real: 0, imaginary: 0, derivativeReal: 0, derivativeImaginary: 0, referenceWaveNumber: 1 };

export function sampleTransverseWignerFunction(waves, x, y, z, time, apertureField = null, transverseMomentum = 0) {
  const intervals = WIGNER_TRANSVERSE_INTEGRATION_INTERVALS;
  const step = WIGNER_TRANSVERSE_INTEGRATION_RANGE / intervals;
  const twiceMomentum = 2 * (Number(transverseMomentum) || 0);
  const packed = getPackedApertureEmitters(apertureField);
  let integral = 0;
  for (let index = 0; index <= intervals; index += 1) {
    const offset = index * step;
    const plus = packed
      ? apertureComplexWaveFieldPacked(packed, x, y + offset, z, time, _wignerPlusScratch, false)
      : complexWaveField(waves, x, y + offset, z, time);
    const minus = index === 0
      ? plus
      : packed
        ? apertureComplexWaveFieldPacked(packed, x, y - offset, z, time, _wignerMinusScratch, false)
        : complexWaveField(waves, x, y - offset, z, time);
    const productReal = plus.real * minus.real + plus.imaginary * minus.imaginary;
    const productImaginary = plus.real * minus.imaginary - plus.imaginary * minus.real;
    const phase = twiceMomentum * offset;
    const integrand = phase === 0 ? productReal : productReal * Math.cos(phase) - productImaginary * Math.sin(phase);
    const simpsonWeight = index === 0 || index === intervals ? 1 : index % 2 === 0 ? 2 : 4;
    integral += simpsonWeight * integrand;
  }
  return (2 * step / (3 * Math.PI)) * integral;
}

function catmullRom1D(array, maxIndex, f) {
  const idx = Math.floor(f);
  const t = f - idx;
  const i0 = Math.max(0, Math.min(maxIndex, idx - 1));
  const i1 = Math.max(0, Math.min(maxIndex, idx));
  const i2 = Math.max(0, Math.min(maxIndex, idx + 1));
  const i3 = Math.max(0, Math.min(maxIndex, idx + 2));
  const p0 = array[i0];
  const p1 = array[i1];
  const p2 = array[i2];
  const p3 = array[i3];
  const t2 = t * t;
  const t3 = t2 * t;
  return 0.5 * (
    (2 * p1)
    + (-p0 + p2) * t
    + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2
    + (-p0 + 3 * p1 - 3 * p2 + p3) * t3
  );
}

/**
 * Evaluates the transverse Wigner slice W(y, z, p_y = 0) across an entire
 * resolution x resolution detector grid using a vertically padded 1D complex
 * wave-field cache per z-column and 4-tap Catmull-Rom interpolation.
 *
 * Matches sampleTransverseWignerFunction (8-interval Simpson over [-2, +2])
 * while cutting emitter evaluations by ~6x-12x for typical detector resolutions.
 */
export function computeTransverseWignerGrid(waves, apertureField, x, span, resolution, time, outValues = null, scratch = null) {
  const pixelCount = resolution * resolution;
  const values = outValues && outValues.length >= pixelCount ? outValues : new Float64Array(pixelCount);
  const packed = getPackedApertureEmitters(apertureField);
  const intervals = WIGNER_TRANSVERSE_INTEGRATION_INTERVALS;
  const step = WIGNER_TRANSVERSE_INTEGRATION_RANGE / intervals;
  const factor = (2 * step) / (3 * Math.PI);
  const halfSpan = span * 0.5;
  const paddedHalfSpan = halfSpan + WIGNER_TRANSVERSE_INTEGRATION_RANGE;

  // Choose table spacing that divides `step = 0.25` and resolves the highest waveNumber
  // (at least 16 samples per wavelength, capped so the table stays cache-friendly).
  const maxK = packed?.maxWaveNumber ?? 0;
  const targetSub = maxK > 0 ? Math.min(8, Math.max(2, Math.ceil((maxK * step) / (Math.PI / 8)))) : 2;
  const gridStep = step / targetSub;
  // Add 1 extra guard sample on each end so Catmull-Rom never clamps within the Simpson window.
  const padSamples = Math.ceil(WIGNER_TRANSVERSE_INTEGRATION_RANGE / gridStep) + 1;
  const coreSpanSamples = Math.round(span / gridStep);
  const sampleCount = coreSpanSamples + 2 * padSamples + 1;
  const yStart = -halfSpan - padSamples * gridStep;
  const maxIdx = sampleCount - 1;
  const invGridStep = 1 / gridStep;

  let colReal = scratch?.colReal;
  let colImag = scratch?.colImag;
  if (!colReal || colReal.length < sampleCount) {
    colReal = new Float64Array(sampleCount);
    colImag = new Float64Array(sampleCount);
    if (scratch) {
      scratch.colReal = colReal;
      scratch.colImag = colImag;
    }
  }
  const offsetSteps = scratch?.offsetSteps ?? new Int32Array(intervals + 1);
  for (let i = 0; i <= intervals; i += 1) {
    offsetSteps[i] = i * targetSub;
  }
  const simpsonWeights = scratch?.simpsonWeights ?? new Float64Array(intervals + 1);
  for (let i = 0; i <= intervals; i += 1) {
    simpsonWeights[i] = i === 0 || i === intervals ? 1 : i % 2 === 0 ? 2 : 4;
  }
  if (scratch) {
    scratch.offsetSteps = offsetSteps;
    scratch.simpsonWeights = simpsonWeights;
  }

  for (let zBin = 0; zBin < resolution; zBin += 1) {
    const z = ((zBin + 0.5) / resolution - 0.5) * span;
    if (packed) {
      for (let s = 0; s < sampleCount; s += 1) {
        const y = yStart + s * gridStep;
        apertureComplexWaveFieldPacked(packed, x, y, z, time, _wignerPlusScratch, false);
        colReal[s] = _wignerPlusScratch.real;
        colImag[s] = _wignerPlusScratch.imaginary;
      }
    } else {
      for (let s = 0; s < sampleCount; s += 1) {
        const y = yStart + s * gridStep;
        const sample = complexWaveField(waves, x, y, z, time);
        colReal[s] = sample.real;
        colImag[s] = sample.imaginary;
      }
    }

    for (let yBin = 0; yBin < resolution; yBin += 1) {
      const y = ((yBin + 0.5) / resolution - 0.5) * span;
      const fCenter = (y - yStart) * invGridStep;
      // Check if fCenter is close to an integer grid point (avoids Catmull-Rom overhead when aligned).
      const nearest = Math.round(fCenter);
      let integral = 0;
      if (Math.abs(fCenter - nearest) < 1e-10) {
        const re0 = colReal[nearest];
        const im0 = colImag[nearest];
        integral = re0 * re0 + im0 * im0;
        for (let i = 1; i <= intervals; i += 1) {
          const shift = offsetSteps[i];
          const ip = nearest + shift;
          const im = nearest - shift;
          integral += simpsonWeights[i] * (colReal[ip] * colReal[im] + colImag[ip] * colImag[im]);
        }
      } else {
        const re0 = catmullRom1D(colReal, maxIdx, fCenter);
        const im0 = catmullRom1D(colImag, maxIdx, fCenter);
        integral = re0 * re0 + im0 * im0;
        for (let i = 1; i <= intervals; i += 1) {
          const shift = offsetSteps[i];
          const rep = catmullRom1D(colReal, maxIdx, fCenter + shift);
          const imp = catmullRom1D(colImag, maxIdx, fCenter + shift);
          const rem = catmullRom1D(colReal, maxIdx, fCenter - shift);
          const imm = catmullRom1D(colImag, maxIdx, fCenter - shift);
          integral += simpsonWeights[i] * (rep * rem + imp * imm);
        }
      }
      values[yBin * resolution + zBin] = factor * integral;
    }
  }
  // Keep paddedHalfSpan referenced only conceptually; return values array.
  void paddedHalfSpan;
  return values;
}

export function samplePilotWaveCurrent(waves, x, y, z, time, apertureField = null) {
  let field;
  const packed = getPackedApertureEmitters(apertureField);
  if (packed) {
    field = apertureComplexWaveFieldPacked(packed, x, y, z, time, _wignerPlusScratch, true);
  } else {
    const step = 0.001;
    const center = complexWaveField(waves, x, y, z, time);
    const ahead = complexWaveField(waves, x + step, y, z, time);
    const behind = complexWaveField(waves, x - step, y, z, time);
    field = {
      ...center,
      derivativeReal: (ahead.real - behind.real) / (2 * step),
      derivativeImaginary: (ahead.imaginary - behind.imaginary) / (2 * step)
    };
  }
  const density = field.real ** 2 + field.imaginary ** 2;
  const currentX = field.real * field.derivativeImaginary - field.imaginary * field.derivativeReal;
  return {
    density,
    currentX,
    forwardFlux: Math.max(0, currentX) / Math.max(field.referenceWaveNumber, 1e-6)
  };
}

function scaleVector(vector, scale) {
  return { x: vector.x * scale, y: vector.y * scale, z: vector.z * scale };
}

function addVectors(left, right) {
  return { x: left.x + right.x, y: left.y + right.y, z: left.z + right.z };
}

function cross(left, right) {
  return {
    x: left.y * right.z - left.z * right.y,
    y: left.z * right.x - left.x * right.z,
    z: left.x * right.y - left.y * right.x
  };
}

export function calculateElectromagneticField(wave, x, z, time, y = 0, includeTensor = true, includeMagnetic = includeTensor) {
  const wavelength = Math.max(0.1, Number(wave.wavelength) || 0.1);
  const phase = Number(wave.phaseOffset) || 0;
  const rate = Number(wave.phaseRate) || 0;
  const waveNumber = (Math.PI * 2) / wavelength;
  const temporalPhase = time * rate;
  const frame = calculateWaveFrame(wave, x, y, z);
  const travel = waveNumber * frame.longitudinal - temporalPhase + phase;
  const envelope = calculateWaveEnvelope(wave, frame.longitudinal);
  const beamWaist = Math.max(0.1, Number(wave.beamWaist) || DEFAULT_BEAM_WAIST);
  const gaussian = Math.exp(-(frame.transverseRadius * frame.transverseRadius) / (2 * beamWaist * beamWaist));
  const handedness = wave.phaseMode === 'Helical-Right' || wave.phaseMode === 'Circular-Right' ? -1 : 1;
  const vortexPhase = wave.phaseMode === 'Helical-Left' || wave.phaseMode === 'Helical-Right'
    ? calculateHelicalPhase(wave, travel, frame.angle)
    : travel;
  const carrier = wave.phaseMode === 'Quadrature'
    ? Math.cos(vortexPhase)
    : wave.phaseMode === 'Inverted'
      ? -Math.sin(vortexPhase)
      : wave.phaseMode === 'Standing'
        ? Math.sin(waveNumber * frame.longitudinal + phase) * Math.cos(temporalPhase)
        : Math.sin(vortexPhase);
  const magnitude = (Number(wave.amplitude) || 0) * envelope * gaussian;
  const circular = wave.phaseMode === 'Circular-Left'
    || wave.phaseMode === 'Circular-Right'
    || wave.phaseMode === 'Helical-Left'
    || wave.phaseMode === 'Helical-Right';
  let electric = circular
    ? scaleVector(addVectors(scaleVector(frame.transverse, Math.cos(vortexPhase)), scaleVector(frame.side, handedness * Math.sin(vortexPhase))), magnitude)
    : scaleVector(frame.transverse, magnitude * carrier);
  let magnetic = includeMagnetic ? cross(frame.direction, electric) : { x: 0, y: 0, z: 0 };
  let longitudinalFraction = 0;
  let invariants;
  if (isSignalsEmPolarization(wave.polarization)) {
    const baseMagneticForEm = includeMagnetic ? magnetic : cross(frame.direction, electric);
    const signalsEm = applySignalsEmPolarization({
      polarization: wave.polarization,
      emParams: wave.emParams,
      baseElectric: electric,
      baseMagnetic: baseMagneticForEm,
      frame,
      waveNumber,
      temporalPhase,
      time,
      circular,
      handedness
    });
    electric = signalsEm.electric;
    magnetic = includeMagnetic ? signalsEm.magnetic : { x: 0, y: 0, z: 0 };
    longitudinalFraction = signalsEm.longitudinalFraction;
    invariants = signalsEm.invariants;
  }
  const maxwell = calculateMaxwellStressTensor(electric, magnetic);
  const { electricEnergy, magneticEnergy } = maxwell;
  let normalizedTensor;
  if (includeTensor) {
    normalizedTensor = electricEnergy > 0 ? maxwell.tensor.map((value) => value / electricEnergy) : maxwell.tensor;
  }
  return {
    electric,
    magnetic,
    gaussian,
    longitudinalFraction,
    ...(invariants ? { invariants } : {}),
    intensity: electricEnergy + magneticEnergy,
    ...(includeTensor ? { tensor: normalizedTensor } : {}),
    tensorGaussian: normalizeTensorGaussian(electricEnergy, gaussian)
  };
}

export function createApertureSamplePoints(experimentMode, apertureSettings = DEFAULT_APERTURE_SETTINGS) {
  if (experimentMode === 'pinhole') {
    const sampleCount = 96;
    const goldenAngle = Math.PI * (3 - Math.sqrt(5));
    return Array.from({ length: sampleCount }, (_, index) => {
      const radius = PINHOLE_RADIUS * Math.sqrt((index + 0.5) / sampleCount);
      const angle = index * goldenAngle;
      return { y: radius * Math.cos(angle), z: radius * Math.sin(angle), weight: 1 / sampleCount };
    });
  }
  if (['single-slit', 'double-slit', 'grating'].includes(experimentMode)) {
    const rows = 5;
    const columns = 7;
    const { centers, widths, openingHeight } = getSlitGeometry(experimentMode, apertureSettings);
    return centers.flatMap((center, slitIndex) => Array.from({ length: rows * columns }, (_, index) => {
      const row = Math.floor(index / columns);
      const column = index % columns;
      return {
        y: ((row + 0.5) / rows - 0.5) * openingHeight,
        z: center + ((column + 0.5) / columns - 0.5) * widths[slitIndex],
        weight: widths[slitIndex] * openingHeight / APERTURE_SCREEN_HEIGHT / (rows * columns)
      };
    }));
  }
  if (experimentMode === 'two-source') return TWO_SOURCE_CENTERS.map((z) => ({ y: 0, z, weight: 1 }));
  return [];
}

export function prepareApertureField(waves, experimentMode, apertureSettings = DEFAULT_APERTURE_SETTINGS) {
  const samplePoints = createApertureSamplePoints(experimentMode, apertureSettings);
  const emitters = [];
  for (const wave of waves.slice(0, MAX_WAVES)) {
    if (wave.enabled === false) continue;
    const wavelength = Math.max(0.1, Number(wave.wavelength) || 0.1);
    const waveNumber = (Math.PI * 2) / wavelength;
    const amplitude = Number(wave.amplitude) || 0;
    const phaseOffset = (Number(wave.phaseOffset) || 0)
      + (wave.phaseMode === 'Inverted' ? Math.PI : wave.phaseMode === 'Quadrature' ? Math.PI / 2 : 0);
    const phaseRate = Number(wave.phaseRate) || 0;
    const beamWaist = Math.max(0.1, Number(wave.beamWaist) || DEFAULT_BEAM_WAIST);
    const isCircularLeft = wave.phaseMode === 'Circular-Left';
    const isCircularRight = wave.phaseMode === 'Circular-Right';
    const isHelical = wave.phaseMode === 'Helical-Left' || wave.phaseMode === 'Helical-Right';
    const circularHandedness = isCircularLeft || wave.phaseMode === 'Helical-Left'
      ? 1
      : isCircularRight || wave.phaseMode === 'Helical-Right'
        ? -1
        : 0;
    const oamCharge = isHelical ? getOrbitalAngularMomentum(wave) : 0;
    const chiralSlip = wave.polarization === 'EM-Dual-Schubert-19ab'
      ? normalizeEmParams(wave.emParams).chiralSlip
      : 0;
    const chiralCos = chiralSlip !== 0 ? Math.cos(chiralSlip) : 1;
    const chiralSin = chiralSlip !== 0 ? Math.sin(chiralSlip) : 0;
    for (const point of samplePoints) {
      const emitterPosition = ['single-slit', 'double-slit', 'grating'].includes(experimentMode)
        ? slitScreenLocalToWorld({ x: 0, y: point.y, z: point.z }, apertureSettings)
        : { x: DOUBLE_SLIT_SCREEN_X, y: point.y, z: point.z };
      const frame = calculateWaveFrame(wave, emitterPosition.x, emitterPosition.y, emitterPosition.z);
      const beamProfile = Math.exp(-(frame.transverseRadius ** 2) / (2 * beamWaist ** 2));
      const longitudinalFraction = computeWaveLongitudinalFraction(wave);
      const phase = isCircularLeft
        ? waveNumber * frame.transverseRadius + phaseOffset + frame.angle
        : isCircularRight
          ? waveNumber * frame.transverseRadius + phaseOffset - frame.angle
          : isHelical
            ? waveNumber * frame.longitudinal + phaseOffset + oamCharge * frame.angle
            : waveNumber * frame.longitudinal + phaseOffset;
      const transverse = chiralSlip !== 0
        ? {
          x: frame.transverse.x * chiralCos + frame.side.x * chiralSin,
          y: frame.transverse.y * chiralCos + frame.side.y * chiralSin,
          z: frame.transverse.z * chiralCos + frame.side.z * chiralSin
        }
        : frame.transverse;
      const side = chiralSlip !== 0
        ? {
          x: frame.side.x * chiralCos - frame.transverse.x * chiralSin,
          y: frame.side.y * chiralCos - frame.transverse.y * chiralSin,
          z: frame.side.z * chiralCos - frame.transverse.z * chiralSin
        }
        : frame.side;
      emitters.push({
        x: emitterPosition.x,
        y: emitterPosition.y,
        z: emitterPosition.z,
        waveNumber,
        phaseRate,
        phase,
        amplitude: amplitude * calculateWaveEnvelope(wave, frame.longitudinal) * beamProfile * point.weight,
        transverse,
        side,
        ...(longitudinalFraction > 0 ? { longitudinalFraction } : {}),
        ...(circularHandedness !== 0 ? { circularHandedness } : {})
      });
    }
  }
  return { experimentMode, emitters, packed: packApertureEmitters(emitters) };
}

export const OBSTACLE_OCCLUSION_PRESETS = ['boulder', 'unilluminable-room', 'sierpinski-carpet'];

export const EDGE_DIFFRACTION_MODES = [
  { id: 'none', name: 'Off (geometric shadow only)', obliquityId: 0 },
  { id: 'huygens', name: 'Huygens (isotropic wavelets)', obliquityId: 1 },
  { id: 'fraunhofer', name: 'Fraunhofer (far-field, K_F = 1)', obliquityId: 2 },
  { id: 'fresnel-kirchhoff', name: 'Fresnel–Kirchhoff (K_FK = (1 + cos θ)/2)', obliquityId: 3 },
  { id: 'rs-1', name: 'RS-I Dirichlet (K_RS1 = cos θ, Model 19a/19b)', obliquityId: 4 },
  { id: 'rs-2', name: 'RS-II Neumann (K_RS2 = 1)', obliquityId: 5 }
];

export const EDGE_COMBINATION_MODES = [
  { id: 'normalized-coherent', name: 'Coherent amplitude (weight-normalized)', idNum: 0 },
  { id: 'coherent', name: 'Coherent amplitude (raw)', idNum: 1 },
  { id: 'normalized-incoherent', name: 'Incoherent intensity (weight-normalized)', idNum: 2 },
  { id: 'incoherent', name: 'Incoherent intensity (raw)', idNum: 3 }
];

export function isNormalizedEdgeCombination(modeId) {
  return modeId === 'normalized-coherent' || modeId === 'normalized-incoherent';
}

export function isCoherentEdgeCombination(modeId) {
  return modeId === 'normalized-coherent' || modeId === 'coherent';
}

export function diffractionObliquityFactor(modeId, cosTheta) {
  const c = Math.min(1, Math.max(-1, Number(cosTheta) || 0));
  if (modeId === 'fresnel-kirchhoff') return 0.5 * (1 + c);
  if (modeId === 'rs-1') return Math.max(0, c);
  return 1;
}

export function createOcclusionEdgeSamplePoints(presetId) {
  const points = [];
  if (presetId === 'boulder') {
    const centerX = 2.8;
    const radius = 1.82;
    const angularSamples = 28;
    const yLayers = [-0.9, 0, 0.9];
    const weight = 0.085;
    for (const y of yLayers) {
      const layerScale = y === 0 ? 1 : 0.78;
      for (let i = 0; i < angularSamples; i += 1) {
        const angle = (i / angularSamples) * Math.PI * 2;
        points.push({
          x: centerX + radius * Math.cos(angle),
          y,
          z: radius * Math.sin(angle),
          weight: weight * layerScale
        });
      }
    }
    return points;
  }
  if (presetId === 'unilluminable-room') {
    const yLayers = [-1.0, 0, 1.0];
    const weight = 0.09;
    // Leading corners (x = 1.5, z = ±4.2) and side-wall grazing edges (x ∈ [1.5, 6.7]).
    for (const y of yLayers) {
      const layerScale = y === 0 ? 1 : 0.75;
      for (const zSign of [-1, 1]) {
        const z = zSign * 4.22;
        for (let i = 0; i < 12; i += 1) {
          const x = 1.5 + (i / 11) * 5.2;
          points.push({ x, y, z, weight: weight * layerScale });
        }
      }
    }
    return points;
  }
  if (presetId === 'sierpinski-carpet') {
    // Boundary edges where sierpinskiCarpetPass transitions between lit (1) and blocked (0).
    const nx = 18;
    const nz = 24;
    const stepX = 7.0 / nx;
    const stepZ = 16.0 / nz;
    for (let ix = 0; ix < nx; ix += 1) {
      const x = 0.3 + (ix + 0.5) * stepX;
      for (let iz = 0; iz < nz; iz += 1) {
        const z = -8.0 + (iz + 0.5) * stepZ;
        const here = sierpinskiCarpetPass(x, z);
        if (!here) continue;
        const isEdge = !sierpinskiCarpetPass(x + stepX, z)
          || !sierpinskiCarpetPass(x - stepX, z)
          || !sierpinskiCarpetPass(x, z + stepZ)
          || !sierpinskiCarpetPass(x, z - stepZ);
        if (isEdge) points.push({ x, y: 0, z, weight: 0.075 });
      }
    }
    if (points.length > 120) {
      const stride = Math.ceil(points.length / 120);
      return points.filter((_, index) => index % stride === 0);
    }
    return points;
  }
  return points;
}

export function prepareOcclusionEdgeField(waves, presetId, apertureSettings = DEFAULT_APERTURE_SETTINGS, normalizeWeights = false) {
  void apertureSettings;
  const samplePoints = createOcclusionEdgeSamplePoints(presetId);
  if (samplePoints.length === 0) return { experimentMode: presetId, emitters: [], packed: packApertureEmitters([]) };
  const totalPointWeight = samplePoints.reduce((sum, point) => sum + Math.abs(point.weight), 0);
  const weightScale = normalizeWeights && totalPointWeight > 0 ? 1 / totalPointWeight : 1;
  const emitters = [];
  for (const wave of waves.slice(0, MAX_WAVES)) {
    if (!wave || wave.enabled === false) continue;
    const wavelength = Math.max(0.1, Number(wave.wavelength) || 0.1);
    const waveNumber = (Math.PI * 2) / wavelength;
    const amplitude = Number(wave.amplitude) || 0;
    const phaseOffset = (Number(wave.phaseOffset) || 0)
      + (wave.phaseMode === 'Inverted' ? Math.PI : wave.phaseMode === 'Quadrature' ? Math.PI / 2 : 0);
    const phaseRate = Number(wave.phaseRate) || 0;
    const beamWaist = Math.max(0.1, Number(wave.beamWaist) || DEFAULT_BEAM_WAIST);
    const isCircularLeft = wave.phaseMode === 'Circular-Left';
    const isCircularRight = wave.phaseMode === 'Circular-Right';
    const isHelical = wave.phaseMode === 'Helical-Left' || wave.phaseMode === 'Helical-Right';
    const circularHandedness = isCircularLeft || wave.phaseMode === 'Helical-Left'
      ? 1
      : isCircularRight || wave.phaseMode === 'Helical-Right'
        ? -1
        : 0;
    const oamCharge = isHelical ? getOrbitalAngularMomentum(wave) : 0;
    const chiralSlip = wave.polarization === 'EM-Dual-Schubert-19ab'
      ? normalizeEmParams(wave.emParams).chiralSlip
      : 0;
    const chiralCos = chiralSlip !== 0 ? Math.cos(chiralSlip) : 1;
    const chiralSin = chiralSlip !== 0 ? Math.sin(chiralSlip) : 0;
    for (const point of samplePoints) {
      const frame = calculateWaveFrame(wave, point.x, point.y, point.z);
      const beamProfile = Math.exp(-(frame.transverseRadius ** 2) / (2 * beamWaist ** 2));
      const longitudinalFraction = computeWaveLongitudinalFraction(wave);
      const phase = isCircularLeft
        ? waveNumber * frame.transverseRadius + phaseOffset + frame.angle
        : isCircularRight
          ? waveNumber * frame.transverseRadius + phaseOffset - frame.angle
          : isHelical
            ? waveNumber * frame.longitudinal + phaseOffset + oamCharge * frame.angle
            : waveNumber * frame.longitudinal + phaseOffset;
      const transverse = chiralSlip !== 0
        ? {
          x: frame.transverse.x * chiralCos + frame.side.x * chiralSin,
          y: frame.transverse.y * chiralCos + frame.side.y * chiralSin,
          z: frame.transverse.z * chiralCos + frame.side.z * chiralSin
        }
        : frame.transverse;
      const side = chiralSlip !== 0
        ? {
          x: frame.side.x * chiralCos - frame.transverse.x * chiralSin,
          y: frame.side.y * chiralCos - frame.transverse.y * chiralSin,
          z: frame.side.z * chiralCos - frame.transverse.z * chiralSin
        }
        : frame.side;
      emitters.push({
        x: point.x,
        y: point.y,
        z: point.z,
        waveNumber,
        phaseRate,
        phase,
        amplitude: amplitude * calculateWaveEnvelope(wave, frame.longitudinal) * beamProfile * point.weight * weightScale,
        transverse,
        side,
        ...(longitudinalFraction > 0 ? { longitudinalFraction } : {}),
        ...(circularHandedness !== 0 ? { circularHandedness } : {})
      });
    }
  }
  return { experimentMode: presetId, emitters, packed: packApertureEmitters(emitters) };
}

/**
 * Allocation-free scalar classical intensity evaluator over a prepared aperture field.
 * Mathematically identical to `sampleApertureField(...).intensity`.
 */
export function sampleApertureFieldFast(preparedField, x, y, z, time, diffractionMode = 'huygens') {
  const packed = getPackedApertureEmitters(preparedField);
  if (!packed) return 0;
  const { count, hasLongitudinal, hasCircular, x: ex, y: ey, z: ez, waveNumber, phaseRate, phase: ephase, amplitude: eamp, tx, ty, tz, sx, sy, sz, longitudinalFraction, sourcePolarizationMag, circularHandedness } = packed;
  const isFraunhofer = diffractionMode === 'fraunhofer';
  const useObliquity = diffractionMode === 'fresnel-kirchhoff' || diffractionMode === 'rs-1';
  let electricX = 0;
  let electricY = 0;
  let electricZ = 0;
  for (let i = 0; i < count; i += 1) {
    const offsetX = x - ex[i];
    const offsetY = y - ey[i];
    const offsetZ = z - ez[i];
    const distSq = offsetX * offsetX + offsetY * offsetY + offsetZ * offsetZ;
    if (distSq < 1e-12) continue;
    const distance = Math.sqrt(distSq);
    const invDist = 1 / distance;
    const propagationX = offsetX * invDist;
    const propagationY = offsetY * invDist;
    const propagationZ = offsetZ * invDist;
    const etx = tx[i];
    const ety = ty[i];
    const etz = tz[i];
    const polarizationAlongRay = etx * propagationX + ety * propagationY + etz * propagationZ;
    let polarizationX = etx - polarizationAlongRay * propagationX;
    let polarizationY = ety - polarizationAlongRay * propagationY;
    let polarizationZ = etz - polarizationAlongRay * propagationZ;
    const esx = sx[i];
    const esy = sy[i];
    const esz = sz[i];
    const sideAlongRay = esx * propagationX + esy * propagationY + esz * propagationZ;
    let sidePolX = esx - sideAlongRay * propagationX;
    let sidePolY = esy - sideAlongRay * propagationY;
    let sidePolZ = esz - sideAlongRay * propagationZ;
    if (polarizationX * polarizationX + polarizationY * polarizationY + polarizationZ * polarizationZ < 1e-12) {
      polarizationX = sidePolX;
      polarizationY = sidePolY;
      polarizationZ = sidePolZ;
    }
    let lf = 0;
    if (hasLongitudinal) {
      lf = longitudinalFraction[i];
      if (lf > 0) {
        const srcMag = sourcePolarizationMag[i];
        polarizationX = polarizationX * (1 - lf) + propagationX * srcMag * lf;
        polarizationY = polarizationY * (1 - lf) + propagationY * srcMag * lf;
        polarizationZ = polarizationZ * (1 - lf) + propagationZ * srcMag * lf;
        sidePolX *= (1 - lf);
        sidePolY *= (1 - lf);
        sidePolZ *= (1 - lf);
      }
    }
    const effectiveDistance = isFraunhofer
      ? Math.max(0.001, Math.hypot(offsetX, y, z) - (ey[i] * y + ez[i] * z) / Math.max(1, Math.hypot(offsetX, y, z)))
      : distance;
    const obliquity = useObliquity ? diffractionObliquityFactor(diffractionMode, propagationX) : 1;
    const ph = waveNumber[i] * effectiveDistance + ephase[i] - phaseRate[i] * time;
    const baseAmp = eamp[i] * invDist * obliquity;
    const ch = hasCircular ? circularHandedness[i] : 0;
    if (ch !== 0) {
      const tAmp = baseAmp * Math.cos(ph);
      const sAmp = baseAmp * ch * Math.sin(ph);
      electricX += polarizationX * tAmp + sidePolX * sAmp;
      electricY += polarizationY * tAmp + sidePolY * sAmp;
      electricZ += polarizationZ * tAmp + sidePolZ * sAmp;
    } else {
      const fieldAmplitude = baseAmp * Math.sin(ph);
      electricX += polarizationX * fieldAmplitude;
      electricY += polarizationY * fieldAmplitude;
      electricZ += polarizationZ * fieldAmplitude;
    }
  }
  return electricX * electricX + electricY * electricY + electricZ * electricZ;
}

/**
 * Single-pass classical intensity + pilot-wave forwardFlux evaluator over a prepared
 * aperture field. Halves emitter loop evaluations compared to calling
 * `sampleApertureField` and `samplePilotWaveCurrent` separately.
 */
export function sampleApertureFieldCombined(preparedField, x, y, z, time, out = { classical: 0, pilotWave: 0, density: 0, currentX: 0, referenceWaveNumber: 1 }, diffractionMode = 'huygens') {
  const packed = getPackedApertureEmitters(preparedField);
  if (!packed) {
    out.classical = 0;
    out.pilotWave = 0;
    out.density = 0;
    out.currentX = 0;
    out.referenceWaveNumber = 1;
    return out;
  }
  const { count, hasLongitudinal, hasCircular, x: ex, y: ey, z: ez, waveNumber, phaseRate, phase: ephase, amplitude: eamp, tx, ty, tz, sx, sy, sz, longitudinalFraction, sourcePolarizationMag, circularHandedness } = packed;
  const isFraunhofer = diffractionMode === 'fraunhofer';
  const useObliquity = diffractionMode === 'fresnel-kirchhoff' || diffractionMode === 'rs-1';
  let electricX = 0;
  let electricY = 0;
  let electricZ = 0;
  let real = 0;
  let imaginary = 0;
  let derivativeReal = 0;
  let derivativeImaginary = 0;
  let weightedWaveNumber = 0;
  let referenceWeight = 0;
  for (let i = 0; i < count; i += 1) {
    const offsetX = x - ex[i];
    const offsetY = y - ey[i];
    const offsetZ = z - ez[i];
    const distSq = offsetX * offsetX + offsetY * offsetY + offsetZ * offsetZ;
    if (distSq < 1e-12) continue;
    const distance = Math.sqrt(distSq);
    const invDist = 1 / distance;
    const propagationX = offsetX * invDist;
    const propagationY = offsetY * invDist;
    const propagationZ = offsetZ * invDist;
    const etx = tx[i];
    const ety = ty[i];
    const etz = tz[i];
    const polarizationAlongRay = etx * propagationX + ety * propagationY + etz * propagationZ;
    let polarizationX = etx - polarizationAlongRay * propagationX;
    let polarizationY = ety - polarizationAlongRay * propagationY;
    let polarizationZ = etz - polarizationAlongRay * propagationZ;
    let polarizationLength = Math.sqrt(polarizationX * polarizationX + polarizationY * polarizationY + polarizationZ * polarizationZ);
    const esx = sx[i];
    const esy = sy[i];
    const esz = sz[i];
    const sideAlongRay = esx * propagationX + esy * propagationY + esz * propagationZ;
    let sidePolX = esx - sideAlongRay * propagationX;
    let sidePolY = esy - sideAlongRay * propagationY;
    let sidePolZ = esz - sideAlongRay * propagationZ;
    if (polarizationLength < 1e-6) {
      polarizationX = sidePolX;
      polarizationY = sidePolY;
      polarizationZ = sidePolZ;
      polarizationLength = Math.sqrt(polarizationX * polarizationX + polarizationY * polarizationY + polarizationZ * polarizationZ);
    }
    if (hasLongitudinal) {
      const lf = longitudinalFraction[i];
      if (lf > 0) {
        const srcMag = sourcePolarizationMag[i];
        polarizationX = polarizationX * (1 - lf) + propagationX * srcMag * lf;
        polarizationY = polarizationY * (1 - lf) + propagationY * srcMag * lf;
        polarizationZ = polarizationZ * (1 - lf) + propagationZ * srcMag * lf;
        polarizationLength = Math.sqrt(polarizationX * polarizationX + polarizationY * polarizationY + polarizationZ * polarizationZ);
        sidePolX *= (1 - lf);
        sidePolY *= (1 - lf);
        sidePolZ *= (1 - lf);
      }
    }
    const k = waveNumber[i];
    const effectiveDistance = isFraunhofer
      ? Math.max(0.001, Math.hypot(offsetX, y, z) - (ey[i] * y + ez[i] * z) / Math.max(1, Math.hypot(offsetX, y, z)))
      : distance;
    const obliquity = useObliquity ? diffractionObliquityFactor(diffractionMode, propagationX) : 1;
    const ph = k * effectiveDistance + ephase[i] - phaseRate[i] * time;
    const cosine = Math.cos(ph);
    const sine = Math.sin(ph);
    const baseAmp = eamp[i] * invDist * obliquity;
    const ch = hasCircular ? circularHandedness[i] : 0;
    if (ch !== 0) {
      const tAmp = baseAmp * cosine;
      const sAmp = baseAmp * ch * sine;
      electricX += polarizationX * tAmp + sidePolX * sAmp;
      electricY += polarizationY * tAmp + sidePolY * sAmp;
      electricZ += polarizationZ * tAmp + sidePolZ * sAmp;
    } else {
      const fieldAmplitude = baseAmp * sine;
      electricX += polarizationX * fieldAmplitude;
      electricY += polarizationY * fieldAmplitude;
      electricZ += polarizationZ * fieldAmplitude;
    }
    const scalarAmplitude = baseAmp * polarizationLength;
    const amplitudeDerivative = -scalarAmplitude * propagationX * invDist;
    const phaseDerivative = k * propagationX;
    real += scalarAmplitude * cosine;
    imaginary += scalarAmplitude * sine;
    derivativeReal += amplitudeDerivative * cosine - scalarAmplitude * sine * phaseDerivative;
    derivativeImaginary += amplitudeDerivative * sine + scalarAmplitude * cosine * phaseDerivative;
    const weight = scalarAmplitude >= 0 ? scalarAmplitude : -scalarAmplitude;
    weightedWaveNumber += weight * k;
    referenceWeight += weight;
  }
  const refK = referenceWeight > 0 ? weightedWaveNumber / referenceWeight : 1;
  const currentX = real * derivativeImaginary - imaginary * derivativeReal;
  out.classical = electricX * electricX + electricY * electricY + electricZ * electricZ;
  out.density = real * real + imaginary * imaginary;
  out.currentX = currentX;
  out.referenceWaveNumber = refK;
  out.pilotWave = Math.max(0, currentX) / Math.max(refK, 1e-6);
  return out;
}

export function sampleApertureField(preparedField, x, y, z, time, diffractionMode = 'huygens') {
  const electric = { x: 0, y: 0, z: 0 };
  const constructiveElectric = { x: 0, y: 0, z: 0 };
  if (!preparedField) return { electric, constructiveElectric, intensity: 0, constructiveIntensity: 0 };
  const isFraunhofer = diffractionMode === 'fraunhofer';
  const useObliquity = diffractionMode === 'fresnel-kirchhoff' || diffractionMode === 'rs-1';
  for (const emitter of preparedField.emitters) {
    const offsetX = x - (emitter.x ?? DOUBLE_SLIT_SCREEN_X);
    const offsetY = y - emitter.y;
    const offsetZ = z - emitter.z;
    const distance = Math.hypot(offsetX, offsetY, offsetZ);
    if (distance < 1e-6) continue;
    const propagationX = offsetX / distance;
    const propagationY = offsetY / distance;
    const propagationZ = offsetZ / distance;
    const polarizationAlongRay = emitter.transverse.x * propagationX + emitter.transverse.y * propagationY + emitter.transverse.z * propagationZ;
    let polarizationX = emitter.transverse.x - polarizationAlongRay * propagationX;
    let polarizationY = emitter.transverse.y - polarizationAlongRay * propagationY;
    let polarizationZ = emitter.transverse.z - polarizationAlongRay * propagationZ;
    const sideAlongRay = emitter.side.x * propagationX + emitter.side.y * propagationY + emitter.side.z * propagationZ;
    let sidePolX = emitter.side.x - sideAlongRay * propagationX;
    let sidePolY = emitter.side.y - sideAlongRay * propagationY;
    let sidePolZ = emitter.side.z - sideAlongRay * propagationZ;
    const polarizationLength = Math.hypot(polarizationX, polarizationY, polarizationZ);
    if (polarizationLength < 1e-6) {
      polarizationX = sidePolX;
      polarizationY = sidePolY;
      polarizationZ = sidePolZ;
    }
    const longitudinalFraction = Math.min(1, Math.max(0, Number(emitter.longitudinalFraction) || 0));
    if (longitudinalFraction > 0) {
      const sourcePolarizationMagnitude = Math.hypot(emitter.transverse.x, emitter.transverse.y, emitter.transverse.z);
      polarizationX = polarizationX * (1 - longitudinalFraction) + propagationX * sourcePolarizationMagnitude * longitudinalFraction;
      polarizationY = polarizationY * (1 - longitudinalFraction) + propagationY * sourcePolarizationMagnitude * longitudinalFraction;
      polarizationZ = polarizationZ * (1 - longitudinalFraction) + propagationZ * sourcePolarizationMagnitude * longitudinalFraction;
      sidePolX *= (1 - longitudinalFraction);
      sidePolY *= (1 - longitudinalFraction);
      sidePolZ *= (1 - longitudinalFraction);
    }
    const effectiveDistance = isFraunhofer
      ? Math.max(0.001, Math.hypot(offsetX, y, z) - (emitter.y * y + emitter.z * z) / Math.max(1, Math.hypot(offsetX, y, z)))
      : distance;
    const obliquity = useObliquity ? diffractionObliquityFactor(diffractionMode, propagationX) : 1;
    const phase = emitter.waveNumber * effectiveDistance + emitter.phase - emitter.phaseRate * time;
    const circularHandedness = Number(emitter.circularHandedness) || 0;
    if (circularHandedness !== 0) {
      const tAmp = emitter.amplitude * obliquity * Math.cos(phase) / distance;
      const sAmp = emitter.amplitude * obliquity * circularHandedness * Math.sin(phase) / distance;
      const absTAmp = Math.abs(tAmp);
      const absSAmp = Math.abs(sAmp);
      electric.x += polarizationX * tAmp + sidePolX * sAmp;
      electric.y += polarizationY * tAmp + sidePolY * sAmp;
      electric.z += polarizationZ * tAmp + sidePolZ * sAmp;
      constructiveElectric.x += polarizationX * absTAmp + sidePolX * absSAmp;
      constructiveElectric.y += polarizationY * absTAmp + sidePolY * absSAmp;
      constructiveElectric.z += polarizationZ * absTAmp + sidePolZ * absSAmp;
    } else {
      const fieldAmplitude = emitter.amplitude * obliquity * Math.sin(phase) / distance;
      const constructiveAmplitude = Math.abs(fieldAmplitude);
      electric.x += polarizationX * fieldAmplitude;
      electric.y += polarizationY * fieldAmplitude;
      electric.z += polarizationZ * fieldAmplitude;
      constructiveElectric.x += polarizationX * constructiveAmplitude;
      constructiveElectric.y += polarizationY * constructiveAmplitude;
      constructiveElectric.z += polarizationZ * constructiveAmplitude;
    }
  }
  return {
    electric,
    constructiveElectric,
    intensity: dot(electric, electric),
    constructiveIntensity: dot(constructiveElectric, constructiveElectric)
  };
}

export function calculateDoubleSlitField(waves, x, z, time, y = 0, apertureSettings = DEFAULT_APERTURE_SETTINGS) {
  return sampleApertureField(prepareApertureField(waves, 'double-slit', apertureSettings), x, y, z, time);
}

export function calculatePinholeField(waves, x, y, z, time) {
  return sampleApertureField(prepareApertureField(waves, 'pinhole'), x, y, z, time);
}

export function advanceDetectorResponse(response, intensity, delta, detectionTime, glowTime) {
  const elapsed = Math.max(0, Number(delta) || 0);
  const detectionDuration = Math.max(0.01, Number(detectionTime) || 0.01);
  const glowDuration = Math.max(0.01, Number(glowTime) || 0.01);
  const average = response.average + (Math.max(0, intensity) - response.average) * (1 - Math.exp(-elapsed / detectionDuration));
  const glow = Math.max(average, response.glow * Math.exp(-elapsed / glowDuration));
  return { average, glow };
}

function waveInterferenceContribution(wave, x, z, time, interferenceModes, y) {
  if (wave.enabled === false) return 0;
  const contribution = (Number(wave.amplitude) || 0) * calculateWaveSample(wave, x, z, time, y);
  const constructiveContribution = interferenceModes.constructive ? Math.abs(contribution) : 0;
  const superpositionContribution = interferenceModes.superposition ? contribution : 0;
  return constructiveContribution + superpositionContribution;
}

export function combineWaves(waves, x, z, time, interferenceModes = DEFAULT_INTERFERENCE_MODES, y = 0) {
  const activeModes = normalizeInterferenceModes(interferenceModes);
  const activeWaves = waves.slice(0, MAX_WAVES);
  return activeWaves.reduce((total, wave) => total + waveInterferenceContribution(wave, x, z, time, activeModes, y), 0);
}

export function calculateWaveDisplacementAndTensorGaussian(waves, x, z, time, interferenceModes = DEFAULT_INTERFERENCE_MODES, y = 0) {
  const activeModes = normalizeInterferenceModes(interferenceModes);
  const responseLayerCount = Number(activeModes.constructive) + Number(activeModes.superposition);
  const displacement = { x: 0, y: 0, z: 0 };
  let tensorGaussianTotal = 0;
  for (let index = 0; index < Math.min(waves.length, MAX_WAVES); index += 1) {
    const wave = waves[index];
    if (wave.enabled === false) continue;
    if (isAnyEmPolarization(wave.polarization)) {
      if (responseLayerCount === 0) continue;
      const field = calculateElectromagneticField(wave, x, z, time, y, false);
      const isTensorGaussian = wave.polarization === 'EM-Tensor-Gaussian' || isSignalsEmPolarization(wave.polarization);
      const fieldScale = (isTensorGaussian ? field.tensorGaussian : 1) * responseLayerCount;
      const electromagneticDisplacement = scaleVector(field.electric, fieldScale);
      displacement.x += electromagneticDisplacement.x;
      displacement.y += electromagneticDisplacement.y;
      displacement.z += electromagneticDisplacement.z;
      if (isTensorGaussian) tensorGaussianTotal += field.tensorGaussian * responseLayerCount;
      continue;
    }
    const contribution = waveInterferenceContribution(wave, x, z, time, activeModes, y);
    if (contribution === 0) continue;
    const frame = calculateWaveFrame(wave, x, y, z);
    if (wave.polarization === 'Longitudinal') {
      displacement.x += contribution * frame.direction.x;
      displacement.y += contribution * frame.direction.y;
      displacement.z += contribution * frame.direction.z;
    } else if (wave.polarization === 'Transverse') {
      displacement.x += contribution * frame.transverse.x;
      displacement.y += contribution * frame.transverse.y;
      displacement.z += contribution * frame.transverse.z;
    } else {
      displacement.y += contribution;
    }
  }
  return { displacement, tensorGaussian: Math.min(1, tensorGaussianTotal) };
}

export function calculateWaveDisplacement(waves, x, z, time, interferenceModes = DEFAULT_INTERFERENCE_MODES, y = 0) {
  return calculateWaveDisplacementAndTensorGaussian(waves, x, z, time, interferenceModes, y).displacement;
}

export function calculateWaveTensorGaussian(waves, x, z, time, interferenceModes = DEFAULT_INTERFERENCE_MODES, y = 0) {
  const activeModes = normalizeInterferenceModes(interferenceModes);
  const responseLayerCount = Number(activeModes.constructive) + Number(activeModes.superposition);
  if (responseLayerCount === 0) return 0;
  let total = 0;
  for (let index = 0; index < Math.min(waves.length, MAX_WAVES); index += 1) {
    const wave = waves[index];
    if (wave.enabled === false || (wave.polarization !== 'EM-Tensor-Gaussian' && !isSignalsEmPolarization(wave.polarization))) continue;
    if (isSignalsEmPolarization(wave.polarization)) {
      total += calculateElectromagneticField(wave, x, z, time, y, false).tensorGaussian * responseLayerCount;
      continue;
    }
    const wavelength = Math.max(0.1, Number(wave.wavelength) || 0.1);
    const phaseOffset = Number(wave.phaseOffset) || 0;
    const phaseRate = Number(wave.phaseRate) || 0;
    const waveNumber = (Math.PI * 2) / wavelength;
    const temporalPhase = time * phaseRate;
    const frame = calculateWaveFrame(wave, x, y, z);
    const gaussian = Math.exp(-(frame.transverseRadius * frame.transverseRadius) / (2 * Math.max(0.1, Number(wave.beamWaist) || DEFAULT_BEAM_WAIST) ** 2));
    const magnitude = (Number(wave.amplitude) || 0) * calculateWaveEnvelope(wave, frame.longitudinal) * gaussian;
    const travel = waveNumber * frame.longitudinal - temporalPhase + phaseOffset;
    const vortexPhase = wave.phaseMode === 'Helical-Left' || wave.phaseMode === 'Helical-Right'
      ? calculateHelicalPhase(wave, travel, frame.angle)
      : travel;
    const isCircular = wave.phaseMode === 'Circular-Left'
      || wave.phaseMode === 'Circular-Right'
      || wave.phaseMode === 'Helical-Left'
      || wave.phaseMode === 'Helical-Right';
    let carrier;
    if (wave.phaseMode === 'Quadrature') carrier = Math.cos(vortexPhase);
    else if (wave.phaseMode === 'Inverted') carrier = -Math.sin(vortexPhase);
    else if (wave.phaseMode === 'Standing') carrier = Math.sin(waveNumber * frame.longitudinal + phaseOffset) * Math.cos(temporalPhase);
    else carrier = Math.sin(vortexPhase);
    const electricEnergy = magnitude * magnitude * (isCircular ? 1 : carrier * carrier);
    total += Math.min(1, electricEnergy) * gaussian * responseLayerCount;
  }
  return Math.min(1, total);
}

export function calculateWaveDerivative(waves, x, z, time, order, interferenceModes = DEFAULT_INTERFERENCE_MODES, y = 0) {
  const n = Math.max(0, Math.floor(Number(order) || 0));
  if (n === 0) return combineWaves(waves, x, z, time, interferenceModes, y);
  // Exact O(n + 1) binomial central-difference stencil replacing O(2^n) recursion.
  const step = n <= 2 ? 0.01 : n <= 4 ? 0.02 : 0.04;
  let coeff = 1;
  let sum = 0;
  for (let k = 0; k <= n; k += 1) {
    const sign = (k & 1) === 0 ? 1 : -1;
    const sampleX = x + (0.5 * n - k) * step;
    sum += sign * coeff * combineWaves(waves, sampleX, z, time, interferenceModes, y);
    coeff = (coeff * (n - k)) / (k + 1);
  }
  return sum / (step ** n);
}
