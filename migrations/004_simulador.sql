-- Rodar no SQL Editor do Supabase (projeto hzsvbkapluywtfwedlae — o usado de fato em produção)
-- Simulador: equipamentos com área da logo, simulações salvas e buckets do Storage.
-- Pode rodar mais de uma vez sem duplicar nada.

-- 1) Equipamentos do simulador (separado do catalogo_itens: linhas e fotos próprias)
create table if not exists public.simulador_equipamentos (
  id uuid primary key default gen_random_uuid(),
  nome text not null,
  linha text not null,
  categoria text not null check (categoria in (
    'toalheiro_auto_corte', 'toalheiro_interfolha', 'saboneteira', 'papel_higienico_rolao',
    'papel_higienico_cai_cai', 'alcool_gel', 'descarte_absorvente', 'guardanapeira', 'outro')),
  superficie text not null default 'clara' check (superficie in ('clara', 'escura')),
  tamanho_logo text not null default 'medio' check (tamanho_logo in ('grande', 'medio')),
  -- 4 cantos da área da logo, em fração da imagem (0 a 1), na ordem:
  -- superior esquerdo, superior direito, inferior direito, inferior esquerdo
  -- ex.: [{"x":0.2,"y":0.3},{"x":0.8,"y":0.3},{"x":0.8,"y":0.6},{"x":0.2,"y":0.6}]
  area_logo jsonb,
  imagem_url text,
  largura_real_cm numeric,
  ativo boolean not null default true,
  ordem int not null default 0,
  created_at timestamptz not null default now()
);
alter table public.simulador_equipamentos disable row level security;

-- 2) Simulações salvas (imagem final + dados para reabrir)
create table if not exists public.simulacoes (
  id uuid primary key default gen_random_uuid(),
  cliente_nome text,
  cliente_cnpj text,
  vendedora text not null,
  tipo text not null check (tipo in ('logo', 'banheiro')),
  imagem_url text not null,
  dados jsonb,
  created_at timestamptz not null default now()
);
alter table public.simulacoes disable row level security;
create index if not exists simulacoes_cliente_cnpj_idx on public.simulacoes (cliente_cnpj);
create index if not exists simulacoes_created_at_idx on public.simulacoes (created_at desc);

-- 3) Buckets do Storage
-- "public" permite abrir um arquivo pelo endereço exato (nome aleatório/UUID);
-- sem policy de SELECT em storage.objects, o site NÃO consegue listar os arquivos.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('simulador-equipamentos', 'simulador-equipamentos', true, 10485760, array['image/png']),
  ('simulacoes', 'simulacoes', true, 15728640, array['image/png', 'image/jpeg'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- Só envio de arquivo novo (sem listar, substituir ou apagar pelo site)
drop policy if exists "simulador upload" on storage.objects;
create policy "simulador upload" on storage.objects
  for insert to anon, authenticated
  with check (bucket_id in ('simulador-equipamentos', 'simulacoes'));

-- 4) Equipamento de teste (imagem provisória servida pelo próprio site)
insert into public.simulador_equipamentos
  (nome, linha, categoria, superficie, tamanho_logo, area_logo, imagem_url, largura_real_cm, ordem)
select
  'Toalheiro Auto Corte (TESTE - imagem provisória)', 'Luxo Branca', 'toalheiro_auto_corte', 'clara', 'grande',
  '[{"x":0.2375,"y":0.215},{"x":0.7625,"y":0.205},{"x":0.765,"y":0.515},{"x":0.235,"y":0.525}]'::jsonb,
  '/simulador/teste-toalheiro.png', 32, 0
where not exists (
  select 1 from public.simulador_equipamentos where imagem_url = '/simulador/teste-toalheiro.png'
);
