import {
  Alert,
  Anchor,
  Button,
  Code,
  List,
  Stack,
  Text,
  Title,
} from "@mantine/core";
import { IconDownload, IconInfoCircle } from "@tabler/icons-react";
import { TokenManager } from "./access-tokens";

/** Where a person gets the extension and connects a browser to their Dogy. */
export function BrowserExtension() {
  return (
    <Stack gap="lg" maw={760}>
      <Text size="sm">
        Com a extensão, você grava chamadas e cria tarefas sem abrir o Dogy. Ela
        mostra um botão no Google Meet, no Zoom e no Teams do navegador.
      </Text>

      <Stack gap="sm">
        <Title order={3} size="h5">
          1. Instale no Chrome ou no Edge
        </Title>
        <Button
          component="a"
          href="/dogy-extensao.zip"
          download
          variant="default"
          leftSection={<IconDownload size={16} />}
          style={{ alignSelf: "flex-start" }}
        >
          Baixar a extensão
        </Button>
        <List type="ordered" size="sm" spacing="xs">
          <List.Item>
            Descompacte em uma pasta que você não vai apagar.
          </List.Item>
          <List.Item>
            Abra <Code>chrome://extensions</Code> ou{" "}
            <Code>edge://extensions</Code> e ligue o Modo do desenvolvedor.
          </List.Item>
          <List.Item>
            Clique em Carregar sem compactação e escolha a pasta{" "}
            <Code>dogy-extensao</Code>.
          </List.Item>
        </List>
        <Alert icon={<IconInfoCircle size={18} />} color="gray">
          Computador da empresa? Se o navegador bloquear, peça à TI. O arquivo
          LEIA-ME, dentro da pasta, explica cada permissão. Sem a extensão, você
          ainda grava pela própria página da reunião no Dogy.
        </Alert>
      </Stack>

      <Stack gap="sm">
        <Title order={3} size="h5">
          2. Conecte o navegador
        </Title>
        <Text size="sm">
          Crie um código e cole na extensão. Ele só permite criar tarefas e
          guardar gravações: não lê páginas, reuniões nem falas. Revogue aqui
          quando quiser.
        </Text>
        <TokenManager kind="extensao" />
        <Text size="sm" c="dimmed">
          Já usa Python no Windows? O{" "}
          <Anchor href="/dogy-gravar.py" download inherit>
            gravador em Python
          </Anchor>{" "}
          também grava chamadas em programas, com o mesmo código. O texto do
          arquivo explica o que ele faz e como usar.
        </Text>
      </Stack>
    </Stack>
  );
}
