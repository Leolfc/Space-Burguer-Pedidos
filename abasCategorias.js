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
// - No celular também dá para trocar de aba deslizando o dedo sobre os cards.
(function () {
  const menu = document.querySelector(".menu-container");
  const form = document.getElementById("pedidoForm");
  const barra = document.querySelector(".abas-categorias");
  const trilho = barra && barra.querySelector(".abas-trilho");
  if (!menu || !form || !barra || !trilho) return;

  // Navegador sem :has() → sem filtro; os botões apenas rolam até a seção.
  const filtraPorAba = CSS.supports("selector(:has(*))");

  const ICONE_PADRAO = "🍔";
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
      const ativa = secao.id === id;
      secao.classList.toggle("aba-ativa", ativa);
      // A entrada "pela direita/esquerda" é só da troca deslizando o dedo
      if (!ativa) {
        secao.classList.remove("entra-pela-direita", "entra-pela-esquerda");
      }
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

  // ---------- Deslizar o dedo para trocar de aba (celular) 
  const TRAVA_DO_GESTO = 10; // px andados até decidir: horizontal ou vertical?
  const BORDA_DO_SISTEMA = 24; // px: arrasto que nasce na borda é o "voltar" do celular
  const DISTANCIA_PARA_TROCAR = 70; // px de arrasto para trocar de aba...
  const PETELECO_DISTANCIA = 35; // ...ou um arrasto curto,
  const PETELECO_VELOCIDADE = 0.35; // desde que rápido (px por ms, medido com o dedo já andando)
  const RESISTENCIA_NA_PONTA = 0.25; // sem aba vizinha, o conteúdo "pesa" e volta

  let gesto = null;
  let quadroPendente = 0;
  let timerDeLimpeza = 0;

  // Tela ampliada (zoom de pinça): o dedo serve para mover a parte ampliada
  function telaAmpliada() {
    return !!window.visualViewport && window.visualViewport.scale > 1.01;
  }

  // O CSS deixa o arrasto lateral sobre os cards só para este script
  // (touch-action); com zoom, a classe devolve esse arrasto ao navegador.
  function atualizarTelaAmpliada() {
    menu.classList.toggle("tela-ampliada", telaAmpliada());
  }
  if (window.visualViewport) {
    window.visualViewport.addEventListener("resize", atualizarTelaAmpliada);
  }
  atualizarTelaAmpliada();

  function podeDeslizar() {
    return (
      menu.classList.contains("com-abas") &&
      // Busca com resultado mostra todas as categorias juntas
      !form.querySelector(".item.destaque") &&
      !telaAmpliada()
    );
  }

  function abaVizinha(passo) {
    const ids = Array.from(
      trilho.querySelectorAll(".aba"),
      (botao) => botao.dataset.alvo
    );
    const atual = ids.indexOf(abaAtiva);
    return (atual !== -1 && ids[atual + passo]) || null;
  }

  function desenharArrasto() {
    quadroPendente = 0;
    if (!gesto || !gesto.arrastando) return;
    let x = gesto.x - gesto.xInicioArrasto;
    // Primeira/última aba: não há para onde ir, então o conteúdo resiste
    if (!(x < 0 ? gesto.proxima : gesto.anterior)) x *= RESISTENCIA_NA_PONTA;
    gesto.secao.style.translate = `${x}px 0`;
    gesto.secao.style.opacity = String(
      1 - Math.min(Math.abs(x) / gesto.largura, 1) * 0.5
    );
  }

  // Desfaz o deslocamento do arrasto; com "animar", a seção desliza de volta.
  // A classe .deslizando (corte lateral no CSS) só sai depois que a volta, ou a
  // entrada da nova aba, termina.
  function soltarSecao(secao, animar) {
    cancelAnimationFrame(quadroPendente);
    quadroPendente = 0;
    secao.style.transition = animar
      ? "translate 0.25s var(--ease-out), opacity 0.25s ease"
      : "";
    secao.style.translate = "";
    secao.style.opacity = "";
    clearTimeout(timerDeLimpeza);
    timerDeLimpeza = setTimeout(() => {
      secao.style.transition = "";
      menu.classList.remove("deslizando");
    }, 400);
  }

  function cancelarGesto() {
    if (gesto && gesto.arrastando) soltarSecao(gesto.secao, true);
    gesto = null;
  }

  form.addEventListener(
    "touchstart",
    (evento) => {
      cancelarGesto();
      if (evento.touches.length !== 1 || !podeDeslizar()) return;
      // No campo de observação o arrasto é do texto (cursor, seleção)
      if (evento.target.closest("input, textarea, select")) return;

      const toque = evento.touches[0];
      const larguraDaTela = document.documentElement.clientWidth;
      if (
        toque.clientX < BORDA_DO_SISTEMA ||
        toque.clientX > larguraDaTela - BORDA_DO_SISTEMA
      ) {
        return;
      }

      const secao = form.querySelector(":scope > section.aba-ativa");
      if (!secao) return;

      gesto = {
        secao,
        x0: toque.clientX,
        y0: toque.clientY,
        x: toque.clientX,
        arrastando: false,
        xInicioArrasto: 0,
        tInicioArrasto: 0,
        largura: secao.offsetWidth || larguraDaTela,
        proxima: abaVizinha(1),
        anterior: abaVizinha(-1),
      };
    },
    { passive: true }
  );

  form.addEventListener(
    "touchmove",
    (evento) => {
      if (!gesto) return;
      if (evento.touches.length !== 1) {
        cancelarGesto(); // segundo dedo = pinça de zoom
        return;
      }
      const toque = evento.touches[0];
      gesto.x = toque.clientX;

      if (!gesto.arrastando) {
        const dx = Math.abs(toque.clientX - gesto.x0);
        const dy = Math.abs(toque.clientY - gesto.y0);
        if (dx < TRAVA_DO_GESTO && dy < TRAVA_DO_GESTO) return;
        if (dx < dy * 1.3) {
          gesto = null; // é rolagem vertical: fica com o navegador
          return;
        }
        gesto.arrastando = true;
        gesto.xInicioArrasto = toque.clientX; // começa a andar daqui, sem pulo
        gesto.tInicioArrasto = evento.timeStamp;
        clearTimeout(timerDeLimpeza);
        gesto.secao.style.transition = "";
        menu.classList.add("deslizando");
      }

      if (!quadroPendente) {
        quadroPendente = requestAnimationFrame(desenharArrasto);
      }
    },
    { passive: true }
  );

  // Não é passivo para poder cancelar o clique no fim do arrasto
  form.addEventListener(
    "touchend",
    (evento) => {
      const g = gesto;
      gesto = null;
      if (!g || !g.arrastando) return;

      // Foi arrasto, não toque: o botão onde o dedo começou não é clicado
      if (evento.cancelable) evento.preventDefault();

      const toque = evento.changedTouches[0];
      const dx = toque.clientX - g.x0;
      const dy = toque.clientY - g.y0;
      const distancia = Math.abs(dx);
      // Conta só o trecho em movimento: o dedo parado antes de arrastar não pesa
      const velocidade =
        Math.abs(toque.clientX - g.xInicioArrasto) /
        Math.max(1, evento.timeStamp - g.tInicioArrasto);
      const destino = dx < 0 ? g.proxima : g.anterior;
      const trocar =
        destino &&
        distancia > Math.abs(dy) &&
        (distancia >= DISTANCIA_PARA_TROCAR ||
          (distancia >= PETELECO_DISTANCIA &&
            velocidade >= PETELECO_VELOCIDADE));

      if (!trocar) {
        soltarSecao(g.secao, true);
        return;
      }

      soltarSecao(g.secao, false);
      // A próxima aba entra pela direita; a anterior, pela esquerda
      const novaSecao = document.getElementById(destino);
      if (novaSecao) {
        novaSecao.classList.add(
          dx < 0 ? "entra-pela-direita" : "entra-pela-esquerda"
        );
      }
      ativarAba(destino);
    },
    { passive: false }
  );

  form.addEventListener("touchcancel", cancelarGesto);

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
