# Amies Spa public website

Independent React/Vite website source. This repository is separate from the admin app repository.

## Local development

1. Copy `.env.example` to `.env.local` and set the Firebase web app values for the same Firebase project used by the admin app.
2. Run `npm install`, then `npm run dev`.

The website only reads the intentionally published projection documents at `publicCatalog/services/items/*` and `publicCatalog/products/items/*`. It does not read customers, appointments, payments, internal service settings, or bookings. No customer login or online booking flow exists here.

The admin app must publish each service/product to its public catalog. Product and service images are entered as public image URLs; do not put customer photos or private files in these fields.

## Firestore rules

Merge this rule into the rules deployed with the admin project:

```text
match /publicCatalog/{group}/items/{itemId} {
  allow read: if true;
  allow write: if request.auth != null;
}
```

Keep existing admin-only rules for every other collection. A public catalog projection contains only fields suitable for anyone to read.

## Hosting

The source can be deployed independently to GitHub Pages, Firebase Hosting, or another static host. Set the host's SPA fallback to `index.html` for routes `/dich-vu/*` and `/my-pham/*`.
