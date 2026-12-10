import type {Mode} from '../../engine/simulator';
import type {VisualizationTab} from '../../state/uiStore';
export function availableTabs(mode: Mode): VisualizationTab[] {
  return mode === 'ooo'
    ? ['datapath', 'timeline', 'rob', 'rename', 'scheduling', 'memory', 'performance', 'trace']
    : ['datapath', 'timeline', 'performance', 'trace'];
}
