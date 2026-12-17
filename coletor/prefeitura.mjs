// Coletor do Olho na Prefeitura: receitas e despesas (API de Dados Abertos do portal) e limites (Tesouro Nacional).
// Junta os resumos de salários e obras de coletor/manual/ e gera site/prefeitura/dados.js.
// Uso: node coletor/prefeitura.mjs     (Node 18+; sem dependências)
// A primeira execução leva uns 9 minutos: o portal pede 10 segundos entre acessos. Depois, cerca de 2 minutos.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CONFIG, ORIGENS, TRIBUTOS, EH_TRIBUTO, contaBase, nomeOrgao, tipoCredor } from './regras-prefeitura.mjs';

const DIR = path.dirname(fileURLToPath(import.meta.url));
const SAIDA = path.join(DIR, '..', 'site', 'prefeitura', 'dados.js');
const MESES = path.join(DIR, 'manual', 'meses.json'); // totais dos meses já fechados, para não baixar tudo de novo
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);
const r2 = n => Math.round(n * 100) / 100;
const soma = (a, k) => a.reduce((s, x) => s + Number(x[k] || 0), 0);
const dormir = ms => new Promise(r => setTimeout(r, ms));
const lerJson = (f, padrao) => fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : padrao;

// ---------- datas ----------
const agora = new Date();
const hoje = agora.toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' });
const maisMes = (ym, n) => { const [a, m] = ym.split('-').map(Number); return new Date(Date.UTC(a, m - 1 + n, 1)).toISOString().slice(0, 7); };
const fimMes = ym => { const [a, m] = ym.split('-').map(Number); return new Date(Date.UTC(a, m, 0)).toISOString().slice(0, 10); };
const br = ymd => ymd.split('-').reverse().join('/');
// Mês de referência: o último fechado. Nos primeiros 5 dias usa o anterior, porque os lançamentos ainda estão chegando.
const ref = maisMes(hoje.slice(0, 7), Number(hoje.slice(8)) <= 5 ? -2 : -1);
const ano = ref.slice(0, 4), antes = String(ano - 1);

// ---------- HTTP ----------
let ultimo = 0;
async function portal(recurso, de, ate, tentativa = 1) {
  const falta = ultimo + CONFIG.espera - Date.now();
  if (falta > 0) await dormir(falta);
  const u = `${CONFIG.api}${recurso}?dataInicial=${br(de)}&dataFinal=${br(ate)}`;
  try {
    const r = await fetch(u, { headers: { Accept: 'application/json', 'User-Agent': 'coletor-transparencia-itapoa' }, signal: AbortSignal.timeout(120000) });
    const d = await r.json();
    if (!r.ok || d.status !== 'ok' || !Array.isArray(d.retorno)) throw new Error(`HTTP ${r.status} em ${u}: ${JSON.stringify(d).slice(0, 150)}`);
    return d.retorno;
  } catch (e) {
    if (tentativa >= 3) throw e;
    log('nova tentativa:', e.message);
    ultimo = Date.now() + 20000 * tentativa;
    return portal(recurso, de, ate, tentativa + 1);
  } finally { ultimo = Math.max(ultimo, Date.now()); }
}
const tesouro = async q => {
  const r = await fetch(CONFIG.siconfi + q, { signal: AbortSignal.timeout(120000) });
  if (!r.ok) throw new Error(`HTTP ${r.status} no Siconfi`);
  return (await r.json()).items;
};

// ---------- resumos ----------
const agrupar = (linhas, regras) => {
  const o = new Map(regras.map(([n]) => [n, 0]));
  for (const x of linhas) { const c = contaBase(x.contaCodigo); const n = regras.find(([, re]) => re.test(c))[0]; o.set(n, o.get(n) + Number(x.valorArrecadado)); }
  return [...o].map(([n, v]) => [n, r2(v)]);
};
const tributos = rec => rec.filter(x => EH_TRIBUTO.test(contaBase(x.contaCodigo)));

// ---------- 1. meses ----------
const guardados = lerJson(MESES, {});
const lista = [];
for (let m = CONFIG.inicio; m <= ref; m = maisMes(m, 1)) lista.push(m);
async function baixarMes(m) {
  const rec = await portal('receitas', `${m}-01`, fimMes(m));
  const desp = await portal('despesas', `${m}-01`, fimMes(m));
  if (!rec.length || !desp.length) throw new Error(`mês ${m} veio vazio`);
  guardados[m] = { r: r2(soma(rec, 'valorArrecadado')), t: r2(soma(tributos(rec), 'valorArrecadado')), p: r2(soma(desp, 'valorPago')) };
  log(m, JSON.stringify(guardados[m]));
}
const recentes = new Set(lista.slice(-2)); // os 2 últimos meses são sempre conferidos de novo
for (const m of lista) if (!guardados[m] || recentes.has(m)) await baixarMes(m);

// ---------- 2. ano até o mês de referência ----------
const ate = fimMes(ref), ateAntes = fimMes(`${antes}-${ref.slice(5)}`);
log(`acumulado de ${ano} até ${ate}`);
const rec = await portal('receitas', `${ano}-01-01`, ate);
const recAntes = await portal('receitas', `${antes}-01-01`, ateAntes);
const desp = await portal('despesas', `${ano}-01-01`, ate);
const despAntes = await portal('despesas', `${antes}-01-01`, ateAntes);
const orcR = await portal('receitasOrcadas', `${ano}-01-01`, `${ano}-12-31`);

// Se a Prefeitura corrigiu meses antigos, a soma dos meses deixa de bater com o ano: baixa o ano de novo.
const doAno = lista.filter(m => m.startsWith(ano));
const confere = () => {
  const d = (k, total) => Math.abs(doAno.reduce((s, m) => s + guardados[m][k], 0) - total) / total;
  return Math.max(d('r', soma(rec, 'valorArrecadado')), d('p', soma(desp, 'valorPago')));
};
if (confere() > 0.002) {
  log('meses antigos mudaram; baixando o ano de novo');
  for (const m of doAno) if (!recentes.has(m)) await baixarMes(m);
}
const diferenca = confere();
log('diferença entre a soma dos meses e o ano:', (100 * diferenca).toFixed(3) + '%');
if (diferenca > 0.02) throw new Error('a soma dos meses não bate com o total do ano; dados não publicados');
fs.writeFileSync(MESES, JSON.stringify(guardados, null, 1) + '\n');

// ---------- 3. despesas: órgãos, tipos e fornecedores ----------
const por = (linhas, chave) => { const o = new Map(); for (const x of linhas) { const k = chave(x); o.set(k, (o.get(k) || 0) + Number(x.valorPago)); } return o; };
const orgA = por(despAntes, x => nomeOrgao(x.orgaoDescricao));
const orgaos = [...por(desp, x => nomeOrgao(x.orgaoDescricao))].sort((a, b) => b[1] - a[1]).map(([n, v]) => [n, r2(v), r2(orgA.get(n) || 0)]);
const tipos = Object.fromEntries([...por(desp, x => tipoCredor(x.nomeCredor, x.cpfCnpjCredor))].map(([k, v]) => [k, r2(v)]));

const forn = new Map();
for (const x of desp) {
  if (tipoCredor(x.nomeCredor, x.cpfCnpjCredor) !== 'forn') continue;
  const raiz = x.cpfCnpjCredor.slice(0, 10); // matriz e filiais juntas
  if (!forn.has(raiz)) forn.set(raiz, { nome: x.nomeCredor, v: 0, e: 0, org: new Map() });
  const f = forn.get(raiz), o = nomeOrgao(x.orgaoDescricao);
  f.v += Number(x.valorPago); f.e += Number(x.valorEmpenhado) - Number(x.valorAnulado);
  f.org.set(o, (f.org.get(o) || 0) + Number(x.valorPago));
}
const fornecedores = [...forn.values()].sort((a, b) => b.v - a.v).slice(0, CONFIG.nFornecedores).map(f => ({
  n: f.nome.replace(/\d{9,}/g, '').replace(/\s+/g, ' ').trim(), // MEI às vezes traz o CPF no nome
  v: r2(f.v), o: [...f.org].filter(o => o[1] > 0).sort((a, b) => b[1] - a[1]).map(([n, v]) => [n, r2(v)]),
}));

// ---------- 4. Tesouro Nacional: população e limite de gasto com pessoal ----------
const anterior = fs.existsSync(SAIDA) ? JSON.parse(fs.readFileSync(SAIDA, 'utf8').replace(/^window\.PX=/, '').replace(/;\s*$/, '')) : {};
let tn = anterior.tn || null;
try {
  const base = `&id_ente=${CONFIG.ibge}`;
  const ultimoPeriodo = async (monta, max) => {
    for (const a of [ano, antes]) for (let p = max; p >= 1; p--) { const i = await tesouro(monta(a, p)); if (i.length) return { a: +a, p, i }; }
    throw new Error('sem relatório no Siconfi');
  };
  const rgf = await ultimoPeriodo((a, p) => `rgf?an_exercicio=${a}&in_periodicidade=Q&nr_periodo=${p}&co_tipo_demonstrativo=RGF&no_anexo=RGF-Anexo%2001&co_poder=E${base}`, 3);
  const pc = re => rgf.i.find(x => re.test(x.conta) && x.coluna === '% sobre a RCL Ajustada')?.valor;
  const pessoal = pc(/^DESPESA TOTAL COM PESSOAL/), limite = pc(/^LIMITE MÁXIMO/), alerta = pc(/^LIMITE DE ALERTA/);
  if (!pessoal || !limite || !alerta) throw new Error('formato do Siconfi mudou');
  tn = { pop: rgf.i[0].populacao, pa: rgf.a, pp: rgf.p, pessoal, limite, alerta };
} catch (e) { log('Tesouro Nacional indisponível, mantendo os dados anteriores:', e.message); }

// ---------- 5. saída ----------
const ult12 = lista.slice(-12), dias12 = ult12.reduce((s, m) => s + Number(fimMes(m).slice(8)), 0);
const PX = {
  ger: hoje, gerh: agora.toISOString(), portal: CONFIG.portal, ref, ano: +ano,
  meses: lista.map(m => [m, guardados[m].r, guardados[m].p, guardados[m].t]),
  rec: r2(soma(rec, 'valorArrecadado')), recA: r2(soma(recAntes, 'valorArrecadado')),
  pago: r2(soma(desp, 'valorPago')), pagoA: r2(soma(despAntes, 'valorPago')),
  emp: r2(soma(desp, 'valorEmpenhado') - soma(desp, 'valorAnulado')), orc: r2(soma(orcR, 'valorOrcado')),
  interno: r2(soma(rec.filter(x => /^4[78]/.test(contaBase(x.contaCodigo))), 'valorArrecadado')),
  origens: agrupar(rec, ORIGENS),
  trib: r2(soma(tributos(rec), 'valorArrecadado')), tribA: r2(soma(tributos(recAntes), 'valorArrecadado')),
  tribs: agrupar(tributos(rec), TRIBUTOS), dia: r2(ult12.reduce((s, m) => s + guardados[m].t, 0) / dias12),
  orgaos, tipos, fornecedores, nforn: forn.size, tn,
  sal: lerJson(path.join(DIR, 'manual', 'salarios.json'), null),
  obras: lerJson(path.join(DIR, 'manual', 'obras.json'), null),
};
const texto = JSON.stringify(PX);
// Trava de privacidade: nada com formato de CPF pode sair daqui
if (/\d{3}\.\d{3}\.\d{3}-\d{2}/.test(texto)) throw new Error('CPF encontrado na saída; dados não publicados');
fs.mkdirSync(path.dirname(SAIDA), { recursive: true });
fs.writeFileSync(SAIDA, 'window.PX=' + texto + ';\n');
log('gravado site/prefeitura/dados.js', (texto.length / 1024).toFixed(0), 'KB');
