import { applyCutReview } from "@shared/plant-analysis";
import { useCallback, useState } from "react";
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { BrandHeader, Flora, SectionTitle, SmallIconButton, StatusBadge, Surface } from "@/components/flora-ui";
import { getPlantDetail, setActionCompleted, type PlantDetail, type ScanRecord } from "@/lib/journal-store";
import type { ActionableRecommendation } from "@shared/plant-analysis";

function formatDate(value: string) {
  return new Date(value).toLocaleDateString("de-DE", { day: "numeric", month: "long", year: "numeric" });
}
function stageLabel(stage: string) {
  return stage === "seedling" ? "Sämling" : stage === "flower" ? "Blüte" : stage === "veg" ? "Wachstum" : "Phase offen";
}
function actionTitle(action: ActionableRecommendation) {
  return action.title;
}
function riskLabel(risk: ActionableRecommendation["risk_level"]) {
  return risk === "high" ? "hoch" : risk === "moderate" ? "mittel" : "niedrig";
}

export default function PlantDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const [detail, setDetail] = useState<PlantDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);

  const refresh = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    try {
      const value = await getPlantDetail(id);
      setDetail(value);
      setLoadError(false);
    } catch {
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  }, [id]);
  useFocusEffect(useCallback(() => { void refresh(); }, [refresh]));

  const toggle = async (scanId: string, actionId: string, checked: boolean) => {
    await setActionCompleted(scanId, actionId, checked);
    await refresh();
  };

  if (loading) return <View style={styles.loading}><Text style={styles.loadingText}>Journal wird geladen …</Text></View>;
  if (loadError) return <View style={styles.loading}><Text style={styles.loadingText}>Das Journal konnte nicht geladen werden. Bitte Daten nicht löschen.</Text><Pressable onPress={() => void refresh()}><Text style={styles.backText}>Erneut versuchen</Text></Pressable><Pressable onPress={() => router.back()}><Text style={styles.backText}>Zurück</Text></Pressable></View>;
  if (!detail) return <View style={styles.loading}><Text style={styles.loadingText}>Pflanzenprofil nicht gefunden.</Text><Pressable onPress={() => router.back()}><Text style={styles.backText}>Zurück</Text></Pressable></View>;

  const current = detail.scans[0];
  const previous = detail.scans[1];
  const comparisonAngle = current?.photos.find((photo) => previous?.photos.some((olderPhoto) => olderPhoto.angle === photo.angle))?.angle;
  const currentComparePhoto = comparisonAngle ? current?.photos.find((photo) => photo.angle === comparisonAngle) : undefined;
  const previousComparePhoto = comparisonAngle ? previous?.photos.find((photo) => photo.angle === comparisonAngle) : undefined;

  return (
    <View style={styles.root}>
      <BrandHeader
        eyebrow="PFLANZENPROFIL"
        title={detail.plant.name}
        right={<SmallIconButton icon="arrow-back" label="Zurück zum Journal" onPress={() => router.back()} />}
      />
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.plantHero}>
          <View style={styles.plantIcon}><MaterialIcons name="spa" size={25} color={Flora.green} /></View>
          <View style={{ flex: 1 }}>
            <Text style={styles.heroTitle}>{detail.plant.name}</Text>
            <Text style={styles.heroSub}>{stageLabel(detail.plant.stage)} · {detail.plant.strainType === "auto" ? "Autoflower" : detail.plant.strainType === "photo" ? "Photoperiodisch" : "Sortentyp offen"}</Text>
          </View>
          {detail.plant.isDemo ? <StatusBadge label="DEMO-PROFIL" tone="amber" /> : null}
        </View>

        <View style={styles.metricRow}>
          <Surface style={styles.metricCard}>
            <Text style={styles.metricValue}>{detail.scans.length}</Text><Text style={styles.metricLabel}>SCANS</Text>
          </Surface>
          <Surface style={styles.metricCard}>
            <Text style={styles.metricValue}>{detail.scans.filter((scan) => scan.analysis.mode === "live").length}</Text><Text style={styles.metricLabel}>KI-ANALYSEN</Text>
          </Surface>
          <Surface style={styles.metricCard}>
            <Text style={styles.metricValue}>{detail.scans.reduce((total, scan) => total + scan.completedActions.length, 0)}</Text><Text style={styles.metricLabel}>ERLEDIGT</Text>
          </Surface>
        </View>

        <View style={{ marginTop: 24 }}>
          <SectionTitle title="Vorher / Nachher" caption={comparisonAngle && currentComparePhoto ? `Gleicher Winkel: ${currentComparePhoto.label}` : "Ein Vergleich erscheint, sobald zwei Scans denselben Winkel enthalten."} />
          {comparisonAngle && currentComparePhoto && previousComparePhoto ? (
            <View style={styles.compareRow}>
              <Surface style={styles.compareCard}>
                <Image source={{ uri: previousComparePhoto.uri }} style={styles.compareImage} />
                <Text style={styles.compareLabel}>VORHER · {previousComparePhoto.label.toUpperCase()}</Text>
                <Text style={styles.compareDate}>{previous ? formatDate(previous.createdAt) : "Erster Scan folgt"}</Text>
              </Surface>
              <View style={styles.compareArrow}><MaterialIcons name="arrow-forward" size={17} color={Flora.green} /></View>
              <Surface style={styles.compareCard}>
                <Image source={{ uri: currentComparePhoto.uri }} style={styles.compareImage} />
                <Text style={styles.compareLabel}>AKTUELL · {currentComparePhoto.label.toUpperCase()}</Text>
                <Text style={styles.compareDate}>{current ? formatDate(current.createdAt) : "Noch keine Aufnahme"}</Text>
              </Surface>
            </View>
          ) : (
            <Surface style={styles.compareEmpty}>
              <MaterialIcons name="photo-camera" size={20} color={Flora.dim} />
              <Text style={styles.compareEmptyText}>Für einen fairen Vergleich braucht es in zwei Scans denselben Bildwinkel — zum Beispiel jeweils die Knoten-Nahaufnahme.</Text>
            </Surface>
          )}
        </View>

        <View style={{ marginTop: 25 }}>
          <SectionTitle title="Pflanzen-Timeline" caption="Scans, Hinweise und abgehakte Maßnahmen" />
          {detail.scans.length ? detail.scans.map((scan, index) => (
            <TimelineEntry key={scan.id} scan={scan} isLast={index === detail.scans.length - 1} onToggle={(actionId, checked) => void toggle(scan.id, actionId, checked)} />
          )) : (
            <Surface style={styles.emptyCard}><Text style={styles.emptyTitle}>Noch keine Scans</Text><Text style={styles.emptyCopy}>Dein nächster Scan erscheint hier automatisch.</Text></Surface>
          )}
        </View>
        <View style={styles.localNote}><MaterialIcons name="offline-pin" size={15} color={Flora.green} /><Text style={styles.localNoteText}>Dieses Profil und die Maßnahmenliste werden lokal gespeichert.</Text></View>
      </ScrollView>
    </View>
  );
}

function TimelineEntry({ scan, isLast, onToggle }: { scan: ScanRecord; isLast: boolean; onToggle: (id: string, checked: boolean) => void }) {
  return (
    <View style={styles.timelineRow}>
      <View style={styles.timelineRail}>
        <View style={styles.timelineDot} />
        {!isLast ? <View style={styles.timelineLine} /> : null}
      </View>
      <Surface style={styles.entryCard}>
        <View style={styles.entryHeader}>
          <View style={{ flex: 1 }}>
            <Text style={styles.entryDate}>{formatDate(scan.createdAt)}</Text>
            <Text style={styles.entryContext}>{stageLabel(scan.context.stage ?? "unknown")} · {scan.context.medium ?? "Medium offen"}{scan.context.week ? ` · Woche ${scan.context.week}` : ""}</Text>
          </View>
          <StatusBadge label={scan.isDemo ? "BEISPIEL" : scan.analysis.mode === "live" ? "KI-HINWEIS" : "WARTEN"} tone={scan.isDemo ? "amber" : scan.analysis.mode === "live" ? "green" : "neutral"} />
        </View>
        {scan.photos.length ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.photoStrip}>
            {scan.photos.map((photo, index) => <View key={`${scan.id}-${photo.angle}`} style={styles.photoTile}><Image source={{ uri: photo.uri }} style={styles.photoImage} /><Text style={styles.photoLabel}>{index + 1} · {photo.label}</Text></View>)}
          </ScrollView>
        ) : (
          <View style={styles.demoSummary}><MaterialIcons name="science" size={15} color={Flora.amber} /><Text style={styles.demoSummaryText}>Beispieleintrag ohne echte Pflanzenfotos.</Text></View>
        )}
        <View style={styles.entryDivider} />
        <Text style={styles.recommendationsHeading}>MASSNAHMEN</Text>
        {applyCutReview(scan.analysis, scan.photos.length).actionable_recommendations.map((action) => {
          const done = scan.completedActions.includes(action.id);
          return (
            <View key={`${scan.id}-${action.id}`} style={styles.timelineAction}>
              <Pressable onPress={() => onToggle(action.id, !done)} style={styles.actionRow} accessibilityRole="checkbox" accessibilityState={{ checked: done }}>
                <MaterialIcons name={done ? "check-circle" : "radio-button-unchecked"} size={19} color={done ? Flora.green : Flora.muted} />
                <Text style={[styles.actionText, done && styles.actionDone]}>{actionTitle(action)}</Text>
              </Pressable>
              <Text style={styles.actionWhy}>{action.why_visible}</Text>
              {action.cut_evidence ? <Text style={styles.actionWhy}>{action.cut_evidence.target} · Fotos {action.cut_evidence.photos.join(" und ")}</Text> : null}
              <Text style={styles.actionDetailLabel}>VORGEHEN</Text>
              {action.step_by_step.map((step, stepIndex) => (
                <View key={`${scan.id}-${action.id}-${stepIndex}`} style={styles.actionStep}>
                  <Text style={styles.actionStepNumber}>{String(stepIndex + 1).padStart(2, "0")}</Text>
                  <Text style={styles.actionStepText}>{step}</Text>
                </View>
              ))}
              <Text style={styles.actionRisk}>Risiko: {riskLabel(action.risk_level)}</Text>
              {action.wait_conditions.length ? <Text style={styles.actionWait}>Warten, bis: {action.wait_conditions.join(" ")}</Text> : null}
            </View>
          );
        })}
      </Surface>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Flora.bg },
  content: { paddingHorizontal: 20, paddingBottom: 36 },
  loading: { flex: 1, backgroundColor: Flora.bg, justifyContent: "center", alignItems: "center", gap: 12 },
  loadingText: { color: Flora.muted, fontSize: 13 },
  backText: { color: Flora.green, fontWeight: "800" },
  plantHero: { flexDirection: "row", alignItems: "center", gap: 11, padding: 15, backgroundColor: Flora.surface, borderRadius: 18, borderWidth: 1, borderColor: Flora.line },
  plantIcon: { height: 48, width: 48, borderRadius: 16, backgroundColor: "#123327", alignItems: "center", justifyContent: "center" },
  heroTitle: { color: Flora.text, fontSize: 17, fontWeight: "800" },
  heroSub: { color: Flora.muted, fontSize: 11, marginTop: 4 },
  metricRow: { flexDirection: "row", gap: 8, marginTop: 10 },
  metricCard: { flex: 1, alignItems: "center", justifyContent: "center", paddingVertical: 13, paddingHorizontal: 3, borderRadius: 14 },
  metricValue: { color: Flora.green, fontSize: 18, fontWeight: "800" },
  metricLabel: { color: Flora.dim, fontSize: 7, fontWeight: "900", letterSpacing: 0.7, marginTop: 4 },
  compareRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  compareCard: { flex: 1, padding: 8, borderRadius: 15 },
  compareEmpty: { flexDirection: "row", alignItems: "center", gap: 10, padding: 14 },
  compareEmptyText: { color: Flora.muted, flex: 1, fontSize: 11, lineHeight: 16 },
  compareImage: { width: "100%", height: 103, borderRadius: 10, backgroundColor: "#101722" },
  comparePlaceholder: { width: "100%", height: 103, borderRadius: 10, backgroundColor: "#101722", alignItems: "center", justifyContent: "center" },
  compareLabel: { color: Flora.green, fontSize: 8, fontWeight: "900", letterSpacing: 1.1, marginTop: 9 },
  compareDate: { color: Flora.muted, fontSize: 9, marginTop: 3 },
  compareArrow: { width: 25, height: 25, borderRadius: 13, backgroundColor: "#11261D", alignItems: "center", justifyContent: "center" },
  timelineRow: { flexDirection: "row", gap: 10 },
  timelineRail: { width: 12, alignItems: "center", paddingTop: 17 },
  timelineDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: Flora.green, borderWidth: 2, borderColor: "#163324", zIndex: 1 },
  timelineLine: { width: 1, flex: 1, minHeight: 30, backgroundColor: "#283B32", marginTop: 4 },
  entryCard: { flex: 1, marginBottom: 11, padding: 13 },
  entryHeader: { flexDirection: "row", alignItems: "center", gap: 8 },
  entryDate: { color: Flora.text, fontSize: 13, fontWeight: "800" },
  entryContext: { color: Flora.muted, fontSize: 10, marginTop: 4, textTransform: "capitalize" },
  photoStrip: { gap: 8, paddingTop: 12, paddingBottom: 3 },
  photoTile: { width: 84 },
  photoImage: { width: 84, height: 74, borderRadius: 10, backgroundColor: "#101722" },
  photoLabel: { color: Flora.muted, fontSize: 8, marginTop: 4 },
  demoSummary: { flexDirection: "row", gap: 6, alignItems: "center", backgroundColor: "#211A10", borderRadius: 10, padding: 9, marginTop: 12 },
  demoSummaryText: { color: "#D3BC91", fontSize: 10 },
  entryDivider: { height: 1, backgroundColor: Flora.line, marginTop: 12, marginBottom: 10 },
  recommendationsHeading: { color: Flora.dim, fontSize: 8, fontWeight: "900", letterSpacing: 1.2, marginBottom: 4 },
  actionRow: { minHeight: 36, flexDirection: "row", gap: 8, alignItems: "center" },
  timelineAction: { borderTopWidth: 1, borderTopColor: Flora.line, marginTop: 9, paddingTop: 8 },
  actionText: { color: "#D2DBD6", flex: 1, fontSize: 11, lineHeight: 16 },
  actionDone: { color: Flora.muted, textDecorationLine: "line-through" },
  actionWhy: { color: Flora.muted, fontSize: 10, lineHeight: 15, marginLeft: 27, marginTop: 2 },
  actionDetailLabel: { color: Flora.dim, fontSize: 8, fontWeight: "900", letterSpacing: 1, marginLeft: 27, marginTop: 8 },
  actionStep: { flexDirection: "row", gap: 7, marginLeft: 27, marginTop: 5, alignItems: "flex-start" },
  actionStepNumber: { width: 18, color: Flora.green, fontSize: 9, fontWeight: "800", marginTop: 1 },
  actionStepText: { flex: 1, color: "#D2DBD6", fontSize: 10, lineHeight: 15 },
  actionRisk: { color: Flora.muted, fontSize: 9, fontWeight: "700", marginLeft: 27, marginTop: 7 },
  actionWait: { color: "#D6C49F", backgroundColor: "#19160F", borderRadius: 8, padding: 8, fontSize: 9, lineHeight: 14, marginLeft: 27, marginTop: 6 },
  emptyCard: { alignItems: "center", padding: 19 },
  emptyTitle: { color: Flora.text, fontSize: 14, fontWeight: "800" },
  emptyCopy: { color: Flora.muted, fontSize: 11, marginTop: 5 },
  localNote: { flexDirection: "row", justifyContent: "center", alignItems: "center", gap: 6, marginTop: 11 },
  localNoteText: { color: Flora.dim, fontSize: 9 },
});
