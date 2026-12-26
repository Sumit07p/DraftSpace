import { describe, expect, it } from 'vitest';
import {
  BoxGeometry,
  BufferGeometry,
  Group,
  Line,
  LineBasicMaterial,
  Mesh,
  MeshBasicMaterial,
} from 'three';
import {
  buildCleanMeshClone,
  computePdfPlanTransform,
} from '../exporters';

describe('export helper functions', () => {
  it('computes a fitted PDF floor plan transform inside target rectangle', () => {
    const t = computePdfPlanTransform(6, 4, 12, 26, 148, 112, 18);
    expect(t.cx).toBeCloseTo(12 + 74, 5);
    expect(t.cy).toBeCloseTo(26 + 56, 5);
    expect(t.scale).toBeCloseTo(Math.min((148 - 36) / 6, (112 - 36) / 4), 5);
    expect(6 * t.scale).toBeLessThanOrEqual(148 - 36 + 0.001);
    expect(4 * t.scale).toBeLessThanOrEqual(112 - 36 + 0.001);
  });

  it('clones only visible non-helper meshes for GLB and OBJ export', () => {
    const root = new Group();
    const realMesh = new Mesh(new BoxGeometry(1, 1, 1), new MeshBasicMaterial());
    realMesh.name = 'sofa-seat';
    realMesh.position.set(2, 0.5, -1);
    root.add(realMesh);

    const helperCap = new Mesh(new BoxGeometry(1, 0.01, 1), new MeshBasicMaterial());
    helperCap.name = 'helper-cap';
    root.add(helperCap);

    const hiddenMesh = new Mesh(new BoxGeometry(1, 1, 1), new MeshBasicMaterial());
    hiddenMesh.visible = false;
    root.add(hiddenMesh);

    const outline = new Line(new BufferGeometry(), new LineBasicMaterial());
    root.add(outline);

    const cleaned = buildCleanMeshClone(root);
    expect(cleaned.children).toHaveLength(1);
    const exported = cleaned.children[0] as Mesh;
    expect(exported.name).toBe('sofa-seat');
    expect(exported.position.x).toBeCloseTo(2, 5);
    expect(exported.position.y).toBeCloseTo(0.5, 5);
    expect(exported.position.z).toBeCloseTo(-1, 5);
  });
});
