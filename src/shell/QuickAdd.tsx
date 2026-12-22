import { useAvailable } from '../available.ts';
import { service, type ServiceId } from '../services.ts';
import { ServiceIcon, Sheet } from '../ui/parts.tsx';

/** What + offers: each opens its form on the service's page (`?new`, `?upload`). */
const ENTRIES: { service: ServiceId; title: string; description: string; to: string; sign?: string }[] = [
  { service: 'automations', title: 'Reminder', description: 'on a day, once or again and again', to: '/reminders?new', sign: '⏰\uFE0E' },
  { service: 'brain', title: 'Note', description: 'something to remember', to: '/brain/memories?new', sign: '❋' },
  { service: 'matters', title: 'Matter', description: 'at a time, by a deadline, or without a time', to: '/matters?new' },
  { service: 'inventory', title: 'Inventory item', description: 'something you own, with its purchase', to: '/inventory?new' },
  { service: 'media', title: 'Media entry', description: 'a film, book, game or series', to: '/media?new' },
  { service: 'wornways', title: 'Replay video', description: 'of an activity', to: '/videos?new' },
  { service: 'files', title: 'Upload a file', description: 'into your inbox', to: '/browse?path=inbox&upload' },
  { service: 'bills', title: 'Bill by hand', description: 'one that came on paper', to: '/bills?new' },
];

/** Quick add: only the services running. */
export function QuickAdd({ navigate, onClose }: { navigate: (to: string) => void; onClose: () => void }) {
  const available = useAvailable();
  const offered = ENTRIES.filter((e) => available.queries.has(service(e.service).field));
  return (
    <Sheet title="Quick add" onClose={onClose}>
      {offered.length === 0 && <p className="muted">No service to add to is running.</p>}
      {offered.map((e) => (
        <button
          key={e.title}
          className="cat"
          onClick={() => {
            onClose();
            navigate(e.to);
          }}
        >
          <ServiceIcon id={e.service} sign={e.sign} />
          <span className="t">
            <b>{e.title}</b>
            <span>{e.description}</span>
          </span>
          <span className="go">›</span>
        </button>
      ))}
    </Sheet>
  );
}
