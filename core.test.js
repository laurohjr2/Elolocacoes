import { test } from "node:test";
import assert from "node:assert/strict";
import { initial, charges, validate, add, today } from "./public/core.js";
test("semana, fração e caução em centavos", () => {
  const list = charges({
    start: today,
    end: add(9),
    price: 800,
    deposit: 1000,
  });
  assert.deepEqual(
    list.map((c) => c.amount),
    [100000, 80000, 22857],
  );
  assert.equal(list[2].due, add(7));
});
test("conflito e troca no dia da devolução", () => {
  const d = initial(true),
    r = d.rents[0];
  assert.equal(validate(d), undefined);
  const other = { ...r, id: 2000 };
  d.rents.push(other);
  assert.match(validate(d), /reservado/);
  other.start = r.end;
  other.end = add(7, r.end);
  assert.equal(validate(d), undefined);
});
test("proprietário vinculado e placa duplicada", () => {
  const d = initial(true);
  d.cars[0].plate = d.cars[1].plate.toLowerCase();
  assert.match(validate(d), /placa/);
  d.owners = [];
  assert.match(validate(d), /proprietário/);
});
import { duration, plusMonths, total } from "./public/core.js";
test("prazo respeita mês curto e mantém horário", () => {
  assert.equal(plusMonths("2028-01-31T11:23", 1), "2028-02-29T11:23");
  assert.equal(plusMonths("2026-12-22T21:16", 1), "2027-01-22T21:16");
});
test("primeira fração na terça, sexta semanal e arredondamento", () => {
  const r = { start: "2026-12-22", end: "2027-01-22", price: 800, payday: "5" };
  const list = charges(r);
  assert.equal(list[0].amount, 34286);
  assert.equal(list[1].due, "2026-12-25");
  assert.equal(
    list.reduce((s, c) => s + c.amount, 0),
    total(800, 31),
  );
  assert.equal(duration({ ...r, startTime: "12:00", endTime: "12:01" }), 32);
});
test("troca no mesmo dia respeita a hora", () => {
  const d = initial(true),
    r = d.rents[0];
  r.endTime = "10:00";
  const other = {
    ...r,
    id: 2000,
    start: r.end,
    end: r.end,
    startTime: "09:59",
    endTime: "11:00",
  };
  d.rents.push(other);
  assert.match(validate(d), /reservado/);
  other.startTime = "10:00";
  assert.equal(validate(d), undefined);
});
import { payouts, suggestedDates, documentValues } from "./public/core.js";
test("taxa fixa é limitada ao recebido, por proprietário, veículo e mês", () => {
  const r = { car: 1, owner: 2, monthlyFee: 300 };
  const bill = { r, key: "A", paid: "2026-01-01", amount: 20000 };
  const results = payouts([
    bill,
    { ...bill, paid: "2026-01-02" },
    { ...bill, paid: "2026-01-03" },
    { ...bill, r: { ...r, car: 3 }, paid: "2026-01-04" },
    { ...bill, r: { ...r, owner: 5 }, paid: "2026-01-05" },
    { ...bill, paid: "2026-02-01" },
  ]);
  assert.deepEqual(
    results.map((x) => x.net),
    [0, 10000, 20000, 0, 0, 0],
  );
  assert.equal(payouts([{ ...bill, r: { share: 90 } }])[0].net, 18000);
});
test("datas da frota exigem ano, UF, último dígito e consenso", () => {
  const c = {
    id: 1,
    plate: "ABC1A23",
    uf: "SC",
    ipva: "2026-02-20",
    licensing: "2025-10-02",
  };
  const dates = (cars) => suggestedDates(cars, "SC", "AAA0003", 5, 2026);
  assert.deepEqual(dates([c, { ...c, uf: "SP", ipva: "2026-02-05" }]), {
    ipva: c.ipva,
  });
  assert.deepEqual(dates([c, { ...c, id: 3, ipva: "2026-02-05" }]), {});
});
test("extrai identificação do veículo sem preencher dados ausentes", () => {
  const doc = documentValues(
    "placa ABC-1234 Renavam 01234567890 CHASSI 9BG12345678901234",
  );
  assert.equal(doc.plate, "ABC1234");
  assert.equal(doc.renavam, "01234567890");
  assert.equal(doc.chassis, "9BG12345678901234");
  assert.equal(doc.year, undefined);
});
import {
  crlvLayout,
  licenseValues,
  recordService,
  removeService,
  serviceReminders,
} from "./public/core.js";
test("CRLV com legendas e valores separados, ano modelo e UF atual", () => {
  const items = [
    ["DETRAN-", 10, 200],
    ["SC", 34, 200],
    ["CÓDIGO RENAVAM", 10, 170],
    ["ANO FABRICAÇÃO", 10, 140],
    ["ANO MODELO", 90, 140],
    ["MARCA / MODELO / VERSÃO", 10, 110],
    ["PLACA", 10, 80],
    ["COR PREDOMINANTE", 10, 50],
    ["COMBUSTÍVEL", 90, 50],
    ["CHASSI", 90, 80],
    ["00000000001", 10, 155],
    ["2024", 10, 124],
    ["2025", 90, 124],
    ["FIAT/ARGO DRIVE", 10, 90],
    ["ABC1D23", 10, 60],
    ["9BG12345678901234", 90, 60],
    ["AZUL", 10, 30],
    ["ALCOOL/GASOLINA", 90, 30],
  ].map(([str, x, y]) => ({ str, transform: [1, 0, 0, 1, x, y] }));
  assert.deepEqual(
    documentValues(items.map((i) => i.str).join(" "), crlvLayout(items)),
    {
      plate: "ABC1D23",
      brand: "FIAT",
      model: "ARGO DRIVE",
      year: "2025",
      color: "AZUL",
      fuel: "ALCOOL/GASOLINA",
      renavam: "00000000001",
      chassis: "9BG12345678901234",
      uf: "SC",
    },
  );
});
test("CNH reconhece campos identificados", () => {
  const fields = licenseValues(
    "NOME ANA TESTE\nCPF 000.000.000-00\nRG 0000000\nNº REGISTRO 00000000001\nVALIDADE 11/05/2032\nCAT. HAB. AB",
  );
  assert.deepEqual(fields, {
    name: "ANA TESTE",
    doc: "000.000.000-00",
    rg: "0000000",
    cnh: "00000000001",
    expiry: "2032-05-11",
    cnhCategory: "AB",
  });
});
test("manutenção, edição, alertas e exclusão mantêm o odômetro e restauram o limite anterior", () => {
  const d = { cars: [{ id: 1, km: 10000, oil: 11000 }], jobs: [] };
  const j = {
    car: 1,
    date: today,
    name: "Troca de óleo",
    km: 12000,
    nextKm: 12200,
    status: "Agendada",
  };
  recordService(d, j);
  assert.equal(d.cars[0].km, 10000);
  recordService(d, { ...j, id: 1, status: "Concluída" });
  assert.equal(serviceReminders(d)[0].delta, 200);
  recordService(d, { ...j, id: 1, status: "Concluída", nextKm: 20000 });
  assert.equal(serviceReminders(d).length, 0);
  removeService(d, 1);
  assert.equal(d.cars[0].km, 12000);
  assert.equal(d.cars[0].oil, 11000);
});

import { statements } from "./public/reports.js";
test("competência, caução, pró-rata e histórico de repasse", () => {
  const d = {
    cars: [{ id: 1, owner: 1 }],
    owners: [{ id: 1, name: "Teste" }],
    jobs: [],
    paid: { "1-import-0": "2026-02-08", "1-import-2": "2026-01-01" },
    rents: [
      {
        id: 1,
        car: 1,
        start: "2026-01-22",
        end: "2026-02-01",
        monthlyFee: 300,
        importBills: [
          { label: "Diária", amount: 50000, due: "2026-01-23" },
          { label: "Diária", amount: 60000, due: "2026-01-30" },
          { label: "Caução", amount: 70000, due: "2026-01-22" },
        ],
      },
    ],
  };
  assert.equal(statements(d, "2026-01")[0].net, 40000);
  assert.equal(statements(d, "2026-02")[0].gross, 0);
  d.statements = { "2026-01:1": { owner: 1, net: -100 } };
  assert.equal(statements(d, "2026-01")[0].net, -100);
  assert.equal(statements(d, "2026-01", false)[0].net, 40000);
});
