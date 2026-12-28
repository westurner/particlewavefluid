import { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Html } from '@react-three/drei';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, DataTexture, DoubleSide, FloatType, FrontSide, HalfFloatType, Mesh, NearestFilter, NoBlending, OrthographicCamera, RGBAFormat, Scene, ShaderMaterial, UnsignedByteType, Vector3, Vector4, WebGLRenderTarget } from 'three';
import { advanceDetectorResponse, calculateElectromagneticField, calculateOcclusionTransmission, calculateWaveDerivative, calculateWaveDisplacementAndTensorGaussian, calculateWaveFrame, calculateWaveOrbitalPhase, calculateWaveTensorGaussian, cloneWaveState, combineWaves, computeTransverseWignerGrid, DEFAULT_APERTURE_SETTINGS, DEFAULT_BEAM_WAIST, DEFAULT_SIGNAL_DIRECTION, DEFAULT_SIGNAL_ORIGIN, DEFAULT_SIGNAL_ROTATION, DEFAULT_WAVE_STATES, DOUBLE_SLIT_CENTERS, DOUBLE_SLIT_DETECTOR_X, DOUBLE_SLIT_SCREEN_THICKNESS, DOUBLE_SLIT_SCREEN_X, DOUBLE_SLIT_WIDTH, APERTURE_SCREEN_DEPTH, APERTURE_SCREEN_HEIGHT, DETECTOR_TRANSVERSE_SPAN, detectorDistanceForSlitScreenPosition, EDGE_COMBINATION_MODES, EDGE_DIFFRACTION_MODES, filterWavesByPhase, getApertureTotalAmplitude, getOrbitalAngularMomentum, getSlitGeometry, getSlitScreenPlane, GRATING_SLIT_CENTERS, GRATING_SLIT_SPACING, GRATING_SLIT_WIDTH, HELICAL_TOPOLOGICAL_CHARGE, INTERFERENCE_MODES, isAnyEmPolarization, isCoherentEdgeCombination, isNormalizedEdgeCombination, isSignalsEmPolarization, MAX_WAVES, normalizeApertureSettings, normalizeEmParams, OBSTACLE_OCCLUSION_PRESETS, OCCLUSION_PRESETS, OAM_CHARGE_MAX, OAM_CHARGE_MIN, PHASE_MODES, PINHOLE_RADIUS, POLARIZATION_MODES, prepareApertureField, prepareOcclusionEdgeField, readSavedWaveStates, sampleApertureField, sampleApertureFieldCombined, sampleApertureFieldFast, samplePilotWaveCurrent, sampleTransverseWignerFunction, sampleWignerMechanics, SIGNAL_SOURCE_PRESETS, SIGNALS_EM_MODE_METADATA, SINGLE_SLIT_WIDTH, slitScreenPlaneDepth, TWO_SOURCE_CENTERS, WIGNER_MECHANICS_QUANTITIES, WIGNER_TRANSVERSE_INTEGRATION_INTERVALS, WIGNER_TRANSVERSE_INTEGRATION_RANGE, writeSavedWaveStates } from './waveModel.js';
import { createSolitonSolverState, DEFAULT_SOLITON_CONFIG, deriveSolitonPhysicsParameters, evaluateBathymetryAt, evaluateOamSolitonTransverseProfile, evaluateSolitonCheckFigures, evaluateSolitonTelemetryDiagnostics, evaluateTubularCrestAt, getBathymetryProfileDetails, getSolitonEquationDetails, getWaterHdlLdlPathwayDetails, normalizeSolitonConfig, OAM_SOLITON_CHARGE_MAX, OAM_SOLITON_CHARGE_MIN, sampleSolitonFieldAt, SOLITON_BATHYMETRY_OPTIONS, SOLITON_BOUNDARY_OPTIONS, SOLITON_DOMAIN_OPTIONS, SOLITON_DOMAIN_SPAN, SOLITON_EMISSION_SIDE_OPTIONS, SOLITON_EQUATION_DETAILS, SOLITON_EQUATION_OPTIONS, SOLITON_FLUID_OPTIONS, SOLITON_FLUIDS, stepSolitonSolver, triggerSolitonLauncherImpulse, WATER_HDL_LDL_PATHWAY_OPTIONS } from './solitonWaveModel.js';
import { HistoryControls, NumericParamControl, ParamEditingToggle, ParamSelect } from './lib/ParamControls.jsx';
import { useSimulationEditor, useUndoRedoShortcuts } from './lib/simulation-state.js';
import { CameraPerspectiveToolbar, OrbitalTrackingParameters, ParticleAppearanceSettings, PerspectiveOrbitControls, SimulatorBase, SimulatorExportModal, SimulatorIOJournal, SimulatorPresetControls, useSimulatorJournal } from './lib/SimulatorBase.jsx';
import { buildParameterReplayJournal, createCameraViews, DEFAULT_CAMERA_VIEWS, DEFAULT_SIMULATOR_3D_PARAMETERS, deletePresetLibrary, parseParameterEditLogYaml, parseSimulatorJson, readPresetLibrary, serializeParameterEditLog, writePresetLibrary } from './lib/simulator-base.js';
import { evaluateGpeResponse, WAVE_EVOLUTION_OPTIONS } from './mechanicsModels.js';
import { calculateDdfMobility, evaluateMechanicsResponse, SIMULATION_MECHANICS_REGIMES } from './lib/simulationMechanics.js';
import { COLOR_PALETTES, sampleColorPalette } from './lib/color-palettes.js';
import { rankModelOutputs, summarizeModelDifference } from './lib/model-comparison.js';
import { createWignerGpuProcessor, WIGNER_GPU_RESOLUTION } from './wignerGpu.js';
import PaletteParamControl from './lib/PaletteParamControl.jsx';
import { useSignalsSimulator } from './lib/SignalsBackendControl.jsx';
import {
  DETECTOR_RANKING_MODEL_IDS,
  DETECTOR_RANKING_MODEL_LABELS,
  DETECTOR_RANKING_MODEL_OPTIONS,
  attachRankingDiagnostics,
  evaluateDetectorModelSample
} from './lib/detectorModelRanking.js';

const FIELD_SIZE = 18;
const DEFAULT_PARTICLE_COUNT = 2 ** 10;
const E2E_MODE = typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('e2e');
const E2E_PARTICLE_COUNT = E2E_MODE ? 2048 : null;
const E2E_DETECTOR_MAX_DIMENSION = 128;
const MIN_PARTICLE_COUNT = 1024;
//const MAX_PARTICLE_COUNT = 9216;
const MAX_PARTICLE_COUNT = 2 ** 14;
const WAVE_PRESET_STORAGE_KEY = 'sqgsim-wave-snapshots';
const DEFAULT_WAVE_MECHANICS = { model: 'linear', nonlinearCoupling: 0.08, dispersion: 0.05, showDifference: false, mechanicsRegime: 'classical', tensorGaussianWaistM: 6, ddfStrength: 0.5, ddfSpeedLimitMS: 15000, ddfBaseViscosity: 0.02, grassmannianPoleWeight: 0.72, geometryCoupling: 0.1 };
const DETECTOR_UPDATE_INTERVAL = 1 / 12;
const CLASSIC_DETECTOR_BINS_PER_AXIS = 48;
const DETECTOR_MAX_EMITTERS = 1400;
const DETECTOR_SCORE_GRID_RESOLUTION = 24;
const WAVE_CAMERA_TARGET = [1.5, 0, 0];
const WAVE_CAMERA_VIEWS = createCameraViews({
  target: WAVE_CAMERA_TARGET,
  distance: 24,
  ortho2Offset: [-19, 8.5, 13],
  ortho1Offset: [-19, 8.5, -13]
});
const WAVE_INITIAL_CAMERA_POSITION = WAVE_CAMERA_VIEWS.find((view) => view.id === 'ortho1').position;
const DetectorVisibilityContext = createContext(true);
const DetectorOamReadoutContext = createContext({ enabled: false, states: [] });
const DetectorMechanicsContext = createContext('classical');
const SimulationSpeedContext = createContext(1);
const DetectorPhaseFilterContext = createContext({ mode: 'all', value: 0 });
const DetectorClearContext = createContext({ token: 0, clear: () => {} });
const SolitonSimulatorContext = createContext({
  config: DEFAULT_SOLITON_CONFIG,
  solverRef: null,
  telemetry: null,
  setTelemetry: () => {},
  updateConfig: () => {},
  emitPulse: () => {},
  resetSolver: () => {}
});
const PerspectiveCameraContext = createContext({ viewMode: null, orbitPlaying: true, orbitControlsVisible: true, orbitSettings: DEFAULT_SIMULATOR_3D_PARAMETERS, particleAppearance: DEFAULT_SIMULATOR_3D_PARAMETERS.particleAppearance, onManualInteraction: () => {} });
const DETECTOR_IMPLEMENTATION_OPTIONS = [
  { value: 'classic', label: 'Classic pixels' },
  { value: 'native', label: 'Native resolution (GPU)' }
];
const DETECTOR_MECHANICS_OPTIONS = DETECTOR_RANKING_MODEL_OPTIONS;
const DETECTOR_COMPARISON_MODEL_OPTIONS = DETECTOR_MECHANICS_OPTIONS.filter(({ value }) => value !== 'wigner-function');
const DETECTOR_MODEL_LABELS = DETECTOR_RANKING_MODEL_LABELS;
const DETECTOR_COMPARISON_MODELS = DETECTOR_RANKING_MODEL_IDS;
const WIGNER_MECHANICS_LABELS = { position: 'Position', momentum: 'Momentum', rotation: 'Rotation', shear: 'Shear' };
const DEFAULT_DETECTOR_MODEL_COMPARISON = {
  enabled: false,
  showDifference: false,
  referenceModel: 'classical',
  candidateModel: 'pilot-wave',
  classical: { detectionTime: 1, glowTime: 100, brightness: 1.8 },
  pilotWave: { detectionTime: 1, glowTime: 3, brightness: 1 },
  wignerGpu: { detectionTime: 1, glowTime: 3, brightness: 1 }
};
const DEFAULT_WIGNER_MECHANICS = { showOnDetector: false, showOnWaveField: false, showNegativeValues: true, quantities: [...WIGNER_MECHANICS_QUANTITIES] };
const DetectorModelComparisonContext = createContext(DEFAULT_DETECTOR_MODEL_COMPARISON);
const DetectorComparisonScoreContext = createContext({ scores: null, setScores: () => {} });
const WignerMechanicsContext = createContext(DEFAULT_WIGNER_MECHANICS);
const DETECTOR_PALETTES = COLOR_PALETTES;
const DETECTOR_PALETTE_COLORS = Object.fromEntries(DETECTOR_PALETTES.map(({ value, stops }) => [value, stops.map((stop) => new Color(stop))]));
const DETECTOR_MASK_COLOR = new Color('#030509');
const DETECTOR_WIGNER_BG_COLOR = new Color('#080d17');
const DETECTOR_POSITIVE_COLOR = new Color('#e95042');
const DETECTOR_NEGATIVE_COLOR = new Color('#38b8c0');
const DETECTOR_GPU_MODEL_IDS = Object.freeze({
  classical: 0,
  'pilot-wave': 1,
  'rayleigh-sommerfeld-rs1': 1,
  'rayleigh-sommerfeld-rs2': 1,
  'fresnel-kirchhoff': 1,
  'turner-3-superposition': 1,
  'turner-6-plucker-igpe': 1,
  'turner-18a-superposition': 1,
  'turner-18b-superposition': 1,
  'turner-19a-superposition': 1,
  'turner-19b-superposition': 1,
  'signals-ddf': 1,
  'signals-plucker-3ch-qfim': 2,
  'signals-dual-schubert-6ch': 3,
  'signals-lax-b2-b3': 4,
  'signals-murch-homodyne-lock': 5
});
const DETECTOR_WIGNER_COMPARISON_MODELS = new Set(['wigner-gpu', 'signals-ptc-floquet-k-gap']);

function detectorGpuModelId(model) {
  return DETECTOR_GPU_MODEL_IDS[model] ?? 0;
}

function selectDetectorRenderTargetType(gl) {
  if (gl.capabilities?.isWebGL2 && gl.extensions?.has('EXT_color_buffer_float')) return FloatType;
  if (gl.extensions?.has('EXT_color_buffer_half_float')) return HalfFloatType;
  return UnsignedByteType;
}

function normalizeDetectorModelSettings(settings = {}, defaults) {
  const finiteValue = (value, fallback, minimum, maximum) => {
    const number = Number(value);
    return Math.min(maximum, Math.max(minimum, Number.isFinite(number) ? number : fallback));
  };
  return {
    detectionTime: finiteValue(settings.detectionTime, defaults.detectionTime, 0.1, 100),
    glowTime: finiteValue(settings.glowTime, defaults.glowTime, 0.1, 100),
    brightness: finiteValue(settings.brightness, defaults.brightness, 0.25, 2.5)
  };
}

function normalizeWaveSnapshot(snapshot, defaults) {
  if (!Array.isArray(snapshot.waves) || snapshot.waves.length !== MAX_WAVES) {
    throw new TypeError(`A wave preset must contain exactly ${MAX_WAVES} wave slots.`);
  }
  const waveCount = Number(snapshot.waveCount ?? defaults.waveCount);
  const simulationSpeed = Number(snapshot.simulationSpeed ?? defaults.simulationSpeed);
  const detectorPhaseValue = Number(snapshot.detectorPhaseValue ?? defaults.detectorPhaseValue);
  const detectorMechanicsMode = DETECTOR_MECHANICS_OPTIONS.some((option) => option.value === snapshot.detectorMechanicsMode)
    ? snapshot.detectorMechanicsMode
    : defaults.detectorMechanicsMode;
  const comparison = { ...defaults.detectorModelComparison, ...snapshot.detectorModelComparison };
  const wignerMechanics = { ...defaults.wignerMechanics, ...snapshot.wignerMechanics };
  const referenceModel = DETECTOR_COMPARISON_MODELS.includes(comparison.referenceModel) ? comparison.referenceModel : 'classical';
  const candidateModel = DETECTOR_COMPARISON_MODELS.includes(comparison.candidateModel) && comparison.candidateModel !== referenceModel
    ? comparison.candidateModel
    : DETECTOR_COMPARISON_MODELS.find((model) => model !== referenceModel);
  return {
    ...defaults,
    ...snapshot,
    waves: snapshot.waves,
    running: Boolean(snapshot.running ?? defaults.running),
    showCurrentHertz: Boolean(snapshot.showCurrentHertz ?? defaults.showCurrentHertz),
    waveCount: Number.isFinite(waveCount) ? Math.min(MAX_WAVES, Math.max(1, Math.round(waveCount))) : defaults.waveCount,
    simulationSpeed: Number.isFinite(simulationSpeed) ? Math.min(4, Math.max(0.1, simulationSpeed)) : defaults.simulationSpeed,
    detectorMechanicsMode,
    detectorModelComparison: {
      enabled: Boolean(comparison.enabled),
      showDifference: Boolean(comparison.showDifference && detectorMechanicsMode !== 'wigner-function'),
      referenceModel,
      candidateModel,
      classical: normalizeDetectorModelSettings(comparison.classical, defaults.detectorModelComparison.classical),
      pilotWave: normalizeDetectorModelSettings(comparison.pilotWave, defaults.detectorModelComparison.pilotWave),
      wignerGpu: normalizeDetectorModelSettings(comparison.wignerGpu, defaults.detectorModelComparison.wignerGpu)
    },
    wignerMechanics: {
      showOnDetector: Boolean(wignerMechanics.showOnDetector),
      showOnWaveField: Boolean(wignerMechanics.showOnWaveField),
      showNegativeValues: wignerMechanics.showNegativeValues !== false,
      quantities: [...new Set((Array.isArray(wignerMechanics.quantities) ? wignerMechanics.quantities : WIGNER_MECHANICS_QUANTITIES).filter((quantity) => WIGNER_MECHANICS_QUANTITIES.includes(quantity)))]
    },
    detectorPhaseMode: snapshot.detectorPhaseMode === 'all' || PHASE_MODES.includes(snapshot.detectorPhaseMode) ? snapshot.detectorPhaseMode : defaults.detectorPhaseMode,
    detectorPhaseValue: Number.isFinite(detectorPhaseValue) ? Math.min(Math.PI, Math.max(-Math.PI, detectorPhaseValue)) : defaults.detectorPhaseValue,
    interferenceModes: { ...defaults.interferenceModes, ...snapshot.interferenceModes },
    apertureSettings: normalizeApertureSettings({ ...defaults.apertureSettings, ...snapshot.apertureSettings }),
    waveMechanics: { ...defaults.waveMechanics, ...snapshot.waveMechanics },
    solitonConfig: normalizeSolitonConfig(snapshot.solitonConfig ?? defaults.solitonConfig, defaults.solitonConfig)
  };
}

const DIRECT_FIELD_PHASE_MODE_IDS = {
  Standard: 0,
  Inverted: 1,
  Quadrature: 2,
  Standing: 3,
  'Circular-Left': 4,
  'Circular-Right': 5,
  'Helical-Left': 6,
  'Helical-Right': 7
};

const OCCLUSION_PRESET_IDS = {
  none: 0,
  'sierpinski-carpet': 1,
  'unilluminable-room': 2,
  boulder: 3
};

const EDGE_DIFFRACTION_MODE_IDS = Object.fromEntries(EDGE_DIFFRACTION_MODES.map((m) => [m.id, m.obliquityId]));

function createDirectFieldUniforms() {
  return {
    uDirectField: { value: false },
    uOcclusionPresetId: { value: 0 },
    uEdgeDiffractionMode: { value: 1 },
    uEdgeCoherent: { value: true },
    uDirectWaveCount: { value: 0 },
    uDirectLayerCount: { value: 0 },
    uDirectUseConstructive: { value: true },
    uDirectUseSuperposition: { value: true },
    uDirectOrigin: { value: Array.from({ length: MAX_WAVES }, () => new Vector3()) },
    uDirectDirection: { value: Array.from({ length: MAX_WAVES }, () => new Vector3(1, 0, 0)) },
    uDirectTransverse: { value: Array.from({ length: MAX_WAVES }, () => new Vector3(0, 1, 0)) },
    uDirectSide: { value: Array.from({ length: MAX_WAVES }, () => new Vector3(0, 0, 1)) },
    uDirectWaveParams: { value: Array.from({ length: MAX_WAVES }, () => new Vector4(0, 0, 0, 0)) },
    uDirectShapeParams: { value: Array.from({ length: MAX_WAVES }, () => new Vector4(0, DEFAULT_BEAM_WAIST, 0, 0)) },
    uDirectKindParams: { value: Array.from({ length: MAX_WAVES }, () => new Vector4(0, 0, 0, 0)) }
  };
}

function populateDirectFieldUniforms(uniforms, waves, waveCount, interferenceModes, experimentMode, occlusionPreset = 'none', edgeDiffractionMode = 'none', edgeCombinationMode = 'normalized-coherent') {
  const isDirectField = experimentMode === 'field';
  uniforms.uDirectField.value = isDirectField;
  uniforms.uOcclusionPresetId.value = isDirectField ? (OCCLUSION_PRESET_IDS[occlusionPreset] ?? 0) : 0;
  uniforms.uEdgeDiffractionMode.value = EDGE_DIFFRACTION_MODE_IDS[edgeDiffractionMode] ?? 1;
  uniforms.uEdgeCoherent.value = isCoherentEdgeCombination(edgeCombinationMode);
  if (!isDirectField) {
    uniforms.uDirectWaveCount.value = 0;
    return;
  }
  const useConstructive = Boolean(interferenceModes?.constructive);
  const useSuperposition = Boolean(interferenceModes?.superposition);
  uniforms.uDirectUseConstructive.value = useConstructive;
  uniforms.uDirectUseSuperposition.value = useSuperposition;
  uniforms.uDirectLayerCount.value = Number(useConstructive) + Number(useSuperposition);
  const active = waves.slice(0, Math.min(waveCount, MAX_WAVES));
  let packedCount = 0;
  for (let i = 0; i < active.length; i += 1) {
    const wave = active[i];
    if (!wave || wave.enabled === false) continue;
    const frame = calculateWaveFrame(wave, 0, 0, 0);
    const wavelength = Math.max(0.1, Number(wave.wavelength) || 0.1);
    const waveNumber = (Math.PI * 2) / wavelength;
    const phaseOffset = Number(wave.phaseOffset) || 0;
    const phaseRate = Number(wave.phaseRate) || 0;
    const amplitude = Number(wave.amplitude) || 0;
    const decayRate = Math.max(0, Number(wave.decayRate) || 0);
    const beamWaist = Math.max(0.1, Number(wave.beamWaist) || DEFAULT_BEAM_WAIST);
    const isHelical = wave.phaseMode === 'Helical-Left' || wave.phaseMode === 'Helical-Right';
    const oamCharge = isHelical ? getOrbitalAngularMomentum(wave) : 0;
    const phaseModeId = DIRECT_FIELD_PHASE_MODE_IDS[wave.phaseMode] ?? 0;
    const isEm = isAnyEmPolarization(wave.polarization);
    const polKind = isEm ? 3 : wave.polarization === 'Longitudinal' ? 2 : wave.polarization === 'Transverse' ? 1 : 0;
    const chiralSlip = wave.polarization === 'EM-Dual-Schubert-19ab' ? normalizeEmParams(wave.emParams).chiralSlip : 0;
    const useTensorGaussian = wave.polarization === 'EM-Tensor-Gaussian' || isSignalsEmPolarization(wave.polarization) ? 1 : 0;
    const isScalar = wave.polarization === 'Scalar' ? 1 : 0;

    uniforms.uDirectOrigin.value[packedCount].set(frame.origin.x, frame.origin.y, frame.origin.z);
    uniforms.uDirectDirection.value[packedCount].set(frame.direction.x, frame.direction.y, frame.direction.z);
    uniforms.uDirectTransverse.value[packedCount].set(frame.transverse.x, frame.transverse.y, frame.transverse.z);
    uniforms.uDirectSide.value[packedCount].set(frame.side.x, frame.side.y, frame.side.z);
    uniforms.uDirectWaveParams.value[packedCount].set(waveNumber, phaseOffset, phaseRate, amplitude);
    uniforms.uDirectShapeParams.value[packedCount].set(decayRate, beamWaist, oamCharge, phaseModeId);
    uniforms.uDirectKindParams.value[packedCount].set(polKind, chiralSlip, useTensorGaussian, isScalar);
    packedCount += 1;
  }
  uniforms.uDirectWaveCount.value = packedCount;
}

const DIRECT_FIELD_COMMON_GLSL = `
  uniform bool uDirectField;
  uniform int uOcclusionPresetId;
  uniform int uEdgeDiffractionMode;
  uniform bool uEdgeCoherent;
  uniform int uDirectWaveCount;
  uniform float uDirectLayerCount;
  uniform bool uDirectUseConstructive;
  uniform bool uDirectUseSuperposition;
  uniform vec3 uDirectOrigin[${MAX_WAVES}];
  uniform vec3 uDirectDirection[${MAX_WAVES}];
  uniform vec3 uDirectTransverse[${MAX_WAVES}];
  uniform vec3 uDirectSide[${MAX_WAVES}];
  uniform vec4 uDirectWaveParams[${MAX_WAVES}];
  uniform vec4 uDirectShapeParams[${MAX_WAVES}];
  uniform vec4 uDirectKindParams[${MAX_WAVES}];

  float sampleOcclusionTransmission(float sampleX, float sampleZ) {
    if (uOcclusionPresetId == 0 || sampleX <= 0.0) return 1.0;
    if (uOcclusionPresetId == 1) {
      float cellX = floor(clamp(sampleX / 9.0, 0.0, 0.999999) * 81.0);
      float cellZ = floor(clamp((sampleZ + 9.0) / 18.0, 0.0, 0.999999) * 81.0);
      for (int level = 0; level < 4; level += 1) {
        float rx = mod(cellX, 3.0);
        float rz = mod(cellZ, 3.0);
        if (rx >= 0.5 && rx < 1.5 && rz >= 0.5 && rz < 1.5) return 0.0;
        cellX = floor(cellX / 3.0);
        cellZ = floor(cellZ / 3.0);
      }
      return 1.0;
    }
    if (uOcclusionPresetId == 2) {
      return (sampleX > 1.5 && sampleX < 8.2 && abs(sampleZ) < 4.2) ? 0.0 : 1.0;
    }
    if (uOcclusionPresetId == 3) {
      float dist = length(vec2(sampleX - 2.8, sampleZ));
      float shadowWidth = 1.8 + max(0.0, sampleX - 2.8) * 0.32;
      return (dist < 1.8 || (sampleX > 2.8 && abs(sampleZ) < shadowWidth)) ? 0.0 : 1.0;
    }
    return 1.0;
  }

  vec2 sampleDirectComplexWave(float sampleX, float sampleY, float sampleZ) {
    float realPart = 0.0;
    float imagPart = 0.0;
    for (int i = 0; i < ${MAX_WAVES}; i += 1) {
      if (i >= uDirectWaveCount) break;
      vec3 rel = vec3(sampleX, sampleY, sampleZ) - uDirectOrigin[i];
      float longitudinal = dot(rel, uDirectDirection[i]);
      float upCoord = dot(rel, uDirectTransverse[i]);
      float sideCoord = dot(rel, uDirectSide[i]);
      float radius = length(vec2(upCoord, sideCoord));
      float angle = atan(sideCoord, upCoord);
      vec4 wp = uDirectWaveParams[i];
      vec4 sp = uDirectShapeParams[i];
      vec4 kp = uDirectKindParams[i];
      float envelope = exp(-sp.x * max(0.0, longitudinal));
      float amp = wp.w * envelope;
      int phaseMode = int(sp.w + 0.5);
      if (phaseMode == 3) {
        realPart += amp * sin(wp.x * longitudinal + wp.y) * cos(wp.z * uTime);
        continue;
      }
      float phase = wp.x * longitudinal - wp.z * uTime + wp.y;
      if (phaseMode == 1) phase += 3.14159265359;
      else if (phaseMode == 2) phase += 1.57079632679;
      else if (phaseMode == 4) phase = wp.x * radius - wp.z * uTime + wp.y + angle;
      else if (phaseMode == 5) phase = wp.x * radius - wp.z * uTime + wp.y - angle;
      else if (phaseMode == 6 || phaseMode == 7) phase += sp.z * angle;
      float beamWeight = kp.w > 0.5 ? 1.0 : exp(-(radius * radius) / (2.0 * sp.y * sp.y));
      float wAmp = amp * beamWeight;
      realPart += wAmp * cos(phase);
      imagPart += wAmp * sin(phase);
    }
    return vec2(realPart, imagPart);
  }
`;

const DETECTOR_RESPONSE_VERTEX_SHADER = `
  varying vec2 vUv;
  void main() {
    vUv = position.xy * 0.5 + 0.5;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;
const DETECTOR_FIELD_FRAGMENT_SHADER = `
  uniform sampler2D uEmitterPhase;
  uniform sampler2D uEmitterAmplitude;
  uniform sampler2D uEmitterPolarization;
  uniform sampler2D uEmitterSide;
  uniform float uEmitterCount;
  uniform float uTime;
  uniform float uDetectorX;
  uniform float uDetectorSpan;
  uniform float uPaddedSpan;
  uniform float uEmitterTextureWidth;
  varying vec2 vUv;

  const int MAX_EMITTERS = 1400;
  ${DIRECT_FIELD_COMMON_GLSL}

  void main() {
    float y = (vUv.y - 0.5) * uPaddedSpan;
    float z = (vUv.x - 0.5) * uDetectorSpan;
    if (uDirectField) {
      vec2 waveVal = sampleDirectComplexWave(uDetectorX, y, z);
      gl_FragColor = vec4(waveVal.x, waveVal.y, 0.0, 1.0);
      return;
    }
    float realPart = 0.0;
    float imaginaryPart = 0.0;
    for (int index = 0; index < MAX_EMITTERS; index += 1) {
      if (float(index) >= uEmitterCount) break;
      vec2 emitterUv = vec2((float(index) + 0.5) / uEmitterTextureWidth, 0.5);
      vec4 phaseData = texture2D(uEmitterPhase, emitterUv);
      vec4 amplitudeData = texture2D(uEmitterAmplitude, emitterUv);
      vec4 polarizationData = texture2D(uEmitterPolarization, emitterUv);
      vec4 sideData = texture2D(uEmitterSide, emitterUv);
      vec3 offset = vec3(uDetectorX, y, z) - phaseData.xyz;
      float distanceToEmitter = max(length(offset), 0.000001);
      float invDistance = 1.0 / distanceToEmitter;
      vec3 propagation = offset * invDistance;
      vec3 transverse = polarizationData.xyz;
      vec3 polarization = transverse - dot(transverse, propagation) * propagation;
      float polarizationLength = length(polarization);
      if (polarizationLength < 0.000001) {
        vec3 side = sideData.xyz;
        polarization = side - dot(side, propagation) * propagation;
        polarizationLength = length(polarization);
      }
      if (amplitudeData.w > 0.0) {
        float srcMag = length(transverse);
        polarization = mix(polarization, propagation * srcMag, amplitudeData.w);
        polarizationLength = length(polarization);
      }
      float amplitude = amplitudeData.z * polarizationLength * invDistance;
      float phase = phaseData.w * distanceToEmitter + amplitudeData.x - amplitudeData.y * uTime;
      realPart += amplitude * cos(phase);
      imaginaryPart += amplitude * sin(phase);
    }
    gl_FragColor = vec4(realPart, imaginaryPart, 0.0, 1.0);
  }
`;
const DETECTOR_RESPONSE_FRAGMENT_SHADER = `
  uniform sampler2D uPreviousResponse;
  uniform sampler2D uWaveField;
  uniform sampler2D uEmitterPhase;
  uniform sampler2D uEmitterAmplitude;
  uniform sampler2D uEmitterPolarization;
  uniform sampler2D uEmitterSide;
  uniform float uEmitterCount;
  uniform float uIntensityScale;
  uniform float uPilotWave;
  uniform bool uComparisonEnabled;
  uniform bool uWignerFunction;
  uniform bool uUseCachedWaveField;
  uniform bool uResetHistory;
  uniform bool uClampResponse;
  uniform bool uShowWignerNegatives;
  uniform float uClassicalDetectionTime;
  uniform float uClassicalGlowTime;
  uniform float uPilotDetectionTime;
  uniform float uPilotGlowTime;
  uniform float uTime;
  uniform float uElapsed;
  uniform float uDetectionTime;
  uniform float uGlowTime;
  uniform float uDetectorX;
  uniform float uDetectorSpan;
  uniform float uResolutionHeight;
  uniform float uPadRows;
  uniform float uInvDy;
  uniform float uFieldHeight;
  uniform float uInvFieldHeight;
  uniform float uEmitterTextureWidth;
  varying vec2 vUv;

  const int MAX_EMITTERS = 1400;
  const int WIGNER_INTERVALS = 8;
  const float WIGNER_STEP = 0.25;
  const float WIGNER_FACTOR = 0.5 / (3.0 * 3.14159265359);
  ${DIRECT_FIELD_COMMON_GLSL}

  vec3 sampleDirectClassicalElectric(float sampleY, float sampleZ) {
    vec3 displacement = vec3(0.0);
    for (int i = 0; i < ${MAX_WAVES}; i += 1) {
      if (i >= uDirectWaveCount) break;
      vec3 rel = vec3(uDetectorX, sampleY, sampleZ) - uDirectOrigin[i];
      float longitudinal = dot(rel, uDirectDirection[i]);
      float upCoord = dot(rel, uDirectTransverse[i]);
      float sideCoord = dot(rel, uDirectSide[i]);
      float radius = length(vec2(upCoord, sideCoord));
      float angle = atan(sideCoord, upCoord);
      vec4 wp = uDirectWaveParams[i];
      vec4 sp = uDirectShapeParams[i];
      vec4 kp = uDirectKindParams[i];
      float envelope = exp(-sp.x * max(0.0, longitudinal));
      float travel = wp.x * longitudinal - wp.z * uTime + wp.y;
      int phaseMode = int(sp.w + 0.5);
      int polKind = int(kp.x + 0.5);
      if (polKind == 3) {
        if (uDirectLayerCount <= 0.0) continue;
        float gaussian = exp(-(radius * radius) / (2.0 * sp.y * sp.y));
        float handedness = (phaseMode == 5 || phaseMode == 7) ? -1.0 : 1.0;
        float vortexPhase = (phaseMode == 6 || phaseMode == 7) ? travel + sp.z * angle : travel;
        float carrier = phaseMode == 2
          ? cos(vortexPhase)
          : phaseMode == 1
            ? -sin(vortexPhase)
            : phaseMode == 3
              ? sin(wp.x * longitudinal + wp.y) * cos(wp.z * uTime)
              : sin(vortexPhase);
        float magnitude = wp.w * envelope * gaussian;
        bool isCircular = (phaseMode == 4 || phaseMode == 5 || phaseMode == 6 || phaseMode == 7);
        vec3 electric = isCircular
          ? (uDirectTransverse[i] * cos(vortexPhase) + uDirectSide[i] * (handedness * sin(vortexPhase))) * magnitude
          : uDirectTransverse[i] * (magnitude * carrier);
        if (abs(kp.y) > 0.0) {
          float cs = cos(kp.y);
          float sn = sin(kp.y);
          float eT = dot(electric, uDirectTransverse[i]);
          float eS = dot(electric, uDirectSide[i]);
          electric = electric * cs + (uDirectSide[i] * eT - uDirectTransverse[i] * eS) * sn;
        }
        float electricEnergy = dot(electric, electric);
        float fieldScale = uDirectLayerCount;
        if (kp.z > 0.5) {
          float tensorGaussian = clamp(clamp(electricEnergy, 0.0, 1.0) * clamp(gaussian, 0.0, 1.0), 0.0, 1.0);
          fieldScale = tensorGaussian * uDirectLayerCount;
        }
        displacement += electric * fieldScale;
        continue;
      }
      float sampleVal;
      if (phaseMode == 1) sampleVal = -sin(travel);
      else if (phaseMode == 2) sampleVal = cos(travel);
      else if (phaseMode == 3) sampleVal = sin(wp.x * longitudinal + wp.y) * cos(wp.z * uTime);
      else if (phaseMode == 4) sampleVal = sin(wp.x * radius - wp.z * uTime + wp.y + angle);
      else if (phaseMode == 5) sampleVal = sin(wp.x * radius - wp.z * uTime + wp.y - angle);
      else if (phaseMode == 6 || phaseMode == 7) sampleVal = sin(travel + sp.z * angle);
      else sampleVal = sin(travel);
      float rawContrib = wp.w * sampleVal * envelope;
      float contrib = (uDirectUseConstructive ? abs(rawContrib) : 0.0) + (uDirectUseSuperposition ? rawContrib : 0.0);
      if (polKind == 2) displacement += uDirectDirection[i] * contrib;
      else if (polKind == 1) displacement += uDirectTransverse[i] * contrib;
      else displacement.y += contrib;
    }
    return displacement;
  }

  float sampleDirectPilotCurrent(float sampleY, float sampleZ) {
    float stepX = 0.001;
    vec2 center = sampleDirectComplexWave(uDetectorX, sampleY, sampleZ);
    vec2 ahead = sampleDirectComplexWave(uDetectorX + stepX, sampleY, sampleZ);
    vec2 behind = sampleDirectComplexWave(uDetectorX - stepX, sampleY, sampleZ);
    vec2 deriv = (ahead - behind) / (2.0 * stepX);
    float weightedK = 0.0;
    float refWeight = 0.0;
    for (int i = 0; i < ${MAX_WAVES}; i += 1) {
      if (i >= uDirectWaveCount) break;
      vec3 rel = vec3(uDetectorX, sampleY, sampleZ) - uDirectOrigin[i];
      float longitudinal = dot(rel, uDirectDirection[i]);
      float upCoord = dot(rel, uDirectTransverse[i]);
      float sideCoord = dot(rel, uDirectSide[i]);
      float radius = length(vec2(upCoord, sideCoord));
      vec4 wp = uDirectWaveParams[i];
      vec4 sp = uDirectShapeParams[i];
      vec4 kp = uDirectKindParams[i];
      int phaseMode = int(sp.w + 0.5);
      if (phaseMode == 3) continue;
      float amp = wp.w * exp(-sp.x * max(0.0, longitudinal));
      float beamWeight = kp.w > 0.5 ? 1.0 : exp(-(radius * radius) / (2.0 * sp.y * sp.y));
      float w = abs(amp * beamWeight);
      weightedK += w * wp.x;
      refWeight += w;
    }
    float refK = refWeight > 0.0 ? weightedK / refWeight : 1.0;
    float currentX = center.x * deriv.y - center.y * deriv.x;
    return max(0.0, currentX) / max(refK, 0.000001);
  }

  vec2 sampleFieldTexel(float rowIdx) {
    float clampedRow = clamp(rowIdx, 0.0, uFieldHeight - 1.0);
    return texture2D(uWaveField, vec2(vUv.x, (clampedRow + 0.5) * uInvFieldHeight)).xy;
  }

  vec2 sampleCachedWignerWave(float fRow) {
    float idx = floor(fRow);
    float t = fRow - idx;
    if (t < 0.0001) return sampleFieldTexel(idx);
    if (t > 0.9999) return sampleFieldTexel(idx + 1.0);
    vec2 p0 = sampleFieldTexel(idx - 1.0);
    vec2 p1 = sampleFieldTexel(idx);
    vec2 p2 = sampleFieldTexel(idx + 1.0);
    vec2 p3 = sampleFieldTexel(idx + 2.0);
    float t2 = t * t;
    float t3 = t2 * t;
    return 0.5 * (
      2.0 * p1
      + (-p0 + p2) * t
      + (2.0 * p0 - 5.0 * p1 + 4.0 * p2 - p3) * t2
      + (-p0 + 3.0 * p1 - 3.0 * p2 + p3) * t3
    );
  }

  vec2 sampleWignerWave(float sampleY, float sampleZ) {
    if (uDirectField) return sampleDirectComplexWave(uDetectorX, sampleY, sampleZ);
    float realPart = 0.0;
    float imaginaryPart = 0.0;
    for (int index = 0; index < MAX_EMITTERS; index += 1) {
      if (float(index) >= uEmitterCount) break;
      vec2 emitterUv = vec2((float(index) + 0.5) / uEmitterTextureWidth, 0.5);
      vec4 phaseData = texture2D(uEmitterPhase, emitterUv);
      vec4 amplitudeData = texture2D(uEmitterAmplitude, emitterUv);
      vec4 polarizationData = texture2D(uEmitterPolarization, emitterUv);
      vec4 sideData = texture2D(uEmitterSide, emitterUv);
      vec3 offset = vec3(uDetectorX, sampleY, sampleZ) - phaseData.xyz;
      float distanceToEmitter = max(length(offset), 0.000001);
      float invDistance = 1.0 / distanceToEmitter;
      vec3 propagation = offset * invDistance;
      vec3 transverse = polarizationData.xyz;
      vec3 polarization = transverse - dot(transverse, propagation) * propagation;
      float polarizationLength = length(polarization);
      if (polarizationLength < 0.000001) {
        vec3 side = sideData.xyz;
        polarization = side - dot(side, propagation) * propagation;
        polarizationLength = length(polarization);
      }
      if (amplitudeData.w > 0.0) {
        float srcMag = length(transverse);
        polarization = mix(polarization, propagation * srcMag, amplitudeData.w);
        polarizationLength = length(polarization);
      }
      float amplitude = amplitudeData.z * polarizationLength * invDistance;
      float phase = phaseData.w * distanceToEmitter + amplitudeData.x - amplitudeData.y * uTime;
      realPart += amplitude * cos(phase);
      imaginaryPart += amplitude * sin(phase);
    }
    return vec2(realPart, imaginaryPart);
  }

  void main() {
    float y = (vUv.y - 0.5) * uDetectorSpan;
    float z = (vUv.x - 0.5) * uDetectorSpan;
    vec4 previous = uResetHistory ? vec4(0.0) : texture2D(uPreviousResponse, vUv);

    if (uWignerFunction) {
      float integral = 0.0;
      if (uUseCachedWaveField) {
        float rowCenter = vUv.y * uResolutionHeight - 0.5 + uPadRows;
        vec2 centerWave = sampleCachedWignerWave(rowCenter);
        integral = dot(centerWave, centerWave);
        for (int sampleIndex = 1; sampleIndex <= WIGNER_INTERVALS; sampleIndex += 1) {
          float shift = float(sampleIndex) * WIGNER_STEP * uInvDy;
          vec2 plusWave = sampleCachedWignerWave(rowCenter + shift);
          vec2 minusWave = sampleCachedWignerWave(rowCenter - shift);
          float weight = sampleIndex == WIGNER_INTERVALS ? 1.0 : (sampleIndex == 2 || sampleIndex == 4 || sampleIndex == 6 ? 2.0 : 4.0);
          integral += weight * dot(plusWave, minusWave);
        }
      } else {
        vec2 centerWave = sampleWignerWave(y, z);
        integral = dot(centerWave, centerWave);
        for (int sampleIndex = 1; sampleIndex <= WIGNER_INTERVALS; sampleIndex += 1) {
          float offset = float(sampleIndex) * WIGNER_STEP;
          vec2 plusWave = sampleWignerWave(y + offset, z);
          vec2 minusWave = sampleWignerWave(y - offset, z);
          float weight = sampleIndex == WIGNER_INTERVALS ? 1.0 : (sampleIndex == 2 || sampleIndex == 4 || sampleIndex == 6 ? 2.0 : 4.0);
          integral += weight * dot(plusWave, minusWave);
        }
      }
      float wignerValue = WIGNER_FACTOR * integral;
      if (uDirectField) wignerValue *= sampleOcclusionTransmission(uDetectorX, z);
      float signedValue = clamp(wignerValue / uIntensityScale, -1.0, 1.0);
      if (!uShowWignerNegatives) signedValue = max(0.0, signedValue);
      float average = previous.r + (abs(signedValue) - previous.r) * (1.0 - exp(-uElapsed / uDetectionTime));
      float glow = max(average, previous.g * exp(-uElapsed / uGlowTime));
      gl_FragColor = vec4(clamp(average, 0.0, 1.0), clamp(glow, 0.0, 1.0), signedValue < 0.0 ? 0.0 : 1.0, 0.0);
      return;
    }

    bool needPilot = uPilotWave > 0.5 || uComparisonEnabled;
    bool needClassical = uPilotWave <= 0.5 || uComparisonEnabled;
    float classicalIntensity = 0.0;
    float pilotCurrent = 0.0;
    vec3 primaryElectric = vec3(0.0);
    if (uDirectField) {
      float transmission = sampleOcclusionTransmission(uDetectorX, z);
      if (transmission > 0.0) {
        if (needClassical) {
          primaryElectric = sampleDirectClassicalElectric(y, z) * transmission;
          classicalIntensity = dot(primaryElectric, primaryElectric);
        }
        if (needPilot) pilotCurrent = sampleDirectPilotCurrent(y, z) * transmission;
      }
    }
    if (!uDirectField || uEmitterCount > 0.0) {
      vec3 electric = vec3(0.0);
      float waveReal = 0.0;
      float waveImaginary = 0.0;
      float derivativeReal = 0.0;
      float derivativeImaginary = 0.0;
      float weightedWaveNumber = 0.0;
      float referenceWeight = 0.0;
      for (int index = 0; index < MAX_EMITTERS; index += 1) {
        if (float(index) >= uEmitterCount) break;
        vec2 emitterUv = vec2((float(index) + 0.5) / uEmitterTextureWidth, 0.5);
        vec4 phaseData = texture2D(uEmitterPhase, emitterUv);
        vec4 amplitudeData = texture2D(uEmitterAmplitude, emitterUv);
        vec4 polarizationData = texture2D(uEmitterPolarization, emitterUv);
        vec4 sideData = texture2D(uEmitterSide, emitterUv);
        vec3 offset = vec3(uDetectorX, y, z) - phaseData.xyz;
        float distanceToEmitter = max(length(offset), 0.000001);
        float invDistance = 1.0 / distanceToEmitter;
        vec3 propagation = offset * invDistance;
        vec3 transverse = polarizationData.xyz;
        vec3 polarization = transverse - dot(transverse, propagation) * propagation;
        vec3 side = sideData.xyz;
        vec3 sidePol = side - dot(side, propagation) * propagation;
        float polarizationLength = length(polarization);
        if (polarizationLength < 0.000001) {
          polarization = sidePol;
          polarizationLength = length(polarization);
        }
        float lf = amplitudeData.w;
        if (lf > 0.0) {
          float srcMag = length(transverse);
          polarization = mix(polarization, propagation * srcMag, lf);
          polarizationLength = length(polarization);
          sidePol *= (1.0 - lf);
        }
        float effectiveDistance = distanceToEmitter;
        float obliquity = 1.0;
        if (uEdgeDiffractionMode == 2) {
          float r0 = max(1.0, length(vec3(offset.x, y, z)));
          effectiveDistance = max(0.001, length(vec3(offset.x, y, z)) - (phaseData.y * y + phaseData.z * z) / r0);
        } else if (uEdgeDiffractionMode == 3) {
          obliquity = 0.5 * (1.0 + clamp(propagation.x, -1.0, 1.0));
        } else if (uEdgeDiffractionMode == 4) {
          obliquity = max(0.0, propagation.x);
        }
        float phase = phaseData.w * effectiveDistance + amplitudeData.x - amplitudeData.y * uTime;
        float sine = sin(phase);
        float cosine = cos(phase);
        float baseAmp = amplitudeData.z * invDistance * obliquity;
        if (needClassical) {
          float circularHandedness = polarizationData.w;
          if (abs(circularHandedness) > 0.5) {
            electric += polarization * (baseAmp * cosine) + sidePol * (circularHandedness * baseAmp * sine);
          } else {
            electric += polarization * (baseAmp * sine);
          }
        }
        if (needPilot) {
          float scalarAmplitude = baseAmp * polarizationLength;
          float amplitudeDerivative = -scalarAmplitude * propagation.x * invDistance;
          float phaseDerivative = phaseData.w * propagation.x;
          waveReal += scalarAmplitude * cosine;
          waveImaginary += scalarAmplitude * sine;
          derivativeReal += amplitudeDerivative * cosine - scalarAmplitude * sine * phaseDerivative;
          derivativeImaginary += amplitudeDerivative * sine + scalarAmplitude * cosine * phaseDerivative;
          float weight = abs(scalarAmplitude);
          weightedWaveNumber += weight * phaseData.w;
          referenceWeight += weight;
        }
      }
      if (uDirectField && uEdgeCoherent) {
        vec3 combinedElectric = primaryElectric + electric;
        classicalIntensity = dot(combinedElectric, combinedElectric);
      } else {
        classicalIntensity += dot(electric, electric);
      }
      float localReferenceWaveNumber = referenceWeight > 0.0 ? weightedWaveNumber / referenceWeight : 1.0;
      pilotCurrent += max(0.0, waveReal * derivativeImaginary - waveImaginary * derivativeReal) / max(localReferenceWaveNumber, 0.000001);
    }
    float classicalAverage = previous.r + (max(0.0, classicalIntensity / uIntensityScale) - previous.r) * (1.0 - exp(-uElapsed / uClassicalDetectionTime));
    float classicalGlow = max(classicalAverage, previous.g * exp(-uElapsed / uClassicalGlowTime));
    float pilotAverage = previous.b + (max(0.0, pilotCurrent / uIntensityScale) - previous.b) * (1.0 - exp(-uElapsed / uPilotDetectionTime));
    float pilotGlow = max(pilotAverage, previous.a * exp(-uElapsed / uPilotGlowTime));
    if (uClampResponse) {
      gl_FragColor = vec4(clamp(classicalAverage, 0.0, 1.0), clamp(classicalGlow, 0.0, 1.0), clamp(pilotAverage, 0.0, 1.0), clamp(pilotGlow, 0.0, 1.0));
    } else {
      gl_FragColor = vec4(max(classicalAverage, 0.0), max(classicalGlow, 0.0), max(pilotAverage, 0.0), max(pilotGlow, 0.0));
    }
  }
`;
const DETECTOR_DISPLAY_VERTEX_SHADER = `
  uniform float uDetectorSpan;
  varying vec2 vUv;
  varying float vWorldY;
  void main() {
    vUv = uv;
    vWorldY = (uv.y - 0.5) * uDetectorSpan;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;
const DETECTOR_DISPLAY_FRAGMENT_SHADER = `
  uniform sampler2D uResponse;
  uniform vec3 uPaletteStops[4];
  uniform vec3 uMaskColor;
  uniform vec3 uWignerBgColor;
  uniform vec3 uPositiveColor;
  uniform vec3 uNegativeColor;
  uniform bool uMaskEnabled;
  uniform float uMaskHeight;
  uniform float uDetectorBrightness;
  uniform float uClassicalBrightness;
  uniform float uPilotBrightness;
  uniform bool uPilotWave;
  uniform bool uWignerFunction;
  uniform bool uComparisonEnabled;
  uniform bool uDifferenceView;
  uniform int uReferenceModelId;
  uniform int uCandidateModelId;
  varying vec2 vUv;
  varying float vWorldY;

  float scaleBrightness(float glow, float brightness) {
    float g = clamp(glow, 0.0, 1.0);
    float gamma = g > 0.0 ? pow(g, 0.65) : 0.0;
    return clamp(gamma * brightness, 0.0, 1.0);
  }

  float tanhApprox(float x) {
    float cx = clamp(x, -10.0, 10.0);
    float e2 = exp(2.0 * cx);
    return (e2 - 1.0) / (e2 + 1.0);
  }

  float evalDetectorModel(int modelId, float c, float p) {
    if (modelId == 0) return c;
    if (modelId == 1) return p;
    if (modelId == 2) return 0.5 * (c + p) * (1.0 + 0.15 / (1.0 + abs(c)));
    if (modelId == 3) return 0.5 * (c + p) + 0.08 * abs(c - p);
    if (modelId == 4) return p * (1.0 - 0.05 * tanhApprox(abs(p)));
    if (modelId == 5) return 0.7 * c + 0.3 * p;
    return c;
  }

  void main() {
    vec3 color;
    if (uMaskEnabled && abs(vWorldY) > uMaskHeight * 0.5) {
      color = uMaskColor;
    } else {
      vec4 response = texture2D(uResponse, vUv);
      if (uWignerFunction) {
        float magnitude = scaleBrightness(response.g, uDetectorBrightness);
        vec3 signColor = response.b >= 0.5 ? uPositiveColor : uNegativeColor;
        color = mix(uWignerBgColor, signColor, magnitude);
      } else if (uComparisonEnabled && uDifferenceView) {
        float classicalValue = scaleBrightness(response.g, uClassicalBrightness);
        float pilotValue = scaleBrightness(response.a, uPilotBrightness);
        float referenceValue = evalDetectorModel(uReferenceModelId, classicalValue, pilotValue);
        float candidateValue = evalDetectorModel(uCandidateModelId, classicalValue, pilotValue);
        float difference = candidateValue - referenceValue;
        vec3 differenceColor = difference >= 0.0 ? uPositiveColor : uNegativeColor;
        color = mix(uPaletteStops[0], differenceColor, clamp(abs(difference), 0.0, 1.0));
      } else {
        float value = (uPilotWave ? scaleBrightness(response.a, uPilotBrightness) : scaleBrightness(response.g, uClassicalBrightness)) * 3.0;
        if (value < 1.0) color = mix(uPaletteStops[0], uPaletteStops[1], clamp(value, 0.0, 1.0));
        else if (value < 2.0) color = mix(uPaletteStops[1], uPaletteStops[2], value - 1.0);
        else color = mix(uPaletteStops[2], uPaletteStops[3], clamp(value - 2.0, 0.0, 1.0));
      }
    }
    gl_FragColor = vec4(color, 0.98);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;
const APERTURE_EXPERIMENT_MODES = ['single-slit', 'double-slit', 'pinhole', 'grating', 'two-source'];
const SLIT_EXPERIMENT_MODES = ['single-slit', 'double-slit', 'grating'];
const EXPERIMENT_STATE_NAMES = {
  'single-slit': 'Single-slit experiment',
  'double-slit': 'Double-slit experiment',
  pinhole: 'Pinhole experiment',
  grating: 'Diffraction grating',
  'two-source': 'Two coherent sources'
};
const EXPERIMENT_MODE_BY_STATE = Object.fromEntries(Object.entries(EXPERIMENT_STATE_NAMES).map(([mode, name]) => [name, mode]));
const EXPERIMENT_PRESET_IDS = { 'single-slit': 'single-slit', 'double-slit': 'double-slit', pinhole: 'pinhole', grating: 'diffraction-grating', 'two-source': 'none' };
const EXPERIMENT_MODE_BY_PRESET = Object.fromEntries(Object.entries(EXPERIMENT_PRESET_IDS).filter(([, preset]) => preset !== 'none').map(([mode, preset]) => [preset, mode]));
const WAVE_COLORS = ['#f4bf66', '#66d5d1', '#df7d8d', '#a899ed', '#d7e681', '#7da8ec', '#f28e5d', '#86d3a5'];

function paletteWaveColor(palette, index, count = WAVE_COLORS.length) {
  if (palette === 'native') return WAVE_COLORS[index % WAVE_COLORS.length];
  return sampleColorPalette(palette, count < 2 ? 0.5 : index / (count - 1)).getStyle();
}
const PARTICLE_SHAPES = ['square', 'circle', 'vector'];

const WAVE_VERTEX_SHADER = `
  uniform float uParticleSize;
  uniform bool uTensorSplatters;
  attribute float aVectorAngle;
  attribute float aTensorGaussian;
  varying vec3 vColor;
  varying float vVectorAngle;
  varying float vTensorGaussian;
  attribute float aOcclusion;
  varying float vOcclusion;

  void main() {
    vColor = color;
    vVectorAngle = aVectorAngle;
    vTensorGaussian = aTensorGaussian;
    vOcclusion = aOcclusion;
    vec4 modelPosition = modelViewMatrix * vec4(position, 1.0);
    float tensorScale = uTensorSplatters ? mix(0.35, 1.8, aTensorGaussian) : 1.0;
    gl_PointSize = uParticleSize * tensorScale * 800.0 / max(-modelPosition.z, 1.0);
    gl_Position = projectionMatrix * modelPosition;
  }
`;

const WAVE_FRAGMENT_SHADER = `
  uniform float uOpacity;
  uniform int uShape;
  uniform vec3 uTint;
  uniform bool uTintEnabled;
  uniform bool uTensorSplatters;
  varying vec3 vColor;
  varying float vVectorAngle;
  varying float vTensorGaussian;
  varying float vOcclusion;

  void main() {
    if (vOcclusion < 0.01) discard;
    vec2 point = gl_PointCoord - 0.5;
    float cosine = cos(vVectorAngle);
    float sine = sin(vVectorAngle);
    point = vec2(cosine * point.x - sine * point.y, sine * point.x + cosine * point.y);
    if (uShape == 1 && length(point) > 0.5) discard;
    if (uShape == 2) {
      point *= 0.74;
      float shaft = step(abs(point.x), 0.1) * step(abs(point.y), 0.3);
      float head = step(0.14, point.y) * step(abs(point.x), 0.23 - point.y * 0.24);
      if (max(shaft, head) < 0.5) discard;
    }
    float splatterAlpha = uTensorSplatters ? mix(0.35, 1.0, vTensorGaussian) : 1.0;
    gl_FragColor = vec4(vColor * mix(vec3(1.0), uTint, float(uTintEnabled)), uOpacity * splatterAlpha);
  }
`;

function createFieldGeometry(particleCount) {
  const columns = Math.ceil(Math.sqrt(particleCount * 1.4));
  const rows = Math.ceil(particleCount / columns);
  const positions = new Float32Array(particleCount * 3);
  const colors = new Float32Array(particleCount * 3);
  for (let index = 0; index < particleCount; index += 1) {
      const row = Math.floor(index / columns);
      const column = index % columns;
      positions[index * 3] = (column / Math.max(columns - 1, 1) - 0.5) * FIELD_SIZE;
      positions[index * 3 + 1] = 0;
      positions[index * 3 + 2] = (row / Math.max(rows - 1, 1) - 0.5) * FIELD_SIZE;
      colors[index * 3] = 0.25;
      colors[index * 3 + 1] = 0.6;
      colors[index * 3 + 2] = 0.62;
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(positions, 3));
  geometry.setAttribute('color', new BufferAttribute(colors, 3));
  geometry.setAttribute('aVectorAngle', new BufferAttribute(new Float32Array(particleCount), 1));
  geometry.setAttribute('aTensorGaussian', new BufferAttribute(new Float32Array(particleCount), 1));
  geometry.setAttribute('aOcclusion', new BufferAttribute(new Float32Array(particleCount).fill(1), 1));
  geometry.userData.basePositions = positions.slice();
  return geometry;
}

const _scratchClearColor = new Color();

function createDetectorRenderResources(width, height, targetType = FloatType) {
  const dy = DETECTOR_TRANSVERSE_SPAN / Math.max(1, height);
  const padRows = Math.ceil(WIGNER_TRANSVERSE_INTEGRATION_RANGE / dy) + 1;
  const fieldHeight = height + 2 * padRows;
  const paddedSpan = fieldHeight * dy;
  const canCacheWaveField = targetType !== UnsignedByteType;

  const emitterTextures = Array.from({ length: 4 }, () => {
    const texture = new DataTexture(new Float32Array(DETECTOR_MAX_EMITTERS * 4), DETECTOR_MAX_EMITTERS, 1, RGBAFormat, FloatType);
    texture.minFilter = NearestFilter;
    texture.magFilter = NearestFilter;
    texture.generateMipmaps = false;
    texture.needsUpdate = true;
    return texture;
  });
  const responseTargets = Array.from({ length: 2 }, () => new WebGLRenderTarget(width, height, {
    format: RGBAFormat,
    type: targetType,
    minFilter: NearestFilter,
    magFilter: NearestFilter,
    depthBuffer: false,
    stencilBuffer: false
  }));
  responseTargets.forEach((target) => {
    target.texture.generateMipmaps = false;
    target.texture.colorSpace = '';
  });
  const fieldTarget = canCacheWaveField ? new WebGLRenderTarget(width, fieldHeight, {
    format: RGBAFormat,
    type: targetType,
    minFilter: NearestFilter,
    magFilter: NearestFilter,
    depthBuffer: false,
    stencilBuffer: false
  }) : null;
  if (fieldTarget) {
    fieldTarget.texture.generateMipmaps = false;
    fieldTarget.texture.colorSpace = '';
  }
  const fieldMaterial = canCacheWaveField ? new ShaderMaterial({
    uniforms: {
      uEmitterPhase: { value: emitterTextures[0] },
      uEmitterAmplitude: { value: emitterTextures[1] },
      uEmitterPolarization: { value: emitterTextures[2] },
      uEmitterSide: { value: emitterTextures[3] },
      uEmitterCount: { value: 0 },
      uTime: { value: 0 },
      uDetectorX: { value: DOUBLE_SLIT_DETECTOR_X },
      uDetectorSpan: { value: DETECTOR_TRANSVERSE_SPAN },
      uPaddedSpan: { value: paddedSpan },
      uEmitterTextureWidth: { value: DETECTOR_MAX_EMITTERS },
      ...createDirectFieldUniforms()
    },
    vertexShader: DETECTOR_RESPONSE_VERTEX_SHADER,
    fragmentShader: DETECTOR_FIELD_FRAGMENT_SHADER,
    depthTest: false,
    depthWrite: false,
    blending: NoBlending,
    toneMapped: false
  }) : null;
  const responseMaterial = new ShaderMaterial({
    uniforms: {
      uPreviousResponse: { value: responseTargets[0].texture },
      uWaveField: { value: fieldTarget ? fieldTarget.texture : responseTargets[0].texture },
      uEmitterPhase: { value: emitterTextures[0] },
      uEmitterAmplitude: { value: emitterTextures[1] },
      uEmitterPolarization: { value: emitterTextures[2] },
      uEmitterSide: { value: emitterTextures[3] },
      uEmitterCount: { value: 0 },
      uIntensityScale: { value: 1 },
      uPilotWave: { value: 0 },
      uComparisonEnabled: { value: false },
      uWignerFunction: { value: false },
      uUseCachedWaveField: { value: canCacheWaveField },
      uResetHistory: { value: false },
      uClampResponse: { value: targetType === UnsignedByteType },
      uShowWignerNegatives: { value: true },
      uClassicalDetectionTime: { value: 1 },
      uClassicalGlowTime: { value: 3 },
      uPilotDetectionTime: { value: 1 },
      uPilotGlowTime: { value: 3 },
      uTime: { value: 0 },
      uElapsed: { value: 0 },
      uDetectionTime: { value: 1 },
      uGlowTime: { value: 3 },
      uDetectorX: { value: DOUBLE_SLIT_DETECTOR_X },
      uDetectorSpan: { value: DETECTOR_TRANSVERSE_SPAN },
      uResolutionHeight: { value: height },
      uPadRows: { value: padRows },
      uInvDy: { value: 1 / dy },
      uFieldHeight: { value: fieldHeight },
      uInvFieldHeight: { value: 1 / fieldHeight },
      uEmitterTextureWidth: { value: DETECTOR_MAX_EMITTERS },
      ...createDirectFieldUniforms()
    },
    vertexShader: DETECTOR_RESPONSE_VERTEX_SHADER,
    fragmentShader: DETECTOR_RESPONSE_FRAGMENT_SHADER,
    depthTest: false,
    depthWrite: false,
    blending: NoBlending,
    toneMapped: false
  });
  const displayMaterial = new ShaderMaterial({
    uniforms: {
      uResponse: { value: responseTargets[0].texture },
      uPaletteStops: { value: DETECTOR_PALETTE_COLORS.thermal },
      uMaskColor: { value: DETECTOR_MASK_COLOR },
      uWignerBgColor: { value: DETECTOR_WIGNER_BG_COLOR },
      uPositiveColor: { value: DETECTOR_POSITIVE_COLOR },
      uNegativeColor: { value: DETECTOR_NEGATIVE_COLOR },
      uMaskEnabled: { value: false },
      uMaskHeight: { value: APERTURE_SCREEN_HEIGHT },
      uDetectorSpan: { value: DETECTOR_TRANSVERSE_SPAN },
      uDetectorBrightness: { value: 1 },
      uClassicalBrightness: { value: 1 },
      uPilotBrightness: { value: 1 },
      uPilotWave: { value: false },
      uWignerFunction: { value: false },
      uComparisonEnabled: { value: false },
      uDifferenceView: { value: false },
      uReferenceModelId: { value: 0 },
      uCandidateModelId: { value: 1 }
    },
    vertexShader: DETECTOR_DISPLAY_VERTEX_SHADER,
    fragmentShader: DETECTOR_DISPLAY_FRAGMENT_SHADER,
    side: DoubleSide,
    transparent: true,
    depthWrite: true,
    toneMapped: false
  });
  const computeGeometry = new BufferGeometry();
  computeGeometry.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  const computeScene = new Scene();
  computeScene.add(new Mesh(computeGeometry, responseMaterial));
  const fieldScene = fieldMaterial ? new Scene() : null;
  if (fieldScene) fieldScene.add(new Mesh(computeGeometry, fieldMaterial));
  const computeCamera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  return {
    targetType,
    canCacheWaveField,
    emitterTextures,
    responseTargets,
    fieldTarget,
    fieldMaterial,
    responseMaterial,
    displayMaterial,
    computeGeometry,
    computeScene,
    fieldScene,
    computeCamera,
    historyIndex: 0,
    dispose() {
      emitterTextures.forEach((texture) => texture.dispose());
      responseTargets.forEach((target) => target.dispose());
      fieldTarget?.dispose();
      fieldMaterial?.dispose();
      responseMaterial.dispose();
      displayMaterial.dispose();
      computeGeometry.dispose();
    }
  };
}

function createClassicDetectorGeometry(resolution) {
  const binCount = resolution ** 2;
  const positions = new Float32Array(binCount * 18);
  const colors = new Float32Array(binCount * 18);
  const binWidth = DETECTOR_TRANSVERSE_SPAN / resolution;
  const baseColor = DETECTOR_PALETTE_COLORS.thermal[0];
  for (let yBin = 0; yBin < resolution; yBin += 1) {
    const bottom = -DETECTOR_TRANSVERSE_SPAN / 2 + yBin * binWidth;
    const top = bottom + binWidth;
    for (let zBin = 0; zBin < resolution; zBin += 1) {
      const left = -DETECTOR_TRANSVERSE_SPAN / 2 + zBin * binWidth;
      const right = left + binWidth;
      const bin = yBin * resolution + zBin;
      positions.set([
        0.075, bottom, left,
        0.075, top, right,
        0.075, top, left,
        0.075, bottom, left,
        0.075, bottom, right,
        0.075, top, right
      ], bin * 18);
      for (let vertex = 0; vertex < 6; vertex += 1) {
        const colorOffset = (bin * 6 + vertex) * 3;
        colors[colorOffset] = baseColor.r;
        colors[colorOffset + 1] = baseColor.g;
        colors[colorOffset + 2] = baseColor.b;
      }
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(positions, 3));
  geometry.setAttribute('color', new BufferAttribute(colors, 3));
  geometry.userData.responses = Array.from({ length: binCount }, () => ({
    average: 0,
    glow: 0,
    wignerSign: 0.5,
    classical: { average: 0, glow: 0 },
    pilotWave: { average: 0, glow: 0 },
    wignerGpu: { average: 0, glow: 0 }
  }));
  return geometry;
}

const _combinedSampleScratch = { classical: 0, pilotWave: 0, density: 0, currentX: 0, referenceWaveNumber: 1 };
const _scoreWignerScratch = {};

function sampleDetectorModelIntensities({ waves, activeWaves = null, waveCount, interferenceModes, experimentMode, occlusionPreset = 'none', edgeDiffractionMode = 'huygens', edgeCombinationMode = 'normalized-coherent', apertureSettings = DEFAULT_APERTURE_SETTINGS, apertureField, x, y, z, time, includeWignerGpu = false, intensityScale = null }) {
  const sliceWaves = activeWaves ?? waves.slice(0, waveCount);
  const directFieldMode = experimentMode === 'field';
  let scale = intensityScale;
  if (scale === null) {
    const totalAmplitude = directFieldMode
      ? sliceWaves.reduce((total, wave) => total + (wave.enabled === false ? 0 : Math.abs(Number(wave.amplitude) || 0)), 0)
      : getApertureTotalAmplitude(apertureField);
    scale = Math.max(0.001, 4 * totalAmplitude ** 2 / (directFieldMode ? 1 : DOUBLE_SLIT_DETECTOR_X ** 2));
  }
  const transmission = directFieldMode
    ? calculateOcclusionTransmission(occlusionPreset, x, z, y, apertureSettings)
    : 1;
  let classicalIntensity;
  let pilotWaveCurrent;
  if (directFieldMode) {
    let primaryElectric = { x: 0, y: 0, z: 0 };
    if (transmission <= 0) {
      classicalIntensity = 0;
      pilotWaveCurrent = 0;
    } else {
      const field = calculateWaveDisplacementAndTensorGaussian(sliceWaves, x, z, time, interferenceModes, y).displacement;
      primaryElectric = { x: field.x * transmission, y: field.y * transmission, z: field.z * transmission };
      classicalIntensity = primaryElectric.x ** 2 + primaryElectric.y ** 2 + primaryElectric.z ** 2;
      pilotWaveCurrent = samplePilotWaveCurrent(sliceWaves, x, y, z, time, null).forwardFlux * transmission;
    }
    if (apertureField?.emitters?.length) {
      if (isCoherentEdgeCombination(edgeCombinationMode)) {
        const edgeElectric = sampleApertureField(apertureField, x, y, z, time, edgeDiffractionMode).electric;
        const tx = primaryElectric.x + edgeElectric.x;
        const ty = primaryElectric.y + edgeElectric.y;
        const tz = primaryElectric.z + edgeElectric.z;
        classicalIntensity = tx * tx + ty * ty + tz * tz;
      } else {
        classicalIntensity += sampleApertureFieldFast(apertureField, x, y, z, time, edgeDiffractionMode);
      }
      sampleApertureFieldCombined(apertureField, x, y, z, time, _combinedSampleScratch, edgeDiffractionMode);
      pilotWaveCurrent += _combinedSampleScratch.pilotWave;
    }
  } else {
    sampleApertureFieldCombined(apertureField, x, y, z, time, _combinedSampleScratch, edgeDiffractionMode);
    classicalIntensity = _combinedSampleScratch.classical;
    pilotWaveCurrent = _combinedSampleScratch.pilotWave;
  }
  const wignerGpu = includeWignerGpu
    ? Math.max(-1, Math.min(1, (sampleTransverseWignerFunction(sliceWaves, x, y, z, time, apertureField) * transmission) / scale))
    : 0;
  return { classical: classicalIntensity / scale, pilotWave: pilotWaveCurrent / scale, wignerGpu };
}

function scaleDetectorBrightness(glow, brightness) {
  return Math.min(1, Math.pow(Math.min(1, Math.max(0, glow)), 0.65) * brightness);
}

function scaleSignedDetectorBrightness(value, brightness) {
  return Math.sign(value) * scaleDetectorBrightness(Math.abs(value), brightness);
}

function sampleGpuWignerValue(values, y, z, resolution = WIGNER_GPU_RESOLUTION) {
  if (!values) return null;
  const row = Math.min(resolution - 1, Math.max(0, Math.floor((y / DETECTOR_TRANSVERSE_SPAN + 0.5) * resolution)));
  const column = Math.min(resolution - 1, Math.max(0, Math.floor((z / DETECTOR_TRANSVERSE_SPAN + 0.5) * resolution)));
  return values[(row * resolution + column) * 4];
}

function createCpuWignerFallbackGrid({ waves, waveCount, apertureField, time, intensityScale, resolution, scratch = null }) {
  const raw = computeTransverseWignerGrid(waves.slice(0, waveCount), apertureField, DOUBLE_SLIT_DETECTOR_X, DETECTOR_TRANSVERSE_SPAN, resolution, time, null, scratch);
  const pixelCount = resolution * resolution;
  const values = new Float32Array(pixelCount * 4);
  const invScale = 1 / Math.max(intensityScale, 0.001);
  for (let i = 0; i < pixelCount; i += 1) {
    values[i * 4] = Math.max(-1, Math.min(1, raw[i] * invScale));
  }
  return values;
}

function updateDetectorComparisonScores({ scoreResponses, waves, waveCount, interferenceModes, experimentMode, occlusionPreset = 'none', edgeDiffractionMode = 'huygens', edgeCombinationMode = 'normalized-coherent', apertureSettings = DEFAULT_APERTURE_SETTINGS, apertureField, time, elapsed, comparison, onScores, wignerGpuValues = null, wignerGpuResolution = WIGNER_GPU_RESOLUTION }) {
  const referenceModel = comparison.referenceModel;
  const candidateModel = comparison.candidateModel;
  const activeWaves = waves.slice(0, waveCount);
  const directFieldMode = experimentMode === 'field';
  const totalAmplitude = directFieldMode
    ? activeWaves.reduce((total, wave) => total + (wave.enabled === false ? 0 : Math.abs(Number(wave.amplitude) || 0)), 0)
    : getApertureTotalAmplitude(apertureField);
  const intensityScale = Math.max(0.001, 4 * totalAmplitude ** 2 / (directFieldMode ? 1 : DOUBLE_SLIT_DETECTOR_X ** 2));
  const invScale = 1 / intensityScale;
  const cpuWignerScoreGrid = wignerGpuValues
    ? null
    : computeTransverseWignerGrid(activeWaves, apertureField, DOUBLE_SLIT_DETECTOR_X, DETECTOR_TRANSVERSE_SPAN, DETECTOR_SCORE_GRID_RESOLUTION, time, null, _scoreWignerScratch);
  const referenceValues = [];
  const candidateValues = [];
  const modelValues = Object.fromEntries(DETECTOR_COMPARISON_MODELS.map((model) => [model, []]));
  for (let yIndex = 0; yIndex < DETECTOR_SCORE_GRID_RESOLUTION; yIndex += 1) {
    const y = ((yIndex + 0.5) / DETECTOR_SCORE_GRID_RESOLUTION - 0.5) * DETECTOR_TRANSVERSE_SPAN;
    for (let zIndex = 0; zIndex < DETECTOR_SCORE_GRID_RESOLUTION; zIndex += 1) {
      const z = ((zIndex + 0.5) / DETECTOR_SCORE_GRID_RESOLUTION - 0.5) * DETECTOR_TRANSVERSE_SPAN;
      const index = yIndex * DETECTOR_SCORE_GRID_RESOLUTION + zIndex;
      const transmission = directFieldMode
        ? calculateOcclusionTransmission(occlusionPreset, DOUBLE_SLIT_DETECTOR_X, z, y, apertureSettings)
        : 1;
      const intensities = sampleDetectorModelIntensities({ waves, activeWaves, waveCount, interferenceModes, experimentMode, occlusionPreset, edgeDiffractionMode, edgeCombinationMode, apertureSettings, apertureField, x: DOUBLE_SLIT_DETECTOR_X, y, z, time, includeWignerGpu: false, intensityScale });
      if (wignerGpuValues) {
        const gpuWignerValue = sampleGpuWignerValue(wignerGpuValues, y, z, wignerGpuResolution);
        if (gpuWignerValue !== null) intensities.wignerGpu = gpuWignerValue * transmission;
      } else if (cpuWignerScoreGrid) {
        intensities.wignerGpu = Math.max(-1, Math.min(1, cpuWignerScoreGrid[index] * transmission * invScale));
      }
      const response = scoreResponses[index];
      response.classical = advanceDetectorResponse(response.classical, intensities.classical, elapsed, comparison.classical.detectionTime, comparison.classical.glowTime);
      response.pilotWave = advanceDetectorResponse(response.pilotWave, intensities.pilotWave, elapsed, comparison.pilotWave.detectionTime, comparison.pilotWave.glowTime);
      response.wignerGpu = advanceDetectorResponse(response.wignerGpu, Math.abs(intensities.wignerGpu), elapsed, comparison.wignerGpu.detectionTime, comparison.wignerGpu.glowTime);
      response.wignerGpuSign = Math.sign(intensities.wignerGpu);
      const classicalValue = scaleDetectorBrightness(response.classical.glow, comparison.classical.brightness);
      const pilotWaveValue = scaleDetectorBrightness(response.pilotWave.glow, comparison.pilotWave.brightness);
      const wignerValue = scaleSignedDetectorBrightness(response.wignerGpuSign * response.wignerGpu.glow, comparison.wignerGpu.brightness);
      const values = evaluateDetectorModelSample({ classicalValue, pilotWaveValue, wignerValue });
      DETECTOR_COMPARISON_MODELS.forEach((model) => modelValues[model].push(values[model]));
      referenceValues.push(values[referenceModel]);
      candidateValues.push(values[candidateModel]);
    }
  }
  onScores({
    ...summarizeModelDifference(referenceValues, candidateValues),
    referenceModel,
    candidateModel,
    rankings: attachRankingDiagnostics(rankModelOutputs(modelValues, referenceModel), modelValues, referenceModel)
  });
}

function clearDetectorResponses(gl, resources) {
  const currentTarget = gl.getRenderTarget();
  const previousClearColor = gl.getClearColor(_scratchClearColor);
  const previousClearAlpha = gl.getClearAlpha();
  gl.setClearColor(0x000000, 0);
  resources.responseTargets.forEach((target) => {
    gl.setRenderTarget(target);
    gl.clear(true, false, false);
  });
  gl.setRenderTarget(currentTarget);
  gl.setClearColor(previousClearColor, previousClearAlpha);
  resources.historyIndex = 0;
}

function createPinholeScreenGeometry() {
  const divisions = 128;
  const positions = [];
  const cellSize = DETECTOR_TRANSVERSE_SPAN / divisions;
  for (let yIndex = 0; yIndex < divisions; yIndex += 1) {
    const bottom = -DETECTOR_TRANSVERSE_SPAN / 2 + yIndex * cellSize;
    const top = bottom + cellSize;
    for (let zIndex = 0; zIndex < divisions; zIndex += 1) {
      const left = -DETECTOR_TRANSVERSE_SPAN / 2 + zIndex * cellSize;
      const right = left + cellSize;
      const closestY = Math.max(bottom, Math.min(0, top));
      const closestZ = Math.max(left, Math.min(0, right));
      if (closestY ** 2 + closestZ ** 2 < PINHOLE_RADIUS ** 2) continue;
      positions.push(
        DOUBLE_SLIT_SCREEN_X, bottom, left,
        DOUBLE_SLIT_SCREEN_X, top, left,
        DOUBLE_SLIT_SCREEN_X, top, right,
        DOUBLE_SLIT_SCREEN_X, bottom, left,
        DOUBLE_SLIT_SCREEN_X, top, right,
        DOUBLE_SLIT_SCREEN_X, bottom, right
      );
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  return geometry;
}

function SlitScreen({ experimentMode, apertureSettings }) {
  const wallSegments = useMemo(() => {
    const { centers, widths, wallMargin, screenPosition, screenRotation } = getSlitGeometry(experimentMode, apertureSettings);
    const openings = centers.map((center, index) => ({ center, start: center - widths[index] / 2, end: center + widths[index] / 2 }))
      .sort((left, right) => left.start - right.start);
    const result = [];
    let cursor = -FIELD_SIZE / 2;
    openings.forEach(({ center, start, end }, index) => {
      if (start > cursor) result.push({ key: `side-${index}`, start: cursor, end: start, height: APERTURE_SCREEN_HEIGHT, y: 0 });
      if (wallMargin > 0) {
        result.push({ key: `top-${index}`, start, end, height: wallMargin, y: APERTURE_SCREEN_HEIGHT / 2 - wallMargin / 2 });
        result.push({ key: `bottom-${index}`, start, end, height: wallMargin, y: -APERTURE_SCREEN_HEIGHT / 2 + wallMargin / 2 });
      }
      cursor = Math.max(cursor, end);
    });
    if (cursor < FIELD_SIZE / 2) result.push({ key: 'side-end', start: cursor, end: FIELD_SIZE / 2, height: APERTURE_SCREEN_HEIGHT, y: 0 });
    return { segments: result, screenPosition, screenRotation };
  }, [apertureSettings, experimentMode]);
  const { segments, screenPosition, screenRotation } = wallSegments;
  return (
    <group position={[screenPosition.x, screenPosition.y, screenPosition.z]} rotation={[screenRotation.x, screenRotation.y, screenRotation.z, 'ZYX']}>
      {segments.map(({ key, start, end, height, y }) => <mesh key={key} position={[0, y, (start + end) / 2]} rotation={[0, Math.PI / 2, 0]}>
        <boxGeometry args={[end - start, height, APERTURE_SCREEN_DEPTH]} />
        <meshBasicMaterial color="#203640" transparent={apertureSettings.slitOpacity < 1} opacity={apertureSettings.slitOpacity} depthWrite={apertureSettings.slitOpacity >= 1} side={DoubleSide} />
      </mesh>)}
    </group>
  );
}

function TwoSourceMarkers() {
  return <group>
    {TWO_SOURCE_CENTERS.map((z) => <mesh key={z} position={[0, 0, z]}>
      <sphereGeometry args={[0.18, 16, 12]} />
      <meshBasicMaterial color="#f4bf66" toneMapped={false} />
    </mesh>)}
  </group>;
}

function PinholeScreen() {
  const geometry = useMemo(createPinholeScreenGeometry, []);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return <mesh geometry={geometry}>
    <meshBasicMaterial color="#203640" transparent opacity={0.2} side={DoubleSide} />
  </mesh>;
}

function SierpinskiCarpet3D() {
  const blocks = useMemo(() => {
    const items = [];
    const levels = 3;
    const grid = 3 ** levels; // 27x27 matching the first 3 levels of sierpinskiCarpetPass
    const cellXSize = 9 / grid;
    const cellZSize = 18 / grid;
    for (let ix = 0; ix < grid; ix += 1) {
      for (let iz = 0; iz < grid; iz += 1) {
        let cx = ix;
        let cz = iz;
        let blocked = false;
        let depth = levels;
        for (let level = 0; level < levels; level += 1) {
          if (cx % 3 === 1 && cz % 3 === 1) {
            blocked = true;
            depth = level;
            break;
          }
          cx = Math.floor(cx / 3);
          cz = Math.floor(cz / 3);
        }
        if (!blocked) continue;
        // Only emit the cell at its own scale (avoid overlapping duplicates).
        const scale = 3 ** depth;
        if (depth > 0 && (ix % scale !== Math.floor(scale / 2) || iz % scale !== Math.floor(scale / 2))) {
          continue;
        }
        items.push({
          key: `${depth}-${ix}-${iz}`,
          x: (ix + 0.5) * cellXSize,
          z: -9 + (iz + 0.5) * cellZSize,
          sx: cellXSize * scale,
          sz: cellZSize * scale,
          sy: 0.7 + depth * 0.45
        });
      }
    }
    return items;
  }, []);
  return (
    <group aria-label="Sierpinski carpet 3D occlusion">
      {blocks.map(({ key, x, z, sx, sy, sz }) => (
        <mesh key={key} position={[x, sy * 0.5 - 1.35, z]}>
          <boxGeometry args={[sx, sy, sz]} />
          <meshStandardMaterial color="#3c6e7d" roughness={0.55} metalness={0.18} transparent opacity={0.82} />
        </mesh>
      ))}
    </group>
  );
}

function UnilluminableRoom3D({ showShadow = true }) {
  const widthX = 8.2 - 1.5; // 6.7
  const centerX = (1.5 + 8.2) * 0.5; // 4.85
  const depthZ = 8.4; // |z| < 4.2
  const heightY = 3.2;
  const centerY = -1.35 + heightY * 0.5;
  const wallThick = 0.14;
  return (
    <group aria-label="Unilluminable room 3D occlusion">
      {/* Semi-transparent interior volume matching the exact occlusion footprint */}
      {showShadow && <mesh position={[centerX, centerY, 0]}>
        <boxGeometry args={[widthX, heightY, depthZ]} />
        <meshBasicMaterial color="#182b36" transparent opacity={0.34} side={DoubleSide} depthWrite={false} />
      </mesh>}
      {/* Front, back, and side walls */}
      <mesh position={[1.5 + wallThick * 0.5, centerY, 0]}>
        <boxGeometry args={[wallThick, heightY, depthZ]} />
        <meshStandardMaterial color="#325360" roughness={0.55} metalness={0.25} transparent opacity={0.62} />
      </mesh>
      <mesh position={[8.2 - wallThick * 0.5, centerY, 0]}>
        <boxGeometry args={[wallThick, heightY, depthZ]} />
        <meshStandardMaterial color="#325360" roughness={0.55} metalness={0.25} transparent opacity={0.62} />
      </mesh>
      <mesh position={[centerX, centerY, -4.2 + wallThick * 0.5]}>
        <boxGeometry args={[widthX, heightY, wallThick]} />
        <meshStandardMaterial color="#325360" roughness={0.55} metalness={0.25} transparent opacity={0.62} />
      </mesh>
      <mesh position={[centerX, centerY, 4.2 - wallThick * 0.5]}>
        <boxGeometry args={[widthX, heightY, wallThick]} />
        <meshStandardMaterial color="#325360" roughness={0.55} metalness={0.25} transparent opacity={0.62} />
      </mesh>
      {/* Roof frame outline */}
      <mesh position={[centerX, -1.35 + heightY, 0]}>
        <boxGeometry args={[widthX, 0.08, depthZ]} />
        <meshBasicMaterial color="#e4a458" wireframe transparent opacity={0.45} />
      </mesh>
    </group>
  );
}

function Boulder3D({ showShadow = true }) {
  const radius = 1.8;
  const centerX = 2.8;
  const shadowLength = 9 - centerX; // extends downstream to x = 9
  const backHalfWidth = radius + shadowLength * 0.32;
  const shadowGeometry = useMemo(() => {
    const geom = new BufferGeometry();
    const yBottom = -1.35;
    const yTop = 1.35;
    // Trapezoidal downstream shadow prism matching shadowWidth = 1.8 + 0.32 * (x - 2.8)
    const vertices = new Float32Array([
      // Bottom quad
      centerX, yBottom, -radius, 9, yBottom, -backHalfWidth, 9, yBottom, backHalfWidth,
      centerX, yBottom, -radius, 9, yBottom, backHalfWidth, centerX, yBottom, radius,
      // Top quad
      centerX, yTop, -radius, 9, yTop, backHalfWidth, 9, yTop, -backHalfWidth,
      centerX, yTop, -radius, centerX, yTop, radius, 9, yTop, backHalfWidth,
      // Left side (-z)
      centerX, yBottom, -radius, centerX, yTop, -radius, 9, yTop, -backHalfWidth,
      centerX, yBottom, -radius, 9, yTop, -backHalfWidth, 9, yBottom, -backHalfWidth,
      // Right side (+z)
      centerX, yBottom, radius, 9, yBottom, backHalfWidth, 9, yTop, backHalfWidth,
      centerX, yBottom, radius, 9, yTop, backHalfWidth, centerX, yTop, radius
    ]);
    geom.setAttribute('position', new BufferAttribute(vertices, 3));
    geom.computeVertexNormals();
    return geom;
  }, [backHalfWidth]);
  useEffect(() => () => shadowGeometry.dispose(), [shadowGeometry]);
  return (
    <group aria-label="Boulder 3D occlusion">
      <mesh position={[centerX, 0, 0]} scale={[1, 0.92, 1.04]}>
        <icosahedronGeometry args={[radius, 1]} />
        <meshStandardMaterial color="#465962" roughness={0.82} metalness={0.12} flatShading />
      </mesh>
      <mesh position={[centerX, 0, 0]} scale={[1.01, 0.93, 1.05]}>
        <icosahedronGeometry args={[radius, 1]} />
        <meshBasicMaterial color="#7dcacf" wireframe transparent opacity={0.18} />
      </mesh>
      {showShadow && <mesh geometry={shadowGeometry}>
        <meshBasicMaterial color="#0b1822" transparent opacity={0.28} side={DoubleSide} depthWrite={false} />
      </mesh>}
    </group>
  );
}

function NativeResolutionDetector({ apertureField, waves, waveCount, interferenceModes, experimentMode, occlusionPreset = 'none', edgeDiffractionMode = 'huygens', edgeCombinationMode = 'normalized-coherent', apertureSettings = DEFAULT_APERTURE_SETTINGS, running, timeRef, detectionTime, glowTime, detectorBrightness, detectorPalette, detectorMechanicsMode, detectorModelComparison, clearToken, maskEnabled, pixelDensity, onResolutionChange, onComparisonScores }) {
  const simulationSpeed = useContext(SimulationSpeedContext);
  const wignerMechanics = useContext(WignerMechanicsContext);
  const { gl, size } = useThree();
  const baseWidth = E2E_MODE ? Math.min(size.width, E2E_DETECTOR_MAX_DIMENSION) : size.width;
  const baseHeight = E2E_MODE ? Math.min(size.height, E2E_DETECTOR_MAX_DIMENSION) : size.height;
  const resolutionWidth = Math.min(gl.capabilities.maxTextureSize, Math.max(1, Math.round(baseWidth * gl.getPixelRatio() * pixelDensity)));
  const resolutionHeight = Math.min(gl.capabilities.maxTextureSize, Math.max(1, Math.round(baseHeight * gl.getPixelRatio() * pixelDensity)));
  const targetType = useMemo(() => selectDetectorRenderTargetType(gl), [gl]);
  const resources = useMemo(() => createDetectorRenderResources(resolutionWidth, resolutionHeight, targetType), [resolutionHeight, resolutionWidth, targetType]);
  const directFieldMode = experimentMode === 'field';
  const intensityScale = useMemo(() => {
    const totalAmplitude = directFieldMode
      ? waves.slice(0, waveCount).reduce((total, wave) => total + (wave.enabled === false ? 0 : Math.abs(Number(wave.amplitude) || 0)), 0)
      : getApertureTotalAmplitude(apertureField);
    return Math.max(0.001, 4 * totalAmplitude ** 2 / (directFieldMode ? 1 : DOUBLE_SLIT_DETECTOR_X ** 2));
  }, [apertureField, directFieldMode, waveCount, waves]);
  const updateTime = useRef(0);
  const needsRefresh = useRef(true);
  const resetHistory = useRef(false);
  const previousWignerMode = useRef(detectorMechanicsMode === 'wigner-function');
  const comparisonScoreTimer = useRef(0);
  const previousDifferenceView = useRef(false);
  const scoreResponses = useRef(Array.from({ length: DETECTOR_SCORE_GRID_RESOLUTION ** 2 }, () => ({
    classical: { average: 0, glow: 0 },
    pilotWave: { average: 0, glow: 0 },
    wignerGpu: { average: 0, glow: 0 },
    wignerGpuSign: 0
  })));
  useEffect(() => {
    const isWignerMode = detectorMechanicsMode === 'wigner-function';
    if (isWignerMode !== previousWignerMode.current) {
      resetHistory.current = true;
      previousWignerMode.current = isWignerMode;
    }
    needsRefresh.current = true;
  }, [apertureField, detectionTime, detectorMechanicsMode, glowTime, resources]);

  useEffect(() => {
    const differenceView = detectorModelComparison.enabled && detectorModelComparison.showDifference;
    if (differenceView || previousDifferenceView.current) needsRefresh.current = true;
    previousDifferenceView.current = differenceView;
    if (!detectorModelComparison.enabled) {
      onComparisonScores(null);
    } else if (!detectorModelComparison.showDifference) {
      updateDetectorComparisonScores({
        scoreResponses: scoreResponses.current,
        waves,
        waveCount,
        interferenceModes,
        experimentMode,
        occlusionPreset,
        apertureSettings,
        apertureField,
        time: timeRef.current,
        elapsed: Math.max(detectorModelComparison.classical.detectionTime, detectorModelComparison.pilotWave.detectionTime, detectorModelComparison.wignerGpu.detectionTime) * 8,
        comparison: detectorModelComparison,
        onScores: onComparisonScores
      });
      comparisonScoreTimer.current = 0;
    }
  }, [apertureField, apertureSettings, detectorModelComparison, experimentMode, interferenceModes, occlusionPreset, onComparisonScores, waveCount, waves]);

  useEffect(() => {
    onResolutionChange(`${resolutionWidth}x${resolutionHeight}`);
  }, [onResolutionChange, resolutionHeight, resolutionWidth]);

  useEffect(() => {
    clearDetectorResponses(gl, resources);
    updateTime.current = 0;
    needsRefresh.current = true;
    return () => resources.dispose();
  }, [gl, resources]);

  useEffect(() => {
    if (clearToken === 0) return;
    clearDetectorResponses(gl, resources);
    resources.displayMaterial.uniforms.uResponse.value = resources.responseTargets[0].texture;
    scoreResponses.current.forEach((response) => {
      response.classical = { average: 0, glow: 0 };
      response.pilotWave = { average: 0, glow: 0 };
      response.wignerGpu = { average: 0, glow: 0 };
      response.wignerGpuSign = 0;
    });
    updateTime.current = 0;
    comparisonScoreTimer.current = 0;
    resetHistory.current = false;
    needsRefresh.current = false;
    onComparisonScores(null);
  }, [clearToken, gl, onComparisonScores, resources]);

  useEffect(() => {
    const emitters = apertureField?.emitters ?? [];
    const emitterCount = Math.min(emitters.length, DETECTOR_MAX_EMITTERS);
    const [phaseTexture, amplitudeTexture, polarizationTexture, sideTexture] = resources.emitterTextures;
    const phaseData = phaseTexture.image.data;
    const ampData = amplitudeTexture.image.data;
    const polData = polarizationTexture.image.data;
    const sideData = sideTexture.image.data;
    phaseData.fill(0);
    ampData.fill(0);
    polData.fill(0);
    sideData.fill(0);
    for (let index = 0; index < emitterCount; index += 1) {
      const emitter = emitters[index];
      const offset = index * 4;
      phaseData[offset] = emitter.x;
      phaseData[offset + 1] = emitter.y;
      phaseData[offset + 2] = emitter.z;
      phaseData[offset + 3] = emitter.waveNumber;
      ampData[offset] = emitter.phase;
      ampData[offset + 1] = emitter.phaseRate;
      ampData[offset + 2] = emitter.amplitude;
      ampData[offset + 3] = Math.min(1, Math.max(0, Number(emitter.longitudinalFraction) || 0));
      polData[offset] = emitter.transverse.x;
      polData[offset + 1] = emitter.transverse.y;
      polData[offset + 2] = emitter.transverse.z;
      polData[offset + 3] = Number(emitter.circularHandedness) || 0;
      sideData[offset] = emitter.side.x;
      sideData[offset + 1] = emitter.side.y;
      sideData[offset + 2] = emitter.side.z;
    }
    phaseTexture.needsUpdate = true;
    amplitudeTexture.needsUpdate = true;
    polarizationTexture.needsUpdate = true;
    sideTexture.needsUpdate = true;
    resources.responseMaterial.uniforms.uEmitterCount.value = emitterCount;
    if (resources.fieldMaterial) {
      resources.fieldMaterial.uniforms.uEmitterCount.value = emitterCount;
    }
    needsRefresh.current = true;
  }, [apertureField, resources]);

  useEffect(() => {
    populateDirectFieldUniforms(resources.responseMaterial.uniforms, waves, waveCount, interferenceModes, experimentMode, occlusionPreset, edgeDiffractionMode, edgeCombinationMode);
    if (resources.fieldMaterial) {
      populateDirectFieldUniforms(resources.fieldMaterial.uniforms, waves, waveCount, interferenceModes, experimentMode, occlusionPreset, edgeDiffractionMode, edgeCombinationMode);
    }
    needsRefresh.current = true;
  }, [edgeCombinationMode, edgeDiffractionMode, experimentMode, interferenceModes, occlusionPreset, resources, waveCount, waves]);

  useEffect(() => {
    const responseUniforms = resources.responseMaterial.uniforms;
    responseUniforms.uPilotWave.value = detectorMechanicsMode === 'pilot-wave' ? 1 : 0;
    responseUniforms.uComparisonEnabled.value = detectorModelComparison.enabled && detectorModelComparison.showDifference;
    responseUniforms.uWignerFunction.value = detectorMechanicsMode === 'wigner-function';
    responseUniforms.uShowWignerNegatives.value = wignerMechanics.showNegativeValues;
    needsRefresh.current = true;
  }, [detectorMechanicsMode, detectorModelComparison.enabled, detectorModelComparison.showDifference, resources, wignerMechanics.showNegativeValues]);

  useEffect(() => {
    const uniforms = resources.displayMaterial.uniforms;
    const comparisonValuesActive = detectorModelComparison.enabled && detectorModelComparison.showDifference;
    uniforms.uPaletteStops.value = DETECTOR_PALETTE_COLORS[detectorPalette] ?? DETECTOR_PALETTE_COLORS.thermal;
    uniforms.uMaskEnabled.value = maskEnabled;
    uniforms.uDetectorBrightness.value = detectorBrightness;
    uniforms.uClassicalBrightness.value = comparisonValuesActive ? detectorModelComparison.classical.brightness : detectorBrightness;
    uniforms.uPilotBrightness.value = comparisonValuesActive ? detectorModelComparison.pilotWave.brightness : detectorBrightness;
    uniforms.uPilotWave.value = detectorMechanicsMode === 'pilot-wave';
    uniforms.uWignerFunction.value = detectorMechanicsMode === 'wigner-function';
    uniforms.uComparisonEnabled.value = detectorModelComparison.enabled;
    uniforms.uDifferenceView.value = comparisonValuesActive;
    uniforms.uReferenceModelId.value = detectorGpuModelId(detectorModelComparison.referenceModel);
    uniforms.uCandidateModelId.value = detectorGpuModelId(detectorModelComparison.candidateModel);
  }, [detectorBrightness, detectorMechanicsMode, detectorModelComparison, detectorPalette, maskEnabled, resources]);

  useFrame((_, delta) => {
    comparisonScoreTimer.current += delta;
    const configurationRefresh = needsRefresh.current;
    let elapsed = 0;
    if (running) {
      updateTime.current += Math.min(delta, 0.1);
      if (!needsRefresh.current && updateTime.current < DETECTOR_UPDATE_INTERVAL) return;
      elapsed = updateTime.current * simulationSpeed;
      updateTime.current = 0;
    } else if (!needsRefresh.current) return;
    else elapsed = Math.max(0.01, detectorModelComparison.enabled && detectorModelComparison.showDifference
      ? Math.max(detectorModelComparison.classical.detectionTime, detectorModelComparison.pilotWave.detectionTime, detectorModelComparison.wignerGpu.detectionTime)
      : detectionTime) * 8;
    needsRefresh.current = false;
    const uniforms = resources.responseMaterial.uniforms;
    const isWignerMode = detectorMechanicsMode === 'wigner-function';
    const currentTime = timeRef.current;
    uniforms.uPreviousResponse.value = resources.responseTargets[resources.historyIndex].texture;
    uniforms.uIntensityScale.value = intensityScale;
    uniforms.uTime.value = currentTime;
    uniforms.uElapsed.value = elapsed;
    uniforms.uDetectionTime.value = Math.max(0.01, detectionTime);
    uniforms.uGlowTime.value = Math.max(0.01, glowTime);
    uniforms.uResetHistory.value = resetHistory.current;
    resetHistory.current = false;
    const comparisonValuesActive = detectorModelComparison.enabled && detectorModelComparison.showDifference;
    uniforms.uClassicalDetectionTime.value = Math.max(0.01, comparisonValuesActive ? detectorModelComparison.classical.detectionTime : detectionTime);
    uniforms.uClassicalGlowTime.value = Math.max(0.01, comparisonValuesActive ? detectorModelComparison.classical.glowTime : glowTime);
    uniforms.uPilotDetectionTime.value = Math.max(0.01, comparisonValuesActive ? detectorModelComparison.pilotWave.detectionTime : detectionTime);
    uniforms.uPilotGlowTime.value = Math.max(0.01, comparisonValuesActive ? detectorModelComparison.pilotWave.glowTime : glowTime);
    const destinationIndex = 1 - resources.historyIndex;
    const currentTarget = gl.getRenderTarget();
    try {
      if (isWignerMode && resources.canCacheWaveField && resources.fieldTarget && resources.fieldScene) {
        resources.fieldMaterial.uniforms.uTime.value = currentTime;
        gl.setRenderTarget(resources.fieldTarget);
        gl.render(resources.fieldScene, resources.computeCamera);
      }
      gl.setRenderTarget(resources.responseTargets[destinationIndex]);
      gl.render(resources.computeScene, resources.computeCamera);
    } finally {
      gl.setRenderTarget(currentTarget);
    }
    resources.historyIndex = destinationIndex;
    resources.displayMaterial.uniforms.uResponse.value = resources.responseTargets[destinationIndex].texture;
    if (detectorModelComparison.enabled && (configurationRefresh || comparisonScoreTimer.current >= 0.5)) {
      updateDetectorComparisonScores({ scoreResponses: scoreResponses.current, waves, waveCount, interferenceModes, experimentMode, occlusionPreset, apertureSettings, apertureField, time: currentTime, elapsed, comparison: detectorModelComparison, onScores: onComparisonScores });
      comparisonScoreTimer.current = 0;
    }
  });

  return <mesh position={[DOUBLE_SLIT_DETECTOR_X - 0.025, 0, 0]} rotation={[0, -Math.PI / 2, 0]}>
    <planeGeometry args={[DETECTOR_TRANSVERSE_SPAN, DETECTOR_TRANSVERSE_SPAN]} />
    <primitive object={resources.displayMaterial} attach="material" />
  </mesh>;
}

function ClassicExperimentDetector({ apertureField, waves, waveCount, interferenceModes, experimentMode, occlusionPreset = 'none', edgeDiffractionMode = 'huygens', edgeCombinationMode = 'normalized-coherent', apertureSettings = DEFAULT_APERTURE_SETTINGS, running, timeRef, detectionTime, glowTime, detectorBrightness, detectorPalette, detectorMechanicsMode, detectorModelComparison, clearToken, maskEnabled, pixelDensity, onResolutionChange, onComparisonScores }) {
  const simulationSpeed = useContext(SimulationSpeedContext);
  const wignerMechanics = useContext(WignerMechanicsContext);
  const resolutionScale = ['wigner-function', 'wigner-gpu'].includes(detectorMechanicsMode) ? 1.5 : 1;
  const resolution = Math.max(1, Math.round(CLASSIC_DETECTOR_BINS_PER_AXIS * pixelDensity * resolutionScale));
  const geometry = useMemo(() => createClassicDetectorGeometry(resolution), [resolution]);
  const color = useMemo(() => new Color(), []);
  const updateTime = useRef(0);
  const needsRefresh = useRef(true);
  const comparisonScoreTimer = useRef(0);
  const previousDifferenceView = useRef(false);
  const comparisonScoreResponses = useRef(Array.from({ length: DETECTOR_SCORE_GRID_RESOLUTION ** 2 }, () => ({
    classical: { average: 0, glow: 0 },
    pilotWave: { average: 0, glow: 0 },
    wignerGpu: { average: 0, glow: 0 },
    wignerGpuSign: 0
  })));
  const wignerGpuProcessor = useRef({ status: 'inactive', processor: null });
  const wignerGpuSamples = useRef(null);
  const wignerGpuBusy = useRef(false);
  const wignerGpuSamplesReady = useRef(false);
  const wignerGridScratch = useRef({});
  const wignerGridValues = useRef(null);
  const activeWaves = useMemo(() => waves.slice(0, waveCount), [waveCount, waves]);
  const comparisonUsesWignerGpu = detectorModelComparison.enabled
    && [detectorModelComparison.referenceModel, detectorModelComparison.candidateModel].some((model) => DETECTOR_WIGNER_COMPARISON_MODELS.has(model));
  const needsWignerGpu = detectorMechanicsMode === 'wigner-gpu' || comparisonUsesWignerGpu;
  useEffect(() => () => geometry.dispose(), [geometry]);
  useEffect(() => {
    if (!needsWignerGpu) {
      wignerGpuProcessor.current = { status: 'inactive', processor: null };
      wignerGpuSamples.current = null;
      wignerGpuBusy.current = false;
      wignerGpuSamplesReady.current = false;
      return undefined;
    }
    const state = { status: 'loading', processor: null };
    wignerGpuProcessor.current = state;
    wignerGpuSamples.current = null;
    wignerGpuBusy.current = false;
    wignerGpuSamplesReady.current = false;
    let active = true;
    createWignerGpuProcessor(undefined, resolution, resolution).then((processor) => {
      if (!active) {
        processor?.dispose();
        return;
      }
      state.processor = processor;
      state.status = processor ? 'ready' : 'unavailable';
      needsRefresh.current = true;
    }).catch(() => {
      if (!active) return;
      state.status = 'unavailable';
      needsRefresh.current = true;
    });
    return () => {
      active = false;
      state.processor?.dispose();
      if (wignerGpuProcessor.current === state) wignerGpuProcessor.current = { status: 'inactive', processor: null };
    };
  }, [needsWignerGpu, resolution]);
  useEffect(() => {
    needsRefresh.current = true;
    updateTime.current = 0;
    onResolutionChange(`${resolution}x${resolution}`);
  }, [geometry, onResolutionChange, resolution]);
  useEffect(() => {
    needsRefresh.current = true;
  }, [apertureField, apertureSettings, detectorBrightness, detectorMechanicsMode, detectorPalette, detectionTime, edgeCombinationMode, edgeDiffractionMode, experimentMode, glowTime, interferenceModes, maskEnabled, occlusionPreset, waveCount, waves, wignerMechanics.showNegativeValues]);

  useEffect(() => {
    const differenceView = detectorModelComparison.enabled && detectorModelComparison.showDifference;
    if (differenceView || previousDifferenceView.current) needsRefresh.current = true;
    previousDifferenceView.current = differenceView;
    if (!detectorModelComparison.enabled) {
      onComparisonScores(null);
    } else if (!detectorModelComparison.showDifference) {
      updateDetectorComparisonScores({
        scoreResponses: comparisonScoreResponses.current,
        waves,
        waveCount,
        interferenceModes,
        experimentMode,
        occlusionPreset,
        apertureSettings,
        apertureField,
        time: timeRef.current,
        elapsed: Math.max(detectorModelComparison.classical.detectionTime, detectorModelComparison.pilotWave.detectionTime, detectorModelComparison.wignerGpu.detectionTime) * 8,
        comparison: detectorModelComparison,
        onScores: onComparisonScores
      });
      comparisonScoreTimer.current = 0;
    }
  }, [apertureField, apertureSettings, detectorModelComparison, experimentMode, geometry, interferenceModes, occlusionPreset, onComparisonScores, waveCount, waves]);

  useEffect(() => {
    if (clearToken === 0) return;
    geometry.userData.responses.forEach((response) => {
      response.average = 0;
      response.glow = 0;
      response.classical.average = 0;
      response.classical.glow = 0;
      response.pilotWave.average = 0;
      response.pilotWave.glow = 0;
      response.wignerSign = 0.5;
      response.wignerGpu = { average: 0, glow: 0 };
      response.wignerGpuSign = 0;
    });
    comparisonScoreResponses.current.forEach((response) => {
      response.classical = { average: 0, glow: 0 };
      response.pilotWave = { average: 0, glow: 0 };
      response.wignerGpu = { average: 0, glow: 0 };
      response.wignerGpuSign = 0;
    });
    const baseColor = DETECTOR_PALETTE_COLORS[detectorPalette]?.[0] ?? DETECTOR_PALETTE_COLORS.thermal[0];
    const colors = geometry.attributes.color.array;
    for (let index = 0; index < colors.length; index += 3) {
      colors[index] = baseColor.r;
      colors[index + 1] = baseColor.g;
      colors[index + 2] = baseColor.b;
    }
    geometry.attributes.color.needsUpdate = true;
    updateTime.current = 0;
    needsRefresh.current = false;
    onComparisonScores(null);
  }, [clearToken, detectorPalette, geometry, onComparisonScores]);

  useFrame((_, delta) => {
    comparisonScoreTimer.current += delta;
    const configurationRefresh = needsRefresh.current;
    let elapsed = 0;
    if (running) {
      updateTime.current += Math.min(delta, 0.1);
      if (!needsRefresh.current && updateTime.current < DETECTOR_UPDATE_INTERVAL) return;
      elapsed = updateTime.current * simulationSpeed;
      updateTime.current = 0;
    } else if (!needsRefresh.current) return;
    else elapsed = Math.max(0.01, detectorModelComparison.enabled && detectorModelComparison.showDifference
      ? Math.max(detectorModelComparison.classical.detectionTime, detectorModelComparison.pilotWave.detectionTime, detectorModelComparison.wignerGpu.detectionTime)
      : detectionTime) * 8;
    needsRefresh.current = false;
    const comparisonReference = detectorModelComparison.referenceModel;
    const comparisonCandidate = detectorModelComparison.candidateModel;
    const directFieldMode = experimentMode === 'field';
    const currentTime = timeRef.current;
    const totalAmplitude = directFieldMode
      ? activeWaves.reduce((total, wave) => total + (wave.enabled === false ? 0 : Math.abs(Number(wave.amplitude) || 0)), 0)
      : getApertureTotalAmplitude(apertureField);
    const intensityScale = Math.max(0.001, 4 * totalAmplitude ** 2 / (directFieldMode ? 1 : DOUBLE_SLIT_DETECTOR_X ** 2));
    const gpuState = wignerGpuProcessor.current;
    if (needsWignerGpu && gpuState.status === 'ready' && apertureField?.emitters?.length && !wignerGpuSamplesReady.current) {
      if (!wignerGpuBusy.current) {
        wignerGpuBusy.current = true;
        gpuState.processor.compute({
          emitters: apertureField.emitters,
          detectorX: DOUBLE_SLIT_DETECTOR_X,
          detectorSpan: DETECTOR_TRANSVERSE_SPAN,
          time: currentTime,
          intensityScale
        }).then((values) => {
          if (wignerGpuProcessor.current !== gpuState) return;
          wignerGpuSamples.current = values;
          wignerGpuSamplesReady.current = values !== null;
          wignerGpuBusy.current = false;
          needsRefresh.current = true;
        }).catch(() => {
          if (wignerGpuProcessor.current !== gpuState) return;
          gpuState.status = 'unavailable';
          wignerGpuBusy.current = false;
          needsRefresh.current = true;
        });
        return;
      }
      return;
    }
    const gpuSamplesReady = wignerGpuSamplesReady.current ? wignerGpuSamples.current : null;
    wignerGpuSamplesReady.current = false;
    const useCpuWignerFallback = needsWignerGpu && (!gpuState.processor || !apertureField?.emitters?.length);
    const gpuSampleResolution = resolution;
    const gpuSamplesForFrame = gpuSamplesReady ?? (useCpuWignerFallback
      ? createCpuWignerFallbackGrid({ waves, waveCount, apertureField, time: currentTime, intensityScale, resolution, scratch: wignerGridScratch.current })
      : null);
    const isComparisonDifference = detectorModelComparison.enabled && detectorModelComparison.showDifference;
    const isWignerDisplay = !isComparisonDifference && (detectorMechanicsMode === 'wigner-function' || detectorMechanicsMode === 'wigner-gpu');
    let cpuWignerGrid = null;
    if (!isComparisonDifference && detectorMechanicsMode === 'wigner-function') {
      const pixelCount = resolution * resolution;
      if (!wignerGridValues.current || wignerGridValues.current.length < pixelCount) {
        wignerGridValues.current = new Float64Array(pixelCount);
      }
      cpuWignerGrid = computeTransverseWignerGrid(
        activeWaves,
        apertureField,
        DOUBLE_SLIT_DETECTOR_X,
        DETECTOR_TRANSVERSE_SPAN,
        resolution,
        currentTime,
        wignerGridValues.current,
        wignerGridScratch.current
      );
    }
    const stops = DETECTOR_PALETTE_COLORS[detectorPalette] ?? DETECTOR_PALETTE_COLORS.thermal;
    const colors = geometry.attributes.color.array;
    const responses = geometry.userData.responses;
    const maskHalfHeight = APERTURE_SCREEN_HEIGHT * 0.5;
    const invIntensityScale = 1 / intensityScale;
    const isPilotMode = detectorMechanicsMode === 'pilot-wave';
    for (let yBin = 0; yBin < resolution; yBin += 1) {
      const y = ((yBin + 0.5) / resolution - 0.5) * DETECTOR_TRANSVERSE_SPAN;
      const masked = maskEnabled && Math.abs(y) > maskHalfHeight;
      for (let zBin = 0; zBin < resolution; zBin += 1) {
        const z = ((zBin + 0.5) / resolution - 0.5) * DETECTOR_TRANSVERSE_SPAN;
        const bin = yBin * resolution + zBin;
        const response = responses[bin];
        const transmission = directFieldMode
          ? calculateOcclusionTransmission(occlusionPreset, DOUBLE_SLIT_DETECTOR_X, z, y, apertureSettings)
          : 1;
        if (isComparisonDifference) {
          const intensities = sampleDetectorModelIntensities({ waves, activeWaves, waveCount, interferenceModes, experimentMode, occlusionPreset, apertureSettings, apertureField, x: DOUBLE_SLIT_DETECTOR_X, y, z, time: currentTime, includeWignerGpu: false, intensityScale });
          if (comparisonUsesWignerGpu) {
            const gpuWignerValue = sampleGpuWignerValue(gpuSamplesForFrame, y, z, gpuSampleResolution);
            if (gpuWignerValue !== null) intensities.wignerGpu = gpuWignerValue * transmission;
          }
          response.classical = advanceDetectorResponse(response.classical, intensities.classical, elapsed, detectorModelComparison.classical.detectionTime, detectorModelComparison.classical.glowTime);
          response.pilotWave = advanceDetectorResponse(response.pilotWave, intensities.pilotWave, elapsed, detectorModelComparison.pilotWave.detectionTime, detectorModelComparison.pilotWave.glowTime);
          response.wignerGpu = advanceDetectorResponse(response.wignerGpu, Math.abs(intensities.wignerGpu), elapsed, detectorModelComparison.wignerGpu.detectionTime, detectorModelComparison.wignerGpu.glowTime);
          response.wignerGpuSign = Math.sign(intensities.wignerGpu);
          const selectedResponse = isPilotMode ? response.pilotWave : detectorMechanicsMode === 'wigner-gpu' ? response.wignerGpu : response.classical;
          response.average = selectedResponse.average;
          response.glow = selectedResponse.glow;
          const classicalValue = scaleDetectorBrightness(response.classical.glow, detectorModelComparison.classical.brightness);
          const pilotWaveValue = scaleDetectorBrightness(response.pilotWave.glow, detectorModelComparison.pilotWave.brightness);
          const wignerValue = scaleSignedDetectorBrightness(response.wignerGpuSign * response.wignerGpu.glow, detectorModelComparison.wignerGpu.brightness);
          if (masked) {
            color.copy(DETECTOR_MASK_COLOR);
          } else {
            const values = evaluateDetectorModelSample({ classicalValue, pilotWaveValue, wignerValue });
            const referenceValue = values[comparisonReference] ?? classicalValue;
            const candidateValue = values[comparisonCandidate] ?? pilotWaveValue;
            const difference = candidateValue - referenceValue;
            color.copy(difference >= 0 ? DETECTOR_POSITIVE_COLOR : DETECTOR_NEGATIVE_COLOR).lerp(stops[0], 1 - Math.min(1, Math.abs(difference)));
          }
        } else {
          const gpuWignerValue = detectorMechanicsMode === 'wigner-gpu' ? sampleGpuWignerValue(gpuSamplesForFrame, y, z, gpuSampleResolution) : null;
          const rawWignerValue = isWignerDisplay
            ? (gpuWignerValue !== null ? gpuWignerValue * intensityScale : cpuWignerGrid ? cpuWignerGrid[bin] : sampleTransverseWignerFunction(activeWaves, DOUBLE_SLIT_DETECTOR_X, y, z, currentTime, apertureField)) * transmission
            : null;
          const wignerValue = rawWignerValue !== null && !wignerMechanics.showNegativeValues ? Math.max(0, rawWignerValue) : rawWignerValue;
          const hasEdgeField = directFieldMode && Boolean(apertureField?.emitters?.length);
          const coherentEdge = hasEdgeField && isCoherentEdgeCombination(edgeCombinationMode);
          const edgePilot = hasEdgeField && isPilotMode
            ? samplePilotWaveCurrent(activeWaves, DOUBLE_SLIT_DETECTOR_X, y, z, currentTime, apertureField).forwardFlux
            : 0;
          const intensity = wignerValue !== null
            ? Math.abs(wignerValue)
            : isPilotMode
              ? (transmission > 0 ? samplePilotWaveCurrent(activeWaves, DOUBLE_SLIT_DETECTOR_X, y, z, currentTime, directFieldMode ? null : apertureField).forwardFlux * transmission : 0) + edgePilot
              : directFieldMode
                ? (() => {
                  const pField = transmission > 0
                    ? calculateWaveDisplacementAndTensorGaussian(activeWaves, DOUBLE_SLIT_DETECTOR_X, z, currentTime, interferenceModes, y).displacement
                    : { x: 0, y: 0, z: 0 };
                  const px = pField.x * transmission;
                  const py = pField.y * transmission;
                  const pz = pField.z * transmission;
                  if (!hasEdgeField) return px * px + py * py + pz * pz;
                  if (coherentEdge) {
                    const edgeElectric = sampleApertureField(apertureField, DOUBLE_SLIT_DETECTOR_X, y, z, currentTime, edgeDiffractionMode).electric;
                    const tx = px + edgeElectric.x;
                    const ty = py + edgeElectric.y;
                    const tz = pz + edgeElectric.z;
                    return tx * tx + ty * ty + tz * tz;
                  }
                  return px * px + py * py + pz * pz + sampleApertureFieldFast(apertureField, DOUBLE_SLIT_DETECTOR_X, y, z, currentTime, edgeDiffractionMode);
                })()
                : sampleApertureFieldFast(apertureField, DOUBLE_SLIT_DETECTOR_X, y, z, currentTime, edgeDiffractionMode);
          const nextResponse = advanceDetectorResponse(response, intensity * invIntensityScale, elapsed, detectionTime, glowTime);
          response.average = nextResponse.average;
          response.glow = nextResponse.glow;
          if (wignerValue !== null) response.wignerSign = wignerValue < 0 ? 0 : 1;
          if (masked) {
            color.copy(DETECTOR_MASK_COLOR);
          } else if (isWignerDisplay) {
            const magnitude = scaleDetectorBrightness(response.glow, detectorBrightness);
            color.copy(DETECTOR_WIGNER_BG_COLOR).lerp(response.wignerSign >= 0.5 ? DETECTOR_POSITIVE_COLOR : DETECTOR_NEGATIVE_COLOR, magnitude);
          } else {
            const brightness = scaleDetectorBrightness(response.glow, detectorBrightness);
            const palettePosition = brightness * (stops.length - 1);
            const lowerStop = Math.floor(palettePosition);
            color.copy(stops[lowerStop]).lerp(stops[Math.min(lowerStop + 1, stops.length - 1)], palettePosition - lowerStop);
          }
        }
        const r = color.r;
        const g = color.g;
        const b = color.b;
        const baseOffset = bin * 18;
        for (let vertex = 0; vertex < 6; vertex += 1) {
          const colorOffset = baseOffset + vertex * 3;
          colors[colorOffset] = r;
          colors[colorOffset + 1] = g;
          colors[colorOffset + 2] = b;
        }
      }
    }
    geometry.attributes.color.needsUpdate = true;
    if (detectorModelComparison.enabled && (configurationRefresh || comparisonScoreTimer.current >= 0.5)) {
      updateDetectorComparisonScores({ scoreResponses: comparisonScoreResponses.current, waves, waveCount, interferenceModes, experimentMode, occlusionPreset, apertureSettings, apertureField, time: currentTime, elapsed, comparison: detectorModelComparison, onScores: onComparisonScores, wignerGpuValues: gpuSamplesForFrame, wignerGpuResolution: gpuSampleResolution });
      comparisonScoreTimer.current = 0;
    }
  });

  return <group position={[DOUBLE_SLIT_DETECTOR_X, 0, 0]}>
    <mesh geometry={geometry}>
      <meshBasicMaterial vertexColors transparent opacity={0.98} side={DoubleSide} toneMapped={false} />
    </mesh>
  </group>;
}

function ExperimentDetector({ implementation, experimentMode, ...props }) {
  const detectorModelComparison = useContext(DetectorModelComparisonContext);
  const { setScores } = useContext(DetectorComparisonScoreContext);
  const detectorProps = { ...props, detectorModelComparison, onComparisonScores: setScores };
  const comparisonUsesWignerGpu = detectorModelComparison.enabled
    && [detectorModelComparison.referenceModel, detectorModelComparison.candidateModel].some((model) => DETECTOR_WIGNER_COMPARISON_MODELS.has(model));
  return implementation === 'native' && detectorProps.detectorMechanicsMode !== 'wigner-gpu' && !comparisonUsesWignerGpu
    ? <NativeResolutionDetector {...detectorProps} experimentMode={experimentMode} />
    : <ClassicExperimentDetector {...detectorProps} experimentMode={experimentMode} />;
}

function DetectorOamReadout({ states }) {
  return <Html position={[DOUBLE_SLIT_DETECTOR_X + 0.03, DETECTOR_TRANSVERSE_SPAN / 2 - 0.45, -DETECTOR_TRANSVERSE_SPAN / 2 + 0.45]}>
    <div className="wave-detector-oam-label" aria-label="OAM states on detector">
      <span className="wave-oam-kicker">OAM</span>
      {states.map(({ index, charge }) => <span className="wave-oam-state" key={index}>W{index + 1} ℓ={charge > 0 ? `+${charge}` : charge}</span>)}
    </div>
  </Html>;
}

function formatWignerVector(vector) {
  return `(${vector.x.toFixed(3)}, ${vector.y.toFixed(3)}, ${vector.z.toFixed(3)})`;
}

function WignerMechanicsReadout({ label, position, waves, waveCount, timeRef, apertureField = null, quantities }) {
  const outputRef = useRef(null);
  const updateTimer = useRef(0);
  useFrame((_, delta) => {
    updateTimer.current += delta;
    if (updateTimer.current < 0.25 || !outputRef.current) return;
    updateTimer.current = 0;
    const sample = sampleWignerMechanics(waves.slice(0, waveCount), position[0], position[1], position[2], timeRef.current, apertureField, quantities);
    const lines = [];
    if (sample.position) lines.push(`r ${formatWignerVector(sample.position)}`);
    if (sample.momentum) lines.push(`p ${formatWignerVector(sample.momentum)}`);
    if (sample.rotation) lines.push(`L ${formatWignerVector(sample.rotation)}`);
    if (sample.shear) lines.push(`S [${sample.shear.xx.toFixed(3)} ${sample.shear.xy.toFixed(3)} ${sample.shear.xz.toFixed(3)}; ${sample.shear.xy.toFixed(3)} ${sample.shear.yy.toFixed(3)} ${sample.shear.yz.toFixed(3)}; ${sample.shear.xz.toFixed(3)} ${sample.shear.yz.toFixed(3)} ${sample.shear.zz.toFixed(3)}]`);
    const receivedOam = sample.oamStates.length
      ? sample.oamStates.map(({ index, charge }) => `W${index} ℓ=${charge > 0 ? `+${charge}` : charge}`).join(', ')
      : 'none';
    lines.push(`OAM received: ${receivedOam}`);
    outputRef.current.textContent = lines.join('\n');
  });
  return <Html position={position}>
    <div className="wave-wigner-readout" aria-label={`${label} Wigner mechanics`}>
      <strong>{label}</strong>
      <pre ref={outputRef}>Sampling phase-space moments…</pre>
    </div>
  </Html>;
}

function SolitonChamberRig({ solitonConfig, solverStateRef }) {
  const ribbonGeometry = useMemo(() => {
    const count = 160;
    const positions = new Float32Array(count * 6);
    const colors = new Float32Array(count * 6);
    const indices = [];
    for (let i = 0; i < count; i += 1) {
      const x = -SOLITON_DOMAIN_SPAN / 2 + (i / (count - 1)) * SOLITON_DOMAIN_SPAN;
      positions[i * 6] = x;
      positions[i * 6 + 1] = 0;
      positions[i * 6 + 2] = -0.35;
      positions[i * 6 + 3] = x;
      positions[i * 6 + 4] = 0;
      positions[i * 6 + 5] = 0.35;
      if (i < count - 1) {
        const a = i * 2;
        const b = a + 1;
        const c = a + 2;
        const d = a + 3;
        indices.push(a, b, c, b, d, c);
      }
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(positions, 3));
    geometry.setAttribute('color', new BufferAttribute(colors, 3));
    geometry.setIndex(indices);
    return geometry;
  }, []);

  const cfdCurtainGeometry = useMemo(() => {
    const nx = 64;
    const nz = 16;
    const positions = new Float32Array(nx * nz * 3);
    const colors = new Float32Array(nx * nz * 3);
    const indices = [];
    for (let iz = 0; iz < nz; iz += 1) {
      for (let ix = 0; ix < nx; ix += 1) {
        const idx = iz * nx + ix;
        positions[idx * 3] = -SOLITON_DOMAIN_SPAN / 2 + (ix / (nx - 1)) * SOLITON_DOMAIN_SPAN;
        positions[idx * 3 + 1] = -1.3 + (iz / (nz - 1)) * 1.25;
        positions[idx * 3 + 2] = 0;
        if (ix < nx - 1 && iz < nz - 1) {
          const a = idx;
          const b = idx + 1;
          const c = idx + nx;
          const d = idx + nx + 1;
          indices.push(a, c, b, b, c, d);
        }
      }
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(positions, 3));
    geometry.setAttribute('color', new BufferAttribute(colors, 3));
    geometry.setIndex(indices);
    return geometry;
  }, []);

  const bathymetryFloorGeometry = useMemo(() => {
    const nx = 64;
    const nz = 20;
    const positions = new Float32Array(nx * nz * 3);
    const colors = new Float32Array(nx * nz * 3);
    const indices = [];
    for (let iz = 0; iz < nz; iz += 1) {
      for (let ix = 0; ix < nx; ix += 1) {
        const idx = iz * nx + ix;
        positions[idx * 3] = -SOLITON_DOMAIN_SPAN / 2 + (ix / (nx - 1)) * SOLITON_DOMAIN_SPAN;
        positions[idx * 3 + 1] = -1.35;
        positions[idx * 3 + 2] = -7.0 + (iz / (nz - 1)) * 14.0;
        if (ix < nx - 1 && iz < nz - 1) {
          const a = idx;
          const b = idx + 1;
          const c = idx + nx;
          const d = idx + nx + 1;
          indices.push(a, c, b, b, c, d);
        }
      }
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(positions, 3));
    geometry.setAttribute('color', new BufferAttribute(colors, 3));
    geometry.setIndex(indices);
    return geometry;
  }, []);

  const tubularCurlGeometry = useMemo(() => {
    const nx = 64;
    const nTheta = 10;
    const positions = new Float32Array(nx * nTheta * 3);
    const colors = new Float32Array(nx * nTheta * 3);
    const indices = [];
    for (let it = 0; it < nTheta; it += 1) {
      for (let ix = 0; ix < nx; ix += 1) {
        const idx = it * nx + ix;
        positions[idx * 3] = -SOLITON_DOMAIN_SPAN / 2 + (ix / (nx - 1)) * SOLITON_DOMAIN_SPAN;
        positions[idx * 3 + 1] = 0;
        positions[idx * 3 + 2] = (it / (nTheta - 1) - 0.5) * 4.2;
        if (ix < nx - 1 && it < nTheta - 1) {
          const a = idx;
          const b = idx + 1;
          const c = idx + nx;
          const d = idx + nx + 1;
          indices.push(a, c, b, b, c, d);
        }
      }
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(positions, 3));
    geometry.setAttribute('color', new BufferAttribute(colors, 3));
    geometry.setIndex(indices);
    return geometry;
  }, []);

  const oamVortexGeometry = useMemo(() => {
    const nx = 64;
    const nPhi = 16;
    const positions = new Float32Array(nx * nPhi * 3);
    const colors = new Float32Array(nx * nPhi * 3);
    const indices = [];
    for (let ip = 0; ip < nPhi; ip += 1) {
      const phi = (ip / (nPhi - 1)) * Math.PI * 2;
      for (let ix = 0; ix < nx; ix += 1) {
        const idx = ip * nx + ix;
        positions[idx * 3] = -SOLITON_DOMAIN_SPAN / 2 + (ix / (nx - 1)) * SOLITON_DOMAIN_SPAN;
        positions[idx * 3 + 1] = 0.25 * Math.sin(phi);
        positions[idx * 3 + 2] = 0.25 * Math.cos(phi);
        if (ix < nx - 1 && ip < nPhi - 1) {
          const a = idx;
          const b = idx + 1;
          const c = idx + nx;
          const d = idx + nx + 1;
          indices.push(a, c, b, b, c, d);
        }
      }
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(positions, 3));
    geometry.setAttribute('color', new BufferAttribute(colors, 3));
    geometry.setIndex(indices);
    return geometry;
  }, []);

  const primaryColor = useMemo(() => new Color(), []);
  const secondaryColor = useMemo(() => new Color(), []);
  const workColor = useMemo(() => new Color(), []);

  useEffect(() => () => ribbonGeometry.dispose(), [ribbonGeometry]);
  useEffect(() => () => cfdCurtainGeometry.dispose(), [cfdCurtainGeometry]);
  useEffect(() => () => bathymetryFloorGeometry.dispose(), [bathymetryFloorGeometry]);
  useEffect(() => () => tubularCurlGeometry.dispose(), [tubularCurlGeometry]);
  useEffect(() => () => oamVortexGeometry.dispose(), [oamVortexGeometry]);

  useEffect(() => {
    if (!solitonConfig?.enabled) return;
    const nx = 64;
    const nz = 20;
    const visualDepthSpan = Math.min(2.4, Math.max(0.55, (solitonConfig.poolDepthM ?? 1.8) * 0.75));
    const pos = bathymetryFloorGeometry.attributes.position.array;
    const col = bathymetryFloorGeometry.attributes.color.array;
    const deepColor = new Color('#0d2638');
    const reefColor = new Color('#d79a52');
    for (let iz = 0; iz < nz; iz += 1) {
      const z = -7.0 + (iz / (nz - 1)) * 14.0;
      for (let ix = 0; ix < nx; ix += 1) {
        const x = -SOLITON_DOMAIN_SPAN / 2 + (ix / (nx - 1)) * SOLITON_DOMAIN_SPAN;
        const idx = iz * nx + ix;
        const bathy = evaluateBathymetryAt(x, z, solitonConfig);
        const floorY = -visualDepthSpan * bathy.depthRatio;
        pos[idx * 3 + 1] = floorY;
        workColor.copy(deepColor).lerp(reefColor, 1 - bathy.depthRatio);
        col[idx * 3] = workColor.r;
        col[idx * 3 + 1] = workColor.g;
        col[idx * 3 + 2] = workColor.b;
      }
    }
    bathymetryFloorGeometry.attributes.position.needsUpdate = true;
    bathymetryFloorGeometry.attributes.color.needsUpdate = true;
  }, [
    bathymetryFloorGeometry,
    solitonConfig,
    solitonConfig?.enabled,
    solitonConfig?.poolDepthM,
    solitonConfig?.bathymetryProfile,
    solitonConfig?.bathymetryRelief,
    solitonConfig?.bathymetryCenterX,
    workColor
  ]);

  useFrame(() => {
    const state = solverStateRef.current;
    if (!state || !solitonConfig?.enabled) return;
    const fluid = SOLITON_FLUIDS[solitonConfig.fluidId] ?? SOLITON_FLUIDS.water;
    primaryColor.set(fluid.colorHex);
    secondaryColor.set(fluid.secondaryColorHex);

    const ribbonPos = ribbonGeometry.attributes.position.array;
    const ribbonCol = ribbonGeometry.attributes.color.array;
    for (let i = 0; i < state.size; i += 1) {
      const u1 = state.u1[i];
      const u2 = state.u2[i];
      const ldl = state.ldlFraction[i];
      const y = u1 * 1.35;
      const zShift = solitonConfig.equation === 'vector-coupled' ? u2 * 0.65 : 0;
      ribbonPos[i * 6 + 1] = y;
      ribbonPos[i * 6 + 2] = -0.38 + zShift;
      ribbonPos[i * 6 + 4] = y;
      ribbonPos[i * 6 + 5] = 0.38 + zShift;

      if (solitonConfig.fluidId === 'water-hdl-ldl' && solitonConfig.showHdlLdlOverlay) {
        workColor.set('#2ee6a8').lerp(secondaryColor.set('#3b82f6'), ldl);
      } else {
        const t = Math.min(1, Math.abs(u1));
        workColor.copy(primaryColor).lerp(secondaryColor, t);
      }
      ribbonCol[i * 6] = workColor.r;
      ribbonCol[i * 6 + 1] = workColor.g;
      ribbonCol[i * 6 + 2] = workColor.b;
      ribbonCol[i * 6 + 3] = workColor.r;
      ribbonCol[i * 6 + 4] = workColor.g;
      ribbonCol[i * 6 + 5] = workColor.b;
    }
    ribbonGeometry.attributes.position.needsUpdate = true;
    ribbonGeometry.attributes.color.needsUpdate = true;

    if (solitonConfig.tubularBreakerEnabled) {
      const nx = 64;
      const nTheta = 10;
      const tPos = tubularCurlGeometry.attributes.position.array;
      const tCol = tubularCurlGeometry.attributes.color.array;
      for (let it = 0; it < nTheta; it += 1) {
        const lipPhase = it / (nTheta - 1);
        for (let ix = 0; ix < nx; ix += 1) {
          const idx = it * nx + ix;
          const baseX = -SOLITON_DOMAIN_SPAN / 2 + (ix / (nx - 1)) * SOLITON_DOMAIN_SPAN;
          const crest = evaluateTubularCrestAt(state, solitonConfig, baseX, 0, lipPhase);
          tPos[idx * 3] = baseX + crest.curlOffsetX * 1.35;
          tPos[idx * 3 + 1] = crest.height * 1.35 + crest.curlOffsetY * 1.35;
          tPos[idx * 3 + 2] = (lipPhase - 0.5) * 3.2;
          workColor.copy(primaryColor).lerp(new Color('#e8fbff'), lipPhase * Math.min(1, crest.plungeIntensity));
          tCol[idx * 3] = workColor.r;
          tCol[idx * 3 + 1] = workColor.g;
          tCol[idx * 3 + 2] = workColor.b;
        }
      }
      tubularCurlGeometry.attributes.position.needsUpdate = true;
      tubularCurlGeometry.attributes.color.needsUpdate = true;
    }

    if (solitonConfig.equation === 'oam-vortex') {
      const nx = 64;
      const nPhi = 16;
      const oPos = oamVortexGeometry.attributes.position.array;
      const oCol = oamVortexGeometry.attributes.color.array;
      for (let ip = 0; ip < nPhi; ip += 1) {
        const phi = (ip / (nPhi - 1)) * Math.PI * 2;
        for (let ix = 0; ix < nx; ix += 1) {
          const idx = ip * nx + ix;
          const baseX = -SOLITON_DOMAIN_SPAN / 2 + (ix / (nx - 1)) * SOLITON_DOMAIN_SPAN;
          const i1d = Math.min(state.size - 1, Math.round((ix / (nx - 1)) * (state.size - 1)));
          const localMag = Math.hypot(state.u1[i1d], state.u2[i1d]);
          const localCharge = localMag > 0.08 && state.oamField
            ? Math.round(state.oamField[i1d] / localMag)
            : (solitonConfig.solitons[0]?.oamCharge ?? 1);
          const absCharge = Math.max(1, Math.abs(localCharge));
          const ringRadius = (0.18 + 0.55 * localMag * Math.sqrt(absCharge / 2) * (solitonConfig.oamWaist / 2.2));
          const helicalPhase = localCharge * phi + solitonConfig.oamHelicalTwist * baseX * 0.65 - state.time * 2.2;
          const petalMod = 1 + 0.22 * Math.cos(helicalPhase);
          oPos[idx * 3] = baseX;
          oPos[idx * 3 + 1] = ringRadius * petalMod * Math.sin(phi);
          oPos[idx * 3 + 2] = ringRadius * petalMod * Math.cos(phi);
          const hue = ((helicalPhase / (Math.PI * 2)) % 1 + 1) % 1;
          workColor.setHSL(hue, 0.86, 0.44 + Math.min(0.26, localMag * 0.25));
          oCol[idx * 3] = workColor.r;
          oCol[idx * 3 + 1] = workColor.g;
          oCol[idx * 3 + 2] = workColor.b;
        }
      }
      oamVortexGeometry.attributes.position.needsUpdate = true;
      oamVortexGeometry.attributes.color.needsUpdate = true;
    }

    if (solitonConfig.equation === 'cfd-2d' || solitonConfig.showCfdVelocityOverlay) {
      const { nx, nz, u, w, vorticity } = state.cfd;
      const cfdPos = cfdCurtainGeometry.attributes.position.array;
      const cfdCol = cfdCurtainGeometry.attributes.color.array;
      const visualDepthSpan = Math.min(2.4, Math.max(0.55, (solitonConfig.poolDepthM ?? 1.8) * 0.75));
      for (let iz = 0; iz < nz; iz += 1) {
        const zFrac = iz / (nz - 1);
        for (let ix = 0; ix < nx; ix += 1) {
          const idx = iz * nx + ix;
          const i1d = Math.min(state.size - 1, Math.round((ix / (nx - 1)) * (state.size - 1)));
          const topY = state.u1[i1d] * 1.25;
          const localFloorY = -visualDepthSpan * (state.depthRatio ? state.depthRatio[i1d] : 1);
          cfdPos[idx * 3 + 1] = localFloorY + zFrac * (topY - localFloorY);
          const speed = Math.hypot(u[idx], w[idx]);
          const vort = Math.min(1, Math.abs(vorticity[idx]) * 0.45);
          const normSpeed = Math.min(1, speed * 0.55);
          workColor.set('#0a1b2a').lerp(primaryColor, normSpeed).lerp(new Color('#ff8552'), vort * 0.45);
          cfdCol[idx * 3] = workColor.r;
          cfdCol[idx * 3 + 1] = workColor.g;
          cfdCol[idx * 3 + 2] = workColor.b;
        }
      }
      cfdCurtainGeometry.attributes.position.needsUpdate = true;
      cfdCurtainGeometry.attributes.color.needsUpdate = true;
    }
  });

  if (!solitonConfig?.enabled) return null;
  const leftActive = solitonConfig.emissionSide === 'left' || solitonConfig.emissionSide === 'both';
  const rightActive = solitonConfig.emissionSide === 'right' || solitonConfig.emissionSide === 'both';
  const isPlasma = solitonConfig.domain === 'plasma-wave';
  const launcherColorActive = isPlasma ? '#ff8b5e' : '#4ad6e8';
  const launcherColorIdle = '#1b3140';
  const visualDepthSpan = Math.min(2.4, Math.max(0.55, (solitonConfig.poolDepthM ?? 1.8) * 0.75));

  return (
    <group aria-label="Soliton wave pool and plasma chamber rig">
      <mesh position={[-8.85, -0.25, 0]}>
        <boxGeometry args={[0.32, 2.2, 14.4]} />
        <meshBasicMaterial color={leftActive ? launcherColorActive : launcherColorIdle} transparent opacity={leftActive ? 0.42 : 0.18} />
      </mesh>
      <mesh position={[8.85, -0.25, 0]}>
        <boxGeometry args={[0.32, 2.2, 14.4]} />
        <meshBasicMaterial color={rightActive ? launcherColorActive : launcherColorIdle} transparent opacity={rightActive ? 0.42 : 0.18} />
      </mesh>
      {solitonConfig.showStillWaterDepth && (
        <group aria-label="Pool still-water depth volume">
          <mesh position={[0, 0, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <planeGeometry args={[SOLITON_DOMAIN_SPAN, 14.0]} />
            <meshBasicMaterial color="#38bdf8" transparent opacity={0.14} side={DoubleSide} depthWrite={false} />
          </mesh>
          <mesh position={[0, -visualDepthSpan / 2, 0]}>
            <boxGeometry args={[SOLITON_DOMAIN_SPAN, visualDepthSpan, 14.0]} />
            <meshBasicMaterial color="#0c4a6e" transparent opacity={0.12} side={DoubleSide} depthWrite={false} />
          </mesh>
        </group>
      )}
      {solitonConfig.showFloorBathymetry && (
        <mesh geometry={bathymetryFloorGeometry} aria-label="Floor bathymetry mesh">
          <meshBasicMaterial vertexColors transparent opacity={0.62} side={DoubleSide} toneMapped={false} />
        </mesh>
      )}
      <mesh geometry={ribbonGeometry}>
        <meshBasicMaterial vertexColors transparent opacity={0.88} side={DoubleSide} toneMapped={false} />
      </mesh>
      {solitonConfig.tubularBreakerEnabled && (
        <mesh geometry={tubularCurlGeometry} aria-label="Tubular wave barrel curl mesh">
          <meshBasicMaterial vertexColors transparent opacity={0.76} side={DoubleSide} toneMapped={false} />
        </mesh>
      )}
      {solitonConfig.equation === 'oam-vortex' && (
        <mesh geometry={oamVortexGeometry} aria-label="OAM helical vortex tube mesh">
          <meshBasicMaterial vertexColors transparent opacity={0.74} side={DoubleSide} toneMapped={false} />
        </mesh>
      )}
      {(solitonConfig.equation === 'cfd-2d' || solitonConfig.showCfdVelocityOverlay) && (
        <mesh geometry={cfdCurtainGeometry}>
          <meshBasicMaterial vertexColors transparent opacity={0.42} side={DoubleSide} depthWrite={false} toneMapped={false} />
        </mesh>
      )}
    </group>
  );
}

function WaveField({ waves, waveCount, interferenceModes, running, timeRef, experimentMode, apertureField, obstacleEdgeField = null, edgeDiffractionMode = 'huygens', apertureSettings, particleCount, doubleSided, particleSize, particleOpacity, particleShape, particleDerivativeOrder, particleAppearance, occlusionPreset, waveMechanics, solitonConfig, solitonSolverRef, onSolitonTelemetry, showWaveRepresentation, showTensorGaussianSplatters, classicalWavePalette, superpositionPalette, oamSplatterPalette }) {
  const simulationSpeed = useContext(SimulationSpeedContext);
  const geometry = useMemo(() => createFieldGeometry(particleCount), [particleCount]);
  const slitScreenPlane = useMemo(() => getSlitScreenPlane(apertureSettings), [apertureSettings]);
  const usesApertureExperiment = APERTURE_EXPERIMENT_MODES.includes(experimentMode);
  const fieldUpdateTime = useRef(0);
  const solitonTelemetryTimer = useRef(0);
  const material = useMemo(() => new ShaderMaterial({
    uniforms: {
      uParticleSize: { value: 0.075 },
      uOpacity: { value: 0.9 },
      uShape: { value: 1 },
      uTint: { value: new Color('#ffffff') },
      uTintEnabled: { value: false },
      uTensorSplatters: { value: false }
    },
    vertexColors: true,
    vertexShader: WAVE_VERTEX_SHADER,
    fragmentShader: WAVE_FRAGMENT_SHADER,
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending
  }), []);
  const color = useMemo(() => new Color(), []);
  const secondaryColor = useMemo(() => new Color(), []);

  useEffect(() => () => geometry.dispose(), [geometry]);
  useEffect(() => () => material.dispose(), [material]);

  useEffect(() => {
    material.side = doubleSided ? DoubleSide : FrontSide;
    material.needsUpdate = true;
  }, [doubleSided, material]);
  useEffect(() => {
    material.uniforms.uParticleSize.value = particleSize;
    material.uniforms.uOpacity.value = particleOpacity;
    material.uniforms.uShape.value = PARTICLE_SHAPES.indexOf(particleShape);
  }, [material, particleOpacity, particleShape, particleSize]);
  useEffect(() => {
    material.uniforms.uTint.value.set(particleAppearance.color);
    material.uniforms.uTintEnabled.value = particleAppearance.colorMode === 'custom';
  }, [material, particleAppearance.color, particleAppearance.colorMode]);
  useEffect(() => {
    material.uniforms.uTensorSplatters.value = showTensorGaussianSplatters && waves.slice(0, waveCount).some((wave) => wave.enabled !== false && (wave.polarization === 'EM-Tensor-Gaussian' || isSignalsEmPolarization(wave.polarization)));
  }, [material, showTensorGaussianSplatters, waveCount, waves]);

  useFrame((_, delta) => {
    if (running) timeRef.current += Math.min(delta, 0.05) * simulationSpeed;
    if (solitonConfig?.enabled && solitonSolverRef?.current) {
      if (running) {
        stepSolitonSolver(solitonSolverRef.current, solitonConfig, Math.min(delta, 0.04) * simulationSpeed);
      }
      solitonTelemetryTimer.current += delta;
      if (solitonTelemetryTimer.current >= 0.15) {
        solitonTelemetryTimer.current = 0;
        onSolitonTelemetry?.({ ...solitonSolverRef.current.telemetry });
      }
    }
    if (!showWaveRepresentation) return;
    if (usesApertureExperiment && !solitonConfig?.enabled) {
      fieldUpdateTime.current += delta;
      if (fieldUpdateTime.current < 1 / 20) return;
      fieldUpdateTime.current = 0;
    }
    const positions = geometry.attributes.position.array;
    const basePositions = geometry.userData.basePositions;
    const colors = geometry.attributes.color.array;
    const vectorAngles = geometry.attributes.aVectorAngle.array;
    const tensorGaussians = geometry.attributes.aTensorGaussian.array;
    const occlusions = geometry.attributes.aOcclusion.array;

    if (solitonConfig?.enabled && solitonSolverRef?.current) {
      const state = solitonSolverRef.current;
      const fluid = SOLITON_FLUIDS[solitonConfig.fluidId] ?? SOLITON_FLUIDS.water;
      for (let index = 0; index < particleCount; index += 1) {
        const x = basePositions[index * 3];
        const y = basePositions[index * 3 + 1];
        const z = basePositions[index * 3 + 2];
        const transmission = calculateOcclusionTransmission(occlusionPreset, x, z, 0, apertureSettings);
        const lipPhase = ((index % 9) + 0.5) / 9;
        const sample = solitonConfig.tubularBreakerEnabled
          ? evaluateTubularCrestAt(state, solitonConfig, x, z, lipPhase)
          : sampleSolitonFieldAt(state, solitonConfig, x, z);
        const curlX = sample.curlOffsetX ? sample.curlOffsetX * 1.25 : 0;
        const curlY = sample.curlOffsetY ? sample.curlOffsetY * 1.25 : 0;
        positions[index * 3] = x + (sample.u1 * 0.25 + curlX) * transmission;
        positions[index * 3 + 1] = y + (sample.height * 1.35 + curlY) * transmission;
        positions[index * 3 + 2] = z + sample.u2 * 0.45 * transmission;
        occlusions[index] = transmission;
        vectorAngles[index] = solitonConfig.equation === 'vector-coupled' || solitonConfig.equation === 'oam-vortex'
          ? sample.vectorAngle
          : Math.atan(sample.slope * 0.55);
        tensorGaussians[index] = solitonConfig.equation === 'oam-vortex'
          ? Math.min(1, Math.hypot(sample.u1, sample.u2) * (sample.oamRingEnvelope ?? 1))
          : Math.min(1, Math.hypot(sample.u1, sample.u2));
        const normalized = Math.min(1, Math.abs(sample.height) / 1.1);
        if (solitonConfig.fluidId === 'water-hdl-ldl' && solitonConfig.showHdlLdlOverlay) {
          color.set('#2ee6a8').lerp(secondaryColor.set('#3b82f6'), sample.ldlFraction);
          color.offsetHSL(0, 0, normalized * 0.14);
        } else if (solitonConfig.equation === 'oam-vortex' && solitonConfig.showOamPhaseOverlay) {
          const phasePos = (((sample.oamPhase ?? 0) / (Math.PI * 2)) + 1) % 1;
          if (oamSplatterPalette && oamSplatterPalette !== 'native') {
            sampleColorPalette(oamSplatterPalette, phasePos, color);
          } else {
            color.setHSL(phasePos, 0.88, 0.42 + normalized * 0.24);
          }
        } else if (solitonConfig.equation === 'vector-coupled') {
          const hue = ((sample.vectorAngle / (Math.PI * 2)) + 1) % 1;
          color.setHSL(hue, 0.85, 0.44 + normalized * 0.22);
        } else {
          color.set(fluid.colorHex).lerp(secondaryColor.set(fluid.secondaryColorHex), normalized);
        }
        colors[index * 3] = color.r;
        colors[index * 3 + 1] = color.g;
        colors[index * 3 + 2] = color.b;
      }
      geometry.attributes.position.needsUpdate = true;
      geometry.attributes.color.needsUpdate = true;
      geometry.attributes.aVectorAngle.needsUpdate = true;
      geometry.attributes.aTensorGaussian.needsUpdate = true;
      geometry.attributes.aOcclusion.needsUpdate = true;
      return;
    }

    const activeWaves = waves.slice(0, waveCount);
    const activeWaveCount = activeWaves.filter((wave) => wave.enabled !== false).length;
    const isTensorEm = (wave) => wave.enabled !== false && (wave.polarization === 'EM-Tensor-Gaussian' || isSignalsEmPolarization(wave.polarization));
    const hasOrbitalWaves = activeWaves.some((wave) => isTensorEm(wave)
      && (wave.phaseMode === 'Helical-Left' || wave.phaseMode === 'Helical-Right'));
    const tensorWaves = usesApertureExperiment
      ? activeWaves.filter(isTensorEm)
      : null;
    const tensorGaussianWave = activeWaves.find(isTensorEm);
    for (let index = 0; index < particleCount; index += 1) {
      const x = basePositions[index * 3];
      const y = basePositions[index * 3 + 1];
      const z = basePositions[index * 3 + 2];
      const transmission = usesApertureExperiment && x > DOUBLE_SLIT_DETECTOR_X
        ? 0
        : calculateOcclusionTransmission(occlusionPreset, x, z, 0, apertureSettings);
      const beyondAperture = SLIT_EXPERIMENT_MODES.includes(experimentMode)
        ? slitScreenPlaneDepth(slitScreenPlane, x, y, z) > DOUBLE_SLIT_SCREEN_THICKNESS / 2
        : x > DOUBLE_SLIT_SCREEN_THICKNESS / 2;
      const apertureFieldSample = usesApertureExperiment && beyondAperture
        ? sampleApertureField(apertureField, x, 0, z, timeRef.current, edgeDiffractionMode)
        : null;
      const apertureDisplacement = apertureFieldSample && {
        x: apertureFieldSample.electric.x * Number(interferenceModes.superposition) + apertureFieldSample.constructiveElectric.x * Number(interferenceModes.constructive),
        y: apertureFieldSample.electric.y * Number(interferenceModes.superposition) + apertureFieldSample.constructiveElectric.y * Number(interferenceModes.constructive),
        z: apertureFieldSample.electric.z * Number(interferenceModes.superposition) + apertureFieldSample.constructiveElectric.z * Number(interferenceModes.constructive)
      };
      const edgeSample = !usesApertureExperiment && obstacleEdgeField && x > 0
        ? sampleApertureField(obstacleEdgeField, x, 0, z, timeRef.current, edgeDiffractionMode)
        : null;
      const edgeDisplacement = edgeSample && {
        x: edgeSample.electric.x * Number(interferenceModes.superposition) + edgeSample.constructiveElectric.x * Number(interferenceModes.constructive),
        y: edgeSample.electric.y * Number(interferenceModes.superposition) + edgeSample.constructiveElectric.y * Number(interferenceModes.constructive),
        z: edgeSample.electric.z * Number(interferenceModes.superposition) + edgeSample.constructiveElectric.z * Number(interferenceModes.constructive)
      };
      const linearHeight = apertureDisplacement
        ? apertureDisplacement.y
        : combineWaves(activeWaves, x, z, timeRef.current, interferenceModes) * transmission + (edgeDisplacement ? edgeDisplacement.y : 0);
      const useGpeResponse = waveMechanics.model === 'gpe' && !usesApertureExperiment;
      const directionalCurvature = useGpeResponse
        ? calculateWaveDerivative(activeWaves, x, z, timeRef.current, 2, interferenceModes) * transmission
        : 0;
      const height = useGpeResponse
        ? evaluateGpeResponse(linearHeight, directionalCurvature, waveMechanics)
        : linearHeight;
      const waveResponse = apertureDisplacement
        ? null
        : calculateWaveDisplacementAndTensorGaussian(activeWaves, x, z, timeRef.current, interferenceModes);
      const displacement = apertureDisplacement ?? (edgeDisplacement
        ? {
          x: waveResponse.displacement.x * transmission + edgeDisplacement.x,
          y: waveResponse.displacement.y * transmission + edgeDisplacement.y,
          z: waveResponse.displacement.z * transmission + edgeDisplacement.z
        }
        : waveResponse.displacement);
      const rawTensorGaussian = apertureDisplacement
        ? tensorWaves.length > 0 ? calculateWaveTensorGaussian(tensorWaves, x, z, timeRef.current, interferenceModes) * transmission : 0
        : waveResponse.tensorGaussian * transmission;
      const beamWaist = Math.max(0.1, Number(tensorGaussianWave?.beamWaist) || DEFAULT_BEAM_WAIST);
      const transverseRadius = rawTensorGaussian > 0
        ? beamWaist * Math.sqrt(-2 * Math.log(Math.min(1, rawTensorGaussian)))
        : beamWaist * 8;
      const ddfMobility = waveMechanics.mechanicsRegime === 'ddf-tensor-gaussian'
        ? calculateDdfMobility({ radiusM: Math.max(0.05, transverseRadius), speedMS: Math.abs(linearHeight) * 100, coreRadiusM: waveMechanics.tensorGaussianWaistM, speedLimitMS: waveMechanics.ddfSpeedLimitMS, dilatancy: waveMechanics.ddfStrength, baseViscosity: waveMechanics.ddfBaseViscosity })
        : 1;
      const mechanicsResponse = evaluateMechanicsResponse({ regime: waveMechanics.mechanicsRegime, gaussianWeight: rawTensorGaussian, ddfMobility, grassmannianWeight: waveMechanics.grassmannianPoleWeight, geometryCoupling: waveMechanics.geometryCoupling });
      const tensorGaussian = mechanicsResponse.splatWeight;
      const derivative = particleShape === 'vector'
        ? calculateWaveDerivative(activeWaves, x, z, timeRef.current, particleDerivativeOrder, interferenceModes)
        : 0;
      const normalized = Math.min(1, Math.abs(height) / Math.max(1, activeWaves.reduce((sum, wave) => sum + Math.abs(wave.amplitude), 0)));
      const orbitalPhase = hasOrbitalWaves ? calculateWaveOrbitalPhase(activeWaves, x, z, timeRef.current) : null;
      const posScale = (edgeSample ? 1 : transmission) * 0.9 * mechanicsResponse.accelerationScale;
      positions[index * 3] = x + displacement.x * posScale;
      positions[index * 3 + 1] = basePositions[index * 3 + 1] + displacement.y * posScale;
      positions[index * 3 + 2] = z + displacement.z * posScale;
      occlusions[index] = edgeSample && transmission === 0 ? 0.65 : transmission;
      vectorAngles[index] = Math.atan(derivative * 0.35);
      tensorGaussians[index] = tensorGaussian;
      const modelDifference = Math.min(1, Math.abs(height - linearHeight));
      const palette = orbitalPhase !== null
        ? oamSplatterPalette
        : activeWaveCount > 1 ? superpositionPalette : classicalWavePalette;
      if (waveMechanics.showDifference || palette === 'native') {
        const hue = waveMechanics.showDifference
          ? 0.55 - modelDifference * 0.43
          : orbitalPhase !== null
            ? (orbitalPhase / (Math.PI * 2) + 1) % 1
            : height >= 0 ? 0.12 - normalized * 0.06 : 0.52 + normalized * 0.08;
        color.setHSL(hue, orbitalPhase === null ? 0.72 : 0.88, 0.42 + normalized * 0.18);
      } else {
        const palettePosition = orbitalPhase !== null
          ? (orbitalPhase / (Math.PI * 2) + 1) % 1
          : Math.max(0, Math.min(1, 0.5 + (height >= 0 ? normalized : -normalized) * 0.5));
        sampleColorPalette(palette, palettePosition, color);
      }
      colors[index * 3] = color.r;
      colors[index * 3 + 1] = color.g;
      colors[index * 3 + 2] = color.b;
    }
    geometry.attributes.position.needsUpdate = true;
    geometry.attributes.color.needsUpdate = true;
    geometry.attributes.aVectorAngle.needsUpdate = true;
    geometry.attributes.aTensorGaussian.needsUpdate = true;
    geometry.attributes.aOcclusion.needsUpdate = true;
  });

  return <points geometry={geometry} material={material} frustumCulled={false} visible={showWaveRepresentation} />;
}

function SignalSourceArrows({ waves, waveCount, visible, palette }) {
  const sources = useMemo(() => waves.slice(0, waveCount).map((wave, index) => {
    if (wave.enabled === false) return null;
    const frame = calculateWaveFrame(wave);
    return { index, origin: frame.origin, direction: frame.direction };
  }).filter(Boolean), [waveCount, waves]);
  if (!visible) return null;
  return (
    <group>
      {sources.map(({ index, origin, direction }) => <arrowHelper key={index} args={[new Vector3(direction.x, direction.y, direction.z), new Vector3(origin.x, origin.y, origin.z), 2.4, paletteWaveColor(palette, index, waveCount), 0.38, 0.22]} />)}
    </group>
  );
}

function WaveScene({ waves, waveCount, interferenceModes, running, particleCount, doubleSided, particleSize, particleOpacity, particleShape, particleDerivativeOrder, occlusionPreset, showOcclusionShadow = true, edgeDiffractionMode = 'none', edgeCombinationMode = 'normalized-coherent', orbitControlsVisible, sourceVectorsVisible, waveMechanics, solitonConfig, solitonSolverRef, onSolitonTelemetry, experimentMode, detectionTime, glowTime, apertureSettings, detectorVisible, detectorBrightness, detectorPalette, detectorMaskEnabled, detectorPixelDensity, detectorImplementation, onDetectorResolutionChange, showWaveRepresentation, showTensorGaussianSplatters, classicalWavePalette, superpositionPalette, oamSplatterPalette }) {
  const { viewMode, orbitPlaying, orbitSettings, particleAppearance, onManualInteraction } = useContext(PerspectiveCameraContext);
  const solitonContext = useContext(SolitonSimulatorContext);
  const activeSolitonConfig = solitonConfig ?? solitonContext.config;
  const activeSolitonSolverRef = solitonSolverRef ?? solitonContext.solverRef;
  const activeOnSolitonTelemetry = onSolitonTelemetry ?? solitonContext.setTelemetry;
  const contextDetectorVisible = useContext(DetectorVisibilityContext);
  const detectorOamReadout = useContext(DetectorOamReadoutContext);
  const detectorMechanicsMode = useContext(DetectorMechanicsContext);
  const wignerMechanics = useContext(WignerMechanicsContext);
  const detectorPhaseFilter = useContext(DetectorPhaseFilterContext);
  const detectorClear = useContext(DetectorClearContext);
  const showDetector = detectorVisible ?? contextDetectorVisible;
  const timeRef = useRef(0);
  const activeWaveSignature = JSON.stringify(waves.slice(0, waveCount));
  const apertureSettingsSignature = JSON.stringify(apertureSettings);
  const interferenceModesSignature = JSON.stringify(interferenceModes);
  const detectorInterferenceModes = useMemo(() => interferenceModes, [interferenceModesSignature]);
  const detectorWaves = useMemo(() => filterWavesByPhase(waves.slice(0, waveCount), detectorPhaseFilter.mode, detectorPhaseFilter.value), [activeWaveSignature, detectorPhaseFilter.mode, detectorPhaseFilter.value, waveCount]);
  const edgeDiffractionEnabled = edgeDiffractionMode !== 'none';
  const effectiveDiffractionMode = edgeDiffractionEnabled ? edgeDiffractionMode : 'huygens';
  const normalizeEdgeWeights = isNormalizedEdgeCombination(edgeCombinationMode);
  const apertureField = useMemo(() => APERTURE_EXPERIMENT_MODES.includes(experimentMode)
    ? prepareApertureField(waves.slice(0, waveCount), experimentMode, apertureSettings)
    : edgeDiffractionEnabled && OBSTACLE_OCCLUSION_PRESETS.includes(occlusionPreset)
      ? prepareOcclusionEdgeField(waves.slice(0, waveCount), occlusionPreset, apertureSettings, normalizeEdgeWeights)
      : null, [activeWaveSignature, apertureSettingsSignature, edgeDiffractionEnabled, experimentMode, normalizeEdgeWeights, occlusionPreset, waveCount]);
  const obstacleEdgeField = useMemo(() => edgeDiffractionEnabled && !APERTURE_EXPERIMENT_MODES.includes(experimentMode) && OBSTACLE_OCCLUSION_PRESETS.includes(occlusionPreset)
    ? apertureField
    : null, [apertureField, edgeDiffractionEnabled, experimentMode, occlusionPreset]);
  const detectorApertureField = useMemo(() => APERTURE_EXPERIMENT_MODES.includes(experimentMode)
    ? detectorPhaseFilter.mode === 'all'
      ? apertureField
      : prepareApertureField(detectorWaves, experimentMode, apertureSettings)
    : edgeDiffractionEnabled && OBSTACLE_OCCLUSION_PRESETS.includes(occlusionPreset)
      ? detectorPhaseFilter.mode === 'all'
        ? apertureField
        : prepareOcclusionEdgeField(detectorWaves, occlusionPreset, apertureSettings, normalizeEdgeWeights)
      : null, [apertureField, apertureSettingsSignature, detectorPhaseFilter.mode, detectorWaves, edgeDiffractionEnabled, experimentMode, normalizeEdgeWeights, occlusionPreset]);
  return (
    <>
      <color attach="background" args={['#080d17']} />
      {/* <fog attach="fog" args={['#080d17', 17, 34]} /> */}
      <ambientLight intensity={0.7} color="#b5d8d1" />
      <directionalLight position={[10, 14, 10]} intensity={1.1} color="#dcebe4" />
      <gridHelper args={[FIELD_SIZE, 18, '#294555', '#142631']} position={[0, -1.35, 0]} />
      {!activeSolitonConfig?.enabled && <SignalSourceArrows waves={waves} waveCount={waveCount} visible={sourceVectorsVisible} palette={classicalWavePalette} />}
      <SolitonChamberRig solitonConfig={activeSolitonConfig} solverStateRef={activeSolitonSolverRef} />
      {['single-slit', 'double-slit', 'grating'].includes(experimentMode) && <SlitScreen experimentMode={experimentMode} apertureSettings={apertureSettings} />}
      {experimentMode === 'pinhole' && <PinholeScreen />}
      {experimentMode === 'two-source' && <TwoSourceMarkers />}
      {occlusionPreset === 'sierpinski-carpet' && <SierpinskiCarpet3D />}
      {occlusionPreset === 'unilluminable-room' && <UnilluminableRoom3D showShadow={showOcclusionShadow} />}
      {occlusionPreset === 'boulder' && <Boulder3D showShadow={showOcclusionShadow} />}
      <WaveField waves={waves} waveCount={waveCount} interferenceModes={interferenceModes} running={running} timeRef={timeRef} experimentMode={experimentMode} apertureField={apertureField} obstacleEdgeField={obstacleEdgeField} edgeDiffractionMode={effectiveDiffractionMode} apertureSettings={apertureSettings} particleCount={particleCount} doubleSided={doubleSided} particleSize={particleSize} particleOpacity={particleOpacity} particleShape={particleShape} particleDerivativeOrder={particleDerivativeOrder} particleAppearance={particleAppearance} occlusionPreset={occlusionPreset} waveMechanics={waveMechanics} solitonConfig={activeSolitonConfig} solitonSolverRef={activeSolitonSolverRef} onSolitonTelemetry={activeOnSolitonTelemetry} showWaveRepresentation={showWaveRepresentation} showTensorGaussianSplatters={showTensorGaussianSplatters} classicalWavePalette={classicalWavePalette} superpositionPalette={superpositionPalette} oamSplatterPalette={oamSplatterPalette} />
      {showDetector && (experimentMode === 'field' || APERTURE_EXPERIMENT_MODES.includes(experimentMode)) && <ExperimentDetector key={`${experimentMode}:${detectorImplementation}`} implementation={detectorImplementation} experimentMode={experimentMode} occlusionPreset={occlusionPreset} edgeDiffractionMode={effectiveDiffractionMode} edgeCombinationMode={edgeCombinationMode} apertureSettings={apertureSettings} waves={detectorWaves} waveCount={detectorWaves.length} interferenceModes={detectorInterferenceModes} apertureField={detectorApertureField} running={running} timeRef={timeRef} detectionTime={detectionTime} glowTime={glowTime} detectorBrightness={detectorBrightness} detectorPalette={detectorPalette} detectorMechanicsMode={detectorMechanicsMode} clearToken={detectorClear.token} maskEnabled={detectorMaskEnabled} pixelDensity={detectorPixelDensity} onResolutionChange={onDetectorResolutionChange} />}
      {showDetector && wignerMechanics.showOnDetector && <WignerMechanicsReadout label="DETECTOR WIGNER MOMENTS" position={[DOUBLE_SLIT_DETECTOR_X - 0.03, DETECTOR_TRANSVERSE_SPAN / 2 - 0.7, -DETECTOR_TRANSVERSE_SPAN / 2 + 0.8]} waves={detectorWaves} waveCount={detectorWaves.length} timeRef={timeRef} apertureField={detectorApertureField} quantities={wignerMechanics.quantities} />}
      {showWaveRepresentation && wignerMechanics.showOnWaveField && <WignerMechanicsReadout label="WAVE-FIELD WIGNER MOMENTS" position={[-8, 4.2, -8]} waves={waves} waveCount={waveCount} timeRef={timeRef} apertureField={apertureField} quantities={wignerMechanics.quantities} />}
      {showDetector && (experimentMode === 'field' || APERTURE_EXPERIMENT_MODES.includes(experimentMode)) && detectorOamReadout.enabled && detectorOamReadout.states.length > 0 && <DetectorOamReadout states={detectorOamReadout.states} />}
      <PerspectiveOrbitControls viewMode={viewMode} orbitPlaying={orbitPlaying} orbitSettings={orbitSettings} views={WAVE_CAMERA_VIEWS} cameraParams={{ minDistance: 7, maxDistance: 32, target: WAVE_CAMERA_TARGET, enabled: orbitControlsVisible }} onUserInteraction={onManualInteraction} />
    </>
  );
}

function RangeControl({ label, value, min, max, step, onChange, suffix = '', editing = false, isDefault = true, onReset }) {
  return <NumericParamControl className="wave-range-control" label={label} value={value} min={min} max={max} step={step} suffix={suffix} editing={editing} isDefault={isDefault} onReset={onReset} onChange={onChange} />;
}

function WaveMechanicsOverlay({ value, onChange }) {
  return (
    <section className="wave-mechanics-overlay" aria-label="Optional wave mechanics">
      <span className="wave-section-label">OPTIONAL MECHANICS</span>
      <ParamSelect className="wave-select" label="Evolution" value={value.model} options={WAVE_EVOLUTION_OPTIONS} onChange={(model) => onChange({ ...value, model })} />
      <ParamSelect className="wave-select" label="EM splat mechanics" value={value.mechanicsRegime ?? 'classical'} options={SIMULATION_MECHANICS_REGIMES} onChange={(mechanicsRegime) => onChange({ ...value, mechanicsRegime })} />
      {value.mechanicsRegime === 'ddf-tensor-gaussian' && <>
        <RangeControl label="Tensor-Gaussian waist" value={value.tensorGaussianWaistM} min={0.1} max={100} step={0.1} onChange={(tensorGaussianWaistM) => onChange({ ...value, tensorGaussianWaistM })} />
        <RangeControl label="DDF dilatancy" value={value.ddfStrength} min={0} max={20} step={0.1} onChange={(ddfStrength) => onChange({ ...value, ddfStrength })} />
        <RangeControl label="DDF speed limit" value={value.ddfSpeedLimitMS} min={100} max={100000} step={100} suffix="m/s" onChange={(ddfSpeedLimitMS) => onChange({ ...value, ddfSpeedLimitMS })} />
        <RangeControl label="DDF base viscosity" value={value.ddfBaseViscosity} min={0} max={1} step={0.01} onChange={(ddfBaseViscosity) => onChange({ ...value, ddfBaseViscosity })} />
      </>}
      {value.mechanicsRegime === 'grassmannian-amplituhedron' && <>
        <RangeControl label="Positive-cell pole weight" value={value.grassmannianPoleWeight} min={0} max={1} step={0.01} onChange={(grassmannianPoleWeight) => onChange({ ...value, grassmannianPoleWeight })} />
        <RangeControl label="Amplituhedron acceleration coupling" value={value.geometryCoupling} min={0} max={0.25} step={0.005} onChange={(geometryCoupling) => onChange({ ...value, geometryCoupling })} />
      </>}
      {value.model === 'gpe' && <>
        <RangeControl label="Nonlinear coupling" value={value.nonlinearCoupling} min={0} max={1} step={0.01} onChange={(nonlinearCoupling) => onChange({ ...value, nonlinearCoupling })} />
        <RangeControl label="Directional dispersion" value={value.dispersion} min={0} max={1} step={0.01} onChange={(dispersion) => onChange({ ...value, dispersion })} />
        <label className="wave-toggle wave-visualization-toggle"><input type="checkbox" checked={value.showDifference} onChange={(event) => onChange({ ...value, showDifference: event.target.checked })} /><span>Color difference from linear</span></label>
        <p className="wave-description">Response overlay only; not a time-integrated GPE solver.</p>
      </>}
    </section>
  );
}

function VectorControl({ label, value, min, max, step, onChange, editing = false, isDefault = () => true, onReset = () => {} }) {
  return (
    <div className="wave-vector-control">
      <span className="wave-vector-label">{label}</span>
      <div className="wave-vector-axes">
        {['x', 'y', 'z'].map((axis) => (
          <RangeControl key={axis} label={axis.toUpperCase()} value={value?.[axis] ?? 0} min={min} max={max} step={step} editing={editing} isDefault={isDefault(axis)} onReset={() => onReset(axis)} onChange={(next) => onChange(axis, next)} />
        ))}
      </div>
    </div>
  );
}

const SOURCE_ORBIT_MODES = [
  { id: 'origin', label: 'Origin' },
  { id: 'direction', label: 'Direction' },
  { id: 'rotation', label: 'Rotation' }
];

const PARAMETER_PLACEMENTS = [
  { id: 'auto', label: 'Radial auto' },
  { id: 'above', label: 'Above' },
  { id: 'below', label: 'Below' },
  { id: 'outward', label: 'Radial outward' },
  { id: 'inward', label: 'Radial inward' }
];

function clamp(value, minimum, maximum) {
  return Math.min(maximum, Math.max(minimum, value));
}

function sourceOrbitValue(mode, wave) {
  if (mode === 'origin') {
    return {
      x: clamp((Number(wave.origin?.x) + 9) / 18, 0, 1),
      y: clamp((Number(wave.origin?.z) + 9) / 18, 0, 1)
    };
  }
  if (mode === 'direction') {
    const direction = wave.direction || DEFAULT_SIGNAL_DIRECTION;
    const azimuth = Math.atan2(Number(direction.z) || 0, Number(direction.x) || 1);
    const elevation = Math.atan2(Number(direction.y) || 0, Math.hypot(Number(direction.x) || 0, Number(direction.z) || 0));
    return { x: (azimuth + Math.PI) / (Math.PI * 2), y: 0.5 - elevation / Math.PI };
  }
  return {
    x: clamp((Number(wave.rotation?.y) + Math.PI) / (Math.PI * 2), 0, 1),
    y: clamp(0.5 - (Number(wave.rotation?.x) || 0) / (Math.PI * 2), 0, 1)
  };
}

function SourceOrbitControl({ wave, index, onChange, editing = false }) {
  const [mode, setMode] = useState('direction');
  const padRef = useRef(null);
  const draggingRef = useRef(false);
  const updateFromPointer = (event) => {
    const bounds = padRef.current?.getBoundingClientRect();
    if (!bounds) return;
    const horizontal = clamp((event.clientX - bounds.left) / bounds.width, 0, 1);
    const vertical = clamp((event.clientY - bounds.top) / bounds.height, 0, 1);
    if (mode === 'origin') {
      onChange('origin', { ...(wave.origin || DEFAULT_SIGNAL_ORIGIN), x: horizontal * 18 - 9, z: vertical * 18 - 9 });
      return;
    }
    if (mode === 'direction') {
      const azimuth = horizontal * Math.PI * 2 - Math.PI;
      const elevation = (0.5 - vertical) * Math.PI;
      const cosine = Math.cos(elevation);
      onChange('direction', { x: cosine * Math.cos(azimuth), y: Math.sin(elevation), z: cosine * Math.sin(azimuth) });
      return;
    }
    onChange('rotation', { ...(wave.rotation || DEFAULT_SIGNAL_ROTATION), x: (0.5 - vertical) * Math.PI * 2, y: (horizontal - 0.5) * Math.PI * 2 });
  };
  const handlePointerDown = (event) => {
    draggingRef.current = true;
    event.currentTarget.setPointerCapture(event.pointerId);
    updateFromPointer(event);
  };
  const handlePointerMove = (event) => {
    if (draggingRef.current) updateFromPointer(event);
  };
  const value = sourceOrbitValue(mode, wave);
  return (
    <div className="wave-source-orbit" data-source-orbit-mode={mode} aria-label={`Wave ${index + 1} source orbit controls`}>
      <div className="wave-source-orbit-heading"><span>Source orbit</span><strong>{mode}</strong></div>
      <div className="wave-source-orbit-modes" role="group" aria-label={`Wave ${index + 1} source orbit mode`}>
        {SOURCE_ORBIT_MODES.map((option) => <button key={option.id} type="button" className={mode === option.id ? 'active' : ''} aria-pressed={mode === option.id} onClick={() => setMode(option.id)}>{option.label}</button>)}
      </div>
      <div ref={padRef} className="wave-source-orbit-pad" role="application" aria-label={`${mode} source orbit pad`} onPointerDown={handlePointerDown} onPointerMove={handlePointerMove} onPointerUp={(event) => { draggingRef.current = false; if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId); }} onPointerCancel={() => { draggingRef.current = false; }}>
        <span className="wave-source-orbit-crosshair" />
        <span className="wave-source-orbit-handle" style={{ left: `${value.x * 100}%`, top: `${value.y * 100}%` }} />
      </div>
      {mode === 'origin' && <RangeControl label="Origin Y" value={wave.origin?.y ?? 0} min={-9} max={9} step={0.1} editing={editing} onChange={(next) => onChange('origin', { ...(wave.origin || DEFAULT_SIGNAL_ORIGIN), y: next })} />}
      {mode === 'rotation' && <RangeControl label="Rotation Z" value={wave.rotation?.z ?? 0} min={-3.15} max={3.15} step={0.05} suffix=" rad" editing={editing} onChange={(next) => onChange('rotation', { ...(wave.rotation || DEFAULT_SIGNAL_ROTATION), z: next })} />}
      <p className="wave-description">Drag the pad with a mouse or touch to edit this wave's {mode}.</p>
    </div>
  );
}

const SOLITON_SCENARIO_PRESETS = [
  {
    id: 'pool-kdv',
    label: 'Wave Pool KdV',
    patch: { enabled: true, domain: 'wave-pool', equation: 'kdv', fluidId: 'water', emissionSide: 'left', solitonCount: 2, bathymetryProfile: 'flat', tubularBreakerEnabled: false }
  },
  {
    id: 'pool-bilateral',
    label: 'Bilateral Pool Collision',
    patch: { enabled: true, domain: 'wave-pool', equation: 'boussinesq', fluidId: 'water', emissionSide: 'both', solitonCount: 2, bathymetryProfile: 'flat', tubularBreakerEnabled: false }
  },
  {
    id: 'tubular-surfing-reef',
    label: 'Tubular Surfing Reef',
    patch: { enabled: true, domain: 'wave-pool', equation: 'boussinesq', fluidId: 'water', emissionSide: 'left', solitonCount: 1, bathymetryProfile: 'surf-reef', bathymetryRelief: 0.62, bathymetryCenterX: 1.0, tubularBreakerEnabled: true, tubularCurlStrength: 0.95, showStillWaterDepth: true, showFloorBathymetry: true }
  },
  {
    id: 'vector-pair',
    label: 'Vector Soliton Pair',
    patch: { enabled: true, domain: 'wave-pool', equation: 'vector-coupled', fluidId: 'water', emissionSide: 'left', solitonCount: 2, vectorCoupling: 0.75, tubularBreakerEnabled: false }
  },
  {
    id: 'oam-vortex-pair',
    label: 'OAM Vortex Soliton Pair',
    patch: {
      enabled: true,
      domain: 'wave-pool',
      equation: 'oam-vortex',
      fluidId: 'water',
      emissionSide: 'both',
      solitonCount: 2,
      oamWaist: 2.2,
      oamHelicalTwist: 1.15,
      showOamPhaseOverlay: true,
      tubularBreakerEnabled: false,
      solitons: [
        { enabled: true, amplitude: 0.78, width: 1.35, positionOffset: -4.2, polarity: 1, vectorAngleDeg: 22, oamCharge: 2, sideOverride: 'left' },
        { enabled: true, amplitude: 0.56, width: 1.55, positionOffset: 4.2, polarity: 1, vectorAngleDeg: 68, oamCharge: -1, sideOverride: 'right' }
      ]
    }
  },
  {
    id: 'water-hdl-ldl-3-saddle',
    label: 'Water (HDL+LDL) 3-Saddle',
    patch: { enabled: true, domain: 'wave-pool', equation: 'boussinesq', fluidId: 'water-hdl-ldl', hdlLdlPathway: 'near-boundary-3-saddle', emissionSide: 'both', solitonCount: 2 }
  },
  {
    id: 'argon-plasma',
    label: 'Argon Ion-Acoustic Plasma',
    patch: { enabled: true, domain: 'plasma-wave', equation: 'kdv', fluidId: 'argon', emissionSide: 'left', solitonCount: 2, electronTempEv: 2.8, tubularBreakerEnabled: false }
  },
  {
    id: 'hydrogen-plasma',
    label: 'Hydrogen Magnetized Plasma',
    patch: { enabled: true, domain: 'plasma-wave', equation: 'boussinesq', fluidId: 'hydrogen', emissionSide: 'both', solitonCount: 2, magneticFieldT: 1.2, electronTempEv: 4.5, tubularBreakerEnabled: false }
  },
  {
    id: 'pool-cfd-2d',
    label: '2D Free-Surface CFD',
    patch: { enabled: true, domain: 'wave-pool', equation: 'cfd-2d', fluidId: 'water', emissionSide: 'both', solitonCount: 2, showCfdVelocityOverlay: true }
  },
  {
    id: 'signals-bbm-boussinesq',
    label: 'Signals: BBM–Boussinesq (K_odd)',
    patch: { enabled: true, domain: 'wave-pool', equation: 'signals-bbm-boussinesq', fluidId: 'water', emissionSide: 'both', solitonCount: 2, viscosityScale: 0, boundaryCondition: 'reflective', bathymetryProfile: 'flat', tubularBreakerEnabled: false }
  },
  {
    id: 'signals-kp2-web',
    label: 'Signals: KP-II N-Soliton Web',
    patch: { enabled: true, domain: 'wave-pool', equation: 'signals-kp2-plabic-kn', fluidId: 'water', emissionSide: 'both', solitonCount: 2, bathymetryProfile: 'flat', tubularBreakerEnabled: false }
  },
  {
    id: 'signals-akns',
    label: 'Signals: AKNS Bright / Dark',
    patch: { enabled: true, domain: 'wave-pool', equation: 'signals-akns-bright-dark', fluidId: 'water', emissionSide: 'left', solitonCount: 2, bathymetryProfile: 'flat', tubularBreakerEnabled: false }
  },
  {
    id: 'signals-lhat-lif',
    label: 'Signals: LHAT-v4/v5 Spiking LIF',
    patch: { enabled: true, domain: 'wave-pool', equation: 'signals-lhat-spiking-lif', fluidId: 'water', emissionSide: 'left', solitonCount: 2, bathymetryProfile: 'flat', tubularBreakerEnabled: false }
  },
  {
    id: 'signals-tautochrone',
    label: 'Signals: Semi-Dirac Tautochrone',
    patch: { enabled: true, domain: 'wave-pool', equation: 'signals-semi-dirac-tautochrone', fluidId: 'water', emissionSide: 'both', solitonCount: 2, bathymetryProfile: 'flat', tubularBreakerEnabled: false }
  }
];

function SolitonWaveControlsSection({ solitonConfig, solitonTelemetry, onSolitonConfigChange, onEmitPulse, onResetSoliton, editing = false }) {
  const config = normalizeSolitonConfig(solitonConfig);
  const physics = useMemo(() => deriveSolitonPhysicsParameters(config), [config]);
  const [checkRunCount, setCheckRunCount] = useState(0);
  const checkFiguresReport = useMemo(() => evaluateSolitonCheckFigures(config), [config, checkRunCount]);
  const telemetryDiag = useMemo(
    () => evaluateSolitonTelemetryDiagnostics(config, { frames: 60, clampCeiling: 2.48, energyDriftTol: 1e-3 }),
    [config.equation, config.boundaryCondition, config.viscosityScale, config.domain, config.fluidId, checkRunCount]
  );
  const telemetry = solitonTelemetry ?? {
    characteristicWaveSpeedMS: config.domain === 'plasma-wave' ? physics.ionSoundSpeedMS : physics.shallowWaterSpeedMS,
    machOrFroudeNumber: 1.18,
    peakAmplitude: config.solitons[0]?.amplitude ?? 0.72,
    viscousEnergyLossFraction: 0,
    debyeLengthM: physics.debyeLengthM,
    ionPlasmaFrequencyHz: physics.ionPlasmaFrequencyHz,
    alfvenSpeedMS: physics.alfvenSpeedMS,
    meanHdlFraction: physics.equilibriumHdlFraction,
    meanLdlFraction: physics.equilibriumLdlFraction,
    hdlLdlSaddlePoints: physics.pathway.saddlePoints,
    hdlLdlLoopTopology: physics.pathway.loopTopology,
    cfdGridLabel: '64x16',
    cfdMaxDivergence: 0,
    poolDepthM: config.poolDepthM,
    minLocalDepthM: config.poolDepthM * (1 - (config.bathymetryProfile === 'flat' ? 0 : config.bathymetryRelief)),
    maxBathymetryElevationM: config.poolDepthM * (config.bathymetryProfile === 'flat' ? 0 : config.bathymetryRelief),
    bathymetryProfile: config.bathymetryProfile,
    breakerIndexGamma: 0.42,
    iribarrenNumber: 0.85,
    breakerRegime: config.tubularBreakerEnabled ? 'Plunging / Tubular barrel' : 'Non-breaking solitary',
    netOamCharge: (config.solitons[0]?.oamCharge ?? 0) + (config.solitonCount > 1 ? (config.solitons[1]?.oamCharge ?? 0) : 0),
    oamVortexRadiusU: config.oamWaist * Math.sqrt(Math.max(Math.abs(config.solitons[0]?.oamCharge ?? 0), Math.abs(config.solitons[1]?.oamCharge ?? 0)) / 2),
    oamPetalCount: config.solitonCount > 1
      ? Math.abs((config.solitons[0]?.oamCharge ?? 0) - (config.solitons[1]?.oamCharge ?? 0))
      : Math.abs(config.solitons[0]?.oamCharge ?? 0),
    oamAxialMomentum: 0,
    stateSummary: config.domain === 'plasma-wave' ? physics.fluid.plasmaSummary : physics.fluid.stateSummary,
    caveat: physics.fluid.caveat
  };

  const updateConfig = (patch) => {
    onSolitonConfigChange(normalizeSolitonConfig({ ...config, ...patch }));
  };

  const signalsCtx = useSignalsSimulator();
  const isSignalsEquation = config.equation.startsWith('signals-');
  const signalsEval = useMemo(() => {
    if (!signalsCtx || !isSignalsEquation) return null;
    try {
      return signalsCtx.adapter.runSimulatorModel('waveinterferencesim', {
        equation: config.equation,
        c0: physics.normalizedWaveSpeed,
        mu: Math.max(0.015, Math.abs(physics.betaDispersion) * 0.25),
        x: telemetry.peakX ?? 0,
        t: telemetry.time ?? 0,
        amp: config.solitons[0]?.amplitude ?? 1.0
      });
    } catch {
      return null;
    }
  }, [signalsCtx, isSignalsEquation, config.equation, physics.normalizedWaveSpeed, physics.betaDispersion]);
  const updatePulse = (index, patch) => {
    const nextSolitons = config.solitons.map((item, idx) => idx === index ? { ...item, ...patch } : item);
    updateConfig({ solitons: nextSolitons });
  };

  return (
    <section
      className="wave-control-section wave-state-section wave-soliton-section"
      aria-label="Soliton and plasma wave controls"
      data-soliton-enabled={String(config.enabled)}
      data-soliton-domain={config.domain}
      data-soliton-equation={config.equation}
      data-soliton-fluid={config.fluidId}
      data-soliton-side={config.emissionSide}
      data-show-still-water-depth={String(config.showStillWaterDepth)}
      data-show-floor-bathymetry={String(config.showFloorBathymetry)}
      data-bathymetry-profile={config.bathymetryProfile}
      data-tubular-breaker={String(config.tubularBreakerEnabled)}
      data-soliton-oam-net={String(telemetry.netOamCharge ?? 0)}
      data-check-figures-passed={`${checkFiguresReport.passedCount}/${checkFiguresReport.totalCount}`}
    >
      <span className="wave-section-label">SOLITON &amp; PLASMA WAVE LAB</span>
      <label className="wave-toggle wave-visualization-toggle">
        <input type="checkbox" checked={config.enabled} onChange={(event) => updateConfig({ enabled: event.target.checked })} />
        <span>Enable soliton / plasma wave solver</span>
      </label>
      <p className="wave-description">
        Simulate nonlinear KdV, bidirectional Boussinesq, coupled vector solitons, and optional 2D cross-section CFD across wave-pool fluids and ionized plasmas.
      </p>
      <div className="wave-actions wave-soliton-presets" role="group" aria-label="Soliton scenario presets">
        {SOLITON_SCENARIO_PRESETS.map((preset) => (
          <button key={preset.id} type="button" onClick={() => updateConfig(preset.patch)}>
            {preset.label}
          </button>
        ))}
      </div>
      <ParamSelect className="wave-select" label="Soliton domain" value={config.domain} options={SOLITON_DOMAIN_OPTIONS} onChange={(domain) => updateConfig({ enabled: true, domain })} />
      <ParamSelect className="wave-select" label="Soliton equation" value={config.equation} options={signalsCtx ? SOLITON_EQUATION_OPTIONS.map((o) => ({ ...o, label: signalsCtx.formatModelLabel(o) })) : SOLITON_EQUATION_OPTIONS} onChange={(equation) => updateConfig({ enabled: true, equation })} />
      {(() => {
        const solverInfo = getSolitonEquationDetails(config.equation);
        return (
          <div className="wave-description wave-soliton-solver-description" role="note" aria-label="Selected solver module description">
            <strong>{solverInfo.label}:</strong> {solverInfo.summary} <code>{solverInfo.formula}</code>{' '}
            <span>{config.domain === 'plasma-wave' ? solverInfo.plasmaUse : solverInfo.poolUse}</span>
          </div>
        );
      })()}
      <details className="wave-detector-notes wave-soliton-solver-catalog">
        <summary>Solver module descriptions</summary>
        {Object.values(SOLITON_EQUATION_DETAILS).map((moduleInfo) => (
          <div key={moduleInfo.id} className="wave-soliton-module-item" data-solver-module={moduleInfo.id}>
            <h3>{moduleInfo.label}</h3>
            <p><code>{moduleInfo.formula}</code></p>
            <p>{moduleInfo.summary}</p>
            <p><strong>Wave pool:</strong> {moduleInfo.poolUse}</p>
            <p><strong>Plasma wave:</strong> {moduleInfo.plasmaUse}</p>
          </div>
        ))}
      </details>
      <ParamSelect className="wave-select" label="Soliton fluid" value={config.fluidId} options={SOLITON_FLUID_OPTIONS} onChange={(fluidId) => updateConfig({ enabled: true, fluidId })} />
      <ParamSelect className="wave-select" label="Soliton emission side" value={config.emissionSide} options={SOLITON_EMISSION_SIDE_OPTIONS} onChange={(emissionSide) => updateConfig({ enabled: true, emissionSide })} />
      <ParamSelect className="wave-select" label="Soliton boundary" value={config.boundaryCondition} options={SOLITON_BOUNDARY_OPTIONS} onChange={(boundaryCondition) => updateConfig({ boundaryCondition })} />
      {config.equation === 'kdv' && config.emissionSide === 'both' && (
        <p className="wave-description" role="note">
          Standard KdV evolves in a single directional frame (two co-propagating solitons). Switch equation to Bidirectional Boussinesq or 2D CFD for head-on bilateral collisions.
        </p>
      )}
      <div className="wave-actions wave-soliton-actions">
        <button type="button" onClick={() => {
          const nextConfig = config.enabled ? config : normalizeSolitonConfig({ ...config, enabled: true });
          if (!config.enabled) onSolitonConfigChange(nextConfig);
          onEmitPulse(config.emissionSide, nextConfig);
        }}>Emit soliton pulse(s)</button>
        <button type="button" onClick={() => {
          const nextConfig = config.enabled ? config : normalizeSolitonConfig({ ...config, enabled: true, emissionSide: 'left' });
          if (!config.enabled) onSolitonConfigChange(nextConfig);
          onEmitPulse('left', nextConfig);
        }}>Emit left</button>
        <button type="button" onClick={() => {
          const nextConfig = config.enabled ? config : normalizeSolitonConfig({ ...config, enabled: true, emissionSide: 'right' });
          if (!config.enabled) onSolitonConfigChange(nextConfig);
          onEmitPulse('right', nextConfig);
        }}>Emit right</button>
        <button type="button" onClick={onResetSoliton}>Reset soliton solver</button>
      </div>
      {config.enabled && <>
        <RangeControl label="Soliton count" value={config.solitonCount} min={1} max={2} step={1} editing={editing} onChange={(solitonCount) => updateConfig({ solitonCount })} />
        <RangeControl label="Fluid viscosity scale" value={config.viscosityScale} min={0} max={5} step={0.05} suffix="x" editing={editing} onChange={(viscosityScale) => updateConfig({ viscosityScale })} />
        <RangeControl label="Nonlinear coupling scale" value={config.nonlinearScale} min={0.1} max={3} step={0.05} suffix="x" editing={editing} onChange={(nonlinearScale) => updateConfig({ nonlinearScale })} />
        <RangeControl label="Dispersion scale" value={config.dispersionScale} min={0.1} max={3} step={0.05} suffix="x" editing={editing} onChange={(dispersionScale) => updateConfig({ dispersionScale })} />
        {config.domain === 'wave-pool' ? <>
          <RangeControl label="Pool still-water depth" value={config.poolDepthM} min={0.4} max={5} step={0.1} suffix=" m" editing={editing} onChange={(poolDepthM) => updateConfig({ poolDepthM })} />
          <label className="wave-toggle wave-visualization-toggle">
            <input type="checkbox" checked={config.showStillWaterDepth} onChange={(event) => updateConfig({ showStillWaterDepth: event.target.checked })} />
            <span>Show pool still-water depth</span>
          </label>
          <RangeControl label="Pneumatic chamber pressure" value={config.pneumaticPressureKPa} min={5} max={120} step={1} suffix=" kPa" editing={editing} onChange={(pneumaticPressureKPa) => updateConfig({ pneumaticPressureKPa })} />
          <ParamSelect className="wave-select" label="Floor bathymetry profile" value={config.bathymetryProfile} options={SOLITON_BATHYMETRY_OPTIONS.map(({ value, label }) => ({ value, label }))} onChange={(bathymetryProfile) => updateConfig({ bathymetryProfile })} />
          <p className="wave-description">{getBathymetryProfileDetails(config.bathymetryProfile).description}</p>
          {config.bathymetryProfile !== 'flat' && <>
            <RangeControl label="Bathymetry reef / slope relief" value={config.bathymetryRelief} min={0} max={0.78} step={0.02} editing={editing} onChange={(bathymetryRelief) => updateConfig({ bathymetryRelief })} />
            <RangeControl label="Bathymetry reef center X" value={config.bathymetryCenterX} min={-6} max={6} step={0.2} suffix=" u" editing={editing} onChange={(bathymetryCenterX) => updateConfig({ bathymetryCenterX })} />
          </>}
          <label className="wave-toggle wave-visualization-toggle">
            <input type="checkbox" checked={config.showFloorBathymetry} onChange={(event) => updateConfig({ showFloorBathymetry: event.target.checked })} />
            <span>Show floor bathymetry mesh</span>
          </label>
          <label className="wave-toggle wave-visualization-toggle">
            <input type="checkbox" checked={config.tubularBreakerEnabled} onChange={(event) => updateConfig({ tubularBreakerEnabled: event.target.checked })} />
            <span>Enable tubular plunging wave curl</span>
          </label>
          {config.tubularBreakerEnabled && (
            <RangeControl label="Tubular barrel curl strength" value={config.tubularCurlStrength} min={0} max={1.5} step={0.05} suffix="x" editing={editing} onChange={(tubularCurlStrength) => updateConfig({ tubularCurlStrength })} />
          )}
          <details className="wave-detector-notes wave-tubular-surfing-guide">
            <summary>How to make tubular surfing waves</summary>
            <p><strong>1. Variable-depth shoaling bathymetry:</strong> Select <em>Submerged surfing reef</em> or <em>Sloping beach ramp</em>. As local depth h(x) decreases over the reef, linear phase speed c(x) = √(g h(x)) slows the wave base while Green’s law (η ∝ h⁻¹/⁴ to h⁻¹) amplifies crest height.</p>
            <p><strong>2. Nonlinear steepening vs. dispersion:</strong> Shallow water boosts quadratic steepening α(x) ∝ h(x)⁻³/² while reducing dispersive spreading β(x) ∝ h(x)⁵/², pitching the forward wave face vertical when the breaker index γ = H / h(x) approaches the McCowan limit (~0.78).</p>
            <p><strong>3. Plunging Iribarren regime &amp; multi-valued lip curl:</strong> Ocean barrels form when the Iribarren number ξ₀ = tan(β_reef) / √(H / L₀) lies in the plunging window (0.5 &lt; ξ₀ &lt; 3.3) so horizontal crest orbital velocity exceeds phase speed (u_crest &gt; c). Because 1D single-valued PDEs η(x,t) cannot overturn on their own, enabling <em>Tubular plunging wave curl</em> projects the steepened crest along a Lagrangian overturning lip arc around the hollow barrel core.</p>
          </details>
        </> : <>
          <RangeControl label="Electron temperature Te" value={config.electronTempEv} min={0.2} max={25} step={0.1} suffix=" eV" editing={editing} onChange={(electronTempEv) => updateConfig({ electronTempEv })} />
          <RangeControl label="Ion temperature Ti" value={config.ionTempEv} min={0.02} max={10} step={0.02} suffix=" eV" editing={editing} onChange={(ionTempEv) => updateConfig({ ionTempEv })} />
          <RangeControl label="Plasma density n0" value={config.plasmaDensity1e16M3} min={0.2} max={50} step={0.2} suffix=" e16/m³" editing={editing} onChange={(plasmaDensity1e16M3) => updateConfig({ plasmaDensity1e16M3 })} />
          <RangeControl label="Magnetic field B0" value={config.magneticFieldT} min={0} max={5} step={0.05} suffix=" T" editing={editing} onChange={(magneticFieldT) => updateConfig({ magneticFieldT })} />
          <RangeControl label="Collision damping νc" value={config.collisionDamping} min={0} max={0.5} step={0.01} editing={editing} onChange={(collisionDamping) => updateConfig({ collisionDamping })} />
        </>}
        <RangeControl label="Viscosity scale" value={config.viscosityScale} min={0} max={3} step={0.05} suffix="x" editing={editing} onChange={(viscosityScale) => updateConfig({ viscosityScale })} />
        <RangeControl label="Nonlinearity scale" value={config.nonlinearityScale} min={0.1} max={2.5} step={0.05} suffix="x" editing={editing} onChange={(nonlinearityScale) => updateConfig({ nonlinearityScale })} />
        <RangeControl label="Dispersion scale" value={config.dispersionScale} min={0.1} max={2.5} step={0.05} suffix="x" editing={editing} onChange={(dispersionScale) => updateConfig({ dispersionScale })} />
        {(config.equation === 'vector-coupled' || config.equation === 'oam-vortex') && (
          <RangeControl label="Vector cross-coupling" value={config.vectorCoupling} min={-1} max={2} step={0.05} editing={editing} onChange={(vectorCoupling) => updateConfig({ vectorCoupling })} />
        )}
        {config.equation === 'oam-vortex' && <>
          <RangeControl label="OAM vortex waist w0" value={config.oamWaist} min={0.6} max={5.0} step={0.1} suffix=" u" editing={editing} onChange={(oamWaist) => updateConfig({ oamWaist })} />
          <RangeControl label="OAM helical twist rate" value={config.oamHelicalTwist} min={0.1} max={3.0} step={0.05} suffix="x" editing={editing} onChange={(oamHelicalTwist) => updateConfig({ oamHelicalTwist })} />
          <label className="wave-toggle wave-visualization-toggle">
            <input type="checkbox" checked={config.showOamPhaseOverlay} onChange={(event) => updateConfig({ showOamPhaseOverlay: event.target.checked })} />
            <span>Color field by OAM helical phase</span>
          </label>
        </>}
        {config.equation === 'gardner-mkdv' && (
          <RangeControl label="Cubic nonlinearity" value={config.cubicNonlinearity} min={-2} max={2} step={0.05} editing={editing} onChange={(cubicNonlinearity) => updateConfig({ cubicNonlinearity })} />
        )}
        {config.fluidId === 'water-hdl-ldl' && <>
          <ParamSelect className="wave-select" label="HDL/LDL reaction pathway" value={config.hdlLdlPathway} options={WATER_HDL_LDL_PATHWAY_OPTIONS.map(({ value, label }) => ({ value, label }))} onChange={(hdlLdlPathway) => updateConfig({ hdlLdlPathway })} />
          <RangeControl label="HDL/LDL structural coupling" value={config.hdlLdlCoupling} min={0} max={1.5} step={0.05} editing={editing} onChange={(hdlLdlCoupling) => updateConfig({ hdlLdlCoupling })} />
          <RangeControl label="Supercooled temperature" value={config.hdlLdlTemperatureK} min={175} max={310} step={1} suffix=" K" editing={editing} onChange={(hdlLdlTemperatureK) => updateConfig({ hdlLdlTemperatureK })} />
          <RangeControl label="Hydrostatic pressure" value={config.hdlLdlPressureBar} min={1} max={2500} step={25} suffix=" bar" editing={editing} onChange={(hdlLdlPressureBar) => updateConfig({ hdlLdlPressureBar })} />
          <label className="wave-toggle wave-visualization-toggle">
            <input type="checkbox" checked={config.showHdlLdlOverlay} onChange={(event) => updateConfig({ showHdlLdlOverlay: event.target.checked })} />
            <span>Color field by HDL/LDL fraction</span>
          </label>
          <p className="wave-description">{getWaterHdlLdlPathwayDetails(config.hdlLdlPathway).citation}</p>
        </>}
        <label className="wave-toggle wave-visualization-toggle">
          <input type="checkbox" checked={config.showCfdVelocityOverlay} onChange={(event) => updateConfig({ showCfdVelocityOverlay: event.target.checked })} />
          <span>Show 2D CFD cross-section curtain</span>
        </label>
        {config.solitons.slice(0, config.solitonCount).map((pulse, index) => (
          <details key={index} className="wave-detector-model-params wave-soliton-pulse-editor" open={index === 0}>
            <summary>Soliton {index + 1} ({pulse.polarity > 0 ? 'Compressive / crest' : 'Rarefactive / trough'} · OAM ℓ={(pulse.oamCharge ?? 0) > 0 ? `+${pulse.oamCharge}` : (pulse.oamCharge ?? 0)})</summary>
            <RangeControl label={`Soliton ${index + 1} amplitude`} value={pulse.amplitude} min={0.05} max={1.5} step={0.02} suffix=" u" editing={editing} onChange={(amplitude) => updatePulse(index, { amplitude })} />
            <RangeControl label={`Soliton ${index + 1} width`} value={pulse.width} min={0.45} max={4.5} step={0.05} suffix=" u" editing={editing} onChange={(width) => updatePulse(index, { width })} />
            <RangeControl label={`Soliton ${index + 1} offset`} value={pulse.positionOffset} min={-7.5} max={7.5} step={0.1} suffix=" u" editing={editing} onChange={(positionOffset) => updatePulse(index, { positionOffset })} />
            <RangeControl label={`Soliton ${index + 1} vector angle`} value={pulse.vectorAngleDeg} min={-90} max={90} step={1} suffix=" deg" editing={editing} onChange={(vectorAngleDeg) => updatePulse(index, { vectorAngleDeg })} />
            <RangeControl label={`Soliton ${index + 1} OAM charge (ℓ)`} value={pulse.oamCharge ?? 0} min={OAM_SOLITON_CHARGE_MIN} max={OAM_SOLITON_CHARGE_MAX} step={1} editing={editing} onChange={(oamCharge) => updatePulse(index, { oamCharge })} />
            <ParamSelect className="wave-select" label={`Soliton ${index + 1} polarity`} value={String(pulse.polarity)} options={[{ value: '1', label: 'Compressive / elevation (+1)' }, { value: '-1', label: 'Rarefactive / depression (-1)' }]} onChange={(val) => updatePulse(index, { polarity: Number(val) })} />
          </details>
        ))}
        <div className="wave-soliton-telemetry" role="region" aria-label="Soliton and plasma telemetry">
          <div><span>Medium state</span><strong>{telemetry.stateSummary}</strong></div>
          <div>
            <span>{config.domain === 'plasma-wave' ? 'Ion sound speed cs' : 'Shallow-water speed c0'}</span>
            <strong>{telemetry.characteristicWaveSpeedMS.toFixed(1)} m/s</strong>
          </div>
          <div>
            <span>{config.domain === 'plasma-wave' ? 'Soliton Mach M' : 'Froude number Fr'}</span>
            <strong>{telemetry.machOrFroudeNumber.toFixed(2)}</strong>
          </div>
          <div><span>Peak amplitude</span><strong>{telemetry.peakAmplitude.toFixed(3)} u</strong></div>
          <div><span>Viscous loss</span><strong>{(telemetry.viscousEnergyLossFraction * 100).toFixed(1)}%</strong></div>
          <div><span>Energy retention H/H₀</span><strong>{((telemetry.energyRetention ?? 1) * 100).toFixed(2)}%</strong></div>
          <div><span>Telemetry gate</span><strong data-telemetry-passed={String(telemetryDiag.passed)}>{telemetryDiag.passed ? 'PASS' : 'CHECK'} (peak {telemetryDiag.maxPeak.toFixed(2)}, ΔM {(telemetryDiag.maxRelMassDrift * 100).toFixed(2)}%)</strong></div>
          {signalsEval && (
            <div>
              <span>Signals backend ({signalsEval.backend})</span>
              <strong>
                {signalsEval.metrics.bbmDispersionUpperBound !== undefined && `ω²_max = ${signalsEval.metrics.bbmDispersionUpperBound.toFixed(2)} (Hadamard stable)`}
                {signalsEval.metrics.kp2Residual !== undefined && `KP-II res = ${Number(signalsEval.metrics.kp2Residual).toExponential(2)} · Lax B₂ = ${Number(signalsEval.metrics.laxB2Residual).toExponential(2)}`}
                {signalsEval.metrics.brightNlsResidual !== undefined && `NLS res = ${Number(signalsEval.metrics.brightNlsResidual).toExponential(2)}`}
                {signalsEval.metrics.concurrentLanes !== undefined && `${signalsEval.metrics.concurrentLanes} lanes · gain ${signalsEval.metrics.lhatV4NetGain.toFixed(2)}×`}
                {signalsEval.metrics.tArrPs !== undefined && `T_arr = ${signalsEval.metrics.tArrPs.toFixed(3)} ps · R_Klein = ${signalsEval.metrics.kleinRectification}`}
                {signalsEval.metrics.batemanExactDamping && `Bateman exact damping`}
              </strong>
            </div>
          )}
          {config.domain === 'wave-pool' && <>
            <div><span>Still-water / min reef depth</span><strong>{(telemetry.poolDepthM ?? config.poolDepthM).toFixed(2)} m · {(telemetry.minLocalDepthM ?? config.poolDepthM).toFixed(2)} m</strong></div>
            <div><span>Breaker index γ = H/h · ξ0</span><strong>{(telemetry.breakerIndexGamma ?? 0).toFixed(2)} · ξ0={(telemetry.iribarrenNumber ?? 0).toFixed(2)} ({telemetry.breakerRegime ?? 'Non-breaking solitary'})</strong></div>
          </>}
          {config.domain === 'plasma-wave' && <>
            <div><span>Debye length λDe</span><strong>{(telemetry.debyeLengthM * 1e6).toFixed(1)} μm</strong></div>
            <div><span>Ion plasma freq fpi</span><strong>{(telemetry.ionPlasmaFrequencyHz / 1e6).toFixed(2)} MHz</strong></div>
            <div><span>Alfvén speed vA</span><strong>{telemetry.alfvenSpeedMS.toFixed(0)} m/s</strong></div>
          </>}
          {(config.equation === 'oam-vortex' || config.solitons.slice(0, config.solitonCount).some((pulse) => pulse.enabled && (pulse.oamCharge ?? 0) !== 0)) && <>
            <div>
              <span>OAM topological charge ℓ_net · r_peak</span>
              <strong>ℓ_net = {(telemetry.netOamCharge ?? 0) > 0 ? `+${telemetry.netOamCharge}` : (telemetry.netOamCharge ?? 0)} · r_peak = {(telemetry.oamVortexRadiusU ?? 0).toFixed(2)} u</strong>
            </div>
            <div>
              <span>OAM azimuthal petals |Δℓ| · Lx</span>
              <strong>{telemetry.oamPetalCount ?? 0} petals · Lx = {(telemetry.oamAxialMomentum ?? 0).toFixed(2)}</strong>
            </div>
          </>}
          {config.fluidId === 'water-hdl-ldl' && <>
            <div><span>HDL / LDL fractions</span><strong>HDL {(telemetry.meanHdlFraction * 100).toFixed(1)}% · LDL {(telemetry.meanLdlFraction * 100).toFixed(1)}%</strong></div>
            <div><span>Reaction pathway</span><strong>{telemetry.hdlLdlLoopTopology} ({telemetry.hdlLdlSaddlePoints} {telemetry.hdlLdlSaddlePoints === 1 ? 'saddle point' : 'saddle points'})</strong></div>
          </>}
          {(config.equation === 'cfd-2d' || config.showCfdVelocityOverlay) && (
            <div><span>2D CFD ({telemetry.cfdGridLabel}) max |∇·u|</span><strong>{telemetry.cfdMaxDivergence.toFixed(3)}</strong></div>
          )}
          <div>
            <span>Validation check figures</span>
            <strong>{checkFiguresReport.passedCount} / {checkFiguresReport.totalCount} passed ({checkFiguresReport.allPassed ? 'VALIDATED' : 'CHECK'})</strong>
          </div>
        </div>
        <details className="wave-detector-notes wave-soliton-check-figures" aria-label="Soliton validation check figures">
          <summary>Validation check figures ({checkFiguresReport.passedCount}/{checkFiguresReport.totalCount} passed)</summary>
          <div className="wave-actions">
            <button type="button" onClick={() => setCheckRunCount((count) => count + 1)}>Re-verify check figures</button>
          </div>
          <div className="wave-detector-score-table-wrap">
            <table className="wave-detector-score-table wave-soliton-check-table">
              <caption>Canonical hydrodynamic, plasma, HDL+LDL, and 2D CFD check figures</caption>
              <thead>
                <tr>
                  <th>Benchmark</th>
                  <th>Reference</th>
                  <th>Model</th>
                  <th>|Δ| ≤ Tol</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {checkFiguresReport.results.map((item) => (
                  <tr key={item.id} data-check-figure={item.id} data-check-passed={String(item.passed)}>
                    <th>
                      <div>{item.title}</div>
                      <small>{item.equation}</small>
                    </th>
                    <td>{item.referenceValue.toFixed(4)} {item.unit}</td>
                    <td>{item.modelValue.toFixed(4)} {item.unit}</td>
                    <td>{item.error.toExponential(2)} ≤ {item.tolerance}</td>
                    <td>{item.passed ? 'PASS' : 'FAIL'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {checkFiguresReport.results.map((item) => (
            <p key={item.id} className="wave-description">
              <strong>{item.title}:</strong> {item.description} <em>({item.liveNote})</em> [{item.citation}]
            </p>
          ))}
        </details>
        <p className="wave-description">{telemetry.caveat}</p>
      </>}
    </section>
  );
}

function WaveEditor({ wave, index, onChange, onDuplicate, onRemove, canDuplicate, canRemove, editing = false, isDefault = () => true, onResetPath = () => {}, classicalWavePalette = 'native', waveCount = MAX_WAVES }) {
  const [parameterPlacement, setParameterPlacement] = useState('auto');
  const update = (field, value) => onChange(index, { ...wave, [field]: value });
  const updateVector = (field, axis, value, fallback) => update(field, { ...(wave[field] || fallback), [axis]: value });
  const isHelical = (phaseMode) => phaseMode === 'Helical-Left' || phaseMode === 'Helical-Right';
  const changePhaseMode = (phaseMode) => onChange(index, {
    ...wave,
    phaseMode,
    ...(!isHelical(wave.phaseMode) && isHelical(phaseMode)
      ? { orbitalAngularMomentum: phaseMode === 'Helical-Right' ? -HELICAL_TOPOLOGICAL_CHARGE : HELICAL_TOPOLOGICAL_CHARGE }
      : {})
  });
  return (
    <details className="wave-editor" open={index < 3}>
      <summary><span className="wave-swatch" style={{ backgroundColor: paletteWaveColor(classicalWavePalette, index, waveCount) }} />Wave {index + 1}<strong>{wave.enabled ? 'ON' : 'OFF'} / {wave.phaseMode}{isHelical(wave.phaseMode) ? ` / OAM ℓ=${getOrbitalAngularMomentum(wave)}` : ''}</strong></summary>
      <div className="wave-editor-actions">
        <label className="wave-toggle"><input type="checkbox" checked={wave.enabled} onChange={(event) => update('enabled', event.target.checked)} /><span>{wave.enabled ? 'Enabled' : 'Disabled'}</span></label>
        <div className="wave-editor-buttons"><button type="button" onClick={() => onDuplicate(index)} disabled={!canDuplicate}>Duplicate</button><button type="button" className="wave-remove-button" onClick={() => onRemove(index)} disabled={!canRemove}>Remove</button></div>
      </div>
      <ParamSelect className="wave-select wave-parameter-placement" label="Parameter placement" ariaLabel={`Wave ${index + 1} parameter placement`} value={parameterPlacement} options={PARAMETER_PLACEMENTS.map((placement) => ({ value: placement.id, label: placement.label }))} onChange={setParameterPlacement} />
      <div className={`wave-editor-workbench placement-${parameterPlacement}`}>
        <SourceOrbitControl wave={wave} index={index} onChange={update} editing={editing} />
        <div className="wave-parameter-dock">
          <RangeControl label="Wavelength" value={wave.wavelength} min={0.01} max={12} step={0.1} suffix=" u" editing={editing} isDefault={isDefault(['waves', index, 'wavelength'])} onReset={() => onResetPath(['waves', index, 'wavelength'])} onChange={(value) => update('wavelength', value)} />
          <RangeControl label="Amplitude" value={wave.amplitude} min={0} max={1.5} step={0.01} editing={editing} isDefault={isDefault(['waves', index, 'amplitude'])} onReset={() => onResetPath(['waves', index, 'amplitude'])} onChange={(value) => update('amplitude', value)} />
          <RangeControl label="Decay rate" value={wave.decayRate ?? 0} min={0} max={1} step={0.01} suffix=" /u" editing={editing} isDefault={isDefault(['waves', index, 'decayRate'])} onReset={() => onResetPath(['waves', index, 'decayRate'])} onChange={(value) => update('decayRate', value)} />
          <RangeControl label="Phase offset" value={wave.phaseOffset} min={-Math.PI} max={Math.PI} step={0.01} suffix=" rad" editing={editing} isDefault={isDefault(['waves', index, 'phaseOffset'])} onReset={() => onResetPath(['waves', index, 'phaseOffset'])} onChange={(value) => update('phaseOffset', value)} />
          <RangeControl label="Phase rate" value={wave.phaseRate} min={-3} max={3} step={0.01} suffix=" /s" editing={editing} isDefault={isDefault(['waves', index, 'phaseRate'])} onReset={() => onResetPath(['waves', index, 'phaseRate'])} onChange={(value) => update('phaseRate', value)} />
          <ParamSelect className="wave-select" label="Phase mode" value={wave.phaseMode} options={PHASE_MODES} onChange={changePhaseMode} />
          {isHelical(wave.phaseMode) && <RangeControl label="OAM charge (ℓ)" value={getOrbitalAngularMomentum(wave)} min={OAM_CHARGE_MIN} max={OAM_CHARGE_MAX} step={1} editing={editing} isDefault={isDefault(['waves', index, 'orbitalAngularMomentum'])} onReset={() => onResetPath(['waves', index, 'orbitalAngularMomentum'])} onChange={(value) => update('orbitalAngularMomentum', value)} />}
          <ParamSelect className="wave-select" label="Polarization" value={wave.polarization ?? 'Scalar'} options={POLARIZATION_MODES.map((mode) => (isSignalsEmPolarization(mode) ? { value: mode, label: `${SIGNALS_EM_MODE_METADATA[mode].label} [JS]` } : mode))} onChange={(value) => update('polarization', value)} />
          {isAnyEmPolarization(wave.polarization) && <RangeControl label="Beam waist" value={wave.beamWaist ?? DEFAULT_BEAM_WAIST} min={0.5} max={9} step={0.1} suffix=" u" editing={editing} isDefault={isDefault(['waves', index, 'beamWaist'])} onReset={() => onResetPath(['waves', index, 'beamWaist'])} onChange={(value) => update('beamWaist', value)} />}
          {isSignalsEmPolarization(wave.polarization) && (() => {
            const emMeta = SIGNALS_EM_MODE_METADATA[wave.polarization];
            const emParams = normalizeEmParams(wave.emParams);
            const updateEm = (key, val) => update('emParams', { ...emParams, [key]: val });
            const frameAtOrigin = calculateWaveFrame(wave, wave.origin?.x ?? 0, wave.origin?.y ?? 0, wave.origin?.z ?? 0);
            const probeX = (wave.origin?.x ?? 0) + frameAtOrigin.direction.x * Math.max(0.25, (Number(wave.wavelength) || 1) * 0.25);
            const probeY = (wave.origin?.y ?? 0) + frameAtOrigin.direction.y * Math.max(0.25, (Number(wave.wavelength) || 1) * 0.25);
            const probeZ = (wave.origin?.z ?? 0) + frameAtOrigin.direction.z * Math.max(0.25, (Number(wave.wavelength) || 1) * 0.25);
            const sampleField = calculateElectromagneticField(wave, probeX, probeZ, 0, probeY, true, true);
            const inv = sampleField.invariants;
            const emReset = (key) => () => update('emParams', { ...emParams, [key]: undefined });
            return (
              <div className="wave-signals-em-controls">
                <small className="wave-signals-em-note">
                  <strong>{emMeta.source}</strong>{emMeta.conditional ? ' · Conditional (Signals.Pending)' : ''} — {emMeta.description}
                </small>
                {wave.polarization === 'EM-Riemann-Silberstein-Helical' && (
                  <RangeControl label="Cayley duality θ" value={emParams.dualityAngle} min={-Math.PI} max={Math.PI} step={0.01} suffix=" rad" editing={editing} onReset={emReset('dualityAngle')} onChange={(v) => updateEm('dualityAngle', v)} />
                )}
                {wave.polarization === 'EM-Twistor-Gauss-Ez' && (
                  <RangeControl label="Focusing NA (k⊥/k)" value={emParams.transverseFocusNA} min={0} max={0.99} step={0.01} editing={editing} onReset={emReset('transverseFocusNA')} onChange={(v) => updateEm('transverseFocusNA', v)} />
                )}
                {wave.polarization === 'EM-ENZ-Hyperbolic' && <>
                  <RangeControl label="Frequency ratio ω/ωp" value={emParams.omegaRatio} min={0.1} max={3} step={0.02} editing={editing} onReset={emReset('omegaRatio')} onChange={(v) => updateEm('omegaRatio', v)} />
                  <RangeControl label="Drude loss γ" value={emParams.lossGamma} min={0.01} max={2} step={0.01} editing={editing} onReset={emReset('lossGamma')} onChange={(v) => updateEm('lossGamma', v)} />
                  <RangeControl label="Metal fill fraction f" value={emParams.fillFraction} min={0} max={1} step={0.01} editing={editing} onReset={emReset('fillFraction')} onChange={(v) => updateEm('fillFraction', v)} />
                </>}
                {wave.polarization === 'EM-Proca-Longitudinal' && (
                  <RangeControl label="Proca mass m_eff" value={emParams.procaMass} min={0} max={2} step={0.01} editing={editing} onReset={emReset('procaMass')} onChange={(v) => updateEm('procaMass', v)} />
                )}
                {wave.polarization === 'EM-Stratton-Chu-Bateman' && <>
                  <RangeControl label="Conductivity σ" value={emParams.conductivitySigma} min={0} max={5} step={0.05} editing={editing} onReset={emReset('conductivitySigma')} onChange={(v) => updateEm('conductivitySigma', v)} />
                  <RangeControl label="Permittivity ε" value={emParams.permittivityEps} min={0.1} max={20} step={0.1} editing={editing} onReset={emReset('permittivityEps')} onChange={(v) => updateEm('permittivityEps', v)} />
                </>}
                {wave.polarization === 'EM-Time-Reflection-PTC' && <>
                  <RangeControl label="Initial index n₁" value={emParams.indexN1} min={0.5} max={5} step={0.05} editing={editing} onReset={emReset('indexN1')} onChange={(v) => updateEm('indexN1', v)} />
                  <RangeControl label="Final index n₂" value={emParams.indexN2} min={0.5} max={5} step={0.05} editing={editing} onReset={emReset('indexN2')} onChange={(v) => updateEm('indexN2', v)} />
                  <RangeControl label="Rise time τ" value={emParams.riseTime} min={0.01} max={5} step={0.02} suffix=" s" editing={editing} onReset={emReset('riseTime')} onChange={(v) => updateEm('riseTime', v)} />
                </>}
                {wave.polarization === 'EM-Dual-Schubert-19ab' && <>
                  <RangeControl label="Chiral slip ΔS" value={emParams.chiralSlip} min={-Math.PI} max={Math.PI} step={0.01} suffix=" rad" editing={editing} onReset={emReset('chiralSlip')} onChange={(v) => updateEm('chiralSlip', v)} />
                  <RangeControl label="DDF velocity β" value={emParams.ddfBeta} min={-0.95} max={0.95} step={0.01} editing={editing} onReset={emReset('ddfBeta')} onChange={(v) => updateEm('ddfBeta', v)} />
                </>}
                {inv && (
                  <small className="wave-signals-em-invariants">
                    cE·B={inv.kleinQuadric.toFixed(3)} · I₁={inv.lorentzInv1.toFixed(3)} · |E_z|/|E|={inv.ezRatio.toFixed(3)}
                    {wave.polarization === 'EM-Riemann-Silberstein-Helical' && inv.meta ? ` · |F−|²=${inv.meta.fMinusNormSq.toFixed(3)}` : ''}
                    {wave.polarization === 'EM-Twistor-Gauss-Ez' && inv.meta ? ` · k·E=${inv.meta.gaussResidual.toFixed(3)}` : ''}
                    {wave.polarization === 'EM-ENZ-Hyperbolic' && inv.meta ? ` · ${inv.meta.regime} · ε=${inv.meta.epsRe.toFixed(2)}+${inv.meta.epsIm.toFixed(2)}i · Γ_ENZ=${inv.enzEnhancement.toFixed(2)}` : ''}
                    {wave.polarization === 'EM-Proca-Longitudinal' && inv.meta ? ` · e_L^z=${inv.meta.eLz.toFixed(2)}` : ''}
                    {wave.polarization === 'EM-Stratton-Chu-Bateman' && inv.meta ? ` · damp=${inv.meta.damping.toFixed(3)} · n·J=${inv.meta.normalDotJ.toFixed(3)}` : ''}
                    {wave.polarization === 'EM-Time-Reflection-PTC' && inv.meta ? ` · α=${inv.meta.bogAlpha.toFixed(2)} β=${inv.meta.bogBeta.toFixed(2)} ω₂/ω₁=${inv.meta.frequencyRatio.toFixed(2)}` : ''}
                    {wave.polarization === 'EM-Dual-Schubert-19ab' && inv.meta ? ` · V=${inv.meta.visibility.toFixed(3)} · sin²(ΔS/2)=${inv.meta.slipWeight.toFixed(3)}` : ''}
                  </small>
                )}
              </div>
            );
          })()}
          <VectorControl label="Signal origin" value={wave.origin} min={-9} max={9} step={0.1} editing={editing} isDefault={(axis) => isDefault(['waves', index, 'origin', axis])} onReset={(axis) => onResetPath(['waves', index, 'origin', axis])} onChange={(axis, value) => updateVector('origin', axis, value, DEFAULT_SIGNAL_ORIGIN)} />
          <VectorControl label="Signal direction" value={wave.direction} min={-1} max={1} step={0.05} editing={editing} isDefault={(axis) => isDefault(['waves', index, 'direction', axis])} onReset={(axis) => onResetPath(['waves', index, 'direction', axis])} onChange={(axis, value) => updateVector('direction', axis, value, DEFAULT_SIGNAL_DIRECTION)} />
          <VectorControl label="Signal rotation (XYZ)" value={wave.rotation} min={-3.15} max={3.15} step={0.05} editing={editing} isDefault={(axis) => isDefault(['waves', index, 'rotation', axis])} onReset={(axis) => onResetPath(['waves', index, 'rotation', axis])} onChange={(axis, value) => updateVector('rotation', axis, value, DEFAULT_SIGNAL_ROTATION)} />
        </div>
      </div>
    </details>
  );
}

function WavePanel({ waves, waveCount, interferenceModes, running, particleCount, doubleSided, particleSize, particleOpacity, particleShape, particleDerivativeOrder, orbitControlsVisible, sourceVectorsVisible, sourcePreset, occlusionPreset, stateOptions, selectedState, stateDescription, stateName, stateMessage, paramsVisible, experimentMode, detectionTime, glowTime, apertureSettings, detectorVisible, detectorBrightness, detectorPalette, detectorMaskEnabled, detectorPixelDensity, detectorImplementation, onExperimentModeChange, onDetectionTime, onGlowTime, onApertureSettingsChange, onDetectorVisible, onDetectorBrightness, onDetectorPalette, onDetectorMaskEnabled, onDetectorPixelDensity, onDetectorImplementation, onSourcePreset, onOcclusionPreset, onStateChange, onStateName, onSaveState, onChange, onWaveCountChange, onInterferenceChange, onRunning, onReset, onDuplicate, onRemove, onDoubleSided, onParticleCount, onParticleSize, onParticleOpacity, onParticleShape, onParticleDerivativeOrder, onOrbitControls, onSourceVectors, showWaveRepresentation = true, showTensorGaussianSplatters = true, classicalWavePalette = 'native', superpositionPalette = 'native', oamSplatterPalette = 'native', onVisualizationChange = () => {}, editing = false, onEditing = () => {}, canUndo = false, canRedo = false, onUndo = () => {}, onRedo = () => {}, isDefault = () => true, onResetPath = () => {}, simulatorPresets = {}, currentSimulatorPreset = 'Default', simulatorPresetName = '', onSimulatorPresetName = () => {}, onApplySimulatorPreset = () => {}, onSaveSimulatorPreset = () => {}, currentValue = {}, jsonText = '', onJsonText = () => {}, onLoadJson = () => {}, onExport = () => {}, onDeleteSimulatorPresets = () => {}, showEditLog = false, onShowEditLog = () => {}, editLogYaml = '[]\n', onReplayLog = () => {}, replayMessage = '', replaying = false, journal = [], recording = false, onRecording = () => {}, playing = false, onTogglePlayback = () => {}, onStop = () => {}, playbackTime = 0, onPlaybackTime = () => {}, playbackSpeed = 1, onPlaybackSpeed = () => {} }) {
  const detectorClear = useContext(DetectorClearContext);
  const solitonContext = useContext(SolitonSimulatorContext);
  const detectorModelComparison = useContext(DetectorModelComparisonContext);
  const signalsCtx = useSignalsSimulator();
  const { scores: detectorComparisonScores } = useContext(DetectorComparisonScoreContext);
  const enabledCount = waves.slice(0, waveCount).filter((wave) => wave.enabled).length;
  const activeModeLabels = Object.entries(INTERFERENCE_MODES).filter(([mode]) => interferenceModes[mode]).map(([, details]) => details.label);
  const defaultSlitCount = experimentMode === 'single-slit' ? 1 : experimentMode === 'grating' ? GRATING_SLIT_CENTERS.length : DOUBLE_SLIT_CENTERS.length;
  const defaultSlitSpacing = experimentMode === 'grating' ? GRATING_SLIT_SPACING : Math.abs(DOUBLE_SLIT_CENTERS[1] - DOUBLE_SLIT_CENTERS[0]);
  const updateModelComparison = (patch) => onVisualizationChange('detectorModelComparison', { ...detectorModelComparison, ...patch });
  const updateModelSettings = (model, patch) => updateModelComparison({ [model]: { ...detectorModelComparison[model], ...patch } });
  const updateSlitScreenPosition = (axis, value) => {
    const field = `slitScreenPosition${axis.toUpperCase()}`;
    const position = {
      x: axis === 'x' ? value : apertureSettings.slitScreenPositionX,
      y: axis === 'y' ? value : apertureSettings.slitScreenPositionY,
      z: axis === 'z' ? value : apertureSettings.slitScreenPositionZ
    };
    onApertureSettingsChange({ ...apertureSettings, [field]: value, detectorDistance: detectorDistanceForSlitScreenPosition(position) });
  };
  const updateDetectorDistance = (distance) => {
    const position = { x: apertureSettings.slitScreenPositionX, y: apertureSettings.slitScreenPositionY, z: apertureSettings.slitScreenPositionZ };
    const offset = { x: position.x - DOUBLE_SLIT_DETECTOR_X, y: position.y, z: position.z };
    const currentDistance = Math.hypot(offset.x, offset.y, offset.z);
    const direction = currentDistance > 1e-8
      ? { x: offset.x / currentDistance, y: offset.y / currentDistance, z: offset.z / currentDistance }
      : { x: -1, y: 0, z: 0 };
    const nextPosition = {
      x: clamp(DOUBLE_SLIT_DETECTOR_X + direction.x * distance, -9, 9),
      y: clamp(direction.y * distance, -9, 9),
      z: clamp(direction.z * distance, -9, 9)
    };
    onApertureSettingsChange({
      ...apertureSettings,
      slitScreenPositionX: nextPosition.x,
      slitScreenPositionY: nextPosition.y,
      slitScreenPositionZ: nextPosition.z,
      detectorDistance: detectorDistanceForSlitScreenPosition(nextPosition)
    });
  };
  return (
    <aside className={`wave-panel ${paramsVisible ? '' : 'is-hidden'}`} aria-hidden={!paramsVisible} onPointerDown={(event) => event.stopPropagation()}>
      <div className="wave-panel-topline"><span className="wave-panel-kicker"><i /> WAVE FIELD / PHASE 01</span></div>
      <h2>Wave interference</h2>
      <p className="wave-intro">Compose one or more travelling, circular, and helical waves across a live field.</p>
      <div className="wave-status"><span><i /> {enabledCount} enabled / {waveCount} {waveCount === 1 ? 'wave slot' : 'wave slots'}</span><strong>{running ? 'RUNNING' : 'PAUSED'}</strong></div><div className="wave-editor-toolbar"><ParamEditingToggle checked={editing} onChange={onEditing} /><HistoryControls canUndo={canUndo} canRedo={canRedo} onUndo={onUndo} onRedo={onRedo} /></div>
      <OrbitalTrackingParameters configuration={currentValue} className="wave-control-section wave-state-section" />
      <section className="wave-control-section wave-state-section">
        <span className="wave-section-label">FIELD REPRESENTATION</span>
        <label className="wave-toggle wave-visualization-toggle"><input type="checkbox" checked={showWaveRepresentation} onChange={(event) => onVisualizationChange('showWaveRepresentation', event.target.checked)} /><span>Show wave representation</span></label>
        <label className="wave-toggle wave-visualization-toggle"><input type="checkbox" checked={(currentValue.wignerMechanics ?? DEFAULT_WIGNER_MECHANICS).showOnWaveField} onChange={(event) => onVisualizationChange('wignerMechanics', { ...(currentValue.wignerMechanics ?? DEFAULT_WIGNER_MECHANICS), showOnWaveField: event.target.checked })} /><span>Show Wigner mechanics on wave field</span></label>
        <label className="wave-toggle wave-visualization-toggle"><input type="checkbox" checked={showTensorGaussianSplatters} onChange={(event) => onVisualizationChange('showTensorGaussianSplatters', event.target.checked)} /><span>Show EM tensor-Gaussian splatters</span></label>
        <PaletteParamControl label="Classical wave colors" value={classicalWavePalette} onChange={(value) => onVisualizationChange('classicalWavePalette', value)} />
        <PaletteParamControl label="Superposition particle colors" value={superpositionPalette} onChange={(value) => onVisualizationChange('superpositionPalette', value)} />
        <PaletteParamControl label="OAM splatter colors" value={oamSplatterPalette} onChange={(value) => onVisualizationChange('oamSplatterPalette', value)} />
      </section>
      <ParticleAppearanceSettings configuration={currentValue} className="wave-control-section wave-state-section" capabilities={{ shape: true, derivativeOrder: true, colorMode: true, color: true }} fields={[
        { key: 'sizeScale', path: 'particleSize', type: 'range', label: 'Particle size', min: 0.02, max: 0.4, step: 0.005, suffix: ' u' },
        { key: 'shape', path: 'particleShape', type: 'select', label: 'Particle shape', options: PARTICLE_SHAPES },
        { key: 'derivativeOrder', path: 'particleDerivativeOrder', type: 'range', label: 'Vector derivative order', min: 0, max: 4, step: 1 },
        { key: 'colorMode', path: 'particleAppearance.colorMode', type: 'select', label: 'Particle color mode', options: [{ value: 'native', label: 'Native / encoded' }, { value: 'custom', label: 'Custom tint' }] },
        { key: 'color', path: 'particleAppearance.color', type: 'color', label: 'Particle tint', disabled: currentValue.particleAppearance?.colorMode !== 'custom' },
        { key: 'opacity', path: 'particleOpacity', type: 'range', label: 'Particle opacity', min: 0.05, max: 1, step: 0.01 }
      ]} />
      <SimulatorPresetControls className="wave-control-section wave-state-section" selectClassName="wave-select wave-state-select" name={simulatorPresetName} onNameChange={onSimulatorPresetName} presets={simulatorPresets} currentPreset={currentSimulatorPreset} onApply={onApplySimulatorPreset} onSave={onSaveSimulatorPreset} />
      <section className="wave-control-section wave-state-section">
        <span className="wave-section-label">WAVE STATES</span>
        <ParamSelect className="wave-select wave-state-select" label="Named state" value={selectedState} options={[...(selectedState === '' ? [{ value: '', label: 'Current field / unsaved' }] : []), ...stateOptions.map((state) => ({ value: state.name, label: state.name }))]} onChange={onStateChange} />
        {stateDescription && <p className="wave-description wave-state-description">{stateDescription}</p>}
        <div className="wave-state-save"><input value={stateName} onChange={(event) => onStateName(event.target.value)} placeholder="Name this wave state" aria-label="Name this wave state" /><button type="button" onClick={onSaveState} disabled={!stateName.trim()}>Save state</button></div>
        {stateMessage && <p className="wave-state-message" role="status">{stateMessage}</p>}
      </section>
      <section className="wave-control-section wave-state-section">
        <span className="wave-section-label">SIGNAL SOURCE PRESETS</span>
        <ParamSelect className="wave-select wave-state-select" label="Source preset" value={sourcePreset} options={[{ value: '', label: 'Current field' }, ...SIGNAL_SOURCE_PRESETS.map((preset) => ({ value: preset.id, label: preset.name }))]} onChange={onSourcePreset} />
        {sourcePreset && <p className="wave-description wave-state-description">{SIGNAL_SOURCE_PRESETS.find((preset) => preset.id === sourcePreset)?.description}</p>}
      </section>
      <section className="wave-control-section wave-state-section">
        <span className="wave-section-label">EXPERIMENT MODE</span>
        <ParamSelect className="wave-select wave-state-select" label="Experiment mode" value={experimentMode} options={[{ value: 'field', label: 'Wave field' }, { value: 'soliton-pool', label: 'Pneumatic wave pool solitons' }, { value: 'plasma-soliton', label: 'Plasma wave solitons' }, { value: 'single-slit', label: 'Single-slit diffraction' }, { value: 'double-slit', label: 'Double-slit experiment' }, { value: 'pinhole', label: 'Pinhole diffraction' }, { value: 'grating', label: 'Diffraction grating' }, { value: 'two-source', label: 'Two coherent sources' }]} onChange={onExperimentModeChange} />
        {APERTURE_EXPERIMENT_MODES.includes(experimentMode) && <>
          <p className="wave-description">{experimentMode === 'single-slit'
            ? 'A finite slit illuminates the full two-dimensional detector.'
            : experimentMode === 'double-slit'
              ? 'Coherent fields pass through two finite slits before the detector averages intensity.'
              : experimentMode === 'pinhole'
                ? 'A circular aperture is sampled across both transverse axes; the detector records its radial pattern.'
                : experimentMode === 'grating'
                  ? 'Five coherent slits produce narrow principal maxima on the detector.'
                  : 'Two in-phase sources interfere across the detector without a barrier.'}</p>
          {['single-slit', 'double-slit', 'grating'].includes(experimentMode) && <>
            <RangeControl label="Number of slits" value={apertureSettings.slitCount ?? defaultSlitCount} min={1} max={12} step={1} suffix=" slits" editing={editing} isDefault={isDefault(['apertureSettings', 'slitCount'])} onReset={() => onResetPath(['apertureSettings', 'slitCount'])} onChange={(slitCount) => onApertureSettingsChange({ ...apertureSettings, slitCount })} />
            <RangeControl label="Slit center spacing" value={apertureSettings.slitSpacing ?? defaultSlitSpacing} min={0.5} max={8} step={0.1} suffix=" u" editing={editing} isDefault={isDefault(['apertureSettings', 'slitSpacing'])} onReset={() => onResetPath(['apertureSettings', 'slitSpacing'])} onChange={(slitSpacing) => onApertureSettingsChange({ ...apertureSettings, slitSpacing })} />
            <RangeControl label="Top/bottom wall margin" value={apertureSettings.slitWallMargin} min={0} max={APERTURE_SCREEN_HEIGHT / 2 - 0.05} step={0.05} suffix=" u" editing={editing} isDefault={isDefault(['apertureSettings', 'slitWallMargin'])} onReset={() => onResetPath(['apertureSettings', 'slitWallMargin'])} onChange={(slitWallMargin) => onApertureSettingsChange({ ...apertureSettings, slitWallMargin })} />
            <RangeControl label="Slit screen opacity" value={apertureSettings.slitOpacity} min={0} max={1} step={0.01} editing={editing} isDefault={isDefault(['apertureSettings', 'slitOpacity'])} onReset={() => onResetPath(['apertureSettings', 'slitOpacity'])} onChange={(slitOpacity) => onApertureSettingsChange({ ...apertureSettings, slitOpacity })} />
            <span className="wave-section-label">SLIT SCREEN POSITION</span>
            {['x', 'y', 'z'].map((axis) => {
              const field = `slitScreenPosition${axis.toUpperCase()}`;
              return <RangeControl key={field} label={`Screen ${axis.toUpperCase()} position`} value={apertureSettings[field]} min={-9} max={9} step={0.1} suffix=" u" editing={editing} isDefault={isDefault(['apertureSettings', field])} onReset={() => onResetPath(['apertureSettings', field])} onChange={(value) => updateSlitScreenPosition(axis, value)} />;
            })}
            <RangeControl label="Slit-to-detector distance" value={apertureSettings.detectorDistance} min={0} max={21} step={0.1} suffix=" u" editing={editing} isDefault={isDefault(['apertureSettings', 'detectorDistance'])} onReset={() => onResetPath(['apertureSettings', 'detectorDistance'])} onChange={updateDetectorDistance} />
            <span className="wave-section-label">SLIT SCREEN ROTATION</span>
            {['x', 'y', 'z'].map((axis) => {
              const field = `slitScreenRotation${axis.toUpperCase()}`;
              return <RangeControl key={field} label={`Screen rotation ${axis.toUpperCase()}`} value={apertureSettings[field]} min={-3.15} max={3.15} step={0.05} suffix=" rad" editing={editing} isDefault={isDefault(['apertureSettings', field])} onReset={() => onResetPath(['apertureSettings', field])} onChange={(value) => onApertureSettingsChange({ ...apertureSettings, [field]: value })} />;
            })}
          </>}
          {['single-slit', 'double-slit', 'grating'].includes(experimentMode) && <>
            <RangeControl label="Slit position" value={apertureSettings.slitPosition} min={-3} max={3} step={0.05} suffix=" z u" editing={editing} isDefault={isDefault(['apertureSettings', 'slitPosition'])} onReset={() => onResetPath(['apertureSettings', 'slitPosition'])} onChange={(slitPosition) => onApertureSettingsChange({ ...apertureSettings, slitPosition })} />
            {experimentMode === 'double-slit' && <label className="wave-toggle wave-visualization-toggle"><input type="checkbox" checked={apertureSettings.slitWidthsLinked} onChange={(event) => onApertureSettingsChange({ ...apertureSettings, slitWidthsLinked: event.target.checked, ...(event.target.checked ? { slitWidthB: apertureSettings.slitWidthA } : {}) })} /><span>Link slit widths</span></label>}
            {experimentMode === 'double-slit' && !apertureSettings.slitWidthsLinked ? <>
              <RangeControl label="Left slit width" value={apertureSettings.slitWidthA} min={0} max={5} step={0.05} suffix=" u" editing={editing} isDefault={isDefault(['apertureSettings', 'slitWidthA'])} onReset={() => onResetPath(['apertureSettings', 'slitWidthA'])} onChange={(slitWidthA) => onApertureSettingsChange({ ...apertureSettings, slitWidthA })} />
              <RangeControl label="Right slit width" value={apertureSettings.slitWidthB} min={0} max={5} step={0.05} suffix=" u" editing={editing} isDefault={isDefault(['apertureSettings', 'slitWidthB'])} onReset={() => onResetPath(['apertureSettings', 'slitWidthB'])} onChange={(slitWidthB) => onApertureSettingsChange({ ...apertureSettings, slitWidthB })} />
            </> : <RangeControl label={experimentMode === 'grating' ? 'Grating slit width' : 'Slit width'} value={apertureSettings.slitWidthA} min={0.2} max={experimentMode === 'grating' ? 1.4 : experimentMode === 'double-slit' ? 2.4 : 3.6} step={0.05} suffix=" u" editing={editing} isDefault={isDefault(['apertureSettings', 'slitWidthA'])} onReset={() => onResetPath(['apertureSettings', 'slitWidthA'])} onChange={(slitWidthA) => onApertureSettingsChange({ ...apertureSettings, slitWidthA, ...(experimentMode === 'double-slit' ? { slitWidthB: slitWidthA } : {}) })} />}
          </>}
        </>}
        <span className="wave-section-label">DETECTOR SCREEN</span>
        <label className="wave-toggle wave-visualization-toggle"><input type="checkbox" checked={detectorVisible} onChange={(event) => onDetectorVisible(event.target.checked)} /><span>Show detection screen</span></label>
        <label className="wave-toggle wave-visualization-toggle"><input type="checkbox" checked={(currentValue.wignerMechanics ?? DEFAULT_WIGNER_MECHANICS).showOnDetector} onChange={(event) => onVisualizationChange('wignerMechanics', { ...(currentValue.wignerMechanics ?? DEFAULT_WIGNER_MECHANICS), showOnDetector: event.target.checked })} /><span>Show Wigner mechanics on detector</span></label>
        {((currentValue.wignerMechanics ?? DEFAULT_WIGNER_MECHANICS).showOnDetector || (currentValue.wignerMechanics ?? DEFAULT_WIGNER_MECHANICS).showOnWaveField) && <div className="wave-wigner-quantity-settings">
          <span className="wave-palette-label">Wigner quantities</span>
          <label className="wave-toggle wave-visualization-toggle"><input type="checkbox" checked={(currentValue.wignerMechanics ?? DEFAULT_WIGNER_MECHANICS).quantities.length === WIGNER_MECHANICS_QUANTITIES.length} onChange={(event) => onVisualizationChange('wignerMechanics', { ...(currentValue.wignerMechanics ?? DEFAULT_WIGNER_MECHANICS), quantities: event.target.checked ? [...WIGNER_MECHANICS_QUANTITIES] : [] })} /><span>All quantities</span></label>
          {WIGNER_MECHANICS_QUANTITIES.map((quantity) => <label className="wave-toggle wave-visualization-toggle" key={quantity}><input type="checkbox" checked={(currentValue.wignerMechanics ?? DEFAULT_WIGNER_MECHANICS).quantities.includes(quantity)} onChange={(event) => {
            const settings = currentValue.wignerMechanics ?? DEFAULT_WIGNER_MECHANICS;
            const quantities = event.target.checked
              ? [...new Set([...settings.quantities, quantity])]
              : settings.quantities.filter((selected) => selected !== quantity);
            onVisualizationChange('wignerMechanics', { ...settings, quantities });
          }} /><span>{WIGNER_MECHANICS_LABELS[quantity]}</span></label>)}
        </div>}
        <label className="wave-toggle wave-visualization-toggle"><input type="checkbox" checked={currentValue.showOamStatesOnDetector ?? false} onChange={(event) => onVisualizationChange('showOamStatesOnDetector', event.target.checked)} /><span>Show OAM states on detector</span></label>
        <div data-detector-mechanics={currentValue.detectorMechanicsMode ?? 'classical'}><ParamSelect className="wave-select" label="Detector mechanics" value={currentValue.detectorMechanicsMode ?? 'classical'} options={signalsCtx ? DETECTOR_MECHANICS_OPTIONS.map((o) => ({ ...o, label: signalsCtx.formatModelLabel(o) })) : DETECTOR_MECHANICS_OPTIONS} onChange={(detectorMechanicsMode) => {
          onVisualizationChange('detectorMechanicsMode', detectorMechanicsMode);
          if (detectorMechanicsMode === 'wigner-function' && detectorModelComparison.showDifference) updateModelComparison({ showDifference: false });
        }} /></div>
        {['wigner-function', 'wigner-gpu'].includes(currentValue.detectorMechanicsMode) && <label className="wave-toggle wave-visualization-toggle"><input type="checkbox" checked={(currentValue.wignerMechanics ?? DEFAULT_WIGNER_MECHANICS).showNegativeValues} onChange={(event) => onVisualizationChange('wignerMechanics', { ...(currentValue.wignerMechanics ?? DEFAULT_WIGNER_MECHANICS), showNegativeValues: event.target.checked })} /><span>Show negative Wigner values</span></label>}
        <label className="wave-toggle wave-visualization-toggle"><input type="checkbox" checked={detectorModelComparison.enabled} onChange={(event) => updateModelComparison({ enabled: event.target.checked })} /><span>Compare detector models</span></label>
        {detectorModelComparison.enabled && <>
          <ParamSelect className="wave-select" label="Comparison reference model" value={detectorModelComparison.referenceModel} options={signalsCtx ? DETECTOR_COMPARISON_MODEL_OPTIONS.map((o) => ({ ...o, label: signalsCtx.formatModelLabel(o) })) : DETECTOR_COMPARISON_MODEL_OPTIONS} onChange={(referenceModel) => updateModelComparison({ referenceModel, ...(referenceModel === detectorModelComparison.candidateModel ? { candidateModel: DETECTOR_COMPARISON_MODELS.find((model) => model !== referenceModel) } : {}) })} />
          <ParamSelect className="wave-select" label="Comparison candidate model" value={detectorModelComparison.candidateModel} options={signalsCtx ? DETECTOR_COMPARISON_MODEL_OPTIONS.map((o) => ({ ...o, label: signalsCtx.formatModelLabel(o) })) : DETECTOR_COMPARISON_MODEL_OPTIONS} onChange={(candidateModel) => updateModelComparison({ candidateModel, ...(candidateModel === detectorModelComparison.referenceModel ? { referenceModel: DETECTOR_COMPARISON_MODELS.find((model) => model !== candidateModel) } : {}) })} />
          <label className="wave-toggle wave-visualization-toggle"><input type="checkbox" checked={detectorModelComparison.showDifference} disabled={currentValue.detectorMechanicsMode === 'wigner-function'} onChange={(event) => updateModelComparison({ showDifference: event.target.checked })} /><span>Show model difference on detector</span></label>
          <details className="wave-detector-model-params" open>
            <summary>Classical intensity parameters</summary>
            <RangeControl label="Classical detection time" value={detectorModelComparison.classical.detectionTime} min={0.1} max={100} step={0.1} suffix=" s" editing={editing} onChange={(detectionTime) => updateModelSettings('classical', { detectionTime })} />
            <RangeControl label="Classical glow time" value={detectorModelComparison.classical.glowTime} min={0.1} max={100} step={0.1} suffix=" s" editing={editing} onChange={(glowTime) => updateModelSettings('classical', { glowTime })} />
            <RangeControl label="Classical brightness" value={detectorModelComparison.classical.brightness} min={0.25} max={2.5} step={0.05} editing={editing} onChange={(brightness) => updateModelSettings('classical', { brightness })} />
          </details>
          <details className="wave-detector-model-params">
            <summary>Pilot-wave probability current parameters</summary>
            <RangeControl label="Pilot-wave detection time" value={detectorModelComparison.pilotWave.detectionTime} min={0.1} max={100} step={0.1} suffix=" s" editing={editing} onChange={(detectionTime) => updateModelSettings('pilotWave', { detectionTime })} />
            <RangeControl label="Pilot-wave glow time" value={detectorModelComparison.pilotWave.glowTime} min={0.1} max={100} step={0.1} suffix=" s" editing={editing} onChange={(glowTime) => updateModelSettings('pilotWave', { glowTime })} />
            <RangeControl label="Pilot-wave brightness" value={detectorModelComparison.pilotWave.brightness} min={0.25} max={2.5} step={0.05} editing={editing} onChange={(brightness) => updateModelSettings('pilotWave', { brightness })} />
          </details>
          <details className="wave-detector-model-params">
            <summary>Wigner (GPU) parameters</summary>
            <RangeControl label="Wigner (GPU) detection time" value={detectorModelComparison.wignerGpu.detectionTime} min={0.1} max={100} step={0.1} suffix=" s" editing={editing} onChange={(detectionTime) => updateModelSettings('wignerGpu', { detectionTime })} />
            <RangeControl label="Wigner (GPU) glow time" value={detectorModelComparison.wignerGpu.glowTime} min={0.1} max={100} step={0.1} suffix=" s" editing={editing} onChange={(glowTime) => updateModelSettings('wignerGpu', { glowTime })} />
            <RangeControl label="Wigner (GPU) brightness" value={detectorModelComparison.wignerGpu.brightness} min={0.25} max={2.5} step={0.05} editing={editing} onChange={(brightness) => updateModelSettings('wignerGpu', { brightness })} />
          </details>
          {detectorComparisonScores && <div className="wave-detector-score-table-wrap">
            <table className="wave-detector-ranking-table">
              <caption>Detector models ranked against {DETECTOR_MODEL_LABELS[detectorComparisonScores.referenceModel]} · lower is closer</caption>
              <thead><tr><th>Rank</th><th>Model</th><th>Backend</th><th>Relative difference</th><th>RMS difference</th><th>Visibility V</th><th>Mean Δ%</th><th>Env Δ%</th><th>Win Δ%</th></tr></thead>
              <tbody>{detectorComparisonScores.rankings.map(({ rank, model, scorePoints, rmsDifference, visibility, meanDeltaPct, envDeltaPct, windowAliasPct }) => <tr key={model}>
                <th>{rank}</th><td>{DETECTOR_MODEL_LABELS[model]}</td><td><code>{model.startsWith('signals-') || model.startsWith('turner-') ? '[JS]' : '[Legacy JS]'}</code></td><td>{scorePoints.toFixed(1)}%</td><td>{rmsDifference.toFixed(4)}</td><td>{Number.isFinite(visibility) ? visibility.toFixed(3) : 'N/A'}</td><td>{Number.isFinite(meanDeltaPct) ? `${meanDeltaPct >= 0 ? '+' : ''}${meanDeltaPct.toFixed(1)}%` : 'N/A'}</td><td>{Number.isFinite(envDeltaPct) ? `${envDeltaPct >= 0 ? '+' : ''}${envDeltaPct.toFixed(1)}%` : 'N/A'}</td><td>{Number.isFinite(windowAliasPct) ? `${windowAliasPct >= 0 ? '+' : ''}${windowAliasPct.toFixed(1)}%` : 'N/A'}</td>
              </tr>)}</tbody>
            </table>
            <table className="wave-detector-score-table">
              <caption>Reference: {DETECTOR_MODEL_LABELS[detectorComparisonScores.referenceModel]} · Compare: {DETECTOR_MODEL_LABELS[detectorComparisonScores.candidateModel]}</caption>
              <thead><tr><th>Difference score</th><th>Value</th></tr></thead>
              <tbody>
                <tr><th>RMS difference</th><td>{detectorComparisonScores.rmsDifference.toFixed(4)}</td></tr>
                <tr><th>Mean absolute difference</th><td>{detectorComparisonScores.meanAbsoluteDifference.toFixed(4)}</td></tr>
                <tr><th>Maximum absolute difference</th><td>{detectorComparisonScores.maximumAbsoluteDifference.toFixed(4)}</td></tr>
                <tr><th>Relative difference score</th><td>{detectorComparisonScores.scorePoints.toFixed(1)}%</td></tr>
                <tr><th>Detector samples</th><td>{detectorComparisonScores.sampleCount}</td></tr>
              </tbody>
            </table>
          </div>}
        </>}
        <ParamSelect className="wave-select" label="Detector phase mode" value={currentValue.detectorPhaseMode ?? 'all'} options={[{ value: 'all', label: 'All phase modes' }, ...PHASE_MODES]} onChange={(detectorPhaseMode) => onVisualizationChange('detectorPhaseMode', detectorPhaseMode)} />
        <RangeControl label="Detector phase value (offset)" value={currentValue.detectorPhaseValue ?? 0} min={-3.14} max={3.14} step={0.01} suffix=" rad" editing={editing} isDefault={isDefault('detectorPhaseValue')} onReset={() => onResetPath('detectorPhaseValue')} onChange={(detectorPhaseValue) => onVisualizationChange('detectorPhaseValue', detectorPhaseValue)} />
        <div className="wave-actions"><button type="button" onClick={detectorClear.clear}>Clear detector</button></div>
        {!detectorModelComparison.enabled && <>
          <RangeControl label="Detection time" value={detectionTime} min={0.1} max={100} step={0.1} suffix=" s" editing={editing} isDefault={isDefault('detectionTime')} onReset={() => onResetPath('detectionTime')} onChange={onDetectionTime} />
          <RangeControl label="Glow time" value={glowTime} min={0.1} max={100} step={0.1} suffix=" s" editing={editing} isDefault={isDefault('glowTime')} onReset={() => onResetPath('glowTime')} onChange={onGlowTime} />
        </>}
        <ParamSelect className="wave-select" label="Detector implementation" value={detectorImplementation} options={DETECTOR_IMPLEMENTATION_OPTIONS} onChange={onDetectorImplementation} />
        {!detectorModelComparison.enabled && <RangeControl label="Detector brightness" value={detectorBrightness} min={0.25} max={2.5} step={0.05} editing={editing} isDefault={isDefault('detectorBrightness')} onReset={() => onResetPath('detectorBrightness')} onChange={onDetectorBrightness} />}
        <label className="wave-toggle wave-visualization-toggle"><input type="checkbox" checked={detectorMaskEnabled} onChange={(event) => onDetectorMaskEnabled(event.target.checked)} /><span>Mask outside wall-height band</span></label>
        <RangeControl label="Detector pixel density" value={detectorPixelDensity} min={0.5} max={4} step={0.25} suffix="x" editing={editing} isDefault={isDefault('detectorPixelDensity')} onReset={() => onResetPath('detectorPixelDensity')} onChange={onDetectorPixelDensity} />
        <div className="wave-palette-control">
          <span className="wave-palette-label">Detector palette</span>
          <div className="wave-palette-options" role="group" aria-label="Detector palette">
            {DETECTOR_PALETTES.map((palette) => <button key={palette.value} type="button" aria-label={palette.label} aria-pressed={detectorPalette === palette.value} className={detectorPalette === palette.value ? 'active' : ''} onClick={() => onDetectorPalette(palette.value)}>
              <span aria-hidden="true" className="wave-palette-swatch" style={{ background: `linear-gradient(90deg, ${palette.stops.join(', ')})` }} />
              <span>{palette.label}</span>
            </button>)}
          </div>
        </div>
      </section>
      <details className="wave-detector-notes">
        <summary>Detector model notes</summary>
        <h3>Mechanics</h3>
        <p>Aperture experiments sample finite opening points and add their propagated, polarization-projected electric fields coherently at each detector pixel. Wave field mode instead evaluates the configured wave field directly at the detector plane. In both paths, the displayed signal is squared field magnitude with exponential exposure averaging and a separate glow-persistence response.</p>
        <p>Pilot-wave probability-current mode colors the detector by positive forward flow, Im(ψ* ∂xψ), normalized by the amplitude-weighted reference wave number. It is a scalar guidance-current visualization, not calibrated particle-count data.</p>
        <p>Wigner mechanics reports local phase-space moments in ħ=1 units: position, phase-gradient momentum, orbital rotation r×p, and symmetric momentum shear. It is a local moment readout, not a reconstruction of the full signed Wigner quasidistribution. Detector OAM receipt lists enabled helical waves after the detector phase filter.</p>
        <p>Classic pixels evaluates a 48x48 base grid on the CPU. Native resolution (GPU) evaluates one texel per canvas drawing-buffer pixel and is available for Wave field and all aperture experiments. Pixel density scales both axes, so 2x density uses 4x as many pixels. The visibility toggle only hides the display; it does not disable wave propagation. The optional detector mask darkens pixels outside the 3.2-unit wall-height band.</p>
        <p>Slit screens support 1 to 12 centered openings. Their automatic layouts are one slit, two slits 4.2 units apart, or five grating slits 1.6 units apart; count and center spacing can override those layouts. Width is constrained to fit between neighboring slits. The top/bottom wall-margin control shortens every opening equally and adds matching occluding bars; slit position shifts the full array. Side walls, margin bars, and opening geometry share one visual opacity, default 0.2. Opacity changes appearance only; the propagation mask remains fully blocking outside the clear apertures.</p>
        <p>Screen translation (X/Y/Z) and rotation (X/Y/Z, radians) affect the visible wall, aperture-source locations, and propagation mask using the same ZYX Euler transform. The detector center remains fixed at (7.2, 0, 0). Its distance control moves the screen along its current direction from the detector; editing any screen position coordinate recalculates the center-to-center distance.</p>
        <p>Slit-screen XYZ position and Euler rotation are shared by the visible mask, world-space aperture sources, and propagation occlusion. The detector stays anchored at (7.2, 0, 0); its distance is the center-to-center distance. Moving the screen updates that distance, while editing distance moves the screen along its current radial direction.</p>
        <h3>Limitations</h3>
        <p>This is a Huygens-style point-source approximation, not a full Maxwell boundary-value solver. Wave field mode squares its configured displacement vector as a visualization signal; it is not a calibrated detector energy-flux measurement. The finite aperture grid, idealized screen, normalized display intensity, and nonphysical glow do not model calibrated power, a material sensor, photon shot noise, or dark counts.</p>
        <h3>Opportunities</h3>
        <p>Increase and converge aperture sampling; compare against analytic Fresnel/Fraunhofer solutions; validate against a vector electromagnetic solver; and add a selectable sensor response with calibrated units and optional photon-count statistics.</p>
        <h3>Tensor-Gaussian splatters</h3>
        <p>For a unit propagation direction n and B = n x E in the model's c=1 units, the spatial plane-wave stress tensor reduces to T = -|E|^2 n n^T. Its lab-frame Frobenius norm is |E|^2, so the splatter weight is clamp(|E|^2, 0, 1) times the beam Gaussian. This is not a Lorentz-invariant amplitude measure. The plane wave's Lorentz invariants E dot B and B^2 - E^2 vanish; unit tests check those null-field identities offline, not per particle during rendering.</p>
        <p>The particle hot path avoids constructing and normalizing all nine tensor components, shares one electromagnetic field evaluation between displacement and splatter strength, and skips splatter accumulation for non-tensor waves. A local 16,384-particle microbenchmark measured about 3x speedup versus separate field evaluations; results depend on hardware and wave mix. A future GPU particle pass could move per-particle phase, frame, beam, and splatter evaluation off the CPU.</p>
      </details>
      <section className="wave-control-section">
        <span className="wave-section-label">WAVE INTERFERENCE MODE</span>
        <p className="wave-description">{APERTURE_EXPERIMENT_MODES.includes(experimentMode) ? 'Field layers affect the particle display; the detector always measures coherent intensity.' : activeModeLabels.length > 0 ? activeModeLabels.join(' + ') : 'No interference layers are active; the field is flat.'}</p>
        <div className="wave-interference-modes">{Object.entries(INTERFERENCE_MODES).map(([mode, details]) => <label className="wave-toggle wave-interference-mode" key={mode}><input type="checkbox" checked={interferenceModes[mode]} onChange={(event) => onInterferenceChange(mode, event.target.checked)} /><span>{details.label}</span></label>)}</div>
      </section>
      <section className="wave-control-section" data-simulation-speed={currentValue.simulationSpeed ?? 1}>
        <span className="wave-section-label">FIELD RESPONSE</span>
        <div className="wave-frequency-controls">
          <RangeControl label="Simulation speed" value={currentValue.simulationSpeed ?? 1} min={0.1} max={4} step={0.1} suffix="x" editing={editing} isDefault={isDefault('simulationSpeed')} onReset={() => onResetPath('simulationSpeed')} onChange={(value) => onVisualizationChange('simulationSpeed', value)} />
          <label className="wave-toggle wave-current-hertz-toggle"><input type="checkbox" checked={currentValue.showCurrentHertz ?? false} onChange={(event) => onVisualizationChange('showCurrentHertz', event.target.checked)} /><span>Show current hertz</span></label>
        </div>
        {currentValue.showCurrentHertz && <div className="wave-current-hertz-readout" role="status" aria-label="Current wave frequencies">
          {waves.slice(0, waveCount).map((wave, index) => ({ wave, index })).filter(({ wave }) => wave.enabled !== false).map(({ wave, index }) => {
            const phaseRate = Number(wave.phaseRate) || 0;
            const frequencyHz = Math.abs(phaseRate * (currentValue.simulationSpeed ?? 1)) / (2 * Math.PI);
            return <div key={index}><span>Wave {index + 1}</span><strong>{frequencyHz.toFixed(3)} Hz{phaseRate < 0 ? ' · reverse phase' : ''}</strong></div>;
          })}
        </div>}
        <div className="wave-actions"><button type="button" onClick={onRunning}>{running ? 'Pause field' : 'Run field'}</button><button type="button" onClick={onReset}>Reset waves</button></div>
        <RangeControl label="Wave slots" value={waveCount} min={1} max={MAX_WAVES} step={1} editing={editing} isDefault={isDefault('waveCount')} onReset={() => onResetPath('waveCount')} onChange={onWaveCountChange} />
      </section>
      <section className="wave-control-section">
        <span className="wave-section-label">WAVE PARAMETERS</span>
        {waves.slice(0, waveCount).map((wave, index) => <WaveEditor key={index} wave={wave} index={index} onChange={onChange} onDuplicate={onDuplicate} onRemove={onRemove} canDuplicate={waveCount < MAX_WAVES} canRemove={waveCount > 1} editing={editing} isDefault={isDefault} onResetPath={onResetPath} classicalWavePalette={classicalWavePalette} waveCount={waveCount} />)}
      </section>
      <section className="wave-control-section">
        <span className="wave-section-label">VISUALIZATION</span>
        <RangeControl label="Particle count" value={particleCount} min={MIN_PARTICLE_COUNT} max={MAX_PARTICLE_COUNT} step={512} editing={editing} isDefault={isDefault('particleCount')} onReset={() => onResetPath('particleCount')} onChange={onParticleCount} />
        <RangeControl label="Particle size" value={particleSize} min={0.02} max={0.4} step={0.005} suffix=" u" editing={editing} isDefault={isDefault('particleSize')} onReset={() => onResetPath('particleSize')} onChange={onParticleSize} />
        <RangeControl label="Particle opacity" value={particleOpacity} min={0.05} max={1} step={0.01} editing={editing} isDefault={isDefault('particleOpacity')} onReset={() => onResetPath('particleOpacity')} onChange={onParticleOpacity} />
        <ParamSelect className="wave-select" label="Particle shape" value={particleShape} options={PARTICLE_SHAPES} onChange={onParticleShape} />
        {particleShape === 'vector' && <><RangeControl label="Vector derivative n" value={particleDerivativeOrder} min={0} max={4} step={1} editing={editing} isDefault={isDefault('particleDerivativeOrder')} onReset={() => onResetPath('particleDerivativeOrder')} onChange={onParticleDerivativeOrder} /><p className="wave-description">Vector direction follows the n-th spatial derivative of particle motion.</p></>}
        <label className="wave-toggle wave-visualization-toggle"><input type="checkbox" checked={doubleSided} onChange={(event) => onDoubleSided(event.target.checked)} /><span>Double-sided field</span></label>
        <label className="wave-toggle wave-visualization-toggle"><input type="checkbox" checked={orbitControlsVisible} onChange={(event) => onOrbitControls(event.target.checked)} /><span>Allow moving camera</span></label>
        <label className="wave-toggle wave-visualization-toggle"><input type="checkbox" checked={sourceVectorsVisible} onChange={(event) => onSourceVectors(event.target.checked)} /><span>Source vectors visible</span></label>
      </section>
      <section className="wave-control-section wave-state-section">
        <span className="wave-section-label">OCCLUSION MAP PRESETS</span>
        <ParamSelect className="wave-select wave-state-select" label="Occlusion map" value={occlusionPreset} options={OCCLUSION_PRESETS.map((preset) => ({ value: preset.id, label: preset.name }))} onChange={onOcclusionPreset} />
        <p className="wave-description wave-state-description">{OCCLUSION_PRESETS.find((preset) => preset.id === occlusionPreset)?.description}</p>
        <label className="wave-toggle wave-visualization-toggle"><input type="checkbox" checked={currentValue.showOcclusionShadow ?? true} onChange={(event) => onVisualizationChange('showOcclusionShadow', event.target.checked)} /><span>Show occlusion shadow as a transparent mesh</span></label>
        <ParamSelect className="wave-select wave-state-select" label="Edge diffraction mode" value={currentValue.edgeDiffractionMode ?? (currentValue.occlusionEdgeDiffraction ? 'huygens' : 'none')} options={EDGE_DIFFRACTION_MODES.map((mode) => ({ value: mode.id, label: mode.name }))} onChange={(mode) => onVisualizationChange('edgeDiffractionMode', mode)} />
        <ParamSelect className="wave-select wave-state-select" label="Edge combination mode" value={currentValue.edgeCombinationMode ?? 'normalized-coherent'} options={EDGE_COMBINATION_MODES.map((mode) => ({ value: mode.id, label: mode.name }))} onChange={(mode) => onVisualizationChange('edgeCombinationMode', mode)} />
      </section>
      <SolitonWaveControlsSection
        solitonConfig={currentValue.solitonConfig ?? solitonContext.config}
        solitonTelemetry={solitonContext.telemetry}
        onSolitonConfigChange={solitonContext.updateConfig}
        onEmitPulse={solitonContext.emitPulse}
        onResetSoliton={solitonContext.resetSolver}
        editing={editing}
      />
      <SimulatorIOJournal className="wave-io-journal" currentValue={currentValue} presets={simulatorPresets} jsonText={jsonText} onJsonText={onJsonText} onLoad={onLoadJson} onExport={onExport} onDeletePresets={onDeleteSimulatorPresets} showEditLog={showEditLog} onShowEditLog={onShowEditLog} editLogYaml={editLogYaml} onReplayLog={onReplayLog} replayMessage={replayMessage} replaying={replaying} journal={journal} recording={recording} onRecording={onRecording} playing={playing} onTogglePlayback={onTogglePlayback} onStop={onStop} playbackTime={playbackTime} onPlaybackTime={onPlaybackTime} playbackSpeed={playbackSpeed} onPlaybackSpeed={onPlaybackSpeed} />
    </aside>
  );
}

export default function WaveInterferenceSim({ onBack }) {
  const initialState = DEFAULT_WAVE_STATES.at(-1);
  const initialWaveState = cloneWaveState(initialState);
  const initialSnapshot = {
    waves: initialWaveState.waves,
    waveCount: initialWaveState.waveCount,
    interferenceModes: initialWaveState.interferenceModes,
    particleCount: E2E_PARTICLE_COUNT ?? DEFAULT_PARTICLE_COUNT,
    doubleSided: true,
    particleSize: 0.075,
    particleOpacity: 0.9,
    particleShape: 'circle',
    particleDerivativeOrder: 1,
    showWaveRepresentation: true,
    showTensorGaussianSplatters: true,
    classicalWavePalette: 'native',
    superpositionPalette: 'native',
    oamSplatterPalette: 'native',
    orbitControlsVisible: true,
    sourceVectorsVisible: true,
    occlusionPreset: 'none',
    showOcclusionShadow: true,
    edgeDiffractionMode: 'none',
    edgeCombinationMode: 'normalized-coherent',
    experimentMode: 'field',
    detectionTime: 1,
    glowTime: 3,
    apertureSettings: { ...DEFAULT_APERTURE_SETTINGS },
    detectorVisible: true,
    showOamStatesOnDetector: false,
    detectorMechanicsMode: 'classical',
    detectorModelComparison: {
      ...DEFAULT_DETECTOR_MODEL_COMPARISON,
      classical: { ...DEFAULT_DETECTOR_MODEL_COMPARISON.classical },
      pilotWave: { ...DEFAULT_DETECTOR_MODEL_COMPARISON.pilotWave },
      wignerGpu: { ...DEFAULT_DETECTOR_MODEL_COMPARISON.wignerGpu }
    },
    wignerMechanics: { ...DEFAULT_WIGNER_MECHANICS, quantities: [...DEFAULT_WIGNER_MECHANICS.quantities] },
    detectorPhaseMode: 'all',
    detectorPhaseValue: 0,
    detectorBrightness: 1,
    detectorPalette: 'thermal',
    detectorMaskEnabled: false,
    detectorPixelDensity: 1,
    detectorImplementation: 'classic',
    simulationSpeed: 1,
    showCurrentHertz: false,
    running: true,
    waveMechanics: { ...DEFAULT_WAVE_MECHANICS },
    solitonConfig: normalizeSolitonConfig(DEFAULT_SOLITON_CONFIG),
    ...DEFAULT_SIMULATOR_3D_PARAMETERS
  };
  const [simulatorPresets, setSimulatorPresets] = useState(() => readPresetLibrary(localStorage, WAVE_PRESET_STORAGE_KEY, { Default: initialSnapshot }));
  const [currentSimulatorPreset, setCurrentSimulatorPreset] = useState('Default');
  const [simulatorPresetName, setSimulatorPresetName] = useState('');
  const [jsonText, setJsonText] = useState(() => JSON.stringify(initialSnapshot, null, 2));
  const [showEditLog, setShowEditLog] = useState(false);
  const [replayMessage, setReplayMessage] = useState('');
  const [exportModal, setExportModal] = useState(null);
  const [playbackSpeed, setPlaybackSpeed] = useState(1);
  const [waves, setWaves] = useState(() => initialWaveState.waves);
  const [waveCount, setWaveCount] = useState(initialWaveState.waveCount);
  const [interferenceModes, setInterferenceModes] = useState(initialWaveState.interferenceModes);
  const [sourcePreset, setSourcePreset] = useState('');
  const [occlusionPreset, setOcclusionPresetState] = useState('none');
  const [experimentMode, setExperimentModeState] = useState('field');
  const [detectionTime, setDetectionTime] = useState(1);
  const [glowTime, setGlowTime] = useState(3);
  const [apertureSettings, setApertureSettings] = useState(() => ({ ...DEFAULT_APERTURE_SETTINGS }));
  const [detectorVisible, setDetectorVisible] = useState(initialSnapshot.detectorVisible);
  const [detectorClearToken, setDetectorClearToken] = useState(0);
  const [detectorComparisonScores, setDetectorComparisonScores] = useState(null);
  const [detectorBrightness, setDetectorBrightness] = useState(1);
  const [detectorPalette, setDetectorPalette] = useState(initialSnapshot.detectorPalette);
  const [detectorMaskEnabled, setDetectorMaskEnabled] = useState(initialSnapshot.detectorMaskEnabled);
  const [detectorPixelDensity, setDetectorPixelDensity] = useState(initialSnapshot.detectorPixelDensity);
  const [detectorImplementation, setDetectorImplementation] = useState(initialSnapshot.detectorImplementation);
  const [detectorResolution, setDetectorResolution] = useState('');
  const [particleCount, setParticleCount] = useState(E2E_PARTICLE_COUNT ?? DEFAULT_PARTICLE_COUNT);
  const [savedStates, setSavedStates] = useState(() => readSavedWaveStates());
  const [selectedState, setSelectedState] = useState(initialState.name);
  const [stateModified, setStateModified] = useState(false);
  const [stateName, setStateName] = useState('');
  const [stateMessage, setStateMessage] = useState('');
  const [running, setRunningState] = useState(initialSnapshot.running);
  const [doubleSided, setDoubleSided] = useState(true);
  const [particleSize, setParticleSize] = useState(0.075);
  const [particleOpacity, setParticleOpacity] = useState(0.9);
  const [particleShape, setParticleShape] = useState('circle');
  const [particleDerivativeOrder, setParticleDerivativeOrder] = useState(1);
  const [orbitControlsVisible, setOrbitControlsVisible] = useState(true);
  const [sourceVectorsVisible, setSourceVectorsVisible] = useState(true);
  const [waveMechanics, setWaveMechanicsState] = useState(() => ({ ...initialSnapshot.waveMechanics }));
  const [solitonConfig, setSolitonConfigState] = useState(() => normalizeSolitonConfig(initialSnapshot.solitonConfig));
  const solitonSolverRef = useRef(null);
  if (!solitonSolverRef.current) {
    solitonSolverRef.current = createSolitonSolverState(initialSnapshot.solitonConfig);
  }
  const [solitonTelemetry, setSolitonTelemetry] = useState(() => solitonSolverRef.current.telemetry);
  const [paramsVisible, setParamsVisible] = useState(true);
  const [viewMode, setViewMode] = useState('ortho1');
  const [orbitPlaying, setOrbitPlaying] = useState(true);
  const [editing, setEditing] = useState(false);
  const waveEditor = useSimulationEditor({ ...initialSnapshot, waves, waveCount, interferenceModes, particleCount, doubleSided, particleSize, particleOpacity, particleShape, particleDerivativeOrder, orbitControlsVisible, sourceVectorsVisible, occlusionPreset, experimentMode, detectionTime, glowTime, apertureSettings, detectorVisible, detectorBrightness, detectorPalette, detectorMaskEnabled, detectorPixelDensity, detectorImplementation, running, waveMechanics, solitonConfig }, { recordParameterEdits: true });
  const setRunning = (nextValue) => {
    const next = typeof nextValue === 'function' ? nextValue(running) : nextValue;
    setRunningState(next);
    waveEditor.commit((current) => ({ ...current, running: next }));
  };
  const setWaveMechanics = (next) => {
    setWaveMechanicsState(next);
    waveEditor.commit((current) => ({ ...current, waveMechanics: next }));
  };
  const updateSolitonConfig = (nextRaw) => {
    const next = normalizeSolitonConfig(nextRaw);
    setSolitonConfigState(next);
    solitonSolverRef.current = createSolitonSolverState(next);
    setSolitonTelemetry(solitonSolverRef.current.telemetry);
    waveEditor.commit((current) => ({
      ...current,
      solitonConfig: next,
      experimentMode: next.enabled
        ? (next.domain === 'plasma-wave' ? 'plasma-soliton' : 'soliton-pool')
        : (['soliton-pool', 'plasma-soliton'].includes(current.experimentMode) ? 'field' : current.experimentMode)
    }));
  };
  const emitSolitonPulse = (side, overrideConfig = null) => {
    const activeConfig = normalizeSolitonConfig(overrideConfig ?? solitonConfig);
    if (!solitonSolverRef.current) {
      solitonSolverRef.current = createSolitonSolverState(activeConfig);
    }
    triggerSolitonLauncherImpulse(solitonSolverRef.current, activeConfig, side ?? activeConfig.emissionSide);
    setSolitonTelemetry({ ...solitonSolverRef.current.telemetry });
  };
  const resetSolitonSolver = () => {
    solitonSolverRef.current = createSolitonSolverState(solitonConfig);
    setSolitonTelemetry({ ...solitonSolverRef.current.telemetry });
  };
  const { canUndo, canRedo, undo, redo, log } = waveEditor;
  const journal = useSimulatorJournal({ initialSnapshot, playbackSpeed, onApplySnapshot: (snapshot) => waveEditor.replace(normalizeWaveSnapshot(snapshot, initialSnapshot)) });
  const previousSnapshotRef = useRef(waveEditor.value);
  const previousLogSequenceRef = useRef(log.at(-1)?.sequence ?? 0);
  useUndoRedoShortcuts({ undo, redo, canUndo, canRedo, isTextEditing: (target) => ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) });
  useEffect(() => {
    const next = waveEditor.value;
    setJsonText(JSON.stringify(next, null, 2));
    if (previousSnapshotRef.current !== next) {
      previousSnapshotRef.current = next;
      const latestEvent = log.at(-1);
      const replayResult = journal.record(next, latestEvent?.path || latestEvent?.type || 'configuration', latestEvent?.value);
      if (replayResult !== 'replay') {
        const sequence = latestEvent?.sequence ?? 0;
        if (sequence <= previousLogSequenceRef.current) waveEditor.record({ type: 'parameter-edit', path: 'configuration' });
        else previousLogSequenceRef.current = sequence;
      }
    }
    setWaves(next.waves);
    setWaveCount(next.waveCount);
    setInterferenceModes(next.interferenceModes);
    setParticleCount(next.particleCount);
    setDoubleSided(next.doubleSided);
    setParticleSize(next.particleSize);
    setParticleOpacity(next.particleOpacity);
    setParticleShape(next.particleShape);
    setParticleDerivativeOrder(next.particleDerivativeOrder);
    setOrbitControlsVisible(next.orbitControlsVisible);
    setSourceVectorsVisible(next.sourceVectorsVisible);
    setOcclusionPresetState(next.occlusionPreset);
    setExperimentModeState(next.experimentMode);
    setDetectionTime(next.detectionTime);
    setGlowTime(next.glowTime);
    setApertureSettings(next.apertureSettings);
    setDetectorVisible(next.detectorVisible ?? true);
    setDetectorBrightness(next.detectorBrightness);
    setDetectorPalette(next.detectorPalette ?? 'thermal');
    setDetectorMaskEnabled(next.detectorMaskEnabled ?? false);
    setDetectorPixelDensity(next.detectorPixelDensity ?? 1);
    setDetectorImplementation(next.detectorImplementation ?? 'classic');
    setRunningState(next.running ?? true);
    setWaveMechanicsState({ ...DEFAULT_WAVE_MECHANICS, ...next.waveMechanics });
    const nextSoliton = normalizeSolitonConfig(next.solitonConfig ?? DEFAULT_SOLITON_CONFIG);
    setSolitonConfigState((prev) => {
      if (JSON.stringify(prev) !== JSON.stringify(nextSoliton)) {
        solitonSolverRef.current = createSolitonSolverState(nextSoliton);
        setSolitonTelemetry(solitonSolverRef.current.telemetry);
      }
      return nextSoliton;
    });
  }, [waveEditor.value]);
  const setOcclusionPreset = (value) => {
    const experimentMode = EXPERIMENT_MODE_BY_PRESET[value];
    if (experimentMode) {
      waveEditor.commit((current) => ({ ...current, occlusionPreset: value, experimentMode, solitonConfig: { ...normalizeSolitonConfig(current.solitonConfig), enabled: false } }));
      markStateModified();
      return;
    }
    waveEditor.commit((current) => {
      const keepSoliton = current.experimentMode === 'soliton-pool' || current.experimentMode === 'plasma-soliton';
      return {
        ...current,
        occlusionPreset: value,
        experimentMode: keepSoliton ? current.experimentMode : 'field',
        solitonConfig: keepSoliton
          ? normalizeSolitonConfig(current.solitonConfig)
          : { ...normalizeSolitonConfig(current.solitonConfig), enabled: false }
      };
    });
    markStateModified();
  };
  const sourceFrame = calculateWaveFrame(waves.slice(0, waveCount).find((wave) => wave.enabled !== false) || waves[0]);

  const markStateModified = () => {
    setSourcePreset('');
    setStateModified(true);
    setStateMessage('Current field has unsaved changes.');
  };
  const setExperimentMode = (mode) => {
    if (mode === 'soliton-pool' || mode === 'plasma-soliton') {
      const nextSoliton = normalizeSolitonConfig({
        ...solitonConfig,
        enabled: true,
        domain: mode === 'plasma-soliton' ? 'plasma-wave' : 'wave-pool'
      });
      solitonSolverRef.current = createSolitonSolverState(nextSoliton);
      setSolitonTelemetry(solitonSolverRef.current.telemetry);
      waveEditor.commit((current) => ({
        ...current,
        experimentMode: mode,
        occlusionPreset: 'none',
        solitonConfig: nextSoliton
      }));
      setSourcePreset('');
      setSelectedState('');
      setStateModified(false);
      setStateMessage(mode === 'plasma-soliton' ? 'Loaded Plasma wave solitons.' : 'Loaded Pneumatic wave pool solitons.');
      return;
    }
    const experimentStateName = EXPERIMENT_STATE_NAMES[mode];
    if (experimentStateName) {
      const state = DEFAULT_WAVE_STATES.find((item) => item.name === experimentStateName);
      if (!state) return;
      const next = cloneWaveState(state);
      waveEditor.load((current) => ({ ...current, waves: next.waves, waveCount: next.waveCount, interferenceModes: next.interferenceModes, occlusionPreset: EXPERIMENT_PRESET_IDS[mode] ?? 'none', experimentMode: mode, solitonConfig: { ...normalizeSolitonConfig(current.solitonConfig), enabled: false } }));
      setSourcePreset('');
      setSelectedState(state.name);
      setStateModified(false);
      setStateMessage(`Loaded ${state.name}.`);
      return;
    }
    waveEditor.commit((current) => ({ ...current, occlusionPreset: 'none', experimentMode: 'field', solitonConfig: { ...normalizeSolitonConfig(current.solitonConfig), enabled: false } }));
    setSourcePreset('');
    setSelectedState('');
    setStateModified(true);
    setStateMessage('Current field has unsaved changes.');
  };
  const updateWave = (index, wave) => {
    waveEditor.commit((current) => ({ ...current, waves: current.waves.map((item, itemIndex) => itemIndex === index ? wave : item) }));
    markStateModified();
  };
  const updateWaveCount = (nextCount) => {
    waveEditor.commit((current) => ({ ...current, waveCount: nextCount }));
    markStateModified();
  };
  const updateSetting = (key, value) => {
    waveEditor.commit((current) => ({ ...current, [key]: value }));
    markStateModified();
  };
  const updateApertureSettings = (value) => {
    waveEditor.commit((current) => ({ ...current, apertureSettings: normalizeApertureSettings(value) }));
    markStateModified();
  };
  const updateInterference = (mode, value) => {
    waveEditor.commit((current) => ({ ...current, interferenceModes: { ...current.interferenceModes, [mode]: value } }));
    markStateModified();
  };
  const duplicateWave = (index) => {
    if (waveCount >= MAX_WAVES) return;
    waveEditor.commit((current) => ({
      ...current,
      waves: [...current.waves.slice(0, index + 1), { ...current.waves[index] }, ...current.waves.slice(index + 1, MAX_WAVES - 1)],
      waveCount: current.waveCount + 1
    }));
    markStateModified();
  };
  const removeWave = (index) => {
    if (waveCount <= 1) return;
    if (!window.confirm(`Remove Wave ${index + 1}? This cannot be undone.`)) return;
    waveEditor.commit((current) => ({
      ...current,
      waves: [...current.waves.slice(0, index), ...current.waves.slice(index + 1, current.waveCount), { ...current.waves[index], enabled: false }, ...current.waves.slice(current.waveCount, MAX_WAVES)],
      waveCount: current.waveCount - 1
    }));
    markStateModified();
  };
  const applyState = (state) => {
    const next = cloneWaveState(state);
    const experimentMode = EXPERIMENT_MODE_BY_STATE[state.name];
    waveEditor.load((current) => ({
      ...current,
      waves: next.waves,
      waveCount: next.waveCount,
      interferenceModes: next.interferenceModes,
      solitonConfig: { ...normalizeSolitonConfig(current.solitonConfig), enabled: false },
      ...(experimentMode ? { occlusionPreset: EXPERIMENT_PRESET_IDS[experimentMode] ?? 'none', experimentMode } : { experimentMode: 'field' })
    }));
  };
  const onSourcePreset = (id) => {
    if (!id) {
      setSourcePreset('');
      return;
    }
    const next = SIGNAL_SOURCE_PRESETS.find((preset) => preset.id === id);
    if (!next) return;
    applyState(next);
    setSourcePreset(id);
    setSelectedState('');
    setStateModified(false);
    setStateMessage(`Loaded ${next.name}.`);
  };
  const stateOptions = [...DEFAULT_WAVE_STATES, ...Object.values(savedStates)];
  const selectedStateValue = stateModified ? '' : selectedState;
  const selectedStateDetails = stateOptions.find((state) => state.name === selectedState);
  const paramEditLogYaml = useMemo(() => serializeParameterEditLog(log), [log]);
  const onStateChange = (name) => {
    const next = stateOptions.find((state) => state.name === name);
    if (!next) return;
    applyState(next);
    setSourcePreset('');
    setSelectedState(name);
    setStateModified(false);
    setStateMessage(`Loaded ${name}.`);
  };
  const onSaveState = () => {
    const name = stateName.trim();
    if (!name) return;
    if (DEFAULT_WAVE_STATES.some((state) => state.name === name)) {
      setStateMessage('Choose a name that is not a built-in state.');
      return;
    }
    const current = waveEditor.value;
    const nextState = cloneWaveState({ name, description: '', waves: current.waves, waveCount: current.waveCount, interferenceModes: current.interferenceModes });
    const nextSavedStates = { ...savedStates, [name]: nextState };
    setSavedStates(nextSavedStates);
    setSelectedState(name);
    setStateModified(false);
    setStateName('');
    setStateMessage(`Saved ${name}.`);
    try {
      writeSavedWaveStates(nextSavedStates);
    } catch {
      setStateMessage('State is available for this session but could not be saved locally.');
    }
  };
  const reset = () => {
    waveEditor.load(initialSnapshot);
    journal.reset(initialSnapshot);
    setSourcePreset('');
    setSelectedState(initialState.name);
    setStateModified(false);
    setStateMessage(`Loaded ${initialState.name}.`);
    setParamsVisible(true);
  };
  const applySimulatorPreset = (name) => {
    try {
      const next = normalizeWaveSnapshot(simulatorPresets[name], initialSnapshot);
      waveEditor.load(next, next, { type: 'preset-load', name });
      setCurrentSimulatorPreset(name);
      setSourcePreset('');
      setSelectedState('');
      setStateModified(true);
      setStateMessage(`Loaded ${name}.`);
    } catch (error) {
      setStateMessage(`Could not load snapshot: ${error.message}`);
    }
  };
  const saveSimulatorPreset = () => {
    const name = simulatorPresetName.trim();
    if (!name) return;
    const nextPresets = { ...simulatorPresets, [name]: waveEditor.value };
    setSimulatorPresets(nextPresets);
    setCurrentSimulatorPreset(name);
    setSimulatorPresetName('');
    waveEditor.record({ type: 'preset-save', name });
    setStateMessage(writePresetLibrary(localStorage, WAVE_PRESET_STORAGE_KEY, nextPresets) ? `Saved ${name}.` : 'Snapshot could not be saved locally.');
  };
  const loadSimulatorJson = () => {
    try {
      const next = normalizeWaveSnapshot(parseSimulatorJson(jsonText), initialSnapshot);
      waveEditor.load(next, next, { type: 'preset-load', name: 'JSON import' });
      setCurrentSimulatorPreset('JSON draft');
      setSourcePreset('');
      setSelectedState('');
      setStateModified(true);
      setStateMessage('Loaded JSON snapshot.');
    } catch (error) {
      setStateMessage(`Could not load JSON snapshot: ${error.message}`);
    }
  };
  const deleteSimulatorPresets = () => {
    deletePresetLibrary(localStorage, WAVE_PRESET_STORAGE_KEY);
    setSimulatorPresets({ Default: initialSnapshot });
    setCurrentSimulatorPreset('Default');
    setStateMessage('Local snapshots deleted.');
  };
  const replayParameterLog = (text, options) => {
    try {
      const entries = buildParameterReplayJournal(initialSnapshot, parseParameterEditLogYaml(text), options);
      if (!journal.replayJournal(entries)) throw new Error('No replayable parameter edits were found.');
      setReplayMessage(`Replaying ${entries.length - 1} parameter edits.`);
    } catch (error) {
      setReplayMessage(`Could not replay parameter log: ${error.message}`);
    }
  };
  const exportSimulatorData = (type, value) => {
    setExportModal({
      title: type === 'all' ? 'All snapshots' : type === 'saved' ? 'Saved snapshots' : 'Current parameters',
      value: type === 'current' ? waveEditor.value : value
    });
  };
  const orbitalStates = solitonConfig?.enabled && solitonConfig.equation === 'oam-vortex'
    ? solitonConfig.solitons
      .slice(0, solitonConfig.solitonCount)
      .map((pulse, index) => ({ wave: pulse, index, charge: pulse.oamCharge ?? 0, prefix: 'S' }))
      .filter(({ wave, charge }) => wave.enabled !== false && charge !== 0)
    : waves.slice(0, waveCount)
      .map((wave, index) => ({ wave, index, charge: getOrbitalAngularMomentum(wave), prefix: 'W' }))
      .filter(({ wave }) => wave.enabled !== false && (wave.phaseMode === 'Helical-Left' || wave.phaseMode === 'Helical-Right'));

  return (
    <SolitonSimulatorContext.Provider value={{
      config: solitonConfig,
      solverRef: solitonSolverRef,
      telemetry: solitonTelemetry,
      setTelemetry: setSolitonTelemetry,
      updateConfig: updateSolitonConfig,
      emitPulse: emitSolitonPulse,
      resetSolver: resetSolitonSolver
    }}>
    <DetectorClearContext.Provider value={{ token: detectorClearToken, clear: () => setDetectorClearToken((token) => token + 1) }}>
    <WignerMechanicsContext.Provider value={waveEditor.value.wignerMechanics ?? DEFAULT_WIGNER_MECHANICS}>
    <DetectorModelComparisonContext.Provider value={waveEditor.value.detectorModelComparison ?? DEFAULT_DETECTOR_MODEL_COMPARISON}>
    <DetectorComparisonScoreContext.Provider value={{ scores: detectorComparisonScores, setScores: setDetectorComparisonScores }}>
    <DetectorMechanicsContext.Provider value={waveEditor.value.detectorMechanicsMode ?? 'classical'}>
    <DetectorPhaseFilterContext.Provider value={{ mode: waveEditor.value.detectorPhaseMode ?? 'all', value: waveEditor.value.detectorPhaseValue ?? 0 }}>
    <SimulationSpeedContext.Provider value={waveEditor.value.simulationSpeed ?? 1}>
    <DetectorVisibilityContext.Provider value={detectorVisible}>
    <PerspectiveCameraContext.Provider value={{ viewMode, orbitPlaying, orbitControlsVisible, orbitSettings: waveEditor.value, particleAppearance: waveEditor.value.particleAppearance, onManualInteraction: () => setViewMode(null) }}>
    <DetectorOamReadoutContext.Provider value={{ enabled: waveEditor.value.showOamStatesOnDetector, states: orbitalStates }}>
    <SimulatorBase className="wave-app" headerClassName="wave-topbar" brandClassName="wave-brand" markClassName="wave-mark" mark="WAV" title="WAVE FIELD LAB" subtitle="Phase geometry / interference study" meta="WEBGL / FIELD SYNTHESIS" metaClassName="wave-top-meta" homeUrl="/" onHome={onBack} homeClassName="wave-hide-button" parameterValue={waveEditor.value} presetValue={waveEditor.baseline} onParameterChange={(next) => waveEditor.commit(next)} actions={<><button type="button" className="wave-params-toggle" aria-pressed={paramsVisible} onClick={() => setParamsVisible((value) => !value)}>{paramsVisible ? 'Hide params' : 'Show params'}</button><button type="button" className="wave-run-toggle" onClick={() => setRunning((value) => !value)}>{running ? 'Pause' : 'Run'}</button></>}>
      <div className="wave-scene" data-particle-count={particleCount} data-occlusion-preset={occlusionPreset} data-experiment-mode={experimentMode} data-detection-time={detectionTime} data-glow-time={glowTime} data-slit-position={apertureSettings.slitPosition} data-slit-width-a={apertureSettings.slitWidthA} data-slit-width-b={apertureSettings.slitWidthB} data-slit-widths-linked={apertureSettings.slitWidthsLinked} data-detector-brightness={detectorBrightness} data-detector-palette={detectorPalette} data-detector-mask={detectorMaskEnabled} data-detector-pixel-density={detectorPixelDensity} data-detector-implementation={detectorImplementation} data-detector-resolution={detectorResolution} data-orbit-controls={orbitControlsVisible} data-source-vectors={sourceVectorsVisible} data-source-frame={JSON.stringify({ origin: sourceFrame.origin, direction: sourceFrame.direction })}><Canvas camera={{ position: WAVE_INITIAL_CAMERA_POSITION, fov: 42, near: 0.1, far: 100 }} dpr={[1, 2]} gl={{ antialias: true, powerPreference: 'high-performance' }}><WaveScene waves={waves} waveCount={waveCount} interferenceModes={interferenceModes} running={running} particleCount={particleCount} doubleSided={doubleSided} particleSize={particleSize} particleOpacity={particleOpacity} particleShape={particleShape} particleDerivativeOrder={particleDerivativeOrder} occlusionPreset={occlusionPreset} showOcclusionShadow={waveEditor.value.showOcclusionShadow ?? true} edgeDiffractionMode={waveEditor.value.edgeDiffractionMode ?? (waveEditor.value.occlusionEdgeDiffraction ? 'huygens' : 'none')} edgeCombinationMode={waveEditor.value.edgeCombinationMode ?? 'normalized-coherent'} orbitControlsVisible={orbitControlsVisible} sourceVectorsVisible={sourceVectorsVisible} waveMechanics={waveMechanics} experimentMode={experimentMode} detectionTime={detectionTime} glowTime={glowTime} apertureSettings={apertureSettings} detectorBrightness={detectorBrightness} detectorPalette={detectorPalette} detectorMaskEnabled={detectorMaskEnabled} detectorPixelDensity={detectorPixelDensity} detectorImplementation={detectorImplementation} onDetectorResolutionChange={setDetectorResolution} showWaveRepresentation={waveEditor.value.showWaveRepresentation} showTensorGaussianSplatters={waveEditor.value.showTensorGaussianSplatters} classicalWavePalette={waveEditor.value.classicalWavePalette} superpositionPalette={waveEditor.value.superpositionPalette} oamSplatterPalette={waveEditor.value.oamSplatterPalette} /></Canvas></div>
      <CameraPerspectiveToolbar className="simulator-perspective-toolbar" modesClassName="simulator-perspective-modes" views={WAVE_CAMERA_VIEWS} viewMode={viewMode} orbitPlaying={orbitPlaying} onViewChange={setViewMode} onToggleOrbit={() => setOrbitPlaying((value) => !value)} />
      {orbitalStates.length > 0 && <aside className="wave-oam-readout" aria-label="Active orbital angular momentum states">
        <span className="wave-oam-kicker">ORBITAL STATES</span>
        <div className="wave-oam-state-list">{orbitalStates.map(({ index, charge, prefix = 'W' }) => <span className="wave-oam-state" key={`${prefix}-${index}`}>{prefix}{index + 1} ℓ={charge > 0 ? `+${charge}` : charge}</span>)}</div>
        {(orbitalStates.some(({ wave }) => wave.polarization === 'EM-Tensor-Gaussian' || isSignalsEmPolarization(wave.polarization)) || (solitonConfig?.enabled && solitonConfig.equation === 'oam-vortex')) && !waveEditor.value.waveMechanics?.showDifference && <small>Hue: local helical phase / opacity: tensor weight</small>}
      </aside>}
      <section className="wave-title"><p>Animated phase experiment</p><h1>Shape the interference.</h1><span>Independent wavelength, amplitude, phase mode, and phase parameters for every active wave.</span></section>
      <WavePanel
        waves={waves}
        waveCount={waveCount}
        interferenceModes={interferenceModes}
        running={running}
        showWaveRepresentation={waveEditor.value.showWaveRepresentation}
        showTensorGaussianSplatters={waveEditor.value.showTensorGaussianSplatters}
        classicalWavePalette={waveEditor.value.classicalWavePalette}
        superpositionPalette={waveEditor.value.superpositionPalette}
        oamSplatterPalette={waveEditor.value.oamSplatterPalette}
        onVisualizationChange={(field, value) => waveEditor.commit((current) => ({ ...current, [field]: value }))}
        particleCount={particleCount}
        doubleSided={doubleSided}
        particleSize={particleSize}
        particleOpacity={particleOpacity}
        particleShape={particleShape}
        particleDerivativeOrder={particleDerivativeOrder}
        orbitControlsVisible={orbitControlsVisible}
        sourceVectorsVisible={sourceVectorsVisible}
        sourcePreset={sourcePreset}
        occlusionPreset={occlusionPreset}
        stateOptions={stateOptions}
        selectedState={selectedStateValue}
        stateDescription={stateModified ? '' : selectedStateDetails?.description}
        simulatorPresets={simulatorPresets}
        currentSimulatorPreset={currentSimulatorPreset}
        simulatorPresetName={simulatorPresetName}
        onSimulatorPresetName={setSimulatorPresetName}
        onApplySimulatorPreset={applySimulatorPreset}
        onSaveSimulatorPreset={saveSimulatorPreset}
        currentValue={waveEditor.value}
        jsonText={jsonText}
        onJsonText={setJsonText}
        onLoadJson={loadSimulatorJson}
        onExport={exportSimulatorData}
        onDeleteSimulatorPresets={deleteSimulatorPresets}
        showEditLog={showEditLog}
        onShowEditLog={setShowEditLog}
        editLogYaml={paramEditLogYaml}
        onReplayLog={replayParameterLog}
        replayMessage={replayMessage}
        replaying={journal.playing}
        journal={journal.journal}
        recording={journal.recording}
        onRecording={journal.setRecording}
        playing={journal.playing}
        onTogglePlayback={() => journal.setPlaying((value) => !value)}
        onStop={journal.stop}
        playbackTime={journal.playbackTime}
        onPlaybackTime={journal.seek}
        playbackSpeed={playbackSpeed}
        onPlaybackSpeed={setPlaybackSpeed}
        stateName={stateName}
        stateMessage={stateMessage}
        paramsVisible={paramsVisible}
        experimentMode={experimentMode}
        detectorVisible={detectorVisible}
        detectionTime={detectionTime}
        glowTime={glowTime}
        apertureSettings={apertureSettings}
        detectorBrightness={detectorBrightness}
        detectorPalette={detectorPalette}
        detectorMaskEnabled={detectorMaskEnabled}
        detectorPixelDensity={detectorPixelDensity}
        detectorImplementation={detectorImplementation}
        onExperimentModeChange={setExperimentMode}
        onDetectorVisible={(value) => updateSetting('detectorVisible', value)}
        onDetectionTime={(value) => updateSetting('detectionTime', value)}
        onGlowTime={(value) => updateSetting('glowTime', value)}
        onApertureSettingsChange={updateApertureSettings}
        onDetectorBrightness={(value) => updateSetting('detectorBrightness', value)}
        onDetectorPalette={(value) => updateSetting('detectorPalette', value)}
        onDetectorMaskEnabled={(value) => updateSetting('detectorMaskEnabled', value)}
        onDetectorPixelDensity={(value) => updateSetting('detectorPixelDensity', value)}
        onDetectorImplementation={(value) => updateSetting('detectorImplementation', value)}
        onSourcePreset={onSourcePreset}
        onOcclusionPreset={setOcclusionPreset}
        onStateChange={onStateChange}
        onStateName={setStateName}
        onSaveState={onSaveState}
        onChange={updateWave}
        onWaveCountChange={updateWaveCount}
        onInterferenceChange={(mode, value) => {
          setInterferenceModes((current) => ({ ...current, [mode]: value }));
          waveEditor.commit((current) => ({ ...current, interferenceModes: { ...current.interferenceModes, [mode]: value } }));
          markStateModified();
        }}
        onRunning={() => setRunning((value) => !value)}
        onReset={reset}
        onDuplicate={duplicateWave}
        onRemove={removeWave}
        onDoubleSided={(value) => { setDoubleSided(value); waveEditor.commit((current) => ({ ...current, doubleSided: value })); }}
        onParticleCount={(value) => { setParticleCount(value); waveEditor.commit((current) => ({ ...current, particleCount: value })); }}
        onParticleSize={(value) => { setParticleSize(value); waveEditor.commit((current) => ({ ...current, particleSize: value })); }}
        onParticleOpacity={(value) => { setParticleOpacity(value); waveEditor.commit((current) => ({ ...current, particleOpacity: value })); }}
        onParticleShape={(value) => { setParticleShape(value); waveEditor.commit((current) => ({ ...current, particleShape: value })); }}
        onParticleDerivativeOrder={(value) => { setParticleDerivativeOrder(value); waveEditor.commit((current) => ({ ...current, particleDerivativeOrder: value })); }}
        onOrbitControls={(value) => { setOrbitControlsVisible(value); waveEditor.commit((current) => ({ ...current, orbitControlsVisible: value })); }}
        onSourceVectors={(value) => { setSourceVectorsVisible(value); waveEditor.commit((current) => ({ ...current, sourceVectorsVisible: value })); }}
        editing={editing}
        onEditing={setEditing}
        canUndo={canUndo}
        canRedo={canRedo}
        onUndo={undo}
        onRedo={redo}
      />
      {!paramsVisible && !APERTURE_EXPERIMENT_MODES.includes(experimentMode) && <WaveMechanicsOverlay value={waveMechanics} onChange={setWaveMechanics} />}
      <footer className="wave-footer"><span>n WAVES / {Object.entries(INTERFERENCE_MODES).filter(([mode]) => interferenceModes[mode]).map(([, details]) => details.label.toUpperCase()).join(' + ') || 'NO INTERFERENCE'}</span><span>DRAG TO ORBIT / SCROLL TO ZOOM</span></footer>
      {exportModal && <SimulatorExportModal title={exportModal.title} value={exportModal.value} onClose={() => setExportModal(null)} />}
    </SimulatorBase>
    </DetectorOamReadoutContext.Provider>
    </PerspectiveCameraContext.Provider>
    </DetectorVisibilityContext.Provider>
    </SimulationSpeedContext.Provider>
    </DetectorPhaseFilterContext.Provider>
    </DetectorMechanicsContext.Provider>
    </DetectorComparisonScoreContext.Provider>
    </DetectorModelComparisonContext.Provider>
    </WignerMechanicsContext.Provider>
    </DetectorClearContext.Provider>
    </SolitonSimulatorContext.Provider>
  );
}
