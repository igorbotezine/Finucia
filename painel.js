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

// Quando escolhe uma foto: confere e mostra a prévia
campoFoto.addEventListener("change", () => {
  const arquivo = campoFoto.files[0];
  if (!arquivo) return;

  if (!arquivo.type.startsWith("image/")) {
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
    const extensao = fotoEscolhida.name.split(".").pop().toLowerCase();
    // Cada pessoa tem a sua pasta, com o id dela. Nome novo a cada envio.
    const caminho = usuario.id + "/foto-" + Date.now() + "." + extensao;

    const { error: erroEnvio } = await supabaseClient.storage
      .from("avatares")
      .upload(caminho, fotoEscolhida);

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
  if (!confirm("Apagar este lançamento? Não dá pra desfazer.")) return;
  const { error } = await supabaseClient.from("lancamentos").delete().eq("id", editando.id);
  if (error) {
    mensagemEditar.textContent = "Não deu pra apagar: " + error.message;
    mensagemEditar.className = "mensagem erro";
    return;
  }
  depoisDeMudar();
});

botaoApagarGrupo.addEventListener("click", async () => {
  if (!confirm("Apagar as " + editando.total_parcelas + " parcelas deste lançamento? Não dá pra desfazer.")) return;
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
    .select("tipo, valor, id_externo, origem")
    .gte("data", m.inicio)  // gte = maior ou igual
    .lt("data", m.fim);     // lt = menor que

  let entrou = 0;
  let saiu = 0;
  const fixosPagos = new Set();
  (doMes || []).forEach((l) => {
    if (l.tipo === "entrada") entrou += Number(l.valor);
    else saiu += Number(l.valor);
    if (l.origem === "fixo" && l.id_externo) fixosPagos.add(l.id_externo);
  });
  document.getElementById("total-entrou").textContent = formatoReal.format(entrou);
  document.getElementById("total-saiu").textContent = formatoReal.format(saiu);

  desenharContaMes(m);
  desenharFixosDoMes(m, fixosPagos);
  await desenharParcelasFuturas();
}

// Cartões "Parcelas a pagar" e "Parcelas a receber": o que ainda vem pela frente
async function desenharParcelasFuturas() {
  const { data: futuras } = await supabaseClient
    .from("lancamentos")
    .select("tipo, valor, data, grupo_parcela")
    .not("grupo_parcela", "is", null) // só o que é parcelado
    .gt("data", hojeISO())            // gt = depois de hoje
    .order("data", { ascending: true });

  ["gasto", "entrada"].forEach((tipo) => {
    const lista = (futuras || []).filter((p) => p.tipo === tipo);
    const total = lista.reduce((soma, p) => soma + Number(p.valor), 0);
    const grupos = new Set(lista.map((p) => p.grupo_parcela)).size;
    const sufixo = tipo === "gasto" ? "pagar" : "receber";

    document.getElementById("total-a-" + sufixo).textContent = formatoReal.format(total);
    const detalhe = document.getElementById("detalhe-a-" + sufixo);
    if (lista.length === 0) {
      detalhe.textContent = "Nenhuma parcela pela frente";
      return;
    }
    const [ano, mes, dia] = lista[0].data.split("-");
    detalhe.textContent = lista.length + (lista.length === 1 ? " parcela" : " parcelas")
      + (grupos > 1 ? " de " + grupos + " lançamentos" : "")
      + " · próxima em " + dia + "/" + mes + "/" + ano;
  });
}

// "Renda − fixos = sobra", com uma barrinha
function desenharContaMes(m) {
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

  if (salario === null) {
    linha("Gastos fixos por mês", formatoReal.format(totalFixos), "gasto");
    const p = document.createElement("p");
    p.className = "vazio";
    p.textContent = "Me conta sua renda em \"Ajustar saldo\" que eu mostro quanto sobra depois das contas fixas.";
    caixa.appendChild(p);
    return;
  }

  const sobra = salario - totalFixos;
  linha("Renda do mês", formatoReal.format(salario), "entrada");
  linha("− Gastos fixos", formatoReal.format(totalFixos), "gasto");
  linha("= Sobra pra viver", formatoReal.format(sobra), "total" + (sobra < 0 ? " negativo" : ""));

  // Barrinha: quanto da renda já vai embora com os fixos
  const porcento = salario > 0 ? Math.min(100, Math.round((totalFixos / salario) * 100)) : 0;
  const barra = document.createElement("div");
  barra.className = "barra";
  const preenchido = document.createElement("span");
  preenchido.style.width = porcento + "%";
  barra.appendChild(preenchido);
  const legenda = document.createElement("p");
  legenda.className = "dica";
  legenda.textContent = "As contas fixas levam " + porcento + "% da sua renda.";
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
  if (!confirm('Desmarcar "' + fixo.nome + '" como pago? O gasto lançado é apagado e o saldo volta.')) return;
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
  if (!confirm('Apagar o gasto fixo "' + fixo.nome + '"? Os pagamentos já feitos continuam no extrato.')) return;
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

// --- 7) Botão Sair ---
botaoSair.addEventListener("click", async () => {
  await supabaseClient.auth.signOut();
  window.location.href = "index.html";
});

// --- 8) Começa tudo: confere o login e carrega os dados ---
protegerPagina();
