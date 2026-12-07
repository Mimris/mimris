import { useLayoutEffect, type Dispatch, type SetStateAction } from 'react';
import { useStore } from 'react-redux';
import { bindWorldFileEditor } from './worldFileSession';
import LoadFile from '../components/loadModelData/LoadFile';
import LoadJsonFile from '../components/loadModelData/LoadJsonFile';

export interface StandaloneFileControlProps {
    ph: any;
    refresh: boolean;
    setRefresh: Dispatch<SetStateAction<boolean>>;
    flushPendingEdits: () => void;
}
export const StandaloneFileControls = ({ ph, refresh, setRefresh, flushPendingEdits }: StandaloneFileControlProps) => {
    const store = useStore();
    useLayoutEffect(() => bindWorldFileEditor(store, flushPendingEdits), [store, flushPendingEdits]);
    if (typeof window === 'undefined') return null;
    return <>
        <span className="btn bg-success me-1 d-flex justify-content-center align-items-center"
            data-bs-toggle="tooltip" data-bs-placement="top" title="Load downloaded Schema from OSDU (Jsonfiles)">
            <LoadJsonFile buttonLabel="OSDU Import" className="ContextModal" ph={ph} refresh={refresh} setRefresh={setRefresh} />
        </span>
        <span data-bs-toggle="tooltip" data-bs-placement="top" title="Open or save a World file"
            style={{ whiteSpace: 'nowrap', marginRight: '6px' }}>
            <LoadFile buttonLabel="" className="ContextModal" ph={ph} refresh={refresh} setRefresh={setRefresh} />
        </span>
    </>;
};
