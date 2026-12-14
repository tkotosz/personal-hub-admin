// Unit tests of sharing a video's file: what happens after the share sheet.
import { describe, expect, it, vi } from 'vitest';
import { shareVideo, videoFile } from './wornways.ts';

const FILE = videoFile(new Blob(['mp4']), 'Morning ride');
const noErrors = async () => ({ userErrors: [] });

describe('sharing a video', () => {
  it('makes an MP4 file named after the video', () => {
    expect(FILE.type).toBe('video/mp4');
    expect(FILE.name).toBe('Morning ride.mp4');
    expect(videoFile(new Blob([]), 'Ride: a/b').name).toBe('Ride- a-b.mp4');
  });

  it('deletes an automatic video once shared', async () => {
    const share = vi.fn(async () => undefined);
    const remove = vi.fn(noErrors);
    const outcome = await shareVideo({ id: 'v1', title: 'Highlight', automatic: true }, FILE, share, remove);
    expect(outcome).toEqual({ kind: 'shared-and-deleted' });
    expect(share).toHaveBeenCalledWith({ files: [FILE], title: 'Highlight' });
    expect(remove).toHaveBeenCalledWith('v1');
  });

  it('never deletes a video made by hand', async () => {
    const remove = vi.fn(noErrors);
    const outcome = await shareVideo({ id: 'v1', title: 'Recap', automatic: false }, FILE, async () => undefined, remove);
    expect(outcome).toEqual({ kind: 'shared' });
    expect(remove).not.toHaveBeenCalled();
  });

  it('does nothing when the share sheet is closed without a target', async () => {
    const remove = vi.fn(noErrors);
    const cancelled = async () => {
      throw new DOMException('Share canceled', 'AbortError');
    };
    expect(await shareVideo({ id: 'v1', title: 'Highlight', automatic: true }, FILE, cancelled, remove)).toEqual({ kind: 'cancelled' });
    expect(remove).not.toHaveBeenCalled();
  });

  it('passes on any other failure of the share, deleting nothing', async () => {
    const remove = vi.fn(noErrors);
    const refused = async () => {
      throw new DOMException('Must be handling a user gesture', 'NotAllowedError');
    };
    await expect(shareVideo({ id: 'v1', title: 'Highlight', automatic: true }, FILE, refused, remove)).rejects.toThrow('user gesture');
    expect(remove).not.toHaveBeenCalled();
  });

  it('says so when the delete after the share does not go through', async () => {
    const refused = async () => ({ userErrors: [{ path: ['id'], code: 'NOT_FOUND', message: 'No such video.' }] });
    expect(await shareVideo({ id: 'v1', title: 'Highlight', automatic: true }, FILE, async () => undefined, refused)).toEqual({
      kind: 'shared-not-deleted',
      message: 'No such video.',
    });
  });
});
