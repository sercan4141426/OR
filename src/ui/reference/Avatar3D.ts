/**
 * Original 3D anatomical avatar (Three.js) for exercise demonstrations.
 * Driven by the synthetic forward-kinematics skeleton, so every animation is consistent with
 * the joint angles the analysis engine measures. Status: draft – pending clinical review.
 */
import * as THREE from 'three';
import type { Pose } from '../../core/types';
import { LM } from '../../core/landmarks';

export type ViewName = 'front' | 'side';

interface Seg {
  a: number | 'midHip' | 'midShoulder' | 'neck' | 'head';
  b: number | 'midHip' | 'midShoulder' | 'neck' | 'head';
  r: number;
  mesh: THREE.Mesh;
  group: 'left_leg' | 'right_leg' | 'left_arm' | 'right_arm' | 'trunk';
}

const SEGS: Omit<Seg, 'mesh'>[] = [
  { a: 'midHip', b: 'midShoulder', r: 0.13, group: 'trunk' },
  { a: 'midShoulder', b: 'neck', r: 0.05, group: 'trunk' },
  { a: LM.LEFT_SHOULDER, b: LM.LEFT_ELBOW, r: 0.045, group: 'left_arm' },
  { a: LM.LEFT_ELBOW, b: LM.LEFT_WRIST, r: 0.037, group: 'left_arm' },
  { a: LM.RIGHT_SHOULDER, b: LM.RIGHT_ELBOW, r: 0.045, group: 'right_arm' },
  { a: LM.RIGHT_ELBOW, b: LM.RIGHT_WRIST, r: 0.037, group: 'right_arm' },
  { a: LM.LEFT_HIP, b: LM.LEFT_KNEE, r: 0.068, group: 'left_leg' },
  { a: LM.LEFT_KNEE, b: LM.LEFT_ANKLE, r: 0.05, group: 'left_leg' },
  { a: LM.LEFT_HEEL, b: LM.LEFT_FOOT_INDEX, r: 0.034, group: 'left_leg' },
  { a: LM.RIGHT_HIP, b: LM.RIGHT_KNEE, r: 0.068, group: 'right_leg' },
  { a: LM.RIGHT_KNEE, b: LM.RIGHT_ANKLE, r: 0.05, group: 'right_leg' },
  { a: LM.RIGHT_HEEL, b: LM.RIGHT_FOOT_INDEX, r: 0.034, group: 'right_leg' },
];

/** world (y down, -z forward) -> three (y up, +z towards the front camera) */
const toV = (p: { x: number; y: number; z: number }) => new THREE.Vector3(p.x, -p.y, -p.z);

function point(pose: Pose, k: Seg['a']): THREE.Vector3 {
  if (typeof k === 'number') return toV(pose[k]);
  const mid = (i: number, j: number) => toV(pose[i]).add(toV(pose[j])).multiplyScalar(0.5);
  if (k === 'midHip') return mid(LM.LEFT_HIP, LM.RIGHT_HIP);
  if (k === 'midShoulder') return mid(LM.LEFT_SHOULDER, LM.RIGHT_SHOULDER);
  const ears = mid(LM.LEFT_EAR, LM.RIGHT_EAR);
  if (k === 'neck') return mid(LM.LEFT_SHOULDER, LM.RIGHT_SHOULDER).lerp(ears, 0.55);
  return ears; // head
}

export interface AvatarStyle {
  activeColor: string;
  activeGroup: Seg['group'] | 'both_legs' | 'none';
  stableGroup: Seg['group'] | 'both_feet' | 'none';
}

class Body {
  readonly root = new THREE.Group();
  private segs: Seg[] = [];
  private head: THREE.Mesh;
  private hands: THREE.Mesh[] = [];
  private pelvis: THREE.Mesh;
  private chest: THREE.Mesh;

  constructor(first: Pose, style: AvatarStyle, opacity = 1) {
    const mat = (color: string) =>
      new THREE.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0.05, transparent: opacity < 1, opacity, depthWrite: opacity >= 1 });
    const skin = mat('#dfe5ec');
    const active = mat(style.activeColor);
    const stable = mat('#8b98aa');
    const isActive = (g: Seg['group']) => style.activeGroup === g || (style.activeGroup === 'both_legs' && (g === 'left_leg' || g === 'right_leg'));
    const isStable = (g: Seg['group']) => style.stableGroup === g;
    for (const s of SEGS) {
      const len = point(first, s.a).distanceTo(point(first, s.b));
      const geo = new THREE.CapsuleGeometry(s.r, Math.max(0.01, len), 6, 14);
      const m = new THREE.Mesh(geo, isActive(s.group) ? active : isStable(s.group) ? stable : skin);
      m.castShadow = opacity >= 1;
      this.segs.push({ ...s, mesh: m });
      this.root.add(m);
    }
    this.head = new THREE.Mesh(new THREE.SphereGeometry(0.105, 24, 18), skin);
    this.head.castShadow = opacity >= 1;
    this.pelvis = new THREE.Mesh(new THREE.SphereGeometry(0.15, 20, 14), skin);
    this.pelvis.scale.set(1.15, 0.75, 0.8);
    this.chest = new THREE.Mesh(new THREE.SphereGeometry(0.16, 20, 14), skin);
    this.chest.scale.set(1.35, 0.9, 0.75);
    for (let i = 0; i < 2; i++) {
      const h = new THREE.Mesh(new THREE.SphereGeometry(0.042, 12, 10), skin);
      this.hands.push(h);
      this.root.add(h);
    }
    this.root.add(this.head, this.pelvis, this.chest);
  }

  update(pose: Pose) {
    const up = new THREE.Vector3(0, 1, 0);
    for (const s of this.segs) {
      const A = point(pose, s.a);
      const B = point(pose, s.b);
      const dir = B.clone().sub(A);
      s.mesh.position.copy(A).add(B).multiplyScalar(0.5);
      s.mesh.quaternion.setFromUnitVectors(up, dir.normalize());
    }
    const head = point(pose, 'head');
    const nose = toV(pose[LM.NOSE]);
    this.head.position.copy(head).lerp(nose, 0.35);
    const mh = point(pose, 'midHip');
    const ms = point(pose, 'midShoulder');
    const trunkDir = ms.clone().sub(mh).normalize();
    const lateral = toV(pose[LM.LEFT_HIP]).sub(toV(pose[LM.RIGHT_HIP])).normalize();
    const basis = new THREE.Matrix4().makeBasis(lateral, trunkDir, lateral.clone().cross(trunkDir).normalize());
    this.pelvis.position.copy(mh).lerp(ms, 0.06);
    this.pelvis.quaternion.setFromRotationMatrix(basis);
    this.chest.position.copy(ms).lerp(mh, 0.28);
    this.chest.quaternion.setFromRotationMatrix(basis);
    this.hands[0].position.copy(toV(pose[LM.LEFT_INDEX]));
    this.hands[1].position.copy(toV(pose[LM.RIGHT_INDEX]));
  }
}

export class Avatar3D {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;
  private body: Body | null = null;
  private ghost: Body | null = null;
  private arrow: THREE.ArrowHelper | null = null;
  private floor: THREE.Mesh;
  private center = new THREE.Vector3(0, 0.9, 0);
  private dist = 3;
  private yaw = 0;

  constructor(private canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'low-power' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.camera = new THREE.PerspectiveCamera(35, 1, 0.05, 50);
    this.scene.add(new THREE.HemisphereLight(0xffffff, 0x9aa7b8, 1.6));
    const sun = new THREE.DirectionalLight(0xffffff, 1.4);
    sun.position.set(1.5, 3.5, 2.5);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.left = -2;
    sun.shadow.camera.right = 2;
    sun.shadow.camera.top = 2;
    sun.shadow.camera.bottom = -2;
    this.scene.add(sun);
    this.floor = new THREE.Mesh(new THREE.CircleGeometry(1.8, 48), new THREE.MeshStandardMaterial({ color: '#e9eef4', roughness: 1 }));
    this.floor.rotation.x = -Math.PI / 2;
    this.floor.receiveShadow = true;
    this.scene.add(this.floor);
    const grid = new THREE.PolarGridHelper(1.8, 8, 4, 48, 0xc8d2de, 0xd9e1ea);
    grid.position.y = 0.001;
    this.floor.add(grid);
    grid.rotation.x = Math.PI / 2;
  }

  /** Builds the avatar for a sequence; `end` is the frame index of the target position. */
  load(frames: Pose[], style: AvatarStyle, end: number, moving: number | null) {
    if (this.body) this.scene.remove(this.body.root);
    if (this.ghost) this.scene.remove(this.ghost.root);
    if (this.arrow) this.scene.remove(this.arrow);
    this.body = new Body(frames[0], style);
    this.ghost = new Body(frames[0], style, 0.16);
    this.ghost.update(frames[end]);
    this.scene.add(this.ghost.root, this.body.root);
    // floor below the lowest point of the whole movement
    let minY = Infinity;
    let maxY = -Infinity;
    const box = new THREE.Box3();
    for (const f of frames) for (const p of f) {
      const v = toV(p);
      minY = Math.min(minY, v.y);
      maxY = Math.max(maxY, v.y);
      box.expandByPoint(v);
    }
    const offset = -minY + 0.06;
    this.body.root.position.y = offset;
    this.ghost.root.position.y = offset;
    this.floor.position.y = 0;
    const size = box.getSize(new THREE.Vector3());
    const c = box.getCenter(new THREE.Vector3());
    this.center.set(c.x, c.y + offset, c.z);
    this.dist = Math.max(2.4, Math.max(size.x, size.y, size.z) * 2.1);
    if (moving !== null) {
      const a = toV(frames[0][moving]);
      const b = toV(frames[end][moving]);
      const d = b.clone().sub(a);
      if (d.length() > 0.05) {
        this.arrow = new THREE.ArrowHelper(d.clone().normalize(), a.clone().add(new THREE.Vector3(0, offset, 0)), d.length(), new THREE.Color(style.activeColor).getHex(), 0.09, 0.06);
        this.scene.add(this.arrow);
      }
    }
  }

  setView(v: ViewName, side: 'left' | 'right') {
    // side view from the active side so the moving limb is closest to the viewer
    this.yaw = v === 'front' ? 0 : side === 'left' ? Math.PI / 2 : -Math.PI / 2;
  }

  rotate(dYaw: number) {
    this.yaw += dYaw;
  }

  showGhost(on: boolean) {
    if (this.ghost) this.ghost.root.visible = on;
    if (this.arrow) this.arrow.visible = on;
  }

  render(pose: Pose) {
    if (!this.body) return;
    this.body.update(pose);
    const w = this.canvas.clientWidth;
    const h = this.canvas.clientHeight;
    if (this.canvas.width !== Math.round(w * this.renderer.getPixelRatio()) || this.canvas.height !== Math.round(h * this.renderer.getPixelRatio())) {
      this.renderer.setSize(w, h, false);
      this.camera.aspect = w / Math.max(1, h);
      this.camera.updateProjectionMatrix();
    }
    const fit = this.camera.aspect < 1 ? 1 / this.camera.aspect : 1;
    const d = this.dist * Math.min(1.8, Math.max(1, fit * 0.85));
    this.camera.position.set(this.center.x + Math.sin(this.yaw) * d, this.center.y + 0.35, this.center.z + Math.cos(this.yaw) * d);
    this.camera.lookAt(this.center);
    this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    this.renderer.dispose();
  }
}
