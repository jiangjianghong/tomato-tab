import { useEffect, useRef, useState } from 'react';
import { formatInt } from './adminFormatters';

/** 计算整齐的刻度数组，确保顶部刻度严格高于最大值（若为整数计数则步长取整数） */
function computeTicks(maxVal: number, integerOnly = true, targetCount = 4): number[] {
  const safeMax = Math.max(0, maxVal);
  if (safeMax === 0) {
    return integerOnly ? [0, 1, 2, 3, 4] : [0, 0.25, 0.5, 0.75, 1];
  }
  const raw = safeMax / targetCount;
  const mag = Math.pow(10, Math.floor(Math.log10(raw)));
  let step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) || 10 * mag;
  if (integerOnly) {
    step = Math.max(1, Math.ceil(step));
  }
  let top = Math.ceil(safeMax / step) * step;
  if (top <= safeMax) top += step;
  const ticks: number[] = [];
  for (let v = 0; v <= top + step * 0.01; v += step) {
    ticks.push(Math.round(v * 1000) / 1000);
  }
  return ticks;
}

/** 计算均匀步长的 X 轴刻度索引，避免末位压缩或重叠 */
function pickXIndices(length: number, plotWidth: number, avgLabelWidth = 42): number[] {
  if (length <= 1) return length === 1 ? [0] : [];
  const cap = Math.max(2, Math.min(8, Math.floor(plotWidth / (avgLabelWidth + 20))));
  if (length <= cap) return Array.from({ length }, (_, i) => i);

  let bestStep = Math.ceil((length - 1) / (cap - 1));
  // 优先寻找能恰好落在末位索引的步长
  for (let step = 1; step < length; step++) {
    const count = Math.floor((length - 1) / step) + 1;
    if (count <= cap && (length - 1) % step === 0 && count >= Math.max(3, Math.ceil(cap * 0.6))) {
      bestStep = step;
      break;
    }
  }

  const out: number[] = [];
  for (let i = 0; i < length; i += bestStep) {
    out.push(i);
  }
  return out;
}

function useContainerWidth(fallback = 560) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [width, setWidth] = useState<number>(fallback);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = () => {
      const next = Math.round(el.clientWidth);
      if (next > 0) setWidth(next);
    };
    update();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  return { ref, width };
}

/* ==================== Line Chart ==================== */

export interface LineSeriesPoint {
  label: string;
  fullLabel?: string;
  value: number;
  secondaryValue?: number;
}

interface AdminLineChartProps {
  data: LineSeriesPoint[];
  seriesName: string;
  secondaryName?: string;
  height?: number;
  unit?: string;
  showArea?: boolean;
  annotatePeak?: boolean;
  ariaLabel: string;
}

export function AdminLineChart({
  data,
  seriesName,
  secondaryName,
  height = 224,
  unit = '',
  showArea = true,
  annotatePeak = true,
  ariaLabel,
}: AdminLineChartProps) {
  const { ref, width } = useContainerWidth(640);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const values = data.map((d) => d.value);
  const secondaryValues = secondaryName ? data.map((d) => d.secondaryValue ?? 0) : [];
  const maxVal = Math.max(0, ...values, ...secondaryValues);
  const yTicks = computeTicks(maxVal, true, 4);
  const yTop = yTicks[yTicks.length - 1] || 1;

  const peakVal = values.length ? Math.max(...values) : 0;
  const peakIdx = peakVal > 0 ? values.indexOf(peakVal) : -1;
  const showPeakTag = annotatePeak && peakIdx >= 0 && data.length >= 4;

  const padT = showPeakTag ? 24 : 10;
  const padB = 26;
  const maxTickChars = Math.max(...yTicks.map((t) => formatInt(t).length));
  const padL = Math.max(36, maxTickChars * 8 + 14);
  const padR = 12;
  const plotW = Math.max(120, width - padL - padR);
  const plotH = Math.max(80, height - padT - padB);

  const xOf = (i: number) =>
    data.length <= 1 ? padL + plotW / 2 : padL + (i / (data.length - 1)) * plotW;
  const yOf = (v: number) => padT + plotH * (1 - Math.max(0, v) / yTop);

  const primaryPath = data
    .map((d, i) => `${i === 0 ? 'M' : 'L'}${xOf(i).toFixed(1)} ${yOf(d.value).toFixed(1)}`)
    .join(' ');

  const secondaryPath = secondaryName
    ? data
        .map(
          (d, i) =>
            `${i === 0 ? 'M' : 'L'}${xOf(i).toFixed(1)} ${yOf(d.secondaryValue ?? 0).toFixed(1)}`
        )
        .join(' ')
    : '';

  const areaPath =
    showArea && data.length > 1
      ? `${primaryPath} L${xOf(data.length - 1).toFixed(1)} ${yOf(0).toFixed(1)} L${xOf(0).toFixed(1)} ${yOf(0).toFixed(1)} Z`
      : '';

  const xIndices = pickXIndices(data.length, plotW, 40);

  const handlePointerMove = (e: React.PointerEvent<SVGRectElement>) => {
    if (!data.length) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = e.clientX - rect.left;
    const ratio = Math.max(0, Math.min(1, relX / Math.max(1, rect.width)));
    const idx = Math.round(ratio * (data.length - 1));
    setHoverIdx(idx);
  };

  const activePoint = hoverIdx !== null ? data[hoverIdx] : null;
  const tooltipX =
    hoverIdx !== null
      ? Math.min(Math.max(padL, xOf(hoverIdx) + 12), Math.max(padL, width - 168))
      : 0;

  return (
    <div ref={ref} className="admin-chart-wrap">
      <svg
        width="100%"
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={ariaLabel}
        style={{ display: 'block', overflow: 'visible', fontVariantNumeric: 'tabular-nums' }}
      >
        {/* Horizontal gridlines + Y ticks */}
        {yTicks.map((tick) => {
          const yy = yOf(tick);
          return (
            <g key={tick}>
              <line
                x1={padL}
                x2={width - padR}
                y1={yy}
                y2={yy}
                stroke="var(--a-chart-grid)"
                strokeWidth={tick === 0 ? 1.25 : 1}
                shapeRendering="crispEdges"
              />
              <text
                x={padL - 8}
                y={yy + 4}
                textAnchor="end"
                fontSize={12}
                fill="var(--a-faint)"
              >
                {formatInt(tick)}
              </text>
            </g>
          );
        })}

        {/* X labels */}
        {xIndices.map((idx) => {
          const xx = xOf(idx);
          const anchor = idx === 0 ? 'start' : idx === data.length - 1 ? 'end' : 'middle';
          return (
            <text
              key={idx}
              x={xx}
              y={height - 6}
              textAnchor={anchor}
              fontSize={12}
              fill="var(--a-faint)"
            >
              {data[idx].label}
            </text>
          );
        })}

        {/* Subtle flat area tint under main line (<= 14%, no gradient) */}
        {areaPath && <path d={areaPath} fill="var(--a-chart-fill)" />}

        {/* Secondary comparison line */}
        {secondaryPath && (
          <path
            d={secondaryPath}
            fill="none"
            stroke="var(--a-chart-2)"
            strokeWidth={1.75}
            strokeDasharray="4 3"
            strokeLinejoin="round"
          />
        )}

        {/* Primary straight-segment line */}
        {primaryPath && (
          <path
            d={primaryPath}
            fill="none"
            stroke="var(--a-chart-1)"
            strokeWidth={2}
            strokeLinejoin="round"
            strokeLinecap="round"
          />
        )}

        {/* Single-point fallback dot */}
        {data.length === 1 && (
          <circle
            cx={xOf(0)}
            cy={yOf(data[0].value)}
            r={3.5}
            fill="var(--a-chart-1)"
          />
        )}

        {/* Peak annotation in reserved lane above plot */}
        {showPeakTag && (
          <g>
            <line
              x1={xOf(peakIdx)}
              x2={xOf(peakIdx)}
              y1={14}
              y2={yOf(peakVal) - 4}
              stroke="var(--a-control)"
              strokeWidth={1}
              strokeDasharray="2 2"
            />
            <text
              x={
                xOf(peakIdx) > width - 110
                  ? xOf(peakIdx) - 5
                  : xOf(peakIdx) + 5
              }
              y={12}
              textAnchor={xOf(peakIdx) > width - 110 ? 'end' : 'start'}
              fontSize={12}
              fill="var(--a-muted)"
            >
              峰值 {formatInt(peakVal)}
              {unit} ({data[peakIdx].label})
            </text>
          </g>
        )}

        {/* Hover guide + active dot */}
        {hoverIdx !== null && activePoint && (
          <g>
            <line
              x1={xOf(hoverIdx)}
              x2={xOf(hoverIdx)}
              y1={padT}
              y2={padT + plotH}
              stroke="var(--a-control-hover)"
              strokeWidth={1}
            />
            <circle
              cx={xOf(hoverIdx)}
              cy={yOf(activePoint.value)}
              r={4}
              fill="var(--a-surface)"
              stroke="var(--a-chart-1)"
              strokeWidth={2}
            />
            {secondaryName && activePoint.secondaryValue !== undefined && (
              <circle
                cx={xOf(hoverIdx)}
                cy={yOf(activePoint.secondaryValue)}
                r={3.5}
                fill="var(--a-surface)"
                stroke="var(--a-chart-2)"
                strokeWidth={2}
              />
            )}
          </g>
        )}

        {/* Pointer capture layer */}
        <rect
          x={padL}
          y={padT}
          width={plotW}
          height={plotH}
          fill="transparent"
          onPointerMove={handlePointerMove}
          onPointerLeave={() => setHoverIdx(null)}
        />
      </svg>

      {activePoint && (
        <div
          className="admin-chart-tooltip"
          style={{ left: tooltipX, top: 8 }}
        >
          <div style={{ color: 'var(--a-muted)', marginBottom: 2 }}>
            {activePoint.fullLabel || activePoint.label}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <span
              style={{
                width: 7,
                height: 7,
                borderRadius: 999,
                background: 'var(--a-chart-1)',
                flexShrink: 0,
              }}
            />
            <span>{seriesName}</span>
            <strong style={{ marginLeft: 'auto', fontWeight: 600 }}>
              {formatInt(activePoint.value)}
              {unit}
            </strong>
          </div>
          {secondaryName && activePoint.secondaryValue !== undefined && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 2 }}>
              <span
                style={{
                  width: 7,
                  height: 7,
                  borderRadius: 999,
                  background: 'var(--a-chart-2)',
                  flexShrink: 0,
                }}
              />
              <span>{secondaryName}</span>
              <strong style={{ marginLeft: 'auto', fontWeight: 600 }}>
                {formatInt(activePoint.secondaryValue)}
                {unit}
              </strong>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/* ==================== Bar Chart ==================== */

export interface BarDatum {
  label: string;
  fullLabel?: string;
  value: number;
}

interface AdminBarChartProps {
  data: BarDatum[];
  seriesName: string;
  height?: number;
  unit?: string;
  highlightIndices?: number[];
  xIndicesOverride?: number[];
  ariaLabel: string;
}

export function AdminBarChart({
  data,
  seriesName,
  height = 224,
  unit = '',
  highlightIndices,
  xIndicesOverride,
  ariaLabel,
}: AdminBarChartProps) {
  const { ref, width } = useContainerWidth(640);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const values = data.map((d) => d.value);
  const maxVal = Math.max(0, ...values);
  const yTicks = computeTicks(maxVal, true, 4);
  const yTop = yTicks[yTicks.length - 1] || 1;

  const padT = 10;
  const padB = 26;
  const maxTickChars = Math.max(...yTicks.map((t) => formatInt(t).length));
  const padL = Math.max(36, maxTickChars * 8 + 14);
  const padR = 8;
  const plotW = Math.max(120, width - padL - padR);
  const plotH = Math.max(80, height - padT - padB);

  const count = Math.max(1, data.length);
  const band = plotW / count;
  const barW = Math.max(3, Math.min(28, band * 0.62));
  const xCenter = (i: number) => padL + band * i + band / 2;
  const yOf = (v: number) => padT + plotH * (1 - Math.max(0, v) / yTop);

  const xIndices = xIndicesOverride || pickXIndices(data.length, plotW, 42);
  const hasHighlights = Boolean(highlightIndices && highlightIndices.length > 0);
  const activePoint = hoverIdx !== null ? data[hoverIdx] : null;
  const tooltipX =
    hoverIdx !== null
      ? Math.min(Math.max(padL, xCenter(hoverIdx) + 10), Math.max(padL, width - 160))
      : 0;

  return (
    <div ref={ref} className="admin-chart-wrap">
      <svg
        width="100%"
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={ariaLabel}
        style={{ display: 'block', overflow: 'visible', fontVariantNumeric: 'tabular-nums' }}
      >
        {yTicks.map((tick) => {
          const yy = yOf(tick);
          return (
            <g key={tick}>
              <line
                x1={padL}
                x2={width - padR}
                y1={yy}
                y2={yy}
                stroke="var(--a-chart-grid)"
                strokeWidth={tick === 0 ? 1.25 : 1}
                shapeRendering="crispEdges"
              />
              <text
                x={padL - 8}
                y={yy + 4}
                textAnchor="end"
                fontSize={12}
                fill="var(--a-faint)"
              >
                {formatInt(tick)}
              </text>
            </g>
          );
        })}

        {xIndices.map((idx) => {
          if (!data[idx]) return null;
          const xx = xCenter(idx);
          return (
            <text
              key={idx}
              x={xx}
              y={height - 6}
              textAnchor="middle"
              fontSize={12}
              fill="var(--a-faint)"
            >
              {data[idx].label}
            </text>
          );
        })}

        {data.map((d, i) => {
          const h = Math.max(0, yOf(0) - yOf(d.value));
          const isLit = !hasHighlights || Boolean(highlightIndices?.includes(i));
          const isHovered = hoverIdx === i;
          return (
            <g key={`${d.label}-${i}`}>
              <rect
                x={xCenter(i) - barW / 2}
                y={yOf(d.value)}
                width={barW}
                height={h}
                rx={2}
                fill={isLit || isHovered ? 'var(--a-chart-1)' : 'var(--a-chart-muted)'}
                opacity={hoverIdx !== null && !isHovered ? 0.65 : 1}
              />
              <rect
                x={padL + band * i}
                y={padT}
                width={band}
                height={plotH}
                fill="transparent"
                onPointerEnter={() => setHoverIdx(i)}
                onPointerLeave={() => setHoverIdx(null)}
              />
            </g>
          );
        })}
      </svg>

      {activePoint && (
        <div
          className="admin-chart-tooltip"
          style={{ left: tooltipX, top: 8 }}
        >
          <div style={{ color: 'var(--a-muted)', marginBottom: 2 }}>
            {activePoint.fullLabel || activePoint.label}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <span
              style={{
                width: 7,
                height: 7,
                borderRadius: 2,
                background: 'var(--a-chart-1)',
                flexShrink: 0,
              }}
            />
            <span>{seriesName}</span>
            <strong style={{ marginLeft: 'auto', fontWeight: 600 }}>
              {formatInt(activePoint.value)}
              {unit}
            </strong>
          </div>
        </div>
      )}
    </div>
  );
}

/* ==================== Ranked Bar List (row fill is the bar) ==================== */

export interface BarListRow {
  id: string;
  label: string;
  value: number;
  rank?: number;
}

interface AdminBarListProps {
  rows: BarListRow[];
  unit?: string;
}

export function AdminBarList({ rows, unit = '' }: AdminBarListProps) {
  const maxVal = Math.max(1, ...rows.map((r) => r.value));
  return (
    <ol
      style={{
        listStyle: 'none',
        margin: 0,
        padding: 0,
        display: 'grid',
        gap: 6,
        fontVariantNumeric: 'tabular-nums',
      }}
    >
      {rows.map((row, idx) => {
        const pct = Math.max(0, Math.min(100, (row.value / maxVal) * 100));
        return (
          <li
            key={row.id}
            style={{
              display: 'grid',
              gridTemplateColumns: 'minmax(0, 1fr) auto',
              alignItems: 'center',
              gap: 12,
            }}
          >
            <div
              style={{
                position: 'relative',
                padding: '7px 10px',
                borderRadius: 6,
                overflow: 'hidden',
                minWidth: 0,
                background: 'var(--a-well)',
              }}
            >
              <span
                aria-hidden="true"
                style={{
                  position: 'absolute',
                  inset: '0 auto 0 0',
                  width: `${pct}%`,
                  background: idx === 0 ? 'var(--a-accent-soft)' : 'var(--a-raised)',
                  borderRadius: 6,
                }}
              />
              <span
                style={{
                  position: 'relative',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  minWidth: 0,
                }}
              >
                {row.rank !== undefined && (
                  <span
                    style={{
                      width: 20,
                      fontSize: 12,
                      fontWeight: 500,
                      color: idx === 0 ? 'var(--a-accent-ink)' : 'var(--a-faint)',
                      flexShrink: 0,
                    }}
                  >
                    {row.rank}.
                  </span>
                )}
                <span
                  style={{
                    fontSize: 13,
                    fontWeight: idx === 0 ? 500 : 400,
                    color: 'var(--a-text)',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                  }}
                  title={row.label}
                >
                  {row.label}
                </span>
              </span>
            </div>
            <span
              style={{
                fontSize: 13,
                fontWeight: 500,
                color: 'var(--a-text)',
                textAlign: 'right',
                whiteSpace: 'nowrap',
              }}
            >
              {formatInt(row.value)}
              {unit && (
                <span style={{ color: 'var(--a-faint)', fontSize: 12, fontWeight: 400, marginLeft: 3 }}>
                  {unit}
                </span>
              )}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

/* ==================== Segmented Share Bar + Legend Table ==================== */

export interface ShareSegment {
  id: string;
  label: string;
  value: number;
  color: string;
}

export function AdminShareBar({
  segments,
  unit = '',
  ariaLabel,
}: {
  segments: ShareSegment[];
  unit?: string;
  ariaLabel: string;
}) {
  const total = segments.reduce((sum, s) => sum + s.value, 0);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      {/* 100% stacked track with 2px white seams */}
      <div
        role="img"
        aria-label={ariaLabel}
        style={{
          display: 'flex',
          width: '100%',
          height: 10,
          borderRadius: 4,
          overflow: 'hidden',
          gap: 2,
          background: 'var(--a-raised)',
        }}
      >
        {total > 0 &&
          segments
            .filter((s) => s.value > 0)
            .map((seg) => (
              <div
                key={seg.id}
                style={{
                  width: `${(seg.value / total) * 100}%`,
                  background: seg.color,
                  minWidth: 4,
                }}
                title={`${seg.label}: ${formatInt(seg.value)}${unit}`}
              />
            ))}
      </div>

      {/* Structured legend table */}
      <div className="admin-kv-list" style={{ fontVariantNumeric: 'tabular-nums' }}>
        {segments.map((seg) => {
          const share = total > 0 ? (seg.value / total) * 100 : 0;
          return (
            <div key={seg.id} className="admin-kv-row" style={{ padding: '8px 0' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                <span
                  style={{
                    width: 8,
                    height: 8,
                    borderRadius: 999,
                    background: seg.color,
                    flexShrink: 0,
                  }}
                />
                <span style={{ fontSize: 13, color: 'var(--a-text)' }}>{seg.label}</span>
              </div>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: 14, flexShrink: 0 }}>
                <span style={{ fontSize: 12, color: 'var(--a-muted)', width: 46, textAlign: 'right' }}>
                  {share.toFixed(1)}%
                </span>
                <span style={{ fontSize: 13, fontWeight: 500, color: 'var(--a-text)', minWidth: 52, textAlign: 'right' }}>
                  {formatInt(seg.value)}
                  {unit && (
                    <span style={{ fontSize: 12, fontWeight: 400, color: 'var(--a-faint)', marginLeft: 2 }}>
                      {unit}
                    </span>
                  )}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* ==================== Thin Progress Ring ==================== */

export function AdminProgressRing({
  ratio,
  label,
  sub,
  size = 104,
  stroke = 6,
}: {
  ratio: number;
  label: string;
  sub: string;
  size?: number;
  stroke?: number;
}) {
  const clamped = Math.max(0, Math.min(1, ratio));
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;

  return (
    <div style={{ position: 'relative', width: size, height: size, flexShrink: 0 }}>
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        role="img"
        aria-label={`${sub} ${label}`}
      >
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="var(--a-raised)"
          strokeWidth={stroke}
        />
        {clamped > 0 && (
          <circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke="var(--a-chart-1)"
            strokeWidth={stroke}
            strokeDasharray={`${circ * clamped} ${circ}`}
            strokeLinecap="round"
            transform={`rotate(-90 ${size / 2} ${size / 2})`}
          />
        )}
      </svg>
      <div
        style={{
          position: 'absolute',
          inset: 0,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          fontVariantNumeric: 'tabular-nums',
        }}
      >
        <span style={{ fontSize: 18, fontWeight: 600, lineHeight: '22px', color: 'var(--a-text)' }}>
          {label}
        </span>
        <span style={{ fontSize: 12, color: 'var(--a-faint)', marginTop: 2 }}>{sub}</span>
      </div>
    </div>
  );
}
