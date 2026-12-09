import {useEffect, useMemo, useRef} from 'react';
import {ArrowUpRight, Check, Crosshair, Hash, Info, ListTree, Settings2} from 'lucide-react';
import {useSimulation} from '../../state/SimulationContext';
import {uiStore, useUI, type InspectorTab} from '../../state/uiStore';
import {lifecycles, phaseAt} from './lifecycles';
import {stateAt} from '../../engine/simulator';
import {hex} from '../../components/architecture/shared';
import {Tabs} from '../../components/ui/Tabs';
import {Button} from '../../components/ui/Button';
import {Dialog} from '../../components/ui/Dialog';
import {useMediaQuery} from '../../app/useMediaQuery';
import {GlossaryTerm} from '../learn/GlossaryTerm';
import {RegisterInspector} from './RegisterInspector';

export function Inspector({presentation = 'docked'}: {presentation?: 'docked' | 'overlay'}) {
  const base = useSimulation();
  const {selected, inspectorTab, inspectorOpen, memoryAddress, inspectedMode} = useUI();
  const sim = inspectedMode ? base.simulations[inspectedMode] : base.sim;
  const lives = useMemo(() => lifecycles(sim), [sim]);
  const model = {
    ...base,
    sim,
    mode: sim.mode,
    lives,
    current: Math.min(base.current, sim.totalCycles),
    total: sim.totalCycles,
    state: stateAt(sim, base.current),
    previous: stateAt(sim, Math.max(0, base.current - 1)),
  };
  const mobile = useMediaQuery('(max-width:759px)');
  const heading = useRef<HTMLHeadingElement>(null);
  const life = model.lives.find(entry => entry.id === selected);
  useEffect(() => {
    if (selected === null || mobile) return;
    heading.current?.focus({preventScroll: true});
    if (heading.current && heading.current.getBoundingClientRect().top < 0)
      heading.current.scrollIntoView({block: 'nearest'});
  }, [selected, mobile]);
  const content = (
    <div className="inspector-content">
      <div className="inspector-heading">
        <div>
          <Crosshair size={18} />
          <h2 tabIndex={-1} ref={heading}>
            Inspector
          </h2>
        </div>
        <span className="pill">
          <span className="live-dot" />
          Live state
        </span>
      </div>
      <Tabs<InspectorTab>
        label="Inspector"
        value={inspectorTab}
        onChange={inspectorTab => uiStore.set({inspectorTab})}
        options={[
          {id: 'overview', label: 'Overview'},
          {id: 'instruction', label: 'Instruction'},
          {id: 'registers', label: 'Registers'},
          {id: 'memory', label: 'Memory'},
        ]}
      >
        {inspectorTab === 'overview' && (
          <div className="inspector-overview">
            <div className="overview-icon">
              <Info size={23} />
            </div>
            <h3>A window into your CPU.</h3>
            <p>Step through a cycle, then select any instruction or stage to take a closer look.</p>
            <dl className="inspector-facts">
              <div>
                <dt>Architecture</dt>
                <dd>{model.mode === 'ooo' ? 'Out-of-order' : 'In-order'}</dd>
              </div>
              <div>
                <dt>Committed PC</dt>
                <dd>
                  <code>{hex(model.state.pc)}</code>
                </dd>
              </div>
              <div>
                <dt>Instructions retired</dt>
                <dd>{model.state.retired}</dd>
              </div>
              <div>
                <dt>Snapshot</dt>
                <dd>
                  Cycle {model.current} of {model.total}
                </dd>
              </div>
            </dl>
            <div className="inspector-section-title">Machine configuration</div>
            <div className="config-chip-row">
              <span>
                Issue <b>{model.config.issueWidth}</b>
              </span>
              <span>
                <GlossaryTerm term="ROB" /> <b>{model.config.robSize}</b>
              </span>
              <span>
                <GlossaryTerm term="PRF" /> <b>{model.config.physicalRegisters}</b>
              </span>
            </div>
            <Button variant="ghost" onClick={() => uiStore.set({configOpen: true})}>
              <Settings2 />
              Change configuration
              <ArrowUpRight size={14} />
            </Button>
          </div>
        )}
        {inspectorTab === 'instruction' &&
          (life ? (
            <div className="instruction-inspector">
              <div className="instruction-kicker">
                <span className="pill blue">I{life.id + 1}</span>
                <span className="pill">
                  {phaseAt(life, model.current) ||
                    (life.retired !== undefined && model.current > life.retired
                      ? 'Retired'
                      : life.squashed !== undefined && model.current > life.squashed
                        ? 'Squashed'
                        : 'Not fetched')}
                </span>
              </div>
              <h3 className="mono">{life.ins.text}</h3>
              <p>
                Source line {life.ins.line} · <code>{hex(life.ins.pc)}</code>
              </p>
              <dl className="inspector-facts">
                <div>
                  <dt>Destination</dt>
                  <dd>{life.ins.rd !== undefined ? `x${life.ins.rd}` : 'None'}</dd>
                </div>
                <div>
                  <dt>Source registers</dt>
                  <dd>
                    {[life.ins.rs1, life.ins.rs2]
                      .filter(value => value !== undefined)
                      .map(value => `x${value}`)
                      .join(', ') || 'None'}
                  </dd>
                </div>
              </dl>
              <div className="inspector-section-title">
                <ListTree size={15} />
                Instruction journey
              </div>
              <ol className="instruction-journey">
                {Object.entries(life.history)
                  .filter(([clock]) => Number(clock) <= model.current)
                  .slice(-7)
                  .map(([clock, phase]) => (
                    <li key={clock}>
                      <span className={`journey-dot phase-${phase.toLowerCase()}`} />
                      <strong>{phase}</strong>
                      <span>Cycle {clock}</span>
                    </li>
                  ))}
              </ol>
              <p className="inspection-reason">
                {Object.entries(life.reason)
                  .filter(([clock]) => Number(clock) <= model.current)
                  .at(-1)?.[1] ?? 'Advance the clock to follow this instruction.'}
              </p>
            </div>
          ) : (
            <div className="empty-state">
              <Crosshair size={30} />
              <h3>Select an instruction</h3>
              <p>Choose a source line, timeline row, or buffer entry. Its journey will appear here.</p>
            </div>
          ))}
        {inspectorTab === 'registers' && (
          <RegisterInspector
            state={model.state}
            previous={model.previous}
            snapshot={sim.oooSnapshots?.[model.current]}
          />
        )}
        {inspectorTab === 'memory' && (
          <div className="memory-inspector">
            <label className="memory-input">
              View byte address
              <input
                type="number"
                min={0}
                max={4294967292}
                step={4}
                value={memoryAddress}
                onChange={event => {
                  const n = event.currentTarget.valueAsNumber;
                  if (Number.isFinite(n))
                    uiStore.set({memoryAddress: Math.max(0, Math.min(4294967292, Math.floor(n / 4) * 4))});
                }}
              />
            </label>
            <p className="inspector-caption">Aligned words, committed at retirement. Unwritten words contain zero.</p>
            <div className="table-wrap">
              <table>
                <caption className="sr-only">Memory words from address {memoryAddress}</caption>
                <thead>
                  <tr>
                    <th scope="col">Address</th>
                    <th scope="col">Value</th>
                    <th scope="col">Changed</th>
                  </tr>
                </thead>
                <tbody>
                  {Array.from({length: 8}, (_, index) => (memoryAddress + index * 4) >>> 0).map(address => (
                    <tr
                      key={address}
                      className={
                        model.state.memory.get(address) !== model.previous.memory.get(address) ? 'changed-memory' : ''
                      }
                    >
                      <td className="mono">{hex(address)}</td>
                      <td>{model.state.memory.get(address) ?? 0}</td>
                      <td>
                        {model.state.memory.get(address) !== model.previous.memory.get(address) ? (
                          <Check size={15} aria-label="Changed" />
                        ) : (
                          '—'
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </Tabs>
    </div>
  );
  if (mobile || presentation === 'overlay')
    return (
      <>
        {presentation === 'docked' && (
          <Button className="mobile-inspector-trigger" onClick={() => uiStore.set({inspectorOpen: true})}>
            <Crosshair size={17} />
            Open inspector
            <Hash size={14} />
            {selected === null ? 'Live state' : `I${selected + 1}`}
          </Button>
        )}
        <Dialog
          kind={mobile ? 'sheet' : 'drawer'}
          open={inspectorOpen}
          onClose={() => uiStore.set({inspectorOpen: false})}
          title="CPU inspector"
        >
          {content}
        </Dialog>
      </>
    );
  return (
    <aside className="inspector" data-tour="inspector" aria-label="CPU inspector">
      {content}
    </aside>
  );
}
