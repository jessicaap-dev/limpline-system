import { desenharNoQuad, homografia } from './perspectiva'
import { novoCanvas, aparar } from './imagem'

export const CORES_LOGO = { original: null, branca: [255, 255, 255], preta: [20, 20, 20] }

export function corPadrao(eq) {
  return eq.superficie === 'escura' ? 'branca' : 'original'
}

const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y)

// Tamanho da caixa da logo (fração da área marcada): grande ocupa quase tudo;
// médio = caixa de ~8x4 cm quando a largura real do aparelho é conhecida
function caixaLogo(eq, areaW, areaH, larguraImg) {
  if (eq.tamanho_logo === 'grande') return { w: 0.9, h: 0.9 }
  if (eq.largura_real_cm > 0) {
    const pxPorCm = larguraImg / eq.largura_real_cm
    return { w: Math.min(0.95, 8 * pxPorCm / areaW), h: Math.min(0.95, 4 * pxPorCm / areaH) }
  }
  return { w: 0.6, h: 0.6 }
}

// Devolve um canvas do tamanho da foto do aparelho, com a logo aplicada.
// logos = { original, branca, preta } (canvases já aparados); ajuste = { cor, escala, dx, dy }
export function renderEquipamento(equipImg, eq, logos, ajuste = {}) {
  const W = equipImg.naturalWidth || equipImg.width, H = equipImg.naturalHeight || equipImg.height
  const out = novoCanvas(W, H)
  const ctx = out.getContext('2d')
  ctx.drawImage(equipImg, 0, 0, W, H)
  if (!logos || !eq.area_logo) return out

  const cor = ajuste.cor && ajuste.cor !== 'auto' ? ajuste.cor : corPadrao(eq)
  const logo = logos[cor] || logos.original
  const area = eq.area_logo.map(p => ({ x: p.x * W, y: p.y * H }))
  const areaW = (dist(area[0], area[1]) + dist(area[3], area[2])) / 2
  const areaH = (dist(area[0], area[3]) + dist(area[1], area[2])) / 2

  const caixa = caixaLogo(eq, areaW, areaH, W)
  const aspecto = logo.width / logo.height
  let lw = caixa.w * areaW, lh = lw / aspecto
  if (lh > caixa.h * areaH) { lh = caixa.h * areaH; lw = lh * aspecto }
  const escala = ajuste.escala || 1
  lw *= escala; lh *= escala

  const wu = lw / areaW, hv = lh / areaH
  const cu = 0.5 + (ajuste.dx || 0), cv = 0.5 + (ajuste.dy || 0)
  const Ha = homografia(area)
  const quad = [Ha(cu - wu / 2, cv - hv / 2), Ha(cu + wu / 2, cv - hv / 2), Ha(cu + wu / 2, cv + hv / 2), Ha(cu - wu / 2, cv + hv / 2)]

  const camada = novoCanvas(W, H)
  const cc = camada.getContext('2d')
  cc.imageSmoothingQuality = 'high'
  desenharNoQuad(cc, logo, logo.width, logo.height, quad)
  // a logo nunca sai do contorno do aparelho
  cc.globalCompositeOperation = 'destination-in'
  cc.drawImage(equipImg, 0, 0, W, H)

  // logo branca fica por cima (como no adesivo real); escura/original "assenta" na superfície
  ctx.globalCompositeOperation = cor === 'branca' ? 'source-over' : 'multiply'
  ctx.globalAlpha = cor === 'branca' ? 0.96 : 1
  ctx.drawImage(camada, 0, 0)
  ctx.globalCompositeOperation = 'source-over'
  ctx.globalAlpha = 1
  return out
}

export const SLIDE = { w: 1920, h: 1080, azul: '#7EA8F8', amarelo: '#FFDF63' }

// Slide no padrão usado no Canva: fundo azul, etiqueta amarela com a linha, aparelhos lado a lado
export function renderSlide(itens, titulo) {
  const c = novoCanvas(SLIDE.w, SLIDE.h)
  const ctx = c.getContext('2d')
  ctx.fillStyle = SLIDE.azul
  ctx.fillRect(0, 0, SLIDE.w, SLIDE.h)

  const texto = (titulo || '').trim().toUpperCase()
  if (texto) {
    ctx.font = '900 96px "Arial Black", "Helvetica Neue", Arial, sans-serif'
    const tw = ctx.measureText(texto).width
    const pw = Math.max(520, tw + 200), ph = 170, px = (SLIDE.w - pw) / 2, py = 40
    ctx.fillStyle = SLIDE.amarelo
    ctx.beginPath()
    ctx.moveTo(px + ph / 2, py)
    ctx.arcTo(px + pw, py, px + pw, py + ph, ph / 2)
    ctx.arcTo(px + pw, py + ph, px, py + ph, ph / 2)
    ctx.arcTo(px, py + ph, px, py, ph / 2)
    ctx.arcTo(px, py, px + pw, py, ph / 2)
    ctx.closePath()
    ctx.fill()
    ctx.fillStyle = '#111'
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
    ctx.fillText(texto, SLIDE.w / 2, py + ph / 2 + 4)
  }

  if (!itens.length) return c
  // corta a margem transparente da foto, guardando a proporção para a escala real
  itens = itens.map(it => { const t = aparar(it.canvas); return { ...it, canvas: t, fracW: t.width / it.canvas.width } })
  const topo = 280, base = SLIDE.h - 60, alturaMax = base - topo, larguraMax = SLIDE.w - 240, gap = 70
  // escala comum pela largura real (cm) quando todos têm; senão, mesma altura para todos
  const reais = itens.every(it => it.eq.largura_real_cm > 0)
  const medidas = itens.map(it => {
    const w = it.canvas.width, h = it.canvas.height
    return reais ? { w: it.eq.largura_real_cm * it.fracW, h: it.eq.largura_real_cm * it.fracW * h / w } : { w: w / h, h: 1 }
  })
  const somaW = medidas.reduce((s, m) => s + m.w, 0)
  const maxH = Math.max(...medidas.map(m => m.h))
  const k = Math.min((larguraMax - gap * (itens.length - 1)) / somaW, alturaMax * 0.92 / maxH)
  const totalW = somaW * k + gap * (itens.length - 1)
  const linhaBase = topo + (alturaMax + maxH * k) / 2
  let x = (SLIDE.w - totalW) / 2
  ctx.shadowColor = 'rgba(0,0,0,0.28)'
  ctx.shadowBlur = 36
  ctx.shadowOffsetY = 14
  itens.forEach((it, i) => {
    const w = medidas[i].w * k, h = medidas[i].h * k
    ctx.drawImage(it.canvas, x, linhaBase - h, w, h)
    x += w + gap
  })
  ctx.shadowColor = 'transparent'
  return c
}
