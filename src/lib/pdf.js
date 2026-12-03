import { jsPDF } from 'jspdf'
import { fmtBRL, pluralUnit, EMPRESA } from './config'

const AZUL = [26, 58, 107]
const AZUL_M = [46, 95, 171]
const AMARELO = [245, 196, 0]
const CINZA = [100, 100, 100]
const PRETO = [30, 30, 30]
const W = 210
const M = 18

function limpar(s) {
  if (!s) return ''
  return String(s)
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\u2026/g, '...')
}

const UNIDADES_EXT = ['', 'um', 'dois', 'três', 'quatro', 'cinco', 'seis', 'sete', 'oito', 'nove']
const DEZ_A_DEZENOVE_EXT = ['dez', 'onze', 'doze', 'treze', 'quatorze', 'quinze', 'dezesseis', 'dezessete', 'dezoito', 'dezenove']
const DEZENAS_EXT = ['', '', 'vinte', 'trinta', 'quarenta', 'cinquenta', 'sessenta', 'setenta', 'oitenta', 'noventa']
const CENTENAS_EXT = ['', 'cento', 'duzentos', 'trezentos', 'quatrocentos', 'quinhentos', 'seiscentos', 'setecentos', 'oitocentos', 'novecentos']

function tresDigitosExtenso(n) {
  if (n === 0) return ''
  if (n === 100) return 'cem'
  const partes = []
  const c = Math.floor(n / 100)
  const resto = n % 100
  if (c > 0) partes.push(CENTENAS_EXT[c])
  if (resto > 0) {
    if (partes.length) partes.push('e')
    if (resto < 10) partes.push(UNIDADES_EXT[resto])
    else if (resto < 20) partes.push(DEZ_A_DEZENOVE_EXT[resto - 10])
    else {
      const d = Math.floor(resto / 10)
      const u = resto % 10
      partes.push(DEZENAS_EXT[d])
      if (u > 0) { partes.push('e'); partes.push(UNIDADES_EXT[u]) }
    }
  }
  return partes.join(' ')
}

function inteiroPorExtenso(n) {
  if (n === 0) return 'zero'
  const milhar = Math.floor(n / 1000)
  const resto = n % 1000
  const partes = []
  if (milhar > 0) partes.push(milhar === 1 ? 'mil' : tresDigitosExtenso(milhar) + ' mil')
  if (resto > 0) {
    if (partes.length && resto < 100) partes.push('e')
    partes.push(tresDigitosExtenso(resto))
  }
  return partes.join(' ')
}

function valorPorExtenso(valor) {
  const reais = Math.floor(valor)
  const centavos = Math.round((valor - reais) * 100)
  let texto = inteiroPorExtenso(reais) + (reais === 1 ? ' real' : ' reais')
  if (centavos > 0) texto += ' e ' + inteiroPorExtenso(centavos) + (centavos === 1 ? ' centavo' : ' centavos')
  return texto
}

function nomeArquivo(prefixo, data) {
  const empresa = limpar(data.empresa || data.cliente || 'Cliente').trim().replace(/\s+/g, '_').replace(/[<>:"/\\|?*]/g, '')
  const dataStr = (data.data || new Date().toLocaleDateString('pt-BR')).replace(/\//g, '-')
  return `${prefixo}_Limpline_${empresa}_${dataStr}.pdf`
}

function justified(doc, text, x, w, y, lh) {
  text.split('\n').forEach(paragrafo => {
    const lines = doc.splitTextToSize(paragrafo, w)
    lines.forEach((line, idx) => {
      const isLast = idx === lines.length - 1
      if (isLast || !line.trim()) { doc.text(line, x, y) }
      else {
        const words = line.trim().split(' ')
        if (words.length <= 1) { doc.text(line, x, y) }
        else {
          const tw = words.reduce((s, ww) => s + doc.getTextWidth(ww), 0)
          const sp = (w - tw) / (words.length - 1)
          let cx = x
          words.forEach(ww => { doc.text(ww, cx, y); cx += doc.getTextWidth(ww) + sp })
        }
      }
      y += lh
    })
  })
  return y
}

function produtosTable(doc, y, produtos, data, titulo, totalLabel) {
  doc.setFillColor(...AZUL)
  doc.rect(M, y, W - M * 2, 7, 'F')
  doc.setFontSize(9); doc.setFont('helvetica', 'bold'); doc.setTextColor(255, 255, 255)
  doc.text(titulo || 'Valores e sugestão do pedido', M + 2, y + 4.5); y += 9
  const cw = [90, 28, 28, 28]
  doc.setFillColor(230, 236, 245); doc.rect(M, y, W - M * 2, 6, 'F')
  doc.setFontSize(8); doc.setFont('helvetica', 'bold'); doc.setTextColor(...AZUL)
  let cx = M + 2
  ;['Produto', 'Qtd.', 'Unit.', 'Total'].forEach((h, i) => {
    doc.text(h, cx, y + 4, { align: i === 0 ? 'left' : 'center' }); cx += cw[i]
  })
  y += 7; doc.setFont('helvetica', 'normal'); doc.setTextColor(...PRETO)
  let total = 0
  produtos.forEach((item, idx) => {
    if (idx % 2 === 0) { doc.setFillColor(245, 248, 255); doc.rect(M, y - 1, W - M * 2, 6, 'F') }
    const preco = item.preco || item.price || 0
    const qty = item.qty || 1
    const sub = qty * preco; total += sub
    cx = M + 2; doc.setFontSize(8)
    doc.text(limpar(item.name || item.nome || ''), cx, y + 3); cx += cw[0]
    doc.text(qty + ' ' + pluralUnit(item.unit, qty), cx, y + 3, { align: 'center' }); cx += cw[1]
    doc.text(fmtBRL(preco), cx, y + 3, { align: 'center' }); cx += cw[2]
    doc.text(fmtBRL(sub), cx, y + 3, { align: 'center' }); y += 6
  })
  if (data.mostrarTotal !== false && data.showTotal !== false) {
    doc.setFillColor(...AZUL); doc.rect(M, y, W - M * 2, 7, 'F')
    doc.setFontSize(9); doc.setFont('helvetica', 'bold'); doc.setTextColor(255, 255, 255)
    doc.text(totalLabel || 'Total do pedido:', M + 2, y + 4.5)
    doc.text(fmtBRL(total), W - M - 2, y + 4.5, { align: 'right' }); y += 10
  }
  return y
}

function produtosTableHeight(produtos, data) {
  const totalShown = data.mostrarTotal !== false && data.showTotal !== false
  return 9 + 7 + produtos.length * 6 + (totalShown ? 10 : 0)
}

async function loadLogo() {
  try {
    const r = await fetch(process.env.PUBLIC_URL + '/logo.png')
    if (!r.ok) return null
    const blob = await r.blob()
    if (!blob.type || !blob.type.startsWith('image/')) return null
    const dataUrl = await new Promise(res => { const fr = new FileReader(); fr.onloadend = () => res(fr.result); fr.readAsDataURL(blob) })
    return dataUrl && dataUrl.startsWith('data:image/') ? dataUrl : null
  } catch { return null }
}

function addWatermark(doc, logo) {
  if (!logo) return
  const pw = 210, ph = 297
  const iw = 60, ih = 40
  const x = (pw - iw) / 2
  const y = (ph - ih) / 2
  doc.setGState(new doc.GState({ opacity: 0.06 }))
  try {
    doc.addImage(logo, 'PNG', x, y, iw, ih)
  } catch {} finally {
    doc.setGState(new doc.GState({ opacity: 1 }))
  }
}

function header(doc, logo) {
  doc.setFillColor(...AZUL)
  doc.rect(0, 0, W, 26, 'F')
  if (logo) { try { doc.addImage(logo, 'PNG', M, 3, 28, 20) } catch {} }
  doc.setFontSize(14); doc.setFont('helvetica', 'bold'); doc.setTextColor(255, 255, 255)
  doc.text(EMPRESA.nomeCabecalho, M + 32, 11)
  doc.setFontSize(8); doc.setFont('helvetica', 'normal'); doc.setTextColor(181, 212, 244)
  doc.text('Dispensers · Papéis · Comodato', M + 32, 17)
  doc.setFontSize(7.5); doc.setTextColor(255, 255, 255)
  doc.text(EMPRESA.telefone + ' | ' + EMPRESA.site + ' | ' + EMPRESA.email, W - M, 22, { align: 'right' })
  doc.setFillColor(...AMARELO)
  doc.rect(0, 26, W, 0.85, 'F')
}

function footer(doc) {
  const ph = doc.internal.pageSize.height
  doc.setFillColor(...AMARELO)
  doc.rect(0, ph - 14, W, 0.5, 'F')
  doc.setFontSize(7); doc.setTextColor(...CINZA)
  doc.text(EMPRESA.enderecoRodape, W / 2, ph - 9, { align: 'center' })
  doc.text(EMPRESA.email + ' | ' + EMPRESA.telefone, W / 2, ph - 5, { align: 'center' })
}

function contratoPages(doc, data, logo) {
  let y = 36
  doc.setFontSize(13); doc.setFont('helvetica', 'bold'); doc.setTextColor(...AZUL)
  doc.text('MINUTA DE CONTRATO DE COMODATO', W / 2, y, { align: 'center' }); y += 4
  doc.setFontSize(9); doc.setFont('helvetica', 'normal'); doc.setTextColor(...CINZA)
  doc.text('Instrumento Particular de Contrato de Comodato de Equipamentos de Higiene', W / 2, y, { align: 'center' }); y += 10

  const comodatario = limpar(data.empresa || data.cliente || '')
  const cnpj = limpar(data.cnpj || '')
  const incluirPedidoMinimo = !!data.incluirPedidoMinimo && (data.pedidoMinimoItens || []).length > 0
  const pedidoMinimoItens = data.pedidoMinimoItens || []
  const pedidoMinimoTotal = pedidoMinimoItens.reduce((s, it) => s + (it.qty || 1) * (it.price || it.preco || 0), 0)

  // Numeracao das clausulas: 1-4 fixas; se houver pedido minimo, ela entra como 5a,
  // empurrando Rescisao e Disposicoes Gerais uma posicao a frente
  const nPedidoMinimo = 5
  const nRescisao = incluirPedidoMinimo ? 6 : 5
  const nDisposicoes = incluirPedidoMinimo ? 7 : 6

  const clausulas = [
    ['CLÁUSULA 1ª - DAS PARTES',
      'COMODANTE: ' + EMPRESA.razaoSocial + ' - Inscrita no CNPJ sob o nº ' + EMPRESA.cnpj + ', com sede na ' + EMPRESA.enderecoContrato + ', doravante denominada COMODANTE.\n\nCOMODATÁRIO: ' + comodatario + (cnpj ? ', inscrito no CNPJ sob o nº ' + cnpj : '') + (limpar(data.endereco || '') ? ', com sede na ' + limpar(data.endereco) : '') + ', doravante denominado COMODATÁRIO.\n\nEquipamentos objeto do presente contrato:\n' + (data.comodato || []).filter(e => e.nome || e.name).map(e => '- ' + (e.nome || e.name) + ' (' + (e.qty || 1) + ' un.)').join(';\n') + '.'],
    ['CLÁUSULA 2ª - DO OBJETO',
      'O presente contrato tem por objeto o empréstimo gratuito (comodato) dos equipamentos dispensers de higiene descritos na Cláusula 1ª, de propriedade exclusiva da COMODANTE, para uso exclusivo nas dependências do COMODATÁRIO, pelo prazo de 12 (doze) meses, renovável automaticamente por igual período, salvo manifestação contrária de qualquer das partes com antecedência mínima de 30 (trinta) dias.\n\n§1º Os equipamentos serão instalados gratuitamente pela COMODANTE, que também realizará a manutenção preventiva e corretiva sem custo adicional ao COMODATÁRIO, desde que os danos não sejam decorrentes de mau uso, negligência ou ação de terceiros.\n\n§2º A COMODANTE realizará visita técnica para simulação e planejamento dos espaços antes da instalação dos equipamentos.'],
    ['CLÁUSULA 3ª - DAS OBRIGAÇÕES DO COMODATÁRIO',
      'a) Utilizar os equipamentos exclusivamente para os fins previstos neste contrato;\nb) Adquirir os insumos (papéis, sabonetes e refis) exclusivamente dos fornecidos pela COMODANTE, nas quantidades e frequência necessárias ao bom funcionamento dos equipamentos;\nc) Conservar os equipamentos em perfeito estado, responsabilizando-se por danos causados por mau uso;\nd) Comunicar imediatamente a COMODANTE qualquer avaria, defeito ou problema nos equipamentos;\ne) Permitir o acesso dos técnicos da COMODANTE para realização de manutenção;\nf) Devolver os equipamentos ao término do contrato em perfeito estado de conservação, salvo desgaste natural decorrente do uso.'],
    ['CLÁUSULA 4ª - DAS OBRIGAÇÕES DA COMODANTE',
      'a) Fornecer os equipamentos em perfeito estado de funcionamento e higiene;\nb) Realizar a instalação gratuita com treinamento da equipe do COMODATÁRIO;\nc) Realizar manutenção corretiva em até 5 (cinco) dias úteis após a comunicação do problema;\nd) Substituir equipamentos com defeito de fabricação sem custo ao COMODATÁRIO;\ne) Garantir o abastecimento regular dos insumos solicitados, com entrega em até 2 (dois) dias úteis;\nf) Personalizar os equipamentos com a logomarca do COMODATÁRIO, quando solicitado.'],
  ]

  if (incluirPedidoMinimo) {
    clausulas.push([
      'CLÁUSULA ' + nPedidoMinimo + 'ª - DO PEDIDO MÍNIMO MENSAL',
      'Para a manutenção do sistema de comodato, o COMODATÁRIO se compromete a realizar pedido mínimo mensal obrigatório de insumos, nas quantidades discriminadas no Anexo I deste contrato, correspondente ao valor mínimo de R$ ' + fmtBRL(pedidoMinimoTotal).replace('R$ ', '') + ' (' + valorPorExtenso(pedidoMinimoTotal) + ') mensais.\n\nParágrafo único: O não cumprimento do pedido mínimo mensal obrigatório por 2 (dois) meses consecutivos ou por 3 (três) meses alternados dentro de um período de 6 (seis) meses ensejará a rescisão do contrato, nos termos da Cláusula ' + nRescisao + 'ª, com a devolução dos equipamentos no prazo de 5 (cinco) dias úteis.'
    ])
  }

  clausulas.push(
    ['CLÁUSULA ' + nRescisao + 'ª - DA RESCISÃO',
      incluirPedidoMinimo
        ? 'O presente contrato poderá ser rescindido por qualquer das partes mediante aviso prévio por escrito com antecedência mínima de 30 (trinta) dias.\n\nParágrafo único: O descumprimento pelo COMODATÁRIO da obrigação de aquisição exclusiva dos insumos da COMODANTE por período superior a 60 (sessenta) dias, ou do pedido mínimo mensal obrigatório previsto na Cláusula ' + nPedidoMinimo + 'ª, ensejará a rescisão imediata do contrato, com a devolução dos equipamentos no prazo de 5 (cinco) dias úteis.'
        : 'O presente contrato poderá ser rescindido por qualquer das partes mediante aviso prévio por escrito com antecedência mínima de 30 (trinta) dias.\n\nParágrafo único: O descumprimento pelo COMODATÁRIO da obrigação de aquisição exclusiva dos insumos da COMODANTE por período superior a 60 (sessenta) dias ensejará a rescisão imediata do contrato, com a devolução dos equipamentos no prazo de 5 (cinco) dias úteis.'],
    ['CLÁUSULA ' + nDisposicoes + 'ª - DAS DISPOSIÇÕES GERAIS',
      'O presente contrato é regido pela legislação brasileira, especialmente pelos artigos 579 a 585 do Código Civil Brasileiro. As partes elegem o foro da comarca de São Paulo/SP, com exclusão de qualquer outro, por mais privilegiado que seja, para dirimir quaisquer controvérsias oriundas do presente instrumento.']
  )

  clausulas.forEach(([titulo, texto]) => {
    if (y > 245) { footer(doc); doc.addPage(); header(doc, logo); addWatermark(doc, logo); y = 36 }
    doc.setFontSize(9); doc.setFont('helvetica', 'bold'); doc.setTextColor(...AZUL_M)
    doc.text(titulo, M, y); y += 5
    doc.setFont('helvetica', 'normal'); doc.setTextColor(...PRETO)
    y = justified(doc, limpar(texto), M, W - M * 2, y, 5) + 5
  })

  const rl = data.respLimpline || {}
  const nomeLinhas = doc.splitTextToSize(comodatario, 80)
  const xR = W - M - 75
  const tst = data.testemunhas || []
  // altura do bloco todo (mm): data + folga p/ carimbo + linha + textos + testemunhas
  const alturaBloco = 5 + 21 + 5 + 4.2 * (nomeLinhas.length + 2) + 14 + 5 + 5.5 + 6
  if (y + 8 + alturaBloco > 268) { footer(doc); doc.addPage(); header(doc, logo); addWatermark(doc, logo); y = 36 } else { y += 8 }
  doc.setFontSize(9); doc.setFont('helvetica', 'normal'); doc.setTextColor(...PRETO)
  doc.text('São Paulo, ' + (data.data || new Date().toLocaleDateString('pt-BR')), M, y)
  y += 5 + 21
  doc.setDrawColor(...AZUL)
  doc.line(M, y, M + 75, y)
  doc.line(xR, y, xR + 75, y); y += 5
  doc.setFontSize(8); doc.setFont('helvetica', 'bold'); doc.setTextColor(...CINZA)
  doc.text('COMODANTE', M, y)
  doc.text('COMODATÁRIO', xR, y); y += 4.2
  doc.setFont('helvetica', 'normal')
  const yTxt = y
  doc.text(EMPRESA.razaoSocial, M, y)
  doc.text(nomeLinhas, xR, y)
  const yL = y + 4.2 * 1, yR = y + 4.2 * nomeLinhas.length
  if (rl.nome) doc.text(limpar(rl.nome), M, yL)
  if (rl.cpf) doc.text('CPF: ' + limpar(rl.cpf), M, yL + 4.2)
  if (data.nome) doc.text(limpar(data.nome), xR, yR)
  if (data.cpf) doc.text('CPF: ' + limpar(data.cpf), xR, yR + 4.2)
  y = Math.max(yTxt + 4.2 * 3, yR + 4.2 * 2) + 14
  doc.line(M, y, M + 75, y)
  doc.line(xR, y, xR + 75, y); y += 5
  doc.setFont('helvetica', 'bold')
  doc.text('TESTEMUNHA 1', M, y)
  doc.text('TESTEMUNHA 2', xR, y); y += 5.5
  doc.setFont('helvetica', 'normal')
  const campo = (x, rot, v, larg) => {
    doc.text(rot + ':', x, y)
    const xi = x + doc.getTextWidth(rot + ': ')
    if (v) doc.text(limpar(v), xi, y)
    else doc.line(xi, y + 0.6, x + larg, y + 0.6)
  }
  campo(M, 'Nome', tst[0] && tst[0].nome, 75); campo(xR, 'Nome', tst[1] && tst[1].nome, 75); y += 6
  campo(M, 'CPF', tst[0] && tst[0].cpf, 75); campo(xR, 'CPF', tst[1] && tst[1].cpf, 75)
  footer(doc)

  if (incluirPedidoMinimo) {
    doc.addPage(); header(doc, logo); addWatermark(doc, logo)
    let yA = 36
    doc.setFontSize(13); doc.setFont('helvetica', 'bold'); doc.setTextColor(...AZUL)
    doc.text('ANEXO I - PEDIDO MÍNIMO MENSAL', W / 2, yA, { align: 'center' }); yA += 10
    yA = produtosTable(doc, yA, pedidoMinimoItens, { ...data, mostrarTotal: true, showTotal: true })
    footer(doc)
  }
}

// Simulação do simulador -> JPG leve (máx. 1600px) para o PDF
function carregarSimulacao(url) {
  return new Promise(res => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => {
      try {
        const k = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight))
        const c = document.createElement('canvas')
        c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k)
        const x = c.getContext('2d')
        x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height)
        x.drawImage(img, 0, 0, c.width, c.height)
        res({ dataUrl: c.toDataURL('image/jpeg', 0.85), w: c.width, h: c.height })
      } catch { res(null) }
    }
    img.onerror = () => res(null)
    img.src = url
  })
}

// Páginas extras: mesmo cabeçalho/rodapé, faixa amarela e as imagens (quantas couberem por página)
function simulacaoPages(doc, logo, imagens) {
  const topo = 50, fim = 270, larg = W - M * 2, gap = 8
  let y = fim + 1
  const novaPagina = () => {
    doc.addPage(); header(doc, logo)
    doc.setFillColor(...AMARELO)
    doc.rect(0, 32, W, 11, 'F')
    doc.setFont('helvetica', 'bold'); doc.setFontSize(13); doc.setTextColor(...AZUL)
    doc.text('SIMULAÇÃO DOS EQUIPAMENTOS', W / 2, 39.5, { align: 'center' })
    y = topo
  }
  imagens.forEach(im => {
    let iw = larg, ih = larg * im.h / im.w
    if (ih > fim - topo) { ih = fim - topo; iw = ih * im.w / im.h }
    if (y + ih > fim) { if (y !== fim + 1) footer(doc); novaPagina() }
    try { doc.addImage(im.dataUrl, 'JPEG', (W - iw) / 2, y, iw, ih) } catch {}
    y += ih + gap
  })
  if (imagens.length) footer(doc)
}

export async function generateProposta(data) {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' })
  const logo = await loadLogo()
  const sims = Array.isArray(data.simulacoes) && data.simulacoes.length
    ? (await Promise.all(data.simulacoes.map(s => carregarSimulacao(s.imagem_url)))).filter(Boolean)
    : []

  // PAGINA 1 - Proposta
  header(doc, logo)
  addWatermark(doc, logo)
  let y = 36

  const titulo = data.tipoProposta === 'equipamentos' ? 'PROPOSTA DE VENDA DE EQUIPAMENTOS'
    : data.tipoProposta === 'insumos' ? 'PROPOSTA DE VENDA DE INSUMOS'
    : data.tipoProposta === 'insumos_equipamentos' ? 'PROPOSTA DE VENDA DE INSUMOS E EQUIPAMENTOS'
    : 'PROPOSTA DE COMODATO'
  doc.setFillColor(...AMARELO)
  doc.rect(M, y, W - M * 2, 8, 'F')
  doc.setFontSize(11); doc.setFont('helvetica', 'bold'); doc.setTextColor(...AZUL)
  doc.text(titulo, W / 2, y + 5.5, { align: 'center' }); y += 13

  doc.setFontSize(9); doc.setFont('helvetica', 'normal'); doc.setTextColor(...PRETO)
  doc.text('A: ' + limpar(data.empresa || data.cliente || ''), M, y)
  doc.text('Data: ' + (data.data || ''), W - M, y, { align: 'right' }); y += 5
  doc.text('Att. ' + limpar(data.nome || data.att || '') + ' | CNPJ: ' + limpar(data.cnpj || ''), M, y)
  doc.text('Validade: ' + (data.validade || '15 dias'), W - M, y, { align: 'right' }); y += 10

  const intro = data.tipoProposta === 'equipamentos'
    ? 'A Limpline oferece equipamentos modernos de higiene corporativa, desenvolvidos para garantir praticidade, durabilidade e eficiência no dia a dia das empresas.\n\nNossa linha de produtos atende diferentes necessidades de ambientes corporativos, contribuindo para espaços mais organizados, higiênicos e funcionais.\n\nA Limpline é referência em soluções práticas para higiene corporativa, oferecendo qualidade e confiança em cada produto.'
    : data.tipoProposta === 'insumos'
    ? 'A Limpline oferece uma linha completa de insumos de higiene corporativa — papéis, sabonetes, álcool e refis — com qualidade e procedência garantidas para o dia a dia da sua empresa.\n\nTrabalhamos com entrega ágil e reposição facilitada, para que o abastecimento dos seus insumos nunca seja um problema.\n\nCom mais de 20 anos no mercado, a Limpline é referência em soluções práticas e econômicas para higiene corporativa, atendendo restaurantes, hospitais, escritórios, escolas e muito mais.'
    : data.tipoProposta === 'insumos_equipamentos'
    ? 'A Limpline oferece uma solução completa em higiene corporativa, reunindo em uma só proposta os equipamentos modernos e os insumos necessários para o seu funcionamento — papéis, sabonetes, álcool e refis, com qualidade e procedência garantidas.\n\nTrabalhamos com entrega ágil tanto dos equipamentos quanto da reposição dos insumos, simplificando o abastecimento da sua empresa em um único fornecedor.\n\nCom mais de 20 anos no mercado, a Limpline é referência em soluções práticas e econômicas para higiene corporativa, atendendo restaurantes, hospitais, escritórios, escolas e muito mais.'
    : 'A Limpline oferece um completo Sistema de Comodato, disponibilizando equipamentos modernos e personalizados de higiene sem custo de aquisição. Nossa proposta é simples: você recebe os dispensers instalados gratuitamente, com treinamento da equipe, e adquire apenas os insumos necessários para o funcionamento.\n\nRealizamos uma simulação dos espaços antes da instalação, garantindo o melhor aproveitamento e estética para o ambiente da sua empresa.\n\nCom mais de 20 anos no mercado, a Limpline é referência em soluções práticas e econômicas para higiene corporativa, atendendo restaurantes, hospitais, escritórios, escolas e muito mais.'

  doc.setFontSize(9)
  y = justified(doc, limpar(intro), M, W - M * 2, y, 5.5); y += 6

  doc.setFontSize(9); doc.setFont('helvetica', 'bold'); doc.setTextColor(...AZUL_M)
  doc.text('Nossos diferenciais:', M, y); y += 5
  doc.setFont('helvetica', 'normal'); doc.setTextColor(...PRETO)
  const difs = data.tipoProposta === 'equipamentos'
    ? [
        '• Equipamentos modernos e de alta qualidade;',
        '• Produtos resistentes e de excelente durabilidade;',
        '• Linha completa para higiene corporativa;',
        '• Entrega em até 2 dias úteis em toda Grande SP;',
        '• Atendimento especializado e suporte pós-venda.',
      ]
    : data.tipoProposta === 'insumos'
    ? [
        '• Produtos de alta qualidade e procedência garantida;',
        '• Linha completa de papéis, sabonetes, álcool e refis;',
        '• Entrega em até 2 dias úteis em toda Grande SP;',
        '• Reposição facilitada para compra recorrente;',
        '• Atendimento especializado e suporte pós-venda.',
      ]
    : data.tipoProposta === 'insumos_equipamentos'
    ? [
        '• Equipamentos e insumos em um único fornecedor;',
        '• Produtos de alta qualidade e procedência garantida;',
        '• Entrega em até 2 dias úteis em toda Grande SP;',
        '• Reposição facilitada para compra recorrente;',
        '• Atendimento especializado e suporte pós-venda.',
      ]
    : [
        '• Equipamentos personalizados com a logomarca da sua empresa;',
        '• Simulação dos espaços antes da instalação;',
        '• Treinamento da equipe para uso correto dos dispensers;',
        '• Entrega de insumos em até 2 dias úteis em toda Grande SP;',
        '• Manutenção corretiva realizada em até 5 dias úteis, sem custo.',
      ]
  difs.forEach(d => { doc.setFontSize(9); doc.text(d, M, y); y += 5 }); y += 3

  doc.setFontSize(9); doc.setFont('helvetica', 'bold'); doc.setTextColor(...AZUL_M)
  doc.text('Vendedora: ' + limpar(data.vendedora || ''), M, y); y += 10

  const produtos = data.produtos || data.items || []
  const comodatoItens = (data.comodato || []).filter(e => e.nome || e.name)

  // Tabela de produtos/precos (logo apos "Vendedora")
  const grupos = data.tipoProposta === 'insumos_equipamentos'
    ? [['Insumos', 'Total insumos:', produtos.filter(p => p.grupo !== 'equipamento')], ['Equipamentos', 'Total equipamentos:', produtos.filter(p => p.grupo === 'equipamento')]].filter(g => g[2].length > 0)
    : [[null, null, produtos]]
  const desc = data.desconto || {}
  const temDesconto = desc.valor > 0
  grupos.forEach(([titulo, totalLabel, lista]) => {
    if (lista.length === 0) return
    if (y + produtosTableHeight(lista, data) > 270) {
      footer(doc); doc.addPage(); header(doc, logo); addWatermark(doc, logo); y = 36
    }
    y = produtosTable(doc, y, lista, data, titulo && 'Valores e sugestão do pedido - ' + titulo, temDesconto && grupos.length === 1 ? 'Subtotal:' : totalLabel)
  })
  if (grupos.length > 1 && data.showTotal !== false) {
    if (y + 10 > 270) { footer(doc); doc.addPage(); header(doc, logo); addWatermark(doc, logo); y = 36 }
    const totalGeral = produtos.reduce((s, it) => s + (it.qty || 1) * (it.preco || it.price || 0), 0)
    doc.setFillColor(...AZUL); doc.rect(M, y, W - M * 2, 7, 'F')
    doc.setFontSize(9); doc.setFont('helvetica', 'bold'); doc.setTextColor(255, 255, 255)
    doc.text(temDesconto ? 'Subtotal geral:' : 'Total geral do pedido:', M + 2, y + 4.5)
    doc.text(fmtBRL(totalGeral), W - M - 2, y + 4.5, { align: 'right' }); y += 10
  }
  if (temDesconto) {
    if (y + 17 > 270) { footer(doc); doc.addPage(); header(doc, logo); addWatermark(doc, logo); y = 36 }
    const subtotal = produtos.reduce((s, it) => s + (it.qty || 1) * (it.preco || it.price || 0), 0)
    const rotulo = desc.tipo === 'percent' ? 'Desconto (' + String(desc.input).replace('.', ',') + '%):' : 'Desconto:'
    doc.setFillColor(230, 236, 245); doc.rect(M, y, W - M * 2, 7, 'F')
    doc.setFontSize(9); doc.setFont('helvetica', 'bold'); doc.setTextColor(...AZUL)
    doc.text(rotulo, M + 2, y + 4.5)
    doc.text('- ' + fmtBRL(desc.valor), W - M - 2, y + 4.5, { align: 'right' }); y += 8
    doc.setFillColor(...AZUL); doc.rect(M, y, W - M * 2, 7, 'F')
    doc.setTextColor(255, 255, 255)
    doc.text('Total com desconto:', M + 2, y + 4.5)
    doc.text(fmtBRL(Math.max(0, subtotal - desc.valor)), W - M - 2, y + 4.5, { align: 'right' }); y += 10
  }

  // Tabela comodato (Suportes a serem instalados sem custo), em seguida
  if (data.tipoProposta === 'comodato' && comodatoItens.length > 0) {
    const comodatoHeight = 9 + 7 + comodatoItens.length * 6 + 4
    if (y + comodatoHeight > 270) {
      footer(doc); doc.addPage(); header(doc, logo); addWatermark(doc, logo); y = 36
    }
    doc.setFillColor(...AZUL)
    doc.rect(M, y, W - M * 2, 7, 'F')
    doc.setFontSize(9); doc.setFont('helvetica', 'bold'); doc.setTextColor(255, 255, 255)
    doc.text('Suportes a serem instalados sem custo', M + 2, y + 4.5); y += 9
    const cw2 = [130, 26]
    doc.setFillColor(230, 236, 245); doc.rect(M, y, W - M * 2, 6, 'F')
    doc.setFontSize(8); doc.setFont('helvetica', 'bold'); doc.setTextColor(...AZUL)
    doc.text('Tipo de suporte', M + 2, y + 4)
    doc.text('Qtd.', M + cw2[0] + 13, y + 4, { align: 'center' })
    y += 7; doc.setFont('helvetica', 'normal'); doc.setTextColor(...PRETO)
    comodatoItens.forEach((eq, idx) => {
      if (idx % 2 === 0) { doc.setFillColor(245, 248, 255); doc.rect(M, y - 1, W - M * 2, 6, 'F') }
      doc.setFontSize(8)
      doc.text(limpar(eq.nome || eq.name || ''), M + 2, y + 3)
      doc.text(String(eq.qty || 1), M + cw2[0] + 13, y + 3, { align: 'center' })
      y += 6
    }); y += 4
  }

  // Observações (se houver)
  if (data.obs && data.obs.trim()) {
    doc.setFontSize(9)
    const obsLines = doc.splitTextToSize(limpar(data.obs), W - M * 2)
    const obsHeight = 5 + obsLines.length * 5 + 4
    if (y + obsHeight > 270) {
      footer(doc); doc.addPage(); header(doc, logo); addWatermark(doc, logo); y = 36
    }
    doc.setFont('helvetica', 'bold'); doc.setTextColor(...AZUL_M)
    doc.text('Observações:', M, y); y += 5
    doc.setFont('helvetica', 'normal'); doc.setTextColor(...PRETO)
    y = justified(doc, limpar(data.obs), M, W - M * 2, y, 5) + 4
  }

  footer(doc)

  // Simulação dos equipamentos (só quando anexada)
  if (sims.length) simulacaoPages(doc, logo, sims)

  // Contrato (pagina separada)
  if (data.tipoProposta === 'comodato' && data.incluirContrato) {
    doc.addPage(); header(doc, logo); addWatermark(doc, logo)
    contratoPages(doc, data, logo)
  }

  const fn = nomeArquivo('Proposta', data)
  doc.save(fn)
  return fn
}

export async function generateContrato(data) {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' })
  const logo = await loadLogo()
  header(doc, logo)
  addWatermark(doc, logo)
  contratoPages(doc, data, logo)
  const fn = nomeArquivo('Contrato', data)
  doc.save(fn)
  return fn
}
