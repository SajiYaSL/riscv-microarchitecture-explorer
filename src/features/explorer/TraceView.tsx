import {useMemo, useState} from 'react';
import {ArrowDownUp, ChevronLeft, ChevronRight, Search} from 'lucide-react';
import {useSimulation} from '../../state/SimulationContext';
import {selectInstruction, useUI} from '../../state/uiStore';
import {traceRows} from '../experiments/export';
import {Button} from '../../components/ui/Button';
import {hex} from '../../components/architecture/shared';
type Column = 'id' | 'pc' | 'fetch' | 'issue' | 'execute' | 'retire';
export function TraceView() {
  const {sim} = useSimulation();
  const {selected} = useUI();
  const [query, setQuery] = useState(''),
    [status, setStatus] = useState('All instructions'),
    [sort, setSort] = useState<Column>('id'),
    [ascending, setAscending] = useState(true),
    [page, setPage] = useState(0);
  const rows = useMemo(
    () =>
      traceRows(sim)
        .filter(
          row =>
            `${row.instruction} I${row.id} ${hex(row.pc)}`.toLowerCase().includes(query.toLowerCase()) &&
            (status === 'All instructions' ||
              (status === 'Retired' && row.retire !== null) ||
              (status === 'Squashed' && row.squash !== null) ||
              (status === 'Faulted' && row.fault !== null)),
        )
        .sort((a, b) => ((a[sort] ?? Infinity) - (b[sort] ?? Infinity)) * (ascending ? 1 : -1)),
    [sim, query, status, sort, ascending],
  );
  const pageSize = 20,
    maxPage = Math.max(0, Math.ceil(rows.length / pageSize) - 1),
    safePage = Math.min(page, maxPage);
  return (
    <section className="trace-view">
      <div className="trace-toolbar">
        <label className="search-field">
          <Search size={16} />
          <input
            type="search"
            aria-label="Filter instruction trace"
            value={query}
            placeholder="Filter instruction, ID, or PC"
            onChange={event => {
              setQuery(event.target.value);
              setPage(0);
            }}
          />
        </label>
        <select
          aria-label="Filter trace status"
          value={status}
          onChange={event => {
            setStatus(event.target.value);
            setPage(0);
          }}
        >
          {['All instructions', 'Retired', 'Squashed', 'Faulted'].map(value => (
            <option key={value}>{value}</option>
          ))}
        </select>
      </div>
      <p className="inspector-note">Full bounded run · {rows.length} fetched instructions · click a row to inspect</p>
      <div className="table-wrap">
        <table>
          <caption className="sr-only">Sortable full-run instruction trace</caption>
          <thead>
            <tr>
              {(
                [
                  ['id', 'Instruction'],
                  ['pc', 'PC'],
                  ['fetch', 'Fetch'],
                  ['issue', 'Issue'],
                  ['execute', 'Execute'],
                  ['retire', 'Retire'],
                ] as [Column, string][]
              ).map(([column, label]) => (
                <th
                  key={column}
                  scope="col"
                  aria-sort={sort === column ? (ascending ? 'ascending' : 'descending') : 'none'}
                >
                  <button
                    className="text-button"
                    onClick={() => {
                      setSort(column);
                      setAscending(sort === column ? !ascending : true);
                    }}
                  >
                    {label}
                    <ArrowDownUp size={12} />
                  </button>
                </th>
              ))}
              <th scope="col">Outcome</th>
            </tr>
          </thead>
          <tbody>
            {rows.slice(safePage * pageSize, (safePage + 1) * pageSize).map(row => (
              <tr key={row.id} className={selected === row.id - 1 ? 'selected-row' : ''}>
                <td>
                  <button
                    className="text-button mono"
                    aria-pressed={selected === row.id - 1}
                    onClick={() => selectInstruction(row.id - 1)}
                  >
                    I{row.id} · {row.instruction}
                  </button>
                </td>
                <td className="mono">{hex(row.pc)}</td>
                <td>{row.fetch ?? '—'}</td>
                <td>{row.issue ?? '—'}</td>
                <td>{row.execute ?? '—'}</td>
                <td>{row.retire ?? '—'}</td>
                <td>
                  <span
                    className={`pill ${row.fault !== null ? 'bad' : row.squash !== null ? 'amber' : row.retire !== null ? 'good' : ''}`}
                  >
                    {row.fault !== null
                      ? 'Faulted'
                      : row.squash !== null
                        ? 'Squashed'
                        : row.retire !== null
                          ? 'Retired'
                          : 'Unretired'}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!rows.length && <div className="empty-state">No instructions match these filters.</div>}
      <div className="table-pagination">
        <Button variant="ghost" disabled={safePage === 0} onClick={() => setPage(safePage - 1)}>
          <ChevronLeft />
          Previous
        </Button>
        <span>
          {safePage + 1} of {maxPage + 1}
        </span>
        <Button variant="ghost" disabled={safePage >= maxPage} onClick={() => setPage(safePage + 1)}>
          Next
          <ChevronRight />
        </Button>
      </div>
    </section>
  );
}
