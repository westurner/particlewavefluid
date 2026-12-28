import {
  DEFAULT_AMPLITUDE_GRAVITY,
  integrateNBodyVelocityVerlet
} from './amplitudeGravityModel.js';
import { ATTRACTOR_PATH_HISTORY_SECONDS } from './attractorPathModel.js';
import {
  createSolarSystemBodies,
  SOLAR_SYSTEM_GRAVITATIONAL_CONSTANT,
  SOLAR_SYSTEM_SCENE_SCALE
} from './solarSystemModel.js';

export const SIMPLE_ATTRACTOR_ORBIT_MODEL_OPTIONS = Object.freeze([
  Object.freeze({ value: 'legacy', label: 'Legacy illustrative motion' }),
  Object.freeze({ value: 'newtonian', label: 'Newtonian N-body' }),
  Object.freeze({ value: 'gr-1-5pn', label: 'GR 1PN + 1.5PN spin-PN' })
]);

const ORBIT_MODEL_IDS = new Set(SIMPLE_ATTRACTOR_ORBIT_MODEL_OPTIONS.map(({ value }) => value));

export function normalizeAttractorSpinAxis(axis) {
  const components = [0, 1, 2].map((index) => Number(axis?.[index]));
  const magnitude = Math.hypot(...components);
  return Number.isFinite(magnitude) && magnitude > 1e-12
    ? components.map((component) => component / magnitude)
    : [0, 1, 0];
}

export const SIMPLE_ATTRACTOR_ORBIT_DEFAULTS = Object.freeze({
  orbitalDynamicsModel: 'legacy',
  orbitalGravitationalConstant: SOLAR_SYSTEM_GRAVITATIONAL_CONSTANT,
  orbitalSpeedOfLight: DEFAULT_AMPLITUDE_GRAVITY.grSpeedOfLight * SOLAR_SYSTEM_SCENE_SCALE,
  orbitalSoftening: 1e-6,
  orbitalMaximumStepYears: 0.001
});

function currentEphemerisDate() {
  return new Date(`${new Date().toISOString().slice(0, 10)}T12:00:00Z`);
}

export function sanitizeSimpleAttractorOrbitSettings(configuration = {}) {
  const finiteClamped = (value, fallback, minimum, maximum) => {
    const number = Number(value);
    return Number.isFinite(number) ? Math.min(maximum, Math.max(minimum, number)) : fallback;
  };
  return {
    orbitalDynamicsModel: ORBIT_MODEL_IDS.has(configuration.orbitalDynamicsModel)
      ? configuration.orbitalDynamicsModel
      : SIMPLE_ATTRACTOR_ORBIT_DEFAULTS.orbitalDynamicsModel,
    orbitalGravitationalConstant: finiteClamped(
      configuration.orbitalGravitationalConstant,
      SIMPLE_ATTRACTOR_ORBIT_DEFAULTS.orbitalGravitationalConstant,
      0,
      100
    ),
    orbitalSpeedOfLight: finiteClamped(
      configuration.orbitalSpeedOfLight,
      SIMPLE_ATTRACTOR_ORBIT_DEFAULTS.orbitalSpeedOfLight,
      1,
      1e6
    ),
    orbitalSoftening: finiteClamped(
      configuration.orbitalSoftening,
      SIMPLE_ATTRACTOR_ORBIT_DEFAULTS.orbitalSoftening,
      1e-9,
      10
    ),
    orbitalMaximumStepYears: finiteClamped(configuration.orbitalMaximumStepYears, 0.001, 0.00005, 0.01)
  };
}

export function createSolarSystemAttractorSeeds(date = currentEphemerisDate()) {
  return createSolarSystemBodies(date).map((body) => ({
    name: body.name,
    position: [...body.position],
    velocity: [...body.velocity],
    magnitude: body.mass,
    type: 'simple',
    rotation: [0, 0, 0],
    simple: { massMultiplier: 1, spinMultiplier: 1 },
    spinAxis: normalizeAttractorSpinAxis(body.spinAxis),
    spinAngularMomentum: [...body.spinAngularMomentum],
    j2: body.j2,
    equatorialRadius: body.equatorialRadius
  }));
}

export function createSolarSystemAttractorPreset(base, orbitalDynamicsModel = 'gr-1-5pn', date = currentEphemerisDate()) {
  const model = ORBIT_MODEL_IDS.has(orbitalDynamicsModel) && orbitalDynamicsModel !== 'legacy'
    ? orbitalDynamicsModel
    : 'gr-1-5pn';
  return {
    ...base,
    attractors: createSolarSystemAttractorSeeds(date),
    fixedAttractors: false,
    orbitalDynamicsModel: model,
    orbitalGravitationalConstant: SOLAR_SYSTEM_GRAVITATIONAL_CONSTANT,
    orbitalSpeedOfLight: DEFAULT_AMPLITUDE_GRAVITY.grSpeedOfLight * SOLAR_SYSTEM_SCENE_SCALE,
    orbitalSoftening: 1e-6,
    orbitalMaximumStepYears: 0.001,
    timeScale: 0.42,
    boundHalfExtent: 50,
    attractorPathsVisible: true,
    attractorPathLength: ATTRACTOR_PATH_HISTORY_SECONDS,
    cameraPosX: 0,
    cameraPosY: 20,
    cameraPosZ: 43,
    cameraTargetX: 0,
    cameraTargetY: 0,
    cameraTargetZ: 0,
    cameraFov: 36,
    cameraFar: 200
  };
}

export function createSolarSystemTurnerPreset(solarSystemPreset, model) {
  const geometricSwirlMode = {
    'turner-18a': 'berry-gyro',
    'turner-18b': 'plucker-vortex'
  }[model];
  if (!geometricSwirlMode) throw new RangeError(`Unsupported Solar System Turner model: ${model}`);

  return {
    ...solarSystemPreset,
    spinningStrength: 0,
    attractors: solarSystemPreset.attractors.map((attractor) => ({
      ...attractor,
      simple: { ...attractor.simple, spinMultiplier: 0 }
    })),
    fieldMechanics: {
      ...solarSystemPreset.fieldMechanics,
      enabled: true,
      model,
      spinPhaseCoupling: 0,
      geometryCoupling: 0,
      geometrySpinCoupling: 0,
      tangentialSwirlEnabled: false,
      tangentialSwirlScale: 0,
      lenseThirringEnabled: false,
      lenseThirringSpinParam: 0,
      geometricSwirlMode,
      geometricSwirlScale: 1,
      turnerAlphaQg: 0,
      turnerKappaIr: 0
    }
  };
}

export function advanceAttractorOrbit(items, elapsedYears, configuration = {}) {
  const settings = sanitizeSimpleAttractorOrbitSettings(configuration);
  if (settings.orbitalDynamicsModel === 'legacy' || items.length === 0 || elapsedYears === 0) return { substeps: 0 };

  const bodies = items.map((item) => ({
    name: item.name,
    mass: item.mass,
    position: [...item.pos],
    velocity: [...item.vel],
    spinAxis: [...item.spinAxis],
    spinAngularMomentum: [...item.spinAngularMomentum],
    j2: item.j2,
    equatorialRadius: item.equatorialRadius
  }));
  const relativistic = settings.orbitalDynamicsModel === 'gr-1-5pn';
  const result = integrateNBodyVelocityVerlet(bodies, elapsedYears, {
    ...DEFAULT_AMPLITUDE_GRAVITY,
    mode: relativistic ? 'general-relativity' : 'newtonian',
    integrator: relativistic ? 'cs-yoshida4' : 'velocity-verlet',
    gravitationalConstant: settings.orbitalGravitationalConstant,
    grSpeedOfLight: settings.orbitalSpeedOfLight,
    softening: settings.orbitalSoftening,
    includeRotationalEffects: relativistic
  }, { maximumStepYears: settings.orbitalMaximumStepYears });

  bodies.forEach((body, index) => {
    items[index].pos = body.position;
    items[index].vel = body.velocity;
  });
  return result;
}
