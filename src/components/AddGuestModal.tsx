import { useMemo, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Check, Loader2, Search, UserPlus } from "lucide-react";

import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { admin_add_guest, admin_search_players } from "@/lib/admin.functions";
import { useAdminGroup } from "@/lib/admin-group-context";
import { friendlyError } from "@/lib/error-messages";
import { cn } from "@/lib/utils";

type Responsible = { id: string; name: string; phone_normalized?: string | null };

/**
 * Inclui um convidado na rodada pelo painel admin.
 * O convidado precisa de um jogador responsável (regra do banco), que pode ou não estar na lista.
 * Sem busca digitada, sugere os jogadores já inscritos na rodada.
 */
export function AddGuestModal({
  eventId,
  inscribedPlayers,
  onAdded,
  triggerClassName,
}: {
  eventId: string;
  inscribedPlayers: Responsible[];
  onAdded: () => void;
  triggerClassName?: string;
}) {
  const { groupId } = useAdminGroup();
  const searchPlayers = useServerFn(admin_search_players);
  const addGuest = useServerFn(admin_add_guest);

  const [open, setOpen] = useState(false);
  const [guestName, setGuestName] = useState("");
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Responsible[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [responsible, setResponsible] = useState<Responsible | null>(null);
  const [saving, setSaving] = useState(false);

  const reset = () => {
    setGuestName("");
    setQuery("");
    setResults(null);
    setResponsible(null);
  };

  const handleSearch = async () => {
    const q = query.trim();
    if (q.length < 2) {
      setResults(null);
      return;
    }
    setSearching(true);
    try {
      const { players } = await searchPlayers({ data: { query: q, group_id: groupId ?? undefined } });
      setResults(
        ((players || []) as any[])
          .filter((p) => p.active !== false && !String(p.phone_normalized ?? "").startsWith("GUEST-"))
          .map((p) => ({ id: p.id, name: p.name, phone_normalized: p.phone_normalized })),
      );
    } catch (e) {
      toast.error(friendlyError(e));
    } finally {
      setSearching(false);
    }
  };

  const options = useMemo(() => {
    if (results) return results;
    const q = query.trim().toLowerCase();
    return q ? inscribedPlayers.filter((p) => p.name.toLowerCase().includes(q)) : inscribedPlayers;
  }, [results, query, inscribedPlayers]);

  const cleanedName = guestName.replace(/\s+/g, " ").trim();
  const canSave = cleanedName.length >= 2 && !!responsible && !saving;

  const handleSave = async () => {
    if (!canSave || !responsible) return;
    setSaving(true);
    try {
      const { row } = await addGuest({
        data: { event_id: eventId, guest_name: cleanedName, responsible_player_id: responsible.id },
      });
      const where = row?.out_list_type === "wait" ? "na reserva" : "na lista";
      toast.success(`${cleanedName} incluído ${where} como convidado de ${responsible.name}.`);
      setOpen(false);
      reset();
      onAdded();
    } catch (e) {
      toast.error(friendlyError(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (!o) reset();
      }}
    >
      <DialogTrigger asChild>
        <Button
          size="sm"
          variant="outline"
          className={
            triggerClassName ??
            "h-9 text-[10px] px-3 font-bold uppercase tracking-wider border-pink-500/30 dark:border-brand-gold/30 text-pink-600 dark:text-brand-gold"
          }
        >
          <UserPlus className="w-3.5 h-3.5" />
          Convidado
        </Button>
      </DialogTrigger>
      <DialogContent
        aria-describedby="add-guest-desc"
        className="sm:max-w-md bg-white dark:bg-brand-surface border-slate-200 dark:border-brand-border max-h-[90dvh] flex flex-col"
      >
        <DialogHeader>
          <DialogTitle className="Oswald uppercase text-slate-900 dark:text-brand-white">Adicionar convidado</DialogTitle>
          <DialogDescription id="add-guest-desc">
            O convidado entra no fim da lista (ou na reserva, se estiver cheia). Como admin, você pode incluir mesmo fora
            do horário de convidados e sem limite por jogador.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 overflow-y-auto min-h-0 -mx-1 px-1">
          <div className="space-y-1.5">
            <Label htmlFor="guest-name" className="text-xs font-bold uppercase text-slate-600 dark:text-brand-silver">
              Nome do convidado
            </Label>
            <Input
              id="guest-name"
              autoFocus
              maxLength={120}
              placeholder="Ex.: João Silva"
              value={guestName}
              onChange={(e) => setGuestName(e.target.value)}
              className="h-11 text-base bg-slate-50 dark:bg-brand-surface/50 border-slate-200 dark:border-brand-border"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="guest-responsible" className="text-xs font-bold uppercase text-slate-600 dark:text-brand-silver">
              Convidado de
            </Label>
            <div className="flex gap-2">
              <Input
                id="guest-responsible"
                placeholder="Buscar jogador por nome ou WhatsApp"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  if (results) setResults(null);
                }}
                onKeyDown={(e) => e.key === "Enter" && handleSearch()}
                className="h-11 text-base bg-slate-50 dark:bg-brand-surface/50 border-slate-200 dark:border-brand-border"
              />
              <Button
                type="button"
                onClick={handleSearch}
                disabled={searching || query.trim().length < 2}
                aria-label="Buscar em todos os jogadores"
                className="h-11 w-11 shrink-0 p-0 bg-pink-600 hover:bg-pink-700 text-white dark:bg-brand-gold dark:text-brand-blue"
              >
                {searching ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
              </Button>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-brand-silver/70">
              {results
                ? `${results.length} jogador(es) encontrados na base.`
                : "Mostrando inscritos na rodada. Use a busca para escolher qualquer jogador da base."}
            </p>

            <div className="space-y-1 max-h-[38dvh] overflow-y-auto rounded-lg border border-slate-200 dark:border-brand-border p-1">
              {options.length === 0 && (
                <p className="text-xs text-center text-slate-500 dark:text-brand-silver/70 py-6">Nenhum jogador encontrado.</p>
              )}
              {options.map((p) => {
                const selected = responsible?.id === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setResponsible(p)}
                    aria-pressed={selected}
                    className={cn(
                      "w-full flex items-center justify-between gap-2 rounded-md px-3 py-2.5 text-left transition-colors",
                      selected
                        ? "bg-pink-50 dark:bg-brand-gold/10 text-pink-700 dark:text-brand-gold"
                        : "hover:bg-slate-50 dark:hover:bg-white/5 text-slate-800 dark:text-brand-white",
                    )}
                  >
                    <span className="min-w-0">
                      <span className="block text-sm font-semibold truncate">{p.name}</span>
                      {p.phone_normalized && (
                        <span className="block text-[11px] text-slate-500 dark:text-brand-silver/60">
                          •••• {String(p.phone_normalized).slice(-4)}
                        </span>
                      )}
                    </span>
                    {selected && <Check className="w-4 h-4 shrink-0" />}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <DialogFooter className="gap-2 sm:gap-2">
          <Button
            type="button"
            variant="ghost"
            onClick={() => setOpen(false)}
            className="h-11 sm:h-10 text-xs uppercase font-bold"
          >
            Cancelar
          </Button>
          <Button
            type="button"
            onClick={handleSave}
            disabled={!canSave}
            className="h-11 sm:h-10 text-xs uppercase font-bold bg-pink-600 hover:bg-pink-700 text-white dark:bg-brand-gold dark:text-brand-blue"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <UserPlus className="w-4 h-4 mr-2" />}
            Incluir convidado
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
