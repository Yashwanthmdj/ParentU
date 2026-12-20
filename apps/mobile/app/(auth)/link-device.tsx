import { errorKey } from "@parentos/core";
import { useState } from "react";
import { client, refresh, useT } from "@/lib/core";
import { Button, Field, Screen, Txt } from "@/ui";
export default function LinkDevice() {
  const t = useT(),
    [code, setCode] = useState(""),
    [err, setErr] = useState("");
  return (
    <Screen title={t("link.title")}>
      <Txt tone="muted">{t("link.body")}</Txt>
      <Field
        label={t("link.code")}
        value={code}
        onChange={(v) => {
          setCode(v.toUpperCase());
          setErr("");
        }}
        error={err}
        autoFocus
      />
      <Button
        label={t("act.next")}
        disabled={code.replace(/\W/g, "").length !== 8}
        onPress={async () => {
          try {
            if (await client.linkDevice(code)) await refresh("families", "profile");
            else setErr("link.bad");
          } catch (e) {
            setErr(errorKey(e));
          }
        }}
      />
    </Screen>
  );
}
