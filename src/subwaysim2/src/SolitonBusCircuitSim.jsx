import { useEffect, useMemo, useRef, useState } from 'react';
import { TelemetryHud } from './lib/TelemetryHud.jsx';
import {
  buildCircuitMnaNodes,
  buildStrattonChuLadderPoints,
  DEFAULT_OAM_OPERATOR_SETTINGS,
  DEFAULT_SOLITON_BUS_PARAMS,
  DEFAULT_SOLITON_BUS_VIEW_SETTINGS,
  evalOamAndNoisyOsidViaWasm,
  findNearestPoint,
  OAM_MODES,
  OAM_OPERATOR_OPTIONS,
  QUDIT_DIMENSIONS,
  readSolitonBusViewSettings,
  SOLITON_BUS_MAX_ZOOM,
  SOLITON_BUS_MIN_ZOOM,
  simulateOamOperatorCircuit,
  simulateSolitonBusViaWasm,
  SOLITON_BUS_PRESETS,
  writeSolitonBusViewSettings,
  WORKBENCH_MODES
} from './solitonBusCircuitModel.js';
import { createSolitonBusReadoutHandoff } from './quantumSolitonIntegrationModel.js';

const PARAM_SLIDERS = [
  { key: 'crow_ng', label: 'CROW group index n_g', min: 1.5, max: 600, step: 1.5 },
  { key: 'oam_charge', label: 'OAM charge ℓ', min: -4, max: 4, step: 1 },
  { key: 'chi3_mult', label: 'CO₂-carbonate χ⁽³⁾ boost', min: 1, max: 10, step: 0.5 },
  { key: 'pwm_duty', label: '4K PWM duty cycle', min: 0.1, max: 1.0, step: 0.025 },
  { key: 'lhat_bragg_layers', label: 'LHAT Bragg layers', min: 30, max: 480, step: 30 },
  { key: 'opa_gain', label: 'SHG-OPA gain', min: 1, max: 32, step: 1 },
  { key: 'eod_gain', label: 'Superabsorption EOD gain', min: 1, max: 32, step: 1 },
  { key: 'v_supply', label: 'V_supply (V)', min: 0.4, max: 3.3, step: 0.1 },
  { key: 'r_series', label: 'R_series (Ω)', min: 1, max: 100, step: 1 },
  { key: 'i_pulse', label: 'I_pulse (SA / LIF)', min: 0.05, max: 2.5, step: 0.05 },
  { key: 'noise_sigma', label: 'Detector noise σ (OSID)', min: 0.0, max: 0.08, step: 0.005 },
  { key: 'tautochrone_omega_trad_s', label: 'Tautochrone ω (Trad/s)', min: 1.0, max: 10.0, step: 0.1 }
];

function drawOperatorCircuit(ctx, width, height, circuit) {
  const { metadata, input, output } = circuit;
  const rowHeight = Math.max(12, (height - 104) / (OAM_MODES.length * 2));
  const maxAmplitude = Math.max(0.01, ...input.flat().map(({ re, im }) => Math.hypot(re, im)), ...output.flat().map(({ re, im }) => Math.hypot(re, im)));
  const inputX = width * 0.24;
  const outputX = width * 0.68;
  const barWidth = Math.max(24, width * 0.14);
  const firstY = (height - rowHeight * OAM_MODES.length * 2) / 2 + 46;
  ctx.fillStyle = '#e2e8f0';
  ctx.font = '600 14px system-ui';
  ctx.textAlign = 'center';
  ctx.fillText('INPUT', inputX + barWidth / 2, 28);
  ctx.fillText(`${metadata.arity}R OPERATOR`, width / 2, 28);
  ctx.fillText('OUTPUT', outputX + barWidth / 2, 28);
  ctx.textAlign = 'start';
  ctx.fillStyle = '#38bdf8';
  ctx.font = '700 13px system-ui';
  ctx.textAlign = 'center';
  ctx.fillText(metadata.shortName, width / 2, 48);
  ctx.textAlign = 'start';

  for (let modeIndex = 0; modeIndex < OAM_MODES.length; modeIndex += 1) {
    for (let rail = 0; rail < 2; rail += 1) {
      const y = firstY + (modeIndex * 2 + rail) * rowHeight;
      const incoming = input[modeIndex][rail];
      const outgoing = output[modeIndex][rail];
      const inputMagnitude = Math.hypot(incoming.re, incoming.im);
      const outputMagnitude = Math.hypot(outgoing.re, outgoing.im);
      ctx.fillStyle = '#94a3b8';
      ctx.font = '10px system-ui';
      ctx.fillText(`ℓ ${OAM_MODES[modeIndex]} · ${rail === 0 ? 'A' : 'B'}`, 8, y + 10);
      ctx.fillStyle = 'rgba(56,189,248,0.78)';
      ctx.fillRect(inputX, y, barWidth * inputMagnitude / maxAmplitude, Math.max(3, rowHeight * 0.52));
      ctx.fillStyle = 'rgba(52,211,153,0.82)';
      ctx.fillRect(outputX, y, barWidth * outputMagnitude / maxAmplitude, Math.max(3, rowHeight * 0.52));
      ctx.fillStyle = '#cbd5e1';
      ctx.font = '9px system-ui';
      ctx.fillText(`${outputMagnitude.toFixed(2)} · ${Math.atan2(outgoing.im, outgoing.re).toFixed(2)} rad`, outputX, y + Math.max(12, rowHeight * 0.9));
    }
  }

  const gateWidth = Math.min(120, width * 0.22);
  const gateHeight = Math.min(58, rowHeight * 2.4);
  const gateX = width / 2 - gateWidth / 2;
  const gateY = height / 2 - gateHeight / 2;
  ctx.fillStyle = 'rgba(56,189,248,0.14)';
  ctx.fillRect(gateX, gateY, gateWidth, gateHeight);
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 2;
  ctx.strokeRect(gateX, gateY, gateWidth, gateHeight);
  ctx.fillStyle = '#e2e8f0';
  ctx.font = '600 11px system-ui';
  ctx.textAlign = 'center';
  ctx.fillText(metadata.shortName, width / 2, gateY + gateHeight / 2 + 4);
  ctx.textAlign = 'start';
}

export default function SolitonBusCircuitSim({ onBack, circuitSnapshot }) {
  const [mode, setMode] = useState('soliton-bus');
  const [mobileCanvasLayout, setMobileCanvasLayout] = useState(() => typeof window !== 'undefined' && window.innerWidth <= 760);
  const [params, setParams] = useState({ ...DEFAULT_SOLITON_BUS_PARAMS });
  const [operatorSettings, setOperatorSettings] = useState({ ...DEFAULT_OAM_OPERATOR_SETTINGS });
  const [wasmMod, setWasmMod] = useState(null);
  const [wasmStatus, setWasmStatus] = useState('loading');
  const [hovered, setHovered] = useState(null);
  const [pinnedId, setPinnedId] = useState('tautochrone');
  const [running, setRunning] = useState(true);
  const [initialViewSettings] = useState(() => readSolitonBusViewSettings());
  const [zoom, setZoom] = useState(initialViewSettings.zoom ?? DEFAULT_SOLITON_BUS_VIEW_SETTINGS.zoom);
  const [pan, setPan] = useState(initialViewSettings.pan ?? DEFAULT_SOLITON_BUS_VIEW_SETTINGS.pan);
  const [viewStorageWarning, setViewStorageWarning] = useState(false);
  const [isPanning, setIsPanning] = useState(false);
  const [showHud, setShowHud] = useState(true);
  const [hudCompact, setHudCompact] = useState(false);
  const [hudOpacity, setHudOpacity] = useState(0.95);
  const canvasWrapRef = useRef(null);
  const canvasRef = useRef(null);
  const timeRef = useRef(0);
  const dragRef = useRef(null);
  const activePointersRef = useRef(new Map());
  const pinchRef = useRef(null);
  const suppressClickRef = useRef(false);
  const zoomIn = () => setZoom((z) => Math.min(SOLITON_BUS_MAX_ZOOM, Math.round(z * 1.25 * 100) / 100));
  const zoomOut = () => setZoom((z) => Math.max(SOLITON_BUS_MIN_ZOOM, Math.round((z / 1.25) * 100) / 100));
  const resetZoom = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  };
  const zoomAt = (requestedZoom, clientX, clientY) => {
    const rect = canvasWrapRef.current?.getBoundingClientRect();
    if (!rect) return;
    const nextZoom = Math.min(SOLITON_BUS_MAX_ZOOM, Math.max(SOLITON_BUS_MIN_ZOOM, requestedZoom));
    if (nextZoom === zoom) return;
    const scale = nextZoom / zoom;
    const offsetX = clientX - rect.left - rect.width / 2;
    const offsetY = clientY - rect.top - rect.height / 2;
    setPan((current) => ({
      x: offsetX - scale * (offsetX - current.x),
      y: offsetY - scale * (offsetY - current.y)
    }));
    setZoom(nextZoom);
  };
  const handleCanvasWheel = (event) => {
    if (event.target instanceof Element && event.target.closest('[role="toolbar"]')) return;
    event.preventDefault();
    zoomAt(zoom * Math.exp(-event.deltaY * 0.001), event.clientX, event.clientY);
  };

  useEffect(() => {
    const updateCanvasLayout = () => setMobileCanvasLayout(window.innerWidth <= 760);
    window.addEventListener('resize', updateCanvasLayout);
    return () => window.removeEventListener('resize', updateCanvasLayout);
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const timeoutId = window.setTimeout(() => {
      setViewStorageWarning(!writeSolitonBusViewSettings(undefined, { zoom, pan }));
    }, 200);
    return () => window.clearTimeout(timeoutId);
  }, [pan, zoom]);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const base = import.meta.env.BASE_URL || '/';
        const mod = await import(/* @vite-ignore */ `${base}wasm/signals-simultr/signals_simultr.js`);
        if (typeof mod.default === 'function') await mod.default();
        if (active) { setWasmMod(mod); setWasmStatus('wasm'); }
      } catch {
        if (active) setWasmStatus('fallback');
      }
    })();
    return () => { active = false; };
  }, []);

  const snapshot = useMemo(() => simulateSolitonBusViaWasm(wasmMod, params), [wasmMod, params]);
  const oamAudit = useMemo(() => evalOamAndNoisyOsidViaWasm(wasmMod), [wasmMod]);
  const circuitHandoff = useMemo(() => createSolitonBusReadoutHandoff(circuitSnapshot, snapshot), [circuitSnapshot, snapshot]);
  const operatorCircuit = useMemo(() => simulateOamOperatorCircuit(operatorSettings), [operatorSettings]);
  const operatorMetadata = operatorCircuit.metadata;

  const points = useMemo(() => {
    if (mode === 'circuit-mna') return buildCircuitMnaNodes(snapshot);
    if (mode === 'stratton-chu') return buildStrattonChuLadderPoints();
    return snapshot.nodes;
  }, [mode, snapshot]);

  const pinnedNode = points.find((n) => n.id === pinnedId) || points[0] || null;
  const h = snapshot.hud;

  const hudItems = useMemo(() => [
    { id: 'crow', label: 'CROW Length', value: `${h.crow_length_mm.toFixed(1)} mm (${h.crow_compression_x.toFixed(0)}×)`, tone: 'ok' },
    { id: 'cryo', label: '4K PWM Power', value: `${h.cryo_pwm_power_mw.toFixed(1)} mW`, tone: h.cryo_within_budget ? 'ok' : 'warn' },
    { id: 'lhat', label: 'LHAT Net Gain', value: `${h.lhat_net_readout_gain.toFixed(2)}×`, tone: h.lhat_net_readout_gain >= 0.999 ? 'ok' : 'warn' },
    { id: 'qfim', label: 'OAM QFIM 4ℓ²', value: `${h.oam_qfim_4l2.toFixed(0)} (ℓ=${snapshot.params.oam_charge})`, tone: h.oam_qfim_4l2 > 0 ? 'ok' : 'warn' },
    { id: 'taut', label: 'T_arr (Taut)', value: `${h.tautochrone_t_arr_ps.toFixed(3)} ps` },
    { id: 'osid', label: 'OSID TIE / iGPE', value: `${oamAudit.noisy_tie_osid_gain.toFixed(1)}× / ${oamAudit.noisy_igpe_osid_gain.toFixed(1)}×`, tone: 'ok' },
    { id: 'rtd', label: 'RTD V₂ / LIF', value: `${h.rtd_v_node2_v.toFixed(3)} V · ${h.lif_fired ? 'SPIKE' : 'INT'}` }
  ], [h, snapshot.params.oam_charge, oamAudit]);

  useEffect(() => {
    let rafId = 0;
    const draw = () => {
      if (running) timeRef.current += 0.016;
      const canvas = canvasRef.current;
      const wrap = canvasWrapRef.current;
      if (canvas && wrap) {
        const dpr = window.devicePixelRatio || 1;
        const rect = wrap.getBoundingClientRect();
        const W = Math.max(1, rect.width);
        const H = Math.max(1, rect.height);
        const cw = Math.max(1, Math.round(W * dpr));
        const ch = Math.max(1, Math.round(H * dpr));
        if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch; }
        const ctx = canvas.getContext('2d');
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, W, H);
        ctx.strokeStyle = 'rgba(56,189,248,0.08)';
        ctx.lineWidth = 1;
        for (let x = 0; x < W; x += 36) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
        for (let y = 0; y < H; y += 36) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }

        ctx.save();
        ctx.translate(W / 2 + pan.x, H / 2 + pan.y);
        ctx.scale(zoom, zoom);
        ctx.translate(-W / 2, -H / 2);

        if (mode === 'operator-circuit') {
          drawOperatorCircuit(ctx, W, H, operatorCircuit);
        } else if (mode === 'oam-phase') {
          const l = snapshot.params.oam_charge;
          const size = Math.min(W, H) * 0.68;
          const ox = (W - size) / 2;
          const oy = (H - size) / 2;
          const res = 68;
          const cell = size / res;
          for (let iy = 0; iy < res; iy += 1) {
            const y = -3 + (6 * iy) / res;
            for (let ix = 0; ix < res; ix += 1) {
              const x = -3 + (6 * ix) / res;
              const r = Math.hypot(x, y);
              const th = Math.atan2(y, x);
              const amp = (r ** Math.abs(l)) * Math.exp(-r * r * 0.7);
              const I = amp * amp + 1 + 2 * amp * Math.cos(l * th - 9 * x - timeRef.current * 0.8);
              const g = Math.max(0, Math.min(255, Math.round(I * 92)));
              ctx.fillStyle = `rgb(${Math.round(g * 0.32)}, ${Math.round(g * 0.85)}, ${g})`;
              ctx.fillRect(ox + ix * cell, oy + iy * cell, cell + 0.6, cell + 0.6);
            }
          }
          ctx.strokeStyle = 'rgba(56,189,248,0.7)';
          ctx.strokeRect(ox, oy, size, size);
          ctx.fillStyle = '#e2e8f0';
          ctx.font = '600 12px system-ui';
          ctx.fillText(`Single-Frame Off-Axis Fork Hologram (ℓ=${l}, QFIM=${4 * l * l})`, ox, Math.max(16, oy - 10));
        } else {
          if (mode === 'soliton-bus') {
            const byId = Object.fromEntries(points.map((n) => [n.id, n]));
            for (const lk of snapshot.links) {
              const a = byId[lk.from];
              const b = byId[lk.to];
              if (!a || !b) continue;
              const ax = a.x_norm * W; const ay = a.y_norm * H;
              const bx = b.x_norm * W; const by = b.y_norm * H;
              ctx.strokeStyle = lk.active ? 'rgba(56,189,248,0.68)' : 'rgba(148,163,184,0.28)';
              ctx.lineWidth = lk.active ? 2.5 : 1.5;
              ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
              if (lk.active) {
                const u = (timeRef.current * 0.45 + (a.stage_index || 0) * 0.17) % 1;
                const px = ax + (bx - ax) * u; const py = ay + (by - ay) * u;
                const grad = ctx.createRadialGradient(px, py, 1, px, py, 11);
                grad.addColorStop(0, 'rgba(52,211,153,0.95)');
                grad.addColorStop(1, 'rgba(52,211,153,0)');
                ctx.fillStyle = grad; ctx.beginPath(); ctx.arc(px, py, 11, 0, Math.PI * 2); ctx.fill();
              }
              ctx.fillStyle = '#94a3b8'; ctx.font = '10px system-ui';
              ctx.fillText(lk.label, (ax + bx) / 2 - 14, (ay + by) / 2 - 8);
            }
          } else {
            ctx.strokeStyle = 'rgba(56,189,248,0.58)'; ctx.lineWidth = 2.2;
            ctx.beginPath();
            points.forEach((n, i) => {
              const x = n.x_norm * W; const y = n.y_norm * H;
              if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
            });
            ctx.stroke();
          }

          for (const n of points) {
            const x = n.x_norm * W; const y = n.y_norm * H;
            const isPinned = n.id === pinnedId;
            const isHover = hovered && hovered.node.id === n.id;
            const r = isHover ? 20 : isPinned ? 18 : 14;
            const color = n.epistemic_status === 'pending-hardware' ? '#fbbf24' : '#34d399';
            if (isPinned || isHover) {
              ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = 2;
              ctx.beginPath(); ctx.arc(x, y, r + 6, 0, Math.PI * 2); ctx.stroke();
            }
            ctx.fillStyle = '#0f172a'; ctx.strokeStyle = color; ctx.lineWidth = 2.5;
            ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
            ctx.fillStyle = '#e2e8f0'; ctx.font = '600 11px system-ui'; ctx.textAlign = 'center';
            ctx.fillText(n.short_label, x, y + r + 15);
            ctx.fillStyle = color; ctx.font = '10px system-ui';
            ctx.fillText((n.tap_metric || '').slice(0, 20), x, y - r - 8);
            ctx.textAlign = 'start';
          }
        }
        ctx.restore();
      }
      rafId = requestAnimationFrame(draw);
    };
    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, [mode, points, snapshot, operatorCircuit, pinnedId, hovered, running, zoom, pan]);

  const updateHoveredPoint = (event) => {
    const rect = canvasWrapRef.current?.getBoundingClientRect();
    if (!rect || mode === 'oam-phase' || mode === 'operator-circuit') { setHovered(null); return; }
    const sx = event.clientX - rect.left;
    const sy = event.clientY - rect.top;
    const wx = rect.width / 2 + (sx - rect.width / 2 - pan.x) / zoom;
    const wy = rect.height / 2 + (sy - rect.height / 2 - pan.y) / zoom;
    const hit = findNearestPoint(points, wx, wy, rect.width, rect.height, 30 / zoom);
    setHovered(hit ? {
      ...hit,
      x: rect.width / 2 + pan.x + (hit.x - rect.width / 2) * zoom,
      y: rect.height / 2 + pan.y + (hit.y - rect.height / 2) * zoom,
      width: rect.width,
      height: rect.height
    } : null);
  };

  const handlePointerDown = (event) => {
    if (event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    const activePointers = activePointersRef.current;
    activePointers.set(event.pointerId, { x: event.clientX, y: event.clientY, pointerType: event.pointerType });
    const activeTouches = [...activePointers.entries()].filter(([, pointer]) => pointer.pointerType === 'touch');
    if (event.pointerType === 'touch' && activeTouches.length >= 2) {
      const [[firstId, first], [secondId, second]] = activeTouches.slice(-2);
      pinchRef.current = {
        pointerIds: [firstId, secondId],
        startDistance: Math.max(1, Math.hypot(second.x - first.x, second.y - first.y)),
        startZoom: zoom,
        startPan: pan,
        startCenterX: (first.x + second.x) / 2,
        startCenterY: (first.y + second.y) / 2
      };
      dragRef.current = null;
      suppressClickRef.current = true;
      setIsPanning(false);
      setHovered(null);
      return;
    }
    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      startPan: pan,
      moved: false
    };
    suppressClickRef.current = false;
    setIsPanning(true);
  };
  const handlePointerMove = (event) => {
    const activePointers = activePointersRef.current;
    if (activePointers.has(event.pointerId)) {
      activePointers.set(event.pointerId, { x: event.clientX, y: event.clientY, pointerType: event.pointerType });
    }
    const pinch = pinchRef.current;
    if (pinch?.pointerIds.includes(event.pointerId)) {
      const first = activePointers.get(pinch.pointerIds[0]);
      const second = activePointers.get(pinch.pointerIds[1]);
      const rect = canvasWrapRef.current?.getBoundingClientRect();
      if (!first || !second || !rect) return;
      const distance = Math.max(1, Math.hypot(second.x - first.x, second.y - first.y));
      const centerX = (first.x + second.x) / 2;
      const centerY = (first.y + second.y) / 2;
      const nextZoom = Math.min(SOLITON_BUS_MAX_ZOOM, Math.max(
        SOLITON_BUS_MIN_ZOOM,
        pinch.startZoom * distance / pinch.startDistance
      ));
      const scale = nextZoom / pinch.startZoom;
      const startOffsetX = pinch.startCenterX - rect.left - rect.width / 2;
      const startOffsetY = pinch.startCenterY - rect.top - rect.height / 2;
      const currentOffsetX = centerX - rect.left - rect.width / 2;
      const currentOffsetY = centerY - rect.top - rect.height / 2;
      setZoom(nextZoom);
      setPan({
        x: currentOffsetX - scale * (startOffsetX - pinch.startPan.x),
        y: currentOffsetY - scale * (startOffsetY - pinch.startPan.y)
      });
      suppressClickRef.current = true;
      return;
    }

    const drag = dragRef.current;
    if (drag && drag.pointerId === event.pointerId) {
      const deltaX = event.clientX - drag.startX;
      const deltaY = event.clientY - drag.startY;
      if (!drag.moved && Math.hypot(deltaX, deltaY) > 3) {
        drag.moved = true;
        suppressClickRef.current = true;
        setHovered(null);
      }
      if (drag.moved) setPan({ x: drag.startPan.x + deltaX, y: drag.startPan.y + deltaY });
      return;
    }
    if (event.pointerType === 'mouse') updateHoveredPoint(event);
    else setHovered(null);
  };
  const releasePointer = (event) => {
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  };
  const handlePointerUp = (event) => {
    const activePointers = activePointersRef.current;
    activePointers.delete(event.pointerId);
    const pinch = pinchRef.current;
    if (pinch?.pointerIds.includes(event.pointerId)) {
      pinchRef.current = null;
      suppressClickRef.current = true;
      const remainingTouch = [...activePointers.entries()].find(([, pointer]) => pointer.pointerType === 'touch');
      if (remainingTouch) {
        const [pointerId, pointer] = remainingTouch;
        dragRef.current = {
          pointerId,
          startX: pointer.x,
          startY: pointer.y,
          startPan: pan,
          moved: true
        };
        setIsPanning(true);
      } else {
        dragRef.current = null;
        setIsPanning(false);
      }
      releasePointer(event);
      return;
    }
    const drag = dragRef.current;
    if (drag?.pointerId === event.pointerId) {
      suppressClickRef.current = drag.moved;
      dragRef.current = null;
      setIsPanning(false);
    }
    releasePointer(event);
  };
  const handlePointerCancel = (event) => {
    activePointersRef.current.delete(event.pointerId);
    const pinch = pinchRef.current;
    if (pinch?.pointerIds.includes(event.pointerId)) {
      pinchRef.current = null;
      dragRef.current = null;
      activePointersRef.current.clear();
      suppressClickRef.current = false;
      setIsPanning(false);
      return;
    }
    if (dragRef.current?.pointerId === event.pointerId) {
      dragRef.current = null;
      suppressClickRef.current = false;
      setIsPanning(false);
    }
  };
  const handleCanvasClick = () => {
    if (suppressClickRef.current) {
      suppressClickRef.current = false;
      return;
    }
    if (hovered) setPinnedId(hovered.node.id);
  };

  return (
    <main style={{ height: '100vh', overflow: 'hidden', background: '#070d19', color: '#e2e8f0', display: 'flex', flexDirection: 'column', fontFamily: 'Inter, system-ui, sans-serif' }}>
      <header style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0.65rem 1rem', background: '#0f172a', borderBottom: '1px solid #263552', gap: '0.75rem', flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
          {onBack && <button type="button" onClick={onBack} style={{ background: '#162238', color: '#e2e8f0', border: '1px solid #263552', borderRadius: 6, padding: '0.32rem 0.65rem', cursor: 'pointer' }}>← Back</button>}
          <strong>Soliton Bus & Hybrid Circuit Simulator</strong>
          <span style={{ fontSize: '0.74rem', padding: '0.18rem 0.55rem', borderRadius: 999, background: '#162238', border: '1px solid #263552', color: wasmStatus === 'wasm' ? '#34d399' : '#fbbf24' }}>
            {wasmStatus === 'wasm' ? `LIVE WASM (${snapshot.backend})` : wasmStatus === 'loading' ? 'Loading WASM…' : 'JS Fallback'}
          </span>
        </div>
        <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
          {WORKBENCH_MODES.map((m) => (
            <button key={m.id} type="button" onClick={() => setMode(m.id)} style={{ background: mode === m.id ? 'rgba(56,189,248,0.18)' : 'transparent', color: mode === m.id ? '#38bdf8' : '#94a3b8', border: `1px solid ${mode === m.id ? '#38bdf8' : '#263552'}`, borderRadius: 6, padding: '0.3rem 0.65rem', cursor: 'pointer', fontSize: '0.78rem' }}>
              {m.label}
            </button>
          ))}
        </div>
      </header>

      <TelemetryHud
        label="Soliton Bus and Circuit HUD"
        items={hudItems}
        className="soliton-bus-hud"
        layout="inline"
        visible={showHud}
        compact={hudCompact}
        opacity={hudOpacity}
      />

      <section style={{
        flex: 1,
        minHeight: 0,
        display: 'grid',
        gridTemplateColumns: mobileCanvasLayout ? 'minmax(0, 1fr)' : '275px minmax(0, 1fr) 295px',
        gridTemplateRows: mobileCanvasLayout ? 'minmax(100px, 0.8fr) minmax(180px, 1.4fr) minmax(100px, 0.8fr)' : undefined,
        overflow: 'hidden'
      }}>
        <aside style={{ background: '#0f172a', borderRight: '1px solid #263552', padding: '0.75rem', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
          <label style={{ fontSize: '0.72rem', textTransform: 'uppercase', color: '#94a3b8' }}>Preset
            <select onChange={(e) => { const pr = SOLITON_BUS_PRESETS.find((x) => x.id === e.target.value); if (pr) setParams({ ...pr.params }); }} style={{ width: '100%', marginTop: 4, background: '#162238', color: '#e2e8f0', border: '1px solid #263552', borderRadius: 6, padding: '0.35rem' }}>
              {SOLITON_BUS_PRESETS.map((pr) => <option key={pr.id} value={pr.id}>{pr.label}</option>)}
            </select>
          </label>
          {PARAM_SLIDERS.map((s) => (
            <label key={s.key} style={{ display: 'flex', flexDirection: 'column', gap: 2, fontSize: '0.75rem' }}>
              <span style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>{s.label}</span><strong style={{ color: '#38bdf8' }}>{params[s.key]}</strong>
              </span>
              <input type="range" min={s.min} max={s.max} step={s.step} value={params[s.key]} onChange={(e) => setParams((prev) => ({ ...prev, [s.key]: Number(e.target.value) }))} style={{ width: '100%', accentColor: '#38bdf8' }} />
            </label>
          ))}
          {mode === 'operator-circuit' && (
            <fieldset style={{ border: '1px solid #263552', borderRadius: 6, padding: '0.5rem', display: 'flex', flexDirection: 'column', gap: '0.4rem', margin: 0 }}>
              <legend style={{ fontSize: '0.68rem', textTransform: 'uppercase', color: '#94a3b8', padding: '0 4px' }}>Quantum operator (21)</legend>
              <label style={{ fontSize: '0.72rem' }}>Apply operator
                <select value={operatorSettings.operator} onChange={(event) => {
                  const operator = OAM_OPERATOR_OPTIONS.find(({ value }) => value === event.target.value);
                  if (operator) setOperatorSettings((current) => ({ ...current, operator: operator.value, quditDimension: Math.max(current.quditDimension, operator.minimumQuditDimension) }));
                }} style={{ width: '100%', marginTop: 3, background: '#162238', color: '#e2e8f0', border: '1px solid #263552', borderRadius: 6, padding: '0.35rem' }}>
                  {OAM_OPERATOR_OPTIONS.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
                </select>
              </label>
              {operatorMetadata.type !== 'unary' && <>
                <label style={{ fontSize: '0.72rem' }}>OAM qudit dimension
                  <select value={operatorSettings.quditDimension} onChange={(event) => setOperatorSettings((current) => ({ ...current, quditDimension: Number(event.target.value) }))} style={{ width: '100%', marginTop: 3, background: '#162238', color: '#e2e8f0', border: '1px solid #263552', borderRadius: 6, padding: '0.35rem' }}>
                    {QUDIT_DIMENSIONS.filter((dimension) => dimension >= operatorMetadata.minimumQuditDimension).map((dimension) => <option key={dimension} value={dimension}>{dimension} levels</option>)}
                  </select>
                </label>
                <span style={{ fontSize: '0.68rem', color: '#94a3b8' }}>{operatorMetadata.arity}-register operation · {operatorMetadata.registers.join(' × ')}</span>
              </>}
              {operatorMetadata.parameter && <label style={{ fontSize: '0.72rem' }}>{operatorMetadata.parameter.name} ({operatorMetadata.parameter.symbol})
                <input type="range" min={operatorMetadata.parameter.min} max={operatorMetadata.parameter.max} step={1} value={operatorSettings.angleDegrees} onChange={(event) => setOperatorSettings((current) => ({ ...current, angleDegrees: Number(event.target.value) }))} style={{ width: '100%', accentColor: '#38bdf8' }} />
                <span style={{ color: '#38bdf8' }}>{operatorSettings.angleDegrees}°</span>
              </label>}
              <label style={{ fontSize: '0.72rem' }}>Input mode A
                <select value={operatorSettings.modeA} onChange={(event) => setOperatorSettings((current) => ({ ...current, modeA: Number(event.target.value) }))} style={{ width: '100%', marginTop: 3, background: '#162238', color: '#e2e8f0', border: '1px solid #263552', borderRadius: 6, padding: '0.35rem' }}>
                  {OAM_MODES.map((orbitalMode) => <option key={orbitalMode} value={orbitalMode}>ℓ = {orbitalMode}</option>)}
                </select>
              </label>
              <label style={{ fontSize: '0.72rem' }}>Input mode B
                <select value={operatorSettings.modeB} onChange={(event) => setOperatorSettings((current) => ({ ...current, modeB: Number(event.target.value) }))} style={{ width: '100%', marginTop: 3, background: '#162238', color: '#e2e8f0', border: '1px solid #263552', borderRadius: 6, padding: '0.35rem' }}>
                  {OAM_MODES.map((orbitalMode) => <option key={orbitalMode} value={orbitalMode}>ℓ = {orbitalMode}</option>)}
                </select>
              </label>
              <label style={{ fontSize: '0.72rem' }}>Input amplitudes A / B
                <div style={{ display: 'flex', gap: 6 }}>
                  {[['amplitudeA', 'A'], ['amplitudeB', 'B']].map(([key, rail]) => <label key={key} style={{ flex: 1, color: '#94a3b8' }}>{rail}: {operatorSettings[key].toFixed(2)}
                    <input aria-label={`Input amplitude ${rail}`} type="range" min={0} max={1} step={0.05} value={operatorSettings[key]} onChange={(event) => setOperatorSettings((current) => ({ ...current, [key]: Number(event.target.value) }))} style={{ width: '100%', accentColor: '#38bdf8' }} />
                  </label>)}
                </div>
              </label>
              <label style={{ fontSize: '0.72rem' }}>Input phases A / B (degrees)
                <div style={{ display: 'flex', gap: 6 }}>
                  {[['phaseA', 'A'], ['phaseB', 'B']].map(([key, rail]) => <label key={key} style={{ flex: 1, color: '#94a3b8' }}>{rail}: {operatorSettings[key]}°
                    <input aria-label={`Input phase ${rail}`} type="range" min={-180} max={180} step={5} value={operatorSettings[key]} onChange={(event) => setOperatorSettings((current) => ({ ...current, [key]: Number(event.target.value) }))} style={{ width: '100%', accentColor: '#38bdf8' }} />
                  </label>)}
                </div>
              </label>
            </fieldset>
          )}
          <button type="button" onClick={() => setRunning((r) => !r)} style={{ background: '#162238', color: '#e2e8f0', border: '1px solid #263552', borderRadius: 6, padding: '0.4rem', cursor: 'pointer' }}>
            {running ? 'Pause Pulses' : 'Resume Pulses'}
          </button>
          <fieldset style={{ border: '1px solid #263552', borderRadius: 6, padding: '0.45rem 0.55rem', display: 'flex', flexDirection: 'column', gap: '0.35rem', margin: 0 }}>
            <legend style={{ fontSize: '0.68rem', textTransform: 'uppercase', color: '#94a3b8', padding: '0 4px' }}>Telemetry HUD</legend>
            <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.74rem', cursor: 'pointer' }}>
              <input type="checkbox" checked={showHud} onChange={(e) => setShowHud(e.target.checked)} />
              <span>Show HUD</span>
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.74rem', cursor: 'pointer' }}>
              <input type="checkbox" checked={hudCompact} onChange={(e) => setHudCompact(e.target.checked)} disabled={!showHud} />
              <span>Compact HUD</span>
            </label>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 2, fontSize: '0.72rem' }}>
              <span style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>HUD opacity</span><strong style={{ color: '#38bdf8' }}>{Math.round(hudOpacity * 100)}%</strong>
              </span>
              <input type="range" min={0.3} max={1} step={0.05} value={hudOpacity} disabled={!showHud} onChange={(e) => setHudOpacity(Number(e.target.value))} style={{ width: '100%', accentColor: '#38bdf8' }} />
            </label>
          </fieldset>
          {snapshot.warnings.map((w) => (
            <div key={w} style={{ background: 'rgba(251,113,133,0.12)', border: '1px solid rgba(251,113,133,0.45)', color: '#fecdd3', borderRadius: 6, padding: '0.45rem', fontSize: '0.72rem' }}>{w}</div>
          ))}
        </aside>

        <div ref={canvasWrapRef} onWheel={handleCanvasWheel} style={{ position: 'relative', minWidth: 0, minHeight: 0, overflow: 'hidden', background: 'radial-gradient(circle at 50% 45%, #11203d 0%, #070d19 72%)' }}>
          <canvas
            ref={canvasRef}
            data-pan-x={pan.x}
            data-pan-y={pan.y}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerCancel}
            onLostPointerCapture={handlePointerUp}
            onPointerLeave={(event) => {
              if (event.pointerType === 'mouse' && !dragRef.current) setHovered(null);
            }}
            onClick={handleCanvasClick}
            style={{
              position: 'absolute',
              inset: 0,
              width: '100%',
              height: '100%',
              display: 'block',
              touchAction: 'none',
              cursor: isPanning ? 'grabbing' : 'grab'
            }}
          />
          <div role="toolbar" aria-label="Canvas zoom controls" style={{ position: 'absolute', top: 10, right: 10, zIndex: 2, display: 'flex', alignItems: 'center', gap: 4, padding: '4px', background: 'rgba(15,23,42,0.88)', border: '1px solid #263552', borderRadius: 8 }}>
            <button type="button" aria-label="Zoom out" title="Zoom out" disabled={zoom <= SOLITON_BUS_MIN_ZOOM} onClick={zoomOut} style={{ width: 28, height: 28, background: '#162238', color: zoom <= SOLITON_BUS_MIN_ZOOM ? '#475569' : '#e2e8f0', border: '1px solid #263552', borderRadius: 6, cursor: zoom <= SOLITON_BUS_MIN_ZOOM ? 'not-allowed' : 'pointer', fontSize: '1rem', lineHeight: 1 }}>−</button>
            <span aria-live="polite" style={{ minWidth: 42, textAlign: 'center', fontSize: '0.72rem', color: '#94a3b8', fontVariantNumeric: 'tabular-nums' }}>{Math.round(zoom * 100)}%</span>
            <button type="button" aria-label="Zoom in" title="Zoom in" disabled={zoom >= SOLITON_BUS_MAX_ZOOM} onClick={zoomIn} style={{ width: 28, height: 28, background: '#162238', color: zoom >= SOLITON_BUS_MAX_ZOOM ? '#475569' : '#e2e8f0', border: '1px solid #263552', borderRadius: 6, cursor: zoom >= SOLITON_BUS_MAX_ZOOM ? 'not-allowed' : 'pointer', fontSize: '1rem', lineHeight: 1 }}>+</button>
            <button type="button" aria-label="Reset zoom" title="Reset zoom and pan" disabled={zoom === 1 && pan.x === 0 && pan.y === 0} onClick={resetZoom} style={{ height: 28, padding: '0 8px', background: '#162238', color: zoom === 1 && pan.x === 0 && pan.y === 0 ? '#475569' : '#38bdf8', border: '1px solid #263552', borderRadius: 6, cursor: zoom === 1 && pan.x === 0 && pan.y === 0 ? 'not-allowed' : 'pointer', fontSize: '0.72rem' }}>Reset</button>
            {viewStorageWarning && <span role="alert" style={{ color: '#fbbf24', fontSize: '0.65rem', padding: '0 4px' }}>View settings not saved</span>}
          </div>
          {hovered && (
            <div role="tooltip" style={{ position: 'absolute', pointerEvents: 'none', left: Math.max(8, Math.min((hovered.width || 600) - 258, hovered.x + 14)), top: Math.max(8, Math.min((hovered.height || 400) - 120, hovered.y - 12)), background: 'rgba(15,23,42,0.96)', border: '1px solid #38bdf8', borderRadius: 8, padding: '0.55rem 0.7rem', fontSize: '0.74rem', maxWidth: 250, boxShadow: '0 10px 30px rgba(0,0,0,0.5)' }}>
              <div style={{ fontWeight: 700, color: '#38bdf8', marginBottom: 4 }}>{hovered.node.label}</div>
              <div>I / Φ: <b>{hovered.node.intensity.toFixed(3)} / {hovered.node.phase_rad.toFixed(2)} rad</b></div>
              <div>V / P: <b>{hovered.node.voltage_v.toFixed(3)} V / {hovered.node.power_mw.toFixed(1)} mW</b></div>
              <div>ℓ / QFIM: <b>{hovered.node.oam_charge} / {hovered.node.qfim.toFixed(0)}</b></div>
              <div>Tap: <b>{hovered.node.measurement_tap}</b></div>
            </div>
          )}
        </div>

        <aside style={{ background: '#0f172a', borderLeft: '1px solid #263552', padding: '0.75rem', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
          {circuitHandoff && <section aria-label="Circuit readout handoff" style={{ background: '#162238', border: '1px solid #38bdf8', borderRadius: 8, padding: '0.65rem', fontSize: '0.72rem', display: 'flex', flexDirection: 'column', gap: 4 }}>
            <strong style={{ color: '#38bdf8' }}>Circuit payload → Stage 6 readout</strong>
            <span>{circuitHandoff.sourceDomain} · {circuitHandoff.instructionCount} instruction(s) · ΣI {circuitHandoff.measurements.totalIntensity.toFixed(4)}</span>
            <span>Bus backend: {circuitHandoff.busBackend}</span>
            <small style={{ color: '#94a3b8', lineHeight: 1.35 }}>Readout handoff only. Circuit data is displayed beside bus telemetry; no unsupported physical coupling is inferred.</small>
          </section>}
          {mode === 'operator-circuit' ? <>
            <h3 style={{ margin: 0, fontSize: '0.74rem', textTransform: 'uppercase', color: '#94a3b8' }}>Operator Output</h3>
            <div style={{ background: '#162238', border: '1px solid #263552', borderRadius: 8, padding: '0.65rem', fontSize: '0.75rem', display: 'flex', flexDirection: 'column', gap: 5 }}>
              <strong style={{ color: '#38bdf8' }}>{operatorMetadata.label}</strong>
              <span>{operatorMetadata.arity}-register · {operatorMetadata.matrixDimension} · {operatorMetadata.matrixKind}</span>
              <span>Total intensity: <b>{operatorCircuit.measurement.totalIntensity.toFixed(4)}</b></span>
              <span>Rail probabilities: <b>{operatorCircuit.measurement.railProbabilities.map((probability) => `${(probability * 100).toFixed(1)}%`).join(' / ')}</b></span>
              <span>Matrix size: <b>{operatorCircuit.matrix.length} × {operatorCircuit.matrix.length}</b></span>
            </div>
            <h3 style={{ margin: '0.25rem 0 0', fontSize: '0.74rem', textTransform: 'uppercase', color: '#94a3b8' }}>Output OAM Distribution</h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 3, fontSize: '0.68rem' }}>
              {OAM_MODES.map((orbitalMode, modeIndex) => <div key={orbitalMode} style={{ display: 'grid', gridTemplateColumns: '42px 1fr 1fr', gap: 4, padding: '0.2rem 0.35rem', background: '#162238', border: '1px solid #263552', borderRadius: 5 }}>
                <b>ℓ {orbitalMode}</b>
                {[0, 1].map((rail) => {
                  const amplitude = operatorCircuit.output[modeIndex][rail];
                  return <span key={rail} style={{ color: rail === 0 ? '#38bdf8' : '#34d399' }}>{rail === 0 ? 'A' : 'B'}: {(amplitude.re ** 2 + amplitude.im ** 2).toFixed(3)}</span>;
                })}
              </div>)}
            </div>
            <details style={{ fontSize: '0.7rem' }}>
              <summary>Operator table ({OAM_OPERATOR_OPTIONS.length})</summary>
              <div style={{ overflowX: 'auto', marginTop: 5 }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.64rem' }}>
                  <thead><tr>{['Operator', 'Registers', 'Arity', 'Controls', 'Targets', 'Matrix'].map((heading) => <th key={heading} style={{ textAlign: 'left', padding: '3px', color: '#94a3b8', borderBottom: '1px solid #263552' }}>{heading}</th>)}</tr></thead>
                  <tbody>{OAM_OPERATOR_OPTIONS.map((operator) => <tr key={operator.value} style={{ background: operator.value === operatorSettings.operator ? 'rgba(56,189,248,0.12)' : 'transparent' }}>
                    <td title={operator.label} style={{ padding: '3px', borderBottom: '1px solid #1e293b' }}>{operator.value}</td>
                    <td style={{ padding: '3px', borderBottom: '1px solid #1e293b' }}>{operator.registers.join(' × ')}</td>
                    <td style={{ padding: '3px', borderBottom: '1px solid #1e293b' }}>{operator.arity}</td>
                    <td style={{ padding: '3px', borderBottom: '1px solid #1e293b' }}>{operator.controls.join('; ') || '—'}</td>
                    <td style={{ padding: '3px', borderBottom: '1px solid #1e293b' }}>{operator.targets.join('; ')}</td>
                    <td style={{ padding: '3px', borderBottom: '1px solid #1e293b' }}>{operator.matrixDimension}</td>
                  </tr>)}</tbody>
                </table>
              </div>
            </details>
          </> : <>
          <h3 style={{ margin: 0, fontSize: '0.74rem', textTransform: 'uppercase', color: '#94a3b8' }}>Pinned Point Inspector</h3>
          {pinnedNode && (
            <div style={{ background: '#162238', border: '1px solid #263552', borderRadius: 8, padding: '0.65rem', fontSize: '0.75rem', display: 'flex', flexDirection: 'column', gap: 4 }}>
              <strong style={{ color: '#38bdf8' }}>{pinnedNode.label}</strong>
              <span style={{ alignSelf: 'flex-start', padding: '2px 8px', borderRadius: 999, fontSize: '0.66rem', background: pinnedNode.epistemic_status === 'pending-hardware' ? 'rgba(251,191,36,0.16)' : 'rgba(52,211,153,0.16)', color: pinnedNode.epistemic_status === 'pending-hardware' ? '#fbbf24' : '#34d399' }}>
                {pinnedNode.epistemic_status}
              </span>
              <div>Intensity I: <b>{pinnedNode.intensity.toFixed(4)}</b></div>
              <div>Phase Φ: <b>{pinnedNode.phase_rad.toFixed(4)} rad</b></div>
              <div>Chirp ∂ₓΦ: <b>{pinnedNode.chirp_rad_per_x.toFixed(3)}</b></div>
              <div>Group index n_g: <b>{pinnedNode.group_index.toFixed(2)}</b></div>
              <div>Voltage / Power: <b>{pinnedNode.voltage_v.toFixed(4)} V / {pinnedNode.power_mw.toFixed(2)} mW</b></div>
              <div>OAM ℓ / QFIM: <b>{pinnedNode.oam_charge} / {pinnedNode.qfim.toFixed(0)}</b></div>
              <div>Loss: <b>{pinnedNode.loss_db.toFixed(2)} dB</b></div>
              <div>Tap: <b>{pinnedNode.measurement_tap}</b></div>
              <div>Metric: <b style={{ color: '#34d399' }}>{pinnedNode.tap_metric}</b></div>
              <p style={{ margin: '4px 0 0', color: '#94a3b8', lineHeight: 1.35 }}>{pinnedNode.detail}</p>
            </div>
          )}
          <h3 style={{ margin: '0.25rem 0 0', fontSize: '0.74rem', textTransform: 'uppercase', color: '#94a3b8' }}>Measurement Taps (M0–M8)</h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: '0.71rem' }}>
            {snapshot.measurement_taps.map((t) => (
              <div key={t.id} style={{ display: 'flex', justifyContent: 'space-between', gap: 6, padding: '0.22rem 0.4rem', background: '#162238', border: '1px solid #263552', borderRadius: 5 }}>
                <b>{t.id}</b><span style={{ color: '#94a3b8', flex: 1 }}>{t.method}</span><span style={{ color: '#34d399' }}>{t.reference_metric}</span>
              </div>
            ))}
          </div>
          </>}
        </aside>
      </section>
    </main>
  );
}
