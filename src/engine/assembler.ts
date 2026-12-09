import {SIMULATION_LIMITS} from './limits';
export type Op = 'ADD' | 'ADDI' | 'SUB' | 'AND' | 'OR' | 'XOR' | 'MUL' | 'LW' | 'SW' | 'BEQ' | 'BNE' | 'JAL' | 'NOP';
export type Instruction = {
  pc: number;
  line: number;
  text: string;
  op: Op;
  rd?: number;
  rs1?: number;
  rs2?: number;
  imm?: number;
  target?: number;
};
export type Program = {instructions: Instruction[]; source: string};
const ops = new Set(['ADD', 'ADDI', 'SUB', 'AND', 'OR', 'XOR', 'MUL', 'LW', 'SW', 'BEQ', 'BNE', 'JAL', 'NOP']);
const aliases: Record<string, number> = {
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
const reg = (s: string, line: number) => {
  const name = s.trim().toLowerCase();
  const m = /^x(\d+)$/.exec(name);
  if (m && Number(m[1]) <= 31) return Number(m[1]);
  if (Object.hasOwn(aliases, name)) return aliases[name];
  throw Error(`Line ${line}: invalid register "${s}" (expected x0–x31 or an ABI alias)`);
};
const num = (s: string, line: number) => {
  if (!/^-?(?:0x[0-9a-f]+|\d+)$/i.test(s)) throw Error(`Line ${line}: invalid immediate "${s}"`);
  const value = s.startsWith('-') ? -Number(s.slice(1)) : Number(s);
  if (!Number.isSafeInteger(value)) throw Error(`Line ${line}: immediate out of range`);
  return value;
};
export function assemble(source: string): Program {
  const lines = source.split('\n'),
    labels = new Map<string, number>(),
    tokens: {line: number; text: string; pc: number}[] = [];
  for (let i = 0; i < lines.length; i++) {
    let text = lines[i].replace(/[#;].*$/, '').trim();
    while (true) {
      const m = /^([a-zA-Z_]\w*):\s*/.exec(text);
      if (!m) break;
      if (labels.has(m[1])) throw Error(`Line ${i + 1}: duplicate label ${m[1]}`);
      labels.set(m[1], tokens.length * 4);
      text = text.slice(m[0].length).trim();
    }
    if (text) tokens.push({line: i + 1, text, pc: tokens.length * 4});
  }
  if (tokens.length > SIMULATION_LIMITS.staticInstructions)
    throw Error(`Program too long: maximum ${SIMULATION_LIMITS.staticInstructions} static instructions`);
  if (!tokens.length) throw Error('Enter at least one RISC-V instruction');
  const instructions: Instruction[] = tokens.map(({line, text, pc}) => {
    const [mnemonic, ...args] = text.trim().replace(/,/g, ' ').split(/\s+/);
    const name = mnemonic.toLowerCase();
    const pseudoArity: Record<string, number> = {li: 2, mv: 2, j: 1, ret: 0, nop: 0};
    const pseudo = Object.hasOwn(pseudoArity, name);
    if (pseudo && args.length !== pseudoArity[name])
      throw Error(
        `Line ${line}: ${mnemonic.toUpperCase()} expects ${pseudoArity[name]} operand(s), got ${args.length}`,
      );
    let op: Op;
    let operands = args;
    let indirectReturn = false;
    if (name === 'li') {
      op = 'ADDI';
      operands = [args[0], 'x0', args[1]];
    } else if (name === 'mv') {
      op = 'ADD';
      operands = [args[0], args[1], 'x0'];
    } else if (name === 'j') {
      op = 'JAL';
      operands = ['x0', args[0]];
    } else if (name === 'ret') {
      op = 'JAL';
      operands = ['x0', 'x1'];
      indirectReturn = true;
    } else if (name === 'nop') {
      op = 'NOP';
      operands = [];
    } else op = mnemonic.toUpperCase() as Op;
    if (!ops.has(op)) throw Error(`Line ${line}: unsupported instruction ${mnemonic}`);
    const ins: Instruction = {line, text, pc, op};
    const arity: Record<Op, number> = {
      ADD: 3,
      ADDI: 3,
      SUB: 3,
      AND: 3,
      OR: 3,
      XOR: 3,
      MUL: 3,
      LW: 2,
      SW: 2,
      BEQ: 3,
      BNE: 3,
      JAL: 2,
      NOP: 0,
    };
    if (operands.length !== arity[op])
      throw Error(`Line ${line}: ${op} expects ${arity[op]} operand(s), got ${operands.length}`);
    if (['ADD', 'SUB', 'AND', 'OR', 'XOR', 'MUL'].includes(op)) {
      ins.rd = reg(operands[0], line);
      ins.rs1 = reg(operands[1], line);
      ins.rs2 = reg(operands[2], line);
    } else if (op === 'ADDI') {
      ins.rd = reg(operands[0], line);
      ins.rs1 = reg(operands[1], line);
      ins.imm = num(operands[2], line);
      if (ins.imm < -2048 || ins.imm > 2047) throw Error(`Line ${line}: ADDI immediate must fit signed 12 bits`);
    } else if (op === 'LW' || op === 'SW') {
      const m = /^(-?(?:0x[\da-f]+|\d+))\(([a-z0-9_]+)\)$/i.exec(operands[1]);
      if (!m) throw Error(`Line ${line}: memory operand must look like 0(x1)`);
      if (op === 'LW') ins.rd = reg(operands[0], line);
      else ins.rs2 = reg(operands[0], line);
      ins.imm = num(m[1], line);
      ins.rs1 = reg(m[2], line);
      if (ins.imm < -2048 || ins.imm > 2047) throw Error(`Line ${line}: memory offset must fit signed 12 bits`);
    } else if (op === 'BEQ' || op === 'BNE') {
      ins.rs1 = reg(operands[0], line);
      ins.rs2 = reg(operands[1], line);
      ins.target = labels.get(operands[2]);
      if (ins.target === undefined)
        throw Error(
          `Line ${line}: unknown branch label "${operands[2]}". Define ${operands[2]}: or use an existing label.`,
        );
    } else if (op === 'JAL') {
      ins.rd = reg(operands[0], line);
      if (indirectReturn) {
        ins.rs1 = reg(operands[1], line);
        ins.imm = 0;
      } else {
        ins.target = labels.get(operands[1]);
        if (ins.target === undefined)
          throw Error(
            `Line ${line}: unknown jump label "${operands[1]}". Define ${operands[1]}: or use an existing label.`,
          );
      }
    }
    return ins;
  });
  return {source, instructions};
}
