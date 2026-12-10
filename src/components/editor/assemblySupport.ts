import {REGISTER_ALIASES} from '../../engine/assembler';

export type CandidateKind = 'instruction' | 'register' | 'label';
export type CompletionCandidate = {text: string; kind: CandidateKind; help: string};
type TokenKind = 'instruction' | 'register' | 'label' | 'number' | 'comment' | 'other';

const MNEMONICS = [
  {name: 'ADD', help: 'Add two registers into rd.'},
  {name: 'ADDI', help: 'Add a signed 12-bit immediate to rs1.'},
  {name: 'SUB', help: 'Subtract rs2 from rs1.'},
  {name: 'AND', help: 'Bitwise AND two registers.'},
  {name: 'OR', help: 'Bitwise OR two registers.'},
  {name: 'XOR', help: 'Bitwise exclusive OR two registers.'},
  {name: 'SLL', help: 'Shift left by the low 5 bits of rs2.'},
  {name: 'SRL', help: 'Logical right shift by the low 5 bits of rs2.'},
  {name: 'SRA', help: 'Arithmetic right shift by the low 5 bits of rs2.'},
  {name: 'SLLI', help: 'Shift left by a 5-bit immediate.'},
  {name: 'SRLI', help: 'Logical right shift by a 5-bit immediate.'},
  {name: 'SRAI', help: 'Arithmetic right shift by a 5-bit immediate.'},
  {name: 'SLT', help: 'Set rd to 1 if rs1 < rs2 (signed), else 0.'},
  {name: 'SLTU', help: 'Set rd to 1 if rs1 < rs2 (unsigned), else 0.'},
  {name: 'LUI', help: 'Load a 20-bit immediate into the upper bits of rd.'},
  {name: 'AUIPC', help: 'Add a 20-bit immediate shifted left 12 to the current PC.'},
  {name: 'LB', help: 'Load a signed byte from memory.'},
  {name: 'LBU', help: 'Load an unsigned byte from memory.'},
  {name: 'LH', help: 'Load a signed halfword from memory.'},
  {name: 'LHU', help: 'Load an unsigned halfword from memory.'},
  {name: 'SB', help: 'Store a byte to memory.'},
  {name: 'SH', help: 'Store a halfword to memory.'},
  {name: 'MUL', help: 'Multiply and keep the low 32 bits.'},
  {name: 'LW', help: 'Load an aligned 32-bit word.'},
  {name: 'SW', help: 'Store a 32-bit word.'},
  {name: 'BEQ', help: 'Branch when two registers are equal.'},
  {name: 'BNE', help: 'Branch when two registers differ.'},
  {name: 'JAL', help: 'Jump to a label and write the return address.'},
  {name: 'JALR', help: 'Jump to a register-relative address and write the return address.'},
  {name: 'NOP', help: 'No operation; still retires.'},
  {name: 'LI', help: 'Load an immediate. Pseudo for ADDI rd,x0,imm.'},
  {name: 'MV', help: 'Copy a register. Pseudo for ADD rd,rs,x0.'},
  {name: 'J', help: 'Jump without writing a return address. Pseudo for JAL x0,label.'},
  {name: 'RET', help: 'Return through ra. Pseudo for JALR x0,0(ra).'},
];
const aliasByNumber = new Map<number, string>(Object.entries(REGISTER_ALIASES).map(([name, number]) => [number, name]));
const labelPattern = /([A-Za-z_]\w*):/g;

export function sourceLabels(source: string) {
  const labels = new Map<string, {line: number; column: number}>();
  source.split('\n').forEach((rawLine, line) => {
    const text = rawLine.replace(/[#;].*$/, '');
    for (const match of text.matchAll(labelPattern)) {
      const name = match[1];
      if (!labels.has(name)) labels.set(name, {line: line + 1, column: (match.index ?? 0) + 1});
    }
  });
  return labels;
}

export function tokenAt(line: string, column: number) {
  const start = Math.max(0, Math.min(column, line.length));
  let left = start,
    right = start;
  while (left > 0 && /[A-Za-z0-9_]/.test(line[left - 1])) left--;
  while (right < line.length && /[A-Za-z0-9_]/.test(line[right])) right++;
  return left === right ? null : {text: line.slice(left, right), start: left, end: right};
}

function kindOf(token: string, labels: Map<string, unknown>): TokenKind {
  if (/^[A-Za-z_]\w*:$/.test(token)) return 'label';
  if (/^x\d+$/i.test(token)) return 'register';
  if (Object.hasOwn(REGISTER_ALIASES, token.toLowerCase())) return 'register';
  if (MNEMONICS.some(item => item.name === token.toUpperCase())) return 'instruction';
  if (labels.has(token)) return 'label';
  return 'other';
}

function helpFor(token: string, kind: TokenKind, labels: Map<string, {line: number; column: number}>) {
  const instruction = MNEMONICS.find(item => item.name === token.toUpperCase());
  if (kind === 'instruction' && instruction) return instruction.help;
  if (kind === 'register') {
    if (/^x\d+$/i.test(token)) {
      const number = Number(token.slice(1));
      return aliasByNumber.has(number)
        ? `Register ${token} (${aliasByNumber.get(number)}).`
        : `Integer register ${token}.`;
    }
    const number = REGISTER_ALIASES[token.toLowerCase()];
    return `ABI alias for x${number}.`;
  }
  if (kind === 'label') {
    const definition = labels.get(token);
    return definition ? `Label defined on line ${definition.line}.` : 'Label reference.';
  }
  return '';
}

export function tokenHelp(line: string, column: number, source: string) {
  const labels = sourceLabels(source);
  const token = tokenAt(line, column);
  if (!token) return '';
  return helpFor(token.text, kindOf(token.text, labels), labels);
}

function registers(prefix: string): CompletionCandidate[] {
  const items: CompletionCandidate[] = [];
  for (let number = 0; number < 32; number++) {
    const alias = aliasByNumber.get(number);
    items.push({
      text: `x${number}`,
      kind: 'register',
      help: alias ? `Integer register x${number} (${alias}).` : `Integer register x${number}.`,
    });
    if (alias) items.push({text: alias, kind: 'register', help: `ABI alias for x${number}.`});
  }
  return items.filter(item => item.text.toLowerCase().startsWith(prefix.toLowerCase()));
}

export function completionCandidates(source: string, line: number, column: number): CompletionCandidate[] {
  const lines = source.split('\n');
  const text = lines[line] ?? '';
  const token = tokenAt(text, column);
  const prefix = token?.text ?? '';
  const labels = sourceLabels(source);
  const stripped = text.replace(/^[^:]*:/, '');
  const firstSpace = stripped.search(/\s/);
  const operandContext = firstSpace >= 0 && column > text.length - stripped.length + firstSpace;
  const mnemonicItems = MNEMONICS.filter(item => item.name.toLowerCase().startsWith(prefix.toLowerCase())).map(
    item => ({text: item.name, kind: 'instruction' as const, help: item.help}),
  );
  const labelItems = [...labels.keys()]
    .filter(name => name.toLowerCase().startsWith(prefix.toLowerCase()))
    .map(name => ({text: name, kind: 'label' as const, help: `Label defined on line ${labels.get(name)!.line}.`}));
  const registerItems = registers(prefix);
  const items = operandContext ? [...registerItems, ...labelItems] : [...mnemonicItems, ...registerItems];
  return items.filter((item, index) => items.findIndex(other => other.text === item.text) === index);
}

export function measureCharWidth(element: HTMLElement) {
  const style = getComputedStyle(element);
  const context = document.createElement('canvas').getContext('2d');
  if (!context) return 8.4;
  context.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
  return context.measureText('M').width || 8.4;
}

export function positionFromOffset(source: string, offset: number) {
  const before = source.slice(0, offset);
  const row = before.split('\n').length - 1;
  return {row, column: offset - (before.lastIndexOf('\n') + 1)};
}

export function offsetFromPosition(source: string, row: number, column: number) {
  const lines = source.split('\n');
  let offset = 0;
  for (let index = 0; index < row; index++) offset += lines[index].length + 1;
  return offset + Math.min(column, lines[row]?.length ?? 0);
}
