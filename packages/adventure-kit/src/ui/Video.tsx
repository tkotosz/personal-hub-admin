import { useEffect, useRef, useState } from 'react';

/**
 * Gives the address of a video. One in a promise has to be loaded or made first: `tell` says how far that is, and null means that it
 * can't be played, as was told. Whoever asked may have left: then `signal` ends.
 */
export type LoadVideo = (tell: (how: string) => void, signal: AbortSignal) => string | Promise<string | null>;

/**
 * A video someone wants to see, over its still picture. It plays as soon as it is there, without sound until that is turned on. When it
 * is taken away, nothing of it is loaded any more.
 */
export function Video({ load }: { load: LoadVideo }) {
  const asked = useRef(load);
  asked.current = load;
  const [address, setAddress] = useState<string | null>(null);
  const [says, setSays] = useState<string | null>(null);
  const [hasFailed, setHasFailed] = useState(false);
  const [tries, setTries] = useState(0);
  useEffect(() => {
    const stop = new AbortController();
    const start = async () => {
      const one = await asked.current((how) => !stop.signal.aborted && setSays(how), stop.signal);
      if (stop.signal.aborted || one === null) return;
      setSays(null);
      setAddress(one);
    };
    start().catch(() => !stop.signal.aborted && setHasFailed(true));
    return () => {
      stop.abort();
      setAddress(null);
      setSays(null);
      setHasFailed(false);
    };
  }, [tries]);
  return (
    <div className="trip-film">
      {hasFailed ? (
        <span role="alert">
          The video could not be played.
          <button type="button" onClick={() => setTries((n) => n + 1)}>Try again</button>
        </span>
      ) : address !== null ? (
        <Playing address={address} onFailed={() => setHasFailed(true)} />
      ) : (
        says !== null && <span role="status">{says}</span>
      )}
    </div>
  );
}

function Playing({ address, onFailed }: { address: string; onFailed: () => void }) {
  const box = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const video = box.current!;
    video.src = address;
    // where the browser does not let it, its own button is there
    void video.play().catch(() => undefined);
    return () => {
      video.removeAttribute('src');
      video.load();
    };
  }, [address]);
  return <video ref={box} controls playsInline muted onError={onFailed} />;
}
