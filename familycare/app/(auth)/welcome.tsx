// Onboarding Step 1 (§4): welcome screen explaining the product.
import { StyleSheet, View } from "react-native";
import { router } from "expo-router";

import { t } from "@/shared/i18n";
import { theme } from "@/shared/theme";
import { BrandMark } from "@/shared/ui/BrandMark";
import { Button } from "@/shared/ui/Button";
import { Screen } from "@/shared/ui/Screen";
import { AppText } from "@/shared/ui/Text";

const values = [
  { titleKey: "onboarding.welcome.value1Title", bodyKey: "onboarding.welcome.value1Body" },
  { titleKey: "onboarding.welcome.value2Title", bodyKey: "onboarding.welcome.value2Body" },
  { titleKey: "onboarding.welcome.value3Title", bodyKey: "onboarding.welcome.value3Body" },
] as const;

export default function WelcomeScreen() {
  return (
    <Screen>
      <View style={styles.header}>
        <BrandMark size={64} />
        <AppText variant="bodyStrong" color="forest">
          {t("app.name")}
        </AppText>
        <AppText variant="display" tKey="onboarding.welcome.title" />
        <AppText variant="body" color="textSecondary" tKey="onboarding.welcome.subtitle" />
      </View>

      {values.map((v) => (
        <View key={v.titleKey} style={styles.card}>
          <AppText variant="bodyStrong" tKey={v.titleKey} />
          <AppText variant="body" color="textSecondary" tKey={v.bodyKey} />
        </View>
      ))}

      <View style={styles.actions}>
        <Button
          title={t("onboarding.welcome.createAccount")}
          onPress={() => router.push("/sign-up")}
        />
        <Button
          title={t("onboarding.welcome.signIn")}
          variant="ghost"
          onPress={() => router.push("/sign-in")}
        />
        <Button
          title={t("onboarding.welcome.join")}
          variant="secondary"
          onPress={() => router.push("/sign-in")}
          accessibilityLabel={t("onboarding.welcome.join")}
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: {
    gap: theme.spacing.s,
    marginTop: theme.spacing.xxl,
    marginBottom: theme.spacing.l,
  },
  card: {
    backgroundColor: theme.colors.surface,
    borderRadius: theme.radius.l,
    borderWidth: 1,
    borderColor: theme.colors.border,
    padding: theme.spacing.m,
    gap: theme.spacing.xs,
    marginVertical: theme.spacing.xs,
  },
  actions: {
    marginTop: theme.spacing.l,
  },
});
