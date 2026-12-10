document.addEventListener("DOMContentLoaded", async () => {
  // **Verificação de segurança inicial - validar sessão no servidor**
  try {
    const resp = await fetch("/check-auth", { credentials: "include" });
    if (!resp.ok) {
      // Limpa sessionStorage se existir (pode estar desatualizado)
      sessionStorage.removeItem("isLoggedIn");
      // Sessão inválida no servidor, redireciona para login
      window.location.replace("/login");
      return;
    }
  } catch (error) {
    console.error("Erro ao verificar autenticação:", error);
    // Limpa sessionStorage em caso de erro
    sessionStorage.removeItem("isLoggedIn");
    window.location.replace("/login");
    return;
  }

  const API_BASE = "";

  // --- 1. REFERÊNCIAS AOS ELEMENTOS DO DOM ---
  const btnMostrarGerenciar = document.getElementById("btn-mostrar-gerenciar");
  const btnMostrarAdicionar = document.getElementById("btn-mostrar-adicionar");
  const btnMostrarAdicionais = document.getElementById("btn-mostrar-adicionais");
  const btnAbrirAdicionar = document.getElementById("btn-abrir-adicionar");
  const btnLogout = document.getElementById("btn-logout");
  const telaGerenciar = document.getElementById("tela-gerenciar");
  const telaAdicionar = document.getElementById("tela-adicionar");
  const telaAdicionais = document.getElementById("tela-adicionais");
  const formAdicionar = document.getElementById("form-adicionar-lanche");
  const tituloForm = document.getElementById("titulo-form");
  const btnSubmit = document.getElementById("btn-submit");
  const btnCancelarEdicao = document.getElementById("btn-cancelar-edicao");
  const inputFiltro = document.getElementById("filtro-lanches");
  const tabelaCorpo = document.getElementById("tabela-lanches-corpo");
  const statusTexto = document.getElementById("status-atual-texto");
  const btnAbrirLoja = document.getElementById("btn-abrir-loja");
  const btnFecharLoja = document.getElementById("btn-fechar-loja");
  const tabelaAdicionais = document.getElementById("tabela-adicionais-corpo");
  const formAdicional = document.getElementById("form-adicional");
  const btnNovoAdicional = document.getElementById("btn-novo-adicional");
  const listaCategorias = document.getElementById("lista-categorias");
  const inputNovaCategoria = document.getElementById("nova-categoria");
  const btnAddCategoria = document.getElementById("btn-add-categoria");
   const btnRemoveCategoria = document.getElementById("btn-remove-categoria");
  const btnAbrirCategoria = document.getElementById("btn-abrir-categoria");
  const dialogCategoria = document.getElementById("dialog-categoria");
  const formNovaCategoria = document.getElementById("form-nova-categoria");
  const inputNomeCategoria = document.getElementById("nome-nova-categoria");
  const btnCancelarCategoria = document.getElementById("btn-cancelar-categoria");
  const btnSalvarCategoria = document.getElementById("btn-salvar-categoria");
  let idEmEdicao = null;

  const STORAGE_CATEGORIAS = "categoriasExtras";
  const categoriasFixas = ["space", "smash", "combo", "porcoes", "bebidas"];
  // "combos" é o id da seção de combos no site: uma categoria com esse nome a sobrescreveria
  const categoriasReservadas = [...categoriasFixas, "combos"];
  const GRUPO_SEM_CATEGORIA = "__sem-categoria";

  function escaparHtml(texto) {
    return String(texto ?? "").replace(
      /[&<>"']/g,
      (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]
    );
  }

  // --- 2. FUNÇÕES ---

  // Cria um slug seguro para usar como value do checkbox
  function slugCategoria(nome) {
    return nome
      .toLowerCase()
      .trim()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      || nome.toLowerCase().trim();
  }

  // Cria o checkbox no DOM se não existir
  function criarCheckboxCategoria(valor, label) {
    if (!listaCategorias) return;
    const existe = listaCategorias.querySelector(
      `input[name="categoria"][value="${valor}"]`
    );
    if (existe) return;

    const div = document.createElement("div");
    div.className = "category-option";
    div.innerHTML = `
      <input type="checkbox" name="categoria" value="${valor}" />
      <label>${label}</label>
    `;
    listaCategorias.appendChild(div);
  }

  function salvarCategoriasExtras(extras) {
    localStorage.setItem(STORAGE_CATEGORIAS, JSON.stringify(extras));
  }
  // Busca as categorias extras no servidor (e atualiza o cache local).
  // Se o servidor falhar, usa o cache do localStorage.
  async function buscarCategoriasExtras() {
    try {
      const resp = await fetch(`${API_BASE}/categorias?t=${Date.now()}`, {
        cache: "no-store",
      });
      if (resp.ok) {
        const data = await resp.json();
        const extras = data.map((c) => ({ valor: c.valor, label: c.label }));
        salvarCategoriasExtras(extras);
        return extras;
      }
    } catch (error) {
      // falha ao buscar no servidor, cai para o cache local
    }

    try {
      const cache = JSON.parse(localStorage.getItem(STORAGE_CATEGORIAS)) || [];
      return cache.filter(Boolean).map((cat) => {
        if (typeof cat === "object") {
          const valor = cat.valor || slugCategoria(String(cat.label || ""));
          return { valor, label: cat.label || valor };
        }
        return { valor: slugCategoria(String(cat)), label: String(cat) };
      });
    } catch (_) {
      return [];
    }
  }

  async function carregarCategoriasExtras() {
    const extras = await buscarCategoriasExtras();
    extras.forEach((cat) => criarCheckboxCategoria(cat.valor, cat.label));
  }

  // Retorna { ok: true } ou { ok: false, mensagem } (mensagem vinda do servidor quando houver)
  async function removerCategoriaPorValor(valor) {
    if (!valor) return { ok: false, mensagem: "Categoria inválida." };
    // Não permite remover categorias fixas
    if (categoriasFixas.includes(valor)) {
      return { ok: false, mensagem: "Não é possível remover uma categoria fixa." };
    }

    try {
      const resp = await fetch(`${API_BASE}/categorias/${encodeURIComponent(valor)}`, { method: "DELETE" });
      if (!resp.ok) {
        const erro = await resp.json().catch(() => ({}));
        return {
          ok: false,
          mensagem: erro.message || "Categoria não encontrada ou não pode ser removida.",
        };
      }
      // remove do DOM se presente
      const input = listaCategorias.querySelector(`input[name="categoria"][value="${valor}"]`);
      const wrapper = input ? input.closest(".category-option") : null;
      if (wrapper) wrapper.remove();

      // Atualiza localStorage removendo a categoria
      const extras = JSON.parse(localStorage.getItem(STORAGE_CATEGORIAS)) || [];
      const novos = extras.filter((e) => {
        const v = e && typeof e === "object" ? e.valor : slugCategoria(String(e || ""));
        return v !== valor;
      });
      salvarCategoriasExtras(novos);
      return { ok: true };
    } catch (error) {
      console.error("Erro ao remover categoria:", error);
      return { ok: false, mensagem: "Erro de conexão ao remover a categoria." };
    }
  }

  // Retorna true se a categoria foi criada
  async function adicionarCategoriaExtra(nome) {
    const label = nome.trim();
    if (!label) {
      alert("Informe um nome para a categoria.");
      return false;
    }
    const valor = slugCategoria(label);

    // evita duplicados (inclusive as fixas e o id "combos" do site)
    if (
      categoriasReservadas.includes(valor) ||
      listaCategorias.querySelector(`input[value="${CSS.escape(valor)}"]`)
    ) {
      alert("Essa categoria já existe.");
      return false;
    }

    // cria no servidor
    try {
      const resp = await fetch(`${API_BASE}/categorias`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ valor, label }),
      });
      if (!resp.ok) {
        const err = await resp.json().catch(() => ({}));
        throw new Error(err.message || "Falha ao salvar categoria");
      }
      const novo = await resp.json();
      criarCheckboxCategoria(novo.valor, novo.label);
      // atualiza cache local
      const extras = JSON.parse(localStorage.getItem(STORAGE_CATEGORIAS)) || [];
      extras.push({ valor: novo.valor, label: novo.label });
      salvarCategoriasExtras(extras);
    } catch (error) {
      alert(`Erro ao salvar categoria: ${error.message}`);
      return false;
    }

    // mostra a nova categoria (vazia) na tela Gerenciar Cardápio
    carregarLanches();
    return true;
  }

  // Garante que categorias de um lanche sejam exibidas nos checkboxes
  function garantirCategoriasDoLanche(categorias = []) {
    categorias.forEach((cat) => {
      if (categoriasFixas.includes(cat)) return;
      criarCheckboxCategoria(cat, cat);
    });
  }


  function fazerLogout() {
    // Tenta encerrar a sessão no servidor e, em seguida, redireciona
    try {
      fetch("/logout", { method: "POST", credentials: "include" }).catch(() => {});
    } catch (_) {}

    sessionStorage.removeItem("isLoggedIn");
    // usar rota absoluta para evitar navegar para /painel/login
    window.location.href = "/login";
  }

  async function verificarStatusLoja() {
    try {
      const response = await fetch(`${API_BASE}/status-loja`);
      const data = await response.json();
      statusTexto.textContent = data.lojaAberta ? "ABERTA" : "FECHADA";
      statusTexto.style.color = data.lojaAberta ? "green" : "red";
    } catch (error) {
      statusTexto.textContent = "Erro ao carregar";
    }
  }

  async function alterarStatusLoja(novoStatus) {
    try {
      const response = await fetch(`${API_BASE}/alterar-status-loja`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ lojaAberta: novoStatus }),
      });
      if (response.ok) {
        alert(`Loja ${novoStatus ? "aberta" : "fechada"} com sucesso!`);
        verificarStatusLoja();
      } else {
        throw new Error("Falha ao alterar status");
      }
    } catch (error) {
      alert("Ocorreu um erro.");
    }
  }

  function mostrarTela(idTelaParaMostrar) {
    telaGerenciar.style.display = "none";
    telaAdicionar.style.display = "none";
    telaAdicionais.style.display = "none";
    btnMostrarGerenciar.classList.remove("active");
    btnMostrarAdicionar.classList.remove("active");
    btnMostrarAdicionais.classList.remove("active");

    if (idTelaParaMostrar === "tela-gerenciar") {
      telaGerenciar.style.display = "block";
      btnMostrarGerenciar.classList.add("active");
    } else if (idTelaParaMostrar === "tela-adicionar") {
      telaAdicionar.style.display = "block";
      btnMostrarAdicionar.classList.add("active");
    } else if (idTelaParaMostrar === "tela-adicionais") {
      telaAdicionais.style.display = "block";
      btnMostrarAdicionais.classList.add("active");
    }
  }

  async function carregarLanches() {
    
    try {
      // Categorias vêm do servidor (não só do cache), para refletir criações/exclusões
      const [response, extras] = await Promise.all([
        fetch(`${API_BASE}/buscar/hamburguers?t=${Date.now()}`, {
          cache: "no-store",
        }),
        buscarCategoriasExtras(),
      ]);
      if (!response.ok) throw new Error("Falha ao buscar lanches.");

      const lanches = await response.json();
      // Limpa container
      tabelaCorpo.innerHTML = "";

      const grupos = {
        space: { label: "Space Burguer", aliases: ["space"] },
        smash: { label: "Smash Burguer", aliases: ["smash"] },
        combo: { label: "Combo", aliases: ["combo"] },
        bebidas: { label: "Bebidas", aliases: ["bebidas"] },
        porcoes: { label: "Porções", aliases: ["porcoes"] },
      };

      // Categorias extras (criadas no painel) podem ser excluídas quando vazias
      extras.forEach(({ valor, label }) => {
        if (!valor || grupos[valor]) return; // evita sobrepor grupos fixos
        grupos[valor] = { label, aliases: [valor], extra: true };
      });


      function criarLinha(lanche) {
        const tr = document.createElement("tr");
        const precoFormatado = `R$ ${parseFloat(lanche.preco)
          .toFixed(2)
          .replace(".", ",")}`;
        const categoriasTexto = Array.isArray(lanche.categoria)
          ? lanche.categoria.join(", ")
          : "";
        const imgSrc = lanche.imagem_url
          ? lanche.imagem_url.startsWith("/uploads") ||
            lanche.imagem_url.startsWith("/img")
            ? `${API_BASE}${lanche.imagem_url}`
            : lanche.imagem_url
          : "";
        const statusHtml = `
                    ${
                      lanche.novoItem
                        ? '<span class="badge badge-novo">Novo</span>'
                        : ""
                    }
                    ${
                      lanche.indisponivel
                        ? '<span class="badge badge-indisponivel">Indisponível</span>'
                        : '<span class="badge">Ativo</span>'
                    }
                `;

        tr.innerHTML = `
                    <td>${
                      imgSrc
                        ? `<img class="imgItemAdm" src="${imgSrc}" alt="${lanche.nome}" style="max-width:50%;max-height:50%;
                        object-fit:cover;border-radius:8px;"/>`
                        : ""
                    }</td>
                    <td>${lanche.nome}</td>
                    <td>${precoFormatado}</td>
                    <td>${categoriasTexto}</td>
                    <td>${statusHtml}</td>
                    <td class="acoes">
                        <button class="btn-editar" data-id="${
                          lanche.id
                        }">Editar</button>
                        <button class="btn-deletar" data-id="${
                          lanche.id
                        }">Deletar</button>
                    </td>
                `;

        return tr;
      }

      // Distribuir lanches entre os grupos com base nas categorias
      const itensPorGrupo = {};
      Object.keys(grupos).forEach((key) => (itensPorGrupo[key] = []));

      lanches.forEach((lanche) => {
        const categorias = Array.isArray(lanche.categoria)
          ? lanche.categoria
          : [];
        let colocado = false;

        // Verifica cada grupo definido em `grupos` e usa as aliases para decidir
        Object.keys(grupos).forEach((key) => {
          const aliases = grupos[key].aliases || [];
          const pertence = aliases.some((alias) => categorias.includes(alias));
          if (pertence) {
            itensPorGrupo[key].push(lanche);
            colocado = true;
          }
        });

        // Categoria desconhecida: vai para "Sem categoria" (criado só se precisar)
        if (!colocado) {
          if (!grupos[GRUPO_SEM_CATEGORIA]) {
            grupos[GRUPO_SEM_CATEGORIA] = { label: "Sem categoria", aliases: [] };
            itensPorGrupo[GRUPO_SEM_CATEGORIA] = [];
          }
          itensPorGrupo[GRUPO_SEM_CATEGORIA].push(lanche);
        }
      });

      // Criar uma seção (tabela) para cada grupo
      Object.keys(grupos).forEach((key) => {
        const grupo = grupos[key];
        const itens = itensPorGrupo[key];
        const quantidade =
          itens.length === 0
            ? "Vazia"
            : `${itens.length} ${itens.length === 1 ? "item" : "itens"}`;
        const botaoExcluir =
          grupo.extra && itens.length === 0
            ? `<button type="button" class="btn-excluir-categoria" data-valor="${escaparHtml(key)}" data-label="${escaparHtml(grupo.label)}" title="Excluir categoria" aria-label="Excluir categoria ${escaparHtml(grupo.label)}">
                 <span>Excluir categoria</span>
               </button>`
            : "";

        const section = document.createElement("section");
        section.className = "categoria-section";
        section.innerHTML = `
        <div class="container-category">
          <button class="btn-toggle-categoria" data-categoria="${escaparHtml(key)}" type="button">
            <img class="setaCima" src="../img/icons/setaCima.png" alt="Toggle categoria">
          </button>
          <h3>${escaparHtml(grupo.label)}</h3>
          <span class="contador-categoria${itens.length === 0 ? " vazia" : ""}">${quantidade}</span>
          ${botaoExcluir}
        </div>

          <table class="tabela-categoria" data-tabela-categoria="${escaparHtml(key)}" style="display: none;">
            <thead>
              <tr><th>Imagem</th><th>Nome</th><th>Preço</th><th>Categorias</th><th>Status</th><th>Ações</th></tr>
            </thead>
            <tbody data-categoria="${escaparHtml(key)}"></tbody>
          </table>
        `;

        const tbody = section.querySelector("tbody");
        itens.forEach((lanche) => tbody.appendChild(criarLinha(lanche)));
        if (itens.length === 0) {
          const tr = document.createElement("tr");
          tr.innerHTML = `<td colspan="6" style="opacity:0.7">Nenhum item nesta categoria.</td>`;
          tbody.appendChild(tr);
        }
        tabelaCorpo.appendChild(section);
      });

      // Adicionar funcionalidade de toggle para esconder/mostrar categorias
      document.querySelectorAll(".btn-toggle-categoria").forEach((btn) => {
        btn.addEventListener("click", function() {
          const categoriaKey = this.dataset.categoria;
          const tabela = document.querySelector(
            `table[data-tabela-categoria="${categoriaKey}"]`
          );
          const imgSeta = this.querySelector(".setaCima");
          
          if (tabela) {
            // Alterna a visibilidade da tabela
            if (tabela.style.display === "none") {
              tabela.style.display = "table";
              // Rotaciona a seta para baixo quando abre
              if (imgSeta) {
                imgSeta.style.transform = "rotate(180deg)";
                imgSeta.style.transition = "transform 0.3s ease";
              }
            } else {
              tabela.style.display = "none";
              // Rotaciona a seta para cima quando fecha
              if (imgSeta) {
                imgSeta.style.transform = "rotate(0deg)";
                imgSeta.style.transition = "transform 0.3s ease";
              }
            }
          }
        });
      });
    } catch (error) {
      console.error("Erro ao carregar lanches:", error);
      tabelaCorpo.innerHTML =
        '<tr><td colspan="6">Erro ao carregar cardápio.</td></tr>';
    }
  }

  function entrarNoModoEdicao(lanche) {
    idEmEdicao = lanche.id;
    tituloForm.textContent = `Editar Lanche: ${lanche.nome}`;
    btnSubmit.textContent = "Salvar Alterações";
    btnCancelarEdicao.style.display = "inline-block";

    // garante que categorias existentes do item apareçam como checkboxes
    garantirCategoriasDoLanche(lanche.categoria || []);
    document.getElementById("nome").value = lanche.nome || "";
    document.getElementById("descricao").value = lanche.descricao || "";
    document.getElementById("preco").value =
      String(lanche.preco).replace(".", ",") || ""; // Converte ponto para vírgula
    document.getElementById("novoItem").checked = !!lanche.novoItem;
    document.getElementById("indisponivel").checked = !!lanche.indisponivel;
    document.getElementById("imagem_url").value = "";

    formAdicionar.querySelectorAll('input[name="categoria"]').forEach((cb) => {
      cb.checked =
        Array.isArray(lanche.categoria) && lanche.categoria.includes(cb.value);
    });

    mostrarTela("tela-adicionar");
  }

  function sairDoModoEdicao() {
    idEmEdicao = null;
    tituloForm.textContent = "Adicionar Novo Lanche";
    btnSubmit.textContent = "Adicionar Lanche ao Cardápio";
    btnCancelarEdicao.style.display = "none";
    if (formAdicionar) {
      formAdicionar.reset();
    }
  }

  function limparFormularioAdicional() {
    if (formAdicional) {
      formAdicional.reset();
    }
  }

  // No celular o formulário de novo adicional fica abaixo da lista inteira (1 coluna):
  // sem rolar até ele, "+ Novo Adicional" mexe no formulário fora da tela e parece que
  // nada aconteceu. "nearest" não rola quando ele já está visível (desktop).
  function mostrarFormularioAdicional() {
    if (!formAdicional) return;
    const caixa = formAdicional.closest(".adicionais-formulario") || formAdicional;
    const semAnimacao = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    caixa.scrollIntoView({ behavior: semAnimacao ? "auto" : "smooth", block: "nearest" });
    document.getElementById("adicional-nome").focus({ preventScroll: true });
  }

  function formatarPreco(valor) {
    return `R$ ${parseFloat(valor).toFixed(2).replace(".", ",")}`;
  }

  // Linha do adicional no modo normal: nome, preço e Editar/Deletar
  function preencherLinhaAdicional(tr, adicional) {
    tr.classList.remove("editando");
    tr.dataset.id = adicional.id;
    tr.dataset.nome = adicional.nome;
    tr.dataset.preco = adicional.preco;
    tr.dataset.grupo = adicional.grupo || "";
    // Etiqueta só nos de pastel: os de hambúrguer são a maioria e ficam como sempre foram
    const etiqueta = adicional.grupo === "pastel"
      ? ' <small class="etiqueta-grupo">Pastel</small>'
      : "";
    tr.innerHTML = `
      <td>${escaparHtml(adicional.nome)}${etiqueta}</td>
      <td>${formatarPreco(adicional.preco)}</td>
      <td class="acoes">
        <button type="button" class="btn-editar">Editar</button>
        <button type="button" class="btn-deletar">Deletar</button>
      </td>
    `;
  }

  // "Editar" troca o nome e o preço da própria linha por campos editáveis
  function abrirEdicaoAdicional(tr) {
    tr.classList.remove("salvo");
    tr.classList.add("editando");
    tr.innerHTML = `
      <td>
        <input type="text" class="input-edicao" name="nome" aria-label="Nome do adicional" required />
      </td>
      <td>
        <div class="campo-preco">
          <span aria-hidden="true">R$</span>
          <input type="number" class="input-edicao" name="preco" aria-label="Preço do adicional" step="0.01" min="0" required />
        </div>
      </td>
      <td class="acoes">
        <button type="button" class="btn-salvar">Salvar</button>
        <button type="button" class="btn-cancelar">Cancelar</button>
      </td>
    `;
    const inputNome = tr.querySelector('input[name="nome"]');
    inputNome.value = tr.dataset.nome;
    tr.querySelector('input[name="preco"]').value = tr.dataset.preco;
    inputNome.focus();
  }

  function cancelarEdicaoAdicional(tr) {
    const { id, nome, preco, grupo } = tr.dataset;
    preencherLinhaAdicional(tr, { id, nome, preco, grupo });
    tr.querySelector(".btn-editar").focus({ preventScroll: true });
  }

  async function salvarEdicaoAdicional(tr) {
    const inputNome = tr.querySelector('input[name="nome"]');
    const inputPreco = tr.querySelector('input[name="preco"]');
    inputNome.value = inputNome.value.trim();
    // Campo vazio ou preço inválido: o navegador mostra o aviso no próprio campo
    if (!inputNome.reportValidity() || !inputPreco.reportValidity()) return;

    const controles = tr.querySelectorAll("input, button");
    const btnSalvar = tr.querySelector(".btn-salvar");
    controles.forEach((el) => (el.disabled = true));
    btnSalvar.textContent = "Salvando...";

    try {
      const response = await fetch(`${API_BASE}/adicionais/${tr.dataset.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nome: inputNome.value,
          preco: Number(inputPreco.value),
        }),
      });
      if (!response.ok) {
        const erro = await response.json().catch(() => ({}));
        throw new Error(erro.message || "Falha ao salvar adicional.");
      }
      preencherLinhaAdicional(tr, await response.json());
      tr.classList.add("salvo"); // a linha pisca em verde (CSS)
      tr.querySelector(".btn-editar").focus({ preventScroll: true });
    } catch (error) {
      alert(`Erro: ${error.message}`);
      controles.forEach((el) => (el.disabled = false));
      btnSalvar.textContent = "Salvar";
      inputNome.focus();
    }
  }

  async function carregarAdicionais() {
    if (!tabelaAdicionais) return;
    try {
      const response = await fetch(`${API_BASE}/adicionais?t=${Date.now()}`, {
        cache: "no-store",
      });
      if (!response.ok) throw new Error("Falha ao buscar adicionais.");
      const adicionais = await response.json();
      tabelaAdicionais.innerHTML = "";

      if (!adicionais.length) {
        const tr = document.createElement("tr");
        tr.innerHTML =
          '<td colspan="3" style="opacity:0.7">Nenhum adicional cadastrado.</td>';
        tabelaAdicionais.appendChild(tr);
        return;
      }

      // Hambúrguer primeiro, pastel depois; dentro de cada grupo, por nome (a API já manda assim)
      const ordemDoGrupo = (adicional) => (adicional.grupo === "pastel" ? 1 : 0);
      adicionais.sort((a, b) => ordemDoGrupo(a) - ordemDoGrupo(b));

      adicionais.forEach((adicional) => {
        const tr = document.createElement("tr");
        preencherLinhaAdicional(tr, adicional);
        tabelaAdicionais.appendChild(tr);
      });
    } catch (error) {
      console.error("Erro ao carregar adicionais:", error);
      tabelaAdicionais.innerHTML =
        '<tr><td colspan="3">Erro ao carregar adicionais.</td></tr>';
    }
  }

  btnLogout.addEventListener("click", fazerLogout);
  btnAbrirLoja.addEventListener("click", () => alterarStatusLoja(true));
  btnFecharLoja.addEventListener("click", () => alterarStatusLoja(false));

  btnMostrarGerenciar.addEventListener("click", () => {
    carregarLanches();
    mostrarTela("tela-gerenciar");
  });

  btnMostrarAdicionar.addEventListener("click", () => {
    sairDoModoEdicao();
    mostrarTela("tela-adicionar");
  });

  btnMostrarAdicionais.addEventListener("click", () => {
    limparFormularioAdicional();
    carregarAdicionais();
    mostrarTela("tela-adicionais");
  });

  if (btnAbrirAdicionar) {
    btnAbrirAdicionar.addEventListener("click", () => {
      sairDoModoEdicao();
      mostrarTela("tela-adicionar");
    });
  }

  if (btnCancelarEdicao) {
    btnCancelarEdicao.addEventListener("click", () => {
      sairDoModoEdicao();
      mostrarTela("tela-gerenciar");
    });
  }

  if (btnNovoAdicional) {
    btnNovoAdicional.addEventListener("click", () => {
      limparFormularioAdicional();
      mostrarFormularioAdicional();
    });
  }

  // Adicionar nova categoria dinamicamente (campo dentro do formulário de lanche)
  async function adicionarCategoriaDoFormulario() {
    if (!inputNovaCategoria) return;
    if (await adicionarCategoriaExtra(inputNovaCategoria.value)) {
      inputNovaCategoria.value = "";
      inputNovaCategoria.focus();
    }
  }

  if (btnAddCategoria) {
    btnAddCategoria.addEventListener("click", adicionarCategoriaDoFormulario);
  }

  // Botão "+ Adicionar Categoria" da tela Gerenciar Cardápio (abre a janela)
  if (btnAbrirCategoria && dialogCategoria) {
    btnAbrirCategoria.addEventListener("click", () => {
      formNovaCategoria.reset();
      dialogCategoria.showModal();
      inputNomeCategoria.focus();
    });

    btnCancelarCategoria.addEventListener("click", () => dialogCategoria.close());

    // Clique fora da janela (no fundo escuro) fecha
    dialogCategoria.addEventListener("click", (event) => {
      if (event.target === dialogCategoria) dialogCategoria.close();
    });

    formNovaCategoria.addEventListener("submit", async (event) => {
      event.preventDefault();
      const nome = inputNomeCategoria.value.trim();
      btnSalvarCategoria.disabled = true;
      const criada = await adicionarCategoriaExtra(nome);
      btnSalvarCategoria.disabled = false;
      if (criada) {
        dialogCategoria.close();
        alert(`Categoria "${nome}" criada! Ela aparece no site assim que tiver um item.`);
      } else {
        inputNomeCategoria.focus();
      }
    });
  }

  if (btnRemoveCategoria) {
    btnRemoveCategoria.addEventListener("click", async () => {
      if (!listaCategorias) return;
      const nome = inputNovaCategoria ? inputNovaCategoria.value.trim() : "";
      if (nome) {
        const valor = slugCategoria(nome);
        if (!confirm(`Confirma remoção da categoria "${nome}"?`)) return;
        const resultado = await removerCategoriaPorValor(valor);
        if (resultado.ok) {
          alert("Categoria removida.");
          inputNovaCategoria.value = "";
          carregarLanches();
        } else {
          alert(resultado.mensagem);
        }
        return;
      }

      // Se não informou nome, remove as categorias selecionadas (exceto fixas)
      const checked = Array.from(
        listaCategorias.querySelectorAll('input[name="categoria"]:checked')
      );
      if (checked.length === 0) {
        alert("Informe o nome da categoria ou selecione uma categoria para remover.");
        return;
      }
      if (!confirm(`Confirma remoção de ${checked.length} categoria(s)?`)) return;
      let removed = 0;
      const falhas = [];
      for (const cb of checked) {
        const val = cb.value;
        if (categoriasFixas.includes(val)) continue;
        const resultado = await removerCategoriaPorValor(val);
        if (resultado.ok) {
          removed++;
        } else {
          falhas.push(`${val}: ${resultado.mensagem}`);
        }
      }
      alert(
        `${removed} categoria(s) removida(s).` +
          (falhas.length ? `\n\nNão removidas:\n${falhas.join("\n")}` : "")
      );
      if (removed) carregarLanches();
    });
  }

  if (inputNovaCategoria) {
    inputNovaCategoria.addEventListener("keyup", (e) => {
      if (e.key === "Enter") {
        adicionarCategoriaDoFormulario();
      }
    });
  }

  if (formAdicionar) {
    formAdicionar.addEventListener("submit", async (event) => {
      event.preventDefault();

      const checkboxes = formAdicionar.querySelectorAll(
        'input[name="categoria"]:checked'
      );
      const categorias = Array.from(checkboxes).map((cb) => cb.value);

      if (categorias.length === 0) {
        alert("Por favor, selecione pelo menos uma categoria.");
        return;
      }

      const formData = new FormData();
      const precoValor = document
        .getElementById("preco")
        .value.replace(",", ".");

      formData.append("nome", document.getElementById("nome").value);
      formData.append("descricao", document.getElementById("descricao").value);
      formData.append("preco", precoValor);
      formData.append("categoria", JSON.stringify(categorias));
      formData.append("novoItem", document.getElementById("novoItem").checked);
      formData.append(
        "indisponivel",
        document.getElementById("indisponivel").checked
      );

      const arquivo = document.getElementById("imagem_url").files[0];
      if (arquivo) {
        formData.append("imagem", arquivo);
      }

      const url = idEmEdicao
        ? `${API_BASE}/editar/hamburguer/${idEmEdicao}`
        : `${API_BASE}/adicionar/hamburguers`;
      const method = idEmEdicao ? "PUT" : "POST";

      try {
        const response = await fetch(url, { method, body: formData });
        if (response.ok) {
          alert(
            `Lanche ${idEmEdicao ? "atualizado" : "adicionado"} com sucesso!`
          );
          sairDoModoEdicao();
          carregarLanches();
          mostrarTela("tela-gerenciar");
        } else {
          const erro = await response.json();
          throw new Error(
            erro.message ||
              `Erro ao ${idEmEdicao ? "atualizar" : "adicionar"} lanche.`
          );
        }
      } catch (error) {
        console.error("Erro:", error);
        alert(`Falha ao salvar lanche: ${error.message}`);
      }
    });
  }

  if (formAdicional) {
    formAdicional.addEventListener("submit", async (event) => {
      event.preventDefault();
      const nome = document.getElementById("adicional-nome").value.trim();
      const preco = document
        .getElementById("adicional-preco")
        .value.replace(",", ".");

      if (!nome) {
        alert("Informe o nome do adicional.");
        return;
      }
      if (!preco || Number.isNaN(Number(preco))) {
        alert("Informe um preço válido.");
        return;
      }

      // Este formulário só cria: a edição acontece na própria linha da lista
      const grupo = document.getElementById("adicional-grupo").value;
      const payload = { nome, preco: Number(preco), grupo };

      try {
        const response = await fetch(`${API_BASE}/adicionais`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        if (!response.ok) {
          const erro = await response.json().catch(() => ({}));
          throw new Error(erro.message || "Falha ao salvar adicional.");
        }
        alert("Adicional adicionado!");
        limparFormularioAdicional();
        // Mantém o grupo escolhido: quem cadastra 9 de pastel não precisa trocar 9 vezes
        document.getElementById("adicional-grupo").value = grupo;
        carregarAdicionais();
      } catch (error) {
        alert(`Erro: ${error.message}`);
      }
    });
  }

  if (tabelaCorpo) {
    tabelaCorpo.addEventListener("click", async (event) => {
      const target = event.target;
      const id = target.dataset.id;

      // Excluir categoria vazia (botão no cabeçalho da categoria)
      const btnExcluirCategoria = target.closest(".btn-excluir-categoria");
      if (btnExcluirCategoria) {
        const { valor, label } = btnExcluirCategoria.dataset;
        if (!confirm(`Excluir a categoria "${label}"?\n\nEla não tem nenhum item e vai sumir do cardápio.`)) return;
        btnExcluirCategoria.disabled = true;
        const resultado = await removerCategoriaPorValor(valor);
        if (resultado.ok) {
          alert("Categoria excluída com sucesso!");
        } else {
          alert(resultado.mensagem);
        }
        carregarLanches();
        return;
      }

      if (target.classList.contains("btn-deletar")) {
        if (confirm("Você tem certeza que deseja deletar este lanche?")) {
          try {
            const response = await fetch(
              `${API_BASE}/deletar/hamburguer/${id}`,
              { method: "DELETE" }
            );
            if (response.ok) {
              alert("Lanche deletado com sucesso!");
              carregarLanches();
            } else {
              throw new Error("Falha ao deletar o lanche.");
            }
          } catch (error) {
            alert(`Ocorreu um erro: ${error.message}`);
          }
        }
      }

      if (target.classList.contains("btn-editar")) {
        try {
          const response = await fetch(
            `${API_BASE}/buscar/hamburguer/${id}?t=${Date.now()}`
          );
          if (!response.ok) throw new Error("Falha ao buscar lanche");
          const lanche = await response.json();
          entrarNoModoEdicao(lanche);
        } catch (error) {
          alert("Erro ao carregar dados para edição.");
        }
      }
    });
  }

  if (tabelaAdicionais) {
    tabelaAdicionais.addEventListener("click", async (event) => {
      const botao = event.target.closest("button");
      const tr = botao && botao.closest("tr");
      if (!tr) return;

      if (botao.classList.contains("btn-editar")) {
        abrirEdicaoAdicional(tr);
      } else if (botao.classList.contains("btn-salvar")) {
        salvarEdicaoAdicional(tr);
      } else if (botao.classList.contains("btn-cancelar")) {
        cancelarEdicaoAdicional(tr);
      } else if (botao.classList.contains("btn-deletar")) {
        if (!confirm("Deseja deletar este adicional?")) return;
        try {
          const response = await fetch(`${API_BASE}/adicionais/${tr.dataset.id}`, {
            method: "DELETE",
          });
          if (!response.ok) throw new Error("Falha ao deletar adicional.");
          carregarAdicionais();
        } catch (error) {
          alert(`Erro: ${error.message}`);
        }
      }
    });

    // Editando na linha: Enter salva, Esc cancela
    tabelaAdicionais.addEventListener("keydown", (event) => {
      if (event.isComposing || !event.target.matches("tr.editando input")) return;
      const tr = event.target.closest("tr");
      if (event.key === "Enter") {
        event.preventDefault();
        salvarEdicaoAdicional(tr);
      } else if (event.key === "Escape") {
        cancelarEdicaoAdicional(tr);
      }
    });
  }

  if (inputFiltro) {
    inputFiltro.addEventListener("input", () => {
      const termo = inputFiltro.value.trim().toLowerCase();
      Array.from(tabelaCorpo.querySelectorAll("tr")).forEach((tr) => {
        const texto = tr.innerText.toLowerCase();
        tr.style.display = texto.includes(termo) ? "" : "none";
      });
    });
  }

  // --- 4. INICIALIZAÇÃO DA PÁGINA ---
  verificarStatusLoja();
 
  carregarCategoriasExtras();
  carregarLanches();
  mostrarTela("tela-gerenciar");
});

