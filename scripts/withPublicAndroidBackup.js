const fs = require("node:fs/promises");
const path = require("node:path");
const { AndroidConfig, withAndroidManifest, withDangerousMod } = require("expo/config-plugins");

const legacyDomains = ["root", "file", "database", "sharedpref", "external"];
const modernDomains = [...legacyDomains, "device_root", "device_file", "device_database", "device_sharedpref"];
const excludes = domains => [
  ...domains.map(domain => `<exclude domain="${domain}" path="."/>`),
  '<exclude domain="sharedpref" path="SecureStore"/>',
].join("\n");
const legacyRules = `<full-backup-content>\n${excludes(legacyDomains)}\n</full-backup-content>\n`;
const modernRules = `<data-extraction-rules>
<cloud-backup>
${excludes(modernDomains)}
</cloud-backup>
<device-transfer>
${excludes(modernDomains)}
</device-transfer>
</data-extraction-rules>
`;

module.exports = function withPublicAndroidBackup(config) {
  config = withAndroidManifest(config, mod => {
    const application = AndroidConfig.Manifest.getMainApplicationOrThrow(mod.modResults);
    application.$["android:fullBackupContent"] = "@xml/dlv_public_backup_rules";
    application.$["android:dataExtractionRules"] = "@xml/dlv_public_data_extraction_rules";
    return mod;
  });
  return withDangerousMod(config, ["android", async mod => {
    const resources = path.join(mod.modRequest.platformProjectRoot, "app/src/main/res/xml");
    await fs.mkdir(resources, { recursive: true });
    await Promise.all([
      fs.writeFile(path.join(resources, "dlv_public_backup_rules.xml"), legacyRules),
      fs.writeFile(path.join(resources, "dlv_public_data_extraction_rules.xml"), modernRules),
    ]);
    return mod;
  }]);
};
