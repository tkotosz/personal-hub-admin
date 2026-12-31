import { useEffect, useRef, useState } from 'react';
import { LAYERS, type LayerId } from './layers.ts';

type Props = { layers: { id: LayerId; isOn: boolean }[]; problems: Partial<Record<LayerId, string>>; onSwitch: (layer: LayerId, isOn: boolean) => void };

/** What else is on the map: a button with a list of the layers, closed by a press beside it or Escape. */
export function LayersMenu({ layers, problems, onSwitch }: Props) {
  const [isOpen, setIsOpen] = useState(false);
  const menu = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!isOpen) return;
    const onPress = (e: Event) => {
      if (e instanceof KeyboardEvent ? e.key === 'Escape' : !menu.current?.contains(e.target as Node)) setIsOpen(false);
    };
    addEventListener('pointerdown', onPress);
    addEventListener('keydown', onPress);
    return () => {
      removeEventListener('pointerdown', onPress);
      removeEventListener('keydown', onPress);
    };
  }, [isOpen]);
  if (layers.length === 0) return null;
  return (
    <div ref={menu} className="map-layers">
      <button className="map-tool" aria-expanded={isOpen} aria-label="Layers" onClick={() => setIsOpen(!isOpen)}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 3 9 5-9 5-9-5zM3 12.5l9 5 9-5M3 17l9 5 9-5" /></svg>
        <span>Layers</span>
      </button>
      {isOpen && (
        <div className="map-layers-list" role="group" aria-label="Also on the map">
          {layers.map(({ id, isOn }) => (
            <label key={id}>
              <i className={`map-sign ${id}`} aria-hidden="true" />
              <span>
                {LAYERS.find((l) => l.id === id)?.label}
                {isOn && problems[id] !== undefined && <small className="bad">{problems[id]}</small>}
              </span>
              <input type="checkbox" checked={isOn} onChange={(e) => onSwitch(id, e.target.checked)} />
            </label>
          ))}
        </div>
      )}
    </div>
  );
}
