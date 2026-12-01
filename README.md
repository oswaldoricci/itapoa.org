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
.github/workflows/atualizar.yml   roda o coletor 2× por dia e publica no GitHub Pages
```

## Rodar no seu computador

Precisa só do [Node.js](https://nodejs.org) 18 ou mais novo. Não há pacotes para instalar.

```powershell
node coletor/coletar.mjs
```

Leva cerca de 3 minutos. Depois abra `site/index.html` no navegador.

## Publicar de graça (GitHub Pages)

1. Crie um repositório no GitHub e envie esta pasta.
2. Em **Settings → Pages**, escolha **Source: GitHub Actions**.
3. Em **Actions**, rode o workflow **Atualizar dados** (ou espere o horário agendado).

O robô atualiza os dados às 05h e às 17h (horário de Brasília).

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
