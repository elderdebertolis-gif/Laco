# Laço — organizador de casamento

Aplicação web com React + Vite, API Node.js/Express e PostgreSQL, executada com Docker Compose.

## Iniciar

1. Instale e abra o Docker Desktop.
2. No terminal, entre na pasta `outputs` deste projeto e execute:

   ```sh
   docker compose up --build
   ```

3. Abra [http://localhost:5173](http://localhost:5173). A API fica em [http://localhost:3001/api/health](http://localhost:3001/api/health).

Na primeira inicialização, o banco cria apenas as tabelas e configurações neutras. Tarefas, convidados, despesas, mesas e fornecedores começam vazios. O volume `postgres_data` mantém os dados quando os contêineres são reiniciados. Para parar a aplicação, use `Ctrl+C`; depois, `docker compose down`. Para apagar também o banco, use `docker compose down -v`.

## Serviços

- `web`: frontend React/Vite em `localhost:5173`.
- `api`: API Express em `localhost:3001`.
- `db`: PostgreSQL 17, acessível apenas pela rede interna do Compose.

Para alterar a senha local do PostgreSQL, defina `POSTGRES_PASSWORD` no ambiente antes de iniciar. Em produção, configure também HTTPS, autenticação, segredos fora do arquivo Compose, backups e uma estratégia de build/servidor web apropriada.

## Funcionalidades

- Painel com contagem regressiva e visão geral.
- Agenda de tarefas, conclusão, busca e filtros.
- Lista de convidados, confirmação de presença e restrições alimentares.
- Orçamento, despesas e valores pagos.
- Mesas e distribuição de convidados confirmados.
- Cadastro e situação de fornecedores.
- Dados persistidos no PostgreSQL.

O protótipo inicializa um único espaço de planejamento compartilhado, sem login e sem nomes ou registros de demonstração.
