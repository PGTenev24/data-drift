import Link from 'next/link';
import type { ReactNode } from 'react';

const LINK = 'rounded text-primary underline underline-offset-4 break-words';

/** Много прост разбор: [текст](адрес) и **удебелено**. Вътрешни адреси (започват с „/“) са Next връзки. */
export function RichText({ text }: { text: string }) {
  const parts: ReactNode[] = [];
  const re = /\[([^\]]+)\]\(([^)\s]+)\)|\*\*([^*]+)\*\*/g;
  let last = 0;
  let i = 0;
  for (let m = re.exec(text); m; m = re.exec(text)) {
    if (m.index > last) parts.push(text.slice(last, m.index));
    if (m[3] !== undefined) {
      parts.push(<strong key={i++}>{m[3]}</strong>);
    } else if (m[2].startsWith('/')) {
      parts.push(
        <Link key={i++} href={m[2]} className={LINK}>
          {m[1]}
        </Link>,
      );
    } else {
      const external = m[2].startsWith('http');
      parts.push(
        <a key={i++} href={m[2]} className={LINK} {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>
          {m[1]}
        </a>,
      );
    }
    last = m.index + m[0].length;
  }
  if (last < text.length) parts.push(text.slice(last));
  return <>{parts}</>;
}
