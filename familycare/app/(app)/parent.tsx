// Parent Home (§6): three BIG, warm actions — "I'M OK", "SHARE SOMETHING",
// "I NEED SOMETHING". Designed for nontechnical elders: huge targets, short
// words, immediate feedback, and the reassurance that a missed check-in is
// only a reminder — never treated as an emergency.
import { useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import { useRouter } from "expo-router";

import { useSession } from "@/features/auth/hooks";
import { useMyFamily } from "@/features/family/hooks";
import { useInvalidateCare, useOpenRequests, useTodayCheckin } from "@/features/care/hooks";
import { createCareRequest, submitCheckin, updateCareRequest } from "@/features/care/api";
import { mapCareError } from "@/features/care/errors";
import {
  CARE_REQUEST_TYPES,
  careRequestSchema,
  checkinNoteSchema,
  type CareRequestType,
} from "@/features/council/schemas";
import { t, type StringKey } from "@/shared/i18n";
import { theme } from "@/shared/theme";
import { Button } from "@/shared/ui/Button";
import { IconTile, type IconName } from "@/shared/ui/Icon";
import { Input } from "@/shared/ui/Input";
import { Screen } from "@/shared/ui/Screen";
import { AppText } from "@/shared/ui/Text";
import { clockTime, relativeTime } from "@/shared/utils/time";

type BigVariant = "forest" | "sage" | "beige" | "accent" | "success";

const bigColors: Record<BigVariant, { bg: string; fg: string; sub: string }> = {
  forest: { bg: theme.colors.forest, fg: theme.colors.white, sub: theme.colors.sageSoft },
  sage: { bg: theme.colors.sageSoft, fg: theme.colors.forest, sub: theme.colors.textSecondary },
  beige: { bg: theme.colors.beige, fg: theme.colors.accentInk, sub: theme.colors.accentInk },
  accent: { bg: theme.colors.accent, fg: theme.colors.accentInk, sub: theme.colors.accentInk },
  success: { bg: theme.colors.success, fg: theme.colors.white, sub: theme.colors.successSoft },
};

function BigAction({
  label,
  sub,
  icon,
  variant,
  onPress,
  disabled,
  loading,
}: {
  label: string;
  sub?: string;
  icon: IconName;
  variant: BigVariant;
  onPress: () => void;
  disabled?: boolean;
  loading?: boolean;
}) {
  const colors = bigColors[variant];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: disabled || loading }}
      disabled={disabled || loading}
      onPress={onPress}
      style={({ pressed }) => [
        styles.big,
        { backgroundColor: colors.bg },
        pressed && styles.pressed,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={colors.fg} />
      ) : (
        <>
          <IconTile name={icon} tone="amber" size={64} />
          <View style={styles.bigText}>
            <AppText variant="title" style={{ color: colors.fg }}>
              {label}
            </AppText>
            {sub ? (
              <AppText variant="body" style={{ color: colors.sub }}>
                {sub}
              </AppText>
            ) : null}
          </View>
        </>
      )}
    </Pressable>
  );
}

export default function ParentHomeScreen() {
  const router = useRouter();
  const { family } = useMyFamily();
  const { session } = useSession();
  const familyId = family?.family.id;
  const uid = session?.user.id;
  const todayQuery = useTodayCheckin(familyId, uid);
  const today = todayQuery.checkin;
  const invalidateCare = useInvalidateCare();
  const requestsQuery = useOpenRequests(familyId);
  const myRequests = requestsQuery.requests.filter((r) => r.isMine);

  const [note, setNote] = useState("");
  const [panelOpen, setPanelOpen] = useState(false);
  const [requestType, setRequestType] = useState<CareRequestType | null>(null);
  const [details, setDetails] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [errorKey, setErrorKey] = useState<StringKey | null>(null);
  const [busy, setBusy] = useState(false);
  const [requestActionId, setRequestActionId] = useState<string | null>(null);

  async function checkIn() {
    if (!familyId || !uid) return;
    setBusy(true);
    setErrorKey(null);
    try {
      const parsedNote = checkinNoteSchema.safeParse(note);
      if (!parsedNote.success) {
        setErrorKey("care.error.noteTooLong");
        return;
      }
      const result = await submitCheckin({
        familyId,
        userId: uid,
        note: parsedNote.data,
      });
      setMessage(result === "already" ? t("care.error.alreadyCheckedIn") : t("parent.checkedIn"));
      setNote("");
      invalidateCare();
    } catch (error) {
      setErrorKey(mapCareError(error));
    } finally {
      setBusy(false);
    }
  }

  async function sendRequest() {
    if (!familyId || !uid || !requestType) return;
    setBusy(true);
    setErrorKey(null);
    try {
      const parsed = careRequestSchema.safeParse({ requestType, details });
      if (!parsed.success) {
        setErrorKey((parsed.error.issues[0]?.message ?? "common.error") as StringKey);
        return;
      }
      await createCareRequest({
        familyId,
        userId: uid,
        requestType: parsed.data.requestType,
        details: parsed.data.details,
      });
      setMessage(t("parent.requestSent"));
      setRequestType(null);
      setDetails("");
      setPanelOpen(false);
      invalidateCare();
    } catch (error) {
      setErrorKey(mapCareError(error));
    } finally {
      setBusy(false);
    }
  }

  async function changeRequest(id: string, action: "resolve" | "cancel") {
    if (!uid || requestActionId) return;
    setRequestActionId(id);
    setErrorKey(null);
    try {
      await updateCareRequest(id, action, uid);
      invalidateCare();
    } catch (error) {
      setErrorKey(mapCareError(error));
    } finally {
      setRequestActionId(null);
    }
  }

  return (
    <Screen>
      <ScrollView contentContainerStyle={styles.content}>
        <AppText variant="display" tKey="parent.title" />

        {message ? (
          <View style={styles.banner}>
            <AppText variant="body" color="success">
              {message}
            </AppText>
          </View>
        ) : null}
        {errorKey ? (
          <AppText variant="body" color="danger" accessibilityLiveRegion="polite">
            {t(errorKey)}
          </AppText>
        ) : null}

        {todayQuery.isError ? (
          <View style={styles.requestFeedback}>
            <AppText variant="body" color="danger" tKey="care.checkinLoadError" />
            <Button title={t("parent.requestsRetry")} variant="secondary" onPress={() => void todayQuery.refetch()} />
          </View>
        ) : null}
        <BigAction
          label={t("parent.checkIn")}
          sub={
            today
              ? `${t("parent.checkedInAt")} ${clockTime(today.checkedInAt)}`
              : todayQuery.isPending
                ? t("common.loading")
                : t("parent.checkinHint")
          }
          icon="checkin"
          variant={today ? "success" : "accent"}
          disabled={!!today || todayQuery.isError || todayQuery.isPending}
          loading={busy || todayQuery.isPending}
          onPress={() => void checkIn()}
        />
        {today?.note ? (
          <AppText variant="body" color="textSecondary">
            {today.note}
          </AppText>
        ) : null}
        {!today && !todayQuery.isError && !todayQuery.isPending ? (
          <Input
            label={t("parent.addNote")}
            value={note}
            onChangeText={setNote}
            multiline
          />
        ) : null}

        <BigAction
          label={t("parent.share")}
          sub={t("council.composer.subtitle")}
          icon="memories"
          variant="sage"
          onPress={() => router.push("/council/new-post")}
        />

        <BigAction
          label={t("parent.need")}
          sub={t("parent.needWhat")}
          icon="help"
          variant="sage"
          onPress={() => setPanelOpen((o) => !o)}
        />

        {panelOpen ? (
          <View style={styles.panel}>
            <AppText variant="heading" tKey="parent.needWhat" />
            <View style={styles.chipRow}>
              {CARE_REQUEST_TYPES.map((type) => (
                <Pressable
                  key={type}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: requestType === type }}
                  onPress={() => setRequestType(type)}
                  style={[
                    styles.chip,
                    requestType === type ? styles.chipActive : null,
                  ]}
                >
                  <AppText
                    variant="bodyStrong"
                    color={requestType === type ? "forest" : "textSecondary"}
                  >
                    {t(`care.type.${type}`)}
                  </AppText>
                </Pressable>
              ))}
            </View>
            {requestType ? (
              <>
                <Input
                  label={t("parent.addNote")}
                  value={details}
                  onChangeText={setDetails}
                  multiline
                />
                <Button
                  title={t("parent.need")}
                  loading={busy}
                  onPress={() => void sendRequest()}
                />
              </>
            ) : null}
          </View>
        ) : null}

        <View style={styles.requestsBlock}>
          <AppText variant="heading" tKey="parent.myRequests" />
          {requestsQuery.isPending ? (
            <View style={styles.requestFeedback}>
              <ActivityIndicator color={theme.colors.forest} />
              <AppText variant="body" color="textSecondary" tKey="parent.requestsLoading" />
            </View>
          ) : requestsQuery.isError ? (
            <View style={styles.requestFeedback}>
              <AppText variant="body" color="danger" tKey="parent.requestsError" />
              <Button title={t("parent.requestsRetry")} variant="secondary" onPress={() => void requestsQuery.refetch()} />
            </View>
          ) : myRequests.length === 0 ? (
            <AppText variant="body" color="textSecondary" tKey="parent.requestsEmpty" />
          ) : null}
          {myRequests.map((r) => (
            <View key={r.id} style={styles.requestRow}>
              <View style={styles.requestInfo}>
                <AppText variant="bodyStrong">{t(`care.type.${r.requestType}`)}</AppText>
                {r.details ? (
                  <AppText variant="body" color="textSecondary">
                    {r.details}
                  </AppText>
                ) : null}
                <AppText variant="caption" color="textSecondary">
                  {`${relativeTime(r.createdAt)} · ${t(`parent.status.${r.status}`)}${
                    r.claimerName ? ` · ${r.claimerName}` : ""
                  }`}
                </AppText>
              </View>
              {r.status === "open" ? (
                <Button
                  title={t("parent.cancelRequest")}
                  variant="ghost"
                  size="md"
                  loading={requestActionId === r.id}
                  disabled={requestActionId !== null && requestActionId !== r.id}
                  onPress={() => void changeRequest(r.id, "cancel")}
                />
              ) : null}
              {r.status === "claimed" ? (
                <Button
                  title={t("parent.markDone")}
                  variant="secondary"
                  size="md"
                  loading={requestActionId === r.id}
                  disabled={requestActionId !== null && requestActionId !== r.id}
                  onPress={() => void changeRequest(r.id, "resolve")}
                />
              ) : null}
            </View>
          ))}
        </View>

        <Button
          title={t("parent.seeNews")}
          variant="ghost"
          onPress={() => router.push("/council")}
        />

        <View style={styles.reassurance}>
          <AppText variant="body" color="textSecondary" tKey="parent.reassurance" />
        </View>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: {
    gap: theme.spacing.m,
    paddingBottom: theme.spacing.xxl,
  },
  banner: {
    backgroundColor: theme.colors.sageSoft,
    borderRadius: theme.radius.l,
    padding: theme.spacing.m,
  },
  big: {
    minHeight: 120,
    borderRadius: theme.radius.xl,
    flexDirection: "row",
    alignItems: "center",
    gap: theme.spacing.m,
    paddingHorizontal: theme.spacing.l,
    paddingVertical: theme.spacing.m,
    marginVertical: theme.spacing.xs,
  },
  bigText: { flex: 1, gap: 2 },
  pressed: { opacity: 0.88 },
  panel: {
    backgroundColor: theme.colors.surface,
    borderRadius: theme.radius.l,
    borderWidth: 1,
    borderColor: theme.colors.border,
    padding: theme.spacing.m,
    gap: theme.spacing.s,
  },
  chipRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: theme.spacing.s,
  },
  chip: {
    borderRadius: theme.radius.pill,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.background,
    paddingHorizontal: theme.spacing.m,
    minHeight: theme.touchTarget.standard,
    justifyContent: "center",
  },
  chipActive: {
    borderColor: theme.colors.forest,
    backgroundColor: theme.colors.sageSoft,
  },
  requestsBlock: { gap: theme.spacing.s },
  requestFeedback: { gap: theme.spacing.s, alignItems: "flex-start", paddingVertical: theme.spacing.s },
  requestRow: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: theme.colors.surface,
    borderRadius: theme.radius.l,
    borderWidth: 1,
    borderColor: theme.colors.border,
    padding: theme.spacing.m,
    gap: theme.spacing.s,
  },
  requestInfo: { flex: 1, gap: 2 },
  reassurance: {
    backgroundColor: theme.colors.beige,
    borderRadius: theme.radius.l,
    padding: theme.spacing.m,
  },
});
