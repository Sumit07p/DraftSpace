# Prompts for Antigravity (paste one at a time)

## 0. Plan
/plan Read AGENTS.md and SPEC.md. Do not write code yet. Give me a folder structure, the Design data model, a phase-by-phase task list and the main technical risks. Ask me about anything unclear.

## 1. Skeleton
Implement phase 1: project setup, home page, editor layout, the Design store, and a rectangular room shown in 3D with orbit controls and editable dimensions. Stop when done.

## 2. 2D floor plan
Add the 2D plan view: draggable walls, dimension labels, doors and windows. 2D and 3D must stay in sync.

## 3. Furniture
Add the catalog and drag-and-drop placement. Build the furniture from simple shapes for now. Add select, move, rotate, resize, duplicate, delete, snapping, boundary limits and overlap warnings.

## 4. Editing comfort and saving
Add undo/redo, shortcuts, metre/feet switch, autosave, and JSON export/import.

## 5. Look
Add materials, colours, lighting presets, shadows and first-person walkthrough. Then replace the simple shapes with optimised CC0 GLB models and list sources in CREDITS.md.

## 6. Downloads
Add PNG, JPG, PDF, GLB and OBJ export. Download each one, open it and check that it is correct.

## 7. Test and deploy
Act as a tester trying to break the app: huge or zero room sizes, broken JSON import, 100 items, small screens, full browser storage. Fix what fails, write a README with screenshots, and prepare deployment to Vercel.

## When something breaks
Bug: [what I did]. Expected: [x]. Actual: [y]. Reproduce it in the browser, find the root cause, explain it, then fix it with the smallest change and add a test.
