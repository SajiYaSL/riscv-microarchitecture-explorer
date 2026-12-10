import {describe, it, expect} from 'vitest';
import {assemble} from '../src/engine/assembler';
import {executeProgram, simulate, stateAt} from '../src/engine/simulator';
import {EXAMPLES} from '../src/engine/programs';
describe('assembler and ISA oracle', () => {
  it('computes dependent arithmetic and x0 stays zero', () => {
    const p = assemble('ADDI x1,x0,10\nADDI x2,x0,20\nADD x3,x1,x2\nSUB x4,x3,x1\nADDI x0,x4,8');
    const t = executeProgram(p);
    expect(t.registers[3]).toBe(30);
    expect(t.registers[4]).toBe(20);
    expect(t.registers[0]).toBe(0);
  });
  it('branches to a label and skips wrong path', () => {
    const t = executeProgram(assemble(EXAMPLES['Branch & Flush']));
    expect(t.registers[3]).toBe(0);
    expect(t.registers[4]).toBe(42);
  });
  it('supports stores and loads', () => {
    const t = executeProgram(assemble(EXAMPLES['Load-Use Hazard']));
    expect(t.registers[3]).toBe(21);
    expect(t.registers[4]).toBe(42);
    expect(t.memory.get(100)).toBe(21);
  });
  it('terminates a loop', () => {
    const t = executeProgram(assemble(EXAMPLES['Sum 1 to 5']));
    expect(t.registers[3]).toBe(15);
    expect(t.registers[4]).toBe(15);
    expect(t.truncated).toBe(false);
  });
  it('accepts every ABI register alias', () => {
    const names = [
      'zero',
      'ra',
      'sp',
      'gp',
      'tp',
      't0',
      't1',
      't2',
      's0',
      's1',
      'a0',
      'a1',
      'a2',
      'a3',
      'a4',
      'a5',
      'a6',
      'a7',
      's2',
      's3',
      's4',
      's5',
      's6',
      's7',
      's8',
      's9',
      's10',
      's11',
      't3',
      't4',
      't5',
      't6',
    ];
    const p = assemble(names.map(name => `mv x0, ${name}`).join('\n'));
    expect(p.instructions.map(ins => ins.rs1)).toEqual(names.map((_, index) => index));
    expect(assemble('mv x0, FP').instructions[0].rs1).toBe(8);
  });
  it('expands pseudos without changing dynamic instruction text', () => {
    const p = assemble('li a0, 7\nmv ra, a0\nadd sp, ra, zero\nsw sp, 0(sp)\nlw t0, 0(sp)\nj done\nnop\ndone: ret');
    expect(p.instructions.map(ins => ins.op)).toEqual(['ADDI', 'ADD', 'ADD', 'SW', 'LW', 'JAL', 'NOP', 'JALR']);
    expect(p.instructions[0]).toMatchObject({op: 'ADDI', rd: 10, rs1: 0, imm: 7, text: 'li a0, 7'});
    expect(p.instructions[1]).toMatchObject({op: 'ADD', rd: 1, rs1: 10, rs2: 0, text: 'mv ra, a0'});
    expect(p.instructions[2]).toMatchObject({op: 'ADD', rd: 2, rs1: 1, rs2: 0});
    expect(p.instructions[3]).toMatchObject({op: 'SW', rs2: 2, rs1: 2, imm: 0});
    expect(p.instructions[4]).toMatchObject({op: 'LW', rd: 5, rs1: 2, imm: 0});
    expect(p.instructions[5]).toMatchObject({op: 'JAL', rd: 0, target: 28});
    expect(p.instructions[6]).toMatchObject({op: 'NOP', text: 'nop'});
    expect(p.instructions[7]).toMatchObject({op: 'JALR', rd: 0, rs1: 1, imm: 0, text: 'ret'});
  });
  it('executes JALR links and clears bit 0 of the target', () => {
    const t = executeProgram(assemble('ADDI x1,x0,13\nJALR x2,0(x1)\nADDI x3,x0,99\nADDI x4,x0,5'));
    expect(t.registers[2]).toBe(8);
    expect(t.registers[3]).toBe(0);
    expect(t.registers[4]).toBe(5);
  });
  it('parses JALR operands and rejects invalid forms', () => {
    expect(assemble('JALR ra,-4(sp)').instructions[0]).toMatchObject({op: 'JALR', rd: 1, rs1: 2, imm: -4});
    expect(() => assemble('JALR x1,2048(x2)')).toThrow(/JALR immediate/);
    expect(() => assemble('JALR x1,x2')).toThrow(/JALR operand/);
    expect(() => assemble('JALR x1,0(x32)')).toThrow(/invalid register/);
  });
  it('executes a pseudo call and return', () => {
    const t = executeProgram(
      assemble('li a0, 0\njal ra, sub\naddi a0, a0, 1\nj done\nsub: addi a1, zero, 2\nret\ndone: add a2, a1, zero'),
    );
    expect(t.registers[10]).toBe(1);
    expect(t.registers[11]).toBe(2);
    expect(t.registers[12]).toBe(2);
    expect(t.fault).toBeUndefined();
  });
  it('rejects malformed pseudo operands', () => {
    expect(() => assemble('li x1, 4096')).toThrow(/ADDI immediate/);
    expect(() => assemble('ret x1')).toThrow(/RET expects 0 operand/);
  });
  it('rejects invalid registers and labels', () => {
    expect(() => assemble('ADD x32,x1,x2')).toThrow(/invalid register/);
    expect(() => assemble('BEQ x1,x2,missing')).toThrow(/unknown branch label/);
  });
  it('reports assembly errors with line and column', () => {
    expect(() => assemble('ADD x32,x1,x2')).toThrow('Line 1, column 5: invalid register "x32"');
    expect(() => assemble('ADDI x1,x0,4096')).toThrow('Line 1, column 12: ADDI immediate');
    expect(() => assemble('BEQ x1,x2,missing')).toThrow('Line 1, column 11: unknown branch label');
    expect(() => assemble('LW x1,0(x32)')).toThrow('Line 1, column 9: invalid register "x32"');
    expect(() => assemble('loop: NOP\nloop: NOP')).toThrow('Line 2, column 1: duplicate label loop');
  });
  it('executes register and immediate shifts with sign and zero fill', () => {
    const t = executeProgram(
      assemble(
        'ADDI x1,x0,-1\nADDI x2,x0,33\nSLL x3,x1,x2\nSRL x4,x1,x2\nSRA x5,x1,x2\nSLLI x6,x1,31\nSRLI x7,x1,31\nSRAI x8,x1,31',
      ),
    );
    expect(t.registers[3]).toBe(-2);
    expect(t.registers[4]).toBe(2147483647);
    expect(t.registers[5]).toBe(-1);
    expect(t.registers[6]).toBe(-2147483648);
    expect(t.registers[7]).toBe(1);
    expect(t.registers[8]).toBe(-1);
  });
  it('executes SLT and SLTU with signed and unsigned comparison', () => {
    const t = executeProgram(
      assemble('ADDI x1,x0,-5\nADDI x2,x0,10\nSLT x3,x1,x2\nSLTU x4,x1,x2\nSLT x5,x2,x1\nSLTU x6,x2,x1'),
    );
    expect(t.registers[3]).toBe(1);
    expect(t.registers[4]).toBe(0);
    expect(t.registers[5]).toBe(0);
    expect(t.registers[6]).toBe(1);
  });
  it('executes LUI and AUIPC with upper immediates and PC-relative addressing', () => {
    const t = executeProgram(assemble('LUI x1,0x12345\nAUIPC x2,0x1000\nADDI x3,x0,0'));
    expect(t.registers[1]).toBe(0x12345000);
    // AUIPC at PC 4 (second instruction) -> 4 + 0x1000000 = 0x1000004
    expect(t.registers[2]).toBe(0x1000004);
  });
  it('executes byte and halfword loads/stores with sign/zero extension', () => {
    const t = executeProgram(
      assemble(
        'LUI x1,0x12345\nADDI x2,x0,0x100\nSB x2,0(x1)\nSH x2,2(x1)\nLB x3,0(x1)\nLBU x4,0(x1)\nLH x5,2(x1)\nLHU x6,2(x1)',
      ),
    );
    expect(t.registers[3]).toBe(0x00); // SB stores low byte 0x00
    expect(t.registers[4]).toBe(0x00);
    expect(t.registers[5]).toBe(0x0100); // SH stores 0x0100 at offset 2
    expect(t.registers[6]).toBe(0x0100);
    // Now store non-zero
    const t2 = executeProgram(
      assemble(
        'LUI x1,0x12345\nADDI x2,x0,0x123\nSB x2,0(x1)\nSH x2,2(x1)\nLB x3,0(x1)\nLBU x4,0(x1)\nLH x5,2(x1)\nLHU x6,2(x1)',
      ),
    );
    expect(t2.registers[3]).toBe(0x23);
    expect(t2.registers[4]).toBe(0x23);
    expect(t2.registers[5]).toBe(0x0123);
    expect(t2.registers[6]).toBe(0x0123);
  });
  it('parses LUI/AUIPC immediates and rejects out-of-range', () => {
    expect(assemble('LUI x1,0xfffff').instructions[0]).toMatchObject({op: 'LUI', rd: 1, imm: 0xfffff});
    expect(() => assemble('LUI x1,0x100000')).toThrow(/LUI\/AUIPC immediate/);
    expect(() => assemble('AUIPC x1,-1')).toThrow(/LUI\/AUIPC immediate/);
  });
  it('parses shift immediates and rejects invalid amounts', () => {
    expect(assemble('SLLI x1,x2,0x1f').instructions[0]).toMatchObject({op: 'SLLI', rd: 1, rs1: 2, imm: 31});
    expect(() => assemble('SLLI x1,x2,32')).toThrow(/shift amount/);
    expect(() => assemble('SRAI x1,x2,-1')).toThrow(/shift amount/);
    expect(() => assemble('SLL x1,x2')).toThrow(/SLL expects 3/);
  });
  it('supports unsigned bitwise and signed int results', () => {
    const t = executeProgram(assemble('ADDI x1,x0,-1\nADDI x2,x0,4\nAND x3,x1,x2\nXOR x4,x1,x2'));
    expect(t.registers[3]).toBe(4);
    expect(t.registers[4]).toBe(-5);
  });
});
describe('execution models', () => {
  it.each(['inorder', 'ooo'] as const)('%s has ordered retirement and correct final state', mode => {
    const p = assemble(EXAMPLES['Independent Instructions']);
    const s = simulate(p, mode);
    expect(s.events.map(e => e.commit)).toEqual([...s.events.map(e => e.commit)].sort((a, b) => a - b));
    expect(stateAt(s, s.totalCycles).registers).toEqual(s.registers);
    expect(s.retired).toBe(10);
    expect(s.registers[3]).toBe(32);
  });
  it('out-of-order can use second execution unit', () => {
    const s = simulate(assemble(EXAMPLES['Independent Instructions']), 'ooo');
    expect(s.events.some(e => e.unit === 1)).toBe(true);
  });
  it('starts at zero retired and finishes at all retired', () => {
    const s = simulate(assemble(EXAMPLES['Data Hazards']), 'inorder');
    expect(stateAt(s, 0).retired).toBe(0);
    expect(stateAt(s, s.totalCycles).retired).toBe(s.retired);
  });
});
