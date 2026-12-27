import {
  normalizeTelemetryHudConfig,
  normalizeTelemetryTone,
  validateTelemetryHudItems
} from './telemetry-hud.js';

export {
  normalizeTelemetryHudConfig,
  normalizeTelemetryTone,
  validateTelemetryHudItems
};

export function TelemetryHud({
  label,
  items,
  className = '',
  layout = 'overlay',
  visible = true,
  compact = false,
  opacity = 1,
  dock = 'top'
}) {
  const config = normalizeTelemetryHudConfig({ layout, visible, compact, opacity, dock });
  if (!config.visible) return null;
  const safeItems = validateTelemetryHudItems(items);
  if (safeItems.length === 0) return null;
  const classes = [
    'telemetry-hud',
    config.layout === 'inline' ? 'telemetry-hud--inline' : 'telemetry-hud--overlay',
    config.compact ? 'telemetry-hud--compact' : '',
    config.dock === 'bottom' ? 'telemetry-hud--bottom' : '',
    className
  ].filter(Boolean).join(' ');
  const style = config.opacity < 1 ? { '--telemetry-hud-opacity': String(config.opacity) } : undefined;
  return (
    <div className={classes} style={style} role="region" aria-label={label}>
      {safeItems.map((item) => (
        <div key={item.id}>
          <span>{item.label}</span>
          <strong className={item.tone ? `is-${item.tone}` : undefined}>{item.value}</strong>
        </div>
      ))}
    </div>
  );
}