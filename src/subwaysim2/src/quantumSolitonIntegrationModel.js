import {
  applyOamOperator,
  createOamInputState,
  measureOamState,
  OAM_MODES,
  OAM_OPERATOR_OPTIONS
} from './oamSolitonModel.js';
import {
  simulateSparseIntensityCircuit,
  simulateIntensityCircuit
} from './quantumCircuitModel.js';

export const CIRCUIT_DOCUMENT_VERSION = 1;
export const QUANTUM_SOLITON_SIMULATOR_IDS = Object.freeze([
  'quantumcircuitsim',
  'oamsolitonsim',
  'solitonbuscircuitsim'
]);

export const LEGACY_GATE_OPERATOR_IDS = Object.freeze({
  H: 'hadamard',
  X: 'pauli-x',
  Z: 'pauli-z',
  S: 'phase-s',
  CNOT: 'cnot'
});

const LEGACY_GATE_TYPES_BY_OPERATOR = Object.freeze(
  Object.fromEntries(Object.entries(LEGACY_GATE_OPERATOR_IDS).map(([gate, operator]) => [operator, gate]))
);

function qubitInstructions(gates) {
  return gates.map((gate) => ({
    operator: LEGACY_GATE_OPERATOR_IDS[gate.type],
    legacyType: gate.type,
    controls: gate.type === 'CNOT' ? [gate.control] : [],
    targets: [gate.target],
    parameters: {}
  }));
}

export const INTEGRATED_OPERATOR_CATALOG = Object.freeze(OAM_OPERATOR_OPTIONS.map((operator) => Object.freeze({
  ...operator,
  legacyGateTypes: Object.freeze(Object.keys(LEGACY_GATE_OPERATOR_IDS).filter((gate) => LEGACY_GATE_OPERATOR_IDS[gate] === operator.value))
})));

export function createCircuitSnapshot({
  domain,
  registers,
  instructions,
  inputState,
  outputState,
  measurements,
  metadata = {}
}) {
  if (!['qubit', 'oam-hybrid'].includes(domain)) throw new RangeError(`Unsupported circuit domain: ${domain}`);
  if (!Array.isArray(registers) || registers.length === 0) throw new TypeError('Circuit snapshots require at least one typed register.');
  if (!Array.isArray(instructions)) throw new TypeError('Circuit snapshot instructions must be an array.');
  if (!measurements || typeof measurements !== 'object') throw new TypeError('Circuit snapshots require measurement results.');
  return Object.freeze({
    version: CIRCUIT_DOCUMENT_VERSION,
    domain,
    registers,
    instructions,
    inputState,
    outputState,
    measurements,
    metadata
  });
}

export function createQubitCircuitDocument({ qubitCount, initialState, gates, model = 'ideal', maxSupport }) {
  return {
    version: CIRCUIT_DOCUMENT_VERSION,
    domain: 'qubit',
    registers: [{ id: 'qubits', kind: 'qubit', count: qubitCount, dimension: 2, encoding: 'computational' }],
    instructions: qubitInstructions(gates),
    inputState: initialState,
    metadata: { legacySimulatorId: 'quantumcircuitsim', model, maxSupport }
  };
}

export function createQubitCircuitSnapshot({ qubitCount, initialState, gates, circuit, model = 'ideal', detectorSettings }) {
  return createCircuitSnapshot({
    domain: 'qubit',
    registers: [{ id: 'qubits', kind: 'qubit', count: qubitCount, dimension: 2, encoding: 'computational' }],
    instructions: qubitInstructions(gates),
    inputState: initialState,
    outputState: circuit.sparse
      ? { encoding: 'sparse-state-vector', supportSize: circuit.supportSize, displayedOutcomes: circuit.outcomes }
      : circuit.amplitudes,
    measurements: {
      outcomes: circuit.outcomes,
      totalIntensity: circuit.totalIntensity,
      supportSize: circuit.supportSize ?? circuit.outcomes.length
    },
    metadata: { legacySimulatorId: 'quantumcircuitsim', model, detectorSettings, sparse: Boolean(circuit.sparse) }
  });
}

export function createOamCircuitDocument({ settings, instructions, legacySimulatorId = 'oamsolitonsim' }) {
  const operator = OAM_OPERATOR_OPTIONS.find(({ value }) => value === settings.operator);
  if (!operator) throw new RangeError(`Unknown OAM operator: ${settings.operator}`);
  const input = createOamInputState({
    amplitudeA: settings.amplitudeA,
    amplitudeB: settings.amplitudeB,
    phaseA: settings.phaseA * Math.PI / 180,
    phaseB: settings.phaseB * Math.PI / 180,
    modeA: settings.modeA,
    modeB: settings.modeB
  });
  return {
    version: CIRCUIT_DOCUMENT_VERSION,
    domain: 'oam-hybrid',
    registers: [
      { id: 'dual-rail', kind: 'dual-rail-qubit', count: 1, dimension: 2, encoding: 'rail-a/rail-b' },
      { id: 'oam', kind: 'oam-qudit', count: 1, dimension: settings.quditDimension, encoding: 'orbital-mode' }
    ],
    instructions: instructions ?? [{
      operator: operator.value,
      controls: operator.controls,
      targets: operator.targets,
      parameters: operator.parameter ? { [operator.parameter.name]: settings.angleDegrees, unit: operator.parameter.unit } : {}
    }],
    inputState: { settings, amplitudes: input },
    metadata: { legacySimulatorId, operatorLabel: operator.label, operatorKind: operator.matrixKind }
  };
}

export function createOamCircuitSnapshot({ settings, input, output, measurement, instructions, legacySimulatorId = 'oamsolitonsim' }) {
  const operator = OAM_OPERATOR_OPTIONS.find(({ value }) => value === settings.operator);
  if (!operator) throw new RangeError(`Unknown OAM operator: ${settings.operator}`);
  return createCircuitSnapshot({
    domain: 'oam-hybrid',
    registers: [
      { id: 'dual-rail', kind: 'dual-rail-qubit', count: 1, dimension: 2, encoding: 'rail-a/rail-b' },
      { id: 'oam', kind: 'oam-qudit', count: 1, dimension: settings.quditDimension, encoding: 'orbital-mode' }
    ],
    instructions: instructions ?? [{
      operator: operator.value,
      controls: operator.controls,
      targets: operator.targets,
      parameters: operator.parameter ? { [operator.parameter.name]: settings.angleDegrees, unit: operator.parameter.unit } : {}
    }],
    inputState: { settings, amplitudes: input },
    outputState: { amplitudes: output },
    measurements: {
      totalIntensity: measurement.totalIntensity,
      railProbabilities: measurement.railProbabilities,
      modeProbabilities: measurement.modeProbabilities
    },
    metadata: { legacySimulatorId, operatorLabel: operator.label, operatorKind: operator.matrixKind }
  });
}

export function simulateCircuitDocument(document) {
  if (!document || document.version !== CIRCUIT_DOCUMENT_VERSION || !Array.isArray(document.instructions) || !Array.isArray(document.registers)) {
    throw new TypeError('A supported, versioned circuit document is required.');
  }

  if (document.domain === 'qubit') {
    const register = document.registers.find(({ kind }) => kind === 'qubit');
    if (!register || !Number.isInteger(register.count)) throw new TypeError('A qubit circuit requires a sized qubit register.');
    const gates = document.instructions.map((instruction) => {
      const type = instruction.legacyType ?? LEGACY_GATE_TYPES_BY_OPERATOR[instruction.operator];
      if (!type) throw new RangeError(`No qubit-gate adapter exists for ${instruction.operator}.`);
      return {
        type,
        target: instruction.targets?.[0],
        ...(type === 'CNOT' ? { control: instruction.controls?.[0] } : {})
      };
    });
    const circuitInput = {
      qubitCount: register.count,
      initialState: document.inputState,
      gates
    };
    const circuit = document.metadata?.model === 'rust-fast-circuit'
      ? simulateSparseIntensityCircuit({ ...circuitInput, maximumSupport: document.metadata.maxSupport })
      : simulateIntensityCircuit(circuitInput);
    const snapshot = createQubitCircuitSnapshot({
      qubitCount: register.count,
      initialState: document.inputState,
      gates,
      circuit,
      model: document.metadata?.model ?? 'ideal'
    });
    return {
      ...snapshot,
      amplitudes: circuit.amplitudes,
      outcomes: circuit.outcomes,
      totalIntensity: circuit.totalIntensity,
      ...(circuit.sparse ? {
        measurementOutcomes: circuit.measurementOutcomes,
        supportSize: circuit.supportSize,
        sparse: true
      } : {})
    };
  }

  if (document.domain === 'oam-hybrid') {
    const oamRegister = document.registers.find(({ kind }) => kind === 'oam-qudit');
    const dualRail = document.registers.find(({ kind }) => kind === 'dual-rail-qubit');
    if (!oamRegister || !dualRail || !Number.isInteger(oamRegister.dimension) || oamRegister.dimension < 2 || oamRegister.dimension > OAM_MODES.length) {
      throw new RangeError('An OAM-hybrid circuit requires one dual-rail qubit and an OAM qudit of dimension 2–7.');
    }
    const initial = document.inputState?.settings;
    if (!initial) throw new TypeError('An OAM-hybrid circuit requires its input-state settings.');
    const input = createOamInputState({
      ...initial,
      phaseA: Number(initial.phaseA) * Math.PI / 180,
      phaseB: Number(initial.phaseB) * Math.PI / 180
    });
    let output = input;
    for (const instruction of document.instructions) {
      const parameterValue = Object.values(instruction.parameters ?? {}).find((value) => typeof value === 'number');
      const angleRadians = Number.isFinite(parameterValue) ? parameterValue * Math.PI / 180 : Math.PI / 4;
      output = applyOamOperator(output, {
        operator: instruction.operator,
        angleRadians,
        quditDimension: oamRegister.dimension
      });
    }
    const measurement = measureOamState(output);
    const snapshot = createOamCircuitSnapshot({
      settings: { ...initial, operator: document.instructions.at(-1)?.operator ?? 'identity', quditDimension: oamRegister.dimension },
      input,
      output,
      measurement,
      instructions: document.instructions,
      legacySimulatorId: document.metadata?.legacySimulatorId ?? 'oamsolitonsim'
    });
    const outcomes = output.flatMap((railAmplitudes, modeIndex) => railAmplitudes.map((amplitude, rail) => ({
      state: `${rail === 0 ? 'A' : 'B'}, ℓ=${OAM_MODES[modeIndex]}`,
      amplitude: { real: amplitude.re, imaginary: amplitude.im },
      intensity: amplitude.re ** 2 + amplitude.im ** 2
    })));
    return {
      ...snapshot,
      amplitudes: outcomes.map(({ amplitude }) => amplitude),
      outcomes,
      totalIntensity: measurement.totalIntensity
    };
  }

  throw new RangeError(`Unsupported circuit domain: ${document.domain}`);
}

export function createSolitonBusReadoutHandoff(circuitSnapshot, busSnapshot) {
  if (!circuitSnapshot) return null;
  if (circuitSnapshot.version !== CIRCUIT_DOCUMENT_VERSION || !busSnapshot || !busSnapshot.backend) {
    throw new TypeError('A current circuit snapshot and a valid soliton-bus result are required.');
  }
  return Object.freeze({
    status: 'readout-payload',
    stageId: 'readout',
    sourceDomain: circuitSnapshot.domain,
    instructionCount: circuitSnapshot.instructions.length,
    measurements: circuitSnapshot.measurements,
    busBackend: busSnapshot.backend,
    physicalCouplingApplied: false
  });
}
