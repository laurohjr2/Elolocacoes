import fs from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { scryptSync, randomBytes } from "node:crypto";
import { duration, initial, charges, validate } from "./public/core.js";
import assert from "node:assert/strict";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
const dir = process.argv[2];
async function read(group) {
  const files = fs.globSync(dir + "/**/" + group + "_*.pdf");
  const paths = [...files];
  assert.equal(paths.length, 1, "Selecione exatamente um PDF de " + group);
  const pdf = await getDocument({
    data: new Uint8Array(fs.readFileSync(paths[0])),
    verbosity: 0,
    isEvalSupported: false,
  }).promise;
  const rows = [];
  for (let i = 1; i <= pdf.numPages; i++) {
    let row;
    for (const item of (await (await pdf.getPage(i)).getTextContent()).items) {
      const val = item.str.trim(),
        x = Math.round(item.transform[4]);
      if (!val) continue;
      if (
        group === "locacoes" &&
        row?.[44] === "Código" &&
        item.transform[5] < 530 &&
        x !== 44
      )
        row = rows.at(-2);
      if (x === 44 || x === 40) {
        row = {};
        rows.push(row);
      }
      if (row) row[x] = [row[x], val].filter(Boolean).join(" ");
    }
  }
  await pdf.destroy();
  return rows;
}
const br = (s) =>
  Math.round(
    100 *
      Number(
        s
          .match(/-?R\$ [\d.]+,\d\d/)[0]
          .replace("R$ ", "")
          .replaceAll(".", "")
          .replace(",", "."),
      ),
  );
const cents = (s) => {
  assert(/^\d+\.\d\d$/.test(s));
  return Math.round(+s * 100);
};
const iso = (s) => s.slice(0, 10).split("/").reverse().join("-");
const plate = /^[A-Z]{3}\d[0-9A-Z]\d\d$/;
const d = {
  ...initial(),
  admin: "Gestor",
  name: "Elo • Teste 2026",
  statements: {},
  reportMonth: "2026-12",
};
for (const row of await read("frota")) {
  const [
    p,
    brand,
    model,
    year,
    category,
    reportedStatus,
    km,
    price,
    expense,
    services,
    revenue,
  ] = Object.values(row);
  if (!plate.test(p)) continue;
  d.cars.push({
    id: d.cars.length + 1,
    name: brand + " " + model,
    plate: p,
    brand,
    model,
    year,
    category,
    reportedStatus,
    km,
    price,
    weekly: (cents(price) * 7) / 100,
    expense,
    services,
    revenue,
  });
}
const car = (p) => d.cars.find((c) => c.plate === p);
let o;
for (const row of await read("repasse")) {
  const [a, p, n, b, j, g, e, f, l, status] = Object.values(row);
  if (a.startsWith("Proprietário:")) {
    o = { id: d.owners.length + 1, name: a.split(": ")[1].split(" ·")[0] };
    d.owners.push(o);
  }
  if (a === "Chave PIX") o.pix = p;
  if (a === "Titular") o.holder = p;
  if (a.startsWith("Banco /")) {
    o.bankDetails = p;
    [o.bank, o.agency, o.account] = p.split(" / ");
  }
  if (!plate.test(p)) continue;
  const c = car(p);
  const fixed = f.includes("Fixo");
  Object.assign(c, {
    owner: o.id,
    feeMode: fixed ? "monthly" : "percent",
    fee: fixed ? br(f.split("Fixo")[1]) / 100 : +f.match(/\((\d+)%/)[1],
  });
  d.statements["2026-12:" + c.id] = {
    days: +n,
    base: br(b),
    interest: br(j),
    gross: br(g),
    expense: br(e),
    fee: br(f),
    net: br(l),
    status,
    owner: o.id,
    rule: f.slice(f.indexOf("(") + 1, -1),
  };
}
const loc = await read("locacoes"),
  fin = await read("financeiro");
for (const row of loc) {
  if (!row[44]?.startsWith("LOC-")) continue;
  const c = car(row[368]),
    doc = row[214];
  let driver = d.drivers.find((x) => x.doc === doc);
  if (!driver) {
    driver = { id: d.drivers.length + 1, name: row[89], doc };
    d.drivers.push(driver);
  }
  const r = {
    id: +row[44].slice(4),
    driver: driver.id,
    car: c.id,
    owner: c.owner,
    start: iso(row[413]),
    startTime: row[413].slice(-5),
    end: iso(row[465]),
    endTime: row[465].slice(-5),
    kmStart: row[576],
    kmReturn: row[610],
    price: (cents(row[647]) * 7) / 100,
    originalTotal: cents(row[681]),
    deposit: +row[722],
    share: c.feeMode === "percent" ? 100 - c.fee : 100,
    monthlyFee: c.feeMode === "monthly" ? c.fee : null,
    importBills: [],
  };
  if (row[762] === "Finalizada") {
    r.closed = iso(row[523]);
    r.returnTime = row[523].slice(-5);
  }
  d.rents.push(r);
}
for (const row of fin) {
  if (!row[44]?.startsWith("LOC-")) continue;
  const r = d.rents.find((x) => x.id === +row[44].slice(4));
  assert(r && r.car === car(row[349])?.id, "Vínculo financeiro inválido");
  const paid = row[573] === "pago";
  if (paid) d.paid[r.id + "-import-" + r.importBills.length] = iso(row[705]);
  r.importBills.push({
    due: iso(row[631]),
    label: row[412] === "caucao" ? "Caução" : "Diária",
    method: row[459],
    paidTime: paid ? row[705].slice(-5) : null,
    amount: cents(row[510]),
  });
}
const ex = await read("extrato"),
  lookup = (k) => ex.find((x) => Object.values(x)[0].startsWith(k));
const vehicle = car(lookup("Veículo ")[40].split(" · ")[1]),
  values = lookup("= Faturamento")[548]
    .split("R$ ")
    .slice(1)
    .map((s) => br("R$ " + s));
d.statements["2026-11:" + vehicle.id] = {
  days: +lookup("Faturamento bruto")[185].split(": ")[1],
  base: br(lookup("Receita base")[548]),
  interest: br(lookup("(+)")[548]),
  gross: values[0],
  expense: values[1],
  fee: values[2],
  net: br(lookup("= Líquido")[548]),
  owner: vehicle.owner,
  status: "Pendente",
  rule: d.statements["2026-12:" + vehicle.id].rule,
  details: ex
    .filter((x) => x[44]?.startsWith("LOC-"))
    .map((x) => Object.values(x)),
};
const bills = d.rents.flatMap(charges),
  sum = (rows, key) => rows.reduce((s, x) => s + x[key], 0);
const dec = Object.values(d.statements).slice(0, -1);
console.log(
  "Veículos, proprietários, motoristas, contratos, cobranças, extratos:",
  d.cars.length,
  d.owners.length,
  d.drivers.length,
  d.rents.length,
  bills.length,
  dec.length + 1,
);
assert.deepEqual(
  [d.cars.length, d.owners.length, d.rents.length, bills.length, dec.length],
  [27, 11, 44, 787, 27],
);
assert.equal(
  sum(d.rents, "originalTotal"),
  br(loc.find((x) => x[111]?.startsWith("Receita:"))[111]),
);
const head = fin.find((x) => x[40]?.startsWith("Recebido:"));
assert.equal(
  sum(
    bills.filter((x) => d.paid[x.key]),
    "amount",
  ),
  br(head[40]),
);
assert.equal(
  sum(
    bills.filter((x) => !d.paid[x.key]),
    "amount",
  ),
  br(head[159]),
);
for (const x of Object.values(d.statements)) {
  assert.equal(x.base + x.interest, x.gross);
  assert.equal(x.gross - x.expense - x.fee, x.net);
}
for (const r of d.rents)
  if (!(duration(r) > 0))
    console.log(r.id, r.start, r.startTime, r.end, r.endTime, r.price);
assert.equal(validate(d), undefined);
if (process.argv.includes("--check")) process.exit(0);
const db = new DatabaseSync("data/elo.db", { open: true }),
  login = "teste2026",
  password = randomBytes(15).toString("hex");
if (db.prepare("SELECT id FROM org WHERE login=?").get(login))
  console.log("Teste já importado. A senha anterior foi mantida.");
else {
  db.prepare("INSERT INTO org(login,pass,body) VALUES(?,?,?)").run(
    login,
    scryptSync(password, login, 64).toString("hex"),
    JSON.stringify(d),
  );
  console.log("Guarde o acesso local. Login:", login, "Senha:", password);
}
