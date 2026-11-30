// Configuração da ligação ao Supabase.
// Encontras estes dois valores no teu projeto Supabase:
// - SUPABASE_URL: o "Project URL", algo como https://abcdefgh.supabase.co
//   Truque: no endereço do painel (supabase.com/dashboard/project/abcdefgh) o código
//   no fim é o "abcdefgh". Também aparece em Project Settings → Data API.
//   Escreve só https://abcdefgh.supabase.co — sem barra nem nada depois.
// - SUPABASE_KEY: em Project Settings → API Keys.
//   Usa a chave "publishable" (começa por sb_publishable_…) ou, em projetos
//   mais antigos, a chave "anon public".
// Estas chaves podem ficar públicas: quem protege os dados são as regras de acesso
// do ficheiro supabase/schema.sql. NUNCA coloques aqui a chave "secret" / "service_role".

export const SUPABASE_URL = 'https://ueeoxbczhmzhphlracqb.supabase.co';
export const SUPABASE_KEY = 'sb_publishable_iXIGdKWigSmD6gOdZSKS - g_A - yo3rGg';
