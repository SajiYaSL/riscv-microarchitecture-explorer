import {describe, expect, it} from 'vitest';
import {assemble} from '../src/engine/assembler';
import {EXAMPLES} from '../src/engine/programs';
import {simulate} from '../src/engine/simulator';
import {lifecycles} from '../src/features/explorer/lifecycles';
import {explainTimelineEvent} from '../src/features/explorer/timelineDetails';

describe('timeline event explanations', () => {
  it('explains a load-use stall with the producer and consumer', () => {
    const sim = simulate(assemble(EXAMPLES['Load-Use Hazard']), 'inorder');
    const rows = lifecycles(sim);
    const found = sim
      .snapshots!.flatMap(snapshot => snapshot.events.map(event => ({snapshot, event})))
      .find(({event}) => event.kind === 'stall' && /Load-use/.test(event.message))!;
    const details = explainTimelineEvent(sim, rows, found.event.id!, found.snapshot.cycle)!;
    expect(details.kind).toBe('stall');
    expect(details.reason).toMatch(/Load-use RAW on x3/);
    expect(details.chain).toEqual(
      expect.arrayContaining([
        expect.objectContaining({role: 'producer', text: expect.stringMatching(/LW\s+x3/)}),
        expect.objectContaining({role: 'consumer', text: expect.stringMatching(/ADD\s+x4/)}),
      ]),
    );
  });

  it('explains a multi-cycle MUL stall', () => {
    const sim = simulate(assemble(EXAMPLES['Independent Instructions']), 'inorder');
    const rows = lifecycles(sim);
    const found = sim
      .snapshots!.flatMap(snapshot => snapshot.events.map(event => ({snapshot, event})))
      .find(({event}) => event.kind === 'stall' && /multi-cycle MUL/.test(event.message))!;
    const details = explainTimelineEvent(sim, rows, found.event.id!, found.snapshot.cycle)!;
    expect(details.kind).toBe('stall');
    expect(details.chain.some(item => item.role === 'producer' && /^MUL/.test(item.text))).toBe(true);
    expect(details.chain.some(item => item.role === 'consumer')).toBe(true);
  });

  it('links a mispredicted squash to the redirecting branch', () => {
    const sim = simulate(assemble(EXAMPLES['Branch Prediction']), 'ooo');
    const rows = lifecycles(sim);
    const found = sim
      .oooSnapshots!.flatMap(snapshot => snapshot.events.map(event => ({snapshot, event})))
      .find(({event}) => event.kind === 'Recovery' && /Mispredict/.test(event.message))!;
    const squashed = rows.find(row => row.squashed === found.snapshot.cycle)!;
    const details = explainTimelineEvent(sim, rows, squashed.id, found.snapshot.cycle)!;
    expect(details.kind).toBe('squash');
    expect(details.reason).toMatch(/Mispredict/);
    expect(details.chain).toEqual(
      expect.arrayContaining([expect.objectContaining({role: 'redirect', id: found.event.id})]),
    );
    expect(details.chain.some(item => item.role === 'squashed')).toBe(true);
  });

  it('explains a fault and lists discarded younger work', () => {
    const sim = simulate(assemble('LW x1,1(x0)'), 'inorder');
    const rows = lifecycles(sim);
    const found = sim
      .snapshots!.flatMap(snapshot => snapshot.events.map(event => ({snapshot, event})))
      .find(({event}) => event.kind === 'fault')!;
    const details = explainTimelineEvent(sim, rows, found.event.id!, found.snapshot.cycle)!;
    expect(details.kind).toBe('fault');
    expect(details.reason).toMatch(/misaligned word load/);
    expect(details.chain[0]).toMatchObject({role: 'faulting', text: 'LW x1,1(x0)'});
  });

  it('leaves ordinary lifecycle cells unexplored', () => {
    const sim = simulate(assemble('ADDI x1,x0,1\nADDI x2,x0,2'), 'inorder');
    const rows = lifecycles(sim);
    const clock = Number(Object.keys(rows[0].history)[0]);
    expect(explainTimelineEvent(sim, rows, rows[0].id, clock)).toBeNull();
  });
});
