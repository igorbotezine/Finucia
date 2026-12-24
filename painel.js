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

  // Primeira vez sem nome: pergunta como a gente vai chamar a pessoa
  if (!lerPerfil(usuario).nome) {
    primeiroAcesso = true;
    abrirJanelaPerfil();
  }
}
protegerPagina();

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

// --- 4b) Tela Adicionar: escolher entre Gasto e Entrada ---
const botoesTipo = document.querySelectorAll(".tipo");
const notaAdicionar = document.getElementById("nota-adicionar");

botoesTipo.forEach((botao) => {
  botao.addEventListener("click", () => {
    const tipo = botao.dataset.tipo;
    botoesTipo.forEach((b) => {
      const ativo = b.dataset.tipo === tipo;
      b.classList.toggle("ativo", ativo);
      b.setAttribute("aria-pressed", ativo ? "true" : "false");
    });
    notaAdicionar.textContent = tipo === "gasto"
      ? "Registre um gasto: valor, categoria e descrição."
      : "Registre um dinheiro que entrou: salário, um extra, um Pix que você recebeu.";
  });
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