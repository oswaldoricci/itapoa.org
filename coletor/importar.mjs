// Importa os arquivos baixados à mão no Portal da Transparência (a consulta de lá exige captcha).
//   node coletor/importar.mjs salarios 2026-11 "D:\Downloads\Relatorio (2).csv"
//   node coletor/importar.mjs obras "D:\Downloads\Relatorio (1).csv" "D:\Downloads\Relatorio.csv"
// Salva só o resumo em coletor/manual/. O CSV original tem a matrícula dos servidores e NUNCA deve ir para o repositório.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { MIN_PESSOAS, FAMILIAS, CARGO_SOZINHO, SERVICO, nomeCargo, chaveCargo, tituloObra } from './regras-prefeitura.mjs';

const DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), 'manual');
const [tipo, ...args] = process.argv.slice(2);
const ler = f => new TextDecoder('windows-1252').decode(fs.readFileSync(f));
const num = s => { const n = Number(s); if (!Number.isFinite(n)) throw new Error(`valor inválido: ${s}`); return n; };
const r2 = n => Math.round(n * 100) / 100;
const mediana = a => { const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const gravar = (nome, o) => { fs.mkdirSync(DIR, { recursive: true }); fs.writeFileSync(path.join(DIR, nome), JSON.stringify(o, null, 1) + '\n'); console.log('gravado coletor/manual/' + nome); };

if (tipo === 'salarios') salarios(...args);
else if (tipo === 'obras') obras(args);
else { console.error('Uso: importar.mjs salarios AAAA-MM arquivo.csv | importar.mjs obras arquivo.csv [...]'); process.exit(1); }

function csv(t) {
  const out = []; let r = [], c = '', q = false;
  for (let i = 0; i < t.length; i++) {
    const h = t[i];
    if (q) { if (h !== '"') c += h; else if (t[i + 1] === '"') { c += '"'; i++; } else q = false; }
    else if (h === '"') q = true;
    else if (h === ';') { r.push(c); c = ''; }
    else if (h === '\n') { r.push(c); out.push(r); r = []; c = ''; }
    else if (h !== '\r') c += h;
  }
  if (c || r.length) { r.push(c); out.push(r); }
  return out;
}

function salarios(mes, arquivo) {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(mes || '') || !arquivo) throw new Error('Informe o mês (AAAA-MM) e o arquivo.');
  const linhas = csv(ler(arquivo)).filter(l => l.length > 1);
  const cab = linhas.shift();
  const col = re => { const i = cab.findIndex(c => re.test(c)); if (i < 0) throw new Error(`coluna ${re} não encontrada`); return i; };
  const iC = col(/^Cargo/), iR = col(/^Rescis/), iF = col(/^F.rias/), iB = col(/Bruto/), i13 = col(/^13/);
  // A matrícula (coluna 0) não é lida. Férias, rescisão e 13º já vêm somados no bruto.
  const regs = linhas.map((l, k) => {
    if (l.length !== cab.length) throw new Error(`linha ${k + 2} com ${l.length} colunas`);
    const extra = num(l[iR]) + num(l[iF]) + num(l[i13]);
    return { cargo: l[iC], bruto: num(l[iB]), extra };
  });
  const porCargo = new Map();
  for (const r of regs) { const k = chaveCargo(r.cargo); if (!porCargo.has(k)) porCargo.set(k, []); porCargo.get(k).push(r); }

  const tipico = rs => rs.filter(r => !r.extra && r.bruto > 0).map(r => r.bruto);
  const linha = (nome, rs, grupo) => {
    const t = tipico(rs);
    return { nome, n: rs.length, med: r2(mediana(t)), max: r2(Math.max(...t)), tot: r2(rs.reduce((s, r) => s + r.bruto, 0)), ...(grupo ? { grupo } : {}) };
  };
  const cargos = [], familias = new Map();
  for (const rs of porCargo.values()) {
    const nome = nomeCargo(rs[0].cargo);
    if (CARGO_SOZINHO.test(nome) && tipico(rs).length) cargos.push(linha(nome, rs));
    else if (tipico(rs).length >= MIN_PESSOAS) cargos.push(linha(nome, rs));
    else {
      const f = FAMILIAS.find(([, re]) => re.test(chaveCargo(rs[0].cargo)))[0];
      if (!familias.has(f)) familias.set(f, { rs: [], c: 0 });
      const x = familias.get(f); x.rs.push(...rs); x.c++;
    }
  }
  // Família que ainda assim fique pequena entra no grupo geral
  const geral = FAMILIAS.at(-1)[0];
  for (const [f, x] of [...familias]) if (f !== geral && tipico(x.rs).length < MIN_PESSOAS) {
    const g = familias.get(geral) || { rs: [], c: 0 }; g.rs.push(...x.rs); g.c += x.c; familias.set(geral, g); familias.delete(f);
  }
  for (const [f, x] of familias) {
    if (tipico(x.rs).length < MIN_PESSOAS) throw new Error(`grupo ${f} ficou com menos de ${MIN_PESSOAS} pessoas`);
    cargos.push(linha(f, x.rs, x.c));
  }
  cargos.sort((a, b) => b.med - a.med);

  const semEst = regs.filter(r => !/^ESTAGI/.test(chaveCargo(r.cargo)));
  const t = tipico(semEst);
  const LIM = [0, 2500, 5000, 7500, 10000, 15000, 20000, 30000, Infinity];
  const faixas = LIM.slice(0, -1).map((de, i) => ({ de, ate: LIM[i + 1] === Infinity ? null : LIM[i + 1], n: t.filter(b => b >= de && b < LIM[i + 1]).length }));
  gravar('salarios.json', {
    mes, registros: regs.length, estagiarios: regs.length - semEst.length, ncargos: porCargo.size,
    folha: r2(regs.reduce((s, r) => s + r.bruto, 0)), med: r2(mediana(t)), comparados: t.length,
    foraComp: regs.filter(r => r.extra).length, semPagto: regs.filter(r => !r.bruto).length, min: MIN_PESSOAS, faixas, cargos,
  });
  console.log(`${regs.length} registros, ${porCargo.size} cargos -> ${cargos.length} linhas publicadas`);
}

function obras(arquivos) {
  if (!arquivos.length) throw new Error('Informe ao menos um arquivo.');
  const mapa = new Map(); let baixado = 0;
  for (const f of arquivos) {
    baixado = Math.max(baixado, fs.statSync(f).mtimeMs);
    // O campo de texto pode ter quebra de linha e aspas soltas: cada registro começa por "ENTIDADE";"n / ano";
    const recs = ler(f).split(/\r?\n(?="[^"\n]+";"\d+ \/ \d{4}";)/).slice(1).map(r => r.trim().replace(/^"|"$/g, '').split('";"'));
    for (const r of recs) {
      if (r.length !== 20) throw new Error(`${f}: registro ${r[1]} com ${r.length} colunas`);
      const id = (/SA.DE/.test(r[0]) ? 'S' : 'P') + r[1].replace(/\s/g, '');
      if (mapa.has(id)) continue; // as linhas seguintes são só outros itens do mesmo contrato
      const ymd = s => s.split('/').reverse().join('-');
      const tit = tituloObra(r[5]);
      mapa.set(id, {
        id, tit, desc: r[11].replace(/\s+/g, ' ').replace(/["”]+$/, '').trim(), emp: [...new Set(r[2].split('; '))].join('; '),
        v: num(r[4]), ini: ymd(r[7]), fim: ymd(r[8]), pct: num(r[9]), sit: r[10].trim(), serv: SERVICO.test(tit) ? 1 : 0, saude: id[0] === 'S' ? 1 : 0,
      });
    }
  }
  const lista = [...mapa.values()].sort((a, b) => b.v - a.v);
  const d = new Date(baixado).toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' });
  gravar('obras.json', { baixado: d, lista });
  console.log(`${lista.length} contratos, ${lista.filter(o => !o.serv).length} obras`);
}
