import type { AtomicField } from "../atomic-field";
import type { DeerField } from "../deer-field";
import type { ThreadFrame } from "./frame-resolution";
import { lerp } from "./material-transition";

export type ThreadFieldFrame = {
  deerVisibility: number;
  deerExplode: number;
  motionTime: number;
  atomOpacity: number;
};

export function animateThreadFields(
  frame: ThreadFrame,
  intro: number,
  deerField: DeerField | null,
  atomicField: AtomicField,
  fieldFrame: ThreadFieldFrame,
): void {
  if (deerField !== null) {
    const introScatter = 1 - intro;
    deerField.root.visible = fieldFrame.deerVisibility > 0.002;
    deerField.surfaceMaterial.uniforms.uOpacity.value = fieldFrame.deerVisibility * 0.42;
    deerField.wireMaterial.opacity = fieldFrame.deerVisibility
      * lerp(0.34, 0.56, fieldFrame.deerExplode);
    deerField.pointMaterial.opacity = fieldFrame.deerVisibility
      * lerp(0.42, 0.88, fieldFrame.deerExplode);
    deerField.root.position.set(
      0.25,
      (frame.mobile ? -1.43 : -0.34)
        + (frame.motionEnabled ? Math.sin(fieldFrame.motionTime * 0.37) * 0.025 : 0),
      0,
    );
    deerField.root.rotation.set(
      frame.motionEnabled ? Math.sin(fieldFrame.motionTime * 0.23) * 0.018 : 0,
      Math.PI + (frame.motionEnabled ? Math.sin(fieldFrame.motionTime * 0.19) * 0.045 : 0),
      frame.motionEnabled ? Math.cos(fieldFrame.motionTime * 0.29) * 0.012 : 0,
    );
    for (const fragment of deerField.fragments) {
      const drift = frame.motionEnabled
        ? Math.sin(fieldFrame.motionTime * 0.72 + fragment.phase) * 0.012 * (1 - fieldFrame.deerExplode)
        : 0;
      fragment.root.position.copy(fragment.basePosition)
        .addScaledVector(fragment.scatter, introScatter * 3.8)
        .addScaledVector(fragment.direction, fieldFrame.deerExplode * 4.8 + drift);
      const rotationProgress = introScatter + fieldFrame.deerExplode * 0.82;
      fragment.root.rotation.set(
        fragment.baseRotation.x + fragment.spin.x * rotationProgress,
        fragment.baseRotation.y + fragment.spin.y * rotationProgress,
        fragment.baseRotation.z + fragment.spin.z * rotationProgress,
      );
    }
  }
  atomicField.root.visible = fieldFrame.atomOpacity > 0.01;
  for (const [index, orbit] of atomicField.orbits.entries()) {
    orbit.ringMaterial.opacity = 0;
    orbit.electronMaterial.opacity = fieldFrame.atomOpacity * 0.94;
    const electronAngle = orbit.phase + fieldFrame.motionTime * orbit.speed;
    orbit.electron.position.set(
      Math.cos(electronAngle) * orbit.radiusX,
      Math.sin(electronAngle) * orbit.radiusY,
      Math.sin(electronAngle * 2 + index) * 0.08,
    );
    orbit.group.rotation.set(
      orbit.rotationX + (frame.motionEnabled ? Math.sin(fieldFrame.motionTime * 0.19 + index) * 0.04 : 0),
      orbit.rotationY + (frame.motionEnabled ? Math.cos(fieldFrame.motionTime * 0.17 + index) * 0.05 : 0),
      orbit.rotationZ + (frame.motionEnabled ? Math.sin(fieldFrame.motionTime * 0.13 + index) * 0.03 : 0),
    );
  }
}
