import {readFile,writeFile} from 'node:fs/promises';
const path='android/app/src/main/AndroidManifest.xml';
let s=await readFile(path,'utf8');
for(const permission of ['android.permission.POST_NOTIFICATIONS','android.permission.SCHEDULE_EXACT_ALARM']){
  if(!s.includes(permission)) s=s.replace(/<application\b/,`<uses-permission android:name="${permission}" />\n    <application`);
}
await writeFile(path,s);
console.log('Permissions added to AndroidManifest.xml');
