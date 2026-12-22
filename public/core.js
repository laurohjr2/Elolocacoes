export const today = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "America/Sao_Paulo",
}).format(new Date());
export const add = (n, d = today) =>
  new Date(Date.parse(d) + 86400000 * n).toISOString().slice(0, 10);
export const days = (a, b) => (Date.parse(b) - Date.parse(a)) / 86400000;
export const weekdays = [
  "Domingo",
  "Segunda",
  "Terça",
  "Quarta",
  "Quinta",
  "Sexta",
  "Sábado",
];
export function now() {
  return new Intl.DateTimeFormat("sv-SE", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  })
    .format(new Date())
    .replace(" ", "T");
}
export const stamp = (r, k) => r[k] + "T" + (r[k + "Time"] || "00:00");
export function plusMonths(start, months) {
  const [y, m, d] = start.slice(0, 10).split("-").map(Number);
  const last = new Date(Date.UTC(y, m - 1 + months + 1, 0)).getUTCDate();
  return (
    new Date(Date.UTC(y, m - 1 + months, Math.min(d, last)))
      .toISOString()
      .slice(0, 10) + start.slice(10)
  );
}
export function duration(r) {
  const diff =
    Date.parse(stamp(r, "end") + ":00Z") -
    Date.parse(stamp(r, "start") + ":00Z");
  return Math.ceil(diff / 86400000);
}
export function overlaps(r, s) {
  return (
    !s.closed &&
    s.id != r.id &&
    s.car == r.car &&
    stamp(s, "start") < stamp(r, "end") &&
    stamp(r, "start") < stamp(s, "end")
  );
}
export const total = (price, count) =>
  Math.round((Math.round(price * 100) * count) / 7);
export function charges(r) {
  if (r.importBills)
    return r.importBills.map((c, i) => ({
      ...c,
      r,
      key: r.id + "-import-" + i,
    }));
  const count = duration(r),
    list = [];
  if (!(count > 0 && count <= 3660)) return [];
  const first = (Number(r.payday) - new Date(r.start).getUTCDay() + 7) % 7 || 7;
  for (let i = 0; i < count;) {
    const end = Math.min(count, i + (i === 0 ? first : 7));
    list.push({
      due: add(i, r.start),
      label: "Semana " + (list.length + 1),
      amount: total(r.price, end) - total(r.price, i),
    });
    i = end;
  }
  if (+r.deposit)
    list.unshift({
      due: r.start,
      label: "Caução",
      amount: Math.round(r.deposit * 100),
    });
  return list.map((x) => ({ ...x, r, key: r.id + "-" + x.label }));
}
export function validate(d) {
  for (const k of [
    "cars",
    "drivers",
    "owners",
    "jobs",
    "tickets",
    "rents",
    "checks",
  ]) {
    if (
      !Array.isArray(d[k]) ||
      d[k].some((i) => !/^\d+$/.test(i.id)) ||
      new Set(d[k].map((i) => String(i.id))).size !== d[k].length
    )
      return "Registro inválido";
  }
  const plates = new Set();
  for (const c of d.cars) {
    if (!d.owners.some((o) => o.id == c.owner))
      return "Selecione um proprietário";
    const plate = c.plate.toUpperCase().replace(/[- ]/g, "");
    if (!plate || plates.has(plate))
      return "Confira a placa. Ela deve ser única.";
    if (c.feeMode != null) {
      if (
        !["percent", "monthly"].includes(c.feeMode) ||
        c.fee === "" ||
        !(+c.fee >= 0) ||
        !Number.isFinite(+c.fee) ||
        (c.feeMode === "percent" && c.fee > 100)
      )
        return "Taxa de administração inválida";
      if (
        !c.brand?.trim() ||
        !c.model?.trim() ||
        !(+c.price >= 0 && +c.weekly >= 0 && +c.km >= 0)
      )
        return "Confira a marca, modelo, quilometragem e valores";
    }
    plates.add(plate);
  }
  for (const r of d.rents) {
    if (
      r.monthlyFee != null &&
      !(Number.isFinite(+r.monthlyFee) && +r.monthlyFee >= 0)
    )
      return "Taxa mensal inválida";
    if (
      !d.cars.some((c) => c.id == r.car) ||
      !d.drivers.some((c) => c.id == r.driver)
    )
      return "Selecione veículo e motorista";
    if (!(
      duration(r) > 0 &&
      duration(r) <= 3660 &&
      Number.isFinite(+r.price) &&
      +r.price > 0
    ))
      return "Confira o valor e o período de até 10 anos.";
    if (r.payday != null && !/^[0-6]$/.test(r.payday))
      return "Dia de pagamento inválido";
    for (const field of [
      "deposit",
      "share",
      "insurance",
      "cleaning",
      "delay",
      "breach",
    ]) {
      const n = Number(r[field] ?? 0);
      if (
        !Number.isFinite(n) ||
        n < 0 ||
        (["insurance", "share"].includes(field) && n > 100)
      )
        return "Confira os valores e percentuais.";
    }
    if (!r.closed && d.rents.some((s) => overlaps(r, s)))
      return "Veículo já reservado neste período";
  }
}
export function initial(demo = false) {
  const d = {
    name: "Elo Locações",
    admin: "Ricardo Costa",
    cars: [],
    owners: [],
    drivers: [],
    jobs: [],
    tickets: [],
    checks: [],
    rents: [],
    paid: {},
  };
  if (!demo) return d;
  d.owners = ["Costa Veículos", "Marina Alves", "André Torres"].map(
    (name, id) => ({ name, id: id + 1 }),
  );
  d.drivers = [
    "Bruno Martins",
    "Laura Nunes",
    "Daniel Vieira",
    "Ana Ribeiro",
    "Marcos Santos",
    "Julia Dias",
    "Lucas Freitas",
    "Paulo Duarte",
    "Luiza Costa",
    "Rafael Rocha",
    "Pedro Ferreira",
    "Carla Mendes",
    "Gabriel Melo",
    "José Lima",
    "Camila Leal",
    "Matheus Rosa",
    "Felipe Luz",
    "Bianca Silva",
    "Rodrigo Moura",
    "Tiago Castro",
  ].map((name, i) => ({ name, id: i + 1 }));
  const models = [
    "Chevrolet Onix",
    "Hyundai HB20",
    "Fiat Argo",
    "Volkswagen Polo",
    "Renault Kwid",
    "Toyota Corolla",
    "Fiat Cronos",
    "Nissan Versa",
  ];
  for (let i = 0; i < 24; i++) {
    let car = i + 1;
    d.cars.push({
      id: car,
      name: models[i % 8],
      plate: ["RTE", "QJM", "SLA", "RKG"][i % 4] + (i % 9) + "A" + (21 + i),
      owner: (i % 3) + 1,
      year: 2025 - (i % 4),
      km: 12000 + i * 790,
      price: 105 + i,
    });
    if (i < 18) {
      let r = {
        id: 1048 - i,
        driver: car,
        car,
        start: add(-i * 3),
        end: add(28 - i),
        price: 740 + i * 7,
        deposit: 1200,
        share: 70,
      };
      d.rents.push(r);
      for (let c of charges(r))
        if (c.due <= today && (i % 4 || c.due < add(-6))) d.paid[c.key] = c.due;
    }
  }
  d.jobs = [
    {
      id: 1,
      car: 23,
      name: "Revisão preventiva",
      date: add(-1),
      status: "Em oficina",
      cost: 350,
    },
    {
      id: 2,
      car: 24,
      name: "Troca de óleo",
      date: today,
      status: "Em oficina",
      cost: 240,
    },
  ];
  return d;
}

// Aplicar antes do filtro do relatório para não descontar de novo no meio do mês.
export function payouts(receipts) {
  const balances = new Map();
  return [...receipts]
    .sort((a, b) => a.paid.localeCompare(b.paid) || a.key.localeCompare(b.key))
    .map((c) => {
      const { r, amount, paid } = c;
      if (r.monthlyFee == null)
        return { ...c, net: Math.round((amount * r.share) / 100) };
      const group = [r.car, r.owner, paid.slice(0, 7)].join(":");
      const remaining = balances.get(group) ?? Math.round(r.monthlyFee * 100);
      const fee = Math.min(remaining, amount);
      balances.set(group, remaining - fee);
      return { ...c, net: amount - fee };
    });
}

export function suggestedDates(cars, uf, plate, id, year) {
  const matching = cars.filter(
    (c) => c.id != id && c.uf === uf && c.plate.endsWith(plate.slice(-1)),
  );
  const result = {};
  for (const name of ["licensing", "ipva"]) {
    const options = new Set(
      matching.map((c) => c[name]).filter((dt) => dt?.startsWith(year + "-")),
    );
    if (options.size === 1) result[name] = [...options][0];
  }
  return result;
}
function normalizeDoc(s) {
  return s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .trim();
}

// O CRLV-e pode listar todos os títulos antes dos valores no fluxo interno do PDF.
// Localize o valor logo abaixo da legenda, na mesma coluna.
export function crlvLayout(items) {
  const cells = items
    .filter((i) => i.str?.trim())
    .map(({ str, transform }) => ({
      text: normalizeDoc(str),
      x: transform[4],
      y: transform[5],
    }));
  const headings = {
    plate: /^PLACA$/,
    renavam: /^(CODIGO )?RENAVAM$/,
    year: /^ANO (DO )?MODELO$/,
    chassis: /^CHASSI$/,
    color: /^COR PREDOMINANTE$/,
    fuel: /^COMBUSTIVEL$/,
    vehicle: /^MARCA\s*\/\s*MODELO/,
  };
  const result = {};
  for (const [key, re] of Object.entries(headings)) {
    const label = cells.find((c) => re.test(c.text));
    if (!label) continue;
    const value = cells
      .filter(
        (c) =>
          Math.abs(c.x - label.x) < 6 &&
          label.y - c.y > 4 &&
          label.y - c.y < 30,
      )
      .sort((a, b) => b.y - a.y)[0];
    if (value) result[key] = value.text;
  }
  const detran = cells.find((c) => /^DETRAN\s*[-/]?$/.test(c.text));
  if (detran)
    result.uf = cells.find(
      (c) =>
        Math.abs(c.y - detran.y) < 3 &&
        c.x > detran.x &&
        c.x - detran.x < 60 &&
        /^[A-Z]{2}$/.test(c.text),
    )?.text;
  return result;
}
export function documentValues(text, layout = {}) {
  const normalized = normalizeDoc(text).replace(/[ \t]+/g, " ");
  const match = (key, re) => layout[key]?.match(re) || normalized.match(re);
  const plate = match("plate", /\b[A-Z]{3}[- ]?\d[A-Z\d]\d{2}\b/)?.[0].replace(
    /[- ]/g,
    "",
  );
  const vehicle =
    layout.vehicle ||
    normalized
      .match(
        /MARCA\s*\/\s*MODELO(?:\s*\/\s*VERSAO)?\s*:?\s*([A-Z][A-Z0-9 .-]{0,23}\s*\/[^\n]{1,55})/,
      )?.[1]
      ?.split(/\s+(?:ESPECIE|COR PREDOMINANTE|CHASSI|PLACA|COMBUSTIVEL)\b/)[0];
  const parsed = vehicle
    ?.replace(/^I\//, "")
    .match(/^([A-Z0-9 .-]{1,25})\s*\/\s*(.{1,55})$/);
  const fuel = match(
    "fuel",
    /\b(?:(?:ALCOOL|ETANOL|GASOLINA)(?:\s*\/\s*(?:ALCOOL|GASOLINA|ETANOL|GNV))*|DIESEL|ELETRICO|HIBRIDO|GNV|FLEX)\b/,
  )?.[0].replace(/\s/g, "");
  const color = match(
    "color",
    /\b(?:AMAREL[AO]|AZUL|BEGE|BRANC[AO]|CINZA|DOURAD[AO]|GRENA|LARANJA|MARROM|PRATA|PRET[AO]|ROSA|ROX[AO]|VERDE|VERMELH[AO]|FANTASIA)\b/,
  )?.[0];
  return {
    plate,
    brand: parsed?.[1].trim(),
    model: parsed?.[2].trim(),
    year:
      layout.year?.match(/^(?:19|20)\d{2}$/)?.[0] ||
      normalized.match(
        /ANO (?:DO )?MODELO\D{0,25}(?:(?:19|20)\d{2}\s+)?((?:19|20)\d{2})\b/,
      )?.[1],
    color,
    renavam:
      layout.renavam?.match(/^\d{11}$/)?.[0] ||
      normalized.match(/RENAVAM\D{0,70}(\d{11})\b/)?.[1],
    chassis: match("chassis", /\b[A-HJ-NPR-Z0-9]{17}\b/)?.[0],
    fuel,
    uf: layout.uf || normalized.match(/\bDETRAN\s*[-/]?\s*([A-Z]{2})\b/)?.[1],
  };
}

export function licenseValues(text, items = []) {
  const lines = text
    .toUpperCase()
    .split(/\n+/)
    .map((s) => s.trim())
    .filter(Boolean);
  const result = {};
  // Os campos da CNH em PDF também podem aparecer separados das legendas.
  const cells = items
    .filter((i) => i.str?.trim())
    .map((i) => ({
      label: normalizeDoc(i.str),
      value: i.str.trim(),
      x: i.transform[4],
      y: i.transform[5],
    }));
  function extract(key, title, re) {
    const heading = cells.find((c) => title.test(c.label));
    const values = heading
      ? cells
          .filter(
            (c) =>
              Math.abs(c.x - heading.x) < 12 &&
              heading.y - c.y > 3 &&
              heading.y - c.y < 26,
          )
          .sort((a, b) => b.y - a.y)
          .map((c) => c.value)
      : [];
    const flat = normalizeDoc(lines.join(" "));
    const label = flat.match(title);
    if (label)
      values.push(
        flat.slice(label.index + label[0].length).replace(/^\s*[:.-]?\s*/, ""),
      );
    for (const value of values) {
      const match = value.match(re);
      if (match) {
        result[key] = match[1].trim();
        break;
      }
    }
  }
  extract("doc", /\bCPF\b/, /^(\d{3}\.?\d{3}\.?\d{3}-?\d{2})\b/);
  extract(
    "cnh",
    /\b(?:N[º°O.]?\s*(?:DE )?REGISTRO|NUMERO (?:DA )?CNH|REGISTRO CNH)\b/,
    /^(\d{9,11})\b/,
  );
  extract(
    "cnhCategory",
    /\b(?:CAT\.?\s*HAB\.?|CATEGORIA(?: DA CNH)?)/,
    /^(A?[BCDE]|A|ACC)\b/i,
  );
  extract(
    "rg",
    /\b(?:RG|DOC\.? IDENTIDADE(?:\s*\/\s*ORG\.? EMISSOR\s*\/\s*UF)?)/,
    /^([\d.]{4,15}(?:-[\dX])?)/,
  );
  extract("expiry", /\bVALIDADE\b/, /^(\d{2}\/\d{2}\/\d{4})/);
  if (result.expiry) {
    const date = result.expiry.split("/").reverse().join("-");
    if (
      Number.isFinite(Date.parse(date)) &&
      new Date(date).toISOString().startsWith(date)
    )
      result.expiry = date;
    else delete result.expiry;
  }
  const line = lines.findIndex((s) => /^(?:2 E 1 )?NOME\b/.test(s));
  if (line >= 0) {
    const value =
      lines[line].replace(
        /^(?:2 E 1 )?NOME(?: E SOBRENOME| COMPLETO)?\s*:?\s*/,
        "",
      ) || lines[line + 1];
    if (/^[A-ZÀ-Ü' -]{3,100}$/.test(value || "") && value.includes(" "))
      result.name = value;
  }
  return result;
}

export function serviceReminders(d) {
  const list = [];
  for (const c of d.cars) {
    for (const [key, label] of [
      ["ipva", "IPVA"],
      ["licensing", "Licenciamento"],
    ]) {
      if (c[key] && c[key] <= add(30))
        list.push({ car: c, label, date: c[key], delta: days(today, c[key]) });
    }
    const targets = new Map([
      ["Troca de óleo", c.oil],
      ["Revisão", c.review],
    ]);
    const services = d.jobs
      .filter((j) => j.car == c.id && j.status === "Concluída")
      .sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id);
    for (const j of services) {
      if (j.name === "Troca de óleo" || j.name === "Revisão") continue;
      targets.set(j.name, j.nextKm);
    }
    for (const [label, km] of targets) {
      const delta = Number(km) - Number(c.km);
      if (km && delta <= 500) list.push({ car: c, label, km, delta });
    }
  }
  for (const j of d.jobs) {
    if (j.status === "Concluída" || j.date > add(7)) continue;
    const car = d.cars.find((c) => c.id == j.car);
    if (car)
      list.push({
        car,
        label: j.name,
        date: j.date,
        delta: days(today, j.date),
        job: j,
      });
  }
  return list.sort(
    (a, b) => Number(a.delta >= 0) - Number(b.delta >= 0) || a.delta - b.delta,
  );
}
export function recordService(d, entry) {
  const car = d.cars.find((c) => c.id == entry.car);
  if (!car) throw Error("Selecione um veículo.");
  if (entry.nextKm && +entry.nextKm <= +entry.km)
    throw Error(
      "A próxima manutenção deve ocorrer após a quilometragem de execução.",
    );
  if (entry.status === "Concluída" && entry.date > today)
    throw Error("Use Agendada para uma data futura.");
  const old = d.jobs.find((j) => j.id == entry.id);

  const previous = old && { ...old };
  if (old) Object.assign(old, entry);
  else
    d.jobs.unshift({
      ...entry,
      id: Math.max(0, ...d.jobs.map((j) => j.id)) + 1,
    });
  if (entry.status === "Concluída")
    car.km = Math.max(Number(car.km) || 0, Number(entry.km) || 0);
  if (previous?.status === "Concluída") syncTarget(d, previous);
  if (entry.status === "Concluída") syncTarget(d, entry);
}

export function removeService(d, id) {
  const previous = d.jobs.find((j) => j.id == id);
  d.jobs = d.jobs.filter((j) => j.id != id);
  if (previous?.status === "Concluída") syncTarget(d, previous);
}

function syncTarget(d, entry) {
  const key =
    entry.name === "Troca de óleo"
      ? "oil"
      : entry.name === "Revisão"
        ? "review"
        : null;
  const c = d.cars.find((c) => c.id == entry.car);
  if (!key || !c) return;
  const log = key + "History";
  const latest = d.jobs
    .filter(
      (j) =>
        j.car == entry.car && j.name === entry.name && j.status === "Concluída",
    )
    .sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id)[0];
  // Conserve o limite digitado na frota quando o último serviço for removido.
  if (!latest) {
    if (c[log] && c[key] === c[log].value) c[key] = c[log].before;
    delete c[log];
    return;
  }
  const before =
    c[log] && c[key] === c[log].value ? c[log].before : c[key] || "";
  const value = latest.nextKm || (+before > +latest.km ? before : "");
  c[log] = { before, value };
  c[key] = value;
}
