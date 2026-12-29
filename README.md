# Laço — organizador de casamento

Aplicação web com React + Vite, API Node.js/Express e PostgreSQL, executada com Docker Compose. O login é implementado no app e não precisa de projeto Supabase.

## Iniciar localmente

1. Execute `docker compose up --build -d`.
2. Abra [http://localhost:5173](http://localhost:5173).
3. No primeiro acesso local, crie a conta de vocês. Essa tela aparece uma única vez, só pelo endereço local. Use uma senha com pelo menos 12 caracteres.

Depois da criação, a tela passa a ser de login normal. A senha é armazenada como hash scrypt no PostgreSQL; sessões aleatórias ficam no banco como hashes e expiram após sete dias por padrão.

Para cadastrar uma segunda pessoa, execute `docker compose exec api npm run user:create`; o terminal oculta a senha enquanto é digitada. O volume `postgres_data` mantém os registros. As portas ficam vinculadas a `127.0.0.1`.

Para parar, use `docker compose down`. Para apagar também o banco, use `docker compose down -v`.

## Serviços

- `web`: frontend React/Vite em `localhost:5173`.
- `api`: API Express em `localhost:3001`.
- `db`: PostgreSQL 17, acessível apenas pela rede interna do Compose.

## Acesso e arquivos

- Planejamento e documentos exigem sessão válida.
- Não há cadastro público. A criação da primeira conta local fica disponível uma vez e apenas em localhost; na hospedagem, a primeira conta vem de variáveis protegidas do backend.
- A seed usa `elder.debertolis@gmail.com` como administrador padrão. Defina a senha no primeiro acesso local ou em `INITIAL_ADMIN_PASSWORD`; nenhuma senha padrão fica no código.
- Em “Usuários e perfis”, crie, edite e exclua usuários. Também é possível alterar o e-mail, redefinir a senha e desativar o acesso.
- Na aba “Perfis e permissões”, crie, edite e exclua perfis e escolha quais áreas podem ser consultadas ou editadas. Os três perfis iniciais são Administrador, Organizador e Visualizador.
- A API aplica as permissões em cada solicitação. Um perfil em uso precisa ser reatribuído antes da exclusão. O sistema mantém ao menos uma conta ativa com permissão de gestão de acessos.
- Local e hospedado usam o mesmo fluxo de login; cada ambiente armazena contas no próprio PostgreSQL.
- Convites RSVP individuais continuam públicos por token aleatório, com limite de tentativas.
- Documentos podem ficar no volume Docker local. Supabase Storage é opcional e serve apenas para arquivos na nuvem.
- Dados do casamento e arquivos enviados não fazem parte do Git.

Para preparar a hospedagem, consulte [DEPLOYMENT.md](DEPLOYMENT.md).
