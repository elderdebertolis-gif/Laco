# Laço — organizador de casamento

Aplicação web com React + Vite, API Node.js/Express e PostgreSQL, executada com Docker Compose.

## Iniciar

1. Instale e abra o Docker Desktop.
2. No terminal, entre na pasta `outputs` deste projeto e execute:

   ```sh
   docker compose up --build
   ```

3. Abra [http://localhost:5173](http://localhost:5173). A API fica em [http://localhost:3001/api/health](http://localhost:3001/api/health).

Na primeira inicialização, o banco cria as tabelas e configurações neutras. O volume `postgres_data` mantém os dados quando os contêineres são reiniciados. Local e hospedado usam o mesmo login Supabase; sem configurar o projeto Supabase, as telas privadas ficam bloqueadas. Para parar a aplicação, use `Ctrl+C`; depois, `docker compose down`. Para apagar também o banco, use `docker compose down -v`.

## Serviços

- `web`: frontend React/Vite em `localhost:5173`, ligado apenas ao computador local.
- `api`: API Express em `localhost:3001`.
- `db`: PostgreSQL 17, acessível apenas pela rede interna do Compose.

Para testar o login local com o mesmo fluxo da hospedagem:

1. Copie `.env.example` para `.env`.
2. Preencha `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` e `AUTH_ALLOWED_EMAILS`. Crie as contas autorizadas no painel Supabase. Com `STORAGE_DRIVER=local`, deixe `SUPABASE_SECRET_KEY` vazia; o banco de casamento e os documentos continuam nos volumes Docker locais.
3. Execute `docker compose up --build -d` e abra [http://localhost:5173](http://localhost:5173).

O frontend envia as credenciais ao Supabase Auth e a API Node valida a sessão, tanto local quanto hospedada. A chave secreta só é necessária no backend quando usar o Storage privado do Supabase. O arquivo `.env` não deve ser commitado.

## Funcionalidades

- Painel com contagem regressiva e visão geral.
- Agenda de tarefas, conclusão, busca e filtros.
- Lista de convidados, confirmação de presença e restrições alimentares.
- Orçamento, despesas e valores pagos.
- Mesas e distribuição de convidados confirmados.
- Cadastro e situação de fornecedores.
- Dados persistidos no PostgreSQL.
- Acesso por e-mail/senha com validação da sessão na API e lista de contas autorizadas.
- Convites RSVP individuais continuam públicos por token aleatório, com limite de tentativas.
- Documentos em bucket privado do Supabase ou volume Docker local.

O planejamento é um único espaço compartilhado entre as contas autorizadas. Para hospedagem, consulte [DEPLOYMENT.md](DEPLOYMENT.md). Dados do banco e arquivos enviados nunca fazem parte do Git.
