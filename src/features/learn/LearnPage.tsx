import {useEffect, useState} from 'react';
import {ArrowLeft, ArrowRight, BookOpen, CheckCircle2, Clock3, Search} from 'lucide-react';
import {useRoute} from '../../app/router';
import {useSettings} from '../../state/settingsStore';
import {LessonDetail} from './LessonDetail';
import type {ExampleName} from '../../engine/programs';
import type {Lesson, GlossaryTerm, AssemblyReferenceEntry} from './data/types';

export default function LearnPage() {
  const route = useRoute();
  const {completedLessons} = useSettings();
  const [query, setQuery] = useState(''),
    [difficulty, setDifficulty] = useState('All levels'),
    [referenceQuery, setReferenceQuery] = useState('');
  const [lessons, setLessons] = useState<Lesson[]>([]);
  const [glossary, setGlossary] = useState<GlossaryTerm[]>([]);
  const [assemblyRef, setAssemblyRef] = useState<AssemblyReferenceEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function loadData() {
      try {
        setLoading(true);
        const [lessonsRes, glossaryRes, assemblyRefRes] = await Promise.all([
          fetch('/learn-data/lessons.json').then(r => r.json()),
          fetch('/learn-data/glossary.json').then(r => r.json()),
          fetch('/learn-data/assembly-reference.json').then(r => r.json()),
        ]);
        setLessons(lessonsRes);
        setGlossary(glossaryRes);
        setAssemblyRef(assemblyRefRes);
      } catch (e) {
        setError('Failed to load lesson data');
        console.error(e);
      } finally {
        setLoading(false);
      }
    }
    loadData();
  }, []);

  if (loading) {
    return (
      <div className="page-heading">
        <div className="loading-spinner" aria-label="Loading lessons…" />
      </div>
    );
  }
  if (error) {
    return (
      <div className="empty-state">
        <h2>Failed to load lessons</h2>
        <p>{error}</p>
      </div>
    );
  }
  if (route.lessonId === 'glossary') return <Glossary glossary={glossary} />;
  if (route.lessonId) {
    const lesson = lessons.find(item => item.id === route.lessonId);
    return lesson ? (
      <LessonDetail key={lesson.id} lesson={lesson as Lesson & {example: ExampleName}} />
    ) : (
      <div className="empty-state">
        <h1>We haven’t written that lesson yet.</h1>
        <a href="#/learn">Browse all lessons</a>
      </div>
    );
  }
  const completed = lessons.filter(lesson => completedLessons.includes(lesson.id)).length;
  const filtered = lessons.filter(
    lesson =>
      `${lesson.title} ${lesson.description}`.toLowerCase().includes(query.toLowerCase()) &&
      (difficulty === 'All levels' || lesson.difficulty === difficulty),
  );
  return (
    <>
      <div className="page-heading">
        <div>
          <div className="page-kicker">
            <BookOpen size={15} />
            Build an intuition for the invisible.
          </div>
          <h1>
            Learning center<span className="title-dot">.</span>
          </h1>
          <p>Short lessons. Real experiments. A clearer understanding of every cycle.</p>
        </div>
        <a className="button button-secondary" href="#/learn/glossary">
          Explore the glossary
          <ArrowRight size={16} />
        </a>
      </div>
      <div className="learning-progress">
        <div>
          <span className="learning-progress-icon">
            <BookOpen size={23} />
          </span>
          <div>
            <strong>{completed ? 'You’re making connections.' : 'Every expert starts somewhere.'}</strong>
            <span>
              {completed} of {lessons.length} lessons complete · progress saved on this device
            </span>
          </div>
        </div>
        <progress value={completed} max={lessons.length} aria-label="Completed lessons" />
      </div>
      <div className="learning-filters">
        <label className="search-field">
          <Search size={18} />
          <input
            type="search"
            aria-label="Search lessons"
            placeholder="Find something to understand…"
            value={query}
            onChange={event => setQuery(event.target.value)}
          />
        </label>
        <select aria-label="Lesson difficulty" value={difficulty} onChange={event => setDifficulty(event.target.value)}>
          {['All levels', 'Beginner', 'Intermediate', 'Advanced'].map(level => (
            <option key={level}>{level}</option>
          ))}
        </select>
      </div>
      <div className="lesson-grid">
        {filtered.map(lesson => (
          <a href={`#/learn/${lesson.id}`} className="lesson-tile" key={lesson.id}>
            <div className="lesson-tile-top">
              <span className={`lesson-number ${completedLessons.includes(lesson.id) ? 'complete' : ''}`}>
                {completedLessons.includes(lesson.id) ? (
                  <CheckCircle2 size={22} />
                ) : (
                  String(lessons.indexOf(lesson) + 1).padStart(2, '0')
                )}
              </span>
              <span
                className={`pill ${lesson.difficulty === 'Advanced' ? 'purple' : lesson.difficulty === 'Intermediate' ? 'blue' : 'green'}`}
              >
                {lesson.difficulty}
              </span>
            </div>
            <h2>{lesson.title}</h2>
            <p>{lesson.description}</p>
            <div className="lesson-tile-bottom">
              <span>
                <Clock3 size={14} />
                {lesson.minutes} min
              </span>
              <span>
                {completedLessons.includes(lesson.id) ? 'Revisit lesson' : 'Start lesson'}
                <ArrowRight size={15} />
              </span>
            </div>
          </a>
        ))}
      </div>
      {!filtered.length && (
        <div className="empty-state">
          <Search size={30} />
          <h2>No lessons found</h2>
          <p>Try another term or difficulty level.</p>
        </div>
      )}
      <section className="panel assembly-reference">
        <div className="panel-header">
          <h2 className="panel-title">Keep this reference handy.</h2>
          <label className="search-field">
            <Search size={16} />
            <input
              type="search"
              aria-label="Search assembly reference"
              placeholder="Find an instruction"
              value={referenceQuery}
              onChange={event => setReferenceQuery(event.target.value)}
            />
          </label>
        </div>
        <div className="table-wrap">
          <table>
            <caption className="sr-only">Supported assembly instruction reference</caption>
            <thead>
              <tr>
                <th scope="col">Instruction</th>
                <th scope="col">Format</th>
                <th scope="col">What it does</th>
                <th scope="col">Example</th>
              </tr>
            </thead>
            <tbody>
              {assemblyRef
                .filter(row => Object.values(row).join(' ').toLowerCase().includes(referenceQuery.toLowerCase()))
                .map(row => (
                  <tr key={row.instruction}>
                    <th scope="row">{row.instruction}</th>
                    <td className="mono">{row.format}</td>
                    <td>{row.description}</td>
                    <td className="mono">{row.example}</td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
        <p className="inspector-note">
          A teaching subset of RV32, including multiplication. ABI register aliases (<span className="mono">zero</span>,{' '}
          <span className="mono">ra</span>, <span className="mono">sp</span>, <span className="mono">gp</span>,{' '}
          <span className="mono">tp</span>, <span className="mono">t0</span>–<span className="mono">t6</span>,{' '}
          <span className="mono">s0</span>/<span className="mono">fp</span>–<span className="mono">s11</span>, and{' '}
          <span className="mono">a0</span>–<span className="mono">a7</span>) are accepted; pseudo-instructions expand
          before execution. No caches, trap handlers, CSRs, atomics, or compressed instructions.{' '}
          <a href="https://docs.riscv.org/reference/isa/unpriv/rv32.html" target="_blank" rel="noreferrer">
            Public ISA specification ↗
          </a>
        </p>
      </section>
    </>
  );
}
function Glossary({glossary}: {glossary: GlossaryTerm[]}) {
  const [query, setQuery] = useState(() => new URLSearchParams(location.hash.split('?')[1]).get('term') ?? '');
  const filtered = glossary.filter(item =>
    `${item.term} ${item.name} ${item.definition}`.toLowerCase().includes(query.toLowerCase()),
  );
  return (
    <>
      <a className="back-link" href="#/learn">
        <ArrowLeft size={16} />
        Learning center
      </a>
      <div className="page-heading">
        <div>
          <div className="page-kicker">Plain language for processor ideas</div>
          <h1>
            A little less jargon<span className="title-dot">.</span>
          </h1>
          <p>Keep your attention on the idea, not the acronym.</p>
        </div>
      </div>
      <label className="search-field glossary-search">
        <Search size={19} />
        <input
          type="search"
          aria-label="Search glossary"
          placeholder="Search ROB, retirement, forwarding…"
          value={query}
          onChange={event => setQuery(event.target.value)}
        />
      </label>
      <dl className="glossary-grid">
        {filtered.map(item => (
          <div key={item.term} className="panel glossary-card">
            <dt>
              <span className="glossary-acronym">{item.term}</span>
              <strong>{item.name}</strong>
            </dt>
            <dd>{item.definition}</dd>
          </div>
        ))}
      </dl>
      {!filtered.length && (
        <div className="empty-state">
          <h2>No matching terms</h2>
          <p>Try a shorter phrase.</p>
        </div>
      )}
    </>
  );
}
