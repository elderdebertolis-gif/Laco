# Preparar a hospedagem

Para hospedar frontend, API, PostgreSQL e documentos no mesmo servidor Oracle, siga [ORACLE.md](ORACLE.md). O armazenamento local em volume Docker é suportado em produção.

A aplicação usa React/Vite, API Node.js e PostgreSQL. O login é próprio do app e não depende de Supabase Auth nem de outro projeto de autenticação. Nenhuma publicação ou migração dos dados locais foi feita.

## Contas e sessões

- No Docker local, a primeira conta pode ser criada uma única vez pelo endereço localhost.
- Em produção, a conta inicial padrão é `elder.debertolis@gmail.com`, com perfil `admin`. Configure `INITIAL_ADMIN_PASSWORD` como segredo antes do primeiro início de um banco vazio; a senha não fica na seed nem no repositório. Você pode substituir o e-mail com `INITIAL_ADMIN_EMAIL`. Remova a senha do ambiente após a criação.
- Senhas usam scrypt. Sessões são tokens aleatórios guardados como hash no PostgreSQL, expiram após sete dias por padrão e são revogadas no logout.
- Não há cadastro público. Para adicionar uma conta depois, execute `npm run user:create` em um terminal interativo dentro do contêiner da API.
- Os perfis iniciais são Administrador, Organizador e Visualizador. A seção “Usuários e perfis” permite gerenciar contas e permissões por área para quem tiver a permissão de gestão de acesso.
- A migração cria os perfis iniciais uma única vez e preserva as contas existentes. Perfis vinculados a contas não podem ser excluídos.
- Para usar as mesmas credenciais nos dois ambientes, crie o mesmo e-mail e senha em cada banco. Os dados do casamento continuam em cada banco até você migrá-los.

## API Node

Hospede a pasta `backend` como Docker e configure:

| Variável | Uso |
|---|---|
| `DATABASE_URL` | PostgreSQL persistente do ambiente hospedado |
| `INITIAL_ADMIN_EMAIL` | E-mail da primeira conta; necessário no primeiro início do banco |
| `INITIAL_ADMIN_PASSWORD` | Senha inicial; remova depois da criação |
| `CORS_ORIGINS` | Origem HTTPS exata do frontend |
| `TRUST_PROXY` | `1` quando o host estiver atrás de proxy |
| `STORAGE_DRIVER` | `local` com volume persistente na VM, ou `supabase` com Storage privado |
| `SUPABASE_URL` | URL do projeto, somente para Storage de documentos |
| `SUPABASE_SECRET_KEY` | Chave secreta, somente no backend e somente para Storage |
| `SUPABASE_STORAGE_BUCKET` | Bucket privado, `wedding-documents` |

O login não precisa de Supabase. Na Oracle, os documentos ficam em um volume Docker persistente. Em um host com disco efêmero, configure um armazenamento privado persistente antes de guardar contratos e comprovantes.

## Frontend

No Cloudflare Pages, use a raiz do repositório, `npm ci && npm run build` e diretório de saída `dist`. Configure somente `VITE_API_URL`, com a URL pública da API e sem `/api` no final. O arquivo `public/_headers` aplica cabeçalhos de proteção; se usar domínio próprio para a API, ajuste também `connect-src` nesse arquivo.

## Dados locais

O PostgreSQL e os documentos locais permanecem nos volumes Docker e não são enviados ao Git. Antes da migração, faça backup do PostgreSQL e confirme o destino. A migração transfere dados de convidados, fornecedores, orçamento e documentos; não execute antes de escolher e autorizar o banco de destino.

## Proteções

- Planejamento e documentos exigem sessão válida.
- Limite de tentativas de login e RSVP, CORS por origem exata e cabeçalhos de segurança.
- Sem cadastro público; a criação inicial local é limitada a localhost e ocorre apenas quando ainda não há contas.
- As portas do Compose local ficam limitadas ao próprio computador.
