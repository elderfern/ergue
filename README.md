# Ergue – orçamento e obras

Das medidas da planta ao orçamento, lista de insumos, contrato, cronograma e cobrança por etapa. Cobre o MVP do PRD (P0 e P1).

## Testar no seu computador

Instale o [Node.js](https://nodejs.org) (versão 22.18 ou mais nova) e tenha Chrome ou Edge. No Windows, abra `testar.bat`. No Mac ou Linux:

```sh
npm install && npm run testar
```

Abra http://localhost:3000 e entre com `teste@ergue.com` e `ergue-teste`. Os dados ficam em `dados-teste/`; apague a pasta para recomeçar do zero.

## Demonstração em uma página

`npm run demo` gera `demo/saida/index.html`: as telas do sistema com dados fictícios, tudo no navegador, sem servidor. `demo/banco.ts` repete as regras de `src/app/acoes` e `src/lib/consultas.ts`; mudou lá, mude aqui.

## Link de teste, sem servidor próprio

Com o código no GitHub, crie uma conta em [render.com](https://render.com), escolha **New › Blueprint**, selecione o repositório e informe `ADMIN_EMAIL` e `ADMIN_SENHA` (8 caracteres ou mais). O `render.yaml` cuida do resto. O plano gratuito dorme sem uso e apaga o banco depois de um período: serve só para teste.

## Colocar no ar

Num servidor com Docker e um domínio apontado para ele:

```sh
cp .env.exemplo .env   # preencha DOMINIO, SENHA_BANCO, ADMIN_EMAIL e ADMIN_SENHA
docker compose up -d --build
```

Sobe o sistema com HTTPS e backup diário na pasta `backups/`. Copie essa pasta para fora do servidor.

## Rodar no computador

Precisa de Node 22.18+, PostgreSQL e Chrome ou Chromium.

```sh
cp .env.exemplo .env   # preencha DATABASE_URL, ADMIN_EMAIL, ADMIN_SENHA e CHROMIUM_PATH
npm install && npm run migrar && npm run dev
```

## Antes do primeiro orçamento de verdade

1. **Empresa:** documento, telefone, Pix, margem, sinal, sábados, garantia e foro.
2. **Cadastros:** diárias, consumos e rendimentos vêm com **números de exemplo**. Cada um fica marcado até ser aberto e salvo.
3. **Calibrar** com 3 orçamentos antigos do caderno.
4. **Contrato:** um advogado revisa o modelo, que se edita em Empresa.
5. **Backup:** rode `scripts/testar-backup.sh` no servidor.

## Serralheria

Portões, portas, grades, guarda-corpo e corrimão são lançados por peça (largura, altura, quantas), no passo Medidas. Em cada serviço, o cadastro diz como contar o insumo: quadro em volta, barras a cada tantos centímetros, por peça ou por m². As barras saem do encaixe real dos cortes (`src/lib/corte.ts`), e o PDF "Lista de corte" vai para o serralheiro. Estrutura e cobertura metálica são por m²: o dimensionamento da estrutura é do responsável técnico.

## Como o código se divide

- `src/lib/calculo.ts` e `cronograma.ts`: as contas, sem tela nem banco. Testes em `testes/` (`npm test`).
- `src/app/acoes/`: tudo o que grava. `src/lib/consultas.ts`: tudo o que lê.
- `src/lib/pdf.ts`: os documentos. `db/`: tabelas e modelo de contrato.
- `src/componentes/`: as telas.

## Decisões que o PRD deixava em aberto

- **Ambientes** ficam dentro do orçamento, não da obra, para cada versão guardar as próprias medidas.
- **Insumo** repetido na mesma etapa é somado antes de arredondar para a embalagem.
- **Parede entre dois ambientes** é levantada uma vez e revestida dos dois lados: há um campo para descontar o trecho já contado.
- **Espera** (cura) corre em dias corridos; o resto, em dias de trabalho.
- **Arquivos** ficam no PostgreSQL, então um backup só cobre tudo. Para poucas obras basta.

Esqueceu a senha: `NOVA_SENHA=... npm run senha`.
