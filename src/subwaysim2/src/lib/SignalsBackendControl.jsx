import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import {
  PARTICLEWAVEFLUID_TO_SIGNALS_SPEC,
  SIGNALS_MODEL_OPTIONS_BY_SIMULATOR,
  createSignalsSimultrAdapter,
  fetchSimultrAudit,
  getSignalsWasmAssetPaths,
  loadSignalsSimultrWasm
} from './signalsSimultrWasmAdapter.js';

const SignalsSimulatorContext = createContext(null);
const DEFAULT_SERVER_URL = 'http://127.0.0.1:8787';
const WASM_BASE_URL = import.meta.env.BASE_URL || '/';
const { jsUrl: DEFAULT_WASM_JS_URL, wasmUrl: DEFAULT_WASM_BIN_URL } = getSignalsWasmAssetPaths(WASM_BASE_URL);

let sharedWasmLoadPromise = null;
let sharedWasmLoadKey = '';

function loadWasmSingleton({ jsUrl, wasmUrl }) {
  const key = `${jsUrl}|${wasmUrl}`;
  if (!sharedWasmLoadPromise || sharedWasmLoadKey !== key) {
    sharedWasmLoadKey = key;
    sharedWasmLoadPromise = loadSignalsSimultrWasm({ jsUrl, wasmUrl }).catch((err) => {
      sharedWasmLoadPromise = null;
      throw err;
    });
  }
  return sharedWasmLoadPromise;
}

export function isSignalsBackedModelId(modelId) {
  return typeof modelId === 'string' && (modelId.startsWith('signals-') || modelId.startsWith('turner-'));
}

export function formatModelBackendSuffix(modelId, backendState = {}) {
  if (!isSignalsBackedModelId(modelId)) return '[Legacy JS]';
  const { connectionMode = 'wasm', wasmStatus = 'idle', hasLiveServer = false } = backendState;
  if (connectionMode === 'server' && hasLiveServer) return '[Remote]';
  if (connectionMode === 'wasm' && wasmStatus === 'loaded') return '[WASM]';
  return '[JS]';
}

export function formatModelOptionLabel(option, backendState = {}) {
  const id = typeof option === 'string' ? option : option.value;
  const label = typeof option === 'string' ? option : (option.label ?? option.value);
  return `${label} ${formatModelBackendSuffix(id, backendState)}`;
}

function readStored(key, fallback) {
  try {
    const val = typeof localStorage !== 'undefined' ? localStorage.getItem(key) || fallback : fallback;
    if (typeof val !== 'string') return val;
    if (key === 'signals.wasmJsUrl' || key === 'signals.wasmBinUrl') {
      const asset = key === 'signals.wasmJsUrl' ? 'jsUrl' : 'wasmUrl';
      const rootDefault = getSignalsWasmAssetPaths('/')[asset];
      if (val === rootDefault || val === `.${rootDefault}`) return fallback;
    }
    if (val.startsWith('./wasm/')) {
      const base = WASM_BASE_URL.endsWith('/') ? WASM_BASE_URL : `${WASM_BASE_URL}/`;
      return `${base}${val.slice(2)}`;
    }
    return val;
  } catch {
    return fallback;
  }
}

function writeStored(key, value) {
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(key, value);
  } catch {
    // ignore storage errors in restricted contexts
  }
}

export function SignalsSimulatorProvider({ simulatorId, wasmModule: initialWasmModule = null, children }) {
  const [useSignalsBackend, setUseSignalsBackend] = useState(true);
  const [panelOpen, setPanelOpen] = useState(false);
  const [selectedSignalsModel, setSelectedSignalsModel] = useState('');
  const [connectionMode, setConnectionMode] = useState(() => readStored('signals.connectionMode', 'wasm'));
  const [serverUrl, setServerUrl] = useState(() => readStored('signals.serverUrl', DEFAULT_SERVER_URL));
  const [wasmJsUrl, setWasmJsUrl] = useState(() => readStored('signals.wasmJsUrl', DEFAULT_WASM_JS_URL));
  const [wasmBinUrl, setWasmBinUrl] = useState(() => readStored('signals.wasmBinUrl', DEFAULT_WASM_BIN_URL));
  const [loadedWasm, setLoadedWasm] = useState(initialWasmModule);
  const [wasmStatus, setWasmStatus] = useState(initialWasmModule ? 'loaded' : 'idle');
  const [wasmError, setWasmError] = useState(null);
  const [liveAudit, setLiveAudit] = useState(null);
  const [liveError, setLiveError] = useState(null);
  const [dockedCount, setDockedCount] = useState(0);

  // Auto-load bundled local WASM once when in `wasm` mode so users never have to click "Load WASM".
  useEffect(() => {
    if (connectionMode !== 'wasm' || loadedWasm) return undefined;
    if (typeof window === 'undefined' || typeof fetch !== 'function') return undefined;
    let cancelled = false;
    setWasmStatus('loading');
    setWasmError(null);
    loadWasmSingleton({ jsUrl: wasmJsUrl, wasmUrl: wasmBinUrl })
      .then((mod) => {
        if (cancelled) return;
        setLoadedWasm(mod);
        setWasmStatus('loaded');
      })
      .catch((err) => {
        if (cancelled) return;
        setWasmStatus('fallback');
        setWasmError(err instanceof Error ? err.message : String(err));
      });
    return () => {
      cancelled = true;
    };
  }, [connectionMode, loadedWasm, wasmJsUrl, wasmBinUrl]);

  const activeWasm = connectionMode === 'wasm' ? loadedWasm : initialWasmModule;
  const adapter = useMemo(() => createSignalsSimultrAdapter(activeWasm), [activeWasm]);
  const spec = simulatorId ? PARTICLEWAVEFLUID_TO_SIGNALS_SPEC[simulatorId] ?? null : null;
  const modelOptions = simulatorId ? SIGNALS_MODEL_OPTIONS_BY_SIMULATOR[simulatorId] ?? [] : [];
  const activeSignalsModel = modelOptions.some((o) => o.value === selectedSignalsModel)
    ? selectedSignalsModel
    : modelOptions[0]?.value ?? '';
  const hasLiveServer = Boolean(liveAudit);

  const updateConnectionMode = (next) => {
    setConnectionMode(next);
    writeStored('signals.connectionMode', next);
  };
  const updateServerUrl = (next) => {
    setServerUrl(next);
    writeStored('signals.serverUrl', next);
  };
  const updateWasmJsUrl = (next) => {
    setWasmJsUrl(next);
    writeStored('signals.wasmJsUrl', next);
  };
  const updateWasmBinUrl = (next) => {
    setWasmBinUrl(next);
    writeStored('signals.wasmBinUrl', next);
  };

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
      connectionMode,
      setConnectionMode: updateConnectionMode,
      serverUrl,
      setServerUrl: updateServerUrl,
      wasmJsUrl,
      setWasmJsUrl: updateWasmJsUrl,
      wasmBinUrl,
      setWasmBinUrl: updateWasmBinUrl,
      wasmStatus,
      wasmError,
      liveAudit,
      hasLiveServer,
      liveError,
      backendState: { connectionMode, wasmStatus, hasLiveServer },
      formatModelLabel: (option) => formatModelOptionLabel(option, { connectionMode, wasmStatus, hasLiveServer }),
      formatModelSuffix: (modelId) => formatModelBackendSuffix(modelId, { connectionMode, wasmStatus, hasLiveServer }),
      isDocked: dockedCount > 0,
      registerDocked: () => {
        setDockedCount((c) => c + 1);
        return () => setDockedCount((c) => Math.max(0, c - 1));
      },
      retryWasm: async () => {
        setWasmError(null);
        setWasmStatus('loading');
        try {
          sharedWasmLoadPromise = null;
          const mod = await loadWasmSingleton({ jsUrl: wasmJsUrl, wasmUrl: wasmBinUrl });
          setLoadedWasm(mod);
          setWasmStatus('loaded');
          updateConnectionMode('wasm');
        } catch (err) {
          setWasmStatus('fallback');
          setWasmError(err instanceof Error ? err.message : String(err));
        }
      },
      loadLiveAudit: async () => {
        setLiveError(null);
        try {
          const data = await fetchSimultrAudit(serverUrl);
          setLiveAudit(data);
        } catch (err) {
          setLiveAudit(null);
          setLiveError(err instanceof Error ? err.message : String(err));
        }
      }
    }),
    [
      simulatorId,
      spec,
      modelOptions,
      activeSignalsModel,
      adapter,
      useSignalsBackend,
      panelOpen,
      connectionMode,
      serverUrl,
      wasmJsUrl,
      wasmBinUrl,
      wasmStatus,
      wasmError,
      liveAudit,
      hasLiveServer,
      liveError,
      dockedCount
    ]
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
  const badge = ctx.connectionMode === 'server' && ctx.hasLiveServer
    ? 'Remote'
    : ctx.connectionMode === 'wasm' && ctx.wasmStatus === 'loaded'
      ? 'WASM'
      : ctx.wasmStatus === 'loading'
        ? 'WASM…'
        : 'JS';
  const dotColor = badge === 'WASM' || badge === 'Remote' ? '#4ade80' : '#facc15';
  return (
    <button
      type="button"
      className={`signals-backend-toggle${ctx.panelOpen ? ' active' : ''}`}
      aria-pressed={ctx.panelOpen}
      title={`Configure Signals compute backend (Auto WASM, JS Only, Remote Server) — ${ctx.spec.rustModule}`}
      onClick={() => {
        ctx.setUseSignalsBackend(true);
        ctx.setPanelOpen(!ctx.panelOpen);
      }}
    >
      <span style={{ color: dotColor, marginRight: '4px' }}>●</span>Signals {badge}
    </button>
  );
}

export function SignalsBackendDrawer({ parameterValue, inline = false, showModelSelector = !inline, activeModelLabel = null }) {
  const ctx = useSignalsSimulator();
  const registerDocked = ctx?.registerDocked;
  useEffect(() => {
    if (!inline || !registerDocked) return undefined;
    return registerDocked();
  }, [inline, registerDocked]);

  const result = useMemo(() => {
    if (!ctx?.spec || !ctx.panelOpen) return null;
    try {
      return ctx.adapter.runSimulatorModel(ctx.simulatorId, parameterValue ?? {});
    } catch {
      return null;
    }
  }, [ctx, parameterValue]);

  // Avoid rendering duplicate floating drawer when an inline params section is mounted
  if (!inline && ctx?.isDocked) return null;
  if (!ctx?.spec || !ctx.panelOpen || !result) return null;

  const inputStyle = {
    width: '100%',
    boxSizing: 'border-box',
    marginTop: '2px',
    background: '#0f172a',
    color: '#e2e8f0',
    border: '1px solid #334155',
    borderRadius: '4px',
    padding: '3px 6px',
    fontSize: '11px'
  };

  const containerStyle = inline
    ? {
      margin: '8px 0',
      padding: '8px 10px',
      borderRadius: '6px',
      background: 'rgba(15, 23, 42, 0.72)',
      border: '1px solid rgba(56, 189, 248, 0.4)',
      color: '#e2e8f0',
      fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
      fontSize: '11px',
      lineHeight: 1.4
    }
    : {
      position: 'fixed',
      right: '12px',
      bottom: '12px',
      zIndex: 9999,
      maxWidth: '360px',
      padding: '10px 12px',
      borderRadius: '8px',
      background: 'rgba(15, 23, 42, 0.94)',
      border: '1px solid rgba(56, 189, 248, 0.45)',
      color: '#e2e8f0',
      fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
      fontSize: '11px',
      lineHeight: 1.4
    };

  const Container = inline ? 'section' : 'aside';
  return (
    <Container
      className={`signals-backend-drawer${inline ? ' is-inline' : ''}`}
      aria-label="Signals model backend telemetry"
      style={containerStyle}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px', marginBottom: '6px' }}>
        <strong>Signals {ctx.spec.clusterId} · {ctx.spec.rustModule}</strong>
        <button type="button" onClick={() => ctx.setPanelOpen(false)} aria-label="Close Signals panel">×</button>
      </div>
      <div>Lean: <code>{ctx.spec.leanModule}</code></div>
      <div>Engine: <code>{ctx.spec.engine}</code></div>
      <div>Active backend: <code>{result.backend}</code></div>

      <div style={{ display: 'flex', gap: '4px', marginTop: '8px' }} role="group" aria-label="Signals connection mode">
        {[
          ['wasm', 'Auto (WASM)'],
          ['fallback', 'JS Only'],
          ['server', 'Remote Server']
        ].map(([mode, text]) => (
          <button
            key={mode}
            type="button"
            aria-pressed={ctx.connectionMode === mode}
            onClick={() => ctx.setConnectionMode(mode)}
            style={{
              flex: 1,
              padding: '3px 4px',
              borderRadius: '4px',
              border: `1px solid ${ctx.connectionMode === mode ? '#38bdf8' : '#334155'}`,
              background: ctx.connectionMode === mode ? '#0c4a6e' : '#1e293b',
              color: '#e2e8f0',
              fontSize: '10px',
              cursor: 'pointer'
            }}
          >
            {text}
          </button>
        ))}
      </div>

      {ctx.connectionMode === 'wasm' && (
        <div style={{ marginTop: '6px', padding: '6px', borderRadius: '4px', background: 'rgba(2, 6, 23, 0.6)' }}>
          <div style={{ display: 'flex', gap: '6px', alignItems: 'center', justifyContent: 'space-between' }}>
            {ctx.wasmStatus === 'loaded' && <span style={{ color: '#4ade80' }}>● WASM ready (auto-loaded)</span>}
            {ctx.wasmStatus === 'loading' && <span style={{ color: '#facc15' }}>● Loading WASM…</span>}
            {ctx.wasmStatus === 'fallback' && (
              <>
                <span style={{ color: '#facc15' }}>● JS fallback ({ctx.wasmError || 'WASM unavailable'})</span>
                <button type="button" onClick={ctx.retryWasm}>Retry</button>
              </>
            )}
          </div>
          <details style={{ marginTop: '6px' }}>
            <summary style={{ cursor: 'pointer', color: '#94a3b8' }}>Advanced WASM paths</summary>
            <label style={{ display: 'block', marginTop: '4px' }}>
              <span>JS glue URL</span>
              <input type="text" value={ctx.wasmJsUrl} onChange={(e) => ctx.setWasmJsUrl(e.target.value)} style={inputStyle} />
            </label>
            <label style={{ display: 'block', marginTop: '4px' }}>
              <span>.wasm URL</span>
              <input type="text" value={ctx.wasmBinUrl} onChange={(e) => ctx.setWasmBinUrl(e.target.value)} style={inputStyle} />
            </label>
          </details>
        </div>
      )}

      {ctx.connectionMode === 'server' && (
        <div style={{ marginTop: '6px', padding: '6px', borderRadius: '4px', background: 'rgba(2, 6, 23, 0.6)' }}>
          <label style={{ display: 'block' }}>
            <span>signals-simultr URL</span>
            <input
              type="url"
              placeholder={DEFAULT_SERVER_URL}
              value={ctx.serverUrl}
              onChange={(e) => ctx.setServerUrl(e.target.value)}
              style={inputStyle}
            />
          </label>
          <div style={{ display: 'flex', gap: '6px', alignItems: 'center', marginTop: '6px' }}>
            <button type="button" onClick={ctx.loadLiveAudit}>Connect</button>
            {ctx.liveError && <span style={{ color: '#f87171', wordBreak: 'break-word' }}>● Offline — using JS fallback ({ctx.liveError})</span>}
            {ctx.liveAudit && <span style={{ color: '#4ade80' }}>● Connected (Audit OK)</span>}
          </div>
        </div>
      )}

      {activeModelLabel && <div>Model: <code>{activeModelLabel}</code></div>}
      {showModelSelector && ctx.modelOptions.length > 0 && (
        <label style={{ display: 'block', marginTop: '6px' }}>
          <span>Signals model</span>
          <select
            aria-label="Signals model selector"
            value={ctx.activeSignalsModel}
            onChange={(event) => ctx.setSelectedSignalsModel(event.target.value)}
            style={{ ...inputStyle, borderColor: '#38bdf8' }}
          >
            {ctx.modelOptions.map((opt) => (
              <option key={opt.value} value={opt.value}>{opt.label}</option>
            ))}
          </select>
        </label>
      )}
      <pre style={{ margin: '6px 0 0', maxHeight: '130px', overflow: 'auto', whiteSpace: 'pre-wrap' }}>
        {JSON.stringify(result.metrics, null, 2)}
      </pre>
    </Container>
  );
}
