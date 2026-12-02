// Mapeamentos projetivos para aplicar uma imagem num quadrilátero (perspectiva), sem IA.
// Pontos sempre na ordem: superior esquerdo, superior direito, inferior direito, inferior esquerdo.

// Homografia do quadrado unitário (u, v em 0..1) para o quadrilátero q
export function homografia(q) {
  const [p0, p1, p2, p3] = q
  const dx1 = p1.x - p2.x, dx2 = p3.x - p2.x, dx3 = p0.x - p1.x + p2.x - p3.x
  const dy1 = p1.y - p2.y, dy2 = p3.y - p2.y, dy3 = p0.y - p1.y + p2.y - p3.y
  let g = 0, h = 0
  if (Math.abs(dx3) > 1e-9 || Math.abs(dy3) > 1e-9) {
    const den = dx1 * dy2 - dx2 * dy1
    g = (dx3 * dy2 - dx2 * dy3) / den
    h = (dx1 * dy3 - dx3 * dy1) / den
  }
  const a = p1.x - p0.x + g * p1.x, b = p3.x - p0.x + h * p3.x, c = p0.x
  const d = p1.y - p0.y + g * p1.y, e = p3.y - p0.y + h * p3.y, f = p0.y
  return (u, v) => {
    const w = g * u + h * v + 1
    return { x: (a * u + b * v + c) / w, y: (d * u + e * v + f) / w }
  }
}

function det3(m) {
  return m[0] * (m[4] * m[8] - m[5] * m[7]) - m[1] * (m[3] * m[8] - m[5] * m[6]) + m[2] * (m[3] * m[7] - m[4] * m[6])
}

// Afim que leva os 3 pontos s nos 3 pontos d (regra de Cramer)
function afim(s, d) {
  const M = [s[0].x, s[0].y, 1, s[1].x, s[1].y, 1, s[2].x, s[2].y, 1]
  const D = det3(M)
  const resolve = r => {
    const cx = [r[0], M[1], 1, r[1], M[4], 1, r[2], M[7], 1]
    const cy = [M[0], r[0], 1, M[3], r[1], 1, M[6], r[2], 1]
    const cz = [M[0], M[1], r[0], M[3], M[4], r[1], M[6], M[7], r[2]]
    return [det3(cx) / D, det3(cy) / D, det3(cz) / D]
  }
  const [a, c, e] = resolve([d[0].x, d[1].x, d[2].x])
  const [b, dd, f] = resolve([d[0].y, d[1].y, d[2].y])
  return [a, b, c, dd, e, f]
}

function triangulo(ctx, img, s, d) {
  // amplia o recorte ~0,6px para não aparecerem emendas entre triângulos
  const cx = (d[0].x + d[1].x + d[2].x) / 3, cy = (d[0].y + d[1].y + d[2].y) / 3
  const ex = d.map(p => {
    const vx = p.x - cx, vy = p.y - cy, l = Math.hypot(vx, vy) || 1
    return { x: p.x + vx / l * 0.6, y: p.y + vy / l * 0.6 }
  })
  ctx.save()
  ctx.beginPath()
  ctx.moveTo(ex[0].x, ex[0].y); ctx.lineTo(ex[1].x, ex[1].y); ctx.lineTo(ex[2].x, ex[2].y)
  ctx.closePath()
  ctx.clip()
  ctx.transform(...afim(s, d))
  ctx.drawImage(img, 0, 0)
  ctx.restore()
}

// Desenha img (largura sw, altura sh) dentro do quadrilátero q, com perspectiva
export function desenharNoQuad(ctx, img, sw, sh, q, n = 14) {
  const H = homografia(q)
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      const u0 = i / n, u1 = (i + 1) / n, v0 = j / n, v1 = (j + 1) / n
      const s00 = { x: u0 * sw, y: v0 * sh }, s10 = { x: u1 * sw, y: v0 * sh }
      const s11 = { x: u1 * sw, y: v1 * sh }, s01 = { x: u0 * sw, y: v1 * sh }
      const d00 = H(u0, v0), d10 = H(u1, v0), d11 = H(u1, v1), d01 = H(u0, v1)
      triangulo(ctx, img, [s00, s10, s11], [d00, d10, d11])
      triangulo(ctx, img, [s00, s11, s01], [d00, d11, d01])
    }
  }
}
