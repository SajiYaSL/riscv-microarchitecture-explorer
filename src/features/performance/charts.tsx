import {
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type RefObject,
} from 'react';

type Datum = Record<string, number | string>;
export type ChartSeries = {key: string; label: string; className: string};
const margin = {top: 42, right: 18, bottom: 44, left: 48};
function useChartSize(ref: RefObject<HTMLDivElement>) {
  const [size, setSize] = useState({width: 800, height: 300});
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    const update = () => {
      const rect = element.getBoundingClientRect();
      if (rect.width && rect.height)
        setSize({width: Math.max(320, Math.round(rect.width)), height: Math.max(220, Math.round(rect.height))});
    };
    update();
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, [ref]);
  return size;
}
function niceMax(value: number) {
  if (value <= 4) return Math.max(1, Math.ceil(value));
  const magnitude = 10 ** Math.floor(Math.log10(value)),
    normalized = value / magnitude;
  return (normalized <= 1 ? 1 : normalized <= 2 ? 2 : normalized <= 5 ? 5 : 10) * magnitude;
}
function tickValues(max: number, count = 4) {
  return Array.from({length: count + 1}, (_, index) => (max * index) / count);
}
function linePath(points: {x: number; y: number}[]) {
  return points.map((point, index) => `${index ? 'L' : 'M'}${point.x.toFixed(1)},${point.y.toFixed(1)}`).join(' ');
}
function areaPath(points: {x: number; y: number}[], baseline: number) {
  if (!points.length) return '';
  const first = points[0],
    last = points.at(-1)!;
  return `${linePath(points)} L${last.x.toFixed(1)},${baseline.toFixed(1)} L${first.x.toFixed(1)},${baseline.toFixed(1)} Z`;
}
function xTickIndices(length: number) {
  if (length <= 5) return Array.from({length}, (_, index) => index);
  return [
    ...new Set([
      0,
      Math.round((length - 1) * 0.25),
      Math.round((length - 1) * 0.5),
      Math.round((length - 1) * 0.75),
      length - 1,
    ]),
  ];
}
export function OccupancyChart({
  data,
  series,
  title,
  describedBy,
}: {
  data: Datum[];
  series: ChartSeries[];
  title: string;
  describedBy: string;
}) {
  const ref = useRef<HTMLDivElement>(null),
    size = useChartSize(ref),
    [active, setActive] = useState<number | null>(null),
    width = size.width,
    height = size.height,
    plotWidth = width - margin.left - margin.right,
    plotHeight = height - margin.top - margin.bottom,
    xMax = Math.max(1, Number(data.at(-1)?.cycle ?? 0)),
    yMax = niceMax(Math.max(1, ...data.flatMap(row => series.map(item => Number(row[item.key] ?? 0))))),
    x = (value: number) => margin.left + (value / xMax) * plotWidth,
    y = (value: number) => margin.top + plotHeight - (value / yMax) * plotHeight,
    baseline = margin.top + plotHeight,
    pointsFor = (key: string) =>
      data.map(row => ({x: x(Number(row.cycle)), y: y(Number(row[key] ?? 0)), cycle: Number(row.cycle)}));
  const selectFromPointer = (event: ReactPointerEvent<SVGRectElement>) => {
    const svg = ref.current?.querySelector<SVGSVGElement>('.chart-svg');
    if (!svg || !data.length) return;
    const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(svg.getScreenCTM()!.inverse());
    const index = data.reduce(
      (best, row, current) =>
        Math.abs(x(Number(row.cycle)) - point.x) < Math.abs(x(Number(data[best].cycle)) - point.x) ? current : best,
      0,
    );
    setActive(index);
  };
  const moveActive = (event: ReactKeyboardEvent<SVGSVGElement>) => {
    if (!data.length) return;
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      setActive(current =>
        Math.max(0, Math.min(data.length - 1, (current ?? 0) + (event.key === 'ArrowRight' ? 1 : -1))),
      );
    } else if (event.key === 'Home') {
      event.preventDefault();
      setActive(0);
    } else if (event.key === 'End') {
      event.preventDefault();
      setActive(data.length - 1);
    } else if (event.key === 'Escape') {
      setActive(null);
    }
  };
  const activeRow = active === null ? null : data[Math.min(active, data.length - 1)];
  const activeX = activeRow ? x(Number(activeRow.cycle)) : 0;
  return (
    <div className="chart-host" ref={ref}>
      <p className="sr-only" aria-live="polite">
        {activeRow
          ? `${title}, cycle ${activeRow.cycle}: ${series.map(item => `${item.label} ${activeRow[item.key]}`).join(', ')}.`
          : 'Use the left and right arrow keys to inspect chart samples.'}
      </p>
      <svg
        className="chart-svg"
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        tabIndex={0}
        aria-label={title}
        aria-describedby={describedBy}
        onKeyDown={moveActive}
        onPointerLeave={() => setActive(null)}
      >
        <title>{title}</title>
        {tickValues(yMax).map(value => (
          <g key={value}>
            <line x1={margin.left} x2={width - margin.right} y1={y(value)} y2={y(value)} className="chart-grid-line" />
            <text x={margin.left - 8} y={y(value) + 4} textAnchor="end" className="chart-tick">
              {Math.round(value)}
            </text>
          </g>
        ))}
        {xTickIndices(data.length).map(index => {
          const row = data[index];
          return (
            <text key={index} x={x(Number(row.cycle))} y={height - 24} textAnchor="middle" className="chart-tick">
              {row.cycle}
            </text>
          );
        })}
        <line x1={margin.left} x2={width - margin.right} y1={baseline} y2={baseline} className="chart-axis-line" />
        <text x={margin.left + plotWidth / 2} y={height - 5} textAnchor="middle" className="chart-axis-label">
          Clock cycle
        </text>
        {series.map((item, index) => {
          const points = pointsFor(item.key);
          return (
            <g key={item.key}>
              <path d={areaPath(points, baseline)} className={`chart-area ${item.className}`} />
              <path d={linePath(points)} fill="none" className={`chart-line ${item.className}`} />
              <rect x={margin.left + index * 168} y={10} width={9} height={9} rx={2} className={item.className} />
              <text x={margin.left + index * 168 + 14} y={18} className="chart-legend-text">
                {item.label}
              </text>
            </g>
          );
        })}
        <rect
          x={margin.left}
          y={margin.top}
          width={plotWidth}
          height={plotHeight}
          className="chart-hit-area"
          onPointerMove={selectFromPointer}
        />
        {activeRow && (
          <g pointerEvents="none">
            <line x1={activeX} x2={activeX} y1={margin.top} y2={baseline} className="chart-focus-line" />
            {series.map(item => (
              <circle
                key={item.key}
                cx={activeX}
                cy={y(Number(activeRow[item.key] ?? 0))}
                r={3.5}
                className={`chart-focus-dot ${item.className}`}
              />
            ))}
            <ChartTooltip
              width={width}
              x={activeX}
              lines={[`Cycle ${activeRow.cycle}`, ...series.map(item => `${item.label}: ${activeRow[item.key]}`)]}
            />
          </g>
        )}
      </svg>
    </div>
  );
}
export function UnitOccupancyChart({
  data,
  title,
  describedBy,
}: {
  data: {unit: string; Busy: number; Clocks: number}[];
  title: string;
  describedBy: string;
}) {
  const ref = useRef<HTMLDivElement>(null),
    size = useChartSize(ref),
    [active, setActive] = useState<number | null>(null),
    width = size.width,
    height = size.height,
    plotWidth = width - margin.left - margin.right,
    plotHeight = height - margin.top - margin.bottom,
    y = (value: number) => margin.top + plotHeight - (value / 100) * plotHeight,
    baseline = margin.top + plotHeight,
    band = plotWidth / Math.max(1, data.length),
    barWidth = Math.min(56, band * 0.52);
  const moveActive = (event: ReactKeyboardEvent<SVGSVGElement>) => {
    if (!data.length) return;
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      setActive(current =>
        Math.max(0, Math.min(data.length - 1, (current ?? 0) + (event.key === 'ArrowRight' ? 1 : -1))),
      );
    } else if (event.key === 'Home') {
      event.preventDefault();
      setActive(0);
    } else if (event.key === 'End') {
      event.preventDefault();
      setActive(data.length - 1);
    } else if (event.key === 'Escape') {
      setActive(null);
    }
  };
  const activeRow = active === null ? null : data[Math.min(active, data.length - 1)];
  return (
    <div className="chart-host" ref={ref}>
      <p className="sr-only" aria-live="polite">
        {activeRow
          ? `${title}, ${activeRow.unit}: ${activeRow.Busy}% busy, ${activeRow.Clocks} busy clocks.`
          : 'Use the left and right arrow keys to inspect execution units.'}
      </p>
      <svg
        className="chart-svg"
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        tabIndex={0}
        aria-label={title}
        aria-describedby={describedBy}
        onKeyDown={moveActive}
        onPointerLeave={() => setActive(null)}
      >
        <title>{title}</title>
        {[0, 25, 50, 75, 100].map(value => (
          <g key={value}>
            <line x1={margin.left} x2={width - margin.right} y1={y(value)} y2={y(value)} className="chart-grid-line" />
            <text x={margin.left - 8} y={y(value) + 4} textAnchor="end" className="chart-tick">
              {value}%
            </text>
          </g>
        ))}
        <line x1={margin.left} x2={width - margin.right} y1={baseline} y2={baseline} className="chart-axis-line" />
        <text x={margin.left + plotWidth / 2} y={height - 5} textAnchor="middle" className="chart-axis-label">
          Execution unit
        </text>
        {data.map((row, index) => {
          const center = margin.left + band * (index + 0.5),
            top = y(row.Busy);
          return (
            <g key={row.unit}>
              <rect
                x={center - barWidth / 2}
                y={top}
                width={barWidth}
                height={baseline - top}
                rx={4}
                className={`chart-bar chart-bar-${row.unit}${active === index ? ' chart-bar-active' : ''}`}
                onPointerEnter={() => setActive(index)}
              />
              <text x={center} y={top - 6} textAnchor="middle" className="chart-value-label">
                {row.Busy}%
              </text>
              <text x={center} y={height - 24} textAnchor="middle" className="chart-tick">
                {row.unit}
              </text>
            </g>
          );
        })}
        {activeRow && (
          <g pointerEvents="none">
            <ChartTooltip
              width={width}
              x={margin.left + band * (Math.min(active ?? 0, data.length - 1) + 0.5)}
              lines={[activeRow.unit, `Busy: ${activeRow.Busy}%`, `Clocks: ${activeRow.Clocks}`]}
            />
          </g>
        )}
      </svg>
    </div>
  );
}
function ChartTooltip({x, width, lines}: {x: number; width: number; lines: string[]}) {
  const tooltipWidth = 156,
    tooltipHeight = 18 + lines.length * 15,
    tooltipX = x > width - tooltipWidth - margin.right - 10 ? x - tooltipWidth - 12 : x + 12;
  return (
    <g>
      <rect
        x={tooltipX}
        y={margin.top}
        width={tooltipWidth}
        height={tooltipHeight}
        rx={6}
        className="chart-tooltip-box"
      />
      {lines.map((line, index) => (
        <text
          key={line}
          x={tooltipX + 9}
          y={margin.top + 15 + index * 15}
          className={index ? 'chart-tooltip-muted' : 'chart-tooltip-text'}
        >
          {line}
        </text>
      ))}
    </g>
  );
}
