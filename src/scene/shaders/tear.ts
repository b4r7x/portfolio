export const RAMP = " .:-=+*#%@";
export const SNAP_CELL = 12;

export const vertex = /* glsl */ `#version 300 es
uniform vec2 uRes;
uniform vec4 uCrop;
uniform float uAmt, uCell;
out vec2 vUv;
void main(){
  vec2 corner=vec2(gl_VertexID&1,gl_VertexID>>1);
  // A column can reach 0.16 * (0.25 + 1.) of the viewport per unit of tear.
  vec2 pad=vec2(uCell,uCell+uRes.y*.2*uAmt);
  vUv=(uCrop.xy+corner*uCrop.zw+(2.*corner-1.)*pad)/uRes;
  gl_Position=vec4(2.*vUv-1.,0.,1.);
}
`;

export const fragment = /* glsl */ `#version 300 es
precision highp float;
uniform sampler2D uInk, uRamp;
uniform vec2 uRes;
uniform vec4 uCrop;
uniform vec3 uBase, uInkCol;
uniform float uVel, uAmt, uSnap, uCell, uOpacity;
in vec2 vUv;
out vec4 colour;
float h1(float x) { return fract(sin(x * 127.1) * 43758.5453); }
float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }

vec3 coverage(vec2 uv) {
  vec2 p=(uv*uRes-uCrop.xy)/uCrop.zw;
  if(any(lessThan(p,vec2(0.)))||any(greaterThan(p,vec2(1.))))return vec3(0.);
  return vec3(texture(uInk,vec2(p.x,1.-p.y)).a);
}
float mask(vec2 uv) { return coverage(uv).r; }

void main() {
  vec2 uv = vUv;
  vec2 px = uv * uRes;
  vec2 screen = vUv * uRes;
  float k = uRes.y / 900.0;
  float amt = uAmt;
  float dir = uVel < 0.0 ? -1.0 : 1.0;
  // Separate the channels at ordinary scroll speeds without moving
  // the baseline or introducing horizontal jumps.
  float sp = sqrt(amt) * 0.008 * dir;
  vec3 m = coverage(uv);
  if (sp != 0.0) {
    m.r = coverage(uv + vec2(0.0, sp)).r;
    m.b = coverage(uv - vec2(0.0, sp)).b;
  }
  float colId = floor(px.x / (5.0 * k));
  float ch = h1(colId * 3.3);
  if (ch > 1.0 - amt * 0.11) {
    float L = amt * 0.16 * (0.25 + ch);
    float s = 0.0;
    for (int i = 0; i < 16; i++) {
      float f = float(i) / 15.0;
      s = max(s, mask(uv + vec2(0.0, dir * f * L)) * (1.0 - f * 0.7));
    }
    m = max(m, vec3(s, s, s * 0.8));
  }

  vec3 paper=uBase, ink=uInkCol, ground=uBase;
  vec3 col = mix(ground, ink, m);
  if (uSnap > 0.0) {
    vec2 cell = floor(screen / uCell);
    vec2 cuv = (cell + 0.5) * uCell / uRes;
    vec2 o = uCell * 0.3 / uRes;
    float lum = (mask(cuv) + mask(cuv + vec2(o.x, 0.0)) + mask(cuv - vec2(o.x, 0.0))
      + mask(cuv + vec2(0.0, o.y)) + mask(cuv - vec2(0.0, o.y))) / 5.0;
    float idx = floor(clamp(lum * 1.6, 0.0, 0.999) * ${RAMP.length.toFixed(1)});
    vec2 inCell = fract(screen / uCell);
    float g = texture(uRamp, vec2((idx + inCell.x) / ${RAMP.length.toFixed(1)}, inCell.y)).r;
    col = mix(col, mix(ground, ink, g), step(h2(cell), uSnap));
  }
  vec3 over = max((paper - col) / max(paper, vec3(0.001)), (col - paper) / max(1.0 - paper, vec3(0.001)));
  float alpha = clamp(max(over.r, max(over.g, over.b)), 0.0, 1.0);
  colour = vec4(clamp(col - paper * (1.0 - alpha), 0.0, alpha), alpha);

  colour*=uOpacity;
}
`;
