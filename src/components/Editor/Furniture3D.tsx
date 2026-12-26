import {
  Component,
  memo,
  Suspense,
  useEffect,
  useMemo,
  type ReactNode,
} from 'react';
import { Line, useGLTF } from '@react-three/drei';
import { Box3, Vector3, type Material, type Mesh } from 'three';
import { getCatalogItem, type FurnitureShape } from '../../data/catalog';
import type { FurnitureItem, LightingPreset } from '../../types/design';

function FurnitureMeshParts({
  shape,
  w,
  d,
  h,
  color,
  isEvening,
}: {
  shape: FurnitureShape;
  w: number;
  d: number;
  h: number;
  color: string;
  isEvening: boolean;
}) {
  switch (shape) {
    case 'rug':
      return (
        <mesh position={[0, Math.max(0.008, h / 2), 0]} receiveShadow>
          <boxGeometry args={[w, Math.max(0.012, h), d]} />
          <meshStandardMaterial color={color} roughness={0.96} metalness={0} />
        </mesh>
      );

    case 'sofa': {
      const legH = Math.min(0.1, h * 0.14);
      const seatH = h * 0.42;
      const backT = Math.min(0.2, d * 0.24);
      const armW = Math.min(0.16, w * 0.11);
      return (
        <group>
          <mesh position={[0, legH + seatH / 2, backT * 0.3]} castShadow receiveShadow>
            <boxGeometry args={[w, seatH, d - backT * 0.6]} />
            <meshStandardMaterial color={color} roughness={0.86} />
          </mesh>
          <mesh position={[0, legH + h * 0.48, -d / 2 + backT / 2]} castShadow receiveShadow>
            <boxGeometry args={[w, h - legH, backT]} />
            <meshStandardMaterial color={color} roughness={0.88} />
          </mesh>
          <mesh position={[-w / 2 + armW / 2, legH + h * 0.34, 0.02]} castShadow receiveShadow>
            <boxGeometry args={[armW, h * 0.68, d * 0.94]} />
            <meshStandardMaterial color={color} roughness={0.86} />
          </mesh>
          <mesh position={[w / 2 - armW / 2, legH + h * 0.34, 0.02]} castShadow receiveShadow>
            <boxGeometry args={[armW, h * 0.68, d * 0.94]} />
            <meshStandardMaterial color={color} roughness={0.86} />
          </mesh>
          {[
            [-w / 2 + 0.08, -d / 2 + 0.08],
            [w / 2 - 0.08, -d / 2 + 0.08],
            [-w / 2 + 0.08, d / 2 - 0.08],
            [w / 2 - 0.08, d / 2 - 0.08],
          ].map(([lx, lz], i) => (
            <mesh key={i} position={[lx, legH / 2, lz]} castShadow>
              <cylinderGeometry args={[0.028, 0.022, legH, 8]} />
              <meshStandardMaterial color="#4A3A2C" roughness={0.7} />
            </mesh>
          ))}
        </group>
      );
    }

    case 'armchair': {
      const seatH = h * 0.44;
      const backT = Math.min(0.18, d * 0.24);
      const armW = Math.min(0.13, w * 0.16);
      return (
        <group>
          <mesh position={[0, seatH / 2 + 0.06, backT * 0.2]} castShadow receiveShadow>
            <boxGeometry args={[w, seatH, d - backT * 0.4]} />
            <meshStandardMaterial color={color} roughness={0.86} />
          </mesh>
          <mesh position={[0, h * 0.52, -d / 2 + backT / 2]} castShadow receiveShadow>
            <boxGeometry args={[w, h * 0.9, backT]} />
            <meshStandardMaterial color={color} roughness={0.88} />
          </mesh>
          <mesh position={[-w / 2 + armW / 2, h * 0.36, 0]} castShadow receiveShadow>
            <boxGeometry args={[armW, h * 0.62, d * 0.9]} />
            <meshStandardMaterial color={color} roughness={0.86} />
          </mesh>
          <mesh position={[w / 2 - armW / 2, h * 0.36, 0]} castShadow receiveShadow>
            <boxGeometry args={[armW, h * 0.62, d * 0.9]} />
            <meshStandardMaterial color={color} roughness={0.86} />
          </mesh>
        </group>
      );
    }

    case 'ottoman':
    case 'bench':
      return (
        <group>
          <mesh position={[0, h * 0.62, 0]} castShadow receiveShadow>
            <boxGeometry args={[w, h * 0.46, d]} />
            <meshStandardMaterial color={color} roughness={0.85} />
          </mesh>
          {[
            [-w / 2 + 0.06, -d / 2 + 0.06],
            [w / 2 - 0.06, -d / 2 + 0.06],
            [-w / 2 + 0.06, d / 2 - 0.06],
            [w / 2 - 0.06, d / 2 - 0.06],
          ].map(([lx, lz], i) => (
            <mesh key={i} position={[lx, h * 0.22, lz]} castShadow>
              <cylinderGeometry args={[0.025, 0.02, h * 0.44, 8]} />
              <meshStandardMaterial color="#4A3A2C" roughness={0.7} />
            </mesh>
          ))}
        </group>
      );

    case 'bed': {
      const frameH = Math.min(0.24, h * 0.28);
      const mattressH = Math.min(0.24, h * 0.26);
      const headT = 0.09;
      const pillowCount = w >= 1.25 ? 2 : 1;
      const pillowW = (w - 0.22) / pillowCount - 0.06;
      return (
        <group>
          <mesh position={[0, frameH / 2, 0]} castShadow receiveShadow>
            <boxGeometry args={[w, frameH, d]} />
            <meshStandardMaterial color="#7A5C43" roughness={0.75} />
          </mesh>
          <mesh position={[0, h / 2, -d / 2 + headT / 2]} castShadow receiveShadow>
            <boxGeometry args={[w, h, headT]} />
            <meshStandardMaterial color="#684D37" roughness={0.78} />
          </mesh>
          <mesh position={[0, frameH + mattressH / 2, headT * 0.3]} castShadow receiveShadow>
            <boxGeometry args={[w * 0.94, mattressH, d - headT * 1.1]} />
            <meshStandardMaterial color={color} roughness={0.9} />
          </mesh>
          <mesh position={[0, frameH + mattressH + 0.012, d * 0.12]} castShadow receiveShadow>
            <boxGeometry args={[w * 0.96, 0.03, d * 0.62]} />
            <meshStandardMaterial color="#F2F2EF" roughness={0.92} />
          </mesh>
          {Array.from({ length: pillowCount }).map((_, i) => {
            const px =
              pillowCount === 1
                ? 0
                : (i === 0 ? -1 : 1) * (pillowW / 2 + 0.04);
            return (
              <mesh
                key={i}
                position={[px, frameH + mattressH + 0.055, -d / 2 + headT + 0.26]}
                castShadow
              >
                <boxGeometry args={[pillowW, 0.11, 0.36]} />
                <meshStandardMaterial color="#FFFFFF" roughness={0.92} />
              </mesh>
            );
          })}
        </group>
      );
    }

    case 'table':
    case 'desk': {
      const topT = Math.min(0.05, h * 0.1);
      const legH = Math.max(0.1, h - topT);
      const inset = 0.06;
      return (
        <group>
          <mesh position={[0, h - topT / 2, 0]} castShadow receiveShadow>
            <boxGeometry args={[w, topT, d]} />
            <meshStandardMaterial color={color} roughness={0.58} />
          </mesh>
          {[
            [-w / 2 + inset, -d / 2 + inset],
            [w / 2 - inset, -d / 2 + inset],
            [-w / 2 + inset, d / 2 - inset],
            [w / 2 - inset, d / 2 - inset],
          ].map(([lx, lz], i) => (
            <mesh key={i} position={[lx, legH / 2, lz]} castShadow>
              <boxGeometry args={[0.05, legH, 0.05]} />
              <meshStandardMaterial color="#4B4F54" roughness={0.62} />
            </mesh>
          ))}
        </group>
      );
    }

    case 'round-table': {
      const r = Math.min(w, d) / 2;
      const topT = 0.045;
      return (
        <group>
          <mesh position={[0, h - topT / 2, 0]} castShadow receiveShadow>
            <cylinderGeometry args={[r, r, topT, 28]} />
            <meshStandardMaterial color={color} roughness={0.58} />
          </mesh>
          <mesh position={[0, (h - topT) / 2, 0]} castShadow>
            <cylinderGeometry args={[0.055, 0.08, h - topT, 16]} />
            <meshStandardMaterial color="#4B4F54" roughness={0.62} />
          </mesh>
          <mesh position={[0, 0.02, 0]} castShadow receiveShadow>
            <cylinderGeometry args={[r * 0.45, r * 0.48, 0.04, 24]} />
            <meshStandardMaterial color="#4B4F54" roughness={0.62} />
          </mesh>
        </group>
      );
    }

    case 'chair': {
      const seatY = h * 0.52;
      const legH = seatY - 0.02;
      const inset = 0.05;
      return (
        <group>
          <mesh position={[0, seatY, 0]} castShadow receiveShadow>
            <boxGeometry args={[w, 0.045, d]} />
            <meshStandardMaterial color={color} roughness={0.82} />
          </mesh>
          <mesh position={[0, seatY + (h - seatY) / 2, -d / 2 + 0.025]} castShadow receiveShadow>
            <boxGeometry args={[w * 0.94, h - seatY, 0.045]} />
            <meshStandardMaterial color={color} roughness={0.82} />
          </mesh>
          {[
            [-w / 2 + inset, -d / 2 + inset],
            [w / 2 - inset, -d / 2 + inset],
            [-w / 2 + inset, d / 2 - inset],
            [w / 2 - inset, d / 2 - inset],
          ].map(([lx, lz], i) => (
            <mesh key={i} position={[lx, legH / 2, lz]} castShadow>
              <cylinderGeometry args={[0.02, 0.018, legH, 8]} />
              <meshStandardMaterial color="#3A4045" roughness={0.65} />
            </mesh>
          ))}
        </group>
      );
    }

    case 'wardrobe':
    case 'cabinet':
    case 'tv-console':
    case 'fridge':
      return (
        <group>
          <mesh position={[0, h / 2, 0]} castShadow receiveShadow>
            <boxGeometry args={[w, h, d]} />
            <meshStandardMaterial
              color={color}
              roughness={shape === 'fridge' ? 0.34 : 0.62}
              metalness={shape === 'fridge' ? 0.25 : 0.04}
            />
          </mesh>
          <mesh position={[0, h / 2, d / 2 + 0.004]}>
            <boxGeometry args={[0.012, h * 0.92, 0.008]} />
            <meshStandardMaterial color="#1C2B33" roughness={0.9} />
          </mesh>
          <mesh position={[-0.06, h * 0.52, d / 2 + 0.02]}>
            <boxGeometry args={[0.018, Math.min(0.18, h * 0.14), 0.028]} />
            <meshStandardMaterial color="#596369" metalness={0.5} roughness={0.35} />
          </mesh>
          <mesh position={[0.06, h * 0.52, d / 2 + 0.02]}>
            <boxGeometry args={[0.018, Math.min(0.18, h * 0.14), 0.028]} />
            <meshStandardMaterial color="#596369" metalness={0.5} roughness={0.35} />
          </mesh>
        </group>
      );

    case 'bookshelf':
      return (
        <group>
          <mesh position={[0, h / 2, -d / 2 + 0.015]} castShadow receiveShadow>
            <boxGeometry args={[w, h, 0.03]} />
            <meshStandardMaterial color={color} roughness={0.75} />
          </mesh>
          <mesh position={[-w / 2 + 0.02, h / 2, 0]} castShadow receiveShadow>
            <boxGeometry args={[0.04, h, d]} />
            <meshStandardMaterial color={color} roughness={0.75} />
          </mesh>
          <mesh position={[w / 2 - 0.02, h / 2, 0]} castShadow receiveShadow>
            <boxGeometry args={[0.04, h, d]} />
            <meshStandardMaterial color={color} roughness={0.75} />
          </mesh>
          {[0.02, 0.28, 0.52, 0.76, 0.98].map((frac, idx) => (
            <mesh key={idx} position={[0, h * frac, 0]} castShadow receiveShadow>
              <boxGeometry args={[w, 0.035, d]} />
              <meshStandardMaterial color={color} roughness={0.72} />
            </mesh>
          ))}
        </group>
      );

    case 'kitchen-counter':
    case 'kitchen-sink':
    case 'kitchen-stove': {
      const topT = 0.04;
      const bodyH = h - topT;
      return (
        <group>
          <mesh position={[0, bodyH / 2, 0]} castShadow receiveShadow>
            <boxGeometry args={[w, bodyH, d * 0.95]} />
            <meshStandardMaterial color={color} roughness={0.62} />
          </mesh>
          <mesh position={[0, h - topT / 2, 0]} castShadow receiveShadow>
            <boxGeometry args={[w + 0.01, topT, d]} />
            <meshStandardMaterial color="#DCDDD8" roughness={0.42} />
          </mesh>
          {shape === 'kitchen-sink' && (
            <group>
              <mesh position={[0, h + 0.004, 0]}>
                <boxGeometry args={[w * 0.56, 0.012, d * 0.58]} />
                <meshStandardMaterial color="#7D888F" metalness={0.6} roughness={0.35} />
              </mesh>
              <mesh position={[0, h + 0.14, -d * 0.26]} castShadow>
                <cylinderGeometry args={[0.016, 0.018, 0.26, 10]} />
                <meshStandardMaterial color="#9AA4AA" metalness={0.75} roughness={0.25} />
              </mesh>
            </group>
          )}
          {shape === 'kitchen-stove' && (
            <group>
              <mesh position={[0, h + 0.004, 0]}>
                <boxGeometry args={[w * 0.86, 0.012, d * 0.78]} />
                <meshStandardMaterial color="#2A2F33" roughness={0.38} />
              </mesh>
              {[
                [-w * 0.2, -d * 0.16],
                [w * 0.2, -d * 0.16],
                [-w * 0.2, d * 0.16],
                [w * 0.2, d * 0.16],
              ].map(([bx, bz], i) => (
                <mesh key={i} position={[bx, h + 0.013, bz]}>
                  <cylinderGeometry args={[0.08, 0.08, 0.008, 16]} />
                  <meshStandardMaterial color="#4B5156" roughness={0.5} />
                </mesh>
              ))}
            </group>
          )}
        </group>
      );
    }

    case 'lamp':
    case 'table-lamp': {
      const baseR = Math.min(w, d) * 0.36;
      const shadeH = h * (shape === 'lamp' ? 0.24 : 0.48);
      return (
        <group>
          <mesh position={[0, 0.02, 0]} castShadow>
            <cylinderGeometry args={[baseR, baseR * 1.05, 0.04, 20]} />
            <meshStandardMaterial color="#3A4146" metalness={0.5} roughness={0.4} />
          </mesh>
          <mesh position={[0, (h - shadeH * 0.4) / 2, 0]} castShadow>
            <cylinderGeometry args={[0.018, 0.022, h - shadeH * 0.4, 12]} />
            <meshStandardMaterial color="#586168" metalness={0.6} roughness={0.35} />
          </mesh>
          <mesh position={[0, h - shadeH / 2, 0]} castShadow>
            <cylinderGeometry args={[baseR * 0.85, baseR * 1.25, shadeH, 20, 1, false]} />
            <meshStandardMaterial
              color={color}
              roughness={0.85}
              emissive={isEvening ? '#FFBE6B' : '#000000'}
              emissiveIntensity={isEvening ? 0.85 : 0}
            />
          </mesh>
          {isEvening && (
            <pointLight
              position={[0, h - shadeH * 0.4, 0]}
              color="#FFC87A"
              intensity={shape === 'lamp' ? 3.2 : 1.8}
              distance={5.5}
              decay={2}
            />
          )}
        </group>
      );
    }

    case 'plant': {
      const potR = Math.min(w, d) * 0.34;
      const potH = h * 0.36;
      return (
        <group>
          <mesh position={[0, potH / 2, 0]} castShadow receiveShadow>
            <cylinderGeometry args={[potR, potR * 0.78, potH, 16]} />
            <meshStandardMaterial color="#C59876" roughness={0.88} />
          </mesh>
          <mesh position={[0, potH + h * 0.24, 0]} castShadow>
            <sphereGeometry args={[potR * 1.15, 16, 12]} />
            <meshStandardMaterial color={color} roughness={0.9} />
          </mesh>
          <mesh position={[potR * 0.35, potH + h * 0.42, -potR * 0.15]} castShadow>
            <sphereGeometry args={[potR * 0.8, 14, 10]} />
            <meshStandardMaterial color={color} roughness={0.9} />
          </mesh>
        </group>
      );
    }
  }
}

/**
 * Lazy-loaded CC0 GLB model renderer. Automatically scales the loaded asset
 * to fit the item's requested width × height × depth and sits flush on y = 0.
 */
function LazyGlbModel({
  url,
  w,
  d,
  h,
}: {
  url: string;
  w: number;
  d: number;
  h: number;
}) {
  const { scene } = useGLTF(url);

  const normalized = useMemo(() => {
    const clone = scene.clone(true);
    const box = new Box3().setFromObject(clone);
    const size = new Vector3();
    const center = new Vector3();
    box.getSize(size);
    box.getCenter(center);

    clone.scale.set(
      size.x > 0.001 ? w / size.x : 1,
      size.y > 0.001 ? h / size.y : 1,
      size.z > 0.001 ? d / size.z : 1,
    );
    clone.position.set(
      -center.x * clone.scale.x,
      -box.min.y * clone.scale.y,
      -center.z * clone.scale.z,
    );
    clone.traverse((child) => {
      if ((child as Mesh).isMesh) {
        child.castShadow = true;
        child.receiveShadow = true;
      }
    });
    return clone;
  }, [scene, w, d, h]);

  useEffect(() => {
    return () => {
      normalized.traverse((child) => {
        const mesh = child as Mesh;
        if (mesh.isMesh) {
          mesh.geometry?.dispose();
          const mat = mesh.material as Material | Material[] | undefined;
          if (Array.isArray(mat)) {
            mat.forEach((m) => m?.dispose());
          } else {
            mat?.dispose();
          }
        }
      });
    };
  }, [normalized]);

  return <primitive object={normalized} />;
}

class ModelErrorBoundary extends Component<
  { fallback: ReactNode; children: ReactNode },
  { hasError: boolean }
> {
  state = { hasError: false };
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  render() {
    return this.state.hasError ? this.props.fallback : this.props.children;
  }
}

export const FurnitureItem3D = memo(function FurnitureItem3D({
  item,
  lighting,
  selected,
  overlapping,
  onPointerDown,
}: {
  item: FurnitureItem;
  lighting: LightingPreset;
  selected: boolean;
  overlapping: boolean;
  onPointerDown: (item: FurnitureItem, hitPoint: { x: number; z: number }) => void;
}) {
  const catalog = getCatalogItem(item.catalogId);
  const shape: FurnitureShape = catalog?.shape ?? 'cabinet';
  const outlineColor = overlapping ? '#B43C2F' : '#D99A00';
  const hw = item.width / 2 + 0.03;
  const hd = item.depth / 2 + 0.03;

  const fallbackShape = (
    <FurnitureMeshParts
      shape={shape}
      w={item.width}
      d={item.depth}
      h={item.height}
      color={item.color}
      isEvening={lighting === 'evening'}
    />
  );

  return (
    <group
      position={[item.x, 0, item.z]}
      rotation={[0, item.rotationY, 0]}
      name={`furniture-${item.id}`}
      onPointerDown={(e) => {
        e.stopPropagation();
        onPointerDown(item, { x: e.point.x, z: e.point.z });
      }}
    >
      {catalog?.model ? (
        <ModelErrorBoundary fallback={fallbackShape}>
          <Suspense fallback={fallbackShape}>
            <LazyGlbModel
              url={catalog.model}
              w={item.width}
              d={item.depth}
              h={item.height}
            />
          </Suspense>
        </ModelErrorBoundary>
      ) : (
        fallbackShape
      )}

      {(selected || overlapping) && (
        <Line
          points={[
            [-hw, 0.015, -hd],
            [hw, 0.015, -hd],
            [hw, 0.015, hd],
            [-hw, 0.015, hd],
            [-hw, 0.015, -hd],
          ]}
          color={outlineColor}
          lineWidth={overlapping ? 2.5 : 2}
        />
      )}
    </group>
  );
});
