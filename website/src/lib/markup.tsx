import { Fragment, type ReactNode } from "react";

/** Render the book content's inline markup: **bold**, *italic*, `code`. */
export function inlineMarkup(text: string): ReactNode {
  const parts: ReactNode[] = [];
  const re = /(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let key = 0;
  while ((m = re.exec(text)) !== null) {
    if (m.index > last) parts.push(<Fragment key={key++}>{text.slice(last, m.index)}</Fragment>);
    const tok = m[0];
    if (tok.startsWith("**")) parts.push(<strong key={key++} className="font-semibold">{tok.slice(2, -2)}</strong>);
    else if (tok.startsWith("`")) parts.push(
      <code key={key++} className="rounded bg-secondary px-1.5 py-0.5 font-mono text-[13px] text-[#6b5a22]">
        {tok.slice(1, -1)}
      </code>,
    );
    else parts.push(<em key={key++}>{tok.slice(1, -1)}</em>);
    last = m.index + tok.length;
  }
  if (last < text.length) parts.push(<Fragment key={key++}>{text.slice(last)}</Fragment>);
  return parts;
}
