'use client';

import { ArrowDown, ArrowUp, ImagePlus, Trash2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { ProductImage } from '@/components/product-image';
import { useRef, useTransition } from 'react';
import { toast } from 'sonner';
import { moveProductImage, removeProductImage, uploadProductImage } from '@/app/(admin)/admin/(shell)/products/actions';
import { MAX_UPLOAD_BYTES } from '@/lib/media/limits';
import { Button } from '@/components/ui/button';

export function ImageManager({
  productId,
  images,
}: {
  productId: string;
  images: { id: string; url: string; alt: string }[];
}) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [pending, startTransition] = useTransition();

  function upload(files: FileList | null) {
    if (!files?.length) return;
    startTransition(async () => {
      for (const file of Array.from(files)) {
        if (file.size > MAX_UPLOAD_BYTES) {
          toast.error(`${file.name}: Photos must be 5 MB or smaller.`);
          continue;
        }
        const form = new FormData();
        form.set('productId', productId);
        form.set('file', file);
        try {
          const result = await uploadProductImage(form);
          if (!result.ok) toast.error(`${file.name}: ${result.error}`);
        } catch {
          toast.error(`${file.name}: Couldn’t upload this photo. Check your connection and try again.`);
        }
      }
      if (input.current) input.current.value = '';
      router.refresh();
    });
  }

  function run(action: () => Promise<{ ok: boolean; error?: string }>) {
    startTransition(async () => {
      const result = await action();
      if (!result.ok) toast.error(result.error);
      router.refresh();
    });
  }

  return (
    <section className="rounded-lg border bg-card p-5">
      <div className="mb-3 flex items-center justify-between gap-3">
        <div>
          <h2 className="font-medium">Photos</h2>
          <p className="text-muted-foreground text-sm">
            The first photo is the one on the product card. JPEG, PNG or WebP, up to 5 MB.
          </p>
        </div>
        <Button type="button" variant="outline" disabled={pending} onClick={() => input.current?.click()}>
          <ImagePlus className="size-4" />
          {pending ? 'Uploading…' : 'Add photos'}
        </Button>
        <input
          ref={input}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          multiple
          hidden
          onChange={(e) => upload(e.target.files)}
          aria-label="Upload photos"
        />
      </div>
      {images.length === 0 ? (
        <button
          type="button"
          onClick={() => input.current?.click()}
          className="flex h-40 w-full flex-col items-center justify-center gap-2 rounded-md border border-dashed text-muted-foreground text-sm hover:bg-muted/50"
        >
          <ImagePlus className="size-6" aria-hidden />
          No photos yet. Add at least one to publish.
        </button>
      ) : (
        <ol className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {images.map((image, index) => (
            <li key={image.id} className="overflow-hidden rounded-md border">
              <div className="relative aspect-[3/4] bg-muted">
                <ProductImage src={image.url} alt={image.alt} sizes="200px" />
                {index === 0 ? (
                  <span className="absolute top-1.5 left-1.5 rounded bg-primary px-1.5 py-0.5 text-primary-foreground text-xs">
                    Card photo
                  </span>
                ) : null}
              </div>
              <div className="flex justify-between p-1">
                <div className="flex">
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    aria-label="Move earlier"
                    disabled={pending || index === 0}
                    onClick={() => run(() => moveProductImage({ imageId: image.id, direction: 'up' }))}
                  >
                    <ArrowUp className="size-4" />
                  </Button>
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    aria-label="Move later"
                    disabled={pending || index === images.length - 1}
                    onClick={() => run(() => moveProductImage({ imageId: image.id, direction: 'down' }))}
                  >
                    <ArrowDown className="size-4" />
                  </Button>
                </div>
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  className="text-destructive"
                  aria-label="Remove photo"
                  disabled={pending}
                  onClick={() => run(() => removeProductImage({ imageId: image.id }))}
                >
                  <Trash2 className="size-4" />
                </Button>
              </div>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
