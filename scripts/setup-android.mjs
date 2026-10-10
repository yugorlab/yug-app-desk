import { readFile, writeFile, cp, readdir, mkdir } from 'node:fs/promises';
import path from 'node:path';

const manifestPath = 'android/app/src/main/AndroidManifest.xml';
let xml = await readFile(manifestPath, 'utf8');
for (const permission of [
  'android.permission.POST_NOTIFICATIONS',
  'android.permission.SCHEDULE_EXACT_ALARM',
]) {
  if (!xml.includes(permission)) {
    xml = xml.replace(/<application\b/, `<uses-permission android:name="${permission}" />\n    <application`);
  }
}
await writeFile(manifestPath, xml);

// Capacitor does not automatically convert web/icon.svg into Android launcher
// mipmap resources. Ship the rasterized icons from the same source.
const source = 'android-res';
const destination = 'android/app/src/main/res';
for (const folder of await readdir(source, { withFileTypes: true })) {
  if (!folder.isDirectory()) continue;
  await mkdir(path.join(destination, folder.name), {recursive: true});
  await cp(path.join(source, folder.name), path.join(destination, folder.name), {
    recursive: true, force: true,
  });
}
console.log('Android permissions, launcher icons and notification icons configured.');
