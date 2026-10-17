import { readFile, appendFile } from 'node:fs/promises';

// cap add android recreates android/ on each CI run. Add release-signing config
// after Capacitor has generated its Gradle project, without storing keys in Git.
const versionCode = Number(process.env.YUGOR_VERSION_CODE);
const versionName = process.env.YUGOR_VERSION_NAME;
if (!Number.isInteger(versionCode) || versionCode <= 0 || versionCode >= 2100000000) {
  throw new Error('YUGOR_VERSION_CODE must be a positive Android version code');
}
if (!versionName || !/^[A-Za-z0-9.+_-]{1,40}$/.test(versionName)) {
  throw new Error('YUGOR_VERSION_NAME missing or invalid');
}
const gradleFile = 'android/app/build.gradle';
const current = await readFile(gradleFile, 'utf8');
if (current.includes('// YUGOR_SIGNED_RELEASE_START')) {
  throw new Error('Signed release configuration already exists');
}
// Appending android {} blocks is supported by the Gradle Android plugin.
const extra = `
// YUGOR_SIGNED_RELEASE_START
android {
    defaultConfig {
        versionCode ${versionCode}
        versionName '${versionName}'
    }
    signingConfigs {
        yugorRelease {
            storeFile file(System.getenv('YUGOR_KEYSTORE_PATH'))
            storePassword System.getenv('YUGOR_STORE_PASSWORD')
            keyAlias System.getenv('YUGOR_KEY_ALIAS')
            keyPassword System.getenv('YUGOR_KEY_PASSWORD')
        }
    }
    buildTypes {
        release {
            signingConfig signingConfigs.yugorRelease
        }
    }
}
// YUGOR_SIGNED_RELEASE_END
`;
await appendFile(gradleFile, extra);
console.log(`Configured signed release ${versionName} (versionCode ${versionCode}).`);
