import express from "express";
import { rateLimit } from "express-rate-limit";
import { DatabaseSync } from "node:sqlite";
import { randomUUID, scryptSync } from "node:crypto";
import { mkdirSync } from "node:fs";
import { initial, validate } from "./public/core.js";
const app = express(),
  demo = process.env.NODE_ENV !== "production" && !process.env.REAL;
mkdirSync("data", { recursive: true });
const db = new DatabaseSync(demo ? ":memory:" : "data/elo.db"),
  sql = (s) => db.prepare(s);
db.exec(
  "CREATE TABLE IF NOT EXISTS org(id INTEGER PRIMARY KEY, login TEXT UNIQUE, pass TEXT, active INTEGER DEFAULT 1, version INTEGER DEFAULT 1, body TEXT); CREATE TABLE IF NOT EXISTS files(id TEXT PRIMARY KEY, org INTEGER, mime TEXT, content BLOB)",
);
db.exec(`
CREATE TABLE IF NOT EXISTS members(
 id INTEGER PRIMARY KEY, org INTEGER NOT NULL REFERENCES org(id),
 name TEXT NOT NULL, login TEXT UNIQUE NOT NULL COLLATE NOCASE,
 salt TEXT NOT NULL, pass TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 1);
CREATE TABLE IF NOT EXISTS member_events(
 id INTEGER PRIMARY KEY, org INTEGER NOT NULL, member INTEGER NOT NULL,
 at INTEGER NOT NULL, actor TEXT NOT NULL, action TEXT NOT NULL, name TEXT NOT NULL, login TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS member_history ON member_events(org,member,id);
CREATE TRIGGER IF NOT EXISTS unique_org_login BEFORE INSERT ON org
 WHEN EXISTS(SELECT 1 FROM members WHERE login=NEW.login)
 BEGIN SELECT RAISE(ABORT,'Login indisponível'); END;
`);
function logMember(m, actor, action) {
  sql(
    "insert into member_events(org,member,at,actor,action,name,login) values(?,?,?,?,?,?,?)",
  ).run(m.org, m.id, Date.now(), actor, action, m.name, m.login);
}
function updateMember({ org, member, body: b }, res) {
  if (member) return res.sendStatus(403);
  const old =
    b.id == null
      ? null
      : sql("select * from members where org=? and id=?").get(org.id, b.id);
  if (b.id != null && !old) return res.sendStatus(404);
  let action,
    id = old?.id;
  db.exec("BEGIN IMMEDIATE");
  try {
    if (old && typeof b.active === "boolean") {
      action = b.active ? "Reativado" : "Inativado";
      sql("update members set active=? where id=?").run(+b.active, id);
    } else {
      const name = b.name?.trim(),
        login = b.login?.trim();
      if (
        !name ||
        name.length > 100 ||
        !login ||
        login.length > 80 ||
        /\s/.test(login) ||
        ((!old || b.password) &&
          (typeof b.password !== "string" ||
            b.password.length < 10 ||
            b.password.length > 256))
      )
        throw Error();
      if (
        sql("select 1 from org where login=? collate nocase").get(login) ||
        sql("select 1 from members where login=? and id<>?").get(login, id ?? 0)
      ) {
        db.exec("ROLLBACK");
        return res
          .status(409)
          .send("Este usuário já está em uso. Escolha outro login.");
      }
      const salt = b.password ? randomUUID() : old.salt,
        pass = b.password ? hash(b.password, salt) : old.pass;
      if (old) {
        sql("update members set name=?,login=?,salt=?,pass=? where id=?").run(
          name,
          login,
          salt,
          pass,
          id,
        );
        action = b.password ? "Editado e senha alterada" : "Editado";
      } else {
        id = sql(
          "insert into members(org,name,login,salt,pass) values(?,?,?,?,?)",
        ).run(org.id, name, login, salt, pass).lastInsertRowid;
        action = "Criado";
      }
    }
    logMember(
      sql("select * from members where id=?").get(id),
      org.login,
      action,
    );
    db.exec("COMMIT");
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
  for (const [token, s] of sessions)
    if (s.member === id) sessions.delete(token);
  res.json({});
}

const sessions = new Map(),
  hash = (p, l) => scryptSync(p, l, 64).toString("hex");
const empty = () => !sql("select id from org limit 1").get();
function create(login, password, name, admin) {
  if (
    !login ||
    !name ||
    password?.length < 10 ||
    typeof password !== "string" ||
    sql("select id from org where login=?").get(login)
  )
    throw Error();
  sql("insert into org(login,pass,body) values(?,?,?)").run(
    login,
    hash(password, login),
    JSON.stringify({ ...initial(demo && empty()), name, admin }),
  );
}
if (demo) create("demo", randomUUID(), "Elo Locações", "Ricardo Costa");
app.use((req, res, next) => {
  res.set({
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    "Content-Security-Policy":
      "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self'; img-src 'self' blob: data:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
  });
  if (req.method !== "GET" && req.get("X-Elo") !== "1")
    return res.sendStatus(403);
  next();
});
app.use(express.static("public"));
for (const [url, folder] of Object.entries({
  relpdf: "pdfmake/build",
  ocr: "tesseract.js/dist",
  core: "tesseract.js-core",
  lang: "@tesseract.js-data/por/4.0.0_best_int",
  pdf: "pdfjs-dist/build",
})) {
  app.use(
    "/" + url,
    express.static("node_modules/" + folder, { index: false }),
  );
}
for (const [url, file] of [
  ["/font", "@fontsource-variable/inter/files/inter-latin-wght-normal.woff2"],
  ["/icons", "lucide/dist/umd/lucide.min.js"],
])
  app.get(url, (_, res) => res.sendFile(file, { root: "node_modules" }));
app.use(express.json({ limit: "6mb" }));
db.exec(`CREATE TABLE IF NOT EXISTS versions (
 token TEXT PRIMARY KEY, org INTEGER NOT NULL, rent INTEGER NOT NULL,
 created INTEGER NOT NULL, driver TEXT NOT NULL, content TEXT NOT NULL, fields TEXT NOT NULL,
 accepted INTEGER, revoked INTEGER DEFAULT 0);
 CREATE INDEX IF NOT EXISTS version_rent ON versions(org,rent,created)`);
const validity = 30 * 86400000;
app.post("/accept", rateLimit({ windowMs: 60000, limit: 40 }), (req, res) => {
  const { token, name, agree } = req.body;
  const version = sql(
    "SELECT v.content,v.driver,v.accepted FROM versions v JOIN org o ON o.id=v.org WHERE v.token=? AND o.active=1 AND v.revoked=0 AND v.created>?",
  ).get(token, Date.now() - validity);
  if (!version)
    return res.status(404).send("Link inválido, expirado ou revogado.");
  if (agree === true) {
    if (version.accepted)
      return res.status(409).send("Esta versão já foi aceita.");
    if (
      typeof name !== "string" ||
      name.trim().toLowerCase() !== version.driver.trim().toLowerCase()
    )
      return res
        .status(400)
        .send("Informe o nome completo conforme o contrato.");
    version.accepted = Date.now();
    sql(
      "UPDATE versions SET accepted=? WHERE token=? AND accepted IS NULL",
    ).run(version.accepted, token);
  }
  res.json(version);
});
app.post("/login", rateLimit({ windowMs: 60000, limit: 12 }), (req, res) => {
  let { login, password, name, admin } = req.body;
  if (empty()) create(login, password, name, admin);
  const org = sql("select id,pass from org where login=? and active=1").get(
    login,
  );
  const member = org
    ? null
    : sql(
        "select m.* from members m join org o on o.id=m.org where m.login=? and m.active=1 and o.active=1",
      ).get(login);
  if (
    !(org || member) ||
    hash(password, member?.salt ?? login) !== (org || member).pass
  )
    return res.status(403).send("Confira o acesso e a senha");
  const token = randomUUID();
  if (member) logMember(member, member.login, "Entrou");
  sessions.set(token, {
    id: org?.id ?? member.org,
    member: member?.id,
    end: Date.now() + 43200000,
  });
  res.cookie("elo", token, { httpOnly: true, sameSite: "strict" }).json({});
});
app.use((req, res, next) => {
  const token = req.headers.cookie?.match(/(?:^|; )elo=([^;]+)/)?.[1],
    s = sessions.get(token);
  if (req.path === "/exit") {
    sessions.delete(token);
    return res.clearCookie("elo").json({});
  }
  req.org = sql("select * from org where id=? and active=1").get(
    s?.end > Date.now() ? s.id : demo ? 1 : 0,
  );
  if (s?.member) {
    req.member = sql(
      "select id,name,login from members where id=? and org=? and active=1",
    ).get(s.member, s.id);
    if (!req.member || s.end <= Date.now()) return res.status(401).json({});
  }
  if (!req.org) return res.status(401).json({ setup: empty() });
  if (req.get("X-Org") && req.get("X-Org") !== String(req.org.id))
    return res.status(409).send("Sessão alterada. Recarregue a página.");
  next();
});
app.post("/versions", ({ org, body: b }, res) => {
  const r = JSON.parse(org.body).rents.find((x) => x.id === b.rent);
  if (!r) return res.sendStatus(404);
  if (b.content) {
    const driver = JSON.parse(org.body).drivers.find((x) => x.id == r.driver);
    if (
      b.v !== org.version ||
      typeof b.content !== "string" ||
      b.content.length > 50000 ||
      JSON.stringify(b.fields).length > 20000
    )
      return res.status(409).send("Revise os campos e a versão da locação.");
    sql(
      "INSERT INTO versions(token,org,rent,created,driver,content,fields) VALUES(?,?,?,?,?,?,?)",
    ).run(
      randomUUID(),
      org.id,
      r.id,
      Date.now(),
      driver.name,
      b.content,
      JSON.stringify(b.fields),
    );
  }
  if (b.revoke)
    sql("UPDATE versions SET revoked=1 WHERE org=? AND rent=? AND token=?").run(
      org.id,
      r.id,
      b.revoke,
    );
  res.json(
    sql("SELECT * FROM versions WHERE org=? AND rent=? ORDER BY created DESC")
      .all(org.id, r.id)
      .map((v) => ({ ...v, expires: v.created + validity })),
  );
});
app.post("/members", updateMember);
app.get("/history/:id", ({ member, org, params }, res) => {
  if (member) return res.sendStatus(403);
  res.json(
    sql(
      "select at,actor,action,name,login from member_events where org=? and member=? order by id desc",
    ).all(org.id, params.id),
  );
});
app.get("/state", ({ org: o, member }, res) =>
  res.json({
    d: JSON.parse(o.body),
    v: o.version,
    orgId: o.id,
    member,
    members: member
      ? null
      : sql(
          "select id,name,login,active from members where org=? order by active desc,name",
        ).all(o.id),
    demo,
    orgs:
      !member && o.id === 1
        ? sql(
            "select id,login,active,json_extract(body,'$.name') as name from org",
          ).all()
        : null,
  }),
);
app.post("/org", ({ org, member, body: b }, res) => {
  if (member || org.id !== 1) return res.sendStatus(403);
  if (b.id) {
    sql("update org set active=1-active where id=? and id>1").run(b.id);
    for (let [k, s] of sessions) if (s.id == b.id) sessions.delete(k);
  } else create(b.login, b.password, b.name, b.admin);
  res.json({});
});
app.post("/state", ({ org, member, body: { d, v } }, res) => {
  if (member) {
    const original = JSON.parse(org.body);
    if (
      ["name", "admin", "logo", "phone", "pix"].some(
        (k) => original[k] !== d[k],
      )
    )
      return res.sendStatus(403);
  }
  for (const old of JSON.parse(org.body).rents) {
    if (
      !d.rents.some((x) => x.id === old.id) &&
      sql("SELECT 1 FROM versions WHERE org=? AND rent=?").get(org.id, old.id)
    )
      return res
        .status(409)
        .send(
          "Contrato com versões salvas. Finalize a locação para manter o histórico.",
        );
  }
  const error = validate(d);
  if (error) return res.status(400).send(error);
  if (
    !sql(
      "update org set body=?,version=version+1 where id=? and version=?",
    ).run(JSON.stringify(d), org.id, v).changes
  )
    return res
      .status(409)
      .send("Dados alterados em outra aba. Recarregue a página.");
  const refs = (o) =>
    [
      o.logo,
      ...[...o.cars, ...o.rents, ...o.drivers, ...o.owners].flatMap((c) =>
        (c.documents || []).map((doc) => doc.id),
      ),
      ...[...o.owners, ...o.drivers, ...o.checks].flatMap((x) => x.files || []),
    ].filter(Boolean);
  const keep = new Set(refs(d));
  for (const id of refs(JSON.parse(org.body)))
    if (!keep.has(id))
      sql("delete from files where org=? and id=?").run(org.id, id);
  res.json({});
});
app.post(
  "/file",
  express.raw({ type: "*/*", limit: 4194304 }),
  ({ org, body: b, query }, res) => {
    const h = b.toString("hex", 0, 8);
    const mime = h.startsWith("ffd8ff")
      ? "image/jpeg"
      : h === "89504e470d0a1a0a"
        ? "image/png"
        : h.startsWith("25504446") && !query.logo
          ? "application/pdf"
          : null;
    if (!mime) return res.status(400).send("Formato inválido");
    const id = randomUUID();
    sql("insert into files values(?,?,?,?)").run(id, org.id, mime, b);
    res.json(id);
  },
);
app.get("/file/:id", ({ org, params, query }, res) => {
  const f = sql("select * from files where id=? and org=?").get(
    params.id,
    org.id,
  );
  if (!f) return res.sendStatus(404);
  if (f.mime === "application/pdf" && !query.view)
    res.attachment("documento.pdf");
  res.type(f.mime).send(Buffer.from(f.content));
});
app.use((err, req, res, next) =>
  res
    .status(400)
    .send("Confira os campos, o login único e o tamanho dos arquivos."),
);
app.listen(+process.env.PORT || 3080, () =>
  console.log(demo ? "Demonstração temporária" : "Elo local"),
);
