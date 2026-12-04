// Mantém os times salvos em sincronia com a lista principal.
//
// Quando alguém sai da lista e a primeira reserva sobe (ou a lista fica com menos gente),
// os times gravados continuavam com quem saiu e sem quem entrou. Aqui:
//  - sai um(a) e entra alguém do mesmo gênero: o novo assume exatamente a vaga de quem saiu;
//  - sai mulher e entra homem (ou o contrário): o novo assume a vaga e, se a quantidade de
//    mulheres ficar desigual entre os times (diferença maior que 1), troca-se uma mulher por um
//    homem entre os times extremos para manter a regra de equilíbrio;
//  - sai alguém e ninguém entra: só remove do time; quando alguém entrar depois, ocupa a vaga
//    do time que está com menos gente.
// Depois de mudar, reenvia a formação aos organizadores (webhook "times_organizadores").
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { DEFAULT_WEIGHTS, overallLevel, type SkillWeights } from "./skills";
import { sendTeams } from "./n8n-webhooks.server";

const TEAM_SIZE = 6;

type Starter = { id: string; player_id: string; player_name: string | null };
type Slot = { regId: string; playerId: string; name: string; isF: boolean; level: number };

export async function syncTeamsWithList(eventId: string, starters: Starter[]) {
  try {
    const { data: teamRows } = await supabaseAdmin
      .from("teams")
      .select("id, team_number, team_members(id, registration_id)")
      .eq("event_id", eventId)
      .order("team_number");
    const teams = (teamRows ?? []) as any[];
    if (!teams.some((t) => (t.team_members ?? []).length > 0)) return; // ainda não há times salvos

    const starterById = new Map(starters.map((s) => [s.id, s]));
    const members: { memberId: string; regId: string; teamId: string }[] = teams.flatMap((t) =>
      (t.team_members ?? []).map((m: any) => ({ memberId: m.id, regId: m.registration_id, teamId: t.id })),
    );
    const memberRegIds = new Set(members.map((m) => m.regId));

    const removed = members.filter((m) => !starterById.has(m.regId));
    const added = starters.filter((s) => !memberRegIds.has(s.id));
    if (removed.length === 0 && added.length === 0) return;

    // Dados de quem saiu (nome/gênero) e de todos os titulares (gênero/nível).
    const removedRegIds = removed.map((m) => m.regId);
    const { data: removedRegs } = removedRegIds.length
      ? await supabaseAdmin.from("registrations").select("id, player_id").in("id", removedRegIds)
      : { data: [] as any[] };
    const removedPlayerByReg = new Map<string, string>((removedRegs ?? []).map((r: any) => [r.id, r.player_id]));

    const playerIds = Array.from(new Set([...starters.map((s) => s.player_id), ...removedPlayerByReg.values()]));
    const [{ data: players }, { data: skills }, { data: w }] = await Promise.all([
      supabaseAdmin.from("players").select("id, name, gender").in("id", playerIds),
      (supabaseAdmin as any).from("player_skills").select("*").in("player_id", playerIds),
      (supabaseAdmin as any).from("skill_weights").select("*").eq("id", true).maybeSingle(),
    ]);
    const playerMap = new Map<string, any>((players ?? []).map((p: any) => [p.id, p]));
    const skillMap = new Map<string, any>((skills ?? []).map((s: any) => [s.player_id, s]));
    const weights: SkillWeights =
      w && typeof w.reception_score === "number" ? ({ ...DEFAULT_WEIGHTS, ...w } as SkillWeights) : DEFAULT_WEIGHTS;

    const toSlot = (regId: string, playerId: string, fallbackName: string | null): Slot => {
      const p = playerMap.get(playerId);
      return {
        regId,
        playerId,
        name: (fallbackName || p?.name || "Sem nome").trim(),
        isF: p?.gender === "F",
        level: overallLevel(skillMap.get(playerId), weights) ?? 0,
      };
    };

    // Estado atual de cada time (só quem continua na lista).
    const state = new Map<string, Slot[]>();
    for (const t of teams) state.set(t.id, []);
    for (const m of members) {
      const s = starterById.get(m.regId);
      if (s) state.get(m.teamId)!.push(toSlot(s.id, s.player_id, s.player_name));
    }

    // Vagas abertas (de quem saiu) e quem saiu, para o aviso.
    const freeSlots = removed.map((m) => {
      const playerId = removedPlayerByReg.get(m.regId) ?? "";
      const p = playerMap.get(playerId);
      return { teamId: m.teamId, isF: p?.gender === "F", name: (p?.name || "Jogador").trim() };
    });
    const leftNames = freeSlots.map((s) => s.name);

    const changed = new Map<string, string>(); // regId -> teamId destino (novos e movidos)
    let genderMismatch = false;
    const place = (slot: Slot, teamId: string) => {
      state.get(teamId)!.push(slot);
      changed.set(slot.regId, teamId);
    };

    const pending: Slot[] = [];
    for (const s of added) {
      const slot = toSlot(s.id, s.player_id, s.player_name);
      const i = freeSlots.findIndex((f) => f.isF === slot.isF);
      if (i >= 0) {
        place(slot, freeSlots[i].teamId);
        freeSlots.splice(i, 1);
      } else {
        pending.push(slot);
      }
    }
    for (const slot of pending) {
      if (freeSlots.length > 0) {
        place(slot, freeSlots.shift()!.teamId); // gênero diferente de quem saiu
        genderMismatch = true;
        continue;
      }
      // Sem vaga aberta: vai para o time com menos gente (empate: equilibra mulheres).
      const open = teams
        .map((t) => ({ id: t.id as string, list: state.get(t.id)! }))
        .filter((t) => t.list.length < TEAM_SIZE);
      if (open.length === 0) continue;
      const women = (l: Slot[]) => l.filter((x) => x.isF).length;
      open.sort((a, b) => a.list.length - b.list.length || (slot.isF ? women(a.list) - women(b.list) : women(b.list) - women(a.list)));
      place(slot, open[0].id);
    }

    // Se a troca mudou a composição de gênero, mantém a regra: diferença de mulheres entre times <= 1.
    if (genderMismatch) {
      for (let guard = 0; guard < 6; guard++) {
        const counts = teams.map((t) => ({ id: t.id as string, women: state.get(t.id)!.filter((x) => x.isF).length }));
        counts.sort((a, b) => b.women - a.women);
        const hi = counts[0];
        const lo = counts[counts.length - 1];
        if (hi.women - lo.women <= 1) break;
        const womenHi = state.get(hi.id)!.filter((x) => x.isF);
        const menLo = state.get(lo.id)!.filter((x) => !x.isF);
        if (womenHi.length === 0 || menLo.length === 0) break;
        let best: { f: Slot; m: Slot; d: number } | null = null;
        for (const f of womenHi) for (const m of menLo) {
          const d = Math.abs(f.level - m.level);
          if (!best || d < best.d) best = { f, m, d };
        }
        if (!best) break;
        state.set(hi.id, state.get(hi.id)!.filter((x) => x !== best!.f).concat(best.m));
        state.set(lo.id, state.get(lo.id)!.filter((x) => x !== best!.m).concat(best.f));
        changed.set(best.f.regId, lo.id);
        changed.set(best.m.regId, hi.id);
      }
    }

    // Grava: remove quem saiu, insere novos e move trocados.
    if (removed.length > 0) {
      const { error } = await supabaseAdmin.from("team_members").delete().in("id", removed.map((m) => m.memberId));
      if (error) throw error;
    }
    const currentTeamByReg = new Map(members.filter((m) => starterById.has(m.regId)).map((m) => [m.regId, m]));
    const { data: already } = added.length
      ? await supabaseAdmin.from("team_members").select("registration_id").in("registration_id", added.map((s) => s.id))
      : { data: [] as any[] };
    const alreadySet = new Set((already ?? []).map((r: any) => r.registration_id));
    for (const [regId, teamId] of changed) {
      const existing = currentTeamByReg.get(regId);
      if (existing) {
        if (existing.teamId !== teamId) {
          const { error } = await supabaseAdmin.from("team_members").update({ team_id: teamId }).eq("id", existing.memberId);
          if (error) throw error;
        }
      } else if (!alreadySet.has(regId)) {
        const { error } = await supabaseAdmin.from("team_members").insert({ team_id: teamId, registration_id: regId });
        if (error) throw error;
      }
    }

    // Reenvia a formação atualizada aos organizadores.
    if (process.env.N8N_WEBHOOK_TIMES_ORGANIZADORES_URL) {
      const payloadTeams = teams.map((t) => ({
        numero: t.team_number as number,
        jogadores: state.get(t.id)!.map((s) => ({ nome: s.name })),
      }));
      await sendTeams({
        target: "organizadores",
        eventId,
        teams: payloadTeams,
        extra: {
          atualizacao: true,
          sairam: leftNames,
          entraram: added.map((s) => (s.player_name || "Sem nome").trim()),
        },
      });
    }
  } catch (e) {
    console.error("[TEAMS] Falha ao sincronizar times com a lista:", { event_id: eventId, error: String(e) });
  }
}
