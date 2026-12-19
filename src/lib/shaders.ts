import * as Cesium from 'cesium';
import type { ShaderMode } from '../types/geoeye';

/**
 * Shaders GLSL ES 3.00 nativos para CesiumJS PostProcessStage:
 * - NVG (Visión Nocturna fósforo verde + scanlines + ruido óptico + viñeta)
 * - FLIR (Térmico Ironbow infrarrojo con realce de bordes)
 * - CRT (Radar táctico cian con líneas de barrido)
 */

const NVG_FRAGMENT_SHADER = `
uniform sampler2D colorTexture;
in vec2 v_textureCoordinates;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
}

void main() {
  vec4 color = texture(colorTexture, v_textureCoordinates);
  float lum = dot(color.rgb, vec3(0.299, 0.587, 0.114));
  // Amplificar rango oscuro para visión nocturna
  float boosted = pow(clamp(lum * 1.45, 0.0, 1.0), 0.78);

  // Grano sutil animado + líneas de barrido
  float grain = (hash(v_textureCoordinates * 520.0 + fract(czm_frameNumber * 0.017)) - 0.5) * 0.085;
  float scan = 0.93 + 0.07 * sin(v_textureCoordinates.y * 920.0);

  // Viñeta óptica de visor nocturno
  vec2 centered = v_textureCoordinates - 0.5;
  float dist = length(centered);
  float vignette = smoothstep(0.82, 0.24, dist);

  float val = clamp((boosted + grain) * scan * vignette, 0.0, 1.0);
  vec3 phosphor = vec3(val * 0.14, val * 1.05, val * 0.34);
  out_FragColor = vec4(phosphor, color.a);
}
`;

const FLIR_FRAGMENT_SHADER = `
uniform sampler2D colorTexture;
in vec2 v_textureCoordinates;

vec3 ironbow(float t) {
  t = clamp(t, 0.0, 1.0);
  vec3 c0 = vec3(0.03, 0.02, 0.11); // frío profundo
  vec3 c1 = vec3(0.32, 0.05, 0.44); // violeta térmico
  vec3 c2 = vec3(0.78, 0.12, 0.24); // rojo infrarrojo
  vec3 c3 = vec3(0.98, 0.54, 0.06); // naranja cálido
  vec3 c4 = vec3(1.00, 0.98, 0.80); // blanco incandescente
  if (t < 0.25) return mix(c0, c1, t / 0.25);
  if (t < 0.50) return mix(c1, c2, (t - 0.25) / 0.25);
  if (t < 0.78) return mix(c2, c3, (t - 0.50) / 0.28);
  return mix(c3, c4, (t - 0.78) / 0.22);
}

void main() {
  vec2 texel = vec2(1.0 / 1280.0, 1.0 / 720.0);
  vec4 c = texture(colorTexture, v_textureCoordinates);
  float lC = dot(c.rgb, vec3(0.299, 0.587, 0.114));
  float lR = dot(texture(colorTexture, v_textureCoordinates + vec2(texel.x, 0.0)).rgb, vec3(0.299, 0.587, 0.114));
  float lU = dot(texture(colorTexture, v_textureCoordinates + vec2(0.0, texel.y)).rgb, vec3(0.299, 0.587, 0.114));
  float edge = clamp((abs(lC - lR) + abs(lC - lU)) * 2.2, 0.0, 0.35);

  // Resaltar firma térmica y contrastes
  float heat = clamp(pow(lC, 0.85) * 1.15 + edge, 0.0, 1.0);
  vec3 thermal = ironbow(heat);

  // Viñeta térmica suave
  float dist = length(v_textureCoordinates - 0.5);
  thermal *= smoothstep(0.92, 0.35, dist);
  out_FragColor = vec4(thermal, c.a);
}
`;

const CRT_FRAGMENT_SHADER = `
uniform sampler2D colorTexture;
in vec2 v_textureCoordinates;

void main() {
  vec2 uv = v_textureCoordinates;
  float r = texture(colorTexture, uv + vec2(0.0012, 0.0)).r;
  float g = texture(colorTexture, uv).g;
  float b = texture(colorTexture, uv - vec2(0.0012, 0.0)).b;
  vec3 col = vec3(r * 0.72, g * 1.04, b * 1.18);

  float scan = 0.90 + 0.10 * sin(uv.y * 1050.0);
  float dist = length(uv - 0.5);
  float vig = smoothstep(0.88, 0.26, dist);

  out_FragColor = vec4(col * scan * vig, 1.0);
}
`;

export function createTacticalPostProcessStage(mode: ShaderMode): Cesium.PostProcessStage | null {
  if (mode === 'standard') return null;
  if (mode === 'nvg') {
    return new Cesium.PostProcessStage({
      name: 'geoeye_nvg_stage',
      fragmentShader: NVG_FRAGMENT_SHADER,
    });
  }
  if (mode === 'flir') {
    return new Cesium.PostProcessStage({
      name: 'geoeye_flir_stage',
      fragmentShader: FLIR_FRAGMENT_SHADER,
    });
  }
  return new Cesium.PostProcessStage({
    name: 'geoeye_crt_stage',
    fragmentShader: CRT_FRAGMENT_SHADER,
  });
}
