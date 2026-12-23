import { SpaceModule } from "@/features/dogy/components/space-module";
import { lazy, Suspense, useEffect } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import Layout from "@/components/layouts/global/layout.tsx";
import WorkspaceLocaleLayout from "@/features/workspace/components/workspace-locale-layout.tsx";
import { Error404 } from "@/components/ui/error-404.tsx";
import { PageRoute } from "@/pages/page/page-route";
import { MAIN_CONTENT_ID } from "@/components/ui/skip-to-main.tsx";
import { lazyWithPrefetch, prefetchLazyComponents } from "@/lib/lazy-prefetch.ts";
import { useTranslation } from "react-i18next";
import { useTrackOrigin } from "@/hooks/use-track-origin";
import { usePrintColorScheme } from "@/hooks/use-print-color-scheme";


const SetupWorkspace = lazyWithPrefetch(() => import("@/pages/auth/setup-workspace.tsx"));
const LoginPage = lazyWithPrefetch(() => import("@/pages/auth/login"));
const Home = lazyWithPrefetch(() => import("@/pages/dashboard/home"));
const AccountSettings = lazyWithPrefetch(
  () => import("@/pages/settings/account/account-settings"),
);
const WorkspaceMembers = lazyWithPrefetch(
  () => import("@/pages/settings/workspace/workspace-members"),
);
const WorkspaceSettings = lazyWithPrefetch(
  () => import("@/pages/settings/workspace/workspace-settings"),
);
const Groups = lazyWithPrefetch(() => import("@/pages/settings/group/groups"));
const GroupInfo = lazyWithPrefetch(() => import("./pages/settings/group/group-info"));
const Spaces = lazyWithPrefetch(() => import("@/pages/settings/space/spaces.tsx"));
const AccountPreferences = lazyWithPrefetch(
  () => import("@/pages/settings/account/account-preferences.tsx"),
);
const SpaceHome = lazyWithPrefetch(() => import("@/pages/space/space-home.tsx"));
const Overview = lazyWithPrefetch(() => import("@/pages/dogy/overview"));
const PageRedirect = lazyWithPrefetch(() => import("@/pages/page/page-redirect.tsx"));
const InviteSignup = lazyWithPrefetch(() => import("@/pages/auth/invite-signup.tsx"));
const ForgotPassword = lazyWithPrefetch(() => import("@/pages/auth/forgot-password.tsx"));
const PasswordReset = lazyWithPrefetch(() => import("./pages/auth/password-reset"));
const SharedPage = lazyWithPrefetch(() => import("@/pages/share/shared-page.tsx"));
const Shares = lazyWithPrefetch(() => import("@/pages/settings/shares/shares.tsx"));
const ShareLayout = lazyWithPrefetch(
  () => import("@/features/share/components/share-layout.tsx"),
);
const ShareRedirect = lazyWithPrefetch(() => import("@/pages/share/share-redirect.tsx"));
const PublicSpacePage = lazyWithPrefetch(
  () => import("@/pages/public-space/public-space-page.tsx"),
);
const PublicSpaceLayout = lazyWithPrefetch(
  () => import("@/features/public-space/components/public-space-layout.tsx"),
);
const PublicSpaceDirectoryPage = lazyWithPrefetch(
  () => import("@/pages/public-space/public-space-directory-page.tsx"),
);
const SpacesPage = lazyWithPrefetch(() => import("@/pages/spaces/spaces.tsx"));
const SpaceTrash = lazyWithPrefetch(() => import("@/pages/space/space-trash.tsx"));
const FavoritesPage = lazyWithPrefetch(() => import("@/pages/favorites/favorites-page"));
const UserProfilePage = lazyWithPrefetch(() => import("@/pages/user/user-profile-page"));
const Management = lazyWithPrefetch(() => import("@/pages/dogy/management"));
const Projects = lazyWithPrefetch(() => import("@/pages/dogy/projects"));
const Meetings = lazyWithPrefetch(() => import("@/pages/dogy/meetings"));
const MeetingPage = lazyWithPrefetch(() => import("@/pages/dogy/meeting"));
const Brain = lazyWithPrefetch(() => import("@/pages/dogy/brain"));
const GeneralBrain = lazyWithPrefetch(() => import("@/pages/dogy/general-brain"));
const About = lazyWithPrefetch(() => import("@/pages/dogy/about"));
const AccessTokensPage = lazyWithPrefetch(
  () => import("@/pages/dogy/access-tokens"),
);
const TranscriptionPage = lazyWithPrefetch(
  () => import("@/pages/dogy/transcription"),
);
const ExtensionPage = lazyWithPrefetch(() => import("@/pages/dogy/extension"));
const AgentsPage = lazyWithPrefetch(() => import("@/pages/dogy/agents"));
const AgentSignInPage = lazyWithPrefetch(
  () => import("@/pages/dogy/agent-sign-in"),
);
const RoomPage = lazyWithPrefetch(() => import("@/pages/dogy/room"));
const OldAddress = lazyWithPrefetch(() => import("@/pages/dogy/old-address"));
const LabelPage = lazyWithPrefetch(() => import("@/pages/label/label-page"));
const Integrations = lazyWithPrefetch(
  () => import("@/features/integration/pages/integrations.tsx"),
);
const Connections = lazyWithPrefetch(
  () => import("@/features/integration/pages/connections.tsx"),
);
// Dev-only component gallery; production builds drop it.
const UiKitPage = import.meta.env.DEV
  ? lazy(() => import("@/theme/ui-kit/ui-kit-page"))
  : null;

export default function App() {
  const { t } = useTranslation();
  useTrackOrigin();
  usePrintColorScheme();

  useEffect(() => {
    // the dev server would transform every route module on each reload
    if (import.meta.env.DEV) {
      return;
    }
    const timer = setTimeout(prefetchLazyComponents, 3000);
    return () => clearTimeout(timer);
  }, []);

  return (
    <Suspense fallback={null}>
      <Routes>
        <Route index element={<Navigate to="/home" />} />

        <Route element={<WorkspaceLocaleLayout />}>
          <Route path={"/login"} element={<LoginPage />} />
          <Route path={"/invites/:invitationId"} element={<InviteSignup />} />
          <Route path={"/forgot-password"} element={<ForgotPassword />} />
          <Route path={"/password-reset"} element={<PasswordReset />} />

          <Route element={<ShareLayout />}>
            <Route
              path={"/share/:shareId/p/:pageSlug"}
              element={<SharedPage />}
            />
            <Route path={"/share/p/:pageSlug"} element={<SharedPage />} />
          </Route>
          <Route path={"/share/:shareId"} element={<ShareRedirect />} />

          <Route path={"/about"} element={<About open />} />
          <Route path={"/docs"} element={<PublicSpaceDirectoryPage />} />
          <Route element={<PublicSpaceLayout />}>
            <Route path={"/docs/:spaceSlug"} element={<PublicSpacePage />} />
            <Route
              path={"/docs/:spaceSlug/:pageSlug"}
              element={<PublicSpacePage />}
            />
          </Route>

          <Route
            path="*"
            element={
              <>
                <main id={MAIN_CONTENT_ID} tabIndex={-1}>
                  <Error404 />
                </main>
              </>
            }
          />
        </Route>

        <Route path={"/setup/register"} element={<SetupWorkspace />} />

        {UiKitPage && <Route path={"/dev/ui-kit"} element={<UiKitPage />} />}
        <Route path={"/p/:pageSlug"} element={<PageRedirect />} />
        <Route path={"/oauth/consent"} element={<AgentSignInPage />} />

        <Route element={<Layout />}>
          <Route path={"/home"} element={<Home />} />
          <Route path={"/gestao"} element={<OldAddress />} />
          <Route path={"/reunioes"} element={<OldAddress />} />
          <Route path={"/reunioes/:meetingId"} element={<OldAddress />} />
          <Route path={"/cerebro"} element={<OldAddress />} />
          <Route path={"/cerebro-geral"} element={<GeneralBrain />} />
          <Route path={"/spaces"} element={<SpacesPage />} />
          <Route path={"/favorites"} element={<FavoritesPage />} />
          <Route path={"/people/:userId"} element={<UserProfilePage />} />
          <Route path={"/labels/:labelName"} element={<LabelPage />} />
          <Route path={"/s/:spaceSlug"} element={<SpaceHome />} />
          <Route path={"/s/:spaceSlug/trash"} element={<SpaceTrash />} />
          <Route element={<SpaceModule />}>
            <Route path={"/s/:spaceSlug/sala"} element={<RoomPage />} />
            <Route path={"/s/:spaceSlug/visao-geral"} element={<Overview />} />
            <Route path={"/s/:spaceSlug/gestao"} element={<Management />} />
            <Route path={"/s/:spaceSlug/projetos"} element={<Projects />} />
            <Route path={"/s/:spaceSlug/reunioes"} element={<Meetings />} />
            <Route
              path={"/s/:spaceSlug/reunioes/:meetingId"}
              element={<MeetingPage />}
            />
            <Route path={"/s/:spaceSlug/cerebro"} element={<Brain />} />
          </Route>
          <Route
            path={"/s/:spaceSlug/p/:pageSlug"}
            element={<PageRoute />}
          />

          <Route path={"/settings"}>
            <Route path={"account/profile"} element={<AccountSettings />} />
            <Route
              path={"account/preferences"}
              element={<AccountPreferences />}
            />
            <Route path={"account/connections"} element={<Connections />} />
            <Route path={"account/tokens"} element={<AccessTokensPage />} />
            <Route path={"account/agents"} element={<AgentsPage />} />
            <Route
              path={"account/transcription"}
              element={<TranscriptionPage />}
            />
            <Route path={"account/extension"} element={<ExtensionPage />} />
            <Route path={"workspace"} element={<WorkspaceSettings />} />
            <Route path={"members"} element={<WorkspaceMembers />} />
            <Route path={"groups"} element={<Groups />} />
            <Route path={"groups/:groupId"} element={<GroupInfo />} />
            <Route path={"spaces"} element={<Spaces />} />
            <Route path={"sharing"} element={<Shares />} />
            <Route path={"integrations"} element={<Integrations />} />
            <Route path={"about"} element={<About />} />
          </Route>
        </Route>
      </Routes>
    </Suspense>
  );
}
