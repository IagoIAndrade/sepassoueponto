// Lado do navegador do acesso ao painel pela conta de jogador (ver player-admin.functions.ts).
import type { Session } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";

const PLAYER_ADMIN_KIND = "player_admin";

/** Sessão admin aberta a partir de uma conta de jogador (marcada em app_metadata pelo servidor). */
export function isPlayerAdminSession(session: Session | null | undefined) {
  return (session?.user?.app_metadata as any)?.kind === PLAYER_ADMIN_KIND;
}

/** Troca o token de uso único devolvido por player_enter_admin por uma sessão Supabase no navegador. */
export async function startPlayerAdminSession(tokenHash: string) {
  const { error } = await supabase.auth.verifyOtp({ type: "magiclink", token_hash: tokenHash });
  if (error) throw new Error("Não foi possível abrir o painel. Tente novamente.");
}

/** Encerra a sessão admin se ela veio da conta de jogador (usado no logout do jogador). */
export async function signOutPlayerAdminSession() {
  const { data } = await supabase.auth.getSession();
  if (isPlayerAdminSession(data.session)) await supabase.auth.signOut();
}
