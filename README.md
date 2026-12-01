# Meu Acervo de Chapinhas

Catálogo pessoal para organizar chapinhas de tintas automotivas.

## Arquivos

- `index.html`, `styles.css` e `app.js`: interface do site.
- `privacy.html`: política pública de privacidade.
- `database.sql`: estrutura PostgreSQL e políticas de acesso para Supabase.
- `manifest.webmanifest` e `icon.svg`: metadados e ícone do aplicativo.

## Supabase

O site usa uma chave pública (`publishable`) no cliente para autenticação. Essa chave pode ser pública; nunca coloque neste repositório uma chave `service_role`, senha de banco ou outra credencial privada.

Execute `database.sql` no SQL Editor do seu projeto Supabase. As políticas RLS restringem os registros ao usuário autenticado.

O acervo é carregado e salvo na tabela `chapinhas` do Supabase. Registros que ainda estejam salvos apenas neste navegador podem ser importados após entrar na conta. As configurações de perfil guardam nome de usuário, telefone e data de nascimento nos metadados da conta; o e-mail é exibido como somente leitura.

As fotos das chapinhas e do perfil podem ser enviadas ao bucket privado `chapinhas` (JPG, PNG, WebP ou GIF, até 10 MB). As URLs assinadas permitem exibir as imagens sem tornar o bucket público; as políticas de acesso ao Storage também estão em `database.sql`.

## Privacidade e LGPD

Consulte `privacy.html` para a política pública. O cadastro exige reconhecimento da política e declaração de maioridade. As configurações do perfil permitem exportar os dados e solicitar exclusão pelo contato informado na política; a exclusão é processada manualmente pelo controlador. A opção de limpar dados locais remove a sessão e registros pendentes do navegador, mas não apaga dados sincronizados no Supabase.

Execute novamente `database.sql` no Supabase para aplicar as políticas de acesso restritas a contas com data de nascimento válida de pessoa maior de 18 anos. Revise as informações do controlador, contato e região dos provedores antes de publicar; este projeto não substitui uma revisão jurídica da operação.

## Publicar na Vercel

O projeto está conectado à Vercel como site estático. A raiz do repositório é publicada sem comando de build; novos commits na branch `main` iniciam um deploy automaticamente.
