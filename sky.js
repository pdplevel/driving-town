// Sky, sun, shadows and haze.
import * as T from './lib/three.module.min.js';
import { OPEN } from './sim.js';
const { max, min, round, hypot } = Math, V = (x, y, z) => new T.Vector3(x, y, z), SUN = V(.66, .56, -.5).normalize(), glsl = v => `vec3(${v.toArray().map(n => n.toFixed(5))})`;

// ---- Haze for the whole world: thin near the car, blue over the mountains, golden toward the sun. Every material gets it.
const HAZE = '#96bfe8', WARM = `vec3 hazeTint(vec3 v){float g=max(dot(normalize(vec3(v.x,0.,v.z)+1e-5),normalize(vec3(${SUN.x},0.,${SUN.z}))),0.);return mix(vec3(1.),vec3(1.36,1.06,.80),g*g*g*.85);}`;
const chunk = T.ShaderChunk;
chunk.fog_pars_vertex = '#ifdef USE_FOG\nvarying float vFogDepth;varying vec3 vFogWay;\n#endif';
chunk.fog_vertex = '#ifdef USE_FOG\nvFogDepth=length(mvPosition.xyz);vFogWay=(vec4(mvPosition.xyz,0.)*viewMatrix).xyz;\n#endif';
chunk.fog_pars_fragment = `#ifdef USE_FOG\nuniform vec3 fogColor;varying float vFogDepth;varying vec3 vFogWay;uniform float fogNear,fogFar;${WARM}\n#endif`;
chunk.fog_fragment = '#ifdef USE_FOG\nfloat fogFactor=1.-exp(-pow(vFogDepth/fogFar,1.5));gl_FragColor.rgb=mix(gl_FragColor.rgb,fogColor*hazeTint(vFogWay),fogFactor);\n#endif';
// The shadow area ends softly instead of at a line. Six samples decide whether a spot is fully lit or fully dark; only edges pay for the rest.
const tap = (x, y) => `texture2DCompare(shadowMap,uv+vec2(${x}.,${y}.)*texelSize,shadowCoord.z)`;
chunk.shadowmap_pars_fragment = chunk.shadowmap_pars_fragment.replace('uv -= f * texelSize;', `$&float six=${[[-1, -1], [2, -1], [-1, 2], [2, 2], [0, 0], [1, 1]].map(q => tap(...q)).join('+')};if(six>5.5||six<.5)shadow=six>5.5?1.:0.;else `).replace('return mix( 1.0, shadow, shadowIntensity );', 'vec2 rim=abs(shadowCoord.xy-.5)*2.;shadow=mix(shadow,1.,smoothstep(.84,.99,max(rim.x,rim.y)));$&');

// ---- Clouds. The graphics chip paints them once, with real thickness and light, on a picture of the whole sky: the northern and southern half above each other.
const NOISE = `float hash(vec3 p){p=fract(p*vec3(.1031,.11369,.13787));p+=dot(p,p.yzx+19.19);return fract((p.x+p.y)*p.z);}
float n3(vec3 p){vec3 i=floor(p),f=p-i;f=f*f*(3.-2.*f);return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z);}`;
const W = 2048, HH = 1024, PAD = 4;
function cloudPicture(renderer) {
  const rt = new T.WebGLRenderTarget(W, HH, { depthBuffer: false, wrapS: T.ClampToEdgeWrapping, wrapT: T.ClampToEdgeWrapping, minFilter: T.LinearFilter }), mat = new T.ShaderMaterial({ depthTest: false, depthWrite: false, vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader: `varying vec2 u;const vec3 sun=${glsl(SUN)};${NOISE}
      const float LO=1.25,HI=2.75,R=420.;
      float dens(vec3 p,float alt,int fine){float h=(alt-LO)/(HI-LO);if(h<0.||h>1.)return 0.;float cover=n3(vec3(p.xz*.19,3.))*.62+n3(vec3(p.xz*.43,9.))*.38;float grow=smoothstep(.48,.82,cover);if(grow<.02)return 0.;
        vec3 q=p*1.05;float s=n3(q)*.52+n3(q*2.1+7.)*.27+n3(q*4.3+3.)*.14;float d=s-mix(.72,.27,grow)-h*h*.42*(1.6-grow);if(d<-.12)return 0.;if(fine>0){float b=abs(n3(q*8.5+1.)*2.-1.)*.62+abs(n3(q*18.)*2.-1.)*.38;d+=(b-.45)*.17;}return clamp(d*6.,0.,1.)*smoothstep(0.,.09,h);}
      void main(){vec2 px=u*vec2(${W}.,${HH}.);float half_=step(${HH / 2}.,px.y),a=(half_+(px.x-${PAD}.)/${W - PAD * 2}.)*3.14159265,q=clamp((px.y-half_*${HH / 2}.-1.)/${HH / 2 - 2}.,0.,1.),y=q*q;vec3 d=vec3(cos(a)*sqrt(1.-y*y),y,sin(a)*sqrt(1.-y*y));
      float b=R*d.y,t0=-b+sqrt(b*b+2.*R*LO+LO*LO),t1=-b+sqrt(b*b+2.*R*HI+HI*HI),st=(t1-t0)/72.,t=t0+st*(.3+.4*hash(vec3(px,1.))),T=1.;vec3 c=vec3(0.);float g=max(dot(d,sun),0.),phase=.80+.9*pow(g,6.);st=min(st,.24);
      for(int i=0;i<72;i++){vec3 p=d*t;float alt=length(p+vec3(0.,R,0.))-R,k=dens(p,alt,1);if(k>.01){float od=0.;for(int j=1;j<=5;j++){float l=float(j)*float(j)*.045;od+=dens(p+sun*l,alt+sun.y*l,j<3?1:0)*l;}float h=(alt-LO)/(HI-LO),lit=exp(-od*3.)*.76+exp(-od*.7)*.28;
        vec3 e=vec3(1.62,1.44,1.20)*lit*phase*(.55+.45*smoothstep(0.,.35,k))+mix(vec3(.50,.60,.74),vec3(.58,.75,.98),h)*.80;float w=1.-exp(-k*st*9.);c+=T*w*e;T*=1.-w;if(T<.02)break;}t+=st;}
      float al=1.-T;vec2 ci=d.xz/(d.y+.10);float s=n3(vec3(ci*vec2(.9,2.6)+n3(vec3(ci*.8,2.))*1.6,5.))*.5+n3(vec3(ci*vec2(2.4,8.)+n3(vec3(ci*2.,4.))*1.4,8.))*.3+n3(vec3(ci*vec2(6.,21.),1.))*.2,w=smoothstep(.50,.86,s)*.42*smoothstep(.04,.25,d.y);c+=T*w*vec3(1.12,1.04,.96);al+=T*w;
      gl_FragColor=vec4(sqrt(clamp(c*.5,0.,1.)),al);}` });
  const s = new T.Scene(), quad = new T.Mesh(new T.PlaneGeometry(2, 2), mat), tone = renderer.toneMapping, cam = new T.Camera(), auto = renderer.autoClear; quad.frustumCulled = false; s.add(quad); renderer.toneMapping = T.NoToneMapping; renderer.autoClear = false;
  rt.scissorTest = true; for (let i = 0; i < 8; i++) { rt.scissor.set(0, i * HH / 8, W, HH / 8); renderer.setRenderTarget(rt); renderer.render(s, cam); } // In strips, so no single job is long.
  renderer.setRenderTarget(null); renderer.autoClear = auto; renderer.toneMapping = tone; mat.dispose(); quad.geometry.dispose(); return rt.texture;
}

export function buildSky(scene, renderer) {
  const sun = SUN.clone(), mat = new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, fog: false, uniforms: { sun: { value: sun }, t: { value: 0 }, clouds: { value: cloudPicture(renderer) } },
    vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);gl_Position.z=gl_Position.w;}',
    fragmentShader: `varying vec3 d;uniform vec3 sun;uniform float t;uniform sampler2D clouds;${WARM}
      void main(){vec3 v=normalize(d);float y=max(v.y,0.),g=max(dot(v,sun),0.);
      vec3 c=mix(vec3(.36,.62,.98),vec3(.080,.33,.84),smoothstep(.0,.30,y));c=mix(c,vec3(.020,.130,.48),smoothstep(.24,.95,y));
      c+=vec3(1.,.66,.32)*pow(g,6.)*.30+vec3(1.,.84,.58)*pow(g,60.)*.75+vec3(1.,.93,.78)*smoothstep(.9991,.9996,g)*14.;
      float a=atan(v.z,v.x)/3.14159265+.12*sin(t*.004);a=a<0.?a+2.:a;float h=step(1.,a);vec4 k=texture2D(clouds,vec2((fract(a)*${W - PAD * 2}.+${PAD}.)/${W}.,(h*${HH / 2}.+1.+sqrt(y)*${HH / 2 - 2}.)/${HH}.));
      c=c*(1.-k.a)+k.rgb*k.rgb*2.;c=mix(vec3(.30,.30,.20),c,smoothstep(-.05,.0,v.y));gl_FragColor=vec4(c,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      #ifdef TONE_MAPPING
      gl_FragColor.rgb=mix(gl_FragColor.rgb,${glsl(V(...new T.Color(HAZE).convertLinearToSRGB().toArray()))}*hazeTint(v),exp(-y*11.)*.92);
      #else
      gl_FragColor.rgb=mix(gl_FragColor.rgb,vec3(.62,.80,.98)*hazeTint(v),exp(-y*11.)*.9*step(0.,v.y));gl_FragColor.rgb*=vec3(1.05,1.05,.90);
      #endif
      }` });
  const dome = new T.Mesh(new T.SphereGeometry(500, 32, 20), mat); dome.renderOrder = 1; dome.frustumCulled = false; // Drawn after the world, so only the open sky costs time.
  const tone = renderer.toneMapping; renderer.toneMapping = T.NoToneMapping; const s = new T.Scene(); s.add(dome); const pm = new T.PMREMGenerator(renderer); scene.environment = pm.fromScene(s, .02, 1, 900).texture; pm.dispose(); renderer.toneMapping = tone;
  scene.environmentIntensity = 1.1; scene.add(dome); scene.fog = new T.Fog(HAZE, 1, 760);
  // The shadow map is a flat box seen from the sun. The ground lies slanted in it, so the box can be lower than it is wide.
  const light = new T.DirectionalLight('#ffe0b2', 4.2), HX = 37, HY = 26, size = 2048; light.castShadow = true; light.shadow.mapSize.set(size, size); Object.assign(light.shadow.camera, { left: -HX, right: HX, top: HY, bottom: -HY, near: 1, far: 190 }); light.shadow.bias = -.0004; light.shadow.normalBias = .035; light.shadow.radius = 2; scene.add(light, light.target);
  const right = V(0, 1, 0).cross(sun).normalize(), up = sun.clone().cross(right), way = V(0, 0, 0), p = V(), high = []; for (let i = 0; i <= 440; i += 6) { const q = OPEN.mountain.mid.at(i), c = OPEN.coast.mid.at(i); high.push([q.x, q.z, OPEN.mountain.y(i)], [c.x, c.z, OPEN.coast.y(i)]); }
  dome.onBeforeRender = (r, sc, cam) => { if (sc === scene && cam.isPerspectiveCamera && cam.fov !== 90) { cam.getWorldDirection(way); way.y = 0; way.normalize(); } };
  // Shadows cover the area ahead of the view, moved in whole steps of the shadow map so that edges stay still.
  return { dome, light, sun, mat, follow(x, z) {
    x += way.x * 19; z += way.z * 19; let y = 0, best = 900; for (const [a, b, h] of high) { const d = (a - x) ** 2 + (b - z) ** 2; if (d < best) { best = d; y = h * (1 - d / 900); } } p.set(x, y, z);
    const a = p.dot(right), b = p.dot(up), ka = 2 * HX / size, kb = 2 * HY / size; p.addScaledVector(right, round(a / ka) * ka - a).addScaledVector(up, round(b / kb) * kb - b); light.target.position.copy(p); light.position.copy(p).addScaledVector(sun, 95); dome.position.set(x, 0, z);
  } };
}
