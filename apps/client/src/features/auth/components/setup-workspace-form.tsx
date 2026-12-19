import * as React from "react";
import { z } from "zod/v4";
import { useForm } from "@mantine/form";
import { useWindowEvent } from "@mantine/hooks";
import {
  Container,
  Title,
  TextInput,
  Button,
  PasswordInput,
  Box,
} from "@mantine/core";
import useAuth from "@/features/auth/hooks/use-auth";
import classes from "@/features/auth/components/auth.module.css";
import { useTranslation } from "react-i18next";
import { AuthLayout } from "./auth-layout.tsx";
import { LANGUAGE_OPTIONS } from "@/lib/constants.ts";
import { validateIn } from "@/features/auth/auth-messages.ts";

const formSchema = z.object({
  setupCode: z.string().trim().min(1, { message: "Enter the installation code" }),
  workspaceName: z.string().trim().max(50, { message: "Use at most 50 characters" }).optional(),
  name: z.string().min(1, { message: "Name is required" }).max(50, { message: "Use at most 50 characters" }),
  email: z
    .email({ message: "Invalid email address" })
    .min(1, { message: "Email is required" }),
  password: z.string().min(8, { message: "Password must be at least 8 characters" }),
});
type FormValues = z.infer<typeof formSchema>;

/** The installer opens this page with the code after the #, which never leaves the browser. */
const codeInAddress = () =>
  new URLSearchParams(window.location.hash.slice(1)).get("code") ?? "";

const browserLanguage = () => {
  for (const language of navigator.languages) {
    const option = LANGUAGE_OPTIONS.find(
      ({ value }) => value.slice(0, 2) === language.slice(0, 2).toLowerCase(),
    );
    if (option) return option.value;
  }
  return "en-US";
};

export function SetupWorkspaceForm() {
  const { t, i18n } = useTranslation();

  // A new installation has no language yet: it follows the browser, and the account keeps it.
  React.useEffect(() => {
    void i18n.changeLanguage(browserLanguage());
  }, []);

  const { setupWorkspace, isLoading } = useAuth();
  // useRedirectIfAuthenticated();

  const form = useForm<FormValues>({
    validate: validateIn(t, formSchema),
    initialValues: {
      setupCode: codeInAddress(),
      workspaceName: "",
      name: "",
      email: "",
      password: "",
    },
  });

  // Pasting the installer link over this page only changes the hash: no reload.
  useWindowEvent("hashchange", () => {
    const code = codeInAddress();
    if (code) form.setFieldValue("setupCode", code);
  });

  async function onSubmit(data: FormValues) {
    await setupWorkspace({ ...data, locale: i18n.language });
  }

  return (
    <AuthLayout>
      <Container size={420} className={classes.container}>
        <Box p="xl" className={classes.containerBox}>
          <Title order={2} ta="center" fw={500} mb="md">
            {t("Create workspace")}
          </Title>

          <form onSubmit={form.onSubmit(onSubmit)}>
            <TextInput
              id="setupCode"
              type="text"
              label={t("Installation code")}
              description={t(
                "It is in the terminal where Dogy was installed, so that only you can create the first account.",
              )}
              variant="filled"
              autoComplete="off"
              {...form.getInputProps("setupCode")}
            />

            <TextInput
                id="workspaceName"
                type="text"
                label={t("Workspace Name")}
                placeholder={t("e.g ACME Inc")}
                variant="filled"
                mt="md"
                {...form.getInputProps("workspaceName")}
              />

            <TextInput
              id="name"
              type="text"
              label={t("Your Name")}
              placeholder={t("enter your full name")}
              variant="filled"
              mt="md"
              {...form.getInputProps("name")}
            />

            <TextInput
              id="email"
              type="email"
              label={t("Your Email")}
              placeholder="email@example.com"
              variant="filled"
              mt="md"
              {...form.getInputProps("email")}
            />

            <PasswordInput
              label={t("Password")}
              placeholder={t("Enter a strong password")}
              variant="filled"
              mt="md"
              visibilityToggleButtonProps={{
                "aria-label": t("Toggle password visibility"),
                "aria-hidden": false,
                tabIndex: 0,
              }}
              {...form.getInputProps("password")}
            />
            <Button type="submit" fullWidth mt="xl" loading={isLoading}>
              {t("Create workspace")}
            </Button>
          </form>
        </Box>
      </Container>
    </AuthLayout>
  );
}
