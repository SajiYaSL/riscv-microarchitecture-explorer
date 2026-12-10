import {useMemo, useState} from 'react';
import type {Simulation} from '../../engine/simulator';
import {Panel} from '../../components/architecture/shared';
import {Button} from '../../components/ui/Button';
import {instructionLatencies} from './metrics';

const pageSize = 12;
export function InstructionLatencyPanel({sim}: {sim: Simulation}) {
  const rows = useMemo(
    () => [...instructionLatencies(sim)].sort((a, b) => b.latency - a.latency || a.id - b.id),
    [sim],
  );
  const [page, setPage] = useState(0);
  const pages = Math.max(1, Math.ceil(rows.length / pageSize)),
    safePage = Math.min(page, pages - 1),
    visible = rows.slice(safePage * pageSize, (safePage + 1) * pageSize);
  const longest = rows[0];
  return (
    <Panel
      title="Instruction latency"
      detail={<span className="pill">{rows.length} dynamic instructions</span>}
      className="latency-panel"
    >
      <p className="chart-summary">
        Lifecycle clocks run from first fetch to retirement, squash, or fault. These intervals overlap, and stall clocks
        are the subset spent waiting on a hazard or shared resource.
      </p>
      {longest && (
        <p className="latency-longest">
          Longest lifecycle: <strong>I{longest.id + 1}</strong> {longest.text} · {longest.latency} clocks ·{' '}
          {longest.stalls} stall clocks
        </p>
      )}
      <div className="table-wrap">
        <table>
          <caption className="sr-only">Instruction latency data</caption>
          <thead>
            <tr>
              <th scope="col">Instruction</th>
              <th scope="col">Source</th>
              <th scope="col">First</th>
              <th scope="col">End</th>
              <th scope="col">Lifecycle</th>
              <th scope="col">Stalls</th>
              <th scope="col">Outcome</th>
            </tr>
          </thead>
          <tbody>
            {visible.map(row => (
              <tr key={row.id}>
                <td className="mono">I{row.id + 1}</td>
                <td className="mono">{row.text}</td>
                <td>{row.first ?? '—'}</td>
                <td>{row.end ?? '—'}</td>
                <td>
                  <strong>{row.latency}</strong> clocks
                </td>
                <td>{row.stalls}</td>
                <td>
                  <span
                    className={`pill ${row.outcome === 'retired' ? 'good' : row.outcome === 'active' ? 'blue' : 'amber'}`}
                  >
                    {row.outcome}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {pages > 1 && (
        <div className="table-pagination">
          <Button variant="ghost" disabled={!safePage} onClick={() => setPage(safePage - 1)}>
            Previous instructions
          </Button>
          <span>
            {safePage + 1} / {pages}
          </span>
          <Button variant="ghost" disabled={safePage === pages - 1} onClick={() => setPage(safePage + 1)}>
            Next instructions
          </Button>
        </div>
      )}
    </Panel>
  );
}
