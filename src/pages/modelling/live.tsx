import dynamic from 'next/dynamic';
import Head from 'next/head';
import { useEffect, useRef, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { buildMimrisStateFromWorkspaceSnapshot } from '../../components/utils/workspaceUniverseAdapter';
import { receiveLiveWorldRevision, selectSharedUniverseState, setUniverseFocus } from '../../sharedUniverse';
import { editableWorldProjection, parseWorldFile } from '../../standalone/worldFileFormat';

const Modelling = dynamic(() => import('../../components/Modelling'), { ssr: false });
const workspaceOrigin = process.env.NEXT_PUBLIC_MIMRIS_WORKSPACE_ORIGIN ?? 'https://mimris-ai-workspace.vercel.app';

type View = { id: string; name?: string };
type Model = View & { modelviews?: View[] };
type Connection = 'Connecting' | 'Synced' | 'Offline' | 'Disconnected' | 'Draft unavailable';

export default function LiveWorldPage() {
    const dispatch = useDispatch();
    const { world, compatibility, source } = useSelector(selectSharedUniverseState);
    const [status, setStatus] = useState<Connection>('Connecting');
    const revision = useRef(0);
    const worldId = useRef<string | undefined>(undefined);
    const metis = world.worldModel.metis as { models?: Model[] } | null;
    const models = metis?.models ?? [];
    const focus = world.focus as { focusModel?: View; focusModelview?: View } | null;
    const model = models.find(item => item.id === focus?.focusModel?.id) ?? models[0];
    const views = model?.modelviews ?? [];
    const view = views.find(item => item.id === focus?.focusModelview?.id) ?? views[0];
    const live = compatibility.phDataMetadata?.liveWorldRevision as { revision: number } | undefined;

    useEffect(() => {
        const opener = window.opener as Window | null;
        const session = window.location.hash.slice(1);
        let origin: string;
        try {
            origin = new URL(workspaceOrigin).origin;
        } catch {
            setStatus('Disconnected');
            return;
        }
        if (!opener || !session) {
            setStatus('Disconnected');
            return;
        }

        let lastResponse = Date.now();
        let disconnected = false;
        const poll = () => {
            if (disconnected || opener.closed) {
                setStatus('Disconnected');
                return;
            }
            if (document.visibilityState === 'hidden') return;
            if (Date.now() - lastResponse > 8000) setStatus('Offline');
            opener.postMessage({ type: 'mimris:live-world:read', session, revision: revision.current }, origin);
        };
        const receive = (event: MessageEvent) => {
            const data = event.data;
            if (event.origin !== origin || event.source !== opener || data?.session !== session || disconnected) return;
            if (data.type === 'mimris:live-world:closed') {
                disconnected = true;
                setStatus('Disconnected');
                return;
            }
            if (data.type === 'mimris:live-world:unavailable') {
                lastResponse = Date.now();
                setStatus('Draft unavailable');
                return;
            }
            if (typeof data.worldId !== 'string' || !data.worldId || !Number.isSafeInteger(data.revision) ||
                (worldId.current && data.worldId !== worldId.current)) return;
            if (data.type === 'mimris:live-world:current' && worldId.current && data.revision === revision.current) {
                lastResponse = Date.now();
                setStatus('Synced');
                return;
            }
            if (data.type !== 'mimris:live-world:revision' || data.revision <= revision.current || typeof data.name !== 'string') return;

            try {
                const snapshot = editableWorldProjection(parseWorldFile(JSON.stringify(data.snapshot)));
                const adapted = buildMimrisStateFromWorkspaceSnapshot(snapshot, { sourceName: data.name });
                const world = snapshot.world as { worldModel: { metis: { models?: Model[] } } };
                const models = world.worldModel.metis.models ?? [];
                dispatch(receiveLiveWorldRevision({
                    worldId: data.worldId,
                    revision: data.revision,
                    snapshot: {
                        phData: { metis: { ...adapted.phData.metis, models } },
                        phFocus: models.length ? adapted.phFocus : null,
                        phSource: data.name,
                    },
                }));
                worldId.current = data.worldId;
                revision.current = data.revision;
                lastResponse = Date.now();
                setStatus('Synced');
            } catch {
                lastResponse = Date.now();
                setStatus('Draft unavailable');
            }
        };
        window.addEventListener('message', receive);
        window.addEventListener('focus', poll);
        document.addEventListener('visibilitychange', poll);
        const timer = window.setInterval(poll, 2500);
        poll();
        return () => {
            window.removeEventListener('message', receive);
            window.removeEventListener('focus', poll);
            document.removeEventListener('visibilitychange', poll);
            window.clearInterval(timer);
        };
    }, [dispatch]);

    const selectView = (model: Model, view?: View) => dispatch(setUniverseFocus({
        ...focus,
        focusModel: { id: model.id, name: model.name },
        focusModelview: view ? { id: view.id, name: view.name } : null,
    }));
    return (
        <main className="p-2">
            <Head><title>Live World | Mimris Modeller</title></Head>
            <header className="border rounded p-2 mb-2">
                <h1 className="h5 mb-1">{typeof source === 'string' && live ? source : 'Live World'}</h1>
                <div role="status">{status} · Read only{live && ` · Revision ${live.revision}`}</div>
                {!live && status === 'Disconnected' && <p className="mb-0">Use Open in Modeller from a saved World in AI Workspace.</p>}
                {live && model && <div className="d-flex flex-wrap gap-2 mt-2">
                    <label>Model <select value={model.id} onChange={event => {
                        const next = models.find(item => item.id === event.target.value);
                        if (next) selectView(next, next.modelviews?.[0]);
                    }}>
                        {models.map(item => <option key={item.id} value={item.id}>{item.name || item.id}</option>)}
                    </select></label>
                    {view && <label>Model view <select value={view.id} onChange={event => {
                        selectView(model, views.find(item => item.id === event.target.value));
                    }}>
                        {views.map(item => <option key={item.id} value={item.id}>{item.name || item.id}</option>)}
                    </select></label>}
                </div>}
            </header>
            {live && (model ? <div ref={element => { element?.setAttribute('inert', ''); }}>
                <Modelling />
            </div> : <p>This World has no models.</p>)}
        </main>
    );
}
