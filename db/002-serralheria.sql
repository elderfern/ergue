-- Como o consumo do insumo é contado: por unidade do serviço, por peça, ou em cortes de barra.
alter table composicao add column por text not null default 'quantidade'
  check (por in ('quantidade', 'peca', 'contorno', 'largura', 'vertical', 'horizontal'));
