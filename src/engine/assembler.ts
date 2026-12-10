import {SIMULATION_LIMITS} from './limits';
export type Op =
  | 'ADD'
  | 'ADDI'
  | 'SUB'
  | 'AND'
  | 'OR'
  | 'XOR'
  | 'SLL'
  | 'SRL'
  | 'SRA'
  | 'SLLI'
  | 'SRLI'
  | 'SRAI'
  | 'SLT'
  | 'SLTU'
  | 'LUI'
  | 'AUIPC'
  | 'LB'
  | 'LBU'
  | 'LH'
  | 'LHU'
  | 'SB'
  | 'SH'
  | 'CSRRW'
  | 'CSRRS'
  | 'CSRRC'
  | 'CSRRWI'
  | 'CSRRSI'
  | 'CSRRCI'
  | 'ECALL'
  | 'MUL'
  | 'LW'
  | 'SW'
  | 'BEQ'
  | 'BNE'
  | 'JAL'
  | 'JALR'
  | 'NOP';
export type Instruction = {
  pc: number;
  line: number;
  text: string;
  op: Op;
  rd?: number;
  rs1?: number;
  rs2?: number;
  imm?: number;
  csr?: number;
  target?: number;
};
export type Program = {instructions: Instruction[]; source: string};
const ops = new Set([
  'ADD',
  'ADDI',
  'SUB',
  'AND',
  'OR',
  'XOR',
  'SLL',
  'SRL',
  'SRA',
  'SLLI',
  'SRLI',
  'SRAI',
  'SLT',
  'SLTU',
  'LUI',
  'AUIPC',
  'LB',
  'LBU',
  'LH',
  'LHU',
  'SB',
  'SH',
  'CSRRW',
  'CSRRS',
  'CSRRC',
  'CSRRWI',
  'CSRRSI',
  'CSRRCI',
  'ECALL',
  'MUL',
  'LW',
  'SW',
  'BEQ',
  'BNE',
  'JAL',
  'JALR',
  'NOP',
]);
export const REGISTER_ALIASES: Record<string, number> = {
  zero: 0,
  ra: 1,
  sp: 2,
  gp: 3,
  tp: 4,
  t0: 5,
  t1: 6,
  t2: 7,
  s0: 8,
  fp: 8,
  s1: 9,
  a0: 10,
  a1: 11,
  a2: 12,
  a3: 13,
  a4: 14,
  a5: 15,
  a6: 16,
  a7: 17,
  s2: 18,
  s3: 19,
  s4: 20,
  s5: 21,
  s6: 22,
  s7: 23,
  s8: 24,
  s9: 25,
  s10: 26,
  s11: 27,
  t3: 28,
  t4: 29,
  t5: 30,
  t6: 31,
};
const fail = (line: number, column: number, message: string): never => {
  throw Error(`Line ${line}, column ${column}: ${message}`);
};
const reg = (s: string, line: number, column: number) => {
  const name = s.trim().toLowerCase();
  const match = /^x(\d+)$/.exec(name);
  if (match && Number(match[1]) <= 31) return Number(match[1]);
  if (Object.hasOwn(REGISTER_ALIASES, name)) return REGISTER_ALIASES[name];
  return fail(line, column, `invalid register "${s}" (expected x0–x31 or an ABI alias)`);
};
const num = (s: string, line: number, column: number) => {
  if (!/^-?(?:0x[0-9a-f]+|\d+)$/i.test(s)) return fail(line, column, `invalid immediate "${s}"`);
  const value = s.startsWith('-') ? -Number(s.slice(1)) : Number(s);
  if (!Number.isSafeInteger(value)) return fail(line, column, 'immediate out of range');
  return value;
};
export function assemble(source: string): Program {
  const lines = source.split('\n'),
    labels = new Map<string, number>(),
    tokens: {line: number; text: string; pc: number; start: number}[] = [];
  for (let i = 0; i < lines.length; i++) {
    const withoutComment = lines[i].replace(/[#;].*$/, '');
    let start = 0,
      text = withoutComment;
    while (true) {
      const match = /^([A-Za-z_]\w*):/.exec(text.slice(start));
      if (!match) break;
      if (labels.has(match[1])) fail(i + 1, start + match.index + 1, `duplicate label ${match[1]}`);
      labels.set(match[1], tokens.length * 4);
      start += match[0].length;
      while (/\s/.test(text[start] ?? '')) start++;
    }
    text = text.slice(start).trim();
    if (!text) continue;
    const tokenStart = withoutComment.indexOf(text, start);
    tokens.push({line: i + 1, text, pc: tokens.length * 4, start: tokenStart});
  }
  if (tokens.length > SIMULATION_LIMITS.staticInstructions)
    throw Error(`Program too long: maximum ${SIMULATION_LIMITS.staticInstructions} static instructions`);
  if (!tokens.length) throw Error('Enter at least one RISC-V instruction');
  const instructions: Instruction[] = tokens.map(({line, text, pc, start}) => {
    const parts = [...text.matchAll(/[^\s,]+/g)].map(match => ({text: match[0], start: match.index ?? 0}));
    const mnemonic = parts[0]?.text ?? '';
    const args = parts.slice(1);
    const argColumns = args.map(arg => start + arg.start + 1);
    const mnemonicColumn = start + (parts[0]?.start ?? 0) + 1;
    const name = mnemonic.toLowerCase();
    const pseudoArity: Record<string, number> = {li: 2, mv: 2, j: 1, ret: 0, nop: 0};
    if (Object.hasOwn(pseudoArity, name) && args.length !== pseudoArity[name])
      fail(
        line,
        mnemonicColumn,
        `${mnemonic.toUpperCase()} expects ${pseudoArity[name]} operand(s), got ${args.length}`,
      );
    let op: Op;
    let operands: string[];
    let operandColumns: number[];
    if (name === 'li') {
      op = 'ADDI';
      operands = [args[0]?.text ?? '', 'x0', args[1]?.text ?? ''];
      operandColumns = [argColumns[0] ?? mnemonicColumn, mnemonicColumn, argColumns[1] ?? mnemonicColumn];
    } else if (name === 'mv') {
      op = 'ADD';
      operands = [args[0]?.text ?? '', args[1]?.text ?? '', 'x0'];
      operandColumns = [argColumns[0] ?? mnemonicColumn, argColumns[1] ?? mnemonicColumn, mnemonicColumn];
    } else if (name === 'j') {
      op = 'JAL';
      operands = ['x0', args[0]?.text ?? ''];
      operandColumns = [mnemonicColumn, argColumns[0] ?? mnemonicColumn];
    } else if (name === 'ret') {
      op = 'JALR';
      operands = ['x0', '0(x1)'];
      operandColumns = [mnemonicColumn, mnemonicColumn];
    } else if (name === 'nop') {
      op = 'NOP';
      operands = [];
      operandColumns = [];
    } else {
      op = mnemonic.toUpperCase() as Op;
      operands = args.map(arg => arg.text);
      operandColumns = argColumns;
    }
    if (!ops.has(op)) return fail(line, mnemonicColumn, `unsupported instruction ${mnemonic}`);
    const ins: Instruction = {line, text, pc, op};
    const arity: Record<Op, number> = {
      ADD: 3,
      ADDI: 3,
      SUB: 3,
      AND: 3,
      OR: 3,
      XOR: 3,
      SLL: 3,
      SRL: 3,
      SRA: 3,
      SLLI: 3,
      SRLI: 3,
      SRAI: 3,
      SLT: 3,
      SLTU: 3,
      LUI: 2,
      AUIPC: 2,
      LB: 2,
      LBU: 2,
      LH: 2,
      LHU: 2,
      SB: 2,
      SH: 2,
      MUL: 3,
      LW: 2,
      SW: 2,
      BEQ: 3,
      BNE: 3,
      JAL: 2,
      JALR: 2,
      CSRRW: 3,
      CSRRS: 3,
      CSRRC: 3,
      CSRRWI: 3,
      CSRRSI: 3,
      CSRRCI: 3,
      ECALL: 0,
      NOP: 0,
    };
    if (operands.length !== arity[op])
      fail(line, mnemonicColumn, `${op} expects ${arity[op]} operand(s), got ${operands.length}`);
    if (['ADD', 'SUB', 'AND', 'OR', 'XOR', 'SLL', 'SRL', 'SRA', 'SLT', 'SLTU', 'MUL'].includes(op)) {
      ins.rd = reg(operands[0], line, operandColumns[0]);
      ins.rs1 = reg(operands[1], line, operandColumns[1]);
      ins.rs2 = reg(operands[2], line, operandColumns[2]);
    } else if (op === 'LB' || op === 'LBU' || op === 'LH' || op === 'LHU') {
      ins.rd = reg(operands[0], line, operandColumns[0]);
      const match = /^(-?(?:0x[\da-f]+|\d+))\(([a-z0-9_]+)\)$/i.exec(operands[1]);
      if (!match) fail(line, operandColumns[1], 'load operand must look like 0(x1)');
      const base = operandColumns[1] + operands[1].indexOf(match![2]);
      const offset = operandColumns[1] + operands[1].indexOf(match![1]);
      ins.imm = num(match![1], line, offset);
      ins.rs1 = reg(match![2], line, base);
      if (ins.imm < -2048 || ins.imm > 2047) fail(line, offset, 'load immediate must fit signed 12 bits');
    } else if (op === 'SB' || op === 'SH') {
      ins.rs2 = reg(operands[0], line, operandColumns[0]);
      const match = /^(-?(?:0x[\da-f]+|\d+))\(([a-z0-9_]+)\)$/i.exec(operands[1]);
      if (!match) fail(line, operandColumns[1], 'store operand must look like 0(x1)');
      const base = operandColumns[1] + operands[1].indexOf(match![2]);
      const offset = operandColumns[1] + operands[1].indexOf(match![1]);
      ins.imm = num(match![1], line, offset);
      ins.rs1 = reg(match![2], line, base);
      if (ins.imm < -2048 || ins.imm > 2047) fail(line, offset, 'store immediate must fit signed 12 bits');
    } else if (op === 'LUI' || op === 'AUIPC') {
      ins.rd = reg(operands[0], line, operandColumns[0]);
      ins.imm = num(operands[1], line, operandColumns[1]);
      if (ins.imm < 0 || ins.imm > 0xfffff)
        fail(line, operandColumns[1], 'LUI/AUIPC immediate must be a 20-bit unsigned value (0..1048575)');
    } else if (op === 'SLLI' || op === 'SRLI' || op === 'SRAI') {
      ins.rd = reg(operands[0], line, operandColumns[0]);
      ins.rs1 = reg(operands[1], line, operandColumns[1]);
      ins.imm = num(operands[2], line, operandColumns[2]);
      if (ins.imm < 0 || ins.imm > 31) fail(line, operandColumns[2], 'shift amount must be 0–31');
    } else if (op === 'ADDI') {
      ins.rd = reg(operands[0], line, operandColumns[0]);
      ins.rs1 = reg(operands[1], line, operandColumns[1]);
      ins.imm = num(operands[2], line, operandColumns[2]);
      if (ins.imm < -2048 || ins.imm > 2047) fail(line, operandColumns[2], 'ADDI immediate must fit signed 12 bits');
    } else if (op === 'LW' || op === 'SW') {
      const match = /^(-?(?:0x[\da-f]+|\d+))\(([a-z0-9_]+)\)$/i.exec(operands[1]);
      if (!match) fail(line, operandColumns[1], 'memory operand must look like 0(x1)');
      const base = operandColumns[1] + operands[1].indexOf(match![2]);
      const offset = operandColumns[1] + operands[1].indexOf(match![1]);
      if (op === 'LW') ins.rd = reg(operands[0], line, operandColumns[0]);
      else ins.rs2 = reg(operands[0], line, operandColumns[0]);
      ins.imm = num(match![1], line, offset);
      ins.rs1 = reg(match![2], line, base);
      if (ins.imm < -2048 || ins.imm > 2047) fail(line, offset, 'memory offset must fit signed 12 bits');
    } else if (op === 'BEQ' || op === 'BNE') {
      ins.rs1 = reg(operands[0], line, operandColumns[0]);
      ins.rs2 = reg(operands[1], line, operandColumns[1]);
      ins.target = labels.get(operands[2]);
      if (ins.target === undefined)
        fail(
          line,
          operandColumns[2],
          `unknown branch label "${operands[2]}". Define ${operands[2]}: or use an existing label.`,
        );
    } else if (op === 'JAL') {
      ins.rd = reg(operands[0], line, operandColumns[0]);
      ins.target = labels.get(operands[1]);
      if (ins.target === undefined)
        fail(
          line,
          operandColumns[1],
          `unknown jump label "${operands[1]}". Define ${operands[1]}: or use an existing label.`,
        );
    } else if (op === 'JALR') {
      ins.rd = reg(operands[0], line, operandColumns[0]);
      const match = /^(-?(?:0x[\da-f]+|\d+))\(([a-z0-9_]+)\)$/i.exec(operands[1]);
      if (!match) fail(line, operandColumns[1], 'JALR operand must look like 0(x1)');
      const base = operandColumns[1] + operands[1].indexOf(match![2]);
      const offset = operandColumns[1] + operands[1].indexOf(match![1]);
      ins.imm = num(match![1], line, offset);
      ins.rs1 = reg(match![2], line, base);
      if (ins.imm < -2048 || ins.imm > 2047) fail(line, offset, 'JALR immediate must fit signed 12 bits');
    } else if (op === 'CSRRW' || op === 'CSRRS' || op === 'CSRRC') {
      ins.rd = reg(operands[0], line, operandColumns[0]);
      ins.csr = num(operands[1], line, operandColumns[1]);
      if (ins.csr < 0 || ins.csr > 0xfff)
        fail(line, operandColumns[1], 'CSR must be a 12-bit unsigned value (0..4095)');
      ins.rs1 = reg(operands[2], line, operandColumns[2]);
    } else if (op === 'CSRRWI' || op === 'CSRRSI' || op === 'CSRRCI') {
      ins.rd = reg(operands[0], line, operandColumns[0]);
      ins.csr = num(operands[1], line, operandColumns[1]);
      if (ins.csr < 0 || ins.csr > 0xfff)
        fail(line, operandColumns[1], 'CSR must be a 12-bit unsigned value (0..4095)');
      ins.imm = num(operands[2], line, operandColumns[2]);
      if (ins.imm < 0 || ins.imm > 31)
        fail(line, operandColumns[2], 'CSR immediate must be a 5-bit unsigned value (0..31)');
    } else if (op === 'ECALL') {
      // ECALL has no operands
    }
    return ins;
  });
  return {source, instructions};
}
