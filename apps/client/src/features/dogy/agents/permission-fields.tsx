import {
  Checkbox,
  MultiSelect,
  PasswordInput,
  Radio,
  Stack,
  Text,
  TextInput,
} from "@mantine/core";
import { useForm } from "@mantine/form";
import type { AgentPermissions, AgentSpace } from "./agents-api";

export interface PermissionValues {
  name: string;
  canCreate: boolean;
  canEdit: boolean;
  scope: "all" | "some";
  spaceIds: string[];
  password: string;
}

/** `needsPassword` says when these values give more than the agent has. */
export const usePermissionForm = (
  initial: Partial<PermissionValues>,
  needsPassword: (values: PermissionValues) => boolean,
) =>
  useForm<PermissionValues>({
    initialValues: {
      name: "",
      canCreate: false,
      canEdit: false,
      scope: "all",
      spaceIds: [],
      password: "",
      ...initial,
    },
    validate: {
      name: (value) =>
        !value.trim()
          ? "Dê um nome ao agente"
          : value.includes("@")
            ? "O nome não pode ter @"
            : null,
      spaceIds: (value, { scope }) =>
        scope === "all" || value.length ? null : "Escolha ao menos um espaço",
      password: (value, values) =>
        value || !needsPassword(values) ? null : "Digite a sua senha",
    },
  });

export const toPermissions = (values: PermissionValues): AgentPermissions => ({
  name: values.name.trim(),
  canCreate: values.canCreate,
  canEdit: values.canEdit,
  spaceIds: values.scope === "all" ? null : values.spaceIds,
  password: values.password || undefined,
});

export function PermissionFields({
  form,
  spaces,
  askPassword,
}: {
  form: ReturnType<typeof usePermissionForm>;
  spaces: AgentSpace[];
  askPassword: boolean;
}) {
  return (
    <Stack gap="md">
      <TextInput
        label="Nome do agente"
        description="Na Sala, as pessoas chamam o agente por este nome."
        maxLength={40}
        autoComplete="off"
        {...form.getInputProps("name")}
      />
      <div role="group" aria-label="O que ele pode fazer">
        <Text size="sm" fw={500} mb="xs">
          O que ele pode fazer
        </Text>
        <Stack gap="xs">
          <Checkbox
            checked
            disabled
            label="Ler e conversar na Sala"
            description="Sempre, e só o que você também pode ver."
          />
          <Checkbox
            label="Criar"
            description="Tarefas, páginas e reuniões novas."
            {...form.getInputProps("canCreate", { type: "checkbox" })}
          />
          <Checkbox
            label="Editar"
            description="O que já existe. Apagar e publicar sempre pedem a sua aprovação."
            {...form.getInputProps("canEdit", { type: "checkbox" })}
          />
        </Stack>
      </div>
      <Radio.Group label="Espaços liberados" {...form.getInputProps("scope")}>
        <Stack gap="xs" mt="xs">
          <Radio
            value="all"
            label="Todos os meus"
            description="Inclui os espaços em que você entrar depois."
          />
          <Radio
            value="some"
            label="Só os que eu escolher"
            description="Os outros ficam invisíveis para o agente."
          />
        </Stack>
      </Radio.Group>
      {form.values.scope === "some" && (
        <MultiSelect
          aria-label="Espaços liberados"
          placeholder={
            form.values.spaceIds.length ? undefined : "Escolha os espaços"
          }
          data={spaces.map(({ id, name }) => ({ value: id, label: name }))}
          searchable
          {...form.getInputProps("spaceIds")}
        />
      )}
      {askPassword && (
        <PasswordInput
          label="Sua senha"
          description="O Dogy confirma que é você antes de deixar um agente mudar as coisas."
          autoComplete="current-password"
          {...form.getInputProps("password")}
        />
      )}
    </Stack>
  );
}
