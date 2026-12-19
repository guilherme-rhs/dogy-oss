// Mantine CSS sits in @layer mantine, so the app's unlayered styles win over it.
import "@mantine/core/styles.layer.css";
import "@mantine/spotlight/styles.layer.css";
import "@mantine/notifications/styles.layer.css";
import '@mantine/dates/styles.layer.css';
import "@/styles/a11y-overrides.css";

import ReactDOM from "react-dom/client";
import App from "./App.tsx";
import { mantineCssResolver, theme } from "@/theme";
import { MantineProvider } from "@mantine/core";
import { BrowserRouter } from "react-router-dom";
import { ModalsProvider } from "@mantine/modals";
import { Notifications } from "@mantine/notifications";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { HelmetProvider } from "react-helmet-async";
import "./i18n";
import { installChunkLoadRecovery } from "@/lib/chunk-load-recovery.ts";
import { trackVisualViewport } from "@/lib/visual-viewport.ts";
import { AppErrorBoundary } from "@/components/ui/app-error-boundary.tsx";
import { DatesLocaleProvider } from "@/components/dates-locale-provider";
import { dogyModalsProviderProps } from "@/theme/modals-provider";
import { dogyNotificationsProps, keepErrorsOpen } from "@/theme/notifications";

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnMount: false,
      refetchOnWindowFocus: false,
      retry: false,
      staleTime: 5 * 60 * 1000,
    },
  },
});

installChunkLoadRecovery();
trackVisualViewport();
keepErrorsOpen();

const container = document.getElementById("root") as HTMLElement;
const root = (container as any).__reactRoot ??= ReactDOM.createRoot(container);

root.render(
  <BrowserRouter>
    <MantineProvider theme={theme} cssVariablesResolver={mantineCssResolver}>
      <DatesLocaleProvider>
        <ModalsProvider {...dogyModalsProviderProps}>
          <QueryClientProvider client={queryClient}>
            <Notifications position="bottom-center" limit={3} zIndex={10000} {...dogyNotificationsProps} />
            <HelmetProvider>
              <AppErrorBoundary>
                <App />
              </AppErrorBoundary>
            </HelmetProvider>
          </QueryClientProvider>
        </ModalsProvider>
      </DatesLocaleProvider>
    </MantineProvider>
  </BrowserRouter>,
);
