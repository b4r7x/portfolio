import { DENSITY_GLYPHS } from "./shaders";

export function createGlyphAtlas(
  gl: WebGL2RenderingContext,
  cell: [number, number],
): WebGLTexture {
  const newTexture = (): WebGLTexture => {
    const t = gl.createTexture();
    if (t === null) throw new Error("media-develop: texture alloc failed");
    return t;
  };
  const atlasTex = newTexture();
  const scale = Math.min(window.devicePixelRatio || 1, 2);
  const cw = Math.round(cell[0] * scale);
  const ch = Math.round(cell[1] * scale);
  const atlas = document.createElement("canvas");
  atlas.width = cw * DENSITY_GLYPHS.length;
  atlas.height = ch;
  const actx = atlas.getContext("2d");
  if (actx === null) throw new Error("media-develop: atlas 2d unavailable");
  actx.fillStyle = "#fff";
  actx.textAlign = "center";
  actx.textBaseline = "middle";
  actx.font = `${Math.round(ch * 0.92)}px "Fragment Mono", ui-monospace, monospace`;
  for (let i = 0; i < DENSITY_GLYPHS.length; i += 1) {
    actx.fillText(DENSITY_GLYPHS[i], i * cw + cw / 2, ch / 2);
  }
  gl.activeTexture(gl.TEXTURE1);
  gl.bindTexture(gl.TEXTURE_2D, atlasTex);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, atlas);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return atlasTex;
}

export function createSourceTexture(gl: WebGL2RenderingContext): WebGLTexture {
  const t = gl.createTexture();
  if (t === null) throw new Error("media-develop: texture alloc failed");
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, t);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return t;
}

export type MediaSource = HTMLVideoElement | HTMLImageElement;

export function createSourceUploader(
  gl: WebGL2RenderingContext,
  srcTex: WebGLTexture,
  source: MediaSource,
): { upload: () => void } {
  const isVideo = source instanceof HTMLVideoElement;
  let srcInited = false;
  const sourceReady = (): boolean =>
    isVideo
      ? source.readyState >= 2
      : source.complete && source.naturalWidth > 0;

  const upload = (): void => {
    if (!sourceReady()) return;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, srcTex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    if (!srcInited) {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
      srcInited = true;
    } else if (isVideo) {
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, source);
    }
  };
  return { upload };
}
