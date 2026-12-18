import { useState } from "react";
import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { BrandHeader, ChoiceChip, Flora, Page, SectionTitle, StatusBadge, Surface } from "@/components/flora-ui";

type CommunitySection = "start" | "news" | "forum";

const NEWS = [
  {
    tag: "AMTLICHE GRUNDLAGE",
    date: "Bundesgesundheitsministerium",
    title: "FAQ zum Cannabisgesetz",
    summary: "Die offizielle FAQ erklärt unter anderem Regeln für Anbauvereinigungen und Jugendschutz.",
    source: "BMG · offizielle Quelle",
    url: "https://www.bundesgesundheitsministerium.de/en/themen/cannabis/faq-cannabis-act",
  },
  {
    tag: "NRW · HINTERGRUND",
    date: "Stand: 7. Oktober 2026",
    title: "KCanG im Überblick",
    summary: "Ein verständlicher Überblick einer Dortmunder Anbauvereinigung; die Seite verlinkt für jede Vorschrift den Gesetzestext.",
    source: "CSC Dortmund · nicht amtlich",
    url: "https://csc.do/en/laws/",
  },
];

const SAMPLE_THREADS = [
  { topic: "Erste Woche", title: "Woran erkenne ich, ob mein Foto scharf genug ist?", replies: 8, label: "ANFÄNGERFRAGE" },
  { topic: "Pflanzenjournal", title: "Welche Beobachtungen notiert ihr bei jedem Scan?", replies: 5, label: "AUSTAUSCH" },
  { topic: "NRW & Regeln", title: "Welche offiziellen Stellen veröffentlicht ihr Updates?", replies: 3, label: "QUELLEN" },
];

export default function CommunityScreen() {
  const [section, setSection] = useState<CommunitySection>("start");
  return (
    <Page>
      <BrandHeader eyebrow="LERNEN · NRW · AUSTAUSCH" title="Grow-Kreis" />
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <Text style={styles.headline}>Gut anfangen. Ruhig weiterlernen.</Text>
        <Text style={styles.subheadline}>Einfache Erklärungen, belegte Quellen und ein respektvoller Austausch.</Text>
        <View style={styles.tabs}>
          <ChoiceChip label="Start" selected={section === "start"} onPress={() => setSection("start")} />
          <ChoiceChip label="News NRW" selected={section === "news"} onPress={() => setSection("news")} />
          <ChoiceChip label="Forum" selected={section === "forum"} onPress={() => setSection("forum")} />
        </View>

        {section === "start" ? <BeginnerPath onOpenNews={() => setSection("news")} /> : null}
        {section === "news" ? <NewsFeed /> : null}
        {section === "forum" ? <ForumPreview /> : null}
        <Text style={styles.footer}>Pflanzenhinweise sind keine Rechtsberatung. Für verbindliche Regeln immer die amtliche Gesetzesfassung prüfen.</Text>
      </ScrollView>
    </Page>
  );
}

function BeginnerPath({ onOpenNews }: { onOpenNews: () => void }) {
  return (
    <>
      <View style={styles.featureCard}>
        <View style={styles.featureIcon}><MaterialIcons name="school" size={20} color={Flora.green} /></View>
        <View style={{ flex: 1 }}>
          <Text style={styles.cardKicker}>DEIN EINSTIEG</Text>
          <Text style={styles.cardTitle}>Erst beobachten, dann entscheiden.</Text>
          <Text style={styles.cardBody}>Ein scharfes Foto bei gleichmäßigem Licht hilft mehr als viele Vermutungen. Bei Unsicherheit empfiehlt FloraScan zu warten und neu aufzunehmen.</Text>
        </View>
      </View>
      <SectionTitle title="In drei kleinen Schritten" caption="Kein Vorwissen nötig" />
      {[
        { n: "01", icon: "photo-camera", title: "Bilder richtig aufnehmen", body: "Gesamtpflanze, Knoten und Blattdetail. Möglichst gleiche Perspektive für spätere Vergleiche." },
        { n: "02", icon: "menu-book", title: "Wörter verstehen", body: "Stadium, Medium und sichtbare Hinweise werden vor der Empfehlung einfach erklärt." },
        { n: "03", icon: "history", title: "Verlauf statt Einzelbild", body: "Im Journal festhalten, was sich verändert hat. Immer nur eine Beobachtung auf einmal ergänzen." },
      ].map((item) => (
        <Surface key={item.n} style={styles.lessonCard}>
          <View style={styles.lessonNo}><Text style={styles.lessonNoText}>{item.n}</Text></View>
          <View style={{ flex: 1 }}>
            <View style={styles.lessonTitleRow}><MaterialIcons name={item.icon as keyof typeof MaterialIcons.glyphMap} size={17} color={Flora.green} /><Text style={styles.lessonTitle}>{item.title}</Text></View>
            <Text style={styles.lessonBody}>{item.body}</Text>
          </View>
        </Surface>
      ))}
      <Pressable onPress={onOpenNews} style={styles.sourceLink} accessibilityRole="button">
        <MaterialIcons name="gavel" size={17} color={Flora.amber} />
        <Text style={styles.sourceLinkText}>Amtliche Rechtsgrundlagen ansehen</Text>
        <MaterialIcons name="arrow-forward" size={17} color={Flora.amber} />
      </Pressable>
    </>
  );
}

function NewsFeed() {
  return (
    <>
      <View style={styles.newsNotice}>
        <MaterialIcons name="verified" size={17} color={Flora.green} />
        <Text style={styles.newsNoticeText}>Quellen sind datiert und verlinkt. Gesetzesänderungen werden nicht aus Community-Beiträgen abgeleitet.</Text>
      </View>
      <SectionTitle title="NRW & Recht" caption="Quellen zum Nachlesen" />
      {NEWS.map((item) => (
        <Pressable key={item.url} onPress={() => void Linking.openURL(item.url)} accessibilityRole="link">
          <Surface style={styles.newsCard}>
            <View style={styles.newsTop}><StatusBadge label={item.tag} tone={item.source.includes("amtliche") ? "green" : "amber"} /><MaterialIcons name="open-in-new" size={17} color={Flora.muted} /></View>
            <Text style={styles.newsTitle}>{item.title}</Text>
            <Text style={styles.newsBody}>{item.summary}</Text>
            <View style={styles.newsSource}><Text style={styles.newsSourceText}>{item.source}</Text><Text style={styles.newsDate}>{item.date}</Text></View>
          </Surface>
        </Pressable>
      ))}
      <Text style={styles.sectionFootnote}>Derzeit verlinkt FloraScan verifizierte Quellen, statt einen nicht aktualisierten Live-News-Feed vorzutäuschen.</Text>
    </>
  );
}

function ForumPreview() {
  return (
    <>
      <View style={styles.forumBanner}>
        <MaterialIcons name="forum" size={18} color={Flora.amber} />
        <View style={{ flex: 1 }}>
          <Text style={styles.forumBannerTitle}>Forum-Vorschau</Text>
          <Text style={styles.forumBannerCopy}>Diese Beiträge sind Beispieldaten. Sie werden nicht veröffentlicht und sind kein echter Austausch zwischen Nutzer:innen.</Text>
        </View>
      </View>
      <SectionTitle title="Gespräche für Einsteiger:innen" caption="Beispielthemen" />
      {SAMPLE_THREADS.map((thread) => (
        <Surface key={thread.title} style={styles.threadCard}>
          <View style={styles.threadTop}><StatusBadge label={thread.label} tone="neutral" /><Text style={styles.threadTopic}>{thread.topic}</Text></View>
          <Text style={styles.threadTitle}>{thread.title}</Text>
          <View style={styles.threadFooter}><MaterialIcons name="chat-bubble-outline" size={14} color={Flora.muted} /><Text style={styles.threadReplies}>{thread.replies} Beispielantworten</Text></View>
        </Surface>
      ))}
      <View style={styles.moderationNote}>
        <MaterialIcons name="shield" size={17} color={Flora.green} />
        <Text style={styles.moderationText}>Vor dem Live-Start braucht das Forum Konten, Melden/Blockieren und Moderation. Keine Kauf-/Verkaufsangebote oder Weitergabe von Standortdaten.</Text>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 20, paddingBottom: 38 },
  headline: { color: Flora.text, fontSize: 22, fontWeight: "800", letterSpacing: -0.5 },
  subheadline: { color: Flora.muted, fontSize: 12, lineHeight: 18, marginTop: 6 },
  tabs: { flexDirection: "row", gap: 7, marginVertical: 18, flexWrap: "wrap" },
  featureCard: { flexDirection: "row", gap: 12, padding: 16, marginBottom: 22, borderRadius: 17, backgroundColor: "#0D1A15", borderColor: "#24503B", borderWidth: 1 },
  featureIcon: { width: 40, height: 40, borderRadius: 13, backgroundColor: "#123327", alignItems: "center", justifyContent: "center" },
  cardKicker: { color: Flora.green, fontSize: 9, fontWeight: "900", letterSpacing: 1.2 },
  cardTitle: { color: Flora.text, fontSize: 15, fontWeight: "800", marginTop: 5 },
  cardBody: { color: "#B6C7BE", fontSize: 11, lineHeight: 17, marginTop: 6 },
  lessonCard: { flexDirection: "row", gap: 12, marginBottom: 9, padding: 13 },
  lessonNo: { width: 33, height: 33, borderRadius: 11, backgroundColor: "#101A20", alignItems: "center", justifyContent: "center" },
  lessonNoText: { color: Flora.green, fontSize: 10, fontWeight: "900" },
  lessonTitleRow: { flexDirection: "row", gap: 7, alignItems: "center" },
  lessonTitle: { color: Flora.text, fontSize: 12, fontWeight: "800" },
  lessonBody: { color: Flora.muted, fontSize: 11, lineHeight: 16, marginTop: 5 },
  sourceLink: { minHeight: 48, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, borderWidth: 1, borderColor: "#55431F", backgroundColor: "#17140E", borderRadius: 14, marginTop: 8 },
  sourceLinkText: { color: Flora.amber, fontSize: 11, fontWeight: "800" },
  newsNotice: { flexDirection: "row", alignItems: "flex-start", gap: 9, backgroundColor: "#0C1713", borderRadius: 12, padding: 12, marginBottom: 18 },
  newsNoticeText: { flex: 1, color: "#B7C7BD", fontSize: 11, lineHeight: 16 },
  newsCard: { marginBottom: 10 },
  newsTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  newsTitle: { color: Flora.text, fontSize: 15, fontWeight: "800", marginTop: 13 },
  newsBody: { color: Flora.muted, fontSize: 12, lineHeight: 18, marginTop: 6 },
  newsSource: { flexDirection: "row", flexWrap: "wrap", gap: 8, justifyContent: "space-between", marginTop: 12, paddingTop: 10, borderTopWidth: 1, borderTopColor: Flora.line },
  newsSourceText: { color: Flora.green, fontSize: 10, fontWeight: "700" },
  newsDate: { color: Flora.dim, fontSize: 10 },
  sectionFootnote: { color: Flora.dim, fontSize: 10, lineHeight: 15, marginTop: 6 },
  forumBanner: { flexDirection: "row", alignItems: "flex-start", gap: 9, backgroundColor: "#211A10", borderWidth: 1, borderColor: "#59451D", borderRadius: 13, padding: 12, marginBottom: 18 },
  forumBannerTitle: { color: Flora.amber, fontSize: 12, fontWeight: "800" },
  forumBannerCopy: { color: "#D4C4A6", fontSize: 11, lineHeight: 16, marginTop: 4 },
  threadCard: { marginBottom: 9, padding: 14 },
  threadTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  threadTopic: { color: Flora.dim, fontSize: 10 },
  threadTitle: { color: Flora.text, fontSize: 13, fontWeight: "700", lineHeight: 19, marginTop: 10 },
  threadFooter: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 12 },
  threadReplies: { color: Flora.muted, fontSize: 10 },
  moderationNote: { flexDirection: "row", alignItems: "flex-start", gap: 8, marginTop: 8, padding: 12, borderRadius: 12, backgroundColor: "#0C1713" },
  moderationText: { flex: 1, color: "#B7C7BD", fontSize: 10, lineHeight: 15 },
  footer: { color: Flora.dim, fontSize: 9, lineHeight: 14, textAlign: "center", marginTop: 22 },
});
