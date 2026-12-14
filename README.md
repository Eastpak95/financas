# Finanças

Aplicação de finanças pessoais que funciona no telemóvel (instalável no ecrã principal) e no computador.
Os dados ficam numa base de dados **tua**, no Supabase. O site fica alojado de graça no GitHub Pages.

**O que já faz:** contas e carteiras com saldos, receitas, despesas e transferências entre contas, categorias,
movimentos fixos (renda, salário, subscrições) que aparecem para confirmar quando chega a data,
gráficos mensais, pesquisa e filtros, exportação para CSV e **despesas partilhadas** (tipo Splitwise).

## Despesas partilhadas

1. Em **Partilhado → Adicionar pessoa**, escreve o email com que a outra pessoa criou conta nesta aplicação.
   Ela vê o pedido na página Partilhado dela e carrega em **Aceitar**.
2. Ao registar uma despesa, toca em **Dividir esta despesa**, escolhe a pessoa e diz quanto ela paga:
   **por percentagem** (ex.: 50%) ou **por valor** (ex.: 25,00 €). Podes mudar entre os dois a qualquer momento.
3. A conta de onde pagaste desce pelo valor total, mas nos teus gráficos só conta a tua parte.
4. A página **Partilhado** mostra quem deve quanto a quem. Quando pagas o que deves, usa **Acertar contas**,
   escolhe a conta de onde sai o dinheiro e dá-lhe categoria, entidade e nota. **É esse pagamento que conta
   como despesa tua**, nesse dia e com essa categoria. O que recebes de volta não conta como receita.

Só quem registou uma despesa dividida a pode alterar ou apagar. A outra pessoa vê-a, mas não a muda.

### Pessoas de fora (sem conta na aplicação)

Para dividir uma despesa com amigos que não usam a aplicação (por exemplo um jantar que pagaste por todos):

1. Ao registar a despesa, toca em **Dividir esta despesa** e acrescenta as pessoas e a parte de cada uma
   (ou **Partes iguais**). Nos teus gráficos conta só a tua parte; a conta com que pagaste desce o total.
2. Em **Partilhado → Pessoas de fora** vês quanto te deve cada pessoa.
3. Quando te pagarem, toca em **Recebi** e escolhe a conta onde entrou o dinheiro (pode ser outra, por exemplo
   pagaste com o cartão refeição e recebes na conta principal). Não conta como receita.
4. Na importação de extratos, o MB WAY de um amigo pode ser marcado como "Esta pessoa pagou-me a parte dela"
   (escreve o nome dele na entidade). Fica numa regra para as próximas vezes.

Estas pessoas são entidades tuas: só tu as vês. Também funciona ao contrário ("Paguei").

Os **movimentos fixos** também se podem dividir (botão **Dividir este fixo**): com alguém da casa em percentagem
(por exemplo a renda a meias) e com pessoas de fora em valor (por exemplo o Spotify). A divisão é criada sempre
que confirmas o fixo; se o valor desse mês for diferente, as partes ajustam-se na mesma proporção.

## Entidades

Cada movimento pode ter uma **entidade**: onde compraste ou de quem recebeste (Continente, Pingo Doce, a tua
entidade patronal…). É diferente da categoria: o Continente e o Pingo Doce podem ser ambos "Supermercado".

- Ao registar um movimento, escreve a entidade. A aplicação sugere as que já existem e, se a entidade tiver uma
  categoria habitual, escolhe-a sozinha. Maiúsculas e minúsculas não contam: "continente" é o mesmo que "Continente".
- Na importação de extratos, o nome que dás a cada movimento é a entidade, e a regra fica ligada a ela.
- A página **Entidades** mostra, por ano, quanto gastaste (ou recebeste) em cada uma, o número de movimentos e a
  média. Podes filtrar por categoria, por exemplo só Supermercado para comparar Continente e Pingo Doce.
- Tocando numa entidade, podes mudar o nome, a categoria habitual, **juntá-la a outra** (por exemplo
  "Continente Bom Dia" com "Continente") ou apagá-la. Ao juntar, os movimentos, fixos e regras passam para a outra.

## Lista de compras

O separador **Compras** tem uma lista partilhada com as pessoas da casa (as que estão ligadas a ti em Partilhado).

- Escreve o artigo (e, se quiseres, a quantidade) e carrega em Enter. A secção do supermercado é sugerida
  sozinha (frutas e legumes, laticínios, mercearia…) e podes mudá-la tocando no artigo.
- No supermercado, cada um vai marcando o que apanha: os checks aparecem logo no telemóvel dos outros, com
  o nome de quem apanhou, e o artigo passa para "No carrinho".
- No fim, **Limpar os comprados** tira-os da lista; ficam como sugestões rápidas para a próxima vez.
  **Registar a despesa** abre um movimento novo já com a categoria Supermercado.
- Podes ter várias listas (por exemplo Supermercado e Farmácia). Só quem criou uma lista a pode apagar.

## Movimentos e estatísticas

- **Movimentos** aparece em tabela (data, descrição, categoria, conta, valor), com ordenação por data ou valor.
  Os movimentos **por classificar** (sem categoria ou sem entidade) ficam assinalados a amarelo, com o que falta.
  Filtros: período (mês, ano ou tudo), tipo, estado, conta, categoria, entidade, valor mínimo e pesquisa
  (também no texto original do banco). Podes **selecionar vários** e dar-lhes a mesma categoria e entidade de uma vez.
- **Estatísticas**, para um período e conta à escolha, comparando com o período anterior de igual duração:
  receitas, despesas, poupança e taxa de poupança, despesa média por mês e peso dos fixos; receitas e despesas
  por mês; património no fim de cada mês (investimentos pelo valor); despesas por categoria com variação;
  mapa categorias × meses; entidades onde mais gastas; despesa por dia da semana; maiores despesas.

## Investimentos e aforro

1. Cria uma conta do tipo **Investimento** para cada sítio onde tens dinheiro investido (XTB, Certificados de
   Aforro…). No **saldo inicial** põe o dinheiro que lá puseste até hoje (não o valor atual).
2. Os **reforços** registam-se como **transferências** da conta do banco para a conta de investimento (botão
   **Reforçar**), e os levantamentos como transferências no sentido contrário. Não contam como despesa.
   Na importação de extratos, escolhe "Para XTB" (ou "De XTB") em vez de uma categoria: fica numa regra e,
   da próxima vez, os reforços já vêm reconhecidos.
3. No fim de cada mês, **regista o valor** global da conta (o que a plataforma mostra). A aplicação calcula:
   - **Capital investido** nessa data (saldo inicial + reforços − levantamentos);
   - **Ganho ou perda** = valor − capital investido, em euros e em %;
   - **Variação do mês** = diferença entre dois valores seguidos, já sem os reforços feitos entretanto.
4. No Resumo, o saldo total usa o valor dos investimentos (o último valor registado mais os reforços feitos
   depois). Quando falta o valor do fim do mês passado, aparece um aviso.

## Importar extratos do banco

1. Exporta os movimentos do homebanking em **Excel** (sem abrir nem gravar o ficheiro antes).
2. Em **Movimentos → Importar extrato**, escolhe a conta e o ficheiro. A aplicação reconhece o banco pelo ficheiro.
3. Revês a lista antes de gravar:
   - **Novos:** dás um nome e uma categoria (e, se quiseres, divides com alguém). Fica guardada uma **regra**
     do tipo "quando a descrição contém FARMACIA SANTA CRUZ, chamar Farmácia, categoria Saúde".
     Podes escolher "Ignorar sempre", por exemplo para transferências entre as tuas contas.
   - **Reconhecidos:** já vêm preenchidos pelas tuas regras.
   - **Já importados:** ficam de fora automaticamente, por isso podes importar o mesmo período várias vezes.
4. A aplicação compara o saldo final do extrato com o saldo da conta e, se quiseres, acerta o saldo inicial.

Os **modelos de cada banco** fazem parte da aplicação (ficheiro `bancos.js`) e servem para todos os
utilizadores. As **regras de nomes** são de cada pessoa e só ela as vê. Podes vê-las e alterá-las em **Contas**.
Para acrescentar outro banco, basta um ficheiro de exemplo desse banco.

---

## Instalação — cerca de 20 minutos, só uma vez

### 1. Criar a base de dados no Supabase

1. Vai a <https://supabase.com>, cria uma conta (podes entrar com o GitHub) e carrega em **New project**.
   - Nome: `financas`. Região: **West EU (Ireland)** ou **Central EU (Frankfurt)**.
   - Escolhe uma palavra-passe forte para a base de dados e guarda-a (não vai ser precisa no dia a dia).
2. Quando o projeto estiver pronto, abre **SQL Editor** → **New query**, cola o conteúdo todo do ficheiro
   [`supabase/schema.sql`](supabase/schema.sql) e carrega em **Run**. Deve aparecer "Success".
3. Copia dois valores:
   - **Project URL:** olha para o endereço do painel no browser, que é algo como
     `supabase.com/dashboard/project/abcdefghijklmnop`. O teu Project URL é
     `https://abcdefghijklmnop.supabase.co`. Também aparece em **Project Settings → Data API**.
   - **Chave publishable:** em **Project Settings → API Keys**, a que começa por `sb_publishable_…`.
     Em projetos antigos chama-se **anon public**.
4. Abre o ficheiro `config.js` e cola os dois valores nos sítios indicados.

> A chave publishable pode ser pública: são as regras do `schema.sql` que garantem que cada pessoa
> só vê os seus dados. **Nunca** coloques a chave `secret` / `service_role` no `config.js`.

### 2. Publicar o site no GitHub Pages

1. No GitHub, cria um repositório novo, por exemplo `financas`. Tem de ser **Public**, porque o GitHub Pages
   gratuito só funciona com repositórios públicos. O código fica visível, mas os teus dados não, porque estão no Supabase.
2. Na página do repositório: **Add file → Upload files**, arrasta **todos os ficheiros e pastas** desta pasta
   (incluindo `icons/`, `supabase/` e o ficheiro `.nojekyll`) e carrega em **Commit changes**.
3. **Settings → Pages** → em *Source* escolhe **Deploy from a branch**, branch **main**, pasta **/ (root)** → **Save**.
4. Ao fim de 1–2 minutos o site fica em `https://O-TEU-UTILIZADOR.github.io/financas/`.

### 3. Ligar o site ao Supabase (para os emails de confirmação)

No Supabase, em **Authentication → URL Configuration**:
- **Site URL:** `https://O-TEU-UTILIZADOR.github.io/financas/`
- **Redirect URLs:** acrescenta o mesmo endereço.

Assim, os links dos emails de confirmação e de recuperação da palavra-passe levam-te de volta à aplicação.

> **Importante:** o servidor de email incluído no Supabase envia muito poucos emails por hora e pode
> recusar endereços que não pertençam à tua equipa no Supabase. Para começar, desliga **Confirm email** em
> **Authentication → Sign In / Providers → Email**. Mais tarde podemos configurar um serviço de email próprio.

### 4. Começar a usar

1. Abre o endereço do site, carrega em **Criar conta** e confirma o email.
2. Cria a primeira conta (por exemplo, a conta à ordem com o saldo de hoje). As categorias base são criadas automaticamente.
3. **No telemóvel:**
   - **iPhone:** abre o site no Safari → Partilhar → **Adicionar ao ecrã principal**.
   - **Android:** abre no Chrome → menu ⋮ → **Instalar aplicação**.

---

## Atualizar a aplicação

**Para a versão 18 (dividir por valor, pagamentos com categoria, aspeto pêssego):** volta a correr o
`supabase/schema.sql` no SQL Editor do Supabase (não apaga nada; acrescenta a divisão por valor nos fixos).
No GitHub carrega `app.js`, `styles.css`, `index.html`, `manifest.webmanifest`, `sw.js`, `README.md` e
`supabase/schema.sql`.
Os pagamentos que já tinhas feito no Partilhado aparecem em Movimentos como "por classificar": dá-lhes categoria.

**Para a versão 17 (criar e apagar categorias):** não há nada a mudar no Supabase. No GitHub carrega `app.js`,
`styles.css`, `sw.js` e `README.md`. Podes criar uma categoria nova no próprio formulário (botão “+ Nova” ou
“+ Nova categoria…” nas listas de escolha). Ao apagar uma categoria em uso, escolhes para onde passam os movimentos,
fixos, regras de importação e entidades que a usavam.

**Para a versão 16 (novas frequências nos fixos):** volta a correr o `supabase/schema.sql` no SQL Editor do
Supabase (não apaga nada; passa a aceitar Quinzenal, Trimestral e Semestral). No GitHub carrega `app.js`, `sw.js`,
`README.md` e `supabase/schema.sql`.

**Para a versão 15 (fixos divididos):** volta a correr o `supabase/schema.sql` no SQL Editor do Supabase (não
apaga nada; corrige também o erro ao gravar movimentos fixos). No GitHub carrega `app.js`, `sw.js`, `README.md`
e `supabase/schema.sql`.

**Para a versão 14 (lista de compras):** volta a correr o `supabase/schema.sql` no SQL Editor do Supabase (não
apaga nada). No GitHub carrega `app.js`, `styles.css`, `sw.js`, `README.md` e `supabase/schema.sql`.

**Para a versão 13 (pessoas de fora):** volta a correr o `supabase/schema.sql` no SQL Editor do Supabase (não
apaga nada). No GitHub carrega `app.js`, `styles.css`, `sw.js`, `README.md` e `supabase/schema.sql`.

**Para a versão 12 (tabela, estatísticas, filtros):** não há nada a mudar no Supabase. No GitHub carrega
`app.js`, `styles.css`, `sw.js` e `README.md`.

**Para a versão 11 (investimentos):** volta a correr o `supabase/schema.sql` no SQL Editor do Supabase (não
apaga nada). No GitHub carrega `app.js`, `styles.css`, `sw.js`, `README.md` e `supabase/schema.sql`.

**Para a versão 10 (entidades):** volta a correr o `supabase/schema.sql` no SQL Editor do Supabase. Não apaga nada
e converte os nomes que já deste nas regras de importação em entidades, ligando-lhes os movimentos já importados.
No GitHub carrega `app.js`, `styles.css`, `sw.js`, `README.md` e `supabase/schema.sql`.

**Para a versão 9 (importar extratos):** volta a correr o `supabase/schema.sql` no SQL Editor do Supabase
(acrescenta as regras de importação e não apaga nada). No GitHub carrega os ficheiros novos e alterados:
`bancos.js` (novo), `app.js`, `styles.css`, `sw.js`, `README.md` e `supabase/schema.sql`.

**Para a versão 8 (despesas partilhadas):** volta a correr o ficheiro `supabase/schema.sql` no SQL Editor do
Supabase. Acrescenta as tabelas da partilha e não apaga nada. Depois carrega no GitHub todos os ficheiros
**exceto o `config.js`**. Sem este passo, a aplicação funciona na mesma, mas a página Partilhado pede-te para
atualizar a base de dados.

**Para a versão 3 (novo design):** volta a correr o ficheiro `supabase/schema.sql` no SQL Editor do Supabase.
Isto acrescenta a coluna dos ícones das categorias e não apaga nada. Depois, carrega no GitHub todos os
ficheiros **exceto o `config.js`**, para manteres o teu.


Quando mudarmos o código, substitui os ficheiros no GitHub (Upload files outra vez) e sobe a versão
em `sw.js` (`financas-v1` → `financas-v2`), para os telemóveis receberem a versão nova.

## Estrutura

| Ficheiro | Para que serve |
| --- | --- |
| `index.html`, `styles.css`, `app.js` | A aplicação |
| `config.js` | Endereço e chave do teu Supabase |
| `bancos.js` | Modelos de importação de cada banco (iguais para todos) |
| `supabase/schema.sql` | Tabelas, regras de acesso e funções da base de dados (incluindo a partilha) |
| `manifest.webmanifest`, `sw.js`, `icons/` | O que a torna instalável no telemóvel |

Os valores são guardados em cêntimos (números inteiros), para não haver erros de arredondamento.

## Próximos passos planeados

- Despesas partilhadas a mais de duas pessoas (grupos) e divisão de movimentos fixos
- Lista de compras partilhada
- Tarefas da casa
