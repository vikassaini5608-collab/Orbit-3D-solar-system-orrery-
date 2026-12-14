import * as THREE from 'three';

/**
 * Animated procedural stellar photosphere shader with boiling convection cells,
 * magnetic sunspot darkening, and physical limb darkening.
 */
export function createStarPhotosphereMaterial(
  coreHex: string,
  coronaHex: string,
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uCoreColor: { value: new THREE.Color(coreHex) },
      uCoronaColor: { value: new THREE.Color(coronaHex) },
    },
    vertexShader: /* glsl */ `
      varying vec3 vNormal;
      varying vec3 vObjPos;
      varying vec3 vViewDir;

      void main() {
        vObjPos = normalize(position);
        vNormal = normalize(normalMatrix * normal);
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uCoreColor;
      uniform vec3 uCoronaColor;

      varying vec3 vNormal;
      varying vec3 vObjPos;
      varying vec3 vViewDir;

      float hash(vec3 p) {
        p = fract(p * 0.3183099 + 0.1);
        p *= 17.0;
        return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
      }

      float noise3D(vec3 x) {
        vec3 i = floor(x);
        vec3 f = fract(x);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(
            mix(hash(i + vec3(0, 0, 0)), hash(i + vec3(1, 0, 0)), f.x),
            mix(hash(i + vec3(0, 1, 0)), hash(i + vec3(1, 1, 0)), f.x),
            f.y
          ),
          mix(
            mix(hash(i + vec3(0, 0, 1)), hash(i + vec3(1, 0, 1)), f.x),
            mix(hash(i + vec3(0, 1, 1)), hash(i + vec3(1, 1, 1)), f.x),
            f.y
          ),
          f.z
        );
      }

      float fbm(vec3 p) {
        float val = 0.0;
        float amp = 0.52;
        for (int i = 0; i < 4; i++) {
          val += amp * noise3D(p);
          p = p * 2.07 + vec3(13.1, 7.7, 19.3);
          amp *= 0.5;
        }
        return val;
      }

      void main() {
        float t = uTime * 0.18;
        vec3 p = vObjPos * 4.2;
        float n1 = fbm(p + vec3(t, -t * 0.6, t * 0.4));
        float n2 = fbm(p * 2.1 - vec3(t * 0.8, t * 0.5, -t * 0.7) + n1 * 1.4);
        float granulation = clamp(n1 * 0.55 + n2 * 0.65, 0.0, 1.0);

        float ndotv = clamp(dot(normalize(vNormal), normalize(vViewDir)), 0.0, 1.0);
        float limb = pow(ndotv, 0.52);

        vec3 darkSpotColor = uCoronaColor * 0.42;
        vec3 midColor = mix(uCoronaColor, uCoreColor, smoothstep(0.28, 0.78, granulation));
        vec3 surface = mix(darkSpotColor, midColor, smoothstep(0.18, 0.42, granulation));

        // Limb darkening & HDR incandescent core so UnrealBloomPass catches the star cleanly
        vec3 finalColor = mix(uCoronaColor * 1.45, surface * 1.65, limb);
        gl_FragColor = vec4(finalColor, 1.0);
      }
    `,
  });
}

/**
 * View-angle Fresnel atmospheric scattering shell for planets and stellar chromosphere.
 */
export function createFresnelHaloMaterial(
  colorHex: string,
  opacity = 0.36,
  power = 3.0,
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(colorHex) },
      uOpacity: { value: opacity },
      uPower: { value: power },
    },
    vertexShader: /* glsl */ `
      varying vec3 vNormal;
      varying vec3 vViewDir;

      void main() {
        vNormal = normalize(normalMatrix * normal);
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uOpacity;
      uniform float uPower;

      varying vec3 vNormal;
      varying vec3 vViewDir;

      void main() {
        float ndotv = clamp(dot(normalize(vNormal), normalize(vViewDir)), 0.0, 1.0);
        float rim = pow(1.0 - ndotv, uPower);
        gl_FragColor = vec4(uColor * 1.35, rim * uOpacity);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.FrontSide,
  });
}

/**
 * Sunlit Rayleigh atmospheric glow halo for Earth-like and temperate ocean worlds.
 * Computes world-space incidence against the host star at (0,0,0) so the day-side limb
 * blooms with crisp cyan-blue scattering while tapering smoothly across the night terminator.
 */
export function createAtmosphericGlowMaterial(
  colorHex: string,
  intensity = 1.25,
  outerShell = false,
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(colorHex) },
      uIntensity: { value: intensity },
      uStarPos: { value: new THREE.Vector3(0, 0, 0) },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldNormal;
      varying vec3 vWorldPos;

      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldPos = worldPos.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uIntensity;
      uniform vec3 uStarPos;

      varying vec3 vWorldNormal;
      varying vec3 vWorldPos;

      void main() {
        vec3 N = normalize(vWorldNormal);
        vec3 V = normalize(cameraPosition - vWorldPos);
        vec3 L = normalize(uStarPos - vWorldPos);

        float sunFacing = smoothstep(-0.32, 0.72, dot(N, L));
        float dayBias = mix(0.24, 1.0, sunFacing);

        ${
          outerShell
            ? `
        // BackSide exosphere aura: strongest right outside the planetary limb
        float ndotv = clamp(dot(-N, V), 0.0, 1.0);
        float rim = pow(ndotv, 2.35) * (1.0 - smoothstep(0.68, 1.0, ndotv));
        vec3 glowCol = uColor * (1.35 * uIntensity);
        float alpha = clamp(rim * dayBias * 0.85, 0.0, 0.92);
        gl_FragColor = vec4(glowCol, alpha);
        `
            : `
        // FrontSide Rayleigh limb scatter
        float ndotv = clamp(dot(N, V), 0.0, 1.0);
        float rim = pow(1.0 - ndotv, 2.65);
        vec3 glowCol = mix(uColor, vec3(0.82, 0.95, 1.0), rim * 0.45) * (1.45 * uIntensity);
        float alpha = clamp(rim * dayBias * 0.78, 0.0, 0.9);
        gl_FragColor = vec4(glowCol, alpha);
        `
        }
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: outerShell ? THREE.BackSide : THREE.FrontSide,
  });
}

/**
 * Translucent Goldilocks Habitable Zone annular ring shader with conservative core
 * and optimistic outer edge feathering.
 */
export function createHabitableZoneMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColorConservative: { value: new THREE.Color('#22D3EE') },
      uColorOptimistic: { value: new THREE.Color('#10B981') },
      uInnerConservativeNorm: { value: 0.2 },
      uOuterConservativeNorm: { value: 0.8 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColorConservative;
      uniform vec3 uColorOptimistic;
      uniform float uInnerConservativeNorm;
      uniform float uOuterConservativeNorm;

      varying vec2 vUv;

      void main() {
        // Radial parameter mapped from [0, 1] along vUv.x
        float r = vUv.x;
        float edgeFade = smoothstep(0.0, 0.08, r) * (1.0 - smoothstep(0.92, 1.0, r));
        float inCons = smoothstep(uInnerConservativeNorm - 0.04, uInnerConservativeNorm + 0.04, r)
                     * (1.0 - smoothstep(uOuterConservativeNorm - 0.04, uOuterConservativeNorm + 0.04, r));

        vec3 col = mix(uColorOptimistic, uColorConservative, inCons);
        float alpha = mix(0.075, 0.165, inCons) * edgeFade;

        // Subtle boundary hairline ticks
        float innerLine = 1.0 - smoothstep(0.0, 0.015, abs(r - uInnerConservativeNorm));
        float outerLine = 1.0 - smoothstep(0.0, 0.015, abs(r - uOuterConservativeNorm));
        alpha += (innerLine + outerLine) * 0.22;

        gl_FragColor = vec4(col, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
}

/**
 * Luminous directional orbital history trail shader using per-vertex `aProgress`
 * (0.0 at oldest tail -> 1.0 at planet head) and configurable exponential fade decay.
 */
export function createOrbitalTrailMaterial(
  colorHex: string,
  fadePower = 1.75,
  opacity = 0.88,
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(colorHex) },
      uFadePower: { value: fadePower },
      uOpacity: { value: opacity },
    },
    vertexShader: /* glsl */ `
      attribute float aProgress;
      varying float vProgress;

      void main() {
        vProgress = aProgress;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uFadePower;
      uniform float uOpacity;
      varying float vProgress;

      void main() {
        float p = clamp(vProgress, 0.0, 1.0);
        float tailSoft = smoothstep(0.0, 0.1, p);
        float fade = pow(p, uFadePower) * tailSoft;
        vec3 leadTint = mix(uColor, vec3(1.0, 0.97, 0.9), pow(p, 4.5) * 0.48);
        vec3 col = leadTint * (1.15 + p * 0.45);
        gl_FragColor = vec4(col, fade * uOpacity);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
}

