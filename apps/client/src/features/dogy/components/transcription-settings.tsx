import { useState } from "react";
import {
  Alert,
  Badge,
  Button,
  Group,
  PasswordInput,
  Progress,
  Radio,
  Stack,
  Tabs,
  Text,
  Title,
} from "@mantine/core";
import { IconAlertTriangle, IconCloudUpload } from "@tabler/icons-react";
import { notifications } from "@mantine/notifications";
import {
  TranscriptionSettings,
  useDownloadModel,
  useSaveTranscriptionSettings,
  useTranscriptionSettings,
} from "../dogy-api";
import { formatMoment } from "../dogy-labels";
import classes from "../dogy.module.css";

type Scope = "pessoa" | "empresa";

const megabytes = (bytes: number) => `${Math.round(bytes / 1e6)} MB`;

export function TranscriptionSettingsForm() {
  const { data: settings } = useTranscriptionSettings();
  if (!settings) return null;
  return (
    <Stack gap="lg" maw={720}>
      <Text size="sm">
        Escolha quem transforma o áudio das reuniões em texto. As falas e o
        áudio ficam só para quem transcreveu.
      </Text>
      <Tabs defaultValue="pessoa" keepMounted={false}>
        {settings.canManageCompany && (
          <Tabs.List mb="md">
            <Tabs.Tab value="pessoa">Para mim</Tabs.Tab>
            <Tabs.Tab value="empresa">Para a empresa</Tabs.Tab>
          </Tabs.List>
        )}
        <Tabs.Panel value="pessoa">
          <ScopeForm settings={settings} scope="pessoa" />
        </Tabs.Panel>
        <Tabs.Panel value="empresa">
          <ScopeForm settings={settings} scope="empresa" />
        </Tabs.Panel>
      </Tabs>
      <Computer settings={settings} />
    </Stack>
  );
}

const MODE_NAMES = {
  local: "Whisper local",
  paga: "IA paga",
  desligada: "desligada",
};

function ScopeForm({
  settings,
  scope,
}: {
  settings: TranscriptionSettings;
  scope: Scope;
}) {
  const saved = scope === "pessoa" ? settings.person : settings.company;
  const { recommendation, models } = settings;
  const save = useSaveTranscriptionSettings();
  const [mode, setMode] = useState<string>(
    saved.mode ?? (scope === "pessoa" ? "empresa" : "desligada"),
  );
  const [model, setModel] = useState(saved.model ?? recommendation.model);
  const [key, setKey] = useState("");
  const picked = models.find(({ id }) => id === model);

  const handleSave = async (removeKey = false) => {
    try {
      await save.mutateAsync({
        scope,
        mode: mode === "empresa" ? null : (mode as "local"),
        ...(mode === "local" && { model }),
        ...(removeKey
          ? { removeKey }
          : mode === "paga" && key.trim() && { key: key.trim() }),
      });
      setKey("");
      notifications.show({ message: "Configuração salva." });
    } catch {
      // The mutation shows the message.
    }
  };

  return (
    <Stack gap="md">
      <Radio.Group
        value={mode}
        onChange={(value) => setMode(String(value))}
        label={
          scope === "pessoa"
            ? "Como transcrever as minhas reuniões"
            : "Padrão para quem não escolheu"
        }
      >
        <Stack gap="sm" mt="xs">
          {scope === "pessoa" && (
            <Radio
              value="empresa"
              label="Seguir a empresa"
              description={`Hoje: ${MODE_NAMES[settings.company.mode ?? "desligada"]}.`}
            />
          )}
          <Radio
            value="local"
            label="Whisper local, grátis"
            description="O áudio não sai do computador que roda o Dogy. O resumo é simples, feito por regras."
          />
          <Radio
            value="paga"
            label="IA paga, com chave própria"
            description="Usa a OpenAI. O resumo é escrito pela IA. Cada uso é cobrado na conta da chave."
          />
          <Radio value="desligada" label="Desligada" />
        </Stack>
      </Radio.Group>

      {mode === "local" && (
        <>
          <Radio.Group
            value={model}
            onChange={(value) => setModel(String(value))}
            label="Modelo"
          >
            <Stack gap="sm" mt="xs">
              {models.map((option) => (
                <Radio
                  key={option.id}
                  value={option.id}
                  label={
                    <Group gap="xs">
                      {option.label} · {megabytes(option.bytes)}
                      {option.id === recommendation.model && (
                        <Badge size="sm" variant="light">
                          Sugerido
                        </Badge>
                      )}
                      {!option.installed && (
                        <Badge size="sm" variant="light" color="gray">
                          Não baixado
                        </Badge>
                      )}
                    </Group>
                  }
                  description={option.quality}
                />
              ))}
            </Stack>
          </Radio.Group>
          <Text size="sm" c="dimmed">
            {recommendation.reason}
          </Text>
          {(recommendation.weak || picked?.tooHeavy) && (
            <Alert color="orange" icon={<IconAlertTriangle size={18} />}>
              {picked?.tooHeavy
                ? "Este modelo é pesado para este computador. Pode demorar muito mais que a reunião ou parar por falta de memória."
                : "Este computador é fraco para transcrever. Espere demora e mais erros."}
            </Alert>
          )}
          {!settings.engine.ready && (
            <Alert color="red" icon={<IconAlertTriangle size={18} />}>
              Falta o programa Whisper no servidor. Quem cuida do servidor
              precisa colocá-lo.
            </Alert>
          )}
          {picked && !picked.installed && (
            <Download settings={settings} model={picked.id} />
          )}
        </>
      )}

      {mode === "paga" && (
        <>
          <Alert
            color="orange"
            icon={<IconCloudUpload size={18} />}
            title="O áudio sai desta máquina"
          >
            O áudio e o texto da reunião vão para os servidores da OpenAI. Só
            use se os participantes e a empresa concordam. Antes de cada
            reunião, o Dogy pergunta de novo.
          </Alert>
          <PasswordInput
            label="Chave da OpenAI"
            description={
              saved.hasKey
                ? `Já tem uma chave guardada em ${formatMoment(saved.keySavedAt)}. Ela não aparece mais aqui. Escreva outra para trocar.`
                : scope === "empresa"
                  ? "Fica guardada com criptografia e não aparece de novo. Quem segue a empresa gasta desta conta."
                  : "Fica guardada com criptografia e não aparece de novo."
            }
            autoComplete="off"
            maxLength={400}
            value={key}
            onChange={(event) => setKey(event.currentTarget.value)}
          />
          {saved.hasKey && (
            <Group>
              <Button
                variant="subtle"
                color="red"
                size="xs"
                onClick={() =>
                  window.confirm("Apagar a chave guardada?") && handleSave(true)
                }
              >
                Apagar a chave
              </Button>
            </Group>
          )}
        </>
      )}

      <Group>
        <Button loading={save.isPending} onClick={() => handleSave()}>
          Salvar
        </Button>
      </Group>
    </Stack>
  );
}

function Download({
  settings: { download, canManageCompany },
  model,
}: {
  settings: TranscriptionSettings;
  model: string;
}) {
  const start = useDownloadModel();
  if (!canManageCompany) {
    return (
      <Text size="sm">
        Este modelo ainda não está no servidor. Peça a quem administra o Dogy.
      </Text>
    );
  }
  const mine = download?.model === model ? download : null;
  return (
    <Stack gap="xs">
      {mine?.running ? (
        <>
          <Text size="sm">Baixando: {mine.percent}%</Text>
          <Progress value={mine.percent} aria-label="Download do modelo" />
        </>
      ) : (
        <Group>
          <Button
            variant="default"
            loading={start.isPending}
            disabled={download?.running}
            onClick={() => start.mutate(model)}
          >
            Baixar este modelo
          </Button>
        </Group>
      )}
      {mine?.error && (
        <Text size="sm" c="red" role="alert">
          {mine.error}
        </Text>
      )}
    </Stack>
  );
}

function Computer({
  settings: { machine, engine },
}: {
  settings: TranscriptionSettings;
}) {
  if (!machine) return null;
  return (
    <section className={classes.panel}>
      <Title order={2} className={classes.sectionTitle} mb="xs">
        O computador que roda o Dogy
      </Title>
      <Text size="sm">Memória: {machine.ramGb.toLocaleString("pt-BR")} GB</Text>
      <Text size="sm">
        Processador: {machine.cpu}, {machine.threads} tarefas ao mesmo tempo
      </Text>
      <Text size="sm">
        Placa de vídeo:{" "}
        {machine.gpu
          ? `${machine.gpu.name}, ${machine.gpu.memoryGb.toLocaleString("pt-BR")} GB${engine.usesGpu ? "" : " (sem uso: falta o Whisper para placa)"}`
          : "nenhuma NVIDIA encontrada"}
      </Text>
      <Text size="xs" c="dimmed" mt="xs">
        A transcrição local roda aqui, não no aparelho de quem abre o site.
      </Text>
    </section>
  );
}
