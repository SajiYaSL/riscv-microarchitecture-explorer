import {useLayoutEffect, useRef, useState, type MouseEvent} from 'react';
import {
  completionCandidates,
  measureCharWidth,
  offsetFromPosition,
  positionFromOffset,
  sourceLabels,
  tokenAt,
  tokenHelp,
  type CompletionCandidate,
} from './assemblySupport';
const tokens =
  /(#[^\n]*|;[^\n]*|\b(?:ADD|ADDI|SUB|AND|OR|XOR|SLLI|SLL|SRLI|SRL|SRAI|SRA|SLTU|SLT|LUI|AUIPC|LBU|LB|LHU|LH|SH|SB|MUL|LW|SW|BEQ|BNE|JALR|JAL|NOP)\b|\bx\d+\b|\b\w+:|-?\b(?:0x[\da-f]+|\d+)\b)/gi;
export function AssemblyEditor({
  value,
  onChange,
  activeLines,
  onSelectLine,
  onCursorLineChange,
  selectedLine,
  errorLine,
  errorColumn,
  invalid = false,
  softWrap = false,
}: {
  value: string;
  onChange: (source: string) => void;
  activeLines: Set<number>;
  onSelectLine?: (line: number) => void;
  onCursorLineChange?: (line: number) => void;
  selectedLine?: number;
  errorLine?: number;
  errorColumn?: number;
  invalid?: boolean;
  softWrap?: boolean;
}) {
  const pre = useRef<HTMLPreElement>(null),
    numbers = useRef<HTMLDivElement>(null),
    area = useRef<HTMLTextAreaElement>(null);
  const lines = value.split('\n');
  const [heights, setHeights] = useState<number[]>([]);
  const [help, setHelp] = useState('');
  const [completion, setCompletion] = useState<{
    items: CompletionCandidate[];
    active: number;
    range: {start: number; end: number};
  } | null>(null);
  useLayoutEffect(() => {
    let active = true;
    const measure = () => {
      if (pre.current && active)
        setHeights([...pre.current.children].map(element => element.getBoundingClientRect().height));
    };
    const observer = new ResizeObserver(measure);
    if (pre.current) observer.observe(pre.current);
    measure();
    void document.fonts.ready.then(measure);
    return () => {
      active = false;
      observer.disconnect();
    };
  }, [value, softWrap]);
  const visualLines = softWrap && heights.length ? heights.reduce((sum, height) => sum + height / 26, 0) : lines.length;
  const showHelp = (row: number, column: number) => setHelp(tokenHelp(lines[row] ?? '', column, value));
  const openCompletion = (row: number, column: number) => {
    const items = completionCandidates(value, row, column);
    const lineStart = value.slice(0, offsetFromPosition(value, row, 0)).length;
    const token = tokenAt(lines[row] ?? '', column);
    setCompletion({
      items,
      active: 0,
      range: {start: lineStart + (token?.start ?? column), end: lineStart + (token?.end ?? column)},
    });
  };
  const chooseCandidate = (candidate: CompletionCandidate) => {
    if (!completion) return;
    const {start, end} = completion.range;
    const next = value.slice(0, start) + candidate.text + value.slice(end);
    onChange(next);
    setCompletion(null);
    requestAnimationFrame(() => {
      const target = area.current;
      if (target) target.setSelectionRange(start + candidate.text.length, start + candidate.text.length);
    });
  };
  const mousePosition = (event: MouseEvent<HTMLTextAreaElement>) => {
    const target = event.currentTarget,
      rect = target.getBoundingClientRect(),
      style = getComputedStyle(target);
    const charWidth = measureCharWidth(target);
    return {
      row: Math.max(0, Math.floor((event.clientY - rect.top + target.scrollTop - parseFloat(style.paddingTop)) / 26)),
      column: Math.max(
        0,
        Math.floor((event.clientX - rect.left + target.scrollLeft - parseFloat(style.paddingLeft)) / charWidth),
      ),
    };
  };
  const jumpToLabel = (row: number, column: number) => {
    const token = tokenAt(lines[row] ?? '', column);
    if (!token) return;
    const definition = sourceLabels(value).get(token.text);
    if (!definition) return;
    const offset = offsetFromPosition(value, definition.line - 1, definition.column - 1);
    const target = area.current;
    if (target) {
      target.focus();
      target.setSelectionRange(offset, offset + token.text.length);
      target.scrollTop = Math.max(0, (definition.line - 1) * 26 - target.clientHeight / 2);
    }
  };
  return (
    <div
      className="assembly-editor"
      data-wrap={softWrap}
      style={{height: Math.min(16, Math.max(6, visualLines)) * 26 + 32}}
    >
      <div className="editor-gutter" ref={numbers}>
        {lines.map((_, index) => (
          <button
            type="button"
            key={index}
            style={{height: softWrap ? (heights[index] ?? 26) : 26}}
            className={`${activeLines.has(index + 1) ? 'executing-line' : ''} ${selectedLine === index + 1 ? 'selected-line' : ''} ${errorLine === index + 1 ? 'error-line' : ''}`}
            aria-label={`Inspect source line ${index + 1}`}
            title={`Inspect line ${index + 1}`}
            onClick={() => onSelectLine?.(index + 1)}
          >
            {index + 1}
          </button>
        ))}
      </div>
      <div className="code-layer">
        <pre ref={pre} aria-hidden="true">
          {lines.map((line, index) => (
            <div
              key={index}
              className={`${activeLines.has(index + 1) ? 'executing-line' : ''} ${selectedLine === index + 1 ? 'selected-line' : ''} ${errorLine === index + 1 ? 'error-line' : ''}`}
            >
              {line.split(tokens).map((part, position, parts) => {
                const start = parts.slice(0, position).join('').length;
                const syntax = /^[#;]/.test(part)
                  ? 'comment'
                  : /^[a-z_]\w*:$/i.test(part)
                    ? 'label'
                    : /^x\d+$/i.test(part)
                      ? 'register'
                      : /^-?(?:0x[\da-f]+|\d+)$/i.test(part)
                        ? 'number'
                        : /^(ADD|ADDI|SUB|AND|OR|XOR|SLLI|SLL|SRLI|SRL|SRAI|SRA|SLTU|SLT|LUI|AUIPC|LBU|LB|LHU|LH|SH|SB|MUL|LW|SW|BEQ|BNE|JALR|JAL|NOP)$/i.test(
                              part,
                            )
                          ? 'opcode'
                          : '';
                const marked =
                  errorLine === index + 1 &&
                  errorColumn !== undefined &&
                  errorColumn >= start + 1 &&
                  errorColumn <= start + part.length;
                return (
                  <span className={`${syntax}${marked ? ' error-token' : ''}`} key={position}>
                    {part}
                  </span>
                );
              })}
              {!line ? '\u200b' : ''}
            </div>
          ))}
        </pre>
        <textarea
          ref={area}
          aria-label="RISC-V assembly code"
          aria-invalid={invalid || !!errorLine}
          aria-describedby={invalid || errorLine ? 'assembly-error' : 'assembly-status'}
          aria-haspopup={completion ? 'listbox' : undefined}
          aria-controls={completion ? 'assembly-completions' : undefined}
          aria-activedescendant={completion ? `completion-${completion.active}` : undefined}
          spellCheck={false}
          autoCapitalize="off"
          autoCorrect="off"
          wrap={softWrap ? 'soft' : 'off'}
          value={value}
          onChange={event => {
            onChange(event.target.value);
            setCompletion(null);
          }}
          onSelect={event => {
            const position = positionFromOffset(event.currentTarget.value, event.currentTarget.selectionStart);
            onCursorLineChange?.(position.row + 1);
            showHelp(position.row, position.column);
          }}
          onMouseMove={event => {
            if (softWrap) return;
            const position = mousePosition(event);
            showHelp(position.row, position.column);
          }}
          onMouseLeave={() => setHelp('')}
          onClick={event => {
            if (!event.ctrlKey && !event.metaKey) return;
            const position = mousePosition(event);
            jumpToLabel(position.row, position.column);
          }}
          onKeyDown={event => {
            if (event.ctrlKey && event.code === 'Space') {
              event.preventDefault();
              const position = positionFromOffset(value, event.currentTarget.selectionStart);
              openCompletion(position.row, position.column);
              return;
            }
            if (event.ctrlKey && event.key === 'Enter') {
              event.preventDefault();
              const position = positionFromOffset(value, event.currentTarget.selectionStart);
              jumpToLabel(position.row, position.column);
              return;
            }
            if (!completion) return;
            if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
              event.preventDefault();
              setCompletion({
                ...completion,
                active:
                  (completion.active + (event.key === 'ArrowDown' ? 1 : completion.items.length - 1)) %
                  completion.items.length,
              });
            } else if (event.key === 'Enter' || event.key === 'Tab') {
              event.preventDefault();
              chooseCandidate(completion.items[completion.active]);
            } else if (event.key === 'Escape') setCompletion(null);
          }}
          onBlur={() => setCompletion(null)}
          onScroll={event => {
            setCompletion(null);
            if (pre.current) {
              pre.current.scrollTop = event.currentTarget.scrollTop;
              pre.current.scrollLeft = event.currentTarget.scrollLeft;
            }
            if (numbers.current) numbers.current.scrollTop = event.currentTarget.scrollTop;
          }}
        />
        {completion && (
          <ul
            id="assembly-completions"
            className="assembly-completions"
            role="listbox"
            aria-label="Assembly completions"
          >
            {completion.items.map((item, index) => (
              <li
                key={item.text}
                id={`completion-${index}`}
                role="option"
                aria-selected={index === completion.active}
                className={index === completion.active ? 'active' : ''}
                onMouseDown={event => {
                  event.preventDefault();
                  chooseCandidate(item);
                }}
              >
                <span>{item.text}</span>
                <small>{item.help}</small>
              </li>
            ))}
          </ul>
        )}
      </div>
      {help && (
        <div className="assembly-help" role="status">
          {help}
        </div>
      )}
    </div>
  );
}
