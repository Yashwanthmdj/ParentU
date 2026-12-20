import { useRouter } from "expo-router";
import { useState } from "react";
import { act, db, useT } from "@/lib/core";
import { Button, Field, Screen } from "@/ui";
export default function NewPassword() {
  const t = useT(),
    r = useRouter(),
    [v, setV] = useState(""),
    [e, setE] = useState("");
  return (
    <Screen back={false} title={t("auth.new_password")}>
      <Field
        label={t("auth.new_password")}
        secure
        value={v}
        onChange={(x) => {
          setV(x);
          setE("");
        }}
        error={e}
      />
      <Button
        label={t("act.save")}
        onPress={async () => {
          if (v.length < 10) return setE("form.password");
          if (
            await act(
              async () => {
                const { error } = await db.auth.updateUser({ password: v });
                if (error) throw error;
              },
              [],
              "state.saved",
            )
          )
            r.replace("/");
        }}
      />
    </Screen>
  );
}
