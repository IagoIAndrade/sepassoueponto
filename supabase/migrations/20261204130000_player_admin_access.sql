-- Jogadores que podem entrar no painel admin usando a própria conta de jogador (telefone + PIN).
--
-- O painel continua protegido por Supabase Auth + user_roles('admin'). Na primeira entrada,
-- o servidor (player_enter_admin) cria um usuário Auth para o jogador, dá a role admin e
-- guarda o vínculo em auth_user_id. As entradas seguintes reutilizam esse usuário.
--
-- Para REVOGAR o acesso de um jogador, remova a linha daqui E a role do usuário vinculado:
--   DELETE FROM public.user_roles WHERE user_id = (SELECT auth_user_id FROM public.player_admin_access WHERE player_id = '<id>');
--   DELETE FROM public.player_admin_access WHERE player_id = '<id>';

CREATE TABLE IF NOT EXISTS public.player_admin_access (
  player_id uuid PRIMARY KEY REFERENCES public.players(id) ON DELETE CASCADE,
  auth_user_id uuid UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  note text
);

-- Só o servidor (service role) lê/escreve. Sem policies = nenhum acesso via anon/authenticated.
ALTER TABLE public.player_admin_access ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.player_admin_access FROM anon, authenticated;

INSERT INTO public.player_admin_access (player_id, note) VALUES
  ('b992d69a-df0f-425d-8ae3-b40a6f898a4b', 'Iago Andrade'),
  ('58223df4-32fb-4a8c-9801-56cc3c508fb9', '🏐 Sammy'),
  ('1c0faac9-ddaf-43f1-806a-e92a0373ee1c', 'SAMMY 🏐')
ON CONFLICT (player_id) DO NOTHING;
