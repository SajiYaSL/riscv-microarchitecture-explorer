import {useMemo} from 'react';
import type {Simulation} from '../../engine/simulator';
import type {Unit} from '../../cpu/ooo/engine';
import {Panel} from '../../components/architecture/shared';
import {cycleBreakdown, type CycleBreakdown} from './metrics';

const units: Unit[] = ['ALU', 'MUL', 'MEM', 'BR'];
const segmentClass = {
  execution: 'segment-execution',
  fillDrain: 'segment-fill',
  interlock: 'segment-stall',
  recovery: 'segment-recovery',
  idle: 'segment-idle',
};
export function CycleBreakdownBar({
  breakdown,
  mode,
  compact = false,
}: {
  breakdown: CycleBreakdown;
  mode: Simulation['mode'];
  compact?: boolean;
}) {
  const items = [
    {key: 'execution', label: 'Retirement', count: breakdown.execution},
    {key: 'fillDrain', label: 'Fill / drain', count: breakdown.fillDrain},
    {key: 'interlock', label: mode === 'ooo' ? 'Frontend stall' : 'Interlock', count: breakdown.interlock},
    {key: 'recovery', label: 'Recovery', count: breakdown.recovery},
    {key: 'idle', label: 'Idle', count: breakdown.idle},
  ] as const;
  const percent = (count: number) => (breakdown.total ? (100 * count) / breakdown.total : 0);
  const summary = items.map(item => `${item.label}: ${item.count} cycles`).join(', ');
  return (
    <div className={`cycle-breakdown${compact ? ' compact' : ''}`}>
      {!compact && (
        <div className="cycle-breakdown-head">
          <strong>{breakdown.total} modeled cycles</strong>
          <span>{mode === 'ooo' ? 'Out-of-order' : 'In-order'} · from snapshots</span>
        </div>
      )}
      <div className="cycle-bar" role="img" aria-label={`Cycle breakdown. ${summary}.`}>
        {items
          .filter(item => item.count > 0)
          .map(item => (
            <span
              key={item.key}
              className={`cycle-segment ${segmentClass[item.key]}`}
              style={{width: `${percent(item.count)}%`}}
              title={`${item.label}: ${item.count} cycles`}
            />
          ))}
      </div>
      <ul className="cycle-legend">
        {items.map(item => (
          <li key={item.key}>
            <span className={`legend-dot ${segmentClass[item.key]}`} aria-hidden="true" />
            <span>{item.label}</span>
            <strong>{item.count}</strong>
            <span>{percent(item.count).toFixed(1)}%</span>
          </li>
        ))}
      </ul>
      <div className="cycle-unit-busy">
        <span>Unit busy clocks</span>
        <ul>
          {units.map(unit => (
            <li key={unit}>
              <span>{unit}</span>
              <strong>{breakdown.unitBusy[unit]}</strong>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
export function CycleBreakdownSummary({sim}: {sim: Simulation}) {
  const breakdown = useMemo(() => cycleBreakdown(sim), [sim]);
  return <CycleBreakdownBar breakdown={breakdown} mode={sim.mode} compact />;
}
export function CycleBreakdownPanel({sim}: {sim: Simulation}) {
  const breakdown = useMemo(() => cycleBreakdown(sim), [sim]);
  return (
    <Panel
      title="Where the cycles went"
      detail={<span className="pill">Snapshot-derived</span>}
      className="cycle-panel"
    >
      <p className="chart-summary">
        Mutually exclusive clock categories. Unit busy clocks overlap this breakdown, so they are shown separately.
      </p>
      <CycleBreakdownBar breakdown={breakdown} mode={sim.mode} />
    </Panel>
  );
}
