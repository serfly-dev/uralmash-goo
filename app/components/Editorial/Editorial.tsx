import type { ReactNode } from 'react';
import type { Article, Faq } from '../../lib/editorial';
import { apiOrigin } from '../../lib/api';
import styles from './Editorial.module.css';

export function articleImageUrl(value?: string) {
  return value && /^\/media\/[a-f0-9]{40}\.(?:webp|png|jpg|jpeg)$/i.test(value) ? `${apiOrigin}${value}` : '';
}

// Only explicit links are interpreted. Everything else remains React-escaped text.
function inline(text: string): ReactNode[] {
  const parts: ReactNode[] = [];
  const pattern = /\[([^\]]+)\]\(([^\s)]+)\)/g;
  let previous = 0;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(text))) {
    parts.push(text.slice(previous, match.index));
    const href = match[2];
    const safe = /^\/(?![\/\\])/.test(href) || /^https:\/\//i.test(href);
    parts.push(safe ? <a href={href} key={match.index}>{match[1]}</a> : match[0]);
    previous = pattern.lastIndex;
  }
  parts.push(text.slice(previous));
  return parts;
}

export function ArticleBody({ body }: { body: string }) {
  const lines = (body || '').replace(/\r\n?/g, '\n').split('\n');
  const blocks: ReactNode[] = [];
  let paragraph: string[] = [];
  let table: string[][] = [];
  const flushParagraph = () => {
    if (paragraph.length) blocks.push(<p key={`p-${blocks.length}`}>{inline(paragraph.join(' '))}</p>);
    paragraph = [];
  };
  const flushTable = () => {
    if (table.length) {
      const rows = table.filter((row) => !row.every((cell) => /^:?-{3,}:?$/.test(cell)));
      if (rows.length) blocks.push(<div className={styles.tableWrap} key={`t-${blocks.length}`}><table><thead><tr>{rows[0].map((cell, index) => <th scope="col" key={index}>{inline(cell)}</th>)}</tr></thead>{rows.length > 1 && <tbody>{rows.slice(1).map((row, index) => <tr key={index}>{row.map((cell, cellIndex) => <td key={cellIndex}>{inline(cell)}</td>)}</tr>)}</tbody>}</table></div>);
    }
    table = [];
  };
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) { flushParagraph(); flushTable(); continue; }
    const heading = /^##\s+(.+)$/.exec(line);
    const image = /^!\[([^\]]*)\]\((\/media\/[a-f0-9]{40}\.(?:webp|png|jpg|jpeg))\)$/i.exec(line);
    if (heading) { flushParagraph(); flushTable(); blocks.push(<h2 key={`h-${blocks.length}`}>{inline(heading[1])}</h2>); }
    else if (image) { flushParagraph(); flushTable(); blocks.push(<figure key={`i-${blocks.length}`}><img src={articleImageUrl(image[2])} alt={image[1]} loading="lazy" decoding="async" />{image[1] && <figcaption>{image[1]}</figcaption>}</figure>); }
    else if (line.startsWith('|') && line.endsWith('|')) { flushParagraph(); table.push(line.slice(1, -1).split('|').map((cell) => cell.trim())); }
    else { flushTable(); paragraph.push(line); }
  }
  flushParagraph();
  flushTable();
  return <div className={styles.body}>{blocks}</div>;
}

export function FaqList({ items }: { items: Faq[] }) {
  const visible = items.filter((item) => item.title?.trim() && item.payload?.answer?.trim());
  if (!visible.length) return null;
  return <div className={styles.faq}>{visible.map((item) => <details key={item.id ?? item.slug}><summary>{item.title}<span aria-hidden="true">+</span></summary><div className={styles.answer}><ArticleBody body={item.payload!.answer!} /></div></details>)}</div>;
}

export function ArticleList({ items, heading: Heading = 'h3' }: { items: Article[]; heading?: 'h2' | 'h3' }) {
  if (!items.length) return null;
  return <div className={styles.grid}>{items.map((article) => <article className={styles.card} key={article.id ?? article.slug}>
    {articleImageUrl(article.payload?.cover) && <a className={styles.cardImage} href={`/articles/${encodeURIComponent(article.slug)}`} tabIndex={-1} aria-hidden="true"><img src={articleImageUrl(article.payload?.cover)} alt="" loading="lazy" decoding="async" /></a>}
    <div className={styles.cardContent}><Heading><a href={`/articles/${encodeURIComponent(article.slug)}`}>{article.title}</a></Heading>{article.payload?.excerpt && <p>{article.payload.excerpt}</p>}<a className={styles.read} href={`/articles/${encodeURIComponent(article.slug)}`}>Читать статью</a></div>
  </article>)}</div>;
}
