import { cn } from "@/lib/utils";
import { House, Users, ListOrdered } from "lucide-react";

export type TabId = "inicio" | "lista" | "times";

/** Navegação inferior mobile: cápsula flutuante; a aba ativa mostra o nome. */
export function MobileNavBar({
  activeTab,
  setActiveTab,
  isVisible = true,
}: {
  activeTab: TabId;
  setActiveTab: (tab: TabId) => void;
  isVisible?: boolean;
}) {
  const tabs = [
    { id: "inicio", label: "Início", icon: House },
    { id: "times", label: "Times", icon: Users },
    { id: "lista", label: "Lista", icon: ListOrdered },
  ] as const;

  return (
    <nav
      aria-label="Navegação inferior mobile"
      className={cn(
        "fixed left-1/2 z-50 flex -translate-x-1/2 gap-1 rounded-full border border-[color-mix(in_srgb,var(--text)_8%,transparent)] bg-[color-mix(in_srgb,var(--card-bg)_88%,transparent)] p-1.5 shadow-[0_10px_40px_rgba(0,0,0,0.45)] backdrop-blur-xl transition-all duration-300 md:hidden",
        "bottom-[calc(16px+env(safe-area-inset-bottom,0px))]",
        !isVisible && "pointer-events-none translate-y-[160%] opacity-0",
      )}
    >
      {tabs.map(({ id, label, icon: Icon }) => {
        const isActive = activeTab === id;
        return (
          <button
            key={id}
            type="button"
            onClick={() => setActiveTab(id as TabId)}
            aria-current={isActive ? "page" : undefined}
            aria-label={label}
            className={cn(
              "flex h-12 items-center gap-2 rounded-full px-5 text-[13.5px] font-semibold transition-all duration-200 touch-manipulation select-none",
              isActive
                ? "bg-[var(--text)] text-[var(--bg)]"
                : "text-[var(--text-muted)] hover:text-[var(--text)]",
            )}
          >
            <Icon className="h-5 w-5" strokeWidth={isActive ? 2.2 : 1.8} />
            {isActive && <span>{label}</span>}
          </button>
        );
      })}
    </nav>
  );
}
