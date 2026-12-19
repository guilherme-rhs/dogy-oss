import type { ModalsProviderProps } from "@mantine/modals";
import classes from "./modals-provider.module.css";

// Spread on ModalsProvider so the confirm modal's buttons become the footer.
// A modal call's own classNames would replace these.
export const dogyModalsProviderProps = {
  modalProps: {
    // responsive.css keeps these small dialogs out of full screen.
    classNames: { body: classes.body, content: "dogy-confirm" },
  },
} satisfies Partial<ModalsProviderProps>;
