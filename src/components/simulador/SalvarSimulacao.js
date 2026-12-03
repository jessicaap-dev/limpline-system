import React, { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { salvarSimulacao, guardarParaProposta } from '../../lib/simulador/dados'
import { btn } from './estilo'

// Salva a imagem final no Supabase e oferece levar para a proposta
export default function SalvarSimulacao({ obterCanvas, tipo, cliente, vendedora, dados, desativado }) {
  const [estado, setEstado] = useState('') // '' | salvando | erro msg
  const [salva, setSalva] = useState(null)
  const navigate = useNavigate()

  async function salvar() {
    setEstado('salvando'); setSalva(null)
    try {
      const sim = await salvarSimulacao({ canvas: obterCanvas(), tipo, cliente, vendedora, dados })
      setSalva(sim); setEstado('')
    } catch (e) { setEstado(e.message || 'Não consegui salvar a simulação.') }
  }

  return (
    <div style={{ marginTop: 10 }}>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <button style={{ ...btn(false), borderColor: '#1A3A6B', color: '#1A3A6B' }} disabled={desativado || estado === 'salvando'} onClick={salvar}>
          {estado === 'salvando' ? 'Salvando...' : '💾 Salvar simulação'}
        </button>
        {salva && (
          <button style={btn(true)} onClick={() => { guardarParaProposta(salva); navigate('/proposta') }}>📄 Anexar à proposta</button>
        )}
      </div>
      {salva && <div style={{ fontSize: 12, color: '#1B5E20', marginTop: 6 }}>Simulação salva{salva.cliente_nome ? ' para ' + salva.cliente_nome : ''}. Ela também aparece em Proposta → Gerar PDF → "Anexar simulação".</div>}
      {estado && estado !== 'salvando' && <div style={{ fontSize: 12, color: '#A32D2D', marginTop: 6 }}>{estado}</div>}
      {!cliente && !salva && <div style={{ fontSize: 12, color: '#888', marginTop: 6 }}>Dica: preencha o nome do cliente para achar a simulação depois.</div>}
    </div>
  )
}
