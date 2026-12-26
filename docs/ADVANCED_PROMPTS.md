# Advanced phase prompts (paste one at a time, commit after each)

## A0. Stability check
/plan Compare the code with SPEC.md. List what is missing or broken: 2D/3D sync, undo/redo, autosave, JSON import, all download formats, speed with 50+ items. Do not add features. After I approve, fix the list and add tests.

## A1. Update the spec
Add a "Version 2" section to SPEC.md: custom room shapes and multiple rooms, auto-furnish, budget estimate, high-quality render, share link, AR preview, offline use. Remove these from the "Not in version 1" list where they appear. Keep the rules of no login, no backend and no paid APIs. Show me the change only.

## A2. Real floor plans
/plan Support L-shaped and custom polygon rooms, and several connected rooms with shared walls, doors and windows. Migrate old saved designs to the new schema version without data loss. Test the migration.

## A3. Auto-furnish
Add "Suggest a layout". Use rules, not an AI API: room type, door and window positions, walking clearance of at least 0.6 m, items against suitable walls. Offer 3 options, each undoable. Keep the logic as tested pure functions.

## A4. Budget estimate
Add an editable price per catalog item and per square metre of paint and flooring. Show a live total in rupees, label it as an estimate, and include the item list and total in the PDF.

## A5. High-quality render
Add "Render photo" using path tracing (check the current docs of three-gpu-pathtracer and its compatibility first). Show progress, allow cancel, download as PNG, and fall back to the normal screenshot on weak devices.

## A6. Share without a server
Compress the design into the URL hash to make a share link that opens a read-only view with "Edit a copy". If the link would be too long, offer the JSON download instead. Validate everything read from the URL.

## A7. AR preview
Export the current furniture item or room as GLB and show it with Google's model-viewer, with "View in your space" on supported phones. Check scale is true to life. Hide the button where AR is unsupported.

## A8. Release
Make the app installable and usable offline (PWA), lazy-load heavy features, measure load time and frame rate before and after, run an accessibility check, update the README and deploy.
