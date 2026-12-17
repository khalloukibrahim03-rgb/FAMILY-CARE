import { Component, type ErrorInfo, type ReactNode } from "react";
import { StyleSheet, View } from "react-native";

import { reportError } from "@/services/monitoring";
import { theme } from "@/shared/theme";
import { BrandMark } from "./BrandMark";
import { Button } from "./Button";
import { AppText } from "./Text";
import { t } from "@/shared/i18n";

type State = { failed: boolean };

/** Last line of defence: show a calm recovery screen instead of a white crash. */
export class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { failed: false };

  static getDerivedStateFromError(): State {
    return { failed: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    reportError(error, { source: "boundary", component: info.componentStack?.split("\n")[1]?.trim() }, true);
  }

  private retry = () => this.setState({ failed: false });

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <View style={styles.container} accessibilityLiveRegion="polite">
        <BrandMark size={64} />
        <AppText variant="title" style={styles.centered} tKey="error.title" />
        <AppText color="textSecondary" style={styles.centered} tKey="error.body" />
        <Button title={t("error.retry")} onPress={this.retry} />
      </View>
    );
  }
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: theme.spacing.m,
    padding: theme.spacing.xl,
    backgroundColor: theme.colors.background,
  },
  centered: { textAlign: "center" },
});
