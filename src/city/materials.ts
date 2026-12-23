import { CanvasTexture, DoubleSide, MeshLambertMaterial, RepeatWrapping } from 'three'
import type { DataArrayTexture, MeshLambertMaterialParameters } from 'three'

/** One material for the whole street: building colour underneath, painted detail on top. */
export function cityMaterial(facades: DataArrayTexture, options: MeshLambertMaterialParameters = {}) {
  const material = new MeshLambertMaterial({ vertexColors: true, ...options })
  material.onBeforeCompile = (shader) => {
    shader.uniforms.facades = { value: facades }
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float layer;\nvarying vec3 vFacade;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\nvFacade = vec3(uv, layer);')
      // Colours are stored as square roots to keep dark tones smooth in 8 bits.
      .replace('#include <color_vertex>', `
        vColor.rgb = color.rgb * color.rgb;
        #ifdef USE_INSTANCING_COLOR
          vColor.rgb *= instanceColor.rgb;
        #endif`)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nprecision highp sampler2DArray;\nuniform sampler2DArray facades;\nvarying vec3 vFacade;')
      .replace('#include <color_fragment>', `
        vec4 detail = texture(facades, vec3(vFacade.xy, floor(vFacade.z + 0.5)));
        diffuseColor.rgb = mix(vColor.rgb, detail.rgb, detail.a);`)
  }
  material.customProgramCacheKey = () => 'city'
  return material
}

/** Cast-iron balcony railings and trim, cut out of flat panels. */
export function laceMaterial() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 128
  const c = canvas.getContext('2d')!
  c.strokeStyle = '#fff'
  c.lineWidth = 7
  c.strokeRect(0, 6, 128, 116)
  for (let x = 16; x < 128; x += 32) {
    c.beginPath(); c.moveTo(x, 0); c.lineTo(x, 128); c.stroke()
    c.beginPath(); c.arc(x + 16, 40, 11, 0, 7); c.stroke()
    c.beginPath(); c.arc(x + 16, 86, 11, 0, 7); c.stroke()
  }
  const map = new CanvasTexture(canvas)
  map.wrapS = map.wrapT = RepeatWrapping
  map.anisotropy = 4
  return new MeshLambertMaterial({ map, alphaTest: 0.35, side: DoubleSide, color: '#f3efe6' })
}
