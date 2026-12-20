# 2026-12-20
## Completed
- [x] Din utvikling: longer WHO reference range — range toggle Målinger / 0–2 / 0–3 / 0–5 år (default 0–5 år) (age-based X axis, band extends past latest measurement)
- [x] Project review → FEATURES.md

# 2026-11-02
## Completed
- [x] Image order should be editable, eg. i should be able to on pc just drag image to where i want it in grid or on mobile when finger-hold it should be come movable and then let me drag it to where i want → `SortableImageGrid`: mouse drag; touch = hold ~350 ms then drag; saves on drop (also in "Nytt minne" previews)
- [x] Text boxes when editing or writing new entries are a little small, can these be bigger and adjustable? → editor auto-fits text (min 240px) + vertical resize; new-entry textarea 10 rows, resizable
- [x] Image grids on diary entries create a separate column just for pictures, however if i have more text than images the text is broken also below the last image. In this case, could the text continue below the last images? → image grid floats on desktop so text wraps underneath; mobile unchanged (text, then images)
- [x] when i hover over images they zoom and display the original image, can you instead just zoom into the cropped image (e.g. the image the user initially sees in the grid)? → zoom now scales the cropped tile (object-cover), no switch to uncropped
- [x] When photos are loading from google photos (after having selected and continued from google photos) - can you make it more clear / inditace / have a loader for the photos or skeleton or some sort of indication? → spinner pill "Velg bilder i Google Photos-fanen…", then per-photo skeleton tiles + "Henter N bilder…"; picker API split into poll (GET) / import (POST, 4 parallel, EXIF-rotate); Avbryt now really stops polling

## Code review improvements (2026-11-02)
### Batch 1 — security & bugs
- [x] OAuth CSRF: sealed `state` (iron-session, 10 min expiry) + `lax` nonce cookie verified in callback
- [x] OAuth `userId` whitelisted (`primary` | `partner`) instead of free-form query param
- [x] Sanitize letter HTML with DOMPurify before rendering (LetterCard)
- [x] Tab date ranges: no overlap on boundary days (entry showed in two tabs)
### Batch 2 — deps & Gmail
- [x] `npm audit fix` (dompurify, nanoid, ws, qs, postcss) + sharp 0.34 → 0.35.5 (libvips/libheif CVEs)
- [x] Gmail body extraction: recurse MIME tree, prefer text/html → text/plain, skip attached files
- [x] Postboks perf: parallel message fetch (concurrency 10); images via `/api/emails/[id]/parts/[partId]` (immutable cache, raster-only, diary-address check) instead of base64 in page payload
### Batch 3 — Next 16 upgrade
- [x] Next 14.2.35 → 16.4.4, React 18 → 19 (clears critical Next + bundled postcss advisories)
- [x] Codemods: async `cookies()` / `params` / `searchParams` (20 files); `middleware.ts` → `proxy.ts`
- [x] Removed dead `lint` script (`next lint` gone in 16; ESLint was never installed)
### Batch 4 — cleanup
- [x] `@anthropic-ai/sdk` 0.89 → 1.4 (devDependency; OCR scripts API-compatible) — `npm audit`: 0 vulnerabilities
- [x] Removed/deleted media moved to `trash/` in bucket (recoverable, not hard-deleted); skipped if another entry still uses the file — `lib/storage.ts`
- [x] 4 diary tab pages → `components/layout/DiaryTabPage.tsx`; subtitles moved to `TAB_DEFINITIONS`
- [x] `MinimalCookieStore` casts → `getSession()`; always-true `isAuthenticated` prop removed from 6 components
- [x] Growth records: `PATCH`/`DELETE /api/growth/[id]` (validated) + "Alle målinger" list with inline edit / confirm-delete
- [x] Removed redundant `@types/dompurify` + `@types/sharp` (packages ship own types); `@anthropic-ai/sdk`, `dotenv` → devDependencies
- [x] `supabase/migrations/002_words.sql` reconstructed from live schema (word_entries + word_variants, idempotent)

# 2026-06-24
## Completed
- [x] Update favicon + Apple touch icon to Apple-style rounded square (white squircle bg behind duck)

# 2026-04-19
## In Progress

## Completed
- [x] Add new variants of the same word on the "din ordbok" page

## Completed
- [x] WHO reference bands overlaid on growth charts (p3–p97 fill + p50 dashed median, low opacity, no legend/hover)
- [x] Add new tab "Din utvikling" which displays height and weight measurements. They should displayed as interactive graphs, and mobile friendly. Migrate data from the same Supabase project, but from the scheme "barnshli" to scheme "sofia". Table is barnshli.growth_records. The user should also be able to upload new measurements (weight or height). 
- [x] Brev: written letters to Sofia stored in Supabase with rich-text formatting
  - [x] Supabase migration — sofia.letters table (id, title, content HTML, written_at, created_at)
  - [x] TypeScript type — Letter interface in lib/types.ts
  - [x] API routes — GET/POST /api/letters, PUT/DELETE /api/letters/[id]
  - [x] Tab — add "Brev" to lib/tabs.ts
  - [x] Page + Component — /brev with contentEditable editor + bold/italic/underline toolbar

# 2026-04-17
## In Progress

## Completed
- [x] Ordbok: center-align real word in evolution row (items-center, remove spacer)
- [x] Ordbok: base word (name + date) editable inline, PATCHes word_entries
- [x] Mobile nav: hamburger menu with dropdown, active tab label shown
- [x] Ordbok: variant edit/delete inline + inline evolution layout (Avo → Avoka → Avokado)
- [x] Ordbok: wire up to sofia.word_entries + sofia.word_variants with full CRUD
- [x] Tab transition: simple fade-in only (no AnimatePresence/exit), removed diary loading.tsx that caused skeleton flash
- [x] Upload progress bar with file counter and animated bar
- [x] Postboks skeleton loading state
- [x] Ordbok: remove "Ditt ord" label, keep canonical word styled differently
- [x] Remove images from diary entries (hover X button)
- [x] Remove word in ordbok (hover X button on chip)
- [x] Add image conversion to JPEG on upload and resize the image to max 2000px wide. 
- [x] Add possibility to remove a diary entry
- [x] Postboks: emails with photos not showing text body
- [x] Google Photos Picker: fix download (add Bearer token, use =d suffix)
- [x] Google Photos Picker: add to existing diary entries
- [x] AddEntryForm: image preview thumbnails with remove button
- [x] Postboks: 60/40 text/carousel side-by-side layout
- [x] Postboks: taller images, arrows+dots in bottom bar, click-to-zoom lightbox

## Completed
- [x] Remove inline image thumbnails from DiaryEntry (show images only in collage)
- [x] Make diary entries editable (fix typos / OCR errors)
- [x] Alternating text|image / image|text layout, images and text side by side
- [x] Image zoom on hover — smooth animation, ~50% screen, no crop
- [x] Dummy entry in Postboks so layout is visible
- [x] Din Ordbok redesign — word timeline with dates, wavy arrow, drop pronunciation, add Avokado example
- [x] Postboks: show image attachments with swipe/click carousel; dummy email with 3 example images
- [x] Ordbok: editable word + date fields, display actual word once, fix arrow alignment, 3 distinct arrow variants
- [x] Ordbok: compact chip layout (word·date inline), actual word inline with timeline in distinct italic terracotta chip
- [x] Diary collage: removed top collage, all entry images shown in polaroid-style column beside text
- [x] Diary layout: 60/40 text/image split, 2-col image grid, Framer Motion zoom on hover, mobile text-first
- [x] Diary: max-w-6xl layout, editable date, uncropped zoom (object-contain on hover), uniform image sizes

## Completed (Implementation)
- [x] Unit 1: Project scaffold, design system & configuration
- [x] Unit 2: Supabase schema migration & data layer
- [x] Unit 3: Auth layer — iron-session + middleware
- [x] Unit 4: Tab system, date range logic & navigation shell
- [x] Unit 5: Diary entry API & display
- [x] Unit 6: Add entry form & media upload
- [x] Unit 7: Polaroid collage component & Framer Motion animations
- [x] Unit 8: Postboks — Gmail API integration
- [x] Unit 9: Din ordbok static placeholder
- [x] Unit 10: Page transitions, mobile layout & design polish
- [x] Unit 11: Google Photos Picker import (optional)
- [x] Edit existing entry — add photo to existing diary entry
- [x] OCR import script — transcribe handwritten photos via Claude vision
