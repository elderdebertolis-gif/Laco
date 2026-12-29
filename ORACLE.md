# Hospedar o Laço na Oracle Cloud

Este guia usa uma VM Ubuntu com Docker Compose. React, Node.js e PostgreSQL rodam na mesma VM. O Caddy serve a página e encaminha a API por HTTPS. O banco e os documentos ficam em volumes Docker privados.

O Compose local continua em `docker-compose.yml`. A hospedagem usa `compose.production.yml` e o projeto `laco-production`. Os bancos são independentes. A instalação começa vazia, salvo se você seguir a migração opcional.

## 1. Criar a máquina gratuita

1. Crie uma conta em [Oracle Cloud Free Tier](https://www.oracle.com/cloud/free/). A Oracle pode solicitar cartão para verificação. O crédito de avaliação de 30 dias é separado dos recursos Always Free.
2. No console, abra **Compute → Instances → Create instance**.
3. Escolha uma imagem **Ubuntu 24.04** compatível com ARM e a forma **VM.Standard.A1.Flex**, identificada como elegível para Always Free. Configure até 2 OCPUs e 12 GB de RAM no total da conta, dentro da franquia disponível.
4. Use uma rede virtual com sub-rede pública, Internet Gateway e atribuição de IPv4 público. Salve a chave SSH privada em um lugar seguro quando o console oferecer a opção de gerar chaves. Nunca envie essa chave ao Git.
5. Crie a VM e anote o IPv4 público. Se aparecer falta de capacidade, tente outro domínio de disponibilidade dentro da região ou tente novamente mais tarde. Não selecione uma forma paga para contornar o erro.

Confira os [limites oficiais](https://docs.oracle.com/en-us/iaas/Content/FreeTier/freetier_topic-Always_Free_Resources.htm). A disponibilidade varia e a Oracle pode recuperar VMs gratuitas ociosas. Revise a estimativa de custo antes de criar recursos. Backups externos, tráfego acima da franquia e recursos adicionais podem gerar custos.

## 2. Liberar a rede

Na lista de segurança da sub-rede ou no NSG da VM, configure regras de entrada com estado para TCP

| Porta | Origem |
| --- | --- |
| 22 | Seu IPv4 público com máscara `/32` |
| 80 | `0.0.0.0/0` |
| 443 | `0.0.0.0/0` |

Verifique regras existentes. Uma regra SSH aberta para todos continua permitindo acesso mesmo com outra regra restrita. Teste o SSH antes de remover a regra ampla. Não abra 5432, 3001 ou 5173 na internet. Confira também o firewall do Ubuntu se as portas 80 e 443 estiverem bloqueadas.

## 3. Conectar pelo Windows

No PowerShell, substitua os valores de exemplo pelos seus. Use a chave privada que salvou na criação da VM.

```powershell
$ip = "IP_PUBLICO_DA_VM"
$key = Join-Path $HOME "Downloads/chave-ssh.key"
ssh -i $key "ubuntu@$ip"
```

Na primeira conexão, confira a identidade da máquina antes de aceitar a chave do host. Se o SSH reclamar das permissões da chave no Windows, restrinja o acesso ao arquivo ao seu usuário.

## 4. Configurar um endereço HTTPS

Use um domínio seu ou crie um subdomínio gratuito em [Duck DNS](https://www.duckdns.org/). Aponte o registro A para o IPv4 público da VM. Se o IP mudar, atualize o DNS. Anote somente o nome, por exemplo `meu-laco.duckdns.org`, sem `https://`.

O Caddy obtém e renova o certificado automaticamente quando o DNS aponta para a VM e as portas 80 e 443 estão acessíveis. Veja a [documentação do Caddy](https://caddyserver.com/docs/automatic-https).

## 5. Instalar Docker na VM

Execute os comandos abaixo na sessão SSH do Ubuntu. A instalação segue o [repositório oficial do Docker](https://docs.docker.com/engine/install/ubuntu/).

```bash
sudo apt-get update
sudo apt-get install -y ca-certificates curl git python3
sudo install -m 0755 -d /etc/apt/keyrings
sudo curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
sudo chmod a+r /etc/apt/keyrings/docker.asc
. /etc/os-release
echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu $VERSION_CODENAME stable" | sudo tee /etc/apt/sources.list.d/docker.list > /dev/null
sudo apt-get update
sudo apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
sudo systemctl enable --now docker
sudo usermod -aG docker ubuntu
exit
```

Reconecte pelo SSH para aplicar o grupo e confira `docker version` e `docker compose version`. O grupo Docker concede privilégios equivalentes a root. Use apenas uma conta confiável.

## 6. Baixar e iniciar o Laço

```bash
git clone https://github.com/elderdebertolis-gif/Laco.git
cd Laco
python3 deploy/configure-production.py
```

Informe o domínio, o e-mail e o nome do administrador. O script gera uma senha aleatória e a mostra uma vez. Guarde-a em um gerenciador de senhas. Ele cria `.env.production` com permissões restritas. Se o repositório for privado, configure uma chave de leitura no GitHub e clone pela URL SSH do repositório.

Para uma instalação nova sem importar dados locais, execute. Se quiser importar seus dados, pule os comandos de inicialização abaixo e siga a etapa 7.

```bash
docker compose --env-file .env.production -f compose.production.yml up --build -d
docker compose --env-file .env.production -f compose.production.yml ps
docker compose --env-file .env.production -f compose.production.yml logs --tail=100 web
```

Abra `https://SEU_DOMINIO` no navegador e entre com o e-mail e a senha gerada. Confira a página no celular. O certificado pode levar alguns minutos. Se falhar, confira DNS, portas e logs do Caddy.

Depois de confirmar o login, remova a senha inicial do arquivo e do ambiente da API

```bash
python3 deploy/configure-production.py --clear-admin-password
docker compose --env-file .env.production -f compose.production.yml up -d --force-recreate api
```

Não publique `.env.production`, chaves SSH, backups ou dados do casamento. O arquivo de configuração permanece na VM e contém a senha do banco.

## 7. Trazer dados locais, se desejar

Faça isto **antes do primeiro início da API em produção**. Se já houver dados na hospedagem, faça backup e planeje a restauração antes de prosseguir. A restauração abaixo pressupõe um banco de destino vazio. As contas importadas mantêm suas senhas existentes.

No computador Windows, dentro da pasta do projeto local, confira se os documentos estão no armazenamento local

```powershell
docker compose exec -T db psql -U laco -d laco -c "SELECT storage_provider, count(*) FROM documents GROUP BY storage_provider;"
```

Se houver documentos `supabase`, eles precisam ser transferidos para o volume local antes de seguir. Os comandos abaixo cobrem apenas documentos `local`.

Pare a API local durante a exportação. O banco continua ligado.

```powershell
$transfer = Join-Path $HOME "laco-transfer"
if (Test-Path $transfer) { throw "A pasta de transferência já existe. Preserve-a e escolha outro local." }
New-Item -ItemType Directory -Force $transfer | Out-Null
docker compose exec -T api mkdir -p /data/documents
$apiId = (docker compose ps -q api).Trim()
docker compose stop web api
docker compose exec -T db pg_dump -U laco -d laco -Fc -f /tmp/laco-export.dump
docker compose cp db:/tmp/laco-export.dump (Join-Path $transfer "database.dump")
docker run --rm --volumes-from $apiId --mount "type=bind,source=$transfer,target=/export" alpine tar -C /data -czf /export/documents.tar.gz documents
docker compose start api web
```

Confira se cada comando terminou sem erro. Se usar o serviço LAN, ele pode permanecer parado ou indisponível durante a exportação. Envie os arquivos privados por SSH

```powershell
scp -i $key -r $transfer "ubuntu@${ip}:~/"
```

Na VM, dentro de `Laco`, configure `.env.production` conforme a etapa 6, mas execute os comandos abaixo antes de subir a API

```bash
docker compose --env-file .env.production -f compose.production.yml build
docker compose --env-file .env.production -f compose.production.yml up -d --wait db
docker compose --env-file .env.production -f compose.production.yml cp ~/laco-transfer/database.dump db:/tmp/database.dump
docker compose --env-file .env.production -f compose.production.yml exec -T db pg_restore -U laco -d laco --no-owner --no-privileges --exit-on-error /tmp/database.dump
docker compose --env-file .env.production -f compose.production.yml exec -T db psql -U laco -d laco -c "DELETE FROM app_sessions;"
docker compose --env-file .env.production -f compose.production.yml run --rm --no-deps -T --user root -v "$HOME/laco-transfer:/transfer:ro" --entrypoint sh api -c 'tar -xzf /transfer/documents.tar.gz -C /data && chown -R node:node /data/documents'
docker compose --env-file .env.production -f compose.production.yml up -d
```

A exclusão acima encerra as sessões importadas. Entre com a conta local existente. Depois de verificar dados e documentos, remova a senha inicial conforme a etapa 6. Guarde ou descarte as cópias de transferência de forma segura.

## 8. Backup e manutenção

Na VM, dentro de `Laco`, execute

```bash
bash deploy/backup.sh
```

O script pausa a API brevemente, salva o banco e os documentos em `~/laco-backups` e reinicia a API. Copie as pastas concluídas para outro local seguro. Um backup na mesma VM não protege contra perda da máquina. Os arquivos contêm dados pessoais e devem ser protegidos e preferencialmente criptografados. Faça testes periódicos de restauração.

Para agendar um backup diário, abra `crontab -e` com o usuário `ubuntu` e acrescente uma linha ajustando o caminho se necessário

```cron
0 3 * * * cd /home/ubuntu/Laco && PATH=/usr/local/bin:/usr/bin:/bin bash deploy/backup.sh >> /home/ubuntu/laco-backup.log 2>&1
```

Confira os logs e o espaço em disco. A cópia externa precisa ser configurada separadamente.

Para atualizar após uma alteração no Git, faça backup e execute

```bash
git pull --ff-only
docker compose --env-file .env.production -f compose.production.yml up --build -d
```

Para consultar os serviços, use `ps` ou `logs` com o mesmo arquivo Compose. Evite `down -v`, pois ele apaga os volumes do banco e dos documentos.
