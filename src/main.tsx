import React, { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import './style.css';
import SpotlightCard from './SpotlightCard';
import BranchedMenu from './BranchedMenu';
import BuiltinLibrary, { stimulusUrl, type BuiltinStimulus } from './BuiltinLibrary';

// Navigation icons
type AppIconName = 'clipboard' | 'users' | 'images' | 'trials' | 'chart' | 'database' | 'save' | 'copy' | 'play' | 'info';
function AppIcon({ name, size = 19 }: {
    name: AppIconName;
    size?: number;
}) {
    const common = { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, 'aria-hidden': true as const, style: { flexShrink: 0 } };
    const shapes: Record<AppIconName, React.ReactNode> = {
        clipboard: <><rect x="8" y="4" width="12" height="18" rx="2"/><path d="M8 8H6a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h2"/><rect x="10" y="2" width="8" height="5" rx="1"/><path d="M11 12h6M11 16h6"/></>,
        users: <><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/></>,
        images: <><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/></>,
        trials: <><path d="m3 6 2 2 4-4M13 6h8M3 13l2 2 4-4M13 13h8M3 20l2 2 4-4M13 20h8"/></>,
        chart: <><path d="M3 3v18h18M7 16l5-5 4 3 5-7"/></>,
        database: <><ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M3 5v14c0 1.7 4 3 9 3s9-1.3 9-3V5M3 12c0 1.7 4 3 9 3s9-1.3 9-3"/></>,
        save: <><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2Z"/><path d="M17 21v-8H7v8M7 3v5h8"/></>,
        copy: <><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2M14 11v6M11 14h6"/></>,
        info: <><circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 7h.01"/></>,
        play: <path d="m8 5 11 7-11 7V5Z"/>
    };
    return <svg {...common}>{shapes[name]}</svg>;
}

// Domain types and target matching
type Category = string;
type Attributes = Record<string, string[]>;
type TargetRule = Record<string, string>;
type TargetMode = 'fixed' | 'random' | 'sequential' | 'manual';
const CLASS_KEY = '__stimulus_class__';
const FFC_KEY = '__ffc_category__';
const memberships = (s: {
    category?: string;
    categories?: string[];
}) => s.categories ?? (s.category ? [s.category] : []);
const hasCategory = (s: {
    category?: string;
    categories?: string[];
}, c: string) => memberships(s).includes(c);
const TAG_KEY = '__custom_tags__';
const RULE_TAGS = '__required_tags__';
const tagsOf = (s: {
    attributes?: Attributes;
}) => s.attributes?.[TAG_KEY] ?? [];
const requiredTags = (r: TargetRule): string[] => { try {
    return JSON.parse(r[RULE_TAGS] ?? '[]');
}
catch {
    return [];
} };
const ruleLabel = (r: TargetRule) => [r[CLASS_KEY], ...requiredTags(r), r[FFC_KEY]].filter(Boolean).join(' / ');
const migrateRule = (r: TargetRule): TargetRule => ({ ...r, [CLASS_KEY]: r[CLASS_KEY] ?? '' });
type Stimulus = {
    id: string;
    name: string;
    url: string;
    category: Category;
    categories?: Category[];
    attributes?: Attributes;
};
const DEFAULT_CATEGORIES: Category[] = [];
type Trial = {
    number: number;
    time: string;
    target: string;
    selected: string;
    correct: boolean;
    prompt: string;
    latencyMs: number;
    audioPlayed: boolean;
    voided: boolean;
};
const PROMPTS = ['Independent', 'Gestural', 'Verbal', 'Model', 'Partial physical', 'Full physical'];
const seed: Stimulus[] = [];
type Student = {
    id: string;
    name: string;
};
type PhaseAnnotation = {
    id: string;
    sessionId?: string;
    date?: string;
    label: string;
};
type SavedProgram = {
    phaseAnnotations?: PhaseAnnotation[];
    studentId?: string | null;
    id: string;
    name: string;
    target: string;
    attributeRules?: TargetRule[];
    targetMode?: TargetMode;
    arraySize: number;
    promptLevels: string[];
    prompt: string;
    reinforcePrompted: boolean;
    audioId: string | null;
    imageIds?: string[];
    masteryPercent?: number;
    masterySessions?: number | null;
    masteryDays?: number | null;
    errorCorrectionCount?: number;
    errorCorrectionPrompt?: string;
    therapistMode?: boolean;
};
type TrialEdit = {
    trialIndex: number;
    time: string;
    before: {
        correct: boolean;
        selected: string;
        prompt: string;
        voided: boolean;
    };
    after: {
        correct: boolean;
        selected: string;
        prompt: string;
        voided: boolean;
    };
};
type SavedSession = {
    studentId?: string | null;
    id: string;
    program: string;
    programId?: string | null;
    time: string;
    trials: Trial[];
    edits?: TrialEdit[];
};
type MediaEntry = {
    id: string;
    name: string;
    kind: 'image' | 'audio';
    blob: Blob;
    category?: Category;
    categories?: Category[];
    attributes?: Attributes;
};

// IndexedDB media persistence
const DB_NAME = 'dtt-local-media';
function mediaDb(): Promise<IDBDatabase> { return new Promise((resolve, reject) => { const req = indexedDB.open(DB_NAME, 1); req.onupgradeneeded = () => { req.result.createObjectStore('media', { keyPath: 'id' }); }; req.onsuccess = () => resolve(req.result); req.onerror = () => reject(req.error); }); }
async function mediaPut(entry: MediaEntry) { const db = await mediaDb(); return new Promise<void>((resolve, reject) => { const tx = db.transaction('media', 'readwrite'); tx.objectStore('media').put(entry); tx.oncomplete = () => { db.close(); resolve(); }; tx.onerror = () => { db.close(); reject(tx.error); }; }); }
async function mediaAll(): Promise<MediaEntry[]> { const db = await mediaDb(); return new Promise((resolve, reject) => { const tx = db.transaction('media', 'readonly'); const req = tx.objectStore('media').getAll(); req.onsuccess = () => { db.close(); resolve(req.result as MediaEntry[]); }; req.onerror = () => { db.close(); reject(req.error); }; }); }
async function mediaDelete(id: string) {
    const db = await mediaDb();
    return new Promise<void>((resolve, reject) => {
        const tx = db.transaction('media', 'readwrite');
        tx.objectStore('media').delete(id);
        tx.oncomplete = () => { db.close(); resolve(); };
        tx.onerror = () => { db.close(); reject(tx.error); };
        tx.onabort = () => { db.close(); reject(tx.error); };
    });
}

// Workspace backup serialization
type BackupMedia = {
    id: string;
    name: string;
    kind: 'image' | 'audio';
    category?: Category;
    categories?: Category[];
    attributes?: Attributes;
    mime: string;
    data: string;
};
type DttBackup = {
    format: 'dtt-workspace-backup';
    version: 1 | 2;
    createdAt: string;
    programs: SavedProgram[];
    sessions: SavedSession[];
    categories: Category[];
    media: BackupMedia[];
    students?: Student[];
};
const blobAsDataUrl = (blob: Blob): Promise<string> => new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
});
const dataUrlAsBlob = (data: string): Blob => {
    const match = /^data:([^;,]*)(?:;base64)?,(.*)$/s.exec(data);
    if (!match || !data.includes(';base64,'))
        throw new Error('Invalid media encoding');
    const raw = atob(match[2]);
    const bytes = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++)
        bytes[i] = raw.charCodeAt(i);
    return new Blob([bytes], { type: match[1] || 'application/octet-stream' });
};
async function replaceAllMedia(entries: MediaEntry[]): Promise<void> {
    const db = await mediaDb();
    return new Promise<void>((resolve, reject) => {
        const tx = db.transaction('media', 'readwrite');
        const store = tx.objectStore('media');
        store.clear();
        for (const entry of entries)
            store.put(entry);
        tx.oncomplete = () => { db.close(); resolve(); };
        tx.onerror = () => { const err = tx.error; db.close(); reject(err); };
        tx.onabort = () => { const err = tx.error; db.close(); reject(err); };
    });
}

// Local storage and shared utilities
const readJSON = <T,>(key: string, fallback: T): T => { try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) as T : fallback;
}
catch {
    return fallback;
} };
const uid = () => crypto.randomUUID();
const normalize = (name: string) => name.trim().normalize('NFC').toLocaleLowerCase();
const mix = <T,>(items: T[]): T[] => {
    const result = [...items];
    for (let i = result.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [result[i], result[j]] = [result[j], result[i]];
    }
    return result;
};

// Application state and workflows
// Informational page; independent of learner and session state.
function AboutPage() {
    return (
        <>
            <section className="panel" aria-labelledby="about-title">
                <p className="eyebrow">ABOUT THE APPLICATION</p>
                <h2 id="about-title">TrialTech</h2>
                <p>
                    TrialTech is a free-to-use educational tool designed to support
                    discrete-trial training (DTT) and skill acquisition in applied behavior
                    analysis (ABA) and educational settings.
                </p>
                <h3>Key features</h3>
                <ul>
                    <li>Customizable skill acquisition programs and stimulus arrays.</li>
                    <li>Shared image and audio libraries with categories and tags.</li>
                    <li>Configurable prompting, reinforcement, and error correction.</li>
                    <li>Trial-by-trial data collection and performance graphs.</li>
                    <li>Session exports and local workspace backup and restoration.</li>
                </ul>
            </section>
            <section className="panel" aria-labelledby="about-privacy">
                <h2 id="about-privacy">Privacy and data storage</h2>
                <p>
                    Application records and media are designed to remain in local browser
                    storage on the device. Clearing browser data may remove saved records.
                    Exported backups are not encrypted by this application.
                </p>
                <p>
                    TrialTech is not represented as HIPAA- or FERPA-compliant.
                    Do not enter or upload identifying learner information. Local storage
                    and non-identifying learner IDs alone do not guarantee compliance.
                </p>
            </section>
            <section className="panel" aria-labelledby="about-use">
                <h2 id="about-use">Intended use and limitations</h2>
                <p>
                    This application supports educational instruction and data collection.
                    It is not a substitute for professional judgment, individualized
                    assessment, clinical supervision, or an official record system.
                </p>
                <h3>Development</h3>
                <p>Developed by Joseph LaBarbera.</p>
                <p>TrialTech is an independently developed application.</p>
            </section>
        </>
    );
}

function App() {

    // Application navigation and program configuration
    const [page, setPage] = useState<'students' | 'setup' | 'create' | 'run' | 'results' | 'graphs' | 'library' | 'history' | 'data' | 'about'>('students');
    const [program, setProgram] = useState('');
    const [stimuli, setStimuli] = useState<Stimulus[]>(seed);
    const [target, setTarget] = useState<Category>('');
    const [attributeRules, setAttributeRules] = useState<TargetRule[]>([{ [CLASS_KEY]: '' }]);
    const [targetMode, setTargetMode] = useState<TargetMode>('fixed');
    const [attributeMode, setAttributeMode] = useState(true);
    const [trialTarget, setTrialTarget] = useState('');
    const trialTargetRef = useRef('');
    const correctIdRef = useRef('');
    const loadRules = (p: SavedProgram) => { setAttributeMode(p.attributeRules !== undefined); setAttributeRules(p.attributeRules?.map(migrateRule) ?? []); setTargetMode(p.targetMode ?? 'fixed'); const rs = p.attributeRules ?? []; setConfiguration(rs.some(r => requiredTags(r).length > 1) || rs[0]?.__configuration === 'combined' ? 'combined' : 'single'); try {
        setTagGroups(JSON.parse(rs[0]?.__groups ?? '[]').length ? JSON.parse(rs[0].__groups) : [{ name: 'Group 1', tags: [] }]);
    }
    catch {
        setTagGroups([{ name: 'Group 1', tags: [] }]);
    } };
    const [categories, setCategories] = useState<Category[]>(() => readJSON('dtt-categories', DEFAULT_CATEGORIES));
    const [newCategory, setNewCategory] = useState('');
    const [categoryBusy, setCategoryBusy] = useState(false);
    const [bulkCategory, setBulkCategory] = useState('');
    const [newTag, setNewTag] = useState('');
    const [bulkTag, setBulkTag] = useState('');
    const [tagFilter, setTagFilter] = useState('');
    const allTags = Array.from(new Set(stimuli.flatMap(tagsOf))).sort();
    const [manageCategory, setManageCategory] = useState('');
    const [categoryLabel, setCategoryLabel] = useState('');
    const [activeProgramId, setActiveProgramId] = useState<string | null>(null);
    const [selectedProgramId, setSelectedProgramId] = useState('');
    const [graphProgramId, setGraphProgramId] = useState('');
    const [graphStartSession, setGraphStartSession] = useState('');
    const [graphEndSession, setGraphEndSession] = useState('');
    const [phaseSessionId, setPhaseSessionId] = useState('');
    const [phaseLabel, setPhaseLabel] = useState('Intervention');
    const [editingPhaseId, setEditingPhaseId] = useState<string | null>(null);
    const [editingPhaseLabel, setEditingPhaseLabel] = useState('');
    const sessionRunId = useRef<string | null>(null);

    // Stimulus library filters and selection
    const [libraryCategory, setLibraryCategory] = useState('all');
    const [librarySearch, setLibrarySearch] = useState('');
    const [libraryPage, setLibraryPage] = useState(1);
    const [libraryPageSize, setLibraryPageSize] = useState(24);
    const [librarySelected, setLibrarySelected] = useState<string[]>([]);
    const [arraySize, setArraySize] = useState(3);
    const [promptLevels, setPromptLevels] = useState<string[]>(['Independent', 'Gestural', 'Partial physical', 'Full physical']);
    const [prompt, setPrompt] = useState('Independent');
    const [errorCorrectionCount, setErrorCorrectionCount] = useState(0);
    const [errorCorrectionPrompt, setErrorCorrectionPrompt] = useState('Model');
    const [therapistMode, setTherapistMode] = useState(true);
    const correctionsRemainingRef = useRef(0);
    const responseLockedRef = useRef(false);
    const [audioId, setAudioId] = useState<string | null>(null);
    const [audioLibrary, setAudioLibrary] = useState<{
        id: string;
        name: string;
        url: string;
    }[]>([]);

    // Learner profiles and saved programs
    const [students, setStudents] = useState<Student[]>(() => readJSON('dtt-students', []));
    const [studentId, setStudentId] = useState<string>(() => localStorage.getItem('dtt-active-student') || '');
    const [studentName, setStudentName] = useState('');
    const [editingStudentId, setEditingStudentId] = useState<string | null>(null);
    const [editingStudentName, setEditingStudentName] = useState('');
    const [templateProgramId, setTemplateProgramId] = useState('');
    const activeStudent = students.find(x => x.id === studentId);
    const studentPrograms = (programs: SavedProgram[]) => programs.filter(p => p.studentId === studentId);
    const studentSessions = (sessions: SavedSession[]) => sessions.filter(x => x.studentId === studentId);
    const [savedPrograms, setSavedPrograms] = useState<SavedProgram[]>(() => readJSON('dtt-programs', []));

    // Session history and trial editing
    const [sessionHistory, setSessionHistory] = useState<SavedSession[]>(() => readJSON('dtt-sessions', []));
    const [historySessionId, setHistorySessionId] = useState<string | null>(null);
    const [editingTrial, setEditingTrial] = useState<number | null>(null);
    const [editCorrect, setEditCorrect] = useState(true);
    const [editNoResponse, setEditNoResponse] = useState(false);
    const [editPrompt, setEditPrompt] = useState('Independent');
    const [editVoided, setEditVoided] = useState(false);
    const [historyProgramFilter, setHistoryProgramFilter] = useState('all');
    const [status, setStatus] = useState('Loading local media…');
    const [backupBusy, setBackupBusy] = useState(false);
    const restoreInputRef = useRef<HTMLInputElement | null>(null);
    const [ready, setReady] = useState(false);
    const [audioName, setAudioName] = useState('No clip selected');
    const [reinforcePrompted, setReinforcePrompted] = useState(true);
    const [trials, setTrials] = useState<Trial[]>([]);
    const [choice, setChoice] = useState<string | null>(null);
    const [waitingNext, setWaitingNext] = useState(false);
    const [selectingTarget, setSelectingTarget] = useState(false);
    const [manualIndex, setManualIndex] = useState('');
    const [configuration, setConfiguration] = useState<'single' | 'combined'>('single');
    const [tagGroups, setTagGroups] = useState<{
        name: string;
        tags: string[];
    }[]>([{ name: 'Group 1', tags: [] }]);
    const [array, setArray] = useState<Stimulus[]>([]);
    const [audioBusy, setAudioBusy] = useState(false);
    const [audioError, setAudioError] = useState('');
    const startAt = useRef(performance.now());
    const activeRunRef = useRef(false);
    const [therapistOpen, setTherapistOpen] = useState(false);
    const [sessionPaused, setSessionPaused] = useState(false);
    const pausedRef = useRef(false);
    const pauseStartedRef = useRef<number | null>(null);
    const advanceEpochRef = useRef(0);
    const lastInitialRef = useRef<{
        array: Stimulus[];
        startedAt: number;
        number: number;
        target: string;
        correctId: string;
    } | null>(null);
    const trialCountRef = useRef(0);
    const openTherapist = () => { setTherapistOpen(true); pauseSession(); };
    const pauseSession = () => { if (!pausedRef.current) {
        pausedRef.current = true;
        pauseStartedRef.current = performance.now();
        setSessionPaused(true);
        advanceEpochRef.current++;
    } };
    const resumeSession = () => { if (pausedRef.current) {
        if (pauseStartedRef.current !== null)
            startAt.current += performance.now() - pauseStartedRef.current;
        pauseStartedRef.current = null;
        pausedRef.current = false;
        setSessionPaused(false);
    } };
    const closeTherapist = () => { setTherapistOpen(false); resumeSession(); if (!waitingNext && choice !== null && !responseLockedRef.current) {
        if (correctionsRemainingRef.current > 0) {
            setChoice(null);
            startAt.current = performance.now();
        }
        else {
            prepare(currentImages);
        }
    } };
    const confirmEndSession = () => { pauseSession(); if (window.confirm('End this session and save the recorded trials?')) {
        setTherapistOpen(false);
        endSession();
    }
    else if (!therapistOpen)
        resumeSession(); };
    const undoResponse = () => {
        if (!lastInitialRef.current) {
            alert('No initial response is available to undo.');
            return;
        }
        const snapshot = lastInitialRef.current;
        if (trialCountRef.current !== snapshot.number) {
            alert('Only the most recent initial response can be undone.');
            return;
        }
        advanceEpochRef.current++;
        correctionsRemainingRef.current = 0;
        responseLockedRef.current = false;
        setAudioBusy(false);
        setTrials(prev => prev.slice(0, -1));
        trialCountRef.current = Math.max(0, trialCountRef.current - 1);
        trialTargetRef.current = snapshot.target;
        setTrialTarget(snapshot.target);
        correctIdRef.current = snapshot.correctId;
        setArray(snapshot.array);
        setChoice(null);
        setWaitingNext(false);
        setSelectingTarget(false);
        startAt.current = performance.now();
        pauseStartedRef.current = performance.now();
        lastInitialRef.current = null;
    };
    const recordNoResponse = () => {
        if (!activeRunRef.current || !pausedRef.current || waitingNext || selectingTarget || correctionsRemainingRef.current > 0 || choice !== null || responseLockedRef.current) {
            alert('Wait until the current response finishes before recording No Response.');
            return;
        }
        lastInitialRef.current = { array: [...array], startedAt: startAt.current, number: trialCountRef.current + 1, target: trialTargetRef.current, correctId: correctIdRef.current };
        const latency = Math.max(0, Math.round((pauseStartedRef.current ?? performance.now()) - startAt.current));
        trialCountRef.current++;
        setTrials(prev => [...prev, { number: trialCountRef.current, time: new Date().toISOString(), target: trialTargetRef.current, selected: 'No response', correct: false, prompt, latencyMs: latency, audioPlayed: false, voided: false }]);
        correctionsRemainingRef.current = errorCorrectionCount;
        advanceEpochRef.current++;
        setWaitingNext(true);
        pauseStartedRef.current = performance.now();
    };
    const audioRef = useRef<HTMLAudioElement | null>(null);
    const fileUrls = useRef<string[]>([]);
    useEffect(() => { let alive = true; mediaAll().then(entries => { if (!alive)
        return; const images: Stimulus[] = []; const sounds: {
        id: string;
        name: string;
        url: string;
    }[] = []; for (const e of entries) {
        const url = URL.createObjectURL(e.blob);
        fileUrls.current.push(url);
        if (e.kind === 'image')
            images.push({ id: e.id, name: e.name, url, category: memberships(e)[0] ?? '', categories: memberships(e), attributes: e.attributes });
        else
            sounds.push({ id: e.id, name: e.name, url });
    } setStimuli(images); setAudioLibrary(sounds); setCategories(prev => Array.from(new Set([...prev, ...images.flatMap(memberships)]))); setTarget(t => images.some(i => hasCategory(i, t)) ? t : images[0]?.category || ''); setReady(true); setStatus(''); }).catch(() => { setReady(true); setStatus('Unable to open local storage. Do not record data.'); }); return () => { alive = false; fileUrls.current.forEach(URL.revokeObjectURL); }; }, []);
    useEffect(() => { localStorage.setItem('dtt-categories', JSON.stringify(categories)); }, [categories]);
    useEffect(() => { localStorage.setItem('dtt-programs', JSON.stringify(savedPrograms)); }, [savedPrograms]);
    useEffect(() => { localStorage.setItem('dtt-students', JSON.stringify(students)); }, [students]);
    useEffect(() => { localStorage.setItem('dtt-active-student', studentId); }, [studentId]);
    useEffect(() => { localStorage.setItem('dtt-sessions', JSON.stringify(sessionHistory)); }, [sessionHistory]);

    // Workspace export and restore
    const exportWorkspace = async () => {
        if (backupBusy || !ready)
            return;
        setBackupBusy(true);
        try {
            const entries = await mediaAll();
            const media: BackupMedia[] = [];
            for (const entry of entries) {
                media.push({ id: entry.id, name: entry.name, kind: entry.kind, category: entry.category, categories: entry.categories, attributes: entry.attributes, mime: entry.blob.type, data: await blobAsDataUrl(entry.blob) });
            }
            const backup: DttBackup = { format: 'dtt-workspace-backup', version: 2, students, createdAt: new Date().toISOString(), programs: savedPrograms, sessions: sessionHistory, categories, media };
            const blob = new Blob([JSON.stringify(backup)], { type: 'application/json' });
            const url = URL.createObjectURL(blob);
            const anchor = document.createElement('a');
            anchor.href = url;
            anchor.download = 'dtt-backup-' + new Date().toISOString().slice(0, 10) + '.json';
            document.body.appendChild(anchor);
            anchor.click();
            anchor.remove();
            setTimeout(() => URL.revokeObjectURL(url), 60000);
            setStatus('Backup downloaded. Store it securely; the file is NOT encrypted.');
        }
        catch (error) {
            console.error('Backup failed', error);
            setStatus('Backup failed. No stored data was changed.');
        }
        finally {
            setBackupBusy(false);
        }
    };
    const restoreWorkspace = async (file?: File) => {
        if (!file || backupBusy || !ready)
            return;
        setBackupBusy(true);
        try {
            const raw = JSON.parse(await file.text()) as Partial<DttBackup>;
            if (raw.format !== 'dtt-workspace-backup' || (raw.version !== 1 && raw.version !== 2) ||
                !Array.isArray(raw.programs) || !Array.isArray(raw.sessions) ||
                !Array.isArray(raw.categories) || !Array.isArray(raw.media))
                throw new Error('Not a supported DTT backup');
            if (!raw.programs.every(p => p && typeof p.id === 'string' && typeof p.name === 'string') ||
                !raw.sessions.every(x => x && typeof x.id === 'string' && Array.isArray(x.trials)) ||
                !raw.categories.every(c => typeof c === 'string') ||
                !raw.media.every(m => m && typeof m.id === 'string' && typeof m.name === 'string' &&
                    (m.kind === 'image' || m.kind === 'audio') && typeof m.data === 'string'))
                throw new Error('Invalid backup contents');
            if (raw.version === 2 && (!Array.isArray(raw.students) || !raw.students.every(x => x && typeof x.id === 'string' && typeof x.name === 'string')))
                throw new Error('Invalid student profiles');
            const entries: MediaEntry[] = raw.media.map(m => ({ id: m.id, name: m.name, kind: m.kind, category: m.category, categories: m.categories, attributes: m.attributes, blob: dataUrlAsBlob(m.data) }));
            const confirmed = window.confirm(`Restore backup from ${raw.createdAt || 'unknown date'}?\n\nThis REPLACES all current programs, session history, image categories, images and audio on this device.\n\nExport your current workspace first if you want to keep it.`);
            if (!confirmed) {
                setStatus('Restore cancelled; existing data unchanged.');
                return;
            }
            // Media is replaced in one IndexedDB transaction. Local settings are written only after it succeeds.
            await replaceAllMedia(entries);
            localStorage.setItem('dtt-programs', JSON.stringify(raw.programs));
            localStorage.setItem('dtt-sessions', JSON.stringify(raw.sessions));
            localStorage.setItem('dtt-categories', JSON.stringify(raw.categories));
            localStorage.setItem('dtt-students', JSON.stringify(raw.students || []));
            localStorage.removeItem('dtt-active-student');
            window.location.reload();
        }
        catch (error) {
            console.error('Restore failed', error);
            alert('Restore failed: ' + (error instanceof Error ? error.message : 'Unknown error') + '. Please check your backup file.');
            setStatus('Restore failed. Review your backup file.');
        }
        finally {
            setBackupBusy(false);
        }
    };

    // Learner profile management
    const selectStudent = (id: string) => {
        if (page === 'run') {
            alert('End the current session before switching students.');
            return;
        }
        setStudentId(id);
        setActiveProgramId(null);
        setSelectedProgramId('');
        setGraphProgramId('');
        setHistorySessionId(null);
        setHistoryProgramFilter('all');
        setProgram('');
        setAttributeMode(true);
        setAttributeRules([{ [CLASS_KEY]: '' }]);
        setConfiguration('single');
        setTagGroups([{ name: 'Group 1', tags: [] }]);
        setTarget('');
        setTargetMode('fixed');
        setPage('setup');
    };
    const addStudent = () => {
        const name = studentName.trim();
        if (!name)
            return;
        if (students.some(x => x.name.toLocaleLowerCase() === name.toLocaleLowerCase())) {
            alert('A student with that learner ID already exists.');
            return;
        }
        const id = uid();
        setStudents(prev => [...prev, { id, name }]);
        setStudentName('');
        selectStudent(id);
    };
    const beginEditStudent = (st: Student) => { setEditingStudentId(st.id); setEditingStudentName(st.name); };
    const saveStudentName = (id: string) => {
        const name = editingStudentName.trim();
        if (!name) {
            alert('Enter a non-identifying learner ID.');
            return;
        }
        if (students.some(st => st.id !== id && st.name.trim().toLocaleLowerCase() === name.toLocaleLowerCase())) {
            alert('A student with that learner ID already exists.');
            return;
        }
        setStudents(prev => prev.map(st => st.id === id ? { ...st, name } : st));
        setEditingStudentId(null);
        setEditingStudentName('');
    };
    const deleteStudent = (st: Student) => {
        if (page === 'run') {
            alert('End the current session before deleting a student.');
            return;
        }
        const programCount = savedPrograms.filter(p => p.studentId === st.id).length;
        const sessionCount = sessionHistory.filter(x => x.studentId === st.id).length;
        const message = `Are you sure you want to delete the profile for "${st.name}"?\n\nThis will permanently delete ${programCount} assigned program(s) and ${sessionCount} saved session(s), including their performance history.\n\nShared images and audio will NOT be deleted.\n\nThis cannot be undone unless you restore a previous backup.`;
        if (!window.confirm(message))
            return;
        setSavedPrograms(prev => prev.filter(p => p.studentId !== st.id));
        setSessionHistory(prev => prev.filter(x => x.studentId !== st.id));
        setStudents(prev => prev.filter(x => x.id !== st.id));
        if (editingStudentId === st.id) {
            setEditingStudentId(null);
            setEditingStudentName('');
        }
        if (studentId === st.id) {
            setStudentId('');
            setActiveProgramId(null);
            setSelectedProgramId('');
            setGraphProgramId('');
            setHistorySessionId(null);
            setHistoryProgramFilter('all');
            setTemplateProgramId('');
            setProgram('');
        }
        else if (templateProgramId && savedPrograms.some(p => p.id === templateProgramId && p.studentId === st.id))
            setTemplateProgramId('');
    };
    const assignTemplate = () => {
        if (!activeStudent || !templateProgramId)
            return;
        const source = savedPrograms.find(p => p.id === templateProgramId);
        if (!source)
            return;
        if (studentPrograms(savedPrograms).some(p => p.name.toLocaleLowerCase() === source.name.toLocaleLowerCase())) {
            alert('This student already has a program with that name.');
            return;
        }
        const id = uid();
        const copy: SavedProgram = { ...source, id, studentId, phaseAnnotations: [] };
        setSavedPrograms(prev => [...prev, copy]);
        // Load the newly assigned copy immediately; React state has not updated yet.
        setActiveProgramId(id);
        setSelectedProgramId(id);
        setProgram(copy.name);
        setTarget(categories.includes(copy.target) ? copy.target : (stimuli.find(s => s.id === copy.target)?.category || copy.target));
        loadRules(copy);
        setArraySize(copy.arraySize);
        setPromptLevels([...copy.promptLevels]);
        setPrompt(copy.prompt);
        setErrorCorrectionCount(copy.errorCorrectionCount ?? 0);
        setErrorCorrectionPrompt(copy.errorCorrectionPrompt ?? 'Model');
        setTherapistMode(copy.therapistMode ?? true);
        setReinforcePrompted(copy.reinforcePrompted);
        chooseAudio(copy.audioId);
        setTemplateProgramId('');
        setStatus('Program copied and loaded for this student. Session data will remain separate.');
    };
    const chooseAudio = (id: string | null, library = audioLibrary) => { setAudioId(id); const item = library.find(x => x.id === id); setAudioName(item?.name || 'No clip selected'); audioRef.current = item ? new Audio(item.url) : null; if (audioRef.current)
        audioRef.current.preload = 'auto'; };
    const currentImages = stimuli;
    const activeRules = attributeMode ? (targetMode === 'fixed' ? attributeRules.slice(0, 1) : attributeRules) : [{}];
    const ruleClass = (rule: TargetRule) => rule[CLASS_KEY] ?? target;
    const pools = (list: Stimulus[], rule: TargetRule) => { const cls = ruleClass(rule), tags = requiredTags(rule), ffc = rule[FFC_KEY]; const match = (s: Stimulus) => tags.length ? tags.every(t => tagsOf(s).includes(t)) : !!ffc && hasCategory(s, ffc); return attributeMode ? { goals: list.filter(s => hasCategory(s, cls) && match(s)), others: list.filter(s => hasCategory(s, cls) && !match(s)) } : { goals: list.filter(s => hasCategory(s, target)), others: list.filter(s => !hasCategory(s, target)) }; };
    const configureTargets = (cls: string, mode: 'single' | 'combined', groups: {
        name: string;
        tags: string[];
    }[]) => { setTarget(cls); setConfiguration(mode); setTagGroups(groups); const found = new Map<string, TargetRule>(); if (cls && groups.length && groups.every(g => g.tags.length)) {
        for (const image of stimuli.filter(x => hasCategory(x, cls))) {
            let combos: string[][] = [[]];
            for (const g of groups)
                combos = combos.flatMap(c => g.tags.filter(t => tagsOf(image).includes(t) && !c.includes(t)).map(t => [...c, t]));
            for (const c of combos) {
                const k = JSON.stringify([...c].sort());
                found.set(k, { [CLASS_KEY]: cls, [RULE_TAGS]: k });
            }
        }
    } const rs = [...found.values()]; const metadata = { __configuration: mode, __groups: JSON.stringify(groups) }; setAttributeRules(rs.length ? rs.map((r, i) => i === 0 ? { ...r, ...metadata } : r) : [{ [CLASS_KEY]: cls, ...metadata }]); if (rs.length > 1 && targetMode === 'fixed')
        setTargetMode('manual'); };
    const libraryFiltered = stimuli.filter(s => (libraryCategory === 'all' || (libraryCategory === '__uncategorized__' ? !memberships(s).length : hasCategory(s, libraryCategory))) &&
        (!tagFilter || tagsOf(s).includes(tagFilter)) && s.name.toLocaleLowerCase().includes(librarySearch.trim().toLocaleLowerCase())).sort((a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name));
    const libraryPages = Math.max(1, Math.ceil(libraryFiltered.length / libraryPageSize));
    const visibleLibrary = libraryFiltered.slice((Math.min(libraryPage, libraryPages) - 1) * libraryPageSize, Math.min(libraryPage, libraryPages) * libraryPageSize);
    const selectedVisible = visibleLibrary.filter(s => librarySelected.includes(s.id));
    const renameImage = async (s: Stimulus, name: string) => {
        const clean = name.trim();
        if (!clean || clean === s.name)
            return;
        try {
            const db = await mediaDb();
            const entry = await new Promise<MediaEntry | undefined>((resolve, reject) => {
                const tx = db.transaction('media', 'readonly');
                const req = tx.objectStore('media').get(s.id);
                req.onsuccess = () => resolve(req.result as MediaEntry | undefined);
                req.onerror = () => reject(req.error);
            });
            db.close();
            if (!entry)
                throw new Error('Image not found');
            await mediaPut({ ...entry, name: clean, attributes: s.attributes });
            setStimuli(prev => prev.map(x => x.id === s.id ? { ...x, name: clean } : x));
            setStatus('Image name saved locally');
        }
        catch (e) {
            console.error(e);
            setStatus('Could not save image name');
        }
    };

    // Program persistence and validation
    const makeProgram = (id: string): SavedProgram => ({
        studentId, id, name: program.trim(), target, attributeRules: attributeMode ? attributeRules : undefined, targetMode: attributeMode ? targetMode : undefined, arraySize, promptLevels: [...promptLevels], prompt,
        reinforcePrompted, audioId,
        errorCorrectionCount, errorCorrectionPrompt, therapistMode,
        masteryPercent: savedPrograms.find(p => p.id === id)?.masteryPercent ?? 80,
        masterySessions: savedPrograms.find(p => p.id === id)?.masterySessions ?? 3,
        masteryDays: savedPrograms.find(p => p.id === id)?.masteryDays ?? null,
        phaseAnnotations: savedPrograms.find(p => p.id === id)?.phaseAnnotations ?? []
    });
    // The check mark is derived from the actual saved configuration, not a timer.
    // Unsaved program settings remove the check mark.
    const savedActiveProgram = savedPrograms.find(p => p.id === activeProgramId);
    const currentConfig = activeProgramId ? makeProgram(activeProgramId) : null;
    const isProgramSaved = !!(savedActiveProgram && currentConfig &&
        savedActiveProgram.name === currentConfig.name &&
        savedActiveProgram.target === currentConfig.target &&
        JSON.stringify(savedActiveProgram.attributeRules) === JSON.stringify(currentConfig.attributeRules) &&
        (savedActiveProgram.targetMode ?? 'fixed') === (currentConfig.targetMode ?? 'fixed') &&
        savedActiveProgram.arraySize === currentConfig.arraySize &&
        JSON.stringify(savedActiveProgram.promptLevels) === JSON.stringify(currentConfig.promptLevels) &&
        savedActiveProgram.prompt === currentConfig.prompt &&
        savedActiveProgram.reinforcePrompted === currentConfig.reinforcePrompted &&
        savedActiveProgram.audioId === currentConfig.audioId &&
        (savedActiveProgram.errorCorrectionCount ?? 0) === errorCorrectionCount &&
        (savedActiveProgram.errorCorrectionPrompt ?? 'Model') === errorCorrectionPrompt &&
        (savedActiveProgram.therapistMode ?? true) === therapistMode);
    const duplicateProgramName = (excludeId: string | null) => savedPrograms.some(p => p.id !== excludeId && p.studentId === studentId && p.name.trim().toLocaleLowerCase() === program.trim().toLocaleLowerCase());
    const canSave = () => {
        if (!ready) {
            alert('Local media is still loading. Please try again.');
            setStatus('Wait for local media to finish loading');
            return false;
        }
        if (!program.trim()) {
            alert('Enter a program name before saving.');
            setStatus('Program name is required');
            return false;
        }
        // Saving settings must work even when images are missing or temporarily excluded.
        // Start session separately validates that a target image exists.
        return true;
    };
    const openNewProgram = () => {
        const name = window.prompt('Enter the new program name:')?.trim();
        if (!name)
            return;
        if (savedPrograms.some(p => p.studentId === studentId && normalize(p.name) === normalize(name))) {
            alert('A program with this name already exists.');
            return;
        }
        if (program.trim() && !isProgramSaved && !window.confirm('Discard the current unsaved program settings?'))
            return;
        setActiveProgramId(null);
        setSelectedProgramId('');
        setProgram(name);
        setTarget('');
        setAttributeMode(true);
        setAttributeRules([{ [CLASS_KEY]: '' }]);
        setConfiguration('single');
        setTagGroups([{ name: 'Group 1', tags: [] }]);
        setTargetMode('fixed');
        setArraySize(3);
        setPromptLevels(['Independent', 'Gestural', 'Partial physical', 'Full physical']);
        setPrompt('Independent');
        setErrorCorrectionCount(0);
        setErrorCorrectionPrompt('Model');
        setTherapistMode(true);
        setReinforcePrompted(true);
        chooseAudio(null);
        setStatus('New program');
        setPage('create');
    };
    const saveProgram = () => {
        if (!canSave())
            return;
        const editingId = activeProgramId && savedPrograms.some(p => p.id === activeProgramId)
            ? activeProgramId : null;
        if (!editingId) {
            const sameName = savedPrograms.find(p => p.studentId === studentId && p.name.trim().toLocaleLowerCase() === program.trim().toLocaleLowerCase());
            if (sameName) {
                alert(`"${sameName.name}" already exists. Select it from Saved programs to load it before editing.`);
                setStatus('Load the existing program before saving changes');
                return;
            }
            saveAsNewProgram();
            return;
        }
        if (duplicateProgramName(editingId)) {
            alert('A different saved program already has this name. Choose a different name.');
            setStatus('Program name already exists');
            return;
        }
        setSavedPrograms(prev => prev.map(p => p.id === editingId ? makeProgram(editingId) : p));
        setSelectedProgramId(editingId);
        setStatus('Changes saved to current program: ' + program.trim());
    };
    const saveAsNewProgram = () => {
        if (!canSave())
            return;
        if (duplicateProgramName(null)) {
            alert('A saved program with this name already exists. Use Save Skill Program to update the loaded program, or choose a different name.');
            setStatus('Program name already exists');
            return;
        }
        const id = uid();
        setSavedPrograms(prev => [...prev, makeProgram(id)]);
        setActiveProgramId(id);
        setSelectedProgramId(id);
        setStatus('Saved as a new program: ' + program.trim());
    };
    const loadProgram = (id: string, allowOtherStudent = false) => {
        const p = savedPrograms.find(x => x.id === id && (allowOtherStudent || x.studentId === studentId));
        if (!p)
            return;
        if (allowOtherStudent && p.studentId !== studentId) {
            if (!p.studentId || !students.some(st => st.id === p.studentId)) {
                alert("Copy an unassigned program to a student before editing it.");
                return;
            }
            selectStudent(p.studentId);
            setPage("create");
        }
        setActiveProgramId(id);
        setSelectedProgramId(id);
        setProgram(p.name);
        setTarget(categories.includes(p.target) ? p.target : (stimuli.find(s => s.id === p.target)?.category || p.target));
        loadRules(p);
        setArraySize(p.arraySize);
        setPromptLevels(p.promptLevels);
        setPrompt(p.prompt);
        setErrorCorrectionCount(p.errorCorrectionCount ?? 0);
        setErrorCorrectionPrompt(p.errorCorrectionPrompt ?? 'Model');
        setTherapistMode(p.therapistMode ?? true);
        setReinforcePrompted(p.reinforcePrompted);
        chooseAudio(p.audioId);
        setStatus('Program loaded');
    };
    const deleteProgram = (id: string, allowOtherStudent = false) => {
        const p = savedPrograms.find(x => x.id === id && (allowOtherStudent || x.studentId === studentId));
        if (!p)
            return;
        if (!window.confirm(`Delete saved program "${p.name}"? Images and session history will be kept.`))
            return;
        setSavedPrograms(prev => prev.filter(x => x.id !== id));
        if (activeProgramId === id) {
            setActiveProgramId(null);
            setProgram('');
            setTarget('');
            setAttributeMode(true);
            setAttributeRules([{ [CLASS_KEY]: '' }]);
            setConfiguration('single');
            setTagGroups([{ name: 'Group 1', tags: [] }]);
            setTargetMode('fixed');
        }
        if (selectedProgramId === id)
            setSelectedProgramId('');
        if (templateProgramId === id)
            setTemplateProgramId('');
        setStatus('Program deleted; shared images were kept');
    };
    const removeFromLibrary = async (s: Stimulus) => {
        const confirmed = window.confirm(`Permanently delete "${s.name}" from the shared image library?\n\nThis image will also be removed from EVERY saved program that uses it. This cannot be undone.`);
        if (!confirmed)
            return;
        try {
            // Only change the UI after IndexedDB confirms permanent deletion.
            await mediaDelete(s.id);
            setStimuli(prev => prev.filter(x => x.id !== s.id));
            setSavedPrograms(prev => prev.map(p => ({
                ...p,
                ...(Array.isArray(p.imageIds) ? { imageIds: p.imageIds.filter(id => id !== s.id) } : {})
            })));
            URL.revokeObjectURL(s.url);
            fileUrls.current = fileUrls.current.filter(url => url !== s.url);
            setStatus(`Permanently deleted "${s.name}" from the library and all programs.`);
        }
        catch (error) {
            console.error('Library image deletion failed:', error);
            setStatus('Could not delete image from device storage. No images were removed.');
        }
    };

    // Session completion and graph annotations
    const endSession = () => {
        activeRunRef.current = false;
        advanceEpochRef.current++;
        pausedRef.current = false;
        setSessionPaused(false);
        correctionsRemainingRef.current = 0;
        responseLockedRef.current = false;
        if (trials.length) {
            const id = sessionRunId.current || uid();
            sessionRunId.current = id;
            const record: SavedSession = { id, studentId, program, programId: activeProgramId, time: new Date().toISOString(), trials: [...trials] };
            setSessionHistory(prev => prev.some(x => x.id === id) ? prev.map(x => x.id === id ? record : x) : [...prev, record]);
        }
        setPage('results');
    };
    const toggleVoid = (index: number) => {
        const updated = trials.map((x, i) => i === index ? { ...x, voided: !x.voided } : x);
        setTrials(updated);
        if (sessionRunId.current) {
            const id = sessionRunId.current;
            setSessionHistory(prev => prev.map(x => x.id === id ? { ...x, trials: updated } : x));
        }
    };
    const updateMastery = (id: string, field: 'masteryPercent' | 'masterySessions', value: number | null) => {
        setSavedPrograms(prev => prev.map(p => p.id === id ? { ...p, [field]: value } : p));
    };
    const addPhaseAnnotation = () => {
        if (!graphProgramId || !phaseLabel.trim() || !phaseSessionId)
            return;
        if ((graphProgram?.phaseAnnotations || []).some(a => a.sessionId === phaseSessionId)) {
            alert('A phase change already exists for this session.');
            return;
        }
        const annotation: PhaseAnnotation = { id: uid(), sessionId: phaseSessionId, label: phaseLabel.trim().slice(0, 60) };
        setSavedPrograms(prev => prev.map(p => p.id === graphProgramId ? { ...p, phaseAnnotations: [...(p.phaseAnnotations || []), annotation] } : p));
        setPhaseLabel('Intervention');
    };
    const renamePhaseAnnotation = (id: string) => {
        const label = editingPhaseLabel.trim().slice(0, 60);
        if (!label) {
            alert('Enter a phase label.');
            return;
        }
        setSavedPrograms(prev => prev.map(p => p.id === graphProgramId ? { ...p, phaseAnnotations: (p.phaseAnnotations || []).map(a => a.id === id ? { ...a, label } : a) } : p));
        setEditingPhaseId(null);
        setEditingPhaseLabel('');
    };
    const deletePhaseAnnotation = (id: string) => {
        if (!window.confirm('Delete this phase-change annotation? Session data will not be changed.'))
            return;
        setSavedPrograms(prev => prev.map(p => p.id === graphProgramId ? { ...p, phaseAnnotations: (p.phaseAnnotations || []).filter(a => a.id !== id) } : p));
    };

    // Graph data and mastery calculations
    const graphProgram = savedPrograms.find(p => p.id === graphProgramId && p.studentId === studentId);
    const graphSessions = graphProgram ? studentSessions(sessionHistory).filter(s => s.programId === graphProgram.id || (!s.programId && s.program === graphProgram.name)).sort((a, b) => a.time.localeCompare(b.time)).map(s => {
        const valid = s.trials.filter(t => !t.voided);
        return { id: s.id, date: s.time, valid: valid.length, correct: valid.filter(t => t.correct).length,
            percent: valid.length ? valid.filter(t => t.correct).length / valid.length * 100 : null };
    }).filter(s => s.percent !== null) : [];
    const criterion = graphProgram?.masteryPercent ?? 80;
    // null = Not applicable; older programs retain their previous 3-session default.
    const requiredSessions = graphProgram?.masterySessions === null ? null : (graphProgram?.masterySessions ?? 3);
    let masteryStreak = 0;
    for (let i = graphSessions.length - 1; i >= 0; i--) {
        if (graphSessions[i].percent! < criterion)
            break;
        masteryStreak++;
    }
    const masteryMet = graphSessions.length > 0 &&
        (requiredSessions === null ? graphSessions[graphSessions.length - 1].percent! >= criterion : masteryStreak >= requiredSessions);
    const graphHeight = 390, graphLeft = 82, graphRight = 32, graphTop = 62, graphBottom = 72;
    const firstSession = Math.max(1, Math.floor(Number(graphStartSession) || 1));
    const lastSession = Math.floor(Number(graphEndSession) || graphSessions.length);
    const plottedSessions = graphSessions.slice(firstSession - 1, Math.max(firstSession - 1, lastSession));
    const plottedIds = new Set(plottedSessions.map(s => s.id));
    const targetCounts = new Map<string, {
        correct: number;
        total: number;
    }>();
    const targetKey = (label: string) => { const parts = label.split(' / '); return JSON.stringify([parts[0], ...parts.slice(1).sort()]); };
    const targetLabels = new Map<string, string>();
    const registerTarget = (label: string) => { const key = targetKey(label); if (!targetLabels.has(key))
        targetLabels.set(key, label); if (!targetCounts.has(key))
        targetCounts.set(key, { correct: 0, total: 0 }); return key; };
    if (graphProgram) {
        for (const rule of graphProgram.attributeRules || [])
            registerTarget(ruleLabel(rule));
        if (!graphProgram.attributeRules?.length && graphProgram.target)
            registerTarget(graphProgram.target);
    }
    for (const session of studentSessions(sessionHistory)) {
        if (!plottedIds.has(session.id))
            continue;
        for (const trial of session.trials) {
            if (trial.voided)
                continue;
            const key = registerTarget(trial.target || 'Unspecified target');
            const count = targetCounts.get(key)!;
            count.total++;
            if (trial.correct)
                count.correct++;
        }
    }
    const graphWidth = 800, axisCount = plottedSessions.length;
    const gx = (i: number) => graphLeft + 24 + (axisCount === 1 ? (graphWidth - graphLeft - graphRight - 48) / 2 : i * (graphWidth - graphLeft - graphRight - 48) / Math.max(1, axisCount - 1));
    const pointX = (_s: (typeof graphSessions)[number], i: number) => gx(i);
    const gy = (pct: number) => graphTop + (100 - pct) * (graphHeight - graphTop - graphBottom) / 100;
    const localDay = (iso: string) => { const d = new Date(iso); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
    const phaseSessionIndex = (a: PhaseAnnotation) => { if (a.sessionId)
        return graphSessions.findIndex(s => s.id === a.sessionId); if (a.date) {
        const i = graphSessions.findIndex(s => localDay(s.date) >= a.date!);
        return i < 0 ? graphSessions.length : i;
    } return -1; };
    const phaseLines = (graphProgram?.phaseAnnotations || []).flatMap(a => {
        const absolute = phaseSessionIndex(a), index = absolute - firstSession + 1;
        if (absolute < 0 || index < 0 || index > axisCount || !axisCount)
            return [];
        const x = index === 0 ? (graphLeft + gx(0)) / 2 : index === axisCount ? (gx(axisCount - 1) + graphWidth - graphRight) / 2 : (gx(index - 1) + gx(index)) / 2;
        return [{ ...a, index, x, sessionNumber: absolute + 1 }];
    }).sort((a, b) => a.x - b.x);
    const phaseBoundaryIndices = new Set(phaseLines.map(a => a.index));
    const graphSegments: string[][] = [];
    plottedSessions.forEach((s, i) => { if (i === 0 || phaseBoundaryIndices.has(i))
        graphSegments.push([]); graphSegments[graphSegments.length - 1].push(`${pointX(s, i)},${gy(s.percent!)}`); });
    // Labels sit above their corresponding phases rather than at the dividing line.
    const phaseLabels = phaseLines.map((phase, i) => {
        const next = phaseLines.find((candidate, j) => j > i && candidate.x > phase.x);
        const right = next ? next.x : graphWidth - graphRight;
        return { ...phase, labelX: (phase.x + right) / 2 };
    });

    // Trial preparation
    const prepare = (list = currentImages, manualChoice?: number) => {
        if (attributeMode && targetMode === 'manual' && manualChoice === undefined) {
            setSelectingTarget(true);
            setManualIndex('');
            setWaitingNext(false);
            setArray([]);
            setChoice(null);
            return;
        }
        setSelectingTarget(false);
        const rule = activeRules[manualChoice !== undefined ? manualChoice : targetMode === 'random' ? Math.floor(Math.random() * activeRules.length) : targetMode === 'sequential' ? trialCountRef.current % activeRules.length : 0];
        if (!rule)
            return;
        const { goals, others } = pools(list, rule);
        const goal = mix(goals)[0];
        if (!goal || others.length < arraySize - 1)
            return;
        correctIdRef.current = goal.id;
        trialTargetRef.current = attributeMode ? ruleLabel(rule) : target;
        setTrialTarget(trialTargetRef.current);
        setArray(mix([goal, ...mix(others).slice(0, arraySize - 1)]));
        setWaitingNext(false);
        setChoice(null);
        setAudioBusy(false);
        setAudioError('');
        startAt.current = performance.now();
    };

    // Stimulus library management
    const changeTags = async (ids: string[], tag: string, remove = false, replacement?: string) => {
        tag = tag.trim();
        if (!tag || !ready || categoryBusy || !ids.length)
            return;
        const canonical = allTags.find(t => t.toLowerCase() === tag.toLowerCase()) ?? tag;
        setCategoryBusy(true);
        const transform = (ts: string[]) => Array.from(new Set(replacement !== undefined ? ts.map(t => t === canonical ? replacement : t).filter(Boolean) : remove ? ts.filter(t => t !== canonical) : [...ts, canonical]));
        try {
            const db = await mediaDb();
            const selected = new Set(ids);
            await new Promise<void>((resolve, reject) => { const tx = db.transaction('media', 'readwrite'); const req = tx.objectStore('media').openCursor(); req.onsuccess = () => { const cursor = req.result; if (!cursor)
                return; const e = cursor.value as MediaEntry; if (e.kind === 'image' && selected.has(e.id))
                cursor.update({ ...e, attributes: { ...e.attributes, [TAG_KEY]: transform(tagsOf(e)) } }); cursor.continue(); }; tx.oncomplete = () => { db.close(); resolve(); }; tx.onabort = () => { db.close(); reject(tx.error); }; });
            setStimuli(prev => prev.map(x => selected.has(x.id) ? { ...x, attributes: { ...x.attributes, [TAG_KEY]: transform(tagsOf(x)) } } : x));
            if (replacement !== undefined) {
                const rules = (rs: TargetRule[]) => rs.map(r => ({ ...r, [RULE_TAGS]: JSON.stringify(requiredTags(r).map(t => t === canonical ? replacement : t)) }));
                setSavedPrograms(prev => prev.map(p => ({ ...p, attributeRules: p.attributeRules ? rules(p.attributeRules) : undefined })));
                setAttributeRules(rules);
                setTagFilter('');
                setBulkTag('');
            }
            setStatus('Tags updated.');
        }
        catch {
            setStatus('Could not update tags.');
        }
        finally {
            setCategoryBusy(false);
        }
    };
    const changeMemberships = async (ids: string[], category: string, remove = false) => {
        if (!ready || categoryBusy || !categories.includes(category))
            return;
        setCategoryBusy(true);
        try {
            const db = await mediaDb();
            const selected = new Set(ids);
            const changes = new Map<string, string[]>();
            await new Promise<void>((resolve, reject) => { const tx = db.transaction('media', 'readwrite'); const req = tx.objectStore('media').openCursor(); req.onsuccess = () => { const cursor = req.result; if (!cursor)
                return; const e = cursor.value as MediaEntry; if (e.kind === 'image' && selected.has(e.id)) {
                const next = remove ? memberships(e).filter(c => c !== category) : Array.from(new Set([...memberships(e), category]));
                changes.set(e.id, next);
                cursor.update({ ...e, category: next[0] ?? '', categories: next });
            } cursor.continue(); }; tx.oncomplete = () => { db.close(); resolve(); }; tx.onabort = () => { db.close(); reject(tx.error); }; });
            setStimuli(prev => prev.map(x => changes.has(x.id) ? { ...x, category: changes.get(x.id)![0] ?? '', categories: changes.get(x.id)! } : x));
            setStatus('Category memberships updated.');
        }
        catch {
            setStatus('Could not update category memberships.');
        }
        finally {
            setCategoryBusy(false);
        }
    };
    const editCategory = async (remove: boolean) => {
        const old = manageCategory, name = categoryLabel.trim();
        if (!ready || categoryBusy || !categories.includes(old))
            return;
        if (!remove && (!name || name === old || name.toLowerCase() === 'all' || categories.some(c => c !== old && c.toLowerCase() === name.toLowerCase())))
            return;
        if (!window.confirm(remove ? `Delete category "${old}"? Images and other memberships will be kept. Affected program targets must be reselected.` : `Rename "${old}" to "${name}"?`))
            return;
        setCategoryBusy(true);
        const transform = (cs: string[]) => remove ? cs.filter(c => c !== old) : cs.map(c => c === old ? name : c);
        const replace = (c: string) => c === old ? (remove ? '' : name) : c;
        const rules = (rs: TargetRule[]) => rs.map(r => ({ ...r, [CLASS_KEY]: replace(r[CLASS_KEY] ?? ''), [FFC_KEY]: replace(r[FFC_KEY] ?? '') }));
        try {
            const db = await mediaDb();
            await new Promise<void>((resolve, reject) => { const tx = db.transaction('media', 'readwrite'); const req = tx.objectStore('media').openCursor(); req.onsuccess = () => { const cursor = req.result; if (!cursor)
                return; const e = cursor.value as MediaEntry; if (e.kind === 'image' && hasCategory(e, old)) {
                const next = transform(memberships(e));
                cursor.update({ ...e, category: next[0] ?? '', categories: next });
            } cursor.continue(); }; tx.oncomplete = () => { db.close(); resolve(); }; tx.onabort = () => { db.close(); reject(tx.error); }; });
            setStimuli(prev => prev.map(x => { const next = transform(memberships(x)); return { ...x, category: next[0] ?? '', categories: next }; }));
            setCategories(transform);
            setSavedPrograms(prev => prev.map(p => ({ ...p, target: replace(p.target), attributeRules: p.attributeRules ? rules(p.attributeRules) : undefined })));
            setAttributeRules(rules);
            setTarget(replace);
            setBulkCategory(replace);
            setLibraryCategory(c => c === old ? (remove ? 'all' : name) : c);
            setManageCategory(remove ? '' : name);
            setCategoryLabel(remove ? '' : name);
            setLibraryPage(1);
            setStatus(remove ? 'Category deleted; images preserved.' : 'Category renamed.');
        }
        catch {
            setStatus('Could not update category.');
        }
        finally {
            setCategoryBusy(false);
        }
    };
    const renameCategory = () => editCategory(false);
    const deleteCategory = () => editCategory(true);
    const [showBuiltinLibrary, setShowBuiltinLibrary] = useState(false);
    const importBuiltinImages = async (items: BuiltinStimulus[]) => {
        if (!ready || categoryBusy) return;
        setCategoryBusy(true);
        const added: Stimulus[] = [];
        try {
            for (const item of items) {
                if (stimuli.some(image => image.id === item.id)) continue;
                const response = await fetch(stimulusUrl(item.path));
                if (!response.ok) throw new Error('Image download failed');
                const blob = await response.blob();
                if (!blob.type.startsWith('image/')) throw new Error('Invalid image');
                const attributes = { [TAG_KEY]: item.tags };
                const category = item.categories[0] ?? '';
                await mediaPut({ id: item.id, name: item.name, kind: 'image', blob, category, categories: item.categories, attributes });
                const url = URL.createObjectURL(blob);
                fileUrls.current.push(url);
                added.push({ id: item.id, name: item.name, url, category, categories: item.categories, attributes });
            }
            setStatus(`${added.length} built-in image(s) imported.`);
        } catch (error) {
            console.error(error);
            setStatus('Import interrupted. Successfully saved images were retained.');
        } finally {
            setStimuli(previous => [...previous, ...added]);
            setCategories(previous => [...new Set([...previous, ...added.flatMap(memberships)])]);
            setLibraryCategory('all');
            setLibraryPage(1);
            setCategoryBusy(false);
        }
    };
    const uploadImages = async (files: FileList | null) => {
        if (!files || !ready || categoryBusy)
            return;
        setCategoryBusy(true);
        const added: Stimulus[] = [];
        try {
            for (const f of Array.from(files).filter(f => f.type.startsWith('image/'))) {
                const id = uid(), name = f.name.replace(/\.[^.]+$/, '').replace(/[_-]/g, ' ');
                await mediaPut({ id, name, kind: 'image', blob: f, category: '', categories: [] });
                const url = URL.createObjectURL(f);
                fileUrls.current.push(url);
                added.push({ id, name, url, category: '', categories: [] });
            }
            setStatus(`${added.length} image(s) uploaded.`);
        }
        catch {
            setStatus('Upload interrupted; successfully saved images retained.');
        }
        finally {
            setStimuli(prev => [...prev, ...added]);
            setLibraryCategory('all');
            setLibrarySearch('');
            setLibraryPage(1);
            setCategoryBusy(false);
        }
    };
    const normalizeAudioName = (name: string) => name.trim().normalize('NFC').toLocaleLowerCase();

    // Audio library management
    const uploadAudio = async (file?: File) => {
        if (!file)
            return;
        if (!file.type.startsWith('audio/') && !/\.(mp3|m4a|wav)$/i.test(file.name)) {
            setAudioError('Please select an audio file.');
            return;
        }
        // Check the shared audio library before storing any new media.
        if (audioLibrary.some(a => normalizeAudioName(a.name) === normalizeAudioName(file.name))) {
            setAudioError(`An audio clip named "${file.name}" already exists. Rename the file before importing it.`);
            setStatus('Duplicate audio clip name — nothing was imported');
            return;
        }
        try {
            const id = uid();
            await mediaPut({ id, name: file.name, kind: 'audio', blob: file });
            const url = URL.createObjectURL(file);
            fileUrls.current.push(url);
            const updated = [...audioLibrary, { id, name: file.name, url }];
            setAudioLibrary(updated);
            chooseAudio(id, updated);
            setAudioError('');
            setStatus('Audio saved locally');
        }
        catch (error) {
            console.error('Audio import failed:', error);
            setAudioError('Could not save audio locally.');
        }
    };
    const deleteAudio = async (id: string) => {
        const clip = audioLibrary.find(a => a.id === id);
        if (!clip)
            return;
        const affected = savedPrograms.filter(p => p.audioId === id).length;
        const warning = affected
            ? `\n\nThis clip is used by ${affected} saved program(s). Those programs will have no audio selected after deletion.`
            : '';
        if (!window.confirm(`Permanently delete audio clip "${clip.name}" from this device?${warning}\n\nThis cannot be undone.`))
            return;
        try {
            await mediaDelete(id);
            const updated = audioLibrary.filter(a => a.id !== id);
            setAudioLibrary(updated);
            if (audioId === id)
                chooseAudio(null, updated);
            setSavedPrograms(prev => prev.map(p => p.audioId === id ? { ...p, audioId: null } : p));
            URL.revokeObjectURL(clip.url);
            fileUrls.current = fileUrls.current.filter(url => url !== clip.url);
            setAudioError('');
            setStatus(`Deleted audio clip "${clip.name}" from the shared library`);
        }
        catch (error) {
            console.error('Audio deletion failed:', error);
            setAudioError('Could not delete audio clip from local storage.');
        }
    };

    // Trial response and error correction
    const respond = async (id: string) => {
        // Correction presentations are instructional only: they are never added to trials,
        // session history, CSV exports, or mastery calculations.
        if (waitingNext || selectingTarget || responseLockedRef.current || choice !== null || audioBusy || !activeRunRef.current || pausedRef.current)
            return;
        const selectedStimulus = array.find(s => s.id === id);
        if (!selectedStimulus)
            return;
        const isCorrection = correctionsRemainingRef.current > 0;
        const isCorrect = selectedStimulus.id === correctIdRef.current;
        const shouldPlay = !isCorrection && isCorrect && (reinforcePrompted || prompt === 'Independent') && !!audioRef.current;
        const runId = sessionRunId.current;
        const epoch = advanceEpochRef.current;
        responseLockedRef.current = true;
        setChoice(id);
        setAudioBusy(shouldPlay);
        if (!isCorrection) {
            lastInitialRef.current = { array: [...array], startedAt: startAt.current, number: trialCountRef.current + 1, target: trialTargetRef.current, correctId: correctIdRef.current };
            trialCountRef.current++;
            setTrials(prev => [...prev, { number: trialCountRef.current, time: new Date().toISOString(), target: trialTargetRef.current,
                    selected: `${selectedStimulus.category}: ${selectedStimulus.name}`, correct: isCorrect, prompt,
                    latencyMs: Math.round(performance.now() - startAt.current), audioPlayed: shouldPlay, voided: false }]);
            if (!isCorrect && errorCorrectionCount > 0) {
                correctionsRemainingRef.current = errorCorrectionCount;
            }
        }
        else {
            const remaining = correctionsRemainingRef.current - 1;
            correctionsRemainingRef.current = remaining;
        }
        const waitForTeacher = isCorrect || correctionsRemainingRef.current === 0;
        if (waitForTeacher)
            setWaitingNext(true);
        if (shouldPlay) {
            try {
                const a = audioRef.current!;
                a.currentTime = 0;
                await a.play();
                await Promise.race([
                    new Promise<void>(resolve => { if (a.ended || a.paused) {
                        resolve();
                        return;
                    } a.addEventListener('ended', () => resolve(), { once: true }); }),
                    new Promise<void>(resolve => setTimeout(resolve, 8000))
                ]);
            }
            catch {
                setAudioError('Audio playback was blocked. Test audio in setup before retrying.');
            }
        }
        else if (!waitForTeacher) {
            await new Promise<void>(resolve => setTimeout(resolve, 650));
        }
        if (sessionRunId.current !== runId || !activeRunRef.current)
            return;
        responseLockedRef.current = false;
        setAudioBusy(false);
        if (!waitForTeacher && !pausedRef.current && advanceEpochRef.current === epoch) {
            setChoice(null);
            startAt.current = performance.now();
        }
        else if (!waitForTeacher && !pausedRef.current) {
            setChoice(null);
            startAt.current = performance.now();
        }
    };
    const next = () => { if (!waitingNext || responseLockedRef.current || pausedRef.current || !activeRunRef.current)
        return; if (correctionsRemainingRef.current > 0) {
        setWaitingNext(false);
        setChoice(null);
        startAt.current = performance.now();
    }
    else
        prepare(currentImages); };

    // Session readiness checks
    const sessionBlockers: string[] = [];
    const hasSelectedProgram = !!selectedProgramId && selectedProgramId === activeProgramId && savedPrograms.some(p => p.id === selectedProgramId && p.studentId === studentId);
    if (!activeStudent)
        sessionBlockers.push('Select a student first.');
    else if (!hasSelectedProgram)
        sessionBlockers.push('Select a saved program in Start Trials.');
    else {
        if (!isProgramSaved)
            sessionBlockers.push('Save program changes in Create or Edit a Program.');
        if (!ready)
            sessionBlockers.push('Wait for media to finish loading.');
        if (!target)
            sessionBlockers.push('Select a Stimulus Class for Target 1.');
        else if (ready) {
            if (attributeMode && (!attributeRules.length || attributeRules.some(rule => !categories.includes(ruleClass(rule)) || !(requiredTags(rule).length ? requiredTags(rule).every(t => !!t && stimuli.some(s => hasCategory(s, ruleClass(rule)) && tagsOf(s).includes(t))) : categories.includes(rule[FFC_KEY])))))
                sessionBlockers.push('Choose a stimulus category and valid required tags for every target.');
            else
                for (const rule of activeRules) {
                    const { goals, others } = pools(currentImages, rule);
                    const label = attributeMode ? ruleLabel(rule) : target;
                    if (!goals.length)
                        sessionBlockers.push(`Assign at least one image matching all required tags for ${label}.`);
                    if (others.length < arraySize - 1)
                        sessionBlockers.push(`Add ${arraySize - 1 - others.length} more eligible distractor image(s) to the stimulus class for ${label}.`);
                }
            if (!Number.isInteger(arraySize) || arraySize < 1)
                sessionBlockers.push('Choose a valid array size.');
        }
    }
    const start = () => { if (sessionBlockers.length) {
        alert(sessionBlockers.join('\n'));
        return;
    } correctionsRemainingRef.current = 0; responseLockedRef.current = false; activeRunRef.current = true; trialCountRef.current = 0; lastInitialRef.current = null; pausedRef.current = false; setSessionPaused(false); setTherapistOpen(false); advanceEpochRef.current++; setTrials([]); sessionRunId.current = uid(); prepare(currentImages); setPage('run'); };

    // Session history and CSV export
    const orderedHistory = [...studentSessions(sessionHistory)].sort((a, b) => b.time.localeCompare(a.time));
    const filteredHistory = orderedHistory.filter(s => historyProgramFilter === 'all' || s.program === historyProgramFilter);
    const selectedHistorySession = orderedHistory.find(s => s.id === historySessionId) || null;
    const exportSessionCSV = (session: SavedSession) => {
        const esc = (v: unknown) => '"' + String(v ?? '').replace(/"/g, '""') + '"';
        const rows = [['trial', 'timestamp', 'program', 'target', 'selected', 'correct', 'prompt', 'latency_ms', 'audio_triggered', 'voided'], ...session.trials.map(t => [t.number, t.time, session.program, t.target, t.selected, t.correct, t.prompt, t.latencyMs, t.audioPlayed, t.voided])];
        const blob = new Blob([rows.map(r => r.map(esc).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'aba-trials-' + session.time.slice(0, 10) + '-' + session.id.slice(0, 8) + '.csv';
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    };
    const beginTrialEdit = (trial: Trial, index: number) => { setEditingTrial(index); setEditCorrect(trial.correct); setEditNoResponse(trial.selected === 'No response'); setEditPrompt(trial.prompt); setEditVoided(trial.voided); };
    const saveTrialEdit = (session: SavedSession) => {
        if (editingTrial === null)
            return;
        const original = session.trials[editingTrial];
        if (!original)
            return;
        const before = { correct: original.correct, selected: original.selected, prompt: original.prompt, voided: original.voided };
        const after = { correct: editNoResponse ? false : editCorrect, selected: editNoResponse ? 'No response' : original.selected === 'No response' ? 'Response recorded (edited)' : original.selected, prompt: editPrompt, voided: editVoided };
        if (JSON.stringify(before) === JSON.stringify(after)) {
            setEditingTrial(null);
            return;
        }
        if (!window.confirm('Save this trial correction? The original values will remain in the edit history.'))
            return;
        const entry: TrialEdit = { trialIndex: editingTrial, time: new Date().toISOString(), before, after };
        setSessionHistory(prev => prev.map(s => s.id === session.id ? { ...s, trials: s.trials.map((t, i) => i === editingTrial ? { ...t, ...after } : t), edits: [...(s.edits || []), entry] } : s));
        setEditingTrial(null);
    };
    const openHistory = () => { if (page === 'run' && trials.length && !window.confirm('Leave the active session? Unfinished trials are not saved until you end the session.'))
        return; setPage('history'); };
    const correct = trials.filter(t => !t.voided && t.correct).length;
    const valid = trials.filter(t => !t.voided);
    const independent = valid.filter(t => t.correct && t.prompt === 'Independent').length;
    const csv = () => {
        const esc = (v: unknown) => '"' + String(v).replace(/"/g, '""') + '"';
        const rows = [['trial', 'timestamp', 'program', 'target', 'selected', 'correct', 'prompt', 'latency_ms', 'audio_triggered', 'voided'], ...trials.map(t => [t.number, t.time, program, t.target, t.selected, t.correct, t.prompt, t.latencyMs, t.audioPlayed, t.voided])];
        const blob = new Blob([rows.map(r => r.map(esc).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'aba-trials-' + new Date().toISOString().slice(0, 10) + '.csv';
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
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

/* Light professional workspace; deliberately excluded during active trials. */
.dtt-professional{font-family:Inter,system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;color:#19354a}
.dtt-professional .dtt-sidebar{border-radius:16px;border-color:#dce5eb;box-shadow:0 8px 28px #19354a09}
.dtt-professional .dtt-nav button,.dtt-professional .dtt-mobile-nav button{transition:background-color .18s,color .18s,border-color .18s}
.dtt-professional .dtt-nav button[aria-current=page],.dtt-professional .dtt-mobile-nav button[aria-current=page]{background:#e5f5f2;color:#155e59;border-color:#a7d8d1}
.dtt-professional .dtt-content>header .tag{background:#e5f5f2;color:#155e59;border-color:#a7d8d1}
.dtt-professional .dtt-content .panel{border-radius:16px;border-color:#dce5eb;box-shadow:0 5px 20px #19354a08}
.dtt-professional .dtt-content .panel h2,.dtt-professional .dtt-content>header h1{color:#19354a}
.dtt-professional .dtt-content button.primary{background:#176c67;border-color:#176c67;color:#fff}
.dtt-professional .dtt-content button.primary:hover:not(:disabled){background:#125752;border-color:#125752}
.dtt-professional .dtt-content input:focus-visible,.dtt-professional .dtt-content select:focus-visible,.dtt-professional .dtt-content button:focus-visible{outline-color:#51b6aa}
.dtt-professional .dtt-graph-card{padding:18px;margin:16px 0;border-radius:14px;overflow:visible;border:1px solid #dce5eb}
.dtt-professional .dtt-graph-card h3{margin-top:0;color:#19354a}
@media(prefers-reduced-motion:reduce){.dtt-professional *{transition:none!important;animation:none!important}}

`}</style>
    <div className={`dtt-shell ${page === 'run' ? '' : 'dtt-professional'}`}>
    <aside className="dtt-sidebar" aria-label="Workspace navigation">
 <div className="dtt-brand"><span className="dtt-brand-mark" style={{ padding: 0, background: "transparent" }}><svg viewBox="0 0 120 120" width="100%" height="100%" role="img" aria-label="Trial Tech Learning logo"><rect x="5" y="5" width="110" height="110" rx="24" fill="#19354a"/><rect x="23" y="44" width="21" height="32" rx="5" fill="#ffffff"/><rect x="49" y="44" width="21" height="32" rx="5" fill="#51c4b5"/><rect x="75" y="44" width="21" height="32" rx="5" fill="#ffffff"/><path d="M54 59 L59 64 L66 54" stroke="#19354a" strokeWidth="3" fill="none" strokeLinecap="round" strokeLinejoin="round"/></svg></span><div><strong>Trial Tech Learning</strong><small>A Local Workspace</small></div></div>
 <BranchedMenu activeValue={page} defaultOpen={[0, 1, 2]} width={260} rowHeight={48} indent={26} trunk={8} radius={7} color="#19354a" accentColor="#176c67" lineColor="#cbd5e1" fontSize={13} items={[
            { label: 'Workspace', children: [{ value: 'students', label: 'Learners', icon: <AppIcon name="users" size={16}/> }, { value: 'library', label: 'Library', icon: <AppIcon name="images" size={16}/> }, { value: 'about', label: 'About', icon: <AppIcon name="info" size={16}/> }] },
            { label: 'Instruction', children: [{ value: 'setup', label: 'Start Trials', icon: <AppIcon name="clipboard" size={16}/> }, { value: 'create', label: 'Create or Edit a Program', icon: <AppIcon name="clipboard" size={16}/> }] },
            { label: 'Data & Analytics', children: [{ value: 'history', label: 'Student Trials', icon: <AppIcon name="trials" size={16}/> }, { value: 'graphs', label: 'Performance Graphs', icon: <AppIcon name="chart" size={16}/> }, { value: 'data', label: 'Data Management', icon: <AppIcon name="database" size={16}/> }] }
        ]} onSelect={(value: string) => { if (value === 'history')
        openHistory();
    else if (value === 'graphs') {
        setGraphProgramId(activeProgramId || studentPrograms(savedPrograms)[0]?.id || '');
        setPage('graphs');
    }
    else if (value === 'students' || value === 'library' || value === 'setup' || value === 'create' || value === 'data' || value === 'about')
        setPage(value); }}/>
 <div className="dtt-side-note">● Stored locally on this device<br />Save program changes before starting a session.</div>
    </aside>
    <div className="dtt-content">
    <header><div><span className="eyebrow">HOME / {page === 'students' ? 'LEARNERS' : page === 'setup' ? 'START TRIALS' : page === 'create' ? 'CREATE OR EDIT A PROGRAM' : page === 'library' ? 'LIBRARY' : page === 'run' ? 'STUDENT TRIALS' : page === 'results' ? 'SESSION RESULTS' : page === 'history' ? 'STUDENT TRIAL HISTORY' : page === 'data' ? 'DATA MANAGEMENT' : page === 'about' ? 'ABOUT' : 'PERFORMANCE GRAPHS'}</span><h1>{page === 'students' ? 'Learners' : page === 'setup' ? 'Start Trials' : page === 'create' ? 'Create or Edit a Program' : page === 'run' ? 'Student trials' : page === 'results' ? 'Session results' : page === 'library' ? 'Library' : page === 'history' ? 'Student trial history' : page === 'data' ? 'Data management' : page === 'about' ? 'About' : 'Performance graphs'}</h1></div><span className="tag">● Local only</span></header>
    <nav className="dtt-mobile-nav" aria-label="App pages">
 <button aria-current={page === 'students' ? 'page' : undefined} onClick={() => setPage('students')}><AppIcon name="users" size={17}/> Learners</button>
 <button aria-current={page === 'setup' ? 'page' : undefined} onClick={() => setPage('setup')}><AppIcon name="clipboard" size={17}/> Start Trials</button>
 <button aria-current={page === 'create' ? 'page' : undefined} onClick={() => setPage('create')}><AppIcon name="clipboard" size={17}/> Create or Edit a Program</button>
 <button aria-current={page === 'library' ? 'page' : undefined} onClick={() => setPage('library')}><AppIcon name="images" size={17}/> Library</button>
 <button aria-current={page === 'history' ? 'page' : undefined} onClick={openHistory}><AppIcon name="trials" size={17}/> Student trials</button>
 <button aria-current={page === 'graphs' ? 'page' : undefined} onClick={() => { setGraphProgramId(activeProgramId || studentPrograms(savedPrograms)[0]?.id || ''); setPage('graphs'); }}><AppIcon name="chart" size={17}/> Performance graphs</button>
 <button aria-current={page === 'data' ? 'page' : undefined} onClick={() => setPage('data')}><AppIcon name="database" size={17}/> Data management</button>
 <button aria-current={page === 'about' ? 'page' : undefined} onClick={() => setPage('about')}><AppIcon name="info" size={17}/> About</button>
 </nav>
 {page === 'about' && <AboutPage />}
 {page === 'students' && <section className="panel">
  <h2>Learner profiles</h2>
  <p className="hint">Select a learner before starting trials. Programs, session history and graphs stay separate. Use a randomly assigned learner ID. Do not enter identifying information.</p>
  <div className="actions"><input aria-label="Non-identifying learner ID" placeholder="Non-identifying learner ID (e.g., 1001)" value={studentName} onChange={e => setStudentName(e.target.value)} onKeyDown={e => { if (e.key === 'Enter')
            addStudent(); }}/><button className="primary" onClick={addStudent} disabled={!studentName.trim()}>+ Add student</button></div>
  <div className="table-wrap"><table><thead><tr><th>Student</th><th>Programs</th><th>Sessions</th><th>Workspace</th><th>Manage profile</th></tr></thead><tbody>{students.map(st => <tr key={st.id}><td>{editingStudentId === st.id ? <input aria-label="New non-identifying learner ID" value={editingStudentName} onChange={e => setEditingStudentName(e.target.value)} onKeyDown={e => { if (e.key === 'Enter')
            saveStudentName(st.id); if (e.key === 'Escape') {
            setEditingStudentId(null);
            setEditingStudentName('');
        } }}/> : <>{st.name}{studentId === st.id ? ' ✓' : ''}</>}</td><td>{savedPrograms.filter(p => p.studentId === st.id).length}</td><td>{sessionHistory.filter(x => x.studentId === st.id).length}</td><td><button className={studentId === st.id ? 'primary small' : 'secondary small'} onClick={() => selectStudent(st.id)}>{studentId === st.id ? 'Open workspace' : 'Select student →'}</button></td><td><div className="actions" style={{ flexWrap: 'wrap', gap: 6 }}>{editingStudentId === st.id ? <><button className="primary small" type="button" onClick={() => saveStudentName(st.id)} disabled={!editingStudentName.trim()}>Save ID</button><button className="secondary small" type="button" onClick={() => { setEditingStudentId(null); setEditingStudentName(''); }}>Cancel</button></> : <button className="secondary small" type="button" onClick={() => beginEditStudent(st)}>Edit ID</button>}<button className="secondary small" type="button" onClick={() => deleteStudent(st)} style={{ color: '#b91c1c', borderColor: '#fecaca' }}>Delete</button></div></td></tr>)}</tbody></table></div>
  {!students.length && <p className="hint">Create your first non-identifying learner ID to begin. Existing programs and sessions are kept as unassigned legacy records and are not automatically attributed to a student.</p>}
  {activeStudent && <><h3>Assign a program template to {activeStudent.name}</h3><p className="hint">You can use any existing program as a template.</p><div className="actions"><select value={templateProgramId} onChange={e => setTemplateProgramId(e.target.value)}><option value="">Choose a template…</option>{savedPrograms.filter(p => p.studentId !== studentId).map(p => <option key={p.id} value={p.id}>{p.name}{p.studentId ? ' (student template)' : ' (legacy template)'}</option>)}</select><button className="secondary" disabled={!templateProgramId} onClick={assignTemplate}>Assign copy</button></div></>}
  {savedPrograms.some(p => !p.studentId) || sessionHistory.some(x => !x.studentId) ? <p className="hint">Legacy data preserved: {savedPrograms.filter(p => !p.studentId).length} unassigned program(s), {sessionHistory.filter(x => !x.studentId).length} unassigned session(s). Assign program copies above; legacy sessions remain unassigned to avoid misattribution.</p> : null}
 </section>}
 {(page === 'setup' || page === 'create') && !activeStudent && <section className="panel"><h2>Select a student first</h2><p className="hint">Open Learners to choose the workspace where new sessions will be saved.</p><button className="primary" onClick={() => setPage('students')}>Open learners →</button></section>}
 {(page === 'setup' || page === 'create') && activeStudent && <div className="dtt-setup-sticky-actions" role="region" aria-label="Program actions">
  <div className="dtt-setup-action-buttons">
    {page === 'create' && program.trim() && <button className="secondary" type="button" onClick={saveProgram}><AppIcon name="save" size={17}/>{isProgramSaved ? 'Save Skill Program' : 'Save Skill Program'}</button>}
    {page === 'create' && <button className="secondary" type="button" onClick={openNewProgram}>New Program</button>}
    {page === 'create' && activeProgramId && <button className="secondary" type="button" onClick={() => { const name = window.prompt('Enter a name for the copy:', program + ' copy')?.trim(); if (!name)
            return; if (savedPrograms.some(p => p.studentId === studentId && normalize(p.name) === normalize(name))) {
            alert('A program with this name already exists.');
            return;
        } const id = uid(); setSavedPrograms(prev => [...prev, { ...makeProgram(id), name }]); setProgram(name); setActiveProgramId(id); setSelectedProgramId(id); setStatus('Saved as a new program: ' + name); }}><AppIcon name="copy" size={17}/>Save as New Program</button>}
    {page === 'setup' && <button className="primary" type="button" onClick={start} disabled={sessionBlockers.length > 0}><AppIcon name="play" size={17}/>Start session</button>}
  </div>
  <div className={'dtt-setup-save-status ' + (page === 'setup' && sessionBlockers.length ? 'unsaved' : isProgramSaved ? 'saved' : 'unsaved')} role="status" aria-live="polite" style={{ textAlign: 'right', whiteSpace: 'normal', maxWidth: 480 }}>{page === 'setup' ? (sessionBlockers.length ? <><strong>Cannot start session</strong>{sessionBlockers.map(message => <div key={message}>{message}</div>)}</> : `✓ All changes saved · Ready to start (${arraySize} images per trial)`) : isProgramSaved ? '✓ All changes saved' : activeProgramId ? '● Unsaved changes' : '● New program — not saved yet'}</div>
        </div>}
 {page === 'setup' && activeStudent && <><section className="panel"><h2>Saved programs · {activeStudent.name}</h2><p className="hint">{status}. Programs are stored on this device. Save again after making changes.</p><div className="actions"><select value={selectedProgramId} onChange={e => { const id = e.target.value; setSelectedProgramId(id); if (id)
        loadProgram(id);
    else
        setActiveProgramId(null); }}><option value="">Choose saved program…</option>{studentPrograms(savedPrograms).map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select><button className="secondary" disabled={!selectedProgramId} onClick={() => deleteProgram(selectedProgramId)}>Delete program</button></div><p className="hint">Editing: {program || 'No program selected'}</p><p className="hint">Saved sessions: {studentSessions(sessionHistory).length}. <button className="secondary small" onClick={openHistory}>View past trials</button> Session CSV exports are available in Student Trials. Full workspace backup is available in Data Management.</p><button className="secondary" disabled={!activeProgramId} onClick={() => setPage('create')}>Edit selected program</button></section></>}
 {page === 'create' && activeStudent && <><section className="panel"><h2>Load a Program</h2><p className="hint">Choose any saved program. Editing opens the original student's workspace; copying creates an independent program for {activeStudent.name}. Deleting keeps shared images and past sessions.</p><div className="actions"><select aria-label="Load a Program" value={templateProgramId} onChange={e => setTemplateProgramId(e.target.value)}><option value="">Choose a saved program…</option>{savedPrograms.map(p => <option key={p.id} value={p.id}>{p.name} — {students.find(st => st.id === p.studentId)?.name || 'Unassigned program'}</option>)}</select><button className="secondary" type="button" disabled={!templateProgramId} onClick={() => { if (!isProgramSaved && (activeProgramId || program.trim()) && !window.confirm('Discard unsaved program settings?'))
            return; loadProgram(templateProgramId, true); }}>Edit selected program</button><button className="secondary" type="button" disabled={!templateProgramId} onClick={() => deleteProgram(templateProgramId, true)}>Delete selected program</button><button className="secondary" type="button" disabled={!templateProgramId || savedPrograms.some(p => p.id === templateProgramId && p.studentId === studentId)} onClick={() => { if (!isProgramSaved && (activeProgramId || program.trim()) && !window.confirm('Discard unsaved program settings?'))
            return; assignTemplate(); }}>Copy to current student</button></div><p className="hint">Editing: {program || 'No program selected'} · {activeStudent.name}</p></section>{!program.trim() ? <section className="panel"><p>Click New Program to name and configure a program, or load a saved program above.</p></section> : <><section className="panel"><h2>{program}</h2><button className="secondary" onClick={() => { const name = window.prompt('Rename program:', program)?.trim(); if (!name)
                return; if (savedPrograms.some(p => p.id !== activeProgramId && p.studentId === studentId && normalize(p.name) === normalize(name))) {
                alert('A program with this name already exists.');
                return;
            } setProgram(name); }}>Rename program</button></section><div className="layout"><section className="panel"><h2>Skill acquisition settings</h2>{!attributeMode ? <><label>Stimulus Category<select value={target} onChange={e => setTarget(e.target.value)}><option value="">Select a stimulus category</option>{categories.map(c => <option key={c}>{c}</option>)}</select></label><p className="hint">Legacy category-only program.</p><button className="secondary" onClick={() => { setAttributeMode(true); setAttributeRules([{ [CLASS_KEY]: target }]); setTargetMode('fixed'); }}>Use feature, function, or class</button></> : <><label>Target Configuration<select value={configuration} onChange={e => { const mode = e.target.value as 'single' | 'combined'; configureTargets(target, mode, mode === 'single' ? [{ name: 'Individual tags', tags: [] }] : [{ name: 'Group 1', tags: [] }, { name: 'Group 2', tags: [] }]); }}><option value="single">Individual Tags</option><option value="combined">Tag Combinations</option></select></label><label>Category<select value={target} onChange={e => configureTargets(e.target.value, configuration, configuration === 'single' ? [{ name: 'Individual tags', tags: [] }] : [{ name: 'Group 1', tags: [] }, { name: 'Group 2', tags: [] }])}><option value="">Select category</option>{categories.map(c => <option key={c}>{c}</option>)}</select></label><p className="hint">{configuration === 'single' ? 'Select each tag to teach as a separate target.' : 'Select one or more tags in each group. One tag from each group forms a target.'}</p>{(configuration === 'single' ? [{ name: 'Individual tags', tags: attributeRules.flatMap(requiredTags) }] : tagGroups).map((g, i) => <div key={i} style={{ border: '1px solid #ddd', padding: 12, marginBottom: 12 }}>{configuration === 'combined' && <label>Group name<input value={g.name} onChange={e => configureTargets(target, configuration, tagGroups.map((x, j) => j === i ? { ...x, name: e.target.value } : x))}/></label>}<div className="checks">{Array.from(new Set(stimuli.filter(x => hasCategory(x, target)).flatMap(tagsOf))).sort().map(t => <label className="check" key={t}><input type="checkbox" checked={g.tags.includes(t)} onChange={e => { const tags = e.target.checked ? [...new Set([...g.tags, t])] : g.tags.filter(x => x !== t); configureTargets(target, configuration, configuration === 'single' ? [{ name: 'Individual tags', tags }] : tagGroups.map((x, j) => j === i ? { ...x, tags } : x)); }}/>{t}</label>)}</div>{configuration === 'combined' && tagGroups.length > 2 && <button className="secondary small" onClick={() => configureTargets(target, configuration, tagGroups.filter((_, j) => j !== i))}>Remove group</button>}</div>)}{configuration === 'combined' && <button className="secondary" onClick={() => configureTargets(target, configuration, [...tagGroups, { name: `Group ${tagGroups.length + 1}`, tags: [] }])}>Add Tag Group</button>}<h3>Available Targets</h3><p>{attributeRules.filter(r => pools(currentImages, r).goals.length > 0).length} matching targets</p><div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>{attributeRules.filter(r => requiredTags(r).length || r[FFC_KEY]).map((r, i) => <span key={i} style={{ padding: 8, border: '1px solid #ddd', borderRadius: 8 }}>{requiredTags(r).join(' + ') || r[FFC_KEY]} · {pools(currentImages, r).goals.length} exemplars</span>)}</div><p className="hint">Only combinations with matching images are generated. Save the program before starting a session.</p>{attributeRules.length > 0 && <label>Target presentation<select value={targetMode} onChange={e => setTargetMode(e.target.value as TargetMode)}><option value="fixed">Fixed (first target only)</option><option value="random">Randomized</option><option value="sequential">Sequential</option><option value="manual">Manual — teacher selects each target</option></select></label>}<p className="hint">One target is sufficient. Each trial presents exactly one correct image and eligible distractors from its stimulus class.</p></>}<label>Array size<select value={arraySize} onChange={e => setArraySize(Number(e.target.value))}>{![1, 2, 3, 4, 5, 6, 7].includes(arraySize) && <option value={arraySize} disabled>{arraySize} images (legacy)</option>}{[1, 2, 3, 4, 5, 6, 7].map(n => <option key={n} value={n}>{n} images</option>)}</select></label><p className="hint">Array size is exact: one correct target and the remaining positions must be eligible distractors.</p><h3>Library</h3><p className="hint">Images are selected automatically from the shared library using your selected category and required tags. Manage images and categories in the Library.</p><button className="secondary full" onClick={() => setPage('library')}>Open Library →</button></section>



 <section className="panel"><h2>Session mode</h2>
   <p className="hint">Choose whether the teacher control panel is available during this program's sessions. Both modes show the student the image array and End Session button.</p>
   <label>Mode for this program
     <select value={therapistMode ? 'therapist' : 'student'} onChange={e => setTherapistMode(e.target.value === 'therapist')}>
       <option value="therapist">Teacher Mode — enable hidden controls</option>
       <option value="student">Student Mode — no teacher control panel</option>
     </select>
   </label>
   <p className="hint">{therapistMode ? 'Click or tap the lock during a session to change prompts, undo, pause, or record No Response.' : 'The lock and therapist panel will be hidden during sessions. The starting prompt selected below is used for initial trials.'} Save the program to retain this choice.</p>
 </section>
 <section className="panel"><h2>Error correction</h2>
   <p className="hint">Optional teaching presentations after an incorrect initial response. Only the initial response is recorded; correction presentations are excluded from session data, CSV exports, and performance graphs.</p>
   <label>Correction presentations after an incorrect response
     <select value={errorCorrectionCount} onChange={e => setErrorCorrectionCount(Number(e.target.value))}>
       {[0, 1, 2, 3, 4, 5].map(n => <option key={n} value={n}>{n === 0 ? 'None (disabled)' : `${n} correction ${n === 1 ? 'trial' : 'trials'}`}</option>)}
     </select>
   </label>
   <label>Prompt to use during correction
     <select value={errorCorrectionPrompt} onChange={e => setErrorCorrectionPrompt(e.target.value)} disabled={errorCorrectionCount === 0}>
       {PROMPTS.map(p => <option key={p} value={p}>{p}</option>)}
     </select>
   </label>
   <p className="hint">When an initial response is incorrect, the same image array remains for the selected number of correction presentations. Apply the chosen prompt yourself. Correction responses are not scored or stored. Save the skill program to retain these settings.</p>
 </section>
 <section className="panel"><h2>Prompting</h2><p className="hint">Select prompts that will be used in this program. Select the prompt used prior to presenting the discriminative stimulus.</p><div className="checks">{PROMPTS.map(p => <label className="check" key={p}><input type="checkbox" checked={promptLevels.includes(p)} onChange={e => { if (e.target.checked)
                setPromptLevels(prev => [...prev, p]);
            else if (promptLevels.length > 1) {
                setPromptLevels(prev => prev.filter(x => x !== p));
                if (prompt === p)
                    setPrompt(promptLevels.find(x => x !== p) || 'Independent');
            } }}/>{p}</label>)}</div><label>Starting prompt<select value={prompt} onChange={e => setPrompt(e.target.value)}>{PROMPTS.filter(p => promptLevels.includes(p)).map(p => <option key={p}>{p}</option>)}</select></label></section><section className="panel"><h2>Reinforcement</h2><label className="upload">+ Upload audio clip<input hidden type="file" accept="audio/*,.mp3,.m4a,.wav" onChange={e => { void uploadAudio(e.target.files?.[0]); e.target.value = ""; }}/></label><label>Saved audio clips<select value={audioId || ''} onChange={e => chooseAudio(e.target.value || null)}><option value="">No clip selected</option>{audioLibrary.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}</select></label><p className="hint">Selected: {audioName}</p><button className="secondary" disabled={!audioId} onClick={() => { if (audioId)
                void deleteAudio(audioId); }}>Delete selected audio clip</button><p className="hint">Audio clips are shared across programs. Deleting a clip removes it from the device and clears its selection in any saved programs that use it.</p><button className="secondary" disabled={!audioRef.current} onClick={() => { audioRef.current?.play().catch(() => setAudioError('Audio could not play.')); }}>▶ Test audio</button><label className="check"><input type="checkbox" checked={reinforcePrompted} onChange={e => setReinforcePrompted(e.target.checked)}/>Play after prompted correct responses too</label><p className="hint">When unchecked, audio plays only after independently correct selections.</p>{audioError && <p className="error">{audioError}</p>}</section></div></>}</>}




 {page === 'data' && <section className="panel" aria-label="Data backup and restore">
  <h2>Data management</h2>
  <p className="hint">Download a complete backup of student profiles, saved programs, sessions, categories, images and audio. Backups are <strong>not encrypted</strong>; keep them in an approved, secure location. Do not include identifying learner information.</p>
  <div className="actions">
    <button className="primary" disabled={backupBusy || !ready} onClick={() => { void exportWorkspace(); }}>{backupBusy ? 'Working…' : '↓ Export full backup'}</button>
    <button className="secondary" disabled={backupBusy || !ready} onClick={() => restoreInputRef.current?.click()}>↑ Restore backup</button>
    <input ref={restoreInputRef} hidden type="file" accept=".json,application/json" aria-label="Choose DTT backup JSON" onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; void restoreWorkspace(f); }}/>
  </div>
  <p className="hint"><strong>Important:</strong> Restoring replaces all data currently stored in this app on this device. Export a backup first. Keep the app open until the backup finishes downloading.</p>
        </section>}
 {page === 'library' && <section className="panel" aria-busy={categoryBusy} style={categoryBusy ? { pointerEvents: 'none', opacity: 0.7 } : undefined}>
   <div className="actions" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
     <div><h2 style={{ marginBottom: 4 }}>Library</h2><p className="hint">{stimuli.length} images in the shared library</p></div>
   </div>
   <p className="hint">{status}</p>
   <div className="actions"><button onClick={() => setShowBuiltinLibrary(false)}>My Library</button><button onClick={() => setShowBuiltinLibrary(true)}>Built-in Library</button></div>
   {showBuiltinLibrary && <BuiltinLibrary importedIds={stimuli.map(image => image.id)} busy={!ready || categoryBusy} onImport={importBuiltinImages}/>}
   <div style={{ margin: '16px 0', padding: 16, border: '1px solid #dbe4ee', borderRadius: 12, background: '#f8fafc' }}><div style={{ fontWeight: 700, marginBottom: 10 }}>Upload New Images</div><label className="upload">+ Choose images<input hidden multiple disabled={!ready || categoryBusy} type="file" accept="image/*" onChange={e => { void uploadImages(e.target.files); e.target.value = ''; }}/></label><p className="hint">Images are uploaded without categories. Assign categories below.</p></div>
   <div style={{ display: 'flex', flexDirection: 'column', gap: 16, alignItems: 'stretch', margin: '16px 0', padding: 16, border: '1px solid #dbe4ee', borderRadius: 12, background: '#f8fafc' }}>
     <div style={{ minWidth: 0 }}>
       <div style={{ fontWeight: 700, marginBottom: 10 }}>Create a New Category</div>
       <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'stretch', gap: 8 }}>
         <input aria-label="New category name" style={{ flex: '1 1 170px', minWidth: 0, margin: 0, minHeight: 44, boxSizing: 'border-box' }} value={newCategory} placeholder="e.g., shapes" onChange={e => setNewCategory(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') {
            e.preventDefault();
            document.getElementById('create-category-button')?.click();
        } }}/>
         <button id="create-category-button" className="secondary" style={{ minHeight: 44, margin: 0, alignSelf: 'stretch', whiteSpace: 'nowrap' }} disabled={!newCategory.trim()} onClick={() => { const name = newCategory.trim().toLowerCase(); if (!name)
            return; if (name === 'all') {
            setStatus('All is reserved for the library filter');
            return;
        } if (categories.some(c => c.toLowerCase() === name)) {
            setStatus('Category already exists');
            return;
        } setCategories(prev => [...prev, name]); setBulkCategory(name); setLibraryCategory('all'); setLibraryPage(1); setNewCategory(''); setStatus('Category created: ' + name); }}>+ Create category</button>
       </div>
     </div>
   </div>
   <fieldset disabled={categoryBusy || !ready} style={{ border: '1px solid #dbe4ee', borderRadius: 12, padding: 16, margin: '16px 0', minWidth: 0 }}>
     <legend>Manage categories</legend>
     <div className="actions" style={{ alignItems: 'end' }}>
       <label>Category<select value={manageCategory} onChange={e => { setManageCategory(e.target.value); setCategoryLabel(e.target.value); }}><option value="">Select a category</option>{categories.map(c => <option key={c} value={c}>{c} ({stimuli.filter(x => hasCategory(x, c)).length} images)</option>)}</select></label>
       <label>Category label<input value={categoryLabel} disabled={!manageCategory} onChange={e => setCategoryLabel(e.target.value)}/></label>
       <button className="secondary" type="button" disabled={!manageCategory || !categoryLabel.trim() || categoryLabel.trim() === manageCategory} onClick={() => { void renameCategory(); }}>Rename category</button>
       <button className="secondary" type="button" disabled={!manageCategory} onClick={() => { void deleteCategory(); }} style={{ color: '#b91c1c' }}>Delete category</button>
     </div>

   </fieldset>

   <fieldset disabled={categoryBusy || !ready} style={{ border: '1px solid #dbe4ee', borderRadius: 12, padding: 16, margin: '16px 0' }}><legend>Custom tags</legend><p className="hint">Select images below, then create a tag or assign an existing tag. Tags are reusable across categories.</p><div className="actions"><input value={newTag} placeholder="New tag name" onChange={e => setNewTag(e.target.value)}/><button className="secondary" disabled={!newTag.trim() || !librarySelected.length} onClick={() => { void changeTags(librarySelected, newTag); setNewTag(''); }}>Create and assign tag</button><select value={bulkTag} onChange={e => setBulkTag(e.target.value)}><option value="">Choose existing tag</option>{allTags.map(t => <option key={t}>{t}</option>)}</select><button className="secondary" disabled={!bulkTag || !librarySelected.length} onClick={() => void changeTags(librarySelected, bulkTag)}>Assign tag to selected</button><button className="secondary" disabled={!bulkTag || !librarySelected.length} onClick={() => void changeTags(librarySelected, bulkTag, true)}>Remove tag from selected</button><button className="secondary" disabled={!bulkTag} onClick={() => { const n = window.prompt('Rename tag', bulkTag)?.trim(); if (n && !allTags.some(t => t.toLowerCase() === n.toLowerCase()))
            void changeTags(stimuli.filter(s => tagsOf(s).includes(bulkTag)).map(s => s.id), bulkTag, false, n); }}>Rename tag</button><button className="secondary" disabled={!bulkTag} onClick={() => { if (window.confirm('Delete this tag from all images? Affected targets must be reconfigured.'))
            void changeTags(stimuli.filter(s => tagsOf(s).includes(bulkTag)).map(s => s.id), bulkTag, false, ''); }}>Delete tag</button></div></fieldset>
   <div className="actions" style={{ alignItems: 'end', flexWrap: 'wrap', margin: '16px 0' }}>
     <label>Search<input value={librarySearch} placeholder="Search image names…" onChange={e => { setLibrarySearch(e.target.value); setLibraryPage(1); }}/></label>
     <label>Category<select value={libraryCategory} onChange={e => { setLibraryCategory(e.target.value); setLibraryPage(1); }}><option value="all">All images</option><option value="__uncategorized__">Uncategorized</option>{categories.map(c => <option key={c} value={c}>{c} ({stimuli.filter(s => hasCategory(s, c)).length})</option>)}</select></label>
     <label>Tag<select value={tagFilter} onChange={e => { setTagFilter(e.target.value); setLibraryPage(1); }}><option value="">All tags</option>{allTags.map(t => <option key={t}>{t}</option>)}</select></label>
     <label>Images per page<select value={libraryPageSize} onChange={e => { setLibraryPageSize(Number(e.target.value)); setLibraryPage(1); }}>{[12, 24, 48, 100].map(n => <option key={n} value={n}>{n}</option>)}</select></label>
   </div>
   <div className="actions" style={{ flexWrap: 'wrap', alignItems: 'center', marginBottom: 12 }}>
     <button className="secondary small" onClick={() => setLibrarySelected(prev => Array.from(new Set([...prev, ...visibleLibrary.map(s => s.id)])))}>Select page ({visibleLibrary.length})</button>
     <button className="secondary small" onClick={() => setLibrarySelected(prev => Array.from(new Set([...prev, ...libraryFiltered.map(s => s.id)])))}>Select all filtered ({libraryFiltered.length})</button>
     <button className="secondary small" onClick={() => setLibrarySelected([])}>Clear selection</button>
     <span className="hint">{librarySelected.length} selected · {selectedVisible.length} on this page</span>
     <label>Destination category<select value={categories.includes(bulkCategory) ? bulkCategory : ''} onChange={e => setBulkCategory(e.target.value)}><option value="">Select a category…</option>{categories.map(c => <option key={c} value={c}>{c}</option>)}</select></label>
     <button className="secondary small" disabled={!ready || categoryBusy || !categories.includes(bulkCategory) || !stimuli.some(s => librarySelected.includes(s.id) && !hasCategory(s, bulkCategory))} onClick={() => void changeMemberships(librarySelected, bulkCategory)}>Add selected to category</button>
   </div>
   <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(155px,1fr))', gap: 12 }}>
     {visibleLibrary.map(s => <div key={s.id} style={{ border: `2px solid ${librarySelected.includes(s.id) ? '#2563eb' : '#e2e8f0'}`, borderRadius: 10, padding: 10, minWidth: 0 }}>
       <label style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 8 }}><input type="checkbox" checked={librarySelected.includes(s.id)} onChange={e => setLibrarySelected(prev => e.target.checked ? Array.from(new Set([...prev, s.id])) : prev.filter(id => id !== s.id))}/> Select</label>
       <img src={s.url} alt={s.name} style={{ width: '100%', height: 112, objectFit: 'contain', borderRadius: 6, background: '#f1f5f9' }}/>
       <input aria-label={'Name for ' + s.name} defaultValue={s.name} key={s.id + ':name:' + s.name} onBlur={e => { void renameImage(s, e.target.value); }} style={{ width: '100%', marginBottom: 6 }}/>
       <div style={{ fontSize: 12, marginBottom: 6 }}>{memberships(s).length ? memberships(s).map(c => <button key={c} className="secondary small" disabled={categoryBusy} onClick={() => { if (window.confirm(`Remove membership in ${c}?`))
                void changeMemberships([s.id], c, true); }}>{c} ×</button>) : 'Uncategorized'}</div><select aria-label={'Add category for ' + s.name} value="" onChange={e => { if (e.target.value)
                void changeMemberships([s.id], e.target.value); }}><option value="">Add category…</option>{categories.filter(c => !hasCategory(s, c)).map(c => <option key={c}>{c}</option>)}</select>
       <div style={{ fontSize: 12, marginTop: 8 }}>Tags: {tagsOf(s).map(t => <button key={t} className="secondary small" onClick={() => void changeTags([s.id], t, true)}>{t} ×</button>)}</div><select aria-label={'Add tag for ' + s.name} value="" onChange={e => { if (e.target.value)
                void changeTags([s.id], e.target.value); }}><option value="">Add existing tag…</option>{allTags.filter(t => !tagsOf(s).includes(t)).map(t => <option key={t}>{t}</option>)}</select>
       <button className="secondary small" style={{ width: '100%' }} onClick={() => { void removeFromLibrary(s); setLibrarySelected(prev => prev.filter(id => id !== s.id)); }}>Delete from library</button>
     </div>)}
   </div>
   {!libraryFiltered.length && <p className="hint">No images match these filters. Try a different category or search.</p>}
   <div className="actions" style={{ alignItems: 'center', justifyContent: 'center', marginTop: 18 }}>
     <button className="secondary" disabled={libraryPage <= 1} onClick={() => setLibraryPage(p => Math.max(1, p - 1))}>← Previous</button>
     <span>Page {Math.min(libraryPage, libraryPages)} of {libraryPages} · {libraryFiltered.length} matching</span>
     <button className="secondary" disabled={libraryPage >= libraryPages} onClick={() => setLibraryPage(p => Math.min(libraryPages, p + 1))}>Next →</button>
   </div>
   <p className="hint">Deleting from the shared library is permanent and affects every saved program. Each deletion requires confirmation.</p>

 </section>}

 {page === 'run' && <section className="dtt-run-only" aria-label="Active student trial session">
   <button className="secondary dtt-end-session" type="button" onClick={confirmEndSession}>End session</button>
   {therapistMode && <button className="dtt-therapist-lock" type="button" aria-label="Open teacher controls" title="Open teacher controls" onClick={openTherapist}><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/></svg></button>}
   {selectingTarget ? <div className="panel" style={{ maxWidth: 860, margin: '60px auto', padding: 24 }}><h2>Select Target</h2><p className="hint">Keep this screen out of the learner's view.</p><div role="group" aria-label="Select target for next trial" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(140px,1fr))", gap: 10, margin: "16px 0" }}>{activeRules.map((r, i) => <button key={i} type="button" aria-pressed={manualIndex === String(i)} className={manualIndex === String(i) ? "primary" : "secondary"} disabled={sessionPaused} style={{ minHeight: 54, whiteSpace: "normal", overflowWrap: "anywhere", outline: manualIndex === String(i) ? "2px solid currentColor" : undefined, outlineOffset: 2 }} onClick={() => setManualIndex(String(i))}>{[...requiredTags(r), r[FFC_KEY]].filter(Boolean).join(" + ") || ruleLabel(r)}{manualIndex === String(i) ? " ✓" : ""}</button>)}</div><button className="primary full" disabled={manualIndex === '' || sessionPaused} onClick={() => prepare(currentImages, Number(manualIndex))}>Present Trial</button></div> : waitingNext ? <div style={{ display: "flex", alignItems: "center", justifyContent: "center", minHeight: "60vh", width: "100%" }}><button className="primary" type="button" disabled={audioBusy || sessionPaused} onClick={next}>Next Trial</button></div> : <div className="trial-images dtt-student-array" style={{ gridTemplateColumns: `repeat(${array.length <= 3 ? array.length : array.length <= 4 ? 2 : 3}, minmax(0,1fr))` }}>
     {array.map(s => <button key={s.id} className={'stimulus ' + (choice === s.id ? 'chosen' : '')} disabled={choice !== null || sessionPaused} onClick={() => { void respond(s.id); }} aria-label={s.name}><img src={s.url} alt={s.name}/></button>)}
   </div>}
   {sessionPaused && !therapistOpen && <div className="dtt-paused-indicator">Session paused · Tap the lock icon to open controls</div>}
   {therapistMode && therapistOpen && <div className="dtt-therapist-backdrop"><div className="dtt-therapist-panel" role="dialog" aria-modal="true" aria-label="Teacher controls">
     <h2>Teacher controls</h2><p>Current target: {trialTarget}</p><p className="hint">Student selections are paused while controls are open.</p>
     <label>Prompt for next initial trial<select value={prompt} onChange={e => setPrompt(e.target.value)}>{PROMPTS.filter(p => promptLevels.includes(p)).map(p => <option key={p}>{p}</option>)}</select></label>
     <div className="dtt-therapist-actions"><button className="secondary" onClick={undoResponse}>Undo last response</button><button className="secondary" onClick={recordNoResponse}>Record no response</button></div>
     <button className="primary" onClick={closeTherapist}>Resume session · Close controls</button>
     <button className="secondary" onClick={confirmEndSession}>End session</button>
   </div></div>}
 </section>}



 {page === 'results' && <section className="panel"><h2>Session summary</h2><div className="stats"><div><strong>{valid.length}</strong><span>Valid trials</span></div><div><strong>{valid.length ? Math.round(correct / valid.length * 100) : 0}%</strong><span>Correct</span></div><div><strong>{valid.length ? Math.round(independent / valid.length * 100) : 0}%</strong><span>Independent correct</span></div></div><div className="actions"><button className="primary" onClick={csv}>Download CSV</button><button className="secondary" onClick={() => setPage('setup')}>Back to Start Trials</button><button className="secondary" onClick={() => { activeRunRef.current = true; trialCountRef.current = trials.length; pausedRef.current = false; setSessionPaused(false); setTherapistOpen(false); prepare(currentImages); setPage('run'); }}>Resume trials</button></div><div className="table-wrap"><table><thead><tr><th>#</th><th>Target</th><th>Selected</th><th>Result</th><th>Prompt</th><th>Latency</th><th>Action</th></tr></thead><tbody>{trials.map((t, i) => <tr key={i} className={t.voided ? 'voided' : ''}><td>{t.number}</td><td>{t.target}</td><td>{t.selected}</td><td>{t.correct ? 'Correct' : 'Incorrect'}</td><td>{t.prompt}</td><td>{(t.latencyMs / 1000).toFixed(1)}s</td><td><button className="small secondary" onClick={() => toggleVoid(i)}>{t.voided ? 'Restore' : 'Void'}</button></td></tr>)}</tbody></table></div><p className="hint">Voided records remain in the exported CSV for auditability. No data is uploaded to a server. This prototype does not yet include encrypted backups or a production-grade clinical audit trail.</p></section>}



 
 {page === 'history' && <section className="panel">
   <h2>Past student trials · {activeStudent?.name || 'No student selected'}</h2>
   <p className="hint">Browse all sessions saved on this device. Select a session to review each response, prompts, latency, and accuracy. Select Edit on a trial to correct its outcome, prompt, or void status. All changes are retained in an edit history.</p>
   <div className="actions" style={{ alignItems: 'center' }}>
     <label style={{ minWidth: 220 }}>Filter by program
       <select value={historyProgramFilter} onChange={e => { setHistoryProgramFilter(e.target.value); setHistorySessionId(null); }}>
         <option value="all">All programs</option>
         {Array.from(new Set(studentSessions(sessionHistory).map(s => s.program))).sort().map(name => <option key={name} value={name}>{name}</option>)}
       </select>
     </label>
     <span className="hint">{filteredHistory.length} saved session(s)</span>
   </div>
   {selectedHistorySession ? (() => {
                const session = selectedHistorySession;
                const validTrials = session.trials.filter(t => !t.voided);
                const correctTrials = validTrials.filter(t => t.correct);
                const independentTrials = validTrials.filter(t => t.correct && t.prompt === 'Independent');
                return <>
       <div className="actions" style={{ alignItems: 'center', justifyContent: 'space-between' }}>
         <button className="secondary" onClick={() => { setHistorySessionId(null); setEditingTrial(null); }}>← All saved sessions</button>
         <button className="primary" onClick={() => exportSessionCSV(session)}>Download session CSV</button>
       </div>
       <h3>{session.program}</h3>
       <p className="hint">{new Date(session.time).toLocaleString()} · {session.trials.length} recorded trial(s)</p>
       <div className="stats">
         <div><strong>{validTrials.length}</strong><span>Valid trials</span></div>
         <div><strong>{validTrials.length ? Math.round(correctTrials.length / validTrials.length * 100) : 0}%</strong><span>Correct</span></div>
         <div><strong>{validTrials.length ? Math.round(independentTrials.length / validTrials.length * 100) : 0}%</strong><span>Independent correct</span></div>
       </div>
       <div className="table-wrap" style={{ marginTop: 18 }}><table><thead><tr><th>#</th><th>Time</th><th>Target</th><th>Selected</th><th>Result</th><th>Prompt</th><th>Latency</th><th>Audio</th><th>Action</th></tr></thead><tbody>
         {session.trials.map((t, i) => <tr key={i} className={t.voided ? 'voided' : ''}><td>{t.number}</td><td>{new Date(t.time).toLocaleTimeString()}</td><td>{t.target}</td><td>{t.selected}</td><td>{t.voided ? 'Voided' : t.correct ? 'Correct' : 'Incorrect'}</td><td>{t.prompt}</td><td>{(t.latencyMs / 1000).toFixed(1)}s</td><td>{t.audioPlayed ? 'Yes' : 'No'}</td><td><button className="secondary small" onClick={() => beginTrialEdit(t, i)}>Edit</button></td></tr>)}
       </tbody></table></div>
       {editingTrial !== null && session.trials[editingTrial] && <section className="panel" style={{ marginTop: 16, border: '1px solid #94a3b8' }}>
         <h3>Edit trial #{session.trials[editingTrial].number}</h3>
         <p className="hint">Original response: {session.trials[editingTrial].selected}. Changes affect the saved session and its performance graph.</p>
         <div className="actions">
           <label>Result<select value={editNoResponse ? 'no-response' : editCorrect ? 'correct' : 'incorrect'} onChange={e => { setEditNoResponse(e.target.value === 'no-response'); setEditCorrect(e.target.value === 'correct'); }}><option value="correct">Correct</option><option value="incorrect">Incorrect</option><option value="no-response">No response</option></select></label>
           <label>Prompt<select value={editPrompt} onChange={e => setEditPrompt(e.target.value)}>{Array.from(new Set([...PROMPTS, session.trials[editingTrial].prompt])).map(p => <option key={p} value={p}>{p}</option>)}</select></label>
           <label>Trial status<select value={editVoided ? 'voided' : 'valid'} onChange={e => setEditVoided(e.target.value === 'voided')}><option value="valid">Valid</option><option value="voided">Voided (exclude from calculations)</option></select></label>
         </div>
         <div className="actions"><button className="primary" onClick={() => saveTrialEdit(session)}>Save correction</button><button className="secondary" onClick={() => setEditingTrial(null)}>Cancel</button></div>
       </section>}
       {(session.edits || []).length > 0 && <details style={{ marginTop: 18 }}><summary>Trial edit history ({session.edits!.length})</summary><div className="table-wrap"><table><thead><tr><th>Edited at</th><th>Trial</th><th>Before</th><th>After</th></tr></thead><tbody>{session.edits!.map((edit, i) => <tr key={i}><td>{new Date(edit.time).toLocaleString()}</td><td>#{session.trials[edit.trialIndex]?.number ?? edit.trialIndex + 1}</td><td>{edit.before.correct ? 'Correct' : 'Incorrect'} · {edit.before.selected} · {edit.before.prompt} · {edit.before.voided ? 'Voided' : 'Valid'}</td><td>{edit.after.correct ? 'Correct' : 'Incorrect'} · {edit.after.selected} · {edit.after.prompt} · {edit.after.voided ? 'Voided' : 'Valid'}</td></tr>)}</tbody></table></div></details>}
     </>;
            })() : filteredHistory.length ? <div className="table-wrap"><table><thead><tr><th>Date / time</th><th>Program</th><th>Valid trials</th><th>Accuracy</th><th>Review</th></tr></thead><tbody>
     {filteredHistory.map(session => { const validTrials = session.trials.filter(t => !t.voided); const correctTrials = validTrials.filter(t => t.correct).length; return <tr key={session.id}><td>{new Date(session.time).toLocaleString()}</td><td>{session.program}</td><td>{validTrials.length}</td><td>{validTrials.length ? Math.round(correctTrials / validTrials.length * 100) + '%' : 'N/A'}</td><td><button className="secondary small" onClick={() => { setHistorySessionId(session.id); setEditingTrial(null); }}>View trials →</button></td></tr>; })}
   </tbody></table></div> : <p className="hint">No saved sessions match this filter. Complete a session to see its trials here.</p>}
 </section>}

 {page === 'graphs' && <section className="panel">
   <h2>Performance graphs · {activeStudent?.name || 'No student selected'}</h2>

   <SpotlightCard className="dtt-graph-card" theme="light" spotlightColor="#51c4b5" intensity={0.18} borderGlow={0.18} proximity={0} flare={false}><h3>Saved Skill Program</h3>
   <label>
     <select value={graphProgramId} onChange={e => setGraphProgramId(e.target.value)}>
       <option value="">Choose a program…</option>
       {studentPrograms(savedPrograms).map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
     </select>
   </label>
   </SpotlightCard>
   {graphProgram ? <>
     <section style={{ margin: '16px 0', padding: 16, border: '1px solid #cbd5e1', borderRadius: 12, background: '#f8fafc' }}><h3 style={{ marginTop: 0 }}>Session Range</h3>
     <div className="actions"><label>Start session <input type="number" min={1} step={1} value={graphStartSession} onChange={e => setGraphStartSession(e.target.value)}/></label><label>End session <input type="number" min={1} step={1} value={graphEndSession} onChange={e => setGraphEndSession(e.target.value)}/></label><button type="button" className="secondary" onClick={() => { setGraphStartSession(''); setGraphEndSession(''); }}>Show all sessions</button></div>
     </section>
     <section style={{ margin: '16px 0', padding: 16, border: '1px solid #cbd5e1', borderRadius: 12, background: '#f8fafc' }}><h3 style={{ marginTop: 0 }}>Mastery Criteria</h3>
     <div className="actions" style={{ margin: '14px 0' }}>
       <label>Mastery criterion (%)
         <input type="number" min={0} max={100} step={1} value={criterion} onChange={e => { const n = e.target.valueAsNumber; if (Number.isFinite(n))
                updateMastery(graphProgram.id, 'masteryPercent', Math.max(0, Math.min(100, Math.round(n)))); }}/>
       </label>
       <label>Consecutive sessions
         <select value={requiredSessions === null ? 'na' : 'count'} onChange={e => updateMastery(graphProgram.id, 'masterySessions', e.target.value === 'na' ? null : (requiredSessions ?? 3))}>
           <option value="count">Required</option><option value="na">Not applicable</option>
         </select>
         {requiredSessions !== null && <input aria-label="Number of consecutive sessions" type="number" min={1} step={1} value={requiredSessions} onChange={e => { const n = e.target.valueAsNumber; if (Number.isSafeInteger(n) && n >= 1)
                    updateMastery(graphProgram.id, 'masterySessions', n); }}/>}
       </label>

     </div>


     </section>
     <section style={{ margin: '18px 0', padding: 16, border: '1px solid #cbd5e1', borderRadius: 12, background: '#f8fafc' }} aria-label="Phase change annotations">
       <h3 style={{ marginTop: 0 }}>Phase changes & annotations</h3>
       <p className="hint">Choose the session where the phase begins.</p>
       <div className="actions"><label>Phase starts at session<select value={phaseSessionId} onChange={e => setPhaseSessionId(e.target.value)}><option value="">Select session…</option>{graphSessions.map((s, i) => <option key={s.id} value={s.id}>Session {i + 1}</option>)}</select></label>
         <label>Phase label
           <input value={phaseLabel} maxLength={60} onChange={e => setPhaseLabel(e.target.value)} placeholder="e.g. Intervention"/>
         </label>
         <button type="button" className="primary" disabled={!phaseSessionId || !phaseLabel.trim()} onClick={addPhaseAnnotation}>Add phase line</button>
       </div>
       <p className="hint">Phase lines are drawn between sessions.</p>
       {(graphProgram.phaseAnnotations || []).length > 0 && <div className="table-wrap" style={{ marginTop: 12 }}><table><thead><tr><th>Phase</th><th>Starts at</th><th>Actions</th></tr></thead><tbody>
         {(graphProgram.phaseAnnotations || []).map(a => { return <tr key={a.id}><td>{editingPhaseId === a.id ? <input aria-label="Edit phase label" value={editingPhaseLabel} maxLength={60} autoFocus onChange={e => setEditingPhaseLabel(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') {
                    e.preventDefault();
                    renamePhaseAnnotation(a.id);
                }
                else if (e.key === 'Escape') {
                    setEditingPhaseId(null);
                } }}/> : a.label}</td><td>{phaseSessionIndex(a) >= 0 ? `Session ${phaseSessionIndex(a) + 1}` : 'Session unavailable'}</td><td>{editingPhaseId === a.id ? <><button type="button" className="primary small" disabled={!editingPhaseLabel.trim()} onClick={() => renamePhaseAnnotation(a.id)}>Save label</button> <button type="button" className="secondary small" onClick={() => setEditingPhaseId(null)}>Cancel</button></> : <button type="button" className="secondary small" onClick={() => { setEditingPhaseId(a.id); setEditingPhaseLabel(a.label); }}>Edit label</button>} <button type="button" className="secondary small" onClick={() => deletePhaseAnnotation(a.id)}>Delete</button></td></tr>; })}
       </tbody></table></div>}
     </section>
     {plottedSessions.length > 0 ? <>
       <figure style={{ margin: '16px 0', padding: '18px 16px 12px', background: '#fff', color: '#111', border: '1px solid #e2e8f0', borderRadius: 6, fontFamily: 'Arial, Helvetica, sans-serif' }} aria-label={`Figure 1. ${graphProgram.name} performance graph`}>
         <div style={{ fontSize: 14, fontWeight: 700, lineHeight: 1.5 }}>Figure 1</div>
         <div style={{ fontSize: 14, fontStyle: 'italic', lineHeight: 1.5, marginBottom: 14 }}>{graphProgram.name}</div>
       <div style={{ overflowX: 'auto' }}>
         <svg viewBox={`0 0 ${graphWidth} ${graphHeight}`} role="img" aria-label={`APA-style percentage correct graph by session number for ${graphProgram.name}`} style={{ width: '100%', minWidth: 420, maxWidth: '100%', background: '#fff', fontFamily: 'Arial, Helvetica, sans-serif' }}>
           <rect width={graphWidth} height={graphHeight} fill="#fff"/>
           {/* Minimal monochrome axes, without a background grid. */}
           <line x1={graphLeft} y1={graphTop} x2={graphLeft} y2={graphHeight - graphBottom} stroke="#111" strokeWidth="1.8"/>
           <line x1={graphLeft} y1={graphHeight - graphBottom} x2={graphWidth - graphRight} y2={graphHeight - graphBottom} stroke="#111" strokeWidth="1.8"/>
           {[0, 20, 40, 60, 80, 100].map(v => <g key={v}>
             <line x1={graphLeft - 7} x2={graphLeft} y1={gy(v)} y2={gy(v)} stroke="#111" strokeWidth="1.5"/>
             <text x={graphLeft - 13} y={gy(v) + 5} textAnchor="end" fontSize="14" fill="#111">{v}</text>
           </g>)}
           <text transform={`translate(23 ${graphTop + (graphHeight - graphTop - graphBottom) / 2}) rotate(-90)`} textAnchor="middle" fontSize="14" fill="#111">Correct Responses (%)</text>
           {/* Criterion line is dotted and is not included in the data series. */}
           <line x1={graphLeft} x2={graphWidth - graphRight} y1={gy(criterion)} y2={gy(criterion)} stroke="#555" strokeWidth="1.3" strokeDasharray="3 5"/>
           <text x={graphWidth - graphRight - 5} y={Math.max(graphTop - 7, gy(criterion) - 8)} textAnchor="end" fontSize="12" fill="#333">Criterion: {criterion}%</text>
           {phaseLines.map(a => <line key={a.id} x1={a.x} x2={a.x} y1={graphTop} y2={graphHeight - graphBottom} stroke="#111" strokeWidth="1.4" strokeDasharray="7 5"/>)}
           {phaseLabels.map(a => <text key={a.id} x={a.labelX} y={graphTop - 18} textAnchor="middle" fontSize="12" fill="#111">{a.label.length > 22 ? a.label.slice(0, 21) + '…' : a.label}<title>{a.label} — Session {a.sessionNumber}</title></text>)}
           {graphSegments.map((segment, i) => <polyline key={i} fill="none" stroke="#111" strokeWidth="2" strokeLinejoin="round" points={segment.join(' ')}/>)}
           {plottedSessions.map((s, i) => <g key={s.id}>
             <circle cx={pointX(s, i)} cy={gy(s.percent!)} r="4.2" fill="#111"><title>Session {firstSession + i}: {s.percent!.toFixed(1)}% ({s.correct}/{s.valid})</title></circle>
             {<line x1={pointX(s, i)} x2={pointX(s, i)} y1={graphHeight - graphBottom} y2={graphHeight - graphBottom + 6} stroke="#111" strokeWidth="1.2"/>}
             {(plottedSessions.length <= 8 || i % Math.ceil(plottedSessions.length / 8) === 0 || i === plottedSessions.length - 1) && <text x={pointX(s, i)} y={graphHeight - graphBottom + 25} textAnchor="middle" fontSize="13" fill="#111">{firstSession + i}</text>}
           </g>)}
           <text x={graphWidth / 2} y={graphHeight - 15} textAnchor="middle" fontSize="14" fill="#111">Session Number</text>
         </svg>
       </div>
       <figcaption style={{ fontSize: 12, lineHeight: 1.5, marginTop: 12, color: '#111' }}><em>Note.</em> Filled circles represent the percentage of correct initial responses per plotted session. The dotted horizontal line indicates the {criterion}% mastery criterion. Dashed vertical lines indicate manually entered phase changes. The X-axis shows sessions in chronological order. Error-correction trials are excluded from plotted accuracy.</figcaption>
       </figure>
       {graphSessions.length > 0 && <div className="stats">
         <div><strong>{Math.round(graphSessions[graphSessions.length - 1].percent!)}%</strong><span>Latest % correct</span></div>
         <div><strong>{masteryStreak}</strong><span>Consecutive sessions meeting criterion</span></div>

         <div><strong>{masteryMet ? 'Met' : 'In progress'}</strong><span>Mastery criterion</span></div>
       </div>}
       <p className="hint">Sessions are spaced evenly.</p>
       <p className="hint">Figure presentation follows APA 7 figure-component guidance. Only manually entered phase annotations appear.</p>
       <p className="hint">Phase lines separate sessions.</p>
       <p className="hint">{plottedSessions.length} plotted point(s) from {graphSessions.length} session(s) with valid trials. Hover or tap a point for its session number and correct/valid trial count.</p>
     </> : <p className="hint">{graphSessions.length ? 'No sessions fall within the selected session range.' : 'No completed sessions with valid trials are recorded for this program yet. Run and end a session to add a point.'}</p>}
     <section style={{ margin: '18px 0', padding: 16, border: '1px solid #cbd5e1', borderRadius: 12, background: '#fff' }} aria-label="Target performance">
       <h3 style={{ marginTop: 0 }}>Target Performance</h3>
       <p className="hint">{plottedSessions.length ? `Sessions ${firstSession}–${firstSession + plottedSessions.length - 1}` : 'No sessions in selected range'} · {graphProgram.name}. Initial responses only; prompted responses are included and no responses count as incorrect.</p>
       <div style={{ display: 'flex', gap: 20, flexWrap: 'wrap', marginBottom: 16 }}><span style={{ color: '#176b49', fontWeight: 600 }}>■ Correct</span><span style={{ color: '#a52e35', fontWeight: 600 }}>■ Incorrect</span></div>
       {[...targetCounts.entries()].map(([key, count]) => { const pct = count.total ? 100 * count.correct / count.total : 0; const label = targetLabels.get(key) || key; const fmt = (n: number) => `${Number(n.toFixed(1))}%`; return <div key={key} style={{ marginBottom: 20 }}><div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}><strong>{label}</strong><span>{count.total ? `${count.total} trials` : 'Not assessed'}</span></div>{count.total ? <><div role="img" aria-label={`${label}: ${fmt(pct)} correct, ${fmt(100 - pct)} incorrect`} style={{ display: 'flex', height: 24, borderRadius: 6, overflow: 'hidden', margin: '6px 0' }}><div style={{ width: `${pct}%`, background: '#27966b' }}/><div style={{ width: `${100 - pct}%`, background: '#d45353' }}/></div><div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', fontSize: 13 }}><span>{fmt(pct)} correct ({count.correct})</span><span>{fmt(100 - pct)} incorrect ({count.total - count.correct})</span></div></> : <div style={{ background: '#e2e8f0', borderRadius: 6, padding: 5, marginTop: 6, textAlign: 'center', color: '#475569' }}>No trials recorded</div>}</div>; })}
       {!targetCounts.size && <p className="hint">No targets recorded for this program.</p>}
     </section>
     <p className="hint">Older sessions are matched by their saved program name. New sessions use a permanent program ID, so future program renames will not disconnect their data.</p>
   </> : <p className="hint">Choose a saved program to see its graph and edit mastery criteria.</p>}
 </section>}

    </div></div>
    <footer>Development prototype only · No identifiable client information · No cloud storage or clinical validation</footer>



 </main>;
}

// Privacy acknowledgment and application entry point
const PRIVACY_NOTICE_KEY = 'trialtechlearning.privacyAcknowledgment.v1';
function PrivacyGate() {
    const [accepted, setAccepted] = useState(() => {
        try {
            return localStorage.getItem(PRIVACY_NOTICE_KEY) === 'accepted';
        }
        catch {
            return false;
        }
    });
    const [checked, setChecked] = useState(false);
    if (accepted)
        return <App />;
    return <main style={{ maxWidth: 760 }}>
   <section className="panel" aria-labelledby="privacy-title">
     <p className="eyebrow">TRIALTECH</p>
     <h1 id="privacy-title">Privacy and Confidentiality Agreement</h1>
     <p>TrialTech is an educational and skill acquisition tool. It is not represented as HIPAA- or FERPA-compliant and is not intended to serve as an official clinical or educational record system.</p>
     <p>Do not enter, upload, import, or share personally identifiable information (PII), protected health information (PHI), or other information that could reasonably identify a learner.</p>
     <ul style={{ lineHeight: 1.6 }}>
       <li>Use randomly assigned, non-identifying learner IDs instead of names or initials.</li>
       <li>Do not include birth dates, identifying service dates, addresses, record numbers, or identifiable photographs or recordings.</li>
       <li>Keep devices and exported backups secure. Backups are not encrypted by this application.</li>
       <li>Follow applicable privacy laws, professional ethics, and organizational policies, including HIPAA and FERPA where applicable.</li>
     </ul>
     <p>Application records are designed to be stored locally. Local storage and learner IDs alone do not guarantee de-identification or regulatory compliance. Hosting providers may process ordinary connection metadata.</p>
     <p>Do not use the application if you cannot meet these requirements.</p>
     <label className="check"><input type="checkbox" checked={checked} onChange={e => setChecked(e.target.checked)}/>I have read and understand this notice and agree not to enter or upload identifying learner information.</label>
     <button className="primary full" disabled={!checked} onClick={() => { if (!checked)
        return; try {
        localStorage.setItem(PRIVACY_NOTICE_KEY, 'accepted');
    }
    catch { /* Require acknowledgment again on next load if storage is unavailable. */ } setAccepted(true); }}>I agree — Continue to TrialTech</button>
   </section>
 </main>;
}
createRoot(document.getElementById('root')!).render(<React.StrictMode><PrivacyGate /></React.StrictMode>);
