// backend/server.js
// ES Modules (package.json: { "type": "module" })

import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

import express from "express";
import cors from "cors";
import multer from "multer";
import session from "express-session";

import dotenv from "dotenv";
import bcrypt from "bcrypt";
import { PrismaClient } from "@prisma/client";

/* =========================
   1) __dirname / __filename
========================= */
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

/* =========================
   2) Dotenv (ANTES do Prisma)
========================= */
// Tenta achar o .env no backend, no prisma, ou na raiz
const envPathBackend = path.join(__dirname, ".env");
const envPathPrisma = path.join(__dirname, "prisma", ".env");
const envPathRoot = path.join(__dirname, "..", ".env");

if (fs.existsSync(envPathBackend)) dotenv.config({ path: envPathBackend });
else if (fs.existsSync(envPathPrisma)) dotenv.config({ path: envPathPrisma });
else if (fs.existsSync(envPathRoot)) dotenv.config({ path: envPathRoot });
else dotenv.config();

const prisma = new PrismaClient();

/* =========================
   4) App + Middlewares base
========================= */
const app = express();

// Se estiver atrás de proxy (EasyPanel/NGINX), ajuda cookies "secure"
app.set("trust proxy", 1);

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

/**
 * CORS:
 * - Se seu front e backend estão no MESMO domínio, pode até remover cors.
 * - Se quiser travar, use ORIGIN no env:
 *   FRONTEND_ORIGIN=https://seu-dominio.com
 */
const FRONTEND_ORIGIN = process.env.FRONTEND_ORIGIN || ""; // ex: https://space-burguer-space.ochndi.easypanel.host
app.use(
  cors({
    origin: (origin, cb) => {
      // requisições sem origin (curl/postman) devem passar
      if (!origin) return cb(null, true);

      // Se FRONTEND_ORIGIN não foi definido, libera (mesmo-origem geralmente nem precisa)
      if (!FRONTEND_ORIGIN) return cb(null, true);

      // Libera apenas o domínio configurado
      if (origin === FRONTEND_ORIGIN) return cb(null, true);

      return cb(new Error("CORS bloqueado para esta origem."));
    },
    credentials: true,
  }),
);

/* =========================
   5) Sessão (login REAL)
========================= */
const SESSION_SECRET = process.env.JWT_SECRET || process.env.SESSION_SECRET;
if (!SESSION_SECRET) {
  console.warn(
    "[WARN] JWT_SECRET/SESSION_SECRET não definido. Defina no EasyPanel para sessão funcionar com segurança.",
  );
}

app.use(
  session({
    name: "spaceburguer.sid",
    secret: SESSION_SECRET || "dev-secret-change-me",
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      sameSite: "lax",
      // "auto" = o express-session decide sozinho a cada requisição:
      // - Produção (EasyPanel, HTTPS via proxy): cookie com flag Secure.
      //   Funciona porque "trust proxy" está ligado e o proxy envia X-Forwarded-Proto: https.
      // - Desenvolvimento (http://localhost:3000): cookie sem Secure.
      // Com secure: true, o navegador nunca recebia o cookie em HTTP e o login não funcionava no localhost.
      secure: "auto",
      maxAge: 1000 * 60 * 60 * 8, // 8 horas
    },
  }),
);

function requireAdmin(req, res, next) {
  if (req.session?.adminLoggedIn) return next();
  // Se for API, devolve 401; se for página, redireciona
  const acceptsHtml = req.headers.accept?.includes("text/html");
  if (acceptsHtml) return res.redirect("/login");
  return res.status(401).json({ message: "Não autorizado" });
}

/* =========================
   6) Arquivos estáticos
========================= */

// Resolve caminhos de forma robusta
const raizDoProjeto = path.resolve(__dirname, "..");
const pastaDasImagens = path.join(raizDoProjeto, "img");
const uploadsDir = path.join(raizDoProjeto, "backend", "uploads");

// Garante que a pasta de uploads existe
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

// Serve imagens estáticas
if (fs.existsSync(pastaDasImagens)) {
  app.use("/img", express.static(pastaDasImagens));
}

// Serve uploads
if (fs.existsSync(uploadsDir)) {
  app.use("/uploads", express.static(uploadsDir));
}

// 6.3 Site público (index.html, css/js na raiz)
app.use(express.static(path.join(__dirname, "../")));


const painelPublicDir = fs.existsSync(path.join(__dirname, "public"))
  ? path.join(__dirname, "public")
  : __dirname;

// assets do painel: /painel/styleAdm.css, /painel/admin.js, etc
app.use("/painel", express.static(painelPublicDir));

app.get("/", (req, res) => {
  return res.sendFile(path.join(__dirname, "../index.html"));
});

// Login page
app.get("/login", (req, res) => {
  // Se já logado e sessão válida, vai direto para admin
  // Mas só redireciona se a sessão realmente existir e estiver válida
  if (req.session?.adminLoggedIn === true) {
    return res.redirect("/admin");
  }
  // Limpa qualquer sessão inválida
  if (req.session) {
    req.session.destroy(() => {});
  }
  return res.sendFile(path.join(painelPublicDir, "login.html"));
});

// Admin page (protegida)
app.get("/admin", requireAdmin, (req, res) => {
  return res.sendFile(path.join(painelPublicDir, "admin.html"));
});

/* =========================
   8) Multer (upload de imagens)
========================= */
const storage = multer.diskStorage({
  destination: function (_req, _file, cb) {
    cb(null, uploadsDir);
  },
  filename: function (_req, file, cb) {
    cb(null, Date.now() + path.extname(file.originalname));
  },
});
const upload = multer({ storage });

/* =========================
   9) Auth API (login/logout)
========================= */

// Login via JSON (para seu fetch no login.html)
app.post("/login", async (req, res) => {
  try {
    const { email, senha } = req.body;

   

    if (!email || !senha) {
      return res
        .status(400)
        .json({ message: "Email e senha são obrigatórios." });
    }

    const admin = await prisma.admin.findUnique({
      where: { email: String(email).trim().toLowerCase() },
    });

    if (!admin) {
      return res.status(401).json({ message: "Email ou senha incorretos." });
    }

    const senhaValida = await bcrypt.compare(String(senha), admin.senha);
    if (!senhaValida) {
      return res.status(401).json({ message: "Email ou senha incorretos." });
    }

    req.session.adminLoggedIn = true;
    req.session.adminEmail = admin.email;

    return res.status(200).json({ ok: true, message: "Login bem-sucedido!" });
  } catch (error) {
    console.error("Erro no login:", error);
    return res.status(500).json({ message: "Erro interno do servidor." });
  }
});

app.post("/logout", (req, res) => {
  req.session.destroy(() => {
    res.clearCookie("spaceburguer.sid");
    return res.status(200).json({ ok: true });
  });
});

// Verificar autenticação (para admin.js)
app.get("/check-auth", (req, res) => {
  // Verifica se a sessão existe e está realmente logada
  if (req.session?.adminLoggedIn === true) {
    return res.status(200).json({ ok: true });
  }
  // Se não estiver autenticado, limpa qualquer sessão residual
  if (req.session) {
    req.session.destroy(() => {});
  }
  return res.status(401).json({ message: "Não autorizado" });
});

/* =========================
   10) API do sistema
========================= */

// CRIAR ITEM
app.post(
  "/adicionar/hamburguers",
  requireAdmin,
  upload.single("imagem"),
  async (req, res) => {
    try {
      const { nome, descricao, preco, indisponivel, novoItem } = req.body;

      let { categoria } = req.body;
      let categoriasArray = [];

      try {
        if (typeof categoria === "string") {
          const parsed = JSON.parse(categoria);
          if (Array.isArray(parsed)) categoriasArray = parsed;
        }
      } catch (_) {}

      if (!Array.isArray(categoriasArray) && Array.isArray(categoria)) {
        categoriasArray = categoria;
      }

      const imagemUrl = req.file
        ? `/uploads/${req.file.filename}`
        : req.body.imagem_url || null;

      const burguer = await prisma.item.create({
        data: {
          nome,
          descricao,
          preco: parseFloat(preco),
          categoria: categoriasArray,
          indisponivel:
            String(indisponivel) === "true" || indisponivel === "on",
          novoItem: String(novoItem) === "true" || novoItem === "on",
          imagem_url: imagemUrl,
        },
      });

      return res.status(200).json(burguer);
    } catch (error) {
      console.log(error);
      return res.status(400).json({ message: "Erro ao adicionar item!" });
    }
  },
);

// DELETAR ITEM
app.delete("/deletar/hamburguer/:id", requireAdmin, async (req, res) => {
  const id = req.params.id;
  try {
    const burguerDeletado = await prisma.item.delete({ where: { id } });
    return res.status(200).json(burguerDeletado);
  } catch (error) {
    console.log(error);
    return res.status(400).json({ message: "Erro ao deletar item!" });
  }
});

// BUSCAR TODOS
app.get("/buscar/hamburguers", async (_req, res) => {
  try {
    const hamburguers = await prisma.item.findMany();
    return res.status(200).json(hamburguers);
  } catch (error) {
    console.log(error);
    return res.status(400).json({ message: "Erro ao buscar hamburgueres!!" });
  }
});

// BUSCAR POR ID
app.get("/buscar/hamburguer/:id", async (req, res) => {
  try {
    const id = req.params.id;
    const hamburguerId = await prisma.item.findUnique({ where: { id } });

    if (!hamburguerId) {
      return res.status(404).json({ message: "Hambúrguer não encontrado!" });
    }

    return res.status(200).json(hamburguerId);
  } catch (error) {
    console.log(error);
    return res.status(500).json({ message: "Erro ao buscar hambúrguer!" });
  }
});

// EDITAR ITEM
app.put(
  "/editar/hamburguer/:id",
  requireAdmin,
  upload.single("imagem"),
  async (req, res) => {
    try {
      const id = req.params.id;
      let {
        nome,
        descricao,
        preco,
        destaque,
        categoria,
        indisponivel,
        novoItem,
        imagem_url,
      } = req.body;

      let categoriasArray;
      try {
        if (typeof categoria === "string") {
          const parsed = JSON.parse(categoria);
          if (Array.isArray(parsed)) categoriasArray = parsed;
        } else if (Array.isArray(categoria)) {
          categoriasArray = categoria;
        }
      } catch (_) {}

      if (req.file) {
        imagem_url = `/uploads/${req.file.filename}`;
      }

      const dataAtualizacao = {};
      if (typeof nome !== "undefined") dataAtualizacao.nome = nome;
      if (typeof descricao !== "undefined")
        dataAtualizacao.descricao = descricao;
      if (typeof preco !== "undefined")
        dataAtualizacao.preco = parseFloat(preco);
      if (typeof destaque !== "undefined")
        dataAtualizacao.destaque =
          String(destaque) === "true" || destaque === "on";
      if (typeof indisponivel !== "undefined")
        dataAtualizacao.indisponivel =
          String(indisponivel) === "true" || indisponivel === "on";
      if (typeof novoItem !== "undefined")
        dataAtualizacao.novoItem =
          String(novoItem) === "true" || novoItem === "on";
      if (typeof imagem_url !== "undefined")
        dataAtualizacao.imagem_url = imagem_url;
      if (typeof categoriasArray !== "undefined")
        dataAtualizacao.categoria = categoriasArray;

      const hamburguerAtualizado = await prisma.item.update({
        where: { id },
        data: dataAtualizacao,
      });

      return res.status(200).json(hamburguerAtualizado);
    } catch (error) {
      console.log(error);
      return res.status(400).json({ message: "Erro ao editar hamburguer!" });
    }
  },
);

// ADICIONAIS
// Grupo do adicional: "pastel" só aparece nos pastéis. null (os antigos) = hambúrguer e combo.
const GRUPOS_DE_ADICIONAL = ["hamburguer", "pastel"];
function grupoParaSalvar(grupo) {
  return grupo === "pastel" ? "pastel" : null;
}
function erroDeNomeRepetido(error, res) {
  if (error?.code !== "P2002") return null;
  return res
    .status(409)
    .json({ message: "Já existe um adicional com esse nome nesse grupo." });
}

app.get("/adicionais", async (_req, res) => {
  try {
    const adicionais = await prisma.adicional.findMany({
      orderBy: { nome: "asc" },
    });
    return res.status(200).json(adicionais);
  } catch (error) {
    console.log(error);
    return res.status(500).json({ message: "Erro ao buscar adicionais." });
  }
});

app.post("/adicionais", requireAdmin, async (req, res) => {
  try {
    const { nome, preco, ativo, grupo } = req.body;
    if (!nome || typeof nome !== "string")
      return res.status(400).json({ message: "Nome é obrigatório." });

    if (typeof preco === "undefined" || Number.isNaN(Number(preco)))
      return res.status(400).json({ message: "Preço inválido." });

    if (typeof grupo !== "undefined" && !GRUPOS_DE_ADICIONAL.includes(grupo))
      return res.status(400).json({ message: "Grupo inválido." });

    const adicional = await prisma.adicional.create({
      data: {
        nome: nome.trim(),
        preco: Number(preco),
        ativo: typeof ativo === "boolean" ? ativo : true,
        grupo: grupoParaSalvar(grupo),
      },
    });

    return res.status(201).json(adicional);
  } catch (error) {
    console.log(error);
    if (erroDeNomeRepetido(error, res)) return;
    return res.status(400).json({ message: "Erro ao adicionar adicional." });
  }
});

app.put("/adicionais/:id", requireAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    const { nome, preco, ativo, grupo } = req.body;

    const data = {};
    if (typeof nome !== "undefined") data.nome = String(nome).trim();
    if (typeof preco !== "undefined") data.preco = Number(preco);
    if (typeof ativo !== "undefined") data.ativo = !!ativo;
    if (typeof grupo !== "undefined") {
      if (!GRUPOS_DE_ADICIONAL.includes(grupo))
        return res.status(400).json({ message: "Grupo inválido." });
      data.grupo = grupoParaSalvar(grupo);
    }

    if (Object.keys(data).length === 0) {
      return res.status(400).json({ message: "Nenhuma alteração enviada." });
    }

    const adicionalAtualizado = await prisma.adicional.update({
      where: { id },
      data,
    });
    return res.status(200).json(adicionalAtualizado);
  } catch (error) {
    console.log(error);
    if (erroDeNomeRepetido(error, res)) return;
    return res.status(400).json({ message: "Erro ao atualizar adicional." });
  }
});

app.delete("/adicionais/:id", requireAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    const adicionalDeletado = await prisma.adicional.delete({ where: { id } });
    return res.status(200).json(adicionalDeletado);
  } catch (error) {
    console.log(error);
    return res.status(400).json({ message: "Erro ao deletar adicional." });
  }
});

// CATEGORIAS (persistidas)
// Categorias fixas do site (e o id "combos" da seção de combos no index.html).
// Uma categoria extra com um desses valores sobrescreveria a seção fixa no site.
const CATEGORIAS_RESERVADAS = ["space", "smash", "combo", "combos", "porcoes", "bebidas"];

app.get("/categorias", async (_req, res) => {
  try {
    const categorias = await prisma.categoria.findMany({
      orderBy: { label: "asc" },
    });
    return res.status(200).json(categorias);
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: "Erro ao buscar categorias." });
  }
});

app.post("/categorias", requireAdmin, async (req, res) => {
  try {
    const { valor, label } = req.body;
    if (!valor || !label)
      return res
        .status(400)
        .json({ message: "Valor e label são obrigatórios." });

    if (CATEGORIAS_RESERVADAS.includes(valor))
      return res.status(409).json({ message: "Categoria já existe." });

    const existente = await prisma.categoria
      .findUnique({ where: { valor } })
      .catch(() => null);

    if (existente)
      return res.status(409).json({ message: "Categoria já existe." });

    const nova = await prisma.categoria.create({ data: { valor, label } });
    return res.status(201).json(nova);
  } catch (error) {
    console.error(error);
    return res.status(400).json({ message: "Erro ao criar categoria." });
  }
});

app.delete("/categorias/:valor", requireAdmin, async (req, res) => {
  try {
    const { valor } = req.params;
    const cat = await prisma.categoria.findUnique({ where: { valor } });
    if (!cat)
      return res.status(404).json({ message: "Categoria não encontrada." });

    // Só exclui categoria vazia: um item com categoria apagada some do site
    const itensNaCategoria = await prisma.item.count({
      where: { categoria: { has: valor } },
    });
    if (itensNaCategoria > 0)
      return res.status(409).json({
        message: `A categoria ainda tem ${itensNaCategoria} item(ns). Exclua os itens ou tire-os dessa categoria antes.`,
      });

    const deletada = await prisma.categoria.delete({ where: { id: cat.id } });
    return res.status(200).json(deletada);
  } catch (error) {
    console.error(error);
    return res.status(400).json({ message: "Erro ao deletar categoria." });
  }
});

// STATUS LOJA
app.get("/status-loja", async (_req, res) => {
  try {
    let config = await prisma.configuracao.findFirst();
    if (!config) {
      config = await prisma.configuracao.create({
        data: { lojaAberta: false },
      });
    }
    return res.json({ lojaAberta: config.lojaAberta });
  } catch (error) {
    return res.status(500).json({ error: "Erro ao buscar status da loja" });
  }
});

app.post("/alterar-status-loja", requireAdmin, async (req, res) => {
  const { lojaAberta } = req.body;
  try {
    const config = await prisma.configuracao.findFirst();
    if (!config) {
      await prisma.configuracao.create({ data: { lojaAberta: !!lojaAberta } });
      return res.json({ lojaAberta: !!lojaAberta });
    }
    const configAtualizada = await prisma.configuracao.update({
      where: { id: config.id },
      data: { lojaAberta: !!lojaAberta },
    });
    return res.json(configAtualizada);
  } catch (error) {
    return res.status(500).json({ error: "Erro ao alterar status da loja" });
  }
});

/* =========================
   11) Healthcheck (útil no deploy)
========================= */
app.get("/health", (_req, res) => res.status(200).send("ok"));

/* =========================
   12) Start
========================= */
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Rodando na porta ${PORT}`));
