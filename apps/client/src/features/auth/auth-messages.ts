import { zod4Resolver } from "mantine-form-zod-resolver";
import type { TFunction } from "i18next";
import i18n from "@/i18n.ts";

type Schema = Parameters<typeof zod4Resolver>[0];

/** Form validation whose messages come out in the language on screen. */
export function validateIn(t: TFunction, schema: Schema) {
  const validate = zod4Resolver(schema);
  return (values: Record<string, unknown>) =>
    Object.fromEntries(
      Object.entries(validate(values)).map(([field, message]) => [
        field,
        t(String(message)),
      ]),
    );
}

/** The server answers in English: translate what we know, keep the rest as it came. */
export function serverMessage(err: any): string {
  if (err?.response?.status === 429) {
    return i18n.t("Too many attempts. Wait a minute.");
  }
  const message = err?.response?.data?.message;
  const text = Array.isArray(message) ? message[0] : message;
  if (!text) return i18n.t("Something went wrong");
  return i18n.exists(text) ? i18n.t(text) : text;
}
