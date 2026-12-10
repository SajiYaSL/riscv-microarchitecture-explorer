import {memo, useEffect, useMemo, useState, type CSSProperties} from 'react';
import {ChevronLeft, ChevronRight, LocateFixed} from 'lucide-react';
import type {Simulation} from '../../engine/simulator';
import {simulationStore} from '../../state/simulationStore';
import {lifecycles, phaseAt} from '../../features/explorer/lifecycles';
import {explainTimelineEvent, timelineEventKind} from '../../features/explorer/timelineDetails';
import {Panel, hex} from './shared';
import {Button} from '../ui/Button';
import {StageLegend} from './DiagramNode';
export {lifecycles, phaseAt} from '../../features/explorer/lifecycles';
export type {LifeRow} from '../../features/explorer/lifecycles';
const short: Record<string, string> = {
  Fetch: 'IF',
  Decode: 'ID',
  Rename: 'RN',
  Dispatch: 'DP',
  Issue: 'IS',
  Execute: 'EX',
  Writeback: 'WB',
  Retire: 'RT',
  Stall: 'ST',
  Squash: 'SQ',
  Memory: 'MEM',
  ROB: 'ROB',
  Fault: 'FT',
};
type Props = {
  sim: Simulation;
  cycle: number;
  selected: number | null;
  onSelect: (id: number) => void;
  compact?: boolean;
};
export const Timeline = memo(function Timeline({sim, cycle, selected, onSelect, compact = false}: Props) {
  const rows = useMemo(() => lifecycles(sim), [sim]);
  const [page, setPage] = useState<number | null>(null),
    [zoom, setZoom] = useState(compact ? 12 : 24),
    [manualStart, setManualStart] = useState<number | null>(null),
    [eventFocus, setEventFocus] = useState<{id: number; clock: number} | null>(null),
    [jump, setJump] = useState('');
  useEffect(() => {
    setPage(null);
    setManualStart(null);
    setEventFocus(null);
  }, [sim]);
  const pageSize = compact ? 8 : 12,
    maxPage = Math.max(0, Math.ceil(rows.length / pageSize) - 1);
  const followingPage = useMemo(() => {
    const snapshots = sim.snapshots ?? sim.oooSnapshots;
    const snapshot = snapshots?.[Math.max(0, Math.min(Math.floor(cycle), snapshots.length - 1))];
    if (!snapshot || cycle === 0) return 0;
    const active =
      'rob' in snapshot
        ? [...snapshot.rob, ...snapshot.decodeQueue, ...snapshot.fetchQueue]
        : Object.values(snapshot.stages).filter(entry => entry !== null);
    // Keep the oldest active instruction visible, including work waiting to retire.
    // At completion, retain the page containing the last retired instruction.
    const id = active.length ? Math.min(...active.map(entry => entry.id)) : snapshot.retired.at(-1)?.id;
    const index = rows.findIndex(row => row.id === id);
    return Math.floor(Math.max(0, index) / pageSize);
  }, [sim, cycle, rows, pageSize]);
  const safePage = Math.min(page ?? followingPage, maxPage);
  const count = Math.min(zoom, Math.max(1, sim.totalCycles)),
    maxStart = Math.max(1, sim.totalCycles - count + 1);
  const start = Math.max(1, Math.min(maxStart, manualStart ?? Math.max(1, cycle - Math.floor(count / 3))));
  const visible = rows.slice(safePage * pageSize, (safePage + 1) * pageSize),
    life = rows.find(row => row.id === selected),
    eventDetails = eventFocus ? explainTimelineEvent(sim, rows, eventFocus.id, eventFocus.clock) : null;
  const jumpTo = () => {
    const clock = Number(jump);
    if (!jump.trim() || !Number.isInteger(clock) || clock < 0 || clock > sim.totalCycles) return;
    simulationStore.set({cycle: clock, playing: false});
    setPage(null);
    setManualStart(Math.max(1, Math.min(maxStart, clock)));
  };
  return (
    <Panel
      title={compact ? `${sim.mode === 'ooo' ? 'Out-of-order' : 'In-order'} timeline` : 'Instruction lifecycle'}
      detail={
        <div className="timeline-nav">
          <Button
            variant="ghost"
            aria-label="Previous instructions"
            title="Previous instructions"
            disabled={safePage === 0}
            onClick={() => setPage(safePage - 1)}
          >
            <ChevronLeft />
            <span>Previous</span>
          </Button>
          <span>
            {safePage + 1} / {maxPage + 1}
          </span>
          <Button
            variant="ghost"
            aria-label="Next instructions"
            title="Next instructions"
            disabled={safePage >= maxPage}
            onClick={() => setPage(safePage + 1)}
          >
            <span>Next</span>
            <ChevronRight />
          </Button>
        </div>
      }
    >
      <div className="timeline-tools">
        <span>
          {rows.length} fetched instructions · cycles {start}–{start + count - 1}
        </span>
        <div>
          <label className="timeline-zoom">
            <span className="sr-only">Visible cycle window</span>
            <select
              aria-label="Visible cycle window"
              value={zoom}
              onChange={event => setZoom(Number(event.target.value))}
            >
              <option value={12}>12 cycles</option>
              <option value={24}>24 cycles</option>
              <option value={48}>48 cycles</option>
            </select>
          </label>
          <Button
            variant="ghost"
            className="icon-button"
            aria-label="Follow current cycle"
            title="Follow current cycle and active instructions"
            aria-pressed={page === null && manualStart === null}
            onClick={() => {
              setPage(null);
              setManualStart(null);
            }}
          >
            <LocateFixed />
          </Button>
        </div>
      </div>
      {!compact && (
        <form
          className="timeline-jump"
          onSubmit={event => {
            event.preventDefault();
            jumpTo();
          }}
        >
          <label>
            Jump to cycle
            <input
              aria-label="Jump to cycle"
              type="number"
              min={0}
              max={sim.totalCycles}
              step={1}
              value={jump}
              placeholder={String(cycle)}
              onChange={event => setJump(event.target.value)}
            />
          </label>
          <Button type="submit" variant="ghost">
            Go
            <ChevronRight />
          </Button>
          <span>Choose a cell to inspect that clock.</span>
        </form>
      )}
      <div
        className="timeline-scroll"
        tabIndex={0}
        role="region"
        aria-label={`${sim.mode === 'ooo' ? 'Out-of-order' : 'In-order'} instruction history, scroll horizontally`}
      >
        <div
          className="timeline lifecycle-grid"
          role="grid"
          aria-label={`${sim.mode === 'ooo' ? 'Out-of-order' : 'In-order'} instruction timeline`}
          style={{minWidth: 204 + count * 44, '--cycle-count': count} as CSSProperties}
        >
          <div className="timeline-row timeline-header" role="row">
            <span className="instr-label header-label" role="columnheader">
              Instruction
            </span>
            {Array.from({length: count}, (_, index) => (
              <span className={`tick ${start + index === cycle ? 'current-tick' : ''}`} key={index} role="columnheader">
                {start + index}
              </span>
            ))}
          </div>
          {visible.map(row => {
            const chainRoles = eventDetails?.chain.filter(item => item.id === row.id).map(item => item.role) ?? [];
            return (
              <div
                className={`timeline-row ${selected === row.id ? 'selected-instruction' : ''} ${chainRoles.map(role => `chain-${role}`).join(' ')}`}
                key={row.id}
                role="row"
              >
                <button
                  type="button"
                  className="instr-label text-button"
                  role="rowheader"
                  aria-label={`Inspect instruction I${row.id + 1}: ${row.ins.text}, PC ${hex(row.ins.pc)}`}
                  aria-selected={selected === row.id}
                  title={`${hex(row.ins.pc)} · ${row.ins.text}`}
                  onClick={() => {
                    setEventFocus(null);
                    onSelect(row.id);
                  }}
                >
                  <strong>I{row.id + 1}</strong>
                  <span>{row.ins.text}</span>
                </button>
                {Array.from({length: count}, (_, index) => {
                  const clock = start + index,
                    phase = phaseAt(row, clock),
                    description = `Instruction I${row.id + 1}, cycle ${clock}: ${phase}${row.reason[clock] ? `. ${row.reason[clock]}` : ''}${clock > cycle ? '. Future snapshot' : ''}`,
                    cellId = `cell-${row.id}-${clock}`;
                  return phase ? (
                    <button
                      type="button"
                      key={clock}
                      id={cellId}
                      className={`timecell phase-${phase.toLowerCase()} ${clock === cycle ? 'playhead' : ''} ${clock > cycle ? 'future-phase' : ''}`}
                      role="gridcell"
                      title={description}
                      aria-label={description}
                      aria-describedby={`${cellId}-desc`}
                      onClick={() => {
                        simulationStore.set({cycle: clock, playing: false});
                        onSelect(row.id);
                        setEventFocus(timelineEventKind(sim, row, clock) ? {id: row.id, clock} : null);
                      }}
                    >
                      {short[phase] ?? phase}
                      <span id={`${cellId}-desc`} className="sr-only">
                        {row.reason[clock] ? `Reason: ${row.reason[clock]}` : ''}{' '}
                        {clock > cycle ? 'Future snapshot' : `Current cycle is ${cycle}`}
                      </span>
                    </button>
                  ) : (
                    <span
                      key={clock}
                      className={`timecell empty ${clock === cycle ? 'playhead' : ''}`}
                      role="gridcell"
                      aria-hidden="true"
                    />
                  );
                })}
              </div>
            );
          })}
        </div>
      </div>
      {!compact && eventDetails && (
        <section className={`timeline-explanation kind-${eventDetails.kind}`} aria-label={eventDetails.title}>
          <div className="timeline-explanation-head">
            <div>
              <span className="timeline-event-kicker">
                Cycle {eventDetails.clock} · {eventDetails.kind}
              </span>
              <h3>{eventDetails.title}</h3>
            </div>
            <Button variant="ghost" size="sm" onClick={() => setEventFocus(null)}>
              Dismiss
            </Button>
          </div>
          <p role="status">{eventDetails.reason}</p>
          {eventDetails.chain.length > 1 && (
            <>
              <div className="timeline-chain-title">Dependency chain</div>
              <ul className="timeline-chain">
                {eventDetails.chain.map(item => (
                  <li key={`${item.role}-${item.id}`} data-role={item.role}>
                    <span className="chain-role">{item.role}</span>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        simulationStore.set({cycle: eventDetails.clock, playing: false});
                        onSelect(item.id);
                      }}
                    >
                      I{item.id + 1} · {item.text}
                    </Button>
                    <span className="chain-line">line {item.line}</span>
                  </li>
                ))}
              </ul>
            </>
          )}
          {eventDetails.note && <small>{eventDetails.note}</small>}
        </section>
      )}
      <StageLegend
        phases={[
          {phase: 'fetch', label: 'IF · Fetch'},
          {phase: 'decode', label: 'ID · Decode'},
          ...(sim.mode === 'ooo'
            ? [
                {phase: 'rename', label: 'RN · Rename'},
                {phase: 'issue', label: 'IS · Issue'},
                {phase: 'writeback', label: 'WB · Writeback'},
              ]
            : []),
          {phase: 'execute', label: 'EX · Execute'},
          {phase: 'retire', label: 'RT · Retire'},
          {phase: 'stall', label: 'ST · Stall'},
          {phase: 'squash', label: 'SQ · Squash'},
        ]}
      />
      {!compact && (
        <div className="lifecycle-inspection">
          {life ? (
            <>
              <strong>
                I{life.id + 1} · {life.ins.text}
              </strong>
              <span>
                {life.faulted !== undefined && life.faulted <= cycle
                  ? `Faulted at cycle ${life.faulted}`
                  : life.squashed !== undefined && life.squashed <= cycle
                    ? `Squashed at cycle ${life.squashed}`
                    : life.retired !== undefined && life.retired <= cycle
                      ? `Retired at cycle ${life.retired}`
                      : phaseAt(life, cycle) || 'Not fetched yet'}{' '}
                · Full details in the inspector.
              </span>
            </>
          ) : (
            <span>Select an instruction to see its journey. Dashed cells are future snapshots.</span>
          )}
        </div>
      )}
    </Panel>
  );
});
