import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import type { BackgroundThemeId } from '../data/stages';
import { THEMES } from './themes';
import type { ThemeDef } from './themes';

/** 決定論的な擬似乱数（背景の配置用） */
function prng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function smoothNoise(r: () => number, n = 256) {
  const v = Array.from({ length: n }, () => r());
  return (x: number) => {
    const i = Math.floor(x);
    const f = x - i;
    const a = v[((i % n) + n) % n];
    const b = v[(((i + 1) % n) + n) % n];
    return a + (b - a) * f * f * (3 - 2 * f);
  };
}

const SKY_VS = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = normalize((modelMatrix * vec4(position, 1.0)).xyz - cameraPosition);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const SKY_FS = /* glsl */ `
uniform vec3 uTop; uniform vec3 uHorizon; uniform vec3 uBottom; uniform vec3 uSun; uniform vec3 uSunDir;
uniform float uSunSize; uniform float uTime; uniform float uStars; uniform float uFlash;
varying vec3 vDir;
float hash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
void main() {
  vec3 d = normalize(vDir);
  float h = d.y;
  vec3 col = h > 0.0 ? mix(uHorizon, uTop, pow(clamp(h * 1.6, 0.0, 1.0), 0.7)) : mix(uHorizon, uBottom, clamp(-h * 3.0, 0.0, 1.0));
  float s = max(dot(d, normalize(uSunDir)), 0.0);
  col += uSun * (pow(s, 900.0 / uSunSize) * 3.0 + pow(s, 60.0) * 0.3 + pow(s, 6.0) * 0.1);
  if (uStars > 0.5 && h > 0.05) {
    vec3 g = floor(d * 260.0);
    float st = hash(g);
    float tw = 0.6 + 0.4 * sin(uTime * 2.0 + st * 40.0);
    col += vec3(step(0.996, st) * tw * smoothstep(0.05, 0.4, h));
  }
  col += vec3(1.0, 0.75, 0.5) * uFlash * 0.25;
  gl_FragColor = vec4(col, 1.0);
}`;

const FALL_VS = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;

const FALL_FS = /* glsl */ `
uniform float uTime; uniform vec3 uColor;
varying vec2 vUv;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) { vec2 i = floor(p); vec2 f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
void main() {
  vec2 uv = vUv;
  float streak = noise(vec2(uv.x * 18.0, uv.y * 3.0 + uTime * 2.6)) * 0.6 + noise(vec2(uv.x * 40.0, uv.y * 6.0 + uTime * 4.0)) * 0.4;
  float edge = smoothstep(0.0, 0.18, uv.x) * smoothstep(1.0, 0.82, uv.x);
  float a = edge * (0.45 + streak * 0.6) * smoothstep(0.0, 0.08, uv.y);
  vec3 c = mix(uColor, vec3(1.0), streak * 0.7);
  gl_FragColor = vec4(c, a);
}`;

/**
 * Three.js による実際の3D背景。山岳・渓谷・滝・浮遊島・巨大建造物・雲・フォグ・夕焼けライティング。
 * Phaser の戦闘カメラ位置（正規化値）を受け取り、カメラを動かしてパララックスを生む。
 */
export class Background3D {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(42, 16 / 9, 1, 3000);
  private composer: EffectComposer | null = null;
  private bloom: UnrealBloomPass | null = null;
  private root = new THREE.Group();
  private sky: THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial>;
  private hemi = new THREE.HemisphereLight(0xffffff, 0x222222, 0.9);
  private sun = new THREE.DirectionalLight(0xffffff, 2);
  private flashLight = new THREE.PointLight(0xffa060, 0, 600, 1.2);
  private animated: ((t: number, dt: number) => void)[] = [];
  private view = { nx: 0.5, ny: 0.5, zoom: 2 };
  private camPos = new THREE.Vector3(0, 32, 120);
  private flashLevel = 0;
  private quality: 'high' | 'low' = 'high';
  private themeId: BackgroundThemeId | null = null;
  private time = 0;
  private last = performance.now();
  private running = false;
  /** 計測用：直近の背景描画時間(ms) */
  lastRenderMs = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.92;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.sky = new THREE.Mesh(
      new THREE.SphereGeometry(2000, 32, 16),
      new THREE.ShaderMaterial({
        vertexShader: SKY_VS,
        fragmentShader: SKY_FS,
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
        uniforms: {
          uTop: { value: new THREE.Color() },
          uHorizon: { value: new THREE.Color() },
          uBottom: { value: new THREE.Color() },
          uSun: { value: new THREE.Color() },
          uSunDir: { value: new THREE.Vector3() },
          uSunSize: { value: 1 },
          uTime: { value: 0 },
          uStars: { value: 0 },
          uFlash: { value: 0 },
        },
      }),
    );
    this.scene.add(this.sky, this.hemi, this.sun, this.flashLight, this.root);
    this.flashLight.position.set(0, 30, 40);
    window.addEventListener('resize', () => this.resize());
    this.resize();
  }

  setQuality(q: 'high' | 'low') {
    this.quality = q;
    this.resize();
  }

  private resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, this.quality === 'high' ? 1.5 : 0.75);
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    if (this.quality === 'high') {
      if (!this.composer) {
        this.composer = new EffectComposer(this.renderer);
        this.composer.addPass(new RenderPass(this.scene, this.camera));
        this.bloom = new UnrealBloomPass(new THREE.Vector2(w / 2, h / 2), 0.45, 0.5, 0.86);
        this.composer.addPass(this.bloom);
        this.composer.addPass(new OutputPass());
      }
      this.composer.setPixelRatio(dpr);
      this.composer.setSize(w, h);
    } else {
      this.composer?.dispose();
      this.composer = null;
      this.bloom = null;
    }
  }

  /** 戦闘カメラ位置（0〜1に正規化）とズームを受け取る */
  setView(nx: number, ny: number, zoom: number) {
    this.view.nx = nx;
    this.view.ny = ny;
    this.view.zoom = zoom;
  }

  /** 爆発などに合わせて背景を一瞬照らす（動的な発光） */
  flash(strength: number) {
    this.flashLevel = Math.min(2.5, this.flashLevel + strength);
  }

  setTheme(id: BackgroundThemeId) {
    if (this.themeId === id) return;
    this.themeId = id;
    this.clearRoot();
    const th = THEMES[id];
    const u = this.sky.material.uniforms;
    (u.uTop.value as THREE.Color).setHex(th.skyTop);
    (u.uHorizon.value as THREE.Color).setHex(th.skyHorizon);
    (u.uBottom.value as THREE.Color).setHex(th.skyBottom);
    (u.uSun.value as THREE.Color).setHex(th.sunColor);
    (u.uSunDir.value as THREE.Vector3).set(...th.sunDir).normalize();
    u.uSunSize.value = th.sunSize;
    u.uStars.value = th.stars ? 1 : 0;
    this.scene.fog = new THREE.Fog(th.fog, th.fogNear, th.fogFar);
    this.hemi.color.setHex(th.hemiSky);
    this.hemi.groundColor.setHex(th.hemiGround);
    this.sun.color.setHex(th.sunLight);
    this.sun.intensity = th.sunIntensity;
    this.sun.position.set(th.sunDir[0] * 500, Math.max(0.2, th.sunDir[1]) * 500 + 100, th.sunDir[2] * 500);
    this.flashLight.color.setHex(0xffa060);
    this.build(th, id);
  }

  private clearRoot() {
    this.animated = [];
    this.root.traverse((o) => {
      const m = o as THREE.Mesh;
      m.geometry?.dispose();
      const mat = m.material as THREE.Material | THREE.Material[] | undefined;
      if (Array.isArray(mat)) mat.forEach((x) => x.dispose());
      else mat?.dispose();
    });
    this.root.clear();
  }

  // ---------- 構築 ----------
  private build(th: ThemeDef, id: string) {
    const r = prng(id.length * 7919 + th.skyTop);
    // 山脈（奥ほどフォグで霞む）
    const ranges: [number, number, number, number][] = [
      [-760, 230, 1600, 0.9],
      [-480, 150, 1300, 0.75],
      [-300, 90, 1000, 0.6],
    ];
    ranges.forEach(([z, height, width, rough], i) => this.root.add(this.mountainRange(r, z, height, width, rough, th, i)));
    if (th.canyon) this.buildCanyon(r, th);
    if (th.waterfall) this.buildWaterfall(th.canyon ? new THREE.Vector3(-118, 112, -150) : new THREE.Vector3(70, 70, -230), th.canyon ? 104 : 80, th);
    for (let i = 0; i < th.islands; i++) {
      const x = (r() - 0.5) * 520;
      const y = 50 + r() * 90;
      const z = -140 - r() * 360;
      this.root.add(this.floatingIsland(r, x, y, z, 10 + r() * 22, th, i));
    }
    if (th.structure === 'ring') this.buildRing(th);
    if (th.structure === 'tower') this.buildTower(th);
    if (th.structure === 'colossus') this.buildColossus(th);
    if (th.moons) this.buildMoons();
    this.buildClouds(r, th);
    // 地面（谷底）
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(4000, 4000),
      new THREE.MeshStandardMaterial({ color: th.mountain[0], roughness: 1 }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -20;
    this.root.add(floor);
  }

  private mountainRange(r: () => number, z: number, height: number, width: number, rough: number, th: ThemeDef, idx: number) {
    const segX = 140;
    const segZ = 16;
    const depth = 260;
    const geo = new THREE.PlaneGeometry(width, depth, segX, segZ);
    geo.rotateX(-Math.PI / 2);
    const n1 = smoothNoise(r);
    const n2 = smoothNoise(r);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    const colors: number[] = [];
    const cLow = new THREE.Color(th.mountain[0]);
    const cMid = new THREE.Color(th.mountain[1]);
    const cHigh = new THREE.Color(th.mountain[2]);
    const tmp = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const zz = pos.getZ(i);
      const band = 1 - Math.pow(Math.abs(zz) / (depth / 2), 1.6);
      const ridge = 1 - Math.abs(n1(x / 90 + idx * 13) * 2 - 1);
      const h = Math.max(0, band) * height * (0.35 + 0.65 * Math.pow(ridge, 1.4)) * (0.7 + n2(x / 40 + zz / 50) * 0.6 * rough);
      pos.setY(i, h - 20);
      const t = h / height;
      if (t < 0.45) tmp.copy(cLow).lerp(cMid, t / 0.45);
      else tmp.copy(cMid).lerp(cHigh, Math.min(1, (t - 0.45) / 0.35));
      colors.push(tmp.r, tmp.g, tmp.b);
    }
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.95 }));
    mesh.position.z = z;
    return mesh;
  }

  private rockMass(r: () => number, w: number, h: number, d: number, c0: number, c1: number) {
    const geo = new THREE.BoxGeometry(w, h, d, 10, 14, 6);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    const colors: number[] = [];
    const a = new THREE.Color(c0);
    const b = new THREE.Color(c1);
    const tmp = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      const k = 0.12;
      pos.setX(i, x + (r() - 0.5) * w * k);
      pos.setZ(i, z + (r() - 0.5) * d * k);
      if (y > h / 2 - 1) pos.setY(i, y - r() * 6);
      // 地層の縞
      const strata = 0.5 + 0.5 * Math.sin(y * 0.35 + Math.sin(x * 0.05) * 2);
      tmp.copy(a).lerp(b, strata * 0.8);
      colors.push(tmp.r, tmp.g, tmp.b);
    }
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    return new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 1 }));
  }

  private buildCanyon(r: () => number, th: ThemeDef) {
    // 渓谷の両岸のメサ
    const spots: [number, number, number, number, number][] = [
      [-190, 70, -150, 130, 150],
      [-300, 50, -260, 120, 110],
      [210, 75, -170, 140, 160],
      [330, 55, -300, 150, 120],
      [-40, 30, -420, 120, 80],
      [90, 40, -520, 150, 100],
    ];
    for (const [x, hh, z, w, d] of spots) {
      const m = this.rockMass(r, w, hh * 2, d, th.rock[0], th.rock[1]);
      m.position.set(x, hh - 20, z);
      this.root.add(m);
    }
    // 川
    const riverMat = new THREE.MeshStandardMaterial({ color: 0x4a90c0, emissive: 0x203850, roughness: 0.2, metalness: 0.6 });
    const river = new THREE.Mesh(new THREE.PlaneGeometry(60, 900), riverMat);
    river.rotation.x = -Math.PI / 2;
    river.position.set(-60, -18.5, -300);
    river.rotation.z = 0.25;
    this.root.add(river);
  }

  private buildWaterfall(top: THREE.Vector3, height: number, th: ThemeDef) {
    const mat = new THREE.ShaderMaterial({
      vertexShader: FALL_VS,
      fragmentShader: FALL_FS,
      transparent: true,
      depthWrite: false,
      uniforms: { uTime: { value: 0 }, uColor: { value: new THREE.Color(th.canyon ? 0x9fd8ff : 0xcfefff) } },
    });
    const fall = new THREE.Mesh(new THREE.PlaneGeometry(16, height, 1, 1), mat);
    fall.position.set(top.x, top.y - height / 2, top.z + 30);
    this.root.add(fall);
    // しぶき
    const count = 160;
    const g = new THREE.BufferGeometry();
    const p = new Float32Array(count * 3);
    const seeds = new Float32Array(count);
    for (let i = 0; i < count; i++) seeds[i] = Math.random();
    g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    const mist = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffffff, size: 3.2, transparent: true, opacity: 0.55, depthWrite: false }));
    this.root.add(mist);
    const baseY = top.y - height;
    this.animated.push((t) => {
      mat.uniforms.uTime.value = t;
      for (let i = 0; i < count; i++) {
        const s = seeds[i];
        const ph = (t * (0.4 + s * 0.5) + s * 10) % 1;
        p[i * 3] = top.x + Math.sin(s * 50) * (6 + ph * 14);
        p[i * 3 + 1] = baseY + ph * 18;
        p[i * 3 + 2] = top.z + 32 + Math.cos(s * 70) * 6;
      }
      g.attributes.position.needsUpdate = true;
    });
  }

  private floatingIsland(r: () => number, x: number, y: number, z: number, size: number, th: ThemeDef, idx: number) {
    const grp = new THREE.Group();
    const rock = new THREE.Mesh(
      new THREE.ConeGeometry(size, size * 1.8, 7, 3),
      new THREE.MeshStandardMaterial({ color: th.rock[0], flatShading: true, roughness: 1 }),
    );
    rock.rotation.x = Math.PI;
    rock.position.y = -size * 0.9;
    const pos = rock.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) pos.setX(i, pos.getX(i) * (0.85 + r() * 0.3));
    rock.geometry.computeVertexNormals();
    const top = new THREE.Mesh(
      new THREE.CylinderGeometry(size * 1.02, size * 0.95, size * 0.25, 9),
      new THREE.MeshStandardMaterial({ color: 0x5aa04a, flatShading: true, roughness: 1 }),
    );
    grp.add(rock, top);
    const trees = 1 + Math.floor(r() * 4);
    for (let i = 0; i < trees; i++) {
      const tr = new THREE.Mesh(new THREE.ConeGeometry(size * 0.18, size * 0.6, 5), new THREE.MeshStandardMaterial({ color: 0x2f6a3a, flatShading: true }));
      const a = r() * Math.PI * 2;
      tr.position.set(Math.cos(a) * size * 0.6, size * 0.4, Math.sin(a) * size * 0.6);
      grp.add(tr);
    }
    // 遺跡の柱
    if (r() < 0.6) {
      const pil = new THREE.Mesh(new THREE.BoxGeometry(size * 0.15, size * 0.7, size * 0.15), new THREE.MeshStandardMaterial({ color: 0xd8d0c0, flatShading: true }));
      pil.position.set(-size * 0.3, size * 0.45, 0);
      grp.add(pil);
    }
    grp.position.set(x, y, z);
    const ph = idx * 1.7;
    this.animated.push((t) => {
      grp.position.y = y + Math.sin(t * 0.5 + ph) * 3;
      grp.rotation.y = Math.sin(t * 0.1 + ph) * 0.2;
    });
    return grp;
  }

  private glowMat(color: number, intensity = 2.5) {
    return new THREE.MeshStandardMaterial({ color: 0x111111, emissive: color, emissiveIntensity: intensity, roughness: 0.4 });
  }

  private buildRing(th: ThemeDef) {
    const grp = new THREE.Group();
    const stone = new THREE.MeshStandardMaterial({ color: 0xbab4c8, flatShading: true, roughness: 0.9 });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(110, 12, 8, 48), stone);
    const runes = new THREE.Mesh(new THREE.TorusGeometry(96, 1.6, 6, 96), this.glowMat(0x4dfcff, 3));
    grp.add(ring, runes);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const blk = new THREE.Mesh(new THREE.BoxGeometry(14, 26, 30), stone);
      blk.position.set(Math.cos(a) * 112, Math.sin(a) * 112, 0);
      blk.rotation.z = a;
      grp.add(blk);
    }
    const pillarL = new THREE.Mesh(new THREE.BoxGeometry(26, 220, 26), stone);
    pillarL.position.set(-110, -100, 0);
    const pillarR = pillarL.clone();
    pillarR.position.x = 110;
    grp.add(pillarL, pillarR);
    grp.position.set(-60, 150, -620);
    this.root.add(grp);
    this.animated.push((t) => {
      runes.rotation.z = t * 0.15;
      (runes.material as THREE.MeshStandardMaterial).emissiveIntensity = 2.4 + Math.sin(t * 1.6) * 0.8;
    });
    void th;
  }

  private buildTower(th: ThemeDef) {
    const grp = new THREE.Group();
    const stone = new THREE.MeshStandardMaterial({ color: 0x3a3450, flatShading: true, roughness: 0.8 });
    let y = 0;
    for (let i = 0; i < 9; i++) {
      const rad = 36 - i * 3.2;
      const h = 46 - i * 2;
      const seg = new THREE.Mesh(new THREE.CylinderGeometry(rad * 0.9, rad, h, 8), stone);
      seg.position.y = y + h / 2;
      grp.add(seg);
      const band = new THREE.Mesh(new THREE.TorusGeometry(rad + 1, 1, 4, 24), this.glowMat(0xff6ad5, 2.4));
      band.rotation.x = Math.PI / 2;
      band.position.y = y + h;
      grp.add(band);
      y += h;
    }
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(1.5, 1.5, 1200, 8, 1, true),
      new THREE.MeshBasicMaterial({ color: 0xff9af0, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }),
    );
    beam.position.y = y + 600;
    grp.add(beam);
    grp.position.set(190, -20, -560);
    this.root.add(grp);
    this.animated.push((t) => {
      (beam.material as THREE.MeshBasicMaterial).opacity = 0.25 + Math.sin(t * 2) * 0.1;
    });
    void th;
  }

  private buildColossus(th: ThemeDef) {
    // 渓谷の奥にそびえる巨大な古代砲台（巨大建造物）
    const grp = new THREE.Group();
    const metal = new THREE.MeshStandardMaterial({ color: 0x5a4048, flatShading: true, roughness: 0.7, metalness: 0.3 });
    const base = new THREE.Mesh(new THREE.CylinderGeometry(70, 95, 120, 10), metal);
    base.position.y = 40;
    const dome = new THREE.Mesh(new THREE.SphereGeometry(62, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), metal);
    dome.position.y = 100;
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(10, 14, 220, 10), metal);
    barrel.position.set(70, 170, 0);
    barrel.rotation.z = -Math.PI / 3.2;
    const eye = new THREE.Mesh(new THREE.SphereGeometry(10, 12, 8), this.glowMat(0xffa040, 3));
    eye.position.set(30, 125, 50);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(72, 2, 4, 40), this.glowMat(0xff5030, 2));
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 100;
    grp.add(base, dome, barrel, eye, ring);
    grp.position.set(40, -20, -700);
    this.root.add(grp);
    this.animated.push((t) => {
      (eye.material as THREE.MeshStandardMaterial).emissiveIntensity = 2 + Math.sin(t * 3) * 1.2;
    });
    void th;
  }

  private buildMoons() {
    const m1 = new THREE.Mesh(new THREE.SphereGeometry(40, 24, 16), new THREE.MeshBasicMaterial({ color: 0xf0e0ff, fog: false }));
    m1.position.set(-420, 380, -1500);
    const m2 = new THREE.Mesh(new THREE.SphereGeometry(18, 16, 12), new THREE.MeshBasicMaterial({ color: 0xffb0e0, fog: false }));
    m2.position.set(-300, 470, -1450);
    this.root.add(m1, m2);
  }

  private buildClouds(r: () => number, th: ThemeDef) {
    const cv = document.createElement('canvas');
    cv.width = cv.height = 128;
    const ctx = cv.getContext('2d')!;
    for (let i = 0; i < 14; i++) {
      const x = 30 + r() * 68;
      const y = 50 + r() * 30;
      const rad = 18 + r() * 26;
      const g = ctx.createRadialGradient(x, y, 0, x, y, rad);
      g.addColorStop(0, 'rgba(255,255,255,0.55)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 128, 128);
    }
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    const clouds: { s: THREE.Sprite; speed: number; x0: number }[] = [];
    for (let i = 0; i < 16; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, color: th.cloud, transparent: true, opacity: 0.75, depthWrite: false }));
      const z = -200 - r() * 700;
      const sc = 120 + r() * 220;
      s.scale.set(sc, sc * 0.45, 1);
      const x0 = (r() - 0.5) * 1400;
      s.position.set(x0, 90 + r() * 200, z);
      this.root.add(s);
      clouds.push({ s, speed: 2 + r() * 5, x0 });
    }
    this.animated.push((t) => {
      for (const c of clouds) c.s.position.x = ((c.x0 + t * c.speed + 700) % 1400) - 700;
    });
  }

  // ---------- ループ ----------
  start() {
    if (this.running) return;
    this.running = true;
    const loop = () => {
      if (!this.running) return;
      requestAnimationFrame(loop);
      this.frame();
    };
    requestAnimationFrame(loop);
  }

  private frame() {
    const now = performance.now();
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    this.time += dt;
    const t0 = performance.now();
    for (const a of this.animated) a(this.time, dt);
    // パララックス：戦闘カメラの位置に応じて3Dカメラを平行移動（奥ほど動きが小さく見える）
    const tx = (this.view.nx - 0.5) * 120 + Math.sin(this.time * 0.05) * 6;
    const ty = 30 + (0.5 - this.view.ny) * 26;
    this.camPos.x += (tx - this.camPos.x) * Math.min(1, dt * 3);
    this.camPos.y += (ty - this.camPos.y) * Math.min(1, dt * 3);
    this.camera.position.set(this.camPos.x, this.camPos.y, 120);
    const fov = this.view.zoom >= 2 ? 40 : 50;
    if (Math.abs(this.camera.fov - fov) > 0.05) {
      this.camera.fov += (fov - this.camera.fov) * Math.min(1, dt * 4);
      this.camera.updateProjectionMatrix();
    }
    this.camera.lookAt(this.camPos.x * 0.6, 60, -400);
    this.flashLevel *= Math.exp(-dt * 5);
    this.flashLight.intensity = this.flashLevel * 60000;
    this.sky.material.uniforms.uTime.value = this.time;
    this.sky.material.uniforms.uFlash.value = this.flashLevel;
    this.sky.position.copy(this.camera.position);
    if (this.bloom) this.bloom.strength = 0.42 + this.flashLevel * 0.35;
    if (this.composer) this.composer.render(dt);
    else this.renderer.render(this.scene, this.camera);
    this.lastRenderMs = performance.now() - t0;
  }
}
