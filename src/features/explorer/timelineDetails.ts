import type {Simulation} from '../../engine/simulator';
import {unitFor} from '../../cpu/ooo/engine';
import {phaseAt, type LifeRow} from './lifecycles';

export type TimelineEventKind = 'stall' | 'squash' | 'fault';
export type ChainRole = 'producer' | 'consumer' | 'redirect' | 'squashed' | 'faulting';
export type ChainInstruction = {id: number; role: ChainRole; text: string; line: number};
export type TimelineEventDetails = {
  kind: TimelineEventKind;
  title: string;
  reason: string;
  clock: number;
  focusId: number;
  chain: ChainInstruction[];
  note?: string;
};

const kindByPhase: Record<string, TimelineEventKind> = {Stall: 'stall', Squash: 'squash', Fault: 'fault'};

function snapshotEvent(sim: Simulation, clock: number, id: number) {
  return [...(sim.snapshots?.[clock]?.events ?? []), ...(sim.oooSnapshots?.[clock]?.events ?? [])].find(
    event => event.id === id,
  );
}

export function timelineEventKind(sim: Simulation, life: LifeRow, clock: number): TimelineEventKind | null {
  const phaseKind = kindByPhase[phaseAt(life, clock)];
  if (phaseKind) return phaseKind;
  const kind = snapshotEvent(sim, clock, life.id)?.kind.toLowerCase();
  return kind === 'stall' || kind === 'squash' || kind === 'fault' ? kind : null;
}

function chainItem(life: LifeRow, role: ChainRole): ChainInstruction {
  return {id: life.id, role, text: life.ins.text, line: life.ins.line};
}

function addChainItem(chain: ChainInstruction[], item: ChainInstruction) {
  if (!chain.some(existing => existing.id === item.id && existing.role === item.role)) chain.push(item);
}

function latest(rows: LifeRow[]) {
  return [...rows].sort((a, b) => b.id - a.id)[0];
}

function activeBefore(rows: LifeRow[], id: number, clock: number) {
  return rows.filter(row => row.id < id && phaseAt(row, clock) !== '');
}

function recoveryEvent(sim: Simulation, clock: number) {
  const events = [...(sim.snapshots?.[clock]?.events ?? []), ...(sim.oooSnapshots?.[clock]?.events ?? [])];
  return events.find(event => event.id !== undefined && ['flush', 'recovery'].includes(event.kind.toLowerCase()));
}

function physicalProducers(sim: Simulation, rows: LifeRow[], focusId: number, clock: number, tags: number[]) {
  const ids = new Set<number>();
  for (const snapshot of [sim.oooSnapshots?.[clock], sim.oooSnapshots?.[clock - 1]])
    for (const entry of snapshot?.rob ?? [])
      if (entry.id < focusId && entry.dst !== undefined && tags.includes(entry.dst)) ids.add(entry.id);
  return [...ids].map(id => rows.find(row => row.id === id)).filter((row): row is LifeRow => !!row);
}

function stallProducers(sim: Simulation, rows: LifeRow[], focus: LifeRow, clock: number, reason: string) {
  const producers: LifeRow[] = [];
  const active = activeBefore(rows, focus.id, clock);
  const loadUse = /RAW on x(\d+)/.exec(reason);
  if (loadUse) {
    const register = Number(loadUse[1]);
    const producer = latest(active.filter(row => row.ins.rd === register));
    if (producer) producers.push(producer);
  }
  const multiCycle = /multi-cycle (\w+)/.exec(reason);
  if (multiCycle) {
    const producer = latest(active.filter(row => row.ins.op === multiCycle[1]));
    if (producer) producers.push(producer);
  }
  const busyUnit = /^(\w+) unit busy/.exec(reason);
  if (busyUnit) {
    const producer = latest(active.filter(row => unitFor(row.ins) === busyUnit[1]));
    if (producer) producers.push(producer);
  }
  const tags = [...reason.matchAll(/p(\d+)/g)].map(match => Number(match[1]));
  if (tags.length) producers.push(...physicalProducers(sim, rows, focus.id, clock, tags));
  if (/Memory order/.test(reason)) {
    const producer = latest(active.filter(row => row.ins.op === 'LW' || row.ins.op === 'SW'));
    if (producer) producers.push(producer);
  }
  return [...new Map(producers.map(producer => [producer.id, producer])).values()];
}

export function explainTimelineEvent(
  sim: Simulation,
  rows: LifeRow[],
  id: number,
  clock: number,
): TimelineEventDetails | null {
  const focus = rows.find(row => row.id === id);
  if (!focus) return null;
  const kind = timelineEventKind(sim, focus, clock);
  if (!kind) return null;
  const chain: ChainInstruction[] = [];
  const recovery = kind === 'squash' || kind === 'fault' ? recoveryEvent(sim, clock) : undefined;
  const squashed = rows.filter(row => row.squashed === clock).sort((a, b) => a.id - b.id);
  if (kind === 'stall') {
    for (const producer of stallProducers(sim, rows, focus, clock, focus.reason[clock] ?? ''))
      addChainItem(chain, chainItem(producer, 'producer'));
    addChainItem(chain, chainItem(focus, 'consumer'));
  } else if (kind === 'squash') {
    const redirect = recovery?.id !== undefined ? rows.find(row => row.id === recovery.id) : undefined;
    if (redirect) addChainItem(chain, chainItem(redirect, 'redirect'));
    for (const row of squashed) addChainItem(chain, chainItem(row, 'squashed'));
    if (!chain.some(item => item.id === focus.id)) addChainItem(chain, chainItem(focus, 'squashed'));
  } else {
    addChainItem(chain, chainItem(focus, 'faulting'));
    for (const row of squashed) addChainItem(chain, chainItem(row, 'squashed'));
  }
  const resourceStall = /full|empty|bandwidth|backpressure|unit busy/i.test(focus.reason[clock] ?? '');
  const title =
    kind === 'stall'
      ? `Why I${focus.id + 1} stalled`
      : kind === 'squash'
        ? `Why I${focus.id + 1} was squashed`
        : `Why I${focus.id + 1} faulted`;
  return {
    kind,
    title,
    clock,
    focusId: focus.id,
    reason:
      kind === 'squash' && recovery
        ? recovery.message
        : (focus.reason[clock] ??
          (kind === 'stall'
            ? 'This instruction cannot advance this cycle.'
            : kind === 'squash'
              ? 'Speculative work was discarded during recovery.'
              : 'The run stopped at this instruction.')),
    chain,
    note:
      kind === 'squash'
        ? 'Younger instructions after the redirect are discarded; earlier committed state stays.'
        : kind === 'fault'
          ? 'No younger instruction commits; earlier committed state is preserved.'
          : resourceStall
            ? 'No single producer is responsible; a shared CPU resource is full.'
            : undefined,
  };
}
