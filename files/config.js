// ===========================================================
// config.js — a "portaria" do prédio
// Aqui ficam o endereço do seu projeto no Supabase e a chave
// pública. Todos os outros arquivos usam o "supabaseClient"
// que é criado aqui embaixo.
// ===========================================================

// 1) Endereço do projeto (Project URL)
const SUPABASE_URL = "https://kcdjlhrifzlmglcnmexy.supabase.co";

// 2) Chave pública (Publishable key)
// Cole aqui a chave inteira, a que começa com "sb_publishable_"
const SUPABASE_KEY = "sb_publishable_yh72qmxYHF3XyVofGEONcw__yVWfg1K";

// 3) Cria o "cliente": o objeto que conversa com o Supabase.
// O "supabase" (com s minúsculo) vem da biblioteca que o HTML
// carrega antes deste arquivo.
const supabaseClient = supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
