import assert from 'node:assert/strict';
import test from 'node:test';
import {
  compareQuantumCircuitModels,
  DEFAULT_CLASSICAL_INTENSITY_SETTINGS,
  normalizeClassicalIntensitySettings,
  optimizeClassicalIntensitySettings,
  QUANTUM_CIRCUIT_COMPARISON_MODELS,
  QUANTUM_CIRCUIT_GATES,
  QUANTUM_CIRCUIT_MODELS,
  RUST_FAST_CIRCUIT_MAX_QUBITS,
  sampleIntensityMeasurement,
  simulateClassicalIntensityDetector,
  simulateIntensityCircuit,
  simulateSparseIntensityCircuit
} from './quantumCircuitModel.js';

test('Hadamard produces equal output intensities and interference recombines them', () => {
  const superposition = simulateIntensityCircuit({ gates: [{ type: 'H', target: 0 }] });
  assert.deepEqual(superposition.outcomes.map(({ state }) => state), ['0', '1']);
  superposition.outcomes.forEach(({ intensity }) => assert.ok(Math.abs(intensity - 0.5) < 1e-12));
  const recombined = simulateIntensityCircuit({ gates: [{ type: 'H', target: 0 }, { type: 'H', target: 0 }] });
  assert.ok(Math.abs(recombined.outcomes[0].intensity - 1) < 1e-12);
  assert.ok(recombined.outcomes[1].intensity < 1e-12);
  assert.ok(Math.abs(superposition.totalIntensity - 1) < 1e-12);
});

test('Pauli-X, phase gates, and CNOT transform the complex amplitudes correctly', () => {
  const flipped = simulateIntensityCircuit({ initialState: '1', gates: [{ type: 'X', target: 0 }] });
  assert.deepEqual(flipped.outcomes.map(({ state, intensity }) => [state, intensity]), [['0', 1], ['1', 0]]);
  const bellState = simulateIntensityCircuit({ qubitCount: 2, initialState: '00', gates: [
    { type: 'H', target: 0 },
    { type: 'CNOT', control: 0, target: 1 }
  ] });
  assert.deepEqual(bellState.outcomes.map(({ state }) => state), ['00', '01', '10', '11']);
  assert.ok(Math.abs(bellState.outcomes[0].intensity - 0.5) < 1e-12);
  assert.equal(bellState.outcomes[1].intensity, 0);
  assert.equal(bellState.outcomes[2].intensity, 0);
  assert.ok(Math.abs(bellState.outcomes[3].intensity - 0.5) < 1e-12);
  const phaseInterference = simulateIntensityCircuit({ initialState: '0', gates: [
    { type: 'H', target: 0 },
    { type: 'S', target: 0 },
    { type: 'H', target: 0 }
  ] });
  assert.ok(Math.abs(phaseInterference.outcomes[0].intensity - 0.5) < 1e-12);
  assert.ok(Math.abs(phaseInterference.outcomes[1].intensity - 0.5) < 1e-12);
  const phaseFlip = simulateIntensityCircuit({ initialState: '1', gates: [{ type: 'Z', target: 0 }] });
  assert.equal(phaseFlip.outcomes[1].amplitude.real, -1);
});

test('measurement samples outcomes according to their normalized intensities', () => {
  const result = simulateIntensityCircuit({ gates: [{ type: 'H', target: 0 }] });
  assert.equal(sampleIntensityMeasurement(result, () => 0.1), '0');
  assert.equal(sampleIntensityMeasurement(result, () => 0.9), '1');
  assert.equal(sampleIntensityMeasurement(simulateIntensityCircuit(), () => 0.99), '0');
});

test('two-qubit circuits default to the all-zero basis state', () => {
  const circuit = simulateIntensityCircuit({ qubitCount: 2 });
  assert.equal(circuit.initialState, '00');
  assert.equal(circuit.outcomes[0].intensity, 1);
});

test('circuit validation rejects unsupported qubit counts and invalid gates', () => {
  assert.throws(() => simulateIntensityCircuit({ qubitCount: 3 }), RangeError);
  assert.throws(() => simulateIntensityCircuit({ qubitCount: 2, initialState: '0' }), TypeError);
  assert.throws(() => simulateIntensityCircuit({ gates: [{ type: 'CNOT', target: 0, control: 0 }] }), RangeError);
  assert.throws(() => simulateIntensityCircuit({ gates: [{ type: 'CNOT', target: 0, control: 0 }], qubitCount: 1 }), RangeError);
  assert.throws(() => simulateIntensityCircuit({ gates: [{ type: 'X', target: 1 }] }), RangeError);
  assert.throws(() => simulateIntensityCircuit({ gates: null }), TypeError);
  assert.throws(() => simulateIntensityCircuit({ gates: [null] }), TypeError);
});

test('sparse RustFastCircuit mode agrees with the dense model for one- and two-qubit circuits', () => {
  assert.ok(QUANTUM_CIRCUIT_MODELS.every(({ max_qubits, max_support }) => Number.isInteger(max_qubits) && Number.isInteger(max_support)));
  for (const qubitCount of [1, 2]) {
    const gates = qubitCount === 1
      ? [{ type: 'H', target: 0 }, { type: 'S', target: 0 }, { type: 'H', target: 0 }]
      : [{ type: 'H', target: 0 }, { type: 'CNOT', control: 0, target: 1 }, { type: 'Z', target: 1 }];
    const dense = simulateIntensityCircuit({ qubitCount, initialState: '0'.repeat(qubitCount), gates });
    const sparse = simulateSparseIntensityCircuit({ qubitCount, initialState: '0'.repeat(qubitCount), gates });
    assert.deepEqual(sparse.outcomes.map(({ state }) => state), dense.outcomes.map(({ state }) => state));
    sparse.outcomes.forEach(({ amplitude, intensity }, index) => {
      assert.ok(Math.abs(amplitude.real - dense.outcomes[index].amplitude.real) < 1e-12);
      assert.ok(Math.abs(amplitude.imaginary - dense.outcomes[index].amplitude.imaginary) < 1e-12);
      assert.ok(Math.abs(intensity - dense.outcomes[index].intensity) < 1e-12);
    });
    assert.ok(Math.abs(sparse.totalIntensity - dense.totalIntensity) < 1e-12);
    assert.equal(compareQuantumCircuitModels(dense, sparse).scorePoints, 0);
  }
  assert.ok(QUANTUM_CIRCUIT_COMPARISON_MODELS.some(({ value }) => value === 'rust-fast-circuit'));
  assert.ok(!QUANTUM_CIRCUIT_COMPARISON_MODELS.some(({ value }) => value === 'mna-ngspice-oracle'));
});

test('sparse RustFastCircuit supports 28-qubit low-support circuits without dense allocation', () => {
  const qubitCount = RUST_FAST_CIRCUIT_MAX_QUBITS;
  const circuit = simulateSparseIntensityCircuit({
    qubitCount,
    initialState: '0'.repeat(qubitCount),
    gates: [
      { type: 'H', target: 0 },
      { type: 'X', target: qubitCount - 1 },
      { type: 'CNOT', control: 0, target: 1 }
    ]
  });
  assert.equal(circuit.supportSize, 2);
  assert.equal(circuit.outcomes.length, 2);
  assert.ok(circuit.outcomes.every(({ state }) => state.length === qubitCount));
  assert.ok(Math.abs(circuit.totalIntensity - 1) < 1e-12);
  assert.equal(sampleIntensityMeasurement(circuit, () => 0.1), circuit.outcomes[0].state);
  assert.equal(sampleIntensityMeasurement(circuit, () => 0.9), circuit.outcomes[1].state);
});

test('sparse RustFastCircuit rejects over-limit dimensions and support growth explicitly', () => {
  assert.throws(() => simulateSparseIntensityCircuit({ qubitCount: 29 }), RangeError);
  assert.throws(() => simulateSparseIntensityCircuit({
    qubitCount: 2,
    gates: [{ type: 'H', target: 0 }, { type: 'H', target: 1 }],
    maximumSupport: 2
  }), /support exceeded 2/);
});

test('quantum circuit gate catalog includes the full OAM operator family by register domain', () => {
  const qubitGates = QUANTUM_CIRCUIT_GATES.filter(({ domain }) => domain === 'qubit');
  const oamGates = QUANTUM_CIRCUIT_GATES.filter(({ domain }) => domain === 'oam-hybrid');
  assert.deepEqual(qubitGates.map(({ id }) => id), ['H', 'X', 'Z', 'S', 'CNOT']);
  assert.equal(oamGates.length, 21);
  assert.equal(new Set(oamGates.map(({ id }) => id)).size, 21);
  assert.throws(() => simulateIntensityCircuit({ gates: [{ type: 'beam-splitter', target: 0 }] }), /not a supported qubit gate/);
});

test('Classical-intensity detector integrates Wave lab field intensity into output ports', () => {
  const circuit = simulateIntensityCircuit({ qubitCount: 2, gates: [
    { type: 'H', target: 0 },
    { type: 'CNOT', control: 0, target: 1 }
  ] });
  const detector = simulateClassicalIntensityDetector(circuit);
  assert.ok(detector.totalIntensity > 0);
  assert.ok(detector.outcomes.every(({ intensity }) => Number.isFinite(intensity) && intensity >= 0));
  assert.ok(Math.abs(detector.outcomes.reduce((sum, { intensity }) => sum + intensity, 0) - detector.totalIntensity) < 1e-12);
  const comparison = compareQuantumCircuitModels(circuit, detector);
  assert.equal(comparison.sampleCount, 4);
  assert.ok(comparison.scorePoints > 1, 'finite classical detector should show port cross-talk for an entangled state');
  assert.ok(Math.abs(detector.outcomes[0].amplitude.real - circuit.outcomes[0].amplitude.real) < 1e-12);
});

test('Classical detector parameter optimizer does not worsen the ideal-reference fit', async () => {
  const circuit = simulateIntensityCircuit({ qubitCount: 2, gates: [
    { type: 'H', target: 0 },
    { type: 'CNOT', control: 0, target: 1 }
  ] });
  const progress = [];
  const result = await optimizeClassicalIntensitySettings(circuit, DEFAULT_CLASSICAL_INTENSITY_SETTINGS, {
    onProgress: (update) => progress.push(update),
    yieldControl: async () => {}
  });
  assert.ok(result.evaluations > 16 && result.evaluations <= 66);
  assert.equal(progress.length, result.evaluations);
  assert.ok(result.optimizedScorePoints <= result.baselineScorePoints);
  assert.equal(result.parameterChanges.length > 0, true);
  assert.ok(result.settings.wavelength >= 0.25 && result.settings.wavelength <= 6);
});

test('detector model guards reject mismatched inputs and optimization supports guided modes', async () => {
  const circuit = simulateIntensityCircuit({ gates: [{ type: 'H', target: 0 }] });
  assert.throws(() => simulateClassicalIntensityDetector({ outcomes: [], totalIntensity: 1 }), TypeError);
  assert.throws(() => compareQuantumCircuitModels(circuit, { outcomes: [] }), RangeError);
  assert.throws(() => sampleIntensityMeasurement(circuit, null), TypeError);
  assert.equal(sampleIntensityMeasurement({
    totalIntensity: 2,
    outcomes: [{ state: 'last', intensity: 1 }]
  }, () => 0.99), 'last');

  for (const fieldMode of ['dielectric-guided', 'plasma-longitudinal']) {
    const optimized = await optimizeClassicalIntensitySettings(
      circuit,
      { ...DEFAULT_CLASSICAL_INTENSITY_SETTINGS, fieldMode },
      { yieldControl: async () => {} }
    );
    assert.ok(optimized.evaluations > 0);
    assert.equal(optimized.settings.fieldMode, fieldMode);
  }
});

test('classical detector rejects a nonzero circuit with zero emitted field', () => {
  const circuit = simulateIntensityCircuit({ gates: [] });
  const darkCircuit = {
    ...circuit,
    outcomes: circuit.outcomes.map((outcome) => ({
      ...outcome,
      amplitude: { real: 0, imaginary: 0 }
    }))
  };
  assert.throws(() => simulateClassicalIntensityDetector(darkCircuit), RangeError);
});

test('classical detector settings are finite and bounded', () => {
  assert.deepEqual(normalizeClassicalIntensitySettings({ wavelength: -1, railSpacing: 99, detectorDistance: 0, portWidth: -1, beamPhaseShift: 10, screenSamples: 21 }), {
    fieldMode: 'transverse',
    wavelength: 0.25,
    railSpacing: 4,
    detectorDistance: 0.5,
    portWidth: 0.1,
    beamPhaseShift: Math.PI,
    coreIndex: 1.5,
    effectiveIndex: 1.2,
    plasmaFrequencyRatio: 0.8,
    thermalSpeedRatio: 0.02,
    screenSamples: 32
  });
});

test('guided dielectric mode derives a hybrid longitudinal share and plasma mode is longitudinal', () => {
  const circuit = simulateIntensityCircuit({ qubitCount: 2, gates: [
    { type: 'H', target: 0 },
    { type: 'CNOT', control: 0, target: 1 }
  ] });
  const transverse = simulateClassicalIntensityDetector(circuit);
  const guided = simulateClassicalIntensityDetector(circuit, { fieldMode: 'dielectric-guided', coreIndex: 2, effectiveIndex: 1.2 });
  const plasma = simulateClassicalIntensityDetector(circuit, { fieldMode: 'plasma-longitudinal' });
  assert.equal(transverse.longitudinalFraction, 0);
  assert.ok(Math.abs(guided.longitudinalFraction - Math.sqrt(1 - (1.2 / 2) ** 2)) < 1e-12);
  assert.equal(plasma.longitudinalFraction, 1);
  assert.ok(plasma.phaseRate > 0);
  assert.ok(compareQuantumCircuitModels(transverse, guided).rmsDifference > 0);
  assert.ok(compareQuantumCircuitModels(transverse, plasma).rmsDifference > 0);
});

test('narrow output ports reject more Bell-state cross-talk than full-width ports', () => {
  const circuit = simulateIntensityCircuit({ qubitCount: 2, gates: [
    { type: 'H', target: 0 },
    { type: 'CNOT', control: 0, target: 1 }
  ] });
  const ideal = compareQuantumCircuitModels(circuit, circuit);
  const broadDetector = simulateClassicalIntensityDetector(circuit, { ...DEFAULT_CLASSICAL_INTENSITY_SETTINGS, portWidth: 1.6 });
  const narrowDetector = simulateClassicalIntensityDetector(circuit, { ...DEFAULT_CLASSICAL_INTENSITY_SETTINGS, portWidth: 0.2 });
  assert.ok(compareQuantumCircuitModels(circuit, broadDetector).scorePoints > ideal.scorePoints);
  assert.ok(compareQuantumCircuitModels(circuit, narrowDetector).scorePoints < compareQuantumCircuitModels(circuit, broadDetector).scorePoints);
});

test('beam-to-beam phase shift changes Classical detector output intensities', () => {
  const circuit = simulateIntensityCircuit({ qubitCount: 2, gates: [
    { type: 'H', target: 0 },
    { type: 'CNOT', control: 0, target: 1 }
  ] });
  const baseline = simulateClassicalIntensityDetector(circuit);
  const shifted = simulateClassicalIntensityDetector(circuit, { ...DEFAULT_CLASSICAL_INTENSITY_SETTINGS, beamPhaseShift: Math.PI / 2 });
  const error = compareQuantumCircuitModels(baseline, shifted).rmsDifference;
  assert.ok(error > 1e-4, 'relative emitter phase should change detector port intensities');
});