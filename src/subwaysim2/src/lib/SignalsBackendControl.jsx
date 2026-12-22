import { createContext, useContext, useMemo, useState } from 'react';
import {
  PARTICLEWAVEFLUID_TO_SIGNALS_SPEC,
  SIGNALS_MODEL_OPTIONS_BY_SIMULATOR,
  createSignalsSimultrAdapter,
  fetchSimultrAudit
} from './signalsSimultrWasmAdapter.js';

const SignalsSimulatorContext = createContext(null);

export function SignalsSimulatorProvider({ simulatorId, wasmModule = null, children }) {
  const [useSignalsBackend, setUseSignalsBackend] = useState(false);
  const [panelOpen, setPanelOpen] = useState(false);
  const [selectedSignalsModel, setSelectedSignalsModel] = useState('');
  const [liveAudit, setLiveAudit] = useState(null);
  const [liveError, setLiveError] = useState(null);

  const adapter = useMemo(() => createSignalsSimultrAdapter(wasmModule), [wasmModule]);
  const spec = simulatorId ? PARTICLEWAVEFLUID_TO_SIGNALS_SPEC[simulatorId] ?? null : null;
  const modelOptions = simulatorId ? SIGNALS_MODEL_OPTIONS_BY_SIMULATOR[simulatorId] ?? [] : [];
  const activeSignalsModel = modelOptions.some((o) => o.value === selectedSignalsModel)
    ? selectedSignalsModel
    : modelOptions[0]?.value ?? '';

  const value = useMemo(
    () => ({
      simulatorId,
      spec,
      modelOptions,
      activeSignalsModel,
      setSelectedSignalsModel,
      adapter,
      useSignalsBackend,
      setUseSignalsBackend,
      panelOpen,
      setPanelOpen,
      liveAudit,
      liveError,
      loadLiveAudit: async () => {
        setLiveError(null);
        try {
          const data = await fetchSimultrAudit();
          setLiveAudit(data);
        } catch (err) {
          setLiveError(err instanceof Error ? err.message : String(err));
        }
      }
    }),
    [simulatorId, spec, modelOptions, activeSignalsModel, adapter, useSignalsBackend, panelOpen, liveAudit, liveError]
  );

  return (
    <SignalsSimulatorContext.Provider value={value}>
      {children}
    </SignalsSimulatorContext.Provider>
  );
}

export function useSignalsSimulator() {
  return useContext(SignalsSimulatorContext);
}

export function SignalsBackendToggleButton() {
  const ctx = useSignalsSimulator();
  if (!ctx?.spec) return null;
  return (
    <button
      type="button"
      className={`signals-backend-toggle${ctx.useSignalsBackend ? ' active' : ''}`}
      aria-pressed={ctx.useSignalsBackend}
      title={`Switch between legacy JS and Lean-verified Signals (${ctx.spec.rustModule})`}
      onClick={() => {
        const next = !ctx.useSignalsBackend;
        ctx.setUseSignalsBackend(next);
        ctx.setPanelOpen(next);
      }}
    >
      {ctx.useSignalsBackend ? `Signals (${ctx.spec.clusterId})` : 'Use Signals'}
    </button>
  );
}

export function SignalsBackendDrawer({ parameterValue }) {
  const ctx = useSignalsSimulator();
  const result = useMemo(() => {
    if (!ctx?.spec || !ctx.panelOpen) return null;
    try {
      return ctx.adapter.runSimulatorModel(ctx.simulatorId, parameterValue ?? {});
    } catch {
      return null;
    }
  }, [ctx, parameterValue]);

  if (!ctx?.spec || !ctx.panelOpen || !result) return null;

  return (
    <aside
      className="signals-backend-drawer"
      aria-label="Signals model backend telemetry"
      style={{
        position: 'fixed',
        right: '12px',
        bottom: '12px',
        zIndex: 9999,
        maxWidth: '340px',
        padding: '10px 12px',
        borderRadius: '8px',
        background: 'rgba(15, 23, 42, 0.92)',
        border: '1px solid rgba(56, 189, 248, 0.45)',
        color: '#e2e8f0',
        fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
        fontSize: '11px',
        lineHeight: 1.4
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px', marginBottom: '6px' }}>
        <strong>Signals {ctx.spec.clusterId} · {ctx.spec.rustModule}</strong>
        <button type="button" onClick={() => ctx.setPanelOpen(false)} aria-label="Close Signals panel">×</button>
      </div>
      <div>Lean: <code>{ctx.spec.leanModule}</code></div>
      <div>Engine: <code>{ctx.spec.engine}</code></div>
      <div>Backend: <code>{result.backend}</code></div>
      {ctx.modelOptions.length > 0 && (
        <label style={{ display: 'block', marginTop: '6px' }}>
          <span>Signals model </span>
          <select
            aria-label="Signals model selector"
            value={ctx.activeSignalsModel}
            onChange={(event) => ctx.setSelectedSignalsModel(event.target.value)}
            style={{ width: '100%', marginTop: '2px', background: '#0f172a', color: '#e2e8f0', border: '1px solid #38bdf8', borderRadius: '4px', padding: '2px 4px' }}
          >
            {ctx.modelOptions.map((opt) => (
              <option key={opt.value} value={opt.value}>{opt.label}</option>
            ))}
          </select>
        </label>
      )}
      <pre style={{ margin: '6px 0', maxHeight: '140px', overflow: 'auto', whiteSpace: 'pre-wrap' }}>
        {JSON.stringify(result.metrics, null, 2)}
      </pre>
      <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
        <button type="button" onClick={ctx.loadLiveAudit}>Query signals-simultr</button>
        {ctx.liveError && <span style={{ color: '#f87171' }}>{ctx.liveError}</span>}
        {ctx.liveAudit && <span style={{ color: '#4ade80' }}>Audit OK</span>}
      </div>
    </aside>
  );
}
