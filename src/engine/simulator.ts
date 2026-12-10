import {SIMULATION_LIMITS} from './limits';
import {runOoo, DEFAULT_CONFIG, validateConfig, type OooSnapshot, type CPUConfig} from '../cpu/ooo/engine';
import {runPipeline, type Snapshot} from '../cpu/inorder/engine';
import type {Instruction, Program} from './assembler';
export type Mode = 'inorder' | 'ooo';
export type Trace = {
  id: number;
  ins: Instruction;
  reads: number[];
  write?: number;
  value?: number;
  addr?: number;
  store?: number;
  taken?: boolean;
  beforePC: number;
  afterPC: number;
  csr?: number;
};
export type Scheduled = Trace & {
  fetch: number;
  decode: number;
  execute: number;
  executeEnd: number;
  memory: number;
  commit: number;
  stalls: number;
  unit: number;
  cycleStages?: Record<number, Stage>;
};
export type Simulation = {
  mode: Mode;
  events: Scheduled[];
  totalCycles: number;
  retired: number;
  ipc: number;
  cpi: number;
  stalls: number;
  registers: number[];
  memory: Map<number, number>;
  instructions: Instruction[];
  truncated: boolean;
  snapshots?: Snapshot[];
  oooSnapshots?: OooSnapshot[];
  fault?: string;
};
const int = (n: number) => n | 0;
const getByte = (mem: Map<number, number>, addr: number): number => {
  const wordAddr = addr & ~3;
  const word = mem.get(wordAddr) ?? 0;
  const byteIdx = addr & 3;
  return (word >> (byteIdx * 8)) & 0xff;
};
const getHalf = (mem: Map<number, number>, addr: number): number => {
  const wordAddr = addr & ~3;
  const word = mem.get(wordAddr) ?? 0;
  const halfIdx = (addr & 2) >> 1;
  return (word >> (halfIdx * 16)) & 0xffff;
};
const setByte = (mem: Map<number, number>, addr: number, val: number): void => {
  const wordAddr = addr & ~3;
  const word = mem.get(wordAddr) ?? 0;
  const byteIdx = addr & 3;
  const mask = ~(0xff << (byteIdx * 8));
  const newWord = (word & mask) | ((val & 0xff) << (byteIdx * 8));
  if (newWord === 0) mem.delete(addr & ~3);
  else mem.set(addr & ~3, newWord);
};
const setHalf = (mem: Map<number, number>, addr: number, val: number): void => {
  const wordAddr = addr & ~3;
  const word = mem.get(wordAddr) ?? 0;
  const halfIdx = (addr & 2) >> 1;
  const mask = ~(0xffff << (halfIdx * 16));
  const newWord = (word & mask) | ((val & 0xffff) << (halfIdx * 16));
  if (newWord === 0) mem.delete(addr & ~3);
  else mem.set(addr & ~3, newWord);
};
const reads = (ins: Instruction) => {
  const arr: number[] = [];
  if (ins.rs1 !== undefined && ins.rs1 !== 0) arr.push(ins.rs1);
  if (ins.rs2 !== undefined && ins.rs2 !== 0) arr.push(ins.rs2);
  return arr;
};
const writes = (ins: Instruction) => (ins.rd !== undefined && ins.rd !== 0 ? ins.rd : undefined);
/** Independent sequential ISA oracle: no pipeline timing assumptions. */
export function executeProgram(
  program: Program,
  maxSteps: number = SIMULATION_LIMITS.retiredInstructions,
): {
  trace: Trace[];
  registers: number[];
  csrs: number[];
  mstatus: number;
  mtvec: number;
  mepc: number;
  mcause: number;
  mtval: number;
  mip: number;
  mie: number;
  mcycle: number;
  minstret: number;
  memory: Map<number, number>;
  truncated: boolean;
  pc: number;
  fault?: string;
} {
  const regs = new Array<number>(32).fill(0),
    memory = new Map<number, number>(),
    csrs = new Array<number>(4096).fill(0), // 12-bit CSR address space
    trace: Trace[] = [];
  // Trap registers
  const mstatus = 0; // Machine status (MIE bit at bit 3)
  const mtvec = 0; // Trap vector base address
  let mepc = 0; // Exception PC
  let mcause = 0; // Trap cause
  let mtval = 0; // Trap value
  const mip = 0; // Interrupt pending
  const mie = 0; // Interrupt enable
  let mcycle = 0; // Cycle counter
  let minstret = 0; // Instructions retired counter
  let pc = 0;
  let fault: string | undefined;
  execution: while (pc >= 0 && pc < program.instructions.length * 4 && trace.length < maxSteps) {
    const ins = program.instructions[pc / 4];
    if (!ins) throw Error(`Invalid PC 0x${pc.toString(16)}`);
    const a = regs[ins.rs1 ?? 0],
      b = regs[ins.rs2 ?? 0];
    let value: number | undefined,
      addr: number | undefined,
      store: number | undefined,
      taken = false;
    let next = pc + 4;
    switch (ins.op) {
      case 'ADD':
        value = int(a + b);
        break;
      case 'ADDI':
        value = int(a + (ins.imm ?? 0));
        break;
      case 'SUB':
        value = int(a - b);
        break;
      case 'AND':
        value = a & b;
        break;
      case 'OR':
        value = a | b;
        break;
      case 'XOR':
        value = a ^ b;
        break;
      case 'SLL':
        value = int(a << (b & 31));
        break;
      case 'SRL':
        value = int(a >>> (b & 31));
        break;
      case 'SRA':
        value = a >> (b & 31);
        break;
      case 'SLLI':
        value = int(a << ins.imm!);
        break;
      case 'SRLI':
        value = int(a >>> ins.imm!);
        break;
      case 'SRAI':
        value = a >> ins.imm!;
        break;
      case 'SLT':
        value = int(a < b ? 1 : 0);
        break;
      case 'SLTU':
        value = int(a >>> 0 < b >>> 0 ? 1 : 0);
        break;
      case 'LUI':
        value = (ins.imm! << 12) | 0;
        break;
      case 'AUIPC':
        value = (pc + (ins.imm! << 12)) | 0;
        break;
      case 'MUL':
        value = Math.imul(a, b);
        break;
      case 'LW':
        addr = (a + (ins.imm ?? 0)) >>> 0;
        if (addr % 4 !== 0) {
          fault = `Line ${ins.line}: misaligned word load at ${addr}`;
          break execution;
        }
        value = memory.get(addr) ?? 0;
        break;
      case 'SW':
        addr = (a + (ins.imm ?? 0)) >>> 0;
        if (addr % 4 !== 0) {
          fault = `Line ${ins.line}: misaligned word store at ${addr}`;
          break execution;
        }
        store = b;
        memory.set(addr, b);
        break;
      case 'LB':
        addr = (a + (ins.imm ?? 0)) >>> 0;
        value = (getByte(memory, addr) << 24) >> 24; // sign-extend 8-bit
        break;
      case 'LBU':
        addr = (a + (ins.imm ?? 0)) >>> 0;
        value = getByte(memory, addr);
        break;
      case 'LH':
        addr = (a + (ins.imm ?? 0)) >>> 0;
        if (addr % 2 !== 0) {
          fault = `Line ${ins.line}: misaligned halfword load at ${addr}`;
          break execution;
        }
        value = (getHalf(memory, addr) << 16) >> 16; // sign-extend 16-bit
        break;
      case 'LHU':
        addr = (a + (ins.imm ?? 0)) >>> 0;
        if (addr % 2 !== 0) {
          fault = `Line ${ins.line}: misaligned halfword load at ${addr}`;
          break execution;
        }
        value = getHalf(memory, addr);
        break;
      case 'SB':
        addr = (a + (ins.imm ?? 0)) >>> 0;
        setByte(memory, addr, b);
        break;
      case 'SH':
        addr = (a + (ins.imm ?? 0)) >>> 0;
        if (addr % 2 !== 0) {
          fault = `Line ${ins.line}: misaligned halfword store at ${addr}`;
          break execution;
        }
        setHalf(memory, addr, b);
        break;
      case 'BEQ':
      case 'BNE':
        taken = ins.op === 'BEQ' ? a === b : a !== b;
        if (taken) next = ins.target!;
        break;
      case 'JAL':
        value = pc + 4;
        next = ins.target!;
        taken = true;
        break;
      case 'JALR':
        value = pc + 4;
        next = ((a + (ins.imm ?? 0)) & ~1) >>> 0;
        taken = true;
        break;
      case 'CSRRW':
        value = csrs[ins.csr!];
        csrs[ins.csr!] = a;
        break;
      case 'CSRRS':
        value = csrs[ins.csr!];
        csrs[ins.csr!] = csrs[ins.csr!] | a;
        break;
      case 'CSRRC':
        value = csrs[ins.csr!];
        csrs[ins.csr!] = csrs[ins.csr!] & ~a;
        break;
      case 'CSRRWI':
        value = csrs[ins.csr!];
        csrs[ins.csr!] = ins.imm!;
        break;
      case 'CSRRSI':
        value = csrs[ins.csr!];
        csrs[ins.csr!] = csrs[ins.csr!] | ins.imm!;
        break;
      case 'CSRRCI':
        value = csrs[ins.csr!];
        csrs[ins.csr!] = csrs[ins.csr!] & ~ins.imm!;
        break;
      case 'ECALL':
        // ECALL trap: save mepc, mcause, mtval, jump to mtvec
        mepc = pc;
        mcause = 11; // ECALL from M-mode
        mtval = 0;
        pc = mtvec;
        mcycle += 1;
        minstret += 1;
        continue;
        break;
      case 'NOP':
        break;
      default:
        fault = `Line ${ins.line}: illegal instruction ${ins.op}`;
        break;
    }
    const write = writes(ins);
    if (write !== undefined && value !== undefined) regs[write] = int(value);
    trace.push({
      id: trace.length,
      ins,
      reads: reads(ins),
      write,
      value,
      addr,
      store,
      taken,
      beforePC: pc,
      afterPC: next,
      csr: ins.csr,
    });
    mcycle += 1;
    minstret += 1;
    // Timer interrupt check
    if ((mip & 0x80) !== 0 && (mie & 0x80) !== 0 && (mstatus & 0x8) !== 0) {
      // Timer interrupt pending and enabled
      mepc = pc;
      mcause = 0x80000007; // Machine timer interrupt
      mtval = 0;
      pc = mtvec;
      continue;
    }
    pc = next;
  }
  return {
    trace,
    registers: regs,
    csrs: csrs,
    mstatus: mstatus,
    mtvec: mtvec,
    mepc: mepc,
    mcause: mcause,
    mtval: mtval,
    mip: mip,
    mie: mie,
    mcycle: mcycle,
    minstret: minstret,
    memory,
    pc,
    fault,
    truncated: trace.length >= maxSteps && pc >= 0 && pc < program.instructions.length * 4,
  };
}
export function simulate(program: Program, mode: Mode, config: CPUConfig = DEFAULT_CONFIG): Simulation {
  const errors = validateConfig(config);
  if (errors.length) throw Error(errors.join('; '));
  if (mode === 'inorder') {
    const snapshots = runPipeline(program, SIMULATION_LIMITS.cycles, SIMULATION_LIMITS.retiredInstructions, config),
      last = snapshots.at(-1)!;

    const stageHistory = new Map<number, Record<number, Stage>>();
    for (const snapshot of snapshots)
      for (const [stage, entry] of Object.entries(snapshot.stages)) {
        if (!entry) continue;
        let history = stageHistory.get(entry.id);
        if (!history) {
          history = {};
          stageHistory.set(entry.id, history);
        }
        history[snapshot.cycle] = stage as Stage;
      }
    const events: Scheduled[] = last.retired.map(l => {
      const history = stageHistory.get(l.id) ?? {};
      const at = (stage: keyof Snapshot['stages']) =>
        Object.entries(history)
          .filter(([, value]) => value === stage)
          .map(([cycle]) => Number(cycle));
      const fetch = at('IF')[0],
        decode = at('ID').at(-1)!,
        execute = at('EX')[0],
        executeEnd = at('EX').at(-1)!,
        memory = at('MEM')[0],
        commit = at('WB')[0];
      return {
        id: l.id,
        ins: l.ins,
        reads: reads(l.ins),
        write: writes(l.ins),
        value: l.value,
        addr: l.addr,
        store: l.store,
        taken: l.nextPC !== l.ins.pc + 4,
        beforePC: l.ins.pc,
        afterPC: l.nextPC,
        fetch,
        decode,
        execute,
        executeEnd,
        memory,
        commit,
        stalls: Math.max(0, execute - fetch - 2),
        unit: 0,
        cycleStages: history,
      };
    });
    const totalCycles = last.cycle,
      retired = events.length;
    return {
      mode,
      events,
      totalCycles,
      retired,
      ipc: retired / totalCycles,
      cpi: retired ? totalCycles / retired : 0,
      stalls: last.stalls,
      registers: last.registers,
      memory: last.memory,
      instructions: program.instructions,
      truncated: !last.halted,
      fault: last.fault,
      snapshots,
    };
  }
  const oooSnapshots = runOoo(program, config),
    last = oooSnapshots.at(-1)!;
  const events: Scheduled[] = last.retired.map(e => {
    const life = last.instructions[e.id];
    const at = (phase: string) => Number(Object.entries(life.history).find(([, p]) => p === phase)?.[0] ?? 0);
    const execute = at('Issue'),
      executeEnd = at('Writeback');
    return {
      id: e.id,
      ins: e.ins,
      reads: reads(e.ins),
      write: writes(e.ins),
      value: e.value,
      addr: e.addr,
      store: e.store,
      taken: e.nextPC !== e.ins.pc + 4,
      beforePC: e.ins.pc,
      afterPC: e.nextPC,
      fetch: at('Fetch'),
      decode: at('Decode'),
      execute,
      executeEnd,
      memory: executeEnd,
      commit: life.retired!,
      stalls: Object.values(life.history).filter(p => p === 'Stall').length,
      unit: {ALU: 0, MUL: 1, MEM: 2, BR: 3}[e.unit],
    };
  });
  const totalCycles = last.cycle,
    retired = events.length;
  return {
    mode,
    events,
    totalCycles,
    retired,
    ipc: retired / totalCycles,
    cpi: retired ? totalCycles / retired : 0,
    stalls: last.stalls,
    registers: last.registers,
    memory: last.memory,
    instructions: program.instructions,
    truncated: !last.halted,
    fault: last.fault,
    oooSnapshots,
  };
}
export function stateAt(sim: Simulation, cycle: number) {
  const snapshots = sim.snapshots ?? sim.oooSnapshots;
  if (snapshots) {
    const s = snapshots[Math.max(0, Math.min(Math.floor(cycle), snapshots.length - 1))];
    return {
      registers: s.registers,
      memory: s.memory,
      retired: s.retired.length,
      pc: s.pc,
      lastWrite: s.retired.at(-1)?.ins.rd,
    };
  }

  const registers = Array<number>(32).fill(0),
    memory = new Map<number, number>();
  const retired = sim.events.filter(e => e.commit <= cycle);
  for (const e of retired) {
    if (e.write !== undefined && e.value !== undefined) registers[e.write] = e.value;
    if (e.store !== undefined && e.addr !== undefined) memory.set(e.addr, e.store);
  }
  const next = sim.events.find(e => e.commit > cycle);
  return {
    registers,
    memory,
    retired: retired.length,
    pc: next?.beforePC ?? sim.events.at(-1)?.afterPC ?? 0,
    lastWrite: retired.at(-1)?.write,
  };
}
export type Stage = 'IF' | 'ID' | 'EX' | 'MEM' | 'WB' | 'WAIT' | 'DONE' | 'NOT STARTED';
export function stageAt(e: Scheduled, c: number): Stage {
  if (e.cycleStages) return e.cycleStages[c] ?? (c < e.fetch ? 'NOT STARTED' : c > e.commit ? 'DONE' : 'WAIT');
  if (c < e.fetch) return 'NOT STARTED';
  if (c === e.fetch) return 'IF';
  if (c <= e.decode) return 'ID';
  if (c < e.execute) return 'WAIT';
  if (c <= e.executeEnd) return 'EX';
  if (c === e.memory) return 'MEM';
  if (c < e.commit) return 'WAIT';
  if (c === e.commit) return 'WB';
  return 'DONE';
}
