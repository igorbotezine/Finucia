// ===========================================================
// login.js — a lógica da tela de login
// ===========================================================

// --- 1) Pegando os elementos da tela pelo id ---
const abaEntrar = document.getElementById("aba-entrar");
const abaCriar = document.getElementById("aba-criar");
const form = document.getElementById("form-login");
const campoEmail = document.getElementById("email");
const campoSenha = document.getElementById("senha");
const botaoEnviar = document.getElementById("botao-enviar");
const mensagem = document.getElementById("mensagem");
const botaoGoogle = document.getElementById("botao-google");

// Guarda em qual aba a pessoa está: "entrar" ou "criar"
let modo = "entrar";

// --- 2) Se a pessoa já estiver logada, vai direto pro painel ---
async function verificarSessao() {
  const { data } = await supabaseClient.auth.getSession();
  if (data.session) {
    window.location.href = "painel.html";
  }
}
verificarSessao();

// --- 3) Trocar de aba ---
function trocarModo(novoModo) {
  modo = novoModo;
  abaEntrar.classList.toggle("ativa", modo === "entrar");
  abaCriar.classList.toggle("ativa", modo === "criar");
  botaoEnviar.textContent = modo === "entrar" ? "Entrar" : "Criar conta";
  mostrarMensagem("", "");
}
abaEntrar.addEventListener("click", () => trocarModo("entrar"));
abaCriar.addEventListener("click", () => trocarModo("criar"));

// Se o endereço terminar com #criar (vem do botão "Criar minha conta" da demonstração), abre a aba Criar conta
if (window.location.hash === "#criar") trocarModo("criar");

// Se veio de "Apagar minha conta", confirma que deu certo
if (window.location.hash === "#conta-apagada") {
  mostrarMensagem("Sua conta e todos os seus dados foram apagados. Valeu por usar a Finúcia!", "sucesso");
}

// --- 4) Mostrar mensagem na tela ---
// tipo: "erro" (vermelho-rosado) ou "sucesso" (verde-água)
function mostrarMensagem(texto, tipo) {
  mensagem.textContent = texto;
  mensagem.className = "mensagem " + tipo;
}

// --- 5) Traduzir os erros mais comuns do Supabase ---
function traduzirErro(erro) {
  const msg = erro.message.toLowerCase();
  if (msg.includes("invalid login credentials")) return "E-mail ou senha incorretos.";
  if (msg.includes("email not confirmed")) return "Confirme seu e-mail antes de entrar. Veja sua caixa de entrada.";
  if (msg.includes("already registered")) return "Esse e-mail já tem conta. Use a aba Entrar.";
  if (msg.includes("password")) return "A senha precisa ter pelo menos 8 caracteres, com letras e números.";
  return "Algo deu errado: " + erro.message;
}

// --- 6) Quando a pessoa clica no botão do formulário ---
form.addEventListener("submit", async (evento) => {
  // Impede a página de recarregar (comportamento padrão do form)
  evento.preventDefault();

  const email = campoEmail.value.trim();
  const senha = campoSenha.value;

  // Trava o botão enquanto espera a resposta
  botaoEnviar.disabled = true;
  botaoEnviar.textContent = "Aguarde...";

  if (modo === "entrar") {
    // ENTRAR: pergunta ao Supabase se o e-mail e a senha batem
    const { error } = await supabaseClient.auth.signInWithPassword({
      email: email,
      password: senha,
    });

    if (error) {
      mostrarMensagem(traduzirErro(error), "erro");
    } else {
      window.location.href = "painel.html";
      return;
    }
  } else {
    // CRIAR CONTA: pede ao Supabase para cadastrar a pessoa
    const { data, error } = await supabaseClient.auth.signUp({
      email: email,
      password: senha,
      options: {
        // Para onde o link do e-mail de confirmação vai levar
        emailRedirectTo: new URL("painel.html", window.location.href).href,
      },
    });

    if (error) {
      mostrarMensagem(traduzirErro(error), "erro");
    } else if (data.session) {
      // Se a confirmação por e-mail estiver desligada, já entra
      window.location.href = "painel.html";
      return;
    } else {
      mostrarMensagem("Conta criada! Enviamos um link para o seu e-mail. Clique nele para confirmar.", "sucesso");
    }
  }

  // Destrava o botão
  botaoEnviar.disabled = false;
  botaoEnviar.textContent = modo === "entrar" ? "Entrar" : "Criar conta";
});

// --- 7) Entrar com Google ---
// O Supabase abre a tela do Google. A pessoa escolhe a conta,
// o Google devolve pro Supabase, e o Supabase manda pro painel já logada.
botaoGoogle.addEventListener("click", async () => {
  botaoGoogle.disabled = true;

  const { error } = await supabaseClient.auth.signInWithOAuth({
    provider: "google",
    options: {
      // Para onde voltar depois do login (o painel, na mesma pasta)
      redirectTo: new URL("painel.html", window.location.href).href,
    },
  });

  // Se der certo, o navegador já saiu desta página.
  // Só chegamos aqui se der erro antes de sair.
  if (error) {
    mostrarMensagem("Não foi possível entrar com o Google: " + error.message, "erro");
    botaoGoogle.disabled = false;
  }
});

// --- 8) Conhecer sem cadastro (modo demonstração) ---
// O Supabase cria uma conta "anônima" (sem e-mail nem senha) só pra esta visita.
// Depois a função criar_demo() enche essa conta com dados de exemplo.
const botaoVisitante = document.getElementById("botao-visitante");

botaoVisitante.addEventListener("click", async () => {
  botaoVisitante.disabled = true;
  botaoVisitante.textContent = "Preparando a demonstração...";
  mostrarMensagem("", "");

  const { error } = await supabaseClient.auth.signInAnonymously({
    options: { data: { nome: "Visitante" } }, // o nome que aparece no "Olá,"
  });

  if (error) {
    const msg = error.message.toLowerCase();
    let texto = "Não deu pra abrir a demonstração: " + error.message;
    if (msg.includes("disabled")) texto = "O modo demonstração ainda não está ligado.";
    if (error.status === 429 || msg.includes("rate limit")) texto = "Muita gente entrou na demonstração daqui agora. Tenta de novo daqui a pouco.";
    mostrarMensagem(texto, "erro");
    botaoVisitante.disabled = false;
    botaoVisitante.textContent = "Conhecer sem cadastro";
    return;
  }

  // rpc = chama a função criar_demo() no banco, que coloca os dados de exemplo
  const { error: erroDemo } = await supabaseClient.rpc("criar_demo");
  if (erroDemo) {
    mostrarMensagem("A demonstração abriu, mas os dados de exemplo não carregaram: " + erroDemo.message, "erro");
    botaoVisitante.disabled = false;
    botaoVisitante.textContent = "Conhecer sem cadastro";
    return;
  }

  window.location.href = "painel.html";
});

