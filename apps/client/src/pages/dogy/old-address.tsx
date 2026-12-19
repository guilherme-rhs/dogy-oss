import { Button } from "@mantine/core";
import { IconLink } from "@tabler/icons-react";
import {
  Link,
  Navigate,
  useLocation,
  useParams,
  useSearchParams,
} from "react-router-dom";
import { EmptyState } from "@/components/ui/empty-state.tsx";
import { useGraph } from "@/features/dogy/dogy-api";
import {
  LAST_SPACE_KEY,
  SpaceModulePath,
  spaceModuleUrl,
} from "@/features/dogy/space-modules";
import { useGetSpacesQuery } from "@/features/space/queries/space-query";

/** Addresses from before the modules lived in a space, such as /gestao. */
export default function OldAddress() {
  const { meetingId } = useParams();
  const [params] = useSearchParams();
  const id = meetingId ?? params.get("item") ?? params.get("foco");
  return id ? <OldItem id={id} /> : <OldModule />;
}

const useModule = () =>
  useLocation().pathname.split("/")[1].toLowerCase() as SpaceModulePath;

function OldItem({ id }: { id: string }) {
  const module = useModule();
  const { data: graph, isError } = useGraph();
  const node = graph?.nodes.find((other) => other.id === id);

  if (node) {
    const url =
      module === "cerebro"
        ? `${spaceModuleUrl(node.spaceSlug, module)}?foco=${id}`
        : node.url;
    return <Navigate to={url} replace />;
  }
  if (!graph && !isError) return null;
  return (
    <EmptyState
      icon={IconLink}
      title="Não encontrei este item"
      description="Ele foi excluído ou está em um espaço do qual você não participa."
      action={
        <Button component={Link} to="/home" variant="default">
          Ir para o Início
        </Button>
      }
    />
  );
}

function OldModule() {
  const module = useModule();
  const { data: spaces, isError } = useGetSpacesQuery({
    limit: 100,
    status: "active",
  });
  if (!spaces && !isError) return null;

  const slugs = spaces?.items.map(({ slug }) => slug) ?? [];
  const last = localStorage.getItem(LAST_SPACE_KEY);
  const slug = last && slugs.includes(last) ? last : slugs[0];
  return (
    <Navigate to={slug ? spaceModuleUrl(slug, module) : "/home"} replace />
  );
}
