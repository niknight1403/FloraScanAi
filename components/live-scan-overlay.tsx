import { StyleSheet, Text, View } from "react-native";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { Flora } from "./flora-ui";
import type { ScanHint } from "@/lib/live-scan-guide";

const hints: Record<ScanHint, { icon: keyof typeof MaterialIcons.glyphMap; label: string }> = {
  search: { icon: "center-focus-strong", label: "Pflanze in den Rahmen halten" },
  dark: { icon: "brightness-medium", label: "Motiv im Bild zu dunkel" },
  left: { icon: "arrow-back", label: "Nach links schwenken" },
  right: { icon: "arrow-forward", label: "Nach rechts schwenken" },
  up: { icon: "arrow-upward", label: "Nach oben schwenken" },
  down: { icon: "arrow-downward", label: "Nach unten schwenken" },
  closer: { icon: "zoom-in", label: "Näher heran" },
  back: { icon: "zoom-out", label: "Weiter zurück" },
  steady: { icon: "pan-tool", label: "Ruhig halten und fokussieren" },
  ready: { icon: "check-circle", label: "Passt. Ruhig halten." },
};

export function LiveScanOverlay({ hint, seconds }: { hint: ScanHint; seconds: number }) {
  const { icon, label } = hints[hint];
  const color = hint === "ready" ? Flora.green : Flora.amber;
  return (
    <View pointerEvents="none" style={styles.overlay}>
      <View style={styles.count}>
        <View style={styles.dot} />
        <Text style={styles.countText}>LIVE · {seconds}s</Text>
      </View>
      <View style={[styles.hint, { borderColor: color }]}>
        <MaterialIcons name={icon} size={24} color={color} />
        <Text accessibilityLiveRegion="polite" style={styles.label}>{label}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: { position: "absolute", top: 0, bottom: 0, left: 0, right: 0, padding: 14, alignItems: "center", justifyContent: "space-between" },
  count: { flexDirection: "row", alignItems: "center", gap: 7, borderRadius: 16, paddingHorizontal: 10, paddingVertical: 6, backgroundColor: "rgba(7,9,14,0.93)" },
  dot: { width: 7, height: 7, borderRadius: 8, backgroundColor: Flora.red },
  countText: { color: Flora.text, fontSize: 13, fontWeight: "700" },
  hint: { flexDirection: "row", alignItems: "center", gap: 9, borderWidth: 1, borderRadius: 16, padding: 11, backgroundColor: "rgba(7,9,14,0.93)", maxWidth: "100%" },
  label: { color: Flora.text, fontSize: 15, fontWeight: "700", flexShrink: 1 },
});
