import { useEffect, useRef, useState } from "react";
import { Image, Modal, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { launchImageLibraryAsync, type ImagePickerAsset } from "expo-image-picker";
import { manipulateAsync, SaveFormat } from "expo-image-manipulator";
import { BrandHeader, Flora, FloraButton, Page } from "@/components/flora-ui";
import { decodeLocalJpegObservation } from "@/lib/photo-jpeg";
import type { PhotoObservation } from "@/lib/photo-observation";
import { addGalleryPhotos, GALLERY_KEY, GALLERY_LIMIT, PHOTO_LIMIT, readGallery, type GalleryPhoto } from "@/lib/private-gallery";

async function makePreview(asset: ImagePickerAsset): Promise<GalleryPhoto> {
  const longSide = Math.max(asset.width || 0, asset.height || 0);
  if (longSide > 12_000 || asset.width * asset.height > 64_000_000) throw new Error("Bild zu groß");
  for (const size of [960, 680, 480, 320]) {
    const resize = asset.height > asset.width ? { height: size } : { width: size };
    const result = await manipulateAsync(asset.uri, longSide > 0 && longSide <= size ? [] : [{ resize }], {
      format: SaveFormat.JPEG, compress: 0.72, base64: true,
    });
    if (result.base64 && result.base64.length <= PHOTO_LIMIT) return { jpeg: result.base64 };
  }
  throw new Error("Bild kann nicht gespeichert werden");
}

const imageUri = (photo: GalleryPhoto) => "data:image/jpeg;base64," + photo.jpeg;

export default function GalleryScreen() {
  const [photos, setPhotos] = useState<GalleryPhoto[]>([]);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [selected, setSelected] = useState<number | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [observation, setObservation] = useState<PhotoObservation | null>(null);
  const locked = useRef(false);

  useEffect(() => {
    let active = true;
    void AsyncStorage.getItem(GALLERY_KEY).then((raw) => {
      if (!active) return;
      setPhotos(readGallery(raw));
      setReady(true);
    }).catch(() => {
      if (active) setMessage("Galerie konnte nicht geladen werden. Die gespeicherten Daten bleiben unverändert.");
    });
    return () => { active = false; };
  }, []);

  const run = async (action: () => Promise<void>) => {
    if (locked.current || !ready) return;
    locked.current = true;
    setBusy(true);
    setMessage("");
    try {
      await action();
    } catch {
      setMessage("Die Änderung konnte nicht gespeichert werden.");
    } finally {
      locked.current = false;
      setBusy(false);
    }
  };

  const persist = async (next: GalleryPhoto[]) => {
    await AsyncStorage.setItem(GALLERY_KEY, JSON.stringify(next));
    setPhotos(next);
  };
  const importPhotos = () => run(async () => {
    const available = GALLERY_LIMIT - photos.length;
    if (available < 1) return;
    const picked = await launchImageLibraryAsync({
      mediaTypes: ["images"], allowsMultipleSelection: true, selectionLimit: available, quality: 1, exif: false,
    });
    if (picked.canceled) return;
    const previews: GalleryPhoto[] = [];
    let failed = 0;
    for (const asset of picked.assets.slice(0, available)) {
      try { previews.push(await makePreview(asset)); } catch { failed++; }
    }
    const next = addGalleryPhotos(photos, previews);
    if (next.length !== photos.length) await persist(next);
    const skipped = picked.assets.length - (next.length - photos.length);
    setMessage(`${next.length - photos.length} Fotos hinzugefügt.${failed ? ` ${failed} konnten nicht gelesen werden.` : ""}${skipped > failed ? ` ${skipped - failed} übersprungen (Duplikat oder Limit).` : ""}`);
  });
  const close = () => { setConfirm(false); setObservation(null); setSelected(null); };
  const photo = selected === null ? null : photos[selected];

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <Page>
        <BrandHeader eyebrow="NUR AUF DIESEM GERÄT" title="Galerie" />
        <ScrollView contentContainerStyle={styles.content}>
          <Text style={styles.copy}>Wähle mehrere Bilder gleichzeitig. Die Galerie speichert verkleinerte Kopien, lädt nichts hoch und ändert deine Originale nicht.</Text>
          <FloraButton label={busy ? "Bilder werden verarbeitet …" : "Fotos hinzufügen"} icon="photo-library"
            disabled={!ready || busy || photos.length >= GALLERY_LIMIT} onPress={() => void importPhotos()} />
          <Text style={styles.copy} accessibilityLiveRegion="polite">{message || (ready ? `${photos.length} / ${GALLERY_LIMIT} Fotos` : "Galerie wird geladen …")}</Text>
          <View style={styles.grid}>
            {photos.map((item, index) => (
              <Pressable key={index} style={styles.tile} accessibilityRole="button"
                accessibilityLabel={`Foto ${index + 1} öffnen`} onPress={() => {setObservation(null); setSelected(index);}}>
                <Image source={{ uri: imageUri(item) }} style={styles.thumb} resizeMode="cover" />
              </Pressable>
            ))}
          </View>
        </ScrollView>
        <Modal visible={Boolean(photo)} animationType="fade" onRequestClose={close}>
          <SafeAreaView style={[styles.safe, styles.detail]}>
            {photo ? <Image source={{ uri: imageUri(photo) }} style={styles.preview} resizeMode="contain" /> : null}
            {photo && !confirm ? <FloraButton label="Foto lokal prüfen" icon="visibility" tone="outline" disabled={busy}
              onPress={() => { try { setObservation(decodeLocalJpegObservation(photo.jpeg)); setMessage(""); } catch { setObservation(null); setMessage("Dieses gespeicherte Foto konnte nicht lokal gelesen werden."); } }} /> : null}
            {observation && !confirm ? <ScrollView style={{maxHeight:190}} contentContainerStyle={{gap:6}}>
              <Text style={styles.copy}>Lokale Bildbeobachtung · kein Upload, keine Diagnose.</Text>
              {observation.quality === "usable" ? <Text style={styles.copy}>Bildanteile: Grün {observation.greenPercent}% · Gelb {observation.yellowPercent}% · Braun {observation.brownPercent}%</Text> : <Text style={styles.copy}>Keine belastbaren Farbanteile.</Text>}
              {observation.findings.map(finding => <Text style={styles.copy} key={finding}>{finding}</Text>)}
              {observation.nextSteps.map(step => <Text style={styles.copy} key={step}>{step}</Text>)}
            </ScrollView> : null}
            {confirm ? <Text style={styles.copy}>Nur die lokale Kopie aus der Galerie entfernen?</Text> : null}
            {message ? <Text style={styles.copy} accessibilityLiveRegion="polite">{message}</Text> : null}
            <FloraButton label={confirm ? "Kopie endgültig entfernen" : "Kopie entfernen"} tone="danger" disabled={busy}
              onPress={() => {
                if (!confirm) { setConfirm(true); return; }
                void run(async () => { await persist(photos.filter((_, index) => index !== selected)); close(); });
              }} />
            <FloraButton label="Schließen" tone="outline" disabled={busy} onPress={close} />
          </SafeAreaView>
        </Modal>
      </Page>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Flora.bg },
  content: { gap: 12, padding: 18 },
  copy: { color: Flora.muted, lineHeight: 21, fontSize: 14 },
  grid: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", rowGap: 10 },
  tile: { width: "48%", aspectRatio: 1, borderRadius: 12, overflow: "hidden", backgroundColor: Flora.surface },
  thumb: { width: "100%", height: "100%" },
  detail: { padding: 18, gap: 10 },
  preview: { flex: 1, width: "100%" },
});
