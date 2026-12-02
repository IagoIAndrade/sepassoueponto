import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { CalendarX2, Search, UserX } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAdminGroup } from "@/lib/admin-group-context";
import { admin_list_blocks, admin_end_block } from "@/lib/incidents.functions";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { AppConfirmDialog } from "@/components/AppDialogs";
import { friendlyError } from "@/lib/error-messages";

const fmt = (d: string) => {
  const [y, m, day] = d.split("-");
  return `${day}/${m}/${y}`;
};
const fmtRange = (a: string, b: string) => (a === b ? fmt(a) : `${fmt(a)} a ${fmt(b)}`);

export function BlocksTab() {
  const { groupId } = useAdminGroup();
  const listFn = useServerFn(admin_list_blocks);
  const endFn = useServerFn(admin_end_block);

  const [groupFilter, setGroupFilter] = useState<string>(groupId ?? "all");
  const [status, setStatus] = useState<"active" | "ended" | "all">("active");
  const [period, setPeriod] = useState<"upcoming" | "all" | "range">("upcoming");
  const [rStart, setRStart] = useState("");
  const [rEnd, setREnd] = useState("");
  const [search, setSearch] = useState("");
  const [confirm, setConfirm] = useState<{ id: string; name: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const today = new Date().toISOString().slice(0, 10);
  const start = period === "upcoming" ? today : period === "range" ? rStart || null : null;
  const end = period === "range" ? rEnd || null : null;

  const { data: groupsList } = useQuery({
    queryKey: ["blocks-groups"],
    queryFn: async () => (await supabase.from("groups").select("id, name").order("sort_order")).data || [],
  });

  const { data, isLoading, refetch } = useQuery({
    queryKey: ["admin-blocks", groupFilter, status, start, end],
    queryFn: () =>
      listFn({ data: { group_id: groupFilter === "all" ? null : groupFilter, status, start_date: start, end_date: end } }),
  });

  const blocks: any[] = useMemo(() => {
    const t = search.trim().toLowerCase();
    return ((data?.blocks ?? []) as any[]).filter((b: any) => !t || b.player_name.toLowerCase().includes(t));
  }, [data, search]);

  // Agrupa por jogador para ver todas as datas bloqueadas de cada um.
  const byPlayer = useMemo(() => {
    const map = new Map<string, { name: string; items: any[] }>();
    const list: any[] = blocks;
    list.forEach((b: any) => {
      const g: { name: string; items: any[] } = map.get(b.player_id) ?? { name: b.player_name || "Sem nome", items: [] as any[] };
      g.items.push(b);
      map.set(b.player_id, g);
    });
    return Array.from(map.entries()).sort((a, b) => a[1].name.localeCompare(b[1].name));
  }, [blocks]);

  const handleEnd = async () => {
    if (!confirm) return;
    setBusy(true);
    try {
      await endFn({ data: { block_id: confirm.id } });
      toast.success(`Bloqueio de ${confirm.name} removido.`);
      setConfirm(null);
      await refetch();
    } catch (e) {
      toast.error(friendlyError(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <h2 className="text-sm font-bold uppercase tracking-wider flex items-center gap-2">
        <CalendarX2 className="w-4 h-4" /> Bloqueios
      </h2>

      <Card className="p-3 grid gap-3 md:grid-cols-4">
        <div className="space-y-1">
          <Label className="text-[10px] uppercase">Turma</Label>
          <Select value={groupFilter} onValueChange={setGroupFilter}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todas as turmas</SelectItem>
              {(groupsList || []).map((g: any) => <SelectItem key={g.id} value={g.id}>{g.name}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1">
          <Label className="text-[10px] uppercase">Período</Label>
          <Select value={period} onValueChange={(v: any) => setPeriod(v)}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="upcoming">De hoje em diante</SelectItem>
              <SelectItem value="all">Todo o histórico</SelectItem>
              <SelectItem value="range">Intervalo de datas</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1">
          <Label className="text-[10px] uppercase">Situação</Label>
          <Select value={status} onValueChange={(v: any) => setStatus(v)}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="active">Ativos</SelectItem>
              <SelectItem value="ended">Removidos/encerrados</SelectItem>
              <SelectItem value="all">Todos</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1">
          <Label className="text-[10px] uppercase">Jogador</Label>
          <div className="relative">
            <Search className="w-3.5 h-3.5 absolute left-2.5 top-3 opacity-50" />
            <Input className="pl-8" placeholder="Buscar por nome" value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
        </div>
        {period === "range" && (
          <>
            <div className="space-y-1">
              <Label className="text-[10px] uppercase">De</Label>
              <Input type="date" value={rStart} onChange={(e) => setRStart(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label className="text-[10px] uppercase">Até</Label>
              <Input type="date" value={rEnd} onChange={(e) => setREnd(e.target.value)} />
            </div>
          </>
        )}
      </Card>

      <div className="text-xs opacity-70">
        {byPlayer.length} jogador(es) • {blocks.length} bloqueio(s)
      </div>

      {isLoading && <div className="p-8 text-center text-xs uppercase opacity-60">Carregando bloqueios...</div>}
      {!isLoading && byPlayer.length === 0 && <Card className="p-6 text-center text-xs opacity-70">Nenhum bloqueio encontrado.</Card>}

      {byPlayer.map(([pid, g]) => (
        <Card key={pid} className="p-4 space-y-2">
          <div className="text-sm font-bold flex items-center gap-1.5">
            <UserX className="w-4 h-4 text-red-500" /> {g.name}
            <Badge variant="outline" className="text-[10px]">{g.items.length}</Badge>
          </div>
          <ul className="divide-y divide-border">
            {g.items.map((b: any) => (
              <li key={b.block_id} className="flex items-center justify-between gap-2 py-2">
                <div className="min-w-0">
                  <div className="text-sm font-semibold">{fmtRange(b.starts_at, b.ends_at)}</div>
                  <div className="text-[11px] opacity-70 truncate">
                    {[b.group_name, b.reason].filter(Boolean).join(" • ")}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {!b.active && <Badge variant="outline" className="text-[10px]">Removido</Badge>}
                  {b.active && (
                    <Button size="sm" variant="outline" className="h-7 text-[10px] font-bold uppercase" onClick={() => setConfirm({ id: b.block_id, name: g.name })}>
                      Remover
                    </Button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </Card>
      ))}

      <AppConfirmDialog
        open={!!confirm}
        onOpenChange={(o: boolean) => !o && setConfirm(null)}
        title="Remover bloqueio?"
        description={`${confirm?.name ?? "O jogador"} poderá se inscrever novamente nas rodadas cobertas por este bloqueio.`}
        onConfirm={handleEnd}
        variant="destructive"
        isLoading={busy}
      />
    </div>
  );
}
