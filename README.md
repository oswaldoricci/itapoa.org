# Olho na Câmara · Itapoá-SC

Site independente que mostra o que cada vereador de Itapoá fez desde a posse: pedidos por bairro e rua,
pedidos que se repetem, homenagens × trabalho legislativo, presença nas sessões, votos e o subsídio pago.

Todos os números vêm da API pública do sistema legislativo da Câmara (SAPL):
<https://sapl.itapoa.sc.leg.br/api/>. Nada é digitado à mão.

## Estrutura

```
coletor/
  coletar.mjs   baixa os dados da API do SAPL e gera site/dados.js
  regras.mjs    regras de Itapoá: categorias, temas, bairros, ruas, subsídio e nº de cadeiras
site/
  index.html    a página (HTML + CSS + JS, sem dependências)
  dados.js      gerado pelo coletor
  fotos/        fotos oficiais dos vereadores, baixadas do SAPL
wrangler.jsonc  diz à Cloudflare para publicar só a pasta site/
.github/workflows/atualizar.yml   roda o coletor 2× por dia e salva os dados no repositório
```

## Rodar no seu computador

Precisa só do [Node.js](https://nodejs.org) 18 ou mais novo. Não há pacotes para instalar.

```powershell
node coletor/coletar.mjs
```

Leva cerca de 3 minutos. Depois abra `site/index.html` no navegador.

## Como o site é publicado

O site fica em **https://itapoa.org**, hospedado na Cloudflare (Worker `itapoa-org`, ligado a este repositório).

1. O robô do GitHub (**Actions → Atualizar dados**) roda às 05h e às 17h (horário de Brasília), coleta os dados
   e faz um commit com o `site/dados.js` novo. Para rodar na hora: **Actions → Atualizar dados → Run workflow**.
2. A Cloudflare vê o commit e publica a pasta `site/` em cerca de 1 a 2 minutos.

Qualquer mudança enviada para a branch `main` (por exemplo, na página) também é publicada sozinha.

## O que revisar de tempos em tempos (`coletor/regras.mjs`)

- **Subsídio**: quando a Câmara publicar uma nova portaria com o valor, acrescente uma linha em `salario.hist`.
- **Bairros**: se aparecer um bairro novo nos pedidos, acrescente em `BAIRROS`.
- **Temas**: as palavras que definem cada tema estão em `TEMAS`; a ordem importa (vale o primeiro que bater).
- **Cadeiras**: a Câmara tem 9 vagas nesta legislatura.

## Limites conhecidos

- O SAPL não registra licenças. O site considera "afastado" o titular ausente quando um suplente do mesmo
  partido está presente na mesma sessão.
- Bairro, rua e tema são lidos do texto de cada pedido; pode haver erro de leitura.
- Uma indicação é só um pedido: o sistema não informa se a Prefeitura atendeu.
- A Mesa Diretora exibida é a que está cadastrada no SAPL.
