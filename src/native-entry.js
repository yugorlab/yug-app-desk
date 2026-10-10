import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';

const isAvailable=Capacitor.isNativePlatform() && Capacitor.getPlatform()==='android';
const channel='yugor_task_reminders';
const TEST_ID=2147483600;
let lastSignature='';
let serial=Promise.resolve();
function queue(action){serial=serial.catch(()=>{}).then(action);return serial;}
function idForTask(s){let hash=2166136261;for(let i=0;i<s.length;i++){hash^=s.charCodeAt(i);hash=Math.imul(hash,16777619);}return (hash>>>1)||1;}
function makeNotifications(tasks){
  const seen=new Set();const now=Date.now();const result=[];
  for(const task of tasks){
    const due=new Date(`${task.due}T${task.dueTime||'09:00'}:00`);
    const time=due.getTime()-Number(task.minutesBefore||0)*60000;
    if(!Number.isFinite(time)||time<=now+1000)continue;
    let id=idForTask(task.id);while(id===TEST_ID||seen.has(id))id=id+1>2147483590?1:id+1;seen.add(id);
    result.push({id,title:task.title||'Task reminder',body:`Due ${task.due} at ${task.dueTime||'09:00'}`,channelId:channel,schedule:{at:new Date(time),allowWhileIdle:true},extra:{planId:task.id}});
  }
  return result;
}
async function setup(){
  await LocalNotifications.createChannel({id:channel,name:'Task reminders',description:'Scheduled reminders from Yugor Desk',importance:4,visibility:1});
}
async function clear(){return queue(async()=>{
  if(!isAvailable)return;
  const pending=await LocalNotifications.getPending();
  const list=(pending.notifications||[]).filter(n=>n.id!==TEST_ID).map(n=>({id:n.id}));
  if(list.length)await LocalNotifications.cancel({notifications:list});
  lastSignature='';
});}
async function sync(tasks){return queue(async()=>{
  if(!isAvailable)return;
  const permissions=await LocalNotifications.checkPermissions();if(permissions.display!=='granted')return;
  const items=makeNotifications(tasks);const signature=JSON.stringify(items.map(x=>[x.id,x.title,x.body,x.schedule.at.toISOString()]));
  if(signature===lastSignature)return;
  const pending=await LocalNotifications.getPending();
  const list=(pending.notifications||[]).filter(n=>n.id!==TEST_ID).map(n=>({id:n.id}));
  if(list.length)await LocalNotifications.cancel({notifications:list});
  if(items.length){for(let i=0;i<items.length;i+=40)await LocalNotifications.schedule({notifications:items.slice(i,i+40)});}
  lastSignature=signature;
});}
async function enable(){
  if(!isAvailable)return false;
  await setup();
  const permission=await LocalNotifications.requestPermissions();
  return permission.display==='granted';
}
async function test(){
  if(!isAvailable)throw new Error('Android app required');
  await setup();
  await LocalNotifications.schedule({notifications:[{id:TEST_ID,title:'Yugor Desk',body:'Your local reminders are working!',channelId:channel,schedule:{at:new Date(Date.now()+10000),allowWhileIdle:true}}]});
}
window.YugorNativeReminders={isAvailable,enable,sync,clear,test};
window.dispatchEvent(new Event('yugor-native-ready'));
