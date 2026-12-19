import { Button } from "@mantine/core";
import { IconLayoutGrid } from "@tabler/icons-react";
import { Link, Outlet, useParams } from "react-router-dom";
import { EmptyState } from "@/components/ui/empty-state.tsx";
import {
  SpaceCaslAction,
  SpaceCaslSubject,
} from "@/features/space/permissions/permissions.type.ts";
import { useSpaceAbility } from "@/features/space/permissions/use-space-ability.ts";
import { useGetSpaceBySlugQuery } from "@/features/space/queries/space-query.ts";
import type { SpaceContext } from "../space-modules";

export function SpaceNotFound() {
  return (
    <EmptyState
      icon={IconLayoutGrid}
      title="Espaço não encontrado"
      description="Ele não existe ou você não participa dele."
      action={
        <Button component={Link} to="/home" variant="default">
          Ir para o Início
        </Button>
      }
    />
  );
}

/** Gives the space of the address to the modules, or says that it is closed. */
export function SpaceModule() {
  const { spaceSlug } = useParams();
  const { data: space, isError } = useGetSpaceBySlugQuery(spaceSlug);
  const ability = useSpaceAbility(space?.membership?.permissions);

  if (isError) {
    return <SpaceNotFound />;
  }
  if (!space) return null;

  const context: SpaceContext = {
    space,
    canEdit: ability.can(SpaceCaslAction.Manage, SpaceCaslSubject.Page),
  };
  // A new key clears filters and open forms when the space changes.
  return <Outlet key={space.id} context={context} />;
}
