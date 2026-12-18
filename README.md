# Minhas Finanças

Controle financeiro pessoal com login por email e senha, várias pessoas na mesma instalação (cada uma vê só os próprios dados).

## Rodar no computador

```bash
npm install
npm run dev
```

Abra http://localhost:3000.

## Banco de dados (Supabase)

Projeto `financas-pessoais` (região São Paulo). As chaves ficam em `.env`.

Tabelas: `profiles`, `categories`, `incomes`, `expenses`, `recurring_expenses`, `goals`, `monthly_reports`, todas com Row Level Security (`user_id = auth.uid()`).
Ao criar uma conta, um gatilho cria o perfil e as 9 categorias padrão.

## Publicar (GitHub Pages)

Cada envio para a branch `main` publica o site sozinho (`.github/workflows/deploy.yml`).
No Supabase, em Authentication → URL Configuration, o "Site URL" deve ser o endereço publicado.

## Emails

O Supabase manda o email de confirmação com um servidor de testes limitado (poucos emails por hora).
Para abrir para mais gente, configure um SMTP próprio (Resend, Brevo etc.) em Authentication → Emails.
