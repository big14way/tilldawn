/** A display headline whose letters drop in one after another. Lines are given separately so they never wrap. */
export function Letters({ lines, as: Tag = 'h2', className = '', dot = false }: { lines: string[]; as?: 'h1' | 'h2'; className?: string; dot?: boolean }) {
  let i = 0;
  return (
    <Tag className={`display ${className}`} aria-label={lines.join(' ')}>
      {lines.map((line, n) => (
        <span className="line" key={n} aria-hidden="true">
          {[...line].map((ch, k) => (
            <span className="ch" key={k} style={{ ['--i' as string]: i++ }}>
              {ch === ' ' ? ' ' : ch}
            </span>
          ))}
          {dot && n === lines.length - 1 ? <span className="ch dot" style={{ ['--i' as string]: i++ }} /> : null}
        </span>
      ))}
    </Tag>
  );
}
