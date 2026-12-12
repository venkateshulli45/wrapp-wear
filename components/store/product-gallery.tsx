'use client';

import { useState } from 'react';
import { ProductImage } from '@/components/product-image';
import { cn } from '@/lib/utils';

/** Swipe on phones (scroll snap), thumbnails on larger screens. */
export function ProductGallery({ images, name }: { images: { id: string; url: string; alt: string }[]; name: string }) {
  const [active, setActive] = useState(0);
  const photos = images.length > 0 ? images : [{ id: 'none', url: '', alt: name }];

  return (
    <div className="grid gap-3 md:grid-cols-[4.5rem_minmax(0,1fr)]">
      <div className="hidden flex-col gap-2 md:flex">
        {photos.map((image, index) => (
          <button
            key={image.id}
            type="button"
            aria-label={`Show photo ${index + 1}`}
            aria-pressed={index === active}
            onClick={() => setActive(index)}
            className={cn(
              'relative aspect-[3/4] overflow-hidden rounded-md border-2',
              index === active ? 'border-primary' : 'border-transparent',
            )}
          >
            <ProductImage src={image.url} alt="" sizes="72px" />
          </button>
        ))}
      </div>
      <div
        className="flex snap-x snap-mandatory overflow-x-auto rounded-xl [scrollbar-width:none] md:block md:overflow-hidden"
        onScroll={(event) => {
          const el = event.currentTarget;
          setActive(Math.round(el.scrollLeft / el.clientWidth));
        }}
      >
        {photos.map((image, index) => (
          <div
            key={image.id}
            className={cn(
              'relative aspect-[3/4] w-full shrink-0 snap-center bg-muted',
              index === active ? 'md:block' : 'md:hidden',
            )}
          >
            <ProductImage
              src={image.url}
              alt={image.alt || name}
              sizes="(min-width: 768px) 45vw, 100vw"
              priority={index === 0}
            />
          </div>
        ))}
      </div>
      {photos.length > 1 ? (
        <div className="flex justify-center gap-1.5 md:hidden" aria-hidden>
          {photos.map((image, index) => (
            <span
              key={image.id}
              className={cn('size-1.5 rounded-full', index === active ? 'bg-primary' : 'bg-border')}
            />
          ))}
        </div>
      ) : null}
    </div>
  );
}
