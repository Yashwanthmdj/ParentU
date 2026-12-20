// Google Play requires apps that let a parent monitor a child to declare it in the manifest of every build.
const { withAndroidManifest, AndroidConfig } = require("expo/config-plugins");
module.exports = (config) =>
  withAndroidManifest(config, (c) => {
    const app = AndroidConfig.Manifest.getMainApplicationOrThrow(c.modResults);
    AndroidConfig.Manifest.addMetaDataItemToMainApplication(app, "isMonitoringTool", "child_monitoring");
    return c;
  });
