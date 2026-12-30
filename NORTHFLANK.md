# Publicar o Laço na Northflank

Este guia publica o Laço com um serviço Docker que serve React e Node.js no mesmo endereço HTTPS, um PostgreSQL gerenciado e um volume persistente para documentos. O Compose local e a configuração Oracle continuam disponíveis.

## Antes de começar

- A Northflank oferece Sandbox com até 2 serviços, 1 banco e até US$ 20/mês em recursos da plataforma. Exige um método de pagamento. Confira a [página de preços](https://northflank.com/pricing) e o consumo estimado no painel antes de criar recursos.
- A [documentação da Northflank](https://northflank.com/docs/v1/application/billing/pricing-on-northflank) desaconselha o plano gratuito para aplicações de produção. Use primeiro para validação. Custos de disco persistente, tráfego e recursos extras precisam ser considerados. Não faça upgrade sem revisar a cobrança.
- Tenha acesso ao repositório [Laco](https://github.com/elderdebertolis-gif/Laco) e um gerenciador de senhas. Nunca cole senhas ou URLs de banco em issues, no Git ou em capturas de tela.

## 1. Acessar o projeto existente

1. Acesse [Northflank](https://northflank.com/), crie a conta e confirme o e-mail.
2. Em **Billing → Plans**, confira o plano **Sandbox Free**. Selecione-o e verifique os limites exibidos para sua conta.
3. Selecione a equipe `elderdebertoliss-team` e o projeto existente `default`. Confirme qual ambiente deve receber a aplicação antes de criar recursos. A região do banco e do serviço deve ser a mesma.
4. Conecte o GitHub em **Integrations** ou ao criar o serviço. Autorize acesso somente ao repositório `Laco` quando possível. Essa integração é feita no painel da Northflank.

## 2. Criar o PostgreSQL

1. Dentro do projeto, escolha **Create new → Addon**.
2. Selecione **PostgreSQL**, nome `laco-db`, versão 17 se disponível.
3. Escolha uma configuração pequena compatível com o Sandbox e confira a estimativa de custo.
4. Deixe **Publicly accessible** desabilitado. Use a conexão interna. Se habilitar TLS interno, siga as instruções da Northflank para a conexão e certificados.
5. Crie o addon e aguarde ficar disponível.
6. Se quiser importar os dados do computador, faça a etapa 7 agora, antes de iniciar o serviço do Laço.

## 3. Criar o serviço Docker

1. No projeto, escolha **Create new → Service**.
2. Selecione um serviço combinado de build e deploy, ligado ao GitHub. Escolha `Laco` e a branch `northflank-deploy`.
3. Em **Build options**, selecione Dockerfile. Informe o arquivo `/Dockerfile.northflank` e contexto `/`.
4. Dê ao serviço o nome `laco-app`. Selecione uma instância e uma configuração de CPU/RAM que caiba no limite da conta. Confira também o custo do build e do banco.
5. Em **Networking**, configure a porta interna `3001`, protocolo HTTP, com acesso público. A Northflank fornece a URL HTTPS. Não exponha o PostgreSQL.
6. Configure os segredos e o volume nas próximas etapas. O primeiro deploy pode falhar enquanto esses itens estiverem faltando.

## 4. Montar o volume dos documentos

1. Abra o serviço **laco-app → Volumes** ou a seção de volumes em **Configure**.
2. Adicione um volume persistente chamado `laco-documents`, com acesso **Single Read/Write** e tamanho inicial pequeno, por exemplo 1 GiB se disponível.
3. Monte o volume em **`/data`**. O aplicativo grava em `/data/documents`.
4. Mantenha uma instância do serviço. O contêiner prepara as permissões do diretório e executa o Node com usuário sem privilégios.

O serviço foi configurado para recusar a inicialização se não encontrar um volume montado em `/data`. Confira o caminho e as permissões se aparecer erro de armazenamento nos logs.

## 5. Configurar as variáveis e o login

1. No projeto, crie um **Secret group** de runtime. Vincule o addon `laco-db`, selecione a conexão interna `POSTGRES_URI` e use o alias `DATABASE_URL`. Aplique o grupo somente a `laco-app`.
2. Em variáveis de runtime do serviço ou no grupo de segredos, configure

| Variável | Valor |
| --- | --- |
| `NODE_ENV` | `production` |
| `PORT` | `3001` |
| `STORAGE_DRIVER` | `local` |
| `DOCUMENTS_DIR` | `/data/documents` |
| `REQUIRE_DOCUMENTS_VOLUME` | `true` |
| `TRUST_PROXY` | `1` |
| `CORS_ORIGINS` | Origem HTTPS exata da URL pública do serviço, sem barra final |
| `INITIAL_ADMIN_EMAIL` | Seu e-mail real, para banco novo |
| `INITIAL_ADMIN_NAME` | Seu nome |
| `INITIAL_ADMIN_PASSWORD` | Senha aleatória de 12 a 128 caracteres, para banco novo |

3. Copie a URL HTTPS gerada para a porta pública em **Networking**. Se ainda não houver URL, crie a porta pública primeiro. Se precisar iniciar para obter a URL, use provisoriamente `https://pending.invalid` em `CORS_ORIGINS`, depois substitua pela URL real e faça novo deploy.
4. Guarde a senha inicial em um gerenciador de senhas. As variáveis de banco e senha devem ser de **runtime**, sem exposição no frontend ou nos argumentos de build.
5. Salve e faça o deploy. Consulte **Logs** até aparecer `API Laço ouvindo na porta 3001`.
6. Abra a URL HTTPS, entre e confira a tela inicial. Após confirmar o acesso, remova `INITIAL_ADMIN_PASSWORD` dos segredos e faça novo deploy. A conta permanece no PostgreSQL.

## 6. Validar

- Abra `https://SUA-URL/api/health`. A resposta esperada é `{"status":"ok"}`.
- Teste login, cadastro de fornecedor, parcelas e permissões.
- Envie um documento de teste, reinicie o serviço e confira se ainda consegue baixá-lo.
- Teste pelo celular usando a mesma URL HTTPS.
- Confira consumo e limites em **Billing**. Configure alertas de custo e acompanhe os logs.

## 7. Importar seus dados locais (opcional)

Faça backup antes de importar. A restauração do addon pode apagar seus dados existentes na Northflank. Use um addon novo e confirme o destino. As contas importadas mantêm suas senhas locais.

### Banco

1. No Windows, abra PowerShell na pasta do projeto local. Mantenha o Docker local ligado. Evite alterações no casamento durante a migração.
2. Exporte o banco em formato SQL de texto. O comando exclui apenas o conteúdo das sessões para exigir novo login.

```powershell
docker compose exec -T db pg_dump -U laco -d laco --no-owner --no-privileges --exclude-table-data=public.app_sessions -Fp -f /tmp/laco.sql
if ($LASTEXITCODE -ne 0) { throw "Falha na exportação" }
docker compose cp db:/tmp/laco.sql (Join-Path $HOME "laco.sql")
```

3. Na Northflank, abra o addon PostgreSQL, vá a **Backups → Import backup**, selecione **Upload** e envie `laco.sql`.
4. Confira o addon de destino e escolha **Restore**. Aguarde a conclusão nos logs. A restauração substitui os dados do banco de destino.
5. Configure e inicie o serviço conforme as etapas 3 a 5. Para banco importado, a senha de administrador é a senha que já existia no Laço local.

### Documentos

1. No serviço Northflank, habilite temporariamente a variável de runtime `ENABLE_DOCUMENT_RESTORE=true` e faça deploy. Ela permite restauração apenas a administradores com permissão de documentos e impede sobrescrever arquivos existentes.
2. Com a API local ligada, execute o script abaixo no PowerShell, na raiz do projeto. Ele solicita as credenciais sem exibir as senhas. Informe a URL HTTPS da sua própria aplicação.

```powershell
$apiId = (docker compose ps -q api).Trim()
$network = (docker inspect $apiId --format '{{range $k, $v := .NetworkSettings.Networks}}{{$k}}{{end}}').Trim()
docker run --rm -it --network $network -e LOCAL_API_URL=http://api:3001 --mount "type=bind,source=$((Get-Location).Path)/deploy,target=/tools,readonly" node:22-alpine node /tools/northflank-migrate-documents.mjs
```

3. O script compara os metadados e transfere os arquivos para os registros já importados. Arquivos existentes são preservados. Se houver erro, corrija a causa e execute novamente.
4. Confira os documentos na aplicação hospedada. Desative `ENABLE_DOCUMENT_RESTORE` e faça novo deploy.
5. Guarde o backup SQL em local protegido. O arquivo contém dados pessoais e hashes de senhas.

## 8. Manutenção e segurança

- O serviço faz build do GitHub. Com CI/CD habilitado, novos commits podem gerar deploy automático. Revise alterações antes de publicar.
- O banco e o volume são independentes do contêiner. Evite excluir o addon ou o volume sem backup.
- Configure backups do PostgreSQL e do volume conforme os recursos disponíveis no seu plano. Mantenha cópias externas protegidas e teste restaurações. Um volume persistente sozinho não é backup.
- Consulte **Logs**, **Networking** e **Billing** para diagnosticar falhas. Se aparecer erro de banco, confira o alias `DATABASE_URL`. Se aparecer erro de CORS, confira a origem HTTPS exata. Se aparecer erro de volume, confira a montagem em `/data`.
- O aplicativo local continua usando `docker-compose.yml` e `http://localhost:5173`. Os dados locais e hospedados passam a ser independentes após a migração.

## Referências

- [Build e deploy](https://northflank.com/docs/v1/application/getting-started/build-and-deploy-your-code)
- [PostgreSQL e segredos](https://northflank.com/docs/v1/application/databases-and-persistence/deploy-databases-on-northflank/deploy-postgresql-on-northflank)
- [Volumes](https://northflank.com/docs/v1/application/databases-and-persistence/add-a-volume)
- [Importação de banco](https://northflank.com/docs/v1/application/databases-and-persistence/migrate-data-to-northflank/migrate-your-postgresql-database-to-northflank)
