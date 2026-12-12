# Wrrap Wear — product catalog, storefront and checkout (design)

Builds on `2026-12-12-wrrap-wear-design.md` (phases 2–4). The owner asked for a Flipkart-style shop: staff
create and publish products; customers see product cards, pick a size, add to cart and buy.

## Decisions

- **Who creates products:** anyone with `catalog:manage` (Super Admin, Admin, Catalog Manager). New
  products start as **Draft**; **Publish** puts them on the store only when they have at least one photo,
  a price no higher than the MRP, a description and at least one size in stock; **Hide** takes them off.
- **Payment:** cash on delivery works end to end, plus **Cashfree online payment in test (sandbox) mode**,
  enabled once Cashfree keys are saved in Settings > External apps (owner's choice "A"). COD orders are
  confirmed straight away; online orders wait for Cashfree to report payment (return page or webhook) and
  are cancelled automatically, with stock released, if unpaid after 30 minutes.
- **Customer sign-in:** mobile number + password (no SMS yet). Email is optional. Staff keep `/admin/login`.
  The cart works without signing in (kept in the browser) and is merged into the account at sign-in;
  checkout, wishlist and My orders need sign-in (brief: "login through mobile number" to buy).
- **Delivery area:** PIN codes are accepted for the five districts by their first three digits
  (530 Visakhapatnam zone A; 531 Visakhapatnam rural, 535 Vizianagaram, 532 Srikakulam, 533 East Godavari,
  534 West Godavari — zone B). Live Delhivery serviceability checks come with the shipping phase.
- **Prices:** MRP and selling price per product (a size can override the price); "% off" is derived. Delivery
  is free; the COD extra charge, COD order limit and online-payment discount come from Store settings.
- **Stock:** reserved when an order is placed (locked rows, never below zero); returned on cancel.
- **Photos:** uploaded from the admin (JPEG, PNG or WebP, up to 5 MB, checked by file content), stored on
  the server's disk under `uploads/` and served from `/media/…` with long cache headers.
- **Store pages:** logo splash once per visit → home (category chips, New Arrivals, Best Sellers) →
  product listing with filters (category, size, price sort, search) → product page (gallery, price with
  MRP struck and % off, size picker, size chart, fabric, wash/care, description, wishlist, share) → cart →
  checkout (address with PIN check, payment method, summary) → confirmation → My orders with tracking
  timeline. A profile menu holds New Arrivals, Best Sellers, About, Contact, FAQ, Track Order and the
  policies (brief). Policy pages render the CMS pages already seeded. Track Order also works without
  signing in (order number + mobile).
- **Customers can cancel** their own order before it is packed (permission matrix "cancel own").
- **Not in this round:** coupons, home banners and admin editing of policy pages (next round); Delhivery
  booking, returns and refunds (shipping phase); OTP sign-in (needs an SMS provider).

## Look

Storefront has its own identity, separate from the admin console: white surface, ink text (#1B1F2A),
deep sea-teal brand colour (#0E5E6F), Flipkart-style green for discounts (#1E8E3E), saffron "Buy now"
(#F2A900 on ink text). Type: Figtree for everything, Fraunces for the Wrrap Wear wordmark. Mobile first:
2-column product grid on phones, 4–5 on desktop; sticky "Add to cart / Buy now" bar on phone product
pages. The memorable element is the product card's price block (large price, struck MRP, green % off).
