import {useState} from 'react';
import {ArrowRight, Pin, Trash2} from 'lucide-react';
import {useSimulation} from '../../state/SimulationContext';
import {experimentsStore, useExperiments, pinRun} from '../../state/experimentsStore';
import {notify} from '../../state/uiStore';
import {runSummary} from '../experiments/export';
import {breakdownFromSummary} from './metrics';
import {Button} from '../../components/ui/Button';
import {Panel} from '../../components/architecture/shared';
export function PinnedRuns() {
  const model = useSimulation();
  const {runs} = useExperiments();
  const [name, setName] = useState(''),
    [a, setA] = useState(''),
    [b, setB] = useState('');
  const first = runs.find(run => run.id === a) ?? runs[1] ?? runs[0],
    second = runs.find(run => run.id === b) ?? runs[0],
    firstBreakdown = first ? breakdownFromSummary(first.metrics) : null,
    secondBreakdown = second ? breakdownFromSummary(second.metrics) : null;
  const delta = (after: number, before: number) =>
    before
      ? `${after - before >= 0 ? '+' : ''}${((100 * (after - before)) / before).toFixed(1)}%`
      : after === 0
        ? '0%'
        : '—';
  return (
    <Panel title="Keep a result. Try another idea." detail="Up to 5 pinned runs · full bounded results">
      <form
        className="pin-run-form"
        onSubmit={event => {
          event.preventDefault();
          try {
            pinRun(
              name || `Run ${runs.length + 1} · ${model.mode === 'ooo' ? 'OoO' : 'in-order'}`,
              model,
              runSummary(model.sim),
            );
            setName('');
            notify('Run pinned. Change the configuration to compare another.');
          } catch (error) {
            notify((error as Error).message);
          }
        }}
      >
        <label>
          Run name
          <input
            type="text"
            maxLength={60}
            placeholder={`Run ${runs.length + 1}`}
            value={name}
            onChange={event => setName(event.target.value)}
          />
        </label>
        <Button type="submit">
          <Pin />
          Pin this run
        </Button>
      </form>
      {runs.length ? (
        <>
          <div className="pinned-run-list">
            {runs.map(run => (
              <div key={run.id}>
                <span className="pin-symbol">
                  <Pin size={16} />
                </span>
                <div>
                  <strong>{run.name}</strong>
                  <span>
                    {run.metrics.architecture === 'ooo' ? 'Out-of-order' : 'In-order'} · {run.metrics.cycles} cycles ·
                    IPC {run.metrics.ipc.toFixed(2)}
                    {run.metrics.fault ? ' · fault' : run.metrics.truncated ? ' · incomplete' : ''}
                  </span>
                </div>
                <Button
                  variant="ghost"
                  className="icon-button"
                  aria-label={`Remove pinned run ${run.name}`}
                  onClick={() => experimentsStore.set(state => ({runs: state.runs.filter(item => item.id !== run.id)}))}
                >
                  <Trash2 />
                </Button>
              </div>
            ))}
          </div>
          {runs.length >= 2 && first && second && (
            <div className="pinned-comparison">
              <div className="pinned-selectors">
                <label>
                  Baseline
                  <select aria-label="Baseline run" value={first.id} onChange={event => setA(event.target.value)}>
                    {runs.map(run => (
                      <option key={run.id} value={run.id}>
                        {run.name}
                      </option>
                    ))}
                  </select>
                </label>
                <ArrowRight size={20} />
                <label>
                  Compare with
                  <select aria-label="Comparison run" value={second.id} onChange={event => setB(event.target.value)}>
                    {runs.map(run => (
                      <option key={run.id} value={run.id}>
                        {run.name}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <div className="pinned-deltas">
                <div>
                  <span>Cycles</span>
                  <strong>
                    {first.metrics.cycles} → {second.metrics.cycles}
                  </strong>
                  <span className="pill">{delta(second.metrics.cycles, first.metrics.cycles)}</span>
                </div>
                <div>
                  <span>IPC</span>
                  <strong>
                    {first.metrics.ipc.toFixed(2)} → {second.metrics.ipc.toFixed(2)}
                  </strong>
                  <span className="pill blue">{delta(second.metrics.ipc, first.metrics.ipc)}</span>
                </div>
                <div>
                  <span>Stall clocks</span>
                  <strong>
                    {first.metrics.stalls} → {second.metrics.stalls}
                  </strong>
                  <span className="pill">{delta(second.metrics.stalls, first.metrics.stalls)}</span>
                </div>
              </div>
              {firstBreakdown && secondBreakdown && (
                <div className="pinned-breakdown">
                  <div className="pinned-breakdown-title">Cycle breakdown</div>
                  <div className="pinned-breakdown-grid">
                    {[
                      {label: 'Fill / drain', key: 'fillDrain' as const},
                      {
                        label: second.metrics.architecture === 'ooo' ? 'Frontend stall' : 'Interlock',
                        key: 'interlock' as const,
                      },
                      {label: 'Recovery', key: 'recovery' as const},
                      {label: 'Retirement', key: 'execution' as const},
                    ].map(row => (
                      <div key={row.key}>
                        <span>{row.label}</span>
                        <strong>
                          {firstBreakdown[row.key]} → {secondBreakdown[row.key]}
                        </strong>
                        <span className="pill">{delta(secondBreakdown[row.key], firstBreakdown[row.key])}</span>
                      </div>
                    ))}
                  </div>
                  <div className="pinned-breakdown-title">Unit busy clocks</div>
                  <div className="pinned-breakdown-grid">
                    {(['ALU', 'MUL', 'MEM', 'BR'] as const).map(unit => (
                      <div key={unit}>
                        <span>{unit}</span>
                        <strong>
                          {firstBreakdown.unitBusy[unit]} → {secondBreakdown.unitBusy[unit]}
                        </strong>
                        <span className="pill blue">
                          {delta(secondBreakdown.unitBusy[unit], firstBreakdown.unitBusy[unit])}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
              {first.workspace.loadedSource !== second.workspace.loadedSource && (
                <p className="model-note">
                  These runs use different source programs. The comparison includes those code changes.
                </p>
              )}
              {(first.metrics.fault || second.metrics.fault || first.metrics.truncated || second.metrics.truncated) && (
                <p className="model-note">
                  At least one run ended in a fault or safety limit. These deltas compare bounded results, not two
                  successful completions.
                </p>
              )}
            </div>
          )}
        </>
      ) : (
        <div className="empty-state">
          <Pin size={26} />
          <p>Pin your first run, adjust the machine, and compare what changed.</p>
        </div>
      )}
    </Panel>
  );
}
