import { pdf, statements, aggregate } from "./reports.js";
import {
  removeService,
  recordService,
  serviceReminders,
  suggestedDates,
} from "./core.js";
let orgId;
import {
  today,
  add,
  charges,
  validate,
  days,
  stamp,
  now,
  plusMonths,
  duration,
  overlaps,
  weekdays,
  total,
} from "./core.js";
const $ = (s) => document.querySelector(s),
  all = (s) => [...document.querySelectorAll(s)];
const esc = (x) =>
  String(x ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const icon = (n) => (n ? '<i data-lucide="' + n + '"></i>' : "");
const btn = (label, action, i = "", cls = "") =>
  `<button type="button" class="${cls}" data-do="${action}" title="${label}">${icon(i)}${cls === "icon" ? "" : label}</button>`;
const date = (x) => x?.split("-").reverse().join("/") || "—",
  cash = (v) =>
    hidden
      ? "••••••"
      : (v / 100).toLocaleString("pt-BR", {
          style: "currency",
          currency: "BRL",
        }),
  sum = (a) => a.reduce((s, x) => s + x.amount, 0);
const nav = {
  home: ["Visão geral", "layout-dashboard"],
  rents: ["Locações", "file-text", "Nova locação"],
  calendar: ["Agenda", "calendar-days"],
  cars: ["Frota", "car-front", "Novo veículo"],
  drivers: ["Motoristas", "contact", "Novo motorista"],
  owners: ["Proprietários", "users", "Novo proprietário"],
  jobs: ["Manutenção", "wrench", "Registrar manutenção"],
  tickets: ["Autuações", "gavel", "Nova autuação"],
  finance: ["Financeiro", "wallet"],
  reports: ["Relatórios", "chart-no-axes-combined"],
  alerts: ["Notificações", "bell"],
  settings: ["Configurações", "settings"],
  checks: ["Vistoria digital", "clipboard-check", "Nova vistoria"],
};
let d,
  v,
  orgs,
  demo,
  page,
  id,
  bills,
  alerts,
  hidden = localStorage.eye === "1",
  period = 7,
  from = add(-29),
  to = today,
  report = "Repasses",
  month = today.slice(0, 7),
  filter = "";
const get = (k, i) => d[k].find((x) => x.id == i) || {},
  car = (r) => get("cars", r.car),
  driver = (r) => get("drivers", r.driver);
const status = (r) =>
  r.closed
    ? "Finalizada"
    : stamp(r, "start") > now()
      ? "Reservada"
      : stamp(r, "end") <= now()
        ? "Atrasada"
        : "Ativa";
const fleet = (c) =>
  d.jobs.some((j) => j.car == c.id && j.status === "Em oficina")
    ? "Em oficina"
    : d.rents.some(
          (r) => r.car == c.id && !r.closed && stamp(r, "start") <= now(),
        )
      ? "Alugado"
      : "Disponível";
const badge = (s) =>
  `<span class="tag ${["Ativa", "Pago", "Disponível", "Concluída", "Paga"].includes(s) ? "green" : ["Atrasada", "Vencido"].includes(s) ? "red" : s === "Em oficina" ? "orange" : ""}">${esc(s)}</span>`;
const code = (r) => `<a href="#rents/${r.id}">LOC-${r.id}</a>`;
const sub = (a, b) => `<b>${esc(a)}</b><small>${esc(b)}</small>`;
function table(cols, rows) {
  return (
    '<div class="scroll"><table><thead><tr>' +
    cols
      .split("|")
      .map((h) => "<th>" + h + "</th>")
      .join("") +
    "</tr></thead><tbody>" +
    rows
      .map(
        (row) =>
          "<tr>" +
          row.map((x) => "<td>" + (x ?? "—") + "</td>").join("") +
          "</tr>",
      )
      .join("") +
    "</tbody></table>" +
    (!rows.length ? '<p class="empty">Nenhum registro encontrado</p>' : "") +
    "</div>"
  );
}
const card = (title, body, extra = "") =>
  `<section><div class="row"><h2>${title}</h2>${extra}</div>${body}</section>`;
async function api(url, data) {
  const res = await fetch(
    "/" + url,
    data
      ? {
          method: "POST",
          headers: {
            "X-Elo": "1",
            ...(orgId ? { "X-Org": String(orgId) } : {}),
            "Content-Type":
              data instanceof File
                ? "application/octet-stream"
                : "application/json",
          },
          body: data instanceof File ? data : JSON.stringify(data),
        }
      : {},
  );
  if (res.status === 401 && url !== "state") {
    location.reload();
    throw Error("Sessão encerrada");
  }
  if (!res.ok && res.status !== 401) throw Error(await res.text());
  return res.json();
}
const credentials = {
  name: "Locadora",
  admin: "Administrador",
  login: "Usuário",
  password: "Senha (mín. 10 caracteres)|password",
};
async function load() {
  const data = await api("state");
  if (orgId && data.orgId !== orgId) drafts.clear();
  if (orgId !== data.orgId) {
    selectedOwner = "all";
    reportPeriod = "";
    if (data.d?.reportMonth) {
      from = "2026-01-01";
      to = "2027-12-31";
    }
  }
  orgId = data.orgId;
  if (!data.d) {
    localStorage.theme ??= "dark";
    applyAppearance();
    document.body.className = "auth " + localStorage.theme;
    const logo = `<div class="eloLogo">${icon("link-2")}<div>Elo Locações<small>Gestão de frotas</small></div></div>`;
    $("main").innerHTML = `
      <div class="showroom">
        ${logo}
        <p>Sua frota em<br>movimento.</p>
      </div>
      <div class="entry">
        ${btn("Alternar tema", "theme", localStorage.theme ? "sun" : "moon", "icon")}
        <div class="access">
          ${logo}
          <h1>${data.setup ? "Criar conta principal" : "Acesse sua locadora"}</h1>
          <p>${data.setup ? "Cadastre a locadora e defina seus dados de acesso." : "Gerencie veículos, contratos e repasses em um só lugar."}</p>
          <form>
            ${fields(
              data.setup
                ? credentials
                : { login: "Usuário", password: "Senha|password" },
              data.setup ? { name: "Elo Locações" } : {},
            )}
            <button class="primary">${data.setup ? "Criar conta" : "Entrar"}${icon("arrow-right")}</button>
          </form>
        </div>
      </div>`;
    $("input[name=login]").autocomplete = "username";
    $("input[name=login]").placeholder = "Digite seu usuário";
    $("input[name=password]").autocomplete = data.setup
      ? "new-password"
      : "current-password";
    $("input[name=password]").placeholder = data.setup
      ? "Mínimo de 10 caracteres"
      : "Digite sua senha";
    lucide.createIcons();
    $("form").onsubmit = async (e) => {
      e.preventDefault();
      try {
        await api("login", Object.fromEntries(new FormData(e.target)));
        location.reload();
      } catch (err) {
        alert(err.message);
      }
    };
    return;
  }
  ({ d, v, orgs, demo, member, members } = data);
  render();
}
function render() {
  if (!d) return;
  [page, id] = location.hash.slice(1).split("/");
  if (!nav[page] || page === "checks") page = "home";
  localStorage.theme ??= "dark";
  document.body.className = localStorage.theme;
  applyAppearance();
  bills = d.rents
    .flatMap(charges)
    .map((c) => ({ ...c, paid: d.paid[c.key] }))
    .sort((a, b) => a.due.localeCompare(b.due));
  alerts = [
    ...serviceReminders(d).map((item) => [
      "jobs",
      item.label,
      item.car.plate,
      item.date,
      item.km ? item.km + " km" : null,
    ]),
    ...d.tickets
      .filter((t) => t.status !== "Paga")
      .map((t) => ["tickets", t.name, car(t).plate, t.date]),
    ...d.drivers
      .filter((x) => x.expiry && x.expiry <= add(30))
      .map((x) => ["drivers", "Validade da CNH", x.name, x.expiry]),
    ...d.rents
      .filter((r) => !r.closed && r.end <= add(7))
      .map((r) => ["rents/" + r.id, "Devolução", car(r).plate, r.end]),
    ...bills
      .filter((c) => !c.paid && c.due <= today)
      .map((c) => [
        "rents/" + c.r.id,
        "Cobrança · " + c.label,
        driver(c.r).name,
        c.due,
      ]),
  ];
  $("aside").innerHTML =
    `<div class="brand">${d.logo ? '<img src="/file/' + esc(d.logo) + '">' : '<svg viewBox="0 0 40 40"><g stroke="currentColor" fill="none" stroke-width="6" transform="rotate(-36 20 20)"><rect x="3" y="12" width="22" height="16" rx="8"/><rect x="15" y="12" width="22" height="16" rx="8"/></g></svg>'}${esc(d.name)}</div>` +
    Object.entries(nav)
      .slice(0, -1)
      .map(
        ([k, [name, i]]) =>
          (({
            home: "<legend>Operação</legend>",
            cars: "<legend>Gestão</legend>",
            finance: "<legend>Controle</legend>",
            settings: "<hr>",
          })[k] || "") +
          `<a class="${page === k ? "active" : ""}" href="#${k}">${icon(i)}${name}${k === "alerts" && alerts.length ? "<em>" + alerts.length + "</em>" : ""}</a>`,
      )
      .join("") +
    (demo ? '<small class="demo">Demonstração temporária</small>' : "");
  $("header").innerHTML =
    btn("Menu", "menu", "menu", "icon") +
    '<label class="search">' +
    icon("search") +
    '<input id="search" placeholder="Buscar veículo, motorista ou contrato…"><kbd>Ctrl K</kbd></label><div id="results"></div>' +
    btn(
      hidden ? "Mostrar valores" : "Ocultar valores",
      "eye",
      hidden ? "eye-off" : "eye",
      "icon",
    ) +
    btn("Alternar tema", "theme", localStorage.theme ? "sun" : "moon", "icon") +
    '<a class="bell" href="#alerts">' +
    icon("bell") +
    (alerts.length ? "<em></em>" : "") +
    '</a><a class="profile" href="#settings"><strong>' +
    esc(
      (member?.name || d.admin)
        .split(" ")
        .map((x) => x[0])
        .join("")
        .slice(0, 2)
        .toUpperCase(),
    ) +
    "</strong><div>" +
    sub(member?.name || d.admin, member ? "Equipe" : "Administrador") +
    "</div>" +
    icon("chevron-down") +
    "</a>";
  $("#search").oninput = (e) => {
    const q = e.target.value.toLowerCase();
    $("#results").innerHTML = q
      ? ["rents", "cars", "drivers", "owners"]
          .flatMap((k) =>
            d[k].map((x) => [
              k,
              x,
              k === "rents"
                ? "LOC-" + x.id + " " + driver(x).name + " " + car(x).plate
                : x.name + " " + (x.plate || ""),
            ]),
          )
          .filter((x) => x[2].toLowerCase().includes(q))
          .slice(0, 8)
          .map(([k, x, t]) =>
            k === "rents"
              ? code(x) + " " + esc(t.slice(8)) + "<br>"
              : btn(esc(t), "edit:" + k + ":" + x.id),
          )
          .join("") || "Sem resultados"
      : "";
  };
  if (
    ["drivers", "owners"].includes(page) &&
    (id === "new" || (location.hash.endsWith("/edit") && get(page, id).id))
  )
    return personPage(get(page, id));
  if (
    page === "cars" &&
    (id === "new" || (location.hash.endsWith("/edit") && get(page, id).id))
  )
    return vehiclePage(get(page, id));
  if (
    page === "rents" &&
    (id === "new" || (location.hash.endsWith("/edit") && get(page, id).id))
  ) {
    return rentalPage(get(page, id));
  }
  const detail = page === "rents" && get(page, id).id;
  const action = nav[page][2];
  $("article").innerHTML =
    '<div class="title hero"><div>' +
    (detail ? '<a href="#rents">← Locações</a>' : "") +
    "<h1>" +
    (detail ? "Contrato LOC-" + detail : nav[page][0]) +
    "</h1>" +
    (page === "jobs"
      ? "<small>Alertas e histórico</small>"
      : page === "owners"
        ? "<small>" + d.owners.length + " proprietários cadastrados</small>"
        : page === "drivers"
          ? "<small>" + d.drivers.length + " motoristas cadastrados</small>"
          : page === "home"
            ? "<small>Acompanhe a operação da sua locadora.</small>"
            : "") +
    '</div><div class="actions">' +
    (page === "home"
      ? btn("Registrar pagamento", "go:finance", "wallet") +
        btn("Nova locação", "edit:rents", "plus", "primary")
      : detail
        ? badge(status(get(page, id))) +
          btn("Vistoria digital", "edit:checks", "clipboard-check", "primary")
        : action
          ? btn(action, "edit:" + page, "plus", "primary")
          : "") +
    "</div></div>" +
    (detail
      ? contractTabs(get(page, id))
      : (
          {
            home: dashboard,
            jobs: maintenance,
            alerts: notifications,
            finance: finance,
            settings: settings,
            reports: reports,
            calendar: calendar,
          }[page] || listing
        )());
  if ($("#rentFiles")) bindGenerator(get(page, id));
  lucide.createIcons();
}
const revenue = () => bills.filter((x) => x.paid && x.label !== "Caução");
const select = (key, options, value) =>
  '<select name="' +
  key +
  '">' +
  options
    .map((o) => {
      let [v, l] = Array.isArray(o) ? o : [o, o];
      return (
        '<option value="' +
        esc(v) +
        '" ' +
        (v == value ? "selected" : "") +
        ">" +
        esc(l) +
        "</option>"
      );
    })
    .join("") +
  "</select>";
function dashboard() {
  const total = d.cars.length,
    free = d.cars.filter((c) => fleet(c) === "Disponível").length,
    busy = d.cars.filter((c) => fleet(c) === "Alugado").length,
    shop = total - free - busy;
  const paid = revenue(),
    late = bills.filter((c) => !c.paid && c.due < today);
  const cards = [
    ["Frota total", total, free + " disponíveis", "car-front", "cars"],
    [
      "Locações ativas",
      d.rents.filter((r) => status(r) === "Ativa").length,
      (total ? Math.round((100 * busy) / total) : 0) + "% de ocupação",
      "file-check-2",
      "rents",
    ],
    [
      "Receita do mês",
      cash(sum(paid.filter((c) => c.paid.startsWith(today.slice(0, 7))))),
      "Aluguéis recebidos",
      "wallet",
      "reports",
    ],
    [
      "Em atraso",
      cash(sum(late)),
      late.length + " parcelas vencidas",
      "clock-3",
      "finance",
    ],
  ];
  const dates = Array.from({ length: period }, (_, i) => add(i - period + 1)),
    values = dates.map((day) => sum(paid.filter((c) => c.paid === day))),
    step = Math.ceil(Math.max(100, ...values) / 4 / 10000) * 10000;
  const pts = values.map((x, i) => [
    (i * 600) / (period - 1),
    160 - (x / step) * 40,
  ]);
  let line = "M" + pts[0];
  pts.slice(1).forEach(([x, y], i) => {
    let [a, b] = pts[i],
      m = (a + x) / 2;
    line += " C" + m + " " + b + " " + m + " " + y + " " + x + " " + y;
  });
  const graph = hidden
    ? '<p class="empty">Valores ocultos</p>'
    : `<div class="graph"><div>${[4, 3, 2, 1, 0].map((i) => "<small>" + cash(step * i).split(",")[0] + "</small>").join("")}</div><div><svg viewBox="0 -8 600 176" preserveAspectRatio="none"><defs><linearGradient id="fill" x2="0" y2="1"><stop stop-color="#3478ff" stop-opacity=".28"/><stop offset="1" stop-color="#3478ff" stop-opacity=".01"/></linearGradient></defs>${[0, 40, 80, 120, 160].map((y) => '<path stroke="var(--line)" stroke-dasharray="4" d="M0 ' + y + 'h600"/>').join("")}<path fill="url(#fill)" d="${line} L600 160 H0Z"/><path d="${line}" stroke="#3478ff" stroke-width="3" fill="none"/>${pts.map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="4" fill="white" stroke="#3478ff" stroke-width="2"><title>${date(dates[i])} · ${cash(values[i])}</title></circle>`).join("")}</svg><footer>${dates
        .filter((_, i) => i % Math.ceil(period / 7) === 0)
        .map((x) => "<small>" + date(x).slice(0, 5) + "</small>")
        .join("")}</footer></div></div>`;
  const a = (busy / (total || 1)) * 100,
    b = ((free + busy) / (total || 1)) * 100;
  return (
    '<div class="stats">' +
    cards
      .map(
        ([l, n, t, i, k]) =>
          `<a href="#${k}"><div><b>${l}</b><h3>${n}</h3><small>${t}</small></div><strong>${icon(i)}</strong></a>`,
      )
      .join("") +
    '</div><div class="split">' +
    card(
      "Receita de locações",
      graph,
      select(
        "period",
        [7, 14, 30].map((n) => [n, "Últimos " + n + " dias"]),
        period,
      ),
    ) +
    card(
      "Status da frota",
      `<div class="fleet"><div class="ring" style="background:conic-gradient(${total ? "#326bff 0 " + a + "%,#14bc91 " + a + "% " + b + "%,#ffae42 " + b + "%" : "var(--line)"})"><div><h3>${total}</h3><small>Veículos</small></div></div><div>${["Alugados", "Disponíveis", "Em oficina"].map((t, i) => "<p><i></i>" + t + "<b>" + [busy, free, shop][i] + "</b></p>").join("")}</div></div>`,
      '<a href="#cars">Ver frota →</a>',
    ) +
    "</div>" +
    card(
      "Locações recentes",
      rentTable(d.rents.slice(0, 5)),
      '<a href="#rents">Ver todas →</a>',
    )
  );
}
function rentTable(rows) {
  return table(
    page === "rents"
      ? "Código|Motorista|Veículo|Retirada|Devolução|Valor|Status|"
      : "Contrato|Motorista|Veículo|Devolução|Semanal|Status|",
    rows.map((r) => [
      code(r),
      esc(driver(r).name),
      sub(car(r).name, car(r).plate),
      ...(page === "rents"
        ? [
            date(r.start),
            date(r.end),
            cash(r.originalTotal ?? total(r.price, duration(r))),
          ]
        : [date(r.end), cash(r.price * 100)]),
      badge(status(r)),
      page === "rents"
        ? (r.closed
            ? ""
            : btn("WhatsApp", "whatsapp:" + r.id, "message-circle", "icon")) +
          btn(
            "Gerar contrato",
            "go:rents/" + r.id + "/contract",
            "file-text",
            "icon",
          ) +
          (r.closed
            ? ""
            : btn("Editar", "edit:rents:" + r.id, "pencil", "icon")) +
          btn("Excluir", "delete:rents:" + r.id, "trash-2", "icon")
        : btn("Abrir", "go:rents/" + r.id, "chevron-right", "icon"),
    ]),
  );
}
const findBox = '<input id="find" placeholder="Pesquisar nesta lista…">';
function listing() {
  const cols = {
    drivers: "Motorista|CPF|Contato|CNH|Validade",
    owners: "Proprietário|Tipo|CPF / CNPJ|Contato|Cidade / UF|Pix",
    cars: "Veículo|Placa|Proprietário|Categoria|Km|Diária|Semanal|Status",
    jobs: "Serviço|Veículo|Data|Custo|Status",
    tickets: "Infração|Veículo|Motorista|Vencimento|Valor|Status",
  };
  return (
    "<section>" +
    (page === "drivers"
      ? '<input id="find" placeholder="Buscar por nome, CPF, CNH ou e-mail…">'
      : page === "owners"
        ? '<input id="find" placeholder="Buscar por nome, CPF/CNPJ ou e-mail…">'
        : findBox) +
    (page === "rents"
      ? rentTable(d.rents)
      : table(
          cols[page] + "|",
          (["owners", "drivers"].includes(page)
            ? [...d[page]].sort((a, b) => a.name.localeCompare(b.name, "pt-BR"))
            : d[page]
          ).map((x) => [
            ...{
              drivers: [
                '<a href="#drivers/' + x.id + '/edit">' + esc(x.name) + "</a>",
                esc(x.doc),
                sub(x.phone, x.email) +
                  (x.phone
                    ? '<a class="chat" title="WhatsApp" target="_blank" rel="noreferrer" href="https://wa.me/' +
                      (x.phone.replace(/\D/g, "").length <= 11 ? "55" : "") +
                      x.phone.replace(/\D/g, "") +
                      '">' +
                      icon("message-circle") +
                      "</a>"
                    : ""),
                esc(x.cnh) +
                  (x.cnhCategory ? " (" + esc(x.cnhCategory) + ")" : ""),
                date(x.expiry),
              ],
              owners: [
                '<a href="#owners/' + x.id + '/edit">' + esc(x.name) + "</a>",
                badge(ownerType(x)),
                esc(x.doc),
                sub(x.phone, x.email),
                esc(cityState(x)),
                hidden ? "••••••" : esc(x.pix || "—"),
              ],
              cars: [
                sub(x.name, x.year + " · " + (x.color || "")),
                esc(x.plate),
                esc(get("owners", x.owner).name),
                sub(x.category || "—", x.uber || ""),
                esc(x.km),
                cash(x.price * 100),
                cash((x.weekly ?? x.price * 7) * 100),
                badge(fleet(x)),
              ],
              jobs: [
                esc(x.name),
                esc(car(x).plate),
                date(x.date),
                cash(x.cost * 100),
                badge(x.status),
              ],
              tickets: [
                esc(x.name),
                esc(car(x).plate),
                esc(driver(x).name),
                date(x.date),
                cash(x.cost * 100),
                badge(x.status),
              ],
            }[page],
            btn("Editar", "edit:" + page + ":" + x.id, "pencil", "icon"),
          ]),
        )) +
    "</section>"
  );
}
function maintenance() {
  const reminders = serviceReminders(d);
  const items = reminders
    .map(({ car: c, label, delta, date: dt, km, job }) => {
      const distance =
        Math.abs(delta).toLocaleString("pt-BR") +
        (km ? " km" : Math.abs(delta) === 1 ? " dia" : " dias");
      const text =
        job?.status === "Em oficina"
          ? "Em oficina desde " + date(dt)
          : delta === 0
            ? km
              ? "Quilometragem atingida"
              : "Vence hoje"
            : delta < 0
              ? km
                ? "Ultrapassou " + distance
                : "Vencido há " + distance
              : "Faltam " + distance;
      const action = job
        ? "edit:jobs:" + job.id
        : km
          ? "service:" + c.id + ":" + encodeURIComponent(label)
          : "edit:cars:" + c.id;
      return `<button type="button" data-do="${esc(action)}">${icon("wrench")}<span>${sub(c.name + " · " + c.plate, label + " · " + text)}</span></button>`;
    })
    .join("");
  return (
    card(
      icon("triangle-alert") + " Alertas ativos",
      items
        ? '<div class="reminders">' + items + "</div>"
        : "<small>Nenhum alerta ativo.</small>",
    ) +
    card(
      "Histórico de manutenção",
      findBox +
        table(
          "Veículo|Serviço|Data|Km|Oficina|Próxima (km)|Custo|Status|",
          [...d.jobs]
            .sort((a, b) => b.date.localeCompare(a.date))
            .map((j) => [
              sub(car(j).name, car(j).plate),
              esc(j.name),
              date(j.date),
              esc(j.km || "—"),
              esc(j.workshop || "—"),
              esc(j.nextKm || "—"),
              cash(j.cost * 100),
              badge(j.status),
              btn("Editar", "edit:jobs:" + j.id, "pencil", "icon"),
            ]),
        ),
    )
  );
}
function serviceForm(key, carId, type) {
  if (hidden)
    return alert(
      "Use o olho para mostrar os valores antes de registrar a manutenção.",
    );
  const j = key
    ? get("jobs", key)
    : {
        car: carId,
        name: type || "Troca de óleo",
        date: today,
        status: "Concluída",
        km: get("cars", carId).km,
      };
  const types = [
    "Troca de óleo",
    "Revisão",
    "Pneus",
    "Freios",
    "Alinhamento e balanceamento",
    "Suspensão",
    "Bateria",
    "Motor",
    "Elétrica",
    "Funilaria",
    "Licenciamento",
    "Outro",
  ];
  if (!types.includes(j.name)) types.push(j.name);
  const modal = $("dialog");
  modal.innerHTML = `<div class="row"><h2>${key ? "Editar" : "Nova"} manutenção</h2>${btn("Fechar", "cancel", "x", "icon")}</div>
 <form class="service-form"><div class="fields">
 <label class="wide">Veículo${select("car", [["", "Selecione"], ...d.cars.map((c) => [c.id, c.name + " · " + c.plate])], j.car)}</label>
 <label>Tipo${select("name", types, j.name)}</label><label>Data<input required type="date" name="date" value="${esc(j.date)}"></label>
 <label>Km na execução<input type="number" min="0" name="km" value="${esc(j.km)}"></label>
 <label>Custo (R$)<input type="number" step="0.01" min="0" required name="cost" value="${esc(j.cost)}"></label>
 <label class="wide">Oficina<input name="workshop" value="${esc(j.workshop)}"></label>
 <label>Próxima em (km)<input type="number" min="1" name="nextKm" value="${esc(j.nextKm)}"></label>
 <label>Situação${select("status", ["Agendada", "Em oficina", "Concluída"], j.status)}</label>
 <label class="wide">Observações<textarea name="notes" rows="3">${esc(j.notes)}</textarea></label>
 </div><footer>${key ? btn("Excluir", "delete:jobs:" + key, "trash-2") : ""}<button class="primary">${key ? "Salvar" : "Registrar"}</button></footer></form>`;
  const form = modal.querySelector("form"),
    f = form.elements;
  f.car.required = true;
  f.car.onchange = () => {
    f.km.value = get("cars", f.car.value).km ?? "";
  };
  f.date.onchange = () => {
    if (f.date.value > today && f.status.value === "Concluída")
      f.status.value = "Agendada";
  };
  form.onsubmit = async (e) => {
    e.preventDefault();
    const submit = form.querySelector(".primary");
    submit.disabled = true;
    try {
      const next = structuredClone(d),
        entry = Object.fromEntries(new FormData(form));
      if (key) entry.id = j.id;
      recordService(next, entry);
      await save(next);
      modal.close();
    } catch (err) {
      alert(err.message);
    } finally {
      submit.disabled = false;
    }
  };
  lucide.createIcons();
  modal.showModal();
}

function notifications() {
  return card(
    "Prazos e pendências",
    table(
      "Evento|Referência|Prazo|",
      alerts.map(([k, t, n, dt, km]) => [
        esc(t),
        esc(n),
        km ? esc(km) : date(dt),
        btn("Abrir", "go:" + k),
      ]),
    ),
  );
}
function payments(list) {
  return table(
    "Contrato|Motorista|Parcela|Vencimento|Valor|Situação|",
    list.map((c) => [
      code(c.r),
      esc(driver(c.r).name),
      c.label,
      date(c.due),
      cash(c.amount),
      badge(c.paid ? "Pago" : c.due < today ? "Vencido" : "Pendente"),
      c.paid
        ? date(c.paid)
        : btn("Receber", "pay:" + c.key) +
          (driver(c.r).phone
            ? '<a target="_blank" rel="noreferrer" href="https://wa.me/55' +
              driver(c.r).phone.replace(/\D/g, "") +
              "?text=" +
              encodeURIComponent(
                "Olá! Lembrete de pagamento do contrato LOC-" +
                  c.r.id +
                  " com vencimento em " +
                  date(c.due),
              ) +
              '"> WhatsApp</a>'
            : ""),
    ]),
  );
}
function finance() {
  return card(
    "Cobranças semanais",
    findBox +
      payments(
        bills.filter((c) =>
          filter === "Pagas"
            ? c.paid
            : filter === "Todas" ||
              (!c.paid && (filter !== "Vencidas" || c.due < today)),
        ),
      ),
    select("filter", ["Pendentes", "Vencidas", "Pagas", "Todas"], filter),
  );
}
const links = (x) =>
  (x.files || [])
    .map(
      (f, i) =>
        `<a href="/file/${esc(f)}" target="_blank"> Anexo ${i + 1} ↗ </a>`,
    )
    .join("");
const localDate = (t) =>
  new Date(t).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" });
const drafts = new Map();
function contractTabs(r) {
  const url = "#rents/" + r.id,
    generate = location.hash === url + "/contract";
  return (
    `<nav class="tabs"><a class="${generate ? "" : "active"}" href="${url}">Resumo</a><a class="${generate ? "active" : ""}" href="${url}/contract">${icon("file-text")}Gerar contrato</a></nav>` +
    (generate ? generator(r) : contract(r))
  );
}
function generator(r) {
  const tickets = d.tickets.filter((x) => x.rent == r.id);
  const fields = drafts.get(r.id) || {
    ...r,
    months: r.months || "",
    payday: r.payday ?? new Date(r.start).getUTCDay(),
    delay: r.delay ?? 150,
    cleaning: r.cleaning ?? 200,
    breach: r.breach ?? 2000,
    insurance: r.insurance ?? 7,
    retention: 45,
    forum:
      get("owners", r.owner || car(r).owner).forum ||
      cityState(get("owners", r.owner || car(r).owner)),
    frequency: "semana",
    interest: 0,
    recovery: 3,
    region: "Santa Catarina",
  };
  const field = (
    name,
    title,
    type = "number",
    opts = 'required min="0" step="0.01"',
  ) =>
    `<label>${title}<input type="${type}" name="${name}" value="${esc(fields[name])}" ${type === "number" ? opts : "required"}></label>`;
  return `<div class="generator">
 ${
   hidden
     ? "<section>Mostre os valores para acessar as versões e gerar o contrato.</section>"
     : `
 <section class="rental"><h2>Gerador de contrato</h2><p>Motorista, proprietário e veículo vêm da locação. Os ajustes abaixo se aplicam apenas ao documento.</p>
 <form id="generator"><div class="fields">
 ${field("months", "Prazo (meses)", "number", 'min="1" max="120" placeholder="Personalizado"')}
 ${field("start", "Data início", "date")}${field("end", "Data término", "date")}
 <label>Dia de pagamento${select(
   "payday",
   weekdays.map((w, i) => [i, w]),
   fields.payday,
 )}</label>
 ${field("price", "Valor semanal (R$)")}${field("delay", "Diária de atraso (R$)")}${field("cleaning", "Multa higienização (R$)")}${field("breach", "Multa inadimplemento (R$)")}
 ${field("insurance", "Franquia (% da FIPE)", "number", 'min="0" max="100" step="0.01" required')}
 ${field("retention", "Retenção caução (dias)", "number", 'min="0" required')}
 ${field("forum", "Foro (cidade/UF)", "text")}
 ${field("frequency", "Periodicidade", "text")}${field("interest", "Mora (% por dia)")}${field("recovery", "Dias para retomada", "number", 'min="0" required')}${field("region", "Estado de circulação", "text")}
 </div><hr>
 <div class="actions">${[
   ["view", "Visualizar contrato", "eye"],
   ["copy", "Copiar texto", "copy"],
   ["pdf", "Imprimir / PDF", "printer"],
   ["save", "Salvar versão", "save"],
   ["wa", "Enviar por WhatsApp", "message-circle"],
 ]
   .map(
     ([action, label, i]) =>
       '<button name="action" value="' +
       action +
       '" class="' +
       (action === "save" ? "primary" : "") +
       '">' +
       icon(i) +
       label +
       "</button>",
   )
   .join("")}</div>
 <small role="status" id="feedback">Revise as cláusulas e os encargos com orientação jurídica antes de usar.</small></form></section>
 <section id="preview" hidden><pre></pre></section>
 <section><div class="row"><h2>Aceite digital</h2><button id="refresh">Atualizar</button></div><div id="accepted"></div></section>
 <section><h2>Versões salvas</h2><p>Links válidos por 30 dias. Quem tiver o link poderá ler e declarar aceite. Nesta instalação local, abra o link em uma janela privada no mesmo computador.</p><div id="versions"></div></section>`
 }
 <section><div class="row"><h2>Documentos da locação</h2><label class="upload">+ Anexar<input type="file" accept="image/jpeg,image/png,application/pdf" multiple hidden id="rentFiles"></label></div>
 ${select("docType", ["Contrato assinado", "Comprovante", "Vistoria", "Outro"])}<small>Até 4 MB por arquivo</small>
 ${(r.documents || []).map((doc, i) => `<div class="row document"><div>${sub(doc.name, doc.kind + " · " + Math.ceil(doc.size / 1024) + " KB · " + date(doc.date))}</div><div class="actions"><a href="/file/${esc(doc.id)}?view=1" target="_blank">Ver</a><a href="/file/${esc(doc.id)}" download="${esc(doc.name)}">Baixar</a>${btn("Excluir anexo", "unlink:" + i, "trash-2", "icon")}</div></div>`).join("")}
 </section>
 ${card(
   "Autuações desta locação",
   "<p>" +
     tickets.length +
     " registro(s) · " +
     tickets.filter((t) => t.status !== "Paga").length +
     " em aberto</p>" +
     table(
       "Infração|Veículo|Motorista|Descrição|Vencimento|Valor|Status|",
       tickets.map((t) => [
         date(t.infraction),
         esc(car(r).plate),
         esc(driver(r).name),
         esc(t.name),
         date(t.date),
         cash(t.cost * 100),
         badge(t.status),
         btn("Editar", "edit:tickets:" + t.id, "pencil", "icon"),
       ]),
     ),
   btn("Nova autuação", "edit:tickets", "plus", "primary"),
 )}
 </div>`;
}
function contractText(r, t) {
  const p = driver(r),
    c = car(r),
    o = get("owners", r.owner || c.owner);
  const money = (x) => cash(x * 100);
  return `CONTRATO DE LOCAÇÃO DE VEÍCULO · LOC-${r.id}

Administradora: ${d.name}.
Proprietário: ${o.name}, CPF/CNPJ ${o.doc || "não informado"}.
Motorista: ${p.name}, CPF ${p.doc || "não informado"}, CNH ${p.cnh || "não informada"}.

1. Objeto e prazo
O proprietário disponibiliza ao motorista o veículo ${c.name}, ano ${c.year}, placa ${c.plate}, de ${date(t.start)} ${r.startTime || ""} até ${date(t.end)} ${r.endTime || ""}. A circulação fica limitada a ${t.region}. As condições de entrega e devolução constarão nas vistorias.

2. Pagamento
O aluguel semanal é de ${money(t.price)}. Periodicidade: ${t.frequency}. Primeiro pagamento na retirada e seguintes no dia acordado (${weekdays[t.payday]}), com períodos incompletos proporcionais. A caução de ${money(r.deposit || 0)} poderá ser retida por até ${t.retention} dias após a devolução para apuração de débitos comprovados.

3. Uso e devolução
O motorista se compromete a conservar o veículo, comunicar sinistros e responder pelas infrações de sua responsabilidade. A franquia prevista é de ${t.insurance}% da FIPE, conforme cobertura da apólice. Higienização extraordinária: ${money(t.cleaning)}. Atraso na devolução: ${money(t.delay)} por dia.

4. Inadimplemento
Multa prevista de ${money(t.breach)} e mora de ${t.interest}% ao dia sobre o saldo vencido, observados os limites legais. Após ${t.recovery} dias de atraso poderão ser iniciadas as medidas legais cabíveis para retomada.

5. Foro
Fica indicado o foro de ${t.forum}, respeitadas as regras legais de competência.
${r.notes ? "\nObservações: " + r.notes + "\n" : ""}
Proprietário ______________________

Motorista _________________________`;
}
function bindGenerator(r) {
  const uploads = $("#rentFiles");
  uploads.onchange = async () => {
    const files = [...uploads.files],
      kind = $("[name=docType]").value;
    uploads.disabled = true;
    try {
      if (files.some((f) => f.size > 4194304))
        throw Error("Limite de 4 MB por arquivo");
      const next = structuredClone(d),
        item = next.rents.find((x) => x.id === r.id);
      item.documents ??= [];
      for (const file of files)
        item.documents.push({
          id: await api("file", file),
          name: file.name,
          size: file.size,
          date: today,
          kind,
        });
      await save(next);
    } catch (err) {
      alert(err.message);
    } finally {
      uploads.disabled = false;
      uploads.value = "";
    }
  };
  if (hidden) return;
  const form = $("#generator"),
    f = form.elements,
    feedback = $("#feedback"),
    preview = $("#preview"),
    versions = $("#versions");
  const read = () => Object.fromEntries(new FormData(form));
  form.oninput = (e) => {
    if (
      ["months", "start"].includes(e.target.name) &&
      f.start.value &&
      +f.months.value > 0 &&
      f.months.validity.valid
    )
      f.end.value = plusMonths(f.start.value, +f.months.value);
    if (e.target === f.end) f.months.value = "";
    drafts.set(r.id, read());
    preview.hidden = true;
  };
  function view(text) {
    preview.hidden = false;
    preview.querySelector("pre").textContent = text;
    preview.scrollIntoView({ block: "start" });
  }
  async function refresh(body = {}) {
    try {
      const list = await api("versions", { rent: r.id, ...body });
      if (body.content) feedback.textContent = "Versão salva.";
      if (list.length && !drafts.has(r.id) && versions.isConnected) {
        const latest = JSON.parse(list[0].fields);
        for (const [name, value] of Object.entries(latest)) {
          const field = form.elements.namedItem(name);
          if (
            field instanceof HTMLInputElement ||
            field instanceof HTMLSelectElement
          )
            field.value = value;
        }
      }
      if (!versions.isConnected) return;
      const acceptance = (x) =>
        x?.accepted
          ? "Aceito por " + esc(x.driver) + " em " + localDate(x.accepted)
          : "Aguardando aceite";
      $("#accepted").innerHTML = list.length
        ? acceptance(list[0]) + " · versão mais recente"
        : "Salve uma versão para gerar o link de aceite.";
      versions.innerHTML =
        list
          .map(
            (x, i) =>
              `<div class="document row"><div><b>Versão ${list.length - i} · ${localDate(x.created)}</b><small>${acceptance(x)}</small></div><div class="actions"><button data-view="${i}">Visualizar</button>${x.revoked ? "Revogado" : x.expires < Date.now() ? "Expirado" : '<a target="_blank" rel="noreferrer" href="/aceite.html#' + x.token + '">Abrir link público</a><button data-revoke="' + i + '">Revogar link</button>'}</div></div>`,
          )
          .join("") || "<small>Nenhuma versão salva.</small>";
      versions.onclick = (e) => {
        const { view: index, revoke } = e.target.dataset;
        if (index != null)
          view(
            list[index].content +
              (list[index].accepted ? "\n\n" + acceptance(list[index]) : ""),
          );
        if (revoke != null && confirm("Desativar este link de acesso?"))
          refresh({ revoke: list[revoke].token });
      };
    } catch (err) {
      feedback.textContent = err.message;
    }
  }
  $("#refresh").onclick = () => refresh();
  refresh();
  form.onsubmit = async (e) => {
    e.preventDefault();
    const t = read(),
      action = e.submitter?.value || "view";
    if (!(duration({ ...r, ...t }) > 0 && +t.price > 0)) {
      feedback.textContent = "Confira o período e o valor semanal.";
      return;
    }
    const content = contractText(r, t);
    try {
      if (action === "view") view(content);
      if (action === "pdf") {
        view(content);
        document.body.classList.add("printing");
        try {
          print();
        } finally {
          document.body.classList.remove("printing");
        }
      }
      if (action === "copy") {
        await navigator.clipboard.writeText(content);
        feedback.textContent = "Texto copiado.";
      }
      if (action === "save") {
        e.submitter.disabled = true;
        feedback.textContent = "Salvando…";
        await refresh({ fields: t, content, v });
      }
      if (action === "wa") {
        const phone = (driver(r).phone || "").replace(/\D/g, "");
        if (!phone) return alert("Cadastre o telefone do motorista com DDD.");
        if (
          confirm(
            "Abrir o WhatsApp com o texto do contrato e os dados pessoais das partes? Confira o destinatário antes de enviar.",
          )
        )
          window.open(
            "https://wa.me/" +
              (phone.length <= 11 ? "55" : "") +
              phone +
              "?text=" +
              encodeURIComponent(content),
            "_blank",
            "noopener,noreferrer",
          );
      }
    } catch (err) {
      feedback.textContent = err.message;
    } finally {
      if (e.submitter) e.submitter.disabled = false;
    }
  };
}

function contract(r) {
  const c = car(r),
    p = driver(r),
    o = get("owners", r.owner || c.owner),
    list = bills.filter((x) => x.r === r);
  return (
    card(
      esc(d.name) + " · " + status(r),
      `<div class="details"><div>Motorista${sub(p.name, p.doc)} CNH ${esc(p.cnh)}</div><div>Proprietário${sub(o.name, o.doc)}</div><div>Veículo${sub(c.name, c.plate)}</div><div>Período${sub(date(r.start) + " " + (r.startTime || ""), date(r.end) + " " + (r.endTime || ""))}</div><div>Semanal${r.importBills ? " estimado" : ""}${sub(cash(r.price * 100), "Caução " + cash(r.deposit * 100))}</div><div>Total previsto${sub(cash(r.originalTotal ?? sum(list.filter((x) => x.label !== "Caução"))), r.monthlyFee != null ? "Taxa mensal " + cash(r.monthlyFee * 100) : "Repasse " + r.share + "%")}</div><div>Prazo / Diária${sub(duration(r) + " diárias", cash(total(r.price, 1)))}</div><div>Pagamento semanal${sub(weekdays[r.payday ?? new Date(r.start).getUTCDay()], "Primeira cobrança na retirada")}</div><div>Franquia do seguro${sub(r.insurance ? r.insurance + "% da FIPE" : "—", "")}</div>${[
        "Higienização",
        "Dia de atraso",
        "Inadimplemento",
      ]
        .map((t, i) => {
          const value = r[["cleaning", "delay", "breach"][i]];
          return value
            ? "<div>Multa · " + t + sub(cash(value * 100), "") + "</div>"
            : "";
        })
        .join(
          "",
        )}</div><p>${esc(r.notes)}</p><p class="print">O motorista declara receber o veículo identificado acima para o período indicado, conforme as condições registradas e as vistorias anexas.</p><p class="print">Assinatura do motorista ___________________ &nbsp; Locadora ___________________</p>`,
      r.closed
        ? ""
        : btn("Editar", "edit:rents:" + r.id) +
            btn("Finalizar", "close:" + r.id),
    ) +
    card(
      "Vistorias",
      d.checks
        .filter((x) => x.rent == r.id)
        .map(
          (x) =>
            "<p>" +
            esc(
              [
                x.type,
                date(x.date),
                x.km + " km",
                x.fuel + "%",
                x.damage || "Sem avarias",
                x.notes,
              ].join(" · "),
            ) +
            links(x) +
            "</p>",
        )
        .join("") || "<p>Nenhuma vistoria registrada</p>",
    ) +
    card("Pagamentos", payments(list))
  );
}
function calendar() {
  const start = month + "-01",
    n = new Date(+month.slice(0, 4), +month.slice(5), 0).getDate();
  return card(
    "Ocupação por veículo",
    '<div class="scroll"><div class="cal" style="grid-template-columns:145px repeat(' +
      n +
      ',32px)"><b>Veículo</b>' +
      Array.from({ length: n }, (_, i) => "<b>" + (i + 1) + "</b>").join("") +
      d.cars
        .map(
          (c, i) =>
            '<b style="grid-area:' +
            (i + 2) +
            '/1">' +
            esc(c.plate) +
            "</b>" +
            d.rents
              .filter(
                (r) =>
                  r.car == c.id &&
                  !r.closed &&
                  r.start < add(n, start) &&
                  stamp(r, "end") > start + "T00:00",
              )
              .map(
                (r) =>
                  '<a href="#rents/' +
                  r.id +
                  '" style="grid-area:' +
                  (i + 2) +
                  "/" +
                  (2 + Math.max(0, days(start, r.start))) +
                  "/" +
                  (i + 3) +
                  "/" +
                  (2 +
                    Math.min(
                      n,
                      days(start, r.end) +
                        (r.endTime && r.endTime !== "00:00" ? 1 : 0),
                    )) +
                  '">' +
                  esc(driver(r).name) +
                  "</a>",
              )
              .join(""),
        )
        .join("") +
      "</div></div>",
    '<input type="month" name="month" value="' + month + '">',
  );
}
let selectedOwner = "all",
  archive = true,
  reportPeriod = "",
  reportRows = [],
  reportData;
const moneyOrBlank = (x) => (x == null ? "—" : cash(x));
function reports() {
  reportPeriod ||= d.reportMonth || today.slice(0, 7);
  const tabs = ["Frota", "Locações", "Financeiro", "Repasses"]
    .map((t) => btn(t, "tab:" + t, "", report === t ? "active" : ""))
    .join("");
  const rep = report === "Repasses";
  const period = rep
    ? '<label>Competência <input type="month" name="competence" value="' +
      reportPeriod +
      '"></label>' +
      select(
        "who",
        [
          ["all", "Todos os proprietários"],
          ...d.owners.map((o) => [o.id, o.name]),
        ],
        selectedOwner,
      ) +
      (d.statements
        ? select(
            "origin",
            [
              ["archive", "Priorizar extratos importados"],
              ["live", "Recalcular pelo financeiro"],
            ],
            archive ? "archive" : "live",
          )
        : "")
    : '<label>De <input type="date" name="from" value="' +
      from +
      '"></label><label>Até <input type="date" name="to" value="' +
      to +
      '"></label>' +
      btn("Todo o período", "whole");
  const top = card(
    '<div class="actions">' + tabs + "</div>",
    '<div class="actions">' + period + "</div>",
    '<div class="actions">' +
      btn("CSV", "downloadReport", "download") +
      btn(
        rep ? "Resumo geral (PDF)" : "Exportar PDF",
        "makepdf",
        "file-text",
        "primary",
      ) +
      "</div>",
  );
  if (!rep) {
    const range = (x) => x >= from && x <= to;
    const finance = bills.filter((x) => range(x.due));
    const rentals = d.rents.filter(
      (r) => r.start <= to && (r.closed || r.end) >= from,
    );
    reportData =
      report === "Frota"
        ? {
            head: [
              "Veículo",
              "Placa",
              "Ano",
              "Km",
              "Proprietário",
              "Diária",
              "Situação",
            ],
            rows: d.cars.map((c) => [
              c.name,
              c.plate,
              c.year,
              c.km,
              get("owners", c.owner).name,
              cash(c.price * 100),
              fleet(c),
            ]),
            text: "Frota atual • " + d.cars.length + " veículos",
          }
        : report === "Locações"
          ? {
              head: [
                "Contrato",
                "Motorista",
                "Placa",
                "Retirada",
                "Previsão",
                "Devolução",
                "Total",
              ],
              rows: rentals.map((r) => [
                "LOC-" + r.id,
                driver(r).name,
                car(r).plate,
                date(r.start),
                date(r.end),
                date(r.closed),
                cash(r.originalTotal ?? total(r.price, duration(r))),
              ]),
              text:
                rentals.length +
                " contratos • " +
                cash(
                  rentals.reduce(
                    (s, r) =>
                      s + (r.originalTotal ?? total(r.price, duration(r))),
                    0,
                  ),
                ),
            }
          : {
              head: [
                "Contrato",
                "Placa",
                "Tipo",
                "Método",
                "Vencimento",
                "Baixa",
                "Valor",
              ],
              rows: finance.map((x) => [
                "LOC-" + x.r.id,
                car(x.r).plate,
                x.label,
                x.method || "—",
                date(x.due),
                x.paid ? date(x.paid) : "Pendente",
                cash(x.amount),
              ]),
              text:
                finance.length +
                " lançamentos por vencimento • Recebido " +
                cash(sum(finance.filter((x) => x.paid))) +
                " • Pendente " +
                cash(sum(finance.filter((x) => !x.paid))) +
                " • Inclui cauções",
            };
    return (
      top +
      card(
        esc(reportData.text),
        table(
          reportData.head.join("|"),
          reportData.rows.map((r) => r.map(esc)),
        ),
      )
    );
  }
  const list = (reportRows = statements(d, reportPeriod, archive).filter(
    (x) => selectedOwner === "all" || x.owner.id == selectedOwner,
  ));
  const cols = ["gross", "fee", "expense", "net", "base", "interest"];
  const metrics = [
    "Faturamento",
    "Taxas de gestão",
    "Despesas",
    "Saldo líquido",
    "Receita base",
    "Juros por atraso",
  ];
  const cards =
    '<div class="totals">' +
    cols
      .map(
        (k, i) =>
          "<section><small>" +
          metrics[i] +
          "</small><h3>" +
          moneyOrBlank(aggregate(list, k)) +
          "</h3></section>",
      )
      .join("") +
    "</div>";
  const notice =
    "Pagamentos baixados pelo mês de vencimento, sem caução. Traço indica valor sem detalhamento de juros. " +
    (list.some((x) => x.archive)
      ? "Extratos importados são históricos. Selecione recalcular para considerar alterações."
      : "");
  reportData = {
    head: ["Proprietário", "Placa", "Veículo", "Dias", ...metrics, "Status"],
    rows: list.map((x) => [
      x.owner.name,
      x.c.plate,
      x.c.name,
      x.days,
      ...cols.map((k) => moneyOrBlank(x[k])),
      x.status,
    ]),
  };
  return (
    top +
      '<p class="notice">' +
      notice +
      "</p>" +
      cards +
      Object.values(Object.groupBy(list, (x) => x.owner.id))
        .map((rows) => {
          const o = rows[0].owner;
          return card(
            esc(o.name) +
              "<small>" +
              rows.length +
              " veículo(s) • Líquido " +
              cash(aggregate(rows, "net")) +
              "</small>",
            table(
              "Veículo / Placa|Dias|Faturamento|Despesas|Taxa|Líquido|Status|Ações",
              rows.map((x) => [
                sub(
                  x.c.name,
                  x.c.plate + " · " + (x.archive ? "Importado" : "Calculado"),
                ),
                x.days,
                cash(x.gross),
                cash(x.expense),
                sub(cash(x.fee), x.rule),
                "<b>" + cash(x.net) + "</b>",
                badge(x.status) +
                  (x.record
                    ? "<small>" +
                      date(x.record.date) +
                      " · " +
                      cash(x.record.net) +
                      "</small>"
                    : ""),
                '<div class="actions">' +
                  btn("PDF", "makepdf:" + o.id + ":" + x.c.id, "file-text") +
                  (x.record || x.net > 0
                    ? btn(
                        x.record ? "Desfazer" : "Marcar pago",
                        "transfer:" + x.key,
                      )
                    : "") +
                  "</div>",
              ]),
            ),
            btn(
              "Relatório do proprietário (PDF)",
              "makepdf:" + o.id,
              "download",
            ),
          );
        })
        .join("") || ""
  );
}
function makePdf(owner, vehicle) {
  if (report !== "Repasses")
    return pdf(
      report,
      d.name +
        (report === "Frota" ? "" : "   /   " + date(from) + " a " + date(to)),
      [reportData],
      report + "-" + today,
    );
  const list = reportRows.filter(
    (x) => (!owner || x.owner.id == owner) && (!vehicle || x.c.id == vehicle),
  );
  if (!list.length) throw Error("Nenhum veículo selecionado.");
  const [year, mm] = reportPeriod.split("-");
  const sections = [
    {
      text: "Competência por vencimento • Apenas pagamentos baixados, sem cauções. Valores em reais. Traço indica falta de detalhamento. Este demonstrativo não é comprovante de transferência.",
    },
  ];
  const totals = (rows) =>
    ["gross", "expense", "fee", "net"].map((k) => cash(aggregate(rows, k)));
  sections.push({
    head: ["Veículos", "Faturamento", "Despesas", "Administração", "Líquido"],
    rows: [[list.length, ...totals(list)]],
    total: true,
  });
  for (const group of Object.values(Object.groupBy(list, (x) => x.owner.id))) {
    const o = group[0].owner;
    sections.push({
      title: o.name,
      head: [
        "Veículo / Placa",
        "Dias",
        "Base",
        "Juros",
        "Bruto",
        "Despesas",
        "Taxa",
        "Líquido",
        "Situação",
      ],
      widths: ["*", 26, 77, 64, 78, 65, 62, 78, 65],
      right: [1, 2, 3, 4, 5, 6, 7],
      total: true,
      rows: [
        ...group.map((x) => [
          x.c.name +
            " • " +
            x.c.plate +
            "\n" +
            x.rule +
            " · " +
            (x.archive ? "Importado" : "Calculado"),
          x.days,
          moneyOrBlank(x.base),
          moneyOrBlank(x.interest),
          ...totals([x]),
          x.status + (x.record ? "\n" + date(x.record.date) : ""),
        ]),
        [
          "Total",
          "",
          moneyOrBlank(aggregate(group, "base")),
          moneyOrBlank(aggregate(group, "interest")),
          ...totals(group),
          "",
        ],
      ],
    });
    if (owner) {
      const detail = group.flatMap((x) =>
        x.details
          ? x.details.map((a) => [x.c.plate, a[0], a[2], a[3], a[4], a[6]])
          : x.items.map(({ r, n, amount }) => [
              x.c.plate,
              "LOC-" + r.id,
              date(r.start),
              date(r.closed || r.end),
              n,
              x.archive ? "—" : cash(amount),
            ]),
      );
      if (detail.length)
        sections.push({
          title: "Locações do período",
          head: [
            "Placa",
            "Contrato",
            "Retirada",
            "Fim real ou previsto",
            "Dias",
            "Receita",
          ],
          rows: detail,
        });
      const costs = group.flatMap((x) =>
        x.archive
          ? []
          : x.jobs.map((j) => [
              x.c.plate,
              date(j.date),
              j.name,
              cash(j.cost * 100),
            ]),
      );
      if (costs.length)
        sections.push({
          title: "Despesas",
          head: ["Placa", "Data", "Serviço", "Valor"],
          rows: costs,
        });
      sections.push({
        text: "Taxas fixas proporcionais aos dias ativos, limitadas a 30 dias. Saldos negativos requerem conferência.",
      });
    }
  }
  return pdf(
    vehicle
      ? "Extrato do veículo"
      : owner
        ? "Repasse ao proprietário"
        : "Resumo de repasses",
    d.name + "   /   " + mm + " de " + year,
    sections,
    "repasse-" +
      reportPeriod +
      "-" +
      (vehicle ? list[0].c.plate : owner || selectedOwner),
  );
}
let member, members;
const collection = {
  black: ["Cupê preto", "#ffc461", "#39445b"],
  orange: ["Esportivo laranja", "#ff984b", "#bf4809"],
  mustang: ["Mustang GT", "#79baff", "#175be1"],
  viper: ["Viper GTS", "#ff8284", "#b52134"],
  huracan: ["Lamborghini Huracán", "#b8e957", "#537709"],
  porsche: ["Porsche 911 GT3", "#ffcd54", "#a85c00"],
  ferrari: ["Ferrari F8", "#ff7777", "#c02430"],
  gtr: ["Nissan GT-R", "#e595ff", "#9335b6"],
  bmw: ["BMW M4", "#67bfff", "#0c5bc6"],
  challenger: ["Dodge Challenger", "#c4a2ff", "#673bb0"],
  onix: ["Chevrolet Onix", "#96e4c9", "#13745b", true],
  plus: ["Onix Plus", "#ff939c", "#992539", true],
  tracker: ["Chevrolet Tracker", "#8fbfff", "#1d5797", true],
  mobi: ["Fiat Mobi", "#ff7474", "#ab1c1c", true],
  cronos: ["Fiat Cronos", "#adc5fb", "#33548a", true],
  kwid: ["Renault Kwid", "#ffa86d", "#934724", true],
  peugeot: ["Peugeot 208", "#c2c6df", "#465373", true],
  hb20: ["Hyundai HB20", "#80c8ff", "#1557ba", true],
  ka: ["Ford Ka", "#79d4eb", "#076682", true],
  versa: ["Nissan Versa", "#adcae2", "#486588", true],
  polo: ["Polo", "#98dfec", "#086b81", true],
  argo: ["Argo Trekking", "#ffdb54", "#955900", true],
};
const layouts = {
  classic: "Clássico",
  wide: "Panorâmico",
  compact: "Compacto",
};
const mode = () => (localStorage.theme ? "dark" : "light");
function themeChoice() {
  const key = mode();
  const wall = localStorage["wall-" + key],
    layout = localStorage["layout-" + key];
  return {
    wall: Object.hasOwn(collection, wall)
      ? wall
      : key === "dark"
        ? "black"
        : "orange",
    layout: Object.hasOwn(layouts, layout) ? layout : "classic",
  };
}
function applyAppearance() {
  const { wall, layout } = themeChoice(),
    body = document.body,
    dark = mode() === "dark";
  body.style.setProperty("--car", "url(/" + wall + ".webp)");
  body.style.setProperty("--accent", collection[wall][dark ? 1 : 2]);
  body.dataset.layout = layout;
}
let popular = false;
function gallery() {
  const { wall, layout } = themeChoice();
  return card(
    "Gerencial · Aparência",
    `
 <p class="notice">Escolha um carro para o login e o painel. Cada modo mantém suas preferências neste navegador.</p>
 <div class="actions">${btn("Esportivos · 10", "group:sport", "", popular ? "" : "active")}${btn("Populares · 12", "group:popular", "", popular ? "active" : "")}<small>Em uso · ${collection[wall][0]}</small></div>
 <div class="carsGallery">${Object.entries(collection)
   .filter(([, c]) => !!c[3] === popular)
   .map(
     ([id, [name]]) =>
       `<button data-do="wall:${id}" aria-pressed="${id === wall}"><img src="/${id}.webp" alt=""><span>${name}${id === wall ? icon("circle-check") : ""}</span></button>`,
   )
   .join("")}</div>
 <div class="actions"><b>Layout do painel</b>${Object.entries(layouts)
   .map(([id, label]) =>
     btn(label, "layout:" + id, "", id === layout ? "active" : ""),
   )
   .join("")}</div>`,
    '<div class="actions">' +
      btn("Claro", "mode:light", "sun", mode() === "light" ? "active" : "") +
      btn("Escuro", "mode:dark", "moon", mode() === "dark" ? "active" : "") +
      "</div>",
  );
}
function team() {
  if (!members) return "";
  return card(
    "Usuários da equipe",
    '<p class="notice">A equipe pode consultar e alterar os dados operacionais desta locadora. Apenas o administrador gerencia acessos. Inativar mantém o histórico.</p>' +
      (members.length
        ? table(
            "Nome|Usuário|Status|Ações",
            members.map((m) => [
              esc(m.name),
              esc(m.login),
              badge(m.active ? "Ativo" : "Inativo"),
              '<div class="actions">' +
                btn("Editar", "user:" + m.id, "pencil") +
                btn(m.active ? "Inativar" : "Reativar", "access:" + m.id) +
                btn("Histórico", "history:" + m.id, "history") +
                "</div>",
            ]),
          )
        : "<small>Nenhum usuário adicional cadastrado.</small>"),
    btn("Novo usuário", "user", "user-plus", "primary"),
  );
}
async function manage(op, id) {
  const m = members.find((x) => x.id == id);
  const dialog = $("dialog");
  if (op === "access") {
    if (
      !confirm(
        (m.active
          ? "Inativar e encerrar o acesso de "
          : "Reativar o acesso de ") +
          m.name +
          "?",
      )
    )
      return;
    await api("members", { id: m.id, active: !m.active });
    return load();
  }
  if (op === "history") {
    const events = await api("history/" + m.id);
    dialog.innerHTML =
      "<h2>Histórico de " +
      esc(m.name) +
      "</h2>" +
      table(
        "Data e hora|Ação|Cadastro|Responsável",
        events.map((e) => [
          new Date(e.at).toLocaleString("pt-BR"),
          esc(e.action),
          sub(e.name, e.login),
          esc(e.actor),
        ]),
      ) +
      "<footer>" +
      btn("Fechar", "cancel") +
      "</footer>";
  } else {
    dialog.innerHTML =
      "<h2>" +
      (m ? "Editar usuário" : "Novo usuário") +
      "</h2><form>" +
      fields(
        {
          name: "Nome completo",
          login: "Usuário",
          password: m
            ? "Nova senha (deixe em branco para manter)|password?"
            : "Senha (mín. 10 caracteres)|password",
        },
        m || {},
      ) +
      '<p class="notice">Use um login único sem espaços. ' +
      (m ? "Ao salvar, o usuário deverá entrar novamente." : "") +
      "</p><footer>" +
      btn("Cancelar", "cancel") +
      '<button class="primary">Salvar usuário</button></footer></form>';
    const form = dialog.querySelector("form");
    form.elements.password.autocomplete = "new-password";
    form.onsubmit = async (e) => {
      e.preventDefault();
      const saveButton = form.querySelector(".primary");
      saveButton.disabled = true;
      try {
        await api("members", {
          ...Object.fromEntries(new FormData(form)),
          id: m?.id,
        });
        dialog.close();
        await load();
      } catch (err) {
        alert(err.message);
      } finally {
        saveButton.disabled = false;
      }
    };
  }
  dialog.showModal();
  lucide.createIcons();
}

function settings() {
  return (
    team() +
    gallery() +
    card(
      "Dados da locadora",
      "<p>" +
        esc(d.name) +
        " · " +
        esc(d.admin) +
        "</p>" +
        (member ? "" : btn("Editar dados e logo", "edit:settings", "image")) +
        btn("Sair", "exit", "log-out"),
    ) +
    card(
      "Dados pessoais",
      "<p>" +
        d.drivers.length +
        " motoristas · " +
        d.owners.length +
        " proprietários</p><p>Abra o cadastro para consultar documentos ou excluir registros sem vínculos.</p>",
    ) +
    (orgs
      ? card(
          "Locadoras e acessos",
          table(
            "Empresa|Usuário|Status|",
            orgs.map((o) => [
              esc(o.name),
              esc(o.login),
              o.active ? "Ativo" : "Suspenso",
              o.id === 1
                ? "Principal"
                : btn(o.active ? "Suspender" : "Reativar", "toggle:" + o.id),
            ]),
          ),
          btn("Nova locadora", "edit:org", "plus", "primary"),
        )
      : "")
  );
}
const vehicle = { car: "Veículo|cars" },
  person = { driver: "Motorista|drivers" },
  event = {
    ...vehicle,
    name: "Descrição",
    date: "Data limite|date",
    cost: "Valor (R$)|money",
  };
const schema = {
  tickets: {
    ...event,
    ...person,
    infraction: "Data da infração|date?",
    status: "Status|Pendente,Paga",
  },
  checks: {
    type: "Tipo|Saída,Retorno",
    date: "Data|date",
    km: "Quilometragem|number",
    fuel: "Combustível (%)|percent",
    notes: "Descrição das avarias e observações|text?",
  },
  settings: {
    name: "Nome da locadora",
    admin: "Administrador",
    phone: "Telefone|tel?",
    pix: "Chave Pix|text?",
  },
  org: credentials,
};
const models =
  "Chevrolet Onix,Chevrolet Onix Plus,Chevrolet Tracker,Chevrolet Spin,Fiat Uno,Fiat Argo,Fiat Palio,Fiat Siena,Fiat Grand Siena,Fiat Toro,Fiat Punto,Fiat Fastback,Fiat Fiorino,Fiat Doblo,Fiat Idea,Fiat Weekend,Chevrolet Celta,Chevrolet Prisma,Chevrolet Corsa,Ford Fiesta,Ford EcoSport,Volkswagen Voyage,Volkswagen Fox,Volkswagen Saveiro,Volkswagen Up,Hyundai Tucson,Toyota Etios Sedan,Honda HR-V,Honda WR-V,Jeep Compass,Renault Logan Zen,Citroën C3,Citroën C4 Cactus,Fiat Cronos,Fiat Mobi,Fiat Pulse,Fiat Strada,Ford Ka,Honda City,Honda Civic,Honda Fit,Hyundai HB20,Hyundai HB20S,Hyundai Creta,Jeep Renegade,Nissan Versa,Nissan Kicks,Peugeot 208,Renault Kwid,Renault Logan,Renault Sandero,Renault Duster,Toyota Corolla,Toyota Etios,Toyota Yaris,Volkswagen Gol,Volkswagen Polo,Volkswagen Virtus,Volkswagen T-Cross,BYD Dolphin,BYD Dolphin Mini".split(
    ",",
  );
models.sort((a, b) => a.localeCompare(b, "pt-BR"));
function fields(spec, x) {
  return Object.entries(spec)
    .map(([k, s]) => {
      const [label, raw = "text"] = s.split("|"),
        type = raw.replace("?", ""),
        val = x[k] ?? "";
      const options = type.includes(",")
        ? type.split(",")
        : type === "years"
          ? Array.from({ length: 65 }, (_, i) => +today.slice(0, 4) + 1 - i)
          : ["drivers", "owners", "cars"].includes(type)
            ? d[type].map((o) => [o.id, o.name + " " + (o.plate || "")])
            : null;
      const input = options
        ? options.length
          ? select(k, options, val)
          : '<input required placeholder="Cadastre primeiro em ' +
            nav[type][0] +
            ' " pattern="^$">'
        : `<input name="${k}" type="${["money", "percent"].includes(type) ? "number" : type === "models" ? "text" : type}" ${type === "models" ? 'role="combobox" aria-controls="suggestions" aria-autocomplete="list" autocomplete="off" placeholder="Digite Fiat ou Uno…"' : ""} ${type === "percent" ? 'max="100"' : ""} ${type === "money" ? 'step="0.01"' : ""} min="0" ${type === "password" ? 'minlength="10"' : ""} value="${esc(val)}" ${raw.endsWith("?") ? "" : "required"}>`;
      return "<label>" + label + input + "</label>";
    })
    .join("");
}
async function save(next) {
  const error = validate(next);
  if (error) throw Error(error);
  await api("state", { d: next, v });
  await load();
}
function rentalPage(x) {
  const back = x.id ? "rents/" + x.id : "rents";
  const start = x.id ? stamp(x, "start") : now();
  const defaults = x.id
    ? x
    : {
        months: 1,
        payday: 5,
        deposit: 0,
        insurance: 10,
        cleaning: 200,
        delay: 150,
        breach: 500,
        share: 70,
      };
  const locked = x.id && bills.some((c) => c.r.id == x.id && c.paid);
  const numeric = (key, label, extra = 'step="0.01"', val = defaults[key]) =>
    `<label>${label}<input type="number" name="${key}" min="0" ${extra} value="${esc(val)}"></label>`;
  $("article").innerHTML =
    `<div class="title"><div><a href="#${back}">← Voltar</a><h1>${x.id ? "Editar locação" : "Nova locação"}</h1></div></div>
 <section class="rental"><p class="privacy">Use o olho para mostrar os valores e abrir o formulário.</p><form>
 ${locked ? "<p>Há pagamentos registrados. Somente as condições adicionais podem ser alteradas.</p>" : ""}
 <div class="fields">
 <label>Motorista *${select("driver", [["", d.drivers.length ? "Selecione" : "Cadastre um motorista"], ...d.drivers.map((p) => [p.id, p.name]).sort((a, b) => a[1].localeCompare(b[1]))], x.driver)}</label>
 <label>Veículo * (disponíveis)<select name="car" required></select></label>
 <label>Retirada *<input required type="datetime-local" name="pickup" value="${start}"></label>
 <label>Devolução prevista *<input required type="datetime-local" name="drop" value="${x.id ? stamp(x, "end") : plusMonths(start, 1)}"></label>
 ${numeric("months", "Prazo (meses)", 'max="120" placeholder="Personalizado"')}
 <label>Dia da semana do pagamento${select(
   "payday",
   weekdays.map((w, i) => [i, w]),
   defaults.payday ?? new Date(x.start).getUTCDay(),
 )}</label>
 <label>Diária (R$) — calculada (semanal ÷ 7)<input readonly name="daily"></label>
 ${numeric("price", "Valor semanal (R$) *", 'required step="0.01"')}
 ${numeric("deposit", "Caução (R$)", 'required step="0.01"', defaults.deposit ?? 0)}
 ${numeric("insurance", "Franquia do seguro (% da FIPE)", 'max="100" step="0.01"')}
 ${numeric("cleaning", "Multa higienização (R$)")}
 ${numeric("delay", "Multa por dia de atraso (R$)")}
 ${numeric("breach", "Multa por inadimplemento (R$)")}
 ${numeric("share", "Repasse ao proprietário (%)", 'required max="100" step="0.01"')}
 </div>
 <label>Observações<textarea name="notes" rows="3">${esc(x.notes)}</textarea></label>
 <small id="monthlyInfo"></small><output aria-live="polite"></output>
 <footer><a href="#${back}">Cancelar</a><button class="primary">${icon("check")}${x.id ? "Salvar alterações" : "Criar locação"}</button></footer>
 </form></section>`;
  document.body.classList.toggle("masked", hidden);
  const form = $(".rental form"),
    f = form.elements;
  f.driver.required = true;
  function read() {
    const { pickup, drop, daily, ...r } = Object.fromEntries(
      new FormData(form),
    );
    if (pickup) [r.start, r.startTime] = pickup.split("T");
    if (drop) [r.end, r.endTime] = drop.split("T");
    return { ...x, ...r };
  }
  function update(source) {
    if (
      ["pickup", "months"].includes(source) &&
      f.pickup.value &&
      +f.months.value > 0 &&
      f.months.validity.valid
    )
      f.drop.value = plusMonths(f.pickup.value, +f.months.value);
    if (source === "drop") f.months.value = "";
    const r = read(),
      n = duration(r);
    if (!source || ["pickup", "drop", "months"].includes(source)) {
      const cars = d.cars.filter(
        (c) =>
          (c.id == x.car || fleet(c) !== "Em oficina") &&
          !d.rents.some((s) => overlaps({ ...r, car: c.id }, s)),
      );
      const selected = source ? r.car : x.car;
      f.car.replaceChildren(
        new Option(cars.length ? "Selecione" : "Nenhum disponível", ""),
        ...cars.map(
          (c) =>
            new Option(c.name + " · " + c.plate, c.id, false, c.id == selected),
        ),
      );
    }
    if (source === "car" && r.car) {
      const c = car(r);
      f.price.value = Number(c.weekly ?? +c.price * 7).toFixed(2);
      f.share.value =
        c.feeMode === "percent"
          ? (100 - c.fee).toFixed(2)
          : c.feeMode === "monthly"
            ? 100
            : 70;
    }
    const fixed =
      x.id && r.car == x.car
        ? x.monthlyFee
        : car(r).feeMode === "monthly"
          ? car(r).fee
          : null;
    f.share.parentElement.hidden = fixed != null;
    form.querySelector("#monthlyInfo").textContent =
      fixed != null ? "Taxa mensal de administração: " + cash(fixed * 100) : "";
    const price = +f.price.value;
    f.daily.value = cash(total(price, 1));
    f.price.setCustomValidity(
      price > 0 ? "" : "Informe um valor semanal positivo.",
    );
    const error =
      n > 0 && n <= 3660
        ? ""
        : "A devolução deve ocorrer após a retirada, em até 10 anos.";
    f.drop.setCustomValidity(error);
    $("output").innerHTML =
      error ||
      `<div>Total estimado do período (${n} ${n === 1 ? "diária" : "diárias"})<h3>${cash(total(price, n))}</h3><small>Sem caução ou multas</small></div><div>Diária: ${cash(total(price, 1))}<br>Semanal: ${cash(price * 100)}</div>`;
  }
  update();
  if (locked)
    for (const el of form.querySelectorAll("input,select"))
      if (!["insurance", "cleaning", "delay", "breach"].includes(el.name))
        el.disabled = true;
  form.oninput = (e) => update(e.target.name);
  form.onsubmit = async (e) => {
    e.preventDefault();
    const submit = form.querySelector("button");
    try {
      submit.disabled = true;
      const next = structuredClone(d),
        r = read();
      if (locked)
        Object.assign(r, {
          start: x.start,
          end: x.end,
          startTime: x.startTime,
          endTime: x.endTime,
        });
      if (!x.id || x.car != r.car)
        r.monthlyFee = car(r).feeMode === "monthly" ? car(r).fee : null;
      r.owner = x.car == r.car && x.owner ? x.owner : car(r).owner;
      if (x.id) drafts.delete(x.id);
      if (x.id)
        Object.assign(
          next.rents.find((o) => o.id === x.id),
          r,
        );
      else {
        r.id = Math.max(1000, ...next.rents.map((a) => a.id)) + 1;
        next.rents.unshift(r);
      }
      await save(next);
      location.hash = "rents/" + r.id;
    } catch (err) {
      alert(err.message);
    } finally {
      submit.disabled = false;
    }
  };
  lucide.createIcons();
}
const states =
  "AC Acre|AL Alagoas|AP Amapá|AM Amazonas|BA Bahia|CE Ceará|DF Distrito Federal|ES Espírito Santo|GO Goiás|MA Maranhão|MT Mato Grosso|MS Mato Grosso do Sul|MG Minas Gerais|PA Pará|PB Paraíba|PR Paraná|PE Pernambuco|PI Piauí|RJ Rio de Janeiro|RN Rio Grande do Norte|RS Rio Grande do Sul|RO Rondônia|RR Roraima|SC Santa Catarina|SP São Paulo|SE Sergipe|TO Tocantins"
    .split("|")
    .map((s) => [s.slice(0, 2), s.replace(" ", " — ")]);
const ownerType = (x) =>
  x.personType ||
  ((x.doc || "").replace(/[^A-Za-z0-9]/g, "").length === 14 ? "PJ" : "PF");
const cityState = (x) => [x.city, x.uf].filter(Boolean).join("/");
function personPage(x) {
  const section = page,
    owner = section === "owners";

  const old = x.cnh?.match(/^([\d. -]+)\s*\(?([A-E]{1,2})\)?$/i);
  const values = x.id
    ? {
        ...x,
        cnh: old ? old[1].trim() : x.cnh,
        cnhCategory: x.cnhCategory ?? old?.[2],
        street: x.street ?? x.address,
      }
    : { nationality: "Brasileiro(a)", cnhCategory: "B" };
  const documents = structuredClone(x.documents || []);
  for (const [index, id] of (x.files || []).entries())
    documents.push({ id, kind: "Outro", name: "Anexo " + (index + 1) });
  const input = (key, label, attrs = "") =>
    `<label>${label}<input name="${key}" value="${esc(values[key])}" ${attrs}></label>`;
  $("article").innerHTML =
    `<div class="title"><div><a href="#${section}">← Voltar</a><h1>${x.id ? "Editar" : "Novo"} ${owner ? "proprietário" : "motorista"}</h1><small>${owner ? "Dono do veículo (locador do contrato)" : "Locatário do contrato (quem dirige o veículo)"}</small></div></div>
 <section class="rental driver"><form>
 ${owner ? `<h2>Tipo de pessoa</h2><div class="actions"><input type="hidden" name="personType" value="${ownerType(x)}"><button type="button" data-person="PF">Pessoa Física</button><button type="button" data-person="PJ">Pessoa Jurídica</button></div>` : ""}
 <h2 id="identity">Dados pessoais</h2><div class="fields">
 ${input("name", "Nome completo *", 'required pattern=".*\\S.*"')}${input("nationality", "Nacionalidade")}
 ${input("civil", "Estado civil", 'list="civil-options" placeholder="Solteiro(a), Casado(a)…"')}${input("doc", "CPF", 'inputmode="numeric" maxlength="14"')}
 ${input("rg", "RG")}${owner ? input("tradeName", "Nome fantasia") + input("representative", "Representante legal") + input("representativeDoc", "CPF do representante") : ""}${input("phone", "Telefone", 'type="tel"')}${input("email", "E-mail", 'type="email"')}
 </div><datalist id="civil-options">${["Solteiro(a)", "Casado(a)", "Divorciado(a)", "Viúvo(a)", "União estável"].map((v) => "<option>" + v + "</option>").join("")}</datalist>
 ${
   owner
     ? ""
     : `<h2>CNH</h2><div class="fields triple">
 ${input("cnh", "Número CNH", 'inputmode="numeric"')}${input("cnhCategory", "Categoria", 'list="categories"')}${input("expiry", "Validade", 'type="date"')}
 </div><datalist id="categories">${["A", "B", "C", "D", "E", "AB", "AC", "AD", "AE", "ACC"].map((v) => "<option>" + v + "</option>").join("")}</datalist>
 <div class="license-upload"><label for="driverPhoto">Foto da CNH / documento</label>
 <input hidden id="driverPhoto" type="file" accept="image/jpeg,image/png,application/pdf">
 <button type="button" id="chooseCNH">${icon("upload")}Selecionar arquivo</button><small id="photoInfo"></small></div>`
 }
 <h2>Endereço</h2><div class="fields address">
 ${input("street", "Rua")}${input("number", "Número")}${input("neighborhood", "Bairro")}${input("city", "Cidade")}
 <label>UF${select("uf", [["", "UF"], ...states.map(([uf]) => uf)], values.uf)}</label>${input("zip", "CEP", 'inputmode="numeric" maxlength="9"')}
 </div>
 ${
   owner
     ? `<h2>Dados bancários (para Pix)</h2><div class="fields">
 ${input("holder", "Titular", 'placeholder="Nome do titular da conta"')}${input("bank", "Banco")}
 ${input("agency", "Agência")}${input("account", "Conta")}${input("pix", "Chave Pix")}${input("forum", "Foro (cidade/UF)", 'placeholder="Ex.: São Paulo/SP"')}</div>`
     : `<h2>Contato de emergência</h2><div class="fields triple">${input("emergencyName", "Nome")}${input("emergencyPhone", "Telefone", 'type="tel"')}${input("relationship", "Parentesco")}</div>`
 }
 <label>Observações<textarea name="notes" rows="3">${esc(values.notes)}</textarea></label>
 <section class="documents"><h2>Documentos e anexos</h2>
 <p>Adicione fotos ou PDFs de até 4 MB cada. Use Ler e preencher para conferir os dados da CNH. Os anexos serão enviados ao salvar.</p>
 <div class="fields"><label>Categoria${select("kind", [...(owner ? ["CNH do proprietário", "Cartão CNPJ", "Contrato social"] : ["CNH do motorista"]), "RG", "CPF", "Comprovante de residência", "Contrato", "Outro"])}</label>
 <label>Arquivos<input id="uploads" type="file" accept="image/jpeg,image/png,application/pdf" multiple></label></div>
 <div id="attachments"></div><small role="status" id="scanInfo"></small></section>
 <footer>${x.id ? btn("Excluir", "delete:" + section + ":" + x.id, "trash-2") : ""}<a href="#${section}">Cancelar</a><button class="primary">Salvar</button></footer></form></section>`;
  const form = $(".driver form");
  if (owner) {
    const f = form.elements,
      ids = {};
    function changeType(type) {
      const pj = type === "PJ";
      ids[f.personType.value] = f.doc.value;
      f.personType.value = type;
      f.doc.value = ids[type] || "";
      f.doc.maxLength = pj ? 18 : 14;
      f.doc.inputMode = pj ? "text" : "numeric";
      f.doc.parentElement.firstChild.textContent = pj ? "CNPJ" : "CPF";
      f.namedItem("name").parentElement.firstChild.textContent = pj
        ? "Razão social *"
        : "Nome *";
      $("#identity").textContent = pj ? "Dados da empresa" : "Dados pessoais";
      for (const field of [
        "nationality",
        "civil",
        "rg",
        "tradeName",
        "representative",
        "representativeDoc",
      ]) {
        const off = ["nationality", "civil", "rg"].includes(field) ? pj : !pj;
        f[field].disabled = off;
        f[field].parentElement.hidden = off;
      }
      for (const button of all("[data-person]")) {
        const active = button.dataset.person === type;
        button.classList.toggle("primary", active);
        button.setAttribute("aria-pressed", active);
        button.onclick = () => changeType(button.dataset.person);
      }
    }
    changeType(ownerType(x));
  } else $("#chooseCNH").onclick = () => $("#driverPhoto").click();
  bindDocuments(form, x, documents, true);
  form.onsubmit = async (e) => {
    e.preventDefault();
    const submit = form.querySelector(".primary");
    submit.disabled = true;
    try {
      const { kind, ...obj } = Object.fromEntries(new FormData(form));
      obj.name = obj.name.trim();
      if (!obj.name) throw Error("Informe o nome completo.");
      if (!owner) obj.cnhCategory = obj.cnhCategory.toUpperCase();
      else
        for (const k of [
          "nationality",
          "civil",
          "rg",
          "tradeName",
          "representative",
          "representativeDoc",
        ])
          obj[k] ??= "";
      obj.address = [
        obj.street,
        obj.number,
        obj.neighborhood,
        obj.city,
        obj.uf,
        obj.zip,
      ]
        .filter(Boolean)
        .join(", ");
      obj.files = [];
      obj.documents = [];
      const next = structuredClone(d);
      if (x.id)
        Object.assign(
          next[section].find((p) => p.id === x.id),
          obj,
        );
      else
        next[section].unshift({
          ...obj,
          id: Math.max(0, ...d[section].map((p) => p.id)) + 1,
        });
      await uploadDocuments(documents, obj);
      await save(next);
      location.hash = section;
    } catch (err) {
      alert(err.message);
    } finally {
      submit.disabled = false;
    }
  };
  lucide.createIcons();
}
async function uploadDocuments(documents, obj) {
  for (const doc of documents) {
    if (!doc.id) doc.id = await api("file", doc.file);
    obj.documents.push({
      name: doc.name,
      kind: doc.kind,
      id: doc.id,
      size: doc.size,
    });
  }
}
function bindDocuments(
  form,
  x,
  documents,
  isDriver,
  canon,
  updateHint = () => {},
) {
  const f = form.elements;
  const attachments = $("#attachments"),
    info = $("#scanInfo");
  const touched = new Set();
  form.addEventListener("input", (e) => touched.add(e.target.name));
  const kinds = Array.from(f.kind.options, (o) => o.value);
  function draw() {
    if ($("#photoInfo"))
      $("#photoInfo").textContent = documents
        .filter((d) => d.kind.includes("CNH"))
        .map((d) => d.name)
        .join(", ");
    attachments.innerHTML =
      documents
        .map((doc, i) => {
          const size = doc.size ?? doc.file?.size;
          return `<div class="vehicle-file">
 <div class="file-label">${icon("file-text")}<div>${sub(doc.name, (size ? Math.ceil(size / 1024) + " KB · " : "") + (doc.file ? "Será enviado ao salvar" : "Salvo"))}</div></div>
 <select aria-label="Categoria de ${esc(doc.name)}" data-kind="${i}">${kinds.map((k) => "<option " + (k === doc.kind ? "selected" : "") + ">" + esc(k) + "</option>").join("")}</select>
 <div class="file-actions">
 ${doc.id ? `<a href="/file/${esc(doc.id)}?view=1" title="Visualizar" target="_blank">${icon("eye")}</a><a href="/file/${esc(doc.id)}" title="Baixar" download="${esc(doc.name)}">${icon("download")}</a>` : ""}
 ${doc.kind.includes(isDriver ? "CNH" : "CRLV") ? `<button type="button" data-scan="${i}">${icon("wand-sparkles")}Ler e preencher</button>` : ""}
 <button type="button" class="icon" data-remove="${i}" title="Remover anexo">${icon("trash-2")}</button>
 </div></div>`;
        })
        .join("") || "<small>Nenhum arquivo selecionado.</small>";
    lucide.createIcons();
  }
  function review(data) {
    const company = f.personType?.value === "PJ";
    if (company) {
      data.representative = data.name;
      data.representativeDoc = data.doc;
    }
    const labels = company
      ? {
          representative: "Representante legal",
          representativeDoc: "CPF do representante",
        }
      : isDriver
        ? {
            name: "Nome completo",
            doc: "CPF",
            rg: "RG",
            cnh: "Número da CNH",
            cnhCategory: "Categoria",
            expiry: "Validade",
          }
        : {
            plate: "Placa",
            brand: "Marca",
            model: "Modelo",
            year: "Ano do modelo",
            color: "Cor",
            renavam: "Renavam",
            chassis: "Chassi",
            fuel: "Combustível",
            uf: "UF de emplacamento",
          };
    const fuelNames = {
      GASOLINA: "Gasolina",
      ALCOOL: "Etanol",
      ETANOL: "Etanol",
      DIESEL: "Diesel",
      ELETRICO: "Elétrico",
      HIBRIDO: "Híbrido",
      GNV: "GNV",
      FLEX: "Flex",
    };
    const mapped = { ...data };
    if (data.brand)
      mapped.brand = canon(
        { CHEV: "Chevrolet", VW: "Volkswagen", GM: "Chevrolet" }[data.brand] ||
          data.brand,
      );
    if (data.fuel)
      mapped.fuel =
        fuelNames[data.fuel] ||
        (/GASOLINA/.test(data.fuel) && /ALCOOL|ETANOL/.test(data.fuel)
          ? "Flex"
          : null);
    const keys = Object.keys(labels).filter(
      (k) =>
        f[k] &&
        mapped[k] &&
        (!f[k].options ||
          Array.from(f[k].options).some((o) => o.value === mapped[k])),
    );
    if (!keys.length) {
      info.textContent =
        "Não identificamos dados compatíveis. Confira o documento ou tente uma imagem mais nítida.";
      return;
    }
    const modal = $("dialog");
    info.textContent = "Confira os dados identificados.";
    modal.innerHTML = `<form class="scan-review"><div class="row"><h2>Dados lidos do documento</h2>${btn("Fechar", "cancel", "x", "icon")}</div>
 <small>Confira e marque o que deseja aplicar ao formulário.</small>
 <div class="scan-list">${keys
   .map((k) => {
     const prior = f[k].value;
     const conflict =
       prior &&
       prior !== mapped[k] &&
       (x.id ||
         touched.has(k) ||
         !["uf", "year", "fuel", "cnhCategory"].includes(k));
     return `<label><input type="checkbox" value="${k}" ${conflict ? "" : "checked"}><span><small>${labels[k]}</small><b>${esc(k === "expiry" ? date(data[k]) : data[k])}</b>${data[k] !== mapped[k] ? "<small>No cadastro: " + esc(mapped[k]) + "</small>" : ""}${conflict ? "<small>Atual: " + esc(prior) + "</small>" : ""}</span></label>`;
   })
   .join("")}</div>
 <footer><small></small>${btn("Cancelar", "cancel")}<button class="primary">Preencher formulário</button></footer></form>`;
    const checked = () => all(".scan-list input:checked");
    const reviewForm = modal.querySelector("form");
    const count = () => {
      const n = checked().length;
      modal.querySelector("footer small").textContent =
        n + " de " + keys.length;
      modal.querySelector(".primary").disabled = !n;
    };
    reviewForm.onchange = count;
    count();
    reviewForm.onsubmit = (e) => {
      e.preventDefault();
      for (const el of checked()) {
        f[el.value].value = mapped[el.value];
        touched.add(el.value);
      }
      updateHint();
      info.textContent =
        "Campos aplicados: " +
        checked().length +
        ". Confira o cadastro antes de salvar.";
      modal.close();
    };
    lucide.createIcons();
    modal.showModal();
  }
  draw();
  attachments.onchange = (e) => {
    const i = e.target.dataset.kind;
    if (i == null) return;
    documents[i].kind = e.target.value;
    draw();
  };
  if ($("#driverPhoto"))
    $("#driverPhoto").onchange = (e) => addFiles(e, "CNH do motorista");
  $("#uploads").onchange = (e) => addFiles(e, f.kind.value);
  function addFiles(e, kind) {
    for (const file of e.target.files) {
      if (
        file.size > 4194304 ||
        !["application/pdf", "image/jpeg", "image/png"].includes(file.type)
      ) {
        alert("Selecione um PDF, JPG ou PNG de até 4 MB.");
        continue;
      }
      documents.push({ kind, name: file.name, size: file.size, file });
    }
    e.target.value = "";
    draw();
  }
  attachments.onclick = async (e) => {
    const button = e.target.closest("button");
    if (!button) return;
    const { scan, remove } = button.dataset;
    if (remove != null) {
      documents.splice(+remove, 1);
      info.textContent = "";
      draw();
      return;
    }
    if (scan == null) return;
    const doc = documents[scan];
    info.textContent = "Lendo a primeira página neste dispositivo…";
    const controls = [
      ...form.querySelectorAll(
        "#attachments select,#attachments button,#chooseCNH",
      ),
      $("#uploads"),
      form.querySelector(".primary"),
    ];
    controls.forEach((el) => (el.disabled = true));
    try {
      const { readFile } = await import("./reader.js");
      let file = doc.file;
      if (!file) {
        const res = await fetch("/file/" + encodeURIComponent(doc.id));
        if (!res.ok) throw Error();
        file = await res.blob();
      }
      const data = await readFile(file, isDriver);
      if (form.isConnected && (isDriver || !hidden) && !$("dialog").open)
        review(data);
      else info.textContent = "Leitura interrompida. Tente novamente.";
    } catch {
      info.textContent =
        "Não foi possível ler o arquivo. Confira o formato ou preencha manualmente.";
    } finally {
      controls.forEach((el) => (el.disabled = false));
    }
  };
}
function vehiclePage(x) {
  const year = +today.slice(0, 4);
  const [brand, ...parts] = (x.name || "").split(" ");
  const values = x.id
    ? {
        brand,
        model: parts.join(" "),
        weekly: (x.price * 7).toFixed(2),
        feeMode: "percent",
        fee: 30,
        ...x,
      }
    : {
        year,
        uf: "SP",
        km: 0,
        price: 150,
        weekly: 900,
        feeMode: "percent",
        fee: 10,
      };
  const input = (k, label, attrs = "") =>
    `<label>${label}<input name="${k}" value="${esc(values[k])}" ${attrs}></label>`;
  const num = (k, label, extra = "") =>
    input(k, label, 'type="number" min="0" ' + extra);
  const choice = (k, label, options) => {
    if (
      values[k] &&
      !options.some((v) => (Array.isArray(v) ? v[0] : v) == values[k])
    )
      options = [values[k], ...options];
    return "<label>" + label + select(k, options, values[k]) + "</label>";
  };
  const combo =
    'required autocomplete="off" role="combobox" aria-autocomplete="list"';
  const documents = structuredClone(x.documents || []);
  $("article").innerHTML =
    `<div class="title"><div><a href="#cars">← Voltar</a><h1>${x.id ? "Editar" : "Novo"} veículo</h1><small>${x.id ? "Atualize os dados do veículo" : "Cadastre um veículo na sua frota"}</small></div></div>
 <section class="rental vehicle"><p class="privacy">Use o olho para mostrar os valores e abrir o formulário.</p><form>
 ${choice("owner", "Proprietário (dono do veículo) *", [["", "Selecione"], ...d.owners.map((o) => [o.id, o.name]).sort((a, b) => a[1].localeCompare(b[1]))])}
 ${d.owners.length ? "" : '<p>Primeiro, <a href="#owners">cadastre um proprietário</a>.</p>'}
 <div class="fields specs">
 ${input("brand", "Marca *", combo + ' placeholder="Ex.: Fiat"')}
 ${input("model", "Modelo *", combo + ' placeholder="Ex.: Uno"')}
 ${choice(
   "year",
   "Ano *",
   Array.from({ length: 85 }, (_, i) => year + 1 - i),
 )}
 ${input("color", "Cor")}${input("plate", "Placa *", 'required maxlength="9"')}${choice("uf", "UF de emplacamento", [["", "Selecione"], ...states])}
 ${choice("category", "Categoria", ["Econômico", "Hatch", "Sedan", "SUV", "Executivo", "Premium", "Compacto", "Utilitário", "Picape", "Van", "Moto", "Outro"])}
 ${choice("uber", "Categoria Uber", ["Não se aplica", "Uber X", "Uber Comfort", "Uber Black", "Uber XL", "Uber Moto"])}
 ${choice("transmission", "Câmbio", ["Manual", "Automático", "Automatizado", "CVT", "Outro"])}
 ${choice("fuel", "Combustível", ["Flex", "Gasolina", "Etanol", "Diesel", "Elétrico", "Híbrido", "GNV", "Outro"])}
 ${num("km", "Km atual", "required")}${input("renavam", "Renavam", 'inputmode="numeric" maxlength="11"')}${input("chassis", "Chassi", 'maxlength="17"')}
 </div><div class="fields">
 ${num("price", "Diária padrão (R$)", 'required step="0.01"')}${num("weekly", "Semanal padrão (R$)", 'required step="0.01"')}
 ${input("licensing", "Vencimento licenciamento", 'type="date"')}${input("ipva", "Vencimento IPVA", 'type="date"')}
 </div><div class="hint"><button id="suggest" type="button">${icon("wand-sparkles")}Preencher pela placa</button><small id="calendarHint" role="status"></small></div>
 <div class="fields">${num("oil", "Km próxima troca de óleo")}${num("review", "Km próxima revisão")}</div>
 <hr><div class="fields">
 ${choice("feeMode", "Modelo de taxa de administração", [
   ["percent", "Percentual (%)"],
   ["monthly", "Valor fixo mensal (R$)"],
 ])}
 ${num("fee", '<span id="rateLabel"></span>', 'required step="0.01"')}
 </div>
 <label>Observações<textarea name="notes" rows="3">${esc(x.notes)}</textarea></label>
 <section class="documents"><h2>Documentos e anexos</h2>
 <p>Fotos JPG, PNG ou PDFs de até 4 MB por arquivo. Para importar os dados do CRLV, use Ler e preencher. Os anexos serão enviados ao salvar o veículo.</p>
 <div class="fields">${choice("kind", "Categoria", ["Documento do veículo (CRLV)", "Seguro", "Licenciamento", "IPVA", "Contrato", "Foto do veículo", "CNH", "Comprovante de residência", "Outro"])}
 <label>Arquivos<input id="uploads" type="file" accept="image/jpeg,image/png,application/pdf" multiple></label></div>
 <div id="attachments"></div><small role="status" id="scanInfo"></small></section>
 <footer>${x.id ? btn("Excluir", "delete:cars:" + x.id, "trash-2") : ""}<a href="#cars">Cancelar</a><button class="primary">Salvar veículo</button></footer>
 </form></section>`;
  document.body.classList.toggle("masked", hidden);
  const form = $(".vehicle form"),
    f = form.elements;
  f.owner.required = true;
  const brands = [...new Set(models.map((m) => m.split(" ")[0]))];
  const canon = (value) =>
    brands.find((b) => b.toLowerCase() === value.trim().toLowerCase()) ||
    value.trim();
  modelPicker(f.brand, () => brands);
  modelPicker(
    f.model,
    () =>
      models
        .filter(
          (m) =>
            !f.brand.value.trim() || m.startsWith(canon(f.brand.value) + " "),
        )
        .map((m) => m.slice(m.indexOf(" ") + 1)),
    (name) => {
      if (!f.brand.value)
        f.brand.value = models
          .find((m) => m.endsWith(" " + name))
          .split(" ")[0];
    },
  );
  const fees = { [values.feeMode]: values.fee };
  let mode = values.feeMode;
  function feeFields() {
    fees[mode] = f.fee.value;
    mode = f.feeMode.value;
    const pct = mode === "percent";
    $("#rateLabel").textContent = pct
      ? "Percentual da taxa (%)"
      : "Valor fixo mensal (R$)";
    f.fee.max = pct ? "100" : "";
    f.fee.value = fees[mode] ?? (pct ? 10 : "");
  }
  feeFields();
  f.feeMode.onchange = feeFields;
  function updateHint() {
    $("#suggest").disabled =
      !f.uf.value || !/^\d$/.test(f.plate.value.slice(-1));
    $("#calendarHint").textContent = $("#suggest").disabled
      ? "Informe a placa e a UF."
      : "Usa datas da frota para a mesma UF e final de placa. Confira no órgão estadual.";
  }
  f.plate.oninput = () => {
    f.plate.value = f.plate.value.toUpperCase().replace(/[- ]/g, "");
    updateHint();
  };
  f.uf.onchange = updateHint;
  updateHint();
  $("#suggest").onclick = () => {
    const dates = suggestedDates(d.cars, f.uf.value, f.plate.value, x.id, year);
    const filled = Object.keys(dates).filter((k) => !f[k].value);
    for (const k of filled) f[k].value = dates[k];
    $("#calendarHint").textContent = filled.length
      ? "Sugestões da frota para " +
        year +
        ". Confira as datas com o órgão estadual."
      : "Sem datas únicas para completar em " +
        year +
        ". Informe manualmente conforme o calendário estadual.";
  };
  bindDocuments(form, x, documents, false, canon, updateHint);
  form.onsubmit = async (e) => {
    e.preventDefault();
    const submit = form.querySelector(".primary");
    submit.disabled = true;
    try {
      const { kind, ...obj } = Object.fromEntries(new FormData(form));
      obj.brand = canon(obj.brand);
      obj.model = obj.model.trim();
      obj.name = obj.brand + " " + obj.model;
      obj.plate = obj.plate.trim().toUpperCase();
      obj.chassis = obj.chassis.toUpperCase();
      obj.documents = [];
      const next = structuredClone(d);
      if (x.id)
        Object.assign(
          next.cars.find((c) => c.id == x.id),
          obj,
        );
      else
        next.cars.unshift({
          ...obj,
          id: Math.max(0, ...d.cars.map((c) => c.id)) + 1,
        });
      const error = validate(next);
      if (error) throw Error(error);
      await uploadDocuments(documents, obj);
      await save(next);
      location.hash = "cars";
    } catch (err) {
      alert(err.message);
    } finally {
      submit.disabled = false;
    }
  };
  lucide.createIcons();
}

function modelPicker(input, choices, onChoose) {
  const list = document.createElement("div");
  list.className = "suggestions";
  list.id = "suggestions-" + input.name;
  input.setAttribute("aria-controls", list.id);
  list.role = "listbox";
  input.parentElement.classList.add("picker");
  input.after(list);
  let index = -1;
  function close() {
    list.hidden = true;
    input.setAttribute("aria-expanded", "false");
    input.removeAttribute("aria-activedescendant");
  }
  function choose(el) {
    input.value = el.textContent;
    onChoose?.(input.value);
    close();
  }
  function show() {
    const q = input.value.toLowerCase().trim();
    index = -1;
    if (!q && input.name === "model" && !input.form.elements.brand.value)
      return close();
    const matches = choices().filter((m) =>
      q.split(/\s+/).every((t) => m.toLowerCase().includes(t)),
    );
    if (matches.includes("Uno"))
      matches.unshift(...matches.splice(matches.indexOf("Uno"), 1));
    if (!matches.length) return close();
    list.replaceChildren(
      ...matches.map((name, i) => {
        const opt = document.createElement("div");
        opt.role = "option";
        opt.id = list.id + i;
        opt.textContent = name;
        opt.onmousedown = (e) => e.preventDefault();
        opt.onclick = (e) => {
          e.preventDefault();
          choose(opt);
        };
        return opt;
      }),
    );
    list.hidden = false;
    list.scrollTop = 0;
    input.setAttribute("aria-expanded", "true");
  }
  close();
  input.oninput = input.onfocus = show;
  input.onblur = close;
  input.onkeydown = (e) => {
    if (list.hidden) return;
    if (e.key === "Escape") {
      e.preventDefault();
      close();
    }
    if (e.key === "Enter" && index >= 0) {
      e.preventDefault();
      choose(list.children[index]);
    }
    if (["ArrowUp", "ArrowDown"].includes(e.key)) {
      e.preventDefault();
      const n = list.children.length;
      index = (index + (e.key === "ArrowUp" ? -1 : 1) + n) % n;
      Array.from(list.children).forEach((el, i) =>
        el.setAttribute("aria-selected", i === index),
      );
      input.setAttribute("aria-activedescendant", list.children[index].id);
      list.children[index].scrollIntoView({ block: "nearest" });
    }
  };
}

function edit(k, key) {
  if (k === "jobs") return serviceForm(key);
  if (["drivers", "owners"].includes(k))
    return (location.hash = k + "/" + (key ? key + "/edit" : "new"));
  if (k === "cars")
    return (location.hash = "cars/" + (key ? key + "/edit" : "new"));
  if (k === "rents")
    return (location.hash = "rents/" + (key ? key + "/edit" : "new"));

  if (hidden && ["cars", "tickets", "jobs"].includes(k))
    return alert("Ative a exibição de valores pelo olho para editar.");
  const modal = $("dialog"),
    x =
      k === "settings"
        ? d
        : key
          ? get(k, key)
          : {
              date: today,
              start: today,
              end: add(28),
              deposit: 0,
              share: 70,
              fuel: 50,
              km: k === "checks" ? car(get("rents", id)).km : 0,
              price: "",
            };
  const linked =
    k === "tickets" && (x.rent || (page === "rents" && id && !key ? +id : 0));
  if (linked && !key)
    Object.assign(x, {
      car: get("rents", linked).car,
      driver: get("rents", linked).driver,
      infraction: today,
    });
  const upload = ["checks", "settings"].includes(k);
  modal.innerHTML =
    '<div class="row"><h2>' +
    (key
      ? "Editar cadastro"
      : nav[k]?.[2] || (k === "org" ? "Nova locadora" : "Dados da locadora")) +
    "</h2>" +
    btn("Fechar", "cancel", "x", "icon") +
    '</div><form><div class="fields">' +
    fields(schema[k], x) +
    "</div>" +
    (k === "checks"
      ? '<p>Marque as áreas com avarias</p><div class="damage"><svg viewBox="0 0 320 140" aria-hidden="true"><g fill="#cad8ed" stroke="#7492be" stroke-width="2"><rect x="20" y="16" rx="40" width="280" height="108"/><path fill="#527298" d="M80 25 Q60 70 80 115 L110 105V35Z M230 26 Q250 70 230 114L206 104V36Z M92 23H222L198 33H118Z M92 117H222L198 107H118Z"/><rect x="116" y="39" width="84" height="62" rx="14" fill="#edf3ff"/><path d="M28 44L43 28M28 96L43 112" stroke="white" stroke-width="7"/><path d="M290 44L280 28M290 96L280 112" stroke="#fc6464" stroke-width="7"/></g></svg>' +
        [
          "Frente",
          "Lado esquerdo",
          "Teto",
          "Lado direito",
          "Traseira",
          "Interior",
          "Pneus",
          "Vidros",
        ]
          .map(
            (t) =>
              '<label><input type="checkbox" name="damage" value="' +
              t +
              '">' +
              t +
              "</label>",
          )
          .join("") +
        "</div>"
      : "") +
    (upload
      ? "<label>" +
        (k === "settings" ? "Logo PNG ou JPG" : "Anexos PNG, JPG ou PDF") +
        ' · até 4 MB por arquivo<input type="file" accept="image/png,image/jpeg' +
        (k === "settings" ? '">' : ',application/pdf" multiple>') +
        "</label>" +
        links(x) +
        (x.files?.length
          ? '<label><input name="removeFiles" type="checkbox">Remover todos os anexos anteriores</label>'
          : "")
      : "") +
    "<footer>" +
    (key && ["drivers", "owners", "jobs", "tickets", "cars"].includes(k)
      ? btn("Excluir", "delete:" + k + ":" + key, "trash-2")
      : "") +
    '<button class="primary">Salvar</button></footer></form>';
  modal.showModal();
  lucide.createIcons();
  const form = $("dialog form");
  if (linked) {
    form.elements.car.disabled = true;
    form.elements.driver.disabled = true;
  }

  form.onsubmit = async (e) => {
    e.preventDefault();
    const submit = form.querySelector(".primary");
    submit.disabled = true;
    try {
      const fd = new FormData(form),
        obj = Object.fromEntries(fd),
        next = structuredClone(d);
      if (linked)
        Object.assign(obj, { rent: linked, car: x.car, driver: x.driver });
      if (k === "org") {
        await api("org", obj);
        await load();
      } else {
        if (k === "checks") {
          obj.rent = +id;
          obj.damage = fd.getAll("damage").join(", ");
          const c = next.cars.find((c) => c.id == get("rents", id).car);
          c.km = Math.max(+c.km, +obj.km);
        }
        if (obj.removeFiles) {
          obj.files = [];
          delete obj.removeFiles;
        }
        for (const f of form.querySelector("[type=file]")?.files || []) {
          if (f.size > 4194304) throw Error("Limite de 4 MB");
          const file = await api(
            "file" + (k === "settings" ? "?logo=1" : ""),
            f,
          );
          if (k === "settings") obj.logo = file;
          else obj.files = [...(obj.files || x.files || []), file];
        }
        if (k === "settings") Object.assign(next, obj);
        else if (key)
          Object.assign(
            next[k].find((a) => a.id == key),
            obj,
          );
        else
          next[k].unshift({
            ...obj,
            id: Math.max(0, ...next[k].map((a) => a.id)) + 1,
          });
        await save(next);
      }
      modal.close();
    } catch (err) {
      alert(err.message);
    } finally {
      submit.disabled = false;
    }
  };
}
document.onclick = async (e) => {
  const button = e.target.closest("[data-do]");
  if (!e.target.closest(".search") && $("#results"))
    $("#results").innerHTML = "";
  if (e.target.closest("aside a")) document.body.classList.remove("open");
  if (!button) {
    if (!e.target.closest("aside")) document.body.classList.remove("open");
    return;
  }
  const [op, k, key] = button.dataset.do.split(":"),
    next = structuredClone(d);
  try {
    if (op === "tab") {
      report = k;
      return render();
    }
    if (op === "whole") {
      from = "2000-01-01";
      to = "2099-12-31";
      return render();
    }
    if (op === "makepdf" || op === "downloadReport") {
      if (hidden) throw Error("Mostre os valores antes de exportar.");
      if (op === "makepdf") return await makePdf(k, key);
      const csv = [reportData.head, ...reportData.rows]
        .map((row) =>
          row
            .map(
              (v) =>
                '"' +
                String(v ?? "")
                  .replace(/^\s*[=+@-]/, "'$&")
                  .replaceAll('"', '""') +
                '"',
            )
            .join(";"),
        )
        .join("\r\n");
      const a = document.createElement("a");
      a.href = URL.createObjectURL(
        new Blob(["\ufeff" + csv], { type: "text/csv" }),
      );
      a.download = report + ".csv";
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
      return;
    }
    if (op === "transfer") {
      const row = reportRows.find((x) => x.key === k);
      if (hidden || !row) throw Error("Confira os valores antes de registrar.");
      if (
        !confirm(
          (row.record
            ? "Desfazer baixa"
            : "Registrar pagamento de " + cash(row.net)) +
            " • " +
            row.c.plate +
            "? Nenhuma transferência bancária será realizada.",
        )
      )
        return;
      next.transfers ??= {};
      if (row.record) delete next.transfers[k];
      else if (row.net > 0) next.transfers[k] = { date: today, net: row.net };
      return await save(next);
    }
    if (op === "unlink" && confirm("Excluir este documento da locação?")) {
      next.rents.find((x) => x.id == id).documents.splice(+k, 1);
      return await save(next);
    }
    if (op === "service") return serviceForm(null, k, decodeURIComponent(key));
    if (op === "edit") return edit(k, key);
    if (op === "menu") return document.body.classList.toggle("open");
    if (op === "cancel") return $("dialog").close();
    if (op === "whatsapp") {
      const phone = (driver(get("rents", k)).phone || "").replace(/\D/g, "");
      if (!phone) return alert("Cadastre o telefone do motorista com DDD.");
      window.open(
        "https://wa.me/" + (phone.length <= 11 ? "55" : "") + phone,
        "_blank",
        "noopener,noreferrer",
      );
      return;
    }
    if (op === "go") return (location.hash = k);
    if (op === "print") return print();
    if (op === "exit") {
      await api("exit", {});
      history.replaceState(null, "", location.pathname);
      location.reload();
      return;
    }
    if (op === "toggle" && confirm("Alterar acesso da locadora?")) {
      await api("org", { id: +k });
      return await load();
    }
    if (op === "eye") {
      hidden = !hidden;
      localStorage.eye = +hidden;
      if ($(".rental") && !$(".generator")) {
        document.body.classList.toggle("masked", hidden);
        button.innerHTML = icon(hidden ? "eye-off" : "eye");
        button.title = hidden ? "Mostrar valores" : "Ocultar valores";
        if (page === "rents")
          $(".rental input[name=price]").dispatchEvent(
            new Event("input", { bubbles: true }),
          );
        lucide.createIcons();
        return;
      }
    }
    if (["user", "access", "history"].includes(op)) return await manage(op, k);
    if (op === "group") {
      popular = k === "popular";
      return render();
    }
    if (op === "wall" || op === "layout") {
      localStorage[op + "-" + mode()] = k;
      return render();
    }
    if (op === "mode") {
      localStorage.theme = k === "dark" ? "dark" : "";
      return render();
    }
    if (op === "theme") {
      localStorage.theme = localStorage.theme ? "" : "dark";
      document.body.classList.toggle("dark", !!localStorage.theme);
      applyAppearance();
      if (page === "settings" && d) return render();
      button.innerHTML = icon(localStorage.theme ? "sun" : "moon");
      lucide.createIcons();
      return;
    }
    if (op === "delete" && confirm("Excluir este registro?")) {
      if (
        d.rents.some((r) => k === "owners" && r.owner == key) ||
        [...d.jobs, ...d.tickets].some(
          (j) =>
            (k === "drivers" && j.driver == key) ||
            (k === "cars" && j.car == key),
        )
      )
        throw Error("Registro em uso");
      if (k === "rents") {
        if (
          bills.some((c) => c.r.id == key && c.paid) ||
          d.checks.some((c) => c.rent == key) ||
          d.tickets.some((c) => c.rent == key) ||
          get(k, key).documents?.length
        )
          throw Error(
            "Há registros vinculados. Finalize a locação para preservar o histórico.",
          );
        drafts.delete(+key);
      }
      if (k === "jobs") removeService(next, key);
      else next[k] = next[k].filter((x) => x.id != key);
      await save(next);
      $("dialog").close();
      if (["cars", "drivers", "owners"].includes(k)) location.hash = k;
    }
    if (op === "pay" && d.paid[k]) return;
    if (
      op === "pay" &&
      !hidden &&
      confirm(
        "Confirmar recebimento de " +
          cash(bills.find((c) => c.key === k).amount) +
          " hoje?",
      )
    ) {
      next.paid[k] = today;
      await save(next);
    }
    if (op === "pay" && hidden)
      alert("Mostre os valores para conferir o recebimento.");
    if (
      op === "close" &&
      confirm(
        "Finalizar e liberar veículo? O cronograma de cobranças será mantido.",
      )
    ) {
      next.rents.find((r) => r.id == k).closed = today;
      await save(next);
    }
    if (op === "csv") {
      const csv = all("table tr")
        .map((tr) =>
          [...tr.cells]
            .map(
              (td) =>
                '"' +
                td.innerText.replace(/^[=+@-]/, "'$&").replaceAll('"', '""') +
                '"',
            )
            .join(";"),
        )
        .join("\r\n");
      const a = document.createElement("a");
      a.href = URL.createObjectURL(
        new Blob(["\ufeff" + csv], { type: "text/csv" }),
      );
      a.download = report + ".csv";
      a.click();
      return;
    }
    render();
  } catch (err) {
    alert(err.message);
  }
};
document.onchange = (e) => {
  if (e.target.closest("dialog") || !e.target.value) return;
  const val = e.target.value;
  switch (e.target.name) {
    case "month":
      month = val;
      break;
    case "period":
      period = +val;
      break;
    case "from":
      from = val;
      break;
    case "to":
      to = val;
      break;
    case "filter":
      filter = val;
      break;
    case "who":
      selectedOwner = val;
      break;
    case "origin":
      archive = val === "archive";
      break;
    case "competence":
      if (/^\d{4}-\d{2}$/.test(val)) reportPeriod = val;
      break;
    case "report":
      report = val;
      break;
    default:
      return;
  }
  render();
};
const searchText = (text) =>
  text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f.\s()\/-]/g, "");
document.oninput = (e) => {
  if (e.target.id === "find")
    all("tbody tr").forEach(
      (tr) =>
        (tr.hidden = !searchText(tr.textContent).includes(
          searchText(e.target.value),
        )),
    );
};
document.onkeydown = (e) => {
  if (e.ctrlKey && e.key === "k") {
    e.preventDefault();
    $("#search")?.focus();
  }
};
window.onhashchange = () => {
  $("dialog").close();
  render();
  scrollTo(0, 0);
};
load();
