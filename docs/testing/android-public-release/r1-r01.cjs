const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const Module = require("node:module");
const appConfig = require("../../../app.config.js");
const original = require("../../../app.json").expo;

async function main() {
  delete process.env.DLV_ANDROID_PUBLIC_RELEASE;
  assert.equal(appConfig({ config: original }), original);
  process.env.DLV_ANDROID_PUBLIC_RELEASE = "1";
  const release = appConfig({ config: original });
  assert.equal(release.android.allowBackup, false);
  assert.ok(release.plugins.some(plugin => JSON.stringify(plugin) ===
    JSON.stringify(["expo-secure-store", { configureAndroidBackup: false }])));

  const application = { $: {} };
  let writeResources;
  const load = Module._load;
  Module._load = function (name, parent, mainModule) {
    if (name !== "expo/config-plugins") return load.call(this, name, parent, mainModule);
    return {
      AndroidConfig: { Manifest: { getMainApplicationOrThrow: () => application } },
      withAndroidManifest: (config, mod) => mod(config),
      withDangerousMod: (config, [platform, mod]) => {
        assert.equal(platform, "android");
        writeResources = mod;
        return config;
      },
    };
  };
  try {
    require("../../../scripts/withPublicAndroidBackup.js")(release);
  } finally {
    Module._load = load;
  }
  assert.equal(application.$["android:fullBackupContent"], "@xml/dlv_public_backup_rules");
  assert.equal(application.$["android:dataExtractionRules"], "@xml/dlv_public_data_extraction_rules");
  const native = await fs.mkdtemp(path.join(os.tmpdir(), "dlv-r1-r01-"));
  await writeResources({ modRequest: { platformProjectRoot: native } });
  const xml = name => fs.readFile(path.join(native, "app/src/main/res/xml", name), "utf8");
  const legacy = await xml("dlv_public_backup_rules.xml");
  const extraction = await xml("dlv_public_data_extraction_rules.xml");
  const rules = [
    legacy,
    extraction.match(/<cloud-backup>([\s\S]+)<\/cloud-backup>/)[1],
    extraction.match(/<device-transfer>([\s\S]+)<\/device-transfer>/)[1],
  ];
  for (const [index, rule] of rules.entries()) {
    const domains = ["root", "file", "database", "sharedpref", "external"];
    if (index) domains.push("device_root", "device_file", "device_database", "device_sharedpref");
    for (const domain of domains) assert.ok(rule.includes(`<exclude domain="${domain}" path="."/>`));
    assert.ok(rule.includes('<exclude domain="sharedpref" path="SecureStore"/>'));
    assert.doesNotMatch(rule, /<include\b/);
  }

  const search = await fs.readFile(path.join(__dirname, "../../../app/(tabs)/buscar.tsx"), "utf8");
  const empty = search.match(/if \(!categories\.length\) \{([\s\S]+?)\n  \}/)[1];
  assert.match(empty, /No hay catálogos en línea disponibles/);
  assert.match(empty, /Agregar manualmente[\s\S]+\/manual-entry[\s\S]+recommendationId/);
  assert.doesNotMatch(empty, /TextInput|Buscar en catálogo|setOptionsVisible/);
  assert.match(search.slice(search.indexOf(empty) + empty.length), /TextInput[\s\S]+Buscar en catálogo/);
  console.log("PASS R1-R01: política de backup por perfil, XML de exclusión y estado sin catálogos.");
}

main().catch(error => { console.error(error); process.exitCode = 1; });
