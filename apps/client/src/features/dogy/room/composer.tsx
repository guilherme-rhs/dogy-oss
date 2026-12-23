import {
  type ClipboardEvent,
  type KeyboardEvent,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import {
  ActionIcon,
  CloseButton,
  FileButton,
  Loader,
  Popover,
  Select,
  Text,
  Textarea,
  Tooltip,
} from "@mantine/core";
import { useMediaQuery } from "@mantine/hooks";
import { notifications } from "@mantine/notifications";
import {
  IconFile,
  IconLink,
  IconPaperclip,
  IconSend,
} from "@tabler/icons-react";
import { CustomAvatar } from "@/components/ui/custom-avatar.tsx";
import { AgentMark } from "../agents/agent-mark";
import { EntityIcon } from "../components/small-parts";
import { useGraph } from "../dogy-api";
import { serverMessage } from "../server-message";
import { matchNames, mentionAt } from "./message-text";
import {
  type RefType,
  type RoomFile,
  type RoomMembers,
  uploadRoomFile,
  useSendMessage,
} from "./room-api";
import classes from "./room.module.css";

const MAX = 5;
const MAX_FILE_BYTES = 25 * 1024 * 1024;

interface Cited {
  type: RefType;
  id: string;
  label: string;
}

const GROUPS: { type: RefType; group: string }[] = [
  { type: "task", group: "Tarefas" },
  { type: "doc", group: "Páginas" },
  { type: "meeting", group: "Reuniões" },
];

function CitePicker({
  spaceId,
  cited,
  onPick,
}: {
  spaceId: string;
  cited: Cited[];
  onPick: (item: Cited) => void;
}) {
  const { data: graph } = useGraph(spaceId);
  const nodes = (graph?.nodes ?? []).filter(
    ({ id }) => !cited.some((one) => one.id === id),
  );
  return (
    <Select
      label="Citar neste espaço"
      placeholder={graph ? "Busque pelo nome" : "Carregando"}
      searchable
      autoFocus
      data-autofocus
      limit={60}
      nothingFoundMessage="Nada com esse nome"
      comboboxProps={{
        withinPortal: false,
        // The field sits at the foot of the screen.
        position: "top",
        middlewares: { flip: false, shift: true },
      }}
      data={GROUPS.map(({ type, group }) => ({
        group,
        items: nodes
          .filter((node) => node.type === type)
          .map(({ id, label }) => ({ value: id, label })),
      })).filter(({ items }) => items.length)}
      onChange={(value) => {
        const node = nodes.find(({ id }) => id === value);
        if (node) {
          onPick({
            type: node.type as RefType,
            id: node.id,
            label: node.label,
          });
        }
      }}
    />
  );
}

export function Composer({
  spaceId,
  members,
}: {
  spaceId: string;
  members?: RoomMembers;
}) {
  const send = useSendMessage();
  const listId = useId();
  const input = useRef<HTMLTextAreaElement>(null);
  const [text, setText] = useState("");
  const [cursor, setCursor] = useState(0);
  const [caret, setCaret] = useState<{ at: number }>();
  const [picked, setPicked] = useState(0);
  const [isClosed, setIsClosed] = useState(false);
  const [cited, setCited] = useState<Cited[]>([]);
  const [files, setFiles] = useState<RoomFile[]>([]);
  const [uploading, setUploading] = useState(0);
  const [isCiting, setIsCiting] = useState(false);
  const isTouch = useMediaQuery("(pointer: coarse)");
  const isNarrow = useMediaQuery("(max-width: 47.99em)");

  // Agents first: calling them is what "@" is for here.
  const everyone = [
    ...(members?.agents ?? [])
      .filter(({ isOff }) => !isOff)
      .map(({ id, name, ownerName }) => ({
        id,
        name,
        note: `Agente de ${ownerName}`,
        avatarUrl: undefined as string | undefined,
        isAgent: true,
      })),
    ...(members?.people ?? []).map(({ id, name, avatarUrl }) => ({
      id,
      name,
      note: "",
      avatarUrl,
      isAgent: false,
    })),
  ];
  const typing = isClosed ? null : mentionAt(text, cursor);
  const options = typing ? matchNames(everyone, typing.query).slice(0, 8) : [];
  const isOpen = options.length > 0;
  const current = Math.min(picked, options.length - 1);

  const canSend =
    (!!text.trim() || cited.length + files.length > 0) &&
    !send.isPending &&
    uploading === 0;

  const change = (value: string, position: number) => {
    setText(value);
    setCursor(position);
    setPicked(0);
    setIsClosed(false);
  };
  const choose = (name: string) => {
    const next = `${text.slice(0, typing.at)}@${name} `;
    change(next + text.slice(cursor).replace(/^ /, ""), next.length);
    setIsClosed(true);
    setCaret({ at: next.length });
  };
  // Before the next key: in a later frame, the cursor would jump back over
  // what a fast typist already wrote.
  useLayoutEffect(() => {
    if (!caret) return;
    input.current?.focus();
    input.current?.setSelectionRange(caret.at, caret.at);
  }, [caret]);

  const submit = () => {
    if (!canSend) return;
    const sent = { text, cited, files };
    // The field is free at once. When the server says no, the text comes back.
    setText("");
    setCited([]);
    setFiles([]);
    send.mutate(
      {
        spaceId,
        body: text,
        refs: cited.map(({ type, id }) => ({ type, id })),
        fileIds: files.map(({ id }) => id),
      },
      {
        onError: () => {
          setText((now) => (now ? `${sent.text}\n${now}` : sent.text));
          setCited(sent.cited);
          setFiles(sent.files);
        },
      },
    );
    input.current?.focus();
  };

  const upload = async (list: File[]) => {
    const warn = (message: string) =>
      notifications.show({ color: "red", message });
    const room = MAX - files.length - uploading;
    if (list.length > room) warn(`Até ${MAX} anexos por mensagem.`);
    const fits = list.slice(0, Math.max(0, room)).filter((file) => {
      if (file.size <= MAX_FILE_BYTES) return true;
      warn(`${file.name} passa de 25 MB.`);
      return false;
    });
    setUploading((count) => count + fits.length);
    await Promise.all(
      fits.map(async (file) => {
        try {
          const saved = await uploadRoomFile(spaceId, file);
          setFiles((all) => [...all, saved]);
        } catch (err) {
          warn(serverMessage(err) ?? `Não foi possível anexar ${file.name}.`);
        } finally {
          setUploading((count) => count - 1);
        }
      }),
    );
  };

  const handleKey = (event: KeyboardEvent) => {
    if (event.nativeEvent.isComposing) return;
    if (isOpen) {
      const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
      if (step) {
        event.preventDefault();
        setPicked((current + step + options.length) % options.length);
        return;
      }
      if (event.key === "Enter" || event.key === "Tab") {
        event.preventDefault();
        choose(options[current].name);
        return;
      }
      if (event.key === "Escape") {
        event.preventDefault();
        setIsClosed(true);
        return;
      }
    }
    // On a phone, Enter goes to the next line and the button sends.
    if (event.key === "Enter" && !event.shiftKey && !isTouch) {
      event.preventDefault();
      submit();
    }
  };
  const handlePaste = (event: ClipboardEvent) => {
    const pasted = [...event.clipboardData.files];
    if (pasted.length === 0) return;
    event.preventDefault();
    void upload(pasted);
  };

  return (
    <div className={classes.composer}>
      <div className={classes.box}>
        {isOpen && (
          <ul
            id={listId}
            role="listbox"
            aria-label="Quem chamar"
            className={classes.names}
          >
            {options.map(({ id, name, note, avatarUrl, isAgent }, index) => (
              <li
                key={id}
                id={`${listId}-${index}`}
                role="option"
                aria-selected={index === current}
                className={classes.option}
                onMouseDown={(event) => {
                  event.preventDefault(); // Keeps the cursor in the field.
                  choose(name);
                }}
              >
                {isAgent ? (
                  <AgentMark size={26} />
                ) : (
                  <CustomAvatar name={name} avatarUrl={avatarUrl} size={26} />
                )}
                <div style={{ minWidth: 0 }}>
                  <div>{name}</div>
                  {note && (
                    <Text size="xs" c="dimmed">
                      {note}
                    </Text>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
        {cited.length + files.length + uploading > 0 && (
          <div className={classes.picked}>
            {cited.map(({ id, type, label }) => (
              <div key={id} className={classes.pill}>
                <EntityIcon type={type} />
                <span>{label}</span>
                <CloseButton
                  size="sm"
                  aria-label={`Tirar ${label}`}
                  onClick={() => setCited(cited.filter((one) => one.id !== id))}
                />
              </div>
            ))}
            {files.map(({ id, name }) => (
              <div key={id} className={classes.pill}>
                <IconFile
                  size={15}
                  style={{ flex: "none" }}
                  aria-hidden="true"
                />
                <span>{name}</span>
                <CloseButton
                  size="sm"
                  aria-label={`Tirar ${name}`}
                  onClick={() => setFiles(files.filter((one) => one.id !== id))}
                />
              </div>
            ))}
            {uploading > 0 && (
              <div className={classes.pill} role="status">
                <Loader size={14} color="gray" />
                <span style={{ paddingRight: 6 }}>Anexando</span>
              </div>
            )}
          </div>
        )}
        <div className={classes.boxRow}>
          <FileButton multiple onChange={(list) => void upload(list)}>
            {(props) => (
              <Tooltip label="Anexar arquivo">
                <ActionIcon
                  {...props}
                  variant="subtle"
                  color="gray"
                  size={36}
                  aria-label="Anexar arquivo"
                >
                  <IconPaperclip size={19} />
                </ActionIcon>
              </Tooltip>
            )}
          </FileButton>
          <Popover
            opened={isCiting}
            onChange={setIsCiting}
            position="top-start"
            width={isNarrow ? 280 : 340}
            shadow="md"
            trapFocus
          >
            <Popover.Target>
              <Tooltip label="Citar tarefa, página ou reunião">
                <ActionIcon
                  variant="subtle"
                  color="gray"
                  size={36}
                  disabled={cited.length >= MAX}
                  aria-label="Citar tarefa, página ou reunião"
                  onClick={() => setIsCiting(!isCiting)}
                >
                  <IconLink size={19} />
                </ActionIcon>
              </Tooltip>
            </Popover.Target>
            <Popover.Dropdown>
              {isCiting && (
                <CitePicker
                  spaceId={spaceId}
                  cited={cited}
                  onPick={(item) => {
                    setCited([...cited, item]);
                    setIsCiting(false);
                    requestAnimationFrame(() => input.current?.focus());
                  }}
                />
              )}
            </Popover.Dropdown>
          </Popover>
          <Textarea
            ref={input}
            className={classes.input}
            classNames={{ input: classes.inputField }}
            autosize
            minRows={1}
            maxRows={8}
            maxLength={4000}
            placeholder={
              isNarrow
                ? "Escreva ou use @"
                : "Escreva para a sala. Use @ para chamar um agente"
            }
            aria-label="Mensagem"
            role="combobox"
            aria-autocomplete="list"
            aria-expanded={isOpen}
            aria-controls={isOpen ? listId : undefined}
            aria-activedescendant={isOpen ? `${listId}-${current}` : undefined}
            value={text}
            onChange={({ currentTarget }) =>
              change(currentTarget.value, currentTarget.selectionStart)
            }
            onSelect={({ currentTarget }) =>
              setCursor(currentTarget.selectionStart)
            }
            onBlur={() => setIsClosed(true)}
            onKeyDown={handleKey}
            onPaste={handlePaste}
          />
          <ActionIcon
            size={36}
            variant={canSend ? "filled" : "default"}
            disabled={!canSend}
            aria-label="Enviar"
            // The keyboard of the phone stays open.
            onMouseDown={(event) => event.preventDefault()}
            onClick={submit}
          >
            <IconSend size={18} />
          </ActionIcon>
        </div>
      </div>
    </div>
  );
}
