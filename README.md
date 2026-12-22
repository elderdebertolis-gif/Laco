# Laço — organizador de casamento

Aplicação web com React + Vite, API Node.js/Express e PostgreSQL, executada com Docker Compose.

## Iniciar

1. Instale e abra o Docker Desktop.
2. No terminal, entre na pasta `outputs` deste projeto e execute:

   ```sh
   docker compose up --build
   ```

3. Abra [http://localhost:5173](http://localhost:5173). A API fica em [http://localhost:3001/api/health](http://localhost:3001/api/health).

Na primeira inicialização, o banco cria as tabelas e configurações neutras. O volume `postgres_data` mantém os dados quando os contêineres são reiniciados. No Docker local, o modo de teste abre o planejamento sem Supabase; as portas ficam vinculadas a `127.0.0.1` e a API só ignora a autenticação para host local quando `NODE_ENV=development` e `LOCAL_DEV_ACCESS=true`. A imagem do backend usa `NODE_ENV=production` por padrão e exige autenticação configurada. Para parar a aplicação, use `Ctrl+C`; depois, `docker compose down`. Para apagar também o banco, use `docker compose down -v`.

## Serviços

- `web`: frontend React/Vite em `localhost:5173`, ligado apenas ao computador local.
- `api`: API Express em `localhost:3001`.
- `db`: PostgreSQL 17, acessível apenas pela rede interna do Compose.

Para testar localmente, abra [http://localhost:5173](http://localhost:5173). Um aviso identifica o modo local. A hospedagem continua usando autenticação por e-mail; configure a URL e as chaves do Supabase e `AUTH_ALLOWED_EMAILS` nos serviços de hospedagem, sem habilitar as flags do modo local. A chave secreta do Supabase fica somente no backend. O arquivo `.env` não deve ser commitado.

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
