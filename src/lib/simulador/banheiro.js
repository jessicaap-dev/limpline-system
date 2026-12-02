import { desenharNoQuad } from './perspectiva'
import { novoCanvas } from './imagem'

// Cada aparelho na foto: centro (cx, cy) e largura w em px da foto, giro rot (rad)
// e os 4 cantos em coordenadas locais (unidade = w), que permitem a perspectiva.
export function cantosPadrao(aspecto) {
  const a = aspecto / 2
  return [{ x: -0.5, y: -a }, { x: 0.5, y: -a }, { x: 0.5, y: a }, { x: -0.5, y: a }]
}

export function quadDoItem(it) {
  const c = Math.cos(it.rot), s = Math.sin(it.rot)
  return it.cantos.map(p => ({ x: it.cx + (p.x * c - p.y * s) * it.w, y: it.cy + (p.x * s + p.y * c) * it.w }))
}

// Ponto da foto -> coordenada local do item (inverso de quadDoItem)
export function paraLocal(it, x, y) {
  const c = Math.cos(it.rot), s = Math.sin(it.rot)
  const dx = (x - it.cx) / it.w, dy = (y - it.cy) / it.w
  return { x: dx * c + dy * s, y: -dx * s + dy * c }
}

// Brilho (-1..1) e contraste (-1..1) feitos pixel a pixel (ctx.filter não funciona no Safari)
export function ajustarLuz(src, brilho = 0, contraste = 0) {
  if (!brilho && !contraste) return src
  const c = novoCanvas(src.width, src.height)
  const ctx = c.getContext('2d')
  ctx.drawImage(src, 0, 0)
  const d = ctx.getImageData(0, 0, c.width, c.height)
  const p = d.data
  const k = contraste >= 0 ? 1 + contraste * 1.5 : 1 + contraste * 0.9
  const b = brilho * 110
  for (let i = 0; i < p.length; i += 4) {
    if (!p[i + 3]) continue
    for (let j = 0; j < 3; j++) {
      const v = (p[i + j] - 128) * k + 128 + b
      p[i + j] = v < 0 ? 0 : v > 255 ? 255 : v
    }
  }
  ctx.putImageData(d, 0, 0)
  return c
}

// Desenha a foto e os aparelhos. fontes[id do item] = canvas do aparelho já com logo e luz.
// escala < 1 serve para a prévia rápida; malha menor enquanto arrasta.
export function renderCena(foto, itens, fontes, { escala = 1, malha = 14 } = {}) {
  const W = foto.width * escala, H = foto.height * escala
  const out = novoCanvas(W, H)
  const ctx = out.getContext('2d')
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(foto, 0, 0, out.width, out.height)
  itens.forEach(it => {
    const src = fontes[it.id]
    if (!src) return
    const q = quadDoItem(it).map(p => ({ x: p.x * escala, y: p.y * escala }))
    const camada = novoCanvas(W, H)
    const cc = camada.getContext('2d')
    cc.imageSmoothingQuality = 'high'
    desenharNoQuad(cc, src, src.width, src.height, q, malha)
    const sombra = it.sombra || 0
    if (sombra > 0) {
      const tam = it.w * escala
      ctx.shadowColor = 'rgba(0,0,0,' + (0.55 * sombra).toFixed(3) + ')'
      ctx.shadowBlur = tam * 0.07
      ctx.shadowOffsetX = tam * 0.025
      ctx.shadowOffsetY = tam * 0.04
    }
    ctx.drawImage(camada, 0, 0)
    ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0; ctx.shadowOffsetX = 0; ctx.shadowOffsetY = 0
  })
  return out
}

export const ehPapel = cat => /^papel_higienico/.test(cat || '')

// Regra: papel higiênico perto do vaso e nunca perto da pia.
export function avisosPapel(itens, marcas, W, H) {
  const diag = Math.hypot(W, H)
  const d = (a, b) => Math.hypot(a.x - b.cx, a.y - b.cy)
  const avisos = {}
  itens.filter(it => ehPapel(it.categoria)).forEach(it => {
    if (!marcas.vaso && !marcas.pia) { avisos[it.id] = 'Marque a pia e o vaso na foto para conferir a posição do papel higiênico.'; return }
    if (marcas.pia && (d(marcas.pia, it) < diag * 0.22 || (marcas.vaso && d(marcas.pia, it) < d(marcas.vaso, it)))) {
      avisos[it.id] = 'Papel higiênico está perto da pia. Coloque-o ao lado do vaso.'
    } else if (marcas.vaso && d(marcas.vaso, it) > diag * 0.38) {
      avisos[it.id] = 'Papel higiênico está longe do vaso. Aproxime-o do vaso.'
    } else if (!marcas.vaso) {
      avisos[it.id] = 'Marque o vaso na foto para conferir a posição do papel higiênico.'
    }
  })
  return avisos
}
