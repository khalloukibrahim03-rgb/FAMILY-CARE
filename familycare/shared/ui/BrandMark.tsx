import { Image, StyleSheet } from "react-native";

// The FamilyCare logo mark (house, family heart, leaves). Width is `size`; the
// height follows the artwork's aspect ratio.
const LOGO = require("../../assets/brand/logo-mark.png");
const ASPECT = 810 / 912;

export function BrandMark({ size = 56 }: { size?: number }) {
  return (
    <Image
      accessible={false}
      importantForAccessibility="no"
      source={LOGO}
      resizeMode="contain"
      style={[styles.image, { width: size, height: size * ASPECT }]}
    />
  );
}

const styles = StyleSheet.create({
  image: { alignSelf: "flex-start" },
});
