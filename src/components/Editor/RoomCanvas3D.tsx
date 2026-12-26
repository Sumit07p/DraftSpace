import {
  Component,
  type ComponentRef,
  type DragEvent as ReactDragEvent,
  type ErrorInfo,
  type MutableRefObject,
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Grid, Html, Line, OrbitControls } from '@react-three/drei';
import {
  Euler,
  Plane,
  Raycaster,
  Shape,
  ShapeGeometry,
  Vector2,
  Vector3,
  type Group,
} from 'three';
import { getCatalogItem } from '../../data/catalog';
import { getOverlappingItemIds } from '../../geometry/furniture';
import {
  extractUniqueWalls,
  getPolygonBounds,
  isSingleRectPlan,
  type PlanWallSegment,
} from '../../geometry/polygon';
import {
  getAllWallSegments,
  shouldCutawayWall,
  type WallSegment,
} from '../../geometry/room';
import {
  getOpeningWorldPose,
  getWallPieces,
  getWallPieceWorldBox,
} from '../../geometry/openings';
import { formatLength } from '../../geometry/units';
import { registerSceneExportHandle } from '../../export/sceneBridge';
import {
  FLOOR_MATERIAL_META,
  getFloorTexture,
  getWallTexture,
  WALL_MATERIAL_META,
} from '../../three/materials';
import { useDesignStore } from '../../store/useDesignStore';
import type {
  FloorPlanRoom,
  FurnitureItem,
  LightingPreset,
  Opening,
  Room,
  ViewMode,
} from '../../types/design';
import { CATALOG_DRAG_MIME } from './CatalogPanel';
import { FurnitureItem3D } from './Furniture3D';

const FLOOR_SLAB_THICKNESS = 0.08;
const CUTAWAY_STUB_HEIGHT = 0.14;
const DIM_OFFSET = 0.65;
const TICK_HALF = 0.14;
const FLOOR_PLANE = new Plane(new Vector3(0, 1, 0), 0);
const WALK_EYE_HEIGHT = 1.6;
const WALK_WALL_MARGIN = 0.35;

function Opening3D({
  opening,
  room,
  lighting,
  selected,
  onSelect,
}: {
  opening: Opening;
  room: Room;
  lighting: LightingPreset;
  selected: boolean;
  onSelect: (id: string) => void;
}) {
  const pose = useMemo(() => getOpeningWorldPose(opening, room), [opening, room]);
  const t = room.wallThickness;
  const frameDepth = t + 0.024;
  const frameThickness = 0.055;
  const w = opening.width;
  const h = opening.height;
  const frameColor = selected ? '#D99A00' : '#434E56';

  return (
    <group
      position={pose.position}
      rotation={[0, pose.rotationY, 0]}
      name={`opening-${opening.id}`}
      onClick={(e) => {
        e.stopPropagation();
        onSelect(opening.id);
      }}
    >
      <mesh position={[-w / 2 + frameThickness / 2, 0, 0]} castShadow receiveShadow>
        <boxGeometry args={[frameThickness, h, frameDepth]} />
        <meshStandardMaterial color={frameColor} roughness={0.62} />
      </mesh>
      <mesh position={[w / 2 - frameThickness / 2, 0, 0]} castShadow receiveShadow>
        <boxGeometry args={[frameThickness, h, frameDepth]} />
        <meshStandardMaterial color={frameColor} roughness={0.62} />
      </mesh>
      <mesh position={[0, h / 2 - frameThickness / 2, 0]} castShadow receiveShadow>
        <boxGeometry args={[w, frameThickness, frameDepth]} />
        <meshStandardMaterial color={frameColor} roughness={0.62} />
      </mesh>

      {opening.type === 'door' ? (
        <group>
          <mesh position={[0, -frameThickness / 4, 0.015]} castShadow receiveShadow>
            <boxGeometry
              args={[
                Math.max(0.1, w - frameThickness * 2),
                Math.max(0.1, h - frameThickness),
                0.042,
              ]}
            />
            <meshStandardMaterial
              color={selected ? '#E5BC54' : '#8D6E4E'}
              roughness={0.72}
              metalness={0.04}
            />
          </mesh>
          <mesh position={[w / 2 - frameThickness - 0.1, -0.05, 0.052]}>
            <sphereGeometry args={[0.022, 12, 12]} />
            <meshStandardMaterial color="#C8A24A" metalness={0.7} roughness={0.28} />
          </mesh>
          <mesh position={[w / 2 - frameThickness - 0.1, -0.05, -0.022]}>
            <sphereGeometry args={[0.022, 12, 12]} />
            <meshStandardMaterial color="#C8A24A" metalness={0.7} roughness={0.28} />
          </mesh>
        </group>
      ) : (
        <group>
          <mesh position={[0, -h / 2 + frameThickness / 2, 0]} castShadow receiveShadow>
            <boxGeometry args={[w + 0.06, frameThickness, frameDepth + 0.06]} />
            <meshStandardMaterial color={frameColor} roughness={0.6} />
          </mesh>
          <mesh position={[0, 0, 0]} castShadow>
            <boxGeometry
              args={[0.036, Math.max(0.1, h - frameThickness * 2), frameDepth * 0.6]}
            />
            <meshStandardMaterial color={frameColor} roughness={0.6} />
          </mesh>
          <mesh position={[0, 0, 0]}>
            <boxGeometry
              args={[
                Math.max(0.1, w - frameThickness * 2),
                Math.max(0.1, h - frameThickness * 2),
                0.018,
              ]}
            />
            <meshStandardMaterial
              color={selected ? '#F7D774' : lighting === 'evening' ? '#415D7D' : '#B8D6EC'}
              transparent
              opacity={selected ? 0.48 : lighting === 'evening' ? 0.46 : 0.34}
              roughness={0.12}
              metalness={0.2}
              depthWrite={false}
            />
          </mesh>
        </group>
      )}
    </group>
  );
}

function CutawayWall({
  segment,
  room,
  lighting,
  disableCutaway,
  openings,
  selectedOpeningId,
  onSelectOpening,
}: {
  segment: WallSegment;
  room: Room;
  lighting: LightingPreset;
  disableCutaway: boolean;
  openings: Opening[];
  selectedOpeningId: string | null;
  onSelectOpening: (id: string) => void;
}) {
  const groupRef = useRef<Group>(null);
  const cutStateRef = useRef(0);

  const pieces = useMemo(
    () => getWallPieces(segment.span, room.height, openings),
    [segment.span, room.height, openings],
  );

  const wallMeta = WALL_MATERIAL_META[room.finishes.wallMaterial];
  const wallTexture = useMemo(
    () => getWallTexture(room.finishes.wallMaterial, segment.span, room.height),
    [room.finishes.wallMaterial, segment.span, room.height],
  );

  const cornerCaps = useMemo(() => {
    if (segment.id !== 'north' && segment.id !== 'south') return [];
    const t = room.wallThickness;
    const z = segment.center[2];
    const halfL = room.length / 2;
    return [
      {
        key: `${segment.id}-cap-w`,
        position: [-halfL - t / 2, room.height / 2, z] as [number, number, number],
        size: [t, room.height, t] as [number, number, number],
      },
      {
        key: `${segment.id}-cap-e`,
        position: [halfL + t / 2, room.height / 2, z] as [number, number, number],
        size: [t, room.height, t] as [number, number, number],
      },
    ];
  }, [segment.id, segment.center, room.wallThickness, room.length, room.height]);

  useFrame(({ camera }, delta) => {
    const group = groupRef.current;
    if (!group) return;

    if (disableCutaway) {
      cutStateRef.current = 0;
      group.scale.y = 1;
      return;
    }

    const camPos: [number, number, number] = [
      camera.position.x,
      camera.position.y,
      camera.position.z,
    ];
    const targetCut = shouldCutawayWall(segment, camPos, 0.25) ? 1 : 0;
    const smooth = 1 - Math.exp(-Math.min(delta, 0.05) * 10);
    cutStateRef.current += (targetCut - cutStateRef.current) * smooth;

    const currentHeight =
      room.height + (CUTAWAY_STUB_HEIGHT - room.height) * cutStateRef.current;
    group.scale.y = Math.max(0.02, currentHeight / room.height);
  });

  const [wx, , wz] = segment.center;
  const [sw, , sd] = segment.size;

  return (
    <group ref={groupRef} name={`wall-${segment.id}`}>
      {pieces.map((piece, idx) => {
        const box = getWallPieceWorldBox(room, segment.id, piece);
        return (
          <mesh key={idx} position={box.position} castShadow receiveShadow>
            <boxGeometry args={box.size} />
            <meshStandardMaterial
              color={room.finishes.wallColor}
              map={wallTexture ?? undefined}
              roughness={wallMeta.roughness}
              metalness={wallMeta.metalness}
            />
          </mesh>
        );
      })}

      {cornerCaps.map((cap) => (
        <mesh key={cap.key} position={cap.position} castShadow receiveShadow>
          <boxGeometry args={cap.size} />
          <meshStandardMaterial
            color={room.finishes.wallColor}
            map={wallTexture ?? undefined}
            roughness={wallMeta.roughness}
            metalness={wallMeta.metalness}
          />
        </mesh>
      ))}

      {openings.map((op) => (
        <Opening3D
          key={op.id}
          opening={op}
          room={room}
          lighting={lighting}
          selected={op.id === selectedOpeningId}
          onSelect={onSelectOpening}
        />
      ))}

      <mesh name="helper-cap" position={[wx, room.height + 0.004, wz]}>
        <boxGeometry args={[sw, 0.008, sd]} />
        <meshBasicMaterial color="#1C2B33" />
      </mesh>
    </group>
  );
}

function FloorDimensionLines({
  room,
  unit,
  isEvening,
}: {
  room: Room;
  unit: 'm' | 'ft';
  isEvening: boolean;
}) {
  const halfL = room.length / 2;
  const halfW = room.width / 2;
  const t = room.wallThickness;
  const y = 0.008;
  const southZ = halfW + t + DIM_OFFSET;
  const eastX = halfL + t + DIM_OFFSET;
  const lineColor = isEvening ? '#8DB4EE' : '#2457A7';
  const pillStyle = {
    background: isEvening ? 'rgba(30, 38, 48, 0.92)' : 'rgba(245, 247, 246, 0.94)',
    border: isEvening ? '1px solid #4A5A6D' : '1px solid #CDD5D8',
    borderRadius: '3px',
    padding: '1px 6px',
    fontSize: '11px',
    fontWeight: 600,
    color: lineColor,
    whiteSpace: 'nowrap' as const,
    fontVariantNumeric: 'tabular-nums',
    fontFamily: 'Figtree, system-ui, sans-serif',
  };

  return (
    <group name="dimension-lines">
      <Line points={[[-halfL, y, southZ], [halfL, y, southZ]]} color={lineColor} lineWidth={1.25} />
      <Line points={[[-halfL, y, southZ - TICK_HALF], [-halfL, y, southZ + TICK_HALF]]} color={lineColor} lineWidth={1.25} />
      <Line points={[[halfL, y, southZ - TICK_HALF], [halfL, y, southZ + TICK_HALF]]} color={lineColor} lineWidth={1.25} />
      <Html position={[0, y, southZ + 0.16]} center zIndexRange={[2, 0]} style={{ pointerEvents: 'none' }}>
        <div style={pillStyle}>{formatLength(room.length, unit)}</div>
      </Html>

      <Line points={[[eastX, y, -halfW], [eastX, y, halfW]]} color={lineColor} lineWidth={1.25} />
      <Line points={[[eastX - TICK_HALF, y, -halfW], [eastX + TICK_HALF, y, -halfW]]} color={lineColor} lineWidth={1.25} />
      <Line points={[[eastX - TICK_HALF, y, halfW], [eastX + TICK_HALF, y, halfW]]} color={lineColor} lineWidth={1.25} />
      <Html position={[eastX + 0.24, y, 0]} center zIndexRange={[2, 0]} style={{ pointerEvents: 'none' }}>
        <div style={pillStyle}>{formatLength(room.width, unit)}</div>
      </Html>
    </group>
  );
}

/**
 * First-person eye-level walkthrough controls (drag to look + WASD / Arrow keys).
 * Clamps safely inside the interior walls so the camera never clips outside.
 */
function WalkController({ room }: { room: Room }) {
  const { camera, gl } = useThree();
  const keysRef = useRef(new Set<string>());
  const lookRef = useRef({ yaw: 0, pitch: -0.06, dragging: false, lastX: 0, lastY: 0 });
  const eulerRef = useRef(new Euler(0, 0, 0, 'YXZ'));

  useEffect(() => {
    const startZ = Math.max(0.2, Math.min(room.width / 2 - WALK_WALL_MARGIN - 0.15, room.width * 0.28));
    camera.position.set(0, Math.min(WALK_EYE_HEIGHT, room.height - 0.35), startZ);
    lookRef.current.yaw = 0;
    lookRef.current.pitch = -0.06;
    eulerRef.current.set(lookRef.current.pitch, lookRef.current.yaw, 0, 'YXZ');
    camera.quaternion.setFromEuler(eulerRef.current);

    const dom = gl.domElement;

    const onPointerDown = (e: PointerEvent) => {
      lookRef.current.dragging = true;
      lookRef.current.lastX = e.clientX;
      lookRef.current.lastY = e.clientY;
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!lookRef.current.dragging) return;
      const dx = e.clientX - lookRef.current.lastX;
      const dy = e.clientY - lookRef.current.lastY;
      lookRef.current.lastX = e.clientX;
      lookRef.current.lastY = e.clientY;
      lookRef.current.yaw -= dx * 0.0045;
      lookRef.current.pitch = Math.max(
        -Math.PI / 2 + 0.12,
        Math.min(Math.PI / 2 - 0.12, lookRef.current.pitch - dy * 0.0045),
      );
    };
    const onPointerUp = () => {
      lookRef.current.dragging = false;
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.tagName === 'INPUT' || target?.tagName === 'TEXTAREA') return;
      keysRef.current.add(e.key.toLowerCase());
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keysRef.current.delete(e.key.toLowerCase());
    };

    dom.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      dom.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [camera, gl, room.width, room.height]);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    eulerRef.current.set(lookRef.current.pitch, lookRef.current.yaw, 0, 'YXZ');
    camera.quaternion.setFromEuler(eulerRef.current);

    const keys = keysRef.current;
    let forward = 0;
    let right = 0;
    if (keys.has('w') || keys.has('arrowup')) forward += 1;
    if (keys.has('s') || keys.has('arrowdown')) forward -= 1;
    if (keys.has('d') || keys.has('arrowright')) right += 1;
    if (keys.has('a') || keys.has('arrowleft')) right -= 1;

    if (forward !== 0 || right !== 0) {
      const len = Math.hypot(forward, right);
      forward /= len;
      right /= len;
      const speed = 2.4 * dt;
      const yaw = lookRef.current.yaw;
      const fwdX = -Math.sin(yaw);
      const fwdZ = -Math.cos(yaw);
      const rightX = Math.cos(yaw);
      const rightZ = -Math.sin(yaw);

      const nextX = camera.position.x + (fwdX * forward + rightX * right) * speed;
      const nextZ = camera.position.z + (fwdZ * forward + rightZ * right) * speed;

      const limitX = Math.max(0.2, room.length / 2 - WALK_WALL_MARGIN);
      const limitZ = Math.max(0.2, room.width / 2 - WALK_WALL_MARGIN);
      camera.position.x = Math.min(Math.max(nextX, -limitX), limitX);
      camera.position.z = Math.min(Math.max(nextZ, -limitZ), limitZ);
    }
  });

  return null;
}

function DropBridge({
  dropRequestRef,
}: {
  dropRequestRef: MutableRefObject<
    ((clientX: number, clientY: number) => { x: number; z: number } | null) | null
  >;
}) {
  const { camera, gl } = useThree();
  const raycaster = useMemo(() => new Raycaster(), []);
  const hit = useMemo(() => new Vector3(), []);

  useEffect(() => {
    dropRequestRef.current = (clientX: number, clientY: number) => {
      const rect = gl.domElement.getBoundingClientRect();
      const ndc = new Vector2(
        ((clientX - rect.left) / rect.width) * 2 - 1,
        -((clientY - rect.top) / rect.height) * 2 + 1,
      );
      raycaster.setFromCamera(ndc, camera);
      const result = raycaster.ray.intersectPlane(FLOOR_PLANE, hit);
      if (!result) return null;
      return { x: result.x, z: result.z };
    };
    return () => {
      dropRequestRef.current = null;
    };
  }, [camera, gl, raycaster, hit, dropRequestRef]);

  return null;
}

function PolygonFloor3D({
  floorRoom,
  isWalk,
  onClick,
}: {
  floorRoom: FloorPlanRoom;
  isWalk: boolean;
  onClick: () => void;
}) {
  const floorMeta = FLOOR_MATERIAL_META[floorRoom.finishes.floorMaterial];
  const bounds = useMemo(() => getPolygonBounds(floorRoom.polygon), [floorRoom.polygon]);
  const texture = useMemo(
    () => getFloorTexture(floorRoom.finishes.floorMaterial, bounds.length, bounds.width),
    [floorRoom.finishes.floorMaterial, bounds.length, bounds.width],
  );

  const geometry = useMemo(() => {
    const shape = new Shape();
    floorRoom.polygon.forEach((pt, idx) => {
      // Plane is rotated -PI/2 around X, so shape Y maps to -Z
      if (idx === 0) shape.moveTo(pt.x, -pt.z);
      else shape.lineTo(pt.x, -pt.z);
    });
    shape.closePath();
    const geo = new ShapeGeometry(shape);
    // Normalize UVs into metres-based planar coordinates so planks/tiles look uniform
    const uv = geo.attributes.uv;
    for (let i = 0; i < uv.count; i++) {
      uv.setXY(
        i,
        (uv.getX(i) - bounds.minX) / Math.max(0.5, bounds.length),
        (uv.getY(i) - -bounds.maxZ) / Math.max(0.5, bounds.width),
      );
    }
    uv.needsUpdate = true;
    return geo;
  }, [floorRoom.polygon, bounds]);

  useEffect(() => {
    return () => geometry.dispose();
  }, [geometry]);

  return (
    <mesh
      geometry={geometry}
      rotation={[-Math.PI / 2, 0, 0]}
      position={[0, 0.002, 0]}
      receiveShadow
      onClick={() => {
        if (!isWalk) onClick();
      }}
    >
      <meshStandardMaterial
        color={floorRoom.finishes.floorColor}
        map={texture ?? undefined}
        roughness={floorMeta.roughness}
        metalness={floorMeta.metalness}
      />
    </mesh>
  );
}

function PolygonWall3D({
  wall,
  room,
  disableCutaway,
}: {
  wall: PlanWallSegment;
  room: Room;
  disableCutaway: boolean;
}) {
  const groupRef = useRef<Group>(null);
  const cutStateRef = useRef(0);
  const wallMeta = WALL_MATERIAL_META[room.finishes.wallMaterial];
  const wallTexture = useMemo(
    () => getWallTexture(room.finishes.wallMaterial, wall.span, room.height),
    [room.finishes.wallMaterial, wall.span, room.height],
  );

  useFrame(({ camera }, delta) => {
    const group = groupRef.current;
    if (!group) return;
    if (disableCutaway || wall.shared) {
      cutStateRef.current = 0;
      group.scale.y = 1;
      return;
    }
    const dx = camera.position.x - wall.center.x;
    const dz = camera.position.z - wall.center.z;
    const distOut = dx * wall.normal[0] + dz * wall.normal[1];
    const targetCut = distOut > 0.25 ? 1 : 0;
    const smooth = 1 - Math.exp(-Math.min(delta, 0.05) * 10);
    cutStateRef.current += (targetCut - cutStateRef.current) * smooth;
    const h = room.height + (CUTAWAY_STUB_HEIGHT - room.height) * cutStateRef.current;
    group.scale.y = Math.max(0.02, h / room.height);
  });

  return (
    <group
      ref={groupRef}
      position={[wall.center.x, 0, wall.center.z]}
      rotation={[0, wall.rotationY, 0]}
    >
      <mesh position={[0, room.height / 2, 0]} castShadow receiveShadow>
        <boxGeometry args={[wall.span + room.wallThickness, room.height, room.wallThickness]} />
        <meshStandardMaterial
          color={wall.shared ? '#E9ECEF' : room.finishes.wallColor}
          map={wallTexture ?? undefined}
          roughness={wallMeta.roughness}
          metalness={wallMeta.metalness}
        />
      </mesh>
      <mesh name="helper-cap" position={[0, room.height + 0.004, 0]}>
        <boxGeometry args={[wall.span + room.wallThickness, 0.008, room.wallThickness]} />
        <meshBasicMaterial color={wall.shared ? '#2457A7' : '#1C2B33'} />
      </mesh>
    </group>
  );
}

function LightingRig({
  room,
  lighting,
}: {
  room: Room;
  lighting: LightingPreset;
}) {
  const isEvening = lighting === 'evening';
  const shadowExtent = Math.max(room.length, room.width) * 0.72 + 1.5;

  return (
    <>
      <color attach="background" args={[isEvening ? '#1E2630' : '#EDF1F0']} />
      <fog
        attach="fog"
        args={[isEvening ? '#1E2630' : '#EDF1F0', 22, 62]}
      />

      {isEvening ? (
        <>
          <ambientLight intensity={0.22} color="#8DA5C4" />
          <hemisphereLight args={['#4D6480', '#242A30', 0.32]} />
          <directionalLight
            position={[-7, 10, -5]}
            intensity={0.35}
            color="#9BB7DC"
          />
          {/* Warm interior ceiling pendant light */}
          <pointLight
            position={[0, Math.max(1.8, room.height - 0.35), 0]}
            color="#FFD199"
            intensity={22}
            distance={Math.max(12, Math.hypot(room.length, room.width) * 1.8)}
            decay={2}
            castShadow
            shadow-mapSize={[1024, 1024]}
            shadow-bias={-0.0005}
          />
          {/* Subtle glowing pendant fixture */}
          <mesh position={[0, room.height - 0.08, 0]}>
            <cylinderGeometry args={[0.16, 0.22, 0.1, 20]} />
            <meshStandardMaterial
              color="#FFF0D1"
              emissive="#FFD199"
              emissiveIntensity={1.6}
            />
          </mesh>
        </>
      ) : (
        <>
          <ambientLight intensity={0.44} color="#FFFFFF" />
          <hemisphereLight args={['#F7FAFC', '#C7CFD3', 0.5]} />
          <directionalLight
            position={[7, 12, 6]}
            intensity={1.15}
            color="#FFFBF2"
            castShadow
            shadow-mapSize={[2048, 2048]}
            shadow-camera-left={-shadowExtent}
            shadow-camera-right={shadowExtent}
            shadow-camera-top={shadowExtent}
            shadow-camera-bottom={-shadowExtent}
            shadow-camera-near={1}
            shadow-camera-far={38}
            shadow-bias={-0.0004}
          />
          <directionalLight position={[-8, 6, -6]} intensity={0.32} color="#DDE8F6" />
        </>
      )}
    </>
  );
}

function SceneContent({
  viewMode,
  overlappingIds,
  dropRequestRef,
}: {
  viewMode: ViewMode;
  overlappingIds: Set<string>;
  dropRequestRef: MutableRefObject<
    ((clientX: number, clientY: number) => { x: number; z: number } | null) | null
  >;
}) {
  const room = useDesignStore((state) => state.design.room);
  const rooms = useDesignStore((state) => state.design.rooms);
  const items = useDesignStore((state) => state.design.items);
  const unit = useDesignStore((state) => state.design.unit);
  const lighting = useDesignStore((state) => state.design.lighting);
  const selectedOpeningId = useDesignStore((state) => state.selectedOpeningId);
  const selectedItemId = useDesignStore((state) => state.selectedItemId);
  const selectOpening = useDesignStore((state) => state.selectOpening);
  const selectItem = useDesignStore((state) => state.selectItem);
  const updateItem = useDesignStore((state) => state.updateItem);
  const cameraResetSignal = useDesignStore((state) => state.cameraResetSignal);

  const singleRect = isSingleRectPlan(rooms);
  const planWalls = useMemo(() => extractUniqueWalls(rooms), [rooms]);

  const isWalk = viewMode === 'walk';
  const isEvening = lighting === 'evening';

  const { camera, gl, scene } = useThree();
  const controlsRef = useRef<ComponentRef<typeof OrbitControls>>(null);
  const roomAssemblyRef = useRef<Group>(null);
  const [draggingItem, setDraggingItem] = useState<{
    id: string;
    offsetX: number;
    offsetZ: number;
  } | null>(null);

  // Register imperative bridge so PNG, JPG, PDF, GLB, and OBJ exporters can read the live 3D scene
  useEffect(() => {
    registerSceneExportHandle({
      captureSnapshot: (mime, backgroundHex) => {
        try {
          gl.render(scene, camera);
          const source = gl.domElement;
          if (mime === 'image/png') {
            return source.toDataURL('image/png');
          }
          // Composite JPG onto solid background so no pixels ever render black
          const off = document.createElement('canvas');
          off.width = source.width;
          off.height = source.height;
          const ctx = off.getContext('2d');
          if (!ctx) return source.toDataURL('image/jpeg', 0.94);
          ctx.fillStyle = backgroundHex;
          ctx.fillRect(0, 0, off.width, off.height);
          ctx.drawImage(source, 0, 0);
          return off.toDataURL('image/jpeg', 0.94);
        } catch (err) {
          console.error('Snapshot capture failed:', err);
          return null;
        }
      },
      getRoomGroup: () => roomAssemblyRef.current,
      getRenderContext: () => ({ gl, scene, camera }),
    });
    return () => registerSceneExportHandle(null);
  }, [gl, scene, camera]);

  const walls = useMemo(() => getAllWallSegments(room), [room]);
  const slabLength = room.length + room.wallThickness * 2;
  const slabWidth = room.width + room.wallThickness * 2;
  const roomDiagonal = Math.hypot(room.length, room.width);
  const maxDistance = Math.max(24, roomDiagonal * 3.2);

  const floorMeta = FLOOR_MATERIAL_META[room.finishes.floorMaterial];
  const floorTexture = useMemo(
    () => getFloorTexture(room.finishes.floorMaterial, room.length, room.width),
    [room.finishes.floorMaterial, room.length, room.width],
  );

  // Frame orbit camera smoothly when resetting or exiting walk mode
  useEffect(() => {
    if (isWalk) return;
    const distance = Math.max(6.2, roomDiagonal * 1.18);
    camera.position.set(distance * 0.72, distance * 0.62, distance * 0.85);
    camera.lookAt(0, room.height * 0.32, 0);
    if (controlsRef.current) {
      controlsRef.current.target.set(0, room.height * 0.32, 0);
      controlsRef.current.update();
    }
  }, [camera, cameraResetSignal, roomDiagonal, room.height, isWalk]);

  useEffect(() => {
    if (!draggingItem || isWalk) return;
    const raycaster = new Raycaster();
    const hit = new Vector3();

    const handleMove = (e: PointerEvent) => {
      const rect = gl.domElement.getBoundingClientRect();
      const ndc = new Vector2(
        ((e.clientX - rect.left) / rect.width) * 2 - 1,
        -((e.clientY - rect.top) / rect.height) * 2 + 1,
      );
      raycaster.setFromCamera(ndc, camera);
      if (raycaster.ray.intersectPlane(FLOOR_PLANE, hit)) {
        updateItem(draggingItem.id, {
          x: hit.x + draggingItem.offsetX,
          z: hit.z + draggingItem.offsetZ,
        });
      }
    };

    const handleUp = () => setDraggingItem(null);

    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
    return () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
    };
  }, [draggingItem, isWalk, camera, gl, updateItem]);

  const handleItemPointerDown = useCallback(
    (item: FurnitureItem, hitPoint: { x: number; z: number }) => {
      if (isWalk) return;
      selectItem(item.id);
      setDraggingItem({
        id: item.id,
        offsetX: item.x - hitPoint.x,
        offsetZ: item.z - hitPoint.z,
      });
    },
    [isWalk, selectItem],
  );

  return (
    <>
      <LightingRig room={room} lighting={lighting} />

      <Grid
        position={[0, -FLOOR_SLAB_THICKNESS - 0.002, 0]}
        args={[60, 60]}
        cellSize={0.5}
        cellThickness={0.5}
        cellColor={isEvening ? '#2B3644' : '#D2DBDF'}
        sectionSize={2}
        sectionThickness={1}
        sectionColor={isEvening ? '#39485A' : '#B1BFC7'}
        fadeDistance={36}
        fadeStrength={1.2}
        infiniteGrid
      />

      <group ref={roomAssemblyRef} name="room-assembly">
        {singleRect ? (
          <>
            <mesh
              position={[0, -FLOOR_SLAB_THICKNESS / 2, 0]}
              name="floor-slab"
              receiveShadow
              onClick={() => {
                if (!isWalk) {
                  selectOpening(null);
                  selectItem(null);
                }
              }}
            >
              <boxGeometry args={[slabLength, FLOOR_SLAB_THICKNESS, slabWidth]} />
              <meshStandardMaterial color={isEvening ? '#2D343B' : '#C9D0D3'} roughness={0.92} />
            </mesh>

            <mesh
              position={[0, 0.001, 0]}
              rotation={[-Math.PI / 2, 0, 0]}
              name="floor-surface"
              receiveShadow
              onClick={() => {
                if (!isWalk) {
                  selectOpening(null);
                  selectItem(null);
                }
              }}
            >
              <planeGeometry args={[room.length, room.width]} />
              <meshStandardMaterial
                color={room.finishes.floorColor}
                map={floorTexture ?? undefined}
                roughness={floorMeta.roughness}
                metalness={floorMeta.metalness}
              />
            </mesh>

            {!isWalk && (
              <Line
                points={[
                  [-room.length / 2, 0.003, -room.width / 2],
                  [room.length / 2, 0.003, -room.width / 2],
                  [room.length / 2, 0.003, room.width / 2],
                  [-room.length / 2, 0.003, room.width / 2],
                  [-room.length / 2, 0.003, -room.width / 2],
                ]}
                color="#1C2B33"
                lineWidth={1}
                transparent
                opacity={0.28}
              />
            )}

            {walls.map((segment) => (
              <CutawayWall
                key={segment.id}
                segment={segment}
                room={room}
                lighting={lighting}
                disableCutaway={isWalk}
                openings={room.openings.filter((op) => op.wall === segment.id)}
                selectedOpeningId={selectedOpeningId}
                onSelectOpening={selectOpening}
              />
            ))}
          </>
        ) : (
          <>
            {rooms.map((floorRoom) => (
              <PolygonFloor3D
                key={floorRoom.id}
                floorRoom={floorRoom}
                isWalk={isWalk}
                onClick={() => {
                  selectOpening(null);
                  selectItem(null);
                }}
              />
            ))}
            {planWalls.map((wall) => (
              <PolygonWall3D
                key={wall.id}
                wall={wall}
                room={room}
                disableCutaway={isWalk}
              />
            ))}
          </>
        )}

        {/* Solid ceiling only shown in first-person walkthrough mode */}
        {isWalk && (
          <mesh
            position={[0, room.height + 0.02, 0]}
            rotation={[Math.PI / 2, 0, 0]}
            receiveShadow
          >
            <planeGeometry args={[room.length + room.wallThickness * 2, room.width + room.wallThickness * 2]} />
            <meshStandardMaterial color={room.finishes.ceilingColor} roughness={0.92} />
          </mesh>
        )}

        {items.map((item) => (
          <FurnitureItem3D
            key={item.id}
            item={item}
            lighting={lighting}
            selected={!isWalk && item.id === selectedItemId}
            overlapping={!isWalk && overlappingIds.has(item.id)}
            onPointerDown={handleItemPointerDown}
          />
        ))}

        {!isWalk && <FloorDimensionLines room={room} unit={unit} isEvening={isEvening} />}
      </group>

      <DropBridge dropRequestRef={dropRequestRef} />

      {isWalk ? (
        <WalkController room={room} />
      ) : (
        <OrbitControls
          ref={controlsRef}
          makeDefault
          enabled={!draggingItem}
          enableDamping
          dampingFactor={0.08}
          minDistance={1.8}
          maxDistance={maxDistance}
          maxPolarAngle={Math.PI / 2 - 0.03}
        />
      )}
    </>
  );
}

class CanvasErrorBoundary extends Component<
  { children: ReactNode },
  { hasError: boolean; message: string }
> {
  state = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error.message };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('3D viewport error:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="canvas-error-fallback" role="alert">
          <h3>Could not initialise 3D view</h3>
          <p>
            Your browser or device may not support WebGL right now.
            {this.state.message ? ` (${this.state.message})` : ''}
          </p>
        </div>
      );
    }
    return this.props.children;
  }
}

export function RoomCanvas3D() {
  const room = useDesignStore((state) => state.design.room);
  const items = useDesignStore((state) => state.design.items);
  const unit = useDesignStore((state) => state.design.unit);
  const viewMode = useDesignStore((state) => state.viewMode);
  const setViewMode = useDesignStore((state) => state.setViewMode);
  const selectOpening = useDesignStore((state) => state.selectOpening);
  const selectItem = useDesignStore((state) => state.selectItem);
  const addItemFromCatalog = useDesignStore((state) => state.addItemFromCatalog);

  const dropRequestRef = useRef<
    ((clientX: number, clientY: number) => { x: number; z: number } | null) | null
  >(null);
  const [isDragOver, setIsDragOver] = useState(false);

  const overlappingIds = useMemo(
    () => getOverlappingItemIds(items, (cid) => Boolean(getCatalogItem(cid)?.isRug)),
    [items],
  );

  const isWalk = viewMode === 'walk';

  const handleDragOver = (e: ReactDragEvent<HTMLElement>) => {
    if (isWalk) return;
    if (
      e.dataTransfer.types.includes(CATALOG_DRAG_MIME) ||
      e.dataTransfer.types.includes('text/plain')
    ) {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'copy';
      if (!isDragOver) setIsDragOver(true);
    }
  };

  const handleDrop = (e: ReactDragEvent<HTMLElement>) => {
    e.preventDefault();
    setIsDragOver(false);
    if (isWalk) return;
    const catalogId =
      e.dataTransfer.getData(CATALOG_DRAG_MIME) ||
      e.dataTransfer.getData('text/plain');
    if (!catalogId) return;
    const hit = dropRequestRef.current?.(e.clientX, e.clientY) ?? undefined;
    addItemFromCatalog(catalogId, hit ?? undefined);
  };

  return (
    <section
      className={`canvas-stage${isDragOver ? ' is-drag-over' : ''}`}
      aria-label={isWalk ? 'First-person walkthrough viewport' : '3D room viewport'}
      onDragOver={handleDragOver}
      onDragLeave={() => setIsDragOver(false)}
      onDrop={handleDrop}
    >
      <CanvasErrorBoundary>
        <Canvas
          shadows="percentage"
          camera={{ position: [6.8, 5.2, 7.6], fov: isWalk ? 60 : 42, near: 0.1, far: 150 }}
          dpr={[1, 2]}
          gl={{ antialias: true, preserveDrawingBuffer: false }}
          onPointerMissed={() => {
            if (!isWalk) {
              selectOpening(null);
              selectItem(null);
            }
          }}
        >
          <SceneContent
            viewMode={viewMode}
            overlappingIds={overlappingIds}
            dropRequestRef={dropRequestRef}
          />
        </Canvas>
      </CanvasErrorBoundary>

      <div className="canvas-dims-chip">
        {isWalk ? 'Walkthrough' : '3D Orbit'} · {formatLength(room.length, unit)} ×{' '}
        {formatLength(room.width, unit)} × {formatLength(room.height, unit)}
      </div>

      {isWalk && (
        <button
          type="button"
          className="walk-exit-btn"
          onClick={() => setViewMode('3d')}
        >
          Exit walk view
        </button>
      )}

      {!isWalk && overlappingIds.size > 0 && (
        <div className="canvas-warning-chip" role="status">
          {overlappingIds.size} items overlap
        </div>
      )}

      <div className="canvas-hud">
        {isWalk ? (
          <>
            <span><strong>Drag</strong> to look</span>
            <span>·</span>
            <span><strong>WASD / Arrows</strong> to walk</span>
          </>
        ) : (
          <>
            <span><strong>Drag</strong> to orbit</span>
            <span>·</span>
            <span><strong>Drag item</strong> to move</span>
            <span>·</span>
            <span><strong>Scroll</strong> to zoom</span>
          </>
        )}
      </div>
    </section>
  );
}
