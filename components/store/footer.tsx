import Link from 'next/link';
import { INFO_LINKS, SHOP_LINKS } from './info-links';

export function StoreFooter() {
  return (
    <footer className="mt-12 border-t bg-muted/50">
      <div className="mx-auto grid max-w-7xl gap-8 px-4 py-10 sm:grid-cols-3">
        <div>
          <p className="font-display text-2xl text-primary italic">Wrrap Wear</p>
          <p className="mt-2 max-w-xs text-muted-foreground text-sm">
            Clothes for the coast, from Visakhapatnam. Delivered across Visakhapatnam, Vizianagaram, Srikakulam and the
            Godavari districts.
          </p>
        </div>
        <FooterLinks title="Shop" links={SHOP_LINKS} />
        <FooterLinks title="Help" links={INFO_LINKS} />
      </div>
      <p className="border-t py-4 text-center text-muted-foreground text-xs">© {new Date().getFullYear()} Wrrap Wear</p>
    </footer>
  );
}

function FooterLinks({ title, links }: { title: string; links: { href: string; label: string }[] }) {
  return (
    <div>
      <p className="mb-2 font-medium text-sm">{title}</p>
      <ul className="grid gap-1.5 text-muted-foreground text-sm">
        {links.map((link) => (
          <li key={link.href}>
            <Link href={link.href} className="hover:text-foreground">
              {link.label}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
