import React, { useState } from "react";
import { Platform, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { OrganizationButton } from "../../src/components/organization/OrganizationUI";
import { initDb } from "../../src/storage/db";
import { setMediaHideSensitive } from "../../src/storage/mediaPreferencesRepo";
import { ensureMetadataStateWithDb, updateMediaMetadata } from "../../src/storage/mediaMetadataRepo";
import { rowToSavedTitle } from "../../src/storage/savedTitleRows";
import { localCivilDay } from "../../src/core/granularCoverage";
import { useAppTheme } from "../../src/theme/AppThemeProvider";

async function prepare() {
  const db = await initDb();
  const now = Date.now();
  const today = localCivilDay(new Date(now));
  await db.withTransactionAsync(async () => {
    const items = [
      ["film", "Horizonte de cristal", "audiovisual", null, "movie", "done"],
      ["series", "Estación lunar", "audiovisual", null, "tv", "watching"],
      ["comic", "Jardín nocturno", "comic", "manga", null, "watching"],
      ["anime", "Archivo reservado", "audiovisual", "anime", "tv", "done"],
      ["old", "Ruta de niebla", "audiovisual", null, "movie", "done"],
    ] as const;
    for (const [id, title, medium, family, format, status] of items) {
      await db.runAsync(`INSERT OR IGNORE INTO saved_titles(id,title,medium,content_family,primary_format,status,tags_json,genres_json,created_at,updated_at)
        VALUES(?,?,?,?,?,?,'[]','[]',?,?)`, id, title, medium, family, format, status, now, now);
      if (id === "anime") await db.runAsync("INSERT OR IGNORE INTO media_provider_references VALUES('kitsu','anime','903','anime')");
      const saved = await db.getFirstAsync<Record<string, unknown>>("SELECT * FROM saved_titles WHERE id=?", id);
      if (saved) await ensureMetadataStateWithDb(db, rowToSavedTitle(saved));
    }
    await db.runAsync("INSERT OR IGNORE INTO personal_title_completion VALUES('film',?,1),('anime',?,1)", today, today);
    for (let index = 1; index <= 35; index++) {
      const id = `10000000-0000-0000-0000-${String(index).padStart(12, "0")}`;
      const chapter = index === 2;
      const owner = chapter ? "comic" : "series";
      const position = chapter ? { mode: "chapter", chapter: "4" } : { mode: "episode", episode: index };
      await db.runAsync(`INSERT OR IGNORE INTO granular_units VALUES(?,?,NULL,?,NULL,?,0,?,'000000',?)`,
        id, owner, JSON.stringify(position), chapter ? 2 : 0, index, Number(chapter));
      await db.runAsync("INSERT OR IGNORE INTO granular_decisions VALUES(?,?,1,?,?,1)", owner, id, index === 35 ? null : today, now);
    }
  });
  await updateMediaMetadata("anime", { version: 1, provenance: {
    reference: { provider: "kitsu", resourceNamespace: "anime", externalId: "903" },
    normalizerVersion: 1, fetchedAt: now, checkedAt: now, sourceUpdatedAt: null,
  }, fields: { sensitive: true, canonicalTitle: "Archivo reservado" } }, now);
  await setMediaHideSensitive(true);
}

export default function ConsumptionReview() {
  const { theme, setScheme } = useAppTheme();
  const router = useRouter();
  const [error, setError] = useState("");
  if (!__DEV__ || Platform.OS !== "web" || process.env.EXPO_PUBLIC_CONSUMPTION_TEST !== "1") return <Text>No disponible</Text>;
  const open = (scheme: "light" | "dark") => void setScheme(scheme).then(prepare)
    .then(() => router.replace("/(tabs)/actividad")).catch(error => setError(String(error)));
  return <View style={{ flex: 1, padding: 24, gap: 12, backgroundColor: theme.global.background }}>
    <OrganizationButton label="Preparar consumo TEST oscuro" onPress={() => open("dark")} />
    <OrganizationButton label="Preparar consumo TEST claro" onPress={() => open("light")} />
    <Text style={{ color: theme.global.textPrimary }}>{error}</Text>
  </View>;
}
