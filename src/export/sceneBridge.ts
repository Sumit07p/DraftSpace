import type { Camera, Object3D, Scene, WebGLRenderer } from 'three';

export interface SceneRenderContext {
  gl: WebGLRenderer;
  scene: Scene;
  camera: Camera;
}

export interface SceneExportHandle {
  captureSnapshot: (mime: 'image/png' | 'image/jpeg', backgroundHex: string) => string | null;
  getRoomGroup: () => Object3D | null;
  getRenderContext: () => SceneRenderContext | null;
}

let activeHandle: SceneExportHandle | null = null;

export function registerSceneExportHandle(handle: SceneExportHandle | null): void {
  activeHandle = handle;
}

export function getSceneExportHandle(): SceneExportHandle | null {
  return activeHandle;
}
