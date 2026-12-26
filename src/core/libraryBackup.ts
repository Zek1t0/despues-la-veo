import { parseLibraryBackupV11, type ParsedLibraryBackupV11 } from "./libraryBackupV11";
import { parseLibraryBackupV12, type ParsedLibraryBackupV12 } from "./libraryBackupV12";
import { parseLibraryBackupV13, type ParsedLibraryBackupV13 } from "./libraryBackupV13";
import { parseLibraryBackupV14, type ParsedLibraryBackupV14 } from "./libraryBackupV14";
import { parseLibraryBackupV10, type ParsedLibraryBackupV10 } from "./libraryBackupV10";
import { parseLibraryBackupV9, type ParsedLibraryBackupV9 } from "./libraryBackupV9";
import { parseLibraryBackupV8, type ParsedLibraryBackupV8 } from "./libraryBackupV8";
import { parseLibraryBackupV7, type ParsedLibraryBackupV7 } from "./libraryBackupV7";
import {
  parseLibraryBackupV1,
  type BackupValidationError,
  type ParsedLibraryBackupV1,
} from "./libraryBackupV1";
import { parseLibraryBackupV2, type ParsedLibraryBackupV2 } from "./libraryBackupV2";
import { parseLibraryBackupV3, type ParsedLibraryBackupV3 } from "./libraryBackupV3";
import { parseLibraryBackupV4, type ParsedLibraryBackupV4 } from "./libraryBackupV4";
import { parseLibraryBackupV5, type ParsedLibraryBackupV5 } from "./libraryBackupV5";

import { parseLibraryBackupV6, type ParsedLibraryBackupV6 } from "./libraryBackupV6";

export type ParsedLibraryBackup =
  | ParsedLibraryBackupV1
  | ParsedLibraryBackupV2
  | ParsedLibraryBackupV3
  | ParsedLibraryBackupV4
  | ParsedLibraryBackupV5
  | ParsedLibraryBackupV6
  | ParsedLibraryBackupV7
  | ParsedLibraryBackupV8
  | ParsedLibraryBackupV9
  | ParsedLibraryBackupV10
  | ParsedLibraryBackupV11
  | ParsedLibraryBackupV12
  | ParsedLibraryBackupV13
  | ParsedLibraryBackupV14;
export type LibraryBackupParseResult =
  | { ok: true; payload: ParsedLibraryBackup }
  | { ok: false; error: BackupValidationError };

export function parseLibraryBackup(jsonText: string): LibraryBackupParseResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    return { ok: false, error: { field: "json", message: "El archivo no es JSON válido." } };
  }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    return { ok: false, error: { field: "root", message: "El JSON debe ser un objeto." } };
  }
  const version = (parsed as Record<string, unknown>).version;
  if (version === 12) return parseLibraryBackupV12(jsonText);
  if (version === 13) return parseLibraryBackupV13(jsonText);
  if (version === 14) return parseLibraryBackupV14(jsonText);
  if (version === 11) return parseLibraryBackupV11(jsonText);
  if (version === 10) return parseLibraryBackupV10(jsonText);
  if (version === 9) return parseLibraryBackupV9(jsonText);
  if (version === 8) return parseLibraryBackupV8(jsonText);
  if (version === 1) return parseLibraryBackupV1(jsonText);
  if (version === 2) return parseLibraryBackupV2(jsonText);
  if (version === 3) return parseLibraryBackupV3(jsonText);
  if (version === 4) return parseLibraryBackupV4(jsonText);
  if (version === 5) return parseLibraryBackupV5(jsonText);
  if (version === 7) return parseLibraryBackupV7(jsonText);
  if (version === 6) return parseLibraryBackupV6(jsonText);
  return {
    ok: false,
    error: { field: "version", message: `Versión de backup no soportada: ${String(version)}. Versiones compatibles: v1–v14.` },
  };
}
