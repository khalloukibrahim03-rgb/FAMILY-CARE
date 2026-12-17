// Composer: text and photos for the family group.
import { useState } from "react";
import { Image, ScrollView, StyleSheet, View } from "react-native";
import { useRouter } from "expo-router";
import * as ImagePicker from "expo-image-picker";

import { useSession } from "@/features/auth/hooks";
import { createPost, deletePost, uploadPostMedia, type PendingMedia } from "@/features/council/api";
import { mapCouncilError } from "@/features/council/errors";
import { useInvalidateCouncil } from "@/features/council/hooks";
import { postContentSchema } from "@/features/council/schemas";
import {
  getCouncilMediaMaxBytes,
  MAX_COUNCIL_MEDIA_ITEMS,
  resolveCouncilMediaMimeType,
} from "@/features/council/media";
import { useMyFamily } from "@/features/family/hooks";
import { t, type StringKey } from "@/shared/i18n";
import { theme } from "@/shared/theme";
import { Button } from "@/shared/ui/Button";
import { Input } from "@/shared/ui/Input";
import { Screen } from "@/shared/ui/Screen";
import { AppText } from "@/shared/ui/Text";

export default function NewPostScreen() {
  const router = useRouter();
  const { family } = useMyFamily();
  const { session } = useSession();
  const invalidateCouncil = useInvalidateCouncil();
  const familyId = family?.family.id;
  const uid = session?.user.id;

  const [content, setContent] = useState("");
  const [media, setMedia] = useState<PendingMedia[]>([]);
  const [errorKey, setErrorKey] = useState<StringKey | null>(null);
  const [uploading, setUploading] = useState(false);
  const [cleanupBlocked, setCleanupBlocked] = useState(false);

  async function pickPhotos() {
    setErrorKey(null);
    if (media.length >= MAX_COUNCIL_MEDIA_ITEMS) {
      setErrorKey("council.error.mediaLimit");
      return;
    }
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        allowsMultipleSelection: true,
        selectionLimit: MAX_COUNCIL_MEDIA_ITEMS - media.length,
        quality: 0.7,
      });
      if (result.canceled) return;

      const additions: PendingMedia[] = [];
      for (const asset of result.assets) {
        const mimeType = resolveCouncilMediaMimeType("image", asset.mimeType, asset.fileName);
        if (!mimeType) {
          setErrorKey("council.error.mediaFormat");
          return;
        }
        if (asset.fileSize != null && asset.fileSize > getCouncilMediaMaxBytes("image")) {
          setErrorKey("council.error.mediaSize");
          return;
        }
        additions.push({
          uri: asset.uri,
          mimeType,
          mediaType: "image",
          width: asset.width ?? null,
          height: asset.height ?? null,
          durationSeconds: null,
          fileName: asset.fileName ?? null,
          fileSize: asset.fileSize ?? null,
        });
      }
      if (media.length + additions.length > MAX_COUNCIL_MEDIA_ITEMS) {
        setErrorKey("council.error.mediaLimit");
        return;
      }
      setMedia((prev) => [...prev, ...additions]);
    } catch {
      setErrorKey("council.error.media");
    }
  }

  function removeMedia(index: number) {
    setMedia((prev) => prev.filter((_, i) => i !== index));
  }

  async function submit() {
    if (!familyId || !uid || cleanupBlocked) return;
    setErrorKey(null);
    const parsed = postContentSchema.safeParse(content);
    if (!parsed.success) {
      setErrorKey("council.error.contentTooLong");
      return;
    }
    const contentText = parsed.data.trim();
    if (contentText.length === 0 && media.length === 0) {
      setErrorKey("council.error.needContent");
      return;
    }
    setUploading(true);
    let createdPostId: string | null = null;
    try {
      createdPostId = await createPost({ familyId, authorId: uid, content: contentText });
      if (media.length > 0) await uploadPostMedia(familyId, createdPostId, media);
      invalidateCouncil();
      router.replace("/council");
    } catch (error) {
      let cleanupFailed = false;
      if (createdPostId) {
        try {
          await deletePost(createdPostId);
        } catch {
          cleanupFailed = true;
        }
      }
      setCleanupBlocked(cleanupFailed);
      setErrorKey(cleanupFailed ? "council.error.cleanup" : mapCouncilError(error));
      setUploading(false);
    }
  }

  return (
    <Screen>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.header}>
          <AppText variant="display" tKey="council.composer.title" />
          <AppText variant="body" color="textSecondary" tKey="council.composer.subtitle" />
        </View>

        <Input
          label={t("council.composer.contentPlaceholder")}
          placeholder={t("council.composer.contentPlaceholder")}
          value={content}
          onChangeText={setContent}
          multiline
          style={styles.contentInput}
        />

        <Button
          title={t("council.composer.addPhotoOnly")}
          variant="secondary"
          disabled={uploading || cleanupBlocked}
          onPress={() => void pickPhotos()}
        />

        {media.length > 0 ? (
          <View style={styles.attached}>
            <AppText variant="bodyStrong" tKey="council.composer.attached" />
            {media.map((m, i) => (
              <View key={`${m.uri}-${i}`} style={styles.attachedRow}>
                <Image source={{ uri: m.uri }} style={styles.thumb} resizeMode="cover" />
                <View style={styles.attachedInfo}>
                  <AppText variant="caption" color="textSecondary" numberOfLines={1}>
                    {m.fileName ?? m.mimeType}
                  </AppText>
                </View>
                <Button
                  title={t("council.composer.remove")}
                  variant="ghost"
                  size="md"
                  disabled={uploading || cleanupBlocked}
                  onPress={() => removeMedia(i)}
                />
              </View>
            ))}
          </View>
        ) : null}

        {errorKey ? (
          <AppText variant="body" color="danger" accessibilityLiveRegion="polite">
            {t(errorKey)}
          </AppText>
        ) : null}

        {uploading ? (
          <AppText variant="body" color="textSecondary" tKey="council.uploading" />
        ) : null}

        <Button
          title={t("council.composer.submit")}
          loading={uploading}
          disabled={uploading || cleanupBlocked}
          onPress={() => void submit()}
        />
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { gap: theme.spacing.m, paddingBottom: theme.spacing.xxl },
  header: { gap: theme.spacing.s, marginTop: theme.spacing.l },
  contentInput: { minHeight: 120 },
  attached: {
    backgroundColor: theme.colors.surface,
    borderRadius: theme.radius.l,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: theme.colors.border,
    padding: theme.spacing.m,
    gap: theme.spacing.s,
    ...theme.shadow.card,
  },
  attachedRow: { flexDirection: "row", alignItems: "center", gap: theme.spacing.m },
  attachedInfo: { flex: 1 },
  thumb: { width: 64, height: 64, borderRadius: theme.radius.m },
});
