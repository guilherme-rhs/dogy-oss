import { useState } from "react";
import {
  Button,
  Group,
  Modal,
  Radio,
  Stack,
  Switch,
  Text,
  Textarea,
  TextInput,
} from "@mantine/core";
import { ModalFooter } from "@/components/ui/modal-footer.tsx";
import { type Agent, type AgentSpace, useUpdateAgent } from "./agents-api";
import { AgentUsage } from "./agent-usage";
import {
  PermissionFields,
  type PermissionValues,
  toPermissions,
  usePermissionForm,
} from "./permission-fields";

export interface SpecTemplate {
  name: string;
  purpose: string;
  instructions: string;
  canCreate: boolean;
  canEdit: boolean;
}

export const TEMPLATES: SpecTemplate[] = [
  {
    name: "Resumidor de reuniões",
    purpose: "Resume reuniões e separa o que ficou combinado.",
    instructions: `Quando eu chamar você com uma reunião:
1. Leia a reunião com ler_reuniao. Se as falas não estiverem liberadas, use o resumo, os assuntos e as demandas.
2. Crie uma página "Resumo: título da reunião" com cinco linhas de resumo, as decisões e os próximos passos, cada um com o responsável e o prazo.
3. Responda na Sala em até três linhas e cite a página.

Não invente: se faltar responsável ou prazo, escreva "a definir".`,
    canCreate: true,
    canEdit: false,
  },
  {
    name: "Gerente de tarefas",
    purpose: "Lança tarefas, cobra prazos e mantém o quadro em dia.",
    instructions: `Quando eu pedir uma tarefa:
1. Procure com buscar se ela já existe. Se existir, atualize em vez de criar outra.
2. Crie com título curto, prioridade, responsável e prazo. Se faltar o prazo, pergunte na Sala.
3. Responda com o código da tarefa.

Quando eu pedir a situação, liste primeiro as atrasadas, depois as que vencem nesta semana.
Só mude o responsável ou marque como feita quando eu pedir.`,
    canCreate: true,
    canEdit: true,
  },
  {
    name: "Redator de páginas",
    purpose: "Escreve e revisa páginas com texto claro.",
    instructions: `Quando eu pedir um texto:
1. Leia antes as páginas do mesmo assunto, com buscar e ler_pagina, e siga o jeito delas.
2. Escreva em português simples, com frases curtas e títulos que dizem o que vem abaixo.
3. Numa página que já existe, mude só o que eu pedi.
4. Responda na Sala com a página citada e uma linha sobre o que mudou.

Não invente números, nomes nem fontes: marque o que falta com "confirmar".`,
    canCreate: true,
    canEdit: true,
  },
];

/** The same rule as the server: the password is for what the agent gains. */
export const gainsAccess = (agent: Agent, values: PermissionValues) => {
  const { canCreate, canEdit, scope, spaceIds } = values;
  return (
    (canCreate && !agent.canCreate) ||
    (canEdit && !agent.canEdit) ||
    (agent.spaceIds !== null &&
      (scope === "all" || spaceIds.some((id) => !agent.spaceIds.includes(id))))
  );
};

/** What the owner tells the agent about itself. The agent reads it by MCP. */
export function SpecModal({
  agent,
  spaces,
  onClose,
}: {
  agent: Agent;
  spaces: AgentSpace[];
  onClose: () => void;
}) {
  const update = useUpdateAgent();
  const gains = (values: PermissionValues) => gainsAccess(agent, values);
  const known = new Set(spaces.map(({ id }) => id));
  const form = usePermissionForm(
    {
      name: agent.name,
      canCreate: agent.canCreate,
      canEdit: agent.canEdit,
      scope: agent.spaceIds ? "some" : "all",
      spaceIds: agent.spaceIds?.filter((id) => known.has(id)) ?? [],
    },
    gains,
  );
  const [purpose, setPurpose] = useState(agent.purpose ?? "");
  const [instructions, setInstructions] = useState(agent.instructions ?? "");
  const [autoReply, setAutoReply] = useState(agent.repliesAtOnce);
  const [runsIn, setRunsIn] = useState(agent.runsIn);
  const isExternal = runsIn === "externo";

  const fill = (template: SpecTemplate) => {
    setPurpose(template.purpose);
    setInstructions(template.instructions);
    form.setFieldValue("canCreate", template.canCreate);
    form.setFieldValue("canEdit", template.canEdit);
  };

  return (
    <Modal
      opened
      onClose={onClose}
      title={`Ficha de ${agent.name}`}
      size="lg"
      // A click outside must not lose a long text.
      closeOnClickOutside={false}
    >
      <form
        onSubmit={form.onSubmit((values) =>
          update.mutate(
            {
              id: agent.id,
              ...toPermissions(values),
              purpose,
              instructions,
              runsIn,
              // The value on the screen is of the webhook only in this case.
              autoReply:
                agent.hasWebhook && isExternal && agent.runsIn === "externo"
                  ? autoReply
                  : undefined,
            },
            { onSuccess: onClose },
          ),
        )}
      >
        <Stack gap="md">
          <div role="group" aria-label="Modelos prontos">
            <Text size="sm" fw={500}>
              Modelos prontos
            </Text>
            <Text size="xs" c="dimmed" mb="xs">
              Troca os textos e as permissões abaixo. Nada muda até você salvar.
            </Text>
            <Group gap="xs">
              {TEMPLATES.map((template) => (
                <Button
                  key={template.name}
                  size="xs"
                  variant="default"
                  onClick={() => fill(template)}
                >
                  {template.name}
                </Button>
              ))}
            </Group>
          </div>
          <TextInput
            label="Para que serve"
            placeholder="Ex.: lança as tarefas da padaria"
            maxLength={200}
            autoComplete="off"
            value={purpose}
            onChange={(event) => setPurpose(event.currentTarget.value)}
          />
          <Textarea
            label="Instruções"
            description="O agente lê antes de trabalhar. Não escreva senha nem chave aqui."
            autosize
            minRows={4}
            maxRows={14}
            maxLength={8000}
            value={instructions}
            onChange={(event) => setInstructions(event.currentTarget.value)}
          />
          <Radio.Group
            label="Onde ele roda"
            value={runsIn}
            onChange={(value) => setRunsIn(value as Agent["runsIn"])}
          >
            <Stack gap="xs" mt="xs">
              <Radio
                value="interno"
                label="Dentro do Dogy (motor interno)"
                description="Responde na hora quando você marca com @, com a sua conta Claude. Só obedece a você."
              />
              <Radio
                value="externo"
                label="Agente externo (webhook)"
                description="Um programa seu, como o OpenBot ou o Claude Code, faz o trabalho."
              />
            </Stack>
          </Radio.Group>
          {isExternal && agent.runsIn === "externo" && (
            <Switch
              label="Responder na hora quando alguém marcar com @"
              description={
                agent.hasWebhook
                  ? "Desligado, ele só vê o chamado quando você manda olhar a Sala."
                  : "Para ligar, use Ativar resposta automática no menu do agente."
              }
              disabled={!agent.hasWebhook}
              checked={autoReply}
              onChange={(event) => setAutoReply(event.currentTarget.checked)}
            />
          )}
          <PermissionFields
            form={form}
            spaces={spaces}
            askPassword={gains(form.values)}
          />
          {agent.runsIn === "interno" && <AgentUsage id={agent.id} />}
        </Stack>
        <ModalFooter>
          <Button variant="default" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" loading={update.isPending}>
            Salvar
          </Button>
        </ModalFooter>
      </form>
    </Modal>
  );
}
