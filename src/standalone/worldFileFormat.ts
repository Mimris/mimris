type JsonObject = Record<string, unknown>;

const COMPACT_FORMAT = 'mimris-universe-interned-v1';
const STRING_REF = '$mimrisStringRef';
const ESCAPED_OBJECT = '$mimrisEscapedObject';

export function isJsonObject(value: unknown): value is JsonObject {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

const record = (value: unknown): JsonObject => isJsonObject(value) ? value : {};

function expandCompactWorld(value: unknown): unknown {
    if (!isJsonObject(value) || value.format !== COMPACT_FORMAT) return value;
    const { strings, payload } = value;
    if (!Array.isArray(strings) || !strings.every(entry => typeof entry === 'string') || !Object.hasOwn(value, 'payload')) {
        throw new Error('Invalid compact World file.');
    }

    const stringTable: string[] = strings;
    function decode(entry: unknown): unknown {
        if (Array.isArray(entry)) return entry.map(decode);
        if (!isJsonObject(entry)) return entry;
        const keys = Object.keys(entry);
        if (keys.length === 1 && keys[0] === STRING_REF) {
            const index = entry[STRING_REF];
            if (typeof index !== 'number' || !Number.isInteger(index) || index < 0 || index >= stringTable.length) {
                throw new Error('Invalid reference in compact World file.');
            }
            return stringTable[index];
        }
        let entries = Object.entries(entry);
        if (keys.length === 1 && keys[0] === ESCAPED_OBJECT) {
            const escaped = entry[ESCAPED_OBJECT];
            if (!Array.isArray(escaped) || !escaped.every(pair => Array.isArray(pair) && pair.length === 2 && typeof pair[0] === 'string')) {
                throw new Error('Invalid object in compact World file.');
            }
            entries = escaped;
            if (new Set(entries.map(([key]) => key)).size !== entries.length) {
                throw new Error('Duplicate keys in compact World file.');
            }
        }
        return Object.fromEntries(entries.map(([key, item]) => [key, decode(item)]));
    }
    return decode(payload);
}

function unwrapWorld(value: unknown): unknown {
    let current = value;
    for (let depth = 0; depth < 256; depth += 1) {
        const expanded = expandCompactWorld(current);
        if (expanded === current) return current;
        current = expanded;
    }
    throw new Error('Too many nested compact World envelopes.');
}

const ownerKeys = ['universe', 'phData', 'snapshot', 'recovery', 'world', 'workspace',
    'worldSnapshot', 'workspaceSnapshot', 'originWorld', 'origin', 'originRef'];

function requirePortableWorld(value: unknown) {
    const pending = [value];
    let visited = 0;
    while (pending.length) {
        const entry = unwrapWorld(pending.pop());
        if (!isJsonObject(entry)) continue;
        if (++visited > 256) throw new Error('Too many nested World sections.');
        if (typeof entry.schemaVersion === 'string' &&
            /^(akm-universe|akm-cloud-revision-candidate|akm-cloud-snapshot-candidate)\//.test(entry.schemaVersion)) {
            throw new Error('This versioned World requires the AI Workspace preservation workflow.');
        }
        pending.push(...ownerKeys.map(key => entry[key]));
    }
}

function validateRecords(owner: JsonObject, key: string): JsonObject[] {
    const values = owner[key];
    if (values === undefined) return [];
    if (!Array.isArray(values)) throw new Error(`Invalid World ${key} collection.`);
    const ids = new Set<string>();
    for (const value of values) {
        if (!isJsonObject(value) || typeof value.id !== 'string' || !value.id.trim() || ids.has(value.id)) {
            throw new Error(`Invalid or duplicate ID in World ${key}.`);
        }
        ids.add(value.id);
    }
    return values;
}

function readWorldMetis(snapshot: JsonObject): JsonObject {
    const worldModel = record(record(snapshot.world).worldModel);
    return record(worldModel.metis ?? record(snapshot.worldModel).metis ?? snapshot.metis);
}

/** Inspect the sections the Modeller hydrates. Retain the original portable payload. */
export function parseWorldFile(text: string): JsonObject;
export function parseWorldFile(text: string, allowLegacy: boolean): JsonObject | null;
export function parseWorldFile(text: string, allowLegacy = false): JsonObject | null {
    let json: unknown;
    try {
        json = JSON.parse(text);
    } catch {
        throw new Error('The selected file is not valid JSON.');
    }
    const snapshot = unwrapWorld(json);
    requirePortableWorld(snapshot);
    if (record(snapshot).kind === 'mimris-world-transfer') {
        throw new Error('Open this Preview transfer in AI Workspace, then use File → Save As to create a World file.');
    }
    const complete = isJsonObject(snapshot) && !('phData' in snapshot) &&
        isJsonObject(record(snapshot.world).worldDefinition ?? snapshot.worldDefinition) &&
        [snapshot.world, snapshot.workspace, snapshot.executionModel, snapshot.domainModel].some(isJsonObject);
    if (!complete) {
        if (allowLegacy && isJsonObject(snapshot) && (!isJsonObject(json) || json.format !== COMPACT_FORMAT)) return null;
        throw new Error('Choose a complete AI Workspace World file. Use Import for project, model, or metamodel files.');
    }
    const world = record(snapshot.world);
    for (const section of [snapshot.world, snapshot.workspace, world.worldModel, world.blueprint, world.focus, snapshot.focus]) {
        if (section !== undefined && !isJsonObject(section)) throw new Error('The World contains an invalid section.');
    }
    const metis = readWorldMetis(snapshot);
    if (Object.keys(metis).length === 0) throw new Error('This World file has no World Model to open.');
    const models = validateRecords(metis, 'models');
    validateRecords(metis, 'metamodels');
    for (const model of models) {
        validateRecords(model, 'objects');
        validateRecords(model, 'relships');
        for (const view of validateRecords(model, 'modelviews')) {
            validateRecords(view, 'objectviews');
            validateRecords(view, 'relshipviews');
        }
    }
    const blueprint = record(world.blueprint ?? snapshot.blueprint);
    if (blueprint.browserDocuments !== undefined) {
        const documents = record(blueprint.browserDocuments);
        if (typeof snapshot.slug !== 'string' || documents.version !== 1 || documents.ownerSlug !== snapshot.slug ||
            !Array.isArray(documents.referenceSlugs) || !isJsonObject(documents.documents) ||
            !Object.values(documents.documents).every(content => typeof content === 'string')) {
            throw new Error('Bundled documents are invalid or belong to another World.');
        }
    }
    if (blueprint.previewScenario !== undefined &&
        (typeof snapshot.slug !== 'string' || record(blueprint.previewScenario).universeSlug !== snapshot.slug)) {
        throw new Error('The saved Preview is invalid or belongs to another World.');
    }
    return snapshot;
}

const records = (value: unknown): JsonObject[] => Array.isArray(value) ? value.filter(isJsonObject) : [];

function linkedOperationalMetamodels(snapshot: JsonObject, metis: JsonObject): JsonObject[] {
    const world = record(snapshot.world);
    const operational = record(record(world.blueprint ?? snapshot.blueprint).operationalModel);
    const missingRefs = new Set(records(metis.models).map(model => model.metamodelRef ?? model.metamodelId));
    for (const metamodel of records(metis.metamodels)) missingRefs.delete(metamodel.id);
    const candidates = [
        ...records(record(operational.metis).metamodels),
        ...records(operational.mommConfigurations).map(configuration => record(configuration.metamodel)),
    ];
    return candidates.filter(metamodel => typeof metamodel.id === 'string' && missingRefs.delete(metamodel.id));
}

function withPaletteTypes(metamodel: JsonObject): JsonObject {
    // Older exports may carry definitions without the legacy palette index.
    if (metamodel.objecttypes0 !== undefined || !Array.isArray(metamodel.objecttypes)) return metamodel;
    return { ...metamodel, objecttypes0: metamodel.objecttypes };
}

function withOverview(model: JsonObject): JsonObject {
    if (records(model.modelviews).length > 0) return model;
    const objects = records(model.objects).filter(object => !object.markedAsDeleted || object.markedAsDeleted === 'false');
    if (!objects.length) return model;

    const id = `${model.id}:overview`;
    const columns = Math.min(5, Math.ceil(Math.sqrt(objects.length)));
    const objectviews = objects.map((object, index) => ({
        id: `${id}:object:${object.id}`,
        name: object.name,
        objectRef: object.id,
        loc: `${(index % columns) * 295 + 55} ${Math.floor(index / columns) * 155 + 55}`,
    }));
    const objectviewByObject = new Map(objectviews.map(view => [view.objectRef, view.id]));
    const relshipviews = records(model.relships).flatMap(relationship => {
        if (relationship.markedAsDeleted && relationship.markedAsDeleted !== 'false') return [];
        const fromobjviewRef = objectviewByObject.get(relationship.fromobjectRef);
        const toobjviewRef = objectviewByObject.get(relationship.toobjectRef);
        if (!fromobjviewRef || !toobjviewRef) return [];
        return [{
            id: `${id}:relationship:${relationship.id}`,
            name: relationship.name,
            relshipRef: relationship.id,
            fromobjectRef: relationship.fromobjectRef,
            toobjectRef: relationship.toobjectRef,
            fromobjviewRef,
            toobjviewRef,
        }];
    });
    return { ...model, modelviews: [{ id, name: 'Overview', objectviews, relshipviews, showRelshipNames: true }] };
}

export function editableWorldProjection(snapshot: JsonObject): JsonObject {
    const world = record(snapshot.world);
    const worldModel = record(world.worldModel);
    const sourceMetis = readWorldMetis(snapshot);
    const metis = structuredClone({
        ...sourceMetis,
        models: records(sourceMetis.models).map(withOverview),
        metamodels: [...records(sourceMetis.metamodels), ...linkedOperationalMetamodels(snapshot, sourceMetis)].map(withPaletteTypes),
    });
    return {
        ...snapshot,
        workspace: { ...record(snapshot.workspace), activeMetisScope: 'world-model' },
        world: {
            ...world,
            worldModel: { ...worldModel, metis },
        },
        focus: world.focus ?? snapshot.focus,
    };
}

function updateWorldFocus(saved: unknown, current: unknown): JsonObject {
    const focus = record(saved);
    const legacy = record(current);
    const worldModel = { ...record(focus.worldModel) };
    const next: JsonObject = { ...focus, worldModel };
    for (const [field, alias] of [['model', 'focusModel'], ['modelview', 'focusModelview']]) {
        const selected = record(legacy[alias]);
        if (typeof selected.id !== 'string' || !selected.id) continue;
        const reference = { id: selected.id, ...(typeof selected.name === 'string' ? { name: selected.name } : {}) };
        worldModel[field] = { ...record(worldModel[field]), ...reference };
        if (alias in focus) next[alias] = { ...record(focus[alias]), ...reference };
    }
    return next;
}

function preserveModelFields(source: JsonObject, current: JsonObject): JsonObject {
    const collections = Object.entries(current).map(([field, value]) => {
        const previous = source[field];
        if (!Array.isArray(previous) || !Array.isArray(value) ||
            !value.every(entry => isJsonObject(entry) && typeof entry.id === 'string')) return [field, value];
        const byId = new Map(previous.filter(isJsonObject).map(entry => [entry.id, entry]));
        return [field, value.map(entry => preserveModelFields(byId.get(entry.id) ?? {}, entry))];
    });
    return { ...source, ...Object.fromEntries(collections) };
}

/** Preserve the source owners. Change only the model and the model/view focus. */
export function buildWorldCopy(
    metis: unknown, focus: unknown, domain: unknown, documents: unknown, source?: JsonObject,
): JsonObject {
    if (!isJsonObject(metis)) throw new Error('Open or import a World model before saving.');
    const original = source ?? {};
    const world = record(original.world);
    const worldModel = record(world.worldModel ?? original.worldModel);
    const definition = record(world.worldDefinition ?? original.worldDefinition);
    const name = typeof metis.name === 'string' ? metis.name : '';
    const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'model-world';
    const sourceMetis = readWorldMetis(original);
    const borrowed = new Map(linkedOperationalMetamodels(original, sourceMetis)
        .map(metamodel => [metamodel.id, JSON.stringify(withPaletteTypes(metamodel))]));
    const savedMetis = borrowed.size ? {
        ...metis,
        metamodels: records(metis.metamodels)
            .filter(metamodel => borrowed.get(metamodel.id) !== JSON.stringify(metamodel)),
    } : metis;
    const mergedMetis = preserveModelFields(sourceMetis, savedMetis);
    const sameMetis = (value: unknown) => isJsonObject(value) &&
        (value === sourceMetis || JSON.stringify(value) === JSON.stringify(sourceMetis));
    const finalModel = { ...worldModel, metis: mergedMetis };
    const worldFocus = updateWorldFocus(world.focus ?? original.focus, focus);
    return {
        ...(source ? {} : {
            slug,
            ...(Array.isArray(documents) && documents.length ? { documents } : {}),
        }),
        ...original,
        ...(sameMetis(original.metis) ? { metis: mergedMetis } : {}),
        ...(sameMetis(record(original.worldModel).metis) ? { worldModel: { ...record(original.worldModel), metis: mergedMetis } } : {}),
        ...(original.focus !== undefined ? { focus: updateWorldFocus(original.focus, focus) } : {}),
        world: {
            ...world,
            worldDefinition: source ? definition : { domain: { name: name || 'World', ...record(domain) } },
            worldModel: finalModel,
            focus: worldFocus,
        },
    };
}
