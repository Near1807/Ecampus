import { Outlet } from "react-router-dom";
import { useIsMobile } from "../hooks/useIsMobile";
import { MobileNav } from "../components/layout/MobileNav";
import { TopBar } from "../components/layout/TopBar";
import { DEFAULT_ACCENT } from "../theme/tokens";

/**
 * Frame shared by the pages that need the navigation bar: the TopBar on top on desktop,
 * the MobileNav at the bottom on mobile, and the current page in between.
 * The page area scrolls by itself, so the bar always stays visible.
 *
 * @returns The navigation bar and the page matching the current address.
 */
export function AppLayout() {
    const isMobile = useIsMobile(640);
    return (
        <div className="flex h-dvh flex-col">
            {/* Ordinateur : barre en haut. Mobile : barre en bas. */}
            {!isMobile && <TopBar accent={DEFAULT_ACCENT} />}
            <div className="min-h-0 flex-1 overflow-y-auto">
                <Outlet />
            </div>
            {isMobile && <MobileNav accent={DEFAULT_ACCENT} />}
        </div>
    );
}
