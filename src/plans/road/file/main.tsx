import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import road from '../road.css?inline';
import file from './file.css?inline';
import { FilePages } from './FilePages.tsx';
import { DATA, type TakenAlong } from './makeFile.ts';

/** The script of the file to take along, which has the plan beside it. A build of its own: `vite.take-along.ts`. */
const { plan, savedOn } = JSON.parse(document.getElementById(DATA)!.textContent!) as TakenAlong;
const style = document.createElement('style');
style.textContent = road + file;
document.head.append(style);
document.title = plan.trip.name;

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <FilePages plan={plan} savedOn={savedOn} />
  </StrictMode>,
);
