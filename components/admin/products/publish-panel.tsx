'use client';

import { useRouter } from 'next/navigation';
import { useTransition } from 'react';
import { toast } from 'sonner';
import { setProductStatus } from '@/app/(admin)/admin/(shell)/products/actions';
import { ProductStatusBadge } from '@/components/admin/products/product-status-badge';
import { Button } from '@/components/ui/button';
import type { ProductStatus } from '@/lib/db/schema/catalog';

export function PublishPanel({
  productId,
  slug,
  status,
  problems,
}: {
  productId: string;
  slug: string;
  status: ProductStatus;
  problems: string[];
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  function change(next: ProductStatus, message: string) {
    startTransition(async () => {
      const result = await setProductStatus({ id: productId, status: next });
      if (!result.ok) return void toast.error(result.error);
      toast.success(message);
      router.refresh();
    });
  }

  return (
    <section className="grid gap-3 rounded-lg border bg-card p-5">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-medium">On the store</h2>
        <ProductStatusBadge status={status} />
      </div>
      {status === 'active' ? (
        <p className="text-sm">
          Customers can see and buy this product.{' '}
          <a
            href={`/p/${slug}`}
            target="_blank"
            rel="noreferrer"
            className="text-primary underline-offset-4 hover:underline"
          >
            View on the store
          </a>
        </p>
      ) : problems.length > 0 ? (
        <div className="text-sm">
          <p className="mb-1">Before publishing:</p>
          <ul className="list-disc space-y-0.5 pl-5 text-muted-foreground">
            {problems.map((problem) => (
              <li key={problem}>{problem}</li>
            ))}
          </ul>
        </div>
      ) : (
        <p className="text-muted-foreground text-sm">Ready to publish.</p>
      )}
      <div className="flex flex-wrap gap-2">
        {status !== 'active' ? (
          <Button
            type="button"
            disabled={pending || problems.length > 0}
            onClick={() => change('active', 'Published. It’s live on the store.')}
          >
            Publish
          </Button>
        ) : (
          <Button
            type="button"
            variant="outline"
            disabled={pending}
            onClick={() => change('archived', 'Hidden from the store')}
          >
            Hide from store
          </Button>
        )}
        {status === 'archived' ? (
          <Button
            type="button"
            variant="ghost"
            disabled={pending}
            onClick={() => change('draft', 'Moved back to drafts')}
          >
            Back to draft
          </Button>
        ) : null}
      </div>
    </section>
  );
}
