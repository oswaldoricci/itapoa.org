// Regras do Olho na Prefeitura. É aqui que se ajusta agrupamento, nomes e privacidade.

export const CONFIG = {
  api: 'https://itapoa.atende.net/api/WCPDadosAbertos/',
  portal: 'https://itapoa.atende.net/transparencia/',
  siconfi: 'https://apidatalake.tesouro.gov.br/ords/siconfi/tt/',
  ibge: 4208450,
  espera: 10000,          // o robots.txt do portal pede 10 s entre acessos
  inicio: '2025-01',      // primeiro mês do gráfico
  nFornecedores: 40,
};

const semAc = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '');

// ---------- receitas: de onde vem (contas com 9 na frente são deduções e entram negativas) ----------
export const ORIGENS = [
  ['Impostos e taxas do município', /^411/],
  ['Repasses do Estado (ICMS, IPVA)', /^4172/],
  ['Repasses da União (FPM, SUS, royalties)', /^4171/],
  ['Fundeb (educação)', /^4175/],
  ['Rendimentos de aplicações', /^413/],
  ['Contribuições (previdência dos servidores, iluminação)', /^412/],
  ['Repasses internos à previdência', /^4[78]/],
  ['Outras receitas', /^/],
];
export const TRIBUTOS = [
  ['ISS (serviços)', /^411145/],
  ['ITBI (compra e venda de imóveis)', /^4111253/],
  ['IPTU', /^411125/],
  ['Imposto de Renda retido na fonte', /^41113/],
  ['Taxas', /^4112/],
  ['Contribuição de melhoria', /^4113/],
  ['Outros', /^/],
];
export const EH_TRIBUTO = /^411/;
// Conta de dedução 9xxxx -> conta equivalente 4xxxx (9111... reduz 4111...)
export const contaBase = c => c.replace(/^9/, '4');

// ---------- despesas ----------
export const ORGAOS = [
  [/EDUCACAO/, 'Educação'], [/SAUDE/, 'Saúde'], [/INFRAESTRUTURA/, 'Infraestrutura'], [/FAZENDA/, 'Fazenda'],
  [/IPESI/, 'Previdência dos servidores (Ipesi)'], [/ADMINISTRACAO/, 'Administração'], [/ASSISTENCIA SOCIAL|BEM ESTAR/, 'Assistência Social'],
  [/TURISMO/, 'Turismo e Cultura'], [/GABINETE/, 'Gabinete do Prefeito'], [/CAMARA/, 'Câmara de Vereadores'], [/ESPORTE/, 'Esporte e Lazer'],
  [/DESENVOLVIMENTO/, 'Desenvolvimento Social e Econômico'], [/MEIO AMBIENTE/, 'Meio Ambiente'], [/AGRICULTURA/, 'Agricultura'],
  [/ORDEM PUBLICA/, 'Ordem Pública'], [/PROCURADORIA/, 'Procuradoria Jurídica'], [/PLANEJAMENTO/, 'Planejamento e Urbanismo'],
  [/FUNREBOM/, 'Bombeiros (Funrebom)'], [/PESCA/, 'Pesca'], [/CONTROLE INTERNO/, 'Controle Interno'], [/CRIANCA|INFANCIA/, 'Criança e Adolescente'],
];
export const nomeOrgao = s => { const k = semAc(s).toUpperCase().trim(); return ORGAOS.find(([re]) => re.test(k))?.[1] || s.trim(); };

// Tipo de credor. Pessoa física (CPF ou sem documento) nunca tem nome publicado.
export function tipoCredor(nome, doc) {
  const n = semAc(nome).toUpperCase();
  if (/FOLHA DE PAG/.test(n)) return 'folha';
  if (/PREVIDENCIA SOCIAL|SEGURO SOCIAL/.test(n)) return 'prev';
  if (!/^\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2}$/.test(doc || '')) return 'pf';
  if (/^81\.140\.303|^00\.484\.829|^02\.482\.294/.test(doc) || /ADIANTAMENTO|TRIBUNAL|^BANCO|CAIXA ECONOMICA|AGENCIA DE FOMENTO|^BRDE|^PASEP|RECEITA FEDERAL|MINISTERIO|^FUNDO|^MUNICIPIO/.test(n)) return 'orgao';
  return 'forn';
}

// ---------- salários ----------
export const MIN_PESSOAS = 3;                          // cargo com menos gente que isso é juntado em um grupo
export const CARGO_SOZINHO = /^(Vice-)?Prefeito$/i;    // eleitos: aparecem individualmente
export const chaveCargo = s => semAc(s).toUpperCase()
  .replace(/(\d+)\s*(HS|HRS|HORAS|H)\b/g, '$1H').replace(/\bAG\.\s*/g, 'AGENTE ').replace(/\s+/g, ' ').trim();
// Ordem importa: vale a primeira que bater; a última pega o resto.
export const FAMILIAS = [
  ['Secretários municipais', /^SECRETARI[OA]\(A\) D/],
  ['Diretores, coordenadores, gerentes e assessores', /^(DIRETOR|COORDENADOR|GERENTE|ASSESSOR|CHEFE|SUPERVISOR\(A\)|ENCARREGADO|SECRETARI[OA]|SUBSECRETARI|CONTROLADOR|OUVIDOR|PRESIDENTE)/],
  ['Outros cargos de professor', /PROFESSOR|PEDAGOG|EDUCA|ESCOLAR|INSTRUTOR/],
  ['Outros cargos da saúde', /MEDIC|ODONTO|DENTISTA|ENFERM|FONOAUD|PSICOL|FARMAC|NUTRIC|FISIOTER|TERAPEUTA|SAUDE|VETERIN|BIOQUIM|SANITAR/],
  ['Outros cargos (menos de 3 pessoas em cada)', /^/],
];
const ACENTO = { MEDICO: 'médico', TECNICO: 'técnico', SERVICOS: 'serviços', COMUNITARIO: 'comunitário', SANITARIO: 'sanitário', FARMACEUTICO: 'farmacêutico', BIOQUIMICO: 'bioquímico', EDUCACAO: 'educação', SAUDE: 'saúde', HISTORIA: 'história', MATEMATICA: 'matemática', MAQUINAS: 'máquinas', PUBLICO: 'público', PUBLICOS: 'públicos', FINAIS: 'finais', CIENCIAS: 'ciências', PSICOLOGO: 'psicólogo', ODONTOLOGO: 'odontólogo', ESPECIALIZA: 'especializado', ENDEMIAS: 'endemias', MECANICO: 'mecânico', LIMPESA: 'limpeza' };
const SIGLA = new Set(['PSF', 'CRAS', 'CREAS', 'ESF', 'UBS', 'SUS', 'CAPS', 'EJA', 'TI', 'NASF', 'LIBRAS', 'AEE']);
export function nomeCargo(s) {
  let t = s.replace(/\s+/g, ' ').trim().replace(/(\d+)\s*(hs|hrs|horas|h)\b/gi, '$1h').replace(/\bAG\.\s*/gi, 'AGENTE ').replace(/\bA\. FINAIS/i, 'ANOS FINAIS');
  const act = /\bACT\b/i.test(t); t = t.replace(/\s*\bACT\b/i, '');
  t = t.split(' ').map(p => SIGLA.has(p.toUpperCase()) ? p.toUpperCase() : /^\d+h$/i.test(p) ? p.toLowerCase() : ACENTO[semAc(p).toUpperCase()] || p.toLowerCase()).join(' ');
  t = t.charAt(0).toUpperCase() + t.slice(1).replace('-prefeito', '-Prefeito');
  return act ? `${t} (temporário)` : t;
}

// ---------- obras ----------
// Contratos que o cadastro de obras do portal mistura, mas que são serviços
export const SERVICO = /res[ií]duos|manuten[cç][aã]o predial|natalina|ilumina[cç][aã]o p[uú]blica|elabora[cç][aã]o de projetos/i;
const CORRIGE = [[/ILIMINA/i, 'ILUMINA'], [/\bRESIDUOS\b/i, 'RESÍDUOS'], [/MCMV/i, 'MINHA CASA, MINHA VIDA'], [/HABITACIONAIS/i, 'POPULARES'], [/SEINFRA/i, 'DA SECRETARIA DE INFRAESTRUTURA'], [/2º ETAPA/i, '2ª ETAPA']];
const MINUSC = new Set(['da', 'de', 'do', 'das', 'dos', 'e']);
export function tituloObra(s) {
  let t = s.replace(/^[\s*]+/, '').replace(/\s+/g, ' ').trim();
  for (const [a, b] of CORRIGE) t = t.replace(a, b);
  return t.split(' ').map((p, i) => /^(UBS|I{1,3}|IV|V|VI)$/i.test(p) ? p.toUpperCase() : i && MINUSC.has(p.toLowerCase()) ? p.toLowerCase() : p.charAt(0).toUpperCase() + p.slice(1).toLowerCase()).join(' ');
}
