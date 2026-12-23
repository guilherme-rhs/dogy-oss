import { DocumentTitle } from "@/components/ui/document-title.tsx";
import SettingsTitle from "@/components/settings/settings-title.tsx";
import { AgentsPanel } from "@/features/dogy/agents/agents-panel";

export default function AgentsPage() {
  return (
    <>
      <DocumentTitle title="Agentes" />
      <SettingsTitle title="Agentes" />
      <AgentsPanel />
    </>
  );
}
