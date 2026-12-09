import {validateWorkspace, type WorkspaceInput} from './simulationStore';
import {visualizationTabs, type VisualizationTab} from './uiStore';
import type {ViewState} from '../app/router';
import {assemble} from '../engine/assembler';

const MAX_BYTES = 64000;
const MAX_ENCODED = 16000;
export type DecodedWorkspace = {workspace: WorkspaceInput; view?: ViewState};
function base64url(bytes: Uint8Array) {
  return btoa(Array.from(bytes, byte => String.fromCharCode(byte)).join(''))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replace(/=+$/, '');
}
function unbase64(value: string) {
  if (!/^[\w-]+$/.test(value) || value.length > MAX_ENCODED) throw Error('This shared link is invalid or too large.');
  return Uint8Array.from(atob(value.replaceAll('-', '+').replaceAll('_', '/')), char => char.charCodeAt(0));
}
async function readBounded(stream: ReadableStream<Uint8Array>): Promise<Uint8Array> {
  const reader = stream.getReader();
  const parts: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const result = await reader.read();
      if (result.done) break;
      size += result.value.byteLength;
      if (size > MAX_BYTES) {
        await reader.cancel();
        throw Error('The shared program is too large.');
      }
      parts.push(result.value);
    }
  } finally {
    reader.releaseLock();
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  parts.forEach(part => {
    bytes.set(part, offset);
    offset += part.length;
  });
  return bytes;
}
function shareView(value: ViewState | undefined) {
  const view: ViewState = {};
  const cycle = value?.cycle;
  if (typeof cycle === 'number' && Number.isSafeInteger(cycle) && cycle >= 0) view.cycle = cycle;
  const tab = value?.tab;
  if (tab && visualizationTabs.includes(tab)) view.tab = tab;
  const ins = value?.ins;
  if (ins === null || (typeof ins === 'number' && Number.isSafeInteger(ins) && ins >= 0)) view.ins = ins;
  return view;
}
function decodeView(value: unknown): ViewState | undefined {
  if (!value || typeof value !== 'object') return undefined;
  const raw = value as Record<string, unknown>;
  const view: ViewState = {};
  if ('cycle' in raw)
    view.cycle = typeof raw.cycle === 'number' && Number.isSafeInteger(raw.cycle) && raw.cycle >= 0 ? raw.cycle : 0;
  if ('tab' in raw) {
    const tab = raw.tab;
    view.tab =
      typeof tab === 'string' && visualizationTabs.includes(tab as VisualizationTab)
        ? (tab as VisualizationTab)
        : visualizationTabs[0];
  }
  if ('ins' in raw) {
    const ins = raw.ins;
    view.ins = ins === null ? null : typeof ins === 'number' && Number.isSafeInteger(ins) && ins >= 0 ? ins : 0;
  }
  return Object.keys(view).length ? view : undefined;
}
export async function encodeWorkspace(input: WorkspaceInput, view?: ViewState): Promise<string> {
  assemble(input.code);
  const safe = validateWorkspace({...input, loadedSource: input.code});
  if (!safe) throw Error('Assemble a valid program before sharing.');
  const bytes = new TextEncoder().encode(JSON.stringify({...safe, ...shareView(view)}));
  const compressed = typeof CompressionStream !== 'undefined';
  const result = compressed
    ? await readBounded(new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate')))
    : bytes;
  const encoded = `${compressed ? '3z' : '3r'}.${base64url(result)}`;
  if (encoded.length > MAX_ENCODED) throw Error('This program is too large for a link. Export an experiment instead.');
  return encoded;
}
export async function decodeWorkspace(encoded: string): Promise<DecodedWorkspace> {
  const [version, payload, extra] = encoded.split('.');
  if (!['2z', '2r', '3z', '3r'].includes(version) || !payload || extra)
    throw Error('This share link is not supported.');
  const bytes = unbase64(payload);
  const source = version.endsWith('z')
    ? await readBounded(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate')))
    : bytes;
  if (source.length > MAX_BYTES) throw Error('This shared program is too large.');
  const parsed = JSON.parse(new TextDecoder().decode(source));
  const workspace = validateWorkspace(parsed);
  if (!workspace) throw Error('The shared program or CPU configuration is invalid.');
  return {
    workspace,
    view: version === '3z' || version === '3r' ? decodeView(parsed) : undefined,
  };
}
