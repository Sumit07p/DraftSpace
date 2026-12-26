# Project rules: 3D home interior designer (web)

## Product
- Users design a home interior in 3D in the browser.
- No login, no registration, no backend, no paid APIs.
- Read SPEC.md before planning or coding.

## Stack
- Vite + React + TypeScript (strict)
- three.js with @react-three/fiber and @react-three/drei
- zustand for state, jsPDF for PDF export
- Install the latest stable versions that are compatible with each other. Check official docs before using an API you are unsure of.

## Code rules
- One source of truth: a serialisable Design object in the store. The 2D view, 3D view and exporters all read from it.
- Store lengths in metres. Convert to feet only for display.
- Furniture is defined in one catalog file (id, name, category, size, model, colours). Adding an item must not require other code changes.
- Small components; geometry maths as pure functions with unit tests (Vitest).
- Lazy-load 3D models and dispose of unused geometries and textures.

## Working rules
- Build one phase at a time, then stop for my review.
- After each phase run the type check, tests and build, then test the feature in the browser and show screenshots.
- Do not add features or libraries that are not in SPEC.md without asking.
- Use only CC0 or properly licensed assets and record each source in CREDITS.md.
- Explain key decisions in simple words so I can describe the project in interviews.
