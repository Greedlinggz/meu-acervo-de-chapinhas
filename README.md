# Meu Acervo de Chapinhas

Catálogo pessoal para organizar chapinhas de tintas automotivas.

## Arquivos

- `index.html`, `styles.css` e `app.js`: interface do site.
- `database.sql`: estrutura PostgreSQL e políticas de acesso para Supabase.
- `manifest.webmanifest` e `icon.svg`: metadados e ícone do aplicativo.

## Supabase

O site usa uma chave pública (`publishable`) no cliente para autenticação. Essa chave pode ser pública; nunca coloque neste repositório uma chave `service_role`, senha de banco ou outra credencial privada.

Execute `database.sql` no SQL Editor do seu projeto Supabase. As políticas RLS restringem os registros ao usuário autenticado.

Observação: nesta versão, as chapinhas são guardadas no armazenamento local do navegador. Para sincronizar o acervo entre dispositivos, é necessário conectar as operações de cadastro, consulta, edição e exclusão à tabela Supabase.

## Publicar na Vercel

Importe este repositório na Vercel como site estático, usando a pasta raiz como diretório de saída e sem comando de build.
