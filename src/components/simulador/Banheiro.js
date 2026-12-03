import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { lerArquivoImagem, aparar, baixarCanvas, nomeSeguro } from '../../lib/simulador/imagem'
import { renderEquipamento } from '../../lib/simulador/compor'
import { cantosPadrao, quadDoItem, paraLocal, ajustarLuz, renderCena, avisosPapel, ehPapel } from '../../lib/simulador/banheiro'
import { btn, rotulo, campo, caixa, aviso, Deslizante, BotaoArquivo } from './estilo'
import SalvarSimulacao from './SalvarSimulacao'

const PREVIA_MAX = 1200
const VAZIO = { itens: [], marcas: {} }
let seq = 0
const novoId = () => 'i' + Date.now().toString(36) + (seq++)

export default function Banheiro({ equipamentos, imagens, logos, ajustes, ajustePadrao, linha, linhas, setLinha, cliente, onErro, onFoto, vendedora }) {
  const [foto, setFoto] = useState(null)
  const [estado, setEstado] = useState(VAZIO)
  const [sel, setSel] = useState(null)
  const [modo, setModo] = useState('mover') // mover | perspectiva | pia | vaso
  const [arrastando, setArrastando] = useState(false)
  const [larguraTela, setLarguraTela] = useState(600)
  const [, setVersao] = useState(0)
  const hist = useRef({ passado: [], futuro: [], chave: null })
  const estadoRef = useRef(estado)
  estadoRef.current = estado
  const canvasRef = useRef(null)
  const svgRef = useRef(null)
  const caixaRef = useRef(null)
  const gesto = useRef(null)
  const ponteiros = useRef(new Map())
  const cacheLuz = useRef(new WeakMap())
  const linhaAnterior = useRef(linha)

  const { itens, marcas } = estado
  const W = foto ? foto.width : 1, H = foto ? foto.height : 1
  const eqPorId = useMemo(() => Object.fromEntries(equipamentos.map(e => [e.id, e])), [equipamentos])
  const daLinha = equipamentos.filter(e => e.linha === linha)

  // ---- histórico (desfazer / refazer) ----
  const alterar = useCallback((fn, chave) => {
    const atual = estadoRef.current
    const novo = typeof fn === 'function' ? fn(atual) : fn
    if (novo === atual) return
    const h = hist.current
    if (!chave || chave !== h.chave) {
      h.passado.push(atual)
      if (h.passado.length > 60) h.passado.shift()
      h.futuro = []
    }
    h.chave = chave || null
    estadoRef.current = novo
    setEstado(novo)
    setVersao(v => v + 1)
  }, [])
  const encerrarChave = () => { hist.current.chave = null }
  function desfazer() {
    const h = hist.current
    if (!h.passado.length) return
    h.futuro.push(estadoRef.current)
    const ant = h.passado.pop()
    h.chave = null
    setEstado(ant); setVersao(v => v + 1)
  }
  function refazer() {
    const h = hist.current
    if (!h.futuro.length) return
    h.passado.push(estadoRef.current)
    const prox = h.futuro.pop()
    h.chave = null
    setEstado(prox); setVersao(v => v + 1)
  }
  const mudarItem = (id, campos, chave) => alterar(s => ({ ...s, itens: s.itens.map(it => it.id === id ? { ...it, ...campos } : it) }), chave)

  // ---- aparelho com logo (sem margem) para cada equipamento usado ----
  const idsUsados = Array.from(new Set(itens.map(it => it.eqId))).sort().join(',')
  const bases = useMemo(() => {
    const m = {}
    idsUsados.split(',').filter(Boolean).forEach(id => {
      const eq = eqPorId[id]
      if (eq && imagens[id]) m[id] = aparar(renderEquipamento(imagens[id], eq, logos, ajustes[id] || ajustePadrao))
    })
    return m
  }, [idsUsados, eqPorId, imagens, logos, ajustes, ajustePadrao])

  const fontes = useMemo(() => {
    const f = {}
    itens.forEach(it => {
      const base = bases[it.eqId]
      if (!base) return
      let porBase = cacheLuz.current.get(base)
      if (!porBase) { porBase = new Map(); cacheLuz.current.set(base, porBase) }
      const k = (it.brilho || 0) + '|' + (it.contraste || 0)
      if (!porBase.has(k)) porBase.set(k, ajustarLuz(base, it.brilho, it.contraste))
      f[it.id] = porBase.get(k)
    })
    return f
  }, [itens, bases])

  // ---- prévia ----
  useEffect(() => {
    const c = canvasRef.current
    if (!c || !foto) return
    const id = requestAnimationFrame(() => {
      const escala = Math.min(1, PREVIA_MAX / Math.max(foto.width, foto.height))
      const cena = renderCena(foto, itens, fontes, { escala, malha: arrastando ? 6 : 12 })
      c.width = cena.width; c.height = cena.height
      c.getContext('2d').drawImage(cena, 0, 0)
    })
    return () => cancelAnimationFrame(id)
  }, [foto, itens, fontes, arrastando])

  useEffect(() => {
    const el = caixaRef.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(() => setLarguraTela(el.clientWidth || 600))
    ro.observe(el)
    return () => ro.disconnect()
  }, [foto])

  // ---- trocar linha: mesma posição, aparelho equivalente da nova linha ----
  const [semEquivalente, setSemEquivalente] = useState([])
  useEffect(() => {
    if (linhaAnterior.current === linha) return
    linhaAnterior.current = linha
    const faltando = []
    alterar(s => {
      if (!s.itens.length) return s
      return {
        ...s,
        itens: s.itens.map(it => {
          const novo = equipamentos.find(e => e.linha === linha && e.categoria === it.categoria)
          if (!novo) { faltando.push(eqPorId[it.eqId] ? eqPorId[it.eqId].nome : it.categoria); return it }
          return { ...it, eqId: novo.id }
        }),
      }
    })
    setSemEquivalente(faltando)
  }, [linha, equipamentos, eqPorId, alterar])

  // quando o aparelho muda (troca de linha), mantém a perspectiva e corrige a proporção
  useEffect(() => {
    const ajustar = itens.filter(it => bases[it.eqId] && Math.abs(bases[it.eqId].height / bases[it.eqId].width - it.aspecto) > 0.01)
    if (!ajustar.length) return
    setEstado(s => ({
      ...s,
      itens: s.itens.map(it => {
        const b = bases[it.eqId]
        if (!b) return it
        const a = b.height / b.width
        if (Math.abs(a - it.aspecto) <= 0.01) return it
        const k = a / it.aspecto
        return { ...it, aspecto: a, cantos: it.cantos.map(p => ({ x: p.x, y: p.y * k })) }
      }),
    }))
  }, [bases, itens])

  // ---- foto ----
  async function escolherFoto(f) {
    onErro('')
    try {
      const c = await lerArquivoImagem(f, 2000)
      setFoto(c)
      hist.current = { passado: [], futuro: [], chave: null }
      setEstado(s => ({ ...s, marcas: {} }))
      setSel(null)
      if (onFoto) onFoto(c)
    } catch (e) { onErro('Não consegui abrir a foto. Tente outra imagem (JPG ou PNG).') }
  }

  // ---- adicionar aparelho ----
  function adicionar(eq) {
    const img = imagens[eq.id]
    if (!img) return
    const base = aparar(renderEquipamento(img, eq, logos, ajustes[eq.id] || ajustePadrao))
    const aspecto = base.height / base.width
    const w = Math.min(W * 0.4, W * 0.16 * ((eq.largura_real_cm || 30) / 30))
    let cx = W / 2 + (itens.length % 3 - 1) * W * 0.06, cy = H * 0.42
    if (ehPapel(eq.categoria) && marcas.vaso) {
      cx = Math.min(W - w, marcas.vaso.x + W * 0.13)
      cy = Math.max(w * aspecto / 2, marcas.vaso.y - H * 0.08)
    }
    const it = { id: novoId(), eqId: eq.id, categoria: eq.categoria, cx, cy, w, rot: 0, aspecto, cantos: cantosPadrao(aspecto), sombra: 0.6, brilho: 0, contraste: 0 }
    alterar(s => ({ ...s, itens: [...s.itens, it] }))
    setSel(it.id)
    setModo('mover')
  }

  // ---- gestos (mouse e toque) ----
  function pontoFoto(e) {
    const svg = svgRef.current
    const r = svg.getBoundingClientRect()
    return { x: (e.clientX - r.left) * W / r.width, y: (e.clientY - r.top) * H / r.height }
  }

  function iniciar(e, tipo, extra) {
    e.stopPropagation()
    e.preventDefault()
    const p = pontoFoto(e)
    ponteiros.current.set(e.pointerId, p)
    try { svgRef.current.setPointerCapture(e.pointerId) } catch (_) {}
    const s = estadoRef.current
    if (tipo === 'fundo') {
      // segundo dedo fora do aparelho: vira pinça no aparelho que está sendo arrastado
      if (gesto.current && ponteiros.current.size >= 2) {
        const [a, b] = Array.from(ponteiros.current.values())
        const atual = s.itens.find(i => i.id === gesto.current.id)
        if (atual) gesto.current = { tipo: 'pinca', id: atual.id, ini: atual, a, b, chave: gesto.current.chave }
        return
      }
      if (modo === 'pia' || modo === 'vaso') {
        alterar(st => ({ ...st, marcas: { ...st.marcas, [modo]: p } }))
        setModo('mover')
        return
      }
      if (ponteiros.current.size === 1) setSel(null)
      return
    }
    const it = s.itens.find(i => i.id === extra.id)
    if (!it) return
    setSel(it.id)
    const chave = 'g' + Date.now()
    if (ponteiros.current.size >= 2) {
      const [a, b] = Array.from(ponteiros.current.values())
      gesto.current = { tipo: 'pinca', id: it.id, ini: it, a, b, chave }
    } else {
      gesto.current = { tipo, id: it.id, ini: it, p0: p, canto: extra.canto, chave }
    }
    setArrastando(true)
  }

  function mover(e) {
    if (!ponteiros.current.has(e.pointerId)) return
    const p = pontoFoto(e)
    ponteiros.current.set(e.pointerId, p)
    const g = gesto.current
    if (!g) return
    const it = g.ini
    if (g.tipo === 'pinca' || (ponteiros.current.size >= 2 && g.tipo === 'corpo')) {
      if (g.tipo !== 'pinca') {
        const [a, b] = Array.from(ponteiros.current.values())
        gesto.current = { tipo: 'pinca', id: g.id, ini: estadoRef.current.itens.find(i => i.id === g.id), a, b, chave: g.chave }
        return
      }
      const [a, b] = Array.from(ponteiros.current.values())
      if (!a || !b) return
      const d0 = Math.hypot(g.b.x - g.a.x, g.b.y - g.a.y) || 1, d1 = Math.hypot(b.x - a.x, b.y - a.y)
      const ang0 = Math.atan2(g.b.y - g.a.y, g.b.x - g.a.x), ang1 = Math.atan2(b.y - a.y, b.x - a.x)
      const m0 = { x: (g.a.x + g.b.x) / 2, y: (g.a.y + g.b.y) / 2 }, m1 = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
      mudarItem(g.id, { w: Math.max(20, it.w * d1 / d0), rot: it.rot + ang1 - ang0, cx: it.cx + m1.x - m0.x, cy: it.cy + m1.y - m0.y }, g.chave)
      return
    }
    if (g.tipo === 'corpo') {
      mudarItem(g.id, { cx: it.cx + p.x - g.p0.x, cy: it.cy + p.y - g.p0.y }, g.chave)
    } else if (g.tipo === 'tamanho') {
      const d0 = Math.hypot(g.p0.x - it.cx, g.p0.y - it.cy) || 1
      const d1 = Math.hypot(p.x - it.cx, p.y - it.cy)
      mudarItem(g.id, { w: Math.max(20, it.w * d1 / d0) }, g.chave)
    } else if (g.tipo === 'giro') {
      const a0 = Math.atan2(g.p0.y - it.cy, g.p0.x - it.cx), a1 = Math.atan2(p.y - it.cy, p.x - it.cx)
      let rot = it.rot + a1 - a0
      const graus = rot * 180 / Math.PI
      const perto = Math.round(graus / 90) * 90
      if (Math.abs(graus - perto) < 3) rot = perto * Math.PI / 180 // "gruda" no reto
      mudarItem(g.id, { rot }, g.chave)
    } else if (g.tipo === 'canto') {
      const atual = estadoRef.current.itens.find(i => i.id === g.id)
      const cantos = atual.cantos.slice()
      cantos[g.canto] = paraLocal(atual, p.x, p.y)
      mudarItem(g.id, { cantos }, g.chave)
    }
  }

  function soltar(e) {
    ponteiros.current.delete(e.pointerId)
    if (ponteiros.current.size === 0) {
      gesto.current = null
      encerrarChave()
      setArrastando(false)
    } else if (gesto.current && gesto.current.tipo === 'pinca') {
      // sobrou um dedo: continua arrastando a partir daqui
      const [p] = Array.from(ponteiros.current.values())
      const it = estadoRef.current.itens.find(i => i.id === gesto.current.id)
      gesto.current = { tipo: 'corpo', id: it.id, ini: it, p0: p, chave: gesto.current.chave }
    }
  }

  // ---- ações no item selecionado ----
  const itSel = itens.find(i => i.id === sel)
  const eqSel = itSel && eqPorId[itSel.eqId]
  const acao = (fn) => alterar(fn, 'a' + Date.now() + Math.random())
  function remover() { acao(s => ({ ...s, itens: s.itens.filter(i => i.id !== sel) })); setSel(null) }
  function duplicar() {
    const id = novoId()
    acao(s => ({ ...s, itens: [...s.itens, { ...itSel, id, cx: itSel.cx + W * 0.04, cy: itSel.cy + H * 0.03 }] }))
    setSel(id)
  }
  function paraFrente() { acao(s => ({ ...s, itens: [...s.itens.filter(i => i.id !== sel), itSel] })) }
  function paraTras() { acao(s => ({ ...s, itens: [itSel, ...s.itens.filter(i => i.id !== sel)] })) }
  function endireitar() { mudarItem(sel, { rot: 0, cantos: cantosPadrao(itSel.aspecto) }, 'a' + Date.now()) }

  const avisos = useMemo(() => avisosPapel(itens.map(it => ({ ...it, categoria: it.categoria })), marcas, W, H), [itens, marcas, W, H])
  const listaAvisos = Array.from(new Set(Object.values(avisos)))

  async function exportar(tipo) {
    if (!foto) return
    const cena = renderCena(foto, itens, fontes, { escala: 1, malha: 16 })
    const nome = 'Banheiro_' + nomeSeguro(cliente) + '_' + nomeSeguro(linha) + (tipo === 'image/png' ? '.png' : '.jpg')
    await baixarCanvas(cena, nome, tipo, 0.9)
  }

  // tamanho dos controles na tela: sempre ~44px para o dedo
  const k = W / Math.max(1, larguraTela)
  const R = 22 * k, traco = 2 * k
  const h = hist.current

  return (
    <div className="sim-grade">
      <div className="sim-previa">
        {!foto ? (
          <div style={{ border: '2px dashed #C9D3EA', borderRadius: 12, padding: '2.5rem 1rem', textAlign: 'center', color: '#666' }}>
            <div style={{ fontSize: 15, marginBottom: 14 }}>Tire ou escolha uma foto do banheiro do cliente</div>
            <div style={{ display: 'flex', gap: 8, justifyContent: 'center', flexWrap: 'wrap' }}>
              <BotaoArquivo accept="image/*" camera ativo onFile={escolherFoto}>📷 Tirar foto</BotaoArquivo>
              <BotaoArquivo accept="image/jpeg,image/png,image/webp,image/heic" onFile={escolherFoto}>Escolher da galeria</BotaoArquivo>
            </div>
          </div>
        ) : (
          <>
            <div ref={caixaRef} style={{ position: 'relative', width: '100%', userSelect: 'none', WebkitUserSelect: 'none' }}>
              <canvas ref={canvasRef} style={{ width: '100%', height: 'auto', display: 'block', borderRadius: 12 }} />
              <svg ref={svgRef} viewBox={'0 0 ' + W + ' ' + H} preserveAspectRatio="none"
                style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', touchAction: 'none', cursor: modo === 'pia' || modo === 'vaso' ? 'crosshair' : 'default' }}
                onPointerDown={e => iniciar(e, 'fundo')} onPointerMove={mover} onPointerUp={soltar} onPointerCancel={soltar}>
                {itens.map(it => {
                  const q = quadDoItem(it)
                  const pts = q.map(p => p.x + ',' + p.y).join(' ')
                  const ativo = it.id === sel
                  const alerta = !!avisos[it.id] && /pia|longe/.test(avisos[it.id])
                  return (
                    <polygon key={it.id} points={pts} fill="rgba(0,0,0,0)" pointerEvents="all"
                      stroke={alerta ? '#E53935' : ativo ? '#1E88E5' : 'none'} strokeWidth={traco * (alerta ? 1.5 : 1)} strokeDasharray={ativo ? 'none' : 6 * k}
                      style={{ cursor: 'move' }} onPointerDown={e => iniciar(e, 'corpo', { id: it.id })} />
                  )
                })}
                {itSel && (() => {
                  const q = quadDoItem(itSel)
                  const topo = { x: (q[0].x + q[1].x) / 2, y: (q[0].y + q[1].y) / 2 }
                  const centro = { x: itSel.cx, y: itSel.cy }
                  const dv = Math.hypot(topo.x - centro.x, topo.y - centro.y) || 1
                  const giro = { x: topo.x + (topo.x - centro.x) / dv * 48 * k, y: topo.y + (topo.y - centro.y) / dv * 48 * k }
                  return (
                    <g>
                      {modo !== 'perspectiva' && <>
                        <line x1={topo.x} y1={topo.y} x2={giro.x} y2={giro.y} stroke="#1E88E5" strokeWidth={traco} />
                        <circle cx={giro.x} cy={giro.y} r={R * 0.7} fill="#fff" stroke="#1E88E5" strokeWidth={traco}
                          style={{ cursor: 'grab' }} onPointerDown={e => iniciar(e, 'giro', { id: itSel.id })} />
                        <text x={giro.x} y={giro.y} fontSize={R * 0.9} textAnchor="middle" dominantBaseline="central" pointerEvents="none">⟳</text>
                      </>}
                      {q.map((p, i) => (
                        <circle key={i} cx={p.x} cy={p.y} r={R * 0.55} fill={modo === 'perspectiva' ? '#FFB300' : '#fff'} stroke="#1E88E5" strokeWidth={traco}
                          style={{ cursor: modo === 'perspectiva' ? 'crosshair' : 'nwse-resize' }}
                          onPointerDown={e => iniciar(e, modo === 'perspectiva' ? 'canto' : 'tamanho', { id: itSel.id, canto: i })} />
                      ))}
                      {/* área de toque maior e invisível nos cantos */}
                      {q.map((p, i) => (
                        <circle key={'t' + i} cx={p.x} cy={p.y} r={R} fill="rgba(0,0,0,0)" pointerEvents="all"
                          onPointerDown={e => iniciar(e, modo === 'perspectiva' ? 'canto' : 'tamanho', { id: itSel.id, canto: i })} />
                      ))}
                    </g>
                  )
                })()}
                {['pia', 'vaso'].filter(m => marcas[m]).map(m => (
                  <g key={m} pointerEvents="none">
                    <circle cx={marcas[m].x} cy={marcas[m].y} r={R * 0.8} fill={m === 'pia' ? 'rgba(229,57,53,0.85)' : 'rgba(67,160,71,0.85)'} stroke="#fff" strokeWidth={traco} />
                    <text x={marcas[m].x} y={marcas[m].y + R * 1.6} fontSize={R * 0.8} fontWeight="700" textAnchor="middle" fill="#fff" stroke="#000" strokeWidth={traco * 0.6} paintOrder="stroke">
                      {m.toUpperCase()}
                    </text>
                  </g>
                ))}
              </svg>
            </div>
            {(modo === 'pia' || modo === 'vaso') && <div style={{ ...aviso, marginTop: 10, background: '#E8F1FD', color: '#1A3A6B', border: '1px solid #B5CDF2' }}>Toque na foto onde fica {modo === 'pia' ? 'a pia' : 'o vaso'}.</div>}
            <div style={{ fontSize: 12, color: '#888', margin: '8px 0' }}>
              Arraste o aparelho para mover. Bolinhas dos cantos: tamanho ({modo === 'perspectiva' ? 'agora: perspectiva' : 'ou perspectiva'}). ⟳ gira. No tablet, use dois dedos para girar e aumentar.
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button style={btn(false)} disabled={!h.passado.length} onClick={desfazer}>↶ Desfazer</button>
              <button style={btn(false)} disabled={!h.futuro.length} onClick={refazer}>↷ Refazer</button>
              <button style={btn(true)} disabled={!itens.length} onClick={() => exportar('image/png')}>Baixar PNG</button>
              <button style={btn(false)} disabled={!itens.length} onClick={() => exportar('image/jpeg')}>Baixar JPG</button>
            </div>
            <SalvarSimulacao obterCanvas={() => renderCena(foto, itens, fontes, { escala: 1, malha: 16 })} tipo="banheiro" cliente={cliente}
              vendedora={vendedora} desativado={!itens.length}
              dados={{ linha, equipamentos: itens.map(it => (eqPorId[it.eqId] || {}).nome).filter(Boolean) }} />
          </>
        )}
      </div>

      <div className="sim-controles">
        {foto && (
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 14 }}>
            <BotaoArquivo accept="image/*" camera onFile={escolherFoto}>📷 Nova foto</BotaoArquivo>
            <BotaoArquivo accept="image/jpeg,image/png,image/webp,image/heic" onFile={escolherFoto}>Trocar foto</BotaoArquivo>
          </div>
        )}

        {listaAvisos.map(a => <div key={a} style={aviso}>⚠️ {a}</div>)}
        {semEquivalente.length > 0 && <div style={aviso}>A linha {linha} não tem: {semEquivalente.join(', ')}. Esses ficaram como estavam.</div>}

        <label style={{ display: 'block', marginBottom: 14 }}>
          <span style={rotulo}>Trocar linha (mantém as posições)</span>
          <select style={campo} value={linha} onChange={e => setLinha(e.target.value)}>
            {linhas.map(l => <option key={l} value={l}>{l}</option>)}
          </select>
        </label>

        {foto && (
          <>
            <div style={{ marginBottom: 14 }}>
              <span style={rotulo}>Adicionar equipamento</span>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {daLinha.map(eq => (
                  <button key={eq.id} style={{ ...btn(false), textAlign: 'left' }} disabled={!imagens[eq.id]} onClick={() => adicionar(eq)}>+ {eq.nome}</button>
                ))}
              </div>
            </div>

            <div style={{ marginBottom: 14 }}>
              <span style={rotulo}>Marcar na foto (não sai na imagem final)</span>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button style={btn(modo === 'pia')} onClick={() => setModo(modo === 'pia' ? 'mover' : 'pia')}>{marcas.pia ? '✓ ' : ''}Pia</button>
                <button style={btn(modo === 'vaso')} onClick={() => setModo(modo === 'vaso' ? 'mover' : 'vaso')}>{marcas.vaso ? '✓ ' : ''}Vaso</button>
              </div>
            </div>
          </>
        )}

        {itSel && eqSel && (
          <div style={caixa}>
            <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 10 }}>{eqSel.nome}</div>
            <div style={{ display: 'flex', gap: 6, marginBottom: 12, flexWrap: 'wrap' }}>
              <button style={btn(modo !== 'perspectiva')} onClick={() => setModo('mover')}>Mover / tamanho</button>
              <button style={btn(modo === 'perspectiva')} onClick={() => setModo('perspectiva')}>Perspectiva</button>
            </div>
            <Deslizante label="Sombra" value={itSel.sombra} min={0} max={1} step={0.05} fmt={v => Math.round(v * 100) + '%'}
              onChange={v => mudarItem(sel, { sombra: v }, 'sombra' + sel)} onEnd={encerrarChave} />
            <Deslizante label="Brilho" value={itSel.brilho} min={-0.5} max={0.5} step={0.02} fmt={v => Math.round(v * 100)}
              onChange={v => mudarItem(sel, { brilho: v }, 'brilho' + sel)} onEnd={encerrarChave} />
            <Deslizante label="Contraste" value={itSel.contraste} min={-0.5} max={0.5} step={0.02} fmt={v => Math.round(v * 100)}
              onChange={v => mudarItem(sel, { contraste: v }, 'contraste' + sel)} onEnd={encerrarChave} />
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
              <button style={btn(false)} onClick={paraFrente}>Trazer p/ frente</button>
              <button style={btn(false)} onClick={paraTras}>Mandar p/ trás</button>
              <button style={btn(false)} onClick={endireitar}>Endireitar</button>
              <button style={btn(false)} onClick={duplicar}>Duplicar</button>
              <button style={{ ...btn(false), color: '#A32D2D', gridColumn: '1 / -1' }} onClick={remover}>Remover</button>
            </div>
          </div>
        )}
        {foto && !itens.length && <div style={{ fontSize: 13, color: '#888' }}>Toque em “+ equipamento” para colocar na foto.</div>}
        {foto && !logos && <div style={{ fontSize: 13, color: '#888', marginTop: 8 }}>Dica: escolha a logo do cliente na aba A para ela aparecer nos aparelhos.</div>}
      </div>
    </div>
  )
}
