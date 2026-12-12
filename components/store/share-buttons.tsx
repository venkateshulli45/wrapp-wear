'use client';

import { Link2, Share2 } from 'lucide-react';
import { toast } from 'sonner';

/** Share to WhatsApp, Facebook or copy the link; the phone's own share sheet when available. */
export function ShareButtons({ name, path }: { name: string; path: string }) {
  const url = () => `${window.location.origin}${path}`;
  const text = `${name} on Wrrap Wear`;

  return (
    <div className="flex flex-wrap items-center gap-2 text-sm">
      <span className="text-muted-foreground">Share</span>
      <button
        type="button"
        className="rounded-full border px-3 py-1 hover:bg-muted"
        onClick={() =>
          window.open(`https://wa.me/?text=${encodeURIComponent(`${text} ${url()}`)}`, '_blank', 'noopener')
        }
      >
        WhatsApp
      </button>
      <button
        type="button"
        className="rounded-full border px-3 py-1 hover:bg-muted"
        onClick={() =>
          window.open(`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url())}`, '_blank', 'noopener')
        }
      >
        Facebook
      </button>
      <button
        type="button"
        aria-label="Copy link"
        className="rounded-full border p-1.5 hover:bg-muted"
        onClick={async () => {
          await navigator.clipboard.writeText(url());
          toast.success('Link copied');
        }}
      >
        <Link2 className="size-4" />
      </button>
      <button
        type="button"
        aria-label="More ways to share"
        className="rounded-full border p-1.5 hover:bg-muted"
        onClick={async () => {
          if (navigator.share) await navigator.share({ title: text, url: url() }).catch(() => {});
          else {
            await navigator.clipboard.writeText(url());
            toast.success('Link copied');
          }
        }}
      >
        <Share2 className="size-4" />
      </button>
    </div>
  );
}
