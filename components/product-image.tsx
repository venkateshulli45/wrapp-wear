import { Shirt } from 'lucide-react';
import Image from 'next/image';
import { isServableImage } from '@/lib/media/servable';
import { cn } from '@/lib/utils';

/**
 * A product photo that never breaks the page: unknown URLs show a neutral placeholder
 * instead of making next/image throw. Fills its (relatively positioned) parent.
 */
export function ProductImage({
  src,
  alt,
  sizes,
  priority,
  className,
}: {
  src: string | null | undefined;
  alt: string;
  sizes: string;
  priority?: boolean;
  className?: string;
}) {
  if (!isServableImage(src)) {
    return (
      <span
        className={cn('absolute inset-0 flex items-center justify-center bg-muted text-muted-foreground', className)}
      >
        <Shirt className="size-1/4 max-h-10 max-w-10" aria-hidden />
        <span className="sr-only">{alt}</span>
      </span>
    );
  }
  return (
    <Image
      src={src}
      alt={alt}
      fill
      sizes={sizes}
      priority={priority}
      unoptimized={src.endsWith('.svg')}
      className={cn('object-cover', className)}
    />
  );
}
