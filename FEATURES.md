# Feature ideas

Suggestions from a read-through of the project (2026-12-20). Ordered roughly by value for effort within each section.

## Din utvikling
- [x] **Longer reference range** — range toggle (Målinger / 0–2 år / 0–5 år) on the charts. Age-based X axis, so the WHO band continues beyond the latest measurement (data in `public/data/who/` already goes to 60 months).
- [ ] **Percentile badge** — show "p62" next to latest weight/height by interpolating the WHO table (cards currently show only the raw value).
- [ ] **Head circumference** — third measurement type (needs a column + WHO head-circumference table).
- [ ] **Smooth WHO curves** — table is monthly to 12 mo, then 3-monthly; interpolate (or use LMS data) so the band isn't piecewise-linear.
- [ ] **Corrected-age / sex from config** — `weight-for-age-boys.json` exists but the page hardcodes girls; pick via env/config.
- [ ] **Milestones on the chart** — mark first steps, first word (from Ordbok) and diary entries on the timeline.
- [ ] **Pinch/scroll zoom on charts** — touch-friendly range selection.

## Dagbok (entries)
- [ ] **Search** across all entries (text + date), with highlights.
- [ ] **"På denne dagen"** — surface entries/photos from the same date in earlier months/years.
- [ ] **Video support** — the spec lists video; confirm upload, thumbnails and playback work.
- [ ] **Draft autosave** — keep unsaved text in localStorage so a mobile browser reload doesn't lose a long entry.
- [ ] **Photo captions & lightbox** — swipeable full-screen viewer with optional caption per image.
- [ ] **Tags** (e.g. "første gang", "reise") + filter.

## Ordbok
- [ ] **Audio recordings** per word (in the original spec: "optional audio").
- [ ] **Vocabulary-size chart** — cumulative words over time, reusing the growth chart component.
- [ ] **Extract `LineChart`** to `components/ui/` so Ordbok and Utvikling share it.

## Brev / Postboks
- [ ] **Scheduled letters** — "open on 18th birthday" (hide content until a date).
- [ ] **Email sync caching** — cache Gmail list server-side (or `revalidate`) to avoid refetching every visit.
- [ ] **Attachments/PDF** in letters.

## Sharing & access
- [ ] **Read-only family link** (grandparents) with a separate session role; only owners can edit.
- [ ] **Export** — PDF/printable "book" per year, plus a full JSON/ZIP backup (media included).
- [ ] **Offline/PWA** — manifest + service worker so it can be added to the home screen and read offline.

## Engineering
- [ ] **Tests** — `TEST_CASES.md` is a manual checklist; add Vitest for `lib/tabs.ts` date ranges, `lib/gmail.ts` parsing (tests existed ad hoc) and growth API validation.
- [ ] **Input validation** — shared zod schemas for API routes (growth, words, letters, entries).
- [ ] **Rate-limit login** — single-password auth has no brute-force protection.
- [ ] **CI** — `tsc --noEmit` + `next build` on push (ESLint is not installed; add it).
- [ ] **Image pipeline** — generate resized variants/`next/image` instead of serving originals in the grid.
- [ ] **Error/empty states** — several pages silently swallow Supabase errors (`catch {}`); show a message instead.
- [ ] **Docs drift** — SPEC.md still says single-password auth and a static Ordbok; update to current behaviour.
