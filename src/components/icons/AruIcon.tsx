import React, { useId, useMemo, useSyncExternalStore } from 'react';
import {
  resolveIconColor,
  resolveIconOpacity,
  type AruIconDefinition,
  type IconPrimitive,
  type IconThemeMode,
} from './aruIconTypes';
import { getAruIconDefinition, type AruIconLookupName } from './aruIconRegistry';
import { ARU_SHARED_GRADIENTS } from './sharedGradients';

export interface AruIconBaseProps {
  /** Logical edge size in px. */
  size?: number;
  /** Selected / active visual state. */
  active?: boolean;
  /** Optional explicit theme override (used by side-by-side previews); otherwise tracks root `.dark`. */
  theme?: IconThemeMode;
  /** Accessible title; omit when adjacent label already describes the control. */
  label?: string;
  className?: string;
  style?: React.CSSProperties;
}

export interface AruIconGlyphProps extends AruIconBaseProps {
  def: AruIconDefinition;
}

export interface AruIconProps extends AruIconBaseProps {
  name: AruIconLookupName;
}

const domThemeListeners = new Set<() => void>();
let domThemeObserver: MutationObserver | null = null;

function subscribeDomTheme(listener: () => void): () => void {
  domThemeListeners.add(listener);
  if (typeof document !== 'undefined' && typeof MutationObserver !== 'undefined' && !domThemeObserver) {
    domThemeObserver = new MutationObserver(() => {
      domThemeListeners.forEach((cb) => cb());
    });
    domThemeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class'],
    });
  }
  return () => {
    domThemeListeners.delete(listener);
    if (domThemeListeners.size === 0 && domThemeObserver) {
      domThemeObserver.disconnect();
      domThemeObserver = null;
    }
  };
}

function readDomTheme(): IconThemeMode {
  if (typeof document === 'undefined') return 'light';
  return document.documentElement.classList.contains('dark') ? 'dark' : 'light';
}

function getServerTheme(): IconThemeMode {
  return 'light';
}

function renderWebPrimitive(
  p: IconPrimitive,
  idx: number,
  mode: IconThemeMode,
  active: boolean,
  gradientIdMap: Readonly<Record<string, string>> | undefined,
  clipIdMap: Readonly<Record<string, string>> | undefined,
): React.ReactNode {
  if (p.kind === 'g') {
    const clipUrl = p.clipPath && clipIdMap?.[p.clipPath] ? `url(#${clipIdMap[p.clipPath]})` : undefined;
    return (
      <g key={idx} transform={p.transform} clipPath={clipUrl} opacity={p.opacity}>
        {p.children.map((child, childIdx) =>
          renderWebPrimitive(child, childIdx, mode, active, gradientIdMap, clipIdMap),
        )}
      </g>
    );
  }

  const fill = resolveIconColor(p.fill, mode, active, gradientIdMap);
  const fillOpacity = resolveIconOpacity(p.fillOpacity, mode, active);
  const stroke = resolveIconColor(p.stroke, mode, active, gradientIdMap);
  const common = {
    fill: fill ?? 'none',
    fillOpacity,
    stroke,
    strokeWidth: p.strokeWidth,
    strokeLinecap: p.strokeLinecap,
    strokeLinejoin: p.strokeLinejoin,
    strokeDasharray: p.strokeDasharray,
    opacity: p.opacity,
  };

  switch (p.kind) {
    case 'path':
      return <path key={idx} d={p.d} {...common} />;
    case 'rect':
      return <rect key={idx} x={p.x} y={p.y} width={p.width} height={p.height} rx={p.rx} ry={p.ry} {...common} />;
    case 'circle':
      return <circle key={idx} cx={p.cx} cy={p.cy} r={p.r} {...common} />;
    case 'ellipse':
      return <ellipse key={idx} cx={p.cx} cy={p.cy} rx={p.rx} ry={p.ry} {...common} />;
    case 'line':
      return <line key={idx} x1={p.x1} y1={p.y1} x2={p.x2} y2={p.y2} {...common} />;
    case 'polygon':
      return <polygon key={idx} points={p.points} {...common} />;
    default:
      return null;
  }
}

/**
 * Low-level canonical ARU SVG glyph renderer.
 * Callers needing only 1 icon can import this + a single `definitions/*.ts` file
 * to avoid bundling the full 40-icon registry.
 */
export const AruIconGlyph: React.FC<AruIconGlyphProps> = React.memo(function AruIconGlyph({
  def,
  size = 22,
  active = false,
  theme,
  label,
  className,
  style,
}) {
  const domTheme = useSyncExternalStore(subscribeDomTheme, readDomTheme, getServerTheme);
  const resolvedMode: IconThemeMode = theme ?? domTheme;
  const rawUid = useId();
  const safeUid = rawUid.replace(/:/g, '_');

  const gradientIdMap = useMemo(() => {
    if (!def.gradientsUsed.length) return undefined;
    const map: Record<string, string> = {};
    for (const gradKey of def.gradientsUsed) {
      map[gradKey] = `aru-icon-${def.name}-${gradKey}-${safeUid}`;
    }
    return map;
  }, [def.gradientsUsed, def.name, safeUid]);

  const clipIdMap = useMemo(() => {
    if (!def.clipPaths?.length) return undefined;
    const map: Record<string, string> = {};
    for (const cp of def.clipPaths) {
      map[cp.key] = `aru-icon-${def.name}-clip-${cp.key}-${safeUid}`;
    }
    return map;
  }, [def.clipPaths, def.name, safeUid]);

  const isDecorative = !label;

  return (
    <svg
      width={size}
      height={size}
      viewBox={def.viewBox}
      fill="none"
      role={isDecorative ? undefined : 'img'}
      aria-label={isDecorative ? undefined : label}
      aria-hidden={isDecorative ? true : undefined}
      focusable="false"
      data-aru-icon={def.name}
      data-aru-active={active ? 'true' : 'false'}
      data-aru-theme={resolvedMode}
      className={className ? `inline-block shrink-0 select-none ${className}` : 'inline-block shrink-0 select-none'}
      style={style}
    >
      {isDecorative ? null : <title>{label}</title>}
      {(def.gradientsUsed.length > 0 && gradientIdMap) || (def.clipPaths?.length && clipIdMap) ? (
        <defs>
          {def.gradientsUsed.map((gradKey) => {
            const grad = ARU_SHARED_GRADIENTS[gradKey];
            const id = gradientIdMap?.[gradKey];
            if (!grad || !id) return null;
            return (
              <linearGradient key={gradKey} id={id} x1={grad.x1} y1={grad.y1} x2={grad.x2} y2={grad.y2}>
                {grad.stops.map((stop, idx) => (
                  <stop
                    key={`${gradKey}-${idx}`}
                    offset={stop.offset}
                    stopColor={resolveIconColor(stop.color, resolvedMode, active)}
                  />
                ))}
              </linearGradient>
            );
          })}
          {def.clipPaths?.map((cp) => {
            const id = clipIdMap?.[cp.key];
            if (!id) return null;
            return (
              <clipPath key={cp.key} id={id}>
                {cp.primitives.map((child, childIdx) =>
                  renderWebPrimitive(child, childIdx, resolvedMode, active, gradientIdMap, clipIdMap),
                )}
              </clipPath>
            );
          })}
        </defs>
      ) : null}

      {def.primitives.map((p, idx) =>
        renderWebPrimitive(p, idx, resolvedMode, active, gradientIdMap, clipIdMap),
      )}
    </svg>
  );
});

/** Registry-backed icon helper for dynamic navigation lists and previews. */
export const AruIcon: React.FC<AruIconProps> = React.memo(function AruIcon({ name, ...rest }) {
  return <AruIconGlyph def={getAruIconDefinition(name)} {...rest} />;
});

export default AruIcon;
