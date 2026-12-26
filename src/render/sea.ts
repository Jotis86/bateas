import * as T from 'three';
import { BOUNDS, shore } from '../sim/coast';

/** Bruma normal, y la niebla cerrada del fin del mapa: desde la cámara se ve el barco y poco más. */
export const FOG = { near: 13, far: 34 }, THICK = { near: 1.5, far: 5 };

/** Lo que comparten mar y cielo. */
export const air = {
  t: { value: 0 },
  /** Hasta dónde llega el agua roja, en x. */
  front: { value: -99 },
  /** Manchas del aviso en la boca de la ría, 0 a 1: es el porcentaje anunciado, no la verdad. */
  hint: { value: 0 },
  /** Oscuridad y mar de temporal, 0 a 1. */
  gloom: { value: 0 },
  /** Lo cerca que está el frente de nubes, 0 a 1. */
  bank: { value: 0 },
  haze: { value: new T.Color('#cdeaf0') },
  /** Niebla del fin del mapa, 0 a 1, y desde dónde y hasta dónde se ve. */
  mist: { value: 0 },
  sight: { value: new T.Vector2(FOG.near, FOG.far) },
  /** Noche y luz dorada, 0 a 1. */
  night: { value: 0 },
  dusk: { value: 0 },
  /** Luces de casas, farolas y barcos: de noche y con temporal, 0 a 1. */
  lamps: { value: 0 },
  /** Nubes y orballo, 0 a 1. */
  cloud: { value: 0.3 },
  rain: { value: 0 },
  /** Tono del mar según el mes. */
  tone: { value: new T.Vector3(1, 1, 1) },
  /** Tono del monte y hojas de otoño. */
  hills: { value: new T.Vector3(1, 1, 1) },
  leaves: { value: 0 },
  /** Mar de ardora, 0 a 1. */
  ardora: { value: 0 },
  /** El barco: lo que se cruza entre él y la cámara se aparta. */
  boat: { value: new T.Vector2() },
};

const NOISE = 'float n(vec2 q){return sin(q.x*1.7+sin(q.y*1.3+t*.3))*sin(q.y*1.9+sin(q.x*1.1-t*.25));}';

const SEA_VERTEX = `attribute float d;varying float D;varying vec3 w;
void main(){D=d;w=position;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}`;
// Color, brillos, orilla y agua roja son los de la maqueta; se añade lo que pide verlo de cerca:
// rizo fino, reflejo del cielo, borreguillos, línea del frente y bruma.
const SEA_FRAGMENT = `uniform float t,front,hint,gloom,night,dusk;uniform vec3 haze,tone;uniform vec2 sight,boat;varying float D;varying vec3 w;${NOISE}
void main(){vec2 p=w.xz;vec3 v=cameraPosition-w;float far=length(v);float near=1.-smoothstep(3.,13.,far);
vec3 c=mix(vec3(.36,.78,.76),vec3(.07,.55,.60),smoothstep(0.,.9,D));c=mix(c,vec3(.03,.39,.47),smoothstep(.8,5.,D));
float s=sin(p.x*5.+p.y*8.+t*1.1+2.*n(p*.8))*n(p*2.3+t*.1);c+=.07*smoothstep(.55,.95,s);
float r=n(p*7.+vec2(t*.35,0.))+.6*n(p.yx*13.-t*.3);c+=near*(.045*smoothstep(.35,1.2,r)-.03*smoothstep(.3,1.2,-r));
c=mix(c,vec3(.9,.98,.96),.55*(1.-smoothstep(.03,.10,D+.03*sin(t*.9+p.x*3.))));
c*=tone;c=mix(c,c*vec3(.24,.34,.50)+vec3(.0,.012,.03),night);
// reguero de luna o de sol bajo, y el farol de cubierta sobre el agua
vec2 e2=normalize(-v.xz);float rip=smoothstep(.25,1.15,r+.5*s);
c+=(1.-gloom)*rip*(night*.13*vec3(.72,.84,1.)*pow(max(0.,dot(e2,vec2(-.83,-.56))),14.)+dusk*(1.-night)*.5*vec3(1.,.62,.32)*pow(max(0.,dot(e2,vec2(-1.,0.))),6.));
{vec2 q=p-boat;c+=night*vec3(.30,.22,.10)*exp(-dot(q,q)*9.);}
float e=p.x+1.1*n(p*.55)+.5*n(p*1.7+4.);float b=1.-smoothstep(front-2.2,front+.4,e);
vec3 red=mix(vec3(.62,.16,.09),vec3(.80,.32,.14),.5+.5*n(p*1.4+t*.12))*(1.-.22*night);
float spot=smoothstep(.12,.5,n(p*.9+3.)+.35*n(p*2.9))*(1.-smoothstep(-9.,-4.+3.*hint,p.x+.8*n(p*.6)));
c=mix(c,red,max(b*.82,.6*spot*smoothstep(0.,.35,hint)));
float line=smoothstep(front-.55,front-.1,e)*(1.-smoothstep(front-.1,front+.35,e));c=mix(c,vec3(.93,.72,.55),.35*line*step(-50.,front));
c=mix(c,vec3(.20,.31,.36)*(1.-.45*night),.62*gloom);
vec2 k=p*mat2(.94,.34,-.34,.94);float swell=n(k*vec2(3.1,1.3)+vec2(-t*.8,0.));c+=gloom*.05*swell;
float crest=.62*swell+.5*n(k*vec2(11.,4.)+vec2(-t*1.4,t*.2))+.42*n(k*vec2(29.,13.)-t*.6);c=mix(c,vec3(.86,.93,.94),gloom*.8*smoothstep(.74,.98,crest));
float flat_=1.-abs(normalize(v).y);c=mix(c,haze,.42*pow(flat_,5.));
c=mix(c,haze,smoothstep(sight.x,sight.y,far));gl_FragColor=vec4(c,1.);}`;

export function makeSea(): T.Mesh {
  // sigue más allá del mapa para que no se vea dónde acaba
  const { west, east, north, south } = BOUNDS, out = 22;
  const g = new T.PlaneGeometry(east - west + 2 * out, south - north + 2 * out, 260, 250);
  g.rotateX(-Math.PI / 2);
  g.translate((east + west) / 2, 0.002, (north + south) / 2);
  const a = g.attributes.position, d = new Float32Array(a.count);
  for (let i = 0; i < a.count; i++) d[i] = Math.abs(shore(a.getX(i), a.getZ(i)));
  g.setAttribute('d', new T.BufferAttribute(d, 1));
  const mat = new T.ShaderMaterial({ uniforms: air, vertexShader: SEA_VERTEX, fragmentShader: SEA_FRAGMENT });
  // y más mar alrededor, liso, hasta perderse en la bruma: desde fuera de las Cíes se veía el corte
  const W = west - out, E = east + out, N = north - out, S = south + out, far = 60, p: number[] = [];
  for (const [a, b, c, e] of [[W - far, N - far, E + far, N], [W - far, S, E + far, S + far], [W - far, N, W, S], [E, N, E + far, S]]) p.push(a, 0.002, b, a, 0.002, e, c, 0.002, e, a, 0.002, b, c, 0.002, e, c, 0.002, b);
  const rim = new T.BufferGeometry();
  rim.setAttribute('position', new T.Float32BufferAttribute(p, 3));
  rim.setAttribute('d', new T.Float32BufferAttribute(new Array(p.length / 3).fill(6), 1));
  const sea = new T.Mesh(g, mat);
  sea.add(new T.Mesh(rim, mat));
  return sea;
}

const SKY_FRAGMENT = `uniform float t,gloom,bank,hint,mist,night,dusk,cloud;uniform vec3 haze;varying vec3 q;
float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float v(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
float m(vec2 p){return .5*v(p)+.3*v(p*2.1+7.)+.2*v(p*4.3+3.);}
void main(){vec3 d=normalize(q);float y=max(0.,d.y);
vec3 zen=mix(mix(mix(vec3(.45,.74,.84),vec3(.58,.68,.73),.8*cloud),vec3(.62,.62,.74),.6*dusk),vec3(.05,.09,.20),night);
vec3 c=mix(haze,mix(zen,vec3(.30,.40,.45)*(1.-.5*night),gloom),smoothstep(0.,.55,y));
vec2 k=d.xz/(y+.22);float cl=smoothstep(.60-.32*cloud,.80-.26*cloud,m(k*1.6+vec2(t*.012,0.)))*smoothstep(.02-.05*cloud,.16,y);
{vec3 g=d*70.,i=floor(g);float a=h(i.xy+i.z*17.),q=length(fract(g)-.5);c+=night*(1.-gloom)*(1.-cl)*step(.985,a)*smoothstep(.28,.0,q)*smoothstep(.03,.2,y);}
c=mix(c,mix(mix(mix(vec3(1.),vec3(.80,.84,.87),cloud),vec3(1.,.74,.58),.7*dusk),vec3(.52,.60,.64),gloom)*mix(vec3(1.),vec3(.24,.28,.40),night),.75*cl);
float a=atan(d.z,-d.x);float side=smoothstep(2.3,.4,abs(a));
float top=bank*(.10+.42*bank)*side;float edge=top+.07*(m(vec2(a*5.,t*.03))-.5)+.03*(v(vec2(a*17.,2.))-.5);
float body=smoothstep(edge+.012,edge-.02,d.y)*step(.01,bank)*side;
vec3 dark=mix(vec3(.24,.32,.38),vec3(.42,.51,.56),smoothstep(edge-.16,edge,d.y)*m(vec2(a*9.,y*22.)));
dark=mix(dark,dark*.62+vec3(.30,.33,.38)*smoothstep(edge-.05,edge,d.y),night);
c=mix(c,dark,.93*body);
// la niebla tapa también el cielo: ni horizonte ni nubes
c=mix(c,haze*(1.+.05*mist*(m(d.xz*3./(y+.5)+vec2(t*.03,0.))-.5)),smoothstep(0.,.75,mist));
gl_FragColor=vec4(c,1.);}`;

export function makeSky(): T.Mesh {
  const m = new T.Mesh(
    new T.SphereGeometry(60, 40, 24),
    new T.ShaderMaterial({
      side: T.BackSide, depthWrite: false, depthTest: false, uniforms: air, fragmentShader: SKY_FRAGMENT,
      vertexShader: 'varying vec3 q;void main(){q=position;gl_Position=projectionMatrix*viewMatrix*vec4(position+cameraPosition,1.);}',
    }),
  );
  m.frustumCulled = false;
  m.renderOrder = -1;
  return m;
}

/** Cortina de lluvia pegada a la cámara. */
export function makeRain(): T.LineSegments {
  const N = 900, a = new Float32Array(N * 6), e = new Float32Array(N * 2);
  for (let i = 0; i < N; i++) {
    const x = Math.random() * 8 - 4, y = Math.random() * 4, z = Math.random() * 8 - 4;
    a.set([x, y, z, x, y, z], i * 6);
    e[i * 2 + 1] = 1;
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.BufferAttribute(a, 3));
  g.setAttribute('e', new T.BufferAttribute(e, 1));
  const m = new T.LineSegments(g, new T.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: air,
    vertexShader: `uniform float t;attribute float e;varying float a;void main(){vec3 q=position;q.y=mod(q.y-t*5.5,4.);q.x+=q.y*.22;
q+=vec3(cameraPosition.x,cameraPosition.y-2.4,cameraPosition.z);q+=e*vec3(.035,.16,0.);a=1.-.6*e;gl_Position=projectionMatrix*viewMatrix*vec4(q,1.);}`,
    // el orballo, mucho más fino que el temporal
    fragmentShader: 'uniform float gloom,rain;varying float a;void main(){gl_FragColor=vec4(.88,.95,.97,a*max(.38*smoothstep(.55,1.,gloom),.27*rain));}',
  }));
  m.frustumCulled = false;
  return m;
}
