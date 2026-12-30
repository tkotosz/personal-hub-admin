import { textParts } from './links.ts';

/** A text with its web addresses as links. */
export function WithLinks({ text }: { text: string }) {
  return textParts(text).map((part, i) =>
    part.href === null ? (
      part.text
    ) : (
      <a key={i} href={part.href} target="_blank" rel="noopener noreferrer">
        {part.text}
      </a>
    ),
  );
}
