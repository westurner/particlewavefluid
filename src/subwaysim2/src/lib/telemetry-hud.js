const TONE_MAP = Object.freeze({
  safe: 'safe',
  ok: 'safe',
  warning: 'warning',
  warn: 'warning',
  danger: 'danger',
  error: 'danger'
});

export function normalizeTelemetryTone(tone) {
  if (!tone) return undefined;
  return TONE_MAP[String(tone).toLowerCase()] ?? undefined;
}

export function normalizeTelemetryHudConfig({
  layout = 'overlay',
  visible = true,
  compact = false,
  opacity = 1,
  dock = 'top'
} = {}) {
  const numOpacity = Number(opacity);
  const clampedOpacity = Number.isFinite(numOpacity) ? Math.min(1, Math.max(0.2, numOpacity)) : 1;
  return {
    layout: layout === 'inline' ? 'inline' : 'overlay',
    visible: Boolean(visible),
    compact: Boolean(compact),
    opacity: clampedOpacity,
    dock: dock === 'bottom' ? 'bottom' : 'top'
  };
}

export function validateTelemetryHudItems(items) {
  if (!Array.isArray(items)) return [];
  return items
    .filter((item) => item && typeof item === 'object' && item.label !== undefined && item.value !== undefined)
    .map((item) => ({
      id: item.id ?? String(item.label),
      label: String(item.label),
      value: String(item.value),
      tone: normalizeTelemetryTone(item.tone)
    }));
}
