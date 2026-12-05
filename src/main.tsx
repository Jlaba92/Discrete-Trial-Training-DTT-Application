import React, { useEffect, useRef, useState } from 'react';



import { createRoot } from 'react-dom/client';



import './style.css';








type AppIconName = 'clipboard'|'users'|'images'|'trials'|'chart'|'database'|'save'|'copy'|'play';
function AppIcon({name,size=19}:{name:AppIconName;size?:number}){
 const common={width:size,height:size,viewBox:'0 0 24 24',fill:'none',stroke:'currentColor',strokeWidth:2,strokeLinecap:'round' as const,strokeLinejoin:'round' as const,'aria-hidden':true as const,style:{flexShrink:0}};
 const shapes:Record<AppIconName,React.ReactNode>={
 clipboard:<><rect x="8" y="4" width="12" height="18" rx="2"/><path d="M8 8H6a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h2"/><rect x="10" y="2" width="8" height="5" rx="1"/><path d="M11 12h6M11 16h6"/></>,
 users:<><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/></>,
 images:<><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/></>,
 trials:<><path d="m3 6 2 2 4-4M13 6h8M3 13l2 2 4-4M13 13h8M3 20l2 2 4-4M13 20h8"/></>,
 chart:<><path d="M3 3v18h18M7 16l5-5 4 3 5-7"/></>,
 database:<><ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M3 5v14c0 1.7 4 3 9 3s9-1.3 9-3V5M3 12c0 1.7 4 3 9 3s9-1.3 9-3"/></>,
 save:<><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2Z"/><path d="M17 21v-8H7v8M7 3v5h8"/></>,
 copy:<><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2M14 11v6M11 14h6"/></>,
 play:<path d="m8 5 11 7-11 7V5Z"/>
 };
 return <svg {...common}>{shapes[name]}</svg>;
}

type Category = string;



type Stimulus = { id: string; name: string; url: string; category: Category };



const DEFAULT_CATEGORIES:Category[]=[];



const inferCategory=(name:string, available:Category[], fallback:Category):Category => {

  const prefix=name.toLowerCase().split(/[ _.-]/)[0].replace(/s$/,'');

  return available.find(c=>c.toLowerCase()===prefix) || fallback;

};



type Trial = { number: number; time: string; target: string; selected: string; correct: boolean; prompt: string; latencyMs: number; audioPlayed: boolean; voided: boolean };



const PROMPTS = ['Independent', 'Gestural', 'Verbal', 'Model', 'Partial physical', 'Full physical'];



const seed: Stimulus[] = [];



type Student = {id:string;name:string};
type PhaseAnnotation = {id:string;sessionId?:string;date?:string;label:string};
type SavedProgram = {phaseAnnotations?:PhaseAnnotation[];studentId?:string|null;id:string;name:string;target:string;arraySize:number;promptLevels:string[];prompt:string;reinforcePrompted:boolean;audioId:string|null;imageIds?:string[];masteryPercent?:number;masterySessions?:number|null;masteryDays?:number|null;errorCorrectionCount?:number;errorCorrectionPrompt?:string;therapistMode?:boolean};



type TrialEdit = {trialIndex:number;time:string;before:{correct:boolean;selected:string;prompt:string;voided:boolean};after:{correct:boolean;selected:string;prompt:string;voided:boolean}};
type SavedSession = {studentId?:string|null;id:string;program:string;programId?:string|null;time:string;trials:Trial[];edits?:TrialEdit[]};

type MediaEntry = {id:string;name:string;kind:'image'|'audio';blob:Blob;category?:Category};



const DB_NAME='dtt-local-media';



function mediaDb():Promise<IDBDatabase>{return new Promise((resolve,reject)=>{const req=indexedDB.open(DB_NAME,1);req.onupgradeneeded=()=>{req.result.createObjectStore('media',{keyPath:'id'});};req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);});}



async function mediaPut(entry:MediaEntry){const db=await mediaDb();return new Promise<void>((resolve,reject)=>{const tx=db.transaction('media','readwrite');tx.objectStore('media').put(entry);tx.oncomplete=()=>{db.close();resolve();};tx.onerror=()=>{db.close();reject(tx.error);};});}



async function mediaAll():Promise<MediaEntry[]>{const db=await mediaDb();return new Promise((resolve,reject)=>{const tx=db.transaction('media','readonly');const req=tx.objectStore('media').getAll();req.onsuccess=()=>{db.close();resolve(req.result as MediaEntry[]);};req.onerror=()=>{db.close();reject(req.error);};});}



async function mediaDelete(id:string){

  const db=await mediaDb();

  return new Promise<void>((resolve,reject)=>{

    const tx=db.transaction('media','readwrite');

    tx.objectStore('media').delete(id);

    tx.oncomplete=()=>{db.close();resolve();};

    tx.onerror=()=>{db.close();reject(tx.error);};

    tx.onabort=()=>{db.close();reject(tx.error);};

  });

}





type BackupMedia = {id:string;name:string;kind:'image'|'audio';category?:Category;mime:string;data:string};
type DttBackup = {format:'dtt-workspace-backup';version:1|2;createdAt:string;programs:SavedProgram[];sessions:SavedSession[];categories:Category[];media:BackupMedia[];students?:Student[]};

const blobAsDataUrl=(blob:Blob):Promise<string>=>new Promise((resolve,reject)=>{
  const reader=new FileReader();reader.onload=()=>resolve(String(reader.result));reader.onerror=()=>reject(reader.error);reader.readAsDataURL(blob);
});
const dataUrlAsBlob=(data:string):Blob=>{
  const match=/^data:([^;,]*)(?:;base64)?,(.*)$/s.exec(data);
  if(!match||!data.includes(';base64,'))throw new Error('Invalid media encoding');
  const raw=atob(match[2]);const bytes=new Uint8Array(raw.length);
  for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i);
  return new Blob([bytes],{type:match[1]||'application/octet-stream'});
};
async function replaceAllMedia(entries:MediaEntry[]):Promise<void>{
  const db=await mediaDb();
  return new Promise<void>((resolve,reject)=>{
    const tx=db.transaction('media','readwrite');const store=tx.objectStore('media');
    store.clear();for(const entry of entries)store.put(entry);
    tx.oncomplete=()=>{db.close();resolve();};
    tx.onerror=()=>{const err=tx.error;db.close();reject(err);};
    tx.onabort=()=>{const err=tx.error;db.close();reject(err);};
  });
}

const readJSON=<T,>(key:string,fallback:T):T=>{try{const raw=localStorage.getItem(key);return raw?JSON.parse(raw) as T:fallback;}catch{return fallback;}};



const uid = () => crypto.randomUUID();

const mix = <T,>(items:T[]):T[] => {

  const result=[...items];

  for(let i=result.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[result[i],result[j]]=[result[j],result[i]];}

  return result;

};



function App(){



 const [page,setPage] = useState<'students'|'setup'|'run'|'results'|'graphs'|'library'|'history'|'data'>('students');



 const [program,setProgram] = useState('Receptive Identification — Animals');



 const [stimuli,setStimuli] = useState<Stimulus[]>(seed);



 const [target,setTarget] = useState<Category>('');

 const [categories,setCategories] = useState<Category[]>(()=>readJSON('dtt-categories',DEFAULT_CATEGORIES));

 const [newCategory,setNewCategory] = useState('');

 const [activeProgramId,setActiveProgramId] = useState<string|null>(null);

 const [selectedProgramId,setSelectedProgramId] = useState('');
 const [graphProgramId,setGraphProgramId] = useState('');
 const [graphXAxis,setGraphXAxis] = useState<'session'|'date'>('session');
 const [graphStartDate,setGraphStartDate] = useState('');
 const [graphEndDate,setGraphEndDate] = useState('');
 const [phaseSessionId,setPhaseSessionId]=useState('');
 const [phaseDate,setPhaseDate]=useState('');
 const [phasePlacement,setPhasePlacement]=useState<'date'|'session'>('date');
 const [phaseLabel,setPhaseLabel]=useState('Intervention');
 const [editingPhaseId,setEditingPhaseId]=useState<string|null>(null);
 const [editingPhaseLabel,setEditingPhaseLabel]=useState('');
 const sessionRunId=useRef<string|null>(null);

 // null means all images in the shared library are included (legacy programs).

 const [includedImageIds,setIncludedImageIds] = useState<string[]|null>(null);

 const [uploadCategory,setUploadCategory] = useState<Category>('');
 const [libraryCategory,setLibraryCategory] = useState('all');
 const [librarySearch,setLibrarySearch] = useState('');
 const [libraryPage,setLibraryPage] = useState(1);
 const [libraryPageSize,setLibraryPageSize] = useState(24);
 const [librarySelected,setLibrarySelected] = useState<string[]>([]);
 const [libraryScope,setLibraryScope] = useState<'all'|'included'|'excluded'>('all');



 const [arraySize,setArraySize] = useState(3);



 const [promptLevels,setPromptLevels] = useState<string[]>(['Independent','Gestural','Partial physical','Full physical']);



 const [prompt,setPrompt] = useState('Independent');
 const [errorCorrectionCount,setErrorCorrectionCount] = useState(0);
 const [errorCorrectionPrompt,setErrorCorrectionPrompt] = useState('Model');
 const [therapistMode,setTherapistMode] = useState(true);
 const correctionsRemainingRef=useRef(0);
 const responseLockedRef=useRef(false);



 const [audioId,setAudioId] = useState<string|null>(null);



 const [audioLibrary,setAudioLibrary] = useState<{id:string;name:string;url:string}[]>([]);



 const [students,setStudents] = useState<Student[]>(()=>readJSON('dtt-students',[]));
 const [studentId,setStudentId] = useState<string>(()=>localStorage.getItem('dtt-active-student')||'');
 const [studentName,setStudentName] = useState('');
 const [editingStudentId,setEditingStudentId] = useState<string|null>(null);
 const [editingStudentName,setEditingStudentName] = useState('');
 const [templateProgramId,setTemplateProgramId] = useState('');
 const activeStudent=students.find(x=>x.id===studentId);
 const studentPrograms=(programs:SavedProgram[])=>programs.filter(p=>p.studentId===studentId);
 const studentSessions=(sessions:SavedSession[])=>sessions.filter(x=>x.studentId===studentId);
 const [savedPrograms,setSavedPrograms] = useState<SavedProgram[]>(()=>readJSON('dtt-programs',[]));



 const [sessionHistory,setSessionHistory] = useState<SavedSession[]>(()=>readJSON('dtt-sessions',[]));
 const [historySessionId,setHistorySessionId] = useState<string|null>(null);
 const [editingTrial,setEditingTrial] = useState<number|null>(null);
 const [editCorrect,setEditCorrect] = useState(true);
 const [editNoResponse,setEditNoResponse] = useState(false);
 const [editPrompt,setEditPrompt] = useState('Independent');
 const [editVoided,setEditVoided] = useState(false);
 const [historyProgramFilter,setHistoryProgramFilter] = useState('all');



 const [status,setStatus] = useState('Loading local media…');
 const [backupBusy,setBackupBusy] = useState(false);
 const restoreInputRef=useRef<HTMLInputElement|null>(null);



 const [ready,setReady] = useState(false);



 const [audioName,setAudioName] = useState('No clip selected');



 const [reinforcePrompted,setReinforcePrompted] = useState(true);



 const [trials,setTrials] = useState<Trial[]>([]);



 const [choice,setChoice] = useState<string|null>(null);



 const [array,setArray] = useState<Stimulus[]>([]);



 const [audioBusy,setAudioBusy] = useState(false);



 const [audioError,setAudioError] = useState('');



 const startAt=useRef(performance.now());
 const activeRunRef=useRef(false);
 const [therapistOpen,setTherapistOpen]=useState(false);
 const [sessionPaused,setSessionPaused]=useState(false);
 const pausedRef=useRef(false);
 const pauseStartedRef=useRef<number|null>(null);
 const advanceEpochRef=useRef(0);
 const lastInitialRef=useRef<{array:Stimulus[];startedAt:number;number:number}|null>(null);
 const trialCountRef=useRef(0);
 const openTherapist=()=>{setTherapistOpen(true);pauseSession();};
 const pauseSession=()=>{if(!pausedRef.current){pausedRef.current=true;pauseStartedRef.current=performance.now();setSessionPaused(true);advanceEpochRef.current++;}};
 const resumeSession=()=>{if(pausedRef.current){if(pauseStartedRef.current!==null)startAt.current+=performance.now()-pauseStartedRef.current;pauseStartedRef.current=null;pausedRef.current=false;setSessionPaused(false);}};
 const closeTherapist=()=>{setTherapistOpen(false);resumeSession();if(choice!==null&&!responseLockedRef.current){if(correctionsRemainingRef.current>0){setChoice(null);startAt.current=performance.now();}else{prepare(currentImages);}}};
 const confirmEndSession=()=>{pauseSession();if(window.confirm('End this session and save the recorded trials?')){setTherapistOpen(false);endSession();}else if(!therapistOpen)resumeSession();};
 const undoResponse=()=>{
   if(!lastInitialRef.current){alert('No initial response is available to undo.');return;}
   const snapshot=lastInitialRef.current;
   if(trialCountRef.current!==snapshot.number){alert('Only the most recent initial response can be undone.');return;}
   advanceEpochRef.current++;
   correctionsRemainingRef.current=0;
   responseLockedRef.current=false;
   setAudioBusy(false);
   setTrials(prev=>prev.slice(0,-1));trialCountRef.current=Math.max(0,trialCountRef.current-1);
   setArray(snapshot.array);setChoice(null);
   startAt.current=performance.now();pauseStartedRef.current=performance.now();
   lastInitialRef.current=null;
 };
 const recordNoResponse=()=>{
   if(!activeRunRef.current||!pausedRef.current||choice!==null||responseLockedRef.current){alert('Wait until the current response finishes before recording No Response.');return;}
   lastInitialRef.current={array:[...array],startedAt:startAt.current,number:trialCountRef.current+1};
   const latency=Math.max(0,Math.round((pauseStartedRef.current??performance.now())-startAt.current));
   trialCountRef.current++;
   setTrials(prev=>[...prev,{number:trialCountRef.current,time:new Date().toISOString(),target,selected:'No response',correct:false,prompt,latencyMs:latency,audioPlayed:false,voided:false}]);
   correctionsRemainingRef.current=0;
   advanceEpochRef.current++;
   prepare(currentImages);
   pauseStartedRef.current=performance.now();
 };



 const audioRef=useRef<HTMLAudioElement|null>(null);



 const fileUrls=useRef<string[]>([]);



 useEffect(()=>{let alive=true;mediaAll().then(entries=>{if(!alive)return;const images:Stimulus[]=[];const sounds:{id:string;name:string;url:string}[]=[];for(const e of entries){const url=URL.createObjectURL(e.blob);fileUrls.current.push(url);if(e.kind==='image')images.push({id:e.id,name:e.name,url,category:e.category||inferCategory(e.name, categories, 'cat')});else sounds.push({id:e.id,name:e.name,url});}setStimuli(images);setAudioLibrary(sounds);setCategories(prev=>Array.from(new Set([...prev,...images.map(i=>i.category)])));setTarget(t=>images.some(i=>i.category===t)?t:images[0]?.category||'');setReady(true);setStatus('Media stored locally on this device');}).catch(()=>{setReady(true);setStatus('Unable to open local storage. Do not record data.');});return()=>{alive=false;fileUrls.current.forEach(URL.revokeObjectURL);};},[]);



 useEffect(()=>{localStorage.setItem('dtt-categories',JSON.stringify(categories));},[categories]);

 useEffect(()=>{localStorage.setItem('dtt-programs',JSON.stringify(savedPrograms));},[savedPrograms]);
 useEffect(()=>{localStorage.setItem('dtt-students',JSON.stringify(students));},[students]);
 useEffect(()=>{localStorage.setItem('dtt-active-student',studentId);},[studentId]);



 useEffect(()=>{localStorage.setItem('dtt-sessions',JSON.stringify(sessionHistory));},[sessionHistory]);



 const exportWorkspace=async()=>{
  if(backupBusy||!ready)return;
  setBackupBusy(true);
  try{
    const entries=await mediaAll();
    const media:BackupMedia[]=[];
    for(const entry of entries){
      media.push({id:entry.id,name:entry.name,kind:entry.kind,category:entry.category,mime:entry.blob.type,data:await blobAsDataUrl(entry.blob)});
    }
    const backup:DttBackup={format:'dtt-workspace-backup',version:2,students,createdAt:new Date().toISOString(),programs:savedPrograms,sessions:sessionHistory,categories,media};
    const blob=new Blob([JSON.stringify(backup)],{type:'application/json'});
    const url=URL.createObjectURL(blob);const anchor=document.createElement('a');
    anchor.href=url;anchor.download='dtt-backup-'+new Date().toISOString().slice(0,10)+'.json';
    document.body.appendChild(anchor);anchor.click();anchor.remove();
    setTimeout(()=>URL.revokeObjectURL(url),60000);
    setStatus('Backup downloaded. Store it securely; the file is NOT encrypted.');
  }catch(error){console.error('Backup failed',error);setStatus('Backup failed. No stored data was changed.');}
  finally{setBackupBusy(false);}
 };
 const restoreWorkspace=async(file?:File)=>{
  if(!file||backupBusy||!ready)return;
  setBackupBusy(true);
  try{
    const raw=JSON.parse(await file.text()) as Partial<DttBackup>;
    if(raw.format!=='dtt-workspace-backup'||(raw.version!==1&&raw.version!==2)||
       !Array.isArray(raw.programs)||!Array.isArray(raw.sessions)||
       !Array.isArray(raw.categories)||!Array.isArray(raw.media))throw new Error('Not a supported DTT backup');
    if(!raw.programs.every(p=>p&&typeof p.id==='string'&&typeof p.name==='string')||
       !raw.sessions.every(x=>x&&typeof x.id==='string'&&Array.isArray(x.trials))||
       !raw.categories.every(c=>typeof c==='string')||
       !raw.media.every(m=>m&&typeof m.id==='string'&&typeof m.name==='string'&&
         (m.kind==='image'||m.kind==='audio')&&typeof m.data==='string'))throw new Error('Invalid backup contents');
    if(raw.version===2&&(!Array.isArray(raw.students)||!raw.students.every(x=>x&&typeof x.id==='string'&&typeof x.name==='string')))throw new Error('Invalid student profiles');
    const entries:MediaEntry[]=raw.media.map(m=>({id:m.id,name:m.name,kind:m.kind,category:m.category,blob:dataUrlAsBlob(m.data)}));
    const confirmed=window.confirm(`Restore backup from ${raw.createdAt||'unknown date'}?\n\nThis REPLACES all current programs, session history, image categories, images and audio on this device.\n\nExport your current workspace first if you want to keep it.`);
    if(!confirmed){setStatus('Restore cancelled; existing data unchanged.');return;}
    // Media is replaced in one IndexedDB transaction. Local settings are written only after it succeeds.
    await replaceAllMedia(entries);
    localStorage.setItem('dtt-programs',JSON.stringify(raw.programs));
    localStorage.setItem('dtt-sessions',JSON.stringify(raw.sessions));
    localStorage.setItem('dtt-categories',JSON.stringify(raw.categories));
    localStorage.setItem('dtt-students',JSON.stringify(raw.students||[]));
    localStorage.removeItem('dtt-active-student');
    window.location.reload();
  }catch(error){console.error('Restore failed',error);alert('Restore failed: '+(error instanceof Error?error.message:'Unknown error')+'. Please check your backup file.');setStatus('Restore failed. Review your backup file.');}
  finally{setBackupBusy(false);}
 };

 const selectStudent=(id:string)=>{
   if(page==='run'){alert('End the current session before switching students.');return;}
   setStudentId(id);setActiveProgramId(null);setSelectedProgramId('');setGraphProgramId('');
   setHistorySessionId(null);setHistoryProgramFilter('all');setIncludedImageIds(null);
   setProgram('New skill program');setPage('setup');
 };
 const addStudent=()=>{
   const name=studentName.trim();if(!name)return;
   if(students.some(x=>x.name.toLocaleLowerCase()===name.toLocaleLowerCase())){alert('A student with that learner ID already exists.');return;}
   const id=uid();setStudents(prev=>[...prev,{id,name}]);setStudentName('');selectStudent(id);
 };
 const beginEditStudent=(st:Student)=>{setEditingStudentId(st.id);setEditingStudentName(st.name);};
 const saveStudentName=(id:string)=>{
   const name=editingStudentName.trim();
   if(!name){alert('Enter a non-identifying learner ID.');return;}
   if(students.some(st=>st.id!==id&&st.name.trim().toLocaleLowerCase()===name.toLocaleLowerCase())){alert('A student with that learner ID already exists.');return;}
   setStudents(prev=>prev.map(st=>st.id===id?{...st,name}:st));
   setEditingStudentId(null);setEditingStudentName('');
 };
 const deleteStudent=(st:Student)=>{
   if(page==='run'){alert('End the current session before deleting a student.');return;}
   const programCount=savedPrograms.filter(p=>p.studentId===st.id).length;
   const sessionCount=sessionHistory.filter(x=>x.studentId===st.id).length;
   const message=`Are you sure you want to delete the profile for "${st.name}"?\n\nThis will permanently delete ${programCount} assigned program(s) and ${sessionCount} saved session(s), including their performance history.\n\nShared images and audio will NOT be deleted.\n\nThis cannot be undone unless you restore a previous backup.`;
   if(!window.confirm(message))return;
   setSavedPrograms(prev=>prev.filter(p=>p.studentId!==st.id));
   setSessionHistory(prev=>prev.filter(x=>x.studentId!==st.id));
   setStudents(prev=>prev.filter(x=>x.id!==st.id));
   if(editingStudentId===st.id){setEditingStudentId(null);setEditingStudentName('');}
   if(studentId===st.id){setStudentId('');setActiveProgramId(null);setSelectedProgramId('');setGraphProgramId('');setHistorySessionId(null);setHistoryProgramFilter('all');setIncludedImageIds(null);setTemplateProgramId('');setProgram('New skill program');}
   else if(templateProgramId&&savedPrograms.some(p=>p.id===templateProgramId&&p.studentId===st.id))setTemplateProgramId('');
 };
 const assignTemplate=()=>{
   if(!activeStudent||!templateProgramId)return;
   const source=savedPrograms.find(p=>p.id===templateProgramId);if(!source)return;
   if(studentPrograms(savedPrograms).some(p=>p.name.toLocaleLowerCase()===source.name.toLocaleLowerCase())){alert('This student already has a program with that name.');return;}
   const id=uid();
   const copy:SavedProgram={...source,id,studentId,phaseAnnotations:[]};
   setSavedPrograms(prev=>[...prev,copy]);
   // Load the newly assigned copy immediately; React state has not updated yet.
   setActiveProgramId(id);setSelectedProgramId(id);setProgram(copy.name);
   setTarget(categories.includes(copy.target)?copy.target:(stimuli.find(s=>s.id===copy.target)?.category||copy.target));
   setArraySize(copy.arraySize);setPromptLevels([...copy.promptLevels]);setPrompt(copy.prompt);
   setErrorCorrectionCount(copy.errorCorrectionCount??0);setErrorCorrectionPrompt(copy.errorCorrectionPrompt??'Model');setTherapistMode(copy.therapistMode??true);
   setReinforcePrompted(copy.reinforcePrompted);chooseAudio(copy.audioId);
   setIncludedImageIds(Array.isArray(copy.imageIds)?copy.imageIds.filter(x=>stimuli.some(s=>s.id===x)):null);
   setTemplateProgramId('');setStatus('Program copied and loaded for this student. Session data will remain separate.');
 };
 const chooseAudio=(id:string|null,library=audioLibrary)=>{setAudioId(id);const item=library.find(x=>x.id===id);setAudioName(item?.name||'No clip selected');audioRef.current=item?new Audio(item.url):null;if(audioRef.current)audioRef.current.preload='auto';};



 const currentImages = stimuli.filter(s => includedImageIds === null || includedImageIds.includes(s.id));
 const imageIncluded=(id:string)=>includedImageIds===null||includedImageIds.includes(id);
 const libraryFiltered=stimuli.filter(s=>
   (libraryCategory==='all'||s.category===libraryCategory) &&
   (libraryScope==='all'||(libraryScope==='included'?imageIncluded(s.id):!imageIncluded(s.id))) &&
   s.name.toLocaleLowerCase().includes(librarySearch.trim().toLocaleLowerCase())
 ).sort((a,b)=>a.category.localeCompare(b.category)||a.name.localeCompare(b.name));
 const libraryPages=Math.max(1,Math.ceil(libraryFiltered.length/libraryPageSize));
 const visibleLibrary=libraryFiltered.slice((Math.min(libraryPage,libraryPages)-1)*libraryPageSize,Math.min(libraryPage,libraryPages)*libraryPageSize);
 const selectedVisible=visibleLibrary.filter(s=>librarySelected.includes(s.id));
 const bulkProgram=(ids:string[],include:boolean)=>{
   const idsSet=new Set(ids);
   setIncludedImageIds(prev=>{
     const old=prev===null?stimuli.map(s=>s.id):prev;
     return include?Array.from(new Set([...old,...ids])):old.filter(id=>!idsSet.has(id));
   });
   setStatus(`${ids.length} image(s) ${include?'added to':'removed from'} current program. Click Save Skill Program to keep changes.`);
 };
 const renameImage=async(s:Stimulus,name:string)=>{
   const clean=name.trim();
   if(!clean||clean===s.name)return;
   try{
     const db=await mediaDb();
     const entry=await new Promise<MediaEntry|undefined>((resolve,reject)=>{
       const tx=db.transaction('media','readonly');const req=tx.objectStore('media').get(s.id);
       req.onsuccess=()=>resolve(req.result as MediaEntry|undefined);req.onerror=()=>reject(req.error);
     });
     db.close();
     if(!entry)throw new Error('Image not found');
     await mediaPut({...entry,name:clean});
     setStimuli(prev=>prev.map(x=>x.id===s.id?{...x,name:clean}:x));
     setStatus('Image name saved locally');
   }catch(e){console.error(e);setStatus('Could not save image name');}
 };


 const makeProgram = (id:string):SavedProgram => ({

   studentId,id,name:program.trim(),target,arraySize,promptLevels:[...promptLevels],prompt,

   reinforcePrompted,audioId,imageIds:currentImages.map(s=>s.id),
   errorCorrectionCount,errorCorrectionPrompt,therapistMode,
    masteryPercent:savedPrograms.find(p=>p.id===id)?.masteryPercent ?? 80,
    masterySessions:savedPrograms.find(p=>p.id===id)?.masterySessions ?? 3,
    masteryDays:savedPrograms.find(p=>p.id===id)?.masteryDays ?? null,
    phaseAnnotations:savedPrograms.find(p=>p.id===id)?.phaseAnnotations ?? []

 });

 // The check mark is derived from the actual saved configuration, not a timer.

 // Any unsaved change to program settings or included images removes it immediately.

 const savedActiveProgram = savedPrograms.find(p=>p.id===activeProgramId);

 const currentConfig = activeProgramId ? makeProgram(activeProgramId) : null;

 const sameImageIds = (a:string[],b:string[]) =>

   a.length===b.length && [...a].sort().every((id,i)=>id===[...b].sort()[i]);

 const isProgramSaved = !!(savedActiveProgram && currentConfig &&

   savedActiveProgram.name===currentConfig.name &&

   savedActiveProgram.target===currentConfig.target &&

   savedActiveProgram.arraySize===currentConfig.arraySize &&

   JSON.stringify(savedActiveProgram.promptLevels)===JSON.stringify(currentConfig.promptLevels) &&

   savedActiveProgram.prompt===currentConfig.prompt &&

   savedActiveProgram.reinforcePrompted===currentConfig.reinforcePrompted &&

   savedActiveProgram.audioId===currentConfig.audioId &&
   (savedActiveProgram.errorCorrectionCount??0)===errorCorrectionCount &&
   (savedActiveProgram.errorCorrectionPrompt??'Model')===errorCorrectionPrompt &&
   (savedActiveProgram.therapistMode??true)===therapistMode &&

   sameImageIds(savedActiveProgram.imageIds ?? stimuli.map(s=>s.id),currentConfig.imageIds ?? []));

 const duplicateProgramName = (excludeId:string|null) => savedPrograms.some(p =>

   p.id !== excludeId && p.studentId===studentId && p.name.trim().toLocaleLowerCase() === program.trim().toLocaleLowerCase()

 );

 const canSave = () => {

   if(!ready){alert('Local media is still loading. Please try again.');setStatus('Wait for local media to finish loading');return false;}

   if(!program.trim()){alert('Enter a program name before saving.');setStatus('Program name is required');return false;}

   // Saving settings must work even when images are missing or temporarily excluded.

   // Start session separately validates that enough target/distractor images exist.

   return true;

 };

 const saveProgram=()=>{

   if(!canSave())return;

   const editingId = activeProgramId && savedPrograms.some(p=>p.id===activeProgramId)

     ? activeProgramId : null;

   if(!editingId){

     const sameName=savedPrograms.find(p=>p.studentId===studentId&&p.name.trim().toLocaleLowerCase()===program.trim().toLocaleLowerCase());

     if(sameName){

       alert(`"${sameName.name}" already exists. Select it from Saved programs to load it before editing.`);

       setStatus('Load the existing program before saving changes');

       return;

     }

     saveAsNewProgram();return;

   }

   if(duplicateProgramName(editingId)){

     alert('A different saved program already has this name. Choose a different name.');

     setStatus('Program name already exists');return;

   }

   setSavedPrograms(prev=>prev.map(p=>p.id===editingId?makeProgram(editingId):p));

   setSelectedProgramId(editingId);

   setStatus('Changes saved to current program: '+program.trim());

 };

 const saveAsNewProgram=()=>{

   if(!canSave())return;

   if(duplicateProgramName(null)){

     alert('A saved program with this name already exists. Use Save Skill Program to update the loaded program, or choose a different name.');

     setStatus('Program name already exists');return;

   }

   const id=uid();setSavedPrograms(prev=>[...prev,makeProgram(id)]);

   setActiveProgramId(id);setSelectedProgramId(id);

   setStatus('Saved as a new program: '+program.trim());

 };

 const loadProgram=(id:string)=>{

   const p=savedPrograms.find(x=>x.id===id&&x.studentId===studentId);if(!p)return;

   setActiveProgramId(id);setSelectedProgramId(id);setProgram(p.name);

   setTarget(categories.includes(p.target)?p.target:(stimuli.find(s=>s.id===p.target)?.category||p.target));

   setArraySize(p.arraySize);setPromptLevels(p.promptLevels);setPrompt(p.prompt);
   setErrorCorrectionCount(p.errorCorrectionCount??0);setErrorCorrectionPrompt(p.errorCorrectionPrompt??'Model');setTherapistMode(p.therapistMode??true);

   setReinforcePrompted(p.reinforcePrompted);chooseAudio(p.audioId);

   // Existing programs created before this update included the entire library.

   setIncludedImageIds(Array.isArray(p.imageIds)?p.imageIds.filter(x=>stimuli.some(s=>s.id===x)):null);

   setStatus('Program loaded');

 };

 const deleteProgram=(id:string)=>{

   const p=savedPrograms.find(x=>x.id===id&&x.studentId===studentId);if(!p)return;

   if(!window.confirm(`Delete saved program "${p.name}"? Images and session history will be kept.`))return;

   setSavedPrograms(prev=>prev.filter(x=>x.id!==id));

   if(activeProgramId===id)setActiveProgramId(null);

   setSelectedProgramId('');setStatus('Program deleted; shared images were kept');

 };

 const removeFromProgram=(id:string)=>{

   setIncludedImageIds(prev=>(prev===null?stimuli.map(s=>s.id):prev).filter(x=>x!==id));

   setStatus('Image removed from current program. Click Save Skill Program to keep this change.');

 };

 const removeFromLibrary=async(s:Stimulus)=>{

   const confirmed=window.confirm(`Permanently delete "${s.name}" from the shared image library?\n\nThis image will also be removed from EVERY saved program that uses it. This cannot be undone.`);

   if(!confirmed)return;

   try{

     // Only change the UI after IndexedDB confirms permanent deletion.

     await mediaDelete(s.id);

     setStimuli(prev=>prev.filter(x=>x.id!==s.id));

     setIncludedImageIds(prev=>prev===null?null:prev.filter(id=>id!==s.id));

     setSavedPrograms(prev=>prev.map(p=>({

       ...p,

       ...(Array.isArray(p.imageIds)?{imageIds:p.imageIds.filter(id=>id!==s.id)}:{})

     })));

     if(!stimuli.some(x=>x.id!==s.id&&x.category===target)){

       const nextTarget=stimuli.find(x=>x.id!==s.id)?.category;

       if(nextTarget)setTarget(nextTarget);

     }

     URL.revokeObjectURL(s.url);

     fileUrls.current=fileUrls.current.filter(url=>url!==s.url);

     setStatus(`Permanently deleted "${s.name}" from the library and all programs.`);

   }catch(error){

     console.error('Library image deletion failed:',error);

     setStatus('Could not delete image from device storage. No images were removed.');

   }

 };

 const addToProgram=(id:string)=>{

   setIncludedImageIds(prev=>Array.from(new Set([...(prev===null?stimuli.map(s=>s.id):prev),id])));

   setStatus('Image added to current program. Save the program to keep this change.');

 };



 const endSession=()=>{
   activeRunRef.current=false;advanceEpochRef.current++;pausedRef.current=false;setSessionPaused(false);
   correctionsRemainingRef.current=0;responseLockedRef.current=false;
    if(trials.length){
      const id=sessionRunId.current || uid();
      sessionRunId.current=id;
      const record:SavedSession={id,studentId,program,programId:activeProgramId,time:new Date().toISOString(),trials:[...trials]};
      setSessionHistory(prev=>prev.some(x=>x.id===id)?prev.map(x=>x.id===id?record:x):[...prev,record]);
    }
    setPage('results');
  };
  const toggleVoid=(index:number)=>{
    const updated=trials.map((x,i)=>i===index?{...x,voided:!x.voided}:x);
    setTrials(updated);
    if(sessionRunId.current){
      const id=sessionRunId.current;
      setSessionHistory(prev=>prev.map(x=>x.id===id?{...x,trials:updated}:x));
    }
  };
  const updateMastery=(id:string,field:'masteryPercent'|'masterySessions'|'masteryDays',value:number|null)=>{
    setSavedPrograms(prev=>prev.map(p=>p.id===id?{...p,[field]:value}:p));
  };
  // Compare phase dates regardless of whether the annotation was added by
  // calendar date or by selecting a session.
  const phaseAnnotationDay=(a:PhaseAnnotation):string|null=>{
    if(a.date)return a.date;
    const session=graphSessions.find(s=>s.id===a.sessionId);
    if(!session)return null;
    const d=new Date(session.date);
    return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
  };
  const addPhaseAnnotation=()=>{
    if(!graphProgramId||!phaseLabel.trim())return;
    if(phasePlacement==='date'&&!/^\d{4}-\d{2}-\d{2}$/.test(phaseDate))return;
    if(phasePlacement==='session'&&!phaseSessionId)return;
    const selectedDay=phasePlacement==='date'?phaseDate:phaseAnnotationDay({id:'',sessionId:phaseSessionId,label:''});
    if(selectedDay&&(graphProgram?.phaseAnnotations||[]).some(a=>phaseAnnotationDay(a)===selectedDay)){
      alert('A phase change already exists for this date. Please choose another date or edit the existing phase change.');
      return;
    }
    const label=phaseLabel.trim().slice(0,60);
    const annotation:PhaseAnnotation=phasePlacement==='date'
      ?{id:uid(),date:phaseDate,label}
      :{id:uid(),sessionId:phaseSessionId,label};
    setSavedPrograms(prev=>prev.map(p=>p.id===graphProgramId?{...p,phaseAnnotations:[...(p.phaseAnnotations||[]),annotation]}:p));
    setPhaseLabel('Intervention');
  };
  const changePhaseDate=(id:string,date:string)=>{
    if(!/^\d{4}-\d{2}-\d{2}$/.test(date))return;
    if((graphProgram?.phaseAnnotations||[]).some(a=>a.id!==id&&phaseAnnotationDay(a)===date)){
      alert('A phase change already exists for this date. Please choose another date.');
      return;
    }
    setSavedPrograms(prev=>prev.map(p=>p.id===graphProgramId?{...p,phaseAnnotations:(p.phaseAnnotations||[]).map(a=>a.id===id?{id:a.id,label:a.label,date}:a)}:p));
  };
  const renamePhaseAnnotation=(id:string)=>{
    const label=editingPhaseLabel.trim().slice(0,60);
    if(!label){alert('Enter a phase label.');return;}
    setSavedPrograms(prev=>prev.map(p=>p.id===graphProgramId?{...p,phaseAnnotations:(p.phaseAnnotations||[]).map(a=>a.id===id?{...a,label}:a)}:p));
    setEditingPhaseId(null);
    setEditingPhaseLabel('');
  };
  const deletePhaseAnnotation=(id:string)=>{
    if(!window.confirm('Delete this phase-change annotation? Session data will not be changed.'))return;
    setSavedPrograms(prev=>prev.map(p=>p.id===graphProgramId?{...p,phaseAnnotations:(p.phaseAnnotations||[]).filter(a=>a.id!==id)}:p));
  };
  const graphProgram=savedPrograms.find(p=>p.id===graphProgramId&&p.studentId===studentId);
  const graphSessions=graphProgram?studentSessions(sessionHistory).filter(s=>
    s.programId===graphProgram.id || (!s.programId && s.program===graphProgram.name)
  ).sort((a,b)=>a.time.localeCompare(b.time)).map(s=>{
    const valid=s.trials.filter(t=>!t.voided);
    return {id:s.id,date:s.time,valid:valid.length,correct:valid.filter(t=>t.correct).length,
      percent:valid.length?valid.filter(t=>t.correct).length/valid.length*100:null};
  }).filter(s=>s.percent!==null):[];
  const criterion=graphProgram?.masteryPercent ?? 80;
  // null = Not applicable; older programs retain their previous 3-session default.
  const requiredSessions=graphProgram?.masterySessions === null ? null : (graphProgram?.masterySessions ?? 3);
  const requiredDays=graphProgram?.masteryDays ?? null;
  let masteryStreak=0;
  for(let i=graphSessions.length-1;i>=0;i--){
    if(graphSessions[i].percent! < criterion)break;
    masteryStreak++;
  }
  // A calendar day meets the criterion only if every recorded valid session that day meets it.
  // Days must be consecutive dates (not merely consecutive days on which sessions occurred).
  const dailyResults=new Map<string,boolean>();
  for(const session of graphSessions){
    const date=new Date(session.date);
    const day=`${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`;
    dailyResults.set(day,(dailyResults.get(day) ?? true) && session.percent! >= criterion);
  }
  const dayEntries=[...dailyResults.entries()].sort((a,b)=>a[0].localeCompare(b[0]));
  let masteryDayStreak=0;
  for(let i=dayEntries.length-1;i>=0;i--){
    const [day,met]=dayEntries[i];
    if(!met)break;
    if(i<dayEntries.length-1){
      const next=new Date(dayEntries[i+1][0]+'T12:00:00');
      const current=new Date(day+'T12:00:00');
      const following=new Date(current);following.setDate(following.getDate()+1);
      if(following.toDateString()!==next.toDateString())break;
    }
    masteryDayStreak++;
  }
  const masteryMet=graphSessions.length>0 &&
    (requiredSessions===null || masteryStreak>=requiredSessions) &&
    (requiredDays===null || masteryDayStreak>=requiredDays) &&
    (requiredSessions!==null || requiredDays!==null || graphSessions[graphSessions.length-1].percent!>=criterion);
  const graphHeight=390,graphLeft=82,graphRight=32,graphTop=62,graphBottom=72;
  // Date view plots the earliest valid session on each local calendar day.
  // Mastery calculations and stored session history still use ALL sessions.
  const firstSessionByDay=new Map<string,(typeof graphSessions)[number]>();
  for(const session of graphSessions){
    const date=new Date(session.date);
    const day=`${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`;
    if(!firstSessionByDay.has(day))firstSessionByDay.set(day,session);
  }
  // Calendar date range is inclusive; blank endpoints mean no restriction.
  // Filtering affects the chart only, not saved sessions or mastery statistics.
  const invalidGraphDateRange=Boolean(graphStartDate&&graphEndDate&&graphStartDate>graphEndDate);
  const allDatePoints=[...firstSessionByDay.entries()];
  const plottedSessions=graphXAxis==='date'
    ? (invalidGraphDateRange?[]:allDatePoints.filter(([day])=>(!graphStartDate||day>=graphStartDate)&&(!graphEndDate||day<=graphEndDate)).map(([,session])=>session))
    : graphSessions;
  // Calendar mode uses one evenly spaced slot per actual calendar day, including
  // dates with no session. Date strings are advanced in UTC to avoid DST gaps.
  const calendarDay=(d:Date)=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
  const dateDays=graphXAxis==='date' && !invalidGraphDateRange ? (()=>{
    const first=graphStartDate || allDatePoints[0]?.[0] || graphEndDate;
    const last=graphEndDate || allDatePoints[allDatePoints.length-1]?.[0] || graphStartDate;
    if(!first||!last||first>last)return [] as string[];
    const days:string[]=[];
    let t=Date.parse(first+'T00:00:00Z');
    const end=Date.parse(last+'T00:00:00Z');
    // Guard against accidentally rendering decades of tiny labels.
    while(t<=end&&days.length<3660){days.push(new Date(t).toISOString().slice(0,10));t+=86400000;}
    return days;
  })():[];
  const graphWidth=graphXAxis==='date'?Math.max(420, 130+dateDays.length*40):800;
  const dateDayIndex=new Map(dateDays.map((day,i)=>[day,i]));
  const axisCount=graphXAxis==='date'?dateDays.length:plottedSessions.length;
  const gx=(i:number)=>graphLeft+24+(axisCount===1
    ? (graphWidth-graphLeft-graphRight-48)/2
    : i*(graphWidth-graphLeft-graphRight-48)/Math.max(1,axisCount-1));
  const pointX=(s:(typeof graphSessions)[number],i:number)=>graphXAxis==='date'?gx(dateDayIndex.get(calendarDay(new Date(s.date)))??i):gx(i);
  const gy=(pct:number)=>graphTop+(100-pct)*(graphHeight-graphTop-graphBottom)/100;
  // Session-number mode uses boundaries between observations. Calendar mode
  // instead places each phase line on the exact selected calendar date.
  const localDay=(iso:string)=>{
    const d=new Date(iso);
    return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
  };
  // Date mode only displays phase lines within the visible calendar range;
  // session-number mode retains between-session placement.
  const plotStart=graphLeft;
  const plotEnd=graphWidth-graphRight;
  const phaseLines=(graphProgram?.phaseAnnotations||[]).flatMap(a=>{
    const original=a.sessionId?graphSessions.find(s=>s.id===a.sessionId):undefined;
    const phaseDate=a.date||(original?localDay(original.date):'');
    if(!phaseDate)return [];
    // A phase starts at the beginning of its selected date. The boundary is
    // between the preceding calendar day and that day, not through a point.
    let index=plottedSessions.findIndex(s=>localDay(s.date)>=phaseDate);
    if(index<0)index=plottedSessions.length;
    let x:number;
    if(graphXAxis==='date'&&dateDays.length){
      // In calendar mode, a phase line belongs to its exact calendar date,
      // even if there is no observation on that day. Never move it between days.
      const dayIndex=dateDayIndex.get(phaseDate);
      if(dayIndex===undefined)return []; // Outside the selected visible date range.
      x=gx(dayIndex);
    }else if(plottedSessions.length){
      x=index===0?(plotStart+pointX(plottedSessions[0],0))/2
        :index>=plottedSessions.length?(pointX(plottedSessions[plottedSessions.length-1],plottedSessions.length-1)+plotEnd)/2
        :(pointX(plottedSessions[index-1],index-1)+pointX(plottedSessions[index],index))/2;
    }else return [];
    return [{...a,index,x,dateForLabel:`${phaseDate}T12:00:00`}];
  }).sort((a,b)=>a.x-b.x);
  const phaseBoundaryIndices=new Set(phaseLines.map(a=>a.index));
  // Missing calendar days must not be interpreted as observations; do not
  // connect a data line across them.
  const graphSegments:string[][]=[];
  plottedSessions.forEach((s,i)=>{
    const previous=plottedSessions[i-1];
    const separatedByEmptyDay=graphXAxis==='date'&&i>0&&
      (dateDayIndex.get(localDay(s.date))??0)-(dateDayIndex.get(localDay(previous.date))??0)>1;
    if(i===0||phaseBoundaryIndices.has(i)||separatedByEmptyDay)graphSegments.push([]);
    graphSegments[graphSegments.length-1].push(`${pointX(s,i)},${gy(s.percent!)}`);
  });
  // Labels sit above their corresponding phases rather than at the dividing line.
  const phaseLabels=phaseLines.map((phase,i)=>{
    const next=phaseLines.find((candidate,j)=>j>i&&candidate.x>phase.x);
    const right=next?next.x:graphWidth-graphRight;
    return {...phase,labelX:(phase.x+right)/2};
  });










 const prepare=(list=stimuli,t=target,n=arraySize)=>{



   const goal=mix(list.filter(s=>s.category===t))[0];



   if(!goal)return;



   const otherCategories=Array.from(new Set(list.map(s=>s.category))).filter(c=>c!==t);



   const distractors:Stimulus[]=[];



   // First use a different category for each available distractor slot.



   for(const c of mix(otherCategories)){



     if(distractors.length>=n-1)break;



     const exemplar=mix(list.filter(s=>s.category===c))[0];



     if(exemplar)distractors.push(exemplar);

   }



   const remaining=mix(list.filter(s=>s.category!==t&&!distractors.some(d=>d.id===s.id)));



   distractors.push(...remaining.slice(0,Math.max(0,n-1-distractors.length)));



   if(distractors.length<n-1){alert('Not enough distractor images from other categories for this array size.');return;}



   setArray(mix([goal,...distractors]));setChoice(null);setAudioBusy(false);setAudioError('');startAt.current=performance.now();



 };



 const changeCategory=async(s:Stimulus,category:Category)=>{



   try{const db=await mediaDb();const entry=await new Promise<MediaEntry>((resolve,reject)=>{const tx=db.transaction('media','readonly');const req=tx.objectStore('media').get(s.id);req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);});db.close();if(entry)await mediaPut({...entry,category});setStimuli(prev=>prev.map(x=>x.id===s.id?{...x,category}:x));}



   catch{setStatus('Could not save category change');}



 };



 const uploadImages=async(files:FileList|null)=>{



   if(!files)return;if(!categories.includes(uploadCategory)){setStatus('Create or select a category before importing images');return;}const added:Stimulus[]=[];



   try{for(const f of Array.from(files).filter(f=>f.type.startsWith('image/'))){const id=uid(),name=f.name.replace(/\.[^.]+$/,'').replace(/[\_-]/g,' ');const category=inferCategory(f.name,categories,uploadCategory);await mediaPut({id,name,kind:'image',blob:f,category});const url=URL.createObjectURL(f);fileUrls.current.push(url);added.push({id,name,url,category});}setStimuli(prev=>[...prev,...added]);setIncludedImageIds(prev=>prev===null?null:[...prev,...added.map(s=>s.id)]);setTarget(prev=>prev||added[0]?.category||'');setStatus(`${added.length} image(s) saved locally`);}catch{setStatus('Image import failed: check device storage');}



 };



 const normalizeAudioName = (name:string) => name.trim().normalize('NFC').toLocaleLowerCase();



 const uploadAudio=async(file?:File)=>{

   if(!file)return;

   if(!file.type.startsWith('audio/')&&!/\.(mp3|m4a|wav)$/i.test(file.name)){

     setAudioError('Please select an audio file.');return;

   }

   // Check the shared audio library before storing any new media.

   if(audioLibrary.some(a=>normalizeAudioName(a.name)===normalizeAudioName(file.name))){

     setAudioError(`An audio clip named "${file.name}" already exists. Rename the file before importing it.`);

     setStatus('Duplicate audio clip name — nothing was imported');

     return;

   }

   try{

     const id=uid();

     await mediaPut({id,name:file.name,kind:'audio',blob:file});

     const url=URL.createObjectURL(file);

     fileUrls.current.push(url);

     const updated=[...audioLibrary,{id,name:file.name,url}];

     setAudioLibrary(updated);

     chooseAudio(id,updated);

     setAudioError('');

     setStatus('Audio saved locally');

   }catch(error){

     console.error('Audio import failed:',error);

     setAudioError('Could not save audio locally.');

   }

 };



 const deleteAudio=async(id:string)=>{

   const clip=audioLibrary.find(a=>a.id===id);

   if(!clip)return;

   const affected=savedPrograms.filter(p=>p.audioId===id).length;

   const warning=affected

     ? `\n\nThis clip is used by ${affected} saved program(s). Those programs will have no audio selected after deletion.`

     : '';

   if(!window.confirm(`Permanently delete audio clip "${clip.name}" from this device?${warning}\n\nThis cannot be undone.`))return;

   try{

     await mediaDelete(id);

     const updated=audioLibrary.filter(a=>a.id!==id);

     setAudioLibrary(updated);

     if(audioId===id)chooseAudio(null,updated);

     setSavedPrograms(prev=>prev.map(p=>p.audioId===id?{...p,audioId:null}:p));

     URL.revokeObjectURL(clip.url);

     fileUrls.current=fileUrls.current.filter(url=>url!==clip.url);

     setAudioError('');

     setStatus(`Deleted audio clip "${clip.name}" from the shared library`);

   }catch(error){

     console.error('Audio deletion failed:',error);

     setAudioError('Could not delete audio clip from local storage.');

   }

 };



 const respond=async(id:string)=>{
   // Correction presentations are instructional only: they are never added to trials,
   // session history, CSV exports, or mastery calculations.
   if(responseLockedRef.current || choice!==null || audioBusy || !activeRunRef.current || pausedRef.current)return;
   const selectedStimulus=array.find(s=>s.id===id);
   if(!selectedStimulus)return;
   const isCorrection=correctionsRemainingRef.current>0;
   const isCorrect=selectedStimulus.category===target;
   const shouldPlay=!isCorrection && isCorrect && (reinforcePrompted||prompt==='Independent') && !!audioRef.current;
   const runId=sessionRunId.current;
   const epoch=advanceEpochRef.current;
   responseLockedRef.current=true;
   setChoice(id);
   setAudioBusy(shouldPlay);
   if(!isCorrection){
     lastInitialRef.current={array:[...array],startedAt:startAt.current,number:trialCountRef.current+1};
     trialCountRef.current++;
     setTrials(prev=>[...prev,{number:trialCountRef.current,time:new Date().toISOString(),target,
       selected:`${selectedStimulus.category}: ${selectedStimulus.name}`,correct:isCorrect,prompt,
       latencyMs:Math.round(performance.now()-startAt.current),audioPlayed:shouldPlay,voided:false}]);
     if(!isCorrect && errorCorrectionCount>0){
       correctionsRemainingRef.current=errorCorrectionCount;
       
     }
   }else{
     const remaining=correctionsRemainingRef.current-1;
     correctionsRemainingRef.current=remaining;
     
   }
   if(shouldPlay){
     try{
       const a=audioRef.current!;
       a.currentTime=0;
       await a.play();
       await Promise.race([
         new Promise<void>(resolve=>{if(a.ended||a.paused){resolve();return;}a.addEventListener('ended',()=>resolve(),{once:true});}),
         new Promise<void>(resolve=>setTimeout(resolve,8000))
       ]);
     }catch{setAudioError('Audio playback was blocked. Test audio in setup before retrying.');}
   }else{
     await new Promise<void>(resolve=>setTimeout(resolve,650));
   }
   if(sessionRunId.current===runId && activeRunRef.current && !pausedRef.current && advanceEpochRef.current===epoch){
     if(correctionsRemainingRef.current>0){
       // Retain the exact same array and target for every correction presentation.
       setChoice(null);
       startAt.current=performance.now();
     }else{
       prepare(currentImages);
     }
   }
   responseLockedRef.current=false;
   if(!pausedRef.current && advanceEpochRef.current!==epoch && activeRunRef.current && sessionRunId.current===runId){if(correctionsRemainingRef.current>0){setChoice(null);startAt.current=performance.now();}else{prepare(currentImages);}}
 };

 const next=()=>prepare(currentImages);



 const start=()=>{if(!activeStudent){alert('Select a student profile before starting.');return;}if(!selectedProgramId || selectedProgramId!==activeProgramId || !savedPrograms.some(p=>p.id===selectedProgramId&&p.studentId===studentId)){alert('Select a saved program from Saved programs before starting a session.');return;}correctionsRemainingRef.current=0;responseLockedRef.current=false;if(!ready){alert('Media is still loading.');return;}if(currentImages.filter(s=>s.category!==target).length<arraySize-1||!currentImages.some(s=>s.category===target)){alert('Include a target image and enough distractors in this program.');return;}activeRunRef.current=true;trialCountRef.current=0;lastInitialRef.current=null;pausedRef.current=false;setSessionPaused(false);setTherapistOpen(false);advanceEpochRef.current++;setTrials([]);sessionRunId.current=uid();prepare(currentImages);setPage('run');};



 const orderedHistory=[...studentSessions(sessionHistory)].sort((a,b)=>b.time.localeCompare(a.time));
 const filteredHistory=orderedHistory.filter(s=>historyProgramFilter==='all'||s.program===historyProgramFilter);
 const selectedHistorySession=orderedHistory.find(s=>s.id===historySessionId)||null;
 const exportSessionCSV=(session:SavedSession)=>{
   const esc=(v:unknown)=>'"'+String(v??'').replace(/"/g,'""')+'"';
   const rows=[['trial','timestamp','program','target','selected','correct','prompt','latency_ms','audio_triggered','voided'],...session.trials.map(t=>[t.number,t.time,session.program,t.target,t.selected,t.correct,t.prompt,t.latencyMs,t.audioPlayed,t.voided])];
   const blob=new Blob([rows.map(r=>r.map(esc).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'});
   const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download='aba-trials-'+session.time.slice(0,10)+'-'+session.id.slice(0,8)+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
 };
 const beginTrialEdit=(trial:Trial,index:number)=>{setEditingTrial(index);setEditCorrect(trial.correct);setEditNoResponse(trial.selected==='No response');setEditPrompt(trial.prompt);setEditVoided(trial.voided);};
 const saveTrialEdit=(session:SavedSession)=>{
   if(editingTrial===null)return;
   const original=session.trials[editingTrial];if(!original)return;
   const before={correct:original.correct,selected:original.selected,prompt:original.prompt,voided:original.voided};
   const after={correct:editNoResponse?false:editCorrect,selected:editNoResponse?'No response':original.selected==='No response'?'Response recorded (edited)':original.selected,prompt:editPrompt,voided:editVoided};
   if(JSON.stringify(before)===JSON.stringify(after)){setEditingTrial(null);return;}
   if(!window.confirm('Save this trial correction? The original values will remain in the edit history.'))return;
   const entry:TrialEdit={trialIndex:editingTrial,time:new Date().toISOString(),before,after};
   setSessionHistory(prev=>prev.map(s=>s.id===session.id?{...s,trials:s.trials.map((t,i)=>i===editingTrial?{...t,...after}:t),edits:[...(s.edits||[]),entry]}:s));
   setEditingTrial(null);
 };
 const openHistory=()=>{if(page==='run'&&trials.length&&!window.confirm('Leave the active session? Unfinished trials are not saved until you end the session.'))return;setPage('history');};
 const correct=trials.filter(t=>!t.voided&&t.correct).length;



 const valid=trials.filter(t=>!t.voided);



 const independent=valid.filter(t=>t.correct&&t.prompt==='Independent').length;



 const csv=()=>{



  const esc=(v:unknown)=>'"'+String(v).replace(/"/g,'""')+'"';



  const rows=[['trial','timestamp','program','target','selected','correct','prompt','latency_ms','audio_triggered','voided'],...trials.map(t=>[t.number,t.time,program,t.target,t.selected,t.correct,t.prompt,t.latencyMs,t.audioPlayed,t.voided])];



  const blob=new Blob([rows.map(r=>r.map(esc).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'});



  const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download='aba-trials-'+new Date().toISOString().slice(0,10)+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);



 };



 return <main>




<style>{`
/* Keep setup actions available while scrolling long program forms. */
.dtt-setup-sticky-actions{position:sticky;top:0;z-index:30;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px 16px;padding:12px 14px;margin-bottom:16px;background:rgba(255,255,255,.97);border:1px solid #cbd5e1;border-radius:14px;box-shadow:0 6px 20px rgba(15,23,42,.12);-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px)}
.dtt-setup-action-buttons{display:flex;flex-wrap:wrap;gap:8px;align-items:center}
.dtt-setup-action-buttons button{min-height:44px;padding:9px 14px;white-space:normal}
.dtt-setup-save-status{margin:0;font-size:12px;font-weight:700}
.dtt-setup-save-status.saved{color:#16803c}.dtt-setup-save-status.unsaved{color:#a16207}
@media(max-width:620px){.dtt-setup-sticky-actions{padding:10px;gap:6px}.dtt-setup-action-buttons{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));width:100%;gap:6px}.dtt-setup-action-buttons button{font-size:11px;padding:8px 5px;line-height:1.25}.dtt-setup-save-status{width:100%;text-align:center}}

.dtt-shell{display:grid;grid-template-columns:224px minmax(0,1fr);gap:24px;max-width:1480px;margin:auto;align-items:start}
.dtt-sidebar{position:sticky;top:18px;background:#fff;border:1px solid #e2e8f0;border-radius:20px;padding:20px 12px;box-shadow:0 6px 30px rgba(15,23,42,.045)}
.dtt-brand{display:flex;gap:10px;align-items:center;padding:4px 8px 18px;border-bottom:1px solid #e2e8f0;margin-bottom:16px}
.dtt-brand-mark{display:grid;place-items:center;width:40px;height:40px;border-radius:12px;background:#dbeafe;color:#1d4ed8;font-size:23px;font-weight:800}
.dtt-brand strong{display:block;color:#0f172a;font-size:15px;line-height:1.2}.dtt-brand small{font-size:10px;letter-spacing:1.3px;color:#64748b}
.dtt-nav{display:grid;gap:5px}.dtt-nav button{width:100%;display:flex;gap:11px;align-items:center;text-align:left;border:0;background:transparent;color:#475569;padding:13px 12px;border-radius:11px;font-weight:600;font-size:13px;cursor:pointer;min-height:44px}.dtt-nav button:hover{background:#f1f5f9}.dtt-nav button[aria-current=page]{background:#eff6ff;color:#1d4ed8}.dtt-nav-icon{width:23px;display:inline-flex;align-items:center;justify-content:center}
.dtt-side-note{margin:20px 7px 0;padding:13px;border-radius:12px;background:#f8fafc;color:#64748b;font-size:12px;line-height:1.5}
.dtt-content{min-width:0}.dtt-content>header{display:flex;align-items:center;justify-content:space-between;gap:12px;margin:0 0 18px;padding:7px 0 18px;border-bottom:1px solid #e2e8f0}.dtt-content>header h1{letter-spacing:-.035em;margin:5px 0 0;font-size:clamp(24px,3vw,34px);color:#0f172a}.dtt-content>header .tag{background:#eff6ff;color:#1d4ed8;border:1px solid #bfdbfe;border-radius:999px;padding:7px 11px;font-size:11px;font-weight:700}
.dtt-content .panel{background:#fff;border:1px solid #e2e8f0;border-radius:18px;box-shadow:0 4px 22px rgba(15,23,42,.035);padding:clamp(17px,2.2vw,27px);margin-bottom:18px}.dtt-content .panel h2{font-size:19px;letter-spacing:-.02em;color:#0f172a;margin-top:0}.dtt-content .panel h3{color:#1e293b}.dtt-content .hint{color:#64748b;line-height:1.55}
.dtt-content input:not([type=checkbox]):not([type=file]),.dtt-content select{border-radius:10px;border:1px solid #cbd5e1;min-height:43px;background:#fff}.dtt-content input:focus-visible,.dtt-content select:focus-visible,.dtt-content button:focus-visible{outline:3px solid #93c5fd;outline-offset:2px}
.dtt-content button{border-radius:10px;transition:background-color .15s,box-shadow .15s}.dtt-content button.primary{background:#2563eb;border-color:#2563eb;color:white}.dtt-content button.primary:hover:not(:disabled){background:#1d4ed8}
.dtt-content .layout{gap:18px}.dtt-content .stats>div{border-radius:13px}.dtt-content .panel .actions{gap:10px;flex-wrap:wrap}
.dtt-mobile-nav{display:none}
@media(max-width:850px){.dtt-shell{display:block}.dtt-sidebar{display:none}.dtt-mobile-nav{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:17px}.dtt-mobile-nav button{flex:1 1 130px;min-height:44px;border:1px solid #cbd5e1;background:#fff;color:#334155;border-radius:11px;font-weight:600;padding:9px}.dtt-mobile-nav button[aria-current=page]{background:#eff6ff;color:#1d4ed8;border-color:#93c5fd}.dtt-content>header{padding-top:0}}
@media(max-width:500px){.dtt-content>header .tag{display:none}.dtt-content .panel{padding:16px}}

/* iPad-first adaptive layout. Overrides older global style.css rules. */
:root{--dtt-gap:clamp(12px,1.8vw,24px);--dtt-radius:14px}
html{width:100%;-webkit-text-size-adjust:100%}
body{min-width:320px}
#root{width:100%;min-width:0}
#root>main{width:100%;max-width:none;margin:0 auto;padding:clamp(12px,2vw,24px)}
.dtt-shell{width:100%;max-width:1440px;gap:var(--dtt-gap);margin-inline:auto}
.dtt-content,.dtt-content .panel,.dtt-content .layout>*{min-width:0}
.dtt-content .layout{grid-template-columns:repeat(2,minmax(0,1fr));gap:var(--dtt-gap)}
.dtt-content .panel{padding:clamp(16px,2vw,26px)}
.dtt-content .actions{max-width:100%}
.dtt-content .actions>label{min-width:0;flex:1 1 175px}
.dtt-content input:not([type=checkbox]):not([type=file]),.dtt-content select{max-width:100%;min-height:44px;font-size:16px}
.dtt-content button,.dtt-content .upload{min-height:44px}
.dtt-content .trial-images{gap:clamp(8px,1.5vw,18px)}
.dtt-content .stimulus{min-width:0;padding:clamp(6px,1vw,14px);touch-action:manipulation}
.dtt-content .stimulus img{height:clamp(130px,22vh,260px);max-width:100%;object-fit:contain}
.dtt-content .stats{grid-template-columns:repeat(3,minmax(0,1fr))}
.dtt-content .table-wrap{max-width:100%;overflow-x:auto;-webkit-overflow-scrolling:touch}
.dtt-content .library{grid-template-columns:repeat(auto-fill,minmax(145px,1fr))}
@media(min-width:901px){.dtt-shell{grid-template-columns:clamp(190px,18vw,224px) minmax(0,1fr)}.dtt-sidebar{display:block}.dtt-mobile-nav{display:none}}
@media(max-width:900px){.dtt-shell{display:block}.dtt-sidebar{display:none}.dtt-mobile-nav{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin-bottom:var(--dtt-gap)}.dtt-mobile-nav button{min-width:0;min-height:48px;white-space:normal;line-height:1.3;padding:10px 7px;font-size:clamp(11px,1.4vw,14px)}.dtt-content .layout{grid-template-columns:1fr 1fr}}
@media(max-width:720px){.dtt-content .layout{grid-template-columns:1fr}.dtt-content .checks{grid-template-columns:repeat(2,minmax(0,1fr))}.dtt-content .trial-images{gap:9px}.dtt-content .stimulus img{height:clamp(110px,18vh,190px)}.dtt-content .stats strong{font-size:clamp(19px,4vw,28px)}}
@media(max-width:520px){.dtt-mobile-nav{grid-template-columns:repeat(2,minmax(0,1fr))}.dtt-content .checks{grid-template-columns:1fr}.dtt-content .stats{gap:6px}.dtt-content .stats>div{padding:10px}.dtt-content .panel{padding:14px}.dtt-content .trial-images{gap:6px}.dtt-content .stimulus{padding:5px}.dtt-content .stimulus img{height:clamp(85px,16vh,145px)}}
@media(orientation:landscape) and (max-height:600px){.dtt-content .stimulus img{height:clamp(85px,29vh,170px)}}
@media(prefers-reduced-motion:reduce){.dtt-content button{transition:none}}


.dtt-therapist-lock{position:absolute;top:clamp(12px,2vw,24px);left:clamp(12px,2vw,24px);z-index:3;min-width:48px;min-height:48px;border:1px solid #cbd5e1;border-radius:12px;background:white;color:#334155;display:flex;align-items:center;justify-content:center;cursor:pointer;user-select:none;-webkit-user-select:none}
.dtt-therapist-backdrop{position:fixed;inset:0;background:rgba(15,23,42,.65);z-index:30;display:flex;align-items:center;justify-content:center;padding:18px}
.dtt-therapist-panel{background:white;color:#0f172a;border-radius:18px;max-width:460px;width:100%;max-height:90dvh;overflow:auto;padding:24px;display:grid;gap:14px;box-shadow:0 15px 55px #0004}
.dtt-therapist-panel h2{margin:0}.dtt-therapist-panel label{display:grid;gap:8px}.dtt-therapist-actions{display:grid;grid-template-columns:1fr 1fr;gap:10px}
.dtt-paused-indicator{position:absolute;bottom:20px;left:50%;transform:translateX(-50%);background:#0f172a;color:white;padding:10px 16px;border-radius:10px;z-index:3}
/* Distraction-free active session: only the stimulus array and therapist end control. */
main:has(.dtt-run-only){max-width:none;width:100%;padding:0;margin:0;min-height:100dvh;background:#f8fafc}
main:has(.dtt-run-only) .dtt-shell{display:block;max-width:none;margin:0;padding:0}
main:has(.dtt-run-only) .dtt-sidebar,main:has(.dtt-run-only) .dtt-mobile-nav,main:has(.dtt-run-only) .dtt-content>header,main:has(.dtt-run-only) footer{display:none!important}
main:has(.dtt-run-only) .dtt-content{width:100%;max-width:none}
.dtt-run-only{position:relative;min-height:100dvh;padding:clamp(12px,2.5vw,28px);display:flex;align-items:center;justify-content:center}
.dtt-end-session{position:absolute;top:clamp(12px,2vw,24px);right:clamp(12px,2vw,24px);z-index:2;min-height:48px}
.dtt-student-array{width:100%;max-width:1400px;margin:60px auto 0;align-items:center;justify-content:center;gap:clamp(10px,2vw,22px)}
.dtt-student-array .stimulus{min-width:0;min-height:clamp(145px,35vh,430px);padding:clamp(8px,1.5vw,18px);border-radius:18px;touch-action:manipulation}
.dtt-student-array .stimulus img{width:100%;height:clamp(130px,34vh,410px);object-fit:contain}
@media(max-width:700px){.dtt-student-array .stimulus{min-height:clamp(115px,26vh,300px)}.dtt-student-array .stimulus img{height:clamp(100px,25vh,280px)}}
@media(orientation:landscape) and (max-height:600px){.dtt-student-array .stimulus{min-height:0}.dtt-student-array .stimulus img{height:clamp(80px,55vh,290px)}}


.dtt-setup-action-buttons button{display:inline-flex;align-items:center;justify-content:center;gap:8px}
.dtt-mobile-nav button{display:inline-flex;align-items:center;gap:6px}
`}</style>
<div className="dtt-shell">
<aside className="dtt-sidebar" aria-label="Workspace navigation">
 <div className="dtt-brand"><span className="dtt-brand-mark">✦</span><div><strong>ABA Trial Studio</strong><small>LOCAL WORKSPACE</small></div></div>
 <nav className="dtt-nav" aria-label="App pages">
  <button aria-current={page==='students'?'page':undefined} onClick={()=>setPage('students')}><span className="dtt-nav-icon"><AppIcon name="users"/></span>Students</button>
  <button aria-current={page==='setup'?'page':undefined} onClick={()=>setPage('setup')}><span className="dtt-nav-icon"><AppIcon name="clipboard"/></span>Program Setup</button>
  <button aria-current={page==='library'?'page':undefined} onClick={()=>setPage('library')}><span className="dtt-nav-icon"><AppIcon name="images"/></span>Stimulus Library</button>
  <button aria-current={page==='history'?'page':undefined} onClick={openHistory}><span className="dtt-nav-icon"><AppIcon name="trials"/></span>Student Trials</button>
  <button aria-current={page==='graphs'?'page':undefined} onClick={()=>{setGraphProgramId(activeProgramId||studentPrograms(savedPrograms)[0]?.id||'');setPage('graphs');}}><span className="dtt-nav-icon"><AppIcon name="chart"/></span>Performance Graphs</button>
  <button aria-current={page==='data'?'page':undefined} onClick={()=>setPage('data')}><span className="dtt-nav-icon"><AppIcon name="database"/></span>Data Management</button>
 </nav>
 <div className="dtt-side-note">● Stored locally on this device<br/>Save program changes before starting a session.</div>
</aside>
<div className="dtt-content">
<header><div><span className="eyebrow">WORKSPACE / {page==='students'?'STUDENTS':page==='setup'?'PROGRAM SETUP':page==='library'?'STIMULUS LIBRARY':page==='run'?'STUDENT TRIALS':page==='results'?'SESSION RESULTS':page==='history'?'STUDENT TRIAL HISTORY':page==='data'?'DATA MANAGEMENT':'PERFORMANCE GRAPHS'}</span><h1>{page==='students'?'Students':page==='setup'?'Program setup':page==='run'?'Student trials':page==='results'?'Session results':page==='library'?'Stimulus library':page==='history'?'Student trial history':page==='data'?'Data management':'Performance graphs'}</h1></div><span className="tag">● Local only</span></header>
<nav className="dtt-mobile-nav" aria-label="App pages">
 <button aria-current={page==='students'?'page':undefined} onClick={()=>setPage('students')}><AppIcon name="users" size={17}/> Students</button>
 <button aria-current={page==='setup'?'page':undefined} onClick={()=>setPage('setup')}><AppIcon name="clipboard" size={17}/> Program setup</button>
 <button aria-current={page==='library'?'page':undefined} onClick={()=>setPage('library')}><AppIcon name="images" size={17}/> Stimulus library</button>
 <button aria-current={page==='history'?'page':undefined} onClick={openHistory}><AppIcon name="trials" size={17}/> Student trials</button>
 <button aria-current={page==='graphs'?'page':undefined} onClick={()=>{setGraphProgramId(activeProgramId||studentPrograms(savedPrograms)[0]?.id||'');setPage('graphs');}}><AppIcon name="chart" size={17}/> Performance graphs</button>
 <button aria-current={page==='data'?'page':undefined} onClick={()=>setPage('data')}><AppIcon name="database" size={17}/> Data management</button>
</nav>
 {page==='students'&&<section className="panel">
  <h2>Student profiles</h2>
  <p className="hint">Select a student before starting trials. Student-specific programs, session history and graphs stay separate. The stimulus library is shared. Use a randomly assigned learner ID. Do not enter names, initials, birth dates, medical record numbers, or other identifying information.</p>
  <div className="actions"><input aria-label="Non-identifying learner ID" placeholder="Non-identifying learner ID (e.g., L-0042)" value={studentName} onChange={e=>setStudentName(e.target.value)} onKeyDown={e=>{if(e.key==='Enter')addStudent();}}/><button className="primary" onClick={addStudent} disabled={!studentName.trim()}>+ Add student</button></div>
  <div className="table-wrap"><table><thead><tr><th>Student</th><th>Programs</th><th>Sessions</th><th>Workspace</th><th>Manage profile</th></tr></thead><tbody>{students.map(st=><tr key={st.id}><td>{editingStudentId===st.id?<input aria-label="New non-identifying learner ID" value={editingStudentName} onChange={e=>setEditingStudentName(e.target.value)} onKeyDown={e=>{if(e.key==='Enter')saveStudentName(st.id);if(e.key==='Escape'){setEditingStudentId(null);setEditingStudentName('');}}}/>:<>{st.name}{studentId===st.id?' ✓':''}</>}</td><td>{savedPrograms.filter(p=>p.studentId===st.id).length}</td><td>{sessionHistory.filter(x=>x.studentId===st.id).length}</td><td><button className={studentId===st.id?'primary small':'secondary small'} onClick={()=>selectStudent(st.id)}>{studentId===st.id?'Open workspace':'Select student →'}</button></td><td><div className="actions" style={{flexWrap:'wrap',gap:6}}>{editingStudentId===st.id?<><button className="primary small" type="button" onClick={()=>saveStudentName(st.id)} disabled={!editingStudentName.trim()}>Save ID</button><button className="secondary small" type="button" onClick={()=>{setEditingStudentId(null);setEditingStudentName('');}}>Cancel</button></>:<button className="secondary small" type="button" onClick={()=>beginEditStudent(st)}>Edit ID</button>}<button className="secondary small" type="button" onClick={()=>deleteStudent(st)} style={{color:'#b91c1c',borderColor:'#fecaca'}}>Delete</button></div></td></tr>)}</tbody></table></div>
  {!students.length&&<p className="hint">Create your first non-identifying learner ID to begin. Existing programs and sessions are kept as unassigned legacy records and are not automatically attributed to a student.</p>}
  {activeStudent&&<><h3>Assign a program template to {activeStudent.name}</h3><p className="hint">Creates an independent copy of the program for this student. You can use any existing program as a template; past sessions are never copied.</p><div className="actions"><select value={templateProgramId} onChange={e=>setTemplateProgramId(e.target.value)}><option value="">Choose a template…</option>{savedPrograms.filter(p=>p.studentId!==studentId).map(p=><option key={p.id} value={p.id}>{p.name}{p.studentId?' (student template)':' (legacy template)'}</option>)}</select><button className="secondary" disabled={!templateProgramId} onClick={assignTemplate}>Assign copy</button></div></>}
  {savedPrograms.some(p=>!p.studentId)||sessionHistory.some(x=>!x.studentId)?<p className="hint">Legacy data preserved: {savedPrograms.filter(p=>!p.studentId).length} unassigned program(s), {sessionHistory.filter(x=>!x.studentId).length} unassigned session(s). Assign program copies above; legacy sessions remain unassigned to avoid misattribution.</p>:null}
 </section>}
 {page==='setup'&&!activeStudent&&<section className="panel"><h2>Select a student first</h2><p className="hint">Open Students to choose the workspace where new sessions will be saved.</p><button className="primary" onClick={()=>setPage('students')}>Open students →</button></section>}
 {page==='setup'&&activeStudent&&<div className="dtt-setup-sticky-actions" role="region" aria-label="Program actions">
  <div className="dtt-setup-action-buttons">
    <button className="secondary" type="button" onClick={saveProgram}><AppIcon name="save" size={17}/>{isProgramSaved?'Save Skill Program':'Save Skill Program'}</button>
    <button className="secondary" type="button" onClick={saveAsNewProgram}><AppIcon name="copy" size={17}/>Save as New Program</button>
    <button className="primary" type="button" onClick={start} disabled={!selectedProgramId||selectedProgramId!==activeProgramId||!savedPrograms.some(p=>p.id===selectedProgramId&&p.studentId===studentId)||!ready||!currentImages.some(s=>s.category===target)||currentImages.filter(s=>s.category!==target).length<arraySize-1}><AppIcon name="play" size={17}/>Start session</button>
  </div>
  <p className={'dtt-setup-save-status '+(isProgramSaved?'saved':'unsaved')} role="status" aria-live="polite">{isProgramSaved?'✓ All changes saved':activeProgramId?'● Unsaved changes':'● New program — not saved yet'}</p>
</div>}
 {page==='setup'&&activeStudent&&<><section className="panel"><h2>Saved programs · {activeStudent.name}</h2><p className="hint">{status}. Programs are stored on this device. Save again after making changes.</p><div className="actions"><select value={selectedProgramId} onChange={e=>{const id=e.target.value;setSelectedProgramId(id);if(id)loadProgram(id);else setActiveProgramId(null);}}><option value="">Choose saved program…</option>{studentPrograms(savedPrograms).map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select><button className="secondary" disabled={!selectedProgramId} onClick={()=>deleteProgram(selectedProgramId)}>Delete program</button></div><div className="dtt-template-import" style={{marginTop:16,paddingTop:14,borderTop:'1px solid #e2e8f0'}}><h3>Load a program from another student</h3><p className="hint">Choose an existing program to create an independent copy for {activeStudent.name}. The original student's sessions and performance data will not be copied.</p><div className="actions"><select aria-label="Program from another student" value={templateProgramId} onChange={e=>setTemplateProgramId(e.target.value)}><option value="">Choose another student's program…</option>{savedPrograms.filter(p=>p.studentId!==studentId).map(p=><option key={p.id} value={p.id}>{p.name} — {students.find(st=>st.id===p.studentId)?.name||'Unassigned program'}</option>)}</select><button className="secondary" type="button" disabled={!templateProgramId} onClick={assignTemplate}>Copy and load program</button></div></div><p className="hint">Editing: {activeProgramId?savedPrograms.find(p=>p.id===activeProgramId)?.name||'Current program':'New unsaved program'}</p><p className="hint">Saved sessions: {studentSessions(sessionHistory).length}. <button className="secondary small" onClick={openHistory}>View past trials</button> Session CSV exports are available in Student Trials. Full workspace backup is available in Data Management.</p></section><div className="layout"><section className="panel"><h2>Skill acquisition program</h2><label>Program name<input value={program} onChange={e=>setProgram(e.target.value)}/></label><label>Instruction / target category<select value={target} onChange={e=>setTarget(e.target.value as Category)}><option value="" disabled>Select a target category…</option>{categories.map(c=><option key={c} value={c}>{c[0].toUpperCase()+c.slice(1)}</option>)}</select></label><label>Array size<select value={arraySize} onChange={e=>setArraySize(Number(e.target.value))}>{[2,3,4,6,9].map(n=><option key={n} value={n}>{n} images</option>)}</select></label><h3>Stimulus library</h3><p className="hint">{currentImages.length} of {stimuli.length} images are included in this program. Manage categories, uploads and images on the separate Stimulus Library page.</p><button className="secondary full" onClick={()=>setPage('library')}>Open Stimulus Library →</button></section>



 <section className="panel"><h2>Session mode</h2>
   <p className="hint">Choose whether the therapist control panel is available during this program's sessions. Both modes show the student the image array and End Session button.</p>
   <label>Mode for this program
     <select value={therapistMode?'therapist':'student'} onChange={e=>setTherapistMode(e.target.value==='therapist')}>
       <option value="therapist">Therapist Mode — enable hidden controls</option>
       <option value="student">Student Mode — no therapist control panel</option>
     </select>
   </label>
   <p className="hint">{therapistMode?'Click or tap the lock during a session to change prompts, undo, pause, or record No Response.':'The lock and therapist panel will be hidden during sessions. The starting prompt selected below is used for initial trials.'} Save the program to retain this choice.</p>
 </section>
 <section className="panel"><h2>Error correction</h2>
   <p className="hint">Optional teaching presentations after an incorrect initial response. Only the initial response is recorded; correction presentations are excluded from session data, CSV exports, and performance graphs.</p>
   <label>Correction presentations after an incorrect response
     <select value={errorCorrectionCount} onChange={e=>setErrorCorrectionCount(Number(e.target.value))}>
       {[0,1,2,3,4,5].map(n=><option key={n} value={n}>{n===0?'None (disabled)':`${n} correction ${n===1?'trial':'trials'}`}</option>)}
     </select>
   </label>
   <label>Prompt to use during correction
     <select value={errorCorrectionPrompt} onChange={e=>setErrorCorrectionPrompt(e.target.value)} disabled={errorCorrectionCount===0}>
       {PROMPTS.map(p=><option key={p} value={p}>{p}</option>)}
     </select>
   </label>
   <p className="hint">When an initial response is incorrect, the same image array remains for the selected number of correction presentations. Apply the chosen prompt yourself. Correction responses are not scored or stored. Save the skill program to retain these settings.</p>
 </section>
 <section className="panel"><h2>Prompting</h2><p className="hint">Select prompts that will be used in this program. Select the prompt used prior to presenting the discriminative stimulus.</p><div className="checks">{PROMPTS.map(p=><label className="check" key={p}><input type="checkbox" checked={promptLevels.includes(p)} onChange={e=>{if(e.target.checked)setPromptLevels(prev=>[...prev,p]);else if(promptLevels.length>1){setPromptLevels(prev=>prev.filter(x=>x!==p));if(prompt===p)setPrompt(promptLevels.find(x=>x!==p)||'Independent')}}}/>{p}</label>)}</div><label>Starting prompt<select value={prompt} onChange={e=>setPrompt(e.target.value)}>{PROMPTS.filter(p=>promptLevels.includes(p)).map(p=><option key={p}>{p}</option>)}</select></label></section><section className="panel"><h2>Auditory reinforcement</h2><label className="upload">+ Upload audio clip<input hidden type="file" accept="audio/*,.mp3,.m4a,.wav" onChange={e=>{void uploadAudio(e.target.files?.[0]);e.target.value="";}}/></label><label>Saved audio clips<select value={audioId||''} onChange={e=>chooseAudio(e.target.value||null)}><option value="">No clip selected</option>{audioLibrary.map(a=><option key={a.id} value={a.id}>{a.name}</option>)}</select></label><p className="hint">Selected: {audioName}</p><button className="secondary" disabled={!audioId} onClick={()=>{if(audioId)void deleteAudio(audioId);}}>Delete selected audio clip</button><p className="hint">Audio clips are shared across programs. Deleting a clip removes it from the device and clears its selection in any saved programs that use it.</p><button className="secondary" disabled={!audioRef.current} onClick={()=>{audioRef.current?.play().catch(()=>setAudioError('Audio could not play.'))}}>▶ Test audio</button><label className="check"><input type="checkbox" checked={reinforcePrompted} onChange={e=>setReinforcePrompted(e.target.checked)}/>Play after prompted correct responses too</label><p className="hint">When unchecked, audio plays only after independently correct selections.</p>{audioError&&<p className="error">{audioError}</p>}</section></div></>}




 {page==='data'&&<section className="panel" aria-label="Data backup and restore">
  <h2>Data management</h2>
  <p className="hint">Download a complete backup of student profiles, saved programs, sessions, categories, images and audio. Backups are <strong>not encrypted</strong>; keep them in an approved, secure location. Do not include identifying learner information.</p>
  <div className="actions">
    <button className="primary" disabled={backupBusy||!ready} onClick={()=>{void exportWorkspace();}}>{backupBusy?'Working…':'↓ Export full backup'}</button>
    <button className="secondary" disabled={backupBusy||!ready} onClick={()=>restoreInputRef.current?.click()}>↑ Restore backup</button>
    <input ref={restoreInputRef} hidden type="file" accept=".json,application/json" aria-label="Choose DTT backup JSON" onChange={e=>{const f=e.target.files?.[0];e.target.value='';void restoreWorkspace(f);}}/>
  </div>
  <p className="hint"><strong>Important:</strong> Restoring replaces all data currently stored in this app on this device. Export a backup first. Keep the app open until the backup finishes downloading.</p>
</section>}
 {page==='library'&&<section className="panel">
   <div className="actions" style={{justifyContent:'space-between',alignItems:'center'}}>
     <div><h2 style={{marginBottom:4}}>Stimulus Library</h2><p className="hint">{stimuli.length} images in the shared library · {currentImages.length} included in {program||'current program'}</p></div>
     <button className="secondary" onClick={()=>setPage('setup')}>← Back to program setup</button>
   </div>
   <p className="hint">{status}. Adding or removing images changes only the current program. Click <strong>Save Skill Program</strong> on Program Setup to keep those changes.</p>
   <div style={{display:'flex',flexWrap:'wrap',gap:16,alignItems:'stretch',margin:'16px 0',padding:16,border:'1px solid #dbe4ee',borderRadius:12,background:'#f8fafc'}}>
     <div style={{flex:'1 1 270px',minWidth:0}}>
       <div style={{fontWeight:700,marginBottom:10}}>Create a new category</div>
       <div style={{display:'flex',flexWrap:'wrap',alignItems:'stretch',gap:8}}>
         <input aria-label="New category name" style={{flex:'1 1 170px',minWidth:0,margin:0,minHeight:44,boxSizing:'border-box'}} value={newCategory} placeholder="e.g., shapes" onChange={e=>setNewCategory(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();document.getElementById('create-category-button')?.click();}}}/>
         <button id="create-category-button" className="secondary" style={{minHeight:44,margin:0,alignSelf:'stretch',whiteSpace:'nowrap'}} disabled={!newCategory.trim()} onClick={()=>{const name=newCategory.trim().toLowerCase();if(!name)return;if(categories.some(c=>c.toLowerCase()===name)){setStatus('Category already exists');return;}setCategories(prev=>[...prev,name]);setTarget(prev=>prev||name);setUploadCategory(name);setLibraryCategory(name);setLibraryPage(1);setNewCategory('');setStatus('Category created: '+name);}}>+ Create category</button>
       </div>
     </div>
     <div style={{flex:'1 1 220px',minWidth:0}}>
       <div style={{fontWeight:700,marginBottom:10}}>Import images</div>
       <div style={{display:'flex',alignItems:'center',flexWrap:'wrap',gap:8}}>
         <select aria-label="Category for uploaded images" style={{flex:'1 1 120px',minWidth:0,minHeight:44,margin:0,boxSizing:'border-box'}} disabled={!categories.length} value={uploadCategory} onChange={e=>setUploadCategory(e.target.value)}><option value="" disabled>{categories.length?'Select a category…':'Create a category first'}</option>{categories.map(c=><option key={c} value={c}>{c}</option>)}</select>
         <label className="upload" style={{margin:0,minHeight:44,display:'inline-flex',alignItems:'center',justifyContent:'center',boxSizing:'border-box'}}>+ Upload images<input hidden multiple disabled={!ready||!categories.includes(uploadCategory)} type="file" accept="image/*" onChange={e=>{void uploadImages(e.target.files);e.target.value='';}}/></label>
       </div>
     </div>
   </div>
   <p className="hint">Filenames beginning with an existing category name (such as cat_01.png) are automatically categorized. New images are included in the current program by default.</p>
   <div className="actions" style={{alignItems:'end',flexWrap:'wrap',margin:'16px 0'}}>
     <label>Search<input value={librarySearch} placeholder="Search image names…" onChange={e=>{setLibrarySearch(e.target.value);setLibraryPage(1);}}/></label>
     <label>Category<select value={libraryCategory} onChange={e=>{setLibraryCategory(e.target.value);setLibraryPage(1);}}><option value="all">All categories ({categories.length})</option>{categories.map(c=><option key={c} value={c}>{c} ({stimuli.filter(s=>s.category===c).length})</option>)}</select></label>
     <label>Program status<select value={libraryScope} onChange={e=>{setLibraryScope(e.target.value as 'all'|'included'|'excluded');setLibraryPage(1);}}><option value="all">All images</option><option value="included">Included in program</option><option value="excluded">Excluded from program</option></select></label>
     <label>Images per page<select value={libraryPageSize} onChange={e=>{setLibraryPageSize(Number(e.target.value));setLibraryPage(1);}}>{[12,24,48,100].map(n=><option key={n} value={n}>{n}</option>)}</select></label>
   </div>
   <div className="actions" style={{flexWrap:'wrap',alignItems:'center',marginBottom:12}}>
     <button className="secondary small" onClick={()=>setLibrarySelected(prev=>Array.from(new Set([...prev,...visibleLibrary.map(s=>s.id)])))}>Select page ({visibleLibrary.length})</button>
     <button className="secondary small" onClick={()=>setLibrarySelected(prev=>Array.from(new Set([...prev,...libraryFiltered.map(s=>s.id)])))}>Select all filtered ({libraryFiltered.length})</button>
     <button className="secondary small" onClick={()=>setLibrarySelected([])}>Clear selection</button>
     <span className="hint">{librarySelected.length} selected · {selectedVisible.length} on this page</span>
     <button className="secondary small" disabled={!librarySelected.length} onClick={()=>bulkProgram(librarySelected,true)}>Add selected to program</button>
     <button className="secondary small" disabled={!librarySelected.length} onClick={()=>bulkProgram(librarySelected,false)}>Remove selected from program</button>
   </div>
   <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fill,minmax(155px,1fr))',gap:12}}>
     {visibleLibrary.map(s=><div key={s.id} style={{border:`2px solid ${librarySelected.includes(s.id)?'#2563eb':'#e2e8f0'}`,borderRadius:10,padding:10,minWidth:0}}>
       <label style={{display:'flex',gap:8,alignItems:'center',marginBottom:8}}><input type="checkbox" checked={librarySelected.includes(s.id)} onChange={e=>setLibrarySelected(prev=>e.target.checked?Array.from(new Set([...prev,s.id])):prev.filter(id=>id!==s.id))}/> Select</label>
       <img src={s.url} alt={s.name} style={{width:'100%',height:112,objectFit:'contain',borderRadius:6,background:'#f1f5f9'}}/>
       <p style={{fontSize:12,fontWeight:700,margin:'6px 0',color:imageIncluded(s.id)?'#16803c':'#64748b'}}>{imageIncluded(s.id)?'✓ Included in program':'Excluded from program'}</p>
       <input aria-label={'Name for '+s.name} defaultValue={s.name} key={s.id+':name:'+s.name} onBlur={e=>{void renameImage(s,e.target.value);}} style={{width:'100%',marginBottom:6}}/>
       <select aria-label={'Category for '+s.name} value={s.category} onChange={e=>{void changeCategory(s,e.target.value as Category);}} style={{width:'100%',marginBottom:6}}>{categories.map(c=><option key={c} value={c}>{c}</option>)}</select>
       <button className="secondary small" style={{width:'100%',marginBottom:6}} onClick={()=>imageIncluded(s.id)?removeFromProgram(s.id):addToProgram(s.id)}>{imageIncluded(s.id)?'Remove from program':'Add to program'}</button>
       <button className="secondary small" style={{width:'100%'}} onClick={()=>{void removeFromLibrary(s);setLibrarySelected(prev=>prev.filter(id=>id!==s.id));}}>Delete from library</button>
     </div>)}
   </div>
   {!libraryFiltered.length&&<p className="hint">No images match these filters. Try a different category or search.</p>}
   <div className="actions" style={{alignItems:'center',justifyContent:'center',marginTop:18}}>
     <button className="secondary" disabled={libraryPage<=1} onClick={()=>setLibraryPage(p=>Math.max(1,p-1))}>← Previous</button>
     <span>Page {Math.min(libraryPage,libraryPages)} of {libraryPages} · {libraryFiltered.length} matching</span>
     <button className="secondary" disabled={libraryPage>=libraryPages} onClick={()=>setLibraryPage(p=>Math.min(libraryPages,p+1))}>Next →</button>
   </div>
   <p className="hint">Deleting from the shared library is permanent and affects every saved program. Each deletion requires confirmation.</p>
   <button className="primary" onClick={()=>setPage('setup')}>Back to setup to save program →</button>
 </section>}

 {page==='run'&&<section className="dtt-run-only" aria-label="Active student trial session">
   <button className="secondary dtt-end-session" type="button" onClick={confirmEndSession}>End session</button>
   {therapistMode&&<button className="dtt-therapist-lock" type="button" aria-label="Open therapist controls" title="Open therapist controls" onClick={openTherapist}><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/></svg></button>}
   <div className="trial-images dtt-student-array" style={{gridTemplateColumns:`repeat(${array.length<=3?array.length:array.length<=4?2:3}, minmax(0,1fr))`}}>
     {array.map(s=><button key={s.id} className={'stimulus '+(choice===s.id?'chosen':'')} disabled={choice!==null||sessionPaused} onClick={()=>{void respond(s.id);}} aria-label={s.name}><img src={s.url} alt={s.name}/></button>)}
   </div>
   {sessionPaused&&!therapistOpen&&<div className="dtt-paused-indicator">Session paused · Tap the lock icon to open controls</div>}
   {therapistMode&&therapistOpen&&<div className="dtt-therapist-backdrop"><div className="dtt-therapist-panel" role="dialog" aria-modal="true" aria-label="Therapist controls">
     <h2>Therapist controls</h2><p className="hint">Student selections are paused while controls are open.</p>
     <label>Prompt for next initial trial<select value={prompt} onChange={e=>setPrompt(e.target.value)}>{PROMPTS.filter(p=>promptLevels.includes(p)).map(p=><option key={p}>{p}</option>)}</select></label>
     <div className="dtt-therapist-actions"><button className="secondary" onClick={undoResponse}>Undo last response</button><button className="secondary" onClick={recordNoResponse}>Record no response</button></div>
     <button className="primary" onClick={closeTherapist}>Resume session · Close controls</button>
     <button className="secondary" onClick={confirmEndSession}>End session</button>
   </div></div>}
 </section>}



 {page==='results'&&<section className="panel"><h2>Session summary</h2><div className="stats"><div><strong>{valid.length}</strong><span>Valid trials</span></div><div><strong>{valid.length?Math.round(correct/valid.length*100):0}%</strong><span>Correct</span></div><div><strong>{valid.length?Math.round(independent/valid.length*100):0}%</strong><span>Independent correct</span></div></div><div className="actions"><button className="primary" onClick={csv}>Download CSV</button><button className="secondary" onClick={()=>setPage('setup')}>Back to setup</button><button className="secondary" onClick={()=>{activeRunRef.current=true;trialCountRef.current=trials.length;pausedRef.current=false;setSessionPaused(false);setTherapistOpen(false);prepare(currentImages);setPage('run')}}>Resume trials</button></div><div className="table-wrap"><table><thead><tr><th>#</th><th>Target</th><th>Selected</th><th>Result</th><th>Prompt</th><th>Latency</th><th>Action</th></tr></thead><tbody>{trials.map((t,i)=><tr key={i} className={t.voided?'voided':''}><td>{t.number}</td><td>{t.target}</td><td>{t.selected}</td><td>{t.correct?'Correct':'Incorrect'}</td><td>{t.prompt}</td><td>{(t.latencyMs/1000).toFixed(1)}s</td><td><button className="small secondary" onClick={()=>toggleVoid(i)}>{t.voided?'Restore':'Void'}</button></td></tr>)}</tbody></table></div><p className="hint">Voided records remain in the exported CSV for auditability. No data is uploaded to a server. This prototype does not yet include encrypted backups or a production-grade clinical audit trail.</p></section>}



 
 {page==='history'&&<section className="panel">
   <h2>Past student trials · {activeStudent?.name||'No student selected'}</h2>
   <p className="hint">Browse all sessions saved on this device. Select a session to review each response, prompts, latency, and accuracy. Select Edit on a trial to correct its outcome, prompt, or void status. All changes are retained in an edit history.</p>
   <div className="actions" style={{alignItems:'center'}}>
     <label style={{minWidth:220}}>Filter by program
       <select value={historyProgramFilter} onChange={e=>{setHistoryProgramFilter(e.target.value);setHistorySessionId(null);}}>
         <option value="all">All programs</option>
         {Array.from(new Set(studentSessions(sessionHistory).map(s=>s.program))).sort().map(name=><option key={name} value={name}>{name}</option>)}
       </select>
     </label>
     <span className="hint">{filteredHistory.length} saved session(s)</span>
   </div>
   {selectedHistorySession ? (()=>{
     const session=selectedHistorySession;
     const validTrials=session.trials.filter(t=>!t.voided);
     const correctTrials=validTrials.filter(t=>t.correct);
     const independentTrials=validTrials.filter(t=>t.correct&&t.prompt==='Independent');
     return <>
       <div className="actions" style={{alignItems:'center',justifyContent:'space-between'}}>
         <button className="secondary" onClick={()=>{setHistorySessionId(null);setEditingTrial(null);}}>← All saved sessions</button>
         <button className="primary" onClick={()=>exportSessionCSV(session)}>Download session CSV</button>
       </div>
       <h3>{session.program}</h3>
       <p className="hint">{new Date(session.time).toLocaleString()} · {session.trials.length} recorded trial(s)</p>
       <div className="stats">
         <div><strong>{validTrials.length}</strong><span>Valid trials</span></div>
         <div><strong>{validTrials.length?Math.round(correctTrials.length/validTrials.length*100):0}%</strong><span>Correct</span></div>
         <div><strong>{validTrials.length?Math.round(independentTrials.length/validTrials.length*100):0}%</strong><span>Independent correct</span></div>
       </div>
       <div className="table-wrap" style={{marginTop:18}}><table><thead><tr><th>#</th><th>Time</th><th>Target</th><th>Selected</th><th>Result</th><th>Prompt</th><th>Latency</th><th>Audio</th><th>Action</th></tr></thead><tbody>
         {session.trials.map((t,i)=><tr key={i} className={t.voided?'voided':''}><td>{t.number}</td><td>{new Date(t.time).toLocaleTimeString()}</td><td>{t.target}</td><td>{t.selected}</td><td>{t.voided?'Voided':t.correct?'Correct':'Incorrect'}</td><td>{t.prompt}</td><td>{(t.latencyMs/1000).toFixed(1)}s</td><td>{t.audioPlayed?'Yes':'No'}</td><td><button className="secondary small" onClick={()=>beginTrialEdit(t,i)}>Edit</button></td></tr>)}
       </tbody></table></div>
       {editingTrial!==null&&session.trials[editingTrial]&&<section className="panel" style={{marginTop:16,border:'1px solid #94a3b8'}}>
         <h3>Edit trial #{session.trials[editingTrial].number}</h3>
         <p className="hint">Original response: {session.trials[editingTrial].selected}. Changes affect the saved session and its performance graph.</p>
         <div className="actions">
           <label>Result<select value={editNoResponse?'no-response':editCorrect?'correct':'incorrect'} onChange={e=>{setEditNoResponse(e.target.value==='no-response');setEditCorrect(e.target.value==='correct');}}><option value="correct">Correct</option><option value="incorrect">Incorrect</option><option value="no-response">No response</option></select></label>
           <label>Prompt<select value={editPrompt} onChange={e=>setEditPrompt(e.target.value)}>{Array.from(new Set([...PROMPTS,session.trials[editingTrial].prompt])).map(p=><option key={p} value={p}>{p}</option>)}</select></label>
           <label>Trial status<select value={editVoided?'voided':'valid'} onChange={e=>setEditVoided(e.target.value==='voided')}><option value="valid">Valid</option><option value="voided">Voided (exclude from calculations)</option></select></label>
         </div>
         <div className="actions"><button className="primary" onClick={()=>saveTrialEdit(session)}>Save correction</button><button className="secondary" onClick={()=>setEditingTrial(null)}>Cancel</button></div>
       </section>}
       {(session.edits||[]).length>0&&<details style={{marginTop:18}}><summary>Trial edit history ({session.edits!.length})</summary><div className="table-wrap"><table><thead><tr><th>Edited at</th><th>Trial</th><th>Before</th><th>After</th></tr></thead><tbody>{session.edits!.map((edit,i)=><tr key={i}><td>{new Date(edit.time).toLocaleString()}</td><td>#{session.trials[edit.trialIndex]?.number??edit.trialIndex+1}</td><td>{edit.before.correct?'Correct':'Incorrect'} · {edit.before.selected} · {edit.before.prompt} · {edit.before.voided?'Voided':'Valid'}</td><td>{edit.after.correct?'Correct':'Incorrect'} · {edit.after.selected} · {edit.after.prompt} · {edit.after.voided?'Voided':'Valid'}</td></tr>)}</tbody></table></div></details>}
     </>;
   })() : filteredHistory.length ? <div className="table-wrap"><table><thead><tr><th>Date / time</th><th>Program</th><th>Valid trials</th><th>Accuracy</th><th>Review</th></tr></thead><tbody>
     {filteredHistory.map(session=>{const validTrials=session.trials.filter(t=>!t.voided);const correctTrials=validTrials.filter(t=>t.correct).length;return <tr key={session.id}><td>{new Date(session.time).toLocaleString()}</td><td>{session.program}</td><td>{validTrials.length}</td><td>{validTrials.length?Math.round(correctTrials/validTrials.length*100)+'%':'N/A'}</td><td><button className="secondary small" onClick={()=>{setHistorySessionId(session.id);setEditingTrial(null);}}>View trials →</button></td></tr>;})}
   </tbody></table></div> : <p className="hint">No saved sessions match this filter. Complete a session to see its trials here.</p>}
 </section>}

 {page==='graphs'&&<section className="panel">
   <h2>Performance graphs · {activeStudent?.name||'No student selected'}</h2>
   <p className="hint">Percentage correct per completed session. Voided trials are excluded. Mastery settings are saved automatically for each program.</p>
   <label>Saved skill program
     <select value={graphProgramId} onChange={e=>setGraphProgramId(e.target.value)}>
       <option value="">Choose a program…</option>
       {studentPrograms(savedPrograms).map(p=><option key={p.id} value={p.id}>{p.name}</option>)}
     </select>
   </label>
   {graphProgram?<>
     <div className="actions" style={{margin:'14px 0'}}>
       <label>Mastery criterion (%)
         <input type="number" min={0} max={100} step={1} value={criterion}
           onChange={e=>{const n=e.target.valueAsNumber;if(Number.isFinite(n))updateMastery(graphProgram.id,'masteryPercent',Math.max(0,Math.min(100,Math.round(n))));}}/>
       </label>
       <label>Consecutive sessions
         <select value={requiredSessions===null?'na':'count'} onChange={e=>updateMastery(graphProgram.id,'masterySessions',e.target.value==='na'?null:(requiredSessions??3))}>
           <option value="count">Required</option><option value="na">Not applicable</option>
         </select>
         {requiredSessions!==null&&<input aria-label="Number of consecutive sessions" type="number" min={1} step={1} value={requiredSessions}
           onChange={e=>{const n=e.target.valueAsNumber;if(Number.isSafeInteger(n)&&n>=1)updateMastery(graphProgram.id,'masterySessions',n);}}/>}
       </label>
       <label>Consecutive days
         <select value={requiredDays===null?'na':'count'} onChange={e=>updateMastery(graphProgram.id,'masteryDays',e.target.value==='na'?null:(requiredDays??3))}>
           <option value="na">Not applicable</option><option value="count">Required</option>
         </select>
         {requiredDays!==null&&<input aria-label="Number of consecutive days" type="number" min={1} step={1} value={requiredDays}
           onChange={e=>{const n=e.target.valueAsNumber;if(Number.isSafeInteger(n)&&n>=1)updateMastery(graphProgram.id,'masteryDays',n);}}/>}
       </label>
     </div>
     <p className="hint">Mastery: {criterion}% correct; consecutive sessions: {requiredSessions??'Not applicable'}; consecutive days: {requiredDays??'Not applicable'}. When both are required, both must be met. Settings save automatically.</p>
     <p className="hint">Consecutive days are calendar days with sessions on each day. Every valid session on a day must meet the percentage criterion; a skipped day breaks the streak. With both streak options set to Not applicable, the latest session determines whether the percentage criterion is met.</p>
     <label style={{maxWidth:280}}>Chart X-axis
       <select value={graphXAxis} onChange={e=>setGraphXAxis(e.target.value as 'session'|'date')}>
         <option value="session">Session number</option>
         <option value="date">Date</option>
       </select>
     </label>
     {graphXAxis==='date'&&<section style={{margin:'12px 0 18px',padding:16,border:'1px solid #cbd5e1',borderRadius:12,background:'#f8fafc'}} aria-label="Graph date range">
       <h3 style={{marginTop:0}}>Graph date range</h3>
       <div className="actions">
         <label>Start date <input type="date" value={graphStartDate} max={graphEndDate||undefined} onChange={e=>setGraphStartDate(e.target.value)}/></label>
         <label>Stop date <input type="date" value={graphEndDate} min={graphStartDate||undefined} onChange={e=>setGraphEndDate(e.target.value)}/></label>
         <button type="button" className="secondary" onClick={()=>{setGraphStartDate('');setGraphEndDate('');}}>Show all dates</button>
       </div>
       <p className="hint">Every calendar day in the selected range has its own X-axis position, even if no session was recorded. Only the first session per day is plotted. On long ranges, some date labels are skipped for readability, but all days remain on the axis. All sessions remain saved and are still included in mastery calculations.</p>
       {invalidGraphDateRange&&<p role="alert" style={{color:'#b91c1c'}}>The start date must be on or before the stop date.</p>}
     </section>}
     <section style={{margin:'18px 0',padding:16,border:'1px solid #cbd5e1',borderRadius:12,background:'#f8fafc'}} aria-label="Phase change annotations">
       <h3 style={{marginTop:0}}>Phase changes & annotations</h3>
       <p className="hint">Choose any calendar date, including a date before sessions were recorded. The phase starts with the first session on or after that date. Phase changes do not alter trial data or mastery.</p>
       <div className="actions">
         <label>Choose phase start by
           <select value={phasePlacement} onChange={e=>setPhasePlacement(e.target.value as 'date'|'session')}>
             <option value="date">Calendar date</option>
             <option value="session">Session number</option>
           </select>
         </label>
         {phasePlacement==='date'?<label>Phase start date
           <input type="date" value={phaseDate} onChange={e=>setPhaseDate(e.target.value)}/>
         </label>:<label>Phase starts at session
           <select value={phaseSessionId} onChange={e=>setPhaseSessionId(e.target.value)}>
             <option value="">Select session…</option>
             {graphSessions.map((s,i)=><option key={s.id} value={s.id}>Session {i+1} — {new Date(s.date).toLocaleString()}</option>)}
           </select>
         </label>}
         <label>Phase label
           <input value={phaseLabel} maxLength={60} onChange={e=>setPhaseLabel(e.target.value)} placeholder="e.g. Intervention"/>
         </label>
         <button type="button" className="primary" disabled={!(phasePlacement==='date'?phaseDate:phaseSessionId)||!phaseLabel.trim()} onClick={addPhaseAnnotation}>Add phase line</button>
       </div>
       <p className="hint">Phase dates appear even before the first recorded session or after the latest one. When observations exist on both sides, the line is drawn between them.</p>
       {(graphProgram.phaseAnnotations||[]).length>0&&<div className="table-wrap" style={{marginTop:12}}><table><thead><tr><th>Phase</th><th>Starts at</th><th>Actions</th></tr></thead><tbody>
         {(graphProgram.phaseAnnotations||[]).map(a=>{const idx=graphSessions.findIndex(s=>s.id===a.sessionId);return <tr key={a.id}><td>{editingPhaseId===a.id?<input aria-label="Edit phase label" value={editingPhaseLabel} maxLength={60} autoFocus onChange={e=>setEditingPhaseLabel(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();renamePhaseAnnotation(a.id);}else if(e.key==='Escape'){setEditingPhaseId(null);}}}/>:a.label}</td><td>{a.date?<input type="date" aria-label={`Phase start date for ${a.label}`} value={a.date} onChange={e=>changePhaseDate(a.id,e.target.value)}/>:idx>=0?`Session ${idx+1} · ${new Date(graphSessions[idx].date).toLocaleDateString()}`:'Session unavailable'}</td><td>{editingPhaseId===a.id?<><button type="button" className="primary small" disabled={!editingPhaseLabel.trim()} onClick={()=>renamePhaseAnnotation(a.id)}>Save label</button> <button type="button" className="secondary small" onClick={()=>setEditingPhaseId(null)}>Cancel</button></>:<button type="button" className="secondary small" onClick={()=>{setEditingPhaseId(a.id);setEditingPhaseLabel(a.label);}}>Edit label</button>} <button type="button" className="secondary small" onClick={()=>deletePhaseAnnotation(a.id)}>Delete</button></td></tr>;})}
       </tbody></table></div>}
     </section>
     {!invalidGraphDateRange && (graphXAxis==='date'?dateDays.length>0:graphSessions.length>0) ? <>
       <figure style={{margin:'16px 0',padding:'18px 16px 12px',background:'#fff',color:'#111',border:'1px solid #e2e8f0',borderRadius:6,fontFamily:'Arial, Helvetica, sans-serif'}} aria-label={`Figure 1. ${graphProgram.name} performance graph`}>
         <div style={{fontSize:14,fontWeight:700,lineHeight:1.5}}>Figure 1</div>
         <div style={{fontSize:14,fontStyle:'italic',lineHeight:1.5,marginBottom:14}}>{graphProgram.name}</div>
       <div style={{overflowX:'auto'}}>
         <svg viewBox={`0 0 ${graphWidth} ${graphHeight}`} role="img" aria-label={`APA-style percentage correct graph by ${graphXAxis==='date'?'date':'session number'} for ${graphProgram.name}`} style={{width:graphXAxis==='date'?graphWidth:'100%',minWidth:420,maxWidth:graphXAxis==='date'?'none':'100%',background:'#fff',fontFamily:'Arial, Helvetica, sans-serif'}}>
           <rect width={graphWidth} height={graphHeight} fill="#fff"/>
           {/* Minimal monochrome axes, without a background grid. */}
           <line x1={graphLeft} y1={graphTop} x2={graphLeft} y2={graphHeight-graphBottom} stroke="#111" strokeWidth="1.8"/>
           <line x1={graphLeft} y1={graphHeight-graphBottom} x2={graphWidth-graphRight} y2={graphHeight-graphBottom} stroke="#111" strokeWidth="1.8"/>
           {[0,20,40,60,80,100].map(v=><g key={v}>
             <line x1={graphLeft-7} x2={graphLeft} y1={gy(v)} y2={gy(v)} stroke="#111" strokeWidth="1.5"/>
             <text x={graphLeft-13} y={gy(v)+5} textAnchor="end" fontSize="14" fill="#111">{v}</text>
           </g>)}
           <text transform={`translate(23 ${graphTop+(graphHeight-graphTop-graphBottom)/2}) rotate(-90)`} textAnchor="middle" fontSize="14" fill="#111">Correct Responses (%)</text>
           {/* Criterion line is dotted and is not included in the data series. */}
           <line x1={graphLeft} x2={graphWidth-graphRight} y1={gy(criterion)} y2={gy(criterion)} stroke="#555" strokeWidth="1.3" strokeDasharray="3 5"/>
           <text x={graphWidth-graphRight-5} y={Math.max(graphTop-7,gy(criterion)-8)} textAnchor="end" fontSize="12" fill="#333">Criterion: {criterion}%</text>
           {phaseLines.map(a=><line key={a.id} x1={a.x} x2={a.x} y1={graphTop} y2={graphHeight-graphBottom} stroke="#111" strokeWidth="1.4" strokeDasharray="7 5"/>)}
           {phaseLabels.map(a=><text key={a.id} x={a.labelX} y={graphTop-18} textAnchor="middle" fontSize="12" fill="#111">{a.label.length>22?a.label.slice(0,21)+'…':a.label}<title>{a.label} — {new Date(a.dateForLabel).toLocaleDateString()}</title></text>)}
           {graphSegments.map((segment,i)=><polyline key={i} fill="none" stroke="#111" strokeWidth="2" strokeLinejoin="round" points={segment.join(' ')}/>)}
           {plottedSessions.map((s,i)=><g key={s.id}>
             <circle cx={pointX(s,i)} cy={gy(s.percent!)} r="4.2" fill="#111"><title>{new Date(s.date).toLocaleString()}: {s.percent!.toFixed(1)}% ({s.correct}/{s.valid})</title></circle>
             {graphXAxis==='session'&&<line x1={pointX(s,i)} x2={pointX(s,i)} y1={graphHeight-graphBottom} y2={graphHeight-graphBottom+6} stroke="#111" strokeWidth="1.2"/>}
             {graphXAxis==='session'&&(plottedSessions.length<=8||i%Math.ceil(plottedSessions.length/8)===0||i===plottedSessions.length-1)&&<text x={pointX(s,i)} y={graphHeight-graphBottom+25} textAnchor="middle" fontSize="13" fill="#111">{i+1}</text>}
           </g>)}
           {graphXAxis==='date'&&dateDays.map((day,i)=>{
             return <g key={day}>
               <line x1={gx(i)} x2={gx(i)} y1={graphHeight-graphBottom} y2={graphHeight-graphBottom+6} stroke="#111" strokeWidth="1"/>
               <text x={gx(i)} y={graphHeight-graphBottom+25} textAnchor="middle" fontSize="11" fill="#111">{day.slice(5,7)}/{day.slice(8,10)}{dateDays.length>60?'/'+day.slice(2,4):''}</text>
             </g>;
           })}
           <text x={graphWidth/2} y={graphHeight-15} textAnchor="middle" fontSize="14" fill="#111">{graphXAxis==='date'?'Date':'Session Number'}</text>
         </svg>
       </div>
       <figcaption style={{fontSize:12,lineHeight:1.5,marginTop:12,color:'#111'}}><em>Note.</em> Filled circles represent the percentage of correct initial responses per plotted session. The dotted horizontal line indicates the {criterion}% mastery criterion. Dashed vertical lines indicate manually entered phase changes. {graphXAxis==='date'?'The X-axis shows every calendar date in the selected range; only the first session of each day is plotted. Dates without sessions have no data point.':'The X-axis shows sessions in chronological order.'} Error-correction trials are excluded from plotted accuracy.</figcaption>
       </figure>
       {graphSessions.length>0&&<div className="stats">
         <div><strong>{Math.round(graphSessions[graphSessions.length-1].percent!)}%</strong><span>Latest % correct</span></div>
         <div><strong>{masteryStreak}</strong><span>Consecutive sessions meeting criterion</span></div>
         <div><strong>{masteryDayStreak}</strong><span>Consecutive days meeting criterion</span></div>
         <div><strong>{masteryMet?'Met':'In progress'}</strong><span>Mastery criterion</span></div>
       </div>}
       <p className="hint">{graphXAxis==='date'?'Date mode includes every calendar day in the selected range, including days without data. Only the first session per day is plotted. Missing days have no data point. All sessions still count toward mastery.':'Session number mode spaces sessions evenly.'}</p>
       <p className="hint">Figure presentation follows APA 7 figure-component guidance. Only manually entered phase annotations appear; date-mode phase lines align with their exact calendar dates.</p>
       <p className="hint">In session-number mode, phase lines separate sessions. In date mode, phase lines align to their selected date and may overlap an observation on that date.</p>
       <p className="hint">{plottedSessions.length} plotted point(s) from {graphSessions.length} session(s) with valid trials. Hover or tap a point for its session date and correct/valid trial count.</p>
     </>:<p className="hint">{graphSessions.length ? (invalidGraphDateRange?'Select a valid start and stop date.':'No sessions fall within the selected date range; the selected calendar dates are still shown on the X-axis.') : 'No completed sessions with valid trials are recorded for this program yet. Run and end a session to add a point.'}</p>}
     <p className="hint">Older sessions are matched by their saved program name. New sessions use a permanent program ID, so future program renames will not disconnect their data.</p>
   </>:<p className="hint">Choose a saved program to see its graph and edit mastery criteria.</p>}
 </section>}

</div></div>
<footer>Development prototype only · No identifiable client information · No cloud storage or clinical validation</footer>



 </main>;



}



const PRIVACY_NOTICE_KEY = 'trialtechlearning.privacyAcknowledgment.v1';

function PrivacyGate(){
 const [accepted,setAccepted]=useState(()=>{
   try{return localStorage.getItem(PRIVACY_NOTICE_KEY)==='accepted';}catch{return false;}
 });
 const [checked,setChecked]=useState(false);
 if(accepted)return <App/>;
 return <main style={{maxWidth:760}}>
   <section className="panel" aria-labelledby="privacy-title">
     <p className="eyebrow">TRIALTECHLEARNING</p>
     <h1 id="privacy-title">Privacy and Confidentiality Agreement</h1>
     <p>TrialTechLearning is an educational and skill acquisition tool. It is not represented as HIPAA- or FERPA-compliant and is not intended to serve as an official clinical or educational record system.</p>
     <p>Do not enter, upload, import, or share personally identifiable information (PII), protected health information (PHI), or other information that could reasonably identify a learner.</p>
     <ul style={{lineHeight:1.6}}>
       <li>Use randomly assigned, non-identifying learner IDs instead of names or initials.</li>
       <li>Do not include birth dates, identifying service dates, addresses, record numbers, or identifiable photographs or recordings.</li>
       <li>Keep devices and exported backups secure. Backups are not encrypted by this application.</li>
       <li>Follow applicable privacy laws, professional ethics, and organizational policies, including HIPAA and FERPA where applicable.</li>
     </ul>
     <p>Application records are designed to be stored locally. Local storage and learner IDs alone do not guarantee de-identification or regulatory compliance. Hosting providers may process ordinary connection metadata.</p>
     <p>Do not use the application if you cannot meet these requirements.</p>
     <label className="check"><input type="checkbox" checked={checked} onChange={e=>setChecked(e.target.checked)}/>I have read and understand this notice and agree not to enter or upload identifying learner information.</label>
     <button className="primary full" disabled={!checked} onClick={()=>{if(!checked)return;try{localStorage.setItem(PRIVACY_NOTICE_KEY,'accepted');}catch{/* Require acknowledgment again on next load if storage is unavailable. */}setAccepted(true);}}>I agree — Continue to TrialTechLearning</button>
   </section>
 </main>;
}

createRoot(document.getElementById('root')!).render(<React.StrictMode><PrivacyGate/></React.StrictMode>);
