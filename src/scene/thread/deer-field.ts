import {
  Box3,
  BufferGeometry,
  DoubleSide,
  Euler,
  Group,
  Mesh,
  MeshBasicMaterial,
  Points,
  PointsMaterial,
  Quaternion,
  ShaderMaterial,
  Vector3,
} from "three";
import { ConstructionResources } from "../construction";

const TAU = Math.PI * 2;

function hashUnit(value: number, salt: number): number {
  const hashed = Math.sin((value + 1) * (salt + 17) * 12.9898) * 43758.5453;
  return hashed - Math.floor(hashed);
}

export type DeerFragment = {
  readonly root: Group;
  readonly basePosition: Vector3;
  readonly baseRotation: Euler;
  readonly direction: Vector3;
  readonly scatter: Vector3;
  readonly spin: Vector3;
  readonly phase: number;
};

export type DeerField = {
  readonly root: Group;
  readonly fragments: readonly DeerFragment[];
  readonly geometries: ReadonlySet<BufferGeometry>;
  readonly surfaceMaterial: ShaderMaterial;
  readonly wireMaterial: MeshBasicMaterial;
  readonly pointMaterial: PointsMaterial;
  readonly scaleNormalizer: number;
};

export function createDeerField(source: Group): DeerField {
  source.updateMatrixWorld(true);
  const bounds = new Box3().setFromObject(source);
  const center = bounds.getCenter(new Vector3());
  const size = bounds.getSize(new Vector3());
  const root = new Group();
  const resources = new ConstructionResources();
  try {
    const surfaceMaterial = resources.own(new ShaderMaterial({
      uniforms: {
        uOpacity: { value: 0 },
        uForeground: { value: 0.96 },
      },
      vertexShader: `
      varying vec3 vViewNormal;
      varying vec3 vViewPosition;

      void main() {
        vec4 viewPosition = modelViewMatrix * vec4(position, 1.0);
        vViewPosition = viewPosition.xyz;
        vViewNormal = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * viewPosition;
      }
    `,
      fragmentShader: `
      uniform float uOpacity;
      uniform float uForeground;
      varying vec3 vViewNormal;
      varying vec3 vViewPosition;

      void main() {
        float facing = abs(dot(normalize(vViewNormal), normalize(-vViewPosition)));
        float fresnel = pow(1.0 - facing, 2.15);
        float facet = 0.4 + fresnel * 0.6;
        gl_FragColor = vec4(vec3(uForeground), uOpacity * facet);
      }
    `,
      transparent: true,
      depthTest: true,
      depthWrite: false,
      side: DoubleSide,
      toneMapped: false,
    }));
    const wireMaterial = resources.own(new MeshBasicMaterial({
      color: 0xffffff,
      wireframe: true,
      transparent: true,
      opacity: 0,
      depthTest: true,
      depthWrite: false,
      toneMapped: false,
    }));
    const pointMaterial = resources.own(new PointsMaterial({
      color: 0xffffff,
      size: 0.032,
      sizeAttenuation: true,
      transparent: true,
      opacity: 0,
      depthTest: true,
      depthWrite: false,
      toneMapped: false,
    }));
    const fragments: DeerFragment[] = [];
    const geometries = new Set<BufferGeometry>();
    let fragmentIndex = 0;

    source.traverse((node) => {
      if (!(node instanceof Mesh) || !(node.geometry instanceof BufferGeometry)) return;
      if (!geometries.has(node.geometry)) resources.own(node.geometry);
      geometries.add(node.geometry);
      const position = new Vector3();
      const rotation = new Quaternion();
      const scale = new Vector3();
      node.matrixWorld.decompose(position, rotation, scale);
      position.sub(center);

      const fragmentRoot = new Group();
      fragmentRoot.position.copy(position);
      fragmentRoot.quaternion.copy(rotation);
      fragmentRoot.scale.copy(scale);
      const surface = new Mesh(node.geometry, surfaceMaterial);
      const wire = new Mesh(node.geometry, wireMaterial);
      const points = new Points(node.geometry, pointMaterial);
      surface.renderOrder = 0;
      wire.renderOrder = 1;
      points.renderOrder = 2;
      fragmentRoot.add(surface, wire, points);
      root.add(fragmentRoot);

      const scatter = new Vector3(
        hashUnit(fragmentIndex, 181) - 0.5,
        hashUnit(fragmentIndex, 191) - 0.5,
        hashUnit(fragmentIndex, 199) - 0.5,
      ).normalize();
      const direction = position.clone().normalize().multiplyScalar(0.76)
        .addScaledVector(scatter, 0.48)
        .normalize();
      fragments.push({
        root: fragmentRoot,
        basePosition: position.clone(),
        baseRotation: new Euler().setFromQuaternion(rotation),
        direction,
        scatter,
        spin: new Vector3(
          (hashUnit(fragmentIndex, 211) - 0.5) * 2.6,
          (hashUnit(fragmentIndex, 223) - 0.5) * 2.8,
          (hashUnit(fragmentIndex, 227) - 0.5) * 2.4,
        ),
        phase: hashUnit(fragmentIndex, 233) * TAU,
      });
      fragmentIndex += 1;
    });

    const largestDimension = Math.max(size.x, size.y, size.z, 0.001);
    const scaleNormalizer = 1 / largestDimension;
    root.scale.setScalar(5.2 * scaleNormalizer);
    root.position.set(0.25, -0.34, 0);
    root.rotation.y = Math.PI;
    root.visible = false;
    resources.release();
    return {
      root,
      fragments,
      geometries,
      surfaceMaterial,
      wireMaterial,
      pointMaterial,
      scaleNormalizer,
    };
  } catch (error) {
    root.clear();
    resources.rollback();
    throw error;
  }
}
