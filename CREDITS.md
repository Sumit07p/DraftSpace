# Credits & Asset Sources

Draftspace uses only open-source libraries, self-generated procedural textures, and properly licensed fonts. No paid APIs or copyrighted third-party assets are included.

## Typography
- **Figtree** (SIL Open Font License 1.1) — loaded from Google Fonts with a system sans-serif fallback.

## 3D Surface Materials & Textures
- **Floor & wall materials** (`oak`, `walnut`, `tile`, `concrete`, `carpet`, `plaster`, `paint`, `brick`, `panel`) — generated procedurally in-browser via HTML5 `<canvas>` in `src/three/materials.ts`. Original work, CC0 / public domain equivalent.

## 3D Furniture Shapes
- **Procedural proxy shapes** — built from Three.js geometric primitives in `src/components/Editor/Furniture3D.tsx`. Original work, CC0 / public domain equivalent.
- **Optional CC0 GLB models** — `src/data/catalog.ts` supports an optional `model` field per catalog item. Adding a CC0 `.glb` file (for example from [Kenney](https://kenney.nl/assets) or [Poly Haven](https://polyhaven.com/models)) under `public/models/` automatically lazy-loads it in the 3D scene with fallback to the procedural shape. Please record every added model's author, URL, and licence here.

## Core Open-Source Libraries
- **React** & **React DOM** (MIT)
- **Vite** & **Vitest** (MIT)
- **TypeScript** (Apache 2.0)
- **Three.js** (MIT)
- **@react-three/fiber** & **@react-three/drei** (MIT)
- **Zustand** (MIT)
- **jsPDF** (MIT)
