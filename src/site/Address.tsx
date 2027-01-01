import { useEffect, useState } from 'react';
import { loadConfig } from '../auth.ts';
import { addressBefore, type Folder } from './words.ts';

type Props = {
  /** Where it is on the site; null while it is not. */
  page: { url: string; slug: string } | null;
  folder: Folder;
  slug: string;
  onChange: (slug: string) => void;
};

/** The end of an address on the owner's site, with the whole of it below. */
export function AddressField({ page, folder, slug, onChange }: Props) {
  const [host, setHost] = useState('');
  // before it is on the site only the app's settings say where that is
  useEffect(() => {
    if (page === null) void loadConfig().then((config) => setHost(config.siteHost ?? ''), () => undefined);
  }, [page]);
  return (
    <label>
      The end of its address
      <input
        value={slug}
        required
        maxLength={80}
        pattern="[a-z0-9]+(-[a-z0-9]+)*"
        title="Small letters, digits and single hyphens between them"
        autoCapitalize="none"
        autoComplete="off"
        spellCheck={false}
        onChange={(e) => onChange(e.target.value)}
      />
      <span className="site-address">
        {addressBefore(page, host, folder)}
        {slug}
      </span>
    </label>
  );
}

export function SiteLink({ url }: { url: string }) {
  return (
    <p className="site-address">
      <a href={url} target="_blank" rel="noreferrer">
        {url}
      </a>
    </p>
  );
}

export function Says({ all }: { all: string[] }) {
  return (
    <ul className="site-says">
      {all.map((one) => (
        <li key={one}>{one}</li>
      ))}
    </ul>
  );
}
