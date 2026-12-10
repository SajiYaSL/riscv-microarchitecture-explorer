import type {ExampleName} from '../../engine/programs';
import type {Mode} from '../../engine/simulator';
import {concepts} from './concepts';
export type Quiz = {question: string; options: string[]; correct: number; explanation: string};
export type Lesson = {
  id: string;
  title: string;
  description: string;
  difficulty: 'Beginner' | 'Intermediate' | 'Advanced';
  minutes: number;
  example: ExampleName;
  mode: Mode;
  watch: string[];
  quiz: Quiz[];
  source?: string;
};
const q = (question: string, options: string[], correct: number, explanation: string): Quiz => ({
  question,
  options,
  correct,
  explanation,
});
const details: Omit<Lesson, 'title' | 'description'>[] = [
  {
    id: 'in-order',
    difficulty: 'Beginner',
    minutes: 4,
    example: 'Data Forwarding',
    mode: 'inorder',
    watch: [
      'Follow an instruction through IF, ID, EX, MEM, and WB.',
      'Look for a value bypassing the register file.',
      'Retirement makes a result architectural.',
    ],
    quiz: [
      q(
        'What determines execution order in this pipeline?',
        ['Program order', 'The newest instruction first', 'Register number'],
        0,
        'This in-order engine follows program order through its stages.',
      ),
      q(
        'When can forwarding help a dependent instruction?',
        [
          'Only after every instruction retires',
          'When a producer result is available before register writeback',
          'Before the producer computes a result',
        ],
        1,
        'A bypass supplies an available result before normal register-file writeback.',
      ),
    ],
  },
  {
    id: 'parallelism',
    difficulty: 'Beginner',
    minutes: 5,
    example: 'Independent Instructions',
    mode: 'ooo',
    watch: [
      'Independent ALU work can overlap a multiply.',
      'Multiple multiplies still share one multiply unit.',
      'A wider issue setting is an upper bound.',
    ],
    quiz: [
      q(
        'What allows two instructions to overlap?',
        [
          'They write the same register',
          'They are independent and have available execution resources',
          'Their source lines are adjacent',
        ],
        1,
        'Dependencies and available units both constrain overlap.',
      ),
      q(
        'Does a wider issue setting guarantee a faster run?',
        ['Yes, always', 'Only for branches', 'No, dependencies and unit conflicts can still limit it'],
        2,
        'Width offers capacity; it does not remove true dependencies or unit conflicts.',
      ),
    ],
  },
  {
    id: 'raw-dependencies',
    difficulty: 'Beginner',
    minutes: 4,
    example: 'Data Hazards',
    mode: 'ooo',
    watch: [
      'Find a source tag that is waiting.',
      'Step until its producer completes.',
      'The dependent instruction can now become ready.',
    ],
    quiz: [
      q(
        'A RAW dependency means a consumer needs…',
        ['The result of an older writer', 'A new register name only', 'The branch target'],
        0,
        'Read after write is a true dependency on a produced value.',
      ),
      q(
        'Can register renaming remove a true RAW dependency?',
        ['Yes', 'No'],
        1,
        'Renaming removes name conflicts, but a consumer still needs its actual input value.',
      ),
    ],
  },
  {
    id: 'name-hazards',
    difficulty: 'Intermediate',
    minutes: 5,
    example: 'Register Renaming',
    mode: 'ooo',
    watch: [
      'Track repeated writes to x1.',
      'Each writer receives a different physical destination.',
      'The older reader keeps its original source tag.',
    ],
    quiz: [
      q(
        'What do WAR and WAW hazards have in common?',
        ['They are both name dependencies', 'They require a cache', 'They are both branches'],
        0,
        'They arise from reusing architectural register names.',
      ),
      q(
        'What protects the older reader from a younger write?',
        ['Deleting the reader', 'Keeping its captured physical source tag', 'Committing the younger write first'],
        1,
        'The older instruction keeps the physical source captured during renaming.',
      ),
    ],
  },
  {
    id: 'register-renaming',
    difficulty: 'Intermediate',
    minutes: 6,
    example: 'Register Renaming',
    mode: 'ooo',
    watch: [
      'Compare the speculative RAT with the committed map.',
      'Watch a destination enter the physical register file.',
      'Observe when an old physical register returns to the free list.',
    ],
    quiz: [
      q(
        'What does the speculative RAT map?',
        [
          'Memory bytes to instructions',
          'Architectural names to their latest physical writers',
          'Cycles to program counters',
        ],
        1,
        'The RAT tracks the current speculative writer for each architectural name.',
      ),
      q(
        'When does a committed mapping change?',
        ['At fetch', 'At rename', 'At retirement'],
        2,
        'Retirement updates architectural state and the committed mapping.',
      ),
    ],
  },
  {
    id: 'scheduling',
    difficulty: 'Intermediate',
    minutes: 5,
    example: 'Out-of-Order Scheduling',
    mode: 'ooo',
    watch: [
      'The older ADD waits for a multiply result.',
      'A younger independent ADDI can issue first.',
      'Retirement still preserves instruction age.',
    ],
    quiz: [
      q(
        'Which waiting instruction is selected first here?',
        [
          'The oldest ready instruction with an available unit',
          'Always the youngest instruction',
          'Always the instruction using x0',
        ],
        0,
        'The scheduler uses oldest-ready selection among instructions that can use a unit.',
      ),
      q(
        'Can a younger independent instruction execute before an older blocked one?',
        ['Yes', 'No'],
        0,
        'Out-of-order scheduling lets independent ready work bypass blocked instructions.',
      ),
    ],
  },
  {
    id: 'reorder-buffer',
    difficulty: 'Intermediate',
    minutes: 5,
    example: 'Independent Instructions',
    mode: 'ooo',
    watch: [
      'Completed instructions can wait in the reorder buffer.',
      'Only a complete head entry can retire.',
      'Look for a younger instruction waiting behind the head.',
    ],
    quiz: [
      q(
        'Which buffer entry can retire next?',
        ['Any complete entry', 'Only the complete head entry', 'The most recently fetched entry'],
        1,
        'The ROB preserves program age and retires from its head.',
      ),
      q(
        'How many instructions can this model retire per clock?',
        ['One', 'The issue width', 'All complete entries'],
        0,
        'Retirement is fixed at one instruction per clock in this teaching model.',
      ),
    ],
  },
  {
    id: 'speculation',
    difficulty: 'Intermediate',
    minutes: 5,
    example: 'Branch & Flush',
    mode: 'ooo',
    watch: [
      'The frontend follows the predicted branch path.',
      'Wrong-path operations may reach execution.',
      'Their results never become architectural.',
    ],
    quiz: [
      q(
        'Can a wrong-path instruction execute?',
        ['No, prediction is always correct', 'Yes, into speculative state', 'Only after it retires'],
        1,
        'Speculation allows execution before control flow is fully resolved.',
      ),
      q(
        'What happens to wrong-path architectural effects?',
        ['They are committed anyway', 'They are discarded during recovery', 'They are stored in x0'],
        1,
        'Recovery discards younger speculative work before it can commit.',
      ),
    ],
  },
  {
    id: 'branch-prediction',
    difficulty: 'Intermediate',
    minutes: 7,
    example: 'Branch Prediction',
    mode: 'ooo',
    watch: [
      'Start with the static not-taken predictor.',
      'Try the 1-bit and 2-bit presets in configuration.',
      'Compare loop training and the loop exit.',
    ],
    quiz: [
      q(
        'What does static prediction assume for a conditional branch?',
        ['Taken', 'Not taken', 'A random outcome'],
        1,
        'Static mode predicts conditional branches not taken.',
      ),
      q(
        'What does a 1-bit predictor remember?',
        ['The last resolved direction', 'The entire register file', 'Every previous target'],
        0,
        'A one-bit entry remembers the previous resolved taken/not-taken outcome.',
      ),
    ],
  },
  {
    id: 'recovery',
    difficulty: 'Advanced',
    minutes: 6,
    example: 'Branch & Flush',
    mode: 'ooo',
    watch: [
      'Find the branch redirect event.',
      'Younger instructions are marked squashed.',
      'Fetch resumes from the resolved path.',
    ],
    quiz: [
      q(
        'Which instructions are discarded after a misprediction?',
        ['All retired instructions', 'Instructions younger than the branch', 'Only stores'],
        1,
        'Recovery removes younger speculative instructions while preserving older work.',
      ),
      q(
        'Where does fetch continue?',
        ['Always PC zero', 'The resolved control-flow target or fallthrough', 'The last physical register'],
        1,
        'The frontend restarts from the actual next PC.',
      ),
    ],
  },
  {
    id: 'precise-faults',
    difficulty: 'Advanced',
    minutes: 6,
    example: 'Load-Use Hazard',
    mode: 'ooo',
    source: 'ADDI x1,x0,9\nSW x1,0(x0)\nLW x0,1(x0)\nSW x1,4(x0)',
    watch: [
      'The aligned older store can retire.',
      'The misaligned load records a fatal fault.',
      'The younger store cannot become architectural.',
    ],
    quiz: [
      q(
        'When is an out-of-order fault reported architecturally?',
        ['At fetch', 'When the faulting instruction reaches the ROB head', 'After all younger stores retire'],
        1,
        'Reporting at the head preserves older committed effects and blocks younger retirement.',
      ),
      q(
        'Is a misaligned load into x0 ignored?',
        ['Yes, x0 discards every fault', 'No, the memory access can still fault'],
        1,
        'Discarding a destination value does not remove the access or its alignment check.',
      ),
    ],
  },
  {
    id: 'ipc-and-cpi',
    difficulty: 'Beginner',
    minutes: 4,
    example: 'Independent Instructions',
    mode: 'ooo',
    watch: [
      'IPC divides retired instructions by elapsed clocks.',
      'CPI divides elapsed clocks by retired instructions.',
      'Fill, drain, stalls, and recovery all count.',
    ],
    quiz: [
      q(
        'A run retires 8 instructions in 16 clocks. Its IPC is…',
        ['2.0', '0.5', '16.0'],
        1,
        'IPC is 8 divided by 16, or 0.5.',
      ),
      q(
        'Do these cycle counts measure a physical processor?',
        ['Yes', 'No, they describe this educational model'],
        1,
        'These results belong to the simulation, not a silicon benchmark.',
      ),
    ],
  },
  {
    id: 'memory-ordering',
    difficulty: 'Advanced',
    minutes: 6,
    example: 'Memory Dependencies',
    mode: 'ooo',
    watch: [
      'The first load must observe the older store.',
      'A younger load waits for older memory operations to retire.',
      'There is no cache or store-to-load forwarding.',
    ],
    quiz: [
      q(
        'When do stores change architectural memory?',
        ['At retirement', 'At fetch', 'At rename'],
        0,
        'Stores become architectural only when they retire.',
      ),
      q(
        'Can a load bypass an older memory operation in this model?',
        ['Yes, if the addresses look different', 'No, memory ordering is conservative'],
        1,
        'Every load/store waits for older memory operations to retire.',
      ),
    ],
  },
];
export const LESSONS: Lesson[] = details.map((lesson, index) => ({
  ...lesson,
  title: concepts[index][0],
  description: concepts[index][1],
}));
export const GLOSSARY = [
  {
    term: 'ROB',
    name: 'Reorder buffer',
    definition:
      'Keeps instructions in program age order so completed work retires precisely, one head entry at a time.',
  },
  {
    term: 'PRF',
    name: 'Physical register file',
    definition: 'Stores the values and readiness of physical registers used by speculative instructions.',
  },
  {
    term: 'RAT',
    name: 'Register alias table',
    definition: 'Maps architectural register names such as x1 to their latest speculative physical writers.',
  },
  {
    term: 'IPC',
    name: 'Instructions per cycle',
    definition: 'Retired instructions divided by elapsed clocks. Fill, drain, stalls, and recovery are included.',
  },
  {
    term: 'CPI',
    name: 'Cycles per instruction',
    definition: 'Elapsed clocks divided by retired instructions. The app shows a dash when no instruction has retired.',
  },
  {
    term: 'RAW',
    name: 'Read after write',
    definition: 'A true dependency: a consumer needs a value from an older producer.',
  },
  {
    term: 'WAR',
    name: 'Write after read',
    definition:
      'A name dependency where a younger writer could overwrite a name an older reader still needs. Renaming protects the older source.',
  },
  {
    term: 'WAW',
    name: 'Write after write',
    definition:
      'A name dependency between writers to the same architectural register. Renaming gives each writer a separate physical destination.',
  },
  {
    term: 'Squash',
    name: 'Discard speculative work',
    definition: 'Remove younger wrong-path operations during recovery so their effects never become architectural.',
  },
  {
    term: 'Retire',
    name: 'Commit in program order',
    definition:
      'Make a completed instruction’s effects architectural. In this model, only one instruction can retire per clock.',
  },
  {
    term: 'Issue',
    name: 'Send ready work to execution',
    definition:
      'Select a ready instruction with an available execution unit. Out-of-order selection uses the oldest ready instruction.',
  },
  {
    term: 'Forwarding',
    name: 'Bypass an available result',
    definition: 'Supply a computed value directly to a consumer before normal register-file writeback.',
  },
  {
    term: 'LSQ',
    name: 'Load / store queue',
    definition:
      'Tracks memory operations. This model waits for older memory operations to retire before executing a younger one.',
  },
];
export const ASSEMBLY_REFERENCE = [
  {
    instruction: 'ADD / SUB',
    format: 'rd, rs1, rs2',
    description: '32-bit addition or subtraction',
    example: 'ADD x3,x1,x2',
  },
  {
    instruction: 'AND / OR / XOR',
    format: 'rd, rs1, rs2',
    description: 'Bitwise logical operations',
    example: 'XOR x3,x1,x2',
  },
  {
    instruction: 'SLL / SRL / SRA',
    format: 'rd, rs1, rs2',
    description: 'Shift by the low 5 bits of rs2; SRA sign-fills',
    example: 'SRA x3,x1,x2',
  },
  {
    instruction: 'SLLI / SRLI / SRAI',
    format: 'rd, rs1, shamt',
    description: 'Shift by a 5-bit immediate; SRAI sign-fills',
    example: 'SRLI x3,x1,4',
  },
  {
    instruction: 'SLT / SLTU',
    format: 'rd, rs1, rs2',
    description: 'Set rd to 1 if rs1 < rs2 (signed for SLT, unsigned for SLTU), else 0',
    example: 'SLTU x3,x1,x2',
  },
  {
    instruction: 'LUI',
    format: 'rd, imm20',
    description: 'Load a 20-bit immediate into the upper 20 bits of rd (lower 12 bits zero)',
    example: 'LUI x1,0x12345',
  },
  {
    instruction: 'AUIPC',
    format: 'rd, imm20',
    description: 'Add a 20-bit immediate shifted left 12 to the current PC',
    example: 'AUIPC x1,0x1000',
  },
  {
    instruction: 'LB / LBU',
    format: 'rd, offset12(rs1)',
    description: 'Load a signed/unsigned byte from memory',
    example: 'LBU x2,0(x1)',
  },
  {
    instruction: 'LH / LHU',
    format: 'rd, offset12(rs1)',
    description: 'Load a signed/unsigned halfword from memory',
    example: 'LH x2,0(x1)',
  },
  {
    instruction: 'SB / SH',
    format: 'rs2, offset12(rs1)',
    description: 'Store a byte or halfword to memory',
    example: 'SH x2,0(x1)',
  },
  {
    instruction: 'ADDI',
    format: 'rd, rs1, imm12',
    description: 'Add a signed 12-bit immediate',
    example: 'ADDI x1,x0,12',
  },
  {instruction: 'MUL', format: 'rd, rs1, rs2', description: 'Low 32 bits of a product', example: 'MUL x3,x1,x2'},
  {instruction: 'LW', format: 'rd, offset12(rs1)', description: 'Load an aligned 32-bit word', example: 'LW x2,0(x1)'},
  {instruction: 'SW', format: 'rs2, offset12(rs1)', description: 'Store a word at retirement', example: 'SW x2,0(x1)'},
  {
    instruction: 'BEQ / BNE',
    format: 'rs1, rs2, label',
    description: 'Branch if equal / not equal',
    example: 'BNE x1,x2,loop',
  },
  {instruction: 'JAL', format: 'rd, label', description: 'Jump and write the return address', example: 'JAL x1,finish'},
  {
    instruction: 'JALR',
    format: 'rd, offset12(rs1)',
    description: 'Jump to rs1 + offset with bit 0 cleared and write the return address',
    example: 'JALR x1,0(x5)',
  },
  {instruction: 'NOP', format: '—', description: 'No effect; still retires', example: 'NOP'},
  {
    instruction: 'LI (pseudo)',
    format: 'rd, imm12',
    description: 'Load an immediate through ADDI rd,x0,imm12',
    example: 'LI a0,7',
  },
  {
    instruction: 'MV (pseudo)',
    format: 'rd, rs',
    description: 'Copy a register through ADD rd,rs,x0',
    example: 'MV a0,a1',
  },
  {
    instruction: 'J (pseudo)',
    format: 'label',
    description: 'Jump through JAL x0,label',
    example: 'J end',
  },
  {
    instruction: 'RET (pseudo)',
    format: '—',
    description: 'Return through ra using JALR x0,0(ra)',
    example: 'RET',
  },
];
