import type { EditorHostAccess } from '../editorHost/access';
import { ReadModelFromFile, ReadMetamodelFromFile } from '../components/utils/ReadModelFromFile';
import { buildMimrisStateFromWorkspaceSnapshot } from '../components/utils/workspaceUniverseAdapter';
import { openLegacyUniverseSnapshot, selectMimrisCompatibilityProps } from '../sharedUniverse';
import { buildWorldCopy, editableWorldProjection, isJsonObject, parseWorldFile } from './worldFileFormat';
import { WORLD_FILE_SESSION, flushWorldFileEditor, worldFileSessionId } from './worldFileSession';

type OpenedWorld = { id: string; name: string; snapshot: Record<string, unknown> };

const openedWorlds = new WeakMap<object, OpenedWorld>();
const pendingOpens = new WeakMap<object, symbol>();

async function readFile(file: File) {
    try {
        return new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer());
    } catch {
        throw new Error('The selected file could not be read as UTF-8.');
    }
}

function downloadWorld(snapshot: Record<string, unknown>, filename: string) {
    const blob = new Blob([JSON.stringify(snapshot, null, 2)], { type: 'application/json' });
    const href = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = href;
    link.download = filename;
    document.body.append(link);
    try {
        link.click();
    } finally {
        link.remove();
        setTimeout(() => URL.revokeObjectURL(href), 1000);
    }
}

export function createStandaloneFileCommands(host: EditorHostAccess, owner: object = host) {
    async function readAndOpen(file: File, legacyImport = false): Promise<boolean> {
        const request = Symbol();
        pendingOpens.set(owner, request);
        const snapshot = parseWorldFile(await readFile(file), legacyImport);
        if (pendingOpens.get(owner) !== request) throw new Error('A newer file selection replaced this one.');
        if (!snapshot) return false;

        const id = crypto.randomUUID();
        const projection = editableWorldProjection(snapshot);
        const adapted = buildMimrisStateFromWorkspaceSnapshot(projection, {
            sourceName: file.name,
        });
        // The adapter provides a starter model for its remote callers. File
        // sessions retain an empty model collection when the source is empty.
        const world = projection.world as { worldModel: { metis: { models?: unknown[] } } };
        const models = world.worldModel.metis.models ?? [];
        const current = selectMimrisCompatibilityProps(host.getState());
        const phFocus = {
            ...adapted.phFocus,
            ...(models.length ? {} : { focusModel: null, focusModelview: null }),
            focusProj: { name: file.name, file: file.name },
            focusRefresh: { id, name: file.name },
        };
        const metis = { ...adapted.phData.metis, models };
        host.dispatch(openLegacyUniverseSnapshot({
            phData: { ...adapted.phData, metis, [WORLD_FILE_SESSION]: id },
            phFocus,
            phUser: current.phUser,
            phSource: file.name,
        }));
        openedWorlds.set(owner, { id, name: file.name, snapshot });
        return true;
    }

    return {
        async openWorld(file: File) {
            await readAndOpen(file);
        },
        async importFile(file: File, kind: 'model' | 'metamodel') {
            if (await readAndOpen(file, true)) return;
            const event = { preventDefault() {}, target: { files: [file], value: '' } };
            const reader = kind === 'metamodel' ? ReadMetamodelFromFile : ReadModelFromFile;
            await reader(host.getState(), (action: Parameters<EditorHostAccess['dispatch']>[0]) => host.dispatch(action), event, host);
        },
        saveWorldCopy() {
            flushWorldFileEditor(owner);
            const state = host.getState();
            const projection = selectMimrisCompatibilityProps(state);
            const id = worldFileSessionId(state);
            const opened = openedWorlds.get(owner);
            const current = opened?.id === id ? opened : undefined;
            if (id && !current) throw new Error('Reopen the original World file to save a complete copy.');
            const metis = projection.phData.metis;
            const snapshot = buildWorldCopy(
                metis, projection.phFocus, projection.phData.domain, projection.phData.documents, current?.snapshot,
            );
            const name = current?.name ?? (isJsonObject(metis) && typeof metis.name === 'string' ? metis.name : '');
            const stem = name.replace(/\.json$/i, '').trim().replace(/[/\\:*?"<>|\u0000-\u001f]/g, '-').replace(/[. ]+$/, '') || 'world';
            const filename = `${stem}-copy.json`;
            downloadWorld(snapshot, filename);
            return filename;
        },
    };
}
