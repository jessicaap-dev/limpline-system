import { supabase } from '../config'

// Usado enquanto a migração 004 não roda (ou se o Supabase falhar)
export const EQUIP_TESTE = {
  id: 'teste-toalheiro',
  nome: 'Toalheiro Auto Corte (TESTE - imagem provisória)',
  linha: 'Luxo Branca',
  categoria: 'toalheiro_auto_corte',
  superficie: 'clara',
  tamanho_logo: 'grande',
  area_logo: [{ x: 0.2375, y: 0.215 }, { x: 0.7625, y: 0.205 }, { x: 0.765, y: 0.515 }, { x: 0.235, y: 0.525 }],
  imagem_url: '/simulador/teste-toalheiro.png',
  largura_real_cm: 32,
}

export async function fetchEquipamentosSimulador() {
  try {
    const { data, error } = await supabase
      .from('simulador_equipamentos')
      .select('*')
      .eq('ativo', true)
      .order('ordem', { ascending: true })
      .order('nome', { ascending: true })
    if (error) throw error
    const validos = (data || []).filter(e => e.imagem_url && Array.isArray(e.area_logo) && e.area_logo.length === 4)
    return validos.length ? validos : [EQUIP_TESTE]
  } catch (e) {
    console.warn('Simulador: usando equipamento de teste local.', e)
    return [EQUIP_TESTE]
  }
}

export const CATEGORIAS = [
  ['toalheiro_auto_corte', 'Toalheiro auto corte'],
  ['toalheiro_interfolha', 'Toalheiro interfolha'],
  ['saboneteira', 'Saboneteira'],
  ['papel_higienico_rolao', 'Papel higiênico rolão'],
  ['papel_higienico_cai_cai', 'Papel higiênico cai-cai'],
  ['alcool_gel', 'Álcool gel'],
  ['descarte_absorvente', 'Descarte de absorvente'],
  ['guardanapeira', 'Guardanapeira'],
  ['outro', 'Outro'],
]

const MSG_SEM_TABELA = 'As tabelas do simulador ainda não existem neste Supabase. Rode migrations/004_simulador.sql no projeto hzsvbkapluywtfwedlae.'
const traduzir = e => (e && /PGRST205|schema cache|Bucket not found|NoSuchBucket/i.test((e.code || '') + ' ' + (e.message || ''))) ? new Error(MSG_SEM_TABELA) : e

// Admin: todos, inclusive desativados
export async function fetchTodosEquipamentos() {
  const { data, error } = await supabase.from('simulador_equipamentos').select('*')
    .order('linha', { ascending: true }).order('ordem', { ascending: true }).order('nome', { ascending: true })
  if (error) throw traduzir(error)
  return data || []
}

function uuid() {
  if (window.crypto && window.crypto.randomUUID) return window.crypto.randomUUID()
  const b = window.crypto.getRandomValues(new Uint8Array(16))
  b[6] = (b[6] & 15) | 64; b[8] = (b[8] & 63) | 128
  const h = Array.from(b, x => x.toString(16).padStart(2, '0')).join('')
  return h.slice(0, 8) + '-' + h.slice(8, 12) + '-' + h.slice(12, 16) + '-' + h.slice(16, 20) + '-' + h.slice(20)
}

// Envia um canvas como PNG com nome aleatório (UUID) e devolve a URL pública
export async function enviarImagem(bucket, canvas, tipo = 'image/png', qualidade = 0.9) {
  const blob = await new Promise(r => canvas.toBlob(r, tipo, qualidade))
  const nome = uuid() + (tipo === 'image/png' ? '.png' : '.jpg')
  const { error } = await supabase.storage.from(bucket).upload(nome, blob, { contentType: tipo, upsert: false })
  if (error) throw traduzir(error)
  return supabase.storage.from(bucket).getPublicUrl(nome).data.publicUrl
}

export async function salvarEquipamento(eq) {
  const campos = {
    nome: eq.nome.trim(), linha: eq.linha.trim(), categoria: eq.categoria, superficie: eq.superficie,
    tamanho_logo: eq.tamanho_logo, area_logo: eq.area_logo, imagem_url: eq.imagem_url,
    largura_real_cm: eq.largura_real_cm ? Number(eq.largura_real_cm) : null,
    ativo: eq.ativo !== false, ordem: Number(eq.ordem) || 0,
  }
  const q = eq.id
    ? supabase.from('simulador_equipamentos').update(campos).eq('id', eq.id).select().single()
    : supabase.from('simulador_equipamentos').insert(campos).select().single()
  const { data, error } = await q
  if (error) throw traduzir(error)
  return data
}
