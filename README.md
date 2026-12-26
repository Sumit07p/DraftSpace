# Draftspace — 3D Home Interior Designer

A browser-based 2D/3D home interior designer built with React 19, TypeScript (strict), Three.js (`@react-three/fiber`, `@react-three/drei`), Zustand, and jsPDF. No login, no registration, no backend, and no paid APIs — installable as an offline-ready PWA.

> **Screenshots:** Add screenshots of the Home screen, 2D Floor Plan, 3D Orbit (Day & Evening), Multi-Room Suite, Auto-Furnish, and Render Photo views in `docs/screenshots/` after running locally.

## Version 1 & Version 2 Features

- **No-login workflow**: Start from a blank shell or 7 templates (**Living Room**, **Bedroom**, **Kitchen**, **Study**, **Blank Room**, **L-Shape Living**, **2-Room Suite**), or restore your last autosaved design on reload.
- **2D drafting floor plan**: Architectural SVG plan with subtle grid, North arrow, 1 m graphic scale bar, thin blueprint dimension lines, **draggable walls** (rectangular rooms), **draggable corner vertices** (L-shapes & custom polygons), **doors** with swing arcs, **windows** with double-line glazing, sub-dimensions for selected openings, and keyboard `Enter`/`Space` selection.
- **Real floor plans (Schema v2)**: Support for L-shaped rooms, custom polygons, and connected multi-room suites with **deduplicated shared interior walls** and per-room finishes. Automatically migrates legacy **`v1`** designs into **`v2`** with zero data loss.
- **Synced 3D Orbit & First-Person Walkthrough**: Watertight wall splitting around doors/windows (no CSG library), camera-facing section-cut cutaway walls, procedural offline PBR textures (`oak`, `walnut`, `tile`, `concrete`, `carpet`, `plaster`, `paint`, `brick`, `panel`), soft shadows, **Day / Evening** presets (warm pendant light & glowing lamps), and eye-level (`1.6 m`) Walkthrough with `WASD`/Arrows clamped inside the walls.
- **30-item furniture catalog**: Single-file catalog (`src/data/catalog.ts`) with search, category filter, drag-and-drop into both 2D and 3D (or click `+`), move, rotate, resize, duplicate, delete, grid & wall snapping, rotated corner clamping, and Separating Axis Theorem (SAT) overlap warnings (rugs exempt). Optional lazy-loaded CC0 `.glb` support with procedural fallback.
- **Rule-based Auto-Furnish ("Suggest a layout")**: Pure deterministic rules (no AI API) respecting room type, doorway keep-out zones, windows, and ≥ `0.6 m` walking clearance — offering 3 undoable options per room type with mini SVG previews.
- **Live Budget Estimate (`₹`)**: Default INR prices per catalog item plus editable `₹/m²` rates for wall paint/finish and flooring (net wall area subtracts doors & windows). Clearly labelled as an estimate and included in the PDF report.
- **Downloads & Progressive Photo Render**:
  - **Render photo**: Zero-dependency progressive WebGL supersampled renderer (Halton jitter + soft area-light shadow accumulation) with live progress, cancel, PNG download, and automatic fallback to standard screenshot on weaker GPUs.
  - **PNG / JPG**: High-resolution 3D snapshot (JPG composites onto active Day/Evening background).
  - **PDF**: Landscape A4 architectural sheet with **rotated vector 2D floor plan & door swing arcs**, 3D snapshot, item schedule, and estimated INR budget summary.
  - **GLB / OBJ**: Clean mesh-only 3D exports at 1:1 metre scale for Blender and 3D viewers (helper lines & section caps stripped).
  - **JSON**: Editable schema-versioned (`v2`) design file with defensive validation.
- **Share without a server**: Compresses the design into the URL hash (`deflate-raw` + base64url fallback, `512 KB` decompression cap, full validator) opening a **read-only view** with **"Edit a copy"** (pauses autosave so shared links never overwrite your local design). Falls back to JSON download if a link would exceed `8,000` characters.
- **AR preview**: Lazy-loads Google's `<model-viewer>` for the whole room or selected item at fixed `1:1` metre scale (`"View in your space"`). **Hidden automatically** on unsupported desktop browsers.
- **Offline PWA**: Ships with `manifest.webmanifest`, blueprint SVG app icon, and a cache-first service worker (`public/sw.js`) registered in production builds.

## Performance (Measured Before vs After A8 Code Splitting)

| Asset | Before A8 | After A8 | Change |
|---|---:|---:|---:|
| Initial JS (`index.js`) | `1,883.45 kB` (`539.08 kB` gzip) | **`726.50 kB` (`204.98 kB` gzip)** | **−62% gzip** |
| 3D Viewport (`RoomCanvas3D.js`) | bundled | `692.76 kB` (`186.88 kB` gzip) | lazy-loaded |
| Exporters (`exporters.js`) | bundled | `446.73 kB` (`143.41 kB` gzip) | lazy-loaded |
| Feature Modals (5 chunks) | bundled | `2.95–10.28 kB` each | lazy-loaded |

## Accessibility Checklist
- Visible keyboard focus outlines (`:focus-visible`) in blueprint `#2457A7`.
- Plain-language button labels and `aria-label` on icon-only controls.
- `role="dialog" aria-modal="true"` on all modals and `role="alert"` / `aria-live="polite"` on errors and status toasts.
- Keyboard `Enter`/`Space` selection on 2D floor plan openings and furniture items.
- Full keyboard shortcuts (`?` dialog to inspect all shortcuts).

## Keyboard Shortcuts

| Shortcut | Action |
|---|---|
| `Ctrl / Cmd + Z` | Undo (50-step coalesced history) |
| `Ctrl / Cmd + Y` / `Ctrl + Shift + Z` | Redo |
| `Ctrl / Cmd + D` | Duplicate selected item |
| `R` / `Shift + R` | Rotate selected item ±90° |
| `Delete` / `Backspace` | Delete selected item or opening |
| `G` | Toggle grid & wall snap |
| `U` | Switch metres / feet display (stored in metres) |
| `1` / `2` / `3` | 2D Plan / 3D Orbit / Walkthrough |
| `WASD` / `Arrow keys` | Move in Walkthrough mode |
| `L` | Toggle Day / Evening lighting |
| `Escape` | Clear selection / exit Walkthrough |
| `?` | Keyboard shortcuts dialog |

## Scripts

```bash
npm install
npm run dev         # Start local dev server
npm run typecheck   # Strict TypeScript check
npm test            # Run 11 Vitest suites (47 unit, migration & stress tests)
npm run build       # Build static offline-ready bundle into dist/
npm run preview     # Preview built dist/ bundle locally
```

## Deployment

`npm run build` outputs a pure static site in `dist/` (including `manifest.webmanifest`, `icon.svg`, and `sw.js`) with zero backend or environment variables required — ready to deploy manually to Vercel, Netlify, or any static host.

## Credits

See [CREDITS.md](./CREDITS.md) for font, procedural texture, optional GLB model guidance, and open-source library licences.
