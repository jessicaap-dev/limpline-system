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
