import { Button, Modal } from "@mantine/core";
import { ModalFooter } from "@/components/ui/modal-footer.tsx";
import { type AgentSpace, useCreateInternalAgent } from "./agents-api";
import {
  PermissionFields,
  toPermissions,
  usePermissionForm,
} from "./permission-fields";

/** An agent that needs no program: Dogy runs it. */
export function NewInternalAgent({
  spaces,
  onClose,
  onCreated,
}: {
  spaces: AgentSpace[];
  onClose: () => void;
  onCreated: (id: string) => void;
}) {
  const create = useCreateInternalAgent();
  const form = usePermissionForm(
    { canCreate: true },
    ({ canCreate, canEdit }) => canCreate || canEdit,
  );
  const { canCreate, canEdit } = form.values;
  return (
    <Modal
      opened
      onClose={onClose}
      title="Criar agente no Dogy"
      size="lg"
      closeOnClickOutside={false}
    >
      <form
        onSubmit={form.onSubmit((values) =>
          create.mutate(toPermissions(values), {
            onSuccess: ({ id }) => onCreated(id),
          }),
        )}
      >
        <PermissionFields
          form={form}
          spaces={spaces}
          askPassword={canCreate || canEdit}
        />
        <ModalFooter>
          <Button variant="default" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" loading={create.isPending}>
            Criar e abrir a ficha
          </Button>
        </ModalFooter>
      </form>
    </Modal>
  );
}
