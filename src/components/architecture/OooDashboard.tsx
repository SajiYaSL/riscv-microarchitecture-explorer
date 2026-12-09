import {useState} from 'react';
import {ListTree} from 'lucide-react';
import {waitingReason, type OooSnapshot} from '../../cpu/ooo/engine';
import {useUI, selectInstruction} from '../../state/uiStore';
import {RegisterMappingTable} from './RegisterMappingTable';
import {Panel, hex} from './shared';
import {GlossaryTerm} from '../../features/learn/GlossaryTerm';
import {Tabs} from '../ui/Tabs';
import {EmptyState} from '../ui/Feedback';
export {OooDiagram} from './OooDiagram';

export function RobViewer({s, onSelect}: {s: OooSnapshot; onSelect: (id: number) => void}) {
  const {selected} = useUI();
  return (
    <Panel title="Reorder buffer" detail={`${s.rob.length} in flight · oldest at head`}>
      <p className="inspector-note">
        The <GlossaryTerm term="ROB" /> preserves instruction age. A completed head entry retires next.
      </p>
      <div className="table-wrap">
        <table>
          <caption className="sr-only">Reorder buffer in instruction age order</caption>
          <thead>
            <tr>
              {['Age / entry', 'PC', 'Instruction', 'Destination', 'Status', 'Can retire'].map(label => (
                <th scope="col" key={label}>
                  {label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {s.rob.map((entry, index) => (
              <tr
                key={entry.id}
                aria-selected={entry.id === selected}
                className={`${index === 0 ? 'rob-head' : ''} ${entry.id === selected ? 'selected-row' : ''}`}
              >
                <td>
                  <button
                    className="text-button mono"
                    aria-label={`Inspect instruction I${entry.id + 1}: ${entry.ins.text}`}
                    aria-pressed={entry.id === selected}
                    onClick={() => onSelect(entry.id)}
                  >
                    {index === 0 && <span className="pill good">Head</span>} I{entry.id + 1}
                  </button>
                </td>
                <td className="mono">{hex(entry.ins.pc)}</td>
                <td className="mono">{entry.ins.text}</td>
                <td>{entry.ins.rd ? `x${entry.ins.rd} → p${entry.dst}` : '—'}</td>
                <td>
                  <span
                    className={`pill ${entry.fault ? 'bad' : entry.status === 'complete' ? 'good' : entry.status === 'executing' ? 'blue' : 'amber'}`}
                  >
                    {entry.fault ? 'Fault pending' : entry.status}
                  </span>
                </td>
                <td>
                  {index === 0 && entry.status === 'complete'
                    ? entry.fault
                      ? 'Fatal fault'
                      : 'Next clock'
                    : 'Waiting'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!s.rob.length && (
        <EmptyState
          title="Ready for the first instruction."
          description="Advance a cycle to follow instructions into the reorder buffer."
          icon={<ListTree size={28} />}
        />
      )}
    </Panel>
  );
}
const operand = (s: OooSnapshot, physical: number) =>
  `p${physical} ${s.physical[physical].ready ? `= ${s.physical[physical].value}` : '· waiting'}`;
export function SchedulingViewer({s, onSelect}: {s: OooSnapshot; onSelect: (id: number) => void}) {
  const {selected} = useUI();
  const waiting = s.rob.filter(entry => ['renamed', 'waiting', 'executing'].includes(entry.status));
  return (
    <Panel title="Issue queue & execution" subtitle="Oldest ready first · one operation per execution unit">
      <div className="table-wrap">
        <table>
          <caption className="sr-only">Source readiness and execution status</caption>
          <thead>
            <tr>
              {['Instruction', 'Source A', 'Source B', 'Unit', 'Status / reason'].map(label => (
                <th key={label} scope="col">
                  {label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {waiting.map(entry => (
              <tr
                key={entry.id}
                aria-selected={entry.id === selected}
                className={entry.id === selected ? 'selected-row' : ''}
              >
                <td>
                  <button
                    className="text-button mono"
                    aria-pressed={selected === entry.id}
                    onClick={() => onSelect(entry.id)}
                  >
                    I{entry.id + 1} · {entry.ins.text}
                  </button>
                </td>
                <td className={s.physical[entry.src1].ready ? 'ready-value' : 'pending-value'}>
                  {operand(s, entry.src1)}
                </td>
                <td className={s.physical[entry.src2].ready ? 'ready-value' : 'pending-value'}>
                  {operand(s, entry.src2)}
                </td>
                <td>
                  <span className="pill">{entry.unit}</span>
                </td>
                <td className="reason-cell">
                  {entry.status === 'executing'
                    ? `Executing · ${entry.remaining} ${entry.remaining === 1 ? 'clock' : 'clocks'} left`
                    : entry.status === 'renamed'
                      ? 'Waiting for dispatch'
                      : waitingReason(s, entry)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!waiting.length && (
        <EmptyState
          title="No work waiting here."
          description="Step through the program to watch source tags become ready."
        />
      )}
    </Panel>
  );
}
export function RenameViewer({s}: {s: OooSnapshot}) {
  const [tab, setTab] = useState<'rat' | 'physical'>('rat');
  return (
    <Panel title="Register renaming" detail={`${s.freeList.length} physical registers free`}>
      <p className="inspector-note">
        The <GlossaryTerm term="RAT" /> is speculative. Committed mappings change at retirement; the{' '}
        <GlossaryTerm term="PRF" /> holds values and readiness.
      </p>
      <Tabs
        label="Register mappings"
        value={tab}
        onChange={setTab}
        options={[
          {id: 'rat', label: 'Alias table (RAT)'},
          {id: 'physical', label: 'Physical file'},
        ]}
      >
        <RegisterMappingTable s={s} tab={tab} />
      </Tabs>
    </Panel>
  );
}
export function MemoryQueue({s}: {s: OooSnapshot}) {
  const entries = s.rob.filter(entry => entry.unit === 'MEM');
  const {selected} = useUI();
  return (
    <Panel title="Load / store queue" subtitle="Conservative memory ordering">
      <p className="inspector-note">
        Every load and store waits for older memory operations to retire. Stores update memory at retirement. This model
        does not speculate on addresses.
      </p>
      <div className="table-wrap">
        <table>
          <caption className="sr-only">Pending load and store instructions</caption>
          <thead>
            <tr>
              {['Age / instruction', 'Operation', 'Address', 'Data', 'Status'].map(label => (
                <th scope="col" key={label}>
                  {label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {entries.map(entry => (
              <tr
                key={entry.id}
                aria-selected={selected === entry.id}
                className={selected === entry.id ? 'selected-row' : ''}
              >
                <td>
                  <button
                    className="text-button mono"
                    aria-pressed={selected === entry.id}
                    onClick={() => selectInstruction(entry.id)}
                  >
                    I{entry.id + 1} · {entry.ins.text}
                  </button>
                </td>
                <td>{entry.ins.op}</td>
                <td className="mono">{entry.addr === undefined ? 'Unresolved' : hex(entry.addr)}</td>
                <td>{entry.store ?? entry.value ?? 'Pending'}</td>
                <td>
                  <span className="pill">{entry.status}</span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!entries.length && (
        <EmptyState
          title="No memory operations in flight."
          description="Try the Memory Dependencies example to follow loads and stores."
        />
      )}
    </Panel>
  );
}
