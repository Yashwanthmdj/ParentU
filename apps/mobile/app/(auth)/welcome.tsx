import { locales } from "@parentos/i18n";
import { useRouter } from "expo-router";
import { View } from "react-native";
import { useApp, useT } from "@/lib/core";
import { Mark } from "@/ui/brand";
import { Button, Chips, Gap, Screen, Txt } from "@/ui";
export default function Welcome() {
  const t = useT(),
    r = useRouter(),
    { locale, set } = useApp();
  return (
    <Screen back={false}>
      <Chips label={t("onb.language")} options={locales} value={locale} onChange={(l) => set({ locale: l })} />
      <Gap s="lg" />
      <Mark size={84} />
      <View style={{ gap: 12 }}>
        <Txt v="display" style={{ maxWidth: 420 }}>
          {t("app.tagline")}
        </Txt>
        <Txt tone="muted" style={{ maxWidth: 420 }}>
          {t("auth.welcome_body")}
        </Txt>
      </View>
      <Gap s="sm" />
      <View style={{ gap: 12 }}>
        <Button label={t("auth.sign_up")} onPress={() => r.push("/sign?mode=up")} />
        <Button kind="soft" label={t("auth.have_account")} onPress={() => r.push("/sign")} />
        <Button kind="plain" label={t("auth.child_device")} onPress={() => r.push("/link-device")} />
      </View>
    </Screen>
  );
}
