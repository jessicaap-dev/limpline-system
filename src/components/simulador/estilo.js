import React from 'react'

export const AZUL = '#1A3A6B'
export const btn = (ativo) => ({
  minHeight: 44, padding: '10px 16px', borderRadius: 10, fontSize: 14, fontWeight: 600, cursor: 'pointer',
  border: '1.5px solid ' + (ativo ? AZUL : '#D0D8EC'), background: ativo ? AZUL : '#fff', color: ativo ? '#fff' : '#333',
  touchAction: 'manipulation',
})
export const rotulo = { fontSize: 12, color: '#666', display: 'block', marginBottom: 6 }
export const campo = { width: '100%', minHeight: 44, padding: '8px 12px', borderRadius: 10, border: '0.5px solid #D0D8EC', fontSize: 15, boxSizing: 'border-box' }
export const caixa = { background: '#F4F6FB', borderRadius: 12, padding: 14, marginBottom: 14 }
export const aviso = { background: '#FFF4E5', color: '#8A4B00', border: '1px solid #F5C27A', borderRadius: 8, padding: '10px 14px', fontSize: 13, marginBottom: 10 }

export function Deslizante({ label, value, min, max, step, onChange, fmt, onEnd }) {
  return (
    <label style={{ display: 'block', marginBottom: 12 }}>
      <span style={{ ...rotulo, display: 'flex', justifyContent: 'space-between' }}><span>{label}</span><span>{fmt(value)}</span></span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={e => onChange(parseFloat(e.target.value))}
        onPointerUp={onEnd} onKeyUp={onEnd}
        style={{ width: '100%', height: 32, touchAction: 'pan-y' }} />
    </label>
  )
}

// Botão de arquivo grande (44px), opcionalmente abrindo a câmera traseira
export function BotaoArquivo({ children, accept, onFile, camera, ativo }) {
  return (
    <label style={{ ...btn(ativo), display: 'inline-flex', alignItems: 'center' }}>
      {children}
      <input type="file" accept={accept} capture={camera ? 'environment' : undefined} style={{ display: 'none' }}
        onChange={e => { const f = e.target.files && e.target.files[0]; e.target.value = ''; if (f) onFile(f) }} />
    </label>
  )
}
