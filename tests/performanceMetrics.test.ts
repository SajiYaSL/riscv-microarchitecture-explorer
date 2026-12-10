import {describe, expect, it} from 'vitest';
import {assemble} from '../src/engine/assembler';
import {EXAMPLES} from '../src/engine/programs';
import {simulate} from '../src/engine/simulator';
import {runSummary} from '../src/features/experiments/export';
import {
  breakdownFromSummary,
  cycleBreakdown,
  instructionLatencies,
  type CycleBreakdown,
} from '../src/features/performance/metrics';

const sum = (breakdown: CycleBreakdown) =>
  breakdown.fillDrain + breakdown.interlock + breakdown.recovery + breakdown.execution + breakdown.idle;

describe('performance metrics', () => {
  it('derives mutually exclusive cycle categories that sum to the modeled total', () => {
    for (const mode of ['inorder', 'ooo'] as const) {
      const sim = simulate(assemble(EXAMPLES['Data Hazards']), mode),
        breakdown = cycleBreakdown(sim);
      expect(breakdown.total).toBe(sim.totalCycles);
      expect(sum(breakdown)).toBe(sim.totalCycles);
      expect(
        Object.values(breakdown)
          .filter(value => typeof value === 'number')
          .every(value => value >= 0),
      ).toBe(true);
      expect(Object.keys(breakdown.unitBusy).sort()).toEqual(['ALU', 'BR', 'MEM', 'MUL']);
    }
  });
  it('counts stalls and squashed outcomes in per-instruction latency', () => {
    const sim = simulate(assemble(EXAMPLES['Branch & Flush']), 'ooo'),
      rows = instructionLatencies(sim);
    expect(rows.length).toBeGreaterThanOrEqual(sim.instructions.length);
    expect(new Set(rows.map(row => row.id)).size).toBe(rows.length);
    expect(rows.some(row => row.outcome === 'squashed')).toBe(true);
    expect(rows.every(row => row.first !== null && row.end !== null && row.latency > 0)).toBe(true);
    expect(
      instructionLatencies(simulate(assemble(EXAMPLES['Load-Use Hazard']), 'inorder')).some(row => row.stalls > 0),
    ).toBe(true);
  });
  it('stores the breakdown in run summaries and reconstructs legacy pinned metrics', () => {
    const sim = simulate(assemble(EXAMPLES['Independent Instructions']), 'ooo'),
      summary = runSummary(sim);
    expect(summary.breakdown?.total).toBe(summary.cycles);
    expect(summary.breakdown && sum(summary.breakdown)).toBe(summary.cycles);
    const legacy = breakdownFromSummary({
      cycles: 10,
      stalls: 2,
      recoveryClocks: 1,
      aluBusyClocks: 6,
      multiplyBusyClocks: 3,
      memoryBusyClocks: 2,
      branchBusyClocks: 1,
    });
    expect(legacy).toMatchObject({
      total: 10,
      fillDrain: 0,
      interlock: 2,
      recovery: 1,
      execution: 7,
      idle: 0,
      unitBusy: {ALU: 6, MUL: 3, MEM: 2, BR: 1},
    });
  });
});
