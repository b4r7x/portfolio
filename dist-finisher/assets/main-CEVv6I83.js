import{av as C,V as N,ad as Q,ak as Oi,C as Ie,at as J,af as qt,p as te,ah as ze,aw as ot,ax as ie,o as Oe,ag as rt,g as D,Q as be,X as zi,f as nt,w as Le,U as ae,ay as st,l as Zt,ai as Li,au as Jt,I as Kt,h as L,aa as Qt,E as pe,az as He,G as _i,K as at,aA as ei,aB as Gi,z as ve,B as _,u as Ui,J as Ni,s as ti,x as Vi,aC as Wi,S as ji,aD as Hi,aE as xt,W as Bi}from"./three-core-Ce2z94BO.js";import{S as ii,E as Yi,R as Xi,G as $i,M as qi,a as Zi}from"./three-addons-CN1LM7Vr.js";import{g as Be}from"./motion-xgxdCp6f.js";import{P as _e}from"./bootstrap-v_9fU569.js";import{T as Ji}from"./troika-ClhRg1U6.js";const St=4,Mt=1.75,bt=.18,Ki=.28,Qi=1.45,Ct={composite:0,bypass:1,mask:2,contour:3};function Ee(i){return Math.min(1,Math.max(0,i))}const eo=`
  varying vec2 vUv;

  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`,to=`
  precision highp float;

  uniform sampler2D tDiffuse;
  uniform sampler2D uGlyphMask;
  uniform vec2 uTexelSize;
  uniform float uContourRadiusPx;
  uniform float uChannelShiftPx;
  uniform float uStrength;
  uniform float uTone;
  uniform float uEnergy;
  uniform float uDirection;
  uniform float uDebugMode;

  varying vec2 vUv;

  const float MASK_EPSILON = 0.00392156862745;

  vec2 safeUv(vec2 uv) {
    return clamp(uv, vec2(0.001), vec2(0.999));
  }

  float glyphAlpha(vec2 uv) {
    return texture2D(uGlyphMask, safeUv(uv)).a;
  }

  vec4 geometrySample(vec2 uv) {
    return texture2D(tDiffuse, safeUv(uv));
  }

  vec3 straightColor(vec4 sampleColor) {
    return clamp(
      sampleColor.rgb / max(sampleColor.a, MASK_EPSILON),
      vec3(0.0),
      vec3(1.0)
    );
  }

  void trackMask(
    vec2 offset,
    inout float sampledAlpha,
    inout vec2 winningOffset
  ) {
    float alpha = glyphAlpha(vUv + offset * uTexelSize);
    if (alpha > sampledAlpha) {
      sampledAlpha = alpha;
      winningOffset = offset;
    }
  }

  void main() {
    vec4 source = texture2D(tDiffuse, vUv);
    float centerAlpha = glyphAlpha(vUv);
    float sampledAlpha = centerAlpha;
    vec2 winningOffset = vec2(0.0);
    float halfRadius = uContourRadiusPx * 0.5;
    float fullRadius = uContourRadiusPx;

    trackMask(vec2(1.0, 0.0) * halfRadius, sampledAlpha, winningOffset);
    trackMask(vec2(0.70710678, 0.70710678) * halfRadius, sampledAlpha, winningOffset);
    trackMask(vec2(0.0, 1.0) * halfRadius, sampledAlpha, winningOffset);
    trackMask(vec2(-0.70710678, 0.70710678) * halfRadius, sampledAlpha, winningOffset);
    trackMask(vec2(-1.0, 0.0) * halfRadius, sampledAlpha, winningOffset);
    trackMask(vec2(-0.70710678, -0.70710678) * halfRadius, sampledAlpha, winningOffset);
    trackMask(vec2(0.0, -1.0) * halfRadius, sampledAlpha, winningOffset);
    trackMask(vec2(0.70710678, -0.70710678) * halfRadius, sampledAlpha, winningOffset);

    trackMask(vec2(1.0, 0.0) * fullRadius, sampledAlpha, winningOffset);
    trackMask(vec2(0.92387953, 0.38268343) * fullRadius, sampledAlpha, winningOffset);
    trackMask(vec2(0.70710678, 0.70710678) * fullRadius, sampledAlpha, winningOffset);
    trackMask(vec2(0.38268343, 0.92387953) * fullRadius, sampledAlpha, winningOffset);
    trackMask(vec2(0.0, 1.0) * fullRadius, sampledAlpha, winningOffset);
    trackMask(vec2(-0.38268343, 0.92387953) * fullRadius, sampledAlpha, winningOffset);
    trackMask(vec2(-0.70710678, 0.70710678) * fullRadius, sampledAlpha, winningOffset);
    trackMask(vec2(-0.92387953, 0.38268343) * fullRadius, sampledAlpha, winningOffset);
    trackMask(vec2(-1.0, 0.0) * fullRadius, sampledAlpha, winningOffset);
    trackMask(vec2(-0.92387953, -0.38268343) * fullRadius, sampledAlpha, winningOffset);
    trackMask(vec2(-0.70710678, -0.70710678) * fullRadius, sampledAlpha, winningOffset);
    trackMask(vec2(-0.38268343, -0.92387953) * fullRadius, sampledAlpha, winningOffset);
    trackMask(vec2(0.0, -1.0) * fullRadius, sampledAlpha, winningOffset);
    trackMask(vec2(0.38268343, -0.92387953) * fullRadius, sampledAlpha, winningOffset);
    trackMask(vec2(0.70710678, -0.70710678) * fullRadius, sampledAlpha, winningOffset);
    trackMask(vec2(0.92387953, -0.38268343) * fullRadius, sampledAlpha, winningOffset);

    float glyphCoreCoverage = smoothstep(MASK_EPSILON, 0.26, centerAlpha);
    float dilatedCoverage = smoothstep(MASK_EPSILON, 0.26, sampledAlpha);
    float contour = dilatedCoverage * (1.0 - glyphCoreCoverage);
    float support = step(MASK_EPSILON, contour);

    if (uDebugMode > 1.5 && uDebugMode < 2.5) {
      gl_FragColor = vec4(vec3(centerAlpha), centerAlpha);
      return;
    }
    if (uDebugMode > 2.5) {
      gl_FragColor = vec4(vec3(support), support);
      return;
    }
    if (uDebugMode > 0.5 || support < 0.5 || source.a <= MASK_EPSILON) {
      gl_FragColor = source;
      return;
    }

    vec2 normal = normalize(winningOffset + vec2(0.0001));
    float direction = uDirection == 0.0 ? 1.0 : uDirection;
    vec2 tangent = vec2(-normal.y, normal.x) * direction;
    float energy = clamp(uEnergy, 0.0, 1.0);
    float energyFocus = smoothstep(0.012, 0.1, energy);
    vec2 shift = uTexelSize
      * uChannelShiftPx
      * mix(0.8, 2.35, energyFocus);
    vec2 cyanDirection = normal;
    vec2 magentaDirection = -normal * 0.5 + tangent * 0.8660254;
    vec2 yellowDirection = -normal * 0.5 - tangent * 0.8660254;
    vec4 cyanSample = geometrySample(vUv + cyanDirection * shift);
    vec4 magentaSample = geometrySample(vUv + magentaDirection * shift);
    vec4 yellowSample = geometrySample(vUv + yellowDirection * shift);
    float cyanAlpha = cyanSample.a;
    float magentaAlpha = magentaSample.a;
    float yellowAlpha = yellowSample.a;
    float channelLow = min(cyanAlpha, min(magentaAlpha, yellowAlpha));
    float channelHigh = max(cyanAlpha, max(magentaAlpha, yellowAlpha));
    vec3 exclusiveCoverage = max(
      vec3(cyanAlpha, magentaAlpha, yellowAlpha) - channelLow,
      vec3(0.0)
    );
    float coverageTotal = max(
      exclusiveCoverage.r + exclusiveCoverage.g + exclusiveCoverage.b,
      0.0001
    );
    float paperMix = smoothstep(0.45, 0.55, uTone);
    vec3 cyanInk = mix(
      vec3(0.0, 0.78, 0.86),
      vec3(0.0, 0.498, 0.549),
      paperMix
    );
    vec3 magentaInk = mix(
      vec3(0.94, 0.0, 0.58),
      vec3(0.663, 0.0, 0.345),
      paperMix
    );
    vec3 yellowInk = mix(
      vec3(1.0, 0.78, 0.0),
      vec3(0.561, 0.424, 0.0),
      paperMix
    );
    vec3 refractedStraight = (
      mix(straightColor(cyanSample), cyanInk, 0.96)
        * exclusiveCoverage.r
      + mix(straightColor(magentaSample), magentaInk, 0.96)
        * exclusiveCoverage.g
      + mix(straightColor(yellowSample), yellowInk, 0.96)
        * exclusiveCoverage.b
    ) / coverageTotal;
    vec3 sourceStraight = clamp(source.rgb / source.a, 0.0, 1.0);
    float geometryFringe = smoothstep(0.008, 0.18, channelHigh - channelLow);
    float contourPeak = smoothstep(0.06, 0.6, contour);
    float concentratedPeak = pow(geometryFringe * contourPeak, 0.9);
    float energyCompensation = mix(
      4.3,
      2.17,
      smoothstep(0.08, 1.0, energy)
    );
    float chromaMix = clamp(
      concentratedPeak
        * uStrength
        * mix(0.36, energyCompensation, energyFocus),
      0.0,
      1.0
    );
    vec3 outputStraight = mix(sourceStraight, refractedStraight, chromaMix);
    gl_FragColor = vec4(outputStraight * source.a, source.a);
  }
`;class io extends ii{constructor(e){const t={tDiffuse:new C(null),uGlyphMask:new C(null),uTexelSize:new C(new N(1,1)),uContourRadiusPx:new C(St),uChannelShiftPx:new C(Mt),uStrength:new C(bt),uTone:new C(0),uEnergy:new C(0),uDirection:new C(1),uDebugMode:new C(Ct.composite)};super(new Q({name:"GlyphContourPass",uniforms:t,vertexShader:eo,fragmentShader:to,blending:Oi,depthTest:!1,depthWrite:!1,toneMapped:!1})),this.renderer=e,this.glyphUniforms=t,this.enabled=!1}renderer;glyphUniforms;savedClearColor=new Ie;savedViewport=new J;savedScissor=new J;mode={kind:"direct"};maskTarget=null;targetWidth=1;targetHeight=1;allocationCount=0;resizeCount=0;maskRenderCount=0;disposed=!1;setMode(e){this.disposed||this.mode.kind===e.kind||(this.mode=e,this.enabled=e.kind==="interactive",this.enabled||this.releaseResources())}resize(e,t,o){if(this.disposed)return;const r=Math.max(.25,o),s=Math.max(1,Math.round(e*r)),n=Math.max(1,Math.round(t*r)),a=s!==this.targetWidth||n!==this.targetHeight;this.targetWidth=s,this.targetHeight=n,this.glyphUniforms.uTexelSize.value.set(1/s,1/n),this.glyphUniforms.uContourRadiusPx.value=St*r,this.glyphUniforms.uChannelShiftPx.value=Mt*r,!(!a||this.maskTarget===null)&&(this.maskTarget.setSize(s,n),this.resizeCount+=1)}setState({tone:e,energy:t,direction:o}){const r=bt+Ee(t)*Ki,s=1+(Qi-1)*Ee(e);this.glyphUniforms.uStrength.value=r*s,this.glyphUniforms.uTone.value=Ee(e),this.glyphUniforms.uEnergy.value=Ee(t),this.glyphUniforms.uDirection.value=Math.sign(o)}renderMask(e,t){const o=this.ensureResources();if(o===null)return;const r=this.renderer.getRenderTarget(),s=this.renderer.autoClear;this.renderer.getClearColor(this.savedClearColor);const n=this.renderer.getClearAlpha();this.renderer.getViewport(this.savedViewport),this.renderer.getScissor(this.savedScissor);const a=this.renderer.getScissorTest();try{this.renderer.autoClear=!1,this.renderer.setRenderTarget(o),this.renderer.setViewport(0,0,this.targetWidth,this.targetHeight),this.renderer.setScissorTest(!1),this.renderer.setClearColor(0,0),this.renderer.clear(!0,!1,!1),this.renderer.render(e,t),this.maskRenderCount+=1}finally{this.renderer.setRenderTarget(r),this.renderer.setClearColor(this.savedClearColor,n),this.renderer.setViewport(this.savedViewport),this.renderer.setScissor(this.savedScissor),this.renderer.setScissorTest(a),this.renderer.autoClear=s}}warmup(e,t){this.enabled&&this.renderMask(e,t)}setDebugMode(e){this.glyphUniforms.uDebugMode.value=Ct[e]}getDiagnostics(){return{enabled:this.enabled,resourcesAllocated:this.maskTarget!==null,targetWidth:this.maskTarget?.width??0,targetHeight:this.maskTarget?.height??0,allocationCount:this.allocationCount,resizeCount:this.resizeCount,maskRenderCount:this.maskRenderCount,targetId:this.maskTarget===null?0:this.allocationCount,strength:this.glyphUniforms.uStrength.value}}readMaskDiagnostics(){const e=this.maskTarget;if(e===null)return{maximumAlpha:0,coveredPixels:0};const t=new Uint8Array(e.width*e.height*4);this.renderer.readRenderTargetPixels(e,0,0,e.width,e.height,t);let o=0,r=0;for(let s=3;s<t.length;s+=4){const n=t[s];o=Math.max(o,n),n>0&&(r+=1)}return{maximumAlpha:o,coveredPixels:r}}dispose(){this.disposed||(this.disposed=!0,this.enabled=!1,this.releaseResources(),super.dispose())}ensureResources(){if(this.disposed||!this.enabled)return null;if(this.maskTarget!==null)return this.maskTarget;const e=new qt(this.targetWidth,this.targetHeight,{type:ot,format:ze,minFilter:te,magFilter:te,depthBuffer:!1,stencilBuffer:!1,samples:0});return e.texture.name="GlyphContour.mask",e.texture.colorSpace=ie,e.texture.generateMipmaps=!1,this.maskTarget=e,this.glyphUniforms.uGlyphMask.value=e.texture,this.allocationCount+=1,e}releaseResources(){this.maskTarget?.dispose(),this.maskTarget=null,this.glyphUniforms.uGlyphMask.value=null}}const oo=["solid","wire","points","glyphs"];function ro(i){return typeof i=="string"&&oo.some(e=>e===i)}function Ye(i){const e=document.querySelector(i);if(e===null)throw new Error(`Missing required material instrument element: ${i}`);return e}class no{constructor(e){this.options=e,this.observer=new IntersectionObserver(this.handleIntersection,{threshold:[0,.18,.5]})}options;section=Ye(".chapter--xray");controls=Ye(".material-switcher");status=Ye("[data-material-status]");buttons=Array.from(document.querySelectorAll("[data-material-mode]"));observer;lockedMode=null;previewMode=null;sectionVisible=!1;active=!1;start(){this.active||(this.active=!0,this.controls.addEventListener("pointerover",this.handlePointerOver),this.controls.addEventListener("pointerleave",this.handlePointerLeave),this.controls.addEventListener("focusin",this.handleFocusIn),this.controls.addEventListener("focusout",this.handleFocusOut),this.controls.addEventListener("click",this.handleClick),this.controls.addEventListener("keydown",this.handleKeydown),window.addEventListener("b4r7x:webgl-fallback",this.handleWebGLFallback),this.observer.observe(this.section),this.render())}dispose(){this.active&&(this.active=!1,this.controls.removeEventListener("pointerover",this.handlePointerOver),this.controls.removeEventListener("pointerleave",this.handlePointerLeave),this.controls.removeEventListener("focusin",this.handleFocusIn),this.controls.removeEventListener("focusout",this.handleFocusOut),this.controls.removeEventListener("click",this.handleClick),this.controls.removeEventListener("keydown",this.handleKeydown),window.removeEventListener("b4r7x:webgl-fallback",this.handleWebGLFallback),this.observer.disconnect(),this.options.onChange(null))}handleWebGLFallback=()=>{this.dispose()};handleIntersection=e=>{const t=e.find(o=>o.target===this.section);t!==void 0&&(this.sectionVisible=t.isIntersecting&&t.intersectionRatio>=.18,this.sectionVisible||this.setPreview(null))};handlePointerOver=e=>{const t=this.modeFromTarget(e.target);t!==null&&this.setPreview(t)};handlePointerLeave=()=>{this.setPreview(this.lockedMode)};handleFocusIn=e=>{const t=this.modeFromTarget(e.target);t!==null&&this.setPreview(t)};handleFocusOut=e=>{const t=e.relatedTarget;t instanceof Node&&this.controls.contains(t)||this.setPreview(this.lockedMode)};handleClick=e=>{const t=this.modeFromTarget(e.target);t!==null&&(this.lockedMode=this.lockedMode===t?null:t,this.setPreview(this.lockedMode))};handleKeydown=e=>{e.key==="Escape"&&(this.lockedMode=null,this.setPreview(null))};modeFromTarget(e){if(!(e instanceof Element))return null;const o=e.closest("[data-material-mode]")?.dataset.materialMode;return ro(o)?o:null}setPreview(e){this.previewMode=this.sectionVisible?e:null,this.options.onChange(this.previewMode),window.dispatchEvent(new CustomEvent("b4r7x:material-preview",{detail:this.previewMode})),this.render()}render(){for(const e of this.buttons)e.setAttribute("aria-pressed",String(e.dataset.materialMode===this.lockedMode));this.status.textContent=this.previewMode===null?"Auto / scroll-controlled":`${this.previewMode} / ${this.lockedMode===this.previewMode?"locked":"preview"}`}}const Xe=27,Tt=44,At=.965,so=.95,ao=80,Pt=6,$e=.004,q={relaxation:.96,mouseFade:.945,pointerStrength:76,influenceDistance:5.2,displacementScale:.0075,shiftScale:.0024,chromaStrength:1.6};function ke(i,e=0,t=1){return Math.min(t,Math.max(e,i))}const lo=`
  varying vec2 vUv;

  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`,co=`
  uniform vec2 uMouse;
  uniform vec2 uDeltaMouse;
  uniform float uMouseMove;
  uniform float uRelaxation;
  uniform float uGridSize;
  uniform float uDistance;

  void main() {
    vec2 uv = gl_FragCoord.xy / resolution.xy;
    vec4 color = texture2D(uGrid, uv);
    float distanceFromMouse = distance(uv, uMouse);
    float influence = 1.0 - smoothstep(
      0.0,
      uDistance / uGridSize,
      distanceFromMouse
    );

    color.rg += uDeltaMouse * influence * uMouseMove;
    color.rg *= mix(0.88, uRelaxation, uMouseMove);
    gl_FragColor = color;
  }
`,ho=`
  precision highp float;

  uniform sampler2D tDiffuse;
  uniform sampler2D uGrid;
  uniform vec2 uViewportSize;
  uniform float uDisplacementScale;
  uniform float uShiftScale;
  uniform float uChromaStrength;
  uniform float uTone;
  uniform float uGridResolution;
  uniform float uGridSmoothing;
  varying vec2 vUv;

  vec2 safeUv(vec2 uv) {
    return clamp(uv, vec2(0.001), vec2(0.999));
  }

  vec2 squareUvs(vec2 uv) {
    float viewportAspect = uViewportSize.x / uViewportSize.y;
    vec2 ratio = vec2(
      min(viewportAspect, 1.0),
      min(1.0 / viewportAspect, 1.0)
    );
    return uv * ratio + (1.0 - ratio) * 0.5;
  }

  vec4 sampleDisplacement(vec2 uv) {
    if (uGridSmoothing < 0.5) return texture2D(uGrid, uv);
    vec2 size = vec2(uGridResolution);
    vec2 position = uv * size - 0.5;
    vec2 base = floor(position);
    vec2 blend = fract(position);
    vec2 uv00 = safeUv((base + vec2(0.5, 0.5)) / size);
    vec2 uv10 = safeUv((base + vec2(1.5, 0.5)) / size);
    vec2 uv01 = safeUv((base + vec2(0.5, 1.5)) / size);
    vec2 uv11 = safeUv((base + vec2(1.5, 1.5)) / size);
    vec4 low = mix(texture2D(uGrid, uv00), texture2D(uGrid, uv10), blend.x);
    vec4 high = mix(texture2D(uGrid, uv01), texture2D(uGrid, uv11), blend.x);
    return mix(low, high, blend.y);
  }

  void main() {
    vec4 displacement = sampleDisplacement(squareUvs(vUv));
    vec2 combinedDisplacement = displacement.rg;
    float displacementStrength = clamp(
      length(combinedDisplacement),
      0.0,
      2.0
    );
    vec2 finalUvs = safeUv(
      vUv - combinedDisplacement * uDisplacementScale * 1.65
    );
    vec2 flowShift = combinedDisplacement * uShiftScale * 2.4;
    vec4 spatial = texture2D(tDiffuse, finalUvs);
    vec4 cyanSample = texture2D(
      tDiffuse,
      safeUv(finalUvs + flowShift * 0.25)
    );
    vec4 magentaSample = texture2D(
      tDiffuse,
      safeUv(finalUvs + flowShift * 1.5)
    );
    vec4 yellowSample = texture2D(
      tDiffuse,
      safeUv(finalUvs + flowShift * 2.0)
    );

    float channelHigh = max(
      cyanSample.a,
      max(magentaSample.a, yellowSample.a)
    );
    float channelLow = min(
      cyanSample.a,
      min(magentaSample.a, yellowSample.a)
    );
    float fringe = smoothstep(0.015, 0.18, channelHigh - channelLow)
      * smoothstep(0.08, 0.6, displacementStrength);
    vec3 exclusiveCoverage = max(
      vec3(cyanSample.a, magentaSample.a, yellowSample.a) - channelLow,
      vec3(0.0)
    );
    float coverageTotal = max(
      exclusiveCoverage.r + exclusiveCoverage.g + exclusiveCoverage.b,
      0.0001
    );
    float paperMix = smoothstep(0.45, 0.55, uTone);
    vec3 cyanInk = mix(
      vec3(0.0, 0.78, 0.86),
      vec3(0.0, 0.498, 0.549),
      paperMix
    );
    vec3 magentaInk = mix(
      vec3(0.94, 0.0, 0.58),
      vec3(0.663, 0.0, 0.345),
      paperMix
    );
    vec3 yellowInk = mix(
      vec3(1.0, 0.78, 0.0),
      vec3(0.561, 0.424, 0.0),
      paperMix
    );
    vec3 spectralStraight = (
      cyanInk * exclusiveCoverage.r
      + magentaInk * exclusiveCoverage.g
      + yellowInk * exclusiveCoverage.b
    ) / coverageTotal;
    float strongFringe = fringe * smoothstep(
      1.05,
      1.55,
      displacementStrength
    );
    float chromaMix = pow(strongFringe, 2.8) * 0.95 * uChromaStrength;
    float outputAlpha = spatial.a;
    vec3 neutralStraight = clamp(
      spatial.rgb / max(outputAlpha, 0.0001),
      vec3(0.0),
      vec3(1.0)
    );
    float neutralLuminance = dot(
      neutralStraight,
      vec3(0.2126, 0.7152, 0.0722)
    );
    float spectralLuminance = dot(
      spectralStraight,
      vec3(0.2126, 0.7152, 0.0722)
    );
    vec3 spectralChroma = spectralStraight - vec3(spectralLuminance);
    float chromaMagnitude = max(
      abs(spectralChroma.r),
      max(abs(spectralChroma.g), abs(spectralChroma.b))
    );
    vec3 chromaDirection = spectralChroma / max(chromaMagnitude, 0.0001);
    vec3 prismCenter = vec3(min(neutralLuminance, 0.9));
    vec3 positiveRoom = (1.0 - prismCenter) / max(chromaDirection, vec3(0.0001));
    vec3 negativeRoom = prismCenter / max(-chromaDirection, vec3(0.0001));
    vec3 channelRoom = mix(
      negativeRoom,
      positiveRoom,
      step(vec3(0.0), chromaDirection)
    );
    float prismScale = max(
      0.0,
      min(0.28, min(channelRoom.r, min(channelRoom.g, channelRoom.b)))
    ) * uChromaStrength;
    vec3 prismStraight = prismCenter + chromaDirection * prismScale;
    vec3 outputColor = mix(
      neutralStraight,
      prismStraight,
      chromaMix
    ) * outputAlpha;
    outputColor = clamp(outputColor, vec3(0.0), vec3(outputAlpha));

    gl_FragColor = vec4(outputColor, outputAlpha);
  }
`;class uo{constructor(e,t,o,r){this.renderer=e,this.scene=t,this.camera=o,this.glyphContour=r,this.uniforms={tDiffuse:new C(null),uGrid:new C(null),uViewportSize:new C(new N(1,1)),uDisplacementScale:new C(.006),uShiftScale:new C(.001),uChromaStrength:new C(1),uTone:new C(0),uGridResolution:new C(Xe),uGridSmoothing:new C(0)};const s=new Q({name:"CodropsGridDisplacementPass",uniforms:this.uniforms,vertexShader:lo,fragmentShader:ho,depthTest:!1,depthWrite:!1,toneMapped:!1});this.displacementPass=new ii(s);const n=new qt(1,1,{type:ot,format:ze,depthBuffer:!0,stencilBuffer:!1,samples:0});n.texture.colorSpace=ie,n.texture.minFilter=Oe,n.texture.magFilter=Oe,n.texture.generateMipmaps=!1,this.composer=new Yi(this.renderer,n);const a=new Xi(this.scene,this.camera);a.clearAlpha=0,this.composer.addPass(a),this.composer.addPass(this.displacementPass),this.composer.addPass(this.glyphContour);const l=this.renderer.getSize(new N);this.resize(l.x,l.y,this.renderer.getPixelRatio())}renderer;scene;camera;glyphContour;composer;displacementPass;uniforms;width=1;height=1;pixelRatio=1;mode={kind:"direct"};simulation=null;simulations=new Map;simulationUnavailable=!1;lastPointer=new N;hasPointer=!1;energy=0;tone=0;resize(e,t,o){this.width=Math.max(1,e),this.height=Math.max(1,t),this.pixelRatio=Math.max(.25,o),this.uniforms.uViewportSize.value.set(this.width,this.height),this.isPointerEnabled()||this.reset(),this.resizeComposer()}pointer(e,t){if(!this.isPointerEnabled())return;const o=this.ensureSimulation();if(o===null)return;const r=new N(ke(e),ke(t));if(!this.hasPointer){this.hasPointer=!0,this.lastPointer.copy(r),o.uniforms.uMouse.value.copy(r);return}o.uniforms.uDeltaMouse.value.subVectors(r,this.lastPointer).multiplyScalar(this.profileValue(ao,q.pointerStrength)),o.uniforms.uMouse.value.copy(r),o.uniforms.uMouseMove.value=1,this.lastPointer.copy(r),this.energy=1}render(e){const t=this.simulation,o=this.isPointerEnabled()&&t!==null&&this.energy>$e;if(this.displacementPass.enabled=o,!o&&!this.glyphContour.enabled){this.renderer.render(this.scene,this.camera);return}if(o&&t!==null){const r=ke(e,0,.05)*60,s=this.profileValue(so,q.mouseFade),n=this.profileValue(At,q.relaxation);t.uniforms.uMouseMove.value*=Math.pow(s,r),t.uniforms.uDeltaMouse.value.multiplyScalar(Math.pow(n,r)),t.uniforms.uRelaxation.value=Math.pow(n,r),t.renderer.compute(),this.uniforms.uGrid.value=t.renderer.getCurrentRenderTarget(t.variable).texture,this.energy*=Math.pow(s,r)}this.composer.render(e),o&&this.energy<=$e&&this.reset()}hasEnergy(){return this.isPointerEnabled()&&this.energy>$e}getDiagnostics(){return{energy:this.energy,pointerEnabled:this.isPointerEnabled(),simulationReady:this.simulation!==null,displacementPassEnabled:this.displacementPass.enabled}}warmup(){if(this.mode.kind!=="interactive")return;const e=this.tone;for(const t of[0,1]){this.setTone(t);const o=this.ensureSimulation();if(o===null)break;o.renderer.compute(),this.uniforms.uGrid.value=o.renderer.getCurrentRenderTarget(o.variable).texture,this.displacementPass.enabled=!0,this.composer.render(0),this.reset()}this.setTone(e),this.displacementPass.enabled=!1,this.composer.render(0)}setMode(e){this.mode.kind!==e.kind&&(this.mode=e,this.isPointerEnabled()?this.ensureSimulation():this.reset(),this.resizeComposer())}setTone(e){this.tone=ke(e),this.uniforms.uTone.value=this.tone;const t=this.tone<.5?Xe:Tt;this.uniforms.uGridResolution.value=t,this.uniforms.uGridSmoothing.value=this.tone<.5?0:1,this.simulation!==null&&this.simulation.gridSize!==t&&(this.reset(),this.simulation=this.simulations.get(t)??null,this.uniforms.uGrid.value=this.simulation===null?null:this.simulation.renderer.getCurrentRenderTarget(this.simulation.variable).texture,this.hasPointer=!1),this.uniforms.uDisplacementScale.value=this.profileValue(.006,q.displacementScale),this.uniforms.uShiftScale.value=this.profileValue(.001,q.shiftScale),this.uniforms.uChromaStrength.value=this.profileValue(1,q.chromaStrength),this.simulation!==null&&(this.simulation.uniforms.uDistance.value=this.profileValue(Pt,q.influenceDistance))}dispose(){for(const e of this.simulations.values())e.renderer.dispose();this.simulations.clear(),this.simulation=null,this.displacementPass.dispose(),this.composer.dispose()}isPointerEnabled(){return this.mode.kind==="interactive"&&!this.simulationUnavailable}ensureSimulation(){if(this.simulation!==null)return this.simulation;if(this.simulationUnavailable)return null;const e=this.tone<.5?Xe:Tt,t=this.simulations.get(e);if(t!==void 0)return this.simulation=t,this.uniforms.uGrid.value=t.renderer.getCurrentRenderTarget(t.variable).texture,t;const o=new $i(e,e,this.renderer);o.setDataType(rt);const r=o.createTexture(),s=r.image.data;s.fill(0),r.needsUpdate=!0;const n=o.addVariable("uGrid",co,r),a={uMouse:new C(new N),uDeltaMouse:new C(new N),uMouseMove:new C(0),uRelaxation:new C(At),uGridSize:new C(e),uDistance:new C(this.profileValue(Pt,q.influenceDistance))};Object.assign(n.material.uniforms,a),o.setVariableDependencies(n,[n]);const l=o.init();return l!==null?(o.dispose(),this.simulationUnavailable=!0,console.warn(`Grid displacement disabled: ${l}`),null):(this.simulation={renderer:o,variable:n,uniforms:a,initialTexture:r,initialData:s,gridSize:e},this.simulations.set(e,this.simulation),this.uniforms.uGrid.value=o.getCurrentRenderTarget(n).texture,this.simulation)}resizeComposer(){const e=this.mode.kind==="interactive";this.composer.setPixelRatio(e?this.pixelRatio:1),this.composer.setSize(e?this.width:1,e?this.height:1)}profileValue(e,t){return e+(t-e)*this.tone}reset(){this.hasPointer=!1,this.energy=0;const e=this.simulation;if(e!==null){e.uniforms.uMouseMove.value=0,e.uniforms.uDeltaMouse.value.set(0,0),e.initialData.fill(0),e.initialTexture.needsUpdate=!0;for(const t of e.variable.renderTargets)e.renderer.renderTexture(e.initialTexture,t);this.uniforms.uGrid.value=e.renderer.getCurrentRenderTarget(e.variable).texture}}}function mo({viewportWidth:i,canHover:e,hasFinePointer:t,reducedMotion:o,caseOpen:r}){return i>=832&&e&&t&&!o&&!r?{kind:"interactive"}:{kind:"direct"}}const Et=""+new URL("archivo-latin-400-normal-Bl602Mgc.woff",import.meta.url).href,kt=""+new URL("fragment-mono-latin-400-normal-BYwT3kSJ.woff",import.meta.url).href;function A(i,e=0,t=1){return Math.min(t,Math.max(e,i))}function ee(i){const e=A(i);return e*e*(3-2*e)}function Ft(i,e,t,o){return i+(e-i)*(1-Math.exp(-7*o))}const po=.16,fo=.44,vo=.36,go=.52,yo=24;function oi(i,e,t=!1){const o=i-e,r=t?vo:po,s=t?go:fo,n=A((Math.abs(o)-r)/(s-r)),a=1-ee(n),l=o<0?1:-1;return{opacity:a,offsetY:l*(1-a)*yo}}const Rt=4,Fe=80,wo=.25,xo={heading:{url:Et,weight:400},body:{url:Et,weight:400},meta:{url:kt,weight:400},link:{url:kt,weight:400}};function ri(i,e){return e===0?i==="heading"?"0.35%":i==="body"?"0.55%":"0.6%":i==="heading"?"0.55%":i==="body"?"0.8%":"0.75%"}function ni(i,e=0,t=1){return Math.min(t,Math.max(e,i))}function et(i,e){const t=Number.parseFloat(i);return Number.isFinite(t)?t:e}function So(i){return i.matches("h1, h2, h3, h4, h5, h6")?"heading":i.matches("dt")||i.closest(".meta, .project__meta, .case-view__meta")!==null?"meta":i.matches("a, button")||i.closest(".text-link, .project__link, .project__open-label")!==null?"link":"body"}function Mo(i){return i==="center"?"center":i==="right"||i==="end"?"right":i==="justify"?"justify":"left"}function bo(i){return i==="nowrap"||i==="pre"?"nowrap":"normal"}function Co(i){return i==="normal"?"normal":"break-word"}function To(i,e){const t=Number.parseFloat(i);return Number.isFinite(t)?t/e:"normal"}function Ao(i){let e=1,t=i;for(;t!==null&&!t.matches("[data-journey-copy]");)e*=et(getComputedStyle(t).opacity,1),t=t.parentElement;return ni(e)}function Po(i,e){const t=i.closest("[data-journey]");if(!(t instanceof HTMLElement))return null;const o=e.indexOf(t);return o===-1?null:o}function si(i,e){const t=Math.max(1,et(e.fontSize,16));i.fontSize=t,i.lineHeight=To(e.lineHeight,t),i.letterSpacing=et(e.letterSpacing,0)/t,i.textAlign=Mo(e.textAlign),i.whiteSpace=bo(e.whiteSpace),i.overflowWrap=Co(e.overflowWrap)}function Eo(i){return new Promise(e=>i.sync(e))}function ko(i,e,t){const o=So(e),r=xo[o],s=e.getBoundingClientRect(),n=new Ji;return n.text=e.innerText,n.font=r.url,n.fontWeight=r.weight,n.maxWidth=Math.max(1,s.width),n.anchorX="left",n.anchorY="top",n.color=16777215,n.outlineColor=0,n.outlineWidth=ri(o,1),n.outlineBlur="0%",n.outlineOpacity=.72,n.depthOffset=-2,n.renderOrder=20,n.frustumCulled=!1,n.visible=!1,si(n,getComputedStyle(e)),i.add(n),{element:e,text:n,role:o,journeyIndex:Po(e,t),baseOpacity:Ao(e),maxWidth:n.maxWidth,journeyOpacity:1,isInViewport:!1}}class lt{constructor(e,t,o){this.scene=e,this.camera=t;const r=Array.from(document.querySelectorAll("[data-journey]")),s=new Set(o);this.entries=Array.from(s,n=>ko(e,n,r)),this.setJourneyOpacity(0),this.update()}scene;camera;entries;cameraPosition=new D;cameraQuaternion=new be;localPosition=new D;foreground=1;globalOpacity=1;isDisposed=!1;static async create({scene:e,camera:t,elements:o}){const r=new lt(e,t,o);try{return await Promise.all(r.entries.map(s=>Eo(s.text))),r}catch(s){throw r.dispose(),s}}resize(){if(!this.isDisposed){for(const e of this.entries){si(e.text,getComputedStyle(e.element));const t=e.element.getBoundingClientRect().width;t>0&&(e.maxWidth=t,e.text.maxWidth=t),e.text.sync()}this.update()}}warmup(e){if(this.isDisposed)return;const t=this.entries.map(o=>o.text.visible);for(const o of this.entries)o.text.visible=!0;e.compile(this.scene,this.camera),e.render(this.scene,this.camera),this.entries.forEach((o,r)=>{o.text.visible=t[r]??!1})}update(){if(this.isDisposed)return;const e=Math.max(1,window.innerWidth),t=Math.max(1,window.innerHeight),o=2*Math.tan(zi.degToRad(this.camera.fov*.5))*Rt,r=o*this.camera.aspect,s=o/t;this.camera.updateWorldMatrix(!0,!1),this.camera.getWorldPosition(this.cameraPosition),this.camera.getWorldQuaternion(this.cameraQuaternion);for(const n of this.entries){if(n.journeyOpacity<=.002){n.text.visible=!1;continue}const a=n.element.getBoundingClientRect();if(this.refreshEntry(n,a),!n.text.visible)continue;const l=-r*.5+a.left/e*r,c=o*.5-a.top/t*o;this.localPosition.set(l,c,-Rt),this.localPosition.applyQuaternion(this.cameraQuaternion).add(this.cameraPosition),n.text.position.copy(this.localPosition),n.text.quaternion.copy(this.cameraQuaternion),n.text.scale.setScalar(s)}}setPalette(e){if(this.isDisposed||e===this.foreground)return;this.foreground=e;const t=e===1?16777215:2302755,o=e===1?0:15855851;for(const r of this.entries)r.text.color=t,r.text.outlineColor=o,r.text.outlineWidth=ri(r.role,e)}setGlobalOpacity(e){if(!this.isDisposed){this.globalOpacity=ni(e);for(const t of this.entries)this.applyVisibility(t)}}setJourneyOpacity(e){if(!this.isDisposed)for(const t of this.entries){const o=t.journeyIndex===null?null:oi(e,t.journeyIndex);t.journeyOpacity=o?.opacity??1,this.applyVisibility(t)}}dispose(){if(!this.isDisposed){this.isDisposed=!0;for(const e of this.entries)e.text.removeFromParent(),e.text.dispose()}}refreshEntry(e,t){let o=!1;t.width>0&&Math.abs(t.width-e.maxWidth)>wo&&(e.maxWidth=t.width,e.text.maxWidth=t.width,o=!0),o&&e.text.sync(),e.isInViewport=t.width>0&&t.height>0&&t.right>=-Fe&&t.left<=window.innerWidth+Fe&&t.bottom>=-Fe&&t.top<=window.innerHeight+Fe,this.applyVisibility(e)}applyVisibility(e){const t=e.baseOpacity*e.journeyOpacity*this.globalOpacity;e.text.fillOpacity=t,e.text.visible=e.isInViewport&&t>.002}}const G=8,ue=96,Dt="+-=/|\\:;#<>[]{}~^*·×01",Fo='700 72px "Fragment Mono"',Ro=3e3,Do=.7,Io=.3;function Oo(i,e){const t=Math.min(1,Math.max(0,i.y+.5)),o=Do*(1-t)+Io*e;return Math.min(1,Math.max(0,o))}function It(i){let e=i;return()=>{e|=0,e=e+1831565813|0;let t=Math.imul(e^e>>>15,1|e);return t=t+Math.imul(t^t>>>7,61|t)^t,((t^t>>>14)>>>0)/4294967296}}const zo=`
  attribute vec2 aCell;
  attribute float aShade;
  attribute vec3 aDir;
  attribute float aSeed;
  attribute float aFall;
  attribute float aAnatomy;
  attribute float aPrintX;

  uniform float uTime;
  uniform float uIntro;
  uniform float uStorm;
  uniform float uStormOn;
  uniform vec2 uEdgeRadius;
  uniform float uScatter;
  uniform float uMorph;
  uniform float uMorphOn;
  uniform sampler2D uMorphTargets;
  uniform vec2 uMorphGrid;
  uniform mat4 uMorphMatrix;
  uniform float uMorphFade;

  varying vec2 vUv;
  varying vec2 vCell;
  varying float vShade;
  varying float vFringe;
  varying float vFade;
  varying float vLock;

  void main() {
    vUv = uv;
    vShade = aShade;

    // Staggered assembly: each glyph flies in from a scattered cloud. The storm
    // run prints the specimen behind a traveling wavefront — a horizontal
    // press-head (aPrintX, left->right, the direction the sheet later rolls)
    // crossed with the crown-down anatomy stagger so the front leans as it
    // sweeps. uStormOn = 0 keeps the original seed order bit-exact for mobile
    // and reduced motion.
    float printOrder = mix(aAnatomy, aPrintX, 0.55);
    float order = mix(aSeed, printOrder, uStormOn);
    float k = smoothstep(order * 0.55, order * 0.55 + 0.42, uIntro);

    // Lock ridge: a glyph flares to a bright press impression as it locks
    // (k crossing 0.5) and settles to its final ink. Across the staggered set
    // this is the print-head sweeping over the specimen. Sharpened so it stays
    // a ridge rather than a bloom; storm-gated so mobile/reduced never see it.
    vLock = uStormOn * pow(clamp(k * (1.0 - k) * 4.0, 0.0, 1.0), 2.5);

    // Scroll release: low glyphs let go first, so the deer erodes from the
    // legs upward and the antler contour is the last thing holding shape.
    // Everything below is a pure function of the uniforms, so scrubbing back
    // reassembles exactly.
    float r = smoothstep(aFall * 0.55, aFall * 0.55 + 0.3, uScatter);

    // Metamorphosis progress: the thread organism materializes slightly
    // ahead of uMorph, so a released glyph leaves the fall and streams
    // toward strands that are already visibly rising. The release gate
    // keeps a fresh detachment tumbling before the current catches it;
    // uMorphOn = 0 keeps the plain fall on mobile and reduced motion.
    float m = uMorph * smoothstep(0.1, 0.85, r) * uMorphOn;
    // A glyph joining the organism settles: flicker, spin and swirl die down
    // and it re-solidifies as one thread of the ribbon before dissolving.
    float settle = smoothstep(0.45, 0.8, m);
    // Survivors: a small fraction of the deer stays woven into the ribbon
    // past the handoff, riding its strands, and only fades once the scroll
    // moves on (uMorphFade) — the two systems share the same characters.
    float survivor = step(fract(aSeed * 7.77), 0.08);

    // Decode flicker: a glyph that has not landed, or has detached, cycles
    // through atlas cells; a settled one shows its final character.
    float unsettled = max(1.0 - step(0.97, k), step(0.02, r) * (1.0 - settle));
    float idx = floor(uTime * (7.0 + aSeed * 9.0) + aSeed * 64.0);
    vec2 noiseCell = vec2(
      mod(idx, ${G}.0),
      mod(floor(idx / ${G}.0), ${G}.0)
    );
    vCell = mix(aCell, noiseCell, unsettled);

    // Spin on the way in and while falling.
    float angle = (1.0 - k) * (aSeed - 0.5) * 6.0
      + r * (aSeed - 0.5) * 14.0 * (1.0 - 0.85 * settle);
    float ca = cos(angle);
    float sa = sin(angle);
    vec3 p = position;
    p.xy = mat2(ca, -sa, sa, ca) * p.xy;

    // Without the morph a glyph shrinks out late in its fall; with it the
    // glyph survives the whole transit, condenses toward thread-dash scale
    // as it settles, and shrinks out only at the very end of the segment
    // (keyed on uScatter, not m, so landed characters rest on the ribbon
    // instead of vanishing the moment they arrive). Survivors skip that and
    // shrink with their own late fade.
    float shrink = mix(
      1.0 - smoothstep(0.55, 1.0, r),
      (1.0 - 0.4 * settle)
        * (1.0 - smoothstep(0.86, 0.99, uScatter) * (1.0 - survivor))
        * (1.0 - uMorphFade * survivor),
      uMorphOn
    );
    vec3 center = (instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
    // Storm transit stays legible: a glyph keeps a readable size on the way
    // in instead of growing from nothing, and only exists once uStorm has
    // released it. Legacy fly-in (uStormOn = 0) keeps the original k scale.
    float grow = mix(k, min(1.0, 0.32 + 0.68 * k) * max(uStorm, k), uStormOn);
    // A glyph pops a hair oversized as the press-head stamps it, then settles.
    grow += vLock * 0.05;
    vec3 corner = (instanceMatrix * vec4(p * grow * shrink, 1.0)).xyz - center;

    // Fly-in paths. Legacy: a short straight drift from a scattered cloud.
    // Storm: spawn on an ellipse padded past the viewport (uEdgeRadius is in
    // deer-local units), then spiral inward. The storm alone pre-pulls every
    // sort a seed-varied fraction of the way in, so the frame fills with a
    // swirling current before the assembly wave (k) carries anything home —
    // without the pre-pull the whole cloud waits offscreen. The offset
    // rotates as the transit advances, with a perpendicular wobble peaking
    // mid-flight, so the sweep reads as currents, not straight rails.
    vec3 legacyDrift = aDir * (1.0 - k) * (0.5 + aSeed * 0.9);
    vec2 edgeDir = normalize(aDir.xy + vec2(1e-5));
    float kt = max(k, uStorm * (0.18 + 0.5 * fract(aSeed * 5.13)));
    float swirl = (1.0 - kt) * (aSeed - 0.5) * 2.2 * uStorm;
    float cs = cos(swirl);
    float sn = sin(swirl);
    vec2 arc = mat2(cs, -sn, sn, cs) * (edgeDir * uEdgeRadius);
    vec3 stormDrift = vec3(arc, aDir.z * 1.4) * (1.0 - kt);
    vec2 perp = vec2(-edgeDir.y, edgeDir.x);
    stormDrift.xy += perp * sin(kt * 9.4 + aSeed * 31.0) * 0.35 * kt * (1.0 - kt) * uStorm;
    vec3 pos = center + mix(legacyDrift, stormDrift, uStormOn);

    // Fall: gravity pull plus one shared wind direction with a light sway, so
    // the collapse reads as rain, not an explosion. The morph path saturates
    // the drop above the viewport floor and leans the wind toward the
    // organism, so shed characters drift in-frame until the current takes
    // them instead of raining out of the page.
    float drop = r * r;
    float budget = max(center.y + 0.88, 0.0);
    pos.y -= mix(
      drop * (0.9 + aSeed * 0.9),
      budget * (0.78 + 0.2 * aSeed) * (1.0 - exp(-2.6 * drop)),
      uMorphOn
    );
    pos.x += mix(drop * (0.2 + 0.28 * aSeed), -drop * (0.1 + 0.2 * aSeed), uMorphOn)
      + sin(r * 5.5 + aSeed * 37.0) * 0.05 * r;
    pos.z += sin(aSeed * 51.0 + r * 3.0) * 0.1 * r;

    // True targets: every glyph owns a slot on one of the organism's REAL
    // strands. uMorphTargets holds the about-state centerlines in organism
    // space and uMorphMatrix re-expresses them in deer space every frame,
    // so arrivals lie exactly on the ribbon's path as it materializes.
    // Survivors keep sliding gently along their strand after landing.
    float strandRow = floor(fract(aSeed * 17.3) * uMorphGrid.y);
    float slide = survivor * settle * sin(uTime * 0.4 + aSeed * 47.0) * 0.03;
    float tSlot = clamp(fract(aSeed * 61.7) + slide, 0.0, 1.0);
    float tScaled = tSlot * (uMorphGrid.x - 1.0);
    float tBase = floor(tScaled);
    float rowV = (strandRow + 0.5) / uMorphGrid.y;
    vec3 pA = texture2D(uMorphTargets, vec2((tBase + 0.5) / uMorphGrid.x, rowV)).xyz;
    vec3 pB = texture2D(
      uMorphTargets,
      vec2((min(tBase + 1.0, uMorphGrid.x - 1.0) + 0.5) / uMorphGrid.x, rowV)
    ).xyz;
    vec3 loom = (uMorphMatrix * vec4(mix(pA, pB, tScaled - tBase), 1.0)).xyz;
    // Ease into the attractor with a swirling arc that peaks mid-transit and
    // dies as the glyph settles, so the stream reads as a current that lays
    // the characters down on their strands instead of smearing them.
    float seek = m * m * (3.0 - 2.0 * m);
    float transit = m * (1.0 - m) * 4.0 * (1.0 - settle);
    pos = mix(pos, loom, seek);
    pos.x += sin(m * 6.28 + aSeed * 40.0) * 0.08 * transit;
    pos.y += cos(m * 5.19 + aSeed * 29.0) * 0.06 * transit + 0.12 * transit;

    // Idle float.
    pos.x += sin(uTime * 0.8 + aSeed * 41.0) * 0.004;
    pos.y += cos(uTime * 0.66 + aSeed * 33.0) * 0.004;

    // Fall mode erodes a glyph away mid-air; morph mode tatters it in
    // transit, restores it as it settles on the ribbon, and lets it REST
    // there: the dissolve is keyed on uScatter (not m), staggered through
    // the last fifth of the segment, so landed characters stay lying on the
    // strands while the organism densifies around them — a handover of
    // density, not an empty fade. Survivors ignore it and fade only with
    // uMorphFade once the scroll moves past the handoff.
    vFade = mix(
      smoothstep(0.5, 0.95, r),
      max(
        mix(
          smoothstep(0.8 + 0.16 * fract(aSeed * 29.3), 0.985, uScatter),
          uMorphFade,
          survivor
        ),
        0.35 * smoothstep(0.25, 0.7, r) * (1.0 - settle)
      ),
      uMorphOn
    );
    // The prism is a detachment pulse: chroma flares as a glyph lets go and
    // dies mid-fall, so the long transit stays monochrome. At rest the deer
    // is pure monochrome too.
    vFringe = smoothstep(0.04, 0.25, r) * (1.0 - smoothstep(0.45, 0.8, r));
    gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(pos + corner, 1.0);
  }
`,Lo=`
  uniform sampler2D uAtlas;
  uniform float uCell;
  uniform float uPaper;
  uniform float uPrism;
  uniform float uPulse;
  uniform float uStormOn;
  uniform float uSplitX;

  varying vec2 vUv;
  varying vec2 vCell;
  varying float vShade;
  varying float vFringe;
  varying float vFade;
  varying float vLock;

  void main() {
    // The press impression: a glyph flares bright as the print-head locks it
    // (vLock, a ridge travelling across the specimen) and the whole specimen
    // flares once at the registration pulse. Both storm-gated (vLock carries
    // uStormOn; uPulse gets it here), so mobile/reduced motion never see it.
    float impression = max(vLock, uPulse * uStormOn);
    // Registration split while a glyph is airborne during the disintegration,
    // across the whole deer at the registration pulse, or as wet CMY misregister
    // riding the lock wavefront and snapping to mono. uPrism gates the whole
    // effect off outside interactive mode: no CMY/RGB interaction on mobile,
    // coarse pointer, or reduced motion.
    float fringe = max(max(vFringe, uPulse), vLock * 0.7) * uPrism;

    vec2 guv = (vCell + vUv) * uCell;
    vec2 off = vec2(uCell * 0.05 * fringe, 0.0);
    float gc = texture2D(uAtlas, guv - off).r;
    float gm = texture2D(uAtlas, guv).r;
    float gy = texture2D(uAtlas, guv + off).r;
    float glyph = max(gm, max(gc, gy) * fringe);

    // Only pixels inside the character survive — the quad body never shows.
    // A falling glyph erodes by raising the threshold before it shrinks out.
    if (glyph < mix(0.32, 0.9, vFade)) discard;

    // The hero split line: every fragment left of uSplitX (framebuffer px)
    // sits over the paper panel and must set in dark ink, whatever the global
    // section tone says. uSplitX = 0 disables the split outside the hero.
    float paper = max(uPaper, 1.0 - step(uSplitX, gl_FragCoord.x));

    // Dark scene: light type. Paper scene: dark ink. The per-glyph lambert
    // baked into aShade keeps the flat cloud reading as a volume.
    vec3 ink = mix(vec3(0.55 + 0.45 * vShade), vec3(0.26 - 0.15 * vShade), paper);

    // Three colour-separated plates: neutral where the taps agree, tinted
    // with the production CMY inks where they disagree at glyph edges. The
    // dark theme lifts plate luminance so the inks still read on black.
    float lift = mix(1.4, 1.0, paper);
    vec3 cyanInk = vec3(0.0, 0.498, 0.549) * lift;
    vec3 magentaInk = vec3(0.663, 0.0, 0.345) * lift;
    vec3 yellowInk = vec3(0.561, 0.424, 0.0) * lift;
    float low = min(gc, min(gm, gy));
    float high = max(gc, max(gm, gy));
    vec3 exclusive = max(vec3(gc, gm, gy) - low, 0.0);
    float total = max(exclusive.r + exclusive.g + exclusive.b, 1e-4);
    vec3 plate =
      (cyanInk * exclusive.r + magentaInk * exclusive.g + yellowInk * exclusive.b)
      / total;
    float split = clamp(fringe * 0.65, 0.0, 1.0) * (high - low);
    ink = mix(ink, plate, split);

    // Press impression: the locking wavefront pushes ink to its saturated
    // extreme (hot white on the dark stage, dense black on paper) then releases,
    // so the specimen reads as struck by the plate, not merely faded in.
    ink = mix(ink, mix(vec3(1.0), vec3(0.04), paper), clamp(impression, 0.0, 1.0) * 0.5);

    gl_FragColor = vec4(ink, 1.0);
  }
`;function _o(i){const e=new Li(i.data,i.samples,i.strands,ze,rt);return e.colorSpace=ie,e.minFilter=te,e.magFilter=te,e.generateMipmaps=!1,e.needsUpdate=!0,e}function Ot(i){const e=ue*G;i.fillStyle="#000",i.fillRect(0,0,e,e),i.fillStyle="#fff",i.font=`700 ${Math.round(ue*.74)}px "Fragment Mono", monospace`,i.textAlign="center",i.textBaseline="middle";for(let t=0;t<G*G;t+=1){const o=Dt[t%Dt.length]??"+",r=(t%G+.5)*ue,s=(Math.floor(t/G)+.52)*ue;i.fillText(o,r,s)}}function Go(){const i=document.createElement("canvas");i.width=ue*G,i.height=ue*G;const e=i.getContext("2d");if(e===null)throw new Error("Could not create the glyph-block atlas.");Ot(e);const t=new st(i);return t.colorSpace=ie,t.generateMipmaps=!0,t.minFilter=Zt,t.anisotropy=8,t.needsUpdate=!0,{texture:t,redraw(){Ot(e),t.needsUpdate=!0}}}function qe(i){const e=i.getIndex();if(e!==null)return e.count/3;const t=i.getAttribute("position");return t===void 0?0:t.count/3}function Uo(i){i.updateMatrixWorld(!0);const e=[];return i.traverse(t=>{if(!(t instanceof pe))return;const o=t.geometry.clone();o.applyMatrix4(t.matrixWorld),e.push(o)}),e}function No(i){const e=Uo(i).filter(d=>qe(d)>0),t=e.reduce((d,u)=>d+qe(u),0);if(t===0)throw new Error("Deer source has no sampleable faces.");const o=new Qt;for(const d of e)d.computeBoundingBox(),d.boundingBox!==null&&o.union(d.boundingBox);const r=o.getSize(new D),s=o.getCenter(new D),n=r.y>0?1/r.y:1,a=[],l=[],c=new D,h=new D;for(const d of e){const u=Math.max(4,Math.round(Ro*qe(d)/t)),m=new qi(new pe(d)).build();for(let p=0;p<u;p+=1)m.sample(c,h),a.push(c.clone().sub(s).multiplyScalar(n)),l.push(h.clone().normalize());d.dispose()}return{positions:a,normals:l}}function Vo(i,{positions:e,normals:t}){const o=e.length,r=new Jt(1,1),s=new Kt(r,i,o);s.frustumCulled=!1;const n=new Float32Array(o*2),a=new Float32Array(o),l=new Float32Array(o),c=It(23),h=new nt,d=new be,u=new be,m=new be,p=new D,f=new D(0,0,1),v=new D(.35,.55,1).normalize();for(let S=0;S<o;S+=1){u.setFromUnitVectors(f,t[S]),d.identity().slerp(u,.22);const le=c(),Ce=le<.05,Ge=Ce?.062:le<.3?.038:.023;m.setFromAxisAngle(f,(c()*2-1)*(Ce?.12:.3)),d.multiply(m);const Te=Ge*(.85+c()*.3);p.set(Te,Te,1),h.compose(e[S],d,p),s.setMatrixAt(S,h),n[S*2]=Math.floor(c()*G),n[S*2+1]=Math.floor(c()*G);const Ue=Math.max(0,t[S].dot(v));a[S]=Math.min(1,(.45+.55*Ue)*(.85+c()*.3));const oe=Math.min(1,Math.max(0,e[S].y+.5));l[S]=Math.min(1,.62*oe+.38*c())}const g=new Float32Array(o*3),x=new Float32Array(o),w=It(137),M=new D;for(let S=0;S<o;S+=1)M.set(w()*2-1,w()*2-1,w()*2-1).normalize(),g[S*3]=M.x,g[S*3+1]=M.y,g[S*3+2]=M.z,x[S]=w();const b=new Float32Array(o),O=new Float32Array(o);for(let S=0;S<o;S+=1)b[S]=Oo(e[S],x[S]),O[S]=Math.min(1,Math.max(0,e[S].x*.8+.5));return r.setAttribute("aCell",new L(n,2)),r.setAttribute("aShade",new L(a,1)),r.setAttribute("aFall",new L(l,1)),r.setAttribute("aDir",new L(g,3)),r.setAttribute("aSeed",new L(x,1)),r.setAttribute("aAnatomy",new L(b,1)),r.setAttribute("aPrintX",new L(O,1)),s}function Wo(i,e){const t=Go(),o=_o(e),r={uAtlas:{value:t.texture},uCell:{value:1/G},uTime:{value:0},uIntro:{value:0},uStorm:{value:0},uStormOn:{value:0},uEdgeRadius:{value:new N(1.6,1.2)},uPulse:{value:0},uScatter:{value:0},uMorph:{value:0},uMorphOn:{value:0},uMorphTargets:{value:o},uMorphGrid:{value:new N(e.samples,e.strands)},uMorphMatrix:{value:new nt},uMorphFade:{value:0},uPaper:{value:0},uPrism:{value:0},uSplitX:{value:0}},s=new Q({name:"GlyphBlockDeer",uniforms:r,vertexShader:zo,fragmentShader:Lo,side:Le}),n=Vo(s,No(i)),a=new ae;a.name="glyph-block-deer",a.add(n);let l=!1;return document.fonts.load(Fo).then(()=>{l||t.redraw()}).catch(()=>{}),{root:a,update(c){r.uTime.value=c.time,r.uIntro.value=c.intro,r.uStorm.value=c.storm,r.uStormOn.value=c.stormOn,r.uEdgeRadius.value.copy(c.edgeRadius),r.uPulse.value=c.pulse,r.uScatter.value=c.scatter,r.uMorph.value=c.morph,r.uMorphOn.value=c.morphOn,r.uMorphMatrix.value.copy(c.morphMatrix),r.uMorphFade.value=c.morphFade,r.uPaper.value=c.paper,r.uPrism.value=c.prism,r.uSplitX.value=c.splitX},dispose(){l||(l=!0,a.remove(n),n.geometry.dispose(),s.dispose(),t.texture.dispose(),o.dispose())}}}const Y=4,de=96,zt="+-/:.·=<>*~|",jo='700 72px "Fragment Mono"',Z=240;function Ho(i){let e=i;return()=>{e|=0,e=e+1831565813|0;let t=Math.imul(e^e>>>15,1|e);return t=t+Math.imul(t^t>>>7,61|t)^t,((t^t>>>14)>>>0)/4294967296}}const Bo=`
  attribute vec2 aBase;
  attribute float aDepth;
  attribute vec2 aCell;
  attribute float aSize;
  attribute float aSeed;
  attribute float aShade;

  uniform float uTime;
  uniform float uIntro;
  uniform float uFade;
  uniform float uTanHalfFov;
  uniform float uAspect;
  uniform float uCameraZ;

  varying vec2 vUv;
  varying vec2 vCell;
  varying float vShade;
  varying float vFade;

  void main() {
    vUv = uv;
    vCell = aCell;
    vShade = aShade;

    // Wrap extents at this instance's own plane, padded so re-entry happens
    // outside the frustum. Everything is a pure function of the uniforms, so
    // a frozen clock is a frozen field.
    vec2 extent = vec2(uAspect, 1.0) * uTanHalfFov * (uCameraZ - aDepth) * 1.12;
    float span = 2.0 * extent.y;
    float y = mod(aBase.y * span - uTime * (0.028 + aSeed * 0.05), span) - extent.y;
    float x = (aBase.x * 2.0 - 1.0) * extent.x
      + sin(uTime * (0.05 + 0.11 * aSeed) + aSeed * 39.0) * 0.05;

    // Staggered settle on intro; the exit fade shrinks the sort slightly as
    // the erosion in the fragment shader eats it away.
    float k = smoothstep(aSeed * 0.6, aSeed * 0.6 + 0.4, uIntro);
    vFade = 1.0 - k * uFade;

    float angle = (fract(aSeed * 13.7) - 0.5) * 0.5;
    float ca = cos(angle);
    float sa = sin(angle);
    vec2 corner = mat2(ca, -sa, sa, ca) * position.xy * aSize * (0.75 + 0.25 * k);

    vec3 pos = vec3(x, y, aDepth) + vec3(corner, 0.0);
    gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(pos, 1.0);
  }
`,Yo=`
  uniform sampler2D uAtlas;
  uniform float uCell;
  uniform float uPaper;
  uniform float uLand;
  uniform float uSplitX;

  varying vec2 vUv;
  varying vec2 vCell;
  varying float vShade;
  varying float vFade;

  void main() {
    float glyph = texture2D(uAtlas, (vCell + vUv) * uCell).r;
    if (glyph < mix(0.34, 0.92, vFade)) discard;

    // Same split-ink contract as the deer: fragments left of uSplitX sit over
    // the paper panel and set as quiet gray ink; uSplitX = 0 leaves the field
    // light for the difference-blend phase and the dark sections. Strictly
    // monochrome — chroma only ever arrives through the gated passes.
    float paper = max(uPaper, 1.0 - step(uSplitX, gl_FragCoord.x));
    vec3 ink = mix(vec3(0.16 + 0.16 * vShade), vec3(0.58 - 0.08 * vShade), paper);
    // Sheet-landing swell: the dust briefly catches the light as the press
    // slaps the sheet down (uLand, a short kick on the dark stage only).
    ink += clamp(uLand, 0.0, 1.0) * 0.22 * (0.5 + 0.5 * vShade) * (1.0 - paper);
    gl_FragColor = vec4(ink, 1.0);
  }
`;function Lt(i){const e=de*Y;i.fillStyle="#000",i.fillRect(0,0,e,e),i.fillStyle="#fff",i.font=`700 ${Math.round(de*.74)}px "Fragment Mono", monospace`,i.textAlign="center",i.textBaseline="middle";for(let t=0;t<Y*Y;t+=1){const o=zt[t%zt.length]??"+",r=(t%Y+.5)*de,s=(Math.floor(t/Y)+.52)*de;i.fillText(o,r,s)}}function Xo(i){const e=new Jt(1,1),t=new Kt(e,i,Z);t.frustumCulled=!1;const o=new Float32Array(Z*2),r=new Float32Array(Z),s=new Float32Array(Z*2),n=new Float32Array(Z),a=new Float32Array(Z),l=new Float32Array(Z),c=Ho(41);for(let h=0;h<Z;h+=1){o[h*2]=c(),o[h*2+1]=c(),r[h]=-1.2-c()*1.4,s[h*2]=Math.floor(c()*Y),s[h*2+1]=Math.floor(c()*Y);const d=c(),u=d<.08?.16:d<.4?.105:.07;n[h]=u*(.85+c()*.3),a[h]=c(),l[h]=c()}return e.setAttribute("aBase",new L(o,2)),e.setAttribute("aDepth",new L(r,1)),e.setAttribute("aCell",new L(s,2)),e.setAttribute("aSize",new L(n,1)),e.setAttribute("aSeed",new L(a,1)),e.setAttribute("aShade",new L(l,1)),t}function $o(i){const e=document.createElement("canvas");e.width=de*Y,e.height=de*Y;const t=e.getContext("2d");if(t===null)throw new Error("Could not create the ambient field atlas.");Lt(t);const o=new st(e);o.colorSpace=ie,o.generateMipmaps=!0,o.minFilter=Zt,o.anisotropy=8,o.needsUpdate=!0;const r={uAtlas:{value:o},uCell:{value:1/Y},uTime:{value:0},uIntro:{value:0},uFade:{value:1},uTanHalfFov:{value:Math.tan(i.fov*Math.PI/360)},uAspect:{value:i.aspect},uCameraZ:{value:i.position.z},uPaper:{value:0},uLand:{value:0},uSplitX:{value:0}},s=new Q({name:"HeroAmbientField",uniforms:r,vertexShader:Bo,fragmentShader:Yo,side:Le}),n=Xo(s),a=new ae;a.name="hero-ambient-field",a.add(n);let l=!1;return document.fonts.load(jo).then(()=>{l||(Lt(t),o.needsUpdate=!0)}).catch(()=>{}),{root:a,update(c){r.uTime.value=c.time,r.uIntro.value=c.intro,r.uFade.value=c.fade,r.uTanHalfFov.value=Math.tan(i.fov*Math.PI/360),r.uAspect.value=i.aspect,r.uCameraZ.value=i.position.z,r.uPaper.value=c.paper,r.uLand.value=c.land,r.uSplitX.value=c.splitX},dispose(){l||(l=!0,a.remove(n),n.geometry.dispose(),s.dispose(),o.dispose())}}}const V=Math.PI*2,I=-3.6,ne=5.8,tt=1.55,ai=5.15;function li(i,e,t){const o=Math.round(Math.min(1,Math.max(0,e))*9),r=Math.round(Math.min(4.95,Math.max(0,t))*20);return i*1e3+o*100+r}function E(i,e){let t=Math.imul(i+1,73244475)+Math.imul(e+7,2654435761)>>>0;return t=Math.imul(t^t>>>16,2146121005),t=Math.imul(t^t>>>15,2221713035),((t^t>>>16)>>>0)/4294967296}function K(i,e,t){return i[Math.floor(E(e,t)*i.length)]}function R(i,e,t){return{x:i,y:e,z:t,size:.4,shade:0,flow:0,glyph:"."}}const qo="+-=:/|·#<>~",Zo=["CORRECTNESS/","SECURITY/","PERFORMANCE/","SIMPLICITY/","TESTS/"];function Jo(i,e,t,o,r){const s=t-6;if(i<s){const u=i/(s-1),m=Math.min(4,Math.floor(i*5/s)),p=Math.ceil((m+1)*s/5)-1,f=i===p,v=m*(r?.24:.12),g=(r?.72:.62)+(r?2.95:2.68)*u**1.9+v,x=e/o*V+i*2.399963,w={x:Math.cos(x)*g,y:Math.sin(x)*g*.94,z:-(1-u)*1.9};if(f){const M=Math.max(1,Math.ceil(.11/(V*g/o)));if(e%M!==0)return{...R(w.x,w.y,w.z),flow:3};const b=Zo[m];return{...w,size:(.78+u*.9)*(r?1.08:1),shade:1,flow:3,glyph:b[e/M%b.length]}}return{...w,size:(.68+u*1.05)*(r?1.08:1),shade:1-u*.3,flow:3,glyph:K(qo,i*o+e,5)}}const n=i-s;if(n<2){const u=Math.floor(e/8),m=e%8,p=n*64+u,f=(E(p,11)-.5)*1.2,v=3.35+E(p,13)*.85,g=Math.cos(f)*v+m%2*.1,x=Math.sin(f)*v*.94+Math.floor(m/2)*.1-.1;return m>3?R(g,x,0):{x:g,y:x,z:.2,size:1.45+E(p,17)*.4,shade:.8,flow:0,glyph:"#"}}const a=n*128+e,l=E(a,23)*V,c=3.4+E(a,29)*1.3,h=Math.cos(l)*c,d=Math.sin(l)*c*.9;return e%8!==0?R(h,d,0):{x:h,y:d,z:(E(a,31)-.5)*1.4,size:.55,shade:.24,flow:0,glyph:K("+·:",a,37)}}const Ze="+=<>/#:~",z=[1.58,.04,-1.5],Ko=["01/PLAN","02/BUILD","03/VALIDATE"],_t=I+ne,$=tt,U=-2.42;function Re(i,e){return I+.25+E(i*31+e,41)*(ne-.5)}function Je(i,e,t,o,r,s,n){const a=z[i]+(E(i*89+e,43)-.5)*.05;return t===0?{x:o,y:a,z:0,size:s,shade:.9,flow:n,glyph:"☐"}:t===1?{x:o,y:a,z:.02,size:s*.6,shade:1,flow:n,glyph:r}:t===2?{x:o+.06,y:a-.06,z:-.1,size:s,shade:.3,flow:n,glyph:"☐"}:t===3?{x:o-.26,y:a,z:0,size:.55,shade:.2,flow:n,glyph:"·"}:{...R(o,a,0),flow:n}}function Qo(i){const t=$-I,o=z[0]-.3-U,r=.6+t+o,s=i*r;return s<.6?{x:$,y:z[2]-.32-s}:s<.6+t?{x:$-(s-.6),y:U}:{x:I,y:U+(s-.6-t)}}function er(i,e,t){if(i<3){const s=Ko[i],n=z[i]+.46;if(e<s.length)return{x:I+e*.135,y:n,z:0,size:1.2,shade:1,flow:0,glyph:s[e]};const a=I+s.length*.135+.2,l=(e-s.length)/(t-s.length);return e%3!==0?R(a,n,0):{x:a+l*(_t-a),y:n,z:0,size:.42,shade:.16,flow:0,glyph:"."}}if(i<6){const s=i-3,n=e/(t-1),a=e%7===0;return{x:I+n*ne,y:z[s],z:0,size:a?.95:.7,shade:a?.75:.5,flow:1,glyph:a?">":"-"}}if(i<12){const s=Math.floor((i-6)/2),n=(i-6)%2,a=Math.floor(e/8),l=e%8,c=s*977+a*7+n;if(n===1){if(l>1)return{...R(Re(s,a),z[s],0),flow:1};if(a%2===0){const h=I+.55+E(s*53+a,46)*(ne-.9);return Je(s,a+40,l,h,K(Ze,c,47),1.7,1)}return a%3===1?Je(s,a,l,Re(s,a)+.16,K(Ze,c,47),1.7,1):{...R(Re(s,a),z[s],0),flow:1}}return Je(s,a,l,Re(s,a),K(Ze,c,53),2.1,1)}if(i<14){const s=(i-12)*3+e%3,n=Math.floor(e/3)%22;return{x:$-.125+s*.05,y:z[2]-.4+n/21*.8,z:.05,size:1.05,shade:1,flow:0,glyph:"="}}if(i===14){if(e%8!==0)return R($,z[2]-.6,0);const s=e/(t-1),n=Math.PI*.5*s;return{x:$-.35+Math.cos(n)*.35,y:z[2]-.1-Math.sin(n)*(z[2]-U-.1),z:0,size:1.25,shade:.8,flow:0,glyph:"-"}}if(i<17){const s=(i-15)*.5,n=Qo((e+s)/t);return e%2!==0?R(n.x,n.y,0):{x:n.x,y:n.y,z:0,size:.7,shade:.5,flow:0,glyph:"·"}}if(i===17){const s=Math.floor(e/32),n=e%32;if(s>=3||n>3)return{...R(I+1+s,U,0),flow:2};const a=I+.6+E(s,59)*(ai-1.2);return n===0?{x:a,y:U,z:0,size:1.9,shade:1,flow:2,glyph:"☐"}:n===1?{x:a,y:U,z:.02,size:1.2,shade:1,flow:2,glyph:"-"}:n===2?{x:a+.06,y:U-.06,z:-.1,size:1.9,shade:.3,flow:2,glyph:"☐"}:{x:a+.26,y:U,z:0,size:.5,shade:.2,flow:2,glyph:"·"}}if(i===18){const s="RETRY";if(e<s.length)return{x:$-1.35+e*.13,y:U-.34,z:0,size:.95,shade:.55,flow:0,glyph:s[e]};const n=e-s.length;return n%12!==0||n/12>=10?R($-1.35,U-.34,0):{x:$-.4-n/12*.5,y:U+.17,z:0,size:.7,shade:.32,flow:0,glyph:"<"}}if(i<21){const s=i-19,n=z[s],a=z[s+1],l=(n+a)/2,c=e<t/2,h=e%(t/2)/(t/2-1),d=c?_t:I,u=c?n+h*(l-n):l+h*(a-l);return e%3!==0?R(d,u,0):{x:d,y:u,z:0,size:.45,shade:.3,flow:0,glyph:"·"}}if(i<27){const s=i*131+e,n=I+E(s,61)*ne,a=-2.1+E(s,67)*4.4;return e%10!==0?R(n,a,0):{x:n,y:a,z:-.6,size:.5,shade:.15,flow:0,glyph:K(":·.",s,71)}}const o=i%3,r=e/(t-1);return R(I+r*ne,z[o],0)}const tr="##++=/:·",X=V/6,Gt="EVIDENCE/BEFORE/CONFIDENCE/";function Ut(i){return V/4+i*(V/3)}function ir(i,e,t,o){const r=o?.24:0,s=.78+r,n=2.55+r;if(i<24){const u=Math.floor(i/8),m=i%8,p=Math.floor(e/32),f=e%32,v=m*4+p,g=(v+.5)/32,x=s+g*(n-s),w=(f+v%2*.5)/32,M=Ut(u)-X/2+w*X,b=g<.07||g>.93||w<.05||w>.95,O=i*t+e;return{x:Math.cos(M)*x,y:Math.sin(M)*x,z:(E(O,73)-.5)*.14,size:b?1.1:.85+E(O,79)*.18,shade:b?1:.75+E(O,83)*.25,flow:0,glyph:b?"#":K(tr,O,89)}}if(i<27){const u=i-24,p=Ut(u)-X/2,f=X*s,v=n-s,g=X*n,x=f+v*2+g,w=e/(t-1)*x;let M,b;return w<f?(M=p+w/f*X,b=s):w<f+v?(M=p+X,b=s+(w-f)):w<f+v+g?(M=p+X-(w-f-v)/g*X,b=n):(M=p,b=n-(w-f-v-g)),{x:Math.cos(M)*b,y:Math.sin(M)*b,z:.05,size:1.05,shade:.95,flow:0,glyph:"#"}}if(i<33){const u=i-27,m=.1+u*.076,p=e/t*V+u*.35;return{x:Math.cos(p)*m,y:Math.sin(p)*m,z:.1,size:.8,shade:1,flow:0,glyph:e%4===0?"+":"#"}}if(i<36){const u=i-33,m=2.86+u*.12+(o?.16:0),p=e/t*V+u*.07,f=Math.cos(p)*m,v=Math.sin(p)*m;return Math.floor(e/5)%2!==0?R(f,v,0):{x:f,y:v,z:0,size:.9,shade:.6+u*.08,flow:0,glyph:"#"}}if(i===36){const u=3.24+(o?.16:0),m=V/4-e/t*V;return{x:Math.cos(m)*u,y:Math.sin(m)*u,z:0,size:.6,shade:.42,flow:0,glyph:Gt[e%Gt.length]}}if(i<40){const u=i-37,m=3.55+(o?.2:0),p=1.15+u*.06,f=-.42-u*.05,v=e/t*V+u*.7,g=Math.cos(v)*m,x=Math.sin(v)*p,w=g*Math.cos(f)-x*Math.sin(f),M=g*Math.sin(f)+x*Math.cos(f);if(e%2!==0)return R(w,M,0);const b=e%10===0;return{x:w,y:M,z:.3,size:b?.95:.62,shade:b?.85:.5,flow:0,glyph:b?"+":"·"}}const a=i*151+e,l=E(a,97)*V,c=3.3+E(a,101)*1.1,h=Math.cos(l)*c,d=Math.sin(l)*c*.94;return e%11!==0?R(h,d,0):{x:h,y:d,z:(E(a,103)-.5)*1.2,size:.6,shade:.28,flow:0,glyph:K("+·:",a,107)}}function ci(i,e,t,o,r,s){switch(i){case"diffraction":return Jo(t,o,r,s,e);case"relay":return er(t,o,s);case"reactor":return ir(t,o,s,e)}}const Me=4,or=["{B4R7X/THREAD/}","SOURCE/BUILD/OPEN/","SOLID/WIRE/POINT/","SELECTED/WORK/"],rr="EMAIL/GITHUB/_/",nr={diffraction:4,relay:5,reactor:6},sr={diffraction:8,relay:9,reactor:10},ar=7,lr=[.84,.52,.52,.5,.44,.36,.48,.8,.52,.4,.5],cr=[0,-1.55,-1.82,-1.98,-1.72,-2,-2.1,0,0,0,0],hr=[.34,1,.72],ur=[.82,.9,.76];function Nt(i,e){if(!Number.isInteger(i)||i<0||i>=e)throw new RangeError(`Unsupported project index: ${i}`);return i}function hi(i){const e=Me+i.length,t=e+1,o=t+i.length;return{kinds:i,contactState:e,journeyStateCount:t,stateCount:o,journeyState(r){return Me+Nt(r,i.length)},caseState(r){return t+Nt(r,i.length)},projectIndex(r){return r>=Me&&r<e?r-Me:r>=t&&r<o?r-t:null},isProjectJourneyState(r){return r>=Me&&r<e}}}function it(i,e){return e.map(t=>{const o=i[t];if(o===void 0)throw new RangeError(`Missing reference visual state: ${t}`);return o})}function dr(i){const e=hi(i.map(r=>r.visual.kind)),t=[0,1,2,3,...i.map(r=>nr[r.visual.kind]),ar,...i.map(r=>sr[r.visual.kind])],o={diffraction:[],relay:[],reactor:[]};return i.forEach((r,s)=>{o[r.visual.kind].push(e.journeyState(s),e.caseState(s))}),{layout:e,phrases:[...or,...i.map(r=>r.visual.phrase),rr,...i.map(r=>r.visual.casePhrase)],referenceStateIndices:t,mobileScales:it(lr,t),mobileYOffsets:it(cr,t),transitionStrengths:[...hr,...i.map((r,s)=>ur[s]??.84),1],statesForKind(r){return o[r]}}}const j=dr(_e),me=j.layout,{journeyStateCount:Ke,stateCount:se}=me,W=Math.PI*2,fe=8,ui=8,di=[..."ABCDEFGHIJKLMNOPQRSTUVWXYZ",..."0123456789"," ","[","]","{","}","<",">","(",")","/","\\","*","+","-","_","|","=",":",".","#","☐",",",";","!","&","·","~","%"],mr=new Map([[4,{kind:"diffraction",focused:!1}],[5,{kind:"relay",focused:!1}],[6,{kind:"reactor",focused:!1}],[8,{kind:"diffraction",focused:!0}],[9,{kind:"relay",focused:!0}],[10,{kind:"reactor",focused:!0}]]),pr=li(0,1,1),fr=j.phrases,vr=new Map(di.map((i,e)=>[i,e])),Vt={solid:{surface:1,wire:.08,points:.04,glyphs:0,dissolve:0},wire:{surface:.02,wire:1,points:.08,glyphs:0,dissolve:0},points:{surface:0,wire:.08,points:1,glyphs:0,dissolve:0},glyphs:{surface:0,wire:.06,points:1,glyphs:1,dissolve:.02}},gr=[{x:.35,y:.08,scale:1.18,rotationX:-.18,rotationY:.28,rotationZ:-.08,cameraZ:10.6,cameraFov:33,inverted:!1,material:{surface:.22,wire:.62,points:.94,glyphs:1,dissolve:0}},{x:1.08,y:0,scale:.7,rotationX:.08,rotationY:-.16,rotationZ:.03,cameraZ:10.8,cameraFov:34,inverted:!0,material:{surface:.34,wire:.42,points:.12,glyphs:.08,dissolve:0}},{x:.58,y:0,scale:.94,rotationX:.42,rotationY:-.32,rotationZ:-.12,cameraZ:10.4,cameraFov:32,inverted:!1,material:{surface:.04,wire:1,points:.18,glyphs:.12,dissolve:0}},{x:.68,y:.05,scale:.76,rotationX:-.16,rotationY:.38,rotationZ:.06,cameraZ:10.7,cameraFov:34,inverted:!0,material:{surface:.06,wire:.2,points:.72,glyphs:.58,dissolve:.03}},{x:2.2,y:.05,scale:.92,rotationX:-.05,rotationY:-.12,rotationZ:.02,cameraZ:10.6,cameraFov:33,inverted:!0,material:{surface:0,wire:0,points:1,glyphs:1,dissolve:0}},{x:-1.15,y:.3,scale:.9,rotationX:0,rotationY:0,rotationZ:0,cameraZ:10.6,cameraFov:33,inverted:!1,material:{surface:0,wire:0,points:1,glyphs:1,dissolve:0}},{x:2.25,y:0,scale:.9,rotationX:-.05,rotationY:.1,rotationZ:0,cameraZ:10.5,cameraFov:33,inverted:!0,material:{surface:0,wire:0,points:1,glyphs:1,dissolve:0}},{x:.4,y:.05,scale:1.08,rotationX:0,rotationY:-.12,rotationZ:0,cameraZ:10.7,cameraFov:34,inverted:!1,material:{surface:0,wire:.12,points:1,glyphs:1,dissolve:.46}},{x:0,y:0,scale:1.02,rotationX:-.04,rotationY:-.08,rotationZ:.02,cameraZ:9.6,cameraFov:35,inverted:!1,material:{surface:0,wire:0,points:1,glyphs:1,dissolve:0}},{x:0,y:.1,scale:.94,rotationX:0,rotationY:0,rotationZ:0,cameraZ:9.8,cameraFov:35,inverted:!1,material:{surface:0,wire:0,points:1,glyphs:1,dissolve:0}},{x:0,y:0,scale:.98,rotationX:-.04,rotationY:.08,rotationZ:0,cameraZ:9.6,cameraFov:35,inverted:!1,material:{surface:0,wire:0,points:1,glyphs:1,dissolve:0}}],Wt=it(gr,j.referenceStateIndices),jt=j.mobileScales,Ht=j.mobileYOffsets,yr=j.transitionStrengths,Qe={diffraction:j.statesForKind("diffraction"),relay:j.statesForKind("relay"),reactor:j.statesForKind("reactor")},De=_e.flatMap((i,e)=>i.visual.kind==="reactor"?[me.journeyState(e)]:[]);function y(i,e,t){return i+(e-i)*t}function F(i,e,t){return ee(A((t-i)/Math.max(1e-4,e-i)))}function re(i,e,t,o,r){return F(i,e,r)*(1-F(t,o,r))}function P(i,e){let t=Math.imul(i+1,73244475)+Math.imul(e+7,2654435761)>>>0;return t=Math.imul(t^t>>>16,2146121005),t=Math.imul(t^t>>>15,2221713035),((t^t>>>16)>>>0)/4294967296}function wr(i,e,t,o){const r=P(o,113)*W,s=(P(o,127)-.5)*Math.PI,n=1.1+P(o,139)*2.4,a=Math.cos(r)*Math.cos(s),l=Math.sin(s),c=Math.sin(r)*Math.cos(s),h=(i-.5)*(.42+P(o,151)*.85);return[a*n+h*Math.cos(r+e*W)+t*.02,l*n+h*Math.sin(r*1.7),c*n+h*Math.cos(s*2)]}function xr(i,e,t){const o=e*W;return[(i-.5)*8.4,(e-.5)*5+Math.sin(i*W*1.5+o)*.46+t*.026,Math.sin(i*W*2+o*1.3)*.72+Math.cos(i*W*5-o)*.14]}function Sr(i,e,t){const o=i*W+e*.82,r=.45+e*2.35+t*.026;return[Math.cos(o)*r,Math.sin(o)*r,(e-.5)*1.7+Math.sin(o*3)*.13]}function Mr(i,e,t){const o=i*W+e*W*.37,r=(e-.5)*Math.PI*.92,s=1.25+e*13%1*1.35+t*.026,n=Math.cos(o)*s,a=Math.sin(o)*s,l=Math.sin(o*3+e*W)*.16;return[n*Math.cos(r)-l*Math.sin(r),a*.82,n*Math.sin(r)+l*Math.cos(r)]}function br(i,e,t,o,r){const s=ee(A((e-.52)/.48)),n=o*1e4+r;return[(i-.5)*7.1+(P(n,2)-.5)*s*3.2,-1.24+(e-.5)*.82+t*.024+P(n,4)*s*5.2,(P(n,8)-.5)*s*3.5]}function Cr(i,e,t,o,r,s){const n=j.referenceStateIndices[i];if(n===void 0)throw new RangeError(`Unsupported visual state: ${i}`);switch(n){case 0:return wr(e,t,o,r);case 1:return xr(e,t,o);case 2:return Sr(e,t,o);case 3:return Mr(e,t,o);case 7:return br(e,t,o,r,s);default:return[0,0,0]}}function mi(i){const e=j.referenceStateIndices[i];if(e===void 0)throw new RangeError(`Unsupported visual state: ${i}`);return mr.get(e)}function Tr(i,e){const t=i*2,o=new Float32Array(e*t*se*4);for(let s=0;s<se;s+=1){const n=mi(s);for(let a=0;a<i;a+=1){const l=i===1?0:a/(i-1);for(let c=0;c<2;c+=1){const h=c===0?-1:1,d=a*2+c;for(let u=0;u<e;u+=1){const m=u/(e-1),p=((s*t+d)*e+u)*4;if(n!==void 0){const v=ci(n.kind,n.focused,a,u,i,e);o[p]=v.x,o[p+1]=v.y,o[p+2]=v.z,o[p+3]=li(v.flow,v.shade,v.size);continue}const f=Cr(s,m,l,h,a,u);o[p]=f[0],o[p+1]=f[1],o[p+2]=f[2],o[p+3]=pr}}}}const r=new ei(o,e,t,se);return r.format=ze,r.type=rt,r.colorSpace=ie,r.minFilter=te,r.magFilter=te,r.generateMipmaps=!1,r.needsUpdate=!0,r}function Ar(i,e){const t=new Uint8Array(e*i*se);for(let r=0;r<se;r+=1){const s=mi(r),n=fr[r];if(n===void 0)throw new RangeError(`Missing glyph phrase for state: ${r}`);for(let a=0;a<i;a+=1)for(let l=0;l<e;l+=1){const c=s===void 0?n[(l+a*3)%n.length]:ci(s.kind,s.focused,a,l,i,e).glyph;t[(r*i+a)*e+l]=vr.get(c)??0}}const o=new ei(t,e,i,se);return o.format=Gi,o.type=ot,o.colorSpace=ie,o.minFilter=te,o.magFilter=te,o.generateMipmaps=!1,o.needsUpdate=!0,o}function pi(i,e,t){const o=e*t*2,r=new Float32Array(o*3),s=new Float32Array(o),n=new Float32Array(o),a=new Float32Array(o),l=new Float32Array(o);let c=0;for(let h=0;h<e;h+=1){const d=P(h,19);for(let u=0;u<t;u+=1)for(let m=0;m<2;m+=1)s[c]=u,n[c]=h*2+m,a[c]=d*.7+u/(t-1)*.3,l[c]=P(c,47),c+=1}i.setAttribute("position",new _(r,3)),i.setAttribute("aSample",new _(s,1)),i.setAttribute("aRow",new _(n,1)),i.setAttribute("aDelay",new _(a,1)),i.setAttribute("aRank",new _(l,1))}function Pr(i,e){const t=new ve;pi(t,i,e);const o=[];for(let r=0;r<i;r+=1){const s=r*e*2;for(let n=0;n<e-1;n+=1){const a=s+n*2,l=a+1,c=a+2,h=l+2;o.push(a,c,l,l,c,h)}}return t.setIndex(o),t}function Er(i,e){const t=new ve;pi(t,i,e);const o=[];for(let r=0;r<i;r+=1){const s=r*e*2;for(let n=0;n<e-1;n+=1){const a=s+n*2,l=a+1;o.push(a,a+2,l,l+2),n%8===0&&o.push(a,l)}}return t.setIndex(o),t}function kr(i,e){const t=new ve,o=i*e,r=new Float32Array(o*3),s=new Float32Array(o),n=new Float32Array(o),a=new Float32Array(o),l=new Float32Array(o),c=new Float32Array(o);let h=0;for(let d=0;d<i;d+=1){const u=P(d,19);for(let m=0;m<e;m+=1)s[h]=m,n[h]=d,a[h]=u*.7+m/(e-1)*.3,l[h]=P(h,47),c[h]=.88+P(h,71)*.24,h+=1}return t.setAttribute("position",new _(r,3)),t.setAttribute("aSample",new _(s,1)),t.setAttribute("aStrand",new _(n,1)),t.setAttribute("aDelay",new _(a,1)),t.setAttribute("aRank",new _(l,1)),t.setAttribute("aScale",new _(c,1)),t}function Fr(){const e=document.createElement("canvas");e.width=fe*72,e.height=ui*72;const t=e.getContext("2d");if(t===null)throw new Error("Could not create the glyph atlas.");t.clearRect(0,0,e.width,e.height),t.fillStyle="#fff",t.font='700 54px "Fragment Mono", ui-monospace, monospace',t.textAlign="center",t.textBaseline="middle",di.forEach((r,s)=>{const n=s%fe,a=Math.floor(s/fe);if(r==="☐"){t.strokeStyle="#fff",t.lineWidth=6,t.strokeRect(n*72+11,a*72+11,50,50);return}t.fillText(r,n*72+72/2,a*72+72/2+1)});const o=new st(e);return o.colorSpace=ie,o.minFilter=Oe,o.magFilter=Oe,o.generateMipmaps=!1,o.flipY=!1,o.needsUpdate=!0,o}const fi=`
  uniform highp sampler2DArray uTargets;
  uniform int uFromLayer;
  uniform int uToLayer;
  uniform float uMorph;
  uniform float uFlow;

  vec3 hashDirection(vec2 lookup) {
    vec3 value = vec3(
      sin(dot(lookup, vec2(127.1, 311.7))),
      sin(dot(lookup, vec2(269.5, 183.3))),
      sin(dot(lookup, vec2(419.2, 371.9)))
    );
    return normalize(value + vec3(0.001));
  }

  float delayedMorph(float delay) {
    float value = clamp((uMorph - delay * 0.14) / 0.86, 0.0, 1.0);
    return value * value * (3.0 - 2.0 * value);
  }

  // w channel: flow * 1000 + shadeNinths * 100 + sizeTwentieths.
  vec3 decodeAux(float packed) {
    float flowMode = floor(packed / 1000.0);
    float rest = packed - flowMode * 1000.0;
    float shadeQ = floor(rest / 100.0);
    return vec3(flowMode, shadeQ / 9.0, (rest - shadeQ * 100.0) * 0.05);
  }

  // Machine drift: lane tokens stream, rejected tokens ride the return
  // rail backwards, aperture rings swirl toward the core. Applied per
  // layer so the flags never blend across states.
  vec3 applyMachineFlow(vec3 position, float flowMode) {
    if (flowMode < 0.5) return position;
    if (flowMode < 1.5) {
      position.x = mod(
        position.x - ${I.toFixed(2)} + uFlow * 0.62,
        ${ne.toFixed(2)}
      ) + ${I.toFixed(2)};
      return position;
    }
    if (flowMode < 2.5) {
      position.x = ${tt.toFixed(2)} - mod(
        ${tt.toFixed(2)} - position.x + uFlow * 0.5,
        ${ai.toFixed(2)}
      );
      return position;
    }
    float radius = max(length(position.xy), 0.45);
    float angle = uFlow * 0.16 / radius;
    float ca = cos(angle);
    float sa = sin(angle);
    position.xy = mat2(ca, -sa, sa, ca) * position.xy;
    return position;
  }

  vec3 morphPosition(int sampleIndex, int rowIndex, float delay, out vec2 aux) {
    vec4 fromData = texelFetch(uTargets, ivec3(sampleIndex, rowIndex, uFromLayer), 0);
    vec4 toData = texelFetch(uTargets, ivec3(sampleIndex, rowIndex, uToLayer), 0);
    vec3 fromAux = decodeAux(fromData.w);
    vec3 toAux = decodeAux(toData.w);
    vec3 fromPosition = applyMachineFlow(fromData.xyz, fromAux.x);
    vec3 toPosition = applyMachineFlow(toData.xyz, toAux.x);
    float mixValue = delayedMorph(delay);
    vec3 position = mix(fromPosition, toPosition, mixValue);
    float travel = min(distance(fromPosition, toPosition), 2.4);
    float strandIndex = floor(float(rowIndex) * 0.5);
    position += hashDirection(vec2(strandIndex, 17.0))
      * sin(mixValue * 3.14159265)
      * travel
      * 0.045;
    aux = mix(fromAux.yz, toAux.yz, mixValue);
    return position;
  }

`,ct=`
  uniform float uMaterialOpacity;
`,Bt=`
  precision highp float;
  precision highp sampler2DArray;

  in float aSample;
  in float aRow;
  in float aDelay;
  in float aRank;
  out vec3 vViewPosition;
  out float vRank;
  out vec2 vThreadUv;
  ${fi}

  void main() {
    int sampleIndex = int(aSample + 0.5);
    int rowIndex = int(aRow + 0.5);
    vec2 machineAux;
    vec3 objectPosition = morphPosition(sampleIndex, rowIndex, aDelay, machineAux);
    vec4 viewPosition = modelViewMatrix * vec4(objectPosition, 1.0);
    vec4 clipPosition = projectionMatrix * viewPosition;
    gl_Position = clipPosition;
    vViewPosition = viewPosition.xyz;
    vRank = aRank;
    vThreadUv = vec2(aSample * 0.03125, aRow * 0.071);
  }
`,Rr=`
  precision highp float;
  uniform float uSurface;
  uniform float uForeground;
  uniform float uDissolve;
  in vec3 vViewPosition;
  in float vRank;
  in vec2 vThreadUv;
  out vec4 outputColor;
  ${ct}

  void main() {
    if (vRank > uSurface || vRank < uDissolve) discard;
    vec3 normal = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition)));
    if (!gl_FrontFacing) normal *= -1.0;
    float diffuse = 0.34 + abs(dot(normal, normalize(vec3(0.38, 0.72, 0.58)))) * 0.66;
    float ribs = 0.86 + sin(vThreadUv.x * 2.2 + vThreadUv.y) * 0.14;
    outputColor = vec4(vec3(uForeground), diffuse * ribs * uMaterialOpacity);
  }
`,Dr=`
  precision highp float;
  uniform float uWire;
  uniform float uForeground;
  uniform float uDissolve;
  in float vRank;
  out vec4 outputColor;
  ${ct}

  void main() {
    if (vRank > uWire || vRank < uDissolve) discard;
    outputColor = vec4(vec3(uForeground), 0.78 * uMaterialOpacity);
  }
`,Ir=`
  precision highp float;
  precision highp sampler2DArray;

  uniform float uPointSize;
  uniform float uPointScatter;
  uniform highp sampler2DArray uGlyphTargets;
  in float aSample;
  in float aStrand;
  in float aDelay;
  in float aRank;
  in float aScale;
  out float vRank;
  out float vShade;
  out float vGlyphFrom;
  out float vGlyphTo;
  out float vGlyphMix;
  ${fi}

  void main() {
    int sampleIndex = int(aSample + 0.5);
    int strandIndex = int(aStrand + 0.5);
    vec2 machineAux;
    vec2 edgeAux;
    vec3 left = morphPosition(sampleIndex, strandIndex * 2, aDelay, machineAux);
    vec3 right = morphPosition(sampleIndex, strandIndex * 2 + 1, aDelay, edgeAux);
    vec3 objectPosition = (left + right) * 0.5;
    objectPosition += hashDirection(vec2(float(strandIndex), 29.0))
      * uPointScatter
      * (0.72 + sin(float(sampleIndex) * 0.19) * 0.28);
    vec4 viewPosition = modelViewMatrix * vec4(objectPosition, 1.0);
    vec4 clipPosition = projectionMatrix * viewPosition;
    gl_Position = clipPosition;
    gl_PointSize = uPointSize
      * aScale
      * machineAux.y
      * clamp(8.2 / max(-viewPosition.z, 0.1), 0.6, 1.7);
    vRank = aRank;
    vShade = machineAux.x;
    vGlyphFrom = texelFetch(
      uGlyphTargets,
      ivec3(sampleIndex, strandIndex, uFromLayer),
      0
    ).r * 255.0;
    vGlyphTo = texelFetch(
      uGlyphTargets,
      ivec3(sampleIndex, strandIndex, uToLayer),
      0
    ).r * 255.0;
    vGlyphMix = delayedMorph(aDelay);
  }
`,Or=`
  precision highp float;
  uniform sampler2D uAtlas;
  uniform float uPoints;
  uniform float uGlyphs;
  uniform float uForeground;
  uniform float uDissolve;
  in float vRank;
  in float vShade;
  in float vGlyphFrom;
  in float vGlyphTo;
  in float vGlyphMix;
  out vec4 outputColor;
  ${ct}

  float glyphAlpha(float index, vec2 pointUv) {
    float column = mod(index, ${fe.toFixed(1)});
    float row = floor(index / ${fe.toFixed(1)});
    vec2 atlasUv = (vec2(column, row) + pointUv) / vec2(
      ${fe.toFixed(1)},
      ${ui.toFixed(1)}
    );
    return texture(uAtlas, atlasUv).a;
  }

  void main() {
    if (vRank > uPoints || vRank < uDissolve) discard;
    vec2 pointUv = vec2(gl_PointCoord.x, gl_PointCoord.y);
    float circle = 1.0 - smoothstep(0.28, 0.5, length(pointUv - 0.5));
    float glyph = mix(
      glyphAlpha(vGlyphFrom, pointUv),
      glyphAlpha(vGlyphTo, pointUv),
      vGlyphMix
    );
    float alpha = mix(circle, glyph, uGlyphs) * vShade;
    if (alpha < 0.06) discard;
    outputColor = vec4(vec3(uForeground), alpha * 0.96 * uMaterialOpacity);
  }
`;function zr(){const i=new ae,e=[{radiusX:3.55,radiusY:1.15,speed:.62,phase:.2,x:0,y:0,z:-.42},{radiusX:3.55,radiusY:1.21,speed:-.48,phase:2.4,x:0,y:0,z:-.47},{radiusX:3.55,radiusY:1.27,speed:.39,phase:4.1,x:0,y:0,z:-.52}],t=112,o=e.map((r,s)=>{const n=new ve,a=new Float32Array(t*3);for(let f=0;f<t;f+=1){const v=f/t*W,g=f*3;a[g]=Math.cos(v)*r.radiusX,a[g+1]=Math.sin(v)*r.radiusY,a[g+2]=Math.sin(v*3+s)*.035}n.setAttribute("position",new _(a,3));const l=new Ui({color:16777215,transparent:!0,opacity:0,depthTest:!0,depthWrite:!1,toneMapped:!1}),c=new Ni(n,l);c.renderOrder=3;const h=new ve,d=new Float32Array([0,0,0,.055,.018,.01,-.05,.022,-.012,.02,-.052,.018,-.018,.048,-.02]);h.setAttribute("position",new _(d,3));const u=new ti({color:16777215,size:.12,sizeAttenuation:!0,transparent:!0,opacity:0,depthTest:!0,depthWrite:!1,toneMapped:!1}),m=new at(h,u);m.renderOrder=4;const p=new ae;return p.rotation.set(r.x,r.y,r.z),p.add(c,m),i.add(p),{group:p,ringGeometry:n,ringMaterial:l,electronGeometry:h,electronMaterial:u,electron:m,radiusX:r.radiusX,radiusY:r.radiusY,speed:r.speed,phase:r.phase,rotationX:r.x,rotationY:r.y,rotationZ:r.z}});return i.visible=!1,{root:i,orbits:o}}function Lr(i){i.updateMatrixWorld(!0);const e=new Qt().setFromObject(i),t=e.getCenter(new D),o=e.getSize(new D),r=new ae,s=new Q({uniforms:{uOpacity:{value:0},uForeground:{value:.96}},vertexShader:`
      varying vec3 vViewNormal;
      varying vec3 vViewPosition;

      void main() {
        vec4 viewPosition = modelViewMatrix * vec4(position, 1.0);
        vViewPosition = viewPosition.xyz;
        vViewNormal = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * viewPosition;
      }
    `,fragmentShader:`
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
    `,transparent:!0,depthTest:!0,depthWrite:!1,side:Le,toneMapped:!1}),n=new Vi({color:16777215,wireframe:!0,transparent:!0,opacity:0,depthTest:!0,depthWrite:!1,toneMapped:!1}),a=new ti({color:16777215,size:.032,sizeAttenuation:!0,transparent:!0,opacity:0,depthTest:!0,depthWrite:!1,toneMapped:!1}),l=[],c=new Set;let h=0;i.traverse(m=>{if(!(m instanceof pe)||!(m.geometry instanceof ve))return;const p=new D,f=new be,v=new D;m.matrixWorld.decompose(p,f,v),p.sub(t);const g=new ae;g.position.copy(p),g.quaternion.copy(f),g.scale.copy(v);const x=new pe(m.geometry,s),w=new pe(m.geometry,n),M=new at(m.geometry,a);x.renderOrder=0,w.renderOrder=1,M.renderOrder=2,g.add(x,w,M),r.add(g);const b=new D(P(h,181)-.5,P(h,191)-.5,P(h,199)-.5).normalize(),O=p.clone().normalize().multiplyScalar(.76).addScaledVector(b,.48).normalize();l.push({root:g,basePosition:p.clone(),baseRotation:new Wi().setFromQuaternion(f),direction:O,scatter:b,spin:new D((P(h,211)-.5)*2.6,(P(h,223)-.5)*2.8,(P(h,227)-.5)*2.4),phase:P(h,233)*W}),c.add(m.geometry),h+=1});const u=1/Math.max(o.x,o.y,o.z,.001);return r.scale.setScalar(5.2*u),r.position.set(.25,-.34,0),r.rotation.y=Math.PI,r.visible=!1,{root:r,fragments:l,geometries:c,surfaceMaterial:s,wireMaterial:n,pointMaterial:a,scaleNormalizer:u}}class _r{constructor(e,t,o){this.camera=e,this.strands=48,this.samples=128;const r=this.samples;this.targetTexture=Tr(this.strands,r),this.glyphTargetTexture=Ar(this.strands,r),this.surfaceGeometry=Pr(this.strands,r),this.wireGeometry=Er(this.strands,r),this.pointGeometry=kr(this.strands,r),this.uniforms={uTargets:{value:this.targetTexture},uGlyphTargets:{value:this.glyphTargetTexture},uAtlas:{value:this.atlas},uFromLayer:{value:0},uToLayer:{value:0},uMorph:{value:0},uFlow:{value:0},uPointScatter:{value:0},uMaterialOpacity:{value:1},uSurface:{value:0},uWire:{value:0},uPoints:{value:0},uGlyphs:{value:1},uDissolve:{value:0},uForeground:{value:1},uPointSize:{value:11}},this.surfaceMaterial=new Q({uniforms:this.uniforms,vertexShader:Bt,fragmentShader:Rr,glslVersion:He,transparent:!0,depthTest:!0,depthWrite:!0,side:Le,toneMapped:!1}),this.wireMaterial=new Q({uniforms:this.uniforms,vertexShader:Bt,fragmentShader:Dr,glslVersion:He,transparent:!0,depthTest:!0,depthWrite:!1,toneMapped:!1}),this.pointMaterial=new Q({uniforms:this.uniforms,vertexShader:Ir,fragmentShader:Or,glslVersion:He,transparent:!0,depthTest:!0,depthWrite:!1,toneMapped:!1}),this.surface=new pe(this.surfaceGeometry,this.surfaceMaterial),this.wire=new _i(this.wireGeometry,this.wireMaterial),this.points=new at(this.pointGeometry,this.pointMaterial),this.atomicField=zr(),this.deerField=o?.deerShell===!1?null:Lr(t),this.surface.frustumCulled=!1,this.wire.frustumCulled=!1,this.points.frustumCulled=!1,this.surface.renderOrder=0,this.wire.renderOrder=1,this.points.renderOrder=2,this.root.add(this.surface,this.wire,this.points,this.atomicField.root),this.deerField!==null&&this.root.add(this.deerField.root)}camera;root=new ae;targetTexture;glyphTargetTexture;atlas=Fr();surfaceGeometry;wireGeometry;pointGeometry;uniforms;surfaceMaterial;wireMaterial;pointMaterial;surface;wire;points;atomicField;deerField;strands;samples;intro=0;lastCameraFov=-1;materialPreview=null;previewMix=0;previewProfile={...Vt.wire};lastPreviewTime=0;setIntro(e){this.intro=A(e)}setMaterialPreview(e){this.materialPreview=e}warmup(e){const t=[this.surface,this.wire,this.points,this.atomicField.root];this.deerField!==null&&t.push(this.deerField.root);const o=t.map(r=>r.visible);for(const r of t)r.visible=!0;try{e()}finally{t.forEach((r,s)=>{r.visible=o[s]??!1})}}resize(e,t){this.uniforms.uPointSize.value=(t?9:11)*e,this.deerField!==null&&(this.deerField.pointMaterial.size=t?.026:.032,this.deerField.root.scale.setScalar((t?4.1:5.2)*this.deerField.scaleNormalizer));for(const o of this.atomicField.orbits)o.electronMaterial.size=t?.095:.12}setForegroundTone(e){const t=y(1,.13725490196078433,A(e));this.uniforms.uForeground.value=t,this.deerField!==null&&(this.deerField.surfaceMaterial.uniforms.uForeground.value=t,this.deerField.wireMaterial.color.setScalar(t),this.deerField.pointMaterial.color.setScalar(t))}strandCenters(e){if(e<0||e>=se)throw new RangeError(`Unsupported visual state: ${e}`);const t=this.targetTexture.image.data,o=this.strands*2,r=new Float32Array(this.strands*this.samples*4);for(let s=0;s<this.strands;s+=1)for(let n=0;n<this.samples;n+=1){const a=((e*o+s*2)*this.samples+n)*4,l=a+this.samples*4,c=(s*this.samples+n)*4;r[c]=(t[a]+t[l])*.5,r[c+1]=(t[a+1]+t[l+1])*.5,r[c+2]=(t[a+2]+t[l+2])*.5,r[c+3]=1}return{data:r,strands:this.strands,samples:this.samples}}update(e){const t=e.caseView.kind==="case",o=A(e.statePosition,0,Ke-1),r=Math.min(Ke-1,Math.floor(o)),s=Math.min(Ke-1,r+1),n=t?me.journeyState(e.caseView.projectIndex):r,a=t?me.caseState(e.caseView.projectIndex):s,l=t?A(e.caseView.progress):o-r,c=ee(l),h=Wt[n],d=Wt[a],u=t?1:n===a?0:yr[n]??0,m=y(h.material.surface,d.material.surface,c),p=y(h.material.wire,d.material.wire,c),f=y(h.material.points,d.material.points,c),v=y(h.material.glyphs,d.material.glyphs,c),g=y(h.material.dissolve,d.material.dissolve,c),x=!t&&me.isProjectJourneyState(n)&&me.isProjectJourneyState(a),w=Math.max(h.material.surface*(1-F(.06,.26,l)),d.material.surface*F(x?.62:.78,x?.84:.96,l)),M=Math.max(h.material.wire*(1-F(.24,.46,l)),d.material.wire*F(x?.48:.6,x?.72:.86,l),re(.1,.22,.36,.5,l)*.96),b=Math.max(h.material.points*(1-F(.36,.58,l)),d.material.points*F(.5,.76,l),re(.28,.4,.54,.68,l)),O=Math.max(v,re(.4,.5,.64,.76,l)),S=Math.max(g,x?re(.54,.6,.65,.72,l)*.68:re(.52,.61,.7,.82,l)*.93),le=y(m,w,u),Ce=y(p,M,u),Ge=y(f,b,u),Te=y(v,O,u),Ue=y(g,S,u),oe=!t&&r===0,vi=t?ee(l):oe&&!e.mobile?F(.26,.72,l):y(l,F(.42,.72,l),u),gi=re(.34,.43,.56,.67,l)*(t?.2:.12)*u,yi=F(.44,.56,l),ut=y(h.inverted?1:0,d.inverted?1:0,yi),wi=e.mobile?y(jt[n],jt[a],c):1,xi=e.mobile?.42:1,Ae=B=>(B.includes(n)?1-c:0)+(B.includes(a)?c:0),ge=Ae(Qe.diffraction),ce=Ae(Qe.relay),Pe=Ae(Qe.reactor),dt=Ae([2]),Si=!De.includes(n)&&De.includes(a),Mi=De.includes(n)&&!De.includes(a),mt=t?Pe:Si?F(.22,.68,l):Mi?1-F(.72,.98,l):Pe,k=e.motionEnabled?e.time:0,ye=oe?F(.06,.9,l):1,we=oe?(1-F(.58,.96,l))*this.intro:0,Ne=oe?e.mobile?F(.34,.8,l):F(.3,.62,l):1,Ve=oe&&!e.mobile?re(.46,.66,.94,1,l):0,bi=this.lastPreviewTime===0?0:Math.min(.05,Math.max(0,e.time-this.lastPreviewTime));this.lastPreviewTime=e.time;const he=1-Math.exp(-bi*11),H=this.materialPreview===null?this.previewProfile:Vt[this.materialPreview],pt=this.materialPreview===null?0:1;this.previewProfile.surface=y(this.previewProfile.surface,H.surface,he),this.previewProfile.wire=y(this.previewProfile.wire,H.wire,he),this.previewProfile.points=y(this.previewProfile.points,H.points,he),this.previewProfile.glyphs=y(this.previewProfile.glyphs,H.glyphs,he),this.previewProfile.dissolve=y(this.previewProfile.dissolve,H.dissolve,he),this.previewMix=y(this.previewMix,pt,he);const Ci=Math.abs(this.previewMix-pt)>.001||Math.abs(this.previewProfile.surface-H.surface)>.001||Math.abs(this.previewProfile.wire-H.wire)>.001||Math.abs(this.previewProfile.points-H.points)>.001||Math.abs(this.previewProfile.glyphs-H.glyphs)>.001||Math.abs(this.previewProfile.dissolve-H.dissolve)>.001,xe=t?0:dt*this.previewMix,Ti=y(le,this.previewProfile.surface,xe),Ai=y(Ce,this.previewProfile.wire,xe),Pi=y(Ge,this.previewProfile.points,xe),Ei=y(Te,this.previewProfile.glyphs,xe),ki=y(Ue,this.previewProfile.dissolve,xe),Fi=t?y(1,.3,ee(l)):1,Ri=Math.max(ge,ce,Pe),ft=Fi*(e.mobile&&!t?1-Ri*.45:1);this.uniforms.uFromLayer.value=n,this.uniforms.uToLayer.value=a,this.uniforms.uMorph.value=vi,this.uniforms.uFlow.value=k*.5+o*2.4;const vt=Ti*this.intro*Ne,gt=A(Ai+Ve*.4)*this.intro*Ne,yt=A(Pi+Ve*.8)*this.intro*Ne;if(this.uniforms.uPointScatter.value=gi,this.uniforms.uSurface.value=vt,this.uniforms.uWire.value=gt,this.uniforms.uPoints.value=yt,this.uniforms.uMaterialOpacity.value=ft,this.uniforms.uGlyphs.value=Math.max(Ei,Ve*.92),this.uniforms.uDissolve.value=ki,this.setForegroundTone(ut),this.surface.visible=vt>.002,this.wire.visible=gt>.002,this.points.visible=yt>.002,this.deerField!==null){const B=1-this.intro;this.deerField.root.visible=we>.002,this.deerField.surfaceMaterial.uniforms.uOpacity.value=we*.42,this.deerField.wireMaterial.opacity=we*y(.34,.56,ye),this.deerField.pointMaterial.opacity=we*y(.42,.88,ye),this.deerField.root.position.set(.25,(e.mobile?-1.43:-.34)+(e.motionEnabled?Math.sin(k*.37)*.025:0),0),this.deerField.root.rotation.set(e.motionEnabled?Math.sin(k*.23)*.018:0,Math.PI+(e.motionEnabled?Math.sin(k*.19)*.045:0),e.motionEnabled?Math.cos(k*.29)*.012:0);for(const T of this.deerField.fragments){const Se=e.motionEnabled?Math.sin(k*.72+T.phase)*.012*(1-ye):0;T.root.position.copy(T.basePosition).addScaledVector(T.scatter,B*3.8).addScaledVector(T.direction,ye*4.8+Se);const je=B+ye*.82;T.root.rotation.set(T.baseRotation.x+T.spin.x*je,T.baseRotation.y+T.spin.y*je,T.baseRotation.z+T.spin.z*je)}}this.root.position.set(y(h.x,d.x,c)*xi,y(h.y,d.y,c)+(e.mobile?y(Ht[n],Ht[a],c):0),0);const Di=e.motionEnabled?1+Math.sin(k*.72)*(.004+ge*.009+ce*.006):1,Ii=y(h.scale,d.scale,c)*wi*(.72+this.intro*.28)*Di;this.root.scale.setScalar(Ii),this.root.rotation.set(y(h.rotationX,d.rotationX,c)-e.pointer.y*(e.mobile?0:.004)+(e.motionEnabled?Math.sin(k*.29)*(.018+ge*.025):0)+(e.motionEnabled?Math.cos(k*.23)*ce*.015:0),y(h.rotationY,d.rotationY,c)+e.pointer.x*(e.mobile?0:.007)+(e.motionEnabled?Math.sin(k*.21)*(.026+ge*.04):0)+(e.motionEnabled?Math.cos(k*.31)*ce*.02:0),y(h.rotationZ,d.rotationZ,c)+(e.motionEnabled?Math.sin(k*.18)*.012:0)+(e.motionEnabled?Math.sin(k*.41)*ce*.05:0)+(e.motionEnabled?Math.sin(k*.16)*Pe*.035:0));const wt=mt*this.intro*ft;this.atomicField.root.visible=wt>.01;for(const[B,T]of this.atomicField.orbits.entries()){T.ringMaterial.opacity=0,T.electronMaterial.opacity=wt*.94;const Se=T.phase+k*T.speed;T.electron.position.set(Math.cos(Se)*T.radiusX,Math.sin(Se)*T.radiusY,Math.sin(Se*2+B)*.08),T.group.rotation.set(T.rotationX+(e.motionEnabled?Math.sin(k*.19+B)*.04:0),T.rotationY+(e.motionEnabled?Math.cos(k*.17+B)*.05:0),T.rotationZ+(e.motionEnabled?Math.sin(k*.13+B)*.03:0))}this.camera.position.z=y(h.cameraZ,d.cameraZ,c)*(e.mobile?1.05:1);const We=y(h.cameraFov,d.cameraFov,c)+(e.mobile?4:0);return Math.abs(We-this.lastCameraFov)>.01&&(this.camera.fov=We,this.camera.updateProjectionMatrix(),this.lastCameraFov=We),{inversion:ut,animate:Ci||e.motionEnabled&&(we>.002||dt>.04||ge>.04||ce>.04||mt>.04)}}dispose(){if(this.targetTexture.dispose(),this.glyphTargetTexture.dispose(),this.atlas.dispose(),this.surfaceGeometry.dispose(),this.wireGeometry.dispose(),this.pointGeometry.dispose(),this.surfaceMaterial.dispose(),this.wireMaterial.dispose(),this.pointMaterial.dispose(),this.deerField!==null){for(const e of this.deerField.geometries)e.dispose();this.deerField.surfaceMaterial.dispose(),this.deerField.wireMaterial.dispose(),this.deerField.pointMaterial.dispose()}for(const e of this.atomicField.orbits)e.ringGeometry.dispose(),e.ringMaterial.dispose(),e.electronGeometry.dispose(),e.electronMaterial.dispose();this.root.clear()}}const Gr=hi(_e.map(i=>i.visual.kind)),Yt=Gr.journeyStateCount,Ur=["[data-journey-copy] > .meta","[data-journey-copy] > h1","[data-journey-copy] > h2:not([data-dom-glyphs])","[data-journey-copy] > p:not(.meta)",".project__meta > span",".project__open > h3",".project__open > .project__description",".profile-facts dt",".profile-facts dd",".project__preview-facts dt",".project__preview-facts dd",".project__open-label",".project__actions > .project__link",".contact-links > .text-link"].join(","),Nr=241,Vr=240,Wr=235;function Xt(){return new URLSearchParams(window.location.search).get("diagnostics")==="glyph-contour"}function $t(i,e){const t=document.getElementById(i);if(!(t instanceof e))throw new Error(`Missing element: #${i}`);return t}function jr(i,e){if(e.length<2)return 0;for(let t=1;t<e.length;t+=1){const o=e[t];if(i>o)continue;const r=e[t-1],s=A((i-r)/Math.max(1,o-r));return(t-1+s)/(e.length-1)}return 1}function Hr(){const i=Array.from(document.querySelectorAll("[data-journey]"));if(i.length!==Yt)throw new Error(`Expected ${Yt} journey moments, received ${i.length}.`);return i}class ht{constructor(e,t){this.journeyNodes=e,this.journeyCopies=e.map(o=>{const r=o.matches("[data-journey-copy]")?o:o.querySelector("[data-journey-copy]");if(r===null)throw new Error("Every journey moment needs one copy element.");return r}),this.renderer.outputColorSpace=ji,this.renderer.setClearColor(0,0),this.organism=new _r(this.camera,t,{deerShell:!1}),this.geometryScene.add(this.organism.root),this.glyphDeer=Wo(t,this.organism.strandCenters(1)),this.geometryScene.add(this.glyphDeer.root),this.ambientField=$o(this.camera),this.geometryScene.add(this.ambientField.root),this.glyphContour=new io(this.renderer),this.pixelTrail=new uo(this.renderer,this.geometryScene,this.camera,this.glyphContour),this.bindEvents(),this.resize(),this.handleScroll()}journeyNodes;canvas=$t("experience-canvas",HTMLCanvasElement);loader=$t("loader",HTMLElement);renderer=new Hi({canvas:this.canvas,alpha:!0,antialias:!1,premultipliedAlpha:!1,powerPreference:"high-performance"});geometryScene=new xt;copyScene=new xt;camera=new Bi(28,1,.1,100);pointer=new N;pointerTarget=new N;reducedMotion=window.matchMedia("(prefers-reduced-motion: reduce)");finePointer=window.matchMedia("(pointer: fine)");hoverPointer=window.matchMedia("(hover: hover)");introChannels={storm:0,assemble:0,pulse:0,print:0,reveal:0,impact:0};introTimeline=null;introFastForwarded=!1;organism;glyphDeer;ambientField;motionTime=0;glyphContour;pixelTrail;webglCopy=null;deerScale=3.85;deerX=2.24;deerY=.05;morphMatrix=new nt;journeyCopies;journeyAnchors=[];scrollPosition=0;scrollTarget=0;previousScrollPosition=0;scrollPrismEnergy=0;scrollPrismDirection=1;lastTimestamp=performance.now();frameRequest=null;ambientTimer=null;active=!1;disposed=!1;mobile=!1;diagnosticsFrozen=!1;diagnosticToneOverride=null;caseView={kind:"index"};trailMode={kind:"direct"};frameState={statePosition:0,pointer:this.pointer,mobile:!1,time:0,motionEnabled:!1,caseView:this.caseView};deerState={time:0,intro:0,storm:0,stormOn:0,pulse:0,edgeRadius:new N(1.6,1.2),scatter:0,morph:0,morphOn:0,morphMatrix:this.morphMatrix,morphFade:0,paper:0,prism:0,splitX:0};ambientState={time:0,intro:0,fade:0,land:0,paper:0,splitX:0};contourState={tone:0,energy:0,direction:1};static async start(){const e=Hr();let t;try{const o=await new Zi().loadAsync("./3d/deer-particles.glb");t=new ht(e,o.scene),await t.prepareWebGLCopy(),t.webglCopy?.warmup(t.renderer),t.glyphContour.warmup(t.copyScene,t.camera);const r=t;return r.organism.warmup(()=>{r.renderer.render(r.geometryScene,r.camera),r.pixelTrail.warmup()}),t.runIntro(),t.activate(),t.installDiagnostics(),document.documentElement.dataset.experienceReady="true",Be.to(t.loader,{autoAlpha:0,duration:t.reducedMotion.matches?.01:.8,ease:"power2.out"}),t}catch(o){throw t?.dispose(),o}}dispose(){this.disposed||(this.disposed=!0,this.active=!1,this.frameRequest!==null&&cancelAnimationFrame(this.frameRequest),this.frameRequest=null,this.ambientTimer!==null&&window.clearTimeout(this.ambientTimer),this.ambientTimer=null,window.removeEventListener("resize",this.resize),window.removeEventListener("scroll",this.handleScroll),window.removeEventListener("pointermove",this.handlePointerMove),document.documentElement.removeEventListener("pointerleave",this.handlePointerLeave),this.reducedMotion.removeEventListener("change",this.handleMotionPreferenceChange),this.finePointer.removeEventListener("change",this.handleTrailCapabilityChange),this.hoverPointer.removeEventListener("change",this.handleTrailCapabilityChange),this.canvas.removeEventListener("webglcontextlost",this.handleContextLost),document.removeEventListener("visibilitychange",this.handleVisibilityChange),this.uninstallDiagnostics(),this.settleIntro(),document.documentElement.style.removeProperty("overflow"),this.resetCopy(),this.webglCopy?.dispose(),this.webglCopy=null,delete document.documentElement.dataset.webglCopyReady,this.glyphDeer.dispose(),this.ambientField.dispose(),this.organism.dispose(),this.pixelTrail.dispose(),this.glyphContour.dispose(),this.renderer.dispose())}setCaseMotion(e,t){const o=this.caseProjectIndex(e);this.caseView=t<=0?{kind:"index"}:{kind:"case",projectIndex:o,progress:A(t)},this.syncTrailMode(),this.requestRender()}setMaterialPreview(e){this.organism.setMaterialPreview(e),this.requestRender()}bindEvents(){window.addEventListener("resize",this.resize,{passive:!0}),window.addEventListener("scroll",this.handleScroll,{passive:!0}),window.addEventListener("pointermove",this.handlePointerMove,{passive:!0}),document.documentElement.addEventListener("pointerleave",this.handlePointerLeave),this.reducedMotion.addEventListener("change",this.handleMotionPreferenceChange),this.finePointer.addEventListener("change",this.handleTrailCapabilityChange),this.hoverPointer.addEventListener("change",this.handleTrailCapabilityChange),this.canvas.addEventListener("webglcontextlost",this.handleContextLost),document.addEventListener("visibilitychange",this.handleVisibilityChange)}activate(){this.active=!0,this.lastTimestamp=performance.now(),this.requestRender()}runIntro(){const e=document.documentElement.dataset.caseOpen==="true"||new URLSearchParams(window.location.search).get("project")!==null;if(this.reducedMotion.matches||window.scrollY>window.innerHeight*.2||e){this.settleIntro();return}const t=()=>{this.organism.setIntro(this.introChannels.assemble),this.webglCopy?.setGlobalOpacity(this.introChannels.assemble),this.requestRender()};if(document.documentElement.dataset.introState==="settled"){this.introChannels.storm=1,this.introChannels.assemble=0,this.introChannels.pulse=0,this.introChannels.print=1,this.introChannels.reveal=1,this.introChannels.impact=0,this.organism.setIntro(0),this.webglCopy?.setGlobalOpacity(0),document.documentElement.style.setProperty("--hero-print","1"),document.documentElement.style.setProperty("--hero-reveal","1"),this.lockIntroScroll();const r=Be.timeline({onUpdate:t,onComplete:()=>this.settleIntro()});r.to(this.introChannels,{assemble:1,duration:1,ease:"expo.out"},0),this.introTimeline=r;return}this.introChannels.storm=0,this.introChannels.assemble=0,this.introChannels.pulse=0,this.introChannels.print=0,this.introChannels.reveal=0,this.introChannels.impact=0,this.organism.setIntro(0),this.webglCopy?.setGlobalOpacity(0),document.documentElement.style.setProperty("--hero-print","0"),document.documentElement.style.setProperty("--hero-reveal","0"),document.documentElement.dataset.introState="storm",this.lockIntroScroll();const o=Be.timeline({onUpdate:t,onComplete:()=>this.settleIntro()});o.set(this.introChannels,{storm:0,assemble:0,pulse:0,print:0,reveal:0,impact:0},0),o.to(this.introChannels,{storm:1,duration:1.6,ease:"power2.out"},0),o.to(this.introChannels,{assemble:1,duration:2.35,ease:"expo.inOut"},1.05),o.to(this.introChannels,{pulse:1,duration:.2,ease:"sine.in"},3.62),o.to(this.introChannels,{pulse:0,duration:.26,ease:"sine.out"},3.82),o.to(this.introChannels,{print:1,duration:.95,ease:"power3.inOut"},4.08),o.call(()=>{document.documentElement.dataset.introState="printing"},void 0,4.08),o.to(this.introChannels,{impact:1,duration:.05,ease:"power2.in"},4.94),o.to(this.introChannels,{impact:0,duration:.38,ease:"back.out(2)"},4.99),o.to(this.introChannels,{reveal:1,duration:.6,ease:"power2.out"},4.75),this.introTimeline=o}lockIntroScroll(){document.documentElement.style.overflow="hidden",window.addEventListener("wheel",this.handleIntroSkip,{passive:!0}),window.addEventListener("touchstart",this.handleIntroSkip,{passive:!0})}handleIntroSkip=()=>{this.introFastForwarded||this.introTimeline?.isActive()===!0&&(this.introTimeline.timeScale(4),this.introFastForwarded=!0)};settleIntro(){this.introTimeline?.kill(),this.introTimeline=null,document.documentElement.style.removeProperty("overflow"),window.removeEventListener("wheel",this.handleIntroSkip),window.removeEventListener("touchstart",this.handleIntroSkip),this.introChannels.storm=1,this.introChannels.assemble=1,this.introChannels.pulse=0,this.introChannels.print=1,this.introChannels.reveal=1,this.introChannels.impact=0,this.camera.position.y=0,this.organism.setIntro(1),this.webglCopy?.setGlobalOpacity(1),document.documentElement.style.setProperty("--hero-print","1"),document.documentElement.style.setProperty("--hero-reveal","1"),document.documentElement.dataset.introState="settled"}handleScroll=()=>{const e=Math.max(1,document.documentElement.scrollHeight-window.innerHeight);this.scrollTarget=A(window.scrollY,0,e),this.scrollTarget>8&&this.introTimeline?.isActive()===!0&&this.settleIntro(),this.requestRender()};handlePointerMove=e=>{this.trailMode.kind==="interactive"&&(this.pointerTarget.set(e.clientX/window.innerWidth*2-1,-(e.clientY/window.innerHeight*2-1)),this.pixelTrail.pointer(e.clientX/window.innerWidth,1-e.clientY/window.innerHeight),this.requestRender())};handlePointerLeave=()=>{this.pointerTarget.set(0,0),this.requestRender()};handleMotionPreferenceChange=()=>{this.reducedMotion.matches&&(this.settleIntro(),this.pointer.set(0,0),this.pointerTarget.set(0,0)),this.syncTrailMode(),this.requestRender()};handleTrailCapabilityChange=()=>{this.syncTrailMode(),this.requestRender()};handleContextLost=()=>{this.active=!1,this.frameRequest!==null&&cancelAnimationFrame(this.frameRequest),this.frameRequest=null,document.documentElement.dataset.experienceReady="fallback",document.documentElement.style.setProperty("--page-bg","#000"),document.documentElement.style.setProperty("--page-fg","#fff"),this.settleIntro(),this.resetCopy(),this.uninstallDiagnostics(),this.glyphContour.setMode({kind:"direct"}),this.webglCopy?.dispose(),this.webglCopy=null,delete document.documentElement.dataset.webglCopyReady,this.canvas.hidden=!0,window.dispatchEvent(new Event("b4r7x:webgl-fallback"))};handleVisibilityChange=()=>{document.hidden||this.requestRender()};resize=()=>{const e=Math.max(1,window.innerWidth),t=Math.max(1,window.innerHeight);this.mobile=e<832,this.syncTrailMode();const o=Math.min(window.devicePixelRatio||1,this.mobile?1:1.35);this.renderer.setPixelRatio(o),this.renderer.setSize(e,t,!1),this.camera.aspect=e/t,this.camera.fov=this.mobile?33:28,this.camera.updateProjectionMatrix(),this.organism.resize(o,this.mobile),this.glyphContour.resize(e,t,o),this.pixelTrail.resize(e,t,o),this.webglCopy?.resize(),this.layoutGlyphDeer(),this.measureJourney(),this.requestRender()};layoutGlyphDeer(){this.deerScale=this.mobile?2.7:5.45,this.deerX=this.mobile?0:1.15*this.camera.aspect,this.deerY=this.mobile?-1.12:-.12,this.glyphDeer.root.scale.setScalar(this.deerScale),this.glyphDeer.root.position.set(this.deerX,this.deerY,0);const e=Math.tan(this.camera.fov*Math.PI/360)*10.6,t=e*this.camera.aspect;this.deerState.edgeRadius.set((t+Math.abs(this.deerX))/this.deerScale*1.25,(e+Math.abs(this.deerY))/this.deerScale*1.25)}measureJourney(){const e=Math.max(1,document.documentElement.scrollHeight-window.innerHeight);this.journeyAnchors=this.journeyNodes.map((t,o)=>{if(o===0)return 0;if(o===this.journeyNodes.length-1)return e;const r=t.getBoundingClientRect(),s=window.scrollY+r.top+r.height/2-window.innerHeight/2;return A(s,0,e)})}updateCopy(e){if(this.reducedMotion.matches){this.resetCopy();return}this.journeyCopies.forEach((t,o)=>{const r=o===this.journeyCopies.length-1,{opacity:s,offsetY:n}=oi(e,o,r),a=o===0&&!this.mobile?s*this.introChannels.reveal:s,l=a<.08;t.style.opacity=a.toFixed(3),t.style.transform=`translate3d(0, ${n.toFixed(2)}px, 0)`,t.style.willChange=a>.002&&a<.998?"transform, opacity":"auto",t.style.pointerEvents=l?"none":""})}resetCopy(){this.journeyCopies.forEach(e=>{e.style.removeProperty("opacity"),e.style.removeProperty("transform"),e.style.removeProperty("will-change"),e.style.removeProperty("pointer-events")})}requestRender(){!this.active||this.disposed||this.frameRequest!==null||(this.ambientTimer!==null&&(window.clearTimeout(this.ambientTimer),this.ambientTimer=null),this.frameRequest=requestAnimationFrame(this.render))}scheduleAmbientRender(){this.disposed||!this.active||this.ambientTimer!==null||document.hidden||(this.ambientTimer=window.setTimeout(()=>{this.ambientTimer=null,this.requestRender()},16))}render=e=>{this.frameRequest=null;const t=Math.min(.05,Math.max(.001,(e-this.lastTimestamp)/1e3));this.lastTimestamp=e,this.scrollPosition=this.scrollTarget;const o=this.scrollPosition-this.previousScrollPosition;this.previousScrollPosition=this.scrollPosition;const r=Math.abs(o);r>.1&&r<window.innerHeight*.5?(this.scrollPrismDirection=Math.sign(o),this.scrollPrismEnergy=Math.max(this.scrollPrismEnergy,A(r/Math.max(1,window.innerHeight)*7))):this.scrollPrismEnergy*=Math.exp(-t*7.5),this.pointer.x=Ft(this.pointer.x,this.pointerTarget.x,7,t),this.pointer.y=Ft(this.pointer.y,this.pointerTarget.y,7,t);const n=jr(this.scrollPosition,this.journeyAnchors)*(this.journeyNodes.length-1),a=this.reducedMotion.matches?Math.round(n):n;this.updateCopy(a);const l=!this.mobile&&!this.reducedMotion.matches&&!this.diagnosticsFrozen&&!document.hidden&&document.documentElement.dataset.indexOpen!=="true";l&&(this.motionTime+=t),this.frameState.statePosition=a,this.frameState.mobile=this.mobile,this.frameState.time=e/1e3,this.frameState.motionEnabled=l,this.frameState.caseView=this.caseView;const c=this.organism.update(this.frameState),h=this.diagnosticToneOverride??c.inversion;this.diagnosticToneOverride!==null&&this.organism.setForegroundTone(h),this.camera.position.z+=(1-this.introChannels.assemble)*1.15,!this.mobile&&!this.reducedMotion.matches&&(this.camera.position.y=-this.introChannels.impact*.02);const d=Math.round(h*Nr),u=Math.round(h*Vr),m=Math.round(h*Wr),p=h<.5;document.documentElement.style.setProperty("--page-bg",`rgb(${d} ${u} ${m})`),document.documentElement.style.setProperty("--page-fg",p?"rgb(255 255 255)":"rgb(35 35 35)");const f=A(a/.56);document.documentElement.style.setProperty("--hero-exit",f.toFixed(4)),document.documentElement.style.setProperty("--hero-veil",A((a-.62)/.18).toFixed(4)),document.documentElement.style.setProperty("--hero-print",this.introChannels.print.toFixed(4)),document.documentElement.style.setProperty("--hero-reveal",this.introChannels.reveal.toFixed(4)),document.documentElement.style.setProperty("--hero-pulse",this.introChannels.pulse.toFixed(4)),document.documentElement.style.setProperty("--hero-register",A(this.introChannels.assemble*(1-this.introChannels.print)).toFixed(4));const v=!this.mobile&&a<.44&&h<=.002,g=v?"difference":"normal";document.documentElement.dataset.heroBlend!==g&&(document.documentElement.dataset.heroBlend=g),this.contourState.tone=h,this.contourState.energy=this.scrollPrismEnergy,this.contourState.direction=this.scrollPrismDirection,this.glyphContour.setState(this.contourState),this.trailMode.kind==="interactive"&&(this.webglCopy?.setPalette(p?1:0),this.webglCopy?.setJourneyOpacity(a),this.webglCopy?.setGlobalOpacity(this.introChannels.assemble),this.webglCopy?.update(),this.glyphContour.renderMask(this.copyScene,this.camera));const x=A(a),w=this.mobile||v||a>=.62?0:.38*this.introChannels.print*(1+f*1.6316)*this.canvas.width;this.organism.root.updateMatrix(),this.glyphDeer.root.updateMatrix(),this.morphMatrix.copy(this.glyphDeer.root.matrix).invert().multiply(this.organism.root.matrix);const M=this.mobile||this.reducedMotion.matches?0:1,b=A((a-1.02)/.3);this.glyphDeer.root.visible=this.caseView.kind!=="case"&&(x<.98||M===1&&b<1),this.deerState.time=this.motionTime,this.deerState.intro=this.introChannels.assemble,this.deerState.storm=this.introChannels.storm,this.deerState.stormOn=this.mobile||this.reducedMotion.matches?0:1,this.deerState.pulse=this.introChannels.pulse,this.deerState.scatter=x,this.deerState.morph=ee((x-.34)/.46),this.deerState.morphOn=M,this.deerState.morphFade=b,this.deerState.paper=h,this.deerState.prism=this.trailMode.kind==="interactive"?1:0,this.deerState.splitX=w,this.glyphDeer.update(this.deerState);const O=1-ee((a-.2)/.3);this.ambientField.root.visible=this.caseView.kind!=="case"&&O>.001,this.ambientState.time=this.motionTime,this.ambientState.intro=Math.max(this.introChannels.storm*.8,this.introChannels.assemble),this.ambientState.fade=O,this.ambientState.land=this.mobile||this.reducedMotion.matches?0:this.introChannels.impact,this.ambientState.paper=h,this.ambientState.splitX=w,this.ambientField.update(this.ambientState),this.pixelTrail.setTone(h),this.pixelTrail.render(t);const le=this.pointer.distanceToSquared(this.pointerTarget)>1e-6||this.introTimeline?.isActive()===!0||this.pixelTrail.hasEnergy()||this.scrollPrismEnergy>.004;!this.reducedMotion.matches&&le?this.requestRender():c.animate&&this.scheduleAmbientRender()};caseProjectIndex(e){if(Number.isInteger(e)&&e>=0&&e<_e.length)return e;throw new RangeError(`Unsupported project index: ${e}`)}async prepareWebGLCopy(){const e=Array.from(document.querySelectorAll(Ur));for(const t of e)t.dataset.webglCopy="";this.webglCopy=await lt.create({scene:this.copyScene,camera:this.camera,elements:e}),document.documentElement.dataset.webglCopyReady="true"}syncTrailMode(){const e=mo({viewportWidth:window.innerWidth,canHover:this.hoverPointer.matches,hasFinePointer:this.finePointer.matches,reducedMotion:this.reducedMotion.matches,caseOpen:this.caseView.kind==="case"});this.trailMode=e,this.glyphContour.setMode(e),this.pixelTrail.setMode(e),document.documentElement.dataset.trailMode=e.kind,e.kind==="direct"&&(this.pointer.set(0,0),this.pointerTarget.set(0,0))}installDiagnostics(){Xt()&&(window.__portfolioDiagnostics={freezeMotion:e=>{if(this.diagnosticsFrozen=e,e){this.settleIntro(),this.pointer.set(0,0),this.pointerTarget.set(0,0);const t=Math.max(1,document.documentElement.scrollHeight-window.innerHeight);this.scrollTarget=A(window.scrollY,0,t),this.scrollPosition=this.scrollTarget,this.previousScrollPosition=this.scrollTarget,this.scrollPrismEnergy=0}this.requestRender()},setThemePreview:e=>{this.diagnosticToneOverride=e===null?null:e==="dark"?0:1,this.requestRender()},setGlyphContourDebugMode:e=>{this.glyphContour.setDebugMode(e),this.requestRender()},getGlyphContourDiagnostics:()=>this.glyphContour.getDiagnostics(),readGlyphMaskDiagnostics:()=>this.glyphContour.readMaskDiagnostics(),getPixelTrailDiagnostics:()=>this.pixelTrail.getDiagnostics(),getRendererTextureCount:()=>this.renderer.info.memory.textures,probeGlyphRendererStateRestoration:()=>this.probeGlyphRendererStateRestoration(),requestFrame:()=>this.requestRender()})}uninstallDiagnostics(){Xt()&&delete window.__portfolioDiagnostics}probeGlyphRendererStateRestoration(){const e=this.renderer.getRenderTarget(),t=this.renderer.autoClear,o=this.renderer.getClearColor(new Ie),r=this.renderer.getClearAlpha(),s=this.renderer.getViewport(new J),n=this.renderer.getScissor(new J),a=this.renderer.getScissorTest(),l=new Ie(1193046),c=new J(3,5,101,103),h=new J(7,11,83,89);try{return this.renderer.setRenderTarget(null),this.renderer.autoClear=!1,this.renderer.setClearColor(l,.37),this.renderer.setViewport(c),this.renderer.setScissor(h),this.renderer.setScissorTest(!0),this.glyphContour.renderMask(this.copyScene,this.camera),this.renderer.getRenderTarget()===null&&this.renderer.autoClear===!1&&this.renderer.getClearColor(new Ie).equals(l)&&this.renderer.getClearAlpha()===.37&&this.renderer.getViewport(new J).equals(c)&&this.renderer.getScissor(new J).equals(h)&&this.renderer.getScissorTest()}finally{this.renderer.setRenderTarget(e),this.renderer.setClearColor(o,r),this.renderer.setViewport(s),this.renderer.setScissor(n),this.renderer.setScissorTest(a),this.renderer.autoClear=t}}}async function Zr(){let i=null,e=null;try{return await document.fonts.ready,i=await ht.start(),e=new no({onChange:t=>i?.setMaterialPreview(t)}),e.start(),{setCaseMotion(t,o){i?.setCaseMotion(t,o)},dispose(){e?.dispose(),i?.dispose(),e=null,i=null}}}catch(t){throw e?.dispose(),i?.dispose(),t}}export{Zr as startWebGLExperience};
