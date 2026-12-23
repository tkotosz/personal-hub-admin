import { diffLines, foldDiff, guidanceLines, type DiffLine, type GuidanceText } from './api.ts';

/** A text as it is written, nothing rendered away: what is read is what an agent gets. */
export function WholeText({ title, text }: { title: string; text: GuidanceText }) {
  return (
    <>
      <h2>{title}</h2>
      <pre className="card code" aria-label={title}>
        {guidanceLines(text).join('\n')}
      </pre>
    </>
  );
}

const SIGN = { same: '  ', added: '+ ', removed: '- ' };
const Lines = ({ lines }: { lines: DiffLine[] }) => lines.map((line, i) => <span key={i} className={line.kind}>{SIGN[line.kind] + line.text + '\n'}</span>);

/** What a new text changes, line by line. `folded`: long stretches that stay as they are open on a tap. */
export function Changes({ before, after, folded = false }: { before: GuidanceText; after: GuidanceText; folded?: boolean }) {
  const lines = diffLines(guidanceLines(before), guidanceLines(after));
  return (
    <pre className="card code diff" aria-label="What changes">
      {folded
        ? foldDiff(lines).map((part, i) =>
            part.folded ? (
              <details key={i}>
                <summary>{part.lines.length} lines stay as they are</summary>
                <Lines lines={part.lines} />
              </details>
            ) : (
              <Lines key={i} lines={part.lines} />
            ),
          )
        : <Lines lines={lines} />}
    </pre>
  );
}
