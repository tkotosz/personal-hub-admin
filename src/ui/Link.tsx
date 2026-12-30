import type { ReactNode } from 'react';

/** A link to a page of this app: opened in place, without loading the app again. */
export function Link({ to, navigate, className, children }: { to: string; navigate: (to: string) => void; className: string; children: ReactNode }) {
  return (
    <a
      className={className}
      href={to}
      onClick={(e) => {
        e.preventDefault();
        navigate(to);
      }}
    >
      {children}
    </a>
  );
}
