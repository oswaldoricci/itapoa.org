// Coletor de dados públicos da Câmara Municipal de Itapoá-SC.
// Lê a API pública do SAPL (sapl.itapoa.sc.leg.br/api/) e gera site/camara/dados.js.
// Uso: node coletor/coletar.mjs        (Node 18+; sem dependências)

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CONFIG, classificar, tema, achaBairro, achaRua } from './regras.mjs';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SITE = path.join(RAIZ, 'site', 'camara');
const API = CONFIG.sapl + '/api/';

// ---------- HTTP ----------
async function get(caminho, q = {}, tentativa = 1) {
  const u = new URL(caminho.startsWith('http') ? caminho : API + caminho);
  for (const k in q) u.searchParams.set(k, q[k]);
  try {
    const r = await fetch(u, { headers: { Accept: 'application/json', 'User-Agent': 'coletor-transparencia-itapoa' } });
    if (!r.ok) throw new Error(`HTTP ${r.status} em ${u}`);
    return await r.json();
  } catch (e) {
    if (tentativa >= 4) throw e;
    await new Promise(res => setTimeout(res, 1500 * tentativa));
    return get(caminho, q, tentativa + 1);
  }
}
async function todos(caminho, q = {}) {
  const out = []; let page = 1;
  while (true) {
    const d = await get(caminho, { ...q, page_size: 100, page });
    out.push(...d.results);
    if (!d.pagination?.next_page) break;
    page++;
  }
  return out;
}
async function emLotes(lista, fn, n = 4) {
  const res = new Array(lista.length); let i = 0;
  await Promise.all(Array.from({ length: n }, async () => {
    while (i < lista.length) { const k = i++; res[k] = await fn(lista[k], k); }
  }));
  return res;
}
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);
const ymd = s => (s || '').slice(0, 10);

// ---------- 1. Legislatura, vereadores ----------
log('legislatura e vereadores');
const hoje = new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' });
const legs = await todos('parlamentares/legislatura/', { o: '-numero' });
const leg = legs.find(l => l.data_inicio <= hoje && l.data_fim >= hoje) || legs[0];
const POSSE = leg.data_inicio;

const mandatos = (await todos('parlamentares/mandato/', { legislatura: leg.id })).filter(m => m.titular !== false || m.data_inicio_mandato);
const partidos = Object.fromEntries((await todos('parlamentares/partido/')).map(p => [p.id, p.sigla]));
const filiacoes = await todos('parlamentares/filiacao/');
const autores = await todos('base/autor/');
const autorParl = {}; // autor id -> parlamentar id
for (const a of autores) if (a.tipo === CONFIG.tipoAutorParlamentar && a.object_id) autorParl[a.id] = a.object_id;

// Mesa diretora atual = a de maior id
const mesas = await todos('parlamentares/mesadiretora/', { o: '-id' });
const cargos = Object.fromEntries((await todos('parlamentares/cargomesa/')).map(c => [c.id, c.descricao]));
const mesaAtual = mesas[0] ? await todos('parlamentares/composicaomesa/', { mesa_diretora: mesas[0].id }) : [];
const cargoDe = Object.fromEntries(mesaAtual.map(c => [c.parlamentar, cargos[c.cargo]]));

fs.mkdirSync(path.join(SITE, 'fotos'), { recursive: true });
const V = []; const idxParl = {};
for (const m of mandatos.sort((a, b) => a.parlamentar - b.parlamentar)) {
  if (idxParl[m.parlamentar] !== undefined) continue;
  const p = await get(`parlamentares/parlamentar/${m.parlamentar}/`);
  const fil = filiacoes.filter(f => f.parlamentar === p.id && f.data <= hoje && (!f.data_desfiliacao || f.data_desfiliacao >= hoje))
    .sort((a, b) => b.data.localeCompare(a.data))[0];
  let foto = '';
  if (p.fotografia) {
    try {
      const r = await fetch(p.fotografia.replace(/^http:/, 'https:'));
      if (r.ok) { foto = `fotos/${p.id}.jpg`; fs.writeFileSync(path.join(SITE, foto), Buffer.from(await r.arrayBuffer())); }
    } catch { /* sem foto */ }
  }
  idxParl[p.id] = V.length;
  V.push({
    id: p.id, nome: p.nome_completo, ap: p.nome_parlamentar, part: fil ? partidos[fil.partido] || '' : '',
    mesa: cargoDe[p.id] || '', ini: m.data_inicio_mandato, fim: m.data_fim_mandato, votos: m.votos_recebidos || 0,
    email: p.email || '', tel: p.telefone || p.telefone_celular || '', foto,
    supl: m.data_inicio_mandato > POSSE, // assumiu depois da posse = suplente
    P: 0, A: 0, L: 0, S: 0, cat: { b: 0, c: 0, h: 0, l: 0, e: 0, o: 0 }, vs: 0, vn: 0, va: 0, nv: 0,
  });
}
log(V.length, 'vereadores:', V.map(v => v.ap).join(', '));

// ---------- 2. Proposições ----------
log('proposições');
const tipos = Object.fromEntries((await todos('materia/tipomaterialegislativa/')).map(t => [t.id, t.sigla]));
const anoIni = +POSSE.slice(0, 4), anoFim = +hoje.slice(0, 4);
let materias = [];
for (let ano = anoIni; ano <= anoFim; ano++) materias.push(...await todos('materia/materialegislativa/', { ano }));
const todasMaterias = materias; // usadas também para descrever as matérias votadas
materias = materias.filter(m => m.data_apresentacao >= POSSE && m.data_apresentacao <= hoje);

const items = []; // [id, rotulo, ementa, yyyymmdd, cat, tema, [idx vereadores], bairro, rua]
const bairroCont = {}; const temaCont = {};
const ruasMap = {}; // chave rua|tema -> {r,b,th,ids:Set}
for (const m of materias.sort((a, b) => b.data_apresentacao.localeCompare(a.data_apresentacao) || b.id - a.id)) {
  const sigla = tipos[m.tipo];
  const autoresV = [...new Set(m.autores.map(a => idxParl[autorParl[a]]).filter(x => x !== undefined))];
  if (!autoresV.length) continue; // só o que foi assinado por vereador(a) desta legislatura
  const cat = classificar(sigla, m.ementa);
  if (!cat) continue;
  const ementa = m.ementa.replace(/\s+/g, ' ').trim();
  const th = (cat === 'b' || cat === 'c') ? tema(ementa) : '';
  const bairro = (cat === 'b' || cat === 'c') ? achaBairro(ementa) : '';
  const rua = (cat === 'b' || cat === 'c') ? achaRua(ementa) : null;
  const k = items.length;
  items.push([m.id, `${sigla} ${m.numero}/${m.ano}`, ementa, m.data_apresentacao.replaceAll('-', ''), cat, th, autoresV, bairro, rua ? rua.nome : '']);
  for (const i of autoresV) V[i].cat[cat]++;
  if (bairro) bairroCont[bairro] = (bairroCont[bairro] || 0) + 1;
  if (th) temaCont[th] = (temaCont[th] || 0) + 1;
  if (cat === 'b' && rua) {
    const ch = rua.chave + '|' + th;
    const r = ruasMap[ch] ||= { th, ids: [], bs: {}, nomes: {} };
    r.ids.push(k); if (bairro) r.bs[bairro] = (r.bs[bairro] || 0) + 1;
    r.nomes[rua.nome] = (r.nomes[rua.nome] || 0) + 1; // mostra a grafia mais usada
  }
}
const catot = { b: 0, c: 0, h: 0, l: 0, e: 0, o: 0 };
for (const it of items) catot[it[4]]++;
const rep = Object.values(ruasMap).filter(r => r.ids.length >= CONFIG.minRepetidos).map(r => {
  const its = r.ids.map(i => items[i]);
  const datas = its.map(i => i[3]).sort();
  return {
    r: Object.entries(r.nomes).sort((a, b) => b[1] - a[1] || b[0].length - a[0].length)[0][0], b: Object.entries(r.bs).sort((a, b) => b[1] - a[1])[0]?.[0] || '', th: r.th, n: r.ids.length,
    a: new Set(its.flatMap(i => i[6])).size, d0: datas[0], d1: datas.at(-1), ids: r.ids,
  };
}).sort((a, b) => b.n - a.n || b.d1.localeCompare(a.d1));
log(items.length, 'proposições de vereadores;', rep.length, 'ruas com pedidos repetidos');

// ---------- 3. Sessões e presença ----------
log('sessões e presença');
const sessoes = (await todos('sessao/sessaoplenaria/', { legislatura: leg.id }))
  .filter(s => CONFIG.tiposSessaoPlenario.includes(s.tipo) && s.data_inicio <= hoje && s.iniciada)
  .sort((a, b) => a.data_inicio.localeCompare(b.data_inicio));
const semreg = []; const sessOk = [];
await emLotes(sessoes, async s => {
  let pres = await todos('sessao/presencaordemdia/', { sessao_plenaria: s.id });
  if (!pres.length) pres = await todos('sessao/sessaoplenariapresenca/', { sessao_plenaria: s.id });
  s._pres = new Set(pres.map(p => p.parlamentar));
});
for (const s of sessoes) {
  if (!s._pres.size) { semreg.push({ d: s.data_inicio, n: s.__str__.replace(/ da \d+ª Sessão Legislativa.*$/, '') }); continue; }
  sessOk.push({ d: s.data_inicio, id: s.id });
  // O SAPL não registra licenças. Regra usada (explicada no site):
  // - titular ausente com suplente do MESMO partido presente na sessão = afastado (L), não falta;
  // - suplente só tem a sessão contada quando um titular do seu partido está ausente (ocupando a vaga).
  const suplPresentes = V.filter(v => v.supl && s._pres.has(v.id));
  for (const v of V) {
    if (s.data_inicio < v.ini || (v.fim && s.data_inicio > v.fim)) continue;
    const presente = s._pres.has(v.id);
    if (v.supl) {
      const vagaAberta = V.some(t => !t.supl && t.part === v.part && !s._pres.has(t.id));
      if (!vagaAberta && !presente) continue;
      v.S++; if (presente) v.P++; else v.A++;
    } else if (!presente && suplPresentes.some(sp => sp.part === v.part)) {
      v.L++;
    } else {
      v.S++; if (presente) v.P++; else v.A++;
    }
  }
}
log(sessOk.length, 'sessões com presença;', semreg.length, 'sem registro');

// ---------- 4. Votações nominais em plenário ----------
log('votações');
const ordemInfo = {}; const expInfo = {};
await emLotes(sessoes, async s => {
  for (const o of await todos('sessao/ordemdia/', { sessao_plenaria: s.id })) ordemInfo[o.id] = { m: o.materia, d: s.data_inicio };
  for (const e of await todos('sessao/expedientemateria/', { sessao_plenaria: s.id })) expInfo[e.id] = { m: e.materia, d: s.data_inicio };
});
const votacoes = {}; // votacao id -> {votos: {parl: voto}, m, d}
await emLotes(V, async v => {
  const vs = await todos('sessao/votoparlamentar/', { parlamentar: v.id });
  for (const x of vs) {
    const info = x.ordem ? ordemInfo[x.ordem] : expInfo[x.expediente];
    if (!info) continue; // não é de sessão plenária desta legislatura (ex.: comissões)
    const vt = votacoes[x.votacao] ||= { votos: {}, m: info.m, d: info.d };
    vt.votos[v.id] = x.voto;
  }
}, 3);
const norm = s => (s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
// Cada votação vira [matéria, data, códigos], com um caractere por vereador (mesma ordem de V):
// S = sim, N = não, A = abstenção, X = não votou (ex.: presidente), - = sem registro.
const codigo = n => n === 'sim' ? 'S' : n === 'nao' ? 'N' : n.startsWith('absten') ? 'A' : n === 'nao votou' ? 'X' : '-';
// Dados das matérias votadas: aproveita as já baixadas e busca só as que faltam (ex.: projetos de 2024 votados em 2025)
const porId = new Map(todasMaterias.map(m => [m.id, m]));
const faltam = [...new Set(Object.values(votacoes).map(vt => vt.m))].filter(id => id && !porId.has(id));
await emLotes(faltam, async id => { try { porId.set(id, await get(`materia/materialegislativa/${id}/`)); } catch { /* fica sem ementa */ } });
let unan = 0;
const mats = {}; // id da matéria -> [rótulo, ementa]
const vot = [];
for (const vt of Object.values(votacoes).sort((a, b) => b.d.localeCompare(a.d))) {
  // "Não votou" (ex.: quem preside a sessão só vota em desempate) não conta para a unanimidade
  const vals = Object.values(vt.votos).map(norm).filter(n => n === 'sim' || n === 'nao' || n.startsWith('absten'));
  if (vals.length && new Set(vals).size === 1) unan++;
  let cod = '';
  for (const v of V) {
    const voto = vt.votos[v.id];
    const c = voto === undefined ? '-' : codigo(norm(voto));
    cod += c;
    if (c === 'S') v.vs++; else if (c === 'N') v.vn++; else if (c === 'A') v.va++; else if (c === 'X') v.nv++;
  }
  if (!mats[vt.m]) {
    const m = porId.get(vt.m);
    mats[vt.m] = m ? [`${tipos[m.tipo]} ${m.numero}/${m.ano}`, m.ementa.replace(/\s+/g, ' ').trim()] : [`Matéria ${vt.m}`, ''];
  }
  vot.push([vt.m, vt.d, cod]);
}
const nvot = vot.length;
log(nvot, 'votações nominais;', unan, 'unânimes');

// ---------- 5. Saída ----------
const bairrosOrd = Object.entries(bairroCont).sort((a, b) => b[1] - a[1]);
const temasOrd = Object.entries(temaCont).sort((a, b) => b[1] - a[1]);
const agora = new Date();
const RX = {
  cidade: CONFIG.cidade, sapl: CONFIG.sapl, ger: hoje,
  gerh: agora.toLocaleString('sv-SE', { timeZone: 'America/Sao_Paulo' }).slice(0, 16).replace(' ', 'T') + '-03:00',
  posse: POSSE, leg: leg.__str__, ult: sessOk.at(-1)?.d || '',
  sal: CONFIG.salario, cadeiras: CONFIG.cadeiras,
  v: V, items, catot, rep,
  bairros: bairrosOrd.map(x => x[0]), bairrosn: bairrosOrd.map(x => x[1]),
  temas: Object.fromEntries(temasOrd),
  nsess: sessOk.length, semreg, nvot, unan,
  vot, mats,
};
fs.writeFileSync(path.join(SITE, 'dados.js'), 'window.RX=' + JSON.stringify(RX) + ';\n');
log('gravado site/camara/dados.js', (fs.statSync(path.join(SITE, 'dados.js')).size / 1024).toFixed(0), 'KB');
