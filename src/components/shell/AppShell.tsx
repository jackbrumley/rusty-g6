import type { AppRoute } from "../../app/routes";
import type { ComponentChildren } from "preact";
import { IconCopy, IconMinus, IconSquare, IconX } from "@tabler/icons-preact";
import { useI18n, type TranslationKey } from "../../i18n";

interface AppShellProps {
  activeTab: AppRoute;
  isMaximized: boolean;
  onNavigate: (route: AppRoute) => void;
  onMinimize: () => Promise<void>;
  onToggleMaximize: () => Promise<void>;
  onClose: () => Promise<void>;
  onTitleBarMouseDown: (e: MouseEvent) => Promise<void>;
  onTitleBarDoubleClick: (e: MouseEvent) => Promise<void>;
  onResizeMouseDown: (direction: "NorthWest" | "NorthEast" | "SouthWest" | "SouthEast") => (e: MouseEvent) => Promise<void>;
  children: ComponentChildren;
}

const TABS: { route: AppRoute; labelKey: TranslationKey }[] = [
  { route: "status", labelKey: "tab.status" },
  { route: "profiles", labelKey: "tab.profiles" },
  { route: "sound", labelKey: "tab.sound" },
  { route: "eq", labelKey: "tab.eq" },
  { route: "mic", labelKey: "tab.mic" },
  { route: "device", labelKey: "tab.device" },
  { route: "settings", labelKey: "tab.settings" },
];

export function AppShell({
  activeTab,
  isMaximized,
  onNavigate,
  onMinimize,
  onToggleMaximize,
  onClose,
  onTitleBarMouseDown,
  onTitleBarDoubleClick,
  onResizeMouseDown,
  children,
}: AppShellProps) {
  const { t } = useI18n();
  const activeIndex = TABS.findIndex((tab) => tab.route === activeTab);
  return (
    <div class="app-shell">
      <div class="resize-overlay" data-no-drag="true">
        <div class="resize-corner resize-corner-nw" data-no-drag="true" onMouseDown={(event) => void onResizeMouseDown("NorthWest")(event)} />
        <div class="resize-corner resize-corner-ne" data-no-drag="true" onMouseDown={(event) => void onResizeMouseDown("NorthEast")(event)} />
        <div class="resize-corner resize-corner-sw" data-no-drag="true" onMouseDown={(event) => void onResizeMouseDown("SouthWest")(event)} />
        <div class="resize-corner resize-corner-se" data-no-drag="true" onMouseDown={(event) => void onResizeMouseDown("SouthEast")(event)} />
      </div>

      <div
        class="title-bar"
        onMouseDown={onTitleBarMouseDown}
        onDblClick={onTitleBarDoubleClick}
      >
        <div class="title-bar-title">Rusty G6</div>
        <div class="title-bar-controls">
          <button class="title-bar-button minimize" onClick={onMinimize} aria-label={t("window.minimize")}>
            <IconMinus size={14} stroke={2.3} aria-hidden="true" />
          </button>
          <button class="title-bar-button" onClick={onToggleMaximize} aria-label={t("window.maximize")}>
            {isMaximized ? (
              <IconCopy size={13} stroke={2.3} aria-hidden="true" />
            ) : (
              <IconSquare size={13} stroke={2.3} aria-hidden="true" />
            )}
          </button>
          <button class="title-bar-button close" onClick={onClose} aria-label={t("window.close")}>
            <IconX size={14} stroke={2.3} aria-hidden="true" />
          </button>
        </div>
      </div>

      <div class="app-body-shell" data-no-drag="true">
        <div class="tab-nav-shell">
          <nav class="tab-nav">
            {TABS.map((tab) => (
              <button
                key={tab.route}
                class={`tab-button ${activeTab === tab.route ? "active" : ""}`}
                aria-current={activeTab === tab.route ? "page" : undefined}
                onClick={() => onNavigate(tab.route)}
              >
                {t(tab.labelKey)}
              </button>
            ))}
            {activeIndex >= 0 && (
              <span
                class="tab-indicator"
                style={{ left: `${((activeIndex + 0.5) / TABS.length) * 100}%` }}
                aria-hidden="true"
              />
            )}
          </nav>
        </div>

        <div class="workspace-shell">{children}</div>
      </div>
    </div>
  );
}
