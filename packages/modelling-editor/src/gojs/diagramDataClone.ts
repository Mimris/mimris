import type { GraphLinksModel } from 'gojs';

const runtimeReferenceFields = [
    'object', 'objectview', 'objecttype', 'typeview', 'type',
    'relship', 'relshipview', 'relshiptype', 'reltype',
    'fromNode', 'toNode', 'fromObjview', 'toObjview',
] as const;

/**
 * GoJS uses cloneDeep for merges and incremental data.
 * Copy the diagram data while retaining links to the host-owned Metis runtime.
 * A single ObjectView reference can otherwise lead to the whole World graph.
 */
export function preserveDiagramRuntimeReferences(model: GraphLinksModel): void {
    type Row = Record<string, unknown>;
    const gojsClone = model.cloneDeep.bind(model);

    const detachReferences = (row: unknown): { data: unknown; references?: Row } => {
        if (!row || typeof row !== 'object' || Array.isArray(row)) return { data: row };
        const source = row as Row;
        let data = source;
        let references: Row | undefined;
        for (const field of runtimeReferenceFields) {
            const value = source[field];
            if (!value || typeof value !== 'object' || !Object.prototype.hasOwnProperty.call(source, field)) continue;
            references ??= {};
            if (data === source) data = { ...source };
            references[field] = value;
            delete data[field];
        }
        return { data, references };
    };

    model.cloneDeep = <T>(value: T): T => {
        const isArray = Array.isArray(value);
        const rows = (isArray ? value : [value]).map(detachReferences);
        const data = rows.map(row => row.data);
        const copied = gojsClone(isArray ? data : data[0]);
        const copiedRows = (isArray ? copied : [copied]) as Row[];
        rows.forEach((row, index) => {
            if (row.references) Object.assign(copiedRows[index], row.references);
        });
        return copied as T;
    };
}
