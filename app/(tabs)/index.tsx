import { useCallback, useMemo, useRef, useState } from "react";
import { AppState, Image, Linking, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, type GestureResponderEvent, type ImageStyle } from "react-native";
import { CameraView, useCameraPermissions } from "expo-camera";
import { launchImageLibraryAsync } from "expo-image-picker";
import { manipulateAsync, SaveFormat } from "expo-image-manipulator";
import { useFocusEffect, useRouter } from "expo-router";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { Flora, BrandHeader, ChoiceChip, FloraButton, Page, SmallIconButton, StatusBadge, Surface } from "@/components/flora-ui";
import { AnalysisResult } from "@/components/analysis-result";
import { LiveScanOverlay } from "@/components/live-scan-overlay";
import { createHintFilter, GUIDED_SAMPLE_MS, GUIDED_SCAN_MS, type ScanHint } from "@/lib/live-scan-guide";
import { discardLocalScanFile, inspectLocalPhoto, inspectLocalScanFrame } from "@/lib/live-scan-frame";
import { isLocalPhotoUri, type PhotoObservation } from "@/lib/photo-observation";
import { createScanSession } from "@/lib/scan-session";
import type { PlantAnalysis, PlantContext } from "@shared/plant-analysis";
import { requestPlantAnalysis, type AnalysisSettings } from "@/lib/plant-analysis-api";
import { loadAnalysisSettings } from "@/lib/app-settings";
import { initializeJournal, listPlants, saveScan, setActionCompleted, type CapturedAngle, type PlantRecord } from "@/lib/journal-store";

const ANGLES: { id: CapturedAngle["angle"]; title: string; hint: string; icon: keyof typeof MaterialIcons.glyphMap }[] = [
  { id: "canopy", title: "Gesamtpflanze", hint: "ganzer Wuchs", icon: "yard" },
  { id: "node", title: "Knoten & Stiel", hint: "Knoten / Vorblüten", icon: "device-hub" },
  { id: "leaf", title: "Blattdetail", hint: "Ober- und Unterseite", icon: "eco" },
];

const DEFAULT_CONTEXT: PlantContext = {};

export default function ScanScreen() {
  const router = useRouter();
  const [permission, requestPermission, refreshPermission] = useCameraPermissions();
  const [session] = useState(createScanSession);
  const [preview, setPreview] = useState(false);
  const cameraRef = useRef<CameraView>(null);
  const guideAbort = useRef<AbortController | null>(null);
  const endGuideOverlay = useRef<(() => void) | null>(null);
  const [guide, setGuide] = useState<{ hint: ScanHint; seconds: number } | null>(null);
  const [guideResult, setGuideResult] = useState("");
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
  const [busyMessage, setBusyMessage] = useState("BILD WIRD VORBEREITET");
  const [error, setError] = useState("");
  const [analysis, setAnalysis] = useState<PlantAnalysis | null>(null);
  const [photoObservations, setPhotoObservations] = useState<{label: string; result: PhotoObservation}[]>([]);
  const [scanId, setScanId] = useState<string | null>(null);
  const [completedActions, setCompletedActions] = useState<string[]>([]);

  const currentAngle = useMemo(() => ANGLES.find((angle) => angle.id === activeAngle)!, [activeAngle]);
  const photoForAngle = useMemo(() => new Map(photos.map((photo) => [photo.angle, photo])), [photos]);

  useFocusEffect(useCallback(() => {
    let active = true;
    const updatePreview = (state: string) => {
      setPreview(state === "active");
      if (state !== "active") {
        guideAbort.current?.abort();
        endGuideOverlay.current?.();
        session.invalidate();
        setCameraReady(false);
        setFlashOn(false);
      }
    };
    updatePreview(AppState.currentState ?? "active");
    const subscription = AppState.addEventListener("change", updatePreview);
    const refreshCamera = () => {
      if (AppState.currentState === "active") {
        void refreshPermission().catch(() => {
          if (active) setError("Kamerazugriff konnte nicht geprüft werden. Die Galerie bleibt verfügbar.");
        });
      }
    };
    const cameraSubscription = AppState.addEventListener("change", refreshCamera);
    refreshCamera();
    void initializeJournal()
      .then(() => Promise.all([listPlants(), loadAnalysisSettings()] as const))
      .then(([loadedPlants, loadedSettings]) => {
        if (!active) return;
        setPlants(loadedPlants);
        setPlantId((previous) => loadedPlants.some((plant) => plant.id === previous) ? previous : loadedPlants[0]?.id || "");
        setSettings(loadedSettings);
      })
      .catch(() => {
        if (active) setError("Das lokale Pflanzenjournal konnte nicht geladen werden.");
      });
    return () => {
      active = false;
      subscription.remove();
      cameraSubscription.remove();
      updatePreview("inactive");
    };
  }, [session, refreshPermission]));

  const cameraBlocked = permission?.canAskAgain === false && !permission.granted;
  const enableCamera = async () => {
    try {
      if (cameraBlocked && Platform.OS !== "web") {
        await Linking.openSettings();
        return;
      }
      const result = await requestPermission();
      setError(result.granted ? "" : "Kamera gesperrt. Erlaube den Zugriff in den Einstellungen oder nutze die Galerie.");
    } catch {
      setError("Kamera nicht verfügbar. Wähle ein Bild aus der Galerie.");
    }
  };

  const setContextValue = <K extends keyof PlantContext>(key: K, value: PlantContext[K]) => {
    setContext((previous) => ({ ...previous, [key]: value }));
  };

  const acceptLocalImage = async (uri: string, current: () => boolean) => {
    const cleaned = await manipulateAsync(uri, [], {
      format: SaveFormat.JPEG,
      compress: 0.86,
      base64: false,
    });
    if (!current()) {
      if (cleaned.uri !== uri) discardLocalScanFile(cleaned.uri);
      return;
    }
    setPhotoObservations([]);
    setPhotos((previous) => [
      ...previous.filter((photo) => photo.angle !== activeAngle),
      { angle: activeAngle, label: currentAngle.title, uri: cleaned.uri },
    ]);
    setError("");
    const nextEmpty = ANGLES.find((angle) => angle.id !== activeAngle && !photoForAngle.has(angle.id));
    if (nextEmpty) setActiveAngle(nextEmpty.id);
  };

  const takePhoto = () => session.run(async current => {
    if (!cameraRef.current || !cameraReady) {
      setError("Die Kamera wird noch vorbereitet. Warte kurz oder wähle ein Foto aus der Galerie.");
      return;
    }
    setBusyMessage("BILD WIRD VORBEREITET");
    setBusy(true);
    try {
      const captured = await cameraRef.current.takePictureAsync({ quality: 0.9, exif: false, shutterSound: true });
      if (!captured?.uri) throw new Error("Kein Kamerabild erhalten.");
      if (current()) await acceptLocalImage(captured.uri, current);
    } catch (cause) {
      if (current()) setError(cause instanceof Error ? cause.message : "Das Foto konnte nicht aufgenommen werden.");
    } finally {
      setBusy(false);
    }
  });

  const importPhoto = () => session.run(async () => {
    setError("");
    setBusyMessage("BILD WIRD VORBEREITET");
    setBusy(true);
    try {
      const result = await launchImageLibraryAsync({
        mediaTypes: ["images"], allowsMultipleSelection: false, quality: 1, exif: false,
      });
      // Android temporarily backgrounds the app while its picker is open.
      if (!result.canceled && result.assets[0]?.uri) {
        await acceptLocalImage(result.assets[0].uri, () => true);
      }
    } catch {
      setError("Das Foto konnte nicht geladen oder als JPEG vorbereitet werden.");
    } finally {
      setBusy(false);
    }
  });

  const startGuidedScan = () => session.run(async (current) => {
    const camera = cameraRef.current;
    if (!camera || !cameraReady || !preview) {
      setError("Die Kamera ist noch nicht bereit.");
      return;
    }
    const controller = new AbortController();
    guideAbort.current = controller;
    const valid = () => current() && !controller.signal.aborted;
    const deadline = performance.now() + GUIDED_SCAN_MS;
    const filter = createHintFilter();
    let best: { uri: string; quality: number } | undefined;
    let hint: ScanHint = "search";
    let readable = 0;
    setError("");
    setGuideResult("");
    setBusy(true);
    setBusyMessage("LIVE-SCAN WIRD ABGESCHLOSSEN");
    setFlashOn(false);
    setGuide({ hint, seconds: 10 });
    const tick = () => {
      if (valid()) setGuide({ hint, seconds: Math.max(0, Math.ceil((deadline - performance.now()) / 1000)) });
    };
    const timer = setInterval(tick, 160);
    endGuideOverlay.current = () => {
      clearInterval(timer);
      setGuide(null);
    };
    const overlayTimer = setTimeout(() => {
      clearInterval(timer);
      if (valid()) setGuide(null);
    }, GUIDED_SCAN_MS);
    try {
      // Give React/native camera a turn to apply the flash and overlay changes.
      await new Promise<void>((resume) => setTimeout(resume, 180));
      while (valid() && deadline - performance.now() >= 300) {
        const sampleStart = performance.now();
        let uri: string | undefined;
        try {
          const photo = await camera.takePictureAsync({ quality: 0.76, exif: false, shutterSound: false, skipProcessing: false });
          uri = photo?.uri;
          if (!photo || !uri || !valid() || performance.now() >= deadline) break;
          const observed = await inspectLocalScanFrame(photo);
          if (!valid() || performance.now() >= deadline) break;
          readable++;
          hint = filter(observed.hint);
          tick();
          if (observed.hint === "ready" && observed.quality > (best?.quality ?? 0)) {
            if (best) discardLocalScanFile(best.uri);
            best = { uri, quality: observed.quality };
            uri = undefined;
          }
        } catch {
          if (valid()) { hint = filter("search"); tick(); }
        } finally {
          if (uri) discardLocalScanFile(uri);
        }
        const pause = Math.min(deadline - performance.now(), Math.max(100, GUIDED_SAMPLE_MS - (performance.now() - sampleStart)));
        if (valid() && pause > 0) await new Promise<void>((resume) => setTimeout(resume, pause));
      }
      const remaining = deadline - performance.now();
      if (valid() && remaining > 0) await new Promise<void>((resume) => setTimeout(resume, remaining));
      if (!valid()) return;
      if (best) {
        await acceptLocalImage(best.uri, valid);
        if (valid()) setGuideResult(`Das beste Einzelbild wurde für „${currentAngle.title}“ übernommen. Noch kein Upload.`);
      } else {
        setError(readable ? "Kein ausreichend eingerahmtes Einzelbild. Vorherige Fotos bleiben erhalten." : "Die Kamera lieferte keine auswertbaren Vorschauen. Versuche ein manuelles Foto.");
      }
    } catch {
      if (valid()) setError("Das ausgewählte Einzelbild konnte nicht übernommen werden.");
    } finally {
      clearInterval(timer);
      clearTimeout(overlayTimer);
      if (best) discardLocalScanFile(best.uri);
      guideAbort.current = null;
      endGuideOverlay.current = null;
      setGuide(null);
      setBusy(false);
    }
  });

  const stopGuidedScan = () => {
    guideAbort.current?.abort();
    endGuideOverlay.current?.();
    setGuideResult("Live-Scan abgebrochen. Vorherige Fotos bleiben erhalten.");
  };

  const markFocus = (event: GestureResponderEvent) => {
    setFocusPoint({ x: event.nativeEvent.locationX, y: event.nativeEvent.locationY });
    setTimeout(() => setFocusPoint(null), 1100);
  };

  const observePhotosLocally = () => session.run(async current => {
    if (!photos.length) return;
    setBusy(true);
    setBusyMessage("FOTOS WERDEN LOKAL GEPRÜFT");
    setPhotoObservations([]);
    setError("");
    const results: {label: string; result: PhotoObservation}[] = [];
    try {
      for (const photo of photos) {
        if (!current()) return;
        try {
          if (!isLocalPhotoUri(photo.uri)) throw new Error("Kein lokales Bild");
          // React Native Web implements the callback overload; keep both platforms working.
          const {width, height} = await new Promise<{width: number; height: number}>((resolve, reject) => {
            Image.getSize(photo.uri, (width, height) => resolve({width, height}), reject);
          });
          const result = await inspectLocalPhoto({uri:photo.uri,width,height});
          if (!current()) return;
          results.push({label:photo.label,result});
        } catch {
          if (!current()) return;
          results.push({label:photo.label,result:{quality:"invalid",greenPercent:null,yellowPercent:null,brownPercent:null,findings:["Dieses Foto konnte nicht lokal gelesen werden."],nextSteps:["Wähle das Bild erneut aus."]}});
        }
      }
      if (current()) setPhotoObservations(results);
    } finally { setBusy(false); }
  });

  const analyzePhotos = () => session.run(async () => {
    if (!photos.length) {
      setError("Nimm zuerst mindestens ein Foto auf.");
      return;
    }
    setBusyMessage(settings?.provider === "local" ? "LOKALE ANALYSE · BIS ZU 5 MINUTEN" : "ANALYSE LÄUFT");
    setBusy(true);
    setError("");
    setCompletedActions([]);
    try {
      const currentSettings = await loadAnalysisSettings();
      setSettings(currentSettings);
      if (currentSettings.provider === "mock") {
        setError("Wähle in den Einstellungen einen Live-Anbieter.");
        return;
      }
      const result = await requestPlantAnalysis(photos, context, currentSettings);
      if (result.mode !== "live") {
        setError(result.actionable_recommendations[0]?.why_visible || "Keine verlässliche Analyse. Bitte erneut versuchen.");
        return;
      }
      setScanId(null);
      if (plantId) {
        try {
          const saved = await saveScan(plantId, photos, result, context);
          setScanId(saved.id);
        } catch {
          setError("Analyse verfügbar, aber der Scan konnte nicht im lokalen Journal gespeichert werden.");
        }
      } else {
        setError("Ohne Pflanzenprofil wird das Ergebnis nur angezeigt und nicht gespeichert.");
      }
      setCameraReady(false);
      setAnalysis(result);
    } catch {
      setError("Analyse fehlgeschlagen. Prüfe Serveradresse und Verbindung. Deine Fotos bleiben für einen neuen Versuch erhalten.");
    } finally {
      setBusy(false);
    }
  });

  const toggleAction = async (actionId: string, completed: boolean) => {
    try {
      if (scanId) await setActionCompleted(scanId, actionId, completed);
      setCompletedActions((previous) => completed ? [...new Set([...previous, actionId])] : previous.filter((id) => id !== actionId));
    } catch {
      setError("Der Maßnahmenstatus konnte nicht im lokalen Journal gespeichert werden.");
    }
  };

  const resetScan = () => {
    setAnalysis(null);
    setScanId(null);
    setPhotos([]);
    setPhotoObservations([]);
    setContext(DEFAULT_CONTEXT);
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
        {error ? <View style={styles.errorBox} accessibilityRole="alert"><Text style={styles.errorText}>{error}</Text></View> : null}
        <AnalysisResult
          analysis={analysis}
          completedActions={completedActions}
          onToggleAction={(id, completed) => void toggleAction(id, completed)}
          onNewScan={resetScan}
          onOpenJournal={() => {
            if (plantId || plants[0]?.id) router.push({ pathname: "/plant/[id]", params: { id: plantId || plants[0]!.id } });
            else router.push("/(tabs)/journal");
          }}
        />
      </Page>
    );
  }

  return (
    <Page>
      <BrandHeader
        eyebrow="PFLANZENBEOBACHTUNG"
        title="FloraScan"
        right={<StatusBadge label="SCAN" tone="neutral" icon="photo-camera" />}
      />
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.introRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>Pflanze scannen</Text>
            <Text style={styles.subtitle}>Für Schnitt und Topping die ganze Pflanze mit Triebspitze zeigen. Für die Geschlechtsschätzung den Ansatz eines Seitentriebs scharf und seitlich fotografieren.</Text>
          </View>
          <View style={styles.scanCount}><Text style={styles.scanCountTop}>{photos.length}/3</Text><Text style={styles.scanCountBottom}>WINKEL</Text></View>
        </View>

        {Platform.OS !== "web" && settings?.apiEndpoint === "http://localhost:3000" ? (
          <Pressable accessibilityRole="button" onPress={() => router.push("/(tabs)/settings")} style={styles.errorBox}>
            <Text style={styles.errorText}>Die KI sucht den Server auf diesem Gerät. Externen Server im Setup einrichten →</Text>
          </Pressable>
        ) : null}
        <View style={styles.previewShell}>
          {permission?.granted && preview ? (
            <CameraView
              ref={cameraRef}
              style={StyleSheet.absoluteFill}
              facing="back"
              mode="picture"
              autofocus={guide ? "off" : "on"}
              animateShutter={!guide}
              flash={flashOn ? "on" : "off"}
              ratio="4:3"
              onCameraReady={() => { setCameraError(""); setCameraReady(true); }}
              onMountError={(event) => { setCameraError(event.message); setCameraReady(false); }}
            />
          ) : (
            <View style={styles.cameraPlaceholder}>
              <View style={styles.placeholderOrb}><MaterialIcons name="center-focus-strong" size={38} color={Flora.green} /></View>
              <Text style={styles.placeholderTitle}>Ruhig ausrichten</Text>
              <Text style={styles.placeholderCopy}>Scharfes, gleichmäßig beleuchtetes Bild — am besten Blatt, Knoten und Gesamtwuchs getrennt.</Text>
              <FloraButton label={cameraBlocked && Platform.OS !== "web" ? "App-Einstellungen" : "Kamera freigeben"} icon="photo-camera" compact onPress={() => void enableCamera()} />
            </View>
          )}
          <Pressable pointerEvents={permission?.granted ? "auto" : "none"} onPress={markFocus} style={StyleSheet.absoluteFill} accessibilityRole="button" accessibilityLabel="Fokuspunkt setzen">
            <View pointerEvents="none" style={styles.frameOverlay}>
              <View style={[styles.corner, styles.cornerTL]} /><View style={[styles.corner, styles.cornerTR]} />
              <View style={[styles.corner, styles.cornerBL]} /><View style={[styles.corner, styles.cornerBR]} />
              <View style={styles.centerGuide}><View style={styles.guideDot} /></View>
            </View>
            {focusPoint ? <View pointerEvents="none" style={[styles.focusRing, { left: focusPoint.x - 20, top: focusPoint.y - 20 }]}><View style={styles.focusPoint} /></View> : null}
          </Pressable>
          {!guide ? <View style={styles.cameraTopRow} pointerEvents="box-none">
            <StatusBadge label={permission?.granted ? cameraReady ? "KAMERA BEREIT" : "VERBINDET" : "VORSCHAU"} tone={permission?.granted && cameraReady ? "green" : "neutral"} icon="videocam" />
            <View style={{ flexDirection: "row", gap: 8 }}>
              <SmallIconButton icon={flashOn ? "flash-on" : "flash-off"} active={flashOn} label={flashOn ? "Blitz ausschalten" : "Blitz einschalten"} onPress={() => setFlashOn((value) => !value)} />
              <SmallIconButton icon="photo-library" label="Galerie öffnen" onPress={() => void importPhoto()} />
            </View>
          </View> : null}
          {!guide ? <View style={styles.previewBottomRow} pointerEvents="none">
            <View style={styles.macroHint}><MaterialIcons name="zoom-in" size={14} color={Flora.green} /><Text style={styles.macroText}>Nahaufnahme empfohlen</Text></View>
            <Text style={styles.focusHint}>Autofokus aktiv · Tipp markiert Stelle</Text>
          </View> : null}
          {guide ? <LiveScanOverlay hint={guide.hint} seconds={guide.seconds} /> : null}
          {cameraError ? <View style={styles.cameraError}><Text style={styles.errorText}>Kamera nicht verfügbar: {cameraError}</Text></View> : null}
          {busy && !guide && !analysis ? <View pointerEvents="none" style={styles.busyShade}><Text style={styles.busyShadeText}>{busyMessage}</Text></View> : null}
        </View>

        {guide ? (
          <FloraButton label="Live-Scan abbrechen" icon="close" tone="outline" onPress={stopGuidedScan} />
        ) : (
          <FloraButton label="10-Sekunden-Live-Scan" icon="videocam" tone="outline"
            disabled={!cameraReady || !preview || busy} onPress={() => void startGuidedScan()} />
        )}
        {guideResult ? <Text style={{ color: Flora.green }} accessibilityLiveRegion="polite">{guideResult}</Text> : null}
        <View style={styles.activeAngleRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.angleCounter}>AUFNAHME {ANGLES.findIndex((item) => item.id === activeAngle) + 1} VON 3</Text>
            <Text style={styles.angleTitle}>{currentAngle.title}</Text>
            <Text style={styles.angleHint}>{currentAngle.hint}</Text>
          </View>
          <Pressable onPress={() => void takePhoto()} disabled={!cameraReady || busy} style={({ pressed }) => [styles.shutter, (!cameraReady || busy) && styles.shutterDisabled, pressed && { transform: [{ scale: 0.96 }] }]} accessibilityRole="button" accessibilityLabel="Foto aufnehmen">
            <View style={styles.shutterInner}><MaterialIcons name="photo-camera" size={22} color={Flora.bg} /></View>
          </Pressable>
          <Text style={styles.shutterNote}>{photoForAngle.has(activeAngle) ? "Ersetzen" : "Aufnehmen"}</Text>
        </View>

        <View style={styles.angleSelector}>
          {ANGLES.map((angle, index) => {
            const captured = photoForAngle.has(angle.id);
            const active = activeAngle === angle.id;
            return (
              <Pressable key={angle.id} onPress={() => setActiveAngle(angle.id)} disabled={busy} style={[styles.angleCard, active && styles.angleCardActive]}>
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
              <Text style={styles.contextSummary}>{context.stage ?? "Phase offen"} · {context.medium ?? "Medium offen"} · Woche {context.week ?? "—"}</Text>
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
              {plants.map((plant) => <ChoiceChip key={plant.id} label={plant.name} selected={plant.id === plantId} onPress={() => { if (plant.id !== plantId) { setPlantId(plant.id); setContext(DEFAULT_CONTEXT); } }} />)}
            </ScrollView>
          </View>
        ) : <Text style={styles.transferHint}>Noch kein Pflanzenprofil: Lege im Journal ein Profil an, wenn du den Scan speichern möchtest.</Text>}

        {error ? <View style={styles.errorBox}><MaterialIcons name="error-outline" size={17} color={Flora.red} /><Text style={styles.errorText}>{error}</Text></View> : null}
        <FloraButton label={busy ? "Bitte warten…" : `Fotos lokal prüfen · ${photos.length}`} icon="visibility" onPress={() => void observePhotosLocally()} disabled={busy || photos.length === 0} />
        <Text style={styles.transferHint}>Lokale Foto-Prüfung: ohne Server, ohne Upload, keine KI-Diagnose. Sie misst sichtbare Bildfarben und Aufnahmequalität, nicht Blattfläche, Pflanzenart, Geschlecht oder Krankheitsursachen.</Text>
        {photoObservations.map(({label,result}) => (
          <Surface key={label} style={{padding:14, gap:7}}>
            <Text style={styles.contextTitle}>{label} · lokale Bildbeobachtung</Text>
            {result.quality === "usable" ? <Text style={styles.contextSummary}>Bildanteile: Grün {result.greenPercent}% · Gelb {result.yellowPercent}% · Braun {result.brownPercent}%</Text> : <Text style={styles.errorText}>Keine belastbaren Farbanteile</Text>}
            {result.findings.map(finding => <Text style={styles.transferHint} key={finding}>{finding}</Text>)}
            <Text style={styles.fieldLabel}>NÄCHSTE BEOBACHTUNG</Text>
            {result.nextSteps.map(step => <Text style={styles.transferHint} key={step}>{step}</Text>)}
          </Surface>
        ))}
        <Text style={styles.transferHint}>Bei der Server-Analyse werden Fotos an den eingestellten App-Server und gegebenenfalls an den ausgewählten Provider übertragen.</Text>
        <Pressable accessibilityRole="button" onPress={() => router.push("/(tabs)/settings")}>
          <Text style={styles.settingsLink}>Analyse-Server einstellen · {settings?.apiEndpoint || "Einstellungen"}</Text>
        </Pressable>
        <FloraButton label={busy ? "Bitte warten…" : `KI-Analyse (Server) · ${photos.length}`} icon={busy ? "hourglass-empty" : "auto-awesome"} onPress={() => void analyzePhotos()} disabled={busy || photos.length === 0} />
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
  transferHint: { color: Flora.muted, fontSize: 11, lineHeight: 17, marginBottom: 12 },
  settingsLink: { color: Flora.amber, fontSize: 11, fontWeight: "800", textDecorationLine: "underline" },
  legalHint: { color: Flora.dim, textAlign: "center", fontSize: 9, lineHeight: 14, marginTop: 13, paddingHorizontal: 13 },
});
