import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AppState, Image, Pressable, ScrollView, StyleSheet, Text, TextInput, View, type GestureResponderEvent, type ImageStyle } from "react-native";
import { CameraView, useCameraPermissions } from "expo-camera";
import { launchImageLibraryAsync } from "expo-image-picker";
import { manipulateAsync, SaveFormat } from "expo-image-manipulator";
import { useFocusEffect, useRouter } from "expo-router";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { Flora, BrandHeader, ChoiceChip, FloraButton, Page, SmallIconButton, StatusBadge, Surface } from "@/components/flora-ui";
import { AnalysisResult } from "@/components/analysis-result";
import { getDemoPlantAnalysis } from "@shared/plant-analysis-fixture";
import type { PlantAnalysis, PlantContext } from "@shared/plant-analysis";
import { safeAnalysisForConnectionFailure, requestPlantAnalysis, type AnalysisSettings } from "@/lib/plant-analysis-api";
import { loadAnalysisSettings } from "@/lib/app-settings";
import { initializeJournal, listPlants, saveScan, setActionCompleted, type CapturedAngle, type PlantRecord } from "@/lib/journal-store";

const ANGLES: { id: CapturedAngle["angle"]; title: string; hint: string; icon: keyof typeof MaterialIcons.glyphMap }[] = [
  { id: "canopy", title: "Gesamtpflanze", hint: "ganzer Wuchs", icon: "yard" },
  { id: "node", title: "Knoten & Stiel", hint: "Knoten / Vorblüten", icon: "device-hub" },
  { id: "leaf", title: "Blattdetail", hint: "Ober- und Unterseite", icon: "eco" },
];

const DEFAULT_CONTEXT: PlantContext = { stage: "veg", medium: "soil", strain_type: "photo", week: 4 };

export default function ScanScreen() {
  const router = useRouter();
  const [permission, requestPermission] = useCameraPermissions();
  const cameraRef = useRef<CameraView | null>(null);
  const captureInFlight = useRef(false);
  const [scanFocused, setScanFocused] = useState(false);
  const [appActive, setAppActive] = useState(() => AppState.currentState == null || AppState.currentState === "active");
  const [cameraReady, setCameraReady] = useState(false);
  const [cameraError, setCameraError] = useState("");
  const [photos, setPhotos] = useState<CapturedAngle[]>([]);
  const [activeAngle, setActiveAngle] = useState<CapturedAngle["angle"]>("canopy");
  const [flashOn, setFlashOn] = useState(false);
  const [focusPoint, setFocusPoint] = useState<{ x: number; y: number } | null>(null);
  const [context, setContext] = useState<PlantContext>(DEFAULT_CONTEXT);
  const [contextExpanded, setContextExpanded] = useState(false);
  const [plants, setPlants] = useState<PlantRecord[]>([]);
  const [plantId, setPlantId] = useState("");
  const [settings, setSettings] = useState<AnalysisSettings | null>(null);
  const [busy, setBusy] = useState(false);
  const [preparingImage, setPreparingImage] = useState(false);
  const [error, setError] = useState("");
  const [analysis, setAnalysis] = useState<PlantAnalysis | null>(null);
  const [scanId, setScanId] = useState<string | null>(null);
  const [completedActions, setCompletedActions] = useState<string[]>([]);

  const showCamera = !!permission?.granted && scanFocused && appActive;
  const canTakePhoto = showCamera && cameraReady && !busy;
  const attachCamera = useCallback((view: CameraView | null) => {
    cameraRef.current = view;
    setCameraReady(false);
    setCameraError("");
  }, []);

  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => setAppActive(state === "active"));
    return () => subscription.remove();
  }, []);
  useFocusEffect(useCallback(() => {
    setScanFocused(true);
    return () => setScanFocused(false);
  }, []));

  const currentAngle = useMemo(() => ANGLES.find((angle) => angle.id === activeAngle)!, [activeAngle]);
  const photoForAngle = useMemo(() => new Map(photos.map((photo) => [photo.angle, photo])), [photos]);

  useFocusEffect(useCallback(() => {
    let active = true;
    void initializeJournal()
      .then(() => Promise.all([listPlants(), loadAnalysisSettings()] as const))
      .then(([loadedPlants, loadedSettings]) => {
        if (!active) return;
        setPlants(loadedPlants);
        setPlantId((previous) => previous || loadedPlants[0]?.id || "");
        setSettings(loadedSettings);
      })
      .catch(() => {
        if (active) setError("Das lokale Pflanzenjournal konnte nicht geladen werden.");
      });
    return () => { active = false; };
  }, []));

  const setContextValue = <K extends keyof PlantContext>(key: K, value: PlantContext[K]) => {
    setContext((previous) => ({ ...previous, [key]: value }));
  };

  const acceptLocalImage = async (uri: string, isCurrent: () => boolean = () => true) => {
    const cleaned = await manipulateAsync(uri, [], {
      format: SaveFormat.JPEG,
      compress: 0.86,
      base64: false,
    });
    if (!isCurrent()) return;
    setPhotos((previous) => [
      ...previous.filter((photo) => photo.angle !== activeAngle),
      { angle: activeAngle, label: currentAngle.title, uri: cleaned.uri },
    ]);
    setError("");
    const nextEmpty = ANGLES.find((angle) => angle.id !== activeAngle && !photoForAngle.has(angle.id));
    if (nextEmpty) setActiveAngle(nextEmpty.id);
  };

  const takePhoto = async () => {
    const view = cameraRef.current;
    if (!view || !canTakePhoto || captureInFlight.current) return;
    captureInFlight.current = true;
    setPreparingImage(true);
    setBusy(true);
    const isCurrent = () => cameraRef.current === view;
    try {
      const captured = await view.takePictureAsync({ quality: 0.9, exif: false, shutterSound: true });
      if (!isCurrent()) return;
      if (!captured?.uri) throw new Error("Kein Kamerabild erhalten.");
      await acceptLocalImage(captured.uri, isCurrent);
    } catch (cause) {
      if (isCurrent()) setError(cause instanceof Error ? cause.message : "Das Foto konnte nicht aufgenommen werden.");
    } finally {
      captureInFlight.current = false;
      setPreparingImage(false);
      setBusy(false);
    }
  };

  const importPhoto = async () => {
    if (busy || captureInFlight.current) return;
    captureInFlight.current = true;
    setPreparingImage(true);
    setError("");
    setBusy(true);
    try {
      const result = await launchImageLibraryAsync({
        mediaTypes: ["images"],
        allowsMultipleSelection: false,
        quality: 1,
        exif: false,
      });
      if (result.canceled || !result.assets[0]?.uri) return;
      await acceptLocalImage(result.assets[0].uri);
    } catch {
      setError("Das Foto konnte nicht aus der Galerie übernommen werden.");
    } finally {
      captureInFlight.current = false;
      setPreparingImage(false);
      setBusy(false);
    }
  };

  const markFocus = (event: GestureResponderEvent) => {
    setFocusPoint({ x: event.nativeEvent.locationX, y: event.nativeEvent.locationY });
    setTimeout(() => setFocusPoint(null), 1100);
  };

  const startDemo = () => {
    setScanId(null);
    setCompletedActions([]);
    setAnalysis(getDemoPlantAnalysis());
  };

  const analyzePhotos = async () => {
    if (busy || captureInFlight.current) return;
    if (!photos.length) {
      setError("Nimm zuerst mindestens ein Foto auf.");
      return;
    }
    setBusy(true);
    setError("");
    setCompletedActions([]);
    let result: PlantAnalysis;
    try {
      const currentSettings = await loadAnalysisSettings();
      setSettings(currentSettings);
      if (currentSettings.provider === "mock") {
        setBusy(false);
        setError("Demo aktiv. Wähle in den Einstellungen einen Live-Anbieter für deine Fotos.");
        return;
      }
      result = await requestPlantAnalysis(photos, context, currentSettings);
    } catch {
      result = safeAnalysisForConnectionFailure();
    }
    try {
      const activePlantId = plantId || plants[0]?.id;
      if (!activePlantId) throw new Error("Pflanzenprofil nicht gefunden.");
      const saved = await saveScan(activePlantId, photos, result, context);
      setScanId(saved.id);
    } catch {
      setScanId(null);
      setError("Analyse verfügbar, aber der Scan konnte nicht im lokalen Journal gespeichert werden.");
    }
    setAnalysis(result);
    setBusy(false);
  };

  const toggleAction = async (actionId: string, completed: boolean) => {
    setCompletedActions((previous) => completed ? [...new Set([...previous, actionId])] : previous.filter((id) => id !== actionId));
    if (scanId) await setActionCompleted(scanId, actionId, completed);
  };

  const resetScan = () => {
    setAnalysis(null);
    setScanId(null);
    setPhotos([]);
    setActiveAngle("canopy");
    setCompletedActions([]);
    setError("");
  };

  if (analysis) {
    return (
      <Page>
        <BrandHeader
          eyebrow="PFLANZENBEOBACHTUNG"
          title="FloraScan"
          right={<SmallIconButton icon="close" label="Ergebnis schließen" onPress={resetScan} />}
        />
        <AnalysisResult
          analysis={analysis}
          completedActions={completedActions}
          onToggleAction={(id, completed) => void toggleAction(id, completed)}
          onNewScan={resetScan}
          onOpenJournal={() => router.push({ pathname: "/plant/[id]", params: { id: plantId || plants[0]?.id || "demo-plant-luna" } })}
        />
      </Page>
    );
  }

  return (
    <Page>
      <BrandHeader
        eyebrow="PFLANZENBEOBACHTUNG"
        title="FloraScan"
        right={<StatusBadge label={settings?.provider === "mock" ? "DEMO-MODUS" : "BEREIT"} tone={settings?.provider === "mock" ? "amber" : "green"} icon={settings?.provider === "mock" ? "science" : "verified-user"} />}
      />
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.introRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>Pflanze scannen</Text>
            <Text style={styles.subtitle}>Für Schnitt und Topping die ganze Pflanze mit Triebspitze zeigen. Für die Geschlechtsschätzung den Ansatz eines Seitentriebs scharf und seitlich fotografieren.</Text>
          </View>
          <View style={styles.scanCount}><Text style={styles.scanCountTop}>{photos.length}/3</Text><Text style={styles.scanCountBottom}>WINKEL</Text></View>
        </View>

        <View style={styles.previewShell}>
          {showCamera ? (
            <CameraView
              ref={attachCamera}
              style={StyleSheet.absoluteFill}
              facing="back"
              mode="picture"
              autofocus="on"
              flash={flashOn ? "on" : "off"}
              ratio="4:3"
              onCameraReady={() => setCameraReady(true)}
              onMountError={(event) => { setCameraError(event.message); setCameraReady(false); }}
            />
          ) : (
            <View style={styles.cameraPlaceholder}>
              <View style={styles.placeholderOrb}><MaterialIcons name="center-focus-strong" size={38} color={Flora.green} /></View>
              <Text style={styles.placeholderTitle}>Ruhig ausrichten</Text>
              <Text style={styles.placeholderCopy}>Scharfes, gleichmäßig beleuchtetes Bild — am besten Blatt, Knoten und Gesamtwuchs getrennt.</Text>
              {permission?.granted ? (
                <Text style={styles.placeholderCopy}>Live-Kamera pausiert.</Text>
              ) : (
                <FloraButton label="Kamera freigeben" icon="photo-camera" compact onPress={() => void requestPermission()} />
              )}
            </View>
          )}
          <Pressable pointerEvents={showCamera ? "auto" : "none"} onPress={markFocus} style={StyleSheet.absoluteFill} accessibilityRole="button" accessibilityLabel="Stelle im Bild markieren">
            <View pointerEvents="none" style={styles.frameOverlay}>
              <View style={[styles.corner, styles.cornerTL]} /><View style={[styles.corner, styles.cornerTR]} />
              <View style={[styles.corner, styles.cornerBL]} /><View style={[styles.corner, styles.cornerBR]} />
              <View style={styles.centerGuide}><View style={styles.guideDot} /></View>
            </View>
            {focusPoint ? <View pointerEvents="none" style={[styles.focusRing, { left: focusPoint.x - 20, top: focusPoint.y - 20 }]}><View style={styles.focusPoint} /></View> : null}
          </Pressable>
          <View style={styles.cameraTopRow} pointerEvents="box-none">
            <StatusBadge label={showCamera ? cameraError ? "KAMERAFEHLER" : cameraReady ? "LIVE-KAMERA" : "VERBINDET" : permission?.granted ? "PAUSIERT" : "VORSCHAU"} tone={showCamera && cameraReady ? "green" : "neutral"} icon="videocam" />
            <View style={{ flexDirection: "row", gap: 8 }}>
              <SmallIconButton icon={flashOn ? "flash-on" : "flash-off"} active={flashOn} label={flashOn ? "Blitz ausschalten" : "Blitz einschalten"} onPress={() => setFlashOn((value) => !value)} />
              <SmallIconButton icon="photo-library" label="Galerie öffnen" onPress={() => void importPhoto()} />
            </View>
          </View>
          <View style={styles.previewBottomRow} pointerEvents="none">
            <View style={styles.macroHint}><MaterialIcons name="zoom-in" size={14} color={Flora.green} /><Text style={styles.macroText}>Nahaufnahme empfohlen</Text></View>
            <Text style={styles.focusHint}>Autofokus aktiv · Tipp markiert Stelle</Text>
          </View>
          {cameraError ? <View style={styles.cameraError}><Text style={styles.errorText}>Kamera nicht verfügbar: {cameraError}</Text></View> : null}
          {busy && !analysis ? <View pointerEvents="none" style={styles.busyShade}><Text style={styles.busyShadeText}>{preparingImage ? "BILD WIRD VORBEREITET" : "FOTOS WERDEN ANALYSIERT"}</Text></View> : null}
        </View>

        <View style={styles.activeAngleRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.angleCounter}>AUFNAHME {ANGLES.findIndex((item) => item.id === activeAngle) + 1} VON 3</Text>
            <Text style={styles.angleTitle}>{currentAngle.title}</Text>
            <Text style={styles.angleHint}>{currentAngle.hint}</Text>
          </View>
          <Pressable onPress={() => void takePhoto()} disabled={!canTakePhoto} style={({ pressed }) => [styles.shutter, !canTakePhoto && styles.shutterDisabled, pressed && { transform: [{ scale: 0.96 }] }]} accessibilityRole="button" accessibilityLabel="Foto aufnehmen">
            <View style={styles.shutterInner}><MaterialIcons name="photo-camera" size={22} color={Flora.bg} /></View>
          </Pressable>
          <Text style={styles.shutterNote}>{photoForAngle.has(activeAngle) ? "Ersetzen" : "Aufnehmen"}</Text>
        </View>

        <View style={styles.angleSelector}>
          {ANGLES.map((angle, index) => {
            const captured = photoForAngle.has(angle.id);
            const active = activeAngle === angle.id;
            return (
              <Pressable key={angle.id} onPress={() => setActiveAngle(angle.id)} style={[styles.angleCard, active && styles.angleCardActive]}>
                <View style={styles.angleCardTop}>
                  <MaterialIcons name={captured ? "check-circle" : angle.icon} size={17} color={captured ? Flora.green : active ? Flora.text : Flora.muted} />
                  <Text style={[styles.angleIndex, active && { color: Flora.green }]}>{String(index + 1).padStart(2, "0")}</Text>
                </View>
                <Text numberOfLines={1} style={[styles.angleCardTitle, active && { color: Flora.text }]}>{angle.title}</Text>
                <Text style={styles.angleCardStatus}>{captured ? "BEREIT" : "AUSSTEHEND"}</Text>
                {captured ? <Image source={{ uri: photoForAngle.get(angle.id)?.uri }} style={styles.angleThumb as ImageStyle} /> : null}
              </Pressable>
            );
          })}
        </View>

        <View style={styles.qualityHint}>
          <MaterialIcons name="lightbulb-outline" size={16} color={Flora.amber} />
          <Text style={styles.qualityText}>Gleichmäßiges Licht und ein scharfer Knoten-Nahblick helfen. Das Geschlecht bleibt offen, bis Vorblüten klar sichtbar sind.</Text>
        </View>

        <Surface style={styles.contextCard}>
          <Pressable onPress={() => setContextExpanded((value) => !value)} style={styles.contextHeader}>
            <View style={styles.contextIcon}><MaterialIcons name="tune" size={18} color={Flora.green} /></View>
            <View style={{ flex: 1 }}>
              <Text style={styles.contextTitle}>Pflanzenkontext</Text>
              <Text style={styles.contextSummary}>{context.stage} · {context.medium} · Woche {context.week ?? "—"}</Text>
            </View>
            <MaterialIcons name={contextExpanded ? "expand-less" : "expand-more"} size={22} color={Flora.muted} />
          </Pressable>
          {contextExpanded ? (
            <View style={styles.contextBody}>
              <Text style={styles.fieldLabel}>PHASE</Text>
              <View style={styles.chipRow}>{([["seedling", "Sämling"], ["veg", "Wachstum"], ["flower", "Blüte"]] as const).map(([value, label]) => <ChoiceChip key={value} label={label} selected={context.stage === value} onPress={() => setContextValue("stage", value)} />)}</View>
              <Text style={styles.fieldLabel}>MEDIUM</Text>
              <View style={styles.chipRow}>{([["soil", "Erde"], ["coco", "Coco"], ["hydro", "Hydro"]] as const).map(([value, label]) => <ChoiceChip key={value} label={label} selected={context.medium === value} onPress={() => setContextValue("medium", value)} />)}</View>
              <View style={styles.weekRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.fieldLabel}>SORTENTYP</Text>
                  <View style={styles.chipRow}>{([["auto", "Auto"], ["photo", "Photo"]] as const).map(([value, label]) => <ChoiceChip key={value} label={label} selected={context.strain_type === value} onPress={() => setContextValue("strain_type", value)} />)}</View>
                </View>
                <View style={styles.weekInputWrap}>
                  <Text style={styles.fieldLabel}>WOCHE</Text>
                  <TextInput
                    value={context.week ? String(context.week) : ""}
                    onChangeText={(value) => setContextValue("week", value ? Math.max(1, Math.min(32, Number.parseInt(value, 10) || 1)) : undefined)}
                    keyboardType="number-pad"
                    maxLength={2}
                    placeholder="—"
                    placeholderTextColor={Flora.dim}
                    style={styles.weekInput}
                  />
                </View>
              </View>
            </View>
          ) : null}
        </Surface>

        {plants.length > 0 ? (
          <View style={styles.plantSelectRow}>
            <Text style={styles.plantSelectLabel}>JOURNAL-PROFIL</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 7 }}>
              {plants.map((plant) => <ChoiceChip key={plant.id} label={plant.name} selected={plant.id === plantId} onPress={() => setPlantId(plant.id)} />)}
            </ScrollView>
          </View>
        ) : null}

        {error ? <View style={styles.errorBox}><MaterialIcons name="error-outline" size={17} color={Flora.red} /><Text style={styles.errorText}>{error}</Text></View> : null}
        {settings?.provider === "mock" && (
          <Pressable accessibilityRole="button" onPress={() => router.push("/(tabs)/settings")}>
            <Text style={styles.demoLink}>Live-Analyse einrichten · Fotos bleiben im Demo-Modus lokal</Text>
          </Pressable>
        )}
        <Text style={styles.legalHint}>Die Live-Vorschau wird nicht übertragen. Die Analyse startet erst nach deiner Auswahl.</Text>
        <FloraButton label={busy ? preparingImage ? "Bild wird vorbereitet…" : "Analyse läuft…" : `Fotos analysieren · ${photos.length}`} icon={busy ? "hourglass-empty" : "auto-awesome"} onPress={() => void analyzePhotos()} disabled={busy || photos.length === 0} />
        {busy && !preparingImage && settings?.provider === "local" && (
          <Text accessibilityLiveRegion="polite" style={styles.demoText}>
            Dein Server prüft die Fotos. Das kann bis zu fünf Minuten dauern.
          </Text>
        )}
        <View style={styles.demoRow}>
          <MaterialIcons name="science" size={15} color={Flora.amber} />
          <Text style={styles.demoText}>Ohne Live-Key testen: </Text>
          <Pressable disabled={busy} onPress={startDemo}><Text style={styles.demoLink}>Beispielanalyse öffnen</Text></Pressable>
        </View>
        <Text style={styles.legalHint}>Wahrscheinlichkeitsbasierte Bildhinweise · keine medizinische Beratung · örtliche Gesetze beachten</Text>
      </ScrollView>
    </Page>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 20, paddingBottom: 32 },
  introRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 14 },
  title: { color: Flora.text, fontSize: 24, fontWeight: "800", letterSpacing: -0.7 },
  subtitle: { color: Flora.muted, fontSize: 12, marginTop: 4 },
  scanCount: { width: 54, height: 54, borderRadius: 17, borderWidth: 1, borderColor: Flora.line, backgroundColor: Flora.surface, alignItems: "center", justifyContent: "center" },
  scanCountTop: { color: Flora.green, fontSize: 16, fontWeight: "800" },
  scanCountBottom: { color: Flora.dim, fontSize: 7, fontWeight: "800", letterSpacing: 1 },
  previewShell: { height: 304, borderRadius: 22, overflow: "hidden", borderColor: "#2A3848", borderWidth: 1, backgroundColor: "#0B1119", position: "relative" },
  cameraPlaceholder: { flex: 1, padding: 25, alignItems: "center", justifyContent: "center", backgroundColor: "#0B1118" },
  placeholderOrb: { width: 72, height: 72, borderRadius: 36, backgroundColor: "#123327", borderColor: "#24513E", borderWidth: 1, alignItems: "center", justifyContent: "center", marginBottom: 14 },
  placeholderTitle: { color: Flora.text, fontSize: 17, fontWeight: "800" },
  placeholderCopy: { color: Flora.muted, fontSize: 12, lineHeight: 18, maxWidth: 270, textAlign: "center", marginTop: 6, marginBottom: 15 },
  frameOverlay: { position: "absolute", left: 23, top: 74, right: 23, bottom: 48 },
  corner: { width: 25, height: 25, position: "absolute", borderColor: "#88E6B5", opacity: 0.8 },
  cornerTL: { left: 0, top: 0, borderLeftWidth: 2, borderTopWidth: 2, borderTopLeftRadius: 9 },
  cornerTR: { right: 0, top: 0, borderRightWidth: 2, borderTopWidth: 2, borderTopRightRadius: 9 },
  cornerBL: { left: 0, bottom: 0, borderLeftWidth: 2, borderBottomWidth: 2, borderBottomLeftRadius: 9 },
  cornerBR: { right: 0, bottom: 0, borderRightWidth: 2, borderBottomWidth: 2, borderBottomRightRadius: 9 },
  centerGuide: { position: "absolute", left: "50%", top: "50%", width: 9, height: 9, marginLeft: -4.5, marginTop: -4.5, borderRadius: 5, borderWidth: 1, borderColor: "#B7F3D1", alignItems: "center", justifyContent: "center" },
  guideDot: { width: 3, height: 3, borderRadius: 2, backgroundColor: Flora.green },
  focusRing: { position: "absolute", width: 40, height: 40, borderRadius: 20, borderWidth: 1, borderColor: Flora.green, alignItems: "center", justifyContent: "center" },
  focusPoint: { width: 5, height: 5, borderRadius: 3, backgroundColor: Flora.green },
  cameraTopRow: { position: "absolute", top: 13, left: 13, right: 13, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  previewBottomRow: { position: "absolute", bottom: 12, left: 13, right: 13, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  macroHint: { flexDirection: "row", alignItems: "center", gap: 5, backgroundColor: "#07110DCC", borderWidth: 1, borderColor: "#2D5B45", borderRadius: 99, paddingHorizontal: 9, paddingVertical: 6 },
  macroText: { color: "#C4F0D7", fontSize: 9, fontWeight: "700" },
  focusHint: { color: "#E1EAE5", fontSize: 9, textShadowColor: "#000", textShadowRadius: 4 },
  cameraError: { position: "absolute", left: 10, right: 10, bottom: 46, backgroundColor: "#3C2027E8", borderRadius: 10, padding: 8 },
  errorText: { color: "#FFD0D0", fontSize: 11, flex: 1, lineHeight: 16 },
  busyShade: { position: "absolute", left: 0, right: 0, top: 0, bottom: 0, backgroundColor: "#07090E99", alignItems: "center", justifyContent: "center" },
  busyShadeText: { color: Flora.green, fontSize: 10, fontWeight: "900", letterSpacing: 1.4 },
  activeAngleRow: { flexDirection: "row", alignItems: "center", marginTop: 14, marginBottom: 13, paddingHorizontal: 3 },
  angleCounter: { color: Flora.green, fontSize: 9, letterSpacing: 1.4, fontWeight: "900" },
  angleTitle: { color: Flora.text, fontSize: 17, fontWeight: "800", marginTop: 3 },
  angleHint: { color: Flora.muted, fontSize: 11, marginTop: 2 },
  shutter: { width: 58, height: 58, borderRadius: 29, borderWidth: 2, borderColor: Flora.green, alignItems: "center", justifyContent: "center", backgroundColor: "#133528", marginHorizontal: 12 },
  shutterDisabled: { opacity: 0.42 },
  shutterInner: { width: 43, height: 43, borderRadius: 22, backgroundColor: Flora.green, alignItems: "center", justifyContent: "center" },
  shutterNote: { color: Flora.muted, fontSize: 9, width: 48, textAlign: "center" },
  angleSelector: { flexDirection: "row", gap: 8 },
  angleCard: { flex: 1, minHeight: 82, position: "relative", borderWidth: 1, borderColor: Flora.line, backgroundColor: Flora.surface, borderRadius: 15, padding: 9, overflow: "hidden" },
  angleCardActive: { borderColor: "#4C9B74", backgroundColor: "#101D19" },
  angleCardTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  angleIndex: { color: Flora.dim, fontSize: 9, fontWeight: "800" },
  angleCardTitle: { color: Flora.muted, fontSize: 10, fontWeight: "800", marginTop: 10 },
  angleCardStatus: { color: Flora.dim, fontSize: 7, letterSpacing: 0.6, marginTop: 4, fontWeight: "800" },
  angleThumb: { position: "absolute", right: 0, top: 0, bottom: 0, width: 35, opacity: 0.28 },
  qualityHint: { flexDirection: "row", alignItems: "flex-start", gap: 8, marginTop: 13, marginBottom: 14, paddingHorizontal: 2 },
  qualityText: { flex: 1, color: Flora.muted, fontSize: 11, lineHeight: 16 },
  contextCard: { padding: 0, marginBottom: 13 },
  contextHeader: { minHeight: 64, flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 14, paddingVertical: 10 },
  contextIcon: { width: 34, height: 34, borderRadius: 11, backgroundColor: "#123327", alignItems: "center", justifyContent: "center" },
  contextTitle: { color: Flora.text, fontSize: 13, fontWeight: "700" },
  contextSummary: { color: Flora.muted, fontSize: 10, marginTop: 3, textTransform: "capitalize" },
  contextBody: { borderTopWidth: 1, borderTopColor: Flora.line, padding: 14 },
  fieldLabel: { color: Flora.dim, fontSize: 9, fontWeight: "900", letterSpacing: 1.2, marginBottom: 8, marginTop: 6 },
  chipRow: { flexDirection: "row", flexWrap: "wrap", gap: 7, marginBottom: 9 },
  weekRow: { flexDirection: "row", gap: 14, alignItems: "flex-end" },
  weekInputWrap: { width: 62 },
  weekInput: { color: Flora.text, backgroundColor: "#0A1018", borderColor: Flora.line, borderWidth: 1, borderRadius: 12, textAlign: "center", height: 38, fontWeight: "700" },
  plantSelectRow: { flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 14, marginTop: 3 },
  plantSelectLabel: { color: Flora.dim, fontSize: 8, fontWeight: "900", letterSpacing: 1, width: 78 },
  errorBox: { flexDirection: "row", alignItems: "flex-start", gap: 8, borderColor: "#65343A", borderWidth: 1, backgroundColor: Flora.redDark, borderRadius: 12, padding: 11, marginBottom: 12 },
  demoRow: { flexDirection: "row", alignItems: "center", justifyContent: "center", flexWrap: "wrap", marginTop: 14, gap: 4 },
  demoText: { color: Flora.muted, fontSize: 11 },
  demoLink: { color: Flora.amber, fontSize: 11, fontWeight: "800", textDecorationLine: "underline" },
  legalHint: { color: Flora.dim, textAlign: "center", fontSize: 9, lineHeight: 14, marginTop: 13, paddingHorizontal: 13 },
});
