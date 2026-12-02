export function novoCanvas(w, h) {
  const c = document.createElement('canvas')
  c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h))
  return c
}

export function carregarImagem(src) {
  return new Promise((res, rej) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => res(img)
    img.onerror = () => rej(new Error('Não consegui abrir a imagem.'))
    img.src = src
  })
}

// Copia para um canvas com no máximo `max` px no lado maior
export function reduzir(img, max) {
  const w = img.naturalWidth || img.width, h = img.naturalHeight || img.height
  const k = Math.min(1, max / Math.max(w, h))
  const c = novoCanvas(w * k, h * k)
  const ctx = c.getContext('2d')
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(img, 0, 0, c.width, c.height)
  return c
}

// SVG sem width/height não tem tamanho no Safari/Firefox: usa o viewBox
function svgComTamanho(texto, alvo) {
  const doc = new DOMParser().parseFromString(texto, 'image/svg+xml')
  const svg = doc.documentElement
  if (!svg || svg.nodeName.toLowerCase() !== 'svg') throw new Error('SVG inválido.')
  const vb = (svg.getAttribute('viewBox') || '').split(/[\s,]+/).map(Number)
  let w = parseFloat(svg.getAttribute('width')), h = parseFloat(svg.getAttribute('height'))
  if (!(w > 0 && h > 0)) {
    if (vb.length === 4 && vb[2] > 0 && vb[3] > 0) { w = vb[2]; h = vb[3] } else { w = h = alvo }
  }
  const k = alvo / Math.max(w, h)
  svg.setAttribute('width', w * k); svg.setAttribute('height', h * k)
  if (!svg.getAttribute('viewBox')) svg.setAttribute('viewBox', '0 0 ' + w + ' ' + h)
  return new XMLSerializer().serializeToString(svg)
}

// Lê PNG, JPG ou SVG escolhido pelo usuário e devolve um canvas
export async function lerArquivoImagem(file, max = 1600) {
  const ehSvg = file.type === 'image/svg+xml' || /\.svg$/i.test(file.name)
  const url = ehSvg
    ? URL.createObjectURL(new Blob([svgComTamanho(await file.text(), max)], { type: 'image/svg+xml' }))
    : URL.createObjectURL(file)
  try {
    return reduzir(await carregarImagem(url), max)
  } finally {
    URL.revokeObjectURL(url)
  }
}

// "Remover fundo branco" simples: pixels quase brancos ficam transparentes, com borda suave
export function removerFundoBranco(src, limiar = 238, faixa = 30) {
  const c = novoCanvas(src.width, src.height)
  const ctx = c.getContext('2d')
  ctx.drawImage(src, 0, 0)
  const d = ctx.getImageData(0, 0, c.width, c.height)
  const p = d.data
  for (let i = 0; i < p.length; i += 4) {
    const m = Math.min(p[i], p[i + 1], p[i + 2])
    if (m >= limiar) p[i + 3] = 0
    else if (m > limiar - faixa) p[i + 3] = Math.round(p[i + 3] * (limiar - m) / faixa)
  }
  ctx.putImageData(d, 0, 0)
  return c
}

// Pinta toda a logo de uma cor só, mantendo a transparência
export function recolorir(src, rgb) {
  const c = novoCanvas(src.width, src.height)
  const ctx = c.getContext('2d')
  ctx.drawImage(src, 0, 0)
  ctx.globalCompositeOperation = 'source-in'
  ctx.fillStyle = 'rgb(' + rgb.join(',') + ')'
  ctx.fillRect(0, 0, c.width, c.height)
  return c
}

// Corta as bordas transparentes (para a logo ocupar a área de verdade)
export function aparar(src) {
  const ctx = src.getContext('2d')
  const { data, width, height } = ctx.getImageData(0, 0, src.width, src.height)
  let x0 = width, y0 = height, x1 = -1, y1 = -1
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (data[(y * width + x) * 4 + 3] > 12) {
        if (x < x0) x0 = x; if (x > x1) x1 = x
        if (y < y0) y0 = y; if (y > y1) y1 = y
      }
    }
  }
  if (x1 < 0) return src
  const c = novoCanvas(x1 - x0 + 1, y1 - y0 + 1)
  c.getContext('2d').drawImage(src, -x0, -y0)
  return c
}

export function baixarCanvas(canvas, nome, tipo = 'image/png', qualidade = 0.92) {
  return new Promise(res => {
    canvas.toBlob(blob => {
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url; a.download = nome
      document.body.appendChild(a); a.click(); a.remove()
      setTimeout(() => URL.revokeObjectURL(url), 4000)
      res()
    }, tipo, qualidade)
  })
}

export function nomeSeguro(s) {
  return (s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9]+/g, '_').replace(/^_|_$/g, '') || 'simulacao'
}
