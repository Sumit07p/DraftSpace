# Specification: 3D home interior designer

## Goal
A visitor opens the site and, without an account, creates a room layout, furnishes it, views it in 3D and downloads it.

## Screens
1. Home: a short explanation, "Start designing", "Open a saved design", and room templates (bedroom, living room, kitchen, study, blank).
2. Editor: catalog on the left, canvas in the centre, properties of the selected item on the right, toolbar on top.

## Features (version 1)
- Room: set length, width and height; drag walls in 2D; add doors and windows.
- Views: 2D floor plan (top down, with dimensions), 3D orbit, first-person walkthrough.
- Furniture: about 30 items (bed, sofa, chair, table, wardrobe, kitchen units, lamp, rug, plant, decor).
- Editing: drag and drop, move, rotate, resize, duplicate, delete; snap to grid and walls; warn on overlap; keep items inside the room.
- Finishes: wall colour, floor and wall materials, furniture colour.
- Lighting: day and evening presets.
- Undo/redo, keyboard shortcuts, metre/feet switch.
- Autosave to browser storage; restore on reload.

## Downloads
| Format | Content |
|---|---|
| PNG / JPG | Current 3D view, high resolution |
| PDF | Floor plan with dimensions, 3D snapshot, item list |
| GLB | Full 3D scene for Blender and other viewers |
| OBJ | 3D geometry |
| JSON | Editable design file that can be re-imported |

Validate imported JSON and include a schema version.

## Design direction
Feel: an architect's drafting table. The canvas is the focus; panels stay quiet.
- Colours: paper #F5F7F6, ink #1C2B33, blueprint #2457A7, rule #CDD5D8, selection #D99A00
- Font: Figtree with a system sans fallback
- The 2D plan looks like a real drawing, with thin dimension lines.
- Plain button labels ("Download PDF", "Add window").
- Works on laptop and tablet; on phones allow viewing and simple edits.

## Quality
- Smooth on an ordinary laptop (aim for 60 fps with 50 items).
- Visible keyboard focus and clear error messages.

## Not in version 1
Accounts, cloud saving, payments, AI API suggestions, multiple floors.

## Version 2
All Version 1 rules still apply: **no login, no backend, no paid APIs**.
- **Custom room shapes & multiple rooms**: L-shaped and custom polygon rooms, plus multiple connected rooms with shared walls, doors, and windows (with safe `v1 -> v2` design migration).
- **Auto-furnish**: Rule-based "Suggest a layout" (no AI API) respecting room type, door/window positions, wall placement, and >= 0.6 m walking clearance — offering 3 undoable options.
- **Budget estimate**: Editable prices per catalog item and per m² of wall paint and flooring, showing a live estimated total in rupees (`₹`) and including the breakdown in the PDF export.
- **High-quality render**: Optional path-traced "Render photo" mode with progress, cancel, PNG download, and automatic fallback to standard screenshot on weaker devices.
- **Share without a server**: Compressed design encoded in the URL hash opening a read-only view with "Edit a copy" (with strict URL validation and JSON download fallback if the link is too long).
- **AR preview**: GLB preview via Google's `<model-viewer>` with true-to-life scale and "View in your space" on supported mobile devices (hidden where unsupported).
- **Offline use (PWA)**: Installable web app that works offline, with lazy-loaded heavy features and verified load-time / FPS / accessibility checks.
