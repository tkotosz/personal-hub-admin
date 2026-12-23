import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ImageOff } from 'lucide-react';
import { darkenEmail } from './email-dark.ts';
import { emailBody, hasRemoteImages } from './email-document.ts';

/**
 * The frame's empty documents (public/). Each has a policy of its own, sent with it by nginx and written in it too: no
 * scripts, and pictures from anywhere or from nowhere. The app's own policy, which allows no pictures from other sites,
 * would hold for a frame made from text.
 */
const frames = { images: '/mail-frame.html', noImages: '/mail-frame-no-images.html' };

/**
 * An HTML email in a sandboxed frame. The frame shares the page's origin only so the page can fill and size it, zoom a
 * wide newsletter out to fit, and darken it in the dark theme; without scripts the email cannot use that access.
 */
function HtmlFrame({ html, images }: { html: string; images: boolean }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [height, setHeight] = useState(120);
  /** Hidden until zoomed and darkened, so the raw email never flashes up. */
  const [ready, setReady] = useState(false);
  const observer = useRef<ResizeObserver>(undefined);
  useEffect(() => () => observer.current?.disconnect(), []);

  function fill() {
    const element = frame.current;
    const doc = element?.contentDocument;
    if (!element || !doc?.body) return;
    const email = emailBody(html);
    for (const [name, value] of email.attributes) doc.body.setAttribute(name, value);
    doc.body.innerHTML = email.html;
    if (matchMedia('(prefers-color-scheme: dark)').matches) darkenEmail(doc);
    // The frame hides its overflow, so the page's own width is the frame's; the body's width is the email's.
    const wide = Math.max(doc.documentElement.scrollWidth, doc.body.scrollWidth);
    const room = element.clientWidth;
    if (wide > room + 2) doc.body.style.zoom = String(room / wide);
    const measure = () => setHeight(Math.ceil(doc.documentElement.getBoundingClientRect().height) + 4);
    measure();
    setReady(true);
    // Pictures arriving later make the email taller.
    observer.current?.disconnect();
    observer.current = new ResizeObserver(measure);
    observer.current.observe(doc.body);
  }

  return (
    <iframe
      ref={frame}
      className="message-frame"
      title="Email content"
      sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox"
      src={images ? frames.images : frames.noImages}
      onLoad={fill}
      style={{ height, visibility: ready ? 'visible' : 'hidden' }}
    />
  );
}

const urlPattern = /(https?:\/\/[^\s<>"')\]]+)/g;

function PlainText({ text }: { text: string }) {
  const pieces: ReactNode[] = text.split(urlPattern).map((piece, index) =>
    index % 2 === 1 ? (
      <a key={index} href={piece} target="_blank" rel="noopener noreferrer">
        {piece}
      </a>
    ) : (
      piece
    ),
  );
  return <div className="message-text">{pieces}</div>;
}

export function MessageBody({ html, text, loadImages }: { html: string | null; text: string | null; loadImages: boolean }) {
  const [images, setImages] = useState(loadImages);
  if (html) {
    return (
      <>
        {!images && hasRemoteImages(html) && (
          <button type="button" className="quiet-button show-images" onClick={() => setImages(true)}>
            <ImageOff size={16} aria-hidden="true" /> Show images
          </button>
        )}
        <HtmlFrame key={String(images)} html={html} images={images} />
      </>
    );
  }
  if (text) return <PlainText text={text} />;
  return <p className="message-empty">This message has no text.</p>;
}
