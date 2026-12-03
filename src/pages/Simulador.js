import React, { useEffect, useMemo, useRef, useState } from 'react'
import Layout from '../components/Layout'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../lib/auth'
import { fetchEquipamentosSimulador } from '../lib/simulador/dados'
import { carregarImagem, lerArquivoImagem, removerFundoBranco, recolorir, aparar, baixarCanvas, nomeSeguro } from '../lib/simulador/imagem'
import { renderEquipamento, renderSlide, corPadrao, CORES_LOGO } from '../lib/simulador/compor'
import { btn, rotulo, campo, Deslizante } from '../components/simulador/estilo'
import Banheiro from '../components/simulador/Banheiro'
import SalvarSimulacao from '../components/simulador/SalvarSimulacao'

const AJUSTE_PADRAO = { cor: 'auto', escala: 1, dx: 0, dy: 0 }

// Em tela estreita (celular / tablet em pé) a imagem vem antes dos controles
const CSS = `
.sim-grade { display: flex; gap: 20px; flex-wrap: wrap; align-items: flex-start; }
.sim-controles { flex: 1 1 280px; max-width: 380px; min-width: 260px; }
.sim-previa { flex: 2 1 420px; min-width: 0; }
@media (max-width: 820px) {
  .sim-grade { flex-direction: column; align-items: stretch; }
  .sim-previa { order: -1; flex-basis: auto; width: 100%; }
  .sim-controles { max-width: none; min-width: 0; flex-basis: auto; }
}
.sim-grade button:disabled { opacity: .45; cursor: default; }
`

export default function Simulador() {
  const [equipamentos, setEquipamentos] = useState([])
  const [imagens, setImagens] = useState({})
  const [carregando, setCarregando] = useState(true)
  const [linha, setLinha] = useState('')
  const [selecionados, setSelecionados] = useState([])
  const [eqAtivo, setEqAtivo] = useState(null)
  const [cliente, setCliente] = useState('')
  const [titulo, setTitulo] = useState('')
  const [logoBruta, setLogoBruta] = useState(null)
  const [tirarFundo, setTirarFundo] = useState(true)
  const [ajustes, setAjustes] = useState({})
  const [erro, setErro] = useState('')
  const [aba, setAba] = useState('logo')
  const navigate = useNavigate()
  const { user } = useAuth()
  const previewRef = useRef(null)

  useEffect(() => {
    fetchEquipamentosSimulador().then(lista => {
      setEquipamentos(lista)
      setCarregando(false)
      if (lista.length) {
        setLinha(lista[0].linha)
        setTitulo(lista[0].linha.split(' ')[0])
      }
    })
  }, [])

  const linhas = useMemo(() => Array.from(new Set(equipamentos.map(e => e.linha))), [equipamentos])
  const daLinha = useMemo(() => equipamentos.filter(e => e.linha === linha), [equipamentos, linha])

  useEffect(() => {
    setSelecionados(daLinha.map(e => e.id))
    setEqAtivo(daLinha[0] ? daLinha[0].id : null)
  }, [daLinha])

  // carrega as fotos de todos os aparelhos (a troca de linha no banheiro precisa delas)
  useEffect(() => {
    equipamentos.forEach(eq => {
      if (imagens[eq.id]) return
      carregarImagem(eq.imagem_url)
        .then(img => setImagens(m => ({ ...m, [eq.id]: img })))
        .catch(() => setErro('Não consegui abrir a foto de "' + eq.nome + '".'))
    })
  }, [equipamentos, imagens])

  const logos = useMemo(() => {
    if (!logoBruta) return null
    const base = aparar(tirarFundo ? removerFundoBranco(logoBruta) : logoBruta)
    return { original: base, branca: recolorir(base, CORES_LOGO.branca), preta: recolorir(base, CORES_LOGO.preta) }
  }, [logoBruta, tirarFundo])

  const itens = useMemo(() => daLinha
    .filter(eq => selecionados.includes(eq.id) && imagens[eq.id])
    .map(eq => ({ eq, canvas: renderEquipamento(imagens[eq.id], eq, logos, ajustes[eq.id] || AJUSTE_PADRAO) })),
  [daLinha, selecionados, imagens, logos, ajustes])

  const slide = useMemo(() => renderSlide(itens, titulo), [itens, titulo])

  useEffect(() => {
    const c = previewRef.current
    if (!c) return
    c.width = slide.width; c.height = slide.height
    c.getContext('2d').drawImage(slide, 0, 0)
  }, [slide])

  async function escolherLogo(e) {
    const f = e.target.files && e.target.files[0]
    e.target.value = ''
    if (!f) return
    setErro('')
    try { setLogoBruta(await lerArquivoImagem(f)) } catch (err) { setErro(err.message || 'Não consegui abrir a logo.') }
  }

  const eqA = daLinha.find(e => e.id === eqAtivo)
  const ajA = (eqA && ajustes[eqA.id]) || AJUSTE_PADRAO
  const setAj = (campoAj, v) => setAjustes(a => ({ ...a, [eqA.id]: { ...ajA, [campoAj]: v } }))
  const base = nomeSeguro(cliente) + '_' + nomeSeguro(linha)

  function toggleSel(id) {
    setSelecionados(s => s.includes(id) ? s.filter(x => x !== id) : daLinha.filter(e => s.includes(e.id) || e.id === id).map(e => e.id))
  }

  return (
    <Layout title="Simulador">
      <style>{CSS}</style>
      <div style={{ display: 'flex', gap: 8, marginBottom: '1.25rem', flexWrap: 'wrap' }}>
        <button style={btn(aba === 'logo')} onClick={() => setAba('logo')}>A. Logo no equipamento</button>
        <button style={btn(aba === 'banheiro')} onClick={() => setAba('banheiro')}>B. Banheiro</button>
        {user && user.role === 'admin' && <button style={{ ...btn(false), marginLeft: 'auto' }} onClick={() => navigate('/simulador/admin')}>⚙️ Equipamentos</button>}
      </div>

      {!carregando && (
        <label style={{ display: 'block', marginBottom: 14, maxWidth: 420 }}>
          <span style={rotulo}>Cliente</span>
          <input style={campo} value={cliente} onChange={e => setCliente(e.target.value)} placeholder="Nome do cliente" />
        </label>
      )}

      {erro && <div style={{ background: '#FDECEA', color: '#A32D2D', borderRadius: 8, padding: '10px 14px', fontSize: 13, marginBottom: 12 }}>{erro}</div>}

      {carregando ? <div style={{ color: '#888' }}>Carregando equipamentos...</div> : (
        <div style={{ display: aba === 'banheiro' ? 'block' : 'none' }}>
          <Banheiro equipamentos={equipamentos} imagens={imagens} logos={logos} ajustes={ajustes} ajustePadrao={AJUSTE_PADRAO}
            linha={linha} linhas={linhas} setLinha={l => { setLinha(l); setTitulo(l.split(' ')[0]) }} cliente={cliente} onErro={setErro}
            vendedora={user ? user.name : ''} />
        </div>
      )}
      {!carregando && aba === 'logo' && (
        <div className="sim-grade">
          <div className="sim-controles">
            <label style={{ display: 'block', marginBottom: 14 }}>
              <span style={rotulo}>Linha</span>
              <select style={campo} value={linha} onChange={e => { setLinha(e.target.value); setTitulo(e.target.value.split(' ')[0]) }}>
                {linhas.map(l => <option key={l} value={l}>{l}</option>)}
              </select>
            </label>

            <div style={{ marginBottom: 14 }}>
              <span style={rotulo}>Equipamentos no slide</span>
              {daLinha.map(eq => (
                <label key={eq.id} style={{ display: 'flex', alignItems: 'center', gap: 10, minHeight: 44, fontSize: 14, cursor: 'pointer' }}>
                  <input type="checkbox" checked={selecionados.includes(eq.id)} onChange={() => toggleSel(eq.id)} style={{ width: 22, height: 22 }} />
                  {eq.nome}
                </label>
              ))}
            </div>

            <div style={{ marginBottom: 14 }}>
              <span style={rotulo}>Logo do cliente (PNG, JPG ou SVG)</span>
              <label style={{ ...btn(false), display: 'inline-flex', alignItems: 'center' }}>
                {logoBruta ? 'Trocar logo' : 'Escolher logo'}
                <input type="file" accept="image/png,image/jpeg,image/svg+xml,.svg" onChange={escolherLogo} style={{ display: 'none' }} />
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: 10, minHeight: 44, fontSize: 14, cursor: 'pointer' }}>
                <input type="checkbox" checked={tirarFundo} onChange={e => setTirarFundo(e.target.checked)} style={{ width: 22, height: 22 }} />
                Remover fundo branco
              </label>
            </div>

            <label style={{ display: 'block', marginBottom: 14 }}>
              <span style={rotulo}>Título do slide</span>
              <input style={campo} value={titulo} onChange={e => setTitulo(e.target.value)} />
            </label>

            {eqA && logos && (
              <div style={{ background: '#F4F6FB', borderRadius: 12, padding: 14, marginBottom: 14 }}>
                <span style={rotulo}>Ajuste fino da logo</span>
                {daLinha.length > 1 && (
                  <select style={{ ...campo, marginBottom: 12 }} value={eqAtivo} onChange={e => setEqAtivo(e.target.value)}>
                    {daLinha.map(eq => <option key={eq.id} value={eq.id}>{eq.nome}</option>)}
                  </select>
                )}
                <span style={rotulo}>Cor da logo</span>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 12 }}>
                  {[['auto', 'Automática (' + (corPadrao(eqA) === 'branca' ? 'branca' : 'original') + ')'], ['original', 'Original'], ['branca', 'Branca'], ['preta', 'Preta']].map(([v, l]) => (
                    <button key={v} style={{ ...btn(ajA.cor === v), fontSize: 13, padding: '8px 12px' }} onClick={() => setAj('cor', v)}>{l}</button>
                  ))}
                </div>
                <Deslizante label="Tamanho" value={ajA.escala} min={0.4} max={1.6} step={0.02} onChange={v => setAj('escala', v)} fmt={v => Math.round(v * 100) + '%'} />
                <Deslizante label="Horizontal" value={ajA.dx} min={-0.4} max={0.4} step={0.01} onChange={v => setAj('dx', v)} fmt={v => Math.round(v * 100)} />
                <Deslizante label="Vertical" value={ajA.dy} min={-0.4} max={0.4} step={0.01} onChange={v => setAj('dy', v)} fmt={v => Math.round(v * 100)} />
                <button style={{ ...btn(false), width: '100%' }} onClick={() => setAjustes(a => ({ ...a, [eqA.id]: AJUSTE_PADRAO }))}>Voltar ao padrão</button>
              </div>
            )}
          </div>

          <div className="sim-previa">
            <canvas ref={previewRef} style={{ width: '100%', height: 'auto', borderRadius: 12, display: 'block', background: '#eee' }} />
            {!logoBruta && <div style={{ fontSize: 13, color: '#888', marginTop: 8 }}>Escolha a logo do cliente para ver a simulação.</div>}
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 12 }}>
              <button style={btn(true)} disabled={!itens.length} onClick={() => baixarCanvas(slide, 'Simulacao_' + base + '.png')}>Baixar slide (PNG)</button>
              {itens.map(it => (
                <button key={it.eq.id} style={btn(false)} onClick={() => baixarCanvas(aparar(it.canvas), 'Equipamento_' + base + '_' + nomeSeguro(it.eq.nome) + '.png')}>
                  Baixar só: {it.eq.nome}
                </button>
              ))}
            </div>
            <SalvarSimulacao obterCanvas={() => slide} tipo="logo" cliente={cliente} vendedora={user ? user.name : ''} desativado={!itens.length || !logos}
              dados={{ linha, titulo, equipamentos: itens.map(it => it.eq.nome) }} />
          </div>
        </div>
      )}
    </Layout>
  )
}
