import type { LegacyUniverseRoot } from '../sharedUniverse/universeSlice';

export const WORLD_FILE_SESSION = 'localWorldFileSession';

export function worldFileSessionId(state: LegacyUniverseRoot): string | undefined {
    const metadata = state.universe?.compatibility.phDataMetadata ?? state.phData;
    const value = metadata?.[WORLD_FILE_SESSION];
    return typeof value === 'string' ? value : undefined;
}

const editorFlushes = new WeakMap<object, () => void>();

export function bindWorldFileEditor(owner: object, flush: () => void) {
    editorFlushes.set(owner, flush);
    return () => {
        if (editorFlushes.get(owner) === flush) editorFlushes.delete(owner);
    };
}

export function flushWorldFileEditor(owner: object) {
    editorFlushes.get(owner)?.();
}
