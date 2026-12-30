# Laço — organizador de casamento

Aplicação web com React + Vite, API Node.js/Express e PostgreSQL, executada com Docker Compose. O login é implementado no app e não precisa de projeto Supabase.

## Iniciar localmente

1. Execute `docker compose up --build -d`.
2. Abra [http://localhost:5173](http://localhost:5173), ou a porta definida em `LACO_WEB_PORT`.
3. Selecione **Criar espaço para um casamento** e informe os dados da conta e o nome do casamento. Use uma senha de pelo menos 12 caracteres.

Cada cadastro cria um espaço independente e atribui o perfil Administrador ao criador. A senha é armazenada como hash scrypt no PostgreSQL. Sessões aleatórias ficam no banco como hashes e expiram após sete dias por padrão.

Para adicionar o parceiro, abra **Usuários e perfis**, selecione **Convidar pessoa** e compartilhe o link gerado. O convite expira em sete dias e é de uso único. A pessoa pode criar uma conta ou usar a senha de uma conta existente. Contas com acesso a mais de um casamento podem alternar entre espaços no menu lateral.

O volume `postgres_data` mantém os registros e `documents_data` mantém os arquivos. As portas ficam vinculadas a `127.0.0.1`. Para alterar portas locais ocupadas, defina `LACO_API_PORT` e `LACO_WEB_PORT` no arquivo `.env`.

Para parar, use `docker compose down`. Para apagar também o banco, use `docker compose down -v`.

## Acessar pelo celular na rede local

1. Conecte o celular à mesma rede do computador.
2. Copie `.env.lan.example` para `.env.lan` e informe o IPv4 do computador em `LAN_IP`.
3. Execute `docker compose --env-file .env.lan -f docker-compose.yml -f docker-compose.lan.yml up --build -d web-lan`.
4. Abra `http://IP_DO_COMPUTADOR:5173` no celular e entre com sua conta.

Se houver um arquivo `.env` com outras configurações, inclua também `--env-file .env` antes de `--env-file .env.lan`. Para encerrar o acesso pela rede, execute `docker compose --env-file .env.lan -f docker-compose.yml -f docker-compose.lan.yml stop web-lan` e depois `docker compose up -d api`.

O acesso local usa HTTP. Use apenas em uma rede de confiança. Para acesso pela internet ou em redes públicas, configure hospedagem com HTTPS. O firewall do computador precisa permitir a conexão TCP à porta 5173 na rede local.

## Serviços

- `web`: frontend React/Vite em `localhost:5173`.
- `api`: API Express em `localhost:3001`.
- `db`: PostgreSQL 17, acessível apenas pela rede interna do Compose.

## Acesso e arquivos

- Planejamento e documentos exigem sessão válida.
- Cada casamento possui um `tenant_id`. As consultas do app passam por visões filtradas pelo espaço da sessão, e referências entre registros exigem o mesmo espaço. Convites e perfis também são separados por espaço.
- Na primeira inicialização com dados da versão anterior, a migração associa os registros e usuários existentes ao espaço **Casamento atual**. Faça backup do banco e do volume de documentos antes de atualizar uma instalação existente.
- Em **Usuários e perfis**, convide pessoas, altere o perfil ou desative e remova o acesso ao espaço. A senha pertence à conta e pode ser alterada pela própria pessoa.
- `INITIAL_ADMIN_EMAIL` e `INITIAL_ADMIN_PASSWORD` continuam disponíveis para criar uma conta inicial por configuração. O comando `npm run user:create` cria uma conta com um novo espaço.
- Na aba “Perfis e permissões”, crie, edite e exclua perfis e escolha quais áreas podem ser consultadas ou editadas. Os três perfis iniciais são Administrador, Organizador e Visualizador.
- A API aplica as permissões em cada solicitação. Um perfil em uso precisa ser reatribuído antes da exclusão. O sistema mantém ao menos uma conta ativa com permissão de gestão de acessos.
- Local e hospedado usam o mesmo fluxo de login; cada ambiente armazena contas no próprio PostgreSQL.
- Convites RSVP individuais continuam públicos por token aleatório, com limite de tentativas.
- Documentos podem ficar no volume Docker local. Supabase Storage é opcional e serve apenas para arquivos na nuvem.
- Dados do casamento e arquivos enviados não fazem parte do Git.

## Verificar isolamento localmente

O teste de integração cria e remove contas e espaços temporários. Execute somente em um banco local de teste.

```powershell
Get-Content -Raw backend/test/tenancy.test.js | docker compose exec -T -e ALLOW_LOCAL_TENANCY_TESTS=true api node --input-type=module
```

Para hospedar a aplicação inteira na Oracle Cloud, consulte [ORACLE.md](ORACLE.md). O Compose de produção é separado do ambiente local.
