import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createCircuitSnapshot,
  createOamCircuitDocument,
  createQubitCircuitDocument,
  createSolitonBusReadoutHandoff,
  INTEGRATED_OPERATOR_CATALOG,
  LEGACY_GATE_OPERATOR_IDS,
  simulateCircuitDocument
} from './quantumSolitonIntegrationModel.js';
import { OAM_OPERATOR_OPTIONS } from './oamSolitonModel.js';
import { QUANTUM_CIRCUIT_GATES, simulateIntensityCircuit } from './quantumCircuitModel.js';
import { DEFAULT_OAM_OPERATOR_SETTINGS, simulateSolitonBusFallback } from './solitonBusCircuitModel.js';

test('integrated catalog exposes every OAM operator and maps legacy quantum gates', () => {
  assert.equal(INTEGRATED_OPERATOR_CATALOG.length, 21);
  assert.deepEqual(INTEGRATED_OPERATOR_CATALOG.map(({ value }) => value), OAM_OPERATOR_OPTIONS.map(({ value }) => value));
  assert.deepEqual(LEGACY_GATE_OPERATOR_IDS, {
    H: 'hadamard',
    X: 'pauli-x',
    Z: 'pauli-z',
    S: 'phase-s',
    CNOT: 'cnot'
  });
});

test('canonical qubit documents execute through the existing quantum model', () => {
  const document = createQubitCircuitDocument({
    qubitCount: 2,
    initialState: '00',
    gates: [{ type: 'H', target: 0 }, { type: 'CNOT', control: 0, target: 1 }]
  });
  const result = simulateCircuitDocument(document);
  assert.equal(result.domain, 'qubit');
  assert.equal(result.instructions.length, 2);
  assert.ok(Math.abs(result.outcomes[0].intensity - 0.5) < 1e-12);
  assert.ok(Math.abs(result.outcomes[3].intensity - 0.5) < 1e-12);
});

test('canonical RustFastCircuit documents retain sparse 28-qubit output', () => {
  const result = simulateCircuitDocument(createQubitCircuitDocument({
    qubitCount: 28,
    initialState: '0'.repeat(28),
    gates: [{ type: 'H', target: 0 }],
    model: 'rust-fast-circuit',
    maxSupport: 2
  }));
  assert.equal(result.sparse, true);
  assert.equal(result.supportSize, 2);
  assert.equal(result.outcomes.length, 2);
  assert.equal(result.outputState.encoding, 'sparse-state-vector');
});

test('RustFastCircuit documents call and normalize the Signals WASM sparse engine', () => {
  let calls = 0;
  const document = createQubitCircuitDocument({
    qubitCount: 2,
    initialState: '00',
    gates: [{ type: 'H', target: 0 }],
    model: 'rust-fast-circuit',
    maxSupport: 16_384
  });
  const result = simulateCircuitDocument(document, {
    rustFastCircuitRunner: (request) => {
      calls += 1;
      assert.equal(request.qubitCount, 2);
      assert.equal(request.maxSupport, 16_384);
      return {
        backend: 'signals-simultr-wasm',
        engine: 'RustFastCircuit',
        support_size: 2,
        total_intensity: 1,
        outcomes: [
          { state: '00', amplitude: { real: Math.SQRT1_2, imaginary: 0 }, intensity: 0.5 },
          { state: '10', amplitude: { real: Math.SQRT1_2, imaginary: 0 }, intensity: 0.5 }
        ]
      };
    }
  });
  assert.equal(calls, 1);
  assert.equal(result.backend, 'signals-simultr-wasm');
  assert.equal(result.outcomes.length, 4);
  assert.equal(result.outcomes[1].intensity, 0);
});

test('canonical OAM documents execute ordered operators and preserve measurements', () => {
  const document = createOamCircuitDocument({ settings: DEFAULT_OAM_OPERATOR_SETTINGS });
  const result = simulateCircuitDocument({
    ...document,
    instructions: [
      { operator: 'hadamard', controls: [], targets: ['dual-rail qubit'], parameters: {} },
      { operator: 'pauli-z', controls: [], targets: ['dual-rail qubit'], parameters: {} }
    ]
  });
  assert.equal(result.domain, 'oam-hybrid');
  assert.equal(result.instructions.length, 2);
  assert.ok(result.measurements.totalIntensity > 0);
  assert.ok(result.outputState.amplitudes.flat().every(({ re, im }) => Number.isFinite(re) && Number.isFinite(im)));
});

test('all 21 OAM operators are available and executable as hybrid circuit gates', () => {
  const hybridGates = QUANTUM_CIRCUIT_GATES.filter(({ domain }) => domain === 'oam-hybrid');
  assert.deepEqual(hybridGates.map(({ id }) => id), OAM_OPERATOR_OPTIONS.map(({ value }) => value));
  for (const operator of OAM_OPERATOR_OPTIONS) {
    const dimension = Math.max(4, operator.minimumQuditDimension);
    const result = simulateCircuitDocument(createOamCircuitDocument({
      settings: {
        ...DEFAULT_OAM_OPERATOR_SETTINGS,
        operator: operator.value,
        quditDimension: dimension
      }
    }));
    assert.equal(result.instructions[0].operator, operator.value);
    assert.equal(result.outcomes.length, 2 * 7);
    assert.ok(result.outcomes.every(({ intensity, amplitude }) => Number.isFinite(intensity) && Number.isFinite(amplitude.real) && Number.isFinite(amplitude.imaginary)));
    assert.ok(result.totalIntensity > 0);
  }
  assert.throws(() => simulateIntensityCircuit({ gates: [{ type: 'fredkin-cswap', target: 0 }] }), /not a supported qubit gate/);
});

test('bus readout accepts circuit results as an explicit telemetry-only handoff', () => {
  const document = createQubitCircuitDocument({ qubitCount: 1, initialState: '0', gates: [{ type: 'H', target: 0 }] });
  const circuit = simulateCircuitDocument(document);
  const bus = simulateSolitonBusFallback();
  const handoff = createSolitonBusReadoutHandoff(circuit, bus);
  assert.equal(handoff.stageId, 'readout');
  assert.equal(handoff.sourceDomain, 'qubit');
  assert.equal(handoff.physicalCouplingApplied, false);
});

test('circuit document validation rejects unsupported versions and domains', () => {
  assert.throws(() => simulateCircuitDocument({ version: 99, domain: 'qubit', registers: [], instructions: [] }), TypeError);
  assert.throws(() => createCircuitSnapshot({
    domain: 'unsupported',
    registers: [{ id: 'q', kind: 'qubit' }],
    instructions: [],
    inputState: '0',
    outputState: [],
    measurements: {}
  }), RangeError);
  assert.throws(() => createSolitonBusReadoutHandoff({ version: 99 }, { backend: 'js-fallback' }), TypeError);
});
