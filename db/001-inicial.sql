create table usuario (
  id serial primary key,
  email text not null unique,
  senha text not null
);
create table sessao (
  codigo text primary key,
  usuario_id int not null references usuario on delete cascade,
  expira timestamptz not null
);

create table arquivo (
  id uuid primary key default gen_random_uuid(),
  nome text not null,
  mime text not null,
  conteudo bytea not null,
  criado_em timestamptz not null default now()
);

create table empresa (
  id int primary key check (id = 1),
  nome text not null default 'Ergue',
  responsavel text not null default '',
  documento text not null default '',
  telefone text not null default '',
  endereco text not null default '',
  pix text not null default '',
  logo_id uuid references arquivo,
  margem numeric not null default 0,
  sinal numeric not null default 0,
  validade_dias int not null default 15,
  dias_pagamento int not null default 3,
  sabado boolean not null default false,
  feriados text[] not null default '{}',
  nao_incluido text not null default '',
  garantia text not null default '',
  foro text not null default '',
  modelo_contrato text not null default ''
);

create table cliente (
  id serial primary key,
  nome text not null,
  documento text not null default '',
  whatsapp text not null,
  endereco text not null default ''
);
create table funcao (
  id serial primary key,
  nome text not null,
  diaria bigint not null,
  conferido boolean not null default true
);
create table insumo (
  id serial primary key,
  nome text not null,
  unidade text not null,
  embalagem_nome text not null,
  embalagem_qtd numeric not null check (embalagem_qtd > 0),
  perda numeric not null default 0,
  preco bigint
);
create table servico (
  id serial primary key,
  nome text not null,
  unidade text not null,
  rendimento numeric not null check (rendimento > 0),
  conferido boolean not null default true
);
create table composicao (
  servico_id int not null references servico on delete cascade,
  insumo_id int not null references insumo on delete restrict,
  consumo numeric not null,
  primary key (servico_id, insumo_id)
);
create table equipe (
  servico_id int not null references servico on delete cascade,
  funcao_id int not null references funcao on delete restrict,
  pessoas int not null check (pessoas > 0),
  primary key (servico_id, funcao_id)
);
-- etapas: [{nome, espera, paralela, servicos: [{servicoId, base, fator}]}]
create table modelo (
  id serial primary key,
  nome text not null,
  etapas jsonb not null
);

create table obra (
  id serial primary key,
  cliente_id int not null references cliente on delete cascade,
  nome text not null,
  endereco text not null default '',
  planta_id uuid references arquivo,
  status text not null default 'orcamento' check (status in ('orcamento', 'andamento', 'concluida')),
  inicio date
);
create table orcamento (
  id serial primary key,
  obra_id int not null references obra on delete cascade,
  tipo text not null default 'original' check (tipo in ('original', 'aditivo')),
  numero int not null default 1,
  versao int not null default 1,
  status text not null default 'rascunho' check (status in ('rascunho', 'enviado', 'aprovado', 'recusado', 'vencido')),
  margem numeric not null,
  sinal numeric not null,
  validade_dias int not null,
  validade date,
  nao_incluido text not null default '',
  observacoes text not null default '',
  -- Ambientes, etapas e itens, com a cópia das diárias, consumos e rendimentos usados.
  dados jsonb not null,
  valor bigint not null default 0,
  revisao int not null default 0,
  criado_em timestamptz not null default now(),
  enviado_em date,
  aprovado_em date,
  unique (obra_id, tipo, numero, versao)
);
create unique index um_original_aprovado on orcamento (obra_id) where status = 'aprovado' and tipo = 'original';

create table etapa (
  id serial primary key,
  obra_id int not null references obra on delete cascade,
  orcamento_id int not null references orcamento on delete cascade,
  ordem int not null,
  nome text not null,
  dias numeric not null,
  espera int not null,
  paralela boolean not null,
  pessoas int not null,
  valor bigint not null,
  previsto_inicio date,
  previsto_fim date,
  iniciada_em date,
  concluida_em date,
  atraso int not null default 0,
  atraso_motivo text not null default ''
);
create table parcela (
  id serial primary key,
  obra_id int not null references obra on delete cascade,
  orcamento_id int not null references orcamento on delete cascade,
  etapa_id int unique references etapa on delete cascade,
  descricao text not null,
  valor bigint not null,
  vencimento date,
  cobrada_em date
);
create table pagamento (
  id serial primary key,
  parcela_id int not null references parcela on delete cascade,
  valor bigint not null check (valor > 0),
  data date not null
);
create table foto (
  id serial primary key,
  etapa_id int not null references etapa on delete cascade,
  arquivo_id uuid not null references arquivo
);
create table documento (
  id serial primary key,
  orcamento_id int not null references orcamento on delete cascade,
  etapa_id int references etapa on delete cascade,
  tipo text not null,
  versao int not null,
  arquivo_id uuid not null references arquivo,
  codigo text not null unique,
  expira timestamptz not null,
  criado_em timestamptz not null default now()
);
