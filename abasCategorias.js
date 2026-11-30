// ============= ABAS DE CATEGORIAS DO CARDÁPIO =============
// Mostra uma seção por vez (Space, Smash, Combos...) a partir dos botões no topo.
//
// Funciona sem mexer no script_final.js:
// - As abas são montadas a partir das <section> que existem dentro do #pedidoForm,
//   inclusive as categorias extras criadas pelo painel admin. Um MutationObserver
//   refaz as abas quando a API preenche/troca os itens.
// - Seções sem nenhum item não ganham aba.
// - Quem esconde as seções inativas é o CSS (style/abasCategorias.css). Enquanto
//   existe resultado de busca (.item.destaque), o filtro por aba fica desligado e
//   a busca continua mostrando resultados de todas as categorias.
(function () {
  const menu = document.querySelector(".menu-container");
  const form = document.getElementById("pedidoForm");
  const barra = document.querySelector(".abas-categorias");
  const trilho = barra && barra.querySelector(".abas-trilho");
  if (!menu || !form || !barra || !trilho) return;

  // Navegador sem :has() → sem filtro; os botões apenas rolam até a seção.
  const filtraPorAba = CSS.supports("selector(:has(*))");

  const ICONE_PADRAO = "✨";
  let abaAtiva = null;
  let assinaturaAtual = "";

  function secoesComItens() {
    return Array.from(form.querySelectorAll(":scope > section")).filter(
      (secao) => secao.id && secao.querySelector(".item")
    );
  }

  function rotuloDaSecao(secao) {
    if (secao.dataset.aba) return secao.dataset.aba.trim();
    const titulo = secao.querySelector("h2");
    const texto = titulo ? titulo.textContent : secao.id;
    // "Space Burguer´s (160 a 200 gramas)" → "Space Burguer´s"
    return texto.replace(/\(.*?\)/g, "").replace(/\s+/g, " ").trim();
  }

  function iconeDaSecao(secao) {
    const icone = getComputedStyle(secao)
      .getPropertyValue("--icone")
      .trim()
      .replace(/^["']|["']$/g, "");
    return icone || ICONE_PADRAO;
  }

  function limparBusca() {
    const input = document.getElementById("pesquisaInput");
    if (!input || input.value === "") return;
    input.value = "";
    // O próprio script_final.js reseta a busca quando o campo fica vazio.
    input.dispatchEvent(new Event("input", { bubbles: true }));
  }

  function centralizarBotao(botao) {
    const destino =
      botao.offsetLeft - (trilho.clientWidth - botao.offsetWidth) / 2;
    trilho.scrollTo({ left: Math.max(0, destino), behavior: "smooth" });
  }

  // Se a barra já está grudada no topo, volta para o começo do cardápio
  // para o cliente ver a nova seção desde o primeiro item.
  function rolarParaInicioDoCardapio() {
    const topoDoMenu = menu.getBoundingClientRect().top + window.scrollY;
    if (window.scrollY > topoDoMenu) {
      window.scrollTo({ top: topoDoMenu, behavior: "instant" });
    }
  }

  function atualizarIndicadoresDeRolagem() {
    const maximo = trilho.scrollWidth - trilho.clientWidth;
    trilho.classList.toggle("mais-a-esquerda", trilho.scrollLeft > 2);
    trilho.classList.toggle("mais-a-direita", trilho.scrollLeft < maximo - 2);
  }

  function marcarAtiva(id) {
    abaAtiva = id;
    form.querySelectorAll(":scope > section").forEach((secao) => {
      secao.classList.toggle("aba-ativa", secao.id === id);
    });
    trilho.querySelectorAll(".aba").forEach((botao) => {
      const selecionada = botao.dataset.alvo === id;
      botao.setAttribute("aria-selected", String(selecionada));
      botao.tabIndex = selecionada ? 0 : -1;
    });
  }

  function ativarAba(id, { rolar = true } = {}) {
    const secao = document.getElementById(id);
    if (!secao) return;

    limparBusca();
    marcarAtiva(id);

    if (!filtraPorAba) {
      secao.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }

    const botao = trilho.querySelector(`.aba[data-alvo="${CSS.escape(id)}"]`);
    if (botao) centralizarBotao(botao);
    if (rolar) rolarParaInicioDoCardapio();
  }

  function criarBotao(secao) {
    const botao = document.createElement("button");
    botao.type = "button";
    botao.className = "aba";
    botao.id = `aba-${secao.id}`;
    botao.dataset.alvo = secao.id;
    botao.setAttribute("role", "tab");
    botao.setAttribute("aria-controls", secao.id);

    const icone = document.createElement("span");
    icone.className = "aba-icone";
    icone.setAttribute("aria-hidden", "true");
    icone.textContent = iconeDaSecao(secao);

    const rotulo = document.createElement("span");
    rotulo.className = "aba-rotulo";
    rotulo.textContent = rotuloDaSecao(secao);

    botao.append(icone, rotulo);

    secao.setAttribute("role", "tabpanel");
    secao.setAttribute("aria-labelledby", botao.id);
    return botao;
  }

  function montarAbas() {
    const secoes = secoesComItens();
    const assinatura = secoes
      .map((secao) => `${secao.id}:${rotuloDaSecao(secao)}`)
      .join("|");

    if (assinatura !== assinaturaAtual) {
      assinaturaAtual = assinatura;
      trilho.replaceChildren(...secoes.map(criarBotao));
    }

    if (secoes.length === 0) {
      menu.classList.remove("com-abas");
      return;
    }

    // Mantém a aba escolhida; se a seção dela sumiu, volta para a primeira.
    const idAtivo = secoes.some((secao) => secao.id === abaAtiva)
      ? abaAtiva
      : secoes[0].id;
    marcarAtiva(idAtivo);

    if (filtraPorAba) menu.classList.add("com-abas");
    atualizarIndicadoresDeRolagem();
  }

  // ---------- Eventos ----------
  trilho.addEventListener("click", (evento) => {
    const botao = evento.target.closest(".aba");
    if (botao) ativarAba(botao.dataset.alvo);
  });

  // Setas do teclado trocam de aba (padrão de acessibilidade para tabs)
  trilho.addEventListener("keydown", (evento) => {
    const botoes = Array.from(trilho.querySelectorAll(".aba"));
    const atual = botoes.indexOf(document.activeElement);
    if (atual === -1) return;

    const destinos = {
      ArrowRight: (atual + 1) % botoes.length,
      ArrowLeft: (atual - 1 + botoes.length) % botoes.length,
      Home: 0,
      End: botoes.length - 1,
    };
    if (!(evento.key in destinos)) return;

    evento.preventDefault();
    const proximo = botoes[destinos[evento.key]];
    proximo.focus();
    ativarAba(proximo.dataset.alvo, { rolar: false });
  });

  trilho.addEventListener("scroll", atualizarIndicadoresDeRolagem, {
    passive: true,
  });

  // Barra grudada no topo ganha fundo (para os cards passarem por baixo)
  function atualizarBarraGrudada() {
    barra.classList.toggle("grudada", menu.getBoundingClientRect().top < 0);
  }
  window.addEventListener("scroll", atualizarBarraGrudada, { passive: true });
  atualizarBarraGrudada();
  window.addEventListener("resize", atualizarIndicadoresDeRolagem);

  // Botão "Reserve sua Box Mini Burguer": abre a aba Combos ANTES do
  // script_final.js rolar até ela (fase de captura roda primeiro).
  document.addEventListener(
    "click",
    (evento) => {
      if (!evento.target.closest(".button-box")) return;
      if (trilho.querySelector('.aba[data-alvo="combos"]')) {
        ativarAba("combos", { rolar: false });
      }
    },
    true
  );

  // Refaz as abas quando a API carrega os itens ou cria categorias novas
  let agendado = false;
  new MutationObserver(() => {
    if (agendado) return;
    agendado = true;
    requestAnimationFrame(() => {
      agendado = false;
      montarAbas();
    });
  }).observe(form, { childList: true, subtree: true });

  montarAbas();
})();
