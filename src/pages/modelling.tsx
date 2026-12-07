// @ts-nocheck
import React, { useState, useEffect } from "react";
import { useSelector, useDispatch, useStore } from 'react-redux';
import Link from 'next/link';
import { Router, useRouter } from "next/router";
import useLocalStorage from '../hooks/use-local-storage'
import useSessionStorage from '../hooks/use-session-storage'

import Page from '../components/page';
import Layout from '../components/Layout';
import Header from "../components/Header"
import Footer from "../components/Footer"
import Modelling from "../standalone/StandaloneModelling";
import ContextView from "../defs/ContextView"
import Context from "../components/FocusDetails"
import Tasks from '../components/Tasks'
import { NavbarToggler } from "reactstrap";
import GenGojsModel from "../components/GenGojsModel";
import Project from "../components/Project";
import Issues from "../components/Issues";

import { searchGithub } from '../components/githubServices/githubService'
import { ProjectMenuBar } from "../components/loadModelData/ProjectMenuBar";
import { createSnapshotShare } from "../components/utils/focusShare";
import { worldFileSessionId } from '../standalone/worldFileSession';
import { MEMORY_STATE_STORAGE_KEY } from "../components/utils/memoryStateStorage";
import { shouldOpenFreshStartupProject } from "../components/utils/modellingStartup";
import { InitialState } from "../reducers/reducer";
import { loadLegacyUniverseSnapshot, selectMimrisCompatibilityProps, setUniverseFocus, setUniverseUser } from "../sharedUniverse";

const debug = false
const useEfflog = console.log.bind(console, '%c %s', 'background: red; color: white'); // green colored console log
const LAST_FOCUS_MODEL_STORAGE_KEY = 'mimris.modelling.focusModelId';

const Page1 = () => {

  const dispatch = useDispatch();
  const store = useStore();
  const props = useSelector(selectMimrisCompatibilityProps) as any;
  const phFocus = props.phFocus || {};
  const phUser = props.phUser || {};
  const focusProj = phFocus.focusProj || {};
  const focus = phFocus;
  // const [toggleRefresh, setToggleRefresh] = useState(false)
  const [showModal, setShowModal] = useState(false);
  const [showIssueModal, setShowIssueModal] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [focusExpanded, setFocusExpanded] = useState(false);
  const [minimized, setMinimized] = useState(true);
  const [visibleFocusDetails, setVisibleFocusDetails] = useState(false) // show/hide the focus details (right side)
  const [exportTab, setExportTab] = useState(0);

  function dispatchLocalStore(locStore: any) {
    const metis = locStore?.phData?.metis || {}
    const metamodels = Array.isArray(metis.metamodels) ? metis.metamodels.filter((mm: any) => mm) : []
    const models = Array.isArray(metis.models) ? metis.models.filter((m: any) => m) : []
    const phData = locStore?.phData ? { ...locStore.phData, metis: { ...metis, models, metamodels } } : locStore?.phData
    const storedFocus = locStore?.phFocus || {}
    const storedFocusModelId = typeof window !== 'undefined' ? window.sessionStorage.getItem(LAST_FOCUS_MODEL_STORAGE_KEY) : null
    const requestedFocusModelId = storedFocusModelId || storedFocus?.focusModel?.id || focus.focusModel?.id
    const focusModel = models.find(m => m.id === requestedFocusModelId) || models[0]
    const modelviews = Array.isArray(focusModel?.modelviews) ? focusModel.modelviews.filter((mv: any) => mv) : []
    const requestedFocusModelviewId =
      (focusModel?.id === storedFocus?.focusModel?.id && storedFocus?.focusModelview?.id)
      || (focusModel?.id === focus.focusModel?.id && focus.focusModelview?.id)
    const hasRenderableModelviewContent = (modelview: any) => {
      const objectviews = Array.isArray(modelview?.objectviews) ? modelview.objectviews.filter(Boolean) : []
      const relshipviews = Array.isArray(modelview?.relshipviews) ? modelview.relshipviews.filter(Boolean) : []
      return objectviews.length > 0 || relshipviews.length > 0
    }
    const requestedFocusModelview = modelviews.find((mv: any) => mv.id === requestedFocusModelviewId) || null
    const focusModelview = (
      requestedFocusModelview && hasRenderableModelviewContent(requestedFocusModelview)
    )
      ? requestedFocusModelview
      : modelviews.find(hasRenderableModelviewContent) || requestedFocusModelview || modelviews[0] || null
    const phFocus = {
      ...storedFocus,
      focusModel: focusModel || null,
      focusModelview: focusModelview,
    }
    dispatch(loadLegacyUniverseSnapshot({
      phData,
      phFocus,
      phSource: locStore.phSource,
      phUser: locStore.phUser,
    }))
  }

  const { query, isReady } = useRouter(); // example: http://localhost:3000/modelling?repo=Kavca/kavca-akm-models&path=models&file=AKM-IRTV-Startup.json

  if (debug) console.log('51 modelling', props) //(props.phList) && props.phList);
  const [mount, setMount] = useState(false)
  const [isReloading, setIsReloading] = useState(false);
  // const [visible, setVisible] = useState(false)
  const [refresh, setRefresh] = useState(true);
  const [params, setParams] = useState(null);
  // const [data, setData] = useState(null);
  const [refreshContext, setRefreshContext] = useState(true);
  // const [render, setRender] = useState(false);
  const [visibleTasks, setVisibleTasks] = useState(true)
  const [memorySessionState, setMemorySessionState] = useSessionStorage('memorystate', []); //props);
  const [memoryLocState, setMemoryLocState] = useLocalStorage('memorystate', []); //props);
  // const [focus, setFocus] = useState(props.phFocus)
  const [memoryAkmmUser, setMemoryAkmmUser] = useSessionStorage('akmmUser', ''); //props);
  // const [memoryAkmmUser, setMemoryAkmmUser] = useLocalStorage('akmmUser', ''); //props);
  const [visibleContext, setVisibleContext] = useState(false);
  const getPersistedState = () => {
    const state = selectMimrisCompatibilityProps(store.getState() as any) as any;
    return {
      phData: state.phData,
      phFocus: state.phFocus,
      phUser: state.phUser,
      phSource: state.phSource,
    };
  }

  const readStoredMemoryState = (storage: Storage | undefined) => {
    if (!storage) return null;
    try {
      const raw = storage.getItem(MEMORY_STATE_STORAGE_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (error) {
      console.warn('Unable to read stored modelling state', error);
      return null;
    }
  }

  const countRenderableModelviewItems = (state: any) => {
    const models = state?.phData?.metis?.models;
    if (!Array.isArray(models)) return 0;
    return models.reduce((count: number, model: any) => {
      const modelviews = Array.isArray(model?.modelviews) ? model.modelviews : [];
      return count + modelviews.reduce((viewCount: number, modelview: any) => {
        const objectviews = Array.isArray(modelview?.objectviews) ? modelview.objectviews.filter(Boolean) : [];
        const relshipviews = Array.isArray(modelview?.relshipviews) ? modelview.relshipviews.filter(Boolean) : [];
        return viewCount + objectviews.length + relshipviews.length;
      }, 0);
    }, 0);
  }

  const getRecoverableState = (...states: any[]) => {
    let bestState = null;
    let bestScore = -1;
    const considerState = (state: any) => {
      if (!state?.phData?.metis) return;
      const score = countRenderableModelviewItems(state);
      if (score > bestScore) {
        bestState = state;
        bestScore = score;
      }
    };
    for (const state of states) {
      considerState(state);
      if (Array.isArray(state)) {
        state.forEach(considerState);
      }
    }
    return bestState;
  }

  useEffect(() => {
    if (!isReady || worldFileSessionId(getPersistedState())) return;
    if (debug) useEfflog('71 modelling useEffect 0 [] ');
    const navigationType = typeof window !== 'undefined'
      ? window.performance?.getEntriesByType?.('navigation')?.[0]?.type || 'navigate'
      : 'navigate';
    if (shouldOpenFreshStartupProject(query, navigationType)) {
      try {
        window.sessionStorage.removeItem(MEMORY_STATE_STORAGE_KEY);
        window.sessionStorage.removeItem(LAST_FOCUS_MODEL_STORAGE_KEY);
      } catch (_) { }
      dispatch(loadLegacyUniverseSnapshot(JSON.parse(JSON.stringify(InitialState))));
      return;
    }
    const handleReload = () => {
      const storedSessionState = typeof window !== 'undefined' ? readStoredMemoryState(window.sessionStorage) : null;
      let locStore = getRecoverableState(storedSessionState, memorySessionState);
      if (debug) console.log('81 modelling page reloaded', memorySessionState);
      if (debug) console.log('79modelling 1 ', locStore);
      if (locStore && locStore.phData) {
        const data = locStore;
        if (debug) console.log('87 modelling ', data);
        dispatchLocalStore(data);
        return;
      } else {
        if (debug) console.log('92 modelling page not reloaded', memorySessionState[0]);
        if (window.confirm("No recovery model.  \n\n  Click 'OK' to recover or 'Cancel' to open initial project.")) {
          if (focusProj.file === 'AKM-INIT-Startup_PR.json') {
            if (!isReloading) {
              setIsReloading(true);
              window.location.reload();
            }
            const timer = setTimeout(() => {
              setRefresh(!refresh);
            }, 100);
            return () => clearTimeout(timer);
          }
        }
      }
    };
    const storedSessionState = typeof window !== 'undefined' ? readStoredMemoryState(window.sessionStorage) : null;
    const hasRecoverableState = Boolean(getRecoverableState(storedSessionState, memorySessionState));
    if (hasRecoverableState) handleReload();
    let org = query.org;
  }, [isReady])


  let org = query.org;
  let repo = query.repo;
  let path = query.path;
  let branch = query.branch;
  let file = query.file;
  let model = query.model;
  let modelview = query.modelview;

  useEffect(() => {
    if (debug) console.log('118 modelling useEffect 1', query)
    // let data = {}
    const getQuery = async () => {
      let focusProj = null;
      try {
        if (Object.keys(query).length !== 0) {
          if (debug) console.log('120 modelling query', query, query)
          org = focusProj.org;
          repo = focusProj.repo;
          path = focusProj.path;
          branch = focusProj.branch;
          file = focusProj.file;
          model = focusProj.model;
          modelview = focusProj.modelview;

          if (debug) console.log('132 modelling query', org, repo, path, branch, file, model, modelview)
          const res = await searchGithub(org + '/' + repo, path, file, branch, 'file')
          const githubData = await res?.data
          const sha = await res?.data.sha
          if (debug) console.log('145 modelling githubData:', githubData, sha)
          dispatch(loadLegacyUniverseSnapshot(githubData))
          const timer = setTimeout(() => {
            setRefresh(!refresh);
          }, 200);
          const githubModels = Array.isArray(githubData?.phData?.metis?.models) ? githubData.phData.metis.models.filter(Boolean) : []
          let curmodel = githubModels.find(m => m.id === model)
          if (!curmodel) curmodel = githubModels.find(m => m.name === model)
          if (debug) console.log('83 model curmodel', curmodel?.modelviews, modelview)
          const githubModelviews = Array.isArray(curmodel?.modelviews) ? curmodel.modelviews.filter(Boolean) : []
          let curmodelview = githubModelviews.find(v => v.id === modelview)
          if (!curmodelview) curmodelview = githubModelviews.find(v => v.name === modelview)
          const data = (params) && {
            phFocus: {
              ...phFocus,
              focusProj: focusProj,
              focusModel: params.focusModel,
              focusModelview: params.focusModelview,
              focusObject: params.focusObject,
              focusObjectview: params.focusObjectview,
              focusRole: params.focusRole,
              focusTask: params.focusTask,
            },
          };
          if (data?.phFocus) dispatch(setUniverseFocus(data.phFocus))
        } else {
          org = focusProj.org;
          repo = focusProj.repo;
          path = focusProj.path;
          branch = focusProj.branch;
          file = focusProj.file;
          model = focusProj.model;
          modelview = focusProj.modelview;
        }
      } catch (error) {
        if (debug) console.log('174 modelling query error ', error);
      }
    }
    // setVisibleFocusDetails(true)
    if (debug) console.log('178 modelling useEffect 1', query, org, props)
    const timer = setTimeout(() => {
      getQuery()
    }, 1000);
    if (debug) console.log('172 modelling useEffect 1', query, org, props)
    setMount(true)
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    const fetchUsername = async () => {
      try {
        const response = await fetch('/api/user');
        const data = await response.json();
        data.username = data.username.charAt(0).toUpperCase() + data.username.slice(1);
        console.log('Current Username:', data.username);
        dispatch(setUniverseUser({ focusUser: { name: data.username } }))
      } catch (error) {
        console.error('Error fetching username:', error);
      }
    };

    fetchUsername();
  }, []);

  useEffect(() => {
    const locProps = getPersistedState()
    if (!worldFileSessionId(locProps)) setMemorySessionState(locProps)
  }, [props.phSource])
  

  {/* <Link className="video p-2 m-2 text-primary me-5" href="/videos"> Video </Link> */ }
  const contextDiv = ( //focusExpanded  &&  // the top context area (green)
    <div className="" style={{ backgroundColor: "#bdd" }}>
      {/* <SelectContext className='ContextModal' buttonLabel={<i className="fas fa-edit fa-lg text-primary" style={{ backgroundColor: "#dcc" }}></i>} phData={props.phData} phFocus={props.phFocus} /> */}
      <ContextView ph={props}
        showModal={showModal}
        setShowModal={setShowModal}
        showIssueModal={showIssueModal} setShowIssueModal={setShowIssueModal}
      />
    </div>
  )

  const handleExternalLinkClick = async () => {
    const shareWindow = window.open('', "_blank");
    try {
      const snapshot = getPersistedState();
      const url = await createSnapshotShare(snapshot, window.location.origin);
      if (shareWindow) {
        shareWindow.location.href = url;
      } else {
        window.open(url, "_blank");
      }
    } catch (error) {
      console.error('Unable to open snapshot share:', error);
      if (shareWindow) shareWindow.close();
      alert('Unable to create share link.');
    }
  };

  const modellingDiv = (mount)
    ?
    <div>
      <Layout user={phUser?.focusUser}>
        <div id="index">
          <div className="wrapper">
            {/* <div className="header" >
              <Header title={props.phUser?.focusUser.name} /> 
            </div> */}
            <ProjectMenuBar {...props}
              dispatch={dispatch}
              expanded={expanded} setExpanded={setExpanded}
              focusExpanded={focusExpanded} setFocusExpanded={setFocusExpanded}
              refresh={refresh} setRefresh={setRefresh}
              visibleFocusDetails={visibleFocusDetails}
              setVisibleFocusDetails={setVisibleFocusDetails}
              exportTab={exportTab} setExportTab={setExportTab}
            />
            <div className="context-bar  pt-0"
              style={{ backgroundColor: "#b0cfcf" }}>
              {focusExpanded &&
                <div className="d-flex justify-content-start align-items-center" style={{ backgroundColor: "#fffffd" }}>
                  <div className="issuesarea" >
                    <Issues {...props}
                      showModal={showModal} setShowModal={setShowModal}
                      showIssueModal={showIssueModal} setShowIssueModal={setShowIssueModal}
                      minimized={minimized} setMinimized={setMinimized}
                      expanded={expanded}
                    />
                  </div>
                  <div className="contextarea">
                    {contextDiv}
                  </div>
                  {/* <div className="tasksarea mr-1 bg-transparent" style={{ backgroundColor: "#ffe", borderRadius: "5px 5px 5px 5px" }}>
                    <Tasks taskFocusModel={undefined} asPage={false} visible={false} props={props} />
                  </div> */}
                </div>
              }
            </div>
            <div className="workplace d-flex" style={{ backgroundColor: "#b0cfcf", zIndex: 1 }}>
              <button
                onClick={() => handleExternalLinkClick()}
                style={{
                  position: "absolute",
                  marginRight: "9px",
                  marginTop: "8px",
                  right: "0",
                  top: "",
                  color: "lightgray",
                  background: "none",
                  border: "none",
                  cursor: "pointer"
                }}
              >
                <i className="fas fa-external-link-alt" aria-hidden="true"></i>
              </button>
              <div className="workarea p-1 w-100" style={{ backgroundColor: "#bcc" }}>
                <Modelling {...props}
                  visibleFocusDetails={visibleFocusDetails}
                  setVisibleFocusDetails={setVisibleFocusDetails}
                  exportTab={exportTab}
                />
                {/* <Modelling toggleRefresh={toggleRefresh} /> */}
              </div>
            </div>
            <div className="footer me-4 w-100">
              <Footer {...props} />
            </div>
          </div>
        </div>
      </Layout>
    </div>
    : <>No model loaded</>

  return (
    <>
      {/* {modellingDiv} */}
      {refresh ? <> {modellingDiv} </> : <>{modellingDiv}</>}
      <style jsx>{`
  //  .wp {
  //    display: grid;
  //    height: 101%;
  //    min-height: 101%;
  //    grid-gap: 0px;
  //    grid-template-areas:
  //    "header "
  //    "issuesarea workplace tasksarea"
  //    "footer";
  //  }
  //  .workplace {
  //    grid-area: workplace;
  //    display: grid ;
  //    grid-template-columns: auto 1fr;
  //    grid-template-areas:
  //    "contextarea"
  //    "workarea ";
  //  }

  //  .contextarea {
  //    background-color: #e8e8e8;
  //  }
  //   .issuesarea {
  //     grid-area: issuesarea;
  //     padding: 0px;
  //     margin-right: 0px;
  //     padding-right: 3px;
  //     border: 2px;
  //     border-radius: 5px 5px 5px 5px;
  //     border-width: 2px;
  //     background-color: #ffe;
  //   }
  //  .tasksarea {
  //    grid-area: tasksarea;
  //    padding: 0px;
  //    margin-right: 0px;
  //    padding-right: 3px;
  //    border: 2px;
  //    border-radius: 5px 5px 5px 5px;
  //    border-width: 2px;
  //    background-color: #ffe;
  //  }
  //  .workarea {
  //    grid-area: workarea;
  //    border-radius: 5px 5px 0px 0px;
  //    grid-template-columns: auto;
  //    grid-template-areas:
  //    "workpad";
  //  }
  //    .workpad {
  //      grid-area: workpad;
  //      display: grid;
  //      border-radius: 5px 5px 0px 0px;      
  //    }
  //  p {
  //    color: white;
  //  }
  `}</style>
    </>)
}
export default Page(Page1);
