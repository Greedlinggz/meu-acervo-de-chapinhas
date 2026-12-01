# Meu Acervo de Chapinhas

Catálogo pessoal para organizar chapinhas de tintas automotivas.

## Arquivos

- `index.html`, `styles.css` e `app.js`: interface do site.
- `privacy.html`: política pública de privacidade.
- `database.sql`: estrutura PostgreSQL e políticas de acesso para Supabase.
- `manifest.webmanifest` e `icon.svg`: metadados e ícone do aplicativo.

## Supabase

O site usa uma chave pública (`publishable`) no cliente para autenticação. Essa chave pode ser pública; nunca coloque neste repositório uma chave `service_role`, senha de banco ou outra credencial privada.

O schema é versionado em `supabase/migrations`. O arquivo `database.sql` continua disponível como referência para instalação manual. As políticas RLS restringem os registros ao usuário autenticado.

O acervo é carregado e salvo na tabela `chapinhas` do Supabase. Registros que ainda estejam salvos apenas neste navegador podem ser importados após entrar na conta. As configurações de perfil guardam nome de usuário, telefone e data de nascimento nos metadados da conta; o e-mail é exibido como somente leitura.

As fotos das chapinhas e do perfil podem ser enviadas ao bucket privado `chapinhas` (JPG, PNG, WebP ou GIF, até 10 MB). As URLs assinadas permitem exibir as imagens sem tornar o bucket público; as políticas de acesso ao Storage também estão em `database.sql`.

## Privacidade e LGPD

Consulte `privacy.html` para a política pública. O cadastro exige reconhecimento da política e declaração de maioridade. As configurações do perfil permitem exportar os dados e solicitar exclusão pelo contato informado na política; a exclusão é processada manualmente pelo controlador. A opção de limpar dados locais remove a sessão e registros pendentes do navegador, mas não apaga dados sincronizados no Supabase.

As políticas de acesso restritas a contas com data de nascimento válida de pessoa maior de 18 anos estão incluídas na migration inicial. Revise as informações do controlador, contato e região dos provedores antes de publicar; este projeto não substitui uma revisão jurídica da operação.

## Publicar na Vercel

O projeto está conectado à Vercel como site estático; novos commits na branch `main` iniciam um deploy automaticamente. As migrations são aplicadas separadamente pelo GitHub Actions em `.github/workflows/supabase-migrations.yml`, evitando executar alterações de banco no build do site.

Para habilitar as migrations automáticas, crie o secret `SUPABASE_DB_URL` em **GitHub > Settings > Secrets and variables > Actions**. No Supabase, obtenha a URI em **Connect > Connection string > Session pooler**. Use o modo Session pooler para evitar falhas de conectividade IPv6 do runner do GitHub; não use a chave `publishable` nem publique a senha no repositório. O workflow roda apenas em `main` quando migrations mudam e pode ser iniciado manualmente pela aba Actions. A migration atual já foi aplicada pelo SQL Editor; na primeira execução do workflow, ela será reaplicada de forma idempotente e registrada no histórico de migrations.
