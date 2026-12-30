import trayIcon from './trayIcon';
import {SyncCoordinator} from '../sync/coordinator';
import {AutoFocus,AUTO_PLANNED_MIN} from './autoFocus';
import {createErrorLog} from './errorLog';
import {requestWipe,wipeIfRequested} from './wipe';
import {mkdir} from 'node:fs/promises';
import {isTrustedUiUrl} from './trustedUi';
import {loadIngestToken} from '../ingest/tokenStore';
import {IngestServer} from '../ingest/IngestServer';
import {removeEndpoint,writeEndpoint} from '../ingest/endpointFile';
import {isWebLink,parseEngineCall} from './engineApi';
import {FeedRouter} from '../ingest/FeedRouter';
import {saveAllowedExtensionIds} from './settings';
import {SidecarManager} from './sidecar';
import {loadKeys, registerKeyIpcHandlers} from './privacy/keys';
import {initAutoUpdater, installNow, type UpdaterDeps} from './updater';
import {complete as brokerComplete, loadPrefs as loadBrokerPrefs, savePrefs as saveBrokerPrefs, getAuditSummary} from './llm/broker';
import {SessionLog} from './sessionLog';
import {app,Notification,BrowserWindow,ipcMain,powerMonitor,dialog,Tray,Menu,nativeImage,safeStorage,clipboard,screen,globalShortcut,shell,nativeTheme} from 'electron';
import {readFileSync,mkdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';import eventSchema from '../../../core-spec/event.schema.json';
import {startLaptopCore} from './laptopCore';
import {PetBridge} from './petBridge';
import {PetPositionController} from './petPosition';
import {PET_BOX,PET_WINDOW} from '../shared/petGeometry';
import {MODES,MODE_IDS,isMode,resolveMode,type ModeState} from '../shared/modes';
import {ModeStore} from './modeStore';
import {PetReactionController} from './petReaction';
import {declareLocally,type Declaration} from './declaredSession';
import {readObservedToday} from './panelHistory';
import type {UiSnapshot} from '../shared/ui';
import type {PipBehavior} from '../pet/petStateMachine';
import type {PetInputs} from '../pet/petInputBus';
function readSchemaVersion():string{try{return readFileSync(new URL('../../../core-spec/SCHEMA_VERSION',import.meta.url),'utf8').trim();}catch{return eventSchema.properties.schemaVersion.const;}}
export const SCHEMA_VERSION=readSchemaVersion();
let petWindow:BrowserWindow|null=null,panelWindow:BrowserWindow|null=null,tray:Tray|null=null;
let petPosition:PetPositionController|null=null;
let petReaction:PetReactionController|null=null;
let modes:ModeStore|null=null;
function modeState(task:string|null):ModeState{const selected=modes?.selected??'standard';return {selected,active:resolveMode(selected,new Date().getHours(),task)};}
function applyMode(task:string|null){const state=modeState(task);if(petReaction){petReaction.muted=MODES[state.active].quiet;petReaction.pace=MODES[state.active].pace;}return state;}
let drag:{cursor:{x:number;y:number};grab:{x:number;y:number};moved:boolean;until:number}|null=null;let pointerOnContent=false;let visualStage=0;let hitboxTimer:ReturnType<typeof setInterval>|null=null;
let lastIgnore:boolean|null=null;
let core:Awaited<ReturnType<typeof startLaptopCore>>|undefined,bridge:PetBridge|undefined;
let ingest:IngestServer|undefined,feeds:FeedRouter|undefined,ingestToken:string|null=null,ingestMessage='Extension ingest not started';
let sync:SyncCoordinator|undefined;
let sidecar:SidecarManager|undefined;
let sessions:SessionLog|undefined;
let updaterState: { phase: 'idle' | 'downloading' | 'ready' | 'error'; version?: string } = { phase: 'idle' };
let quittingForUpdate = false;
let paused=false,history:UiSnapshot['focus']={minutes:null,provenance:'observed',label:'No data: persisted focus snapshots are not available'},historyAt=0,historyRead:Promise<void>|null=null;
// The folder keeps its first name, so renaming the product never loses anyone's history.
if(app.isPackaged)app.setPath('userData',join(app.getPath('appData'),'dhyan-laptop'));
if(!app.isPackaged){const devProfile=join(app.getPath('appData'),'Dhyan-PipV2-Isolated');mkdirSync(devProfile,{recursive:true});app.setPath('userData',devProfile);}
const ownsLock=app.requestSingleInstanceLock();if(!ownsLock)app.quit();
// Chromium owns this disposable cache. A per-process directory avoids a stale dev instance locking it.
app.commandLine.appendSwitch('disk-cache-dir',join(tmpdir(),'dhyan-electron-cache',String(process.pid)));
app.commandLine.appendSwitch('disable-gpu-shader-disk-cache');
app.commandLine.appendSwitch('disable-gpu-program-cache');
// The main process follows the real cursor while Pip is held, so a fast drag or another monitor cannot lose it.
ipcMain.on('pet-drag-active',(event,active:unknown)=>{
 if(!trusted(event)||event.sender!==petWindow?.webContents||typeof active!=='boolean')return;
 if(!active){endDrag();return;}
 const cursor=screen.getCursorScreenPoint(),pet=petPosition?.position();
 if(!pet)return;
 drag={cursor,grab:{x:cursor.x-pet.x,y:cursor.y-pet.y},moved:false,until:Date.now()+60000};
 petReaction?.dismissIfRecent(Date.now());
});
function endDrag(){if(drag?.moved)petPosition?.save();drag=null;}
function updatePetHitbox(){
 if(!petWindow||petWindow.isDestroyed()||!petWindow.isVisible())return;
 const point=screen.getCursorScreenPoint(),b=petWindow.getBounds();
 if(drag&&Date.now()>drag.until)endDrag();
 if(drag){
  if(!drag.moved&&Math.hypot(point.x-drag.cursor.x,point.y-drag.cursor.y)>4)drag.moved=true;
  if(drag.moved)petPosition?.moveTo(point.x-drag.grab.x,point.y-drag.grab.y);
 }
 const x=point.x-b.x-PET_BOX.x,y=point.y-b.y-PET_BOX.y;
 const over=x>=0&&x<PET_BOX.width&&y>=0&&y<PET_BOX.height;
 const ignore=!(drag||over||pointerOnContent);if(ignore!==lastIgnore){petWindow.setIgnoreMouseEvents(ignore,{forward:true});lastIgnore=ignore;}
}
ipcMain.handle('pet-action',async(event,action:unknown)=>{
 if(!trusted(event)||!petReaction||typeof action!=='string')return false;
 const now=Date.now();
 if(action==='snooze15')petReaction.snoozeUntil=now+15*60000;
 else if(action==='snooze60')petReaction.snoozeUntil=now+60*60000;
 else if(action==='break15')petReaction.breakUntil=now+15*60000;
 else if(action==='dismiss'){petReaction.feedback('dismissed',now);void sidecar?.sendFeedback('dismissed');}
 else if(action==='back'){petReaction.feedback('accepted',now);void sidecar?.sendFeedback('accepted');petPosition?.dock();}
 else if(action==='focus25'){const result=await declare({task:'unknown',plannedMin:25,strict:false});if(result.ok){petReaction.feedback('accepted',now);void sidecar?.sendFeedback('accepted');petPosition?.dock();}return result.ok;}
 else if(action==='toggleCalm')petReaction.calm=!petReaction.calm;
 else if(action==='toggleDnd')petReaction.dnd=!petReaction.dnd;
 else if(action==='resetPosition')petPosition?.reset();
 else if(action.startsWith('mode:')&&isMode(action.slice(5))&&modes){await modes.select(action.slice(5) as ModeState['selected']);}
 else return false;
 updateTray();return true;
});
ipcMain.handle('twin-state',async(event)=>{if(!trusted(event))throw Error('unauthorized');return sidecar?.fetchTwinState()??null;});
ipcMain.handle('twin-feedback',async(event,action:unknown,stage:unknown)=>{if(!trusted(event)||typeof action!=='string'||(action!=='accepted'&&action!=='dismissed'))return false;void sidecar?.sendFeedback(action,typeof stage==='number'?stage:2);return true;});
function ingestSnapshot(){const offline={connected:false,online:false,lastSeenTs:null,lastHeartbeatTs:null};return {available:Boolean(ingest),port:core?.settings.ingest.port??47821,message:ingestMessage,vscode:feeds?.vscode.status()??offline,browser:feeds?.browser.status()??offline,invalid:ingest?.diagnostics['ingest.invalid']??0};}
const rendererFileUrl=new URL('../renderer/index.html',import.meta.url).href;
function trustedUrl(url:string){return isTrustedUiUrl(url,rendererFileUrl,process.env.ELECTRON_RENDERER_URL);}
function trusted(event:Electron.IpcMainEvent|Electron.IpcMainInvokeEvent){return [petWindow,panelWindow].some(window=>window&&event.sender===window.webContents&&event.senderFrame===window.webContents.mainFrame&&trustedUrl(event.senderFrame.url));}
function preferences(){return {preload:fileURLToPath(new URL('../preload/index.cjs',import.meta.url)),contextIsolation:true,nodeIntegration:false,sandbox:true,additionalArguments:[`--schema-version=${SCHEMA_VERSION}`]};}
function load(window:BrowserWindow,panel:boolean){const guard=(event:Electron.Event,url:string)=>{if(!trustedUrl(url))event.preventDefault();};window.webContents.on('will-navigate',guard);window.webContents.on('will-redirect',guard);window.webContents.setWindowOpenHandler(()=>({action:'deny'}));if(process.env.ELECTRON_RENDERER_URL){const url=new URL(process.env.ELECTRON_RENDERER_URL);if(panel)url.searchParams.set('view','panel');void window.loadURL(url.href);}else void window.loadFile(fileURLToPath(new URL('../renderer/index.html',import.meta.url)),panel?{query:{view:'panel'}}:{});}
function openPanel(){if(panelWindow){panelWindow.show();panelWindow.focus();return;}panelWindow=new BrowserWindow({width:1180,height:860,minWidth:420,minHeight:560,show:true,autoHideMenuBar:true,title:'Hunch',backgroundColor:nativeTheme.shouldUseDarkColors?'#0B0D10':'#F1F3F5',webPreferences:preferences()});panelWindow.center();panelWindow.show();panelWindow.focus();panelWindow.on('closed',()=>{panelWindow=null;});load(panelWindow,true);}
// A Mac otherwise keeps windows below the menu bar, spends the first click on focusing, and shadows the empty box.
const MAC_PET=process.platform==='darwin'?{enableLargerThanScreen:true,acceptsFirstMouse:true,hasShadow:false}:{};
function createPet(){petWindow=new BrowserWindow({...PET_WINDOW,transparent:true,frame:false,alwaysOnTop:true,skipTaskbar:true,resizable:false,show:true,...MAC_PET,webPreferences:preferences()});petWindow.setAlwaysOnTop(true,'floating');
 // On a Mac the widget follows you to every desktop, including full-screen apps. Keeping the process type keeps the Dock icon.
 if(process.platform==='darwin')petWindow.setVisibleOnAllWorkspaces(true,{visibleOnFullScreen:true,skipTransformProcessType:true});petWindow.show();petWindow.on('closed',()=>{petWindow=null;});load(petWindow,false);}
async function declare(input:Declaration){if(!core||!bridge)return {ok:false,message:'Hunch could not start its activity log, so the session did not start.'};try{const result=await declareLocally(input,core.store,{deviceId:core.settings.deviceId,schemaVersion:SCHEMA_VERSION,nowMs:Date.now()});if(!result)return {ok:false,message:'Choose a valid categorized task and duration.'};bridge.bus.setDeclaredSession(result.session);return {ok:true,message:result.persisted?'Focus session started.':'Focus session started. Storage is paused, so it will not be saved.'};}catch{return {ok:false,message:'Storage is unavailable, so the session did not start.'};}}
const updaterDeps: UpdaterDeps = {
 isDeepFocus: () => {
  const busSnap = bridge?.bus.snapshot();
  return busSnap?.declaredSession !== null || busSnap?.local?.laptopState === 'flowing';
 },
 stopServices: async () => {
  closing = true;
  bridge?.stop();
  petReaction?.stop();
  await removeEndpoint();await ingest?.close();
  await sync?.stop();
  await settingsWrite;
  await core?.stop();
  await sidecar?.stop();
 },
 onState: (s) => {
  updaterState = s;
  updateTray();
 },
 setQuitting: (flag) => {
  quittingForUpdate = flag;
 },
 beta: false,
};
const seenHeld=new Set<string>();
/** Passes held notifications from the paired phone to VS Code and the engine. Categories only, never text. */
function shareHeldItems(inputs:PetInputs){
 const items=inputs.remote?.connected?inputs.remote.heldItems:[];
 ingest?.sendDigest(items.map(item=>({id:item.heldId,category:item.appCat,ts:item.heldAt})));
 for(const item of items){
  if(seenHeld.has(item.heldId)||sidecar?.status!=='ready')continue;
  if(seenHeld.size>=2000)seenHeld.clear();
  seenHeld.add(item.heldId);
  void sidecar.request('POST','/v1/insights/held-notification',{id:item.heldId,arrived_at_ts:item.heldAt,app_label:item.appCat,category:item.appCat}).then(reply=>{if(reply===null)seenHeld.delete(item.heldId);});
 }
}
function updateTray(){if(!tray)return;const items:Electron.MenuItemConstructorOptions[]=[{label:'Start a focus session',submenu:[{label:'Choose task and length…',click:openPanel},{label:'Coding for 2 hours',click:()=>{void declare({task:'coding',plannedMin:120,strict:true}).then(result=>{if(!result.ok)dialog.showErrorBox('Hunch',result.message);});}}]},{label:'Open Hunch',click:openPanel},{label:paused?'Resume Pip':'Pause Pip',click:()=>{paused=!paused;if(paused)petWindow?.hide();else petWindow?.showInactive();updateTray();}},{label:'Quit',click:()=>app.quit()}];
 if(updaterState.phase==='ready'){items.unshift({label:`Restart to update to ${updaterState.version||'new version'}`,click:()=>{void installNow(updaterDeps);}});}
 items.splice(items.length-1,0,{label:'Mode',submenu:MODE_IDS.map(id=>({label:MODES[id].label,type:'radio' as const,checked:(modes?.selected??'standard')===id,click:()=>{void modes?.select(id).then(updateTray);}}))});
 items.splice(items.length-1,0,{label:'Widget controls',submenu:[{label:'Snooze 15 min',click:()=>{if(petReaction)petReaction.snoozeUntil=Date.now()+900000;}},{label:'Snooze 1 hour',click:()=>{if(petReaction)petReaction.snoozeUntil=Date.now()+3600000;}},{label:'Break 15 min',click:()=>{if(petReaction)petReaction.breakUntil=Date.now()+900000;}},{label:'Calm mode',type:'checkbox',checked:petReaction?.calm??false,click:()=>{if(petReaction)petReaction.calm=!petReaction.calm;updateTray();}},{label:'Do not disturb',type:'checkbox',checked:petReaction?.dnd??false,click:()=>{if(petReaction)petReaction.dnd=!petReaction.dnd;updateTray();}},{label:'Lock position',type:'checkbox',checked:petPosition?.locked??false,click:()=>{if(petPosition)petPosition.locked=!petPosition.locked;updateTray();}},{label:'Size',submenu:[80,96,128].map(size=>({label:size===80?'Small':size===96?'Medium':'Large',click:()=>{petWindow?.setSize(size+104,size+134);petPosition?.restore();}}))},{label:'Reset position',click:()=>petPosition?.reset()}]});
 if(!app.isPackaged&&process.env.DHYAN_DEV_PET==='1'){const behaviors:PipBehavior[]=['deep_focus','held','drifting','distracted','recovering','fatigued','second_screen_overlap'];items.splice(items.length-1,0,{label:'DEV ONLY: simulate presentation',submenu:[{label:'Use real pipeline',click:()=>bridge?.simulate(null)},...behaviors.map(behavior=>({label:behavior,click:()=>bridge?.simulate(behavior)}))]});items.splice(items.length-1,0,{label:'DEV ONLY: simulate distraction',submenu:[{label:'Use real evidence',click:()=>petReaction?.simulate(null)},...[1,2,3,4].map(level=>({label:`Stage ${level}`,click:()=>petReaction?.simulate(level as 1|2|3|4)}))]});}tray.setContextMenu(Menu.buildFromTemplate(items));}
function createTray(){const image=nativeImage.createFromDataURL(trayIcon);
 // The menu bar is shorter than the taskbar tray, so there the 32 pixels are drawn at 16 points.
 tray=new Tray(process.platform==='darwin'?nativeImage.createFromBuffer(image.toPNG(),{scaleFactor:2}):image);tray.setToolTip('Hunch');tray.on('click',openPanel);tray.on('double-click',openPanel);updateTray();}
// The page says when the pointer is on the bubble or a button; updatePetHitbox alone changes click-through.
ipcMain.on('set-ignore-mouse',(event,ignore:unknown)=>{if(trusted(event)&&petWindow&&event.sender===petWindow.webContents&&typeof ignore==='boolean')pointerOnContent=!ignore;});
ipcMain.on('open-panel',event=>{if(trusted(event))openPanel();});
ipcMain.handle('ui-snapshot',event=>{if(!trusted(event))throw Error('unauthorized');const now=Date.now();if(core&&now-historyAt>=30000&&!historyRead){historyAt=now;historyRead=readObservedToday(app.getPath('userData'),now).then(value=>{history=value;}).catch(()=>{history={minutes:null,provenance:'observed',label:'No data: focus history could not be read'};}).finally(()=>{historyRead=null;});}const value=bridge?.snapshot(history)??{inputs:{local:null,collector:'unknown',remote:null,declaredSession:null,storagePaused:true},pet:{behavior:null,availability:'no_data',label:'No data: collector could not start',heldCount:null,calibration:'rule-based, not calibrated'},focus:history,pairing:{status:'not_paired',label:'Not paired'},diagnostics:{paused:true},ts:now,demo:false};const mode=applyMode(value.inputs.declaredSession?.task??null);const reaction=bridge&&petReaction&&!value.demo?petReaction.snapshot(value.inputs,now):undefined;if(reaction&&petWindow){const cursor=screen.getCursorScreenPoint(),b=petWindow.getBounds();reaction.gaze={x:Math.sign(cursor.x-b.x-b.width/2),y:Math.sign(cursor.y-b.y-b.height/2)};}if(reaction&&petWindow&&petPosition&&reaction.level!==visualStage){visualStage=reaction.level;const cursor=screen.getCursorScreenPoint(),display=screen.getDisplayNearestPoint(cursor),a=display.workArea,b=petWindow.getBounds();const edge=cursor.x<a.x+a.width/2?a.x+8:a.x+a.width-b.width-8;if(reaction.level>=3&&reaction.motion)petPosition.springTo(a.x+(a.width-b.width)/2,Math.max(a.y+8,Math.min(a.y+a.height-b.height-8,cursor.y)));else if(reaction.level===2&&!petReaction?.calm)petPosition.springTo(edge+(edge<a.x+a.width/2?70:-70),b.y);else if(reaction.level===0)petPosition.dock();}return {mode,...value,reaction,demo:value.demo||reaction?.simulated===true,engine:sidecar?.status??'offline',ingest:ingestSnapshot(),...(sync?{pairing:sync.pairingSnapshot(),sync:sync.snapshot()}:{})};});
ipcMain.handle('declare-session',(event,input:unknown)=>{if(!trusted(event)||!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).sort().join(',')!=='plannedMin,strict,task')return {ok:false,message:'Invalid session request.'};return declare(input as Declaration);});
ipcMain.handle('end-session',event=>{if(!trusted(event)||!bridge)return false;bridge.bus.setDeclaredSession(null);return true;});
ipcMain.handle('session-history',event=>{if(!trusted(event))throw Error('unauthorized');return sessions?.read()??{notify:true,sessions:[]};});
ipcMain.handle('session-history-clear',event=>trusted(event)&&sessions?sessions.clear():false);
ipcMain.handle('session-auto-start',(event,on:unknown)=>trusted(event)&&sessions&&typeof on==='boolean'?sessions.setAutoStart(on):false);
ipcMain.handle('session-notify',(event,on:unknown)=>trusted(event)&&sessions&&typeof on==='boolean'?sessions.setNotify(on):false);
ipcMain.handle('engine-request',(event,call:unknown)=>{if(!trusted(event))throw Error('unauthorized');const parsed=parseEngineCall(call);return parsed&&sidecar?sidecar.request(parsed.method,parsed.path,parsed.body):null;});
ipcMain.handle('open-external',async(event,url:unknown)=>{if(!trusted(event)||!isWebLink(url))return false;await shell.openExternal(url);return true;});
ipcMain.handle('label-process',async(event,process:unknown,category:unknown)=>{if(!trusted(event)||!core||typeof process!=='string'||typeof category!=='string')return false;return core.labels.labelOnce(process,category).catch(()=>false);});
ipcMain.handle('storage-health',event=>trusted(event)?core?.diagnostics??null:null);
ipcMain.handle('ingest-config',event=>{if(!trusted(event))throw Error('unauthorized');return {available:Boolean(ingest),token:ingestToken,port:core?.settings.ingest.port??47821,allowedExtensionIds:[...(core?.settings.ingest.allowedExtensionIds??[])],message:ingestMessage};});
ipcMain.handle('ingest-copy-token',event=>{if(!trusted(event)||!ingestToken)return false;clipboard.writeText(ingestToken);return true;});
let settingsWrite=Promise.resolve();
/** One question, the first time a browser extension asks. After that it connects by itself. */
async function allowExtension(id:string,code:string){
 const {response}=await dialog.showMessageBox({type:'question',title:'Connect your browser',message:`Connect the browser extension showing code ${code}?`,detail:'Allow it only if you just installed the Hunch extension and it shows the same code. You will not be asked again.',buttons:['Allow','Block'],defaultId:1,cancelId:1,noLink:true});
 if(response!==0||!core)return false;
 const operation=settingsWrite.then(()=>saveAllowedExtensionIds(app.getPath('userData'),core!.settings,[...core!.settings.ingest.allowedExtensionIds,id]).then(()=>true)).catch(()=>false);
 settingsWrite=operation.then(()=>{});return operation;
}
ipcMain.handle('ingest-save-ids',(event,ids:unknown)=>{if(!trusted(event)||!core||!Array.isArray(ids)||!ids.every(id=>typeof id==='string'&&/^[a-p]{32}$/.test(id)))return false;const operation=settingsWrite.then(async()=>{await saveAllowedExtensionIds(app.getPath('userData'),core!.settings,ids);ingest?.setAllowedExtensionIds(ids);return true;}).catch(()=>false);settingsWrite=operation.then(()=>{});return operation;});
ipcMain.handle('sync-pair',async(event,relay:unknown)=>{if(!trusted(event)||!sync||typeof relay!=='string')return false;return sync.begin(relay).catch(()=>false);});
ipcMain.handle('sync-confirm',(event,matches:unknown,confirmationId:unknown)=>trusted(event)&&sync&&typeof matches==='boolean'&&typeof confirmationId==='string'?sync.confirm(matches,confirmationId):false);
ipcMain.handle('sync-unpair',async event=>trusted(event)&&sync?sync.unpair().catch(()=>false):false);
ipcMain.handle('sync-command',(event,cmd:unknown,args:unknown)=>{if(!trusted(event)||!sync||typeof cmd!=='string'||!args||typeof args!=='object'||Array.isArray(args))return false;return sync.sendCommand(cmd,args as Record<string,unknown>);});
app.on('second-instance',openPanel);
if(ownsLock)wipeIfRequested(app.getPath('userData'),app.getPath('home'),names=>{void app.whenReady().then(()=>dialog.showMessageBox({type:'warning',title:'Some data is still on this computer',message:'Hunch could not delete everything.',detail:`Still here: ${names.join(', ')}. Close anything that may be using these files, then restart Hunch to try again.`}));});
const errorLog=createErrorLog(join(app.getPath('userData'),'logs'));
for(const level of ['warn','error'] as const){const original=console[level].bind(console);console[level]=(...parts:unknown[])=>{errorLog.write(level,...parts);original(...parts);};}
process.on('uncaughtExceptionMonitor',error=>errorLog.write('error','Crash:',error));
process.on('unhandledRejection',reason=>console.error('Unhandled rejection:',reason));
app.on('render-process-gone',(_event,_contents,details)=>console.error('A window stopped:',details.reason,details.exitCode));
app.on('child-process-gone',(_event,details)=>console.error('A helper process stopped:',details.type,details.reason,details.exitCode));
app.on('web-contents-created',(_event,contents)=>contents.on('console-message',details=>{if(details.level==='error')errorLog.write('error','Window:',details.message);}));
ipcMain.handle('open-logs',async event=>{if(!trusted(event))return false;await mkdir(errorLog.directory,{recursive:true});return await shell.openPath(errorLog.directory)==='';});
ipcMain.handle('delete-all-data',async event=>{
 if(!trusted(event))return false;
 try{
  requestWipe(app.getPath('userData'));
  // Empties the engine even if its file cannot be removed, forgets the phone and the window's saved choices.
  await sidecar?.request('POST','/reset',{});
  await sync?.unpair().catch(()=>false);
  await event.sender.session.clearStorageData();
  app.relaunch();
  app.quit();
  return true;
 }catch(error){console.error('Delete all data failed:',error);return false;}
});
app.whenReady().then(async()=>{
 if(!ownsLock)return;
 console.log('[Dhyan] app.whenReady starting...');
 process.env.DHYAN_USER_DATA=app.getPath('userData');
 try{
  loadKeys();
  registerKeyIpcHandlers();
  ipcMain.handle('llm:complete', async (e, req) => { if (!trusted(e)) throw Error('unauthorized'); return brokerComplete(req); });
  ipcMain.handle('llm:prefs', async (e) => { if (!trusted(e)) throw Error('unauthorized'); return loadBrokerPrefs(); });
  ipcMain.handle('llm:save-prefs', async (e, prefs) => { if (!trusted(e)) throw Error('unauthorized'); saveBrokerPrefs(prefs); return true; });
  ipcMain.handle('llm:audit', async (e) => { if (!trusted(e)) throw Error('unauthorized'); return getAuditSummary(); });
  initAutoUpdater(updaterDeps);
 }catch(err){
  console.warn('[Dhyan] Keys/Updater init error:', err);
 }
 try{
  core=await startLaptopCore(app.getPath('userData'),SCHEMA_VERSION,()=>powerMonitor.getSystemIdleTime());
  console.log('[Dhyan] Laptop core ready');
  // One saved token protects both local servers. Without secure storage the engine gets a one-off token.
  try{ingestToken=await loadIngestToken(app.getPath('userData'),safeStorage);}catch(e){console.warn('[Dhyan] Token err:',e);}
  try{
   sidecar=new SidecarManager(join(app.getAppPath(),'..'),join(app.getPath('userData'),'dhyan_twin.db'),ingestToken??undefined);
   void sidecar.start();
   core.pipeline.onEvent(event=>sidecar?.queueEvent(event));
   console.log('[Dhyan] Sidecar initialized');
  }catch(e){console.warn('[Dhyan] Sidecar err:',e);}
  bridge=new PetBridge(core.pipeline);
  modes=new ModeStore(app.getPath('userData'));
  await modes.load();
  sessions=new SessionLog(app.getPath('userData'),(record,notify)=>{const rest=MODES[modeState(record.task).active].breakMin;if(rest&&petReaction)petReaction.breakUntil=Date.now()+rest*60000;if(!notify||!Notification.isSupported())return;const note=new Notification({title:'Focus session complete',body:rest?`${record.focusedMin} minutes done. Take a ${rest} minute break.`:`${record.focusedMin} minutes done. Time for a short break.`});note.on('click',openPanel);note.show();});
  await sessions.load();
  bridge.bus.subscribe(inputs=>sessions?.observe(inputs.declaredSession));
  const autoFocus=new AutoFocus();
  setInterval(()=>{
   if(!bridge||!sessions)return;
   const inputs=bridge.bus.snapshot();
   const working=!paused&&inputs.local?.laptopState==='flowing'&&['coding','docs','writing','terminal'].includes(core!.pipeline.currentCategory.toLowerCase());
   if(!autoFocus.tick(Date.now(),{enabled:sessions.read().autoStart===true,inSession:inputs.declaredSession!==null,working}))return;
   void declare({task:'coding',plannedMin:AUTO_PLANNED_MIN,strict:false}).then(result=>{
    if(!result.ok||!Notification.isSupported())return;
    const note=new Notification({title:'Focus session started',body:'You have been working for 10 minutes, so Hunch started a session. End it any time.'});note.on('click',openPanel);note.show();
   });
  },15000);
  // Ends the session on time even when no activity arrives.
  setInterval(()=>bridge?.expireSession(),1000);
  petReaction=new PetReactionController(core.pipeline);
  if(!app.isPackaged&&process.env.DHYAN_DEV_PET_LEVEL){
   const level=Number(process.env.DHYAN_DEV_PET_LEVEL);
   if([1,2,3,4].includes(level))petReaction.simulate(level as 1|2|3|4);
  }
  feeds=new FeedRouter(core.pipeline);
  sync=new SyncCoordinator({directory:app.getPath('userData'),deviceId:core.settings.deviceId,schemaVersion:SCHEMA_VERSION,store:core.store,bus:bridge.bus,storage:safeStorage,development:!app.isPackaged,stateMappingApproved:true,
   // Only when and what kind, so the focus forecast sees phone pickups and alerts.
   onPhoneEvents:events=>{if(events.length)void sidecar?.request('POST','/ingest/batch',{device_id:'phone',client_send_ts:Date.now(),events:events.map(e=>({device_id:'phone',ts:e.ts,event_type:e.type}))});},
   onDeskItem:async item=>(await sidecar?.request('POST','/v1/flow/share-to-desk',{client_id:item.id,content:item.content,title:item.title,item_type:item.itemType}))!=null});
  console.log('[Dhyan] Starting sync...');
  await sync.start();
  console.log('[Dhyan] Sync ready');
   if(sidecar&&sync){sidecar.setPhoneLeaseSender((focus,leaseMs)=>{sync?.broadcastFocusLease(focus,leaseMs);ingest?.sendFocus(focus,leaseMs);});}
   const checkFocusState=()=>{if(!core||!bridge||!sidecar)return;const busSnap=bridge.bus.snapshot();const isDeclared=busSnap.declaredSession!==null;const cat=core.pipeline.currentCategory.toLowerCase();const isProductive=['coding','docs','writing','terminal','learning'].includes(cat);const isFlowing=busSnap.local?.laptopState==='flowing';const isFocusing=!paused&&(isDeclared||(isProductive&&isFlowing)||(isProductive&&busSnap.local?.laptopState!=='away'&&busSnap.local?.laptopState!=='offline'&&busSnap.local?.laptopState!=='gaming'&&busSnap.local?.laptopState!=='browsing'));sidecar.updateFocusState(isFocusing);};
   core.pipeline.onState(()=>checkFocusState());
   bridge.bus.subscribe(()=>checkFocusState());
  try{
   if(!ingestToken)throw Error('secure_storage_unavailable');
   ingest=await IngestServer.start({port:core.settings.ingest.port,token:ingestToken,allowedExtensionIds:core.settings.ingest.allowedExtensionIds,onMessage:(client,message)=>{feeds!.accept(client,message);},onConnection:(client,connected)=>feeds!.connection(client,connected),onPairRequest:allowExtension});
   ingestMessage='Ready for the VS Code and browser extensions';
   await writeEndpoint(ingest.port,ingestToken).catch(e=>console.warn('[Dhyan] VS Code cannot find the app automatically:',e));
   bridge.bus.subscribe(inputs=>shareHeldItems(inputs));
   console.log('[Dhyan] Ingest ready on port',core.settings.ingest.port);
  }catch(e){
   ingestMessage='Extensions cannot connect: secure storage or the local port is unavailable';
   console.warn('[Dhyan] Ingest err:',e);
  }
 }catch(e){
  console.error('[Dhyan] Core failure:',e);
  dialog.showErrorBox('Hunch storage unavailable','Local storage needs recovery. Collection is paused.');
 }
 console.log('[Dhyan] Creating Pet Window...');
 createPet();
 lastIgnore=true;
 hitboxTimer=setInterval(updatePetHitbox,16);
 if(petWindow){
  petPosition=new PetPositionController(app.getPath('userData'),petWindow);
  void petPosition.load();
  screen.on('display-removed',()=>petPosition?.restore());
  screen.on('display-metrics-changed',()=>petPosition?.restore());
  const togglePet=()=>{paused=!paused;if(paused)petWindow?.hide();else petWindow?.show();updateTray();};
  const togglePanel=()=>{if(panelWindow&&panelWindow.isVisible())panelWindow.hide();else openPanel();};
  // On a Mac, Cmd+Alt+P and Alt+Shift+letter already belong to Finder and to typing, so only Control+Alt is taken.
  const mac=process.platform==='darwin';
  const bind=(keys:string[],action:()=>void)=>keys.map(key=>`${key}:${globalShortcut.register(key,action)}`);
  const registered=[...bind(mac?['Control+Alt+P']:['CommandOrControl+Alt+P','Control+Alt+P','Alt+Shift+P'],togglePet),...bind(mac?['Control+Alt+D']:['Control+Alt+D','Alt+Shift+D'],togglePanel)];
  console.log('[Dhyan] Hotkeys registered:', registered.join(' '));
 }
 console.log('[Dhyan] Creating Tray...');
 createTray();
 console.log('[Dhyan] Opening Panel Window...');
 openPanel();
 console.log('[Dhyan] Initialization complete!');
 app.on('activate',openPanel);
});
let closing=false,closed=false;app.on('before-quit',event=>{if(!core||closed)return;event.preventDefault();if(closing)return;closing=true;bridge?.stop();petReaction?.stop();void (async()=>{await removeEndpoint();await ingest?.close();await sync?.stop();await settingsWrite;await core!.stop();await sidecar?.stop();})().then(()=>{if(core?.store.health.paused)dialog.showErrorBox('Hunch storage unavailable','Recent events may remain only in memory.');}).catch(()=>dialog.showErrorBox('Hunch storage unavailable','Some recent events could not be flushed.')).finally(()=>{closed=true;tray?.destroy();app.quit();});});
app.on('window-all-closed',()=>{/* Tray owns lifecycle; closing the panel never stops collection. */});
app.on('will-quit',()=>{if(hitboxTimer)clearInterval(hitboxTimer);globalShortcut.unregisterAll();});
