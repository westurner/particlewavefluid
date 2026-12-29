import { Fragment, useEffect, useMemo, useState } from 'react';
import { NumericParamControl, ParamSelect } from './lib/ParamControls.jsx';
import { SimulatorBase } from './lib/SimulatorBase.jsx';
import { useSignalsSimulator } from './lib/SignalsBackendControl.jsx';
import { createOamCircuitDocument, createQubitCircuitDocument, createQubitCircuitSnapshot, simulateCircuitDocument } from './quantumSolitonIntegrationModel.js';
import { getActiveOamModes, OAM_MODES, OAM_OPERATOR_OPTIONS, QUDIT_DIMENSIONS } from './oamSolitonModel.js';
import { DEFAULT_OAM_OPERATOR_SETTINGS } from './solitonBusCircuitModel.js';
import {
  compareQuantumCircuitModels,
  DEFAULT_CLASSICAL_INTENSITY_SETTINGS,
  LONGITUDINAL_FIELD_MODE_OPTIONS,
  normalizeClassicalIntensitySettings,
  optimizeClassicalIntensitySettings,
  QUANTUM_CIRCUIT_COMPARISON_MODELS,
  QUANTUM_CIRCUIT_GATES,
  QUANTUM_CIRCUIT_MODELS,
  sampleIntensityMeasurement,
  simulateClassicalIntensityDetector
} from './quantumCircuitModel.js';

const BELL_GATES = [{ type: 'H', target: 0 }, { type: 'CNOT', control: 0, target: 1 }];
const INTERFERENCE_GATES = [{ type: 'H', target: 0 }, { type: 'S', target: 0 }, { type: 'H', target: 0 }];
const DETECTOR_PARAMETER_LABELS = { wavelength: 'Wavelength', railSpacing: 'Basis rail spacing', detectorDistance: 'Detector distance', portWidth: 'Output port width', beamPhaseShift: 'Beam phase shift', coreIndex: 'Core refractive index', effectiveIndex: 'Effective index', plasmaFrequencyRatio: 'Plasma frequency ratio', thermalSpeedRatio: 'Thermal speed ratio' };
const FIELD_MODE_LABELS = Object.fromEntries(LONGITUDINAL_FIELD_MODE_OPTIONS.map(({ value, label }) => [value, label]));
const LEGACY_GATE_TYPES_BY_OPERATOR = Object.freeze({ hadamard: 'H', 'pauli-x': 'X', 'pauli-z': 'Z', 'phase-s': 'S', cnot: 'CNOT' });

function basisStateOptions(qubitCount) {
  return Array.from({ length: 1 << qubitCount }, (_, index) => {
    const value = index.toString(2).padStart(qubitCount, '0');
    return { value, label: `|${value}⟩` };
  });
}

function formatAmplitude({ real, imaginary }) {
  const sign = imaginary < 0 ? '-' : '+';
  return `${real.toFixed(3)} ${sign} ${Math.abs(imaginary).toFixed(3)}i`;
}

function qubitGatesFromSnapshot(snapshot) {
  return snapshot.instructions.map(({ legacyType, operator, controls, targets }) => ({
    type: legacyType ?? LEGACY_GATE_TYPES_BY_OPERATOR[operator],
    target: targets[0],
    ...(operator === 'cnot' ? { control: controls[0] } : {})
  }));
}

function oamGatesFromSnapshot(snapshot) {
  return snapshot.instructions.map(({ operator, parameters }) => {
    const operatorDefinition = OAM_OPERATOR_OPTIONS.find(({ value }) => value === operator);
    const angleDegrees = operatorDefinition?.parameter
      ? parameters?.[operatorDefinition.parameter.name]
      : undefined;
    return { type: operator, ...(Number.isFinite(angleDegrees) ? { angleDegrees } : {}) };
  });
}

function oamInstructionsFromGates(gates, settings) {
  return gates.map(({ type, angleDegrees }) => {
    const operator = OAM_OPERATOR_OPTIONS.find(({ value }) => value === type);
    if (!operator) throw new RangeError(`Unknown OAM operator gate: ${type}`);
    return {
      operator: operator.value,
      controls: operator.controls,
      targets: operator.targets,
      parameters: operator.parameter
        ? { [operator.parameter.name]: angleDegrees ?? settings.angleDegrees, unit: operator.parameter.unit }
        : {}
    };
  });
}

function CircuitDiagram({ qubitCount, gates, onRemoveGate }) {
  const columns = Math.max(gates.length, 1);
  const gridStyle = { gridTemplateColumns: `64px repeat(${columns}, 66px)`, gridTemplateRows: `34px repeat(${qubitCount}, 62px)` };
  return <div className="qc-circuit-scroll">
    <div className="qc-circuit-grid" style={gridStyle} role="group" aria-label={`${qubitCount}-qubit gate circuit with ${gates.length} gates`}>
      <span className="qc-grid-corner">INPUT</span>
      {gates.length ? gates.map((gate, gateIndex) => <div className="qc-gate-heading" key={`heading-${gateIndex}`}>
        <span>{gate.type}</span>
        <button type="button" aria-label={`Remove gate ${gateIndex + 1}`} title="Remove gate" onClick={() => onRemoveGate(gateIndex)}>×</button>
      </div>) : <span className="qc-empty-heading">OUTPUT</span>}
      {Array.from({ length: qubitCount }, (_, qubit) => <Fragment key={`wire-${qubit}`}>
        <strong className="qc-wire-label">Q{qubit}</strong>
        {gates.length ? gates.map((gate, gateIndex) => <div className="qc-gate-cell" key={`${gateIndex}-${qubit}`}>
          <span className="qc-wire-line" />
          {gate.type === 'CNOT' && gate.control === qubit && <span className="qc-control-dot" />}
          {gate.type === 'CNOT' && gate.target === qubit && <span className="qc-target-node">+</span>}
          {gate.type !== 'CNOT' && gate.target === qubit && <span className="qc-single-node">{gate.type}</span>}
          {gate.type === 'CNOT' && gate.control !== qubit && gate.target !== qubit && <span className="qc-wire-line qc-wire-spacer" />}
        </div>) : <div className="qc-gate-cell" key={`empty-${qubit}`}><span className="qc-wire-line" /></div>}
      </Fragment>)}
      {gates.map((gate, gateIndex) => gate.type === 'CNOT' && <span
        className="qc-cnot-connector"
        key={`connector-${gateIndex}`}
        style={{
          left: 97 + gateIndex * 66,
          top: 65 + Math.min(gate.control, gate.target) * 62,
          height: Math.abs(gate.control - gate.target) * 62
        }}
      />)}
    </div>
  </div>;
}

function HybridCircuitDiagram({ gates, onRemoveGate }) {
  return <div className="qc-hybrid-circuit" role="group" aria-label={`Dual-rail and OAM circuit with ${gates.length} gates`}>
    <div className="qc-hybrid-registers"><span>DUAL-RAIL QUBIT</span><span>OAM QUDIT</span></div>
    <div className="qc-hybrid-gates">
      {gates.length
        ? gates.map((gate, index) => {
          const operator = OAM_OPERATOR_OPTIONS.find(({ value }) => value === gate.type);
          return <div className="qc-hybrid-gate" key={`${gate.type}-${index}`}>
            <strong>{operator?.shortName ?? gate.type}</strong>
            <span>{operator?.label ?? gate.type}</span>
            {gate.angleDegrees !== undefined && <small>{gate.angleDegrees}°</small>}
            <button type="button" aria-label={`Remove gate ${index + 1}`} onClick={() => onRemoveGate(index)}>×</button>
          </div>;
        })
        : <span className="qc-empty-heading">OUTPUT</span>}
    </div>
  </div>;
}

function IntensityReadout({ circuit, shotCounts, modelLabel, showFieldMode = false }) {
  return <section className="qc-intensity-section" aria-label="Measurement intensities">
    <div className="qc-section-heading"><span>{modelLabel}</span><strong>ΣI {circuit.totalIntensity.toFixed(3)}</strong></div>
    {showFieldMode && <small className="qc-field-mode-readout" data-field-mode={circuit.detectorSettings.fieldMode} data-longitudinal-fraction={circuit.longitudinalFraction}>
      {FIELD_MODE_LABELS[circuit.detectorSettings.fieldMode]} · longitudinal E {(circuit.longitudinalFraction * 100).toFixed(1)}%
    </small>}
    {circuit.sparse && <small className="qc-sparse-summary" role="status">Sparse support: {circuit.supportSize.toLocaleString()} states. Showing the {circuit.outcomes.length} highest-intensity outcomes; shots sample the full sparse state.</small>}
    <div className="qc-intensity-list">
      {circuit.outcomes.map(({ state, amplitude, intensity }) => {
        const probability = intensity / circuit.totalIntensity;
        const shots = shotCounts[state] ?? 0;
        const totalShots = Object.values(shotCounts).reduce((sum, count) => sum + count, 0);
        return <div className="qc-intensity-row" key={state}>
          <strong className="qc-ket">|{state}⟩</strong>
          <div className="qc-intensity-track" role="img" aria-label={`Intensity for state ${state}: ${(probability * 100).toFixed(1)} percent`}>
            <span style={{ width: `${Math.max(0, Math.min(100, probability * 100))}%` }} />
          </div>
          <small className="qc-shot-count" aria-hidden={totalShots === 0 || undefined}>{totalShots > 0 ? `${shots} / ${totalShots} samples` : ''}</small>
          <strong className="qc-probability">{(probability * 100).toFixed(1)}%</strong>
          <code>{formatAmplitude(amplitude)}</code>
        </div>;
      })}
    </div>
  </section>;
}

export default function QuantumCircuitSim({ onBack, onCircuitSnapshotChange, initialCircuitSnapshot }) {
  const signalsSimulator = useSignalsSimulator();
  const rustFastCircuitRunner = signalsSimulator?.adapter.runRustFastCircuitCircuit;
  const initialQubitSnapshot = initialCircuitSnapshot?.domain === 'qubit' ? initialCircuitSnapshot : null;
  const initialOamSnapshot = initialCircuitSnapshot?.domain === 'oam-hybrid' ? initialCircuitSnapshot : null;
  const initialCircuitDomain = initialOamSnapshot ? 'oam-hybrid' : 'qubit';
  const initialSimulationModel = initialQubitSnapshot?.metadata.model ?? 'ideal';
  const initialModelLimits = QUANTUM_CIRCUIT_MODELS.find(({ value }) => value === initialSimulationModel) ?? QUANTUM_CIRCUIT_MODELS[0];
  const initialQubitCount = Math.min(
    initialModelLimits.max_qubits,
    initialQubitSnapshot?.registers.find(({ kind }) => kind === 'qubit')?.count ?? 2
  );
  const [qubitCount, setQubitCount] = useState(initialQubitCount);
  const [initialState, setInitialState] = useState(initialQubitSnapshot?.inputState ?? '00');
  const [circuitDomain, setCircuitDomain] = useState(initialCircuitDomain);
  const [gateSequences, setGateSequences] = useState(() => ({
    qubit: initialQubitSnapshot ? qubitGatesFromSnapshot(initialQubitSnapshot) : BELL_GATES,
    'oam-hybrid': initialOamSnapshot
      ? oamGatesFromSnapshot(initialOamSnapshot)
      : [{ type: DEFAULT_OAM_OPERATOR_SETTINGS.operator, angleDegrees: DEFAULT_OAM_OPERATOR_SETTINGS.angleDegrees }]
  }));
  const gates = gateSequences[circuitDomain];
  const setGates = (update) => setGateSequences((current) => ({
    ...current,
    [circuitDomain]: typeof update === 'function' ? update(current[circuitDomain]) : update
  }));
  const [gateTypes, setGateTypes] = useState({
    qubit: 'H',
    'oam-hybrid': initialOamSnapshot?.instructions.at(-1)?.operator ?? DEFAULT_OAM_OPERATOR_SETTINGS.operator
  });
  const gateType = gateTypes[circuitDomain];
  const setGateType = (type) => setGateTypes((current) => ({ ...current, [circuitDomain]: type }));
  const [oamSettings, setOamSettings] = useState(() => ({
    ...DEFAULT_OAM_OPERATOR_SETTINGS,
    ...(initialOamSnapshot?.inputState?.settings ?? {})
  }));
  const [targetQubit, setTargetQubit] = useState(initialQubitCount > 1 ? 1 : 0);
  const [controlQubit, setControlQubit] = useState(0);
  const [gateError, setGateError] = useState('');
  const [shotCounts, setShotCounts] = useState({});
  const [lastMeasurement, setLastMeasurement] = useState(null);
  const [panelVisible, setPanelVisible] = useState(true);
  const [simulationModel, setSimulationModel] = useState(initialCircuitDomain === 'qubit' ? initialSimulationModel : 'ideal');
  const [comparisonEnabled, setComparisonEnabled] = useState(false);
  const [comparisonReference, setComparisonReference] = useState('ideal');
  const [comparisonCandidate, setComparisonCandidate] = useState('classical-detector');
  const [detectorSettings, setDetectorSettings] = useState(() => ({
    ...DEFAULT_CLASSICAL_INTENSITY_SETTINGS,
    ...(initialQubitSnapshot?.metadata.detectorSettings ?? {})
  }));
  const [optimizationResult, setOptimizationResult] = useState(null);
  const [optimizationProgress, setOptimizationProgress] = useState(null);
  const [optimizationError, setOptimizationError] = useState('');
  const selectedModelLimits = QUANTUM_CIRCUIT_MODELS.find(({ value }) => value === simulationModel) ?? QUANTUM_CIRCUIT_MODELS[0];
  const oamInstructions = useMemo(() => circuitDomain === 'oam-hybrid'
    ? oamInstructionsFromGates(gates, oamSettings)
    : [], [circuitDomain, gates, oamSettings]);
  const idealCircuit = useMemo(() => {
    if (circuitDomain === 'oam-hybrid') {
      return simulateCircuitDocument(createOamCircuitDocument({
        settings: {
          ...oamSettings,
          operator: oamInstructions.at(-1)?.operator ?? oamSettings.operator
        },
        instructions: oamInstructions,
        legacySimulatorId: 'quantumcircuitsim'
      }));
    }
    return qubitCount <= 2
      ? simulateCircuitDocument(createQubitCircuitDocument({ qubitCount, initialState, gates }))
      : null;
  }, [circuitDomain, gates, initialState, oamInstructions, oamSettings, qubitCount]);
  const rustCircuitResult = useMemo(() => {
    if (circuitDomain !== 'qubit' || (qubitCount > 2 && simulationModel !== 'rust-fast-circuit')) return { circuit: null, error: null };
    try {
      return {
        circuit: simulateCircuitDocument(createQubitCircuitDocument({
          qubitCount,
          initialState,
          gates,
          model: 'rust-fast-circuit',
          maxSupport: selectedModelLimits.max_support
        }), { rustFastCircuitRunner }),
        error: null
      };
    } catch (error) {
      return { circuit: null, error: error instanceof Error ? error.message : String(error) };
    }
  }, [circuitDomain, gates, initialState, qubitCount, rustFastCircuitRunner, selectedModelLimits.max_support, simulationModel]);
  const rustCircuit = rustCircuitResult.circuit;
  const detectorCircuit = useMemo(() => circuitDomain === 'qubit' && idealCircuit
    ? simulateClassicalIntensityDetector(idealCircuit, detectorSettings)
    : null, [circuitDomain, detectorSettings, idealCircuit]);
  const circuitError = simulationModel === 'rust-fast-circuit' ? rustCircuitResult.error : null;
  const circuit = circuitDomain === 'oam-hybrid'
    ? idealCircuit
    : circuitError
    ? null
    : simulationModel === 'classical-detector'
      ? detectorCircuit
      : simulationModel === 'rust-fast-circuit'
        ? rustCircuit
        : idealCircuit;
  useEffect(() => {
    if (!circuit) return;
    onCircuitSnapshotChange?.(circuitDomain === 'oam-hybrid'
      ? circuit
      : createQubitCircuitSnapshot({
        qubitCount,
        initialState,
        gates,
        circuit,
        model: simulationModel,
        detectorSettings
      }));
  }, [circuit, circuitDomain, detectorSettings, gates, initialState, onCircuitSnapshotChange, qubitCount, simulationModel]);
  const modelOutputs = {
    ...(idealCircuit ? { ideal: idealCircuit } : {}),
    ...(circuitDomain === 'qubit' && detectorCircuit ? { 'classical-detector': detectorCircuit } : {}),
    ...(circuitDomain === 'qubit' && rustCircuit ? { 'rust-fast-circuit': rustCircuit } : {})
  };
  const comparisonSummary = useMemo(() => {
    const reference = modelOutputs[comparisonReference];
    const candidate = modelOutputs[comparisonCandidate];
    return comparisonEnabled && reference && candidate
      ? compareQuantumCircuitModels(reference, candidate)
      : null;
  }, [comparisonCandidate, comparisonEnabled, comparisonReference, idealCircuit, detectorCircuit, rustCircuit]);
  const detectorInputSignature = JSON.stringify({ qubitCount, initialState, gates, detectorSettings });
  const optimizationIsStale = Boolean(optimizationResult && optimizationResult.inputSignature !== detectorInputSignature);
  const qubitOptions = Array.from({ length: qubitCount }, (_, qubit) => ({ value: qubit, label: `Qubit ${qubit}` }));
  const qubitCountOptions = Array.from({ length: selectedModelLimits.max_qubits }, (_, index) => ({
    value: index + 1,
    label: `${index + 1} ${index === 0 ? 'qubit' : 'qubits'}`
  }));
  const oamOperator = OAM_OPERATOR_OPTIONS.find(({ value }) => value === gateType);
  const availableGates = QUANTUM_CIRCUIT_GATES.filter(({ domain, id }) => domain === circuitDomain && (id !== 'CNOT' || qubitCount > 1))
    .map(({ id, label }) => ({ value: id, label: `${id} / ${label}` }));

  const clearMeasurements = () => {
    setShotCounts({});
    setLastMeasurement(null);
  };
  const updateDetectorSettings = (parameter, value) => {
    setDetectorSettings((current) => normalizeClassicalIntensitySettings({ ...current, [parameter]: value }));
    clearMeasurements();
  };
  const setWidth = (nextCount) => {
    setQubitCount(nextCount);
    setInitialState('0'.repeat(nextCount));
    setGates([]);
    setGateType('H');
    setControlQubit(0);
    setTargetQubit(nextCount > 1 ? 1 : 0);
    setGateError('');
    setComparisonEnabled(false);
    clearMeasurements();
  };
  const loadCircuit = (nextGates, nextQubitCount = 2) => {
    setQubitCount(nextQubitCount);
    setInitialState('0'.repeat(nextQubitCount));
    setGates(nextGates);
    setGateType('H');
    setTargetQubit(nextQubitCount > 1 ? 1 : 0);
    setControlQubit(0);
    setGateError('');
    clearMeasurements();
  };
  const appendGate = () => {
    if (circuitDomain === 'oam-hybrid') {
      const operator = OAM_OPERATOR_OPTIONS.find(({ value }) => value === gateType);
      if (!operator) {
        setGateError(`Unknown OAM operator: ${gateType}`);
        return;
      }
      setGates((current) => [...current, {
        type: gateType,
        ...(operator.parameter ? { angleDegrees: oamSettings.angleDegrees } : {})
      }]);
    } else if (gateType === 'CNOT') {
      if (controlQubit === targetQubit) {
        setGateError('CNOT control and target must be different qubits.');
        return;
      }
      setGates((current) => [...current, { type: gateType, control: controlQubit, target: targetQubit }]);
    } else {
      setGates((current) => [...current, { type: gateType, target: targetQubit }]);
    }
    setGateError('');
    clearMeasurements();
  };
  const removeGate = (gateIndex) => {
    setGates((current) => current.filter((_, index) => index !== gateIndex));
    clearMeasurements();
  };
  const measureShots = (count) => {
    const nextCounts = { ...shotCounts };
    let last = null;
    for (let shot = 0; shot < count; shot += 1) {
      last = sampleIntensityMeasurement(circuit);
      nextCounts[last] = (nextCounts[last] ?? 0) + 1;
    }
    setShotCounts(nextCounts);
    setLastMeasurement(last);
  };
  const optimizeDetectorSettings = async () => {
    setOptimizationError('');
    setOptimizationProgress({ completed: 0, total: 0 });
    try {
      const result = await optimizeClassicalIntensitySettings(idealCircuit, detectorSettings, { onProgress: setOptimizationProgress });
      setOptimizationResult({ ...result, inputSignature: detectorInputSignature });
    } catch (error) {
      setOptimizationError(error instanceof Error ? error.message : String(error));
    } finally {
      setOptimizationProgress(null);
    }
  };
  const applyOptimizedSettings = () => {
    if (!optimizationIsStale && optimizationResult) {
      setDetectorSettings(optimizationResult.settings);
      setOptimizationResult((current) => current ? {
        ...current,
        inputSignature: JSON.stringify({ qubitCount, initialState, gates, detectorSettings: current.settings })
      } : current);
      clearMeasurements();
    }
  };
  const changeCircuitDomain = (domain) => {
    setCircuitDomain(domain);
    if (domain === 'oam-hybrid') {
      setSimulationModel('ideal');
      setComparisonEnabled(false);
    }
    setGateError('');
    clearMeasurements();
  };
  const updateOamSetting = (key, value) => {
    if (key === 'quditDimension') {
      const activeModes = getActiveOamModes(value);
      const nearestMode = (currentMode) => activeModes.reduce((nearest, mode) => Math.abs(mode - currentMode) < Math.abs(nearest - currentMode) ? mode : nearest, activeModes[0]);
      setOamSettings((current) => ({
        ...current,
        quditDimension: value,
        modeA: activeModes.includes(current.modeA) ? current.modeA : nearestMode(current.modeA),
        modeB: activeModes.includes(current.modeB) ? current.modeB : nearestMode(current.modeB)
      }));
    } else {
      setOamSettings((current) => ({ ...current, [key]: value }));
    }
    clearMeasurements();
  };
  const selectGateType = (value) => {
    setGateType(value);
    if (circuitDomain === 'oam-hybrid') {
      const operator = OAM_OPERATOR_OPTIONS.find(({ value: operatorId }) => operatorId === value);
      if (operator && oamSettings.quditDimension < operator.minimumQuditDimension) {
        updateOamSetting('quditDimension', operator.minimumQuditDimension);
      }
    }
  };

  return <SimulatorBase
    mode="non-3d"
    className="signal-app quantum-circuit-app"
    headerClassName="signal-topbar"
    brandClassName="signal-brand"
    mark="Q / I"
    markClassName="signal-mark"
    title="INTENSITY CIRCUIT LAB"
    subtitle="Qubit and hybrid OAM gate experiments"
    actions={<button type="button" onClick={() => setPanelVisible((visible) => !visible)}>{panelVisible ? 'Hide controls' : 'Show controls'}</button>}
    onHome={onBack}
  >
    <main className="signal-workbench qc-workbench">
      <div className="signal-heading qc-heading">
        <span>STATE VECTOR / BORN-RULE READOUT</span>
        <h1>Build a circuit. Read its intensity.</h1>
        <p>{circuitDomain === 'qubit'
          ? 'Complex amplitudes carry phase through each gate; displayed intensity is |amplitude|². Standard state-vector and detector models are limited to one or two qubits; RustFast sparse mode supports up to 28.'
          : 'Compose the 21 dual-rail/OAM operators on a hybrid qubit–qudit register. Outcomes preserve complex rail and orbital-mode amplitudes; this is not a device-level optical solver.'}</p>
      </div>
      <section className="qc-circuit-section">
        <div className="qc-section-heading"><span>CIRCUIT</span><strong>{gates.length} {gates.length === 1 ? 'gate' : 'gates'}</strong></div>
        {circuitDomain === 'qubit'
          ? <CircuitDiagram qubitCount={qubitCount} gates={gates} onRemoveGate={removeGate} />
          : <HybridCircuitDiagram gates={gates} onRemoveGate={removeGate} />}
      </section>
      <div className="qc-output-grid">
        {circuit
          ? <IntensityReadout
            circuit={circuit}
            shotCounts={shotCounts}
            modelLabel={circuitDomain === 'oam-hybrid' ? 'OAM / HYBRID STATE-VECTOR INTENSITY' : simulationModel === 'rust-fast-circuit' ? circuit.backend === 'signals-simultr-wasm' ? 'RUST-FAST CIRCUIT (SIGNALS WASM)' : 'RUST-FAST SPARSE CIRCUIT (JS FALLBACK)' : simulationModel === 'ideal' ? 'IDEAL STATE-VECTOR INTENSITY' : 'CLASSICAL DETECTOR INTENSITY'}
            showFieldMode={circuitDomain === 'qubit' && simulationModel === 'classical-detector'}
          />
          : <section className="qc-circuit-error" role="alert">Circuit simulation failed: {circuitError}</section>}
      </div>
      {comparisonEnabled && comparisonSummary && circuitDomain === 'qubit' && idealCircuit && qubitCount <= 2 && <section className="qc-model-comparison">
        <div className="qc-section-heading"><span>MODEL COMPARISON</span><strong>{comparisonSummary.scorePoints.toFixed(2)}% normalized RMS</strong></div>
        <p>Reference: {QUANTUM_CIRCUIT_MODELS.find(({ value }) => value === comparisonReference)?.label} · Compared: {QUANTUM_CIRCUIT_MODELS.find(({ value }) => value === comparisonCandidate)?.label}</p>
        <div className="qc-comparison-table-wrap"><table className="qc-comparison-table">
          <thead><tr><th>Output</th><th>Reference intensity</th><th>Compared intensity</th><th>Δ probability</th></tr></thead>
          <tbody>{idealCircuit.outcomes.map(({ state }, index) => {
            const referenceIntensity = modelOutputs[comparisonReference].outcomes[index].intensity / modelOutputs[comparisonReference].totalIntensity;
            const candidateIntensity = modelOutputs[comparisonCandidate].outcomes[index].intensity / modelOutputs[comparisonCandidate].totalIntensity;
            return <tr key={state}><th>|{state}⟩</th><td>{(referenceIntensity * 100).toFixed(2)}%</td><td>{(candidateIntensity * 100).toFixed(2)}%</td><td>{((candidateIntensity - referenceIntensity) * 100).toFixed(2)} pp</td></tr>;
          })}</tbody>
        </table></div>
      </section>}
    </main>
    <aside className={`signal-panel qc-panel${panelVisible ? '' : ' is-hidden'}`} aria-label="Circuit controls">
      <div className="signal-panel-heading"><div><span>GATE EDITOR</span><h2>Quantum circuit</h2></div></div>
      <ParamSelect className="signal-select" label="Register system" value={circuitDomain} options={[
        { value: 'qubit', label: 'Qubit register' },
        { value: 'oam-hybrid', label: 'Dual-rail + OAM qudit' }
      ]} onChange={changeCircuitDomain} />
      {circuitDomain === 'qubit' && <>
        <ParamSelect className="signal-select" label="Qubit count" value={qubitCount} options={qubitCountOptions} onChange={setWidth} />
        {qubitCount <= 2
          ? <ParamSelect className="signal-select" label="Initial basis state" value={initialState} options={basisStateOptions(qubitCount)} onChange={(state) => { setInitialState(state); clearMeasurements(); }} />
          : <label className="signal-select qc-initial-state-input"><span>Initial basis state</span><input aria-label="Initial basis state" type="text" inputMode="numeric" maxLength={qubitCount} pattern={`[01]{${qubitCount}}`} value={initialState} onChange={(event) => {
            const nextState = event.target.value;
            if (new RegExp(`^[01]{${qubitCount}}$`).test(nextState)) {
              setInitialState(nextState);
              clearMeasurements();
            }
          }} /></label>}
        <ParamSelect className="signal-select" label="Circuit model" value={simulationModel} options={QUANTUM_CIRCUIT_MODELS} onChange={(model) => {
          const nextModelLimits = QUANTUM_CIRCUIT_MODELS.find(({ value }) => value === model) ?? QUANTUM_CIRCUIT_MODELS[0];
          if (qubitCount > nextModelLimits.max_qubits) setWidth(nextModelLimits.max_qubits);
          setSimulationModel(model);
          clearMeasurements();
        }} />
      </>}
      {circuitDomain === 'oam-hybrid' && <>
        <ParamSelect className="signal-select" label="OAM qudit dimension" value={oamSettings.quditDimension} options={QUDIT_DIMENSIONS.filter((dimension) => dimension >= (oamOperator?.minimumQuditDimension ?? 2)).map((dimension) => ({ value: dimension, label: `${dimension} OAM levels` }))} onChange={(value) => updateOamSetting('quditDimension', value)} />
        <span className="qc-model-note">{oamOperator?.arity ?? 1}-register operation · {(oamOperator?.registers ?? ['dual-rail qubit']).join(' × ')}</span>
        <ParamSelect className="signal-select" label="Input OAM mode A" value={oamSettings.modeA} options={getActiveOamModes(oamSettings.quditDimension).map((mode) => ({ value: mode, label: `ℓ = ${mode}` }))} onChange={(value) => updateOamSetting('modeA', value)} />
        <ParamSelect className="signal-select" label="Input OAM mode B" value={oamSettings.modeB} options={getActiveOamModes(oamSettings.quditDimension).map((mode) => ({ value: mode, label: `ℓ = ${mode}` }))} onChange={(value) => updateOamSetting('modeB', value)} />
        <div className="qc-oam-input-pair">
          {[
            ['amplitudeA', 'Amplitude A', 0, 1, 0.05],
            ['amplitudeB', 'Amplitude B', 0, 1, 0.05],
            ['phaseA', 'Phase A (°)', -180, 180, 5],
            ['phaseB', 'Phase B (°)', -180, 180, 5]
          ].map(([key, label, minimum, maximum, step]) => <label key={key}>
            <span>{label}: {oamSettings[key]}</span>
            <input type="range" min={minimum} max={maximum} step={step} value={oamSettings[key]} onChange={(event) => updateOamSetting(key, Number(event.target.value))} />
          </label>)}
        </div>
        {oamOperator?.parameter && <NumericParamControl className="qc-parameter" label={`${oamOperator.parameter.name} (${oamOperator.parameter.symbol})`} value={oamSettings.angleDegrees} min={oamOperator.parameter.min} max={oamOperator.parameter.max} step={1} suffix="°" onChange={(value) => updateOamSetting('angleDegrees', value)} />}
        <p className="qc-model-note">Hybrid mode uses the shared OAM operator engine; device-level noise and loss are not inferred.</p>
      </>}
      {circuitDomain === 'qubit' && comparisonEnabled && <>
        <ParamSelect className="signal-select" label="Comparison reference" value={comparisonReference} options={QUANTUM_CIRCUIT_COMPARISON_MODELS} onChange={setComparisonReference} />
        <ParamSelect className="signal-select" label="Compared model" value={comparisonCandidate} options={QUANTUM_CIRCUIT_COMPARISON_MODELS} onChange={setComparisonCandidate} />
      </>}
      {circuitDomain === 'qubit' && <div className="qc-preset-row" aria-label="Circuit examples">
        <button type="button" onClick={() => loadCircuit(BELL_GATES)}>Bell pair</button>
        <button type="button" onClick={() => loadCircuit(INTERFERENCE_GATES, 1)}>Phase interference</button>
      </div>}
      <section className="qc-measurement-section" aria-label="Circuit measurement">
        <div className="qc-section-heading"><span>MEASUREMENT</span><strong>{lastMeasurement ? `|${lastMeasurement}⟩` : 'NO SHOT'}</strong></div>
        <p>Sample the circuit outcome using the quantum circuit simulator</p>
        <div className="qc-measurement-actions"><button type="button" disabled={!circuit} onClick={() => measureShots(1)}>Measure 1 time</button><button type="button" disabled={!circuit} onClick={() => measureShots(100)}>Measure 100 times</button></div>
        {lastMeasurement && <div className="qc-last-shot" role="status">Last result <strong>|{lastMeasurement}⟩</strong></div>}
        {Object.keys(shotCounts).length > 0 && <button className="qc-clear-shots" type="button" onClick={clearMeasurements}>Clear measurements</button>}
      </section>
      <details className="qc-gate-editor" open>
        <summary>Append a gate</summary>
        <ParamSelect className="signal-select" label="Gate" value={gateType} options={availableGates} onChange={selectGateType} />
        {circuitDomain === 'qubit' && gateType === 'CNOT'
          ? <>
            <ParamSelect className="signal-select" label="Control qubit" value={controlQubit} options={qubitOptions.filter(({ value }) => value !== targetQubit)} onChange={(value) => setControlQubit(value)} />
            <ParamSelect className="signal-select" label="Target qubit" value={targetQubit} options={qubitOptions.filter(({ value }) => value !== controlQubit)} onChange={(value) => setTargetQubit(value)} />
          </>
          : circuitDomain === 'qubit' && <ParamSelect className="signal-select" label="Target qubit" value={targetQubit} options={qubitOptions} onChange={setTargetQubit} />}
        {circuitDomain === 'oam-hybrid' && <span className="qc-model-note">{oamOperator?.controls.length ? `Controls: ${oamOperator.controls.join('; ')}` : 'No control register'} · Targets: {(oamOperator?.targets ?? []).join('; ')}</span>}
        {gateError && <p className="qc-optimization-error" role="alert">{gateError}</p>}
        <button className="qc-append-gate" type="button" onClick={appendGate}>Append {gateType}</button>
      </details>
      <details className="qc-gate-key">
        <summary>Gate actions</summary>
        {availableGates.map(({ value, label }) => <div className="qc-gate-description" key={value}><strong>{value}</strong><span>{label}</span></div>)}
        <button className="qc-reset-circuit" type="button" onClick={() => { setGates([]); clearMeasurements(); }}>Clear circuit</button>
      </details>

      <details className="qc-TODO-TODO">
        <summary>Circuit simulator</summary>
                <label className="signal-toggle qc-comparison-toggle"><input type="checkbox" checked={comparisonEnabled} disabled={qubitCount > 2 || !idealCircuit || !detectorCircuit} onChange={(event) => setComparisonEnabled(event.target.checked)} /><span>Compare circuit models</span></label>
        {qubitCount > 2 && <p className="qc-model-note">Model comparison requires a dense basis readout and is available for 1–2 qubits only.</p>}
      </details>
      {circuitDomain === 'qubit' && (simulationModel === 'classical-detector' || comparisonEnabled) && <details className="qc-detector-settings" open>
        <summary>Wave detector parameters</summary>
        <p className="qc-model-note">Basis-state amplitudes become coherent rail emitters; the Wave lab Classical-intensity detector samples and integrates their propagated electric-field intensity through finite output ports. Port gaps reduce cross-talk. Optimization fits this circuit, not a universal gate model.</p>
        <ParamSelect className="signal-select" label="Field polarization model" value={detectorSettings.fieldMode} options={LONGITUDINAL_FIELD_MODE_OPTIONS} onChange={(fieldMode) => updateDetectorSettings('fieldMode', fieldMode)} />
        <NumericParamControl className="qc-parameter" label="Wavelength" value={detectorSettings.wavelength} min={0.25} max={6} step={0.05} suffix=" λ" onChange={(value) => updateDetectorSettings('wavelength', value)} />
        <NumericParamControl className="qc-parameter" label="Basis rail spacing" value={detectorSettings.railSpacing} min={0.4} max={4} step={0.05} suffix=" u" onChange={(value) => updateDetectorSettings('railSpacing', value)} />
        <NumericParamControl className="qc-parameter" label="Detector distance" value={detectorSettings.detectorDistance} min={0.5} max={10} step={0.1} suffix=" u" onChange={(value) => updateDetectorSettings('detectorDistance', value)} />
        <NumericParamControl className="qc-parameter" label="Output port width" value={detectorSettings.portWidth} min={0.1} max={4} step={0.05} suffix=" u" onChange={(value) => updateDetectorSettings('portWidth', value)} />
        <NumericParamControl className="qc-parameter" label="Relative beam phase" value={detectorSettings.beamPhaseShift} min={-Math.PI} max={Math.PI} step={0.05} suffix=" rad" onChange={(value) => updateDetectorSettings('beamPhaseShift', value)} />
        {detectorSettings.fieldMode === 'dielectric-guided' && <>
          <NumericParamControl className="qc-parameter" label="Core refractive index" value={detectorSettings.coreIndex} min={1.01} max={4} step={0.01} onChange={(value) => updateDetectorSettings('coreIndex', value)} />
          <NumericParamControl className="qc-parameter" label="Effective guided index" value={detectorSettings.effectiveIndex} min={1} max={detectorSettings.coreIndex} step={0.01} onChange={(value) => updateDetectorSettings('effectiveIndex', value)} />
          <p className="qc-model-note">The longitudinal share is derived from the guided propagation ratio: √(1 − (n_eff / n_core)²). This is a scalar mode proxy, not a solved waveguide boundary-value mode.</p>
        </>}
        {detectorSettings.fieldMode === 'plasma-longitudinal' && <>
          <NumericParamControl className="qc-parameter" label="Plasma frequency ratio ωp/ω₀" value={detectorSettings.plasmaFrequencyRatio} min={0.05} max={2} step={0.01} onChange={(value) => updateDetectorSettings('plasmaFrequencyRatio', value)} />
          <NumericParamControl className="qc-parameter" label="Thermal speed ratio vth/c" value={detectorSettings.thermalSpeedRatio} min={0} max={0.3} step={0.005} onChange={(value) => updateDetectorSettings('thermalSpeedRatio', value)} />
          <p className="qc-model-note">Uses a simplified warm Langmuir dispersion relation, ω² = ωp² + 3k²vth²; the electric field is parallel to the propagation ray.</p>
        </>}
        <button className="qc-optimize" type="button" disabled={optimizationProgress !== null} onClick={optimizeDetectorSettings}>{optimizationProgress ? `Optimizing ${optimizationProgress.completed}/${optimizationProgress.total}` : 'Optimize detector parameters'}</button>
        {optimizationError && <p className="qc-optimization-error" role="alert">Optimization failed: {optimizationError}</p>}
        {optimizationResult && <div className="qc-optimization-result">
          {optimizationIsStale && <p className="qc-optimization-stale">Circuit or detector settings changed; rerun optimization to refresh these results.</p>}
          <div><span>Baseline RMS score</span><strong>{optimizationResult.baselineScorePoints.toFixed(2)}%</strong></div>
          <div><span>Best RMS score</span><strong>{optimizationResult.optimizedScorePoints.toFixed(2)}%</strong></div>
          <div><span>Improvement</span><strong>{optimizationResult.improvementPoints.toFixed(2)} pp</strong></div>
          <div><span>Parameter evaluations</span><strong>{optimizationResult.evaluations}</strong></div>
          {optimizationResult.parameterChanges.map(({ key, from, to }) => <div key={key}><span>{DETECTOR_PARAMETER_LABELS[key] ?? key}</span><strong>{from} → {to}</strong></div>)}
          <button className="qc-apply-optimization" type="button" disabled={optimizationIsStale} onClick={applyOptimizedSettings}>Apply best settings</button>
        </div>}
      </details>}
    </aside>
  </SimulatorBase>;
}