import type { ReactNode } from 'react';
import { Utensils, X } from 'lucide-react';
import { appName } from '../format.ts';

export function Header({ onClose, children }: { onClose(): void; children?: ReactNode }) {
  return (
    <header className="app-header">
      <div className="header-inner">
        <div className="brand">
          <span className="brand-icon">
            <Utensils size={20} />
          </span>
          <span>{appName}</span>
        </div>
        <div className="header-actions">
          {children}
          <button type="button" className="icon-button close-page" aria-label={`${appName} bezárása`} title="Bezárás" onClick={onClose}>
            <X size={22} />
          </button>
        </div>
      </div>
    </header>
  );
}
