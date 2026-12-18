import { useMemo } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Image } from "expo-image";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { CUTTING_ACTION_TYPES, applyCutReview, makeSafeFallback, type PlantAnalysis, type ActionableRecommendation } from "@shared/plant-analysis";
import { Flora, FloraButton, SectionTitle, StatusBadge, Surface } from "@/components/flora-ui";

const typeNames: Record<ActionableRecommendation["type"], string> = {
  topping: "Topping",
  fim: "FIM",
  lst: "LST",
  defoliation: "Auslichten",
  lollipopping: "Lollipopping",
  watering: "Bewässerung",
  nutrition: "Nährstoffe",
  pest_check: "Schädlingscheck",
  wait: "Abwarten",
};

const priorityTone = (priority: ActionableRecommendation["priority"]) =>
  priority === "high" ? "red" : priority === "medium" ? "amber" : "green";

export function AnalysisResult({
  analysis: scannedAnalysis,
  photos,
  completedActions,
  onToggleAction,
  onNewScan,
  onOpenJournal,
}: {
  analysis: PlantAnalysis;
  photos: readonly { label: string; uri: string }[];
  completedActions: string[];
  onToggleAction: (actionId: string, completed: boolean) => void;
  onNewScan: () => void;
  onOpenJournal: () => void;
}) {
  const analysis = applyCutReview(scannedAnalysis, photos.length);
  const identityConfirmed =
    analysis.plant_identification === "cannabis" &&
    analysis.plant_identification_confidence >= 0.8 &&
    analysis.plant_identification_evidence.length > 0;
  const isUncertain =
    analysis.mode === "safe_fallback" ||
    analysis.confidence < 0.58 ||
    analysis.growth_stage_estimate === "unknown" ||
    !identityConfirmed;
  const healthLabel = isUncertain ? "—" : String(analysis.health_score);
  const healthTone = isUncertain ? Flora.muted : analysis.health_score >= 80 ? Flora.green : analysis.health_score >= 60 ? Flora.amber : Flora.red;
  const certaintyText = useMemo(
    () => isUncertain ? "Art oder Bild nicht bestätigt" : `${Math.round(analysis.confidence * 100)}% Bildkonfidenz`,
    [analysis.confidence, isUncertain],
  );
  const safeRecommendations = isUncertain
    ? analysis.actionable_recommendations.filter((action) => action.type === "wait")
    : analysis.actionable_recommendations;
  const recommendations = isUncertain && safeRecommendations.length === 0
    ? makeSafeFallback("Die Analyse ist zu unsicher. Bitte warte und nimm klarere Fotos auf.").actionable_recommendations
    : safeRecommendations;

  const cut = !isUncertain && analysis.mode === "live"
    ? recommendations.find((action) => CUTTING_ACTION_TYPES.has(action.type))
    : undefined;
  const stress = isUncertain || analysis.mode !== "live" ? undefined : analysis.visible_stress;

  return (
    <ScrollView style={styles.root} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      <View style={styles.topline}>
        <View>
          <Text style={styles.kicker}>CANNABIS · FOTOANALYSE</Text>
          <Text style={styles.title}>Zustand &amp; Pflege</Text>
        </View>
        <StatusBadge
          label={analysis.mode === "fixture" ? "BEISPIEL" : analysis.mode === "safe_fallback" ? "WARTEN" : "KI-ANALYSE"}
          tone={analysis.mode === "safe_fallback" ? "amber" : analysis.mode === "fixture" ? "neutral" : "green"}
          icon={analysis.mode === "safe_fallback" ? "hourglass-empty" : analysis.mode === "fixture" ? "science" : "auto-awesome"}
        />
      </View>

      {analysis.mode === "fixture" ? (
        <View style={styles.notice}>
          <MaterialIcons name="info-outline" size={17} color={Flora.amber} />
          <Text style={styles.noticeText}>Beispieldaten zur Vorschau — keine Befunde aus deinen Fotos.</Text>
        </View>
      ) : null}

      <SectionTitle title="Pflanzengesundheit" caption="Sichtbare Zeichen, keine Ferndiagnose" />
      <Text style={styles.muted}>{stress === "visible" ? "Stressanzeichen auf den Fotos sichtbar." : stress === "not_seen" ? "Auf diesen Fotos kein eindeutiger Stress. Wurzeln und Substrat sind damit nicht beurteilt." : "Stress anhand dieser Fotos nicht sicher beurteilbar."}</Text>
      <Surface style={styles.scoreCard}>
        <View style={styles.scoreWrap}>
          <View style={[styles.scoreRing, { borderColor: healthTone }]}>
            <Text style={[styles.scoreValue, { color: healthTone }]}>{healthLabel}</Text>
            <Text style={styles.scoreCaption}>BILDSCORE</Text>
          </View>
        </View>
        <View style={styles.scoreDetails}>
          <Text style={styles.stageLabel}>{stageLabel(analysis.growth_stage_estimate)}</Text>
          <Text style={styles.muted}>{certaintyText}</Text>
          <View style={styles.confidenceTrack}><View style={[styles.confidenceFill, { width: `${Math.round(analysis.confidence * 100)}%` }]} /></View>
          <Text style={styles.mini}>Konfidenz der Bildeinschätzung</Text>
        </View>
      </Surface>

      <SectionTitle title="Art, Phase & Vorblüten" caption="Pflanzenmerkmale aus deinen Aufnahmen" />
      <Surface style={styles.identityCard}>
        <View style={styles.identityHeader}>
          <View style={{ flex: 1 }}>
            <Text style={styles.identityKicker}>PFLANZENART · KI-EINORDNUNG</Text>
            <Text style={styles.identityTitle}>
              {analysis.plant_identification === "cannabis"
                ? "Cannabis · vorläufig erkannt"
                : analysis.plant_identification === "not_cannabis"
                  ? "Nicht als Cannabis bestätigt"
                  : "Noch nicht sicher bestimmbar"}
            </Text>
          </View>
          <StatusBadge label={identityConfirmed ? "HINWEIS" : "OFFEN"} tone={identityConfirmed ? "green" : "amber"} />
        </View>
        {analysis.plant_identification_evidence.length ? (
          <Text style={styles.identityEvidence}>{analysis.plant_identification_evidence.join(" · ")}</Text>
        ) : (
          <Text style={styles.identityEvidence}>Keine ausreichend konkrete sichtbare Evidenz angegeben.</Text>
        )}
        <Text style={styles.identityNote}>KI-Einordnung bleibt vorläufig. Ohne bestätigte Cannabis-Einordnung gibt FloraScan keine cannabis-spezifischen Maßnahmen aus.</Text>
      </Surface>

      <Surface style={styles.sexCard}>
        <View style={styles.sexHeader}>
          <View style={{ flex: 1 }}>
            <Text style={styles.sexTitle}>Pflanzengeschlecht · Schätzung</Text>
            <Text style={styles.sexValue}>{sexLabel(analysis.plant_sex_estimate)}</Text>
          </View>
          <StatusBadge
            label={analysis.plant_sex_estimate === "undetermined" ? "OFFEN" : `${Math.round(analysis.sex_confidence * 100)}%`}
            tone={analysis.plant_sex_estimate === "male" || analysis.plant_sex_estimate === "intersex" ? "amber" : analysis.plant_sex_estimate === "female" ? "green" : "neutral"}
          />
        </View>
        {analysis.sex_evidence.length ? (
          <Text style={styles.sexEvidence}>{analysis.sex_evidence.join(" · ")}</Text>
        ) : (
          <Text style={styles.sexEvidence}>Ohne klar sichtbare Vorblüten lässt sich das Geschlecht aus dem Foto nicht bestimmen.</Text>
        )}
        {analysis.plant_sex_estimate === "male" || analysis.plant_sex_estimate === "intersex" ? (
          <View style={styles.sexWarning}>
            <MaterialIcons name="warning-amber" size={15} color={Flora.amber} />
            <Text style={styles.sexWarningText}>Verdacht an weiteren Vorblüten prüfen und bis zur Bestätigung getrennt halten. Nicht allein aufgrund einer KI-Schätzung aussortieren.</Text>
          </View>
        ) : null}
      </Surface>

      <Surface style={styles.identityCard}>
        <SectionTitle title="Schnittprüfung" caption={cut ? "Ein möglicher Schnittpunkt, bitte an der Pflanze abgleichen" : "Vorerst nichts abschneiden"} />
        {cut?.cut_evidence ? (
          <View>
            <Text style={styles.identityTitle}>{cut.cut_evidence.target}</Text>
            <Text style={styles.identityEvidence}>{cut.cut_evidence.photos.map((number) => `Foto ${number} · ${photos[number - 1]?.label ?? "Aufnahme"}`).join(" / ")}</Text>
            <View style={styles.evidenceRow}>
              {cut.cut_evidence.photos.map((number) => (
                <View key={number} style={styles.evidenceTile}>
                  <Image source={{ uri: photos[number - 1]?.uri }} contentFit="contain" style={styles.evidenceImage} accessibilityLabel={`Foto ${number}: ${photos[number - 1]?.label}`} />
                  <Text style={styles.identityNote}>Foto {number}</Text>
                </View>
              ))}
            </View>
            <Text style={styles.identityNote}>Nur erwägen, wenn du dieselbe Stelle an der Pflanze eindeutig wiederfindest.</Text>
          </View>
        ) : <Text style={styles.identityNote}>Fehlt ein eindeutiger Schnittpunkt, fotografiere dieselbe Stelle aus zwei Blickwinkeln.</Text>}
      </Surface>

      {isUncertain ? (
        <View style={styles.waitBanner}>
          <MaterialIcons name="photo-camera" size={20} color={Flora.amber} />
          <View style={{ flex: 1 }}>
            <Text style={styles.waitTitle}>Schnitt erstmal pausieren</Text>
            <Text style={styles.waitText}>Bildqualität, Pflanzenart oder sichtbare Struktur sind nicht sicher bestätigt. Nimm eine scharfe Aufnahme bei gleichmäßigem Licht auf.</Text>
          </View>
        </View>
      ) : null}

      {!isUncertain && analysis.visual_findings.length > 0 ? (
        <View style={{ marginTop: 21 }}>
          <SectionTitle title="Sichtbare Hinweise" caption="Befunde, auf denen die Empfehlungen beruhen" />
          <Surface style={styles.findingsCard}>
            {analysis.visual_findings.map((finding, index) => (
              <View key={`${index}-${finding}`} style={styles.findingRow}>
                <View style={styles.findingDot} />
                <Text style={styles.findingText}>{finding}</Text>
              </View>
            ))}
          </Surface>
        </View>
      ) : null}

      <View style={{ marginTop: 21 }}>
        <SectionTitle title="Was du jetzt prüfen kannst" caption={`${recommendations.length} Hinweise aus dem Scan`} />
        {recommendations.map((action) => {
          const done = completedActions.includes(action.id);
          return (
            <Surface key={action.id} style={[styles.actionCard, done && styles.actionDone]}>
              <View style={styles.actionHead}>
                <View style={[styles.actionIcon, action.type === "wait" && { backgroundColor: Flora.amberDark }]}>
                  <MaterialIcons name={actionIcon(action.type)} size={18} color={action.type === "wait" ? Flora.amber : Flora.green} />
                </View>
                <View style={{ flex: 1 }}>
                  <View style={styles.actionMeta}>
                    <Text style={styles.actionType}>{typeNames[action.type].toUpperCase()}</Text>
                    <StatusBadge label={action.priority === "high" ? "JETZT" : action.priority === "medium" ? "BALD" : "ROUTINE"} tone={priorityTone(action.priority)} />
                  </View>
                  <Text style={[styles.actionTitle, done && styles.doneText]}>{action.title}</Text>
                </View>
              </View>
              <Text style={styles.whyText}>{action.why_visible}</Text>
              <View style={styles.riskRow}>
                <MaterialIcons name="shield" size={14} color={action.risk_level === "high" ? Flora.red : action.risk_level === "moderate" ? Flora.amber : Flora.green} />
                <Text style={styles.riskText}>Risiko: {riskLabel(action.risk_level)}</Text>
              </View>
              <Text style={styles.stepsTitle}>VORGEHEN</Text>
              {action.step_by_step.map((step, stepIndex) => (
                <View key={`${action.id}-${stepIndex}`} style={styles.stepRow}>
                  <Text style={styles.stepNumber}>{String(stepIndex + 1).padStart(2, "0")}</Text>
                  <Text style={styles.stepText}>{step}</Text>
                </View>
              ))}
              {action.wait_conditions.length ? (
                <View style={styles.waitCondition}>
                  <MaterialIcons name="schedule" size={15} color={Flora.amber} />
                  <Text style={styles.waitConditionText}>{action.wait_conditions.join(" ")}</Text>
                </View>
              ) : null}
              <Pressable onPress={() => onToggleAction(action.id, !done)} style={styles.doneButton} accessibilityRole="checkbox" accessibilityState={{ checked: done }}>
                <MaterialIcons name={done ? "check-circle" : "radio-button-unchecked"} size={20} color={done ? Flora.green : Flora.muted} />
                <Text style={[styles.doneLabel, done && { color: Flora.green }]}>{done ? "Als erledigt markiert" : "Maßnahme erledigt"}</Text>
              </Pressable>
            </Surface>
          );
        })}
      </View>

      <View style={styles.disclaimer}>
        <MaterialIcons name="gavel" size={16} color={Flora.muted} />
        <Text style={styles.disclaimerText}>{analysis.disclaimer}</Text>
      </View>

      <View style={styles.footerButtons}>
        <FloraButton label={isUncertain ? "Erneut fotografieren" : "Neuen Scan starten"} icon="center-focus-strong" onPress={onNewScan} />
        <FloraButton label="Im Journal ansehen" icon="history" tone="outline" onPress={onOpenJournal} />
      </View>
      <Text style={styles.footerHint}>Pflanzenpflege • probabilistische Bildanalyse • lokale Gesetzeslage beachten</Text>
    </ScrollView>
  );
}

function stageLabel(stage: PlantAnalysis["growth_stage_estimate"]) {
  return stage === "seedling" ? "Sämlingsphase" : stage === "veg" ? "Wachstumsphase" : stage === "flower" ? "Blütephase" : "Phase nicht sicher erkannt";
}
function sexLabel(sex: PlantAnalysis["plant_sex_estimate"]) {
  return sex === "female" ? "Weiblich · Hinweis" : sex === "male" ? "Männlich · Hinweis" : sex === "intersex" ? "Intersex-Verdacht" : "Nicht bestimmbar";
}
function riskLabel(risk: ActionableRecommendation["risk_level"]) {
  return risk === "high" ? "hoch" : risk === "moderate" ? "mittel" : "niedrig";
}
function actionIcon(type: ActionableRecommendation["type"]): keyof typeof MaterialIcons.glyphMap {
  if (type === "wait") return "hourglass-empty";
  if (["topping", "fim", "defoliation", "lollipopping"].includes(type)) return "content-cut";
  if (type === "lst") return "all-inclusive";
  if (type === "pest_check") return "bug-report";
  if (type === "watering") return "water-drop";
  return "science";
}

const styles = StyleSheet.create({
  evidenceRow: { flexDirection: "row", gap: 8, marginTop: 8 },
  evidenceTile: { flex: 1, minWidth: 0 },
  evidenceImage: { width: "100%", aspectRatio: 1, borderRadius: 10, backgroundColor: Flora.bg },
  root: { flex: 1, backgroundColor: Flora.bg },
  content: { paddingHorizontal: 20, paddingTop: 16, paddingBottom: 40 },
  topline: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12, marginBottom: 16 },
  kicker: { color: Flora.green, fontSize: 10, letterSpacing: 1.8, fontWeight: "800" },
  title: { color: Flora.text, fontSize: 25, fontWeight: "700", marginTop: 5, letterSpacing: -0.7 },
  notice: { borderRadius: 13, borderWidth: 1, borderColor: "#59451D", backgroundColor: "#201A10", padding: 12, flexDirection: "row", gap: 9, alignItems: "center", marginBottom: 14 },
  noticeText: { color: "#E4CB9E", fontSize: 12, lineHeight: 17, flex: 1 },
  scoreCard: { flexDirection: "row", alignItems: "center", gap: 18, paddingVertical: 18 },
  scoreWrap: { width: 92, alignItems: "center" },
  scoreRing: { height: 82, width: 82, borderRadius: 42, borderWidth: 4, alignItems: "center", justifyContent: "center", backgroundColor: "#080D13" },
  scoreValue: { fontSize: 27, fontWeight: "800", lineHeight: 31 },
  scoreCaption: { color: Flora.muted, fontSize: 7, letterSpacing: 0.8, fontWeight: "800" },
  scoreDetails: { flex: 1 },
  sexCard: { marginTop: 13 },
  sexHeader: { flexDirection: "row", alignItems: "center", gap: 8 },
  sexTitle: { color: Flora.muted, fontSize: 10, fontWeight: "800", letterSpacing: 0.8 },
  identityCard: { marginTop: 13 },
  identityHeader: { flexDirection: "row", alignItems: "center", gap: 8 },
  identityKicker: { color: Flora.muted, fontSize: 9, fontWeight: "800", letterSpacing: 0.8 },
  identityTitle: { color: Flora.text, fontSize: 15, fontWeight: "800", marginTop: 5 },
  identityEvidence: { color: "#B9C4C1", fontSize: 11, lineHeight: 16, marginTop: 10 },
  identityNote: { color: Flora.dim, fontSize: 10, lineHeight: 15, marginTop: 8 },
  sexValue: { color: Flora.text, fontSize: 16, fontWeight: "800", marginTop: 5 },
  sexEvidence: { color: "#B9C4C1", fontSize: 11, lineHeight: 16, marginTop: 10 },
  sexWarning: { flexDirection: "row", gap: 7, alignItems: "flex-start", marginTop: 10, padding: 10, borderRadius: 10, backgroundColor: "#19160F" },
  sexWarningText: { flex: 1, color: "#D6C49F", fontSize: 10, lineHeight: 15 },
  stageLabel: { color: Flora.text, fontWeight: "700", fontSize: 16, marginBottom: 6 },
  muted: { color: Flora.muted, fontSize: 12 },
  mini: { color: Flora.dim, fontSize: 10, marginTop: 6 },
  confidenceTrack: { height: 5, backgroundColor: "#202B36", borderRadius: 5, overflow: "hidden", marginTop: 10 },
  confidenceFill: { height: 5, backgroundColor: Flora.green, borderRadius: 5 },
  waitBanner: { marginTop: 13, flexDirection: "row", alignItems: "flex-start", gap: 10, borderRadius: 15, backgroundColor: "#211A10", borderColor: "#5D4721", borderWidth: 1, padding: 14 },
  waitTitle: { color: Flora.amber, fontSize: 14, fontWeight: "800", marginBottom: 3 },
  waitText: { color: "#D4C4A6", fontSize: 12, lineHeight: 18 },
  findingsCard: { gap: 11 },
  findingRow: { flexDirection: "row", alignItems: "flex-start", gap: 10 },
  findingDot: { width: 7, height: 7, marginTop: 5, borderRadius: 5, backgroundColor: Flora.green },
  findingText: { flex: 1, color: "#D5DED9", fontSize: 13, lineHeight: 19 },
  actionCard: { marginBottom: 12 },
  actionDone: { borderColor: "#346A51", backgroundColor: "#0B1512" },
  actionHead: { flexDirection: "row", gap: 11, alignItems: "flex-start" },
  actionIcon: { height: 38, width: 38, borderRadius: 12, backgroundColor: "#123327", alignItems: "center", justifyContent: "center" },
  actionMeta: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  actionType: { color: Flora.muted, fontSize: 9, fontWeight: "800", letterSpacing: 1 },
  actionTitle: { color: Flora.text, fontSize: 16, fontWeight: "700", lineHeight: 22, marginTop: 6 },
  doneText: { textDecorationLine: "line-through", color: Flora.muted },
  whyText: { color: "#B9C4C1", lineHeight: 19, fontSize: 12, marginTop: 13 },
  riskRow: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 11 },
  riskText: { color: Flora.muted, fontSize: 11, fontWeight: "700" },
  stepsTitle: { color: Flora.dim, fontSize: 9, letterSpacing: 1.3, fontWeight: "800", marginTop: 15, marginBottom: 7 },
  stepRow: { flexDirection: "row", gap: 9, marginTop: 7, alignItems: "flex-start" },
  stepNumber: { color: Flora.green, fontSize: 10, fontWeight: "800", marginTop: 2, width: 21 },
  stepText: { flex: 1, color: Flora.text, fontSize: 12, lineHeight: 18 },
  waitCondition: { backgroundColor: "#19160F", borderRadius: 10, padding: 10, flexDirection: "row", alignItems: "flex-start", gap: 7, marginTop: 13 },
  waitConditionText: { color: "#D6C49F", fontSize: 11, flex: 1, lineHeight: 16 },
  doneButton: { borderTopWidth: 1, borderTopColor: Flora.line, marginTop: 14, paddingTop: 13, flexDirection: "row", alignItems: "center", gap: 8 },
  doneLabel: { color: Flora.muted, fontSize: 12, fontWeight: "700" },
  disclaimer: { marginTop: 10, padding: 13, borderRadius: 13, backgroundColor: "#0A0D13", borderWidth: 1, borderColor: Flora.line, flexDirection: "row", alignItems: "flex-start", gap: 8 },
  disclaimerText: { color: Flora.muted, fontSize: 11, lineHeight: 16, flex: 1 },
  footerButtons: { gap: 9, marginTop: 18 },
  footerHint: { textAlign: "center", color: Flora.dim, fontSize: 9, lineHeight: 15, marginTop: 12 },
});
