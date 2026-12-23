// Dogy flutuante nas páginas de chamada. Não lê a página nem ouve nada: só abre as telas da extensão.
(() => {
  if (window !== top) return;

  const CONVITE_MS = 12_000;
  const EM_CHAMADA = {
    "meet.google.com": /^\/[a-z]{3}-[a-z]{4}-[a-z]{3}$/,
    "zoom.us": /^\/wc\/.+/,
  };
  const ESTILO = `
    :host { all: initial; }
    * { box-sizing: border-box; }
    [hidden] { display: none !important; }
    .area { position: fixed; right: 16px; bottom: 104px; z-index: 2147483646; display: flex; flex-direction: column;
      align-items: flex-end; gap: 8px; font: 15px/1.45 "Segoe UI", system-ui, sans-serif; color: #0b2a27; }
    .cartao { width: 248px; padding: 14px; border: 1px solid #c9d8d5; border-radius: 14px; background: #fff;
      box-shadow: 0 10px 30px rgba(11, 42, 39, .28); }
    .cartao p { margin: 0 0 10px; }
    button { min-height: 44px; padding: 8px 14px; border: 1px solid #c9d8d5; border-radius: 8px; background: #fff;
      color: inherit; font: inherit; font-weight: 600; cursor: pointer; }
    button:hover { border-color: #0f766e; }
    button:focus-visible { outline: 3px solid #0f766e; outline-offset: 2px; }
    button.principal { border-color: #0f766e; background: #0f766e; color: #fff; }
    .linha { display: flex; gap: 8px; }
    .linha button { flex: 1; }
    .opcoes { display: grid; gap: 6px; }
    .opcoes button { text-align: left; }
    .dogy { position: relative; width: 56px; height: 56px; min-height: 0; padding: 0; border: 2px solid #0f766e;
      border-radius: 50%; background: #e3f5f1; box-shadow: 0 4px 14px rgba(11, 42, 39, .3); overflow: hidden;
      transition: width .25s, height .25s; }
    .tempo { display: flex; align-items: center; gap: 6px; padding: 4px 10px; border-radius: 99px; background: #b91c1c;
      color: #fff; font-size: 13px; font-weight: 600; font-variant-numeric: tabular-nums; }
    .tempo::before { content: ""; width: 8px; height: 8px; border-radius: 50%; background: #fff; }
    .bicho { position: absolute; inset: 0; pointer-events: none; }
    .dogy .bicho { inset: -8% -42% -76% -42%; }
    .bicho img, .bicho div { position: absolute; inset: 0; width: 100%; height: 100%; }
    .lid-l { clip-path: ellipse(4.9% 4.9% at 44.5% 28.5%); }
    .lid-r { clip-path: ellipse(4.5% 4.3% at 61.5% 23.4%); }
    .lid-l, .lid-r { opacity: 0; }
    /* Convite: o Dogy inteiro entra em cena puxando o cartão. */
    .grande .dogy { width: 120px; height: 120px; border-color: transparent; border-radius: 16px; background: none;
      box-shadow: none; overflow: visible; }
    .grande .dogy .bicho { inset: 0; }
    @media (prefers-reduced-motion: no-preference) {
      .vivo .body { transform-origin: 50% 95%; animation: respirar 3.4s ease-in-out infinite; }
      .vivo .cabeca { transform-origin: 53.75% 46.9%; animation: olhar 5s ease-in-out infinite; }
      .vivo .tail { transform-origin: 25% 74%; animation: abanar .5s ease-in-out infinite alternate; }
      .vivo .arm { transform-origin: 65.25% 66.9%; animation: acenar 4.5s ease-in-out infinite; }
      .vivo .lid-l, .vivo .lid-r { animation: piscar 4.2s linear infinite; }
      .chegando .dogy { animation: andar 1.1s ease-out; }
      .chegando .cartao { animation: puxar 1.25s ease-out; }
    }
    @keyframes respirar { 50% { transform: scale(1.005, 1.014); } }
    @keyframes olhar { 40%, 60% { transform: translateX(-1%) rotate(-4deg); } }
    @keyframes abanar { from { transform: rotate(-9deg); } to { transform: rotate(10deg); } }
    @keyframes acenar { 0%, 60%, 100% { transform: none; } 68%, 84% { transform: rotate(-14deg); } 76%, 92% { transform: rotate(6deg); } }
    @keyframes piscar { 0%, 95%, 100% { opacity: 0; } 96%, 98% { opacity: 1; } }
    @keyframes andar {
      0% { transform: translateX(180px); } 20% { transform: translate(140px, -9px) rotate(-5deg); }
      40% { transform: translateX(95px) rotate(4deg); } 60% { transform: translate(50px, -7px) rotate(-4deg); }
      80% { transform: translateX(15px) rotate(3deg); }
    }
    @keyframes puxar { 0%, 15% { transform: translateX(320px) rotate(3deg); } 85% { transform: translateX(-6px) rotate(-1deg); } }
  `;

  const criar = (tag, classe, texto) => {
    const no = document.createElement(tag);
    if (classe) no.className = classe;
    if (texto) no.textContent = texto;
    return no;
  };

  // Fechado: a página não alcança o botão. E só um clique de verdade vale.
  const hospedeiro = criar("dogy-flutuante");
  const raiz = hospedeiro.attachShadow({ mode: "closed" });
  const estilo = criar("style");
  estilo.textContent = ESTILO;
  const area = criar("div", "area");
  area.setAttribute("role", "region");
  area.setAttribute("aria-label", "Dogy");
  const cartao = criar("div", "cartao");
  const tempo = criar("div", "tempo");
  const dogy = criar("button", "dogy");
  dogy.type = "button";
  dogy.setAttribute("aria-label", "Opções do Dogy");
  dogy.setAttribute("aria-expanded", "false");
  dogy.append(desenharBicho());
  cartao.hidden = tempo.hidden = true;
  area.append(cartao, tempo, dogy);
  raiz.append(estilo, area);

  let estado = {};
  let relogio = 0;
  let recolhida = 0;
  let vista = Date.now();
  let ultimaChamada = "";

  function desenharBicho() {
    const camada = (nome) => {
      const img = criar("img", nome);
      img.alt = "";
      img.draggable = false;
      img.src = chrome.runtime.getURL(`dogy/${nome}.webp`);
      return img;
    };
    const bicho = criar("div", "bicho");
    const cabeca = criar("div", "cabeca");
    cabeca.append(...["head", "eye-l", "eye-r", "lid-l", "lid-r"].map(camada));
    bicho.append(...["body", "tail", "arm"].map(camada), cabeca);
    return bicho;
  }

  function botao(texto, acao, principal) {
    const no = criar("button", principal ? "principal" : "", texto);
    no.type = "button";
    no.addEventListener("click", (evento) => {
      if (!evento.isTrusted) return;
      recolher();
      acao();
    });
    return no;
  }

  function pedir(pedido, extra) {
    // Depois de atualizar a extensão, a página antiga perde o contato com ela.
    try {
      chrome.runtime.sendMessage({ pedido, ...extra }).catch(sair);
    } catch {
      sair();
    }
  }

  function recolher() {
    clearTimeout(recolhida);
    cartao.hidden = true;
    area.classList.remove("grande", "vivo", "chegando");
    dogy.setAttribute("aria-expanded", "false");
  }

  /** Só aparece por um motivo: há uma chamada ou uma gravação ficou pronta. */
  function aparecer(texto, ...botoes) {
    if (estado.silenciado) return;
    recolher();
    const linha = criar("div", "linha");
    linha.append(...botoes);
    const frase = criar("p", "", texto);
    frase.setAttribute("role", "status");
    cartao.replaceChildren(frase, linha);
    cartao.hidden = false;
    area.classList.add("grande", "vivo", "chegando");
    recolhida = setTimeout(recolher, CONVITE_MS);
  }

  function abrirOpcoes() {
    const opcoes = criar("div", "opcoes");
    opcoes.append(
      botao(estado.gravandoDesde ? "Ver a gravação" : "Gravar chamada", () => pedir("gravar"), true),
      botao("Criar tarefa", () => pedir("tarefa")),
      botao("Abrir reuniões", () => pedir("reunioes")),
      botao(estado.silenciado ? "Deixar o Dogy aparecer" : "Silenciar o Dogy", () =>
        pedir("silenciar", { valor: !estado.silenciado }),
      ),
      botao("Esconder nesta página", sair),
    );
    cartao.replaceChildren(opcoes);
    cartao.hidden = false;
    dogy.setAttribute("aria-expanded", "true");
  }

  dogy.addEventListener("click", (evento) => {
    if (!evento.isTrusted) return;
    const aberto = dogy.getAttribute("aria-expanded") === "true";
    recolher();
    if (!aberto) abrirOpcoes();
  });
  area.addEventListener("keydown", (evento) => {
    if (evento.key !== "Escape" || cartao.hidden) return;
    evento.stopPropagation();
    recolher();
    dogy.focus();
  });
  // Quem está com o ponteiro no cartão ainda está lendo.
  area.addEventListener("pointerenter", () => clearTimeout(recolhida));
  area.addEventListener("pointerleave", () => {
    if (area.classList.contains("grande")) recolhida = setTimeout(recolher, 4000);
  });

  function contar() {
    const s = Math.max(0, Math.floor((Date.now() - estado.gravandoDesde) / 1000));
    const par = (n) => String(n).padStart(2, "0");
    const horas = Math.floor(s / 3600);
    tempo.textContent = `Gravando ${horas ? `${horas}:` : ""}${par(Math.floor(s / 60) % 60)}:${par(s % 60)}`;
  }

  function atualizar() {
    const gravando = !!estado.gravandoDesde;
    tempo.hidden = !gravando;
    clearInterval(relogio);
    if (gravando) {
      contar();
      relogio = setInterval(contar, 1000);
    }
    if (estado.silenciado && area.classList.contains("grande")) recolher();
    if (estado.guardada?.em > vista) {
      vista = estado.guardada.em;
      const { id } = estado.guardada;
      aparecer(
        "Guardei a gravação. No Dogy você transcreve e vê o resumo.",
        botao("Abrir a reunião", () => pedir("reunioes", { id }), true),
      );
    }
  }

  function verChamada() {
    const site = Object.keys(EM_CHAMADA).find((nome) => location.hostname.endsWith(nome));
    const chamada = site && EM_CHAMADA[site].test(location.pathname) ? location.pathname : "";
    if (chamada === ultimaChamada) return;
    ultimaChamada = chamada;
    if (!chamada || estado.gravandoDesde) return;
    aparecer(
      "Quer gravar esta chamada? Lembre de avisar quem participa.",
      botao("Gravar", () => pedir("gravar"), true),
      botao("Agora não", () => {}),
    );
  }

  const ouvir = (mudancas, area_) => {
    if (area_ !== "session") return;
    for (const [nome, { newValue }] of Object.entries(mudancas)) estado[nome] = newValue;
    atualizar();
  };
  let ronda = 0;
  function sair() {
    clearInterval(ronda);
    clearInterval(relogio);
    clearTimeout(recolhida);
    hospedeiro.remove();
    try {
      chrome.storage.onChanged.removeListener(ouvir);
    } catch {
      // A extensão foi atualizada ou removida.
    }
  }

  // Acorda a extensão primeiro: é ela que libera a leitura do estado.
  chrome.runtime.sendMessage({ pedido: "acordar" }).then(async () => {
    estado = await chrome.storage.session.get(["gravandoDesde", "silenciado", "guardada"]);
    chrome.storage.onChanged.addListener(ouvir);
    document.documentElement.append(hospedeiro);
    atualizar();
    verChamada();
    // Meet e Zoom trocam de tela sem carregar a página de novo.
    ronda = setInterval(verChamada, 2000);
  }, () => {});
})();
