import React, { useEffect, useState } from 'react'
import { fetchSimulacoes, pegarParaProposta } from '../../lib/simulador/dados'

const fmtData = s => new Date(s).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
const norm = s => (s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim()

// Bloco do resumo da proposta: escolher simulações salvas para irem numa página extra do PDF
export default function AnexarSimulacao({ anexadas, setAnexadas, user, cliente }) {
  const [aberto, setAberto] = useState(false)
  const [lista, setLista] = useState(null)
  const [erro, setErro] = useState('')

  // veio do simulador pelo botão "Anexar à proposta"
  useEffect(() => {
    const s = pegarParaProposta()
    if (s) setAnexadas(a => a.some(x => x.id === s.id) ? a : [...a, s])
  }, [setAnexadas])

  async function abrir() {
    setAberto(true); setErro('')
    try {
      const l = await fetchSimulacoes({ vendedora: user.role === 'admin' ? undefined : user.name })
      const alvo = norm(cliente)
      // do mesmo cliente primeiro
      setLista(alvo ? [...l].sort((a, b) => (norm(b.cliente_nome).includes(alvo) ? 1 : 0) - (norm(a.cliente_nome).includes(alvo) ? 1 : 0)) : l)
    } catch (e) { setErro(e.message || 'Não consegui buscar as simulações.') }
  }

  const marcado = id => anexadas.some(a => a.id === id)
  const alternar = s => setAnexadas(a => marcado(s.id) ? a.filter(x => x.id !== s.id) : [...a, s])

  return (
    <div style={{ background: '#F4F6FB', border: '0.5px solid #D0D8EC', borderRadius: 12, padding: '1rem 1.25rem', marginBottom: '1rem' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
        <div>
          <div style={{ fontSize: 13, fontWeight: 600, color: '#1A3A6B' }}>Simulação dos equipamentos</div>
          <div style={{ fontSize: 12, color: '#666' }}>
            {anexadas.length ? anexadas.length + ' anexada(s) — entra(m) numa página extra do PDF' : 'Opcional: anexe uma simulação salva no Simulador'}
          </div>
        </div>
        <button onClick={() => aberto ? setAberto(false) : abrir()}
          style={{ minHeight: 44, padding: '8px 16px', borderRadius: 8, border: '0.5px solid #1A3A6B', background: '#fff', color: '#1A3A6B', fontSize: 13, fontWeight: 600, cursor: 'pointer' }}>
          {aberto ? 'Fechar' : '🖼️ Anexar simulação'}
        </button>
      </div>

      {anexadas.length > 0 && !aberto && (
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 10 }}>
          {anexadas.map(s => (
            <div key={s.id} style={{ position: 'relative' }}>
              <img src={s.imagem_url} alt="" style={{ height: 64, borderRadius: 6, display: 'block' }} />
              <button onClick={() => alternar(s)} aria-label="Remover"
                style={{ position: 'absolute', top: -8, right: -8, width: 28, height: 28, borderRadius: 14, border: 'none', background: '#A32D2D', color: '#fff', cursor: 'pointer' }}>×</button>
            </div>
          ))}
        </div>
      )}

      {aberto && (
        <div style={{ marginTop: 12 }}>
          {erro && <div style={{ fontSize: 12, color: '#A32D2D' }}>{erro}</div>}
          {!erro && !lista && <div style={{ fontSize: 12, color: '#888' }}>Carregando...</div>}
          {lista && !lista.length && <div style={{ fontSize: 12, color: '#888' }}>Nenhuma simulação salva ainda. Use o Simulador e toque em "Salvar simulação".</div>}
          {lista && lista.length > 0 && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', gap: 8 }}>
              {lista.map(s => (
                <button key={s.id} onClick={() => alternar(s)}
                  style={{ textAlign: 'left', padding: 6, borderRadius: 10, cursor: 'pointer', background: '#fff', border: marcado(s.id) ? '2px solid #1A3A6B' : '1px solid #D0D8EC' }}>
                  <img src={s.imagem_url} alt="" style={{ width: '100%', aspectRatio: '16 / 10', objectFit: 'cover', borderRadius: 6, display: 'block' }} />
                  <div style={{ fontSize: 12, fontWeight: 600, marginTop: 4 }}>{marcado(s.id) ? '✓ ' : ''}{s.cliente_nome || 'Sem cliente'}</div>
                  <div style={{ fontSize: 11, color: '#777' }}>{s.tipo === 'banheiro' ? 'Banheiro' : 'Logo'} · {fmtData(s.created_at)}{user.role === 'admin' ? ' · ' + s.vendedora : ''}</div>
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
