import {describe, expect, it} from 'vitest';
import {DEFAULT_WORKSPACE, validateWorkspace} from '../src/state/simulationStore';
import {decodeWorkspace, encodeWorkspace} from '../src/state/share';
import {formatViewHash, parseRoute} from '../src/app/router';
import {createStore, readSaved} from '../src/state/createStore';

function sharePayload(value: unknown) {
  const bytes = new TextEncoder().encode(JSON.stringify(value));
  return btoa(Array.from(bytes, byte => String.fromCharCode(byte)).join(''))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replace(/=+$/, '');
}

describe('workspace boundaries', () => {
  it('validates restored work without accepting invalid CPU settings', () => {
    expect(validateWorkspace(DEFAULT_WORKSPACE)).toEqual(DEFAULT_WORKSPACE);
    expect(validateWorkspace({...DEFAULT_WORKSPACE, config: {...DEFAULT_WORKSPACE.config, robSize: 0}})).toBeNull();
    expect(validateWorkspace({...DEFAULT_WORKSPACE, loadedSource: 'INVALID'})).toBeNull();
    expect(validateWorkspace({...DEFAULT_WORKSPACE, code: 'draft with an error'})).not.toBeNull();
    expect(validateWorkspace({...DEFAULT_WORKSPACE, sample: 'constructor'})?.sample).toBe(DEFAULT_WORKSPACE.sample);
  });
  it('round-trips Unicode program text and CPU settings through a compressed share link', async () => {
    const source = {...DEFAULT_WORKSPACE, code: '# café — example\nADDI x1,x0,7'};
    const encoded = await encodeWorkspace(source);
    const decoded = await decodeWorkspace(encoded);
    expect(encoded).toMatch(/^3[zr]\./);
    expect(decoded.workspace.loadedSource).toBe(source.code);
    expect(decoded.workspace.config).toEqual(source.config);
    expect(decoded.view).toBeUndefined();
  });
  it('round-trips snapshots and keeps decoding legacy links', async () => {
    const source = {...DEFAULT_WORKSPACE, code: 'ADDI x1,x0,7'};
    const encoded = await encodeWorkspace(source, {cycle: 42, tab: 'timeline', ins: 0});
    const decoded = await decodeWorkspace(encoded);
    expect(decoded.workspace.loadedSource).toBe(source.code);
    expect(decoded.view).toEqual({cycle: 42, tab: 'timeline', ins: 0});
    const legacy = await decodeWorkspace(`2r.${sharePayload(DEFAULT_WORKSPACE)}`);
    expect(legacy.workspace.loadedSource).toBe(DEFAULT_WORKSPACE.loadedSource);
    expect(legacy.view).toBeUndefined();
    const clamped = await decodeWorkspace(
      `3r.${sharePayload({...DEFAULT_WORKSPACE, cycle: -1, tab: 'bogus', ins: 1.5})}`,
    );
    expect(clamped.view).toEqual({cycle: 0, tab: 'datapath', ins: 0});
  });
  it('rejects malformed or oversized shared input', async () => {
    await expect(decodeWorkspace('wrong.value')).rejects.toThrow();
    await expect(decodeWorkspace('2r.' + 'a'.repeat(17000))).rejects.toThrow();
    await expect(decodeWorkspace('3r.' + 'a'.repeat(17000))).rejects.toThrow();
    await expect(encodeWorkspace({...DEFAULT_WORKSPACE, code: 'INVALID'})).rejects.toThrow();
  });
  it('bounds decompression before accepting a shared workspace', async () => {
    const source = new TextEncoder().encode(JSON.stringify({junk: 'a'.repeat(100000)}));
    const compressed = new Uint8Array(
      await new Response(new Blob([source]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer(),
    );
    const payload = btoa(Array.from(compressed, byte => String.fromCharCode(byte)).join(''))
      .replaceAll('+', '-')
      .replaceAll('/', '_')
      .replace(/=+$/, '');
    await expect(decodeWorkspace(`2z.${payload}`)).rejects.toThrow('too large');
    await expect(decodeWorkspace(`3z.${payload}`)).rejects.toThrow('too large');
  });
  it('resolves bookmarkable views and preserves lesson IDs', () => {
    expect(parseRoute('#/performance').view).toBe('performance');
    expect(parseRoute('#/learn/forwarding').lessonId).toBe('forwarding');
    expect(parseRoute('#/explorer?share=2z.test').share).toBe('2z.test');
    expect(parseRoute('#/unknown').view).toBe('missing');
  });
  it('parses and formats deep links for snapshot state', () => {
    expect(parseRoute('#/explorer?cycle=42&tab=timeline&ins=7')).toMatchObject({
      view: 'explorer',
      cycle: 42,
      tab: 'timeline',
      ins: 7,
    });
    expect(parseRoute('#/explorer?cycle=-1&tab=bogus&ins=1.5')).toMatchObject({
      cycle: 0,
      tab: 'datapath',
      ins: 0,
    });
    expect(parseRoute('#/explorer')).toMatchObject({cycle: undefined, tab: undefined, ins: undefined});
    expect(formatViewHash('/explorer', {cycle: 42, tab: 'timeline', ins: 7})).toBe(
      '/explorer?cycle=42&tab=timeline&ins=7',
    );
    expect(formatViewHash('/explorer', {cycle: 0, tab: 'datapath', ins: null})).toBe('/explorer');
  });
  it('continues in memory when browser storage is unavailable', () => {
    expect(readSaved('missing', 4, () => null)).toBe(4);
    const store = createStore({value: 1}, 'test');
    let notifications = 0;
    const unsubscribe = store.subscribe(() => notifications++);
    store.set(previous => ({value: previous.value + 2}));
    unsubscribe();
    store.set({value: 8});
    expect(notifications).toBe(1);
    expect(store.get().value).toBe(8);
  });
});
