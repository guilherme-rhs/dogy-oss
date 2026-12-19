import { useEffect, useRef } from "react";
import { useLocation } from "react-router-dom";

/** Below this width the menu and the side panel float over the page. */
export const DRAWER_QUERY = "(max-width: 61.99em)";

export const MENU_BUTTON_ID = "mobile-menu-button";

interface Options {
  /** The menu or the side panel is open. */
  opened: boolean;
  drawerOpened: boolean;
  close: () => void;
}

/**
 * Closes the floating panels when the user picks a destination or presses
 * Escape. Escape in a menu or a dialog opened from a panel closes only that.
 */
export function useMobilePanels({ opened, drawerOpened, close }: Options) {
  const { pathname } = useLocation();
  const closeRef = useRef(close);
  closeRef.current = close;

  // Not on the first load: a link to a comment opens the side panel then.
  const lastPathRef = useRef(pathname);
  useEffect(() => {
    if (lastPathRef.current === pathname) return;
    lastPathRef.current = pathname;
    if (window.matchMedia(DRAWER_QUERY).matches) closeRef.current();
  }, [pathname]);

  useEffect(() => {
    if (!opened) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      if (!window.matchMedia(DRAWER_QUERY).matches) return;
      const target = event.target as Element | null;
      if (target?.closest?.('[role="dialog"], [role="menu"], [data-portal]')) {
        return;
      }
      closeRef.current();
      if (drawerOpened) document.getElementById(MENU_BUTTON_ID)?.focus();
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [opened, drawerOpened]);
}
