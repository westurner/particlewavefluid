import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateRailDdfMobility,
  compareRailHeatStates,
  createRailHeatState,
  DDF_PAPER_REFERENCE,
  eigenDecomposeSymmetric3x3,
  evaluateRailSplatterDeformation,
  normalizedTensorGaussian,
  RAIL_HEAT_CONSTRAINTS,
  stepRailHeatComparison,
  stepRailHeatState,
  summarizeRailHeatState
} from './railHeatModel.js';

test('Fourier conduction spreads a hot spot and remains finite', () => {
  const state = createRailHeatState({ nodes: 41, length: 2, ambientTemperature: 0, initialTemperature: 0 });
  state.temperatures[20] = 100;
  stepRailHeatState(state, 20, { model: 'fourier', ambientTemperature: 0, heatPower: 0, convection: 0 });
  assert.ok(state.temperatures[19] > 0);
  assert.ok(state.temperatures[21] > 0);
  assert.ok(state.temperatures.every(Number.isFinite));
  assert.ok(state.temperatures[20] < 100);
});

test('Cattaneo-Vernotte stores a finite relaxing heat flux', () => {
  const state = createRailHeatState({ nodes: 41, length: 2, ambientTemperature: 0, initialTemperature: 0 });
  state.temperatures[20] = 100;
  stepRailHeatState(state, 0.25, { model: 'cattaneo', ambientTemperature: 0, heatPower: 0, convection: 0, relaxationTime: 2 });
  assert.ok(state.heatFluxes.some((flux) => Math.abs(flux) > 0));
  assert.ok(state.heatFluxes.every(Number.isFinite));
  assert.ok(state.temperatures.every(Number.isFinite));
});

test('DDF flux is limited relative to Fourier flux at a steep gradient', () => {
  const fourier = createRailHeatState({ nodes: 21, length: 1, ambientTemperature: 0, initialTemperature: 0 });
  const ddf = createRailHeatState({ nodes: 21, length: 1, ambientTemperature: 0, initialTemperature: 0 });
  fourier.temperatures[10] = 100;
  ddf.temperatures[10] = 100;
  const options = { ambientTemperature: 0, heatPower: 0, convection: 0, ddfStrength: 0.8 };
  stepRailHeatState(fourier, 0.001, { ...options, model: 'fourier' });
  stepRailHeatState(ddf, 0.001, { ...options, model: 'ddf' });
  assert.ok(Math.abs(ddf.heatFluxes[9]) < Math.abs(fourier.heatFluxes[9]));
  assert.ok(ddf.temperatures.every(Number.isFinite));
});

test('accelerated comparison steps keep all model temperatures bounded', () => {
  const states = Object.fromEntries(['fourier', 'cattaneo', 'ddf'].map((model) => [model, createRailHeatState({ nodes: 73, length: 6, ambientTemperature: 20 })]));
  stepRailHeatComparison(states, 45, { ambientTemperature: 20, heatPower: 4200, sourceWidth: 0.16, relaxationTime: 2, ddfStrength: 0.8 });
  for (const state of Object.values(states)) {
    const maximum = summarizeRailHeatState(state).maximumTemperature;
    assert.ok(Number.isFinite(maximum));
    assert.ok(maximum < 200);
  }
});

test('short Cattaneo relaxation remains stable through an accelerated frame', () => {
  const state = createRailHeatState({ nodes: 73, length: 6, ambientTemperature: 20 });
  stepRailHeatState(state, 90, { model: 'cattaneo', ambientTemperature: 20, heatPower: 12000, sourceWidth: 0.04, relaxationTime: 0.1, diffusivityScale: 5 });
  assert.ok(state.temperatures.every(Number.isFinite));
  assert.ok(state.temperatures.every((temperature) => temperature >= 20 && temperature < 1000));
});

test('normalized tensor Gaussian peaks at one and is anisotropic', () => {
  const center = normalizedTensorGaussian({ x: 0, y: 0 });
  const alongRail = normalizedTensorGaussian({ x: 0.1, y: 0 });
  const acrossRail = normalizedTensorGaussian({ x: 0, y: 0.1 });
  assert.equal(center, 1);
  assert.ok(alongRail > acrossRail);
  assert.ok(alongRail <= 1 && acrossRail >= 0);
});

test('rail heat comparison reports signed, peak, mean, and RMS temperature deltas', () => {
  const reference = createRailHeatState({ nodes: 3, length: 2, ambientTemperature: 20 });
  const candidate = createRailHeatState({ nodes: 3, length: 2, ambientTemperature: 20 });
  candidate.temperatures.set([22, 18, 20]);

  const comparison = compareRailHeatStates(reference, candidate);
  assert.deepEqual(Array.from(comparison.temperatureDifferences), [2, -2, 0]);
  assert.equal(comparison.maximumAbsoluteDifference, 2);
  assert.ok(Math.abs(comparison.meanAbsoluteDifference - 4 / 3) < 1e-12);
  assert.ok(Math.abs(comparison.rootMeanSquareDifference - Math.sqrt(8 / 3)) < 1e-12);
});

test('rail deformation in normed tensor-Gaussian splatter space preserves trace and determinant constraints', () => {
  assert.match(DDF_PAPER_REFERENCE.url, /7406660/);
  assert.equal(RAIL_HEAT_CONSTRAINTS.length, 4);

  const state = createRailHeatState({ nodes: 73, length: 6, ambientTemperature: 20 });
  stepRailHeatState(state, 35, {
    model: 'ddf',
    ambientTemperature: 20,
    heatPower: 5200,
    sourcePosition: 0,
    sourceWidth: 0.16,
    ddfStrength: 1.1,
    tensorGaussianWaist: 0.36,
    splatterDeformationScale: 1.2
  });

  const deformation = evaluateRailSplatterDeformation(state, {
    ambientTemperature: 20,
    sourcePosition: 0,
    sourceWidth: 0.16,
    ddfStrength: 1.1,
    tensorGaussianWaist: 0.36,
    splatterDeformationScale: 1.2
  });

  assert.equal(deformation.constraintsSatisfied, true);
  assert.equal(deformation.clausiusDuhemSatisfied, true);
  assert.ok(Math.abs(deformation.meanTrace - 3) < 1e-12);
  assert.ok(Math.abs(deformation.meanDeterminant - 1) < 1e-12);
  assert.ok(deformation.maxAnisotropy > 1);
  assert.ok(deformation.maxDisplacementMm > 0);
  assert.ok(deformation.minDdfMobility > 0 && deformation.minDdfMobility < 1);

  const centerNode = deformation.nodes[Math.floor(state.nodes / 2)];
  const edgeNode = deformation.nodes[0];
  assert.ok(centerNode.tensorGaussianWeight > edgeNode.tensorGaussianWeight);
  assert.ok(centerNode.anisotropy > edgeNode.anisotropy);
  for (const node of deformation.nodes) {
    assert.ok(Math.abs(node.trace - 3) < 1e-12);
    assert.ok(Math.abs(node.determinant - 1) < 1e-12);
  }

  const undeformed = evaluateRailSplatterDeformation(state, {
    ambientTemperature: 20,
    splatterDeformationScale: 0
  });
  assert.equal(undeformed.maxDisplacementMm, 0);
  assert.ok(Math.abs(undeformed.maxAnisotropy - 1) < 1e-12);
  assert.ok(calculateRailDdfMobility({ gradient: 80, fourierFlux: 50000, ddfStrength: 1 }) < 1);
  assert.ok(Math.abs(calculateRailDdfMobility({ gradient: 80, fourierFlux: 50000, ddfStrength: 1, tensorGaussianWeight: 0 }) - 1) < 1e-12);
});

test('3x3 symmetric eigendecomposition extracts exact principal stretches and couples metric stretch into DDF conduction', () => {
  const symmetric = [
    [2.1, 0.25, -0.15],
    [0.25, 1.3, 0.2],
    [-0.15, 0.2, 0.7]
  ];
  const { eigenvalues, eigenvectors } = eigenDecomposeSymmetric3x3(symmetric);
  assert.ok(eigenvalues[0] >= eigenvalues[1] && eigenvalues[1] >= eigenvalues[2]);
  assert.ok(Math.abs((eigenvalues[0] + eigenvalues[1] + eigenvalues[2]) - (2.1 + 1.3 + 0.7)) < 1e-12);
  for (let index = 0; index < 3; index += 1) {
    const vector = eigenvectors[index];
    const mv = [
      symmetric[0][0] * vector[0] + symmetric[0][1] * vector[1] + symmetric[0][2] * vector[2],
      symmetric[1][0] * vector[0] + symmetric[1][1] * vector[1] + symmetric[1][2] * vector[2],
      symmetric[2][0] * vector[0] + symmetric[2][1] * vector[1] + symmetric[2][2] * vector[2]
    ];
    for (let axis = 0; axis < 3; axis += 1) {
      assert.ok(Math.abs(mv[axis] - eigenvalues[index] * vector[axis]) < 1e-10);
    }
  }

  const unstretched = createRailHeatState({ nodes: 41, length: 4, ambientTemperature: 20 });
  const stretched = createRailHeatState({ nodes: 41, length: 4, ambientTemperature: 20 });
  stepRailHeatState(unstretched, 25, { model: 'ddf', heatPower: 6000, splatterDeformationScale: 0 });
  stepRailHeatState(stretched, 25, { model: 'ddf', heatPower: 6000, splatterDeformationScale: 2 });
  const delta = compareRailHeatStates(unstretched, stretched);
  assert.ok(delta.maximumAbsoluteDifference > 0);
  assert.ok(stretched.deformation.constraintsSatisfied);
});

test('rail heat guards reject invalid geometry and sanitize non-finite tensor parameters', () => {
  assert.throws(() => createRailHeatState({ nodes: 2 }), RangeError);
  assert.throws(() => createRailHeatState({ length: 0 }), RangeError);
  const zeroTensor = eigenDecomposeSymmetric3x3([]);
  assert.deepEqual(zeroTensor.eigenvalues, [0, 0, 0]);

  const nearYAligned = eigenDecomposeSymmetric3x3([
    [1, 2e-8, 0],
    [2e-8, 3, 0],
    [0, 0, 2]
  ]);
  assert.ok(Math.abs(nearYAligned.eigenvectors[0][1]) > 0.9);
  assert.equal(
    calculateRailDdfMobility({
      gradient: Number.NaN,
      fourierFlux: Number.NaN,
      ddfStrength: Number.NaN,
      tensorGaussianWeight: Number.POSITIVE_INFINITY,
      gradientScale: Number.NaN,
      fluxLimit: Number.NaN
    }),
    1
  );
});

test('deformation handles uninitialized edge fluxes, invalid scales, disabled splatters, and entropy-producing flux', () => {
  const state = createRailHeatState({ nodes: 3, length: 2, ambientTemperature: 0 });
  state.temperatures.set([0, 10, 20]);
  state.heatFluxes = new Float64Array(0);
  const deformation = evaluateRailSplatterDeformation(state, {
    ambientTemperature: 0,
    gaussianSplatters: false,
    tensorGaussianWaist: Number.NaN,
    gradientScale: Number.NaN,
    fluxLimit: Number.NaN
  });
  assert.ok(deformation.nodes.every((node) => node.tensorGaussianWeight === 1));
  assert.equal(deformation.clausiusDuhemSatisfied, true);

  state.heatFluxes = new Float64Array([1, 1]);
  const invalidFlux = evaluateRailSplatterDeformation(state, {});
  assert.equal(invalidFlux.clausiusDuhemSatisfied, false);
  assert.equal(invalidFlux.constraintsSatisfied, false);
});

test('rail heat stepping handles no-op frames, signal-coupled DDF relaxation, and mismatched comparisons', () => {
  const state = createRailHeatState({ nodes: 3, length: 1, ambientTemperature: 0 });
  state.temperatures.set([0, 20, 0]);
  assert.equal(stepRailHeatState(state, 0, { model: 'fourier' }), state);

  stepRailHeatState(state, 0.01, {
    model: 'signals-cattaneo-gddf-tem',
    ambientTemperature: 0,
    heatPower: 0,
    convection: 0,
    gaussianSplatters: false,
    tensorGaussianWaist: Number.NaN,
    relaxationTime: 0
  });
  assert.ok(state.heatFluxes.some((flux) => flux !== 0));
  assert.ok(state.deformation.nodes.every((node) => node.tensorGaussianWeight === 1));

  const mismatched = createRailHeatState({ nodes: 4, length: 1 });
  assert.throws(() => compareRailHeatStates(state, mismatched), RangeError);
});