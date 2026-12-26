/**
 * Sunlight that comes back up off paving and across from the houses opposite. Computers follow it through the street;
 * here it is guessed from which way a surface faces, which costs a few sums and nothing to store.
 */
export const WARMTH = {
  head: /* glsl */ `
    uniform float dark;
    /** The light around a surface facing \`n\`, from what the open sky would give it and the sun that lands near it. After dark there is no sun to make up for what walls hide, so they hide less. */
    vec3 warmed(vec3 sky, vec3 n, vec3 sunlight, float high, float dark_) {
      float under = smoothstep(0.1, -0.7, n.y), wall = 1.0 - abs(n.y);
      // Skylight in a street is less blue than the sky itself: the sun's own glow and thin cloud are part of it.
      sky = mix(vec3(dot(sky, vec3(0.3, 0.6, 0.1))), sky, 0.62);
      // Red paving and tar below, cream and stone walls across.
      vec3 paving = sunlight * high * vec3(0.175, 0.128, 0.095), across = sunlight * (1.0 - 0.5 * high) * vec3(0.1, 0.092, 0.08);
      return sky * (1.0 - (0.85 * under + 0.3 * wall) * (1.0 - 0.7 * dark_)) + paving * (under * 0.58 + wall * 0.4) + across * wall * 0.6;
    }`,
  ambient: /* glsl */ `
    // The taxi has light of its own inside.
    #if NUM_DIR_LIGHTS > 0 && !defined(KOMBI)
    {
      vec3 n_ = inverseTransformDirection(normal, viewMatrix), was_ = irradiance;
      irradiance = warmed(irradiance, n_, directionalLights[0].color, max(0.0, inverseTransformDirection(directionalLights[0].direction, viewMatrix).y), dark);
      // Shiny things under a roof don't show the sky.
      radiance *= mix(1.0, 0.35, smoothstep(0.1, -0.7, n_.y));
    }
    #endif`,
}
