import type { HostActivity, HostFile, HostRender, HostRendering } from '@tkotosz/wornways-embed';
import { version as editorVersion } from '@tkotosz/wornways-embed/package.json';
import { graphql } from '../api.ts';
import { downloadPath, nameOf } from '../files/api.ts';
import { renderVideo, syncLibrary, type RenderRequest } from '../videos/api.ts';

/** An activity as the video editor needs it: listed without its track. */
type ListedActivity = {
  id: string;
  name: string;
  sport: string;
  startedAt: string;
  distanceMeters: number;
  filePath: string | null;
  ends: { start: Place; end: Place } | null;
};
type Place = { latitude: number; longitude: number };
type Listed = { activities: { nodes: ListedActivity[]; pageInfo: { hasNextPage: boolean; endCursor: string | null } } };

/** An activity for the editor, and where its original file is. */
export type EditorActivity = HostActivity & { filePath: string };

/** Every activity with a route, newest first. */
export async function listRoutes(token: string): Promise<EditorActivity[]> {
  const found: EditorActivity[] = [];
  let after: string | null = null;
  do {
    const { activities }: Listed = await graphql<Listed>(
      token,
      `query EditorActivities($after: String) {
        activities(first: 100, after: $after) {
          nodes { id name sport startedAt distanceMeters filePath ends { start { latitude longitude } end { latitude longitude } } }
          pageInfo { hasNextPage endCursor }
        }
      }`,
      { after },
    );
    found.push(...activities.nodes.flatMap(editorActivity));
    after = activities.pageInfo.hasNextPage ? activities.pageInfo.endCursor : null;
  } while (after !== null);
  return found;
}

const place = ({ latitude, longitude }: Place) => ({ lat: latitude, lon: longitude });

/** None when it has no route: a manual entry, or indoors. */
export function editorActivity({ id, name, sport, startedAt, distanceMeters, filePath, ends }: ListedActivity): EditorActivity[] {
  if (filePath === null || ends === null) return [];
  // an activity's file is never written again, so where it is says which one it is
  const version = filePath;
  return [{ id, name, sport, startTime: Date.parse(startedAt), distanceM: distanceMeters, start: place(ends.start), end: place(ends.end), version, filePath }];
}

export async function originalFile(token: string, activity: EditorActivity): Promise<HostFile> {
  return { name: nameOf(activity.filePath), data: await (await downloadPath(token, activity.filePath)).arrayBuffer() };
}

/** The settings `renderVideo` takes as fields of its own. */
const FIELDS: Record<string, (value: string) => Partial<RenderRequest>> = {
  preset: (preset) => ({ preset }),
  from: (from) => ({ from }),
  to: (to) => ({ to }),
  duration: (seconds) => ({ durationSeconds: Math.round(Number(seconds)) }),
  size: (size) => ({ size }),
  camera: (camera) => ({ camera }),
};

/** The editor's video as a request to the wornways service. A video of one activity has its name in the list. */
export function renderRequest({ activities, settings, timeZone }: HostRender, listed: EditorActivity[]): RenderRequest {
  const only = activities.length === 1 ? listed.find((a) => a.id === activities[0]) : undefined;
  const request: RenderRequest = { ...(only === undefined ? {} : { title: only.name }), activityIds: activities, timeZone, notify: true, settings: [] };
  for (const [name, value] of Object.entries(settings)) {
    const field = FIELDS[name];
    if (field === undefined) request.settings!.push({ name, value: String(value) });
    else Object.assign(request, field(String(value)));
  }
  return request;
}

/** How the hub makes videos: only with the editor's own release of Wornways, or they would look different. */
export async function hubRendering(token: string): Promise<HostRendering> {
  const { library } = await graphql<{ library: { wornwaysVersion: string } }>(token, 'query EditorRendering { library { wornwaysVersion } }');
  const { wornwaysVersion } = library;
  return {
    note: 'The hub makes it and notifies you when it is ready.',
    problem: wornwaysVersion === editorVersion ? null : `Off: the hub makes videos with Wornways ${wornwaysVersion}, and this is ${editorVersion}.`,
  };
}

/** Has the hub make the video; gives what to tell the owner. */
export async function renderInHub(token: string, request: RenderRequest): Promise<string> {
  const { userErrors } = await renderVideo(token, request);
  if (userErrors.some((e) => e.code === 'NOT_IN_LIBRARY')) {
    await syncLibrary(token);
    throw new Error('The hub is still reading some of these activities. Try again in a few minutes.');
  }
  if (userErrors.length > 0) throw new Error(userErrors.map((e) => e.message).join(' '));
  return 'The hub is making your video. You get a notification when it is ready.';
}

/** Removes what the editor keeps in this browser: the tracks of the owner's activities, map tiles. */
export async function forgetEditor(): Promise<void> {
  if (!('caches' in window)) return;
  const names = await caches.keys();
  await Promise.all(names.filter((name) => name.startsWith('wornways-')).map((name) => caches.delete(name)));
}
