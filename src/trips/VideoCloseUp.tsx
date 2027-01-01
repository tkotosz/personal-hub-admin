import { Video, type LoadVideo } from '@tkotosz/adventure-kit/ui';
import { X } from 'lucide-react';
import { useLayoutEffect, useRef } from 'react';

/** A video over everything, as a photo in `PhotoCloseUp`: it is asked for at once, and plays when it is there. Back and Escape close it. */
export function VideoCloseUp({ picture, name, about, load, onClose }: { picture: string | undefined; name: string; about: string; load: LoadVideo; onClose: () => void }) {
  const box = useRef<HTMLDialogElement>(null);
  // closed while it is still there, so the browser puts the focus back where it was
  useLayoutEffect(() => {
    const dialog = box.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog
      ref={box}
      className="photo-close-up is-video"
      aria-label={name}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
    >
      <img src={picture} alt="" />
      <Video load={load} />
      <span className="photo-deck-about">{about}</span>
      <button type="button" aria-label="Close the video" onClick={onClose}>
        <X size={22} aria-hidden="true" />
      </button>
    </dialog>
  );
}
