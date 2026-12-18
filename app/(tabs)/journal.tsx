import { useCallback, useState } from "react";
import { Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { BrandHeader, ChoiceChip, Flora, FloraButton, Page, SectionTitle, StatusBadge, Surface } from "@/components/flora-ui";
import { createPlant, getRawWebJournalForExport, hasCrossTabJournalLock, listPlants, listRecentScans, type PlantRecord, type ScanWithPlant } from "@/lib/journal-store";
import { journalAnalysisBadge } from "@/lib/analysis-display";

function formatDate(value: string) {
  return new Date(value).toLocaleDateString("de-DE", { day: "2-digit", month: "short" });
}
function stageName(stage: PlantRecord["stage"]) {
  return stage === "seedling" ? "Sämling" : stage === "flower" ? "Blüte" : stage === "veg" ? "Wachstum" : "Phase offen";
}

export default function JournalScreen() {
  const router = useRouter();
  const [plants, setPlants] = useState<PlantRecord[]>([]);
  const [scans, setScans] = useState<ScanWithPlant[]>([]);
  const [name, setName] = useState("");
  const [stage, setStage] = useState<PlantRecord["stage"]>("unknown");
  const [strainType, setStrainType] = useState<PlantRecord["strainType"]>("unknown");
  const [showCreator, setShowCreator] = useState(false);
  const [notice, setNotice] = useState("");
  const [loadError, setLoadError] = useState("");

  const refresh = useCallback(async () => {
    try {
      const [loadedPlants, loadedScans] = await Promise.all([listPlants(), listRecentScans()]);
      setPlants(loadedPlants);
      setScans(loadedScans);
      setLoadError("");
    } catch {
      setLoadError("Das Journal konnte nicht geladen werden. Bitte lokale Daten nicht löschen und zuerst eine Sicherung erstellen.");
    }
  }, []);

  useFocusEffect(useCallback(() => { void refresh(); }, [refresh]));

  const exportWebJournal = async () => {
    try {
      const raw = await getRawWebJournalForExport();
      if (raw === null) {
        setNotice("Es sind keine Web-Journaldaten zum Sichern vorhanden.");
        return;
      }
      const url = URL.createObjectURL(new Blob([raw], { type: "text/plain;charset=utf-8" }));
      const link = document.createElement("a");
      link.href = url;
      link.download = "florascan-journal-rohdaten.txt";
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setNotice("Der Download wurde angefordert. Bitte die unverschlüsselte Datei geschützt aufbewahren.");
    } catch {
      setNotice("Die Journalsicherung konnte nicht heruntergeladen werden. Bitte die Browserdaten nicht löschen.");
    }
  };

  const addPlant = async () => {
    try {
      const created = await createPlant(name, stage, strainType);
      setPlants((current) => [...current, created]);
      setName("");
      setStage("unknown");
      setStrainType("unknown");
      setShowCreator(false);
      setNotice(`${created.name} ist jetzt in deinem Journal.`);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Pflanze konnte nicht gespeichert werden.");
    }
  };

  return (
    <Page>
      <BrandHeader eyebrow="DEIN LOKALES JOURNAL" title="Cannabis-Journal" />
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.titleRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.heading}>Deine Cannabispflanzen</Text>
            <Text style={styles.subheading}>Profile und Scans bleiben auf diesem Gerät.</Text>
          </View>
          <Pressable onPress={() => setShowCreator((value) => !value)} style={styles.addButton} accessibilityRole="button" accessibilityLabel="Neue Pflanze hinzufügen">
            <MaterialIcons name={showCreator ? "close" : "add"} size={21} color={Flora.bg} />
          </Pressable>
        </View>

        {showCreator ? (
          <Surface style={styles.createCard}>
            <Text style={styles.createTitle}>Neues Cannabis-Profil</Text>
            <TextInput value={name} onChangeText={setName} placeholder="Zum Beispiel: Nordbeet 01" placeholderTextColor={Flora.dim} style={styles.input} maxLength={60} returnKeyType="done" onSubmitEditing={() => void addPlant()} />
            <Text style={styles.createHint}>Phase (optional)</Text>
            <View style={styles.chips}>{([["unknown", "Offen"], ["seedling", "Sämling"], ["veg", "Wachstum"], ["flower", "Blüte"]] as const).map(([value, label]) => <ChoiceChip key={value} label={label} selected={stage === value} onPress={() => setStage(value)} />)}</View>
            <Text style={styles.createHint}>Sortentyp (optional)</Text>
            <View style={styles.chips}>{([["unknown", "Offen"], ["auto", "Auto"], ["photo", "Photo"]] as const).map(([value, label]) => <ChoiceChip key={value} label={label} selected={strainType === value} onPress={() => setStrainType(value)} />)}</View>
            <FloraButton label="Profil anlegen" icon="add-circle-outline" onPress={() => void addPlant()} disabled={!name.trim()} />
          </Surface>
        ) : null}
        {notice ? <Text style={styles.notice}>{notice}</Text> : null}
        {loadError ? <View accessibilityRole="alert"><Text style={styles.error}>{loadError}</Text><FloraButton label="Erneut versuchen" onPress={() => void refresh()} /></View> : null}
        {Platform.OS === "web" ? (
          <View style={styles.backupBox}>
            <Text style={styles.backupText}>Die Sicherung enthält unverschlüsselte Journal-Rohdaten; Fotos sind möglicherweise nicht enthalten. Datei geschützt aufbewahren.</Text>
            <FloraButton label="Journal-Rohdaten sichern" icon="download" tone="outline" onPress={() => void exportWebJournal()} />
            {!hasCrossTabJournalLock() ? <Text style={styles.backupText}>Dieser Browser bietet keine gemeinsame Tabsperre. Bitte das Journal nur in einem Tab gleichzeitig bearbeiten.</Text> : null}
          </View>
        ) : null}

        <SectionTitle title="Pflanzenprofile" caption={`${plants.length} lokal gespeichert`} />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.plantRail}>
          {plants.map((plant) => {
            const count = scans.filter((scan) => scan.plantId === plant.id).length;
            return (
              <Pressable key={plant.id} onPress={() => router.push({ pathname: "/plant/[id]", params: { id: plant.id } })} style={styles.plantCard}>
                <View style={styles.plantCardHead}>
                  <View style={styles.plantAvatar}><MaterialIcons name="spa" size={20} color={Flora.green} /></View>
                  {plant.isDemo ? <StatusBadge label="DEMO" tone="amber" /> : null}
                </View>
                <Text style={styles.plantName}>{plant.name}</Text>
                <Text style={styles.plantMeta}>{stageName(plant.stage)} · {count} {count === 1 ? "Eintrag" : "Einträge"}</Text>
                <View style={styles.openRow}><Text style={styles.openLabel}>Profil öffnen</Text><MaterialIcons name="arrow-forward" size={15} color={Flora.green} /></View>
              </Pressable>
            );
          })}
          {plants.length === 0 && !loadError ? <Text style={styles.empty}>Noch kein Pflanzenprofil.</Text> : null}
        </ScrollView>

        <View style={styles.timelineHeader}>
          <SectionTitle title="Letzte Beobachtungen" caption="Aufnahmen und Maßnahmen im Zeitverlauf" />
          <MaterialIcons name="timeline" size={21} color={Flora.green} />
        </View>
        {scans.length ? scans.map((scan) => (
          <Pressable key={scan.id} onPress={() => router.push({ pathname: "/plant/[id]", params: { id: scan.plantId } })} style={styles.scanCard}>
            <View style={styles.scanRail}><View style={styles.timelineDot} /><View style={styles.timelineLine} /></View>
            <Surface style={styles.scanSurface}>
              <View style={styles.scanTop}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.scanPlant}>{scan.plantName}</Text>
                  <Text style={styles.scanDate}>{formatDate(scan.createdAt)} · {scan.photos.length} Bildwinkel</Text>
                </View>
                <StatusBadge {...journalAnalysisBadge(scan.isDemo, scan.analysis)} />
              </View>
              <View style={styles.scanBottom}>
                <Text style={styles.scanSummary} numberOfLines={2}>{scan.analysis.actionable_recommendations[0]?.title ?? "Keine sichere Maßnahme"}</Text>
                <MaterialIcons name="chevron-right" size={20} color={Flora.muted} />
              </View>
            </Surface>
          </Pressable>
        )) : !loadError ? (
          <Surface style={styles.emptyCard}>
            <MaterialIcons name="photo-camera" size={22} color={Flora.green} />
            <Text style={styles.emptyTitle}>Noch keine echten Scans</Text>
            <Text style={styles.emptyText}>Lege ein Pflanzenprofil an und starte im Scan-Tab eine Aufnahme.</Text>
          </Surface>
        ) : null}

        <View style={styles.privacyRow}><MaterialIcons name="lock" size={14} color={Flora.dim} /><Text style={styles.privacyText}>Deine Journal-Daten bleiben lokal, bis du sie selbst teilst.</Text></View>
      </ScrollView>
    </Page>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 20, paddingBottom: 38 },
  titleRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 16, marginBottom: 22 },
  heading: { color: Flora.text, fontSize: 23, fontWeight: "800", letterSpacing: -0.6, lineHeight: 28 },
  subheading: { color: Flora.muted, fontSize: 12, lineHeight: 18, marginTop: 5 },
  addButton: { width: 46, height: 46, borderRadius: 16, backgroundColor: Flora.green, alignItems: "center", justifyContent: "center" },
  createCard: { marginBottom: 18, gap: 12 },
  createTitle: { color: Flora.text, fontSize: 15, fontWeight: "800" },
  createHint: { color: Flora.muted, fontSize: 11 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 7 },
  input: { height: 48, borderRadius: 13, borderWidth: 1, borderColor: Flora.line, backgroundColor: "#070C12", color: Flora.text, paddingHorizontal: 13, fontSize: 13 },
  notice: { color: Flora.green, fontSize: 12, marginBottom: 12 },
  error: { color: "#FFD0D0", fontSize: 12, lineHeight: 18, marginBottom: 12 },
  backupBox: { marginBottom: 18, gap: 8 },
  backupText: { color: Flora.muted, fontSize: 11, lineHeight: 16 },
  plantRail: { gap: 10, paddingBottom: 22 },
  plantCard: { width: 182, minHeight: 155, backgroundColor: Flora.surface, borderWidth: 1, borderColor: Flora.line, borderRadius: 18, padding: 14 },
  plantCardHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  plantAvatar: { width: 37, height: 37, borderRadius: 13, backgroundColor: "#123327", alignItems: "center", justifyContent: "center" },
  plantName: { color: Flora.text, fontSize: 16, fontWeight: "800", marginTop: 12 },
  plantMeta: { color: Flora.muted, fontSize: 10, marginTop: 5 },
  openRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", borderTopWidth: 1, borderTopColor: Flora.line, marginTop: 12, paddingTop: 10 },
  openLabel: { color: Flora.green, fontSize: 10, fontWeight: "800" },
  empty: { color: Flora.muted, fontSize: 12, padding: 12 },
  timelineHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 4 },
  scanCard: { flexDirection: "row", gap: 11 },
  scanRail: { width: 12, alignItems: "center", paddingTop: 19 },
  timelineDot: { width: 9, height: 9, borderRadius: 5, backgroundColor: Flora.green, borderWidth: 2, borderColor: "#0F2B20", zIndex: 1 },
  timelineLine: { width: 1, flex: 1, backgroundColor: "#283B32", marginTop: 3 },
  scanSurface: { flex: 1, marginBottom: 10, padding: 13 },
  scanTop: { flexDirection: "row", alignItems: "center", gap: 8 },
  scanPlant: { color: Flora.text, fontSize: 13, fontWeight: "800" },
  scanDate: { color: Flora.muted, fontSize: 10, marginTop: 4 },
  scanBottom: { borderTopWidth: 1, borderTopColor: Flora.line, marginTop: 12, paddingTop: 10, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  scanSummary: { color: "#C8D3CD", fontSize: 11, flex: 1 },
  emptyCard: { alignItems: "center", padding: 22, gap: 8 },
  emptyTitle: { color: Flora.text, fontWeight: "800", fontSize: 14 },
  emptyText: { color: Flora.muted, fontSize: 11, lineHeight: 17, textAlign: "center" },
  privacyRow: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, marginTop: 18 },
  privacyText: { color: Flora.dim, fontSize: 9 },
});
