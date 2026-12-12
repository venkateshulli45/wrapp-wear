'use client';

import { Heart } from 'lucide-react';
import { usePathname, useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { toast } from 'sonner';
import { toggleWishlist } from '@/app/(store)/cart/actions';
import { cn } from '@/lib/utils';

export function WishlistButton({
  productId,
  initialSaved,
  signedIn,
  variant = 'icon',
}: {
  productId: string;
  initialSaved: boolean;
  signedIn: boolean;
  variant?: 'icon' | 'button';
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [saved, setSaved] = useState(initialSaved);
  const [pending, startTransition] = useTransition();

  function toggle(event: React.MouseEvent) {
    event.preventDefault();
    if (!signedIn) {
      router.push(`/login?next=${encodeURIComponent(pathname)}`);
      return;
    }
    startTransition(async () => {
      const result = await toggleWishlist({ productId });
      if (!result.ok) return void toast.error(result.error);
      setSaved(result.data.saved);
      toast.success(result.data.saved ? 'Saved to your wishlist' : 'Removed from your wishlist');
      router.refresh();
    });
  }

  const label = saved ? 'Remove from wishlist' : 'Save to wishlist';
  if (variant === 'button') {
    return (
      <button
        type="button"
        onClick={toggle}
        disabled={pending}
        aria-pressed={saved}
        className="flex items-center gap-2 rounded-md border px-3 py-2 text-sm hover:bg-muted"
      >
        <Heart className={cn('size-4', saved && 'fill-destructive text-destructive')} />
        {saved ? 'Saved' : 'Wishlist'}
      </button>
    );
  }
  return (
    <button
      type="button"
      onClick={toggle}
      disabled={pending}
      aria-pressed={saved}
      aria-label={label}
      className="flex size-8 items-center justify-center rounded-full bg-white/90 shadow-sm hover:bg-white"
    >
      <Heart className={cn('size-4', saved ? 'fill-destructive text-destructive' : 'text-foreground')} />
    </button>
  );
}
