# Preparar a hospedagem

O repositório está preparado para Cloudflare Pages (React/Vite), Render (API Node.js) e Supabase (PostgreSQL, autenticação e arquivos). Este guia não publica nada e não migra os dados que estão no Docker local.

O Docker Compose local usa o mesmo login Supabase que a hospedagem e publica as portas somente em `127.0.0.1`. Para testar o login local, copie `.env.example` para `.env` e configure `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` e `AUTH_ALLOWED_EMAILS`. Com `STORAGE_DRIVER=local`, o PostgreSQL e os documentos continuam nos volumes Docker; a chave secreta do Supabase não é necessária. O Compose recria os contêineres com `docker compose up --build -d` após preencher `.env`.

## 1. Criar e proteger o projeto Supabase

1. Crie um projeto Supabase e guarde a URL, a chave pública e a chave secreta.
2. Em Auth, deixe o cadastro público e o acesso anônimo desativados. Crie somente as contas do casal, confirme os e-mails e habilite MFA quando possível.
3. Crie um bucket de Storage chamado `wedding-documents`, marcado como **Private**, com limite de 8 MB e estes tipos: PDF, JPEG, PNG, WebP e DOCX.
4. Configure `AUTH_ALLOWED_EMAILS` no backend com os e-mails autorizados, separados por vírgula. O backend rejeita qualquer conta fora dessa lista.

O navegador recebe somente a chave pública. `SUPABASE_SECRET_KEY` e `DATABASE_URL` ficam no backend como segredos. O backend também habilita RLS e remove permissões de acesso às tabelas do casamento para os papéis públicos do Data API.

## 2. Publicar a API no Render

- Conecte o repositório GitHub e selecione Docker com diretório `backend`.
- Health check: `/api/health`.
- Configure as variáveis no serviço, sem incluí-las no Git:

| Variável | Valor |
|---|---|
| `DATABASE_URL` | String de conexão PostgreSQL fornecida pelo Supabase |
| `SUPABASE_URL` | URL do projeto Supabase |
| `SUPABASE_PUBLISHABLE_KEY` | Chave pública do Supabase |
| `SUPABASE_SECRET_KEY` | Chave secreta do Supabase, somente no backend |
| `AUTH_ALLOWED_EMAILS` | E-mails das contas autorizadas, separados por vírgula |
| `CORS_ORIGINS` | Origem exata do site, por exemplo `https://laco.pages.dev` |
| `STORAGE_DRIVER` | `supabase` |
| `SUPABASE_STORAGE_BUCKET` | `wedding-documents` |
| `TRUST_PROXY` | `1` |

O Render injeta `PORT`. O plano gratuito pode dormir quando fica sem acessos, então a primeira chamada após uma pausa demora mais.

## 3. Publicar o frontend no Cloudflare Pages

- Diretório raiz: raiz do repositório.
- Comando de build: `npm ci && npm run build`.
- Diretório de saída: `dist`.
- Configure estas variáveis de build:
  - `VITE_API_URL`: URL pública da API do Render, sem `/api` no final.
  - `VITE_SUPABASE_URL`: URL do projeto Supabase.
  - `VITE_SUPABASE_PUBLISHABLE_KEY`: chave pública do Supabase.

Depois de receber a URL `*.pages.dev`, use exatamente essa origem em `CORS_ORIGINS` no Render. Não coloque a chave secreta ou a string do banco em variáveis `VITE_`.
O arquivo `public/_headers` restringe scripts e conexões aos serviços usados. Se publicar a API em domínio próprio, inclua a origem em `connect-src` da política de conteúdo e em `CORS_ORIGINS`.

## 4. Levar os dados locais

Os dados atuais ficam no volume Docker e não foram enviados ao Git ou a qualquer serviço externo. Antes da hospedagem, faça uma cópia de segurança do PostgreSQL. Se houver documentos locais, configure as variáveis privadas do Supabase e execute `npm run migrate:documents` no contêiner da API para copiá-los ao bucket privado. Depois, faça a migração do PostgreSQL preservando as tabelas e registros existentes.

Essa transferência envia contatos de convidados, fornecedores, orçamento e documentos para o projeto Supabase escolhido. Ela deve ser feita somente depois de confirmar o projeto de destino e a migração dos dados. Não remova o volume Docker nem a cópia local até verificar a restauração no banco hospedado.

## Proteções implementadas

- Todas as rotas de planejamento exigem uma sessão válida e um e-mail permitido.
- A tela não oferece cadastro público; os usuários são criados no painel do Supabase.
- O endpoint público RSVP só expõe os campos necessários para aquele convite e é limitado por IP.
- CORS permite somente as origens definidas; a API também limita tentativas e aplica cabeçalhos de segurança.
- Documentos usam um bucket privado, são baixados pela API autenticada e passam por limite de tamanho e verificação do tipo real do arquivo.
- O Compose local vincula as portas apenas ao computador local.
- Cloudflare Pages aplica cabeçalhos de proteção definidos em `public/_headers`.
