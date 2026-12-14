import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import type { PlanetSpec, StarSystemSpec } from '../data/systems';
import {
  classifyHabitability,
  computeHabitableZoneAu,
  computeOrbitalState,
  mapAuToSceneRadius,
  sampleOrbitCurvePoints,
  type HabitableZoneBounds,
  type OrbitalState3D,
  type RadialScaleConfig,
} from '../physics/kepler';
import {
  createCoronaGlowTexture,
  createOrreryCompassTexture,
  createPlanetaryRingTexture,
  createPlanetTextures,
} from './proceduralTextures';
import {
  DEFAULT_TRAIL_SETTINGS,
  computeTrailFadeExponent,
  computeTrailSampleTimes,
} from '../physics/trails';
import {
  createAtmosphericGlowMaterial,
  createFresnelHaloMaterial,
  createHabitableZoneMaterial,
  createOrbitalTrailMaterial,
  createStarPhotosphereMaterial,
} from './shaders';

export interface LiveBodyTelemetry {
  id: string;
  isStar: boolean;
  name: string;
  radiusAu: number;
  velocityKmS: number;
  trueAnomalyDeg: number;
  meanAnomalyDeg: number;
  orbitalPhase: number;
  habitability?: 'Inside HZ' | 'Optimistic HZ' | 'Inner Hot' | 'Outer Cold';
}

export interface EngineTelemetrySnapshot {
  simDays: number;
  focusedTelemetry: LiveBodyTelemetry | null;
  habitableZone: HabitableZoneBounds;
}

export interface EngineDisplayOptions {
  showOrbits: boolean;
  showHabitableZone: boolean;
  showLabels: boolean;
  wideScale: boolean;
  bloomEnabled: boolean;
  showTrails: boolean;
  trailLengthDeg: number;
  trailFadeDurationSec: number;
}

export interface EngineCallbacks {
  onSelectBody: (bodyId: string | null) => void;
  onTelemetryTick: (snapshot: EngineTelemetrySnapshot) => void;
  onWebGLContextLost?: () => void;
}

const TRAIL_SEGMENTS = 64;

interface PlanetRuntime {
  spec: PlanetSpec;
  rootGroup: THREE.Group;
  axialGroup: THREE.Group;
  surfaceMesh: THREE.Mesh;
  cloudMesh?: THREE.Mesh;
  axisPin: THREE.Mesh;
  reticleGroup: THREE.Group;
  reticleMaterial: THREE.MeshStandardMaterial;
  orbitLine: THREE.LineLoop;
  orbitMaterial: THREE.LineBasicMaterial;
  trailLine: THREE.Line;
  trailMaterial: THREE.ShaderMaterial;
  trailPositionAttr: THREE.BufferAttribute;
  trailPositions: Float32Array;
  rayProxy: THREE.Mesh;
  moons: Array<{
    pivot: THREE.Group;
    mesh: THREE.Mesh;
    periodDays: number;
    initialAngleRad: number;
  }>;
  lastState: OrbitalState3D;
}

// Pre-allocated module-scope scratch objects (zero GC in render loop)
const _scratchTarget = new THREE.Vector3();
const _scratchDesiredCam = new THREE.Vector3();
const _scratchDir = new THREE.Vector3();
const _scratchDelta = new THREE.Vector3();
const _scratchPrevFocusPos = new THREE.Vector3();
const _scratchProj = new THREE.Vector3();
const _scratchMat4 = new THREE.Matrix4();
const _scratchQuat = new THREE.Quaternion();
const _scratchEuler = new THREE.Euler();
const _scratchScale = new THREE.Vector3();
const _scratchPos = new THREE.Vector3();
const _scratchColor = new THREE.Color();

function detectSoftwareWebGL(): boolean {
  try {
    const probeCanvas = document.createElement('canvas');
    const gl = probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

/**
 * Create a RingGeometry whose UVs map u=0 at innerRadius to u=1 at outerRadius.
 */
function createRadialRingGeometry(
  innerRadius: number,
  outerRadius: number,
  thetaSegments = 96,
): THREE.RingGeometry {
  const geo = new THREE.RingGeometry(innerRadius, outerRadius, thetaSegments, 1);
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  const span = Math.max(1e-5, outerRadius - innerRadius);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const r = Math.hypot(x, y);
    const u = (r - innerRadius) / span;
    const angle = Math.atan2(y, x);
    uv.setXY(i, u, (angle + Math.PI) / (Math.PI * 2));
  }
  uv.needsUpdate = true;
  return geo;
}

export class OrreryEngine {
  private container: HTMLElement;
  private labelElements: Map<string, HTMLElement>;
  private callbacks: EngineCallbacks;

  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private bloomRenderTarget: THREE.WebGLRenderTarget | null = null;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private envRT: THREE.WebGLRenderTarget;

  private systemGroup = new THREE.Group();
  private starfieldPoints: THREE.Points;
  private orreryCompassGroup: THREE.Group;
  private habitableZoneMesh: THREE.Mesh | null = null;
  private starPhotosphereMat: THREE.ShaderMaterial | null = null;
  private starLight: THREE.PointLight;
  private starRootGroup: THREE.Group | null = null;
  private asteroidBeltMesh: THREE.InstancedMesh | null = null;

  private system: StarSystemSpec;
  private planets: PlanetRuntime[] = [];
  private raycastTargets: THREE.Object3D[] = [];
  private raycaster = new THREE.Raycaster();
  private pointerNdc = new THREE.Vector2();

  private simDays = 0;
  private daysPerSec = 12;
  private isPlaying = true;
  private elapsedClockSec = 0;
  private lastFrameTs = 0;
  private lastTelemetryEmitTs = 0;
  private lastHoverRaycastTs = 0;

  private displayOptions: EngineDisplayOptions = {
    showOrbits: true,
    showHabitableZone: true,
    showLabels: true,
    wideScale: false,
    bloomEnabled: true,
    showTrails: DEFAULT_TRAIL_SETTINGS.enabled,
    trailLengthDeg: DEFAULT_TRAIL_SETTINGS.lengthDeg,
    trailFadeDurationSec: DEFAULT_TRAIL_SETTINGS.fadeDurationSec,
  };

  private focusedBodyId: string | null = null;
  private hoveredBodyId: string | null = null;
  private isCameraTransitioning = false;
  private hasPrevFocusPos = false;
  private overviewTargetPos = new THREE.Vector3(0, 42, 74);

  private pointerDownPos = { x: 0, y: 0 };
  private frameId = 0;
  private disposed = false;

  private sharedSphereGeo = new THREE.SphereGeometry(1, 40, 28);
  private sharedMoonGeo = new THREE.SphereGeometry(1, 18, 14);
  private sharedProxyGeo = new THREE.SphereGeometry(1, 12, 10);

  constructor(
    container: HTMLElement,
    initialSystem: StarSystemSpec,
    labelElements: Map<string, HTMLElement>,
    callbacks: EngineCallbacks,
  ) {
    this.container = container;
    this.system = initialSystem;
    this.daysPerSec = initialSystem.defaultDaysPerSec;
    this.labelElements = labelElements;
    this.callbacks = callbacks;

    this.isSoftwareGl = detectSoftwareWebGL();

    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.02;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2),
    );
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.setAttribute('data-testid', 'orrery-canvas');
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#060910');
    this.scene.fog = new THREE.FogExp2('#060910', 0.0014);

    // Mandatory studio environment map for metallic instrument collars & specular oceans
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = this.envRT.texture;
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(45, width / height, 0.15, 1600);
    this.camera.position.set(...initialSystem.defaultCameraPos);
    this.overviewTargetPos.set(...initialSystem.defaultCameraPos);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.065;
    this.controls.minDistance = 2.4;
    this.controls.maxDistance = 240;
    this.controls.maxPolarAngle = Math.PI * 0.92;
    this.controls.target.set(0, 0, 0);

    // Cancel automated camera glide if user grabs the viewport
    this.controls.addEventListener('start', () => {
      this.isCameraTransitioning = false;
    });

    // Multi-pass HDR Bloom composer on hardware GPUs (bypassed on software WebGL per threejs skill)
    if (!this.isSoftwareGl) {
      const pixelRatio = this.renderer.getPixelRatio();
      this.bloomRenderTarget = new THREE.WebGLRenderTarget(
        Math.max(1, Math.floor(width * pixelRatio)),
        Math.max(1, Math.floor(height * pixelRatio)),
        {
          type: THREE.HalfFloatType,
          samples: 2,
        },
      );
      this.composer = new EffectComposer(this.renderer, this.bloomRenderTarget);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      this.bloomPass = new UnrealBloomPass(
        new THREE.Vector2(width, height),
        0.58, // strength
        0.44, // radius
        0.82, // luminance threshold
      );
      this.composer.addPass(this.bloomPass);
      this.composer.addPass(new OutputPass());
    }

    // Balanced warm/cool lighting rig (calibrated to prevent highlight clipping on bright planets)
    this.starLight = new THREE.PointLight('#FFF5E0', 2.05, 0, 0);
    this.starLight.position.set(0, 0, 0);
    this.scene.add(this.starLight);

    const hemiFill = new THREE.HemisphereLight('#7CA6E8', '#151B2B', 0.36);
    this.scene.add(hemiFill);

    const keyRim = new THREE.DirectionalLight('#FFE4B8', 0.22);
    keyRim.position.set(60, 85, 45);
    this.scene.add(keyRim);

    const coolBackRim = new THREE.DirectionalLight('#7EB3FF', 0.2);
    coolBackRim.position.set(-70, -35, -60);
    this.scene.add(coolBackRim);

    this.starfieldPoints = this.createStarfield();
    this.scene.add(this.starfieldPoints);

    this.orreryCompassGroup = this.createOrreryCompassInstrument();
    this.scene.add(this.orreryCompassGroup);
    this.scene.add(this.systemGroup);

    this.buildStarSystem(initialSystem);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.bindEvents();
    this.lastFrameTs = performance.now();
    this.emitTelemetryNow();
    this.tick();
  }

  private getActiveScaleConfig(): RadialScaleConfig {
    return this.displayOptions.wideScale
      ? this.system.wideScaleConfig
      : this.system.scaleConfig;
  }

  private createStarfield(): THREE.Points {
    const count = 2400;
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const spectralPalette = [
      new THREE.Color('#B9D6FF'),
      new THREE.Color('#E8F1FF'),
      new THREE.Color('#FFF7E8'),
      new THREE.Color('#FFD9A8'),
      new THREE.Color('#FFB88C'),
    ];

    let seed = 918273;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    for (let i = 0; i < count; i++) {
      const u = rand();
      const v = rand();
      const theta = u * Math.PI * 2;
      // Concentrate ~35% subtly near galactic plane
      const galacticBias = rand() < 0.35 ? (rand() - 0.5) * 0.42 : Math.acos(2 * v - 1) - Math.PI / 2;
      const radius = 340 + rand() * 380;

      const cosLat = Math.cos(galacticBias);
      positions[i * 3] = radius * cosLat * Math.cos(theta);
      positions[i * 3 + 1] = radius * Math.sin(galacticBias);
      positions[i * 3 + 2] = radius * cosLat * Math.sin(theta);

      const c = spectralPalette[Math.floor(rand() * spectralPalette.length)];
      const brightness = 0.45 + rand() * 0.55;
      colors[i * 3] = c.r * brightness;
      colors[i * 3 + 1] = c.g * brightness;
      colors[i * 3 + 2] = c.b * brightness;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const mat = new THREE.PointsMaterial({
      size: 1.45,
      vertexColors: true,
      transparent: true,
      opacity: 0.88,
      sizeAttenuation: true,
      depthWrite: false,
      fog: false,
    });

    const points = new THREE.Points(geo, mat);
    points.frustumCulled = false;
    return points;
  }

  /**
   * Composite 5-part metallic Orrery Ecliptic Azimuth Dial & Armillary Instrument Base.
   * Uses varied metalness/roughness across adjacent parts for authentic studio reflections.
   */
  private createOrreryCompassInstrument(): THREE.Group {
    const group = new THREE.Group();
    group.position.y = -0.35;

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    const compassTex = createOrreryCompassTexture(maxAniso);

    // 1. Graduated degree azimuth plane
    const dialGeo = new THREE.PlaneGeometry(156, 156);
    const dialMat = new THREE.MeshBasicMaterial({
      map: compassTex,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const dialMesh = new THREE.Mesh(dialGeo, dialMat);
    dialMesh.rotation.x = -Math.PI / 2;
    group.add(dialMesh);

    // 2. Machined outer titanium bezel torus (high metalness, low roughness)
    const outerBezelMat = new THREE.MeshStandardMaterial({
      color: '#64748B',
      metalness: 0.88,
      roughness: 0.24,
    });
    const outerBezel = new THREE.Mesh(new THREE.TorusGeometry(75.5, 0.28, 12, 128), outerBezelMat);
    outerBezel.rotation.x = Math.PI / 2;
    group.add(outerBezel);

    // 3. Matte anodized inner chassis collar (roughness contrast >= 0.45)
    const innerCollarMat = new THREE.MeshStandardMaterial({
      color: '#1E293B',
      metalness: 0.35,
      roughness: 0.74,
    });
    const innerCollar = new THREE.Mesh(new THREE.TorusGeometry(68.2, 0.16, 10, 128), innerCollarMat);
    innerCollar.rotation.x = Math.PI / 2;
    group.add(innerCollar);

    // 4. Four cardinal brass Vernier index lugs at 0, 90, 180, 270 deg
    const brassMat = new THREE.MeshStandardMaterial({
      color: '#D99B38',
      metalness: 0.92,
      roughness: 0.22,
    });
    const lugGeo = new THREE.BoxGeometry(1.8, 0.35, 0.6);
    for (let i = 0; i < 4; i++) {
      const angle = (i * Math.PI) / 2;
      const lug = new THREE.Mesh(lugGeo, brassMat);
      lug.position.set(Math.cos(angle) * 75.5, 0.05, Math.sin(angle) * 75.5);
      lug.rotation.y = -angle;
      group.add(lug);
    }

    // 5. Ecliptic cardinal vernal-equinox hairline cross-axes
    const crossPositions = new Float32Array([
      -74, 0.02, 0, 74, 0.02, 0,
      0, 0.02, -74, 0, 0.02, 74,
    ]);
    const crossGeo = new THREE.BufferGeometry();
    crossGeo.setAttribute('position', new THREE.BufferAttribute(crossPositions, 3));
    const crossMat = new THREE.LineBasicMaterial({
      color: '#334155',
      transparent: true,
      opacity: 0.26,
    });
    group.add(new THREE.LineSegments(crossGeo, crossMat));

    return group;
  }

  private clearSystemGroup(): void {
    this.raycastTargets = [];
    this.planets = [];
    this.starPhotosphereMat = null;
    this.starRootGroup = null;
    this.habitableZoneMesh = null;
    this.asteroidBeltMesh = null;

    while (this.systemGroup.children.length > 0) {
      const child = this.systemGroup.children[0];
      this.systemGroup.remove(child);
      child.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh || (obj as THREE.Line).isLine) {
          const mesh = obj as THREE.Mesh;
          if (
            mesh.geometry &&
            mesh.geometry !== this.sharedSphereGeo &&
            mesh.geometry !== this.sharedMoonGeo &&
            mesh.geometry !== this.sharedProxyGeo
          ) {
            mesh.geometry.dispose();
          }
          const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          for (const m of mats) {
            if (!m) continue;
            const std = m as THREE.MeshStandardMaterial;
            std.map?.dispose();
            std.bumpMap?.dispose();
            std.roughnessMap?.dispose();
            m.dispose();
          }
        }
      });
    }
  }

  private buildStarSystem(system: StarSystemSpec): void {
    this.clearSystemGroup();
    this.system = system;
    this.overviewTargetPos.set(...system.defaultCameraPos);

    const scale = this.getActiveScaleConfig();
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();

    // Update stellar light color
    this.starLight.color.set(system.star.lightColor);

    // --- 1. Composite Host Star Group (4 parts) ---
    const starGroup = new THREE.Group();
    starGroup.name = system.star.id;
    const sr = system.star.sceneRadius;

    // Part A: Animated convective photosphere
    this.starPhotosphereMat = createStarPhotosphereMaterial(
      system.star.coreColor,
      system.star.coronaColor,
    );
    const starMesh = new THREE.Mesh(this.sharedSphereGeo, this.starPhotosphereMat);
    starMesh.scale.setScalar(sr);
    starGroup.add(starMesh);

    // Part B: Chromosphere Fresnel rim shell
    const chromoMat = createFresnelHaloMaterial(system.star.coronaColor, 0.85, 2.2);
    const chromoMesh = new THREE.Mesh(this.sharedSphereGeo, chromoMat);
    chromoMesh.scale.setScalar(sr * 1.12);
    starGroup.add(chromoMesh);

    // Part C: Coronal billboard glow sprite
    const coronaTex = createCoronaGlowTexture(system.star.coreColor, system.star.coronaColor);
    const spriteMat = new THREE.SpriteMaterial({
      map: coronaTex,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const coronaSprite = new THREE.Sprite(spriteMat);
    coronaSprite.scale.setScalar(sr * 5.2);
    starGroup.add(coronaSprite);

    // Part D: Subtle metallic stellar anchor bezel at base of star
    const starBaseRing = new THREE.Mesh(
      new THREE.TorusGeometry(sr * 1.38, 0.05, 8, 64),
      new THREE.MeshStandardMaterial({
        color: '#D99B38',
        metalness: 0.9,
        roughness: 0.25,
      }),
    );
    starBaseRing.rotation.x = Math.PI / 2;
    starBaseRing.position.y = -0.32;
    starGroup.add(starBaseRing);

    // Raycast proxy for clicking the star
    const starProxyMat = new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: 0,
      depthWrite: false,
      colorWrite: false,
    });
    const starProxy = new THREE.Mesh(this.sharedProxyGeo, starProxyMat);
    starProxy.scale.setScalar(sr * 1.25);
    starProxy.userData.bodyId = system.star.id;
    starGroup.add(starProxy);
    this.raycastTargets.push(starProxy);

    this.starRootGroup = starGroup;
    this.systemGroup.add(starGroup);

    // --- 2. Habitable Zone Band ---
    this.buildHabitableZoneMesh(scale);

    // --- 3. Composite Planets, Keplerian Orbit Paths & Orbital History Trails ---
    for (const pSpec of system.planets) {
      const runtime = this.createPlanetRuntime(pSpec, scale, maxAniso);
      this.planets.push(runtime);
      this.systemGroup.add(runtime.orbitLine);
      this.systemGroup.add(runtime.trailLine);
      this.systemGroup.add(runtime.rootGroup);
      this.raycastTargets.push(runtime.rayProxy);
    }

    // --- 4. Instanced Asteroid / Debris Belt ---
    if (system.belt) {
      this.buildAsteroidBelt(system.belt, scale);
    }

    // Position all bodies at current simDays
    this.updateOrbitalPositions(0);
    this.syncDisplayOptions();
  }

  private buildHabitableZoneMesh(scale: RadialScaleConfig): void {
    if (this.habitableZoneMesh) {
      this.systemGroup.remove(this.habitableZoneMesh);
      this.habitableZoneMesh.geometry.dispose();
      (this.habitableZoneMesh.material as THREE.Material).dispose();
      this.habitableZoneMesh = null;
    }

    const hz = computeHabitableZoneAu(
      this.system.star.luminositySolar,
      this.system.star.effectiveTempK,
    );
    const rInOpt = mapAuToSceneRadius(hz.innerOptimisticAu, scale);
    const rOutOpt = mapAuToSceneRadius(hz.outerOptimisticAu, scale);
    const rInCons = mapAuToSceneRadius(hz.innerConservativeAu, scale);
    const rOutCons = mapAuToSceneRadius(hz.outerConservativeAu, scale);

    const safeInner = Math.max(this.system.star.sceneRadius * 1.45, rInOpt);
    const safeOuter = Math.max(safeInner + 1.5, rOutOpt);
    const span = safeOuter - safeInner;

    const geo = createRadialRingGeometry(safeInner, safeOuter, 128);
    const mat = createHabitableZoneMaterial();
    mat.uniforms.uInnerConservativeNorm.value = THREE.MathUtils.clamp(
      (rInCons - safeInner) / span,
      0.08,
      0.45,
    );
    mat.uniforms.uOuterConservativeNorm.value = THREE.MathUtils.clamp(
      (rOutCons - safeInner) / span,
      0.55,
      0.92,
    );

    const mesh = new THREE.Mesh(geo, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.y = -0.18;
    mesh.visible = this.displayOptions.showHabitableZone;
    mesh.renderOrder = 1;
    this.habitableZoneMesh = mesh;
    this.systemGroup.add(mesh);
  }

  private createPlanetRuntime(
    spec: PlanetSpec,
    scale: RadialScaleConfig,
    maxAniso: number,
  ): PlanetRuntime {
    const rootGroup = new THREE.Group();
    rootGroup.name = spec.id;

    // Axial obliquity tilt group
    const axialGroup = new THREE.Group();
    axialGroup.rotation.z = THREE.MathUtils.degToRad(spec.axialTiltDeg);
    rootGroup.add(axialGroup);

    // Part 1: Primary planetary globe with procedural PBR maps
    const textures = createPlanetTextures(spec.surfaceType, spec.id, maxAniso, spec.hasClouds);
    const surfaceMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.albedoMap,
      bumpMap: textures.bumpMap,
      bumpScale: spec.surfaceType === 'jupiter' || spec.surfaceType === 'saturn' ? 0.015 : 0.055,
      roughnessMap: textures.roughnessMap,
      roughness: 0.95,
      metalness: 0.06,
      emissive: spec.surfaceType === 'lava' ? new THREE.Color('#661A05') : new THREE.Color('#000000'),
      emissiveIntensity: spec.surfaceType === 'lava' ? 0.45 : 0,
    });
    const surfaceMesh = new THREE.Mesh(this.sharedSphereGeo, surfaceMat);
    surfaceMesh.scale.setScalar(spec.sceneRadius);
    axialGroup.add(surfaceMesh);

    // Part 2: Optional rotating cloud deck (higher roughness contrast)
    let cloudMesh: THREE.Mesh | undefined;
    if (textures.cloudMap) {
      const cloudMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: textures.cloudMap,
        transparent: true,
        opacity: 0.85,
        roughness: 0.94,
        metalness: 0.0,
        depthWrite: false,
      });
      cloudMesh = new THREE.Mesh(this.sharedSphereGeo, cloudMat);
      cloudMesh.scale.setScalar(spec.sceneRadius * 1.022);
      axialGroup.add(cloudMesh);
    }

    // Part 3: Sunlit Rayleigh atmospheric glow halos (dual-shell on Earth-like worlds)
    if (spec.atmosphereColor) {
      const isEarthLike =
        spec.surfaceType === 'earth' ||
        spec.surfaceType === 'temperate-ocean' ||
        spec.surfaceType === 'eyeball-ice';

      if (isEarthLike) {
        // Inner sunlit Rayleigh scattering limb
        const innerRayleighMat = createAtmosphericGlowMaterial(
          spec.atmosphereColor,
          1.25,
          false,
        );
        const innerAtmoMesh = new THREE.Mesh(this.sharedSphereGeo, innerRayleighMat);
        innerAtmoMesh.scale.setScalar(spec.sceneRadius * 1.045);
        innerAtmoMesh.renderOrder = 3;
        axialGroup.add(innerAtmoMesh);

        // Outer luminous exosphere halo (catches UnrealBloomPass and glows smoothly on all devices)
        const outerHaloMat = createAtmosphericGlowMaterial(
          spec.atmosphereColor,
          1.15,
          true,
        );
        const outerAtmoMesh = new THREE.Mesh(this.sharedSphereGeo, outerHaloMat);
        outerAtmoMesh.scale.setScalar(spec.sceneRadius * 1.16);
        outerAtmoMesh.renderOrder = 4;
        axialGroup.add(outerAtmoMesh);
      } else {
        const atmoMat = createFresnelHaloMaterial(
          spec.atmosphereColor,
          spec.atmosphereOpacity ?? 0.3,
          3.1,
        );
        const atmoMesh = new THREE.Mesh(this.sharedSphereGeo, atmoMat);
        atmoMesh.scale.setScalar(spec.sceneRadius * 1.085);
        atmoMesh.renderOrder = 3;
        axialGroup.add(atmoMesh);
      }
    }

    // Part 4: Optional planetary ring system (Saturn, Uranus, Proxima c)
    if (spec.rings) {
      const rIn = spec.sceneRadius * spec.rings.innerFactor;
      const rOut = spec.sceneRadius * spec.rings.outerFactor;
      const ringGeo = createRadialRingGeometry(rIn, rOut, 96);
      const ringTex = createPlanetaryRingTexture(spec.rings, maxAniso);
      const ringMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: ringTex,
        transparent: true,
        opacity: 0.95,
        roughness: 0.72,
        metalness: 0.12,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const ringMesh = new THREE.Mesh(ringGeo, ringMat);
      ringMesh.rotation.x = Math.PI / 2;
      ringMesh.renderOrder = 2;
      axialGroup.add(ringMesh);
    }

    // Part 5: Composite Metallic Instrument Reticle & Polar Axis Spindle
    const reticleGroup = new THREE.Group();
    const reticleMaterial = new THREE.MeshStandardMaterial({
      color: spec.accentColor,
      emissive: new THREE.Color(spec.accentColor),
      emissiveIntensity: 0.25,
      metalness: 0.88,
      roughness: 0.22,
      transparent: true,
      opacity: 0.32,
    });
    const reticleRingRadius = spec.rings
      ? spec.sceneRadius * (spec.rings.outerFactor + 0.18)
      : spec.sceneRadius * 1.48;
    const reticleRing = new THREE.Mesh(
      new THREE.TorusGeometry(reticleRingRadius, 0.028, 8, 64),
      reticleMaterial,
    );
    reticleRing.rotation.x = Math.PI / 2;
    reticleGroup.add(reticleRing);

    // Polar axis indicator pin along obliquity axis (visible only when focused/hovered)
    const axisPin = new THREE.Mesh(
      new THREE.CylinderGeometry(0.018, 0.018, spec.sceneRadius * 2.6, 8),
      reticleMaterial,
    );
    axisPin.visible = false;
    axialGroup.add(axisPin);
    reticleGroup.visible = false;
    rootGroup.add(reticleGroup);

    // Part 6: Orbiting Moons with hairline sub-orbits
    const moons: PlanetRuntime['moons'] = [];
    if (spec.moons) {
      for (const mSpec of spec.moons) {
        const pivot = new THREE.Group();
        pivot.rotation.z = THREE.MathUtils.degToRad(mSpec.inclinationDeg);

        const moonMat = new THREE.MeshStandardMaterial({
          color: mSpec.color,
          roughness: 0.88,
          metalness: 0.05,
        });
        const moonMesh = new THREE.Mesh(this.sharedMoonGeo, moonMat);
        moonMesh.scale.setScalar(mSpec.radiusScene);
        moonMesh.position.set(mSpec.orbitRadiusScene, 0, 0);
        pivot.add(moonMesh);

        // Subtle moon orbital ring
        const mPts: number[] = [];
        for (let k = 0; k < 48; k++) {
          const a = (k / 48) * Math.PI * 2;
          mPts.push(Math.cos(a) * mSpec.orbitRadiusScene, 0, Math.sin(a) * mSpec.orbitRadiusScene);
        }
        const mOrbitGeo = new THREE.BufferGeometry();
        mOrbitGeo.setAttribute('position', new THREE.Float32BufferAttribute(mPts, 3));
        const mOrbitLine = new THREE.LineLoop(
          mOrbitGeo,
          new THREE.LineBasicMaterial({
            color: '#94A3B8',
            transparent: true,
            opacity: 0.2,
          }),
        );
        pivot.add(mOrbitLine);

        rootGroup.add(pivot);
        moons.push({
          pivot,
          mesh: moonMesh,
          periodDays: mSpec.orbitalPeriodDays,
          initialAngleRad: mSpec.initialAngleRad,
        });
      }
    }

    // Part 7: Invisible padded raycast proxy for effortless picking
    const proxyMat = new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: 0,
      depthWrite: false,
      colorWrite: false,
    });
    const rayProxy = new THREE.Mesh(this.sharedProxyGeo, proxyMat);
    rayProxy.scale.setScalar(Math.max(1.6, spec.sceneRadius * 1.8));
    rayProxy.userData.bodyId = spec.id;
    rootGroup.add(rayProxy);

    // Keplerian 3D Orbit LineLoop
    const orbitGeo = this.createOrbitBufferGeometry(spec, scale);
    const orbitMaterial = new THREE.LineBasicMaterial({
      color: spec.accentColor,
      transparent: true,
      opacity: 0.34,
    });
    const orbitLine = new THREE.LineLoop(orbitGeo, orbitMaterial);
    orbitLine.visible = this.displayOptions.showOrbits;

    // Directional fading Orbital History Trail (pre-allocated Float32Array, zero GC per frame)
    const trailVertexCount = TRAIL_SEGMENTS + 1;
    const trailPositions = new Float32Array(trailVertexCount * 3);
    const trailProgress = new Float32Array(trailVertexCount);
    for (let i = 0; i < trailVertexCount; i++) {
      trailProgress[i] = i / TRAIL_SEGMENTS;
    }
    const trailGeo = new THREE.BufferGeometry();
    const trailPositionAttr = new THREE.BufferAttribute(trailPositions, 3);
    trailPositionAttr.setUsage(THREE.DynamicDrawUsage);
    trailGeo.setAttribute('position', trailPositionAttr);
    trailGeo.setAttribute('aProgress', new THREE.BufferAttribute(trailProgress, 1));
    const trailMaterial = createOrbitalTrailMaterial(
      spec.accentColor,
      computeTrailFadeExponent(this.displayOptions.trailFadeDurationSec),
      0.9,
    );
    const trailLine = new THREE.Line(trailGeo, trailMaterial);
    trailLine.frustumCulled = false;
    trailLine.renderOrder = 2;
    trailLine.visible = this.displayOptions.showTrails;

    const initialState = computeOrbitalState(
      spec.elements,
      this.simDays,
      this.system.star.massSolar,
      scale,
    );

    return {
      spec,
      rootGroup,
      axialGroup,
      surfaceMesh,
      cloudMesh,
      axisPin,
      reticleGroup,
      reticleMaterial,
      orbitLine,
      orbitMaterial,
      trailLine,
      trailMaterial,
      trailPositionAttr,
      trailPositions,
      rayProxy,
      moons,
      lastState: initialState,
    };
  }

  private createOrbitBufferGeometry(spec: PlanetSpec, scale: RadialScaleConfig): THREE.BufferGeometry {
    const pts = sampleOrbitCurvePoints(spec.elements, scale, 160);
    const arr = new Float32Array(pts.length * 3);
    for (let i = 0; i < pts.length; i++) {
      arr[i * 3] = pts[i].x;
      arr[i * 3 + 1] = pts[i].y;
      arr[i * 3 + 2] = pts[i].z;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(arr, 3));
    return geo;
  }

  private buildAsteroidBelt(belt: NonNullable<StarSystemSpec['belt']>, scale: RadialScaleConfig): void {
    if (this.asteroidBeltMesh) {
      this.systemGroup.remove(this.asteroidBeltMesh);
      this.asteroidBeltMesh.geometry.dispose();
      (this.asteroidBeltMesh.material as THREE.Material).dispose();
      this.asteroidBeltMesh = null;
    }

    const rInner = mapAuToSceneRadius(belt.innerAu, scale);
    const rOuter = mapAuToSceneRadius(belt.outerAu, scale);

    // Sculpted rocky asteroid geometry
    const rockGeo = new THREE.IcosahedronGeometry(0.16, 0);
    const posAttr = rockGeo.attributes.position;
    for (let i = 0; i < posAttr.count; i++) {
      const vx = posAttr.getX(i);
      const vy = posAttr.getY(i);
      const vz = posAttr.getZ(i);
      const deform = 0.78 + ((Math.sin(vx * 19 + vy * 13 + vz * 17) * 0.5 + 0.5) * 0.42);
      posAttr.setXYZ(i, vx * deform, vy * deform * 0.78, vz * deform);
    }
    rockGeo.computeVertexNormals();

    const rockMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.9,
      metalness: 0.14,
    });

    const inst = new THREE.InstancedMesh(rockGeo, rockMat, belt.count);
    const c1 = new THREE.Color(belt.colorBase);
    const c2 = new THREE.Color(belt.colorAlt);

    let seed = 424242;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    for (let i = 0; i < belt.count; i++) {
      const angle = rand() * Math.PI * 2;
      const radius = rInner + Math.pow(rand(), 0.92) * (rOuter - rInner);
      const y = (rand() - 0.5) * 2 * belt.verticalSpread;

      _scratchPos.set(Math.cos(angle) * radius, y, Math.sin(angle) * radius);
      _scratchEuler.set(rand() * Math.PI, rand() * Math.PI, rand() * Math.PI);
      _scratchQuat.setFromEuler(_scratchEuler);
      const s = 0.55 + rand() * 1.15;
      _scratchScale.set(s, s * (0.75 + rand() * 0.4), s);
      _scratchMat4.compose(_scratchPos, _scratchQuat, _scratchScale);
      inst.setMatrixAt(i, _scratchMat4);

      _scratchColor.lerpColors(c1, c2, rand());
      inst.setColorAt(i, _scratchColor);
    }

    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    inst.computeBoundingSphere();
    inst.frustumCulled = false;

    this.asteroidBeltMesh = inst;
    this.systemGroup.add(inst);
  }

  private updateOrbitalPositions(dtSec: number): void {
    const scale = this.getActiveScaleConfig();
    const starMass = this.system.star.massSolar;

    // Remember focused body's previous world position for delta-tracking
    if (this.focusedBodyId) {
      const focusedPlanet = this.planets.find((p) => p.spec.id === this.focusedBodyId);
      if (focusedPlanet) {
        _scratchPrevFocusPos.copy(focusedPlanet.rootGroup.position);
        this.hasPrevFocusPos = true;
      } else {
        this.hasPrevFocusPos = false;
      }
    } else {
      this.hasPrevFocusPos = false;
    }

    for (const p of this.planets) {
      const state = computeOrbitalState(p.spec.elements, this.simDays, starMass, scale);
      p.lastState = state;
      p.rootGroup.position.set(state.scenePos.x, state.scenePos.y, state.scenePos.z);

      // Axial spin (tidally locked worlds keep sub-stellar face toward star)
      if (p.spec.tidallyLocked) {
        p.surfaceMesh.rotation.y = Math.atan2(-state.scenePos.x, -state.scenePos.z);
      } else {
        const spinSign = p.spec.rotationPeriodHours >= 0 ? 1 : -1;
        const spinRate = Math.min(2.4, Math.max(0.18, 12 / Math.abs(p.spec.rotationPeriodHours)));
        p.surfaceMesh.rotation.y += spinSign * spinRate * dtSec * (this.isPlaying ? 1 : 0.15);
      }

      if (p.cloudMesh) {
        p.cloudMesh.rotation.y = p.surfaceMesh.rotation.y * 1.18 + this.elapsedClockSec * 0.04;
      }

      // Advance moons
      for (const m of p.moons) {
        const angle = m.initialAngleRad + (this.simDays / m.periodDays) * Math.PI * 2;
        m.pivot.rotation.y = -angle;
      }

      // Highlight focused or hovered orbit, history trail, reticle & polar axis pin
      const isFocused = this.focusedBodyId === p.spec.id;
      const isHovered = this.hoveredBodyId === p.spec.id;
      const trailsOn = this.displayOptions.showTrails;
      p.reticleGroup.visible = isFocused || isHovered;
      p.axisPin.visible = isFocused || isHovered;
      if (isFocused) {
        p.orbitMaterial.opacity = trailsOn ? 0.56 : 0.92;
        p.reticleMaterial.opacity = 0.82;
        p.reticleMaterial.emissiveIntensity = 0.6;
      } else if (isHovered) {
        p.orbitMaterial.opacity = trailsOn ? 0.48 : 0.68;
        p.reticleMaterial.opacity = 0.52;
        p.reticleMaterial.emissiveIntensity = 0.4;
      } else {
        p.orbitMaterial.opacity = this.focusedBodyId
          ? trailsOn
            ? 0.13
            : 0.18
          : trailsOn
            ? 0.2
            : 0.34;
      }

      // Update analytical Keplerian orbital history wake behind the planet's motion
      if (trailsOn) {
        const dirSign: 1 | -1 = this.daysPerSec < 0 ? -1 : 1;
        const sampleTimes = computeTrailSampleTimes(
          this.simDays,
          p.spec.elements.orbitalPeriodDays,
          this.displayOptions.trailLengthDeg,
          dirSign,
          TRAIL_SEGMENTS,
        );
        const posArr = p.trailPositions;
        for (let i = 0; i < sampleTimes.length; i++) {
          const sample =
            i === sampleTimes.length - 1
              ? state
              : computeOrbitalState(p.spec.elements, sampleTimes[i], starMass, scale);
          posArr[i * 3] = sample.scenePos.x;
          posArr[i * 3 + 1] = sample.scenePos.y;
          posArr[i * 3 + 2] = sample.scenePos.z;
        }
        p.trailPositionAttr.needsUpdate = true;
        p.trailMaterial.uniforms.uFadePower.value = computeTrailFadeExponent(
          this.displayOptions.trailFadeDurationSec,
        );
        p.trailMaterial.uniforms.uOpacity.value = isFocused
          ? 0.98
          : isHovered
            ? 0.92
            : this.focusedBodyId
              ? 0.46
              : 0.86;
      }
    }

    // Rotate asteroid belt slowly with orbital motion
    if (this.asteroidBeltMesh && this.isPlaying) {
      this.asteroidBeltMesh.rotation.y += dtSec * Math.sign(this.daysPerSec || 1) * 0.015;
    }

    // Apply focus planet world delta to camera + controls target so orbit tracking is effortless
    if (this.focusedBodyId && this.hasPrevFocusPos) {
      const focusedPlanet = this.planets.find((p) => p.spec.id === this.focusedBodyId);
      if (focusedPlanet) {
        _scratchDelta.subVectors(focusedPlanet.rootGroup.position, _scratchPrevFocusPos);
        this.controls.target.add(_scratchDelta);
        this.camera.position.add(_scratchDelta);
      }
    }
  }

  private updateCameraTransition(dtSec: number): void {
    if (!this.isCameraTransitioning) return;

    const alpha = this.isSoftwareGl ? 0.35 : 1 - Math.exp(-5.2 * dtSec);

    if (this.focusedBodyId === this.system.star.id) {
      _scratchTarget.set(0, 0, 0);
      const dist = this.system.star.sceneRadius * 4.4 + 4;
      _scratchDesiredCam.set(dist * 0.65, dist * 0.42, dist * 0.85);
    } else if (this.focusedBodyId) {
      const p = this.planets.find((item) => item.spec.id === this.focusedBodyId);
      if (!p) {
        this.isCameraTransitioning = false;
        return;
      }
      // Approach from sunlit side oblique angle so planet phases look dramatic
      _scratchDir.copy(p.rootGroup.position);
      if (_scratchDir.lengthSq() < 1e-4) {
        _scratchDir.set(1, 0, 1);
      }
      _scratchDir.normalize();
      // Rotate approach direction 52 deg around Y to reveal crisp day/night terminator
      const angle = 0.92;
      const cosA = Math.cos(angle);
      const sinA = Math.sin(angle);
      const rx = _scratchDir.x * cosA - _scratchDir.z * sinA;
      const rz = _scratchDir.x * sinA + _scratchDir.z * cosA;

      const ringMult = p.spec.rings ? p.spec.rings.outerFactor * 0.78 : 1;
      const focusDist = Math.max(5.2, p.spec.sceneRadius * 5.2 * ringMult + 2.2);

      // Offset target downward so the focused planet and its rings frame cleanly above the bottom telemetry dock
      _scratchTarget.copy(p.rootGroup.position);
      _scratchTarget.y -= focusDist * 0.13;

      _scratchDesiredCam.set(
        p.rootGroup.position.x - rx * focusDist,
        p.rootGroup.position.y + focusDist * 0.28,
        p.rootGroup.position.z - rz * focusDist,
      );
    } else {
      _scratchTarget.set(0, 0, 0);
      _scratchDesiredCam.copy(this.overviewTargetPos);
    }

    this.controls.target.lerp(_scratchTarget, alpha);
    this.camera.position.lerp(_scratchDesiredCam, alpha);

    if (
      this.controls.target.distanceTo(_scratchTarget) < 0.08 &&
      this.camera.position.distanceTo(_scratchDesiredCam) < 0.12
    ) {
      this.controls.target.copy(_scratchTarget);
      this.camera.position.copy(_scratchDesiredCam);
      this.isCameraTransitioning = false;
    }
  }

  /**
   * Project 3D body positions directly onto label DOM buttons (zero React state churn).
   */
  private updateProjectedLabels(): void {
    const width = this.container.clientWidth;
    const height = this.container.clientHeight;
    if (width <= 0 || height <= 0) return;

    const show = this.displayOptions.showLabels;

    const updateOne = (id: string, worldPos: THREE.Vector3, yOffsetWorld: number) => {
      const el = this.labelElements.get(id);
      if (!el) return;
      if (!show) {
        el.style.opacity = '0';
        el.style.pointerEvents = 'none';
        return;
      }

      _scratchProj.copy(worldPos);
      _scratchProj.y += yOffsetWorld;
      _scratchProj.project(this.camera);

      // Clip behind camera or outside viewport bounds
      if (_scratchProj.z > 1 || _scratchProj.z < -1) {
        el.style.opacity = '0';
        el.style.pointerEvents = 'none';
        return;
      }

      const sx = (_scratchProj.x * 0.5 + 0.5) * width;
      const sy = (-_scratchProj.y * 0.5 + 0.5) * height;
      const edgePadX = width < 640 ? 52 : 44;
      const bottomPad = this.focusedBodyId ? 248 : 132;
      const inBounds = sx > edgePadX && sx < width - edgePadX && sy > 60 && sy < height - bottomPad;

      if (!inBounds) {
        el.style.opacity = '0';
        el.style.pointerEvents = 'none';
        return;
      }

      el.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) translate(-50%, -100%)`;
      el.style.opacity = this.focusedBodyId === id ? '1' : '0.86';
      el.style.pointerEvents = 'auto';
    };

    if (this.starRootGroup) {
      updateOne(this.system.star.id, this.starRootGroup.position, this.system.star.sceneRadius * 1.25);
    }
    for (const p of this.planets) {
      updateOne(p.spec.id, p.rootGroup.position, p.spec.sceneRadius * 1.35 + 0.45);
    }
  }

  private emitTelemetryNow(): void {
    const hz = computeHabitableZoneAu(
      this.system.star.luminositySolar,
      this.system.star.effectiveTempK,
    );

    let focusedTelemetry: LiveBodyTelemetry | null = null;
    if (this.focusedBodyId === this.system.star.id) {
      focusedTelemetry = {
        id: this.system.star.id,
        isStar: true,
        name: this.system.star.name,
        radiusAu: 0,
        velocityKmS: 0,
        trueAnomalyDeg: 0,
        meanAnomalyDeg: 0,
        orbitalPhase: 0,
      };
    } else if (this.focusedBodyId) {
      const p = this.planets.find((item) => item.spec.id === this.focusedBodyId);
      if (p) {
        focusedTelemetry = {
          id: p.spec.id,
          isStar: false,
          name: p.spec.name,
          radiusAu: p.lastState.radiusAu,
          velocityKmS: p.lastState.velocityKmS,
          trueAnomalyDeg: p.lastState.trueAnomalyDeg,
          meanAnomalyDeg: p.lastState.meanAnomalyDeg,
          orbitalPhase: p.lastState.orbitalPhase,
          habitability: classifyHabitability(p.spec.elements.semiMajorAxisAu, hz),
        };
      }
    }

    this.callbacks.onTelemetryTick({
      simDays: this.simDays,
      focusedTelemetry,
      habitableZone: hz,
    });
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (typeof gl.fenceSync === 'function') {
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (this.disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          this.frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          this.frameId = window.setTimeout(cb, 80);
        }
      };
      this.frameId = window.setTimeout(poll, 5);
    } else {
      this.frameId = window.setTimeout(cb, 90);
    }
  }

  private tick = (): void => {
    if (this.disposed) return;

    const now = performance.now();
    const dtSec = Math.min(0.1, Math.max(0.001, (now - this.lastFrameTs) / 1000));
    this.lastFrameTs = now;
    this.elapsedClockSec += dtSec;

    if (this.isPlaying) {
      this.simDays += this.daysPerSec * dtSec;
    }

    if (this.starPhotosphereMat) {
      this.starPhotosphereMat.uniforms.uTime.value = this.elapsedClockSec;
    }

    this.updateOrbitalPositions(dtSec);
    this.updateCameraTransition(dtSec);
    this.controls.update();
    if (!this.isSoftwareGl && this.composer && this.displayOptions.bloomEnabled) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
    this.updateProjectedLabels();

    // Throttle React telemetry HUD updates to ~8 Hz
    if (now - this.lastTelemetryEmitTs >= 125) {
      this.lastTelemetryEmitTs = now;
      this.emitTelemetryNow();
    }

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  private bindEvents(): void {
    window.addEventListener('resize', this.handleResize);
    const canvas = this.renderer.domElement;
    canvas.addEventListener('pointerdown', this.handlePointerDown);
    canvas.addEventListener('pointerup', this.handlePointerUp);
    canvas.addEventListener('pointermove', this.handlePointerMove);
    canvas.addEventListener('webglcontextlost', this.handleContextLost);
  }

  private handleResize = (): void => {
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2),
    );
    if (this.composer) {
      this.composer.setSize(width, height);
    }
    if (this.bloomPass) {
      this.bloomPass.resolution.set(width, height);
    }
  };

  private handleContextLost = (event: Event): void => {
    event.preventDefault();
    this.callbacks.onWebGLContextLost?.();
  };

  private handlePointerDown = (e: PointerEvent): void => {
    this.pointerDownPos = { x: e.clientX, y: e.clientY };
  };

  private handlePointerUp = (e: PointerEvent): void => {
    const dist = Math.hypot(
      e.clientX - this.pointerDownPos.x,
      e.clientY - this.pointerDownPos.y,
    );
    // Ignore orbit drags
    if (dist > 6) return;

    const hitId = this.raycastBody(e.clientX, e.clientY);
    if (hitId) {
      this.focusBody(hitId);
      this.callbacks.onSelectBody(hitId);
    }
  };

  private handlePointerMove = (e: PointerEvent): void => {
    const now = performance.now();
    if (now - this.lastHoverRaycastTs < 60) return;
    this.lastHoverRaycastTs = now;

    const hitId = this.raycastBody(e.clientX, e.clientY);
    this.hoveredBodyId = hitId;
    this.renderer.domElement.style.cursor = hitId ? 'pointer' : 'grab';
  };

  private raycastBody(clientX: number, clientY: number): string | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    const hits = this.raycaster.intersectObjects(this.raycastTargets, false);
    if (hits.length > 0) {
      const id = hits[0].object.userData.bodyId;
      return typeof id === 'string' ? id : null;
    }
    return null;
  }

  // --- Public Control API ---

  public setSystem(nextSystem: StarSystemSpec, initialFocusBodyId: string | null = null): void {
    this.focusedBodyId = initialFocusBodyId;
    this.hoveredBodyId = null;
    this.hasPrevFocusPos = false;
    this.simDays = 0;
    this.daysPerSec = nextSystem.defaultDaysPerSec;
    this.buildStarSystem(nextSystem);
    this.isCameraTransitioning = true;
    this.emitTelemetryNow();
  }

  public focusBody(bodyId: string | null): void {
    this.focusedBodyId = bodyId;
    this.hasPrevFocusPos = false;
    this.isCameraTransitioning = true;
    this.emitTelemetryNow();
  }

  public setPlaying(playing: boolean): void {
    this.isPlaying = playing;
    this.emitTelemetryNow();
  }

  public setDaysPerSec(daysPerSec: number): void {
    const prevSign = this.daysPerSec < 0 ? -1 : 1;
    const nextSign = daysPerSec < 0 ? -1 : 1;
    this.daysPerSec = daysPerSec;
    if (!this.isPlaying && this.displayOptions.showTrails && prevSign !== nextSign) {
      this.updateOrbitalPositions(0);
    }
  }

  public setSimDays(days: number): void {
    this.simDays = days;
    this.hasPrevFocusPos = false;
    this.updateOrbitalPositions(0);
    if (this.focusedBodyId) {
      this.isCameraTransitioning = true;
    }
    this.emitTelemetryNow();
  }

  public resetEpoch(): void {
    this.setSimDays(0);
  }

  public setDisplayOptions(next: Partial<EngineDisplayOptions>): void {
    const scaleChanged = next.wideScale !== undefined && next.wideScale !== this.displayOptions.wideScale;
    const trailsChanged =
      next.showTrails !== undefined ||
      next.trailLengthDeg !== undefined ||
      next.trailFadeDurationSec !== undefined;
    this.displayOptions = { ...this.displayOptions, ...next };

    if (scaleChanged) {
      const scale = this.getActiveScaleConfig();
      // Rebuild orbits, habitable zone, and asteroid belt for the new radial scale
      for (const p of this.planets) {
        p.orbitLine.geometry.dispose();
        p.orbitLine.geometry = this.createOrbitBufferGeometry(p.spec, scale);
      }
      this.buildHabitableZoneMesh(scale);
      if (this.system.belt) {
        this.buildAsteroidBelt(this.system.belt, scale);
      }
      this.updateOrbitalPositions(0);
    } else if (trailsChanged) {
      this.updateOrbitalPositions(0);
    }

    this.syncDisplayOptions();
  }

  private syncDisplayOptions(): void {
    for (const p of this.planets) {
      p.orbitLine.visible = this.displayOptions.showOrbits;
      p.trailLine.visible = this.displayOptions.showTrails;
    }
    if (this.habitableZoneMesh) {
      this.habitableZoneMesh.visible = this.displayOptions.showHabitableZone;
    }
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);

    window.removeEventListener('resize', this.handleResize);
    const canvas = this.renderer.domElement;
    canvas.removeEventListener('pointerdown', this.handlePointerDown);
    canvas.removeEventListener('pointerup', this.handlePointerUp);
    canvas.removeEventListener('pointermove', this.handlePointerMove);
    canvas.removeEventListener('webglcontextlost', this.handleContextLost);

    this.clearSystemGroup();
    this.sharedSphereGeo.dispose();
    this.sharedMoonGeo.dispose();
    this.sharedProxyGeo.dispose();
    this.starfieldPoints.geometry.dispose();
    (this.starfieldPoints.material as THREE.Material).dispose();
    this.envRT.dispose();
    this.bloomPass?.dispose();
    this.bloomRenderTarget?.dispose();
    this.composer?.dispose();
    this.controls.dispose();
    this.renderer.dispose();
    if (canvas.parentElement === this.container) {
      this.container.removeChild(canvas);
    }
  }
}
