import { Button, Popover, SegmentedControl, Text } from "@mantine/core";
import { IconAffiliate } from "@tabler/icons-react";
import { atom, useAtom } from "jotai";
import { atomWithStorage } from "jotai/utils";
import { Link } from "react-router-dom";
import { spaceModuleUrl } from "../space-modules";
import { useLinks, usePageVersion } from "../dogy-api";
import { LinksPanel } from "./links-panel";

export type Audience = "tech" | "nao_tech";

/** Which version of the pages the user prefers. It stays the same between pages. */
const audienceAtom = atomWithStorage<Audience>("dogyAudience", "tech");

/** The page where the user last picked a version by hand. */
const pickedPageAtom = atom("");

/**
 * The version to show for one page. A page with no non-tech text opens in tech,
 * so a new page opens in the editor. The user can still pick the empty version.
 */
export function useAudience(pageId: string | undefined) {
  const [preferred, setPreferred] = useAtom(audienceAtom);
  const [pickedPage, setPickedPage] = useAtom(pickedPageAtom);
  const { data: version } = usePageVersion(pageId);
  const plain =
    preferred === "nao_tech" && (pickedPage === pageId || !!version?.content);

  const pick = (value: Audience) => {
    setPreferred(value);
    setPickedPage(pageId ?? "");
  };
  return [plain ? "nao_tech" : "tech", pick] as const;
}

interface Props {
  pageId: string;
  spaceId: string;
  spaceSlug: string;
  readOnly?: boolean;
}

export function PageTools({ pageId, spaceId, spaceSlug, readOnly }: Props) {
  const [audience, setAudience] = useAudience(pageId);
  const { data: links = [] } = useLinks("doc", pageId);

  return (
    <>
      <SegmentedControl
        size="xs"
        aria-label="Versão do texto"
        value={audience}
        onChange={(value) => setAudience(value as Audience)}
        data={[
          { value: "tech", label: "Tech" },
          { value: "nao_tech", label: "Não tech" },
        ]}
      />
      <Popover width={340} position="bottom-end" shadow="md" trapFocus>
        <Popover.Target>
          <Button
            variant="subtle"
            color="gray"
            size="compact-sm"
            leftSection={<IconAffiliate size={15} />}
            aria-label={`Ligações: ${links.length}`}
          >
            {links.length}
          </Button>
        </Popover.Target>
        <Popover.Dropdown>
          <Text size="sm" fw={600} mb="xs">
            Ligações deste documento
          </Text>
          <LinksPanel
            type="doc"
            id={pageId}
            spaceId={spaceId}
            readOnly={readOnly}
          />
          <Button
            component={Link}
            to={`${spaceModuleUrl(spaceSlug, "cerebro")}?foco=${pageId}`}
            variant="default"
            size="xs"
            fullWidth
            mt="sm"
          >
            Ver no Cérebro
          </Button>
        </Popover.Dropdown>
      </Popover>
    </>
  );
}
