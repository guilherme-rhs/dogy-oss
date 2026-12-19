import { matchIntegrationLink } from "@dogy/editor-ext";
import type { Integration } from "@/features/integration/types/integration.types";
import { queryClient } from "@/main.tsx";

// Reads the cache the page editor prefetches; a cold cache keeps an ordinary link.
export function matchInstalledIntegrationLink(url: string) {
  const installed =
    queryClient.getQueryData<Integration[]>(["installed-integrations"]) ?? [];
  const unfurlHosts = Object.fromEntries(
    installed
      .filter((integration) => integration.unfurlHosts)
      .map((integration) => [integration.type, integration.unfurlHosts]),
  );
  const match = matchIntegrationLink(url, unfurlHosts);
  return match && installed.some((integration) => integration.type === match.provider)
    ? match
    : null;
}
