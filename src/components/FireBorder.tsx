// Flames around the border of one leaderboard row (the week's biggest climber). A small WebGL shader: turbulent
// noise rising from the edge of a rounded box, short on the sides and bottom, a little taller on top. The row's
// inside stays clear, so its text reads as usual. It sleeps while off screen, and with reduced motion (or no
// WebGL) only the row's orange glow is left.
import { useEffect, useRef } from "react";

const M = { t: 18, s: 8, b: 7 }; // room for the flames around the row, px
const RADIUS = 12; // the row's rounded corners (rounded-xl)

const VS = "attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}";
const FS = `precision highp float;uniform vec2 R;uniform vec4 B;uniform float T,K;
float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float v=0.,a=.5;mat2 m=mat2(1.6,1.2,-1.2,1.6);for(int i=0;i<5;i++){v+=a*n(p);p=m*p;a*=.5;}return v;}
float box(vec2 p,vec2 c,vec2 e,float r){vec2 q=abs(p-c)-e+r;return length(max(q,0.))+min(max(q.x,q.y),0.)-r;}
void main(){vec2 px=gl_FragCoord.xy/K;
float d=box(px,B.xy,B.zw,${RADIUS.toFixed(1)});
if(d<-.5){gl_FragColor=vec4(0.);return;}
float top=px.y-(B.y+B.w);
float hgt=mix(6.,16.,smoothstep(-6.,4.,top));
vec2 q=px*.05;
float w=fbm(q-vec2(0.,T*2.2));
float fl=fbm(q*1.3+vec2(w*1.6,-T*3.));
float f=clamp(fl*1.7-max(d,0.)/hgt-.2,0.,1.);
vec3 c=mix(vec3(.7,.05,0.),vec3(1.,.42,.02),smoothstep(.05,.4,f));
c=mix(c,vec3(1.,.82,.35),smoothstep(.35,.7,f));
c=mix(c,vec3(1.,.97,.85),smoothstep(.7,1.,f));
gl_FragColor=vec4(c,smoothstep(.0,.25,f));}`;

export default function FireBorder() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current, host = cv?.parentElement;
    if (!cv || !host) return;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const gl = cv.getContext("webgl", { premultipliedAlpha: false, alpha: true });
    // a lost context (the GPU reset, or a context reused after a dev-mode remount) would paint a broken box: hide it
    if (!gl || gl.isContextLost()) { cv.style.display = "none"; return; }
    let lost = false;
    const onLost = (ev: Event) => { ev.preventDefault(); lost = true; cv.style.display = "none"; };
    cv.addEventListener("webglcontextlost", onLost);
    const sh = (t: number, s: string) => { const o = gl.createShader(t)!; gl.shaderSource(o, s); gl.compileShader(o); return o; };
    const pr = gl.createProgram()!;
    gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return;
    gl.useProgram(pr);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(pr, "p");
    gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    const U = (k: string) => gl.getUniformLocation(pr, k);
    const uR = U("R"), uB = U("B"), uT = U("T"), uK = U("K");
    gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);

    const k = Math.min(2, devicePixelRatio || 1);
    let w = 0, h = 0, raf = 0, seen = true;
    const size = () => {
      w = host.offsetWidth; h = host.offsetHeight;
      const cw = w + 2 * M.s, ch = h + M.t + M.b;
      cv.style.width = `${cw}px`; cv.style.height = `${ch}px`;
      cv.width = Math.round(cw * k); cv.height = Math.round(ch * k);
      gl.viewport(0, 0, cv.width, cv.height);
    };
    size();
    const ro = new ResizeObserver(size); ro.observe(host);
    const io = new IntersectionObserver(([en]) => { seen = en.isIntersecting; if (seen && !raf) raf = requestAnimationFrame(draw); });
    io.observe(host);
    const t0 = performance.now();
    function draw() {
      raf = 0;
      if (!seen || lost || !gl) return;
      gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform2f(uR, cv!.width, cv!.height); gl.uniform1f(uK, k);
      gl.uniform4f(uB, M.s + w / 2, M.b + h / 2, w / 2, h / 2);
      gl.uniform1f(uT, (performance.now() - t0) / 1000);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      cv!.style.visibility = "visible";
      raf = requestAnimationFrame(draw);
    }
    raf = requestAnimationFrame(draw);
    // the context is not destroyed here: React may mount this canvas again and must find it alive
    return () => { cancelAnimationFrame(raf); ro.disconnect(); io.disconnect(); cv.removeEventListener("webglcontextlost", onLost); };
  }, []);
  return <canvas ref={ref} aria-hidden="true" className="pointer-events-none absolute z-10" style={{ left: -M.s, top: -M.t, visibility: "hidden" }} />;
}
