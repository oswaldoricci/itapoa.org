// Regras e configurações específicas de Itapoá-SC.
// Tudo que é "opinião" do site (como agrupar, que tema é cada pedido) fica aqui,
// para que qualquer pessoa possa ler e conferir.

export const CONFIG = {
  cidade: 'Itapoá',
  sapl: 'https://sapl.itapoa.sc.leg.br',
  tipoAutorParlamentar: 1,        // base/tipoautor: 1 = Parlamentar
  tiposSessaoPlenario: [1, 2],    // 1 = Reunião Ordinária, 2 = Reunião Extraordinária (fora: comissões, solenes, audiências)
  cadeiras: 9,                    // número de vagas na Câmara (para o contador de salários)
  minRepetidos: 3,               // mínimo de pedidos na mesma rua e tema para entrar em "pedidos que voltam"
  // Subsídio mensal bruto de cada vereador(a), publicado pela Câmara (Lei Municipal 257/2004 e atualizações).
  salario: {
    hist: [
      { de: '2025-01-01', v: 7957.95, fonte: 'Portaria nº 506/2024', u: 'https://sapl.itapoa.sc.leg.br/norma/4444' },
      { de: '2025-03-01', v: 8345.50, fonte: 'Portaria nº 589/2025', u: 'https://sapl.itapoa.sc.leg.br/norma/4768' },
      { de: '2026-03-01', v: 8625.91, fonte: 'Portarias nº 700/2026 e 708/2026', u: 'https://sapl.itapoa.sc.leg.br/norma/5061' },
    ],
  },
};

// ---------- Categoria de cada proposição ----------
// b = pedidos de melhoria (indicações) · c = perguntas e cobranças (requerimentos)
// h = homenagens · l = propostas de lei · e = emendas a projetos · o = outros
const HOMENAGEM = /aplau|congratul|pesar|falecimento|homenag|parabeniz|louvor|mulher destaque|pr[eê]mio|t[ií]tulo de cidad|cidad[aã]o honor|medalha|denomina|institui o dia|institui a semana|dia municipal|semana municipal|calend[aá]rio oficial|utilidade p[uú]blica/i;
const PROCEDIMENTO = /regime de (tramita|urg)|urg[eê]ncia|retirada de tramita|desarquiv|licen[çc]a|convoca[çc][aã]o|prorroga[çc][aã]o de prazo/i;

export function classificar(sigla, ementa) {
  switch (sigla) {
    case 'IND': return 'b';
    case 'REQ': return HOMENAGEM.test(ementa) ? 'h' : PROCEDIMENTO.test(ementa) ? 'o' : 'c';
    case 'MOC': return HOMENAGEM.test(ementa) ? 'h' : 'o';
    case 'PLO': case 'PLC': case 'PLS': case 'PELO': return HOMENAGEM.test(ementa) ? 'h' : 'l';
    case 'PDL': return HOMENAGEM.test(ementa) ? 'h' : 'o';
    case 'PRE': return 'o';
    case 'EME': case 'SUB': return 'e';
    default: return null; // ofícios, atas, pautas, pareceres, vetos, mensagens do Executivo: fora da conta
  }
}

// ---------- Tema dos pedidos ----------
// A ordem importa: vale o primeiro que bater.
const VIA = String.raw`(?:rua|avenida|estrada|via|vi[aá]rio|travessa|servid[aã]o)`;
export const TEMAS = [
  ['ilu', 'Iluminação', /ilumina|l[aâ]mpada|poste|lumin[aá]ria|refletor|energia el[eé]trica|rede el[eé]trica/i],
  ['agu', 'Drenagem, água e esgoto', /drenag|boca de lobo|bueiro|tubula|galeria|\bvalas?\b|valeta|manilha|esgoto|[aá]gua|alagamento|pluvial|canaleta/i],
  ['tra', 'Trânsito e sinalização', /sinaliz|lombada|redutor|travessia elevada|faixa|sem[aá]foro|tr[aâ]nsito|placa|estacionamento|carga e descarga|ciclovia|ciclofaixa|velocidade|tach[aã]o|tach[oõ]es|transporte coletivo|[oô]nibus|ponto de [oô]nibus/i],
  ['pra', 'Praias e orla', /praia|\borla\b|duna|restinga|salva-vidas|guarda-vidas|n[aá]utica|trapiche|eros[aã]o|mar[ií]tim|miradouro/i],
  ['laz', 'Praças, esporte e lazer', /pra[çc]a|parque|quadra|academia|playground|parquinho|lazer|esport|gin[aá]sio|campo de futebol/i],
  ['sau', 'Saúde', /sa[uú]de|\bubs\b|m[eé]dic|medicament|hospital|vacina|ambul[aâ]ncia|dentist|odonto|farm[aá]cia/i],
  ['edu', 'Educação', /escola|creche|\bcei\b|educa[çc][aã]o|educacional|alunos?\b|professor|transporte escolar|ensino/i],
  ['seg', 'Segurança', /seguran[çc]a p[uú]blica|pol[ií]cia|guarda municipal|c[aâ]meras?|monitoramento|viol[eê]ncia/i],
  ['ani', 'Animais', /animai?s|cachorro|c[aã]es|gatos|castra[çc][aã]o|zoonose/i],
  ['lim', 'Limpeza, roçada e poda', /ro[çc]ada|ro[çc]agem|poda|[aá]rvore|limpeza|capina|mato\b|lixo|entulho|grama|coleta|res[ií]duo|cemit[eé]rio/i],
  ['asf', 'Pavimentação e ruas', new RegExp(String.raw`paviment|asfalt|buraco|patrolamento|ensaibramento|saibro|cascalh|lajota|bloquete|revitaliza|reconstitui|cal[çc]ada|meio-fio|passeio|brita|(?:manuten[çc][aã]o|reparos?|abertura|alargamento|reforma|conserva[çc][aã]o|adequa[çc][aã]o)\b.{0,40}\b${VIA}\b`, 'i')],
];
export function tema(ementa) {
  for (const [k, , re] of TEMAS) if (re.test(ementa)) return k;
  return 'out';
}

// ---------- Bairros ----------
// [nome usado no site, ...outras grafias encontradas nos textos].
export const BAIRROS = [
  ['Figueira do Pontal', 'Figueira'],
  ['Pontal do Norte', 'Pontal do Itapoá', 'Pontal'],
  ['Barra do Saí', 'Barra do Sai'],
  ['Saí Mirim', 'Sai Mirim', 'Say Mirim'],
  ['Saí Guaçu', 'Sai Guaçu'],
  ['Itapema do Norte', 'Itapema'],
  ['São José', 'São José II', 'Sao Jose'],
  ['Rainha do Mar', 'Rainha'],
  ['Princesa do Mar'],
  ['Verdes Mares', 'Jardim Verdes Mares'],
  ['Braço do Norte'],
  ['Vila Guilherme'],
  ['Água Branca'],
  ['Recanto do Farol', 'Farol'],
  ['Centro', 'Itapoá Centro'],
  ['Paese'], ['Maresia', 'Maresias'], ['Samambaial'], ['Continental'], ['Bamerindus'],
  ['Jaguaruna'], ['Cambiju', 'Cambijú'], ['Jaca'], ['Príncipe'], ['Imperador'], ['Itamar'],
];
// Só conta o bairro quando vem depois de "no", "bairro", "balneário" etc., para não confundir
// com nome de rua (Avenida Brasília) ou de órgão ("Centro de Referência").
// Nomes mais longos são testados primeiro, para "Figueira do Pontal" não virar "Pontal".
const PREP = String.raw`(?:\b(?:no|na|do|da|ao|à|bairros?|balne[aá]rio|loteamento|localidade|comunidade|regi[aã]o d[oa])\s+)`;
const escapa = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const RE_BAIRROS = BAIRROS.flatMap(([oficial, ...alts]) => [oficial, ...alts].map(n => ({
  oficial, tam: n.length,
  re: new RegExp(PREP + escapa(n) + String.raw`(?![\wÀ-ú])(?!\s+(?:de|da|do|Municipal)\b)`, 'i'),
}))).sort((a, b) => b.tam - a.tam);
export function achaBairro(ementa) {
  for (const { oficial, re } of RE_BAIRROS) if (re.test(ementa)) return oficial;
  return '';
}

// ---------- Ruas ----------
// Em Itapoá as vias têm número oficial ("Rua 839 Felipe Schimidt"). Quando há número,
// ele é a chave: assim "Rua 839" e "Rua 839 Felipe Schmidt" contam como a mesma rua.
const RE_RUA = /\b(Rua|Avenida|Av\.?|Travessa|Estrada|Servid[aã]o|Alameda|Rodovia)\s+(?:n[º°.]?\s*)?(\d[\d.]*)?\s*([A-ZÁÉÍÓÚÂÊÔÃÕÇ0-9][^,;:()–]*)?/;
// Corta o nome da rua quando começa o resto da frase. (?=\s|$) em vez de \b porque
// \b não funciona depois de letra acentuada ("até").
const PARA = /\s+(?:no|na|nos|nas|localizad[ao]s?|esquina|entre|trecho|pr[oó]xim[oa]s?|proximidades|em frente|com a|com o|e da|e a|e o|e na|e no|até|desde|sentido|bairro|altura|ao lado|junto|executando|visando|para|onde|que|de forma|n[º°]|em toda|em seu|em sua|nas imedia|por meio|por|sob|sobre)(?=\s|$).*$/i;
const semAcento = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '');
export function achaRua(ementa) {
  const m = ementa.match(RE_RUA); if (!m) return null;
  const tipo = m[1].replace(/^Av\.?$/, 'Avenida').replace(/^Servid[aã]o$/, 'Servidão');
  if (tipo === 'Rodovia') {
    const sc = ementa.match(/\b(SC|BR)[\s-]*(\d{3})/i);
    return sc ? { chave: `rod-${sc[1]}${sc[2]}`.toLowerCase(), nome: `Rodovia ${sc[1].toUpperCase()}-${sc[2]}` } : null;
  }
  const num = (m[2] || '').replace(/\./g, '');
  let nome = (m[3] || '').replace(PARA, '').replace(/[\s.]+$/, '').trim();
  nome = nome.split(' ').slice(0, 6).join(' ');
  if (!num && !nome) return null;
  const chave = num ? `${tipo}-${num}` : `${tipo}-${semAcento(nome).toLowerCase()}`;
  return { chave: chave.toLowerCase(), nome: [tipo, num, nome].filter(Boolean).join(' ') };
}
