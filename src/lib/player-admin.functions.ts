// Acesso ao painel admin pela conta de jogador (telefone + PIN).
//
// O painel continua exigindo Supabase Auth + role "admin" (requireSupabaseAuth / has_role).
// Esta função faz a ponte: valida a sessão de jogador, confere se ele está liberado em
// public.player_admin_access e devolve um token de uso único que o navegador troca por uma
// sessão Supabase (supabase.auth.verifyOtp). O usuário Auth do jogador é criado na primeira
// entrada e marcado em app_metadata (não editável pelo cliente) como "player_admin".
import { createServerFn } from "@tanstack/react-start";

export const PLAYER_ADMIN_KIND = "player_admin";

function playerAdminEmail(playerId: string) {
  return `jogador-${playerId}@painel.sepassoueponto.app`;
}

async function currentPlayerId(): Promise<string | null> {
  const { readSessionCookie } = await import("./player-session.server");
  const token = readSessionCookie();
  if (!token) return null;
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: pid, error } = await supabaseAdmin.rpc("internal_validate_session", { p_token: token });
  if (error || !pid) return null;
  return pid as string;
}

/** Indica se o jogador logado pode entrar no painel admin. */
export const get_my_admin_access = createServerFn({ method: "GET" }).handler(async () => {
  const pid = await currentPlayerId();
  if (!pid) return { can_access_admin: false };
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data } = await (supabaseAdmin as any)
    .from("player_admin_access")
    .select("player_id")
    .eq("player_id", pid)
    .maybeSingle();
  return { can_access_admin: !!data };
});

/**
 * Gera o acesso ao painel para o jogador logado.
 * Retorna token_hash de uso único; o cliente chama supabase.auth.verifyOtp({ type: "magiclink", token_hash }).
 */
export const player_enter_admin = createServerFn({ method: "POST" }).handler(async () => {
  const pid = await currentPlayerId();
  if (!pid) throw new Error("Entre no app com sua conta de jogador primeiro.");

  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const sb = supabaseAdmin as any;

  const { data: access, error: accessError } = await sb
    .from("player_admin_access")
    .select("player_id, auth_user_id")
    .eq("player_id", pid)
    .maybeSingle();
  if (accessError) throw new Error("Não foi possível verificar seu acesso ao painel.");
  if (!access) throw new Error("Sua conta de jogador não tem acesso ao painel administrativo.");

  const { data: player } = await sb.from("players").select("id, name, active").eq("id", pid).maybeSingle();
  if (!player?.active) throw new Error("Sua conta de jogador está inativa.");

  const email = playerAdminEmail(pid);
  let authUserId: string | null = access.auth_user_id ?? null;

  if (!authUserId) {
    const { data: created, error: createError } = await supabaseAdmin.auth.admin.createUser({
      email,
      email_confirm: true,
      app_metadata: { kind: PLAYER_ADMIN_KIND, player_id: pid },
      user_metadata: { name: player.name },
    });
    if (createError && !/already|registered|exists/i.test(createError.message)) {
      console.error("[PLAYER ADMIN] createUser falhou", createError);
      throw new Error("Não foi possível preparar seu acesso ao painel.");
    }
    authUserId = created?.user?.id ?? null;
  }

  const { data: link, error: linkError } = await supabaseAdmin.auth.admin.generateLink({
    type: "magiclink",
    email,
  });
  if (linkError || !link?.properties?.hashed_token) {
    console.error("[PLAYER ADMIN] generateLink falhou", linkError);
    throw new Error("Não foi possível gerar seu acesso ao painel.");
  }
  authUserId = authUserId ?? link.user?.id ?? null;
  if (!authUserId) throw new Error("Não foi possível preparar seu acesso ao painel.");

  if (access.auth_user_id !== authUserId) {
    await sb.from("player_admin_access").update({ auth_user_id: authUserId }).eq("player_id", pid);
  }

  const { data: role } = await sb
    .from("user_roles")
    .select("id")
    .eq("user_id", authUserId)
    .eq("role", "admin")
    .maybeSingle();
  if (!role) {
    const { error: roleError } = await sb.from("user_roles").insert({ user_id: authUserId, role: "admin" });
    if (roleError) {
      console.error("[PLAYER ADMIN] insert user_roles falhou", roleError);
      throw new Error("Não foi possível liberar seu acesso ao painel.");
    }
  }

  await sb.from("admin_actions_log").insert({
    admin_user_id: authUserId,
    action: "player_admin_login",
    target_type: "player",
    target_id: pid,
    details: { player_name: player.name },
  });

  return { token_hash: link.properties.hashed_token as string };
});
