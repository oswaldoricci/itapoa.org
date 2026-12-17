# itapoa.org · Olho na Câmara e Olho na Prefeitura

Site independente com dados públicos de Itapoá-SC, em três partes:

- **itapoa.org**: página de entrada.
- **itapoa.org/camara**: o que cada vereador fez desde a posse (pedidos, presença, votos, homenagens).
  Fonte: API do sistema legislativo da Câmara (SAPL), <https://sapl.itapoa.sc.leg.br/api/>.
- **itapoa.org/prefeitura**: impostômetro, receitas, despesas, fornecedores, obras e salários por cargo.
  Fontes: API de Dados Abertos e arquivos do Portal da Transparência, e Tesouro Nacional (Siconfi).

## Estrutura

```
coletor/
  coletar.mjs            Câmara: baixa do SAPL e gera site/camara/dados.js
  regras.mjs             Câmara: categorias, temas, bairros, ruas, subsídio e nº de cadeiras
  prefeitura.mjs         Prefeitura: baixa receitas e despesas e gera site/prefeitura/dados.js
  regras-prefeitura.mjs  Prefeitura: agrupamentos, nomes e regras de privacidade
  importar.mjs           Prefeitura: resume os arquivos de salários e obras baixados à mão
  manual/                resumos gerados pelo importar.mjs e totais dos meses já coletados
site/
  index.html, base.css   página de entrada e estilo comum
  camara/                página, dados e fotos oficiais dos vereadores
  prefeitura/            página e dados
wrangler.jsonc           diz à Cloudflare para publicar só a pasta site/
.github/workflows/atualizar.yml   roda os coletores 2× por dia e salva os dados no repositório
```

## Rodar no seu computador

Precisa só do [Node.js](https://nodejs.org) 18 ou mais novo. Não há pacotes para instalar.

```powershell
node coletor/coletar.mjs
node coletor/prefeitura.mjs
```

Depois abra `site/index.html` no navegador.

## Todo mês: salários e obras

A consulta de salários e de obras no portal exige captcha, então esses dois arquivos são baixados à mão
(salários: um por mês; obras: um por ano) e importados assim:

```powershell
node coletor/importar.mjs salarios 2026-11 "D:\Downloads\salarios.csv"
node coletor/importar.mjs obras "D:\Downloads\obras-2025.csv" "D:\Downloads\obras-2026.csv"
node coletor/prefeitura.mjs
```

O arquivo de salários tem a **matrícula** dos servidores. Ele nunca deve ir para o repositório: o `.gitignore` já
bloqueia `*.csv`, e o importador salva só o resumo por cargo, juntando cargos com menos de 3 pessoas.

## Como o site é publicado

O site fica em **https://itapoa.org**, hospedado na Cloudflare (Worker `itapoa-org`, ligado a este repositório).

1. O robô do GitHub (**Actions → Atualizar dados**) roda às 05h e às 17h (horário de Brasília), coleta os dados
   e faz um commit com os dados novos. Para rodar na hora: **Actions → Atualizar dados → Run workflow**.
2. A Cloudflare vê o commit e publica a pasta `site/` em cerca de 1 a 2 minutos.

Qualquer mudança enviada para a branch `main` (por exemplo, na página) também é publicada sozinha.

## O que revisar de tempos em tempos na Câmara (`coletor/regras.mjs`)

- **Subsídio**: quando a Câmara publicar uma nova portaria com o valor, acrescente uma linha em `salario.hist`.
- **Bairros**: se aparecer um bairro novo nos pedidos, acrescente em `BAIRROS`.
- **Temas**: as palavras que definem cada tema estão em `TEMAS`; a ordem importa (vale o primeiro que bater).
- **Cadeiras**: a Câmara tem 9 vagas nesta legislatura.

## Limites conhecidos da Câmara

- O SAPL não registra licenças. O site considera "afastado" o titular ausente quando um suplente do mesmo
  partido está presente na mesma sessão.
- Bairro, rua e tema são lidos do texto de cada pedido; pode haver erro de leitura.
- Uma indicação é só um pedido: o sistema não informa se a Prefeitura atendeu.
- A Mesa Diretora exibida é a que está cadastrada no SAPL.
