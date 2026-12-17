// Onboarding Step 4 (§4): create the family profile.
import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { router } from "expo-router";

import { mapFamilyError, createFamily } from "@/features/family/api";
import { useInvalidateFamily } from "@/features/family/hooks";
import {
  FAMILY_TIMEZONES,
  familyNameSchema,
  timezoneSchema,
} from "@/features/family/schemas";
import { t } from "@/shared/i18n";
import { theme } from "@/shared/theme";
import { Button } from "@/shared/ui/Button";
import { Input } from "@/shared/ui/Input";
import { OnboardingProgress } from "@/shared/ui/OnboardingProgress";
import { Screen } from "@/shared/ui/Screen";
import { AppText } from "@/shared/ui/Text";

const STEP = 4;
const TOTAL = 8;

export default function CreateFamilyScreen() {
  const [name, setName] = useState("");
  const [timezone, setTimezone] = useState<string>(FAMILY_TIMEZONES[0]);
  const [nameError, setNameError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const invalidateFamily = useInvalidateFamily();

  async function submit() {
    setFormError(null);
    const parsedName = familyNameSchema.safeParse(name);
    if (!parsedName.success) {
      setNameError(parsedName.error.issues[0]?.message ?? "family.error.nameLength");
      return;
    }
    const parsedTz = timezoneSchema.safeParse(timezone);
    if (!parsedTz.success) {
      setFormError(t("common.error"));
      return;
    }
    setNameError(null);
    setLoading(true);
    try {
      await createFamily({ name: parsedName.data, timezone: parsedTz.data });
      invalidateFamily();
      router.replace("/onboarding/invite");
    } catch (error) {
      setFormError(t(mapFamilyError(error) as Parameters<typeof t>[0]));
    } finally {
      setLoading(false);
    }
  }

  return (
    <Screen>
      <OnboardingProgress
        step={STEP}
        total={TOTAL}
        labelKey="onboarding.createFamily.title"
      />
      <View style={styles.header}>
        <AppText variant="display" tKey="onboarding.createFamily.title" />
        <AppText variant="body" color="textSecondary" tKey="onboarding.createFamily.subtitle" />
      </View>

      <Input
        label={t("onboarding.createFamily.nameLabel")}
        placeholder={t("onboarding.createFamily.namePlaceholder")}
        autoCapitalize="words"
        value={name}
        onChangeText={setName}
        errorKey={(nameError as never) ?? null}
      />

      <AppText variant="bodyStrong" tKey="onboarding.createFamily.timezoneLabel" />
      <View style={styles.timezoneGrid}>
        {FAMILY_TIMEZONES.map((tz) => (
          <Pressable
            key={tz}
            accessibilityRole="radio"
            accessibilityState={{ selected: tz === timezone }}
            onPress={() => setTimezone(tz)}
            style={[styles.chip, tz === timezone ? styles.chipActive : null]}
          >
            <AppText
              variant="caption"
              color={tz === timezone ? "forest" : "textSecondary"}
            >
              {tz.replace("_", " ")}
            </AppText>
          </Pressable>
        ))}
      </View>

      {formError ? (
        <AppText variant="body" color="danger" accessibilityLiveRegion="polite">
          {formError}
        </AppText>
      ) : null}

      <Button
        title={t("common.continue")}
        onPress={submit}
        loading={loading}
        accessibilityLabel={t("common.continue")}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: {
    gap: theme.spacing.s,
    marginBottom: theme.spacing.l,
  },
  timezoneGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: theme.spacing.s,
    marginVertical: theme.spacing.s,
  },
  chip: {
    borderRadius: theme.radius.pill,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.surface,
    paddingHorizontal: theme.spacing.m,
    minHeight: theme.touchTarget.standard,
    justifyContent: "center",
  },
  chipActive: {
    borderColor: theme.colors.forest,
    backgroundColor: theme.colors.sageSoft,
  },
});
