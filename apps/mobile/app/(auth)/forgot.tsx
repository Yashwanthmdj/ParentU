import * as Linking from "expo-linking";
import { useState } from "react";
import { act, db, useT } from "@/lib/core";
import { Button, Card, Field, Screen, Txt } from "@/ui";
export default function Forgot() {
  const t = useT(),
    [email, setEmail] = useState(""),
    [sent, setSent] = useState(false);
  return (
    <Screen title={t("auth.forgot")}>
      <Field label={t("field.email")} kind="email" value={email} onChange={setEmail} />
      {sent ? (
        <Card tone="accent">
          <Txt tone="onAccent">{t("auth.reset_sent")}</Txt>
        </Card>
      ) : null}
      <Button
        label={t("act.send")}
        disabled={!email.includes("@")}
        onPress={() =>
          act(async () => {
            const { error } = await db.auth.resetPasswordForEmail(email.trim(), { redirectTo: Linking.createURL("/new-password") });
            if (error) throw error;
            setSent(true);
          })
        }
      />
    </Screen>
  );
}
