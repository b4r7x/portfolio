declare module "troika-three-text" {
  import type { ColorRepresentation, Mesh } from "three";

  export class Text extends Mesh {
    text: string;
    font: string | null;
    fontSize: number;
    fontWeight: number | "normal" | "bold";
    letterSpacing: number;
    lineHeight: number | "normal";
    maxWidth: number;
    overflowWrap: "normal" | "break-word";
    whiteSpace: "normal" | "nowrap";
    textAlign: "left" | "right" | "center" | "justify";
    anchorX: number | "left";
    anchorY: number | "top";
    color: ColorRepresentation | null;
    fillOpacity: number;
    outlineBlur: number | string;
    outlineColor: ColorRepresentation | null;
    outlineOpacity: number;
    outlineWidth: number | string;
    depthOffset: number;

    sync(callback?: () => void): void;
    dispose(): void;
  }
}
