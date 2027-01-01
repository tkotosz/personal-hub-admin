import { graphql, type UserError } from '../api.ts';
import { downloadFile } from '../files/api.ts';

type VideoFiles = { original: { id: string; mediaType: string } | null; clip: { id: string } | null; clipState: 'NONE' | 'WAITING' | 'FAILED' | 'READY' | 'TOO_LONG' | null };

const LOOK_AGAIN = 3000;

/**
 * The address of a video of the owner's that this browser plays: its clip, which every browser does, else the file itself where that works.
 * Else the hub is asked for a clip, which is waited for as long as someone looks. Null: it can't be played, and `tell` said why. The bytes
 * need the login, so a video is loaded as a whole; the address is good until `signal` ends.
 */
export async function loadVideo(token: string, photoId: string, tell: (how: string) => void, signal: AbortSignal): Promise<string | null> {
  const addressOf = async (fileId: string): Promise<string> => {
    const bytes = await downloadFile(token, fileId, signal, (share) => tell(`Loading the video: ${Math.floor(share * 100)}%`));
    const address = URL.createObjectURL(bytes);
    signal.addEventListener('abort', () => URL.revokeObjectURL(address));
    return address;
  };
  const no = (why: string): null => {
    tell(why);
    return null;
  };
  tell('Loading the video…');
  let { original, clip, clipState } = await filesOf(token, photoId);
  if (clip !== null) return addressOf(clip.id);
  if (original !== null && document.createElement('video').canPlayType(original.mediaType) !== '') {
    const address = await addressOf(original.id);
    if (await plays(address)) return address;
  }
  // someone who left asks for nothing
  signal.throwIfAborted();
  if (clipState === 'TOO_LONG') return no(TOO_LONG);
  if (original === null) return no('The hub does not have the file of this video yet.');
  tell('The video is being made ready to play. That can take some minutes, and goes on when you leave.');
  const problems = clipState === 'WAITING' ? [] : await makeClip(token, photoId);
  if (problems.length > 0) return no(problems.map((p) => p.message).join(' '));
  do {
    await new Promise((resolve) => setTimeout(resolve, LOOK_AGAIN));
    signal.throwIfAborted();
    ({ clip, clipState } = await filesOf(token, photoId));
  } while (clip === null && (clipState === 'WAITING' || clipState === 'NONE'));
  if (clip !== null) return addressOf(clip.id);
  return no(clipState === 'TOO_LONG' ? TOO_LONG : 'The hub could not make this video ready to play.');
}

const TOO_LONG = 'Videos longer than 15 minutes can not be played here.';

/** What `canPlayType` says is a guess: of one it can't draw, a browser may still play the sound. */
function plays(address: string): Promise<boolean> {
  return new Promise((resolve) => {
    const video = document.createElement('video');
    video.onloadedmetadata = () => resolve(video.videoWidth > 0);
    video.onerror = () => resolve(false);
    video.preload = 'metadata';
    video.src = address;
  });
}

async function filesOf(token: string, id: string): Promise<VideoFiles> {
  const { photo } = await graphql<{ photo: VideoFiles | null }>(token, 'query VideoFiles($id: ID!) { photo(id: $id) { original { id mediaType } clip { id } clipState } }', { id });
  return photo ?? { original: null, clip: null, clipState: null };
}

async function makeClip(token: string, id: string): Promise<UserError[]> {
  const { makeClips } = await graphql<{ makeClips: { userErrors: UserError[] } }>(
    token,
    'mutation MakeClip($id: ID!) { makeClips(input: { photoIds: [$id] }) { userErrors { path code message } } }',
    { id },
  );
  return makeClips.userErrors;
}
