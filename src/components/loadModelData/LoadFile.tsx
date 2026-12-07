import { useMemo, useRef, useState, type ChangeEvent } from 'react';
import { Button, Modal, ModalBody, ModalFooter, ModalHeader } from 'reactstrap';
import { useDispatch, useSelector, useStore } from 'react-redux';
import { createStandaloneFileCommands } from '../../standalone/fileCommands';
import { selectMimrisCompatibilityProps, type LegacyUniverseRoot } from '../../sharedUniverse';

interface LoadFileProps {
    buttonLabel?: string;
    className?: string;
    legacyOnly?: boolean;
    ph?: unknown;
    refresh?: boolean;
    setRefresh?: (value: boolean) => void;
}

export default function LoadFile({ buttonLabel, className, legacyOnly = false }: LoadFileProps) {
    const [open, setOpen] = useState(false);
    const [reading, setReading] = useState(false);
    const [status, setStatus] = useState('');
    const [error, setError] = useState('');
    const worldInput = useRef<HTMLInputElement>(null);
    const dispatch = useDispatch();
    const store = useStore();
    const { phSource } = useSelector(selectMimrisCompatibilityProps);
    const files = useMemo(() => createStandaloneFileCommands({
        getState: () => selectMimrisCompatibilityProps(store.getState() as LegacyUniverseRoot),
        dispatch: action => dispatch(action),
    }, store), [store, dispatch]);

    function toggle() {
        if (reading) return;
        setStatus('');
        setError('');
        setOpen(value => !value);
    }

    async function read(event: ChangeEvent<HTMLInputElement>, kind: 'world' | 'model' | 'metamodel') {
        const file = event.currentTarget.files?.[0];
        event.currentTarget.value = '';
        if (!file) return;
        setReading(true);
        setError('');
        setStatus('');
        try {
            if (kind === 'world') await files.openWorld(file);
            else await files.importFile(file, kind);
            setOpen(false);
        } catch (problem) {
            setError(problem instanceof Error ? problem.message : 'The selected file could not be opened.');
        } finally {
            setReading(false);
        }
    }

    function save() {
        setError('');
        setStatus('');
        try {
            const filename = files.saveWorldCopy();
            setStatus(`Download started for ${filename}.`);
        } catch (problem) {
            setError(problem instanceof Error ? problem.message : 'The World copy could not be saved.');
        }
    }

    const source = typeof phSource === 'string' ? phSource : '';
    const importFields = <>
        <label className="d-grid mt-2 gap-1">
            Project, model, or modelview
            <input type="file" accept=".json,application/json" disabled={reading}
                onChange={event => void read(event, 'model')} />
        </label>
        <label className="d-grid mt-2 gap-1">
            Metamodel
            <input type="file" accept=".json,application/json" disabled={reading}
                onChange={event => void read(event, 'metamodel')} />
        </label>
    </>;
    return <>
        <button type="button" className="btn bg-secondary text-white py-1 pe-1" onClick={toggle}>
            {buttonLabel || (legacyOnly ? 'Import Older Files' : 'File')} <i className="fa fa-file-import fa-lg me-1" aria-hidden="true" />
            {!legacyOnly && <i className="fa fa-file-export fa-lg ms-1" aria-hidden="true" />}
        </button>
        <Modal isOpen={open} toggle={toggle} className={className}>
            <ModalHeader toggle={toggle}>{legacyOnly ? 'Import Older Files' : 'File'}</ModalHeader>
            <ModalBody>
                {source && <p>Current source <strong>{source}</strong></p>}
                {!legacyOnly && <div className="d-flex flex-wrap gap-2">
                    <Button color="primary" disabled={reading} onClick={() => worldInput.current?.click()}>
                        Open World File…
                    </Button>
                    <input type="file" accept=".json,application/json" hidden ref={worldInput}
                        aria-label="World file" onChange={event => void read(event, 'world')} />
                    <Button outline color="primary" disabled={reading} onClick={save}>Save World as File…</Button>
                </div>}
                {reading && <p className="mt-2 mb-0" role="status">Reading file…</p>}
                {status && <p className="mt-2 mb-0" role="status">{status}</p>}
                {error && <p className="mt-2 mb-0 text-danger" role="alert">{error}</p>}
                {legacyOnly ? importFields : <details className="mt-3">
                    <summary>Import older files</summary>
                    {importFields}
                </details>}
            </ModalBody>
            <ModalFooter><Button color="secondary" disabled={reading} onClick={toggle}>Done</Button></ModalFooter>
        </Modal>
    </>;
}
