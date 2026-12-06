import { useEffect, useState } from 'react';

export type BuiltinStimulus = {
    id: string;
    name: string;
    path: string;
    categories: string[];
    tags: string[];
};

export const stimulusUrl = (path: string) => `${import.meta.env.BASE_URL}stimuli/${path}`;

export default function BuiltinLibrary({ importedIds, busy, onImport }: {
    importedIds: string[];
    busy: boolean;
    onImport: (items: BuiltinStimulus[]) => Promise<void>;
}) {
    const [items, setItems] = useState<BuiltinStimulus[]>([]);
    const [selected, setSelected] = useState<string[]>([]);
    const [filter, setFilter] = useState('All');
    const [error, setError] = useState('');
    useEffect(() => {
        const controller = new AbortController();
        fetch(stimulusUrl('manifest.json'), { signal: controller.signal })
            .then(response => {
                if (!response.ok) throw new Error('Library unavailable');
                return response.json();
            })
            .then(setItems)
            .catch(() => { if (!controller.signal.aborted) setError('Could not load built-in images.'); });
        return () => controller.abort();
    }, []);
    const visible = items.filter(item => filter === 'All' || item.tags.includes(filter));
    const available = visible.filter(item => !importedIds.includes(item.id));
    const chosen = items.filter(item => selected.includes(item.id) && !importedIds.includes(item.id));
    return <div>
        <h3>Built-in Stimulus Library</h3>
        <p className="hint">Import ready-to-use images with categories and tags. Imported copies are stored locally.</p>
        {error && <p role="alert">{error}</p>}
        <div className="actions">
            <label>Shape <select value={filter} onChange={event => setFilter(event.target.value)}>
                {['All', 'Circle', 'Square', 'Triangle'].map(value => <option key={value}>{value}</option>)}
            </select></label>
            <button disabled={busy} onClick={() => setSelected(previous => [...new Set([...previous, ...available.map(item => item.id)])])}>Select visible</button>
            <button disabled={busy} onClick={() => setSelected([])}>Clear selection</button>
            <button disabled={busy || !chosen.length} onClick={() => void onImport(chosen)}>Import {chosen.length} selected</button>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(125px, 1fr))', gap: 12 }}>
            {visible.map(item => <label key={item.id} style={{ border: '1px solid #dbe4ee', padding: 8, borderRadius: 8 }}>
                <img loading="lazy" src={stimulusUrl(item.path)} alt={item.name} style={{ width: '100%', aspectRatio: '1', objectFit: 'contain' }}/>
                <input type="checkbox" disabled={busy || importedIds.includes(item.id)} checked={importedIds.includes(item.id) || selected.includes(item.id)} onChange={event => setSelected(previous => event.target.checked ? [...previous, item.id] : previous.filter(id => id !== item.id))}/>
                {item.name}{importedIds.includes(item.id) && ' (Imported)'}
            </label>)}
        </div>
    </div>;
}
