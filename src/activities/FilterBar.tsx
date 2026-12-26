import { useState, type ReactNode } from 'react';
import { activeFilters, isFiltered, NO_FILTERS, type Filters } from './filters.ts';
import { FilterSheet } from './FilterSheet.tsx';
import type { Overview } from './overview.ts';

/** The filters over a list or a map of activities: a button that opens them, and the ones that are on, each taken off with a tap. */
export function FilterBar({ activities, filters, onChange, children }: { activities: Overview[]; filters: Filters; onChange: (filters: Filters) => void; children?: ReactNode }) {
  const [isOpen, setIsOpen] = useState(false);
  const active = activeFilters(filters);
  return (
    <div className="toolbar filter-bar">
      <button className={`btn${isFiltered(filters) ? ' primary' : ''}`} onClick={() => setIsOpen(true)}>
        Filter
      </button>
      <div className="chips" role="group" aria-label="Active filters">
        {active.map((f) => (
          <button key={f.key} type="button" aria-label={`Remove filter: ${f.label}`} onClick={() => onChange(f.without)}>
            {f.label} <span aria-hidden="true">×</span>
          </button>
        ))}
        {active.length > 1 && (
          <button type="button" className="clear" onClick={() => onChange(NO_FILTERS)}>
            Clear all
          </button>
        )}
      </div>
      {children}
      {isOpen && (
        <FilterSheet
          activities={activities}
          filters={filters}
          onClose={() => setIsOpen(false)}
          onApply={(next) => {
            setIsOpen(false);
            onChange(next);
          }}
        />
      )}
    </div>
  );
}
