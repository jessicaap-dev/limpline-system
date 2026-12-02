import React, { useEffect, useMemo, useRef, useState } from 'react'
import Layout from '../components/Layout'
import { fetchTodosEquipamentos, salvarEquipamento, enviarImagem, CATEGORIAS } from '../lib/simulador/dados'
import { carregarImagem, lerArquivoImagem, removerFundoBranco, aparar, novoCanvas, reduzir } from '../lib/simulador/imagem'
import { renderEquipamento, corPadrao } from '../lib/simulador/compor'
import { btn, rotulo, campo, caixa, aviso, BotaoArquivo } from '../components/simulador/estilo'

const NOMES_CANTOS = ['superior esquerdo', 'superior direito', 'inferior direito', 'inferior esquerdo']
const NOVO = { nome: '', linha: '', categoria: 'toalheiro_auto_corte', superficie: 'clara', tamanho_logo: 'medio', largura_real_cm: '', ordem: 0, ativo: true, area_logo: null, imagem_url: '' }
const nomeCat = c => (CATEGORIAS.find(x => x[0] === c) || [c, c])[1]

// Logo de exemplo para conferir a área marcada
function logoExemplo() {
  const c = novoCanvas(640, 240)
  const x = c.getContext('2d')
  x.fillStyle = '#C0392B'; x.beginPath(); x.arc(120, 120, 100, 0, Math.PI * 2); x.fill()
  x.fillStyle = '#1A3A6B'; x.font = 'bold 110px Arial'; x.textBaseline = 'middle'; x.fillText('LOGO', 250, 125)
  const branca = novoCanvas(640, 240), b = branca.getContext('2d')
  b.drawImage(c, 0, 0); b.globalCompositeOperation = 'source-in'; b.fillStyle = '#fff'; b.fillRect(0, 0, 640, 240)
  const preta = novoCanvas(640, 240), p = preta.getContext('2d')
  p.drawImage(c, 0, 0); p.globalCompositeOperation = 'source-in'; p.fillStyle = '#141414'; p.fillRect(0, 0, 640, 240)
  return { original: c, branca, preta }
}

export default function SimuladorAdmin() {
  const [lista, setLista] = useState([])
  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState('')
  const [ok, setOk] = useState('')
  const [form, setForm] = useState(null)
  const [foto, setFoto] = useState(null)          // canvas da foto em edição
  const [fotoNova, setFotoNova] = useState(false) // precisa enviar ao salvar
  const [fotoBruta, setFotoBruta] = useState(null)
  const [tirarFundo, setTirarFundo] = useState(false)
  const [cantos, setCantos] = useState([])        // em px da foto
  const [salvando, setSalvando] = useState(false)
  const svgRef = useRef(null)
  const arrastando = useRef(null)
  const previaRef = useRef(null)
  const exemplo = useMemo(logoExemplo, [])

  async function recarregar() {
    setCarregando(true)
    try { setLista(await fetchTodosEquipamentos()); setErro('') } catch (e) { setErro(e.message) }
    setCarregando(false)
  }
  useEffect(() => { recarregar() }, [])

  const linhas = useMemo(() => Array.from(new Set(lista.map(e => e.linha))), [lista])
  const porLinha = useMemo(() => linhas.map(l => [l, lista.filter(e => e.linha === l)]), [linhas, lista])

  function abrir(eq) {
    setOk(''); setErro('')
    setForm(eq ? { ...NOVO, ...eq, largura_real_cm: eq.largura_real_cm || '' } : { ...NOVO, linha: linhas[0] || '' })
    setFoto(null); setFotoBruta(null); setFotoNova(false); setCantos([])
    if (eq && eq.imagem_url) {
      carregarImagem(eq.imagem_url).then(img => {
        const c = reduzir(img, 1600)
        setFoto(c)
        if (Array.isArray(eq.area_logo) && eq.area_logo.length === 4) setCantos(eq.area_logo.map(p => ({ x: p.x * c.width, y: p.y * c.height })))
      }).catch(() => setErro('Não consegui abrir a foto atual deste equipamento.'))
    }
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  // foto nova: reduz, (opcional) tira fundo branco e corta a margem transparente
  useEffect(() => {
    if (!fotoBruta) return
    const c = aparar(tirarFundo ? removerFundoBranco(fotoBruta) : fotoBruta)
    setFoto(c); setFotoNova(true); setCantos([])
  }, [fotoBruta, tirarFundo])

  async function escolherFoto(f) {
    setErro('')
    try {
      setTirarFundo(!/png/i.test(f.type))
      setFotoBruta(await lerArquivoImagem(f, 1600))
    } catch (e) { setErro('Não consegui abrir a foto.') }
  }

  // ---- marcar / arrastar cantos ----
  function ponto(e) {
    const r = svgRef.current.getBoundingClientRect()
    return { x: Math.max(0, Math.min(foto.width, (e.clientX - r.left) * foto.width / r.width)), y: Math.max(0, Math.min(foto.height, (e.clientY - r.top) * foto.height / r.height)) }
  }
  function tocarFoto(e) {
    if (cantos.length >= 4) return
    e.preventDefault()
    setCantos(c => [...c, ponto(e)])
  }
  function pegarCanto(e, i) {
    e.stopPropagation(); e.preventDefault()
    arrastando.current = i
    try { svgRef.current.setPointerCapture(e.pointerId) } catch (_) {}
  }
  function moverCanto(e) {
    if (arrastando.current == null) return
    const p = ponto(e)
    setCantos(c => c.map((q, i) => i === arrastando.current ? p : q))
  }
  const soltarCanto = () => { arrastando.current = null }

  // ---- prévia com logo de exemplo ----
  const eqPrevia = form && foto && cantos.length === 4 ? {
    ...form, largura_real_cm: Number(form.largura_real_cm) || null,
    area_logo: cantos.map(p => ({ x: p.x / foto.width, y: p.y / foto.height })),
  } : null
  useEffect(() => {
    const c = previaRef.current
    if (!c || !eqPrevia) return
    const r = renderEquipamento(foto, eqPrevia, exemplo, { cor: 'auto' })
    c.width = r.width; c.height = r.height
    const x = c.getContext('2d')
    x.fillStyle = '#7EA8F8'; x.fillRect(0, 0, c.width, c.height)
    x.drawImage(r, 0, 0)
  })

  async function salvar() {
    setErro(''); setOk('')
    if (!form.nome.trim() || !form.linha.trim()) return setErro('Preencha o nome e a linha.')
    if (!foto) return setErro('Escolha a foto do equipamento.')
    if (cantos.length !== 4) return setErro('Marque os 4 cantos da área da logo.')
    setSalvando(true)
    try {
      let imagem_url = form.imagem_url
      if (fotoNova) imagem_url = await enviarImagem('simulador-equipamentos', foto, 'image/png')
      const area_logo = cantos.map(p => ({ x: +(p.x / foto.width).toFixed(4), y: +(p.y / foto.height).toFixed(4) }))
      await salvarEquipamento({ ...form, imagem_url, area_logo })
      setOk('Equipamento "' + form.nome.trim() + '" salvo.')
      setForm(null); setFoto(null)
      recarregar()
    } catch (e) { setErro(e.message || 'Não consegui salvar.') }
    setSalvando(false)
  }

  async function alternarAtivo(eq) {
    try { await salvarEquipamento({ ...eq, ativo: !eq.ativo }); recarregar() } catch (e) { setErro(e.message) }
  }

  const set = (k, v) => setForm(f => ({ ...f, [k]: v }))
  const R = foto ? 22 * foto.width / Math.max(1, (svgRef.current && svgRef.current.getBoundingClientRect().width) || 500) : 10

  return (
    <Layout title="Equipamentos do simulador">
      <style>{`.adm-grade{display:flex;gap:20px;flex-wrap:wrap;align-items:flex-start}.adm-col{flex:1 1 300px;min-width:0}@media(max-width:820px){.adm-grade{flex-direction:column;align-items:stretch}}`}</style>
      {erro && <div style={{ background: '#FDECEA', color: '#A32D2D', borderRadius: 8, padding: '10px 14px', fontSize: 13, marginBottom: 12 }}>{erro}</div>}
      {ok && <div style={{ background: '#E8F5E9', color: '#1B5E20', borderRadius: 8, padding: '10px 14px', fontSize: 13, marginBottom: 12 }}>{ok}</div>}

      {!form && (
        <>
          <button style={{ ...btn(true), marginBottom: 16 }} onClick={() => abrir(null)}>+ Cadastrar equipamento</button>
          {carregando ? <div style={{ color: '#888' }}>Carregando...</div> : !lista.length ? (
            <div style={{ color: '#888', fontSize: 14 }}>Nenhum equipamento cadastrado ainda.</div>
          ) : porLinha.map(([l, eqs]) => (
            <div key={l} style={{ marginBottom: 20 }}>
              <div style={{ fontSize: 13, fontWeight: 700, color: '#1A3A6B', marginBottom: 8, textTransform: 'uppercase' }}>{l}</div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 10 }}>
                {eqs.map(eq => (
                  <div key={eq.id} style={{ border: '1px solid #E1E7F3', borderRadius: 12, padding: 10, opacity: eq.ativo ? 1 : 0.55, display: 'flex', gap: 10, alignItems: 'center' }}>
                    <div style={{ width: 64, height: 64, background: '#7EA8F8', borderRadius: 8, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      {eq.imagem_url && <img src={eq.imagem_url} alt="" style={{ maxWidth: 58, maxHeight: 58 }} />}
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 14, fontWeight: 600 }}>{eq.nome}</div>
                      <div style={{ fontSize: 12, color: '#777' }}>{nomeCat(eq.categoria)}{eq.ativo ? '' : ' · desativado'}</div>
                      <div style={{ display: 'flex', gap: 6, marginTop: 6 }}>
                        <button style={{ ...btn(false), minHeight: 40, padding: '6px 12px', fontSize: 13 }} onClick={() => abrir(eq)}>Editar</button>
                        <button style={{ ...btn(false), minHeight: 40, padding: '6px 12px', fontSize: 13 }} onClick={() => alternarAtivo(eq)}>{eq.ativo ? 'Desativar' : 'Ativar'}</button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </>
      )}

      {form && (
        <div className="adm-grade">
          <div className="adm-col" style={{ maxWidth: 380, flex: '1 1 280px' }}>
            <label style={{ display: 'block', marginBottom: 12 }}><span style={rotulo}>Nome</span>
              <input style={campo} value={form.nome} onChange={e => set('nome', e.target.value)} placeholder="Ex.: Toalheiro Auto Corte" /></label>
            <label style={{ display: 'block', marginBottom: 12 }}><span style={rotulo}>Linha (ex.: Luxo Branca, Luxo Preta)</span>
              <input style={campo} list="adm-linhas" value={form.linha} onChange={e => set('linha', e.target.value)} />
              <datalist id="adm-linhas">{linhas.map(l => <option key={l} value={l} />)}</datalist></label>
            <label style={{ display: 'block', marginBottom: 12 }}><span style={rotulo}>Tipo</span>
              <select style={campo} value={form.categoria} onChange={e => set('categoria', e.target.value)}>
                {CATEGORIAS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select></label>
            <span style={rotulo}>Cor do aparelho (define a cor automática da logo)</span>
            <div style={{ display: 'flex', gap: 6, marginBottom: 12 }}>
              <button style={btn(form.superficie === 'clara')} onClick={() => set('superficie', 'clara')}>Clara → logo original</button>
              <button style={btn(form.superficie === 'escura')} onClick={() => set('superficie', 'escura')}>Escura → logo branca</button>
            </div>
            <span style={rotulo}>Tamanho da logo</span>
            <div style={{ display: 'flex', gap: 6, marginBottom: 12 }}>
              <button style={btn(form.tamanho_logo === 'grande')} onClick={() => set('tamanho_logo', 'grande')}>Grande (ocupa a área)</button>
              <button style={btn(form.tamanho_logo === 'medio')} onClick={() => set('tamanho_logo', 'medio')}>Médio (~8×4 cm)</button>
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <label style={{ flex: 1, marginBottom: 12 }}><span style={rotulo}>Largura real (cm)</span>
                <input style={campo} type="number" inputMode="decimal" value={form.largura_real_cm} onChange={e => set('largura_real_cm', e.target.value)} /></label>
              <label style={{ flex: 1, marginBottom: 12 }}><span style={rotulo}>Ordem na lista</span>
                <input style={campo} type="number" inputMode="numeric" value={form.ordem} onChange={e => set('ordem', e.target.value)} /></label>
            </div>
            <div style={{ fontSize: 12, color: '#888', marginBottom: 14 }}>A largura real deixa os aparelhos na proporção certa no slide e faz o tamanho "médio" virar ~8×4 cm.</div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button style={btn(true)} disabled={salvando} onClick={salvar}>{salvando ? 'Salvando...' : 'Salvar'}</button>
              <button style={btn(false)} onClick={() => { setForm(null); setFoto(null) }}>Cancelar</button>
            </div>
          </div>

          <div className="adm-col" style={{ flex: '2 1 420px' }}>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', marginBottom: 10 }}>
              <BotaoArquivo accept="image/png,image/jpeg,image/webp" onFile={escolherFoto} ativo={!foto}>{foto ? 'Trocar foto' : 'Escolher foto (PNG sem fundo)'}</BotaoArquivo>
              {fotoBruta && (
                <label style={{ display: 'flex', alignItems: 'center', gap: 8, minHeight: 44, fontSize: 14 }}>
                  <input type="checkbox" checked={tirarFundo} onChange={e => setTirarFundo(e.target.checked)} style={{ width: 22, height: 22 }} /> Remover fundo branco
                </label>
              )}
            </div>
            {foto && (
              <>
                <div style={cantos.length < 4 ? { ...aviso, background: '#E8F1FD', color: '#1A3A6B', border: '1px solid #B5CDF2' } : { fontSize: 12, color: '#666', marginBottom: 10 }}>
                  {cantos.length < 4
                    ? <>Toque no canto <b>{NOMES_CANTOS[cantos.length]}</b> da área onde vai a logo ({cantos.length + 1} de 4).</>
                    : 'Área marcada. Arraste as bolinhas para ajustar.'}
                </div>
                <div className="adm-grade">
                  <div style={{ flex: '1 1 260px', minWidth: 0, maxWidth: 520, position: 'relative', background: 'repeating-conic-gradient(#eee 0 25%, #fff 0 50%) 0 0/20px 20px', borderRadius: 12 }}>
                    <canvas ref={el => { if (el && foto) { el.width = foto.width; el.height = foto.height; el.getContext('2d').drawImage(foto, 0, 0) } }}
                      style={{ width: '100%', display: 'block' }} />
                    <svg ref={svgRef} viewBox={'0 0 ' + foto.width + ' ' + foto.height} preserveAspectRatio="none"
                      style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', touchAction: 'none', cursor: cantos.length < 4 ? 'crosshair' : 'default' }}
                      onPointerDown={tocarFoto} onPointerMove={moverCanto} onPointerUp={soltarCanto} onPointerCancel={soltarCanto}>
                      {cantos.length > 1 && <polygon points={cantos.map(p => p.x + ',' + p.y).join(' ')} fill="rgba(30,136,229,0.18)" stroke="#1E88E5" strokeWidth={R / 8} />}
                      {cantos.map((p, i) => (
                        <g key={i}>
                          <circle cx={p.x} cy={p.y} r={R * 0.5} fill="#FFB300" stroke="#fff" strokeWidth={R / 10} />
                          <text x={p.x} y={p.y} fontSize={R * 0.6} fontWeight="700" textAnchor="middle" dominantBaseline="central" pointerEvents="none">{i + 1}</text>
                          <circle cx={p.x} cy={p.y} r={R} fill="rgba(0,0,0,0)" pointerEvents="all" onPointerDown={e => pegarCanto(e, i)} style={{ cursor: 'move' }} />
                        </g>
                      ))}
                    </svg>
                  </div>
                  {eqPrevia && (
                    <div style={{ flex: '1 1 200px', minWidth: 0, maxWidth: 420 }}>
                      <span style={rotulo}>Prévia com logo de exemplo (cor automática: {corPadrao(eqPrevia)})</span>
                      <canvas ref={previaRef} style={{ width: '100%', borderRadius: 12, display: 'block' }} />
                    </div>
                  )}
                </div>
                {cantos.length > 0 && <button style={{ ...btn(false), marginTop: 10 }} onClick={() => setCantos([])}>Remarcar cantos</button>}
              </>
            )}
          </div>
        </div>
      )}
    </Layout>
  )
}
