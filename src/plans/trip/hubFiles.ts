import { downloadFile, getFile } from '../../files/api.ts';
import { save, saveLine, type Download } from './files.ts';

const ENDING = /\.[a-z][a-z0-9]{1,4}$/i;
/** In the plan a file has a title, which may have no ending: then it gets the one the file has in the hub. */
async function withEnding(token: string, name: string, id: string): Promise<string> {
  if (ENDING.test(name)) return name;
  const inHub = await getFile(token, id);
  if (inHub === null) throw new Error(`${name} is no longer in the hub.`);
  return name + (ENDING.exec(inHub.name)?.[0] ?? '');
}

/** A file of the plan for the owner: the one in the hub to the last byte. */
export async function saveFile(token: string, download: Download): Promise<void> {
  const { name, file } = download;
  if (file === null) return saveLine(download);
  const whole = await withEnding(token, name, file.id);
  save(await downloadFile(token, file.id), whole);
}
