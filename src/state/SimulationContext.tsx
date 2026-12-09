import {createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode} from 'react';
import {assemble} from '../engine/assembler';
import {simulate, stateAt, type Mode, type Simulation} from '../engine/simulator';
import {compareArchitecturalState} from '../cpu/verification/compare';
import {useWorkspace, simulationStore, simulationActions} from './simulationStore';
import {uiStore, notify, useUI, selectInstruction} from './uiStore';
import {decodeWorkspace} from './share';
import {settingsStore} from './settingsStore';
import {formatViewHash, type Route} from '../app/router';

function emptySimulation(mode: Mode): Simulation {
  return {
    mode,
    events: [],
    totalCycles: 0,
    retired: 0,
    ipc: 0,
    cpi: 0,
    stalls: 0,
    registers: Array<number>(32).fill(0),
    memory: new Map(),
    instructions: [],
    truncated: false,
  };
}
const EMPTY_SIMULATIONS = {inorder: emptySimulation('inorder'), ooo: emptySimulation('ooo')};

function useDebouncedValue<T>(value: T, delay: number) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value), delay);
    return () => window.clearTimeout(timer);
  }, [value, delay]);
  return debounced;
}

function useSimulationModel(route: Route) {
  const workspace = useWorkspace();
  const {tab: activeTab, selected: activeSelection} = useUI();
  const {loadedSource, code, mode, config, cycle, playing, speed} = workspace;
  const executable = route.view === 'explorer' || route.view === 'performance';
  const program = useMemo(() => (executable ? assemble(loadedSource) : null), [executable, loadedSource]);
  const validationCode = useDebouncedValue(code, 200);
  const validation = useMemo(() => {
    if (validationCode === loadedSource) return '';
    try {
      assemble(validationCode);
      return '';
    } catch (error) {
      return (error as Error).message;
    }
  }, [validationCode, loadedSource]);
  const simulationCache = useRef<{inorder: Simulation; ooo: Simulation} | null>(null);
  const simulations = useMemo(() => {
    if (!executable || !program) return simulationCache.current ?? EMPTY_SIMULATIONS;
    const next = {inorder: simulate(program, 'inorder', config), ooo: simulate(program, 'ooo', config)};
    simulationCache.current = next;
    return next;
  }, [executable, program, config]);
  const sim = simulations[mode];
  const total =
    route.view === 'performance'
      ? Math.max(simulations.inorder.totalCycles, simulations.ooo.totalCycles)
      : sim.totalCycles;
  const current = Math.min(cycle, total),
    selectedClock = Math.min(current, sim.totalCycles);
  const latestModel = useRef({executable, total, sim, mode});
  latestModel.current = {executable, total, sim, mode};
  const state = stateAt(sim, current),
    previous = stateAt(sim, Math.max(0, current - 1));
  const pipeline = sim.snapshots?.[selectedClock],
    ooo = sim.oooSnapshots?.[selectedClock];
  const verification = useMemo(
    () =>
      route.view === 'performance' && program
        ? compareArchitecturalState(program, simulations.inorder, simulations.ooo)
        : null,
    [route.view, program, simulations],
  );
  const events = pipeline?.events ?? ooo?.events ?? [];
  const activeLines = new Set<number>();
  if (code === loadedSource) {
    if (pipeline)
      Object.values(pipeline.stages).forEach(entry => {
        if (entry) activeLines.add(entry.ins.line);
      });
    if (ooo) ooo.rob.filter(entry => entry.status === 'executing').forEach(entry => activeLines.add(entry.ins.line));
  }
  useEffect(() => {
    if (!playing || route.view === 'learn' || route.view === 'missing') return;
    const timer = window.setInterval(() => simulationStore.set(s => ({cycle: Math.min(total, s.cycle + 1)})), speed);
    return () => window.clearInterval(timer);
  }, [playing, total, speed, route.view]);
  useEffect(() => {
    if (cycle >= total && playing) simulationStore.set({playing: false});
  }, [cycle, total, playing]);
  useEffect(() => {
    if (!['explorer', 'performance'].includes(route.view)) simulationStore.set({playing: false});
  }, [route.view]);
  useEffect(() => {
    uiStore.set({selected: null, inspectorOpen: false, inspectedMode: null});
  }, [program, mode, config]);
  useEffect(() => {
    if (!route.share) return;
    let active = true;
    decodeWorkspace(route.share)
      .then(({workspace, view}) => {
        if (!active) return;
        simulationActions.restore(workspace);
        settingsStore.set({welcomed: true});
        notify('Shared workspace loaded. Ready when you are.');
        history.replaceState(
          null,
          '',
          `${location.pathname}${location.search}#${formatViewHash(route.path, view ?? {})}`,
        );
        window.dispatchEvent(new HashChangeEvent('hashchange'));
      })
      .catch(() => {
        if (active) notify('This link could not be loaded. Your saved work is safe.');
      });
    return () => {
      active = false;
    };
  }, [route.share, route.path]);
  useEffect(() => {
    const latest = latestModel.current;
    uiStore.set({
      selected: null,
      inspectorOpen: false,
      inspectedMode: null,
      ...(route.view === 'explorer' ? {} : {tourStep: -1}),
    });
    if (route.share || !latest.executable) return;
    if (route.cycle !== undefined) simulationStore.set({cycle: Math.min(route.cycle, latest.total), playing: false});
    if (route.tab) uiStore.set({tab: route.tab});
    if (route.ins !== undefined && route.ins !== null && latest.sim.retired > 0)
      selectInstruction(Math.min(route.ins, latest.sim.retired - 1), latest.mode);
  }, [route]);
  useEffect(() => {
    const stored = simulationStore.get();
    const {tab, selected} = uiStore.get();
    if (!executable || route.share || stored.playing) return;
    const nextHash = `#${formatViewHash(route.path, {
      cycle: Math.min(stored.cycle, latestModel.current.total),
      tab,
      ins: selected,
    })}`;
    if (location.hash !== nextHash) history.replaceState(null, '', `${location.pathname}${location.search}${nextHash}`);
  }, [executable, route.share, route.path, current, playing, activeTab, activeSelection]);
  const fault = pipeline?.fault ?? ooo?.fault;
  const status: 'error' | 'limited' | 'finished' | 'running' | 'paused' = fault
    ? 'error'
    : current === total
      ? sim.truncated
        ? 'limited'
        : 'finished'
      : playing
        ? 'running'
        : 'paused';
  const step = (delta: number) =>
    simulationStore.set({playing: false, cycle: Math.max(0, Math.min(total, current + delta))});
  const togglePlay = () => simulationStore.set({cycle: current === total ? 0 : current, playing: !playing});
  const finish = () => simulationStore.set({playing: false, cycle: total});
  return {
    ...workspace,
    program,
    validation,
    simulations,
    sim,
    total,
    current,
    selectedClock,
    state,
    previous,
    pipeline,
    ooo,
    verification,
    events,
    activeLines,
    fault,
    status,
    step,
    togglePlay,
    finish,
  };
}
type Model = ReturnType<typeof useSimulationModel>;
const Context = createContext<Model | null>(null);
export function SimulationProvider({route, children}: {route: Route; children: ReactNode}) {
  const model = useSimulationModel(route);
  return <Context.Provider value={model}>{children}</Context.Provider>;
}
export function useSimulation() {
  const model = useContext(Context);
  if (!model) throw Error('Missing simulation workspace.');
  return model;
}
