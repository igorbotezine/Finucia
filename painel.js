// ===========================================================
// painel.js — o "segurança" do painel, o menu e o perfil
// ===========================================================

const nomeUsuario = document.getElementById("nome-usuario");
const avatar = document.getElementById("avatar");
const botaoPerfil = document.getElementById("botao-perfil");
const botaoSair = document.getElementById("botao-sair");
const itensMenu = document.querySelectorAll(".item-menu[data-tela]");
const telas = document.querySelectorAll(".tela");
const menu = document.getElementById("menu");
const botaoMenu = document.getElementById("botao-menu");
const fundoMenu = document.getElementById("fundo-menu");
const botaoRecolher = document.getElementById("botao-recolher");

// Janela do perfil
const janelaPerfil = document.getElementById("janela-perfil");
const formPerfil = document.getElementById("form-perfil");
const campoNome = document.getElementById("campo-nome");
const campoFoto = document.getElementById("campo-foto");
const previaFoto = document.getElementById("previa-foto");
const botaoCancelarPerfil = document.getElementById("botao-cancelar-perfil");
const botaoSalvarPerfil = document.getElementById("botao-salvar-perfil");
const mensagemPerfil = document.getElementById("mensagem-perfil");
const emailPerfil = document.getElementById("email-perfil");

// Guarda quem está logado e a foto nova escolhida (se tiver)
let usuario = null;
let fotoEscolhida = null;
let primeiroAcesso = false;

// --- 1) Pegar nome e foto da pessoa ---
// Quem entra com Google já traz "full_name" e "avatar_url".
// Quem entra com e-mail usa o "nome" e a "foto_url" que salvar aqui.
function lerPerfil(user) {
  const dados = user.user_metadata || {};
  return {
    nome: dados.nome || dados.full_name || dados.name || "",
    foto: dados.foto_url || dados.avatar_url || dados.picture || "",
  };
}

// Desenha o avatar: a foto, se tiver; senão, a inicial na bolinha roxa
function desenharAvatar(elemento, foto, texto) {
  elemento.textContent = "";
  const inicial = (texto || "?").charAt(0).toUpperCase();

  if (foto) {
    const img = document.createElement("img");
    img.src = foto;
    img.alt = "";
    // Se a foto não carregar, volta pra inicial
    img.onerror = () => { elemento.textContent = inicial; };
    elemento.appendChild(img);
  } else {
    elemento.textContent = inicial;
  }
}

function mostrarPerfil() {
  const perfil = lerPerfil(usuario);
  nomeUsuario.textContent = perfil.nome || "você";
  desenharAvatar(avatar, perfil.foto, perfil.nome || usuario.email);
}

// --- 1b) Janela de confirmação com a cara da Finúcia ---
// Substitui o confirm() cinza do navegador. Devolve true (confirmou) ou false.
// Uso: if (await confirmar("Título", "Explicação", "Apagar")) { ... }
const janelaConfirmar = document.getElementById("janela-confirmar");
function confirmar(titulo, texto, textoBotao, soAviso) {
  document.getElementById("titulo-confirmar").textContent = titulo;
  document.getElementById("texto-confirmar").textContent = texto;
  const botaoSim = document.getElementById("botao-sim-confirmar");
  botaoSim.textContent = textoBotao;
  // soAviso = true: é só um aviso, então some o "Cancelar" e o botão fica roxo
  document.getElementById("botao-nao-confirmar").hidden = Boolean(soAviso);
  botaoSim.classList.toggle("vermelho", !soAviso);
  janelaConfirmar.returnValue = "";
  janelaConfirmar.showModal();
  // o foco começa no "Cancelar", por segurança (no aviso, no único botão)
  (soAviso ? botaoSim : document.getElementById("botao-nao-confirmar")).focus();

  // Promise = "uma resposta que vem depois". Ela só termina quando a pessoa clicar.
  return new Promise((resolver) => {
    janelaConfirmar.addEventListener("close", () => resolver(janelaConfirmar.returnValue === "sim"), { once: true });
  });
}
document.getElementById("botao-sim-confirmar").addEventListener("click", () => janelaConfirmar.close("sim"));
document.getElementById("botao-nao-confirmar").addEventListener("click", () => janelaConfirmar.close("nao"));

// --- 2) Confere se tem alguém logado ---
async function protegerPagina() {
  const { data } = await supabaseClient.auth.getSession();

  if (!data.session) {
    // Ninguém logado: manda de volta pro login
    window.location.href = "index.html";
    return;
  }

  usuario = data.session.user;
  mostrarPerfil();
  // Entrou sem cadastro? Mostra a faixa do modo demonstração
  document.getElementById("faixa-demo").hidden = !usuario.is_anonymous;
  document.body.classList.remove("carregando");
  carregarUltimos();
  carregarFixos();
  await carregarFinancas();

  if (!lerPerfil(usuario).nome) {
    // Primeira vez sem nome: pergunta como a gente vai chamar a pessoa
    primeiroAcesso = true;
    abrirJanelaPerfil();
  } else if (!perfilFinanceiro) {
    // Já tem nome (ex.: entrou com Google), mas ainda não disse o saldo
    abrirJanelaSaldo(true);
  }
}
// (o protegerPagina() é chamado lá no final do arquivo)

// --- 3) Janela do perfil (nome e foto) ---
function abrirJanelaPerfil() {
  const perfil = lerPerfil(usuario);
  fotoEscolhida = null;
  campoFoto.value = "";
  campoNome.value = perfil.nome;
  emailPerfil.textContent = usuario.email;
  desenharAvatar(previaFoto, perfil.foto, perfil.nome || usuario.email);
  mensagemPerfil.textContent = "";
  mensagemPerfil.className = "mensagem";

  // No primeiro acesso não tem "Cancelar": o nome é obrigatório
  botaoCancelarPerfil.hidden = primeiroAcesso;
  janelaPerfil.showModal();
  campoNome.focus();
}

botaoPerfil.addEventListener("click", abrirJanelaPerfil);
botaoCancelarPerfil.addEventListener("click", () => janelaPerfil.close());

// No primeiro acesso, a tecla Esc não fecha a janela
janelaPerfil.addEventListener("cancel", (evento) => {
  if (primeiroAcesso) evento.preventDefault();
});

// Tipos de foto aceitos e a extensão de cada um
const TIPOS_FOTO = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" };

// Quando escolhe uma foto: confere e mostra a prévia
campoFoto.addEventListener("change", () => {
  const arquivo = campoFoto.files[0];
  if (!arquivo) return;

  // Só PNG, JPG ou WEBP (SVG fica de fora: ele pode carregar código escondido)
  if (!TIPOS_FOTO[arquivo.type]) {
    mensagemPerfil.textContent = "Escolha um arquivo de imagem (PNG, JPG ou WEBP).";
    mensagemPerfil.className = "mensagem erro";
    campoFoto.value = "";
    return;
  }
  if (arquivo.size > 2 * 1024 * 1024) {
    mensagemPerfil.textContent = "A foto precisa ter no máximo 2 MB.";
    mensagemPerfil.className = "mensagem erro";
    campoFoto.value = "";
    return;
  }

  fotoEscolhida = arquivo;
  mensagemPerfil.textContent = "";
  // Cria um endereço temporário só pra mostrar a prévia na tela
  desenharAvatar(previaFoto, URL.createObjectURL(arquivo), campoNome.value);
});

// Salvar: envia a foto (se tiver) e grava o nome na conta
formPerfil.addEventListener("submit", async (evento) => {
  evento.preventDefault();
  const nome = campoNome.value.trim();
  if (!nome) return;

  botaoSalvarPerfil.disabled = true;
  botaoSalvarPerfil.textContent = "Salvando...";

  const novosDados = { nome: nome };

  // 3a) Se escolheu foto, envia pro Storage do Supabase
  if (fotoEscolhida) {
    // A extensão vem do TIPO real do arquivo, não do nome (um "foto.html" não passa)
    const extensao = TIPOS_FOTO[fotoEscolhida.type];
    // Cada pessoa tem a sua pasta, com o id dela. Nome novo a cada envio.
    const caminho = usuario.id + "/foto-" + Date.now() + "." + extensao;

    const { error: erroEnvio } = await supabaseClient.storage
      .from("avatares")
      .upload(caminho, fotoEscolhida, { contentType: fotoEscolhida.type });

    if (erroEnvio) {
      mensagemPerfil.textContent = "Não deu pra enviar a foto: " + erroEnvio.message;
      mensagemPerfil.className = "mensagem erro";
      botaoSalvarPerfil.disabled = false;
      botaoSalvarPerfil.textContent = "Salvar";
      return;
    }

    // Pega o endereço público da foto
    const { data } = supabaseClient.storage.from("avatares").getPublicUrl(caminho);
    novosDados.foto_url = data.publicUrl;
  }

  // 3b) Grava nome (e foto) nos dados da conta da pessoa
  const { data, error } = await supabaseClient.auth.updateUser({ data: novosDados });

  botaoSalvarPerfil.disabled = false;
  botaoSalvarPerfil.textContent = "Salvar";

  if (error) {
    mensagemPerfil.textContent = "Não deu pra salvar: " + error.message;
    mensagemPerfil.className = "mensagem erro";
    return;
  }

  usuario = data.user;
  primeiroAcesso = false;
  mostrarPerfil();
  janelaPerfil.close();

  // Depois do nome, a Finu pergunta o saldo (só se ainda não perguntou)
  if (!perfilFinanceiro) abrirJanelaSaldo(true);
});

// --- 3b) Apagar a conta (pra sempre) ---
document.getElementById("botao-apagar-conta").addEventListener("click", async () => {
  janelaPerfil.close();
  const sim = await confirmar(
    "Apagar sua conta?",
    "Seus lançamentos, contas fixas, saldo, foto e a própria conta são apagados pra sempre. Não dá pra desfazer.",
    "Apagar tudo"
  );
  if (!sim) return;

  // 1) Apaga as fotos da pasta da pessoa no Storage
  const { data: fotos } = await supabaseClient.storage.from("avatares").list(usuario.id);
  if (fotos && fotos.length) {
    await supabaseClient.storage.from("avatares").remove(fotos.map((f) => usuario.id + "/" + f.name));
  }

  // 2) Apaga os dados e a conta (função apagar_minha_conta no banco)
  const { error } = await supabaseClient.rpc("apagar_minha_conta");
  if (error) {
    await confirmar("Não deu pra apagar", "Algo deu errado: " + error.message + ". Nada foi apagado da sua conta. Tenta de novo daqui a pouco.", "Entendi", true);
    return;
  }

  // 3) Sai e volta pro login com a confirmação
  await supabaseClient.auth.signOut().catch(() => {});
  window.location.href = "index.html#conta-apagada";
});

// --- 4) Trocar de tela pelo menu ---
// Cada botão tem data-tela="nome". Mostramos a <section> com o
// mesmo data-tela e escondemos as outras. A página não recarrega.
function abrirTela(nome) {
  telas.forEach((tela) => {
    tela.hidden = tela.dataset.tela !== nome;
  });
  itensMenu.forEach((item) => {
    item.classList.toggle("ativo", item.dataset.tela === nome);
  });
  fecharMenu(); // no celular, fecha o menu depois de escolher
}

itensMenu.forEach((item) => {
  item.addEventListener("click", () => abrirTela(item.dataset.tela));
});

// --- 4b) Tela Adicionar: registrar gastos e entradas ---
const botoesTipo = document.querySelectorAll(".tipo");
const notaAdicionar = document.getElementById("nota-adicionar");
const formLancamento = document.getElementById("form-lancamento");
const campoValor = document.getElementById("campo-valor");
const campoDescricao = document.getElementById("campo-descricao");
const campoData = document.getElementById("campo-data");
const listaCategorias = document.getElementById("lista-categorias");
const botaoSalvarLancamento = document.getElementById("botao-salvar-lancamento");
const mensagemLancamento = document.getElementById("mensagem-lancamento");
const listaUltimos = document.getElementById("lista-ultimos");
const vazioUltimos = document.getElementById("vazio-ultimos");

// As categorias de cada tipo
const CATEGORIAS = {
  gasto: ["Comida", "Mercado", "Transporte", "Farmácia", "Roupas", "Contas da casa", "Lazer", "Outros"],
  entrada: ["Salário", "Extra", "Pix recebido", "Outros"],
};

let tipoAtual = "gasto";

// Formata número como dinheiro brasileiro: 1234.5 -> "R$ 1.234,50"
const formatoReal = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

// Data de hoje no formato que o campo de data entende (AAAA-MM-DD)
function hojeISO() {
  const agora = new Date();
  agora.setMinutes(agora.getMinutes() - agora.getTimezoneOffset());
  return agora.toISOString().slice(0, 10);
}

// Cria os botõezinhos de categoria (são "radio": só um fica marcado)
function desenharCategorias() {
  listaCategorias.textContent = "";
  CATEGORIAS[tipoAtual].forEach((nome, posicao) => {
    const id = "cat-" + posicao;
    const input = document.createElement("input");
    input.type = "radio";
    input.name = "categoria";
    input.id = id;
    input.value = nome;
    input.required = true;
    if (posicao === 0) input.checked = true;

    const label = document.createElement("label");
    label.htmlFor = id;
    label.className = "chip";
    label.textContent = nome;

    listaCategorias.append(input, label);
  });
}

function trocarTipo(tipo) {
  tipoAtual = tipo;
  botoesTipo.forEach((b) => {
    const ativo = b.dataset.tipo === tipo;
    b.classList.toggle("ativo", ativo);
    b.setAttribute("aria-pressed", ativo ? "true" : "false");
  });
  notaAdicionar.textContent = tipo === "gasto"
    ? "Registre um gasto: valor, categoria e descrição."
    : "Registre um dinheiro que entrou: salário, um extra, um Pix que você recebeu.";
  botaoSalvarLancamento.textContent = tipo === "gasto" ? "Salvar gasto" : "Salvar entrada";
  formLancamento.dataset.tipo = tipo; // muda a cor do formulário no CSS
  desenharCategorias();
  atualizarParcelas(); // parcelado só existe no gasto
}

botoesTipo.forEach((botao) => {
  botao.addEventListener("click", () => trocarTipo(botao.dataset.tipo));
});

// Transforma o que a pessoa digitou em número: "1.234,50" ou "20.50" -> número
function lerValor(texto) {
  let limpo = texto.replace(/\s/g, "").replace("R$", "");
  if (limpo.includes(",")) {
    // Jeito brasileiro: ponto separa milhar, vírgula separa centavos
    limpo = limpo.replace(/\./g, "").replace(",", ".");
  } else if (!/^\d+\.\d{1,2}$/.test(limpo)) {
    // Sem vírgula: só aceita ponto como centavos se for tipo "20.50"
    limpo = limpo.replace(/\./g, "");
  }
  const numero = Number(limpo);
  return Number.isFinite(numero) ? Math.round(numero * 100) / 100 : NaN;
}

// Salvar o lançamento no Supabase
// ---- Compra parcelada ----
const botoesForma = document.querySelectorAll(".forma");
const rotuloParcelas = document.getElementById("rotulo-parcelas");
let formaAtual = "vista"; // "vista" ou "parcelado"
const camposParcelas = document.getElementById("campos-parcelas");
const campoParcelas = document.getElementById("campo-parcelas");
const previaParcelas = document.getElementById("previa-parcelas");
const rotuloValor = document.getElementById("rotulo-valor");

// Quantas vezes a pessoa escolheu (0 = não é parcelado)
function numeroParcelas() {
  if (formaAtual !== "parcelado") return 0;
  const n = Number(campoParcelas.value);
  return Number.isInteger(n) && n >= 2 && n <= 48 ? n : -1; // -1 = número inválido
}

// Divide o total em parcelas, sem perder centavo: R$ 100 em 3x = 33,34 + 33,33 + 33,33
function dividirEmParcelas(total, n) {
  const centavos = Math.round(total * 100);
  const base = Math.floor(centavos / n);
  const sobra = centavos - base * n;
  return Array.from({ length: n }, (_, i) => (base + (i < sobra ? 1 : 0)) / 100);
}

// Soma meses numa data: 31/01 + 1 mês = 28/02 (o último dia, se não existir)
function somarMeses(dataISO, meses) {
  const [ano, mes, dia] = dataISO.split("-").map(Number);
  const total = mes - 1 + meses;
  const novoAno = ano + Math.floor(total / 12);
  const novoMes = (total % 12) + 1;
  const ultimo = new Date(novoAno, novoMes, 0).getDate();
  const doisDigitos = (x) => String(x).padStart(2, "0");
  return novoAno + "-" + doisDigitos(novoMes) + "-" + doisDigitos(Math.min(dia, ultimo));
}

// Um código único pra juntar as parcelas da mesma compra
function novoId() {
  if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 15) | 64; b[8] = (b[8] & 63) | 128;
  const h = [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
  return h.slice(0, 8) + "-" + h.slice(8, 12) + "-" + h.slice(12, 16) + "-" + h.slice(16, 20) + "-" + h.slice(20);
}

function atualizarParcelas() {
  const parcelado = formaAtual === "parcelado";
  botoesForma.forEach((b) => {
    const ativo = b.dataset.forma === formaAtual;
    b.classList.toggle("ativo", ativo);
    b.setAttribute("aria-pressed", ativo ? "true" : "false");
  });
  camposParcelas.hidden = !parcelado;
  rotuloValor.textContent = parcelado ? "Valor total" : "Valor";
  rotuloParcelas.textContent = tipoAtual === "gasto" ? "Em quantas vezes você vai pagar?" : "Em quantas vezes você vai receber?";

  const n = numeroParcelas();
  const total = lerValor(campoValor.value);
  if (n > 0 && total > 0 && Math.round(total * 100) >= n) {
    const partes = dividirEmParcelas(total, n);
    previaParcelas.textContent = n + "x de " + formatoReal.format(partes[n - 1])
      + (partes[0] !== partes[n - 1] ? " (a 1ª fica " + formatoReal.format(partes[0]) + ")" : "")
      + ". Uma por mês, a partir da data escolhida.";
  } else {
    previaParcelas.textContent = n === -1 ? "Escolha de 2 a 48 vezes." : "";
  }
}
botoesForma.forEach((botao) => {
  botao.addEventListener("click", () => {
    formaAtual = botao.dataset.forma;
    atualizarParcelas();
    if (formaAtual === "parcelado") campoParcelas.focus();
  });
});
campoParcelas.addEventListener("input", atualizarParcelas);
campoValor.addEventListener("input", atualizarParcelas);

formLancamento.addEventListener("submit", async (evento) => {
  evento.preventDefault();

  const valor = lerValor(campoValor.value);
  if (!(valor > 0) || valor >= 10000000) {
    mensagemLancamento.textContent = "Digite um valor válido, tipo 20 ou 20,50.";
    mensagemLancamento.className = "mensagem erro";
    campoValor.focus();
    return;
  }

  const n = numeroParcelas();
  if (n === -1 || (n > 0 && Math.round(valor * 100) < n)) {
    mensagemLancamento.textContent = "Escolha de 2 a 48 vezes, com pelo menos 1 centavo por parcela.";
    mensagemLancamento.className = "mensagem erro";
    campoParcelas.focus();
    return;
  }

  const categoria = formLancamento.querySelector('input[name="categoria"]:checked').value;
  const descricao = campoDescricao.value.trim();

  // Monta as linhas que vão pro banco: uma só, ou uma por parcela
  let linhas;
  if (n > 0) {
    const grupo = novoId();
    const nome = (descricao || categoria).slice(0, 110);
    linhas = dividirEmParcelas(valor, n).map((parte, i) => ({
      tipo: tipoAtual, // gasto parcelado (a pagar) ou entrada parcelada (a receber)
      valor: parte,
      categoria: categoria,
      descricao: nome + " (" + (i + 1) + "/" + n + ")",
      data: somarMeses(campoData.value, i), // cada parcela no mês dela
      grupo_parcela: grupo,
      parcela: i + 1,
      total_parcelas: n,
    }));
  } else {
    linhas = [{
      tipo: tipoAtual,
      valor: valor,
      categoria: categoria,
      descricao: descricao || null,
      data: campoData.value,
    }];
  }

  botaoSalvarLancamento.disabled = true;
  botaoSalvarLancamento.textContent = "Salvando...";

  // insert = "coloca linhas novas na tabela" (aceita uma ou várias de uma vez)
  // O user_id não vai aqui: o banco preenche sozinho com o id de quem está logado
  const { error } = await supabaseClient.from("lancamentos").insert(linhas);

  botaoSalvarLancamento.disabled = false;
  botaoSalvarLancamento.textContent = tipoAtual === "gasto" ? "Salvar gasto" : "Salvar entrada";

  if (error) {
    mensagemLancamento.textContent = "Não deu pra salvar: " + error.message;
    mensagemLancamento.className = "mensagem erro";
    return;
  }

  mensagemLancamento.textContent = n > 0
    ? (tipoAtual === "gasto" ? "Gasto" : "Entrada") + " de " + formatoReal.format(valor) + " em " + n + "x salvo! Cada parcela entra no saldo no dia dela."
    : (tipoAtual === "gasto" ? "Gasto" : "Entrada") + " de " + formatoReal.format(valor) + " salvo!";
  mensagemLancamento.className = "mensagem sucesso";

  // Limpa pra o próximo registro
  campoValor.value = "";
  campoDescricao.value = "";
  formaAtual = "vista";
  campoParcelas.value = 2;
  atualizarParcelas();
  campoValor.focus();
  carregarUltimos();
  carregarFinancas(); // o saldo muda na hora
});

// Busca os 6 registros mais recentes da pessoa e mostra na lista
async function carregarUltimos() {
  // O RLS garante que só voltam as linhas de quem está logado
  const { data, error } = await supabaseClient
    .from("lancamentos")
    .select("id, tipo, valor, categoria, descricao, data, origem, grupo_parcela, parcela, total_parcelas")
    .lte("data", hojeISO()) // parcelas do futuro só aparecem quando chegar o dia delas
    .order("data", { ascending: false })
    .order("criado_em", { ascending: false })
    .limit(6);

  if (error) {
    vazioUltimos.textContent = "Não deu pra carregar seus registros agora.";
    vazioUltimos.hidden = false;
    return;
  }

  listaUltimos.textContent = "";
  vazioUltimos.hidden = data.length > 0;

  data.forEach((item) => {
    const li = document.createElement("li");
    li.className = "item-ultimo " + item.tipo;

    const textos = document.createElement("div");
    const titulo = document.createElement("strong");
    titulo.textContent = item.descricao || item.categoria; // textContent: nunca vira código
    const detalhe = document.createElement("span");
    const [ano, mes, dia] = item.data.split("-");
    detalhe.textContent = item.categoria + " · " + dia + "/" + mes + "/" + ano
      + (item.origem === "extrato" ? " · do extrato" : item.origem === "fixo" ? " · conta fixa" : "")
      + (item.grupo_parcela ? " · parcelado" : "");
    textos.append(titulo, detalhe);

    const valor = document.createElement("span");
    valor.className = "valor";
    valor.textContent = (item.tipo === "gasto" ? "− " : "+ ") + formatoReal.format(item.valor);

    li.append(textos, valor);
    // Clicou (ou apertou Enter) no registro: abre a janela de corrigir
    li.tabIndex = 0;
    li.setAttribute("role", "button");
    li.classList.add("clicavel");
    li.addEventListener("click", () => abrirEditar(item));
    li.addEventListener("keydown", (e) => { if (e.key === "Enter") abrirEditar(item); });
    listaUltimos.appendChild(li);
  });
}

// ---- Corrigir ou apagar um lançamento ----
const janelaEditar = document.getElementById("janela-editar");
const formEditar = document.getElementById("form-editar");
const notaEditar = document.getElementById("nota-editar");
const editarTipo = document.getElementById("editar-tipo");
const editarValor = document.getElementById("editar-valor");
const editarCategoria = document.getElementById("editar-categoria");
const editarDescricao = document.getElementById("editar-descricao");
const editarData = document.getElementById("editar-data");
const mensagemEditar = document.getElementById("mensagem-editar");
const botaoApagarLancamento = document.getElementById("botao-apagar-lancamento");
const botaoApagarGrupo = document.getElementById("botao-apagar-grupo");
const botaoSalvarEditar = document.getElementById("botao-salvar-editar");
let editando = null; // o lançamento aberto na janela

// Preenche o select de categoria conforme o tipo (e marca a escolhida)
function opcoesCategoria(tipo, escolhida) {
  editarCategoria.textContent = "";
  const lista = [...CATEGORIAS[tipo]];
  if (escolhida && !lista.includes(escolhida)) lista.unshift(escolhida); // categoria antiga continua
  lista.forEach((nome) => {
    const opcao = document.createElement("option");
    opcao.value = nome;
    opcao.textContent = nome;
    editarCategoria.appendChild(opcao);
  });
  editarCategoria.value = escolhida && lista.includes(escolhida) ? escolhida : lista[0];
}

function abrirEditar(item) {
  editando = item;
  editarTipo.value = item.tipo;
  opcoesCategoria(item.tipo, item.categoria);
  editarValor.value = Number(item.valor).toFixed(2).replace(".", ",");
  editarDescricao.value = item.descricao || "";
  editarData.value = item.data;
  mensagemEditar.textContent = "";
  mensagemEditar.className = "mensagem";

  const parcelado = Boolean(item.grupo_parcela);
  notaEditar.textContent = parcelado
    ? "Parcela " + item.parcela + " de " + item.total_parcelas + ". As mudanças valem só pra esta parcela."
    : item.origem === "extrato" ? "Esse veio do extrato do banco."
    : item.origem === "fixo" ? "Esse é o pagamento de uma conta fixa."
    : "Corrija o que precisar.";
  botaoApagarGrupo.hidden = !parcelado;
  janelaEditar.showModal();
  editarValor.focus();
}

editarTipo.addEventListener("change", () => opcoesCategoria(editarTipo.value, null));
document.getElementById("botao-cancelar-editar").addEventListener("click", () => janelaEditar.close());

// Depois de mudar algo: recarrega a lista, o saldo e o Início
function depoisDeMudar() {
  janelaEditar.close();
  carregarUltimos();
  carregarFinancas();
  carregarExtrato(); // se a pessoa estava no Extrato, ele atualiza também
}

formEditar.addEventListener("submit", async (evento) => {
  evento.preventDefault();
  const valor = lerValor(editarValor.value);
  if (!(valor > 0) || valor >= 10000000) {
    mensagemEditar.textContent = "Digite um valor válido, tipo 20 ou 20,50.";
    mensagemEditar.className = "mensagem erro";
    return editarValor.focus();
  }

  botaoSalvarEditar.disabled = true;
  // update = "muda uma linha que já existe". O .eq("id", ...) diz QUAL linha.
  const { error } = await supabaseClient
    .from("lancamentos")
    .update({
      tipo: editarTipo.value,
      valor: valor,
      categoria: editarCategoria.value,
      descricao: editarDescricao.value.trim() || null,
      data: editarData.value,
    })
    .eq("id", editando.id);
  botaoSalvarEditar.disabled = false;

  if (error) {
    mensagemEditar.textContent = "Não deu pra salvar: " + error.message;
    mensagemEditar.className = "mensagem erro";
    return;
  }
  depoisDeMudar();
});

// Apagar: pergunta antes, porque não tem volta
botaoApagarLancamento.addEventListener("click", async () => {
  if (!(await confirmar("Apagar este lançamento?", "Ele some do extrato e o saldo é refeito. Não dá pra desfazer.", "Apagar"))) return;
  const { error } = await supabaseClient.from("lancamentos").delete().eq("id", editando.id);
  if (error) {
    mensagemEditar.textContent = "Não deu pra apagar: " + error.message;
    mensagemEditar.className = "mensagem erro";
    return;
  }
  depoisDeMudar();
});

botaoApagarGrupo.addEventListener("click", async () => {
  if (!(await confirmar("Apagar as " + editando.total_parcelas + " parcelas?", "Todas as parcelas deste lançamento somem, as já pagas e as que ainda vão vencer. Não dá pra desfazer.", "Apagar todas"))) return;
  const { error } = await supabaseClient.from("lancamentos").delete().eq("grupo_parcela", editando.grupo_parcela);
  if (error) {
    mensagemEditar.textContent = "Não deu pra apagar: " + error.message;
    mensagemEditar.className = "mensagem erro";
    return;
  }
  depoisDeMudar();
});

// Começo: data de hoje, categorias do gasto e a lista
campoData.value = hojeISO();
trocarTipo("gasto");

// --- 4c) Saldo atual, Início e boas-vindas da Finu ---
const janelaSaldo = document.getElementById("janela-saldo");
const formSaldo = document.getElementById("form-saldo");
const tituloSaldo = document.getElementById("titulo-saldo");
const notaSaldo = document.getElementById("nota-saldo");
const campoSaldo = document.getElementById("campo-saldo");
const campoNegativo = document.getElementById("campo-negativo");
const campoSalario = document.getElementById("campo-salario");
const campoDiaSalario = document.getElementById("campo-dia-salario");
const campoTipoDia = document.getElementById("campo-tipo-dia");
const rotuloDiaSalario = document.getElementById("rotulo-dia-salario");
const previaDiaSalario = document.getElementById("previa-dia-salario");
const mensagemSaldo = document.getElementById("mensagem-saldo");
const botaoCancelarSaldo = document.getElementById("botao-cancelar-saldo");
const botaoSalvarSaldo = document.getElementById("botao-salvar-saldo");
const botaoAjustarSaldo = document.getElementById("botao-ajustar-saldo");

let perfilFinanceiro = null; // linha da tabela "perfis" (saldo e salário)
let saldoAtual = 0;
let primeiraVezSaldo = false;
let fixos = [];              // lista dos gastos fixos da pessoa

const NOMES_MES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho",
  "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];

// Informações do mês de hoje: primeiro dia, primeiro dia do próximo, nome...
function mesAtual() {
  const [ano, mes, dia] = hojeISO().split("-").map(Number);
  const doisDigitos = (n) => String(n).padStart(2, "0");
  const proxAno = mes === 12 ? ano + 1 : ano;
  const proxMes = mes === 12 ? 1 : mes + 1;
  return {
    hoje: dia,
    anoMes: ano + "-" + doisDigitos(mes),
    inicio: ano + "-" + doisDigitos(mes) + "-01",
    fim: proxAno + "-" + doisDigitos(proxMes) + "-01",
    nome: NOMES_MES[mes - 1],
    diasNoMes: new Date(ano, mes, 0).getDate(), // dia 0 do próximo mês = último dia deste
  };
}

// 1234.5 -> "1234,50" (pra colocar de volta dentro de um campo)
function numeroParaCampo(numero) {
  return Math.abs(numero).toFixed(2).replace(".", ",");
}

// ---- Dias úteis ----
// Pra salário (CLT), dia útil = segunda a sábado. Não contam domingo e feriado.
// Não importa a folga da pessoa: vale o calendário, não a escala da empresa.

// Domingo de Páscoa de um ano (fórmula clássica de calendário)
function pascoa(ano) {
  const a = ano % 19, b = Math.floor(ano / 100), c = ano % 100;
  const d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mes = Math.floor((h + l - 7 * m + 114) / 31);
  const dia = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(ano, mes - 1, dia);
}

// Feriados nacionais do ano, no formato "MM-DD"
function feriadosNacionais(ano) {
  const sextaSanta = pascoa(ano);
  sextaSanta.setDate(sextaSanta.getDate() - 2); // Sexta-feira Santa = 2 dias antes da Páscoa
  const md = (d) => String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  return new Set([
    "01-01", // Confraternização Universal
    md(sextaSanta),
    "04-21", // Tiradentes
    "05-01", // Dia do Trabalho
    "09-07", // Independência
    "10-12", // Nossa Senhora Aparecida
    "11-02", // Finados
    "11-15", // Proclamação da República
    "11-20", // Consciência Negra
    "12-25", // Natal
  ]);
}

// Qual dia do mês é o "N-ésimo dia útil"? (mes de 1 a 12)
function diaUtilDoMes(ano, mes, n) {
  const feriados = feriadosNacionais(ano);
  const ultimo = new Date(ano, mes, 0).getDate();
  let contados = 0;
  for (let dia = 1; dia <= ultimo; dia++) {
    const data = new Date(ano, mes - 1, dia);
    const chave = String(mes).padStart(2, "0") + "-" + String(dia).padStart(2, "0");
    if (data.getDay() === 0 || feriados.has(chave)) continue; // 0 = domingo
    contados++;
    if (contados === n) return dia;
  }
  return ultimo;
}

// Em que dia do mês atual o salário cai (dia fixo ou dia útil)
function diaDoSalario(ano, mes, tipo, dia) {
  if (tipo === "util") return diaUtilDoMes(ano, mes, dia);
  return Math.min(dia, new Date(ano, mes, 0).getDate()); // dia 31 em mês de 30 vira 30
}

const DIAS_SEMANA = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];

// Mostra embaixo do campo: "Este mês, o 5º dia útil é 05/12 (sábado)"
function atualizarPreviaDia() {
  const util = campoTipoDia.value === "util";
  rotuloDiaSalario.textContent = util ? "Qual dia útil?" : "Que dia?";
  campoDiaSalario.max = util ? 23 : 31;
  campoDiaSalario.placeholder = util ? "Ex.: 5" : "Ex.: 10";
  const n = Number(campoDiaSalario.value);
  if (!util || !Number.isInteger(n) || n < 1 || n > 23) {
    previaDiaSalario.textContent = "";
    return;
  }
  const [ano, mes] = hojeISO().split("-").map(Number);
  const dia = diaUtilDoMes(ano, mes, n);
  const semana = DIAS_SEMANA[new Date(ano, mes - 1, dia).getDay()];
  previaDiaSalario.textContent = "Este mês, o " + n + "º dia útil é " + String(dia).padStart(2, "0") + "/" + String(mes).padStart(2, "0") + " (" + semana + "). Sábado conta, domingo e feriado nacional não.";
}
campoTipoDia.addEventListener("change", atualizarPreviaDia);
campoDiaSalario.addEventListener("input", atualizarPreviaDia);

// Busca o saldo e o salário no banco e atualiza tudo na tela
async function carregarFinancas() {
  const { data: perfil, error } = await supabaseClient
    .from("perfis")
    .select("saldo_base, base_em, salario, dia_salario, tipo_dia")
    .maybeSingle(); // maybeSingle = "uma linha ou nenhuma"

  if (error) {
    console.error(error);
    return;
  }
  perfilFinanceiro = perfil;

  if (perfil) {
    // rpc = chama a função "meu_saldo" que criamos no banco
    const { data: saldo } = await supabaseClient.rpc("meu_saldo");
    saldoAtual = Number(saldo ?? perfil.saldo_base);
  }
  mostrarSaldo();
  await atualizarInicio();
}

function mostrarSaldo() {
  const saldoTopo = document.getElementById("saldo-topo");
  const saldoMenu = document.getElementById("saldo-menu");
  const temSaldo = Boolean(perfilFinanceiro);
  const negativo = saldoAtual < 0;
  const texto = formatoReal.format(saldoAtual);

  saldoTopo.hidden = !temSaldo;
  saldoMenu.hidden = !temSaldo;
  saldoTopo.textContent = texto;
  document.getElementById("saldo-menu-valor").textContent = texto;
  document.getElementById("saldo-valor").textContent = temSaldo ? texto : "—";

  // Abaixo de zero: tudo fica rosado, sem drama, só informando
  [saldoTopo, saldoMenu, document.getElementById("cartao-saldo")].forEach((el) => {
    el.classList.toggle("negativo", negativo);
  });

  const desde = document.getElementById("saldo-desde");
  if (temSaldo) {
    const base = new Date(perfilFinanceiro.base_em);
    desde.textContent = "Contando desde " + base.toLocaleDateString("pt-BR");
  } else {
    desde.textContent = "Informe seu saldo pra começar";
  }
}

// Monta a tela Início: totais do mês, salário x fixos e contas fixas
async function atualizarInicio() {
  const m = mesAtual();
  document.getElementById("rotulo-entrou").textContent = "Entrou em " + m.nome;
  document.getElementById("rotulo-saiu").textContent = "Saiu em " + m.nome;

  // Tudo o que foi lançado neste mês
  const { data: doMes } = await supabaseClient
    .from("lancamentos")
    .select("tipo, valor, id_externo, origem, grupo_parcela")
    .gte("data", m.inicio)  // gte = maior ou igual
    .lt("data", m.fim);     // lt = menor que

  let entrou = 0;
  let saiu = 0;
  const fixosPagos = new Set();
  const parcelasMes = { pagar: 0, receber: 0 }; // parcelas que caem neste mês
  (doMes || []).forEach((l) => {
    if (l.tipo === "entrada") entrou += Number(l.valor);
    else saiu += Number(l.valor);
    if (l.origem === "fixo" && l.id_externo) fixosPagos.add(l.id_externo);
    if (l.grupo_parcela) parcelasMes[l.tipo === "gasto" ? "pagar" : "receber"] += Number(l.valor);
  });
  document.getElementById("total-entrou").textContent = formatoReal.format(entrou);
  document.getElementById("total-saiu").textContent = formatoReal.format(saiu);

  desenharContaMes(m, parcelasMes);
  desenharFixosDoMes(m, fixosPagos);
  await desenharParcelasFuturas(m, parcelasMes);
  desenharMiniGrafico(m);
}

// Cartões "Parcelas a pagar" e "Parcelas a receber": o que ainda vem pela frente
let parcelasFuturas = []; // guardadas pra janela "Ver todas"

async function desenharParcelasFuturas(m, parcelasMes) {
  const { data: futuras } = await supabaseClient
    .from("lancamentos")
    .select("id, tipo, valor, categoria, descricao, data, origem, grupo_parcela, parcela, total_parcelas")
    .not("grupo_parcela", "is", null) // só o que é parcelado
    .gt("data", hojeISO())            // gt = depois de hoje
    .order("data", { ascending: true });
  parcelasFuturas = futuras || [];

  ["gasto", "entrada"].forEach((tipo) => {
    const sufixo = tipo === "gasto" ? "pagar" : "receber";
    const doMes = parcelasMes[sufixo]; // o que cai ESTE mês (é o número grande)
    const futuras = parcelasFuturas.filter((p) => p.tipo === tipo);
    // O que fica pros meses seguintes (é o textinho de baixo)
    const depois = futuras.filter((p) => p.data >= m.fim);
    const totalDepois = depois.reduce((soma, p) => soma + Number(p.valor), 0);

    document.getElementById("rotulo-a-" + sufixo).textContent =
      (tipo === "gasto" ? "Parcelas a pagar em " : "Parcelas a receber em ") + m.nome;
    document.getElementById("total-a-" + sufixo).textContent = formatoReal.format(doMes);
    document.getElementById("ver-" + sufixo).hidden = futuras.length === 0;

    const detalhe = document.getElementById("detalhe-a-" + sufixo);
    if (futuras.length === 0) {
      detalhe.textContent = doMes > 0 ? "Depois deste mês, não tem mais nada" : "Nenhuma parcela pela frente";
      return;
    }
    detalhe.textContent = (depois.length > 0
      ? "Depois: " + formatoReal.format(totalDepois) + " em " + depois.length + (depois.length === 1 ? " parcela" : " parcelas")
      : "Depois deste mês, não tem mais nada")
      + " · próxima em " + dataBR(futuras[0].data);
  });
}

// "2027-01-23" -> "23/01/2027"
function dataBR(iso) {
  const [ano, mes, dia] = iso.split("-");
  return dia + "/" + mes + "/" + ano;
}

// ---- Janela "Ver todas": uma linha por compra (ou venda) parcelada ----
const janelaParcelas = document.getElementById("janela-parcelas");
const listaParcelasJanela = document.getElementById("lista-parcelas-janela");

function abrirParcelas(tipo) {
  document.getElementById("titulo-parcelas").textContent = tipo === "gasto" ? "Parcelas a pagar" : "Parcelas a receber";
  listaParcelasJanela.textContent = "";

  // Junta as parcelas pelo grupo (cada grupo = uma compra parcelada)
  const grupos = new Map();
  parcelasFuturas.filter((p) => p.tipo === tipo).forEach((p) => {
    if (!grupos.has(p.grupo_parcela)) grupos.set(p.grupo_parcela, []);
    grupos.get(p.grupo_parcela).push(p);
  });

  grupos.forEach((parcelas) => {
    const proxima = parcelas[0]; // já vem em ordem de data
    const restante = parcelas.reduce((soma, p) => soma + Number(p.valor), 0);

    const li = document.createElement("li");
    li.className = "item-ultimo clicavel " + tipo;
    li.tabIndex = 0;
    li.setAttribute("role", "button");

    const textos = document.createElement("div");
    const titulo = document.createElement("strong");
    // Tira o "(3/10)" do fim da descrição pra mostrar só o nome
    titulo.textContent = (proxima.descricao || proxima.categoria).replace(/\s*\(\d+\/\d+\)$/, "");
    const detalhe = document.createElement("span");
    detalhe.textContent = "Próxima: " + proxima.parcela + " de " + proxima.total_parcelas
      + " em " + dataBR(proxima.data) + " · faltam " + parcelas.length;
    textos.append(titulo, detalhe);

    const valores = document.createElement("div");
    valores.className = "valores-grupo";
    const valor = document.createElement("span");
    valor.className = "valor";
    valor.textContent = formatoReal.format(restante);
    const cada = document.createElement("span");
    cada.textContent = "R$ " + Number(proxima.valor).toFixed(2).replace(".", ",") + " cada";
    valores.append(valor, cada);

    li.append(textos, valores);
    // Clicou: fecha a lista e abre a próxima parcela pra corrigir ou apagar
    const abrir = () => { janelaParcelas.close(); abrirEditar(proxima); };
    li.addEventListener("click", abrir);
    li.addEventListener("keydown", (e) => { if (e.key === "Enter") abrir(); });
    listaParcelasJanela.appendChild(li);
  });

  janelaParcelas.showModal();
}

document.getElementById("ver-pagar").addEventListener("click", () => abrirParcelas("gasto"));
document.getElementById("ver-receber").addEventListener("click", () => abrirParcelas("entrada"));
document.getElementById("botao-fechar-parcelas").addEventListener("click", () => janelaParcelas.close());

// "Renda − fixos = sobra", com uma barrinha
function desenharContaMes(m, parcelasMes) {
  const caixa = document.getElementById("conta-mes");
  caixa.textContent = "";
  const totalFixos = fixos.reduce((soma, f) => soma + Number(f.valor), 0);
  const salario = perfilFinanceiro && perfilFinanceiro.salario != null ? Number(perfilFinanceiro.salario) : null;

  function linha(rotulo, valor, classe) {
    const div = document.createElement("div");
    div.className = "linha-conta " + (classe || "");
    const a = document.createElement("span");
    a.textContent = rotulo;
    const b = document.createElement("strong");
    b.textContent = valor;
    div.append(a, b);
    caixa.appendChild(div);
  }

  const pagar = parcelasMes.pagar;
  const receber = parcelasMes.receber;

  if (salario === null) {
    linha("Gastos fixos por mês", formatoReal.format(totalFixos), "gasto");
    if (pagar > 0) linha("Parcelas a pagar este mês", formatoReal.format(pagar), "gasto");
    if (receber > 0) linha("Parcelas a receber este mês", formatoReal.format(receber), "entrada");
    const p = document.createElement("p");
    p.className = "vazio";
    p.textContent = "Me conta sua renda em \"Ajustar saldo\" que eu mostro quanto sobra depois das contas fixas e das parcelas.";
    caixa.appendChild(p);
    return;
  }

  // Sobra = renda − fixos − parcelas a pagar + parcelas a receber (tudo deste mês)
  const sobra = salario - totalFixos - pagar + receber;
  linha("Renda do mês", formatoReal.format(salario), "entrada");
  linha("− Gastos fixos", formatoReal.format(totalFixos), "gasto");
  if (pagar > 0) linha("− Parcelas a pagar", formatoReal.format(pagar), "gasto");
  if (receber > 0) linha("+ Parcelas a receber", formatoReal.format(receber), "entrada");
  linha("= Sobra pra viver", formatoReal.format(sobra), "total" + (sobra < 0 ? " negativo" : ""));

  // Barrinha: quanto do que entra já vai embora com fixos e parcelas
  const compromissos = totalFixos + pagar;
  const entra = salario + receber;
  const porcento = entra > 0 ? Math.min(100, Math.round((compromissos / entra) * 100)) : 0;
  const barra = document.createElement("div");
  barra.className = "barra";
  const preenchido = document.createElement("span");
  preenchido.style.width = porcento + "%";
  barra.appendChild(preenchido);
  const legenda = document.createElement("p");
  legenda.className = "dica";
  legenda.textContent = (pagar > 0 ? "Contas fixas e parcelas levam " : "As contas fixas levam ") + porcento + "% do que entra.";
  caixa.append(barra, legenda);

  // Quantos dias faltam pro salário
  const dia = perfilFinanceiro.dia_salario;
  if (dia) {
    const util = perfilFinanceiro.tipo_dia === "util";
    const [ano, mes] = m.anoMes.split("-").map(Number);
    const diaReal = diaDoSalario(ano, mes, perfilFinanceiro.tipo_dia, dia);
    const qual = util ? dia + "º dia útil, dia " + diaReal : "dia " + diaReal;
    const aviso = document.createElement("p");
    aviso.className = "aviso-salario";
    if (diaReal === m.hoje) aviso.textContent = "Seu salário cai hoje!";
    else if (diaReal > m.hoje) aviso.textContent = "Faltam " + (diaReal - m.hoje) + " dias pro salário (" + qual + ").";
    else aviso.textContent = "Seu salário caiu este mês (" + qual + "). O próximo vem no mês que vem.";
    caixa.appendChild(aviso);
  }
}

// Lista das contas fixas do mês, cada uma com "Paguei" ou "Pago ✓"
function desenharFixosDoMes(m, fixosPagos) {
  const lista = document.getElementById("lista-fixos-mes");
  lista.textContent = "";
  document.getElementById("vazio-fixos-mes").hidden = fixos.length > 0;

  fixos.forEach((fixo) => {
    const diaReal = Math.min(fixo.dia, m.diasNoMes);
    const pago = fixosPagos.has("fixo-" + fixo.id + "-" + m.anoMes);

    const li = document.createElement("li");
    li.className = "item-ultimo gasto";
    const textos = document.createElement("div");
    const titulo = document.createElement("strong");
    titulo.textContent = fixo.nome;
    const detalhe = document.createElement("span");
    if (pago) detalhe.textContent = "Pago este mês";
    else if (diaReal < m.hoje) { detalhe.textContent = "Venceu dia " + diaReal; detalhe.className = "atrasado"; }
    else if (diaReal === m.hoje) detalhe.textContent = "Vence hoje";
    else detalhe.textContent = "Vence dia " + diaReal;
    textos.append(titulo, detalhe);

    const direita = document.createElement("div");
    direita.className = "acoes-fixo";
    const valor = document.createElement("span");
    valor.className = "valor";
    valor.textContent = formatoReal.format(fixo.valor);
    direita.appendChild(valor);

    if (pago) {
      const selo = document.createElement("span");
      selo.className = "selo-pago";
      selo.textContent = "Pago ✓";
      const desfazer = document.createElement("button");
      desfazer.type = "button";
      desfazer.className = "botao-desfazer";
      desfazer.textContent = "Desfazer";
      desfazer.addEventListener("click", () => desfazerPagamento(fixo, desfazer));
      direita.append(selo, desfazer);
    } else {
      const botao = document.createElement("button");
      botao.type = "button";
      botao.className = "botao-paguei";
      botao.textContent = "Paguei";
      botao.addEventListener("click", () => pagarFixo(fixo, botao));
      direita.appendChild(botao);
    }

    li.append(textos, direita);
    lista.appendChild(li);
  });
}

// "Paguei": vira um gasto de verdade e sai do saldo
async function pagarFixo(fixo, botao) {
  botao.disabled = true;
  const m = mesAtual();
  const mensagem = document.getElementById("mensagem-fixos-mes");

  const { error } = await supabaseClient.from("lancamentos").insert({
    tipo: "gasto",
    valor: fixo.valor,
    categoria: fixo.categoria,
    descricao: fixo.nome,
    data: hojeISO(),
    origem: "fixo",
    fixo_id: fixo.id,
    // Esse código é único por conta e por mês: o banco não deixa pagar duas vezes
    id_externo: "fixo-" + fixo.id + "-" + m.anoMes,
  });

  // 23505 é o código de "isso já existe": então já estava pago, tudo certo
  if (error && error.code !== "23505") {
    mensagem.textContent = "Não deu pra marcar: " + error.message;
    mensagem.className = "mensagem erro";
    botao.disabled = false;
    return;
  }
  mensagem.textContent = "";
  carregarUltimos();
  carregarFinancas();
}

// "Desfazer": marcou como pago sem querer? Apaga o gasto e a conta volta pra "a pagar"
async function desfazerPagamento(fixo, botao) {
  if (!(await confirmar("Desmarcar " + fixo.nome + " como pago?", "O gasto que foi lançado é apagado, o saldo volta e a conta fica de novo como \"a pagar\".", "Desmarcar"))) return;
  botao.disabled = true;
  const m = mesAtual();
  const { error } = await supabaseClient
    .from("lancamentos")
    .delete()
    .eq("id_externo", "fixo-" + fixo.id + "-" + m.anoMes); // o mesmo código que o "Paguei" criou
  if (error) {
    const mensagem = document.getElementById("mensagem-fixos-mes");
    mensagem.textContent = "Não deu pra desfazer: " + error.message;
    mensagem.className = "mensagem erro";
    botao.disabled = false;
    return;
  }
  carregarUltimos();
  carregarFinancas();
}

// Abre a janelinha da Finu. "primeira" = primeiro acesso (não dá pra fugir)
function abrirJanelaSaldo(primeira) {
  primeiraVezSaldo = primeira;
  tituloSaldo.textContent = primeira ? "Oi! Eu sou a Finu." : "Ajustar seu saldo";
  notaSaldo.textContent = primeira
    ? "Pra eu cuidar das suas contas, me conta: quanto você tem na conta hoje?"
    : "Confira quanto tem na conta agora. A partir daqui eu sigo contando.";
  botaoSalvarSaldo.textContent = primeira ? "Começar" : "Salvar";
  botaoCancelarSaldo.hidden = primeira;
  mensagemSaldo.textContent = "";
  mensagemSaldo.className = "mensagem";

  if (perfilFinanceiro) {
    campoSaldo.value = numeroParaCampo(saldoAtual);
    campoNegativo.checked = saldoAtual < 0;
    campoSalario.value = perfilFinanceiro.salario != null ? numeroParaCampo(perfilFinanceiro.salario) : "";
    campoDiaSalario.value = perfilFinanceiro.dia_salario || "";
    campoTipoDia.value = perfilFinanceiro.tipo_dia || "fixo";
  } else {
    campoSaldo.value = "";
    campoNegativo.checked = false;
    campoSalario.value = "";
    campoDiaSalario.value = "";
    campoTipoDia.value = "fixo";
  }
  atualizarPreviaDia();
  janelaSaldo.showModal();
  campoSaldo.focus();
}

botaoAjustarSaldo.addEventListener("click", () => abrirJanelaSaldo(!perfilFinanceiro));
botaoCancelarSaldo.addEventListener("click", () => janelaSaldo.close());
janelaSaldo.addEventListener("cancel", (evento) => {
  if (primeiraVezSaldo) evento.preventDefault(); // Esc não fecha no primeiro acesso
});

formSaldo.addEventListener("submit", async (evento) => {
  evento.preventDefault();

  function erro(texto, campo) {
    mensagemSaldo.textContent = texto;
    mensagemSaldo.className = "mensagem erro";
    campo.focus();
  }

  // Saldo: a pessoa digita sem sinal, e o "Estou no negativo" decide
  let saldo = lerValor(campoSaldo.value.replace("-", ""));
  if (!Number.isFinite(saldo) || saldo >= 10000000) return erro("Digite um saldo válido, tipo 1500 ou 1.500,00.", campoSaldo);
  if (campoNegativo.checked || campoSaldo.value.includes("-")) saldo = -saldo;

  // Renda: opcional
  let salario = null;
  if (campoSalario.value.trim()) {
    salario = lerValor(campoSalario.value);
    if (!(salario >= 0) || salario >= 10000000) return erro("Digite uma renda válida, tipo 3000 ou 3.000,00.", campoSalario);
  }

  // Dia do salário: opcional, de 1 a 31
  let dia = null;
  if (campoDiaSalario.value) {
    dia = Number(campoDiaSalario.value);
    const maximo = campoTipoDia.value === "util" ? 23 : 31; // nenhum mês tem mais de 23 dias úteis
    if (!Number.isInteger(dia) || dia < 1 || dia > maximo) return erro("O dia precisa ser de 1 a " + maximo + ".", campoDiaSalario);
  }

  botaoSalvarSaldo.disabled = true;
  botaoSalvarSaldo.textContent = "Salvando...";

  // upsert = "cria se não existe, atualiza se já existe"
  // base_em = agora: o saldo passa a contar a partir deste momento
  const { error } = await supabaseClient.from("perfis").upsert({
    user_id: usuario.id,
    saldo_base: saldo,
    base_em: new Date().toISOString(),
    salario: salario,
    dia_salario: dia,
    tipo_dia: campoTipoDia.value,
  }, { onConflict: "user_id" });

  botaoSalvarSaldo.disabled = false;
  botaoSalvarSaldo.textContent = primeiraVezSaldo ? "Começar" : "Salvar";

  if (error) return erro("Não deu pra salvar: " + error.message, campoSaldo);

  primeiraVezSaldo = false;
  janelaSaldo.close();
  carregarFinancas();
});

// --- 4d) Adicionar: os três modos (Lançar, Gastos fixos, Importar extrato) ---
const abasModo = document.querySelectorAll(".aba-modo");
const modos = document.querySelectorAll(".modo");
abasModo.forEach((aba) => {
  aba.addEventListener("click", () => {
    abasModo.forEach((a) => a.classList.toggle("ativa", a === aba));
    modos.forEach((m) => { m.hidden = m.dataset.modo !== aba.dataset.modo; });
  });
});

// --- 4e) Gastos fixos ---
const formFixo = document.getElementById("form-fixo");
const fixoNome = document.getElementById("fixo-nome");
const fixoValor = document.getElementById("fixo-valor");
const fixoDia = document.getElementById("fixo-dia");
const fixoCategoria = document.getElementById("fixo-categoria");
const botaoSalvarFixo = document.getElementById("botao-salvar-fixo");
const mensagemFixo = document.getElementById("mensagem-fixo");

// Opções da categoria: as mesmas do gasto, começando em "Contas da casa"
CATEGORIAS.gasto.forEach((nome) => {
  const opcao = document.createElement("option");
  opcao.value = nome;
  opcao.textContent = nome;
  if (nome === "Contas da casa") opcao.selected = true;
  fixoCategoria.appendChild(opcao);
});

async function carregarFixos() {
  const { data, error } = await supabaseClient
    .from("gastos_fixos")
    .select("id, nome, valor, dia, categoria")
    .order("dia", { ascending: true });
  if (error) {
    console.error(error);
    return;
  }
  fixos = data;

  const lista = document.getElementById("lista-fixos");
  lista.textContent = "";
  document.getElementById("vazio-fixos").hidden = fixos.length > 0;

  fixos.forEach((fixo) => {
    const li = document.createElement("li");
    li.className = "item-ultimo gasto";
    const textos = document.createElement("div");
    const titulo = document.createElement("strong");
    titulo.textContent = fixo.nome;
    const detalhe = document.createElement("span");
    detalhe.textContent = "Todo dia " + fixo.dia + " · " + fixo.categoria;
    textos.append(titulo, detalhe);

    const direita = document.createElement("div");
    direita.className = "acoes-fixo";
    const valor = document.createElement("span");
    valor.className = "valor";
    valor.textContent = formatoReal.format(fixo.valor);
    const apagar = document.createElement("button");
    apagar.type = "button";
    apagar.className = "botao-apagar";
    apagar.textContent = "×";
    apagar.setAttribute("aria-label", "Apagar " + fixo.nome);
    apagar.addEventListener("click", () => apagarFixo(fixo));
    direita.append(valor, apagar);

    li.append(textos, direita);
    lista.appendChild(li);
  });

  const total = fixos.reduce((soma, f) => soma + Number(f.valor), 0);
  const totalFixos = document.getElementById("total-fixos");
  totalFixos.hidden = fixos.length === 0;
  totalFixos.textContent = "Total por mês: " + formatoReal.format(total);
}

async function apagarFixo(fixo) {
  // confirm = a caixinha "OK / Cancelar" do navegador
  if (!(await confirmar("Apagar o gasto fixo " + fixo.nome + "?", "Ele para de aparecer todo mês. Os pagamentos já feitos continuam no extrato.", "Apagar"))) return;
  const { error } = await supabaseClient.from("gastos_fixos").delete().eq("id", fixo.id);
  if (error) {
    mensagemFixo.textContent = "Não deu pra apagar: " + error.message;
    mensagemFixo.className = "mensagem erro";
    return;
  }
  await carregarFixos();
  atualizarInicio();
}

formFixo.addEventListener("submit", async (evento) => {
  evento.preventDefault();
  const nome = fixoNome.value.trim();
  const valor = lerValor(fixoValor.value);
  const dia = Number(fixoDia.value);

  if (!nome) return;
  if (!(valor > 0) || valor >= 10000000) {
    mensagemFixo.textContent = "Digite um valor válido, tipo 120 ou 120,90.";
    mensagemFixo.className = "mensagem erro";
    return fixoValor.focus();
  }
  if (!Number.isInteger(dia) || dia < 1 || dia > 31) {
    mensagemFixo.textContent = "O dia precisa ser de 1 a 31.";
    mensagemFixo.className = "mensagem erro";
    return fixoDia.focus();
  }

  botaoSalvarFixo.disabled = true;
  botaoSalvarFixo.textContent = "Salvando...";
  const { error } = await supabaseClient.from("gastos_fixos").insert({
    nome: nome,
    valor: valor,
    dia: dia,
    categoria: fixoCategoria.value,
  });
  botaoSalvarFixo.disabled = false;
  botaoSalvarFixo.textContent = "Salvar gasto fixo";

  if (error) {
    mensagemFixo.textContent = "Não deu pra salvar: " + error.message;
    mensagemFixo.className = "mensagem erro";
    return;
  }
  mensagemFixo.textContent = nome + " salvo! Vai aparecer todo mês no Início.";
  mensagemFixo.className = "mensagem sucesso";
  fixoNome.value = "";
  fixoValor.value = "";
  fixoDia.value = "";
  fixoNome.focus();
  await carregarFixos();
  atualizarInicio();
});

// --- 4f) Importar extrato (OFX ou CSV) ---
const campoExtrato = document.getElementById("campo-extrato");
const nomeExtrato = document.getElementById("nome-extrato");
const extratoCartao = document.getElementById("extrato-cartao");
const mensagemExtrato = document.getElementById("mensagem-extrato");
const previaExtrato = document.getElementById("previa-extrato");
const listaPrevia = document.getElementById("lista-previa");
const marcarTodos = document.getElementById("marcar-todos");
const resumoPrevia = document.getElementById("resumo-previa");
const avisoSaldoExtrato = document.getElementById("aviso-saldo-extrato");
const botaoImportar = document.getElementById("botao-importar");

let textoExtrato = "";  // o conteúdo do arquivo escolhido
let itensPrevia = [];   // cada linha encontrada, com seu checkbox e categoria

// Tira acentos e deixa minúsculo: "Farmácia" -> "farmacia"
function semAcento(texto) {
  return texto.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

// Limpa a descrição que vem do banco
function limparTexto(texto) {
  return texto
    .replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 120);
}

// Valor com sinal: "-1.234,56", "R$ 20,00", "-20.5" -> número
function lerValorAssinado(texto) {
  let limpo = texto.replace(/R\$|\s/g, "");
  const negativo = /^-|^\(.*\)$|-$/.test(limpo);
  limpo = limpo.replace(/[()+-]/g, "");
  const virgula = limpo.lastIndexOf(",");
  const ponto = limpo.lastIndexOf(".");
  if (virgula > ponto) limpo = limpo.replace(/\./g, "").replace(",", "."); // 1.234,56
  else limpo = limpo.replace(/,/g, "");                                       // 1,234.56
  const numero = Number(limpo);
  if (!limpo || !Number.isFinite(numero)) return NaN;
  return negativo ? -numero : numero;
}

// Data: "25/12/2026", "25/12/26" ou "2026-12-25" -> "2026-12-25"
function lerData(texto) {
  const t = texto.trim();
  let m = t.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return m[1] + "-" + m[2] + "-" + m[3];
  m = t.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})/);
  if (m) {
    const ano = m[3].length === 2 ? "20" + m[3] : m[3];
    return ano + "-" + m[2].padStart(2, "0") + "-" + m[1].padStart(2, "0");
  }
  return "";
}

function dataValida(data) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data)) return false;
  const d = new Date(data + "T12:00:00");
  return !isNaN(d) && d.toISOString().slice(0, 10) === data && d.getFullYear() >= 2000 && d.getFullYear() <= 2100;
}

// OFX: o formato "oficial" de extrato. Cada transação fica entre <STMTTRN> e </STMTTRN>
function lerOFX(texto) {
  function campo(bloco, tag) {
    const achado = bloco.match(new RegExp("<" + tag + ">([^<\\r\\n]*)", "i"));
    return achado ? achado[1].trim() : "";
  }
  return texto.split(/<STMTTRN>/i).slice(1).map((pedaco) => {
    const bloco = pedaco.split(/<\/STMTTRN>/i)[0];
    const dt = campo(bloco, "DTPOSTED"); // vem tipo 20261223120000[-3:BRT]
    const fitid = campo(bloco, "FITID"); // o "RG" da transação no banco
    return {
      data: dt.slice(0, 4) + "-" + dt.slice(4, 6) + "-" + dt.slice(6, 8),
      valor: Number(campo(bloco, "TRNAMT").replace(",", ".")),
      descricao: limparTexto(campo(bloco, "MEMO") || campo(bloco, "NAME")),
      id: fitid ? "ofx-" + fitid : "",
    };
  });
}

// CSV: uma tabela em texto. Separa as linhas e as colunas (respeitando aspas)
function quebrarCSV(texto, separador) {
  const linhas = [];
  let linha = [];
  let celula = "";
  let dentroDeAspas = false;
  for (let i = 0; i < texto.length; i++) {
    const c = texto[i];
    if (dentroDeAspas) {
      if (c === '"' && texto[i + 1] === '"') { celula += '"'; i++; }
      else if (c === '"') dentroDeAspas = false;
      else celula += c;
    } else if (c === '"') dentroDeAspas = true;
    else if (c === separador) { linha.push(celula); celula = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && texto[i + 1] === "\n") i++;
      linha.push(celula); celula = "";
      if (linha.some((x) => x.trim())) linhas.push(linha);
      linha = [];
    } else celula += c;
  }
  linha.push(celula);
  if (linha.some((x) => x.trim())) linhas.push(linha);
  return linhas;
}

function lerCSV(texto, ehCartao) {
  const primeira = texto.split(/\r?\n/)[0];
  const contar = (ch) => primeira.split(ch).length - 1;
  const separador = contar(";") > contar(",") ? ";" : contar("\t") > contar(",") ? "\t" : ",";
  const linhas = quebrarCSV(texto, separador);
  if (linhas.length < 2) throw new Error("O CSV parece vazio.");

  // Acha as colunas pelo nome do cabeçalho
  const cabecalho = linhas[0].map((h) => semAcento(h.trim()));
  const achar = (teste) => cabecalho.findIndex(teste);
  const iData = achar((h) => h.includes("data") || h === "date");
  const iValor = achar((h) => h.includes("valor") || h === "amount" || h.includes("quantia") || h.includes("montante"));
  const iDesc = achar((h) => /descri|title|histor|lancamento|estabelecimento|memo/.test(h));
  const iId = achar((h) => h.includes("identificador") || h === "id");
  if (iData < 0 || iValor < 0) throw new Error("Não achei as colunas de data e valor nesse CSV.");

  return linhas.slice(1).map((colunas) => {
    let valor = lerValorAssinado(colunas[iValor] || "");
    // Na fatura do cartão, compra vem positiva: viramos pra negativo (= saiu)
    if (ehCartao) valor = -valor;
    return {
      data: lerData(colunas[iData] || ""),
      valor: valor,
      descricao: limparTexto(iDesc >= 0 ? colunas[iDesc] || "" : ""),
      id: iId >= 0 && colunas[iId] ? "csv-" + colunas[iId].trim() : "",
    };
  });
}

// Chuta a categoria pela descrição (a pessoa pode trocar antes de importar)
function adivinharCategoria(descricao, tipo) {
  const d = semAcento(descricao);
  if (tipo === "entrada") {
    if (/salario|folha|pagto|proventos/.test(d)) return "Salário";
    if (/pix|transf|ted|doc/.test(d)) return "Pix recebido";
    return "Outros";
  }
  const regras = [
    ["Transporte", /uber|\b99|onibus|posto|combust|shell|ipiranga|estacion|metro|passagem/],
    ["Comida", /ifood|restaur|lanch|padaria|burger|pizza|bar |acai|cafe|rappi/],
    ["Mercado", /mercado|supermerc|atacad|carrefour|assai|hortifrut|bahamas/],
    ["Farmácia", /farm|droga|raia|pacheco|araujo|pague menos/],
    ["Contas da casa", /luz|energia|cemig|internet|agua|cesama|vivo|claro|\btim\b|aluguel|condominio|gas/],
    ["Lazer", /netflix|spotify|cinema|steam|prime|disney|show|ingresso/],
    ["Roupas", /renner|riachuelo|c&a|shein|zara|hering|calcad/],
  ];
  const achou = regras.find(([, teste]) => teste.test(d));
  return achou ? achou[0] : "Outros";
}

// Lê o arquivo escolhido e monta a prévia
async function processarExtrato() {
  previaExtrato.hidden = true;
  itensPrevia = [];
  if (!textoExtrato) return;

  let linhas;
  try {
    const ehOFX = /<STMTTRN>/i.test(textoExtrato);
    linhas = ehOFX ? lerOFX(textoExtrato) : lerCSV(textoExtrato, extratoCartao.checked);
  } catch (erro) {
    mensagemExtrato.textContent = erro.message + " Tente o arquivo em OFX.";
    mensagemExtrato.className = "mensagem erro";
    return;
  }

  // Só fica o que tem data válida e valor diferente de zero
  const vistos = {};
  linhas = linhas.filter((l) => dataValida(l.data) && Number.isFinite(l.valor) && l.valor !== 0 && Math.abs(l.valor) < 10000000);
  if (linhas.length === 0) {
    mensagemExtrato.textContent = "Não achei nenhum lançamento nesse arquivo.";
    mensagemExtrato.className = "mensagem erro";
    return;
  }
  if (linhas.length > 500) {
    mensagemExtrato.textContent = "Esse arquivo tem mais de 500 lançamentos. Exporte um período menor (um mês, por exemplo).";
    mensagemExtrato.className = "mensagem erro";
    return;
  }

  mensagemExtrato.textContent = "";
  listaPrevia.textContent = "";

  linhas.forEach((l, posicao) => {
    const tipo = l.valor < 0 ? "gasto" : "entrada";
    // Sem "RG" do banco, criamos uma assinatura: data + valor + descrição (+ quantas vezes repetiu)
    let id = l.id;
    if (!id) {
      const base = "sig-" + l.data + "-" + l.valor.toFixed(2) + "-" + semAcento(l.descricao).replace(/[^a-z0-9]/g, "").slice(0, 60);
      vistos[base] = (vistos[base] || 0) + 1;
      id = base + "-" + vistos[base];
    }

    const li = document.createElement("li");
    li.className = "item-previa " + tipo;

    const marcar = document.createElement("input");
    marcar.type = "checkbox";
    marcar.id = "previa-" + posicao;
    // Na fatura do cartão, valor que "entra" é o pagamento da fatura: começa desmarcado
    marcar.checked = !(extratoCartao.checked && tipo === "entrada");
    marcar.addEventListener("change", atualizarResumoPrevia);

    const textos = document.createElement("label");
    textos.htmlFor = marcar.id;
    const titulo = document.createElement("strong");
    titulo.textContent = l.descricao || (tipo === "gasto" ? "Gasto" : "Entrada");
    const detalhe = document.createElement("span");
    const [ano, mes, dia] = l.data.split("-");
    detalhe.textContent = dia + "/" + mes + "/" + ano;
    textos.append(titulo, detalhe);

    const categoria = document.createElement("select");
    categoria.setAttribute("aria-label", "Categoria");
    CATEGORIAS[tipo].forEach((nome) => {
      const opcao = document.createElement("option");
      opcao.value = nome;
      opcao.textContent = nome;
      categoria.appendChild(opcao);
    });
    categoria.value = adivinharCategoria(l.descricao, tipo);

    const valor = document.createElement("span");
    valor.className = "valor";
    valor.textContent = (tipo === "gasto" ? "− " : "+ ") + formatoReal.format(Math.abs(l.valor));

    li.append(marcar, textos, categoria, valor);
    listaPrevia.appendChild(li);
    itensPrevia.push({ marcar, categoria, tipo, valor: Math.abs(l.valor), data: l.data, descricao: l.descricao, id: id.slice(0, 200) });
  });

  if (perfilFinanceiro) {
    const base = new Date(perfilFinanceiro.base_em).toLocaleDateString("pt-BR");
    avisoSaldoExtrato.textContent = "Lançamentos de antes de " + base + " vão pro histórico, mas não mexem no saldo atual: eles já estavam no saldo que você informou.";
  } else {
    avisoSaldoExtrato.textContent = "";
  }
  previaExtrato.hidden = false;
  atualizarResumoPrevia();
}

function atualizarResumoPrevia() {
  const marcados = itensPrevia.filter((i) => i.marcar.checked).length;
  resumoPrevia.textContent = itensPrevia.length + " encontrados · " + marcados + " marcados";
  botaoImportar.textContent = "Importar " + marcados + (marcados === 1 ? " lançamento" : " lançamentos");
  botaoImportar.disabled = marcados === 0;
  marcarTodos.checked = marcados === itensPrevia.length;
}

marcarTodos.addEventListener("change", () => {
  itensPrevia.forEach((i) => { i.marcar.checked = marcarTodos.checked; });
  atualizarResumoPrevia();
});

campoExtrato.addEventListener("change", async () => {
  const arquivo = campoExtrato.files[0];
  textoExtrato = "";
  if (!arquivo) return;
  if (arquivo.size > 2 * 1024 * 1024) {
    mensagemExtrato.textContent = "O arquivo precisa ter no máximo 2 MB.";
    mensagemExtrato.className = "mensagem erro";
    previaExtrato.hidden = true;
    return;
  }
  nomeExtrato.textContent = arquivo.name;

  // Banco brasileiro às vezes salva o arquivo num "idioma de letras" antigo (windows-1252).
  // Tentamos o normal (utf-8) e, se der errado, o antigo, pra não quebrar os acentos.
  const bytes = await arquivo.arrayBuffer();
  try {
    textoExtrato = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch (erro) {
    textoExtrato = new TextDecoder("windows-1252").decode(bytes);
  }
  textoExtrato = textoExtrato.replace(/^\uFEFF/, "");
  processarExtrato();
});

// Mudou o "é fatura de cartão": lê de novo
extratoCartao.addEventListener("change", processarExtrato);

botaoImportar.addEventListener("click", async () => {
  const linhas = itensPrevia
    .filter((i) => i.marcar.checked)
    .map((i) => ({
      tipo: i.tipo,
      valor: i.valor,
      categoria: i.categoria.value,
      descricao: i.descricao || null,
      data: i.data,
      origem: "extrato",
      id_externo: i.id,
    }));
  if (linhas.length === 0) return;

  botaoImportar.disabled = true;
  botaoImportar.textContent = "Importando...";

  // ignoreDuplicates: o que já foi importado antes é pulado, não duplica
  const { data, error } = await supabaseClient
    .from("lancamentos")
    .upsert(linhas, { onConflict: "user_id,id_externo", ignoreDuplicates: true })
    .select("id");

  if (error) {
    mensagemExtrato.textContent = "Não deu pra importar: " + error.message;
    mensagemExtrato.className = "mensagem erro";
    atualizarResumoPrevia();
    return;
  }

  const novos = data.length;
  const repetidos = linhas.length - novos;
  mensagemExtrato.textContent = novos + (novos === 1 ? " lançamento importado" : " lançamentos importados")
    + (repetidos > 0 ? " · " + repetidos + " já estavam aqui e foram pulados" : "") + ".";
  mensagemExtrato.className = "mensagem sucesso";

  // Limpa tudo pra uma próxima importação
  previaExtrato.hidden = true;
  itensPrevia = [];
  textoExtrato = "";
  campoExtrato.value = "";
  nomeExtrato.textContent = "OFX ou CSV · até 2 MB";
  carregarUltimos();
  carregarFinancas();
});

// --- 4g) Tela Extrato: gráfico, filtro por mês ou dia e a lista ---
// Cada categoria tem sempre a mesma cor, em qualquer gráfico
const CORES = {
  "Mercado": "#5B3DF5", "Comida": "#F59E0B", "Contas da casa": "#0F9E8E",
  "Transporte": "#E11D48", "Lazer": "#9B86FF", "Farmácia": "#0EA5E9",
  "Roupas": "#EC4899", "Outros": "#94A3B8",
};
const CORES_EXTRA = ["#3F25C9", "#14B8A6", "#F97316", "#A855F7", "#84CC16"];
function corDa(categoria, posicao) {
  return CORES[categoria] || CORES_EXTRA[posicao % CORES_EXTRA.length];
}

let periodo = "mes";                 // "mes" ou "dia"
let mesExtrato = hojeISO().slice(0, 7); // "2026-12"
let filtroTipo = "todos";            // "todos", "gasto" ou "entrada"
let filtroCategorias = null;         // null = todas; ou uma lista de categorias
let lancamentosExtrato = [];
const filtroDia = document.getElementById("filtro-dia");
filtroDia.value = hojeISO();

// Soma meses num "AAAA-MM": ("2026-12", 1) -> "2027-01"
function somarMes(anoMes, quantos) {
  return somarMeses(anoMes + "-01", quantos).slice(0, 7);
}

// Primeira letra maiúscula: "dezembro" -> "Dezembro"
function maiuscula(texto) {
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}

function nomeDoMes(anoMes) {
  const [ano, mes] = anoMes.split("-").map(Number);
  return maiuscula(NOMES_MES[mes - 1]) + " de " + ano;
}

// Agrupa os gastos por categoria, do maior pro menor
function gastosPorCategoria(lista) {
  const somas = {};
  lista.filter((l) => l.tipo === "gasto").forEach((l) => {
    somas[l.categoria] = (somas[l.categoria] || 0) + Number(l.valor);
  });
  return Object.entries(somas)
    .map(([categoria, valor]) => ({ categoria, valor }))
    .sort((a, b) => b.valor - a.valor);
}

// Na rosca: as 4 maiores ganham fatia; as pequenas viram uma fatia "Outros"
function juntarPequenas(categorias) {
  if (categorias.length <= 5) return categorias.map((c) => ({ ...c, grupo: [c.categoria] }));
  const grandes = categorias.slice(0, 4).map((c) => ({ ...c, grupo: [c.categoria] }));
  const pequenas = categorias.slice(4);
  grandes.push({
    categoria: "Outros",
    valor: pequenas.reduce((soma, c) => soma + c.valor, 0),
    grupo: pequenas.map((c) => c.categoria),
    juntou: pequenas.length,
  });
  return grandes;
}

async function carregarExtrato() {
  let consulta = supabaseClient
    .from("lancamentos")
    .select("id, tipo, valor, categoria, descricao, data, origem, grupo_parcela, parcela, total_parcelas")
    .order("data", { ascending: false })
    .order("criado_em", { ascending: false })
    .limit(1000);

  if (periodo === "mes") {
    consulta = consulta.gte("data", mesExtrato + "-01").lt("data", somarMes(mesExtrato, 1) + "-01");
    document.getElementById("nome-periodo").textContent = nomeDoMes(mesExtrato);
  } else {
    consulta = consulta.eq("data", filtroDia.value);
  }

  const { data, error } = await consulta;
  if (error) {
    console.error(error);
    return;
  }
  lancamentosExtrato = data;
  await calcularSaldoMeses();
  desenharExtrato();
  desenharSaldoMeses();
}

// ---- Saldo mês a mês ----
// Ideia: a gente sabe o saldo de HOJE. Pra achar o saldo no fim de um mês antigo,
// é só desfazer tudo o que aconteceu depois dele: saldo de hoje − (entradas − gastos) depois daquele mês.
let saldoMeses = []; // [{ anoMes: "2026-07", saldo: 1234.5 }, ...]

async function calcularSaldoMeses() {
  saldoMeses = [];
  if (!perfilFinanceiro) return;
  const hoje = hojeISO();
  const mesAtualISO = hoje.slice(0, 7);
  const primeiro = somarMes(mesAtualISO, -5); // 6 meses contando o atual

  const { data } = await supabaseClient
    .from("lancamentos")
    .select("tipo, valor, data")
    .gte("data", primeiro + "-01")
    .lte("data", hoje)
    .limit(5000);
  const lista = data || [];

  // Não mostra mês antes de a pessoa ter qualquer registro (nem antes do saldo informado)
  const mesBase = new Date(perfilFinanceiro.base_em).toISOString().slice(0, 7);
  const datas = lista.map((l) => l.data.slice(0, 7));
  const comeco = [mesBase, ...datas].sort()[0];

  for (let i = 0; i < 6; i++) {
    const anoMes = somarMes(primeiro, i);
    if (anoMes < comeco) continue;
    const fimDoMes = somarMes(anoMes, 1) + "-01"; // tudo com data >= isso aconteceu "depois"
    const depois = lista
      .filter((l) => l.data >= fimDoMes)
      .reduce((soma, l) => soma + (l.tipo === "entrada" ? Number(l.valor) : -Number(l.valor)), 0);
    saldoMeses.push({ anoMes, saldo: saldoAtual - depois });
  }
}

function desenharSaldoMeses() {
  const bloco = document.getElementById("bloco-saldo-meses");
  const svgEl = document.getElementById("grafico-saldo");
  const tendencia = document.getElementById("tendencia-saldo");
  svgEl.textContent = "";
  bloco.hidden = saldoMeses.length < 2; // com 1 mês só não tem linha pra desenhar
  if (bloco.hidden) return;

  const svg = "http://www.w3.org/2000/svg";
  // A largura do desenho acompanha a largura da tela (assim o texto não fica gigante nem minúsculo)
  const L = Math.max(320, Math.round(svgEl.getBoundingClientRect().width) || 640);
  const A = 230, margemX = 40, topo = 34, base = 180;
  svgEl.setAttribute("viewBox", "0 0 " + L + " " + A);
  const valores = saldoMeses.map((p) => p.saldo);
  let minimo = Math.min(...valores, 0);
  let maximo = Math.max(...valores, 0);
  if (maximo === minimo) maximo = minimo + 1;
  const x = (i) => margemX + (i * (L - 2 * margemX)) / (saldoMeses.length - 1);
  const y = (v) => base - ((v - minimo) / (maximo - minimo)) * (base - topo);
  const novo = (tag, atributos) => {
    const el = document.createElementNS(svg, tag);
    Object.entries(atributos).forEach(([k, v]) => el.setAttribute(k, v));
    svgEl.appendChild(el);
    return el;
  };

  // Linha do zero (se o saldo passou pro negativo, fica claro onde é o zero)
  if (minimo < 0) {
    novo("line", { x1: margemX - 20, x2: L - margemX + 20, y1: y(0), y2: y(0), stroke: "#F3B4C3", "stroke-dasharray": "4 4" });
  }

  // Área pintadinha embaixo da linha e a linha em si
  const pontos = saldoMeses.map((p, i) => x(i) + "," + y(p.saldo)).join(" ");
  const degrade = novo("defs", {});
  degrade.innerHTML = '<linearGradient id="area-saldo" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5B3DF5" stop-opacity="0.25"/><stop offset="1" stop-color="#5B3DF5" stop-opacity="0"/></linearGradient>';
  novo("polygon", { points: x(0) + "," + base + " " + pontos + " " + x(saldoMeses.length - 1) + "," + base, fill: "url(#area-saldo)" });
  novo("polyline", { points: pontos, fill: "none", stroke: "#5B3DF5", "stroke-width": 3, "stroke-linejoin": "round", "stroke-linecap": "round" });

  saldoMeses.forEach((p, i) => {
    const negativo = p.saldo < 0;
    const selecionado = periodo === "mes" && p.anoMes === mesExtrato;
    const grupo = document.createElementNS(svg, "g");
    grupo.classList.add("ponto-saldo");
    grupo.setAttribute("tabindex", "0");
    grupo.setAttribute("role", "button");
    svgEl.appendChild(grupo);
    const dentro = (tag, atributos, texto) => {
      const el = document.createElementNS(svg, tag);
      Object.entries(atributos).forEach(([k, v]) => el.setAttribute(k, v));
      if (texto) el.textContent = texto;
      grupo.appendChild(el);
    };
    dentro("circle", { cx: x(i), cy: y(p.saldo), r: selecionado ? 8 : 6, fill: "#FFFFFF", stroke: negativo ? "#BE123C" : "#5B3DF5", "stroke-width": selecionado ? 4 : 3 });
    // Valor em cima do ponto (curtinho: "R$ 2,3 mil")
    // (o contorno branco em volta da letra deixa o valor legível mesmo em cima da linha)
    dentro("text", { x: x(i), y: y(p.saldo) - 14, "text-anchor": "middle", "font-size": 13, "font-weight": 800, fill: negativo ? "#BE123C" : "#1E1B3A", stroke: "#FFFFFF", "stroke-width": 5, "paint-order": "stroke", "stroke-linejoin": "round" }, valorCurto(p.saldo));
    // Nome do mês embaixo
    const mes = Number(p.anoMes.slice(5));
    dentro("text", { x: x(i), y: 212, "text-anchor": "middle", "font-size": 13, "font-weight": selecionado ? 800 : 400, fill: selecionado ? "#5B3DF5" : "#5A5670" }, NOMES_MES[mes - 1].slice(0, 3));
    // Área grande e invisível pra facilitar o clique
    dentro("rect", { x: x(i) - 30, y: 0, width: 60, height: A, fill: "transparent" });
    const irPara = () => { periodo = "mes"; mesExtrato = p.anoMes; filtroCategorias = null; ativarPeriodoMes(); carregarExtrato(); };
    grupo.addEventListener("click", irPara);
    grupo.addEventListener("keydown", (e) => { if (e.key === "Enter") irPara(); });
  });

  // Subiu ou desceu, comparando o primeiro e o último mês
  const diferenca = valores[valores.length - 1] - valores[0];
  tendencia.className = "tendencia " + (diferenca >= 0 ? "subiu" : "desceu");
  tendencia.textContent = (diferenca >= 0 ? "▲ subiu " : "▼ desceu ") + formatoReal.format(Math.abs(diferenca)) + " no período";
}

// Se a janela mudar de tamanho, redesenha o gráfico na largura nova
let esperaRedesenhar = null;
window.addEventListener("resize", () => {
  clearTimeout(esperaRedesenhar);
  esperaRedesenhar = setTimeout(() => {
    if (!document.getElementById("bloco-saldo-meses").hidden) desenharSaldoMeses();
  }, 200);
});

// 2345.6 -> "R$ 2,3 mil"; 850 -> "R$ 850"
function valorCurto(valor) {
  const sinal = valor < 0 ? "-" : "";
  const v = Math.abs(valor);
  if (v >= 1000000) return sinal + "R$ " + (v / 1000000).toFixed(1).replace(".", ",") + " mi";
  if (v >= 1000) return sinal + "R$ " + (v / 1000).toFixed(1).replace(".", ",") + " mil";
  return sinal + "R$ " + Math.round(v);
}

// Deixa os botões Mês/Dia mostrando "Mês" (usado quando clica num ponto do gráfico)
function ativarPeriodoMes() {
  document.querySelectorAll(".periodo").forEach((b) => {
    const ativo = b.dataset.periodo === "mes";
    b.classList.toggle("ativo", ativo);
    b.setAttribute("aria-pressed", ativo ? "true" : "false");
  });
  document.getElementById("navegar-mes").hidden = false;
  filtroDia.hidden = true;
}

function desenharExtrato() {
  const lista = lancamentosExtrato;
  const entrou = lista.filter((l) => l.tipo === "entrada").reduce((s, l) => s + Number(l.valor), 0);
  const saiu = lista.filter((l) => l.tipo === "gasto").reduce((s, l) => s + Number(l.valor), 0);
  const resultado = entrou - saiu;
  document.getElementById("extrato-entrou").textContent = formatoReal.format(entrou);
  document.getElementById("extrato-saiu").textContent = formatoReal.format(saiu);
  const elResultado = document.getElementById("extrato-resultado");
  elResultado.textContent = (resultado > 0 ? "+ " : "") + formatoReal.format(resultado);
  elResultado.parentElement.classList.toggle("negativo", resultado < 0);

  // Embaixo do resultado: o saldo no fim daquele mês (se a gente souber)
  const doMes = periodo === "mes" && saldoMeses.find((p) => p.anoMes === mesExtrato);
  document.getElementById("saldo-fim-mes").textContent = doMes
    ? (mesExtrato === hojeISO().slice(0, 7) ? "Saldo hoje: " : "Saldo no fim do mês: ") + formatoReal.format(doMes.saldo)
    : "";

  desenharGrafico(gastosPorCategoria(lista), saiu);
  desenharListaExtrato();
}

// Desenha a rosca (computador) e as barras (celular) com os mesmos dados
function desenharGrafico(categorias, total) {
  const rosca = document.getElementById("rosca");
  const legenda = document.getElementById("legenda-rosca");
  const barras = document.getElementById("barras-extrato");
  const fala = document.getElementById("fala-extrato");
  rosca.textContent = "";
  legenda.textContent = "";
  barras.textContent = "";

  const vazio = categorias.length === 0;
  document.getElementById("grafico-extrato").hidden = vazio;
  document.getElementById("vazio-grafico").hidden = !vazio;
  fala.hidden = vazio;
  if (vazio) return;

  const fatias = juntarPequenas(categorias);
  const svg = "http://www.w3.org/2000/svg"; // desenho SVG precisa desse "endereço"

  // Cada fatia é um círculo com só um pedaço da borda pintado (stroke-dasharray)
  const raio = 80;
  const volta = 2 * Math.PI * raio; // o tamanho da borda inteira
  let andou = 0;
  fatias.forEach((f, i) => {
    const tamanho = (f.valor / total) * volta;
    const espaco = fatias.length > 1 ? 3 : 0; // um risquinho branco entre as fatias
    const circulo = document.createElementNS(svg, "circle");
    circulo.setAttribute("cx", 110);
    circulo.setAttribute("cy", 110);
    circulo.setAttribute("r", raio);
    circulo.setAttribute("fill", "none");
    circulo.setAttribute("stroke", corDa(f.categoria, i));
    circulo.setAttribute("stroke-width", 30);
    circulo.setAttribute("stroke-dasharray", Math.max(tamanho - espaco, 0.5) + " " + volta);
    circulo.setAttribute("stroke-dashoffset", -andou);
    circulo.setAttribute("transform", "rotate(-90 110 110)"); // começa no topo
    circulo.classList.add("fatia");
    circulo.addEventListener("click", () => filtrarCategoria(f));
    rosca.appendChild(circulo);
    andou += tamanho;
  });

  // Texto no meio da rosca
  [["Gasto no período", 102, 12, 400, "#5A5670"], [formatoReal.format(total), 124, 17, 800, "#1E1B3A"]].forEach(([texto, y, tam, peso, cor]) => {
    const t = document.createElementNS(svg, "text");
    t.setAttribute("x", 110);
    t.setAttribute("y", y);
    t.setAttribute("text-anchor", "middle");
    t.setAttribute("font-size", tam);
    t.setAttribute("font-weight", peso);
    t.setAttribute("fill", cor);
    t.textContent = texto;
    rosca.appendChild(t);
  });

  // Lista do lado da rosca (computador) — mostra as fatias, com "Outros" juntando as pequenas
  fatias.forEach((f, i) => {
    const li = document.createElement("li");
    li.tabIndex = 0;
    li.setAttribute("role", "button");
    const bolinha = document.createElement("span");
    bolinha.className = "bolinha";
    bolinha.style.background = corDa(f.categoria, i);
    const nome = document.createElement("span");
    nome.className = "nome";
    nome.textContent = f.categoria + (f.juntou ? " (" + f.juntou + " categorias)" : "");
    const pct = document.createElement("span");
    pct.className = "pct";
    pct.textContent = Math.round((f.valor / total) * 100) + "%";
    const valor = document.createElement("span");
    valor.className = "valor";
    valor.textContent = formatoReal.format(f.valor);
    li.append(bolinha, nome, pct, valor);
    li.addEventListener("click", () => filtrarCategoria(f));
    li.addEventListener("keydown", (e) => { if (e.key === "Enter") filtrarCategoria(f); });
    legenda.appendChild(li);
  });

  // Barras (celular) — todas as categorias, da maior pra menor
  desenharBarras(barras, categorias, total, (c) => filtrarCategoria({ categoria: c.categoria, grupo: [c.categoria] }));

  // A Finu explica o gráfico numa frase
  const maior = categorias[0];
  const pctMaior = Math.round((maior.valor / total) * 100);
  const quando = periodo === "mes" ? "em " + NOMES_MES[Number(mesExtrato.slice(5)) - 1] : "nesse dia";
  fala.textContent = "";
  const raposa = document.querySelector(".marca-menu .raposa").cloneNode(true);
  const frase = document.createElement("p");
  const destaque = document.createElement("strong");
  destaque.textContent = maior.categoria;
  frase.append(destaque, " levou " + pctMaior + "% dos seus gastos " + quando + ".");
  fala.append(raposa, frase);
}

// Barras deitadas: usadas no Extrato (celular) e no mini gráfico do Início
function desenharBarras(ul, categorias, total, aoClicar) {
  ul.textContent = "";
  const maior = categorias.length ? categorias[0].valor : 1;
  categorias.forEach((c, i) => {
    const li = document.createElement("li");
    const linha = document.createElement("div");
    linha.className = "linha-barra";
    const nome = document.createElement("span");
    nome.textContent = c.categoria;
    const valor = document.createElement("strong");
    valor.textContent = formatoReal.format(c.valor) + " · " + Math.round((c.valor / total) * 100) + "%";
    linha.append(nome, valor);
    const trilho = document.createElement("div");
    trilho.className = "trilho";
    const cheio = document.createElement("span");
    cheio.style.width = Math.max(2, (c.valor / maior) * 100) + "%";
    cheio.style.background = corDa(c.categoria, i);
    trilho.appendChild(cheio);
    li.append(linha, trilho);
    if (aoClicar) {
      li.tabIndex = 0;
      li.setAttribute("role", "button");
      li.addEventListener("click", () => aoClicar(c));
      li.addEventListener("keydown", (e) => { if (e.key === "Enter") aoClicar(c); });
    }
    ul.appendChild(li);
  });
}

// Clicou numa fatia ou barra: a lista mostra só aquela categoria
function filtrarCategoria(fatia) {
  filtroCategorias = fatia.grupo;
  filtroTipo = "gasto";
  document.getElementById("nome-filtro-categoria").textContent =
    fatia.categoria === "Outros" && fatia.grupo.length > 1 ? "Outros (" + fatia.grupo.join(", ") + ")" : fatia.categoria;
  desenharListaExtrato();
  document.getElementById("lista-extrato").scrollIntoView({ behavior: "smooth", block: "nearest" });
}

document.getElementById("limpar-categoria").addEventListener("click", () => {
  filtroCategorias = null;
  desenharListaExtrato();
});

// A lista, separada por dia: "23 de dezembro · quarta"
function desenharListaExtrato() {
  const caixa = document.getElementById("lista-extrato");
  caixa.textContent = "";
  document.querySelectorAll(".filtro-tipo").forEach((b) => b.classList.toggle("ativo", b.dataset.filtro === filtroTipo));
  document.getElementById("filtro-categoria").hidden = !filtroCategorias;

  const hoje = hojeISO();
  const lista = lancamentosExtrato.filter((l) =>
    (filtroTipo === "todos" || l.tipo === filtroTipo) &&
    (!filtroCategorias || filtroCategorias.includes(l.categoria)));
  document.getElementById("vazio-extrato").hidden = lista.length > 0;

  let diaAtual = "";
  let ul = null;
  lista.forEach((item) => {
    if (item.data !== diaAtual) {
      diaAtual = item.data;
      const [ano, mes, dia] = item.data.split("-").map(Number);
      const titulo = document.createElement("h3");
      titulo.className = "titulo-dia";
      titulo.textContent = dia + " de " + NOMES_MES[mes - 1] + " · " + maiuscula(DIAS_SEMANA[new Date(ano, mes - 1, dia).getDay()]);
      ul = document.createElement("ul");
      ul.className = "lista-ultimos";
      caixa.append(titulo, ul);
    }
    const li = document.createElement("li");
    li.className = "item-ultimo clicavel " + item.tipo;
    li.tabIndex = 0;
    li.setAttribute("role", "button");

    const textos = document.createElement("div");
    const titulo = document.createElement("strong");
    titulo.textContent = item.descricao || item.categoria;
    const detalhe = document.createElement("span");
    detalhe.textContent = item.categoria
      + (item.origem === "extrato" ? " · do extrato" : item.origem === "fixo" ? " · conta fixa" : "")
      + (item.data > hoje ? " · agendado" : "");
    textos.append(titulo, detalhe);

    const valor = document.createElement("span");
    valor.className = "valor";
    valor.textContent = (item.tipo === "gasto" ? "− " : "+ ") + formatoReal.format(item.valor);

    li.append(textos, valor);
    li.addEventListener("click", () => abrirEditar(item));
    li.addEventListener("keydown", (e) => { if (e.key === "Enter") abrirEditar(item); });
    ul.appendChild(li);
  });
}

// Botões do filtro: Mês/Dia, setinhas do mês, o dia, e Tudo/Gastos/Entradas
document.querySelectorAll(".periodo").forEach((botao) => {
  botao.addEventListener("click", () => {
    periodo = botao.dataset.periodo;
    document.querySelectorAll(".periodo").forEach((b) => {
      b.classList.toggle("ativo", b === botao);
      b.setAttribute("aria-pressed", b === botao ? "true" : "false");
    });
    document.getElementById("navegar-mes").hidden = periodo !== "mes";
    filtroDia.hidden = periodo !== "dia";
    filtroCategorias = null;
    carregarExtrato();
  });
});
document.getElementById("mes-anterior").addEventListener("click", () => { mesExtrato = somarMes(mesExtrato, -1); filtroCategorias = null; carregarExtrato(); });
document.getElementById("mes-seguinte").addEventListener("click", () => { mesExtrato = somarMes(mesExtrato, 1); filtroCategorias = null; carregarExtrato(); });
filtroDia.addEventListener("change", () => { if (filtroDia.value) { filtroCategorias = null; carregarExtrato(); } });
document.querySelectorAll(".filtro-tipo").forEach((botao) => {
  botao.addEventListener("click", () => {
    filtroTipo = botao.dataset.filtro;
    if (filtroTipo !== "gasto") filtroCategorias = null;
    desenharListaExtrato();
  });
});

// Abrir a tela Extrato carrega os dados
document.querySelector('.item-menu[data-tela="extrato"]').addEventListener("click", carregarExtrato);

// Mini gráfico do Início: as 3 categorias que mais pesaram no mês
async function desenharMiniGrafico(m) {
  const { data } = await supabaseClient
    .from("lancamentos")
    .select("tipo, valor, categoria")
    .eq("tipo", "gasto")
    .gte("data", m.inicio)
    .lt("data", m.fim);
  const categorias = gastosPorCategoria(data || []);
  const total = categorias.reduce((s, c) => s + c.valor, 0);
  document.getElementById("titulo-mini").textContent = "Onde mais pesou em " + m.nome;
  document.getElementById("vazio-mini").hidden = categorias.length > 0;
  desenharBarras(document.getElementById("lista-mini"), categorias.slice(0, 3), total || 1, null);
}

document.getElementById("ir-extrato").addEventListener("click", () => {
  periodo = "mes";
  mesExtrato = hojeISO().slice(0, 7);
  ativarPeriodoMes();
  abrirTela("extrato");
  carregarExtrato();
});

// --- 4h) Fala com a Finu: o chat com a IA ---
const mensagensFinu = document.getElementById("mensagens-finu");
const formFinu = document.getElementById("form-finu");
const campoFinu = document.getElementById("campo-finu");
const botaoEnviarFinu = document.getElementById("botao-enviar-finu");
const contadorFinu = document.getElementById("contador-finu");
const sugestoesFinu = document.getElementById("sugestoes-finu");
let LIMITE_FINU = 10; // visitante (modo demonstração) tem 3 por dia; quem tem conta, 10
let historicoFinu = [];   // a conversa, pra Finu lembrar do que já falou
let finuIniciada = false;
let finuOcupada = false;

// Coloca um balão na conversa. quem = "finu" ou "usuario"
function balao(quem, texto, extraClasse) {
  const linha = document.createElement("div");
  linha.className = "msg " + quem + (extraClasse ? " " + extraClasse : "");
  if (quem === "finu") {
    const avatar = document.querySelector(".marca-menu .raposa").cloneNode(true);
    avatar.classList.add("avatar-finu");
    linha.appendChild(avatar);
  }
  const bolha = document.createElement("div");
  bolha.className = "bolha";
  bolha.textContent = texto; // textContent: o texto da IA nunca vira código na página
  linha.appendChild(bolha);
  mensagensFinu.appendChild(linha);
  mensagensFinu.scrollTop = mensagensFinu.scrollHeight;
  return linha;
}

// Mostra "7 de 10 perguntas hoje" (lê o contador no banco)
async function atualizarContadorFinu(restantes) {
  if (restantes === undefined) {
    const { data } = await supabaseClient.from("finu_uso").select("perguntas").eq("dia", hojeISO()).maybeSingle();
    restantes = LIMITE_FINU - (data ? data.perguntas : 0);
  }
  restantes = Math.max(0, restantes);
  contadorFinu.textContent = restantes + " de " + LIMITE_FINU + " perguntas hoje";
  contadorFinu.classList.toggle("acabou", restantes === 0);
}

// Primeira vez que abre a tela: a Finu dá oi
function iniciarFinu() {
  if (finuIniciada) return;
  finuIniciada = true;
  if (usuario.is_anonymous) LIMITE_FINU = 3;
  const nome = lerPerfil(usuario).nome;
  balao("finu", "Oi" + (nome ? ", " + nome.split(" ")[0] : "") + "! Eu sou a Finu 🦊 Olho os seus gastos e te ajudo a entender pra onde o dinheiro tá indo. Pode perguntar, ou toca numa sugestão aqui embaixo.");
  atualizarContadorFinu();
}
document.querySelector('.item-menu[data-tela="ia"]').addEventListener("click", iniciarFinu);

async function perguntarFinu(pergunta) {
  pergunta = pergunta.trim();
  if (!pergunta || finuOcupada) return;
  finuOcupada = true;
  botaoEnviarFinu.disabled = true;
  sugestoesFinu.hidden = true;
  campoFinu.value = "";
  ajustarAlturaCampo();

  balao("usuario", pergunta);
  const pensando = balao("finu", "Finu tá pensando", "pensando");

  // functions.invoke chama a função "finu" no Supabase, já com o login da pessoa
  const { data, error } = await supabaseClient.functions.invoke("Finu", { // o nome igualzinho ao da função no Supabase (F maiúsculo)
    body: { pergunta: pergunta, historico: historicoFinu.slice(-6) },
  });
  pensando.remove();

  if (error) {
    // Quando a função responde com erro, a mensagem dela vem dentro de error.context
    let texto = "Não consegui falar com a Finu agora. Confere sua internet e tenta de novo.";
    let restantes;
    try {
      const corpo = await error.context.json();
      if (corpo.erro) texto = corpo.erro;
      restantes = corpo.restantes;
    } catch (e) { /* sem detalhe: fica a mensagem padrão */ }
    balao("finu", texto, "erro");
    if (restantes !== undefined) atualizarContadorFinu(restantes);
  } else {
    balao("finu", data.resposta);
    historicoFinu.push({ papel: "usuario", texto: pergunta }, { papel: "finu", texto: data.resposta });
    atualizarContadorFinu(data.restantes);
  }

  finuOcupada = false;
  botaoEnviarFinu.disabled = false;
  campoFinu.focus();
}

formFinu.addEventListener("submit", (evento) => {
  evento.preventDefault();
  perguntarFinu(campoFinu.value);
});

// Enter envia; Shift+Enter pula linha
campoFinu.addEventListener("keydown", (evento) => {
  if (evento.key === "Enter" && !evento.shiftKey) {
    evento.preventDefault();
    perguntarFinu(campoFinu.value);
  }
});

// A caixa de texto cresce conforme a pessoa escreve (até um limite)
function ajustarAlturaCampo() {
  campoFinu.style.height = "auto";
  campoFinu.style.height = Math.min(campoFinu.scrollHeight, 140) + "px";
}
campoFinu.addEventListener("input", ajustarAlturaCampo);

document.querySelectorAll(".sugestao").forEach((botao) => {
  botao.addEventListener("click", () => perguntarFinu(botao.textContent));
});

// --- 5) Recolher / fixar o menu (computador) ---
// Recolhido: fica só a faixa com os ícones.
// Mouse parado em cima por um instante: o menu "espia" (abre por cima).
// Logo depois de clicar pra recolher, ele NÃO abre de novo até o mouse sair.
let esperaEspiar = null;   // o "cronômetro" antes de abrir
let bloqueado = false;     // true logo depois de recolher

function aplicarRecolhido(recolhido) {
  document.body.classList.toggle("menu-recolhido", recolhido);
  botaoRecolher.setAttribute("aria-label", recolhido ? "Fixar menu aberto" : "Recolher menu");
  // Guarda a escolha no navegador, pra lembrar na próxima visita
  try {
    localStorage.setItem("finucia-menu-recolhido", recolhido ? "sim" : "nao");
  } catch (erro) {
    // Se o navegador não deixar guardar, tudo bem: só não lembra
  }
}

botaoRecolher.addEventListener("click", () => {
  const estaRecolhido = document.body.classList.contains("menu-recolhido");
  if (estaRecolhido) {
    // Estava recolhido: fixa aberto
    aplicarRecolhido(false);
    menu.classList.remove("espiando");
  } else {
    // Estava aberto: recolhe NA HORA, mesmo com o mouse em cima
    aplicarRecolhido(true);
    menu.classList.remove("espiando");
    bloqueado = true;
  }
});

// Mouse entrou no menu recolhido: espera um pouquinho e abre
menu.addEventListener("mouseenter", () => {
  if (!document.body.classList.contains("menu-recolhido") || bloqueado) return;
  esperaEspiar = setTimeout(() => menu.classList.add("espiando"), 250);
});

// Mouse saiu: fecha e libera pra espiar de novo da próxima vez
menu.addEventListener("mouseleave", () => {
  clearTimeout(esperaEspiar);
  menu.classList.remove("espiando");
  bloqueado = false;
});

// Ao abrir a página, lê a escolha guardada
try {
  if (localStorage.getItem("finucia-menu-recolhido") === "sim") {
    aplicarRecolhido(true);
  }
} catch (erro) {
  // Sem acesso ao localStorage: começa aberto
}

// --- 6) Menu no celular (botão de três risquinhos) ---
function abrirMenu() {
  menu.classList.add("aberto");
  fundoMenu.classList.add("visivel");
}
function fecharMenu() {
  menu.classList.remove("aberto");
  fundoMenu.classList.remove("visivel");
}
botaoMenu.addEventListener("click", abrirMenu);
fundoMenu.addEventListener("click", fecharMenu);

// --- 6b) Instalar como app (PWA) ---
const botaoInstalar = document.getElementById("botao-instalar");
let pedidoInstalacao = null; // o "convite" de instalação que o navegador entrega

// Já está aberto como app instalado? Então não mostra o botão
const jaInstalado = window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone === true;
// iPhone/iPad no navegador: lá não existe o convite, a instalação é pelo menu Compartilhar
const ehIPhone = /iphone|ipad|ipod/i.test(navigator.userAgent);

// Chrome/Edge/Android avisam quando o site pode ser instalado
window.addEventListener("beforeinstallprompt", (evento) => {
  evento.preventDefault();      // não deixa o navegador mostrar o aviso dele agora
  pedidoInstalacao = evento;    // guarda pra usar quando a pessoa clicar no nosso botão
  botaoInstalar.hidden = false;
});

if (ehIPhone && !jaInstalado) botaoInstalar.hidden = false;

botaoInstalar.addEventListener("click", async () => {
  if (pedidoInstalacao) {
    pedidoInstalacao.prompt(); // abre a janelinha de instalar do navegador
    const { outcome } = await pedidoInstalacao.userChoice;
    if (outcome === "accepted") botaoInstalar.hidden = true;
    pedidoInstalacao = null;
  } else if (ehIPhone) {
    await confirmar("Instalar no iPhone", "Toque no botão Compartilhar do navegador (o quadradinho com a setinha pra cima) e depois em \"Adicionar à Tela de Início\". A raposinha vai aparecer junto com os seus apps.", "Entendi", true);
  }
});

// Instalou? Esconde o botão
window.addEventListener("appinstalled", () => { botaoInstalar.hidden = true; });

// --- 7) Botão Sair ---
botaoSair.addEventListener("click", async () => {
  // Na demonstração, sair apaga o acesso aos dados de exemplo: avisa antes
  if (usuario && usuario.is_anonymous) {
    const sim = await confirmar("Sair da demonstração?", "Os dados de exemplo somem e não dá pra voltar pra eles. Se quiser, crie sua conta de verdade depois.", "Sair");
    if (!sim) return;
  }
  await supabaseClient.auth.signOut();
  window.location.href = "index.html";
});

// "Criar minha conta" (na faixa da demonstração): sai e abre o cadastro
document.getElementById("botao-criar-conta").addEventListener("click", async () => {
  const sim = await confirmar("Criar sua conta?", "Você sai da demonstração (os dados de exemplo somem) e vai pra tela de cadastro, começando do zero.", "Criar conta");
  if (!sim) return;
  await supabaseClient.auth.signOut();
  window.location.href = "index.html#criar";
});

// --- 8) Começa tudo: confere o login e carrega os dados ---
protegerPagina();
