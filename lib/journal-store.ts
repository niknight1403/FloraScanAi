import AsyncStorage from "@react-native-async-storage/async-storage";
import { Platform } from "react-native";
import * as SQLite from "expo-sqlite";
import { makeSafeFallback, normalizeStoredPlantAnalysis, type PlantAnalysis, type PlantContext } from "@shared/plant-analysis";
import { getDemoPlantAnalysis } from "@shared/plant-analysis-fixture";

export type CapturedAngle = {
  angle: "canopy" | "node" | "leaf";
  label: string;
  uri: string;
};

export type PlantRecord = {
  id: string;
  name: string;
  stage: "seedling" | "veg" | "flower";
  strainType: "auto" | "photo";
  createdAt: string;
  isDemo?: boolean;
};

export type ScanRecord = {
  id: string;
  plantId: string;
  createdAt: string;
  photos: CapturedAngle[];
  analysis: PlantAnalysis;
  context: PlantContext;
  completedActions: string[];
  isDemo?: boolean;
};

export type ScanWithPlant = ScanRecord & { plantName: string };
export type PlantDetail = { plant: PlantRecord; scans: ScanRecord[] };

type JournalData = { plants: PlantRecord[]; scans: ScanRecord[] };
const WEB_JOURNAL_KEY = "florascan.journal.v1";
const SCHEMA = `
  PRAGMA journal_mode = WAL;
  CREATE TABLE IF NOT EXISTS plants (
    id TEXT PRIMARY KEY NOT NULL,
    name TEXT NOT NULL,
    stage TEXT NOT NULL,
    strain_type TEXT NOT NULL,
    created_at TEXT NOT NULL,
    is_demo INTEGER NOT NULL DEFAULT 0
  );
  CREATE TABLE IF NOT EXISTS scans (
    id TEXT PRIMARY KEY NOT NULL,
    plant_id TEXT NOT NULL REFERENCES plants(id) ON DELETE CASCADE,
    created_at TEXT NOT NULL,
    photos_json TEXT NOT NULL,
    analysis_json TEXT NOT NULL,
    context_json TEXT NOT NULL,
    completed_actions_json TEXT NOT NULL DEFAULT '[]',
    is_demo INTEGER NOT NULL DEFAULT 0
  );
  CREATE INDEX IF NOT EXISTS scans_plant_date ON scans(plant_id, created_at DESC);
`;

let databasePromise: Promise<SQLite.SQLiteDatabase> | null = null;
let initPromise: Promise<void> | null = null;

function makeId(prefix: string) {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`;
}

function createSeed(): JournalData {
  const now = new Date();
  now.setDate(now.getDate() - 1);
  const plant: PlantRecord = {
    id: "demo-plant-luna",
    name: "Luna",
    stage: "veg",
    strainType: "photo",
    createdAt: now.toISOString(),
    isDemo: true,
  };
  const scan: ScanRecord = {
    id: "demo-scan-first-look",
    plantId: plant.id,
    createdAt: now.toISOString(),
    photos: [],
    analysis: getDemoPlantAnalysis(),
    context: { stage: "veg", medium: "soil", strain_type: "photo", week: 4 },
    completedActions: [],
    isDemo: true,
  };
  return { plants: [plant], scans: [scan] };
}

function readStoredAnalysis(value: unknown): PlantAnalysis {
  try {
    return normalizeStoredPlantAnalysis(value);
  } catch {
    return makeSafeFallback("Der gespeicherte Analyse-Eintrag ließ sich nicht sicher prüfen. Bitte nimm bei Bedarf einen neuen Scan auf.");
  }
}

function normalizeJournalData(value: unknown): JournalData {
  const data = value as JournalData;
  if (!data || !Array.isArray(data.plants) || !Array.isArray(data.scans)) {
    throw new Error("invalid_journal_data");
  }
  return {
    ...data,
    scans: data.scans.map((scan) => ({ ...scan, analysis: readStoredAnalysis(scan.analysis) })),
  };
}

async function getWebData(): Promise<JournalData> {
  const raw = await AsyncStorage.getItem(WEB_JOURNAL_KEY);
  if (!raw) {
    const seed = createSeed();
    await AsyncStorage.setItem(WEB_JOURNAL_KEY, JSON.stringify(seed));
    return seed;
  }
  try {
    return normalizeJournalData(JSON.parse(raw));
  } catch {
    const seed = createSeed();
    await AsyncStorage.setItem(WEB_JOURNAL_KEY, JSON.stringify(seed));
    return seed;
  }
}

async function setWebData(data: JournalData) {
  await AsyncStorage.setItem(WEB_JOURNAL_KEY, JSON.stringify(data));
}

async function getDatabase() {
  if (!databasePromise) databasePromise = SQLite.openDatabaseAsync("florascan.db");
  return databasePromise;
}

export async function initializeJournal() {
  if (!initPromise) {
    initPromise = (async () => {
      if (Platform.OS === "web") {
        await getWebData();
        return;
      }
      const db = await getDatabase();
      await db.execAsync(SCHEMA);
      const existing = await db.getFirstAsync<{ count: number }>("SELECT COUNT(*) AS count FROM plants");
      if (!existing?.count) {
        const seed = createSeed();
        const plant = seed.plants[0]!;
        const scan = seed.scans[0]!;
        await db.runAsync(
          "INSERT INTO plants (id, name, stage, strain_type, created_at, is_demo) VALUES (?, ?, ?, ?, ?, 1)",
          plant.id, plant.name, plant.stage, plant.strainType, plant.createdAt,
        );
        await db.runAsync(
          "INSERT INTO scans (id, plant_id, created_at, photos_json, analysis_json, context_json, completed_actions_json, is_demo) VALUES (?, ?, ?, ?, ?, ?, ?, 1)",
          scan.id, scan.plantId, scan.createdAt, JSON.stringify(scan.photos), JSON.stringify(scan.analysis),
          JSON.stringify(scan.context), JSON.stringify(scan.completedActions),
        );
      }
    })();
  }
  return initPromise;
}

function rowToPlant(row: {
  id: string; name: string; stage: PlantRecord["stage"]; strain_type: PlantRecord["strainType"];
  created_at: string; is_demo: number;
}): PlantRecord {
  return { id: row.id, name: row.name, stage: row.stage, strainType: row.strain_type, createdAt: row.created_at, isDemo: Boolean(row.is_demo) };
}

function rowToScan(row: {
  id: string; plant_id: string; created_at: string; photos_json: string; analysis_json: string;
  context_json: string; completed_actions_json: string; is_demo: number;
}): ScanRecord {
  return {
    id: row.id,
    plantId: row.plant_id,
    createdAt: row.created_at,
    photos: JSON.parse(row.photos_json) as CapturedAngle[],
    analysis: readStoredAnalysis(JSON.parse(row.analysis_json)),
    context: JSON.parse(row.context_json) as PlantContext,
    completedActions: JSON.parse(row.completed_actions_json) as string[],
    isDemo: Boolean(row.is_demo),
  };
}

export async function listPlants(): Promise<PlantRecord[]> {
  await initializeJournal();
  if (Platform.OS === "web") return (await getWebData()).plants.sort((a, b) => a.name.localeCompare(b.name));
  const db = await getDatabase();
  const rows = await db.getAllAsync<{ id: string; name: string; stage: PlantRecord["stage"]; strain_type: PlantRecord["strainType"]; created_at: string; is_demo: number }>(
    "SELECT * FROM plants ORDER BY is_demo DESC, name COLLATE NOCASE",
  );
  return rows.map(rowToPlant);
}

export async function createPlant(name: string, stage: PlantRecord["stage"] = "veg") {
  await initializeJournal();
  const trimmedName = name.trim().slice(0, 60);
  if (!trimmedName) throw new Error("Gib einen Pflanzennamen ein.");
  const plant: PlantRecord = {
    id: makeId("plant"), name: trimmedName, stage, strainType: "photo", createdAt: new Date().toISOString(),
  };
  if (Platform.OS === "web") {
    const data = await getWebData();
    await setWebData({ ...data, plants: [...data.plants, plant] });
  } else {
    const db = await getDatabase();
    await db.runAsync(
      "INSERT INTO plants (id, name, stage, strain_type, created_at, is_demo) VALUES (?, ?, ?, ?, ?, 0)",
      plant.id, plant.name, plant.stage, plant.strainType, plant.createdAt,
    );
  }
  return plant;
}

export async function saveScan(
  plantId: string,
  photos: CapturedAngle[],
  analysis: PlantAnalysis,
  context: PlantContext,
): Promise<ScanRecord> {
  await initializeJournal();
  const scan: ScanRecord = {
    id: makeId("scan"), plantId, photos, analysis, context,
    createdAt: new Date().toISOString(), completedActions: [],
    isDemo: analysis.mode === "fixture",
  };
  if (Platform.OS === "web") {
    const data = await getWebData();
    await setWebData({ ...data, scans: [scan, ...data.scans] });
  } else {
    const db = await getDatabase();
    await db.runAsync(
      "INSERT INTO scans (id, plant_id, created_at, photos_json, analysis_json, context_json, completed_actions_json, is_demo) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
      scan.id, plantId, scan.createdAt, JSON.stringify(photos), JSON.stringify(analysis),
      JSON.stringify(context), "[]", scan.isDemo ? 1 : 0,
    );
  }
  return scan;
}

export async function listRecentScans(limit = 30): Promise<ScanWithPlant[]> {
  await initializeJournal();
  if (Platform.OS === "web") {
    const data = await getWebData();
    const names = new Map(data.plants.map((plant) => [plant.id, plant.name]));
    return data.scans
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, limit)
      .map((scan) => ({ ...scan, plantName: names.get(scan.plantId) ?? "Pflanze" }));
  }
  const db = await getDatabase();
  const rows = await db.getAllAsync<{
    id: string; plant_id: string; created_at: string; photos_json: string; analysis_json: string;
    context_json: string; completed_actions_json: string; is_demo: number; plant_name: string;
  }>(
    "SELECT scans.*, plants.name AS plant_name FROM scans JOIN plants ON plants.id = scans.plant_id ORDER BY scans.created_at DESC LIMIT ?",
    limit,
  );
  return rows.map((row) => ({ ...rowToScan(row), plantName: row.plant_name }));
}

export async function getPlantDetail(plantId: string): Promise<PlantDetail | null> {
  await initializeJournal();
  if (Platform.OS === "web") {
    const data = await getWebData();
    const plant = data.plants.find((item) => item.id === plantId);
    if (!plant) return null;
    return {
      plant,
      scans: data.scans.filter((scan) => scan.plantId === plantId).sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    };
  }
  const db = await getDatabase();
  const row = await db.getFirstAsync<{
    id: string; name: string; stage: PlantRecord["stage"]; strain_type: PlantRecord["strainType"];
    created_at: string; is_demo: number;
  }>("SELECT * FROM plants WHERE id = ?", plantId);
  if (!row) return null;
  const scanRows = await db.getAllAsync<{
    id: string; plant_id: string; created_at: string; photos_json: string; analysis_json: string;
    context_json: string; completed_actions_json: string; is_demo: number;
  }>("SELECT * FROM scans WHERE plant_id = ? ORDER BY created_at DESC", plantId);
  return { plant: rowToPlant(row), scans: scanRows.map(rowToScan) };
}

export async function setActionCompleted(scanId: string, actionId: string, completed: boolean) {
  await initializeJournal();
  if (Platform.OS === "web") {
    const data = await getWebData();
    const scans = data.scans.map((scan) => {
      if (scan.id !== scanId) return scan;
      const set = new Set(scan.completedActions);
      if (completed) set.add(actionId); else set.delete(actionId);
      return { ...scan, completedActions: [...set] };
    });
    await setWebData({ ...data, scans });
    return;
  }
  const db = await getDatabase();
  const row = await db.getFirstAsync<{ completed_actions_json: string }>(
    "SELECT completed_actions_json FROM scans WHERE id = ?", scanId,
  );
  if (!row) return;
  const set = new Set(JSON.parse(row.completed_actions_json) as string[]);
  if (completed) set.add(actionId); else set.delete(actionId);
  await db.runAsync("UPDATE scans SET completed_actions_json = ? WHERE id = ?", JSON.stringify([...set]), scanId);
}
