import * as T from 'three';
import { air } from './sea';

// Decorado que no estorba: se deshace en puntitos si se mete entre la cámara y el barco, o demasiado cerca de él.

const VERTEX = `uniform vec2 boat;uniform vec2 near2;uniform float show;varying float gone;
float ghost(vec4 o){vec2 a=cameraPosition.xz,b=boat-a;float u=clamp(dot(o.xz-a,b)/max(dot(b,b),.001),0.,1.);return show*smoothstep(near2.x,near2.y,distance(o.xz,a+b*u));}`;
const ORIGIN = `#include <begin_vertex>
#ifdef USE_INSTANCING
gone=ghost(modelMatrix*instanceMatrix[3]);
#else
gone=ghost(modelMatrix[3]);
#endif`;
const DISSOLVE = `#include <clipping_planes_fragment>
if(gone<.99&&fract(52.98*fract(dot(floor(gl_FragCoord.xy),vec2(.0671,.00584))))>=gone)discard;`;

export interface Ghost<M extends T.Material> { mat: M; /** De 0 a 1. */ show: { value: number } }
/** `near`: a menos de lo primero no se ve; a más de lo segundo, entero. `glow`: lo que brilla de noche por sí mismo. */
export function ghost<M extends T.Material>(mat: M, near: [number, number], glow = 0): Ghost<M> {
  const show = { value: 1 };
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { boat: air.boat, near2: { value: new T.Vector2(...near) }, show, night: air.night });
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${VERTEX}`).replace('#include <begin_vertex>', ORIGIN);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float gone;uniform float night;')
      .replace('#include <clipping_planes_fragment>', DISSOLVE)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\ntotalEmissiveRadiance+=diffuseColor.rgb*night*${glow.toFixed(2)};`);
  };
  mat.customProgramCacheKey = () => `ghost${glow}`;
  return { mat, show };
}
/** Pintura que de noche conserva algo de luz propia: el barco y las bateas, que hay que ver siempre. */
export function lit(mat: T.MeshLambertMaterial, glow: number): T.MeshLambertMaterial {
  mat.onBeforeCompile = (s) => {
    s.uniforms.night = air.night;
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float night;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\ntotalEmissiveRadiance+=diffuseColor.rgb*night*${glow.toFixed(2)};`);
  };
  mat.customProgramCacheKey = () => `lit${glow}`;
  return mat;
}

/** Grupos de luces fijas; cada uno se enciende por su cuenta. */
export const GROUP = { street: 0, xmas: 1, cangas: 2, moana: 3, fire: 4, beacon: 5 } as const;
export const lightsOn = { value: [0, 0, 0, 0, 0, 0] };
/** Alto del lienzo en píxeles, para que un punto mida lo mismo en cualquier pantalla. */
export const pixels = { value: 900 };

/** Halos: puntos de luz que se suman a lo que hay detrás. */
export class Glows {
  readonly points: T.Points;
  private n = 0;
  private g = new T.BufferGeometry();
  private k = new T.Color();
  constructor(private max: number) {
    const a = (name: string, size: number) => this.g.setAttribute(name, new T.BufferAttribute(new Float32Array(max * size), size).setUsage(T.DynamicDrawUsage));
    a('position', 3); a('c', 3); a('q', 3);
    this.g.setDrawRange(0, 0);
    this.points = new T.Points(this.g, new T.ShaderMaterial({
      transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { on: lightsOn, sight: air.sight, t: air.t, px: pixels },
      // q: tamaño, grupo (−1 si siempre) y desfase del parpadeo
      vertexShader: `uniform float on[6];uniform float t,px;uniform vec2 sight;attribute vec3 c;attribute vec3 q;varying vec3 k;
void main(){vec4 m=modelViewMatrix*vec4(position,1.);float d=-m.z,s=1.;int g=int(q.y+.5);if(q.y>-.5)s=g==0?on[0]:g==1?on[1]:g==2?on[2]:g==3?on[3]:g==4?on[4]:on[5];
if(g==1)s*=.72+.28*sin(t*1.6+q.z);if(g==4)s*=.8+.2*sin(t*9.+q.z)*sin(t*5.3+q.z*2.);if(g==5)s*=.25+.75*smoothstep(.2,.8,sin(t*1.3+q.z));
k=c*s*(1.-.85*smoothstep(sight.x,sight.y,d));gl_Position=projectionMatrix*m;float w=q.x*projectionMatrix[1][1]*px*.5/max(d,.05);gl_PointSize=s<.01?0.:clamp(w,2.,140.);k*=min(1.,.35+w*.25);}`,
      fragmentShader: 'varying vec3 k;void main(){float d=length(gl_PointCoord-.5)*2.;if(d>1.)discard;float a=1.-d;gl_FragColor=vec4(k*(.42*a*a+.9*smoothstep(.62,1.,a)),1.);}',
    }));
    this.points.frustumCulled = false;
    this.points.renderOrder = 3;
  }
  clear() { this.n = 0; }
  put(x: number, y: number, z: number, color: string, size: number, group = -1, phase = 0) {
    if (this.n >= this.max) return;
    const i = this.n++, { position, c, q } = this.g.attributes as Record<string, T.BufferAttribute>;
    this.k.set(color);
    position.setXYZ(i, x, y, z);
    c.setXYZ(i, this.k.r, this.k.g, this.k.b);
    q.setXYZ(i, size, group, phase);
  }
  flush() {
    for (const a of Object.values(this.g.attributes)) (a as T.BufferAttribute).needsUpdate = true;
    this.g.setDrawRange(0, this.n);
  }
}
