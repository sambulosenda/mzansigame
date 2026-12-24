/** Smaller copies of the pictures for phones, which show surfaces at half the size anyway. Run with `npm run city:phone`. */
import { mkdirSync, readdirSync, statSync } from 'node:fs'
import sharp from 'sharp'

const FROM = 'public/looks', TO = `${FROM}/phone`

export async function packPhone() {
  mkdirSync(TO, { recursive: true })
  for (const file of readdirSync(FROM).filter((f) => f.endsWith('.jpg'))) {
    const small = sharp(`${FROM}/${file}`), name = `${TO}/${file.replace('.jpg', '.webp')}`
    // The sky and the satellite picture are looked at directly, so they keep their size.
    if (file === 'sky.jpg' || file === 'aerial.jpg') await small.webp({ quality: 80, effort: 6 }).toFile(name)
    else await small.resize(512, 512, { kernel: 'cubic' }).webp({ quality: file.endsWith('-n.jpg') ? 84 : 80, effort: 6, smartSubsample: true }).toFile(name)
  }
  await packLight()
  console.log('phone pictures', (readdirSync(TO).reduce((sum, f) => sum + statSync(`${TO}/${f}`).size, 0) / 1048576).toFixed(1), 'MB')
}

/** Halves the picture that lights the street, averaging real brightness rather than the way it is stored. */
async function packLight() {
  const { data, info } = await sharp(`${FROM}/sky-light.png`).removeAlpha().raw().toBuffer({ resolveWithObject: true })
  const wide = info.width, high = info.height / 2, w = wide / 2, h = high / 2, out = Buffer.alloc(w * h * 2 * 3)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const sum = [0, 0, 0]
    for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
      const i = (y * 2 + b) * wide + x * 2 + a, scale = 2 ** (data[(wide * high + i) * 3] - 128) / 255 / 4
      for (let k = 0; k < 3; k++) sum[k] += data[i * 3 + k] * scale
    }
    const power = Math.ceil(Math.log2(Math.max(...sum, 1e-6))), i = y * w + x
    for (let k = 0; k < 3; k++) { out[i * 3 + k] = Math.round((sum[k] / 2 ** power) * 255); out[(w * h + i) * 3 + k] = power + 128 }
  }
  await sharp(out, { raw: { width: w, height: h * 2, channels: 3 } }).png({ compressionLevel: 9 }).toFile(`${TO}/sky-light.png`)
}

if (process.argv[1]?.endsWith('phone.ts')) await packPhone()
