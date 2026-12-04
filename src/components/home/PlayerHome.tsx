// Telas do jogador (Início, Times e Lista) no layout limpo/premium.
// Só apresentação: todo o estado e as ações vêm de src/routes/index.tsx.
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Check, ChevronDown, Lock, MapPin, Share2, UserPlus, Users, Loader2 } from "lucide-react";
import { toast } from "sonner";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { PlayerAvatar } from "@/components/PlayerAvatar";
import { cn } from "@/lib/utils";

const TZ = "America/Sao_Paulo";
const PINK = "#ff2d78";

/* ----------------------------- formatação ----------------------------- */

function parseEventDate(iso?: string | null) {
  if (!iso) return null;
  const [y, m, d] = iso.split("-").map(Number);
  if (!y || !m || !d) return null;
  return new Date(y, m - 1, d, 12);
}

/** "Terça, 08 dez" */
export function formatEventTitle(iso?: string | null) {
  const dt = parseEventDate(iso);
  if (!dt) return "Próxima rodada";
  const weekday = new Intl.DateTimeFormat("pt-BR", { weekday: "long" }).format(dt).split("-")[0];
  const day = String(dt.getDate()).padStart(2, "0");
  const month = new Intl.DateTimeFormat("pt-BR", { month: "short" }).format(dt).replace(".", "");
  return `${weekday.charAt(0).toUpperCase()}${weekday.slice(1)}, ${day} ${month}`;
}

/** "Terça, 08 dez · 19h" */
export function formatEventEyebrow(iso?: string | null, start?: string | null) {
  const t = hhmm(start);
  return t ? `${formatEventTitle(iso)} · ${t}` : formatEventTitle(iso);
}

function hhmm(t?: string | null) {
  if (!t) return "";
  const [h, m] = t.split(":");
  return m && m !== "00" ? `${Number(h)}h${m}` : `${Number(h)}h`;
}

/** "sáb 12h" / "ter 17h30" no fuso da pelada. */
function formatStepTime(d: Date | null | undefined) {
  if (!d || isNaN(d.getTime())) return "";
  const wd = new Intl.DateTimeFormat("pt-BR", { weekday: "short", timeZone: TZ }).format(d).replace(".", "");
  const parts = new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: TZ }).formatToParts(d);
  const h = Number(parts.find((p) => p.type === "hour")?.value ?? 0);
  const m = parts.find((p) => p.type === "minute")?.value ?? "00";
  return `${wd} ${h}h${m !== "00" ? m : ""}`;
}

function formatCountdown(ms: number) {
  if (ms <= 0) return "";
  const totalMin = Math.floor(ms / 60_000);
  const d = Math.floor(totalMin / 1440);
  const h = Math.floor((totalMin % 1440) / 60);
  const m = totalMin % 60;
  if (d > 0) return `${d}d ${h}h`;
  if (h > 0) return `${h}h ${m}min`;
  return `${m}min`;
}

function shortName(name?: string | null) {
  const parts = (name || "Jogador").trim().split(/\s+/);
  return parts.length > 1 ? `${parts[0]} ${parts[parts.length - 1]}` : parts[0];
}

/* ------------------------------ peças base ----------------------------- */

function Eyebrow({ children }: { children: ReactNode }) {
  return <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#ff5c93]">{children}</p>;
}

function ScreenTitle({ children, right }: { children: ReactNode; right?: ReactNode }) {
  return (
    <div className="mt-1.5 flex items-end justify-between gap-3">
      <h2 className="Oswald text-[36px] font-bold uppercase leading-[1.05] tracking-tight text-[var(--text)]">{children}</h2>
      {right}
    </div>
  );
}

function Segmented<T extends string | number>({
  value,
  onChange,
  options,
}: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: ReactNode }[];
}) {
  return (
    <div role="tablist" className="flex rounded-2xl bg-[color-mix(in_srgb,var(--text)_6%,transparent)] p-1">
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button
            key={String(o.value)}
            type="button"
            role="tab"
            aria-selected={on}
            onClick={() => onChange(o.value)}
            className={cn(
              "flex-1 rounded-xl py-2.5 text-[13px] font-semibold transition-all touch-manipulation",
              on
                ? "bg-[var(--card-bg)] text-[var(--text)] shadow-[0_1px_2px_rgba(0,0,0,0.25)]"
                : "text-[var(--text-muted)] hover:text-[var(--text)]",
            )}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

export function EmptyState({ icon, title, text, children }: { icon: ReactNode; title: string; text?: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center px-6 py-16 text-center">
      <div className="mb-4 grid h-14 w-14 place-items-center rounded-full bg-[color-mix(in_srgb,var(--text)_6%,transparent)] text-[var(--text-muted)]">
        {icon}
      </div>
      <p className="text-[15px] font-semibold text-[var(--text)]">{title}</p>
      {text && <p className="mt-1 max-w-xs text-[13px] text-[var(--text-muted)]">{text}</p>}
      {children}
    </div>
  );
}

/** Bola de vôlei vetorial (marca a etapa atual). */
export function VolleyBall({ size = 22 }: { size?: number }) {
  const id = useMemo(() => `vb${Math.random().toString(36).slice(2, 8)}`, []);
  return (
    <svg width={size} height={size} viewBox="-16 -16 32 32" aria-hidden>
      <clipPath id={`${id}c`}>
        <circle r="15" />
      </clipPath>
      <circle r="15" fill="#fff" />
      <g clipPath={`url(#${id}c)`} fill="none" stroke={PINK} strokeWidth="4">
        <path d="M0 0 C7 -4 9 -10 6 -17" />
        <path d="M0 0 C7 -4 9 -10 6 -17" transform="rotate(120)" />
        <path d="M0 0 C7 -4 9 -10 6 -17" transform="rotate(240)" />
      </g>
      <circle r="15" fill="none" stroke="#c9ccd6" strokeWidth="1" />
    </svg>
  );
}

/* ---------------------------- seletor de turma ---------------------------- */

export type GroupOption = { id: string; label: string; locked?: boolean; priority?: boolean };

export function GroupPicker({
  groups,
  activeId,
  onChange,
}: {
  groups: GroupOption[];
  activeId: string | null;
  onChange: (id: string) => void;
}) {
  const active = groups.find((g) => g.id === activeId) ?? groups[0];
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className="flex min-w-0 items-center gap-2 rounded-full border border-[color-mix(in_srgb,var(--text)_8%,transparent)] bg-[color-mix(in_srgb,var(--text)_5%,transparent)] py-1.5 pl-1.5 pr-3 text-[14px] font-semibold text-[var(--text)] transition-colors active:scale-[0.98] touch-manipulation"
          aria-label="Trocar de turma"
        >
          <img src="/se-passou-e-ponto.png" alt="" className="h-7 w-7 shrink-0 rounded-full" />
          <span className="truncate">{active ? `Turma de ${active.label}` : "Escolher turma"}</span>
          <ChevronDown className="h-4 w-4 shrink-0 text-[var(--text-muted)]" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" sideOffset={8} className="min-w-[220px] rounded-2xl border-[color-mix(in_srgb,var(--text)_10%,transparent)] p-1.5 outline-none">
        {groups.map((g) => (
          <DropdownMenuItem
            key={g.id}
            onSelect={() => onChange(g.id)}
            className="flex items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-[14px] font-medium"
          >
            <span className="flex items-center gap-2">
              {g.label}
              {g.priority && (
                <span className="rounded-md bg-[#ff2d78]/15 px-1.5 py-0.5 text-[10px] font-bold text-[#ff2d78]">PRIO</span>
              )}
            </span>
            {g.id === active?.id ? (
              <Check className="h-4 w-4 text-[#ff2d78]" />
            ) : g.locked ? (
              <Lock className="h-3.5 w-3.5 text-[var(--text-muted)]" />
            ) : null}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/* -------------------------------- Início -------------------------------- */

export type RoundStep = { key: string; label: string; at: Date | null };

export function HomeScreen({
  eventDate,
  startTime,
  endTime,
  location,
  eyebrow,
  announcement,
  mainLimit,
  mainCount,
  waitCount,
  countUnknown,
  myStatus,
  myPosition,
  steps,
  now,
  primaryAction,
  secondaryAction,
  onOpenRules,
}: {
  eventDate: string;
  startTime?: string | null;
  endTime?: string | null;
  location?: string | null;
  eyebrow: string;
  announcement?: string | null;
  mainLimit: number;
  mainCount: number;
  waitCount: number;
  countUnknown: boolean;
  myStatus: "starter" | "reserve" | "out" | "guest-visitor";
  myPosition?: number;
  steps: RoundStep[];
  now: number;
  primaryAction?: { label: string; onClick: () => void; disabled?: boolean; busy?: boolean; icon?: "guest" };
  secondaryAction?: { label: string; onClick: () => void; tone?: "danger" | "muted"; disabled?: boolean };
  onOpenRules: () => void;
}) {
  const time = [hhmm(startTime), hhmm(endTime)].filter(Boolean).join(" – ");

  return (
    <div className="flex min-h-[calc(100dvh-172px-env(safe-area-inset-bottom,0px))] flex-col md:min-h-0">
      <Eyebrow>{eyebrow}</Eyebrow>
      <ScreenTitle>{formatEventTitle(eventDate)}</ScreenTitle>
      <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[14px] text-[var(--text-muted)]">
        {time && <span>{time}</span>}
        {time && location && <span aria-hidden>·</span>}
        {location && (
          <a
            href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(location)}`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 underline-offset-4 hover:underline"
          >
            <MapPin className="h-3.5 w-3.5" />
            {location}
          </a>
        )}
      </p>

      {announcement && (
        <p className="mt-3 rounded-2xl bg-[#ff2d78]/10 px-4 py-2.5 text-[13px] font-medium text-[#ff5c93]">{announcement}</p>
      )}

      <SeatRing
        limit={mainLimit}
        filled={countUnknown ? 0 : mainCount}
        mySeat={myStatus === "starter" ? myPosition : undefined}
      >
        {myStatus === "starter" ? (
          <>
            <p className="text-[11px] font-semibold tracking-[0.08em] text-[var(--text-muted)]">SUA VAGA</p>
            <p className="Oswald text-[54px] font-bold leading-[0.9] text-[var(--text)]">{myPosition ?? "✓"}{myPosition ? "º" : ""}</p>
            <p className="mt-1.5 text-[13px] font-semibold text-emerald-400">Confirmado</p>
          </>
        ) : myStatus === "reserve" ? (
          <>
            <p className="text-[11px] font-semibold tracking-[0.08em] text-[var(--text-muted)]">RESERVA</p>
            <p className="Oswald text-[54px] font-bold leading-[0.9] text-amber-400">{myPosition ?? "–"}{myPosition ? "º" : ""}</p>
            <p className="mt-1.5 text-[13px] font-semibold text-amber-400">Na fila</p>
          </>
        ) : countUnknown ? (
          <>
            <p className="text-[11px] font-semibold tracking-[0.08em] text-[var(--text-muted)]">VAGAS</p>
            <p className="Oswald text-[48px] font-bold leading-[0.9] text-[var(--text-muted)]">--</p>
            <p className="mt-1.5 text-[12px] text-[var(--text-muted)]">Entre para ver</p>
          </>
        ) : (
          <>
            <p className="text-[11px] font-semibold tracking-[0.08em] text-[var(--text-muted)]">
              {mainCount >= mainLimit ? "LISTA CHEIA" : "VAGAS LIVRES"}
            </p>
            <p className="Oswald text-[54px] font-bold leading-[0.9] text-[var(--text)]">
              {Math.max(0, mainLimit - mainCount)}
            </p>
            <p className="mt-1.5 text-[13px] font-semibold text-[var(--text-muted)]">
              {mainCount >= mainLimit ? "Entre na reserva" : "de " + mainLimit}
            </p>
          </>
        )}
      </SeatRing>

      <div className="mt-2 flex items-center justify-between text-[13px] text-[var(--text-muted)]">
        <span>
          {countUnknown ? (
            "Vagas visíveis após entrar"
          ) : (
            <>
              <b className="font-semibold text-[var(--text)]">
                {mainCount}/{mainLimit}
              </b>{" "}
              vagas · <b className="font-semibold text-amber-400">{waitCount}</b> na reserva
            </>
          )}
        </span>
        <button type="button" onClick={onOpenRules} className="-mr-2 px-2 py-1 text-[12.5px] font-semibold text-[#ff5c93] touch-manipulation">
          Regras ›
        </button>
      </div>

      <RoundSteps steps={steps} now={now} />

      {(primaryAction || secondaryAction) && (
        <div className="mt-auto pt-4">
          {primaryAction && (
            <button
              type="button"
              onClick={primaryAction.onClick}
              disabled={primaryAction.disabled || primaryAction.busy}
              className={cn(
                "flex h-[52px] w-full items-center justify-center gap-2.5 rounded-[18px] text-[15px] font-bold text-white transition-all active:scale-[0.98] touch-manipulation",
                primaryAction.disabled
                  ? "bg-[color-mix(in_srgb,var(--text)_8%,transparent)] text-[var(--text-muted)]"
                  : "bg-gradient-to-br from-[#ff2d78] to-[#ff4f8e] shadow-[0_12px_30px_rgba(255,45,120,0.35)]",
              )}
            >
              {primaryAction.busy ? (
                <Loader2 className="h-5 w-5 animate-spin" />
              ) : primaryAction.icon === "guest" ? (
                <UserPlus className="h-5 w-5" />
              ) : null}
              {primaryAction.label}
            </button>
          )}
          {secondaryAction && (
            <button
              type="button"
              onClick={secondaryAction.onClick}
              disabled={secondaryAction.disabled}
              className={cn(
                "mx-auto mt-1 block px-4 py-2 text-[13.5px] font-semibold touch-manipulation disabled:opacity-50",
                secondaryAction.tone === "danger" ? "text-[var(--text-muted)] hover:text-red-400" : "text-[var(--text-muted)] hover:text-[var(--text)]",
              )}
            >
              {secondaryAction.label}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

/** Anel com uma fatia por vaga de titular; a vaga do jogador fica em branco. */
function SeatRing({ limit, filled, mySeat, children }: { limit: number; filled: number; mySeat?: number; children: ReactNode }) {
  const size = 164;
  const r = 63;
  const c = 2 * Math.PI * r;
  const n = Math.max(1, Math.min(limit, 60));
  const gap = n > 30 ? 2.5 : 4.5;
  const seg = c / n;
  const arcs = Array.from({ length: n }, (_, i) => i);

  return (
    <div className="relative mx-auto mt-4 h-[164px] w-[164px]">
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90" aria-hidden>
        <defs>
          <linearGradient id="seat-grad" x1="0" x2="1" y1="0" y2="1">
            <stop offset="0" stopColor="#ff2d78" />
            <stop offset="1" stopColor="#ff7aa8" />
          </linearGradient>
        </defs>
        {arcs.map((i) => {
          const isMine = mySeat === i + 1;
          const on = i < filled;
          return (
            <circle
              key={i}
              cx={size / 2}
              cy={size / 2}
              r={r}
              fill="none"
              stroke={isMine ? "#fff" : on ? "url(#seat-grad)" : "color-mix(in srgb, var(--text) 10%, transparent)"}
              strokeWidth={isMine ? 13 : 9}
              strokeDasharray={`${seg - gap} ${c - (seg - gap)}`}
              strokeDashoffset={-i * seg}
              className={isMine ? "drop-shadow-[0_0_8px_rgba(255,255,255,0.6)]" : undefined}
            />
          );
        })}
      </svg>
      <div className="absolute inset-0 grid place-items-center text-center">
        <div>{children}</div>
      </div>
    </div>
  );
}

function RoundSteps({ steps, now }: { steps: RoundStep[]; now: number }) {
  const valid = steps.filter((s) => s.at && !isNaN(s.at.getTime()));
  if (valid.length === 0) return null;
  let current = -1;
  valid.forEach((s, i) => {
    if (s.at && now >= s.at.getTime()) current = i;
  });
  const lastDone = current === valid.length - 1;
  const fillPct = valid.length > 1 ? (Math.max(0, current) / (valid.length - 1)) * 100 : 0;

  return (
    <div className="mt-4">
      <div className="relative flex justify-between">
        <div className="absolute left-[35px] right-[35px] top-[10px] h-0.5 rounded-full bg-[color-mix(in_srgb,var(--text)_8%,transparent)]">
          <div
            className="h-full rounded-full bg-gradient-to-r from-[#ff2d78] to-[#ff7aa8] transition-[width] duration-700"
            style={{ width: `${fillPct}%` }}
          />
        </div>
        {valid.map((s, i) => {
          const done = i < current || (lastDone && i === current);
          const isCurrent = i === current && !lastDone;
          return (
            <div key={s.key} className="relative z-10 flex w-[70px] flex-col items-center text-center">
              {isCurrent ? (
                <span className="grid h-[22px] w-[22px] place-items-center drop-shadow-[0_0_10px_rgba(255,45,120,0.8)]">
                  <VolleyBall />
                </span>
              ) : (
                <span
                  className={cn(
                    "mt-[6px] h-2.5 w-2.5 rounded-full",
                    done ? "bg-[#ff2d78]" : "bg-[color-mix(in_srgb,var(--text)_16%,var(--bg))]",
                  )}
                />
              )}
              <span
                className={cn(
                  "mt-2 text-[11px] font-semibold leading-tight",
                  isCurrent ? "text-[var(--text)]" : done ? "text-[var(--text-muted)]" : "text-[color-mix(in_srgb,var(--text-muted)_70%,transparent)]",
                )}
              >
                {s.label}
              </span>
              <span className="mt-0.5 text-[10px] text-[color-mix(in_srgb,var(--text-muted)_75%,transparent)]">
                {isCurrent ? "agora" : formatStepTime(s.at)}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export { formatCountdown };

/* -------------------------------- Times -------------------------------- */

type TeamPlayer = { id?: string; player_id?: string; name?: string; player_name?: string; avatar_path?: string | null; player_avatar_path?: string | null; avatar_url?: string | null; player_avatar_url?: string | null; position?: string | null };
type Team = { id?: string; name?: string; team_number?: number; players?: TeamPlayer[] };

export function TeamsScreen({
  eyebrow,
  teams,
  meId,
  avatarUrlFor,
  onOpenPlayer,
  emptyState,
}: {
  eyebrow: string;
  teams: Team[];
  meId?: string | null;
  avatarUrlFor: (playerId?: string) => string | null;
  onOpenPlayer: (p: any) => void;
  emptyState?: ReactNode;
}) {
  const isMine = (p: TeamPlayer) => !!meId && (p.player_id === meId || p.id === meId);
  const myIdx = Math.max(0, teams.findIndex((t) => (t.players || []).some(isMine)));
  const [idx, setIdx] = useState(myIdx);
  useEffect(() => setIdx(myIdx), [myIdx, teams.length]);

  const touch = useRef<{ x: number; y: number } | null>(null);
  const team = teams[idx];
  const perTeam = teams[0]?.players?.length ?? 0;

  return (
    <div>
      <Eyebrow>{eyebrow}</Eyebrow>
      <ScreenTitle>Times</ScreenTitle>
      {teams.length > 0 && (
        <p className="mt-1.5 text-[14px] text-[var(--text-muted)]">
          {teams.length} times{perTeam ? ` · ${perTeam} por time` : ""}
        </p>
      )}

      {teams.length === 0 ? (
        emptyState
      ) : (
        <>
          <div className="mt-4">
            <Segmented
              value={idx}
              onChange={setIdx}
              options={teams.map((t, i) => ({
                value: i,
                label: (
                  <span className="inline-flex items-center gap-1.5">
                    {i === myIdx && (t.players || []).some(isMine) && <span className="h-1.5 w-1.5 rounded-full bg-[#ff2d78]" />}
                    {t.name || `Time ${t.team_number || i + 1}`}
                  </span>
                ),
              }))}
            />
          </div>

          <ul
            className="mt-2"
            onTouchStart={(e) => (touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY })}
            onTouchEnd={(e) => {
              const t0 = touch.current;
              touch.current = null;
              if (!t0) return;
              const dx = e.changedTouches[0].clientX - t0.x;
              const dy = e.changedTouches[0].clientY - t0.y;
              if (Math.abs(dx) < 50 || Math.abs(dx) < Math.abs(dy)) return;
              setIdx((i) => (dx < 0 ? Math.min(teams.length - 1, i + 1) : Math.max(0, i - 1)));
            }}
          >
            {(team?.players || []).map((p, i) => {
              const name = p.name || p.player_name || "Jogador";
              const mine = isMine(p);
              return (
                <li key={p.id || p.player_id || i}>
                  <button
                    type="button"
                    onClick={() => onOpenPlayer(p)}
                    className="flex h-12 w-full items-center gap-3.5 border-b border-[color-mix(in_srgb,var(--text)_6%,transparent)] text-left active:opacity-70 touch-manipulation"
                  >
                    <PlayerAvatar
                      path={p.avatar_path || p.player_avatar_path || null}
                      url={p.avatar_url || p.player_avatar_url || avatarUrlFor(p.player_id || p.id) || null}
                      name={name}
                      className={cn("h-[34px] w-[34px] text-[12px]", mine && "ring-2 ring-[#ff2d78]")}
                    />
                    <span className={cn("min-w-0 flex-1 truncate text-[15px] text-[var(--text)]", mine ? "font-bold" : "font-medium")}>
                      {name}
                    </span>
                    {mine && (
                      <span className="rounded-full bg-[#ff2d78]/12 px-2.5 py-1 text-[11.5px] font-bold text-[#ff5c93]">Você</span>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
          {teams.length > 1 && (
            <p className="mt-3 text-center text-[12.5px] text-[color-mix(in_srgb,var(--text-muted)_75%,transparent)] md:hidden">
              Deslize para ver os outros times
            </p>
          )}
        </>
      )}
    </div>
  );
}

/* -------------------------------- Lista -------------------------------- */

type Reg = { id?: string; player_id?: string; player_name?: string; is_guest?: boolean; [k: string]: any };

export function ListScreen({
  eyebrow,
  title,
  starters,
  reserves,
  mainLimit,
  meId,
  onOpenPlayer,
  shareText,
}: {
  eyebrow: string;
  title: string;
  starters: Reg[];
  reserves: Reg[];
  mainLimit: number;
  meId?: string | null;
  onOpenPlayer: (r: Reg) => void;
  shareText: string;
}) {
  const [tab, setTab] = useState<"main" | "wait">("main");
  const rows = tab === "main" ? starters : reserves;
  const half = Math.ceil(rows.length / 2);
  const hasGuest = rows.some((r) => r.is_guest);

  const share = async () => {
    try {
      if (navigator.share) {
        await navigator.share({ title, text: shareText });
        return;
      }
      await navigator.clipboard.writeText(shareText);
      toast.success("Lista copiada para enviar no grupo.");
    } catch (e: any) {
      if (e?.name !== "AbortError") toast.error("Não foi possível compartilhar a lista.");
    }
  };

  return (
    <div>
      <Eyebrow>{eyebrow}</Eyebrow>
      <ScreenTitle
        right={
          <button
            type="button"
            onClick={share}
            aria-label="Compartilhar lista"
            className="mb-1 grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[color-mix(in_srgb,var(--text)_6%,transparent)] text-[var(--text)] active:scale-95 touch-manipulation"
          >
            <Share2 className="h-[18px] w-[18px]" />
          </button>
        }
      >
        Lista
      </ScreenTitle>

      <div className="mt-4">
        <Segmented
          value={tab}
          onChange={setTab}
          options={[
            { value: "main", label: `Titulares · ${starters.length}/${mainLimit}` },
            { value: "wait", label: `Reserva · ${reserves.length}` },
          ]}
        />
      </div>

      {rows.length === 0 ? (
        <EmptyState
          icon={<Users className="h-6 w-6" />}
          title={tab === "main" ? "Ninguém na lista ainda" : "Ninguém na reserva"}
          text={tab === "main" ? "Os nomes aparecem aqui assim que as inscrições começarem." : "Quando a lista lotar, a fila de reserva aparece aqui."}
        />
      ) : (
        <ol
          className="mt-3 grid grid-flow-col grid-cols-2 gap-x-5"
          style={{ gridTemplateRows: `repeat(${half}, auto)` }}
        >
          {rows.map((r, i) => {
            const mine = !!meId && r.player_id === meId && !r.is_guest;
            return (
              <li key={r.id || i} className="min-w-0">
                <button
                  type="button"
                  onClick={() => onOpenPlayer(r)}
                  className={cn(
                    "flex h-9 w-full min-w-0 items-center gap-2.5 border-b border-[color-mix(in_srgb,var(--text)_6%,transparent)] text-left text-[13.5px] active:opacity-70 touch-manipulation",
                    mine ? "font-bold text-[#ff5c93]" : "text-[var(--text)]",
                  )}
                >
                  <span
                    className={cn(
                      "Oswald w-5 shrink-0 text-right text-[13px] font-semibold",
                      mine ? "text-[#ff5c93]" : tab === "wait" ? "text-amber-400" : "text-[color-mix(in_srgb,var(--text-muted)_70%,transparent)]",
                    )}
                  >
                    {tab === "wait" ? `R${i + 1}` : i + 1}
                  </span>
                  <span className="truncate">{mine ? "Você" : shortName(r.player_name)}</span>
                  {r.is_guest && <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-sky-400" aria-label="Convidado" />}
                </button>
              </li>
            );
          })}
        </ol>
      )}

      {rows.length > 0 && (
        <p className="mt-3 flex justify-center gap-4 text-[12px] text-[var(--text-muted)]">
          {hasGuest && (
            <span className="inline-flex items-center gap-1.5">
              <span className="h-1.5 w-1.5 rounded-full bg-sky-400" /> Convidado
            </span>
          )}
          <span>{tab === "main" ? "Ordem de inscrição" : "Sobe por ordem se alguém sair"}</span>
        </p>
      )}
    </div>
  );
}
