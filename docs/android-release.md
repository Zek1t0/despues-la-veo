# Preparar el APK Android

Identidad pública prevista `com.zekito.despueslaveo`, versión `1.0.0`, código inicial `1`. Antes de firmar, el propietario confirma que ninguna distribución pública previa de ese paquete exige un código superior. Las actualizaciones conservan paquete y certificado y aumentan el código. Usar GitHub Releases para el APK y su SHA-256.

## Compilación reproducible

Ejecutar en una copia descartable y limpia del commit candidato, con `package-lock.json`. Referencia para el entorno de R2: Node 24.23.0, JDK 17, plataforma Android 36, Build Tools 36.0.0, NDK 27.1.12297006 y Gradle 8.14.3 mediante el wrapper generado. Registrar las versiones exactas de Node, npm, JDK, SDK y wrapper efectivamente usados. El ABI de este procedimiento incluye `arm64-v8a` y `x86_64`. Dejar el ZIP/APK fuera del repositorio.

```powershell
$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $true
git rev-parse HEAD
npm ci
Get-ChildItem Env:EXPO_PUBLIC_* | Remove-Item
$env:EXPO_NO_DOTENV = '1'
$env:EXPO_NO_CLIENT_ENV_VARS = '1'
$env:DLV_ANDROID_PUBLIC_RELEASE = '1'
npx --no-install expo prebuild --clean --platform android --no-install
Push-Location android
try {
  .\gradlew.bat --no-daemon :app:assembleRelease '-PreactNativeArchitectures=arm64-v8a,x86_64'
} finally {
  Pop-Location
}
```

La variable `DLV_ANDROID_PUBLIC_RELEASE` selecciona la configuración cerrada y excluye rutas y módulos de revisión. Mantenerla durante toda la compilación. El APK intermedio de Gradle puede llevar firma de depuración. Conservarlo como artefacto local y usar como candidato únicamente el APK firmado e inspeccionado a continuación.

## Firma interactiva a cargo del propietario

1. Usar el almacén de distribución existente si el paquete ya fue publicado. Si es el primer lanzamiento, crear un almacén PKCS#12 en un directorio privado fuera del checkout. Elegir la contraseña en el prompt interactivo, guardarla en el gestor del propietario y mantener una copia de recuperación cifrada del almacén. No usar contraseñas en argumentos, variables, archivos de propiedades, capturas ni transcripciones.
2. Firmar desde una terminal interactiva. El siguiente ejemplo presupone un SDK en `ANDROID_HOME`. Sustituir el directorio privado por el real y omitir `keytool -genkeypair` si ya existe la clave de distribución.

```powershell
$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $true
$privateDir = Read-Host 'Ruta absoluta al directorio privado fuera del checkout'
$keystore = Join-Path $privateDir 'despueslaveo-release.p12'
$output = Join-Path $privateDir 'DespuesLaVeo-1.0.0-android.apk'
$tools = Join-Path $env:ANDROID_HOME 'build-tools/36.0.0'
$inputApk = (Resolve-Path 'android/app/build/outputs/apk/release/app-release.apk').Path

if (!(Test-Path -LiteralPath $keystore)) {
  & "$env:JAVA_HOME/bin/keytool.exe" -genkeypair -storetype PKCS12 -keystore $keystore -alias despueslaveo -keyalg RSA -keysize 3072 -validity 10000
}
& "$tools/zipalign.exe" -c -P 16 -v 4 $inputApk
& "$tools/apksigner.bat" sign --ks $keystore --ks-key-alias despueslaveo --out $output $inputApk
& "$tools/apksigner.bat" verify --verbose --print-certs $output
& "$tools/zipalign.exe" -c -P 16 -v 4 $output
& "$tools/aapt2.exe" dump badging $output
& "$tools/aapt2.exe" dump permissions $output
Get-FileHash -Algorithm SHA256 -LiteralPath $output
```

Detenerse ante cualquier error. En `dump badging` verificar paquete, nombre y código de versión, SDK, ABI y ausencia de `application-debuggable`. Confirmar un único firmante y cotejar su huella SHA-256 con la clave pública de distribución, obtenida con `keytool -list -v -keystore` sobre el almacén privado. Conservar en la evidencia solo la huella pública, hash del APK, commit y salidas sanitizadas.

En R2 se inspeccionarán el bundle y el APK firmados y se probará el artefacto en almacenamiento descartable. Usar [la guía de recuperación](recovery.md) si hay una instalación previa con otro certificado. La publicación requiere la aprobación explícita de R3.

En el APK firmado, inspeccionar el manifiesto con `aapt2 dump xmltree --file AndroidManifest.xml <APK>`. Confirmar `android:allowBackup="false"` y resolver los IDs de `fullBackupContent` y `dataExtractionRules` a `dlv_public_backup_rules` y `dlv_public_data_extraction_rules` mediante `aapt2 dump resources <APK>`. Inspeccionar ambas reglas con `aapt2 dump xmltree --file res/xml/<regla>.xml <APK>`, usando la ruta que indique la tabla de recursos. Comprobar la exclusión de todos los dominios aplicables, incluido `SecureStore`, en reglas antiguas, nube y transferencia. La recuperación preferida usa Backup V14 voluntario. Android documenta variaciones de fabricante en transferencia entre dispositivos.

[Android Auto Backup](https://developer.android.com/identity/data/autobackup) · [Exclusión de SecureStore](https://docs.expo.dev/versions/latest/sdk/securestore/#android-auto-backup)

Referencias de herramientas: [Expo Prebuild](https://docs.expo.dev/guides/local-app-production/), [variables de Expo](https://docs.expo.dev/guides/environment-variables/) y [apksigner](https://developer.android.com/tools/apksigner).
