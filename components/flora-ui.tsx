import type { ReactNode } from "react";
import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from "react-native";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";

export const Flora = {
  bg: "#07090E",
  surface: "#0B0F19",
  surfaceRaised: "#101722",
  line: "#202B3A",
  text: "#F2F6F4",
  muted: "#8996A6",
  dim: "#596675",
  green: "#58D9A0",
  greenDark: "#143C30",
  amber: "#EABB69",
  amberDark: "#3A2C16",
  red: "#FF7F80",
  redDark: "#3C2027",
  white: "#FFFFFF",
};

export function Page({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.page, style]}>{children}</View>;
}

export function BrandHeader({
  eyebrow = "PLANT CARE INTELLIGENCE",
  title = "FloraScan",
  right,
}: {
  eyebrow?: string;
  title?: string;
  right?: ReactNode;
}) {
  return (
    <View style={styles.header}>
      <View style={styles.brandRow}>
        <View style={styles.brandMark}>
          <MaterialIcons name="center-focus-strong" size={21} color={Flora.green} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.eyebrow}>{eyebrow}</Text>
          <Text style={styles.brandTitle}>{title}</Text>
        </View>
        {right}
      </View>
    </View>
  );
}

export function Surface({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.surface, style]}>{children}</View>;
}

export function StatusBadge({
  label,
  tone = "green",
  icon,
}: {
  label: string;
  tone?: "green" | "amber" | "red" | "neutral";
  icon?: keyof typeof MaterialIcons.glyphMap;
}) {
  const toneStyle = tone === "amber" ? styles.badgeAmber : tone === "red" ? styles.badgeRed : tone === "neutral" ? styles.badgeNeutral : styles.badgeGreen;
  const color = tone === "amber" ? Flora.amber : tone === "red" ? Flora.red : tone === "neutral" ? Flora.muted : Flora.green;
  return (
    <View style={[styles.badge, toneStyle]}>
      {icon ? <MaterialIcons name={icon} size={13} color={color} /> : null}
      <Text style={[styles.badgeText, { color }]}>{label}</Text>
    </View>
  );
}

export function FloraButton({
  label,
  onPress,
  icon,
  tone = "primary",
  disabled = false,
  compact = false,
  style,
}: {
  label: string;
  onPress: () => void;
  icon?: keyof typeof MaterialIcons.glyphMap;
  tone?: "primary" | "quiet" | "outline" | "danger";
  disabled?: boolean;
  compact?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const buttonStyle = tone === "quiet" ? styles.buttonQuiet : tone === "outline" ? styles.buttonOutline : tone === "danger" ? styles.buttonDanger : styles.buttonPrimary;
  const color = tone === "primary" ? Flora.bg : tone === "danger" ? Flora.red : tone === "quiet" ? Flora.muted : Flora.text;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.button, compact && styles.buttonCompact, buttonStyle, disabled && styles.buttonDisabled, pressed && !disabled && styles.buttonPressed, style]}
    >
      {icon ? <MaterialIcons name={icon} size={18} color={color} /> : null}
      <Text style={[styles.buttonText, { color }, disabled && { color: Flora.dim }]}>{label}</Text>
    </Pressable>
  );
}

export function SectionTitle({ title, caption, trailing }: { title: string; caption?: string; trailing?: ReactNode }) {
  return (
    <View style={styles.sectionTitleRow}>
      <View style={{ flex: 1 }}>
        <Text style={styles.sectionTitle}>{title}</Text>
        {caption ? <Text style={styles.caption}>{caption}</Text> : null}
      </View>
      {trailing}
    </View>
  );
}

export function ChoiceChip({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={[styles.choice, selected && styles.choiceSelected]}>
      <Text style={[styles.choiceText, selected && styles.choiceTextSelected]}>{label}</Text>
    </Pressable>
  );
}

export function SmallIconButton({
  icon,
  onPress,
  active = false,
  label,
}: {
  icon: keyof typeof MaterialIcons.glyphMap;
  onPress: () => void;
  active?: boolean;
  label: string;
}) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} style={[styles.iconButton, active && styles.iconButtonActive]}>
      <MaterialIcons name={icon} size={19} color={active ? Flora.green : Flora.text} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: Flora.bg },
  header: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 16 },
  brandRow: { flexDirection: "row", alignItems: "center", gap: 11 },
  brandMark: { width: 40, height: 40, borderRadius: 14, backgroundColor: Flora.greenDark, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: "#235643" },
  eyebrow: { color: Flora.green, fontSize: 9, fontWeight: "800", letterSpacing: 1.5 },
  brandTitle: { color: Flora.text, fontSize: 21, fontWeight: "700", letterSpacing: -0.5, marginTop: 2 },
  surface: { backgroundColor: Flora.surface, borderColor: Flora.line, borderWidth: 1, borderRadius: 18, padding: 16 },
  badge: { alignSelf: "flex-start", flexDirection: "row", gap: 5, alignItems: "center", paddingHorizontal: 9, paddingVertical: 6, borderRadius: 99, borderWidth: 1 },
  badgeGreen: { backgroundColor: "#10271F", borderColor: "#214C39" },
  badgeAmber: { backgroundColor: Flora.amberDark, borderColor: "#604A22" },
  badgeRed: { backgroundColor: Flora.redDark, borderColor: "#65343A" },
  badgeNeutral: { backgroundColor: "#131A25", borderColor: Flora.line },
  badgeText: { fontSize: 10, fontWeight: "800", letterSpacing: 0.5 },
  button: { minHeight: 50, paddingHorizontal: 16, borderRadius: 15, flexDirection: "row", justifyContent: "center", alignItems: "center", gap: 9 },
  buttonCompact: { minHeight: 40, paddingHorizontal: 12, borderRadius: 12 },
  buttonPrimary: { backgroundColor: Flora.green },
  buttonQuiet: { backgroundColor: "#111823" },
  buttonOutline: { backgroundColor: "transparent", borderWidth: 1, borderColor: Flora.line },
  buttonDanger: { backgroundColor: Flora.redDark, borderWidth: 1, borderColor: "#65343A" },
  buttonDisabled: { backgroundColor: "#18211F", borderColor: "#26342F" },
  buttonPressed: { opacity: 0.78, transform: [{ scale: 0.985 }] },
  buttonText: { fontSize: 14, fontWeight: "800", letterSpacing: 0.1 },
  sectionTitleRow: { flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 11 },
  sectionTitle: { color: Flora.text, fontSize: 16, fontWeight: "700", letterSpacing: -0.2 },
  caption: { color: Flora.muted, fontSize: 12, marginTop: 4, lineHeight: 17 },
  choice: { backgroundColor: "#0A1018", borderWidth: 1, borderColor: Flora.line, borderRadius: 12, paddingHorizontal: 12, minHeight: 38, justifyContent: "center" },
  choiceSelected: { backgroundColor: "#123327", borderColor: "#3E9C70" },
  choiceText: { color: Flora.muted, fontSize: 12, fontWeight: "700" },
  choiceTextSelected: { color: Flora.green },
  iconButton: { height: 40, width: 40, borderRadius: 13, backgroundColor: "#111823", borderWidth: 1, borderColor: Flora.line, alignItems: "center", justifyContent: "center" },
  iconButtonActive: { backgroundColor: "#133528", borderColor: "#3E9C70" },
});
