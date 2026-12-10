import {describe, expect, it} from 'vitest';
import {
  completionCandidates,
  offsetFromPosition,
  positionFromOffset,
  sourceLabels,
  tokenAt,
  tokenHelp,
} from '../src/components/editor/assemblySupport';

const source = 'start: ADDI a0, x0, 1 # comment\nloop: BNE a0, x0, start';

describe('assembly editor support', () => {
  it('finds label definitions with line and column', () => {
    expect([...sourceLabels(source)]).toEqual([
      ['start', {line: 1, column: 1}],
      ['loop', {line: 2, column: 1}],
    ]);
    expect([...sourceLabels('NOP # hidden: NOP')]).toEqual([]);
  });

  it('finds the token under a column', () => {
    expect(tokenAt('ADDI x1, x0, 1', 6)).toEqual({text: 'x1', start: 5, end: 7});
    expect(tokenAt('ADDI x1, x0, 1', 10)).toEqual({text: 'x0', start: 9, end: 11});
    expect(tokenAt('ADDI  x1', 5)).toBeNull();
  });

  it('explains instructions, registers, aliases, and labels', () => {
    expect(tokenHelp('start: ADDI a0, x0, 1', 10, source)).toBe('Add a signed 12-bit immediate to rs1.');
    expect(tokenHelp('start: ADDI a0, x0, 1', 14, source)).toBe('ABI alias for x10.');
    expect(tokenHelp('start: ADDI a0, x0, 1', 18, source)).toBe('Register x0 (zero).');
    expect(tokenHelp('BNE a0, x0, start', 15, source)).toBe('Label defined on line 1.');
    expect(tokenHelp('JALR x1,0(x5)', 1, 'JALR x1,0(x5)')).toBe(
      'Jump to a register-relative address and write the return address.',
    );
    expect(tokenHelp('SRAI x1,x2,4', 1, 'SRAI x1,x2,4')).toBe('Arithmetic right shift by a 5-bit immediate.');
    expect(tokenHelp('LUI x1,0x12345', 1, 'LUI x1,0x12345')).toBe('Load a 20-bit immediate into the upper bits of rd.');
    expect(tokenHelp('AUIPC x1,0x1000', 1, 'AUIPC x1,0x1000')).toBe(
      'Add a 20-bit immediate shifted left 12 to the current PC.',
    );
    expect(tokenHelp('SLTU x1,x2,x3', 1, 'SLTU x1,x2,x3')).toBe('Set rd to 1 if rs1 < rs2 (unsigned), else 0.');
  });

  it('offers mnemonic, register, alias, and label completions', () => {
    expect(completionCandidates('AD', 0, 2).map(item => item.text)).toEqual(['ADD', 'ADDI']);
    const operands = completionCandidates('ADDI x1, x0, ', 0, 13).map(item => item.text);
    expect(operands).toContain('x0');
    expect(operands).toContain('zero');
    expect(operands).toContain('fp');
    expect(completionCandidates('target: NOP\nJ ', 1, 2).map(item => item.text)).toContain('target');
    expect(completionCandidates('JAL', 0, 3).map(item => item.text)).toEqual(['JAL', 'JALR']);
    expect(completionCandidates('SLL', 0, 3).map(item => item.text)).toEqual(['SLL', 'SLLI']);
    expect(completionCandidates('SLT', 0, 3).map(item => item.text)).toEqual(['SLT', 'SLTU']);
    expect(completionCandidates('LUI', 0, 3).map(item => item.text)).toEqual(['LUI']);
    expect(completionCandidates('AUIPC', 0, 3).map(item => item.text)).toEqual(['AUIPC']);
  });

  it('converts between text offsets and line/column positions', () => {
    expect(positionFromOffset(source, 8)).toEqual({row: 0, column: 8});
    expect(offsetFromPosition(source, 0, 8)).toBe(8);
    expect(positionFromOffset(source, source.indexOf('loop'))).toEqual({row: 1, column: 0});
    expect(offsetFromPosition(source, 1, 0)).toBe(source.indexOf('loop'));
  });
});
