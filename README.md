# Meu Acervo de Chapinhas

Catálogo pessoal para organizar chapinhas de tintas automotivas.

## Arquivos

- `index.html`, `styles.css` e `app.js`: interface do site.
- `database.sql`: estrutura PostgreSQL e políticas de acesso para Supabase.
- `manifest.webmanifest` e `icon.svg`: metadados e ícone do aplicativo.

## Supabase

O site usa uma chave pública (`publishable`) no cliente para autenticação. Essa chave pode ser pública; nunca coloque neste repositório uma chave `service_role`, senha de banco ou outra credencial privada.

Execute `database.sql` no SQL Editor do seu projeto Supabase. As políticas RLS restringem os registros ao usuário autenticado.

O acervo é carregado e salvo na tabela `chapinhas` do Supabase. Registros que ainda estejam salvos apenas neste navegador podem ser importados após entrar na conta.

As fotos podem ser enviadas ao bucket privado `chapinhas` (JPG, PNG, WebP ou GIF, até 10 MB) ou informadas por URL. As URLs assinadas permitem exibir as imagens sem tornar o bucket público; as políticas de acesso ao Storage também estão em `database.sql`.

## Publicar na Vercel

O projeto está conectado à Vercel como site estático. A raiz do repositório é publicada sem comando de build; novos commits na branch `main` iniciam um deploy automaticamente.
