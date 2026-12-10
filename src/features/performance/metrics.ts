import type {Simulation} from '../../engine/simulator';
import {unitFor, type Unit} from '../../cpu/ooo/engine';
import {lifecycles} from '../explorer/lifecycles';

export type CycleBreakdown = {
  total: number;
  fillDrain: number;
  interlock: number;
  recovery: number;
  execution: number;
  idle: number;
  unitBusy: Record<Unit, number>;
};
type SummaryMetrics = {
  breakdown?: CycleBreakdown;
  cycles: number;
  stalls: number;
  recoveryClocks: number | null;
  aluBusyClocks: number;
  multiplyBusyClocks: number;
  memoryBusyClocks: number;
  branchBusyClocks: number;
};
export type InstructionLatency = {
  id: number;
  line: number;
  text: string;
  first: number | null;
  end: number | null;
  latency: number;
  stalls: number;
  outcome: 'retired' | 'squashed' | 'faulted' | 'active';
};

export function breakdownFromSummary(metrics: SummaryMetrics): CycleBreakdown {
  return (
    metrics.breakdown ?? {
      total: metrics.cycles,
      fillDrain: 0,
      interlock: metrics.stalls,
      recovery: metrics.recoveryClocks ?? 0,
      execution: Math.max(0, metrics.cycles - metrics.stalls - (metrics.recoveryClocks ?? 0)),
      idle: 0,
      unitBusy: {
        ALU: metrics.aluBusyClocks,
        MUL: metrics.multiplyBusyClocks,
        MEM: metrics.memoryBusyClocks,
        BR: metrics.branchBusyClocks,
      },
    }
  );
}

export function utilization(sim: Simulation, cycle: number): Record<Unit, number> {
  if (sim.oooSnapshots) return sim.oooSnapshots[Math.min(cycle, sim.totalCycles)].unitBusy;
  const result = {ALU: 0, MUL: 0, MEM: 0, BR: 0};
  for (const snapshot of sim.snapshots?.slice(0, cycle + 1) ?? []) {
    const entry = snapshot.stages.EX;
    if (entry && unitFor(entry.ins) !== 'MEM') result[unitFor(entry.ins)]++;
    if (snapshot.stages.MEM && unitFor(snapshot.stages.MEM.ins) === 'MEM') result.MEM++;
  }
  return result;
}

export function cycleBreakdown(sim: Simulation): CycleBreakdown {
  const snapshots = sim.oooSnapshots ?? sim.snapshots ?? [];
  let fillDrain = 0,
    interlock = 0,
    recovery = 0,
    execution = 0,
    idle = 0,
    previousRetired = 0;
  for (let cycle = 1; cycle <= sim.totalCycles; cycle++) {
    const snapshot = snapshots[cycle];
    if (!snapshot) {
      idle++;
      continue;
    }
    const retired = snapshot.retired.length,
      recovered =
        'rob' in snapshot ? snapshot.recovery : snapshot.events.some(event => ['flush', 'fault'].includes(event.kind)),
      stalled = snapshot.events.some(event => event.kind.toLowerCase() === 'stall'),
      active =
        'rob' in snapshot
          ? snapshot.rob.length + snapshot.decodeQueue.length + snapshot.fetchQueue.length
          : Object.values(snapshot.stages).filter(Boolean).length;
    if (recovered) recovery++;
    else if (stalled) interlock++;
    else if (retired > previousRetired) execution++;
    else if (active > 0) fillDrain++;
    else idle++;
    previousRetired = retired;
  }
  return {
    total: sim.totalCycles,
    fillDrain,
    interlock,
    recovery,
    execution,
    idle,
    unitBusy: utilization(sim, sim.totalCycles),
  };
}

export function instructionLatencies(sim: Simulation): InstructionLatency[] {
  const stallClocks = new Map<number, number>();
  for (const snapshot of sim.oooSnapshots ?? sim.snapshots ?? [])
    for (const event of snapshot.events)
      if (event.id !== undefined && event.kind.toLowerCase() === 'stall')
        stallClocks.set(event.id, (stallClocks.get(event.id) ?? 0) + 1);
  return lifecycles(sim).map(life => {
    const clocks = Object.keys(life.history).map(Number);
    const first = clocks.length ? Math.min(...clocks) : null,
      last = clocks.length ? Math.max(...clocks) : null,
      end = life.retired ?? life.faulted ?? life.squashed ?? last,
      stalls = Math.max(
        stallClocks.get(life.id) ?? 0,
        Object.values(life.history).filter(phase => phase === 'Stall').length,
      );
    return {
      id: life.id,
      line: life.ins.line,
      text: life.ins.text,
      first,
      end,
      latency: first !== null && end !== null ? Math.max(0, end - first + 1) : 0,
      stalls,
      outcome:
        life.retired !== undefined
          ? 'retired'
          : life.faulted !== undefined
            ? 'faulted'
            : life.squashed !== undefined
              ? 'squashed'
              : 'active',
    };
  });
}
