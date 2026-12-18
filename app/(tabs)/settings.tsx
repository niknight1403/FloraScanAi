import { checkServerHealth } from "@/lib/server-health";
import { useEffect, useState } from "react";
import { ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { BrandHeader, ChoiceChip, Flora, FloraButton, Page, SectionTitle, StatusBadge, Surface } from "@/components/flora-ui";
import { DEFAULT_ANALYSIS_SETTINGS, type AnalysisSettings } from "@/lib/plant-analysis-api";
import { loadAnalysisSettings, saveAnalysisSettings } from "@/lib/app-settings";

const PROVIDERS: { id: AnalysisSettings["provider"]; label: string; model: string }[] = [
  { id: "server", label: "Serverstandard", model: "" },
  { id: "local", label: "Lokal am Server", model: "" },
  { id: "openai", label: "OpenAI Vision", model: "gpt-4o-mini" },
  { id: "gemini", label: "Gemini Vision", model: "gemini-2.5-flash" },
  { id: "openrouter", label: "OpenRouter", model: "google/gemini-2.5-flash" },
];

export default function SettingsScreen() {
  const [settings, setSettings] = useState<AnalysisSettings>(DEFAULT_ANALYSIS_SETTINGS);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");

  const [checking, setChecking] = useState(false);
  const [health, setHealth] = useState<{ endpoint: string; ok: boolean } | null>(null);
  const reachable = health?.endpoint === settings.apiEndpoint ? health.ok : undefined;
  const serverControlsModel = settings.provider === "local" || settings.provider === "server";

  const check = async () => {
    const endpoint = settings.apiEndpoint;
    setChecking(true);
    setHealth(null);
    try {
      await checkServerHealth(endpoint);
      setHealth({ endpoint, ok: true });
    } catch {
      setHealth({ endpoint, ok: false });
    } finally {
      setChecking(false);
    }
  };

  useEffect(() => {
    void loadAnalysisSettings().then(setSettings).catch(() => setError("Einstellungen konnten nicht geladen werden."));
  }, []);

  const updateProvider = (provider: AnalysisSettings["provider"]) => {
    const info = PROVIDERS.find((item) => item.id === provider)!;
    setSettings((current) => ({ ...current, provider, model: info.model }));
    setSaved(false);
  };

  const save = async () => {
    try {
      await saveAnalysisSettings(settings);
      setSaved(true);
      setError("");
    } catch {
      setSaved(false);
      setError("Einstellungen konnten nicht gespeichert werden. Prüfe die Server-URL (HTTPS, ohne Zugangsdaten oder Query) und den lokalen Speicher.");
    }
  };

  return (
    <Page>
      <BrandHeader eyebrow="SCAN-KONFIGURATION" title="Einstellungen" />
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <View style={styles.intro}>
          <Text style={styles.heading}>Dein Setup.</Text>
          <Text style={styles.subheading}>Verbindung und Vision-Modell für deine Scans.</Text>
          <Text style={styles.subheading}>Android per USB: http://127.0.0.1:3000 nur nach Start des FloraScan-USB-Setups. Für einen entfernten Server die bestätigte HTTPS-Adresse eingeben.</Text>
        </View>

        <Surface style={styles.statusCard}>
          <View style={styles.statusIcon}><MaterialIcons name="hub" size={20} color={reachable ? Flora.green : Flora.amber} /></View>
          <View style={{ flex: 1 }}>
            <Text style={styles.statusTitle}>{reachable ? "Server erreichbar" : reachable === false ? "Serverprüfung fehlgeschlagen" : "Verbindung ungeprüft"}</Text>
            <Text style={styles.statusCopy}>{reachable === false ? "Prüfe die Adresse. Für deinen eigenen Rechner brauchst du eine geschützte HTTPS-Adresse oder die lokale USB-Weiterleitung." : "Der Verbindungstest sendet keine Fotos. Erst ein echter Scan prüft das Bildmodell."}</Text>
          </View>
          <StatusBadge label={checking ? "…" : "API"} tone={reachable ? "green" : "neutral"} />
        </Surface>

        <View style={styles.section}>
          <SectionTitle title="API-Endpunkt" caption="Adresse des FloraScan-Servers, der die Fotos sicher verarbeitet." />
          <Surface style={styles.fieldCard}>
            <Text style={styles.fieldLabel}>SERVER-URL</Text>
            <TextInput
              value={settings.apiEndpoint}
              onChangeText={(value) => { setSettings((current) => ({ ...current, apiEndpoint: value })); setHealth(null); setSaved(false); }}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="url"
              placeholder="https://dein-server.example"
              placeholderTextColor={Flora.dim}
              style={styles.input}
            />
            <Text style={styles.hint}>Gib die Basisadresse ohne /api/analyze-plant ein.</Text>
            <FloraButton label={checking ? "Prüfe Server…" : "Verbindung prüfen"} icon="wifi" disabled={checking} onPress={() => void check()} />
          </Surface>
        </View>

        <View style={styles.section}>
          <SectionTitle title="Vision-Provider" caption="Der Schlüssel bleibt auf dem Server — nie in dieser App." />
          <View style={styles.providerList}>
            {PROVIDERS.map((provider) => {
              const selected = settings.provider === provider.id;
              return (
                <ChoiceChip key={provider.id} label={provider.label} selected={selected} onPress={() => updateProvider(provider.id)} />
              );
            })}
          </View>
          <Surface style={[styles.fieldCard, { marginTop: 12 }]}>
            <Text style={styles.fieldLabel}>MODELL-ID</Text>
            <TextInput
              value={serverControlsModel ? "Serverkonfiguration" : settings.model}
              onChangeText={(value) => { setSettings((current) => ({ ...current, model: value })); setSaved(false); }}
              autoCapitalize="none"
              autoCorrect={false}
              placeholder={PROVIDERS.find((item) => item.id === settings.provider)?.model}
              placeholderTextColor={Flora.dim}
              style={styles.input}
              editable={!serverControlsModel}
            />
            <Text style={styles.hint}>{serverControlsModel ? "Das Bildmodell wird am Server festgelegt." : "Nur eine Modell-ID eingeben, die für den Server-Key freigeschaltet ist."}</Text>
          </Surface>
        </View>

        <View style={styles.secretCallout}>
          <MaterialIcons name="lock-outline" size={18} color={Flora.green} />
          <View style={{ flex: 1 }}>
            <Text style={styles.secretTitle}>Schlüssel gehören ins Backend</Text>
            <Text style={styles.secretCopy}>Lokale Modelle laufen auf deinem Server. Cloud-Anbieter benötigen dort einen API-Schlüssel. FloraScan speichert keine API-Keys auf dem Gerät.</Text>
          </View>
        </View>

        {error ? <Text style={styles.error} accessibilityRole="alert">{error}</Text> : null}
        <FloraButton label={saved ? "Einstellungen gespeichert" : "Einstellungen speichern"} icon={saved ? "check-circle" : "save"} onPress={() => void save()} />
        <View style={styles.aboutCard}>
          <Text style={styles.aboutTitle}>Über FloraScan AI</Text>
          <Text style={styles.aboutCopy}>Bildhinweise sind probabilistisch, ersetzen keine medizinische Beratung und sollten nur im Rahmen örtlicher Gesetze genutzt werden.</Text>
          <Text style={styles.version}>FLORASCAN · LOKALES JOURNAL · EXPO</Text>
        </View>
      </ScrollView>
    </Page>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 20, paddingBottom: 36 },
  intro: { marginBottom: 19 },
  heading: { color: Flora.text, fontSize: 24, fontWeight: "800", letterSpacing: -0.7 },
  subheading: { color: Flora.muted, fontSize: 12, marginTop: 5 },
  statusCard: { flexDirection: "row", gap: 11, alignItems: "center", padding: 13 },
  statusIcon: { height: 39, width: 39, borderRadius: 13, backgroundColor: "#131A20", borderWidth: 1, borderColor: Flora.line, alignItems: "center", justifyContent: "center" },
  statusTitle: { color: Flora.text, fontSize: 12, fontWeight: "800" },
  statusCopy: { color: Flora.muted, fontSize: 10, lineHeight: 15, marginTop: 3 },
  section: { marginTop: 22 },
  fieldCard: { padding: 13 },
  fieldLabel: { color: Flora.dim, fontSize: 9, fontWeight: "900", letterSpacing: 1.3, marginBottom: 8 },
  input: { minHeight: 47, borderRadius: 12, borderWidth: 1, borderColor: Flora.line, backgroundColor: "#070C12", color: Flora.text, paddingHorizontal: 12, fontSize: 12 },
  error: { color: "#FFD0D0", fontSize: 12, lineHeight: 18, marginBottom: 12 },
  hint: { color: Flora.dim, fontSize: 10, lineHeight: 15, marginTop: 8 },
  providerList: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  secretCallout: { flexDirection: "row", gap: 10, padding: 14, borderRadius: 16, borderWidth: 1, borderColor: "#275640", backgroundColor: "#0C1713", marginVertical: 22 },
  secretTitle: { color: Flora.green, fontSize: 12, fontWeight: "800", marginBottom: 4 },
  secretCopy: { color: "#B7C7BD", fontSize: 11, lineHeight: 17 },
  aboutCard: { borderTopWidth: 1, borderTopColor: Flora.line, marginTop: 25, paddingTop: 18 },
  aboutTitle: { color: Flora.text, fontSize: 13, fontWeight: "800" },
  aboutCopy: { color: Flora.muted, fontSize: 11, lineHeight: 17, marginTop: 5 },
  version: { color: Flora.dim, fontSize: 8, fontWeight: "800", letterSpacing: 1.3, marginTop: 14 },
});
