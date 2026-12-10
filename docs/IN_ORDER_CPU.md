# Five-stage in-order CPU

One instruction is fetched per clock. End-of-clock snapshots show IF, ID, EX,
MEM and WB. An independent instruction takes five clocks at default latency;
N independent instructions take N+4 clocks including fill/drain.
`fetchLatch`, `ifid`, `idex`, `exmem`, and `memwb` expose the latch contents.
Null means bubble. Architectural PC is the next PC after the last retirement;
frontend fetch PC can be ahead or on a wrong path. The assembler accepts ABI
register aliases and expands `li`, `mv`, `j`, `ret`, and `nop` before fetch
while retaining the original source text.

ALU values are computed when entering EX and become available after their
configured EX occupancy. Register shifts use the low 5 bits of `rs2`;
immediate shifts accept 0–31. SRL zero-fills and SRA sign-fills. SLT/SLTU
perform signed and unsigned less-than comparisons and write 1 or 0. LUI loads
a 20-bit immediate into the upper bits of a register; AUIPC adds a 20-bit
immediate shifted left 12 to the current PC. EX/MEM and MEM/WB bypassing supplies operands to the
next EX instruction, including store data and branch operands. The youngest
matching producer wins; x0 is never a producer. An immediate load consumer
holds IF/ID for one clock and inserts an EX bubble. Default MUL occupies EX
for four clocks, holding younger frontend work for the additional three.
ALU and MUL occupancy are configurable; branches and address calculation
remain one EX clock. The shared execution stage is nonpipelined.

Memory has one MEM-stage clock and uses aligned sparse 32-bit words; locations
are unsigned byte addresses wrapping modulo 2^32 and default to zero. Stores
become visible only at WB. A following load reads after an older store has
committed in that clock. There are no caches, port conflicts, memory protection,
MMIO or external memory agents.

Static sequential fetch predicts conditional branches not taken. Branches,
JAL, and JALR resolve at the EX-to-MEM boundary. Direct JAL targets come from
the label; JALR computes `rs1 + imm`, clears bit 0, and writes `pc + 4` when it
has a destination. Sequential fetch predicts fallthrough; a direct JAL target
is known during fetch, while JALR waits for resolution. The `ret` pseudo uses
`JALR x0,0(ra)` and redirects on the following clock. A redirect clears both younger frontend latches, and
fetch restarts the next clock. A control transfer whose next PC is sequential
needs no redirect. Squashed instructions cannot enter EX or modify state.

Misaligned LW/SW cause a fatal simulator fault, including LW into x0. Older WB
work retires first, younger work is discarded, and architectural PC identifies
the faulting instruction. The UI preserves the final state and displays the
fault. There are no trap CSRs or trap handlers.

Run limits are 100,000 clocks or 10,000 retirements; programs are capped at
1,024 static instructions. Reaching a limit is truncation, not successful
termination. UI timeline cells derive from actual snapshots,
including held frontend stages and squashed dynamic instructions. The engine
never calls the interpreter to obtain execution values or branch outcomes.
