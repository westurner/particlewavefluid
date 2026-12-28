import { lazy, Suspense, useCallback, useState } from 'react';
import { ParameterDescriptionsProvider } from './lib/parameterDescriptions.jsx';
import { SignalsSimulatorProvider } from './lib/SignalsBackendControl.jsx';
import { QUANTUM_SOLITON_SIMULATOR_IDS } from './quantumSolitonIntegrationModel.js';

const QuantumCircuitSim = lazy(() => import('./QuantumCircuitSim.jsx'));
const OamSolitonSim = lazy(() => import('./OamSolitonSim.jsx'));
const SolitonBusCircuitSim = lazy(() => import('./SolitonBusCircuitSim.jsx'));

const WORKBENCH_VIEWS = Object.freeze([
  { id: 'quantumcircuitsim', label: 'Quantum circuit', domain: 'qubit', Component: QuantumCircuitSim },
  { id: 'oamsolitonsim', label: 'OAM / hybrid', domain: 'oam-hybrid', Component: OamSolitonSim },
  { id: 'solitonbuscircuitsim', label: 'Soliton bus', domain: null, Component: SolitonBusCircuitSim }
]);

export default function QuantumSolitonWorkbench({ initialView, onBack }) {
  const initialViewId = QUANTUM_SOLITON_SIMULATOR_IDS.includes(initialView) ? initialView : 'quantumcircuitsim';
  const [activeView, setActiveView] = useState(initialViewId);
  const [snapshots, setSnapshots] = useState({});
  const [lastCircuitDomain, setLastCircuitDomain] = useState('qubit');
  const [handoffSnapshot, setHandoffSnapshot] = useState(null);
  const view = WORKBENCH_VIEWS.find(({ id }) => id === activeView) ?? WORKBENCH_VIEWS[0];
  const { Component } = view;
  const publishSnapshot = useCallback((snapshot) => {
    setSnapshots((current) => ({ ...current, [snapshot.domain]: snapshot }));
    setLastCircuitDomain(snapshot.domain);
  }, []);
  const sendOutputToBus = () => {
    const sourceDomain = view.id === 'quantumcircuitsim' ? lastCircuitDomain : view.domain;
    const snapshot = sourceDomain ? snapshots[sourceDomain] : null;
    if (!snapshot) return;
    setHandoffSnapshot(snapshot);
    setActiveView('solitonbuscircuitsim');
  };

  return <>
    <nav aria-label="Quantum and soliton workbench views" style={{
      position: 'fixed',
      zIndex: 10000,
      top: 8,
      left: '50%',
      transform: 'translateX(-50%)',
      display: 'flex',
      alignItems: 'center',
      gap: 4,
      padding: 4,
      border: '1px solid #334155',
      borderRadius: 8,
      background: 'rgba(7,13,25,0.94)',
      boxShadow: '0 4px 18px rgba(0,0,0,0.35)'
    }}>
      {WORKBENCH_VIEWS.map(({ id, label }) => <button
        key={id}
        type="button"
        aria-current={activeView === id ? 'page' : undefined}
        onClick={() => setActiveView(id)}
        style={{
          border: `1px solid ${activeView === id ? '#38bdf8' : '#263552'}`,
          borderRadius: 5,
          padding: '0.3rem 0.55rem',
          background: activeView === id ? 'rgba(56,189,248,0.18)' : 'transparent',
          color: activeView === id ? '#38bdf8' : '#cbd5e1',
          cursor: 'pointer',
          fontSize: '0.72rem'
        }}
      >{label}</button>)}
      {view.domain && <button
        type="button"
        disabled={!snapshots[view.domain]}
        onClick={sendOutputToBus}
        style={{
          border: '1px solid #34d399',
          borderRadius: 5,
          padding: '0.3rem 0.55rem',
          background: 'rgba(52,211,153,0.12)',
          color: snapshots[view.domain] ? '#34d399' : '#64748b',
          cursor: snapshots[view.domain] ? 'pointer' : 'not-allowed',
          fontSize: '0.72rem'
        }}
      >Send output to bus</button>}
    </nav>
    <ParameterDescriptionsProvider simulationId={activeView}>
      <SignalsSimulatorProvider simulatorId={activeView}>
        <Suspense fallback={<main role="status" style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', background: '#070d19', color: '#e2e8f0' }}>Loading integrated workbench…</main>}>
          <Component
            onBack={onBack}
            onCircuitSnapshotChange={publishSnapshot}
            initialCircuitSnapshot={view.id === 'quantumcircuitsim'
              ? snapshots[lastCircuitDomain] ?? snapshots.qubit
              : view.domain ? snapshots[view.domain] : undefined}
            circuitSnapshot={activeView === 'solitonbuscircuitsim' ? handoffSnapshot : undefined}
          />
        </Suspense>
      </SignalsSimulatorProvider>
    </ParameterDescriptionsProvider>
  </>;
}
