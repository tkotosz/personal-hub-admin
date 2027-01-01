import { useEffect, useRef, useState } from 'react';
import { drawn } from '../ui/pictures.ts';

type Loading = { stop: AbortController; state: 'loading' | 'waiting' | 'there' | 'failed' | 'damaged'; address: string | null };

/** How many of those ahead are loaded at the same time. */
const AT_ONCE = 2;

/**
 * The photos that are needed now or soon: their addresses by id, null for one that can't be had. `ids` has the most wanted one first. It
 * is loaded before all others, for they share the line and are megabytes each; then the rest in their order. `behind` may be needed again
 * and is kept when it is there. One the hub still has to make (`onWait`) holds up no other. One that is not near any more is dropped. One that failed is tried again when another is wanted.
 */
export function useNearPhotos(ids: string[], behind: string[], load: (id: string, signal: AbortSignal, onWait: () => void) => Promise<Blob>): ReadonlyMap<string, string | null> {
  const [addresses, setAddresses] = useState<ReadonlyMap<string, string | null>>(new Map());
  const all = useRef(new Map<string, Loading>());
  const now = useRef({ ids, load });
  now.current = { ids, load };
  const goOn = useRef(() => {});
  goOn.current = () => {
    const { ids: wanted } = now.current;
    const isLoading = (id: string) => all.current.get(id)?.state === 'loading';
    for (const id of wanted) {
      if (all.current.has(id)) continue;
      const isFirst = id === wanted[0];
      if (!isFirst && (isLoading(wanted[0]) || wanted.filter(isLoading).length >= AT_ONCE)) return;
      start(id);
    }
  };
  const start = (id: string) => {
    const one: Loading = { stop: new AbortController(), state: 'loading', address: null };
    all.current.set(id, one);
    const end = (state: Loading['state'], address: string | null) => {
      if (one.stop.signal.aborted) {
        if (address !== null) URL.revokeObjectURL(address);
        return;
      }
      Object.assign(one, { state, address });
      setAddresses((known) => new Map(known).set(id, address));
      goOn.current();
    };
    const onWait = () => {
      if (one.stop.signal.aborted) return;
      one.state = 'waiting';
      goOn.current();
    };
    void drawn(now.current.load(id, one.stop.signal, onWait)).then(
      (address) => end('there', address),
      // what is no picture is none the next time either
      (e: unknown) => end(e instanceof DOMException && e.name === 'EncodingError' ? 'damaged' : 'failed', null),
    );
  };
  const near = `${ids.join(' ')}|${behind.join(' ')}`;
  useEffect(() => {
    const again = () => {
      const gone: string[] = [];
      for (const [id, one] of all.current) {
        const { ids: wanted } = now.current;
        if (wanted.includes(id) ? one.state !== 'failed' : behind.includes(id) && one.state === 'there') continue;
        drop(one);
        all.current.delete(id);
        gone.push(id);
      }
      if (gone.length > 0) setAddresses((known) => new Map([...known].filter(([id]) => !gone.includes(id))));
      goOn.current();
    };
    again();
    addEventListener('online', again);
    return () => removeEventListener('online', again);
  }, [near]);
  useEffect(() => {
    const open = all.current;
    return () => {
      for (const one of open.values()) drop(one);
      open.clear();
    };
  }, []);
  return addresses;
}

function drop({ stop, address }: Loading): void {
  stop.abort();
  if (address !== null) URL.revokeObjectURL(address);
}
