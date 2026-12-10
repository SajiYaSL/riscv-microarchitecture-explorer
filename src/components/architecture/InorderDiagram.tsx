import {memo, useId, useState} from 'react';
import type {Snapshot} from '../../cpu/inorder/engine';
import {useUI} from '../../state/uiStore';
import {Panel, hex} from './shared';
import {DiagramNode, StageLegend} from './DiagramNode';
import {InstructionTokens} from './InstructionTokens';
const stages = ['IF', 'ID', 'EX', 'MEM', 'WB'] as const;
const names = ['Instruction fetch', 'Decode', 'Execute', 'Memory', 'Writeback'];
const phases = ['fetch', 'decode', 'execute', 'memory', 'retire'];
export const InorderDiagram = memo(function InorderDiagram({
  s,
  onSelect,
}: {
  s: Snapshot;
  onSelect: (id: number) => void;
}) {
  const [inspect, setInspect] = useState<(typeof stages)[number]>('EX');
  const {selected} = useUI();
  const marker = `in-${useId().replaceAll(':', '')}`;
  const forwarding = s.events.filter(event => event.kind === 'forward'),
    flushed = s.events.some(event => event.kind === 'flush'),
    stalled = s.events.some(event => event.kind === 'stall');
  const entry = s.stages[inspect];
  return (
    <Panel
      title="Five-stage pipeline"
      detail={
        <span className={`pill ${flushed ? 'bad' : stalled ? 'amber' : 'good'}`}>
          {flushed ? 'Redirect' : stalled ? 'Interlock' : 'Snapshot'} · cycle {s.cycle}
        </span>
      }
    >
      <div className="diagram-scroll">
        <svg
          viewBox="0 0 1040 340"
          className="architecture-diagram inorder-diagram"
          role="application"
          aria-label="Five-stage RISC-V pipeline diagram"
          aria-describedby={`${marker}-desc`}
        >
          <title id={`${marker}-title`}>Five-stage RISC-V in-order pipeline with forwarding and branch recovery</title>
          <desc id={`${marker}-desc`}>
            Instructions move in program order through fetch, decode, execute, memory, and writeback stages. Bypass
            paths supply available results from EX/MEM and MEM/WB to the execute stage. A branch redirect discards
            younger work in IF and ID stages. Each stage is selectable to inspect its latch contents including
            instruction, registers, and result values. Current cycle: {s.cycle}.{' '}
            {flushed ? 'Branch redirect active.' : stalled ? 'Pipeline interlock active.' : 'Normal execution.'}
          </desc>
          <defs>
            <marker id={marker} markerWidth="8" markerHeight="8" refX="6" refY="3" orient="auto">
              <path d="M0,0 L0,6 L6,3 z" fill="var(--border-strong)" />
            </marker>
          </defs>
          <path
            d="M928,86 V20 H520 V86"
            fill="none"
            stroke={forwarding.some(event => event.message.includes('MEM/WB')) ? 'var(--warning)' : 'var(--border)'}
            markerEnd={`url(#${marker})`}
          />
          <text x="760" y="15" textAnchor="middle" fill="var(--text-3)" fontSize={13}>
            MEM/WB → EX bypass
          </text>
          <path
            d="M724,86 V56 H520 V86"
            fill="none"
            stroke={forwarding.some(event => event.message.includes('EX/MEM')) ? 'var(--warning)' : 'var(--border)'}
            markerEnd={`url(#${marker})`}
          />
          <text x="628" y="50" textAnchor="middle" fill="var(--text-3)" fontSize={13}>
            EX/MEM → EX bypass
          </text>
          {stages.map((stage, index) => {
            const x = 24 + index * 204,
              current = s.stages[stage];
            return (
              <g key={stage}>
                {index < 4 && (
                  <path d={`M${x + 176},156 H${x + 204}`} className="diagram-wire" markerEnd={`url(#${marker})`} />
                )}
                <DiagramNode
                  x={x}
                  y={88}
                  width={176}
                  height={136}
                  label={stage}
                  phase={phases[index]}
                  value={current?.ins.op ?? 'Bubble'}
                  detail={current ? `I${current.id + 1} · ${hex(current.ins.pc)}` : 'No valid instruction'}
                  active={inspect === stage}
                  selected={current?.id === selected}
                  description={names[index]}
                  onClick={() => {
                    setInspect(stage);
                    if (current) onSelect(current.id);
                  }}
                />
                <text x={x + 88} y={249} textAnchor="middle" fontSize={13} fill="var(--text-3)">
                  {names[index]}
                </text>
              </g>
            );
          })}
          <InstructionTokens
            tokens={stages.flatMap((stage, index) => {
              const e = s.stages[stage];
              return e ? [{id: e.id, x: 40 + index * 204, y: 194, phase: phases[index]}] : [];
            })}
          />
          <path
            d="M520,264 V294 H112 V264"
            fill="none"
            stroke={flushed ? 'var(--danger)' : 'var(--border)'}
            strokeDasharray="5 5"
            markerEnd={`url(#${marker})`}
          />
          <text x="320" y="322" textAnchor="middle" fill={flushed ? 'var(--danger)' : 'var(--text-3)'} fontSize={13}>
            {flushed ? 'Redirect · younger IF / ID work discarded' : 'Branch resolution → frontend redirect'}
          </text>
        </svg>
      </div>
      <StageLegend
        phases={stages.map((stage, index) => ({phase: phases[index], label: `${stage} · ${names[index]}`}))}
      />
      <div className="component-inspector">
        <div className="component-inspector-title">
          <b>{inspect} latch</b>
          <span className="muted-text">{names[stages.indexOf(inspect)]}</span>
        </div>
        <p>{entry?.ins.text ?? 'Bubble — this latch has no valid instruction.'}</p>
        {entry && (
          <div className="latch-details">
            <span>
              Program counter<b>{hex(entry.ins.pc)}</b>
            </span>
            <span>
              Sources
              <b>
                {entry.ins.rs1 === undefined ? '—' : `x${entry.ins.rs1}`} /{' '}
                {entry.ins.rs2 === undefined ? '—' : `x${entry.ins.rs2}`}
              </b>
            </span>
            <span>
              Destination<b>{entry.ins.rd === undefined ? '—' : `x${entry.ins.rd}`}</b>
            </span>
            <span>
              Result<b>{entry.value === undefined ? 'Pending' : hex(entry.value)}</b>
            </span>
            <span>
              Memory address<b>{entry.addr === undefined ? '—' : hex(entry.addr)}</b>
            </span>
            <span>
              Store data<b>{entry.store === undefined ? '—' : hex(entry.store)}</b>
            </span>
            <span>
              EX clocks left<b>{entry.remaining}</b>
            </span>
            <span>
              Resolved next PC<b>{inspect === 'IF' || inspect === 'ID' ? 'Unresolved' : hex(entry.nextPC)}</b>
            </span>
          </div>
        )}
        <div className="diagram-state-line">
          <span>
            Fetch PC <code>{hex(s.fetchPC)}</code>
          </span>
          <span>{s.stalls} interlock clocks</span>
          <span>{s.squashed} squashed</span>
        </div>
      </div>
    </Panel>
  );
});
