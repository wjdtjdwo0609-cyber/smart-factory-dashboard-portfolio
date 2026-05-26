import { Canvas, useFrame } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import URDFLoader, { URDFJoint, URDFRobot } from 'urdf-loader';
import { STLLoader } from 'three/examples/jsm/loaders/STLLoader.js';
import { LoadingManager } from 'three';
import { subscribeRobotPose } from '@/contexts/factory-operations/infrastructure/supabaseFactoryStatusRepository';

/**
 * Indy7Viewer
 *
 * Three rendering modes (all can mix):
 *  1. Static `joints` prop → fixed pose.
 *  2. `active` true        → small idle wobble on top of static pose.
 *  3. `robotId` set        → subscribes to Supabase realtime "factory" channel,
 *                            event "robot_pose", filtered by `id === robotId`.
 *                            Live poses lerp smoothly in on `useFrame`.
 */
interface Indy7ViewerProps {
  /** If set, viewer listens for robot_pose broadcasts with matching id. */
  robotId?: number;
  /** Fallback joint angles (rad) when no live pose has arrived. */
  joints?: number[];
  /** When true, apply a subtle wobble on top of current pose. */
  active?: boolean;
  /** Canvas height. */
  height?: number | string;
  /** THREE background color string. */
  background?: string;
  /** URDF path. Defaults to /robots/indy7/indy7.urdf. */
  urdfUrl?: string;
}

const DEFAULT_JOINTS = [0, -0.3, 0.8, 0, 0.7, 0];
const JOINT_NAMES = ['joint0', 'joint1', 'joint2', 'joint3', 'joint4', 'joint5'] as const;
const LERP_SPEED = 8; // higher = snappier. 8 ≈ reaches target in ~0.15s.

type SceneProps = Required<Pick<Indy7ViewerProps, 'joints' | 'active' | 'urdfUrl'>> & {
  robotId?: number;
};

function RobotScene({ joints, active, urdfUrl, robotId }: SceneProps) {
  const groupRef = useRef<THREE.Group>(null);
  const [robot, setRobot] = useState<URDFRobot | null>(null);

  // live-broadcast target pose (null = no live override, use `joints` prop)
  const targetRef = useRef<number[] | null>(null);
  // currently-rendered joint values (initialized to prop)
  const currentRef = useRef<number[]>([...joints]);

  // ── load URDF ────────────────────────────────────────────
  useEffect(() => {
    const manager = new LoadingManager();
    const stl = new STLLoader(manager);
    const loader = new URDFLoader(manager);
    loader.loadMeshCb = (path, _mgr, done) => {
      stl.load(
        path,
        (geom) => {
          geom.computeVertexNormals();
          const mesh = new THREE.Mesh(
            geom,
            new THREE.MeshPhongMaterial({ color: 0xbac0c8, specular: 0x222222, shininess: 40 }),
          );
          mesh.castShadow = true;
          mesh.receiveShadow = true;
          done(mesh);
        },
        undefined,
        (err) => done(null as unknown as THREE.Object3D, err as ErrorEvent),
      );
    };
    loader.load(urdfUrl, (r) => {
      r.rotation.x = -Math.PI / 2;
      setRobot(r);
    });
  }, [urdfUrl]);

  // attach/detach robot
  useEffect(() => {
    if (!robot || !groupRef.current) return;
    const group = groupRef.current;
    group.add(robot);
    return () => {
      group.remove(robot);
    };
  }, [robot]);

  // ── subscribe to broadcast for this robotId ──────────────
  useEffect(() => {
    if (!robotId) return;
    return subscribeRobotPose(robotId, (joints) => {
      targetRef.current = joints;
    });
  }, [robotId]);

  // if prop `joints` changes and we have no live target, follow the prop
  useEffect(() => {
    if (!targetRef.current) {
      currentRef.current = [...joints];
    }
  }, [joints]);

  // ── per-frame: lerp to target + apply wobble ─────────────
  useFrame((state, dt) => {
    if (!robot) return;
    const target = targetRef.current ?? joints;
    const curr = currentRef.current;
    const t = Math.min(1, dt * LERP_SPEED);
    for (let i = 0; i < 6; i++) {
      curr[i] += ((target[i] ?? 0) - curr[i]) * t;
    }
    const time = state.clock.elapsedTime;
    JOINT_NAMES.forEach((name, i) => {
      const j = robot.joints[name] as URDFJoint | undefined;
      if (!j) return;
      let v = curr[i];
      if (active && (i === 3 || i === 4)) {
        v += (i === 3 ? Math.sin(time * 1.2) * 0.06 : Math.cos(time * 1.5) * 0.045);
      }
      j.setJointValue(v);
    });
  });

  return <group ref={groupRef} />;
}

export default function Indy7Viewer({
  robotId,
  joints = DEFAULT_JOINTS,
  active = false,
  height = 320,
  background = '#0e0e12',
  urdfUrl = '/robots/indy7/indy7.urdf',
}: Indy7ViewerProps) {
  const bg = useMemo(() => new THREE.Color(background), [background]);

  return (
    <div style={{ width: '100%', height }}>
      <Canvas
        shadows
        camera={{ position: [1.4, 1.2, 1.4], fov: 45, near: 0.01, far: 100 }}
        dpr={[1, 2]}
        onCreated={({ scene }) => {
          scene.background = bg;
        }}
      >
        <ambientLight intensity={0.55} />
        <directionalLight
          position={[3, 5, 4]}
          intensity={1.1}
          castShadow
          shadow-mapSize-width={1024}
          shadow-mapSize-height={1024}
        />
        <directionalLight position={[-3, 2, -2]} intensity={0.35} color="#bbccff" />
        <gridHelper args={[4, 20, 0x555566, 0x26262e]} />
        <Suspense fallback={null}>
          <RobotScene joints={joints} active={active} urdfUrl={urdfUrl} robotId={robotId} />
        </Suspense>
        <OrbitControls target={[0, 0.3, 0]} enableDamping dampingFactor={0.08} />
      </Canvas>
    </div>
  );
}
