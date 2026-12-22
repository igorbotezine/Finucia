// ===========================================================
// painel.js — o "segurança" da página do painel
// Só deixa ficar quem está logado. Quem não está, volta pro login.
// ===========================================================

const emailUsuario = document.getElementById("email-usuario");
const botaoSair = document.getElementById("botao-sair");

// --- 1) Confere se tem alguém logado ---
async function protegerPagina() {
  const { data } = await supabaseClient.auth.getSession();

  if (!data.session) {
    // Ninguém logado: manda de volta pro login
    window.location.href = "index.html";
    return;
  }

  // Tem alguém logado: mostra o e-mail e revela a página
  emailUsuario.textContent = data.session.user.email;
  document.body.classList.remove("carregando");
}
protegerPagina();

// --- 2) Botão Sair ---
botaoSair.addEventListener("click", async () => {
  await supabaseClient.auth.signOut();
  window.location.href = "index.html";
});
