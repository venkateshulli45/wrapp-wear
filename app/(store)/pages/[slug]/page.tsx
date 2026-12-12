import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getCmsPage } from '@/lib/catalog/store-queries';
import { renderMarkdown } from '@/lib/markdown';

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const page = await getCmsPage((await params).slug);
  return { title: page?.title ?? 'Not found' };
}

export default async function InfoPage({ params }: Props) {
  const page = await getCmsPage((await params).slug);
  if (!page) notFound();
  const blocks = renderMarkdown(page.bodyMarkdown);
  const startsWithTitle = blocks[0]?.type === 'h1';

  return (
    <main className="mx-auto max-w-2xl px-4 py-10">
      {startsWithTitle ? null : <h1 className="mb-4 font-semibold text-3xl">{page.title}</h1>}
      <div className="grid gap-4 leading-relaxed">
        {blocks.map((block, index) => {
          const key = `${block.type}-${index}`;
          if (block.type === 'h1')
            return (
              <h1 key={key} className="font-semibold text-3xl">
                {block.text}
              </h1>
            );
          if (block.type === 'h2')
            return (
              <h2 key={key} className="mt-2 font-semibold text-xl">
                {block.text}
              </h2>
            );
          if (block.type === 'ul')
            return (
              <ul key={key} className="list-disc space-y-1 pl-5">
                {block.items.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            );
          return <p key={key}>{block.text}</p>;
        })}
      </div>
    </main>
  );
}
