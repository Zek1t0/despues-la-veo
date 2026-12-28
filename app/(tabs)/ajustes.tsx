import { GranularImportReview } from "../../src/components/granular/GranularImportReview";
import { applyGranularConflict, type GranularImport } from "../../src/storage/granularBackup";
import React, { useCallback, useEffect, useRef, useState } from "react";

import { Alert, ActivityIndicator, Platform, Pressable, ScrollView, Text, View } from "react-native";

import { useFocusEffect } from "@react-navigation/native";
import { ProgressImportReview, type ProgressReviewReport } from "../../src/components/progress/ProgressImportReview";
import { exportProgressReport } from "../../src/components/progress/exportProgressReport";
import { applyProgressImportConflict } from "../../src/storage/personalProgressBackupImport";
import { router } from "expo-router";

import { File, Paths } from "expo-file-system";

import * as Sharing from "expo-sharing";

import * as DocumentPicker from "expo-document-picker";



import { parseLibraryBackup } from "../../src/core/libraryBackup";

import type { BackupValidationError } from "../../src/core/libraryBackupV1";

import { type BackupAppearanceImportOutcome } from "../../src/core/libraryBackupV4";

import { createLibraryBackupV14 } from "../../src/core/libraryBackupV14";

import { getLibraryBackupExportData } from "../../src/storage/libraryBackupExport";

import { mergeLibraryBackup } from "../../src/storage/savedTitlesRepo";

import { useAppTheme } from "../../src/theme/AppThemeProvider";

import type { DeferredAppearanceHandle } from "../../src/theme/appearanceCoordinator";

import { useTmdbCredential } from "../../src/providers/tmdb/credential/TmdbCredentialProvider";
import { androidPublicRelease } from "../../src/core/androidPublicRelease";

import {

  presentTmdbCredentialStatus,

  TMDB_SETTINGS_ROUTE,

} from "../../src/providers/tmdb/credential/tmdbCredentialUi";



const MAX_IMPORT_PROBLEM_DETAILS = 5;



type ImportProblemDetail = {

  reference: string;

  reason: string;

};



function invalidProblemDetail(error: BackupValidationError): ImportProblemDetail {

  const itemReference = error.index === undefined ? "Elemento" : `Elemento ${error.index + 1}`;

  const fieldReference = error.field ? `, campo ${error.field}` : "";

  return {

    reference: `${itemReference}${fieldReference}`,

    reason: error.message,

  };

}



function formatProblemDetails(label: string, details: ImportProblemDetail[]): string | null {

  if (details.length === 0) return null;



  const visible = details

    .slice(0, MAX_IMPORT_PROBLEM_DETAILS)

    .map((detail) => `- ${detail.reference}: ${detail.reason}`);

  const hiddenCount = details.length - visible.length;

  if (hiddenCount > 0) visible.push(`- Hay ${hiddenCount} elemento(s) más no mostrado(s).`);



  return `${label}:\n${visible.join("\n")}`;

}



function appearanceOutcomeCopy(outcome: BackupAppearanceImportOutcome): string {

  switch (outcome.status) {

    case "applied":

      return "Apariencia: se aplicó y guardó la incluida en el backup.";

    case "superseded":

      return "Apariencia: se conservó una elección más reciente realizada en este dispositivo.";

    case "absent":

      return "Apariencia: el backup no la incluía; se conservó la configuración local.";

    case "incompatible":

      return "Apariencia: la incluida no es compatible; los datos se importaron y se conservó la local.";

    case "persistence-failure":

      return "Apariencia: los datos se importaron, pero la apariencia del backup no pudo guardarse.";

  }

}



function uuid() {

  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {

    const r = (Math.random() * 16) | 0;

    const v = c === "x" ? r : (r & 0x3) | 0x8;

    return v.toString(16);

  });

}



async function readTextFromUri(uri: string): Promise<string> {

  return new File(uri).text();

}



function PrimaryButton({

  label,

  onPress,

  disabled,

}: {

  label: string;

  onPress: () => void;

  disabled?: boolean;

}) {

  const { theme } = useAppTheme();

  return (

    <Pressable

      accessibilityRole="button"

      accessibilityLabel={label}

      onPress={onPress}

      disabled={disabled}

      style={{

        padding: 14,

        borderRadius: 14,

        backgroundColor: disabled ? theme.semantic.disabledSurface : theme.global.surface,

        borderWidth: 1,

        borderColor: theme.global.border,

        alignItems: "center",

      }}

    >

      <Text style={{ color: disabled ? theme.semantic.disabledText : theme.global.textPrimary, fontWeight: "900" }}>{label}</Text>

    </Pressable>

  );

}



export default function SettingsScreen() {

  const {

    theme,

    backupAvailability,

    reserveDeferred,

    activateDeferred,

    discardDeferred,

  } = useAppTheme();

  const [busy, setBusy] = useState(false);

  const [lastMsg, setLastMsg] = useState<string | null>(null);

  const [tmdbRetrying, setTmdbRetrying] = useState(false);

  const { snapshot: tmdbSnapshot, retryInitialization } = useTmdbCredential();

  const tmdbStatus = presentTmdbCredentialStatus(tmdbSnapshot);



  const webFileInputRef = useRef<HTMLInputElement>(null);

  const tmdbRetryInFlightRef = useRef(false);

  const tmdbMountedRef = useRef(true);



  useEffect(() => {

    tmdbMountedRef.current = true;

    return () => {

      tmdbMountedRef.current = false;

    };

  }, []);



  const onRetryTmdb = async () => {

    if (tmdbRetryInFlightRef.current) return;

    tmdbRetryInFlightRef.current = true;

    setTmdbRetrying(true);

    try {

      await retryInitialization();

    } catch {

      // El snapshot vuelve a storage-error y presenta el estado seguro correspondiente.

    } finally {

      tmdbRetryInFlightRef.current = false;

      if (tmdbMountedRef.current) setTmdbRetrying(false);

    }

  };



  const [granularReport,setGranularReport]=useState<{importedAt:string;result:GranularImport}|null>(null);
  const [progressReport, setProgressReport] = useState<ProgressReviewReport | null>(null);
  const reportActive = useRef(false);
  useFocusEffect(useCallback(() => {
    reportActive.current = true;
    return () => { reportActive.current = false; setProgressReport(null); setGranularReport(null); };
  }, []));

  const onExport = async () => {

    try {

      setBusy(true);

      setLastMsg(null);



      const { items, pins, appearanceAvailability, preferences, activity, collections, collectionMemberships, recommendations, progress, granular, completionDecisions } =

        await getLibraryBackupExportData(backupAvailability);

      const payload = createLibraryBackupV14(items, pins, appearanceAvailability, undefined, { preferences, activity, collections, collectionMemberships, recommendations, progress, granular, completionDecisions });



      const json = JSON.stringify(payload, null, 2);

      const filename = `despues-la-veo-backup-${new Date().toISOString().replace(/[:.]/g, "-")}.json`;



      if (Platform.OS === "web") {

        const blob = new Blob([json], { type: "application/json" });

        const url = URL.createObjectURL(blob);

        const a = document.createElement("a");

        a.href = url;

        a.download = filename;

        document.body.appendChild(a);

        a.click();

        a.remove();

        URL.revokeObjectURL(url);

        setLastMsg(

          `Export v14 listo: ${items.length} títulos, ${pins.length} pins y ${collections.length} colecciones y ${recommendations.length} recomendaciones y ${progress.length} registros de progreso.` +

          (payload.appearance ? " Apariencia incluida." : " Apariencia omitida por no estar confirmada.")

        );

        return;

      }



      const file = new File(Paths.cache, filename);

      file.write(json);



      const shareAvailable = await Sharing.isAvailableAsync();

      if (!shareAvailable) {

        Alert.alert("Export", "Sharing no está disponible en este dispositivo.");

        return;

      }



      await Sharing.shareAsync(file.uri, {

        mimeType: "application/json",

        dialogTitle: "Exportar biblioteca",

        UTI: "public.json",

      });



      setLastMsg(

        `Export v14 listo: ${items.length} títulos, ${pins.length} pins y ${collections.length} colecciones y ${recommendations.length} recomendaciones y ${progress.length} registros de progreso.` +

        (payload.appearance ? " Apariencia incluida." : " Apariencia omitida por no estar confirmada.")

      );

    } catch (e: any) {

      Alert.alert("Error exportando", e?.message ?? "Error desconocido");

    } finally {

      setBusy(false);

    }

  };



  const doImportFromText = async (text: string) => {

    setLastMsg(null);

    const validated = parseLibraryBackup(text);

    if (!validated.ok) {

      if (Platform.OS === "web") setLastMsg(validated.error.message);
      else Alert.alert("Import", validated.error.message);

      return;

    }



    const { payload } = validated;

    const totalCount = payload.items.length + payload.invalid.length;

    const invalidCount = payload.invalid.length;

    const msg = [

      `Versión: ${payload.version}`,

      `Total: ${totalCount}`,

      `Válidos: ${payload.items.length}`,

      `Inválidos: ${invalidCount}`,

      ...(payload.version !== 1

        ? [

            `Pins válidos: ${payload.pins.length}`,

            `Pins estructuralmente inválidos: ${payload.invalidPins.length}`,

          ]

        : ["Este backup v1 no contiene ni modifica pins por ausencia."]),

      ...(payload.version === 4 || payload.version === 5 || payload.version === 6 || payload.version === 7 || (payload.version === 8 || payload.version === 9 || payload.version === 10 || payload.version === 11 || payload.version === 12 || payload.version === 13 || payload.version === 14)

        ? [payload.appearance.status === "valid"

            ? "Apariencia: se aplicará después de completar el merge, salvo que elijas otra mientras tanto."

            : payload.appearance.status === "absent"

              ? "Apariencia: el backup no la incluye; se conservará la local."

              : "Apariencia: no es compatible; se conservará la local y los datos podrán importarse."]

        : ["Apariencia: este backup histórico no la modifica."]),

      "",

      "La importación hace merge: no borra datos locales ausentes. Puede recuperar colecciones o membresías eliminadas.",
        ...((payload.version === 9 || payload.version === 10 || payload.version === 11 || payload.version === 12 || payload.version === 13 || payload.version === 14) ? [`Colecciones válidas: ${payload.collections.length}. Membresías: ${payload.collectionMemberships.length}. Recomendaciones: ${payload.recommendations?.length ?? 0}.`] : []),

      "Sólo actualiza coincidencias del mismo medio cuando el backup es más reciente; conserva los cambios locales iguales o más recientes.",

      "El resultado puede ser parcial: algunos elementos pueden procesarse y otros omitirse o fallar.",

      "",

      ...((progressReport || granularReport) ? ["El informe temporal anterior será reemplazado. Exportalo antes si querés conservarlo."] : []),
      ...(payload.version === 10 || payload.version === 11 || payload.version === 12 || payload.version === 13 || payload.version === 14 ? [`Progreso: ${payload.progress.length} válidos, ${payload.progressIssues.length} inválidos. Ante diferencias se conserva LOCAL; no se elige por reloj ni número.`] : ["Este backup histórico no modifica el progreso local."]),
      "¿Continuar?",

    ].join("\n");



    const proceed = await new Promise<boolean>((resolve) => {

      if (Platform.OS === "web") {

        resolve(window.confirm(msg));

      } else {

        Alert.alert("Confirmar importación", msg, [

          { text: "Cancelar", style: "cancel", onPress: () => resolve(false) },

          { text: "Importar", style: "destructive", onPress: () => resolve(true) },

        ]);

      }

    });



    if (!proceed) return;



    let deferredHandle: DeferredAppearanceHandle | null = null;

    let appearanceOutcome: BackupAppearanceImportOutcome = payload.version === 4 || payload.version === 5 || payload.version === 6 || payload.version === 7 || (payload.version === 8 || payload.version === 9 || payload.version === 10 || payload.version === 11 || payload.version === 12 || payload.version === 13 || payload.version === 14)

      ? payload.appearance.status === "incompatible"

        ? { status: "incompatible", reason: payload.appearance.reason }

        : { status: "absent" }

      : { status: "absent" };

    if ((payload.version === 4 || payload.version === 5 || payload.version === 6 || payload.version === 7 || (payload.version === 8 || payload.version === 9 || payload.version === 10 || payload.version === 11 || payload.version === 12 || payload.version === 13 || payload.version === 14)) && payload.appearance.status === "valid") {

      deferredHandle = reserveDeferred(payload.appearance.preference);

    }



    setBusy(true);

    setLastMsg(null);



    try {

      const result = await mergeLibraryBackup(payload, uuid);
      if (reportActive.current) {
        setProgressReport(result.progress ? { importedAt: new Date().toISOString(), result: result.progress } : null);
        setGranularReport(result.granular ? {importedAt:new Date().toISOString(),result:result.granular} : null);
      }

      if (deferredHandle) {

        const activation = await activateDeferred(deferredHandle);

        appearanceOutcome = activation.status === "discarded"

          ? { status: "superseded" }

          : activation;

      }

      const structurallyInvalidPins = payload.version !== 1

        ? payload.invalidPins.map((error) => ({

            reference: `Pin ${error.index + 1}`,

            reason: error.message,

          }))

        : [];

      const finalResult = {

        inserted: result.inserted,

        updated: result.updated,

        skipped: result.skipped,

        conflicts: result.conflicts,

        invalid: [...payload.invalid.map(invalidProblemDetail), ...(result.completionIssues ?? []), ...((payload.version === 8 || payload.version === 9 || payload.version === 10 || payload.version === 11 || payload.version === 12 || payload.version === 13 || payload.version === 14) ? [
          ...payload.preferenceIssues.map(reason => ({ reference: "Preferencias", reason })),
          ...payload.invalidActivity.map(reason => ({ reference: "Actividad", reason })),
          ...(result.activityIssues ?? []).map(reason => ({ reference: "Actividad", reason })),
        ] : [])],

        failed: result.failed,

        pinsInserted: result.pins.inserted,

        pinsPreserved: result.pins.preserved,

        pinsInvalid: [...structurallyInvalidPins, ...result.pins.invalid],

        pinsFailed: result.pins.failed,

      };

      const organizationCounts = result.organization ? [result.organization.collections, result.organization.memberships, result.organization.recommendations] : [];
      const persistedCount = (result.granular?.changedIds.length ?? 0) + (result.progress?.inserted ?? 0) + finalResult.inserted + finalResult.updated + finalResult.pinsInserted + organizationCounts.reduce((n, value) => n + value.inserted + value.updated, 0);

      const nonAppliedCount =

        (result.granular ? result.granular.conflicts.length + result.granular.issues.length : 0) +
        (result.progress ? result.progress.conflicts.length + result.progress.invalid.length + result.progress.failed.length : 0) +
        finalResult.skipped +

        finalResult.conflicts.length +

        finalResult.invalid.length +

        finalResult.failed.length +

        finalResult.pinsInvalid.length +

        finalResult.pinsFailed.length + organizationCounts.reduce((n, value) => n + value.issues.length, 0);

      let outcome: string;

      if (persistedCount > 0 && nonAppliedCount === 0) {

        outcome = "Importación completada.";

      } else if (persistedCount > 0 && nonAppliedCount > 0) {

        outcome =

          "Resultado parcial: se conservaron los cambios persistidos y se detallan los elementos no aplicados.";

      } else if (

        (finalResult.skipped > 0 || organizationCounts.some(value => value.preserved > 0)) &&

        finalResult.conflicts.length === 0 &&

        finalResult.invalid.length === 0 &&

        finalResult.failed.length === 0 && organizationCounts.every(value => !value.issues.length)

      ) {

        outcome =

          "No se realizaron cambios: todos los elementos fueron omitidos porque los datos locales eran iguales o más recientes.";

      } else if (nonAppliedCount > 0) {

        outcome = "No se aplicaron cambios. Revisá los resultados detallados.";

      } else {

        outcome = "El backup no contenía elementos para importar.";

      }

      if (result.granular?.conflicts.length) outcome = "Importación con conflictos de marcas pendientes: se conservaron tus decisiones locales.";
      else if (result.progress?.conflicts.length) outcome = "Importación con conflictos de progreso pendientes: se conservó la posición local.";

      const detailSections = [

        formatProblemDetails("Inválidos", finalResult.invalid),

        formatProblemDetails("Conflictos", finalResult.conflicts),

        formatProblemDetails("Fallidos", finalResult.failed),

        formatProblemDetails("Pins omitidos", finalResult.pinsInvalid),

        formatProblemDetails("Pins fallidos", finalResult.pinsFailed),

      ].filter((section): section is string => section !== null);

      const countLines = [
        ...(result.granular ? [`Marcas: ${result.granular.inserted} decisiones importadas, ${result.granular.preservedEqual} iguales, ${result.granular.conflicts.length} conflictos y ${result.granular.issues.length} omisiones.`] : []),
        ...(result.progress ? [`Progreso: ${result.progress.inserted} insertados, ${result.progress.preservedEqual} iguales conservados, ${result.progress.conflicts.length} conflictos, ${result.progress.invalid.length} inválidos y ${result.progress.failed.length} fallidos.`] : ["Progreso local: sin aportación del backup histórico."]),

        `Insertados: ${finalResult.inserted}`,

        `Actualizados: ${finalResult.updated}`,

        `Omitidos: ${finalResult.skipped}`,

        `Conflictos: ${finalResult.conflicts.length}`,

        `Inválidos: ${finalResult.invalid.length}`,

        `Fallidos: ${finalResult.failed.length}`,

        ...(payload.version !== 1

          ? [

              `Pins insertados: ${finalResult.pinsInserted}`,

              `Pins existentes conservados: ${finalResult.pinsPreserved}`,

              `Pins omitidos: ${finalResult.pinsInvalid.length}`,

              `Pins fallidos: ${finalResult.pinsFailed.length}`,

            ]

          : []),

      ];

      const finalMsg = [

        outcome,

        "",

        ...countLines,

        "",

        appearanceOutcomeCopy(appearanceOutcome),
          ...(result.organization ? [
            `Colecciones: ${result.organization.collections.inserted} nuevas, ${result.organization.collections.updated} actualizadas, ${result.organization.collections.preserved} conservadas.`,
            `Membresías: ${result.organization.memberships.inserted} nuevas, ${result.organization.memberships.updated} actualizadas, ${result.organization.memberships.preserved} conservadas.`,
            `Recomendaciones: ${result.organization.recommendations.inserted} nuevas, ${result.organization.recommendations.updated} actualizadas, ${result.organization.recommendations.preserved} conservadas, ${result.organization.recommendations.degraded} recuperadas como Pendientes.`,
            ...result.organization.collections.issues, ...result.organization.memberships.issues, ...result.organization.recommendations.issues,
          ] : []),

        ...(detailSections.length > 0 ? ["", ...detailSections] : []),

      ].join("\n");

      setLastMsg(finalMsg);

      if (Platform.OS !== "web") {

        const mobileSummary = [

          outcome,

          "",

          ...countLines,

          "",

          appearanceOutcomeCopy(appearanceOutcome),
          ...(result.organization ? [
            `Colecciones: ${result.organization.collections.inserted} nuevas, ${result.organization.collections.updated} actualizadas, ${result.organization.collections.preserved} conservadas.`,
            `Membresías: ${result.organization.memberships.inserted} nuevas, ${result.organization.memberships.updated} actualizadas, ${result.organization.memberships.preserved} conservadas.`,
            `Recomendaciones: ${result.organization.recommendations.inserted} nuevas, ${result.organization.recommendations.updated} actualizadas, ${result.organization.recommendations.preserved} conservadas, ${result.organization.recommendations.degraded} recuperadas como Pendientes.`,
            ...result.organization.collections.issues, ...result.organization.memberships.issues, ...result.organization.recommendations.issues,
          ] : []),

          "",

          "Los detalles están visibles en Ajustes.",

        ].join("\n");

        Alert.alert("Resultado de importación", mobileSummary);

      }

    } catch (e: any) {

      if (deferredHandle) discardDeferred(deferredHandle);
      if (Platform.OS === "web") setLastMsg(`Error importando: ${e?.message ?? "Error desconocido"}`);
      else Alert.alert("Error importando", e?.message ?? "Error desconocido");

    } finally {

      setBusy(false);

    }

  };



  const onImport = async () => {

    try {

      setLastMsg(null);



      if (Platform.OS === "web") {

        webFileInputRef.current?.click();

        return;

      }



      const res = await DocumentPicker.getDocumentAsync({

        type: ["application/json", "text/json", "text/plain"],

        copyToCacheDirectory: true,

        multiple: false,

      });



      if (res.canceled) return;



      const file = res.assets?.[0];

      if (!file?.uri) {

        Alert.alert("Import", "No se pudo leer el archivo.");

        return;

      }



      setBusy(true);

      const text = await readTextFromUri(file.uri);

      setBusy(false);



      await doImportFromText(text);

    } catch (e: any) {

      setBusy(false);

      Alert.alert("Error importando", e?.message ?? "Error desconocido");

    }

  };



  const onWebFilePicked = async (ev: React.ChangeEvent<HTMLInputElement>) => {

    const f = ev.target.files?.[0];

    ev.target.value = "";

    if (!f) return;



    const text = await f.text();

    await doImportFromText(text);

  };



  return (

    <ScrollView

      style={{ flex: 1, backgroundColor: theme.global.background }}

      contentContainerStyle={{ padding: 16, gap: 12 }}

      keyboardShouldPersistTaps="handled"

    >

      <Text style={{ fontSize: 22, fontWeight: "900", color: theme.global.textPrimary }}>Ajustes</Text>



      <PrimaryButton label="Actualización de metadata" onPress={() => router.push("/settings/metadata-refresh")} />
      <PrimaryButton label="Contenido sensible" onPress={() => router.push("/settings/sensitive-content")} />
      <PrimaryButton label="Idiomas de títulos" onPress={() => router.push("/settings/metadata-languages")} />

      <PrimaryButton

        label="Apariencia"

        onPress={() => router.push("/settings/appearance")}

      />



      {!androidPublicRelease && <View

        accessibilityLabel="Configuración de TMDB"

        style={{ padding: 16, gap: 10, borderRadius: 14, backgroundColor: theme.global.surface, borderWidth: 1, borderColor: theme.global.border }}

      >

        <Text style={{ color: theme.global.textPrimary, fontSize: 18, fontWeight: "900" }}>TMDB</Text>

        <Text accessibilityLiveRegion="polite" style={{ color: theme.global.textPrimary, fontWeight: "700" }}>

          Estado: {tmdbStatus.label}

        </Text>

        {!!tmdbStatus.detail && <Text style={{ color: theme.global.textSecondary }}>{tmdbStatus.detail}</Text>}

        {(tmdbSnapshot.status === "storage-error" || tmdbRetrying) && (

          <PrimaryButton

            label={tmdbRetrying ? "Reintentando..." : "Reintentar"}

            onPress={onRetryTmdb}

            disabled={tmdbRetrying}

          />

        )}

        {!!tmdbStatus.actionLabel && (

          <PrimaryButton

            label={tmdbStatus.actionLabel}

            onPress={() => router.push(TMDB_SETTINGS_ROUTE)}

          />

        )}

      </View>}



      <PrimaryButton label="Exportar biblioteca" onPress={onExport} disabled={busy} />

      <PrimaryButton label="Importar biblioteca" onPress={onImport} disabled={busy} />

      <PrimaryButton

        label="Acerca de / Créditos"

        onPress={() => router.push("/settings/about")}

      />



      {busy && (

        <View style={{ flexDirection: "row", gap: 10, alignItems: "center" }}>

          <ActivityIndicator color={theme.global.accent} />

          <Text style={{ color: theme.global.textSecondary }}>Procesando…</Text>

        </View>

      )}



      {granularReport && <GranularImportReview key={granularReport.importedAt} report={granularReport.result} apply={applyGranularConflict} exportReport={exportProgressReport} close={()=>setGranularReport(null)}/>}
      {progressReport && <ProgressImportReview key={progressReport.importedAt} report={progressReport} apply={applyProgressImportConflict} exportReport={exportProgressReport} close={() => setProgressReport(null)} />}

      {!!lastMsg && <Text style={{ color: theme.global.textSecondary }}>{lastMsg}</Text>}



      {Platform.OS === "web" && (

        <input

          ref={webFileInputRef}

          type="file"

          accept="application/json,.json"

          style={{ display: "none" }}

          onChange={onWebFilePicked}

        />

      )}



      <Text style={{ color: theme.global.textMuted, marginTop: 6 }}>

        Export genera un .json v14 versionado. Import acepta v1–v14 y hace MERGE: no borra títulos locales ausentes del

        backup y restaura relaciones mediante la identidad interna del archivo.

      </Text>

    </ScrollView>

  );

}
