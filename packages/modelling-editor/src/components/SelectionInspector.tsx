// @ts-nocheck
'use client';
/* Copyright (C) 1998-2020 by Northwoods Software Corporation. All Rights Reserved. */
import * as React from 'react';
import toHex from 'colornames';
import printf from 'printf';
import { InspectorRow } from './InspectorRow.js';

export interface SelectionInspectorProps {
  myMetis: any;
  selectedData: any;
  context: any;
  activeTab: "0";
  showObjectType?: boolean;
  onInputChange: (props: any, value: string, isBlur: boolean) => void;
}

/** Runtime capabilities supplied by the editor host; no store or application imports. */
export interface SelectionInspectorServices {
  isAppearanceField: (view: any, field: string) => boolean;
  runtime: { cxProperty: new (id: string, name: string, description: string) => any };
  common: { getNameList: (...args: any[]) => any; isPropIncluded: (...args: any[]) => boolean };
  templates: {
    getGroupTemplateNames: () => any; getLinkTemplateNames: () => any;
    getNodeTemplateNames: () => any; getFigureNames: () => any; getFigure2Names: () => any;
  };
  utilities: { createGuid: () => string; isNumeric: (value: any) => boolean };
  constants: { gojs: Record<string, any>; types: Record<string, any> };
}

/** Create once per host adapter, outside render, to retain React component identity. */
export function createSelectionInspector(services: SelectionInspectorServices): React.ComponentType<SelectionInspectorProps> {
  const { runtime: akm, common: uic, templates: uit, utilities: utils, constants, isAppearanceField } = services;
const debug = false;

const arrowheads = ['None',
  'Standard', 'Backward',
  'OpenTriangle', 'Triangle',
  'BackwardOpenTriangle', 'BackwardTriangle',
  'Diamond', 'StretchedDiamond',
  'Fork', 'BackwardFork',
  'LineFork', 'BackwardLineFork',
  'Circle', 'Block'];

const colornames = [
  'lightsalmon', '#87CEFE', 'turquoise', '#FFD701',
  'black', 'white',
  'red', 'darkred', 'pink',
  'green', 'palegreen', 'lightgreen', 'darkgreen', 'seagreen',
  'blue', 'lightblue', 'darkblue', 'skyblue',
  'grey', 'lightgrey', 'darkgrey',
  'yellow', 'lightyellow', 'yellowgreen', 'orange',
  'brown', 'purple',
  'violet',
  'transparent'
];
const strokewidths = ['1', '2', '3', '4', '5'];

const routings = ['Normal', 'Orthogonal', 'AvoidsNodes', 'OrthogonalAvoidsNodes'];

const curves = ['None', 'Bezier', 'JumpOver', 'JumpGap'];

const useTabs = true;

const booleanAsCheckbox = true;



function ObjectTypePropertiesEditor({ objecttype, metamodel, myMetis }) {
  const getRows = () => {
    const props = objecttype?.getProperties?.(false) || objecttype?.properties || [];
    return (Array.isArray(props) ? props : [])
      .filter(p => {
        if (!p || !p.id || p.markedAsDeleted) return false;
        // Only include properties that are registered in the metamodel flat list.
        // This excludes ghost entries (system-field artifacts) that were bulk-copied
        // from stored jsnObjectType fields but never went through addProperty().
        const inMetamodel = metamodel?.findProperty?.(p.id);
        const inMetis = myMetis?.findProperty?.(p.id);
        return !!(inMetamodel || inMetis);
      })
      .map(p => ({
        id: p.id,
        name: p.name || '',
        description: p.description || '',
        datatypeRef: p.datatypeRef || p.datatype?.id || '',
      }));
  };
  const [rows, setRows] = React.useState(getRows);

  const datatypes = React.useMemo(() => {
    const dts = metamodel?.getDatatypes?.() || myMetis?.getDatatypes?.() || [];
    return (Array.isArray(dts) ? dts : []).filter(dt => !dt.markedAsDeleted);
  }, [metamodel, myMetis]);

  const syncToLive = (newRows) => {
    if (!objecttype) return;
    if (!objecttype.properties) objecttype.properties = [];
    const updated = newRows.map(row => {
      let prop = objecttype.properties.find(p => p.id === row.id);
      if (!prop) {
        prop = new akm.cxProperty(row.id, row.name, row.description);
      }
      prop.name = row.name;
      prop.description = row.description;
      const dt = datatypes.find(d => d.id === row.datatypeRef);
      if (dt) { prop.datatype = dt; prop.datatypeRef = dt.id; }
      else { prop.datatypeRef = row.datatypeRef || ''; }
      return prop;
    });
    objecttype.properties = updated;
    // Ensure new props appear in both metamodel and myMetis flat properties lists
    // so they pass the findProperty filter in getRows()
    if (metamodel && Array.isArray(metamodel.properties)) {
      updated.forEach(p => {
        if (!metamodel.properties.find(mp => mp.id === p.id)) {
          metamodel.properties.push(p);
        }
      });
    }
    if (myMetis && Array.isArray(myMetis.properties)) {
      updated.forEach(p => {
        if (!myMetis.properties.find(mp => mp.id === p.id)) {
          myMetis.properties.push(p);
        }
      });
    }
  };

  const handleChange = (id, field, value) => {
    const newRows = rows.map(r => r.id === id ? { ...r, [field]: value } : r);
    setRows(newRows);
    syncToLive(newRows);
  };

  const handleAdd = () => {
    const newId = utils.createGuid();
    const defaultDtRef = datatypes.length > 0 ? datatypes[0].id : '';
    const newRow = { id: newId, name: 'New Property', description: '', datatypeRef: defaultDtRef };
    const newRows = [...rows, newRow];
    setRows(newRows);
    syncToLive(newRows);
  };

  const handleDelete = (id) => {
    const newRows = rows.filter(r => r.id !== id);
    setRows(newRows);
    // Mark as deleted in live array (keeps it for serialisation diff if needed)
    if (objecttype?.properties) {
      const liveProps = objecttype.properties;
      objecttype.properties = liveProps.filter(p => p.id !== id);
      const deleted = liveProps.find(p => p.id === id);
      if (deleted) deleted.markedAsDeleted = true;
    }
  };

  return (
    <div style={{ padding: '6px 4px 2px 4px' }}>
      <div style={{ display: 'flex', alignItems: 'center', marginBottom: '4px' }}>
        <strong style={{ marginRight: '8px' }}>Properties</strong>
        <button
          type="button"
          className="btn btn-sm btn-outline-secondary"
          style={{ padding: '0 8px', lineHeight: '1.4' }}
          onClick={handleAdd}
        >+ Add</button>
      </div>
      <table className="table table-sm table-bordered mb-0" style={{ fontSize: '0.82em' }}>
        <thead className="thead-light">
          <tr>
            <th style={{ width: '30%' }}>Name</th>
            <th style={{ width: '35%' }}>Description</th>
            <th style={{ width: '25%' }}>Datatype</th>
            <th style={{ width: '10%' }}></th>
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 && (
            <tr><td colSpan={4} className="text-muted text-center" style={{ padding: '4px' }}>No properties defined</td></tr>
          )}
          {rows.map(row => (
            <tr key={row.id}>
              <td style={{ padding: '2px 4px' }}>
                <input
                  className="form-control form-control-sm"
                  style={{ padding: '1px 4px', height: 'auto' }}
                  value={row.name}
                  onChange={e => handleChange(row.id, 'name', e.target.value)}
                />
              </td>
              <td style={{ padding: '2px 4px' }}>
                <input
                  className="form-control form-control-sm"
                  style={{ padding: '1px 4px', height: 'auto' }}
                  value={row.description}
                  onChange={e => handleChange(row.id, 'description', e.target.value)}
                />
              </td>
              <td style={{ padding: '2px 4px' }}>
                <select
                  className="form-control form-control-sm"
                  style={{ padding: '1px 4px', height: 'auto' }}
                  value={row.datatypeRef}
                  onChange={e => handleChange(row.id, 'datatypeRef', e.target.value)}
                >
                  <option value="">– none –</option>
                  {datatypes.map(dt => (
                    <option key={dt.id} value={dt.id}>{dt.name}</option>
                  ))}
                </select>
              </td>
              <td style={{ padding: '2px 4px', textAlign: 'center' }}>
                <button
                  type="button"
                  className="btn btn-sm btn-outline-danger"
                  style={{ padding: '0 6px', lineHeight: '1.4' }}
                  onClick={() => handleDelete(row.id)}
                >✕</button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

class SelectionInspector extends React.PureComponent<SelectionInspectorProps, {}> {
  /**
   * Render the object data, passing down property keys and values.
   */
  private renderObjectDetails() {
    const context1 = this.props.context;
    const what = context1.what;
    if (what === 'editObject' && this.props.showObjectType) {
      const { object, objecttype } = context1.myContext;
      const type = objecttype ?? object?.type;
      const fields = [
        { id: 'typeId', value: type?.id ?? object?.typeRef, type: 'text', description: 'Object type identifier' },
        { id: 'typeName', value: type?.name ?? object?.typeName, type: 'text', description: 'Object type name' },
        { id: 'typeDescription', value: type?.description ?? object?.typeDescription, type: 'textarea', description: 'Object type description' },
      ];
      return fields.map(field => (
        <InspectorRow
          key={field.id}
          {...field}
          value={field.value ?? ''}
          disabled
        />
      ));
    }
    let dets = [];
    if (what === 'editObject' || what === 'editRelationship') {
      // Edit object
      return this.renderObjectDetails1(dets);
    } else {
      // Edit object view
      return this.renderObjectDetails2(dets);
    }
  }

  private renderObjectDetails1(dets) {  // Handle objects and relationships
    let row = null;
    let namelist = "";
    const activeTab = this.props.activeTab;
    if (debug) console.log('62 SelectionInspector: myMetis', this.props);
    const context1 = this.props.context;
    const myMetis = this.props.myMetis as any;
    const modalContext = context1.myContext;
    const myMetamodel: any = modalContext.metamodel;
    const myModel: any = modalContext.model;
    const myModelview: any = modalContext.modelview;
    let myObject: any = modalContext.object;
    let myObjectType: any = modalContext.objecttype;
    let mySupertypes: any[] = modalContext.supertypes;
    let myRelationship: any = modalContext.relship;
    let myRelationshipType: any = modalContext.relshiptype;
    const findRelationshipType = (id: string) =>
      (id && (myMetis?.findRelationshipType?.(id) || myMetamodel?.findRelationshipType?.(id))) || null;
    const findRelationshipTypeByName = (name: string) =>
      (name && (myMetis?.findRelationshipTypeByName?.(name) || myMetamodel?.findRelationshipTypeByName?.(name))) || null;
    const resolveRelationshipType = (relship?: any, relData?: any) => {
      const candidateTypes = [
        myRelationshipType,
        relship?.type,
        relData?.relshiptype,
        relData?.reltype,
        relData?.relship?.type,
        relData?.relshipview?.relship?.type,
      ];
      for (let i = 0; i < candidateTypes.length; i++) {
        const candidate = candidateTypes[i];
        if (candidate?.id) {
          return findRelationshipType(candidate.id) || candidate;
        }
      }
      const candidateIds = [
        relship?.typeRef,
        relData?.reltypeRef,
        relData?.relshiptype?.id,
        relData?.reltype?.id,
        relData?.relship?.typeRef,
        relData?.relshipview?.relship?.typeRef,
      ];
      for (let i = 0; i < candidateIds.length; i++) {
        const reltype = findRelationshipType(candidateIds[i]);
        if (reltype) return reltype;
      }
      const candidateNames = [
        relship?.typeName,
        relData?.typeName,
        relData?.typename,
        relData?.relship?.typeName,
        relData?.relshipview?.relship?.typeName,
      ];
      for (let i = 0; i < candidateNames.length; i++) {
        const reltype = findRelationshipTypeByName(candidateNames[i]);
        if (reltype) return reltype;
      }
      return null;
    };
    if (myRelationship && !myRelationshipType) {
      myRelationshipType = resolveRelationshipType(myRelationship, this.props.selectedData) as any;
    }
    if (myObjectType?.name === constants.types.AKM_ENTITY_TYPE) {
      myObjectType.properties = [];
    }
    const allowsMetamodeling = myModel?.includeSystemtypes;
    let k =0;
    let readOnly = false;
    myMetis.submodels = [];
    myMetis.submetamodels = [];
    if (debug) console.log('64 SelectionInspector: myMetis', myMetis);
    if (debug) console.log('66 activeTab', activeTab);
    let selObj = this.props.selectedData; // node
    let category = selObj?.category;
    const isSwimlane = category === 'Pool' || category === 'Lane' || category === 'Lane_w_handles';
    // If category is missing/non-object but we have object refs, treat as object to show form fields
    if (category !== constants.gojs.C_OBJECT && category !== constants.gojs.C_RELATIONSHIP) {
      if (selObj?.object || selObj?.objectview || selObj?.isGroup || selObj?.viewkind === 'Container') {
        category = constants.gojs.C_OBJECT;
      }
    }
    if (selObj?.type === 'GraphLinksModel') {
      return;
    }
    if (!myObjectType) {
      myObjectType = myMetis.findObjectType(selObj?.objtypeRef) as any;
    }
    if (!myRelationshipType) {
      myRelationshipType = resolveRelationshipType(myRelationship, selObj) as any;
    }
    let inst: any | any;
    let inst1: any | any;
    let type: any | any;
    let type1: any | any;
    let currentType: any | any;
    let chosenInst: any | any;
    let properties: any[];
    let chosenType: any | any;
    let item: any | any;
    let description = "";
    let typename = "";
    let typedescription = "";
    switch (category) {
      case constants.gojs.C_OBJECT:
        inst1 = myObject || (selObj?.object as any);
        if (inst1)
          inst = inst1;
        type = myObjectType || (inst1?.type as any);
        break;
      case constants.gojs.C_RELATIONSHIP:
        let relship = myRelationship || selObj?.relship || selObj?.relshipview?.relship;
        let reltype = resolveRelationshipType(relship, selObj) as any;
        if (relship && reltype && !relship.type) {
          relship.setType(reltype);
        }
        inst = relship;
        inst1 = inst;
        type = reltype;
        type1 = type;
        break;
    }
    if (inst && myModel && inst.parentModelRef && inst.parentModelRef !== myModel.id) {
      // readOnly = true;
    }
    // Set chosenType
    let includeInherited = false;
    let includeConnected = false;
    let context = {
      myMetis: myMetis,
      includeConnected: false,
      includeInherited: false,
    }
    let tabIndex = 0;
    {
      let inheritedTypes = [];
      if (category === constants.gojs.C_OBJECT) {
        namelist = uic.getNameList(inst, context, true);
        if (type?.name === 'Method') {
          chosenType =  myObjectType as any;
          currentType = chosenType;
        } else {
          currentType = myObjectType as any;
          chosenType = currentType;
          chosenInst = inst;
          typename = currentType?.name;
          typedescription = currentType?.description;
          if (useTabs && context1?.what === 'editObject') {
            inheritedTypes = mySupertypes;
            if (inheritedTypes?.length > 0) {
              context.includeInherited = true;
            }
            let connectedObjects: any[] = [];
            try {
              connectedObjects = inst?.getConnectedObjects2(myMetis);
            } catch {}
            if (connectedObjects?.length > 0) {
              context.includeConnected = true;
            }
          }

          namelist = uic.getNameList(inst, context, true);
          typename = namelist[activeTab];
          if (typename === 'Details') {
            typename = currentType?.name;
          }
          if (namelist.length > 1 && typename !== 'Element' /* && typename !== 'Details'*/) {
            for (let i = 0; i < mySupertypes?.length; i++) {
              const tname = mySupertypes[i]?.name;
              if (tname === typename) {
                type = inheritedTypes[i];
                chosenType = type as any;
              }
            }
          }
        }
      } else if (category === constants.gojs.C_RELATIONSHIP) {
        currentType = type as any;
        if (!currentType) {
          return dets;
        }
        chosenType = currentType;
        chosenInst = inst1;
        typename = currentType?.name;
        typedescription = currentType?.description;
        if (useTabs && context1.what === 'editRelationship') {
          let inheritedTypes = inst1?.getInheritedTypes() || [];
          inheritedTypes.push(currentType);
          inheritedTypes = [...new Set(inheritedTypes)];
          if (inst1?.hasInheritedProperties(myModel))
            includeInherited = true;
          context = {
            myMetis: myMetis,
            myModel: myModel,
            myMetamodel: myMetamodel,
            activeTab: activeTab,
            includeConnected: false,
            includeInherited: includeInherited,
          }
          namelist = uic.getNameList(inst1, context, true);
          typename = namelist[activeTab];
          if (typename === 'Details') {
            typename = currentType?.name;
          }
          if (namelist.length > 1) {
            for (let i = 0; i < inheritedTypes.length; i++) {
              const tname = inheritedTypes[i]?.name;
              if (tname === typename) {
                type = inheritedTypes[i];
                chosenType = type as any;
                break;
              }
            }
          }
          if (!inst1?.hasInheritedProperties(myModel)) {
            chosenType = currentType;
            type = currentType;
          }
        }
      }
    }
    if (typeof (type) !== 'object')
      return;

    let useFillColor = false;
    let useStrokeColor = false;
    let isLabel = false;
    const what = context1.what;
    // Get properties, and handle empty property values
    {
      if (category === constants.gojs.C_OBJECT) {
        if (chosenType) {
          try {
          properties = chosenType.getProperties(true);
          // pointerProps = chosenType.getPointerProperties(false);
          } catch {
            // Do nothing
          }
        }
        if (type?.name === 'Method') {
          const inst1 = myMetis.findObject(inst.id) as any;
          if (inst1) inst = inst1;
          properties = inst.setAndGetAllProperties(myMetis) as any[];
          chosenInst = inst;
        } else if (type) {
          let includeInherited = false;
          let includeConnected = false;
          inst = myMetis.findObject(inst.id);
          type = myMetis.findObjectType(type.id);
          try {
            const typeProps = type?.getProperties(includeInherited);
            const inheritedProps = inst?.getInheritedProperties(myModel);
            if (inheritedProps?.length>0)
              properties = typeProps.concat(inheritedProps);
            else
              properties = typeProps;
          } catch {
            // Do nothing
          }
        }
      }
      else if (category === constants.gojs.C_RELATIONSHIP) {
        let flag = false;
        const typeProps = type?.getProperties(flag);
        properties = inst.setAndGetAllProperties(myMetis) as any[];
        properties = typeProps;
      }
      else if (category === constants.gojs.C_RELSHIPTYPE) {

      }

      // Handle property values that are undefined
      for (let i=0; i<properties?.length; i++) {
        const prop = properties[i];
        if (!prop)
          continue;
        if (chosenInst) {
          const v = chosenInst[prop.name];
          // Sets empty string if undefined:
          if (!v) chosenInst[prop.name] = "";
        }
      }
    }
    // For each 'what' set correct item
    switch (what) {
      case "editObject":
        if (type?.name === constants.types.AKM_LABEL)
          isLabel = true;
        item = chosenInst;
        break;
      case "editRelationship":
        item = chosenInst;
        break;
      default:
        item = inst;
        break;
    }
    // Now build the proplist
    let propNo = 0;
    let proplist = [];
    for (let k in chosenType) {
      // Filter some system attributes
      if (k === 'id')
        continue;
      if (!uic.isPropIncluded(k, chosenType))
        continue;
      if (k === 'viewkind')
        continue;
      {
        if (k === 'grabIsAllowed') {
          if (what !== 'editObjectview' && what !== 'editTypeview') continue;
          if (item['viewkind'] !== 'Container') continue;
        }
        if (k === 'abstract') {
          if (what === "editObject") {
            if (type && type.name !== constants.types.AKM_ENTITY_TYPE)
              continue;
          }
          else if (what !== 'editObjectType')
            continue;
        }
        if (k === 'text') {
          if (!isLabel)
            continue;
        }
        if (k === 'copiedFromId') {
          continue;
        }
        if (k === 'markedAsDeleted') {
          continue;
        }
        if (typeof (k) === 'object')
          continue;
      }
      propNo++;
      let propIdent = new akm.cxIdent(propNo, k);
      proplist.push(propIdent);
    }
    if (debug) console.log('proplist', proplist);
    if (namelist.length > 1) {
      if (typename === 'Type') {
        properties = [];
      }
    }
    // Then extend the proplist with properties
    for (let n = 0; n < properties?.length; n++) {
      const p = properties[n];
      let found = false;
      for (let i = 0; i < proplist?.length; i++) {
        if (proplist[i].name === p.name) {
          found = true;
          break;
        }
      }
      if (found)
        continue;
      propNo++;
      let propIdent = new akm.cxIdent(propNo, p.name);
      proplist.push(propIdent);
    }
    propNo++;
    let propIdent;
    if (what === 'editRelationship' || what === 'editObject') {
      propIdent = new akm.cxIdent(propNo, "typename");
      proplist.push(propIdent);
      propIdent = new akm.cxIdent(propNo, "typedescription");
      proplist.push(propIdent);
    }
    let uniquelist = proplist.filter((property, index, list) =>
      list.findIndex(candidate => candidate.name === property.name) === index);
    proplist = uniquelist;
    propIdent = new akm.cxIdent(propNo, "id");
    proplist.push(propIdent);
    const isObjectDetails = what === 'editObject' && Number(activeTab) === 0;
    if (isObjectDetails && !proplist.some(property => property.name === 'displayLabel')) {
      const afterName = proplist.findIndex(property => property.name === 'name') + 1;
      proplist.splice(afterName, 0, new akm.cxIdent(++propNo, 'displayLabel'));
    }

    // Now build the rows
    for (let n = 0; n < proplist?.length; n++) {
      let val = "";
      let fieldType = 'text';
      let viewFormat = "";
      let readonly = readOnly;
      let disabled = false;
      let checked = false;
      let pattern = ".";
      let required = false;
      let defValue = "";
      let values = [];
      let isCalculated = false;

      const k = proplist[n].name;
      if (k === 'displayLabel' && what === 'editObject') {
        if (isObjectDetails) {
          dets.push(<InspectorRow
            key={k}
            id={k}
            type="text"
            value={inst1?.displayLabel ?? ''}
            description="Optional display label"
            pattern="."
            obj={selObj}
            context={context1}
            onInputChange={this.props.onInputChange}
          />);
        }
        continue;
      }
      // Get property values
      if (properties?.length > 0) {
        for (let i = 0; i < properties.length; i++) {
          let prop: any = properties[i];
          if (prop) {
            if (prop.name !== k)
              continue;
            let myProp = myMetamodel.findProperty(prop.id);
            if (!myProp) {
              myProp = myMetamodel.findPropertyByName(prop.name);
              if (!myProp) {
                myProp = new akm.cxProperty(prop.id, prop.name, prop.description);
              }
              myProp.methodRef = prop.methodRef;
              myProp.datatypeRef = prop.datatypeRef;
            }
            prop = myProp;
            if (prop.readOnly) {
              readonly = true;
            }
            if (prop.isRequired) {
              required = true;
            }
            let dtype = prop.datatype as any;
            if (!dtype) {
              const dtypeRef = prop.datatypeRef;
              if (dtypeRef) {
                dtype = myMetamodel.findDatatype(dtypeRef);
              }
            }
            if (dtype) {
              const dtype1 = dtype.getIsOfDatatype();
              if (dtype1) {
                dtype = dtype1;
              }
            }
            if (dtype) {
              fieldType = dtype.fieldType;
              viewFormat = dtype.viewFormat
              pattern = dtype.inputPattern;
              defValue = dtype.defaultValue;
              values = dtype.allowedValues;
              description = prop.description;
            }
            // Handle methodRef
            const mtdRef = prop?.methodRef;
            if (mtdRef) {
              readonly = true;
              if (inst?.category === constants.gojs.C_OBJECT) {
                const obj = myMetis.findObject(inst.id);
                if (obj) inst = obj;
              } else if (inst?.category === constants.gojs.C_RELATIONSHIP) {
                const rel = myMetis.findRelationship(inst.id);
                if (rel) inst = rel;
              }
              try {
                val = item.getPropertyValue(prop, myMetis);
                isCalculated = true;
              } catch {
                // Do nothing
              }
            } else
              readonly = false;
            // Handle connected objects
            if (inst?.category === constants.gojs.C_OBJECT) {
              const objs = inst?.getConnectedObjects1(prop, myMetis);
              if (objs?.length > 1)
                val = '';
              for (let i = 0; i < objs?.length; i++) {
                const obj = objs[i];
                if (obj) {
                  if (i == 0)
                    val = obj.name;
                  else
                    val += ' | ' + obj.name;
                }
              }
            }
          }
        }
      }
      if (what === 'editObject') {
        if (includeConnected) {
          if (k === "name") {
            val = chosenInst.getName();
            break;
          }
        }
        if (!isCalculated) {
          val = chosenInst[k];
        }
        if (k === 'typename') {
          val = currentType.name;
        } else if (k === 'typedescription') {
            val = currentType.description;
        } else if (k === 'typeid') {
            val = currentType.id;
        } else if (!isCalculated) {
          val = chosenInst[k];
        }
      } else if (what === 'editRelationship') {
        // Check if k should NOT be included in the modal
        if (!uic.isPropIncluded(k, type)) {
            continue;
        }
        if (k === 'typename') {
            val = currentType.name;
        } else if (k === 'typedescription') {
            val = currentType.description;
        } else if (k === 'typeid') {
          val = currentType.id;
        } else {
          val = chosenInst[k];
        }
      }
      if (k) {
        // Handle color values
        {
          if (
            (useFillColor && k === 'fillcolor') ||
            (useFillColor && k === 'fillcolor2') ||
            (useStrokeColor && k === 'strokecolor') ||
            (useStrokeColor && k === 'strokecolor2')
          ) {
            if (val === "" && what === "editObjectview") {
              val = typeview.fillcolor;
            }

            fieldType = 'color';
            if (val?.substring(0, 3) === 'rgb(') {
              let color = '#' + val.match(/\d+/g).map(function (x) {
                x = parseInt(x).toString(16);
                return (x.length == 1) ? "0" + x : x;
              }).join("");
              val = color.toUpperCase();
            }
            if ((val) && val[0] !== '#') {
              // Convert colorname to hex
              val = toHex(val);
            }
          }
        }
        // Handle datatypes and fieldtypes
        {
          let dtype;
          switch (k) {
            case 'id':
            case 'typename':
            case 'typedescription':
            case 'description':
            case 'geometry':
              fieldType = 'textarea';
              break;
            case 'cardinalityFrom':
            case 'cardinalityTo':
              dtype = myMetamodel.findDatatypeByName('cardinality');
              if (dtype) {
                fieldType = 'select' // dtype.fieldType;
                viewFormat = dtype.viewFormat
                pattern = dtype.inputPattern;
                defValue = dtype.defaultValue;
                values = dtype.allowedValues;
              }
              if (!allowsMetamodeling) disabled = true;
              break;
            case 'fieldType':
            case 'viewkind':
              dtype = myMetamodel.findDatatypeByName(k);
              if (dtype) {
                fieldType = dtype.fieldType;
                pattern = dtype.inputPattern;
                defValue = dtype.defaultValue;
                values = dtype.allowedValues;
              }
              if (!allowsMetamodeling) disabled = true;
              break;
            case 'relshipkind':
              fieldType = 'select';
              defValue = 'Association';
              values = ['Association', 'Generalization', 'Composition', 'Aggregation'];
              break;
            // case 'isLayoutPositioned':
            case 'abstract':
              dtype = myMetis.findDatatypeByName('boolean');
              if (booleanAsCheckbox)
                fieldType = 'checkbox';
              else {
                fieldType = 'radio';
                defValue = 'false';
                values = ['false', 'true'];
              }
              if (!allowsMetamodeling) disabled = true;
              break;
            case 'grabIsAllowed':
              fieldType = 'checkbox';
              break;
            case 'methodtype':
              const methodTypes = myMetamodel.methodtypes;
              if (methodTypes) {
                values = methodTypes.map(mm => mm && mm.name);
                fieldType = 'radio';
              }
              break;
            case 'dash':
              values = ['None', 'Dashed', 'Dotted'];
              defValue = 'None';
              fieldType = 'radio';
              break;
            case 'template':
            case 'template2':
              {
                const effectiveViewkind =
                  selObj?.viewkind ||
                  item?.viewkind ||
                  instview?.viewkind ||
                  typeview?.viewkind ||
                  (selObj?.isGroup ? 'Container' : 'Object');
                const effectiveCategory = selObj?.category || category;
                const effectiveIsGroup =
                  selObj?.isGroup === true ||
                  effectiveViewkind === 'Container';
              if (effectiveIsGroup) {
                if (effectiveViewkind === 'Container') {
                  values = uit.getGroupTemplateNames();
                  defValue = '';
                  fieldType = 'radio';
                }
              } else {
                if (effectiveCategory === constants.gojs.C_RELATIONSHIP) {
                  values = uit.getLinkTemplateNames();
                  defValue = '';
                  fieldType = 'radio';
                } else if (effectiveCategory === constants.gojs.C_RELSHIPTYPE) {
                  values = uit.getLinkTemplateNames();
                  defValue = '';
                  fieldType = 'radio';
                } else if (effectiveCategory === constants.gojs.C_OBJECT || effectiveCategory === constants.gojs.C_OBJECTTYPE) {
                  if (effectiveViewkind === 'Object' || !effectiveViewkind) {
                    values = uit.getNodeTemplateNames();
                    defValue = '';
                    fieldType = 'radio';
                  } else if (effectiveViewkind === 'Container') {
                    values = uit.getGroupTemplateNames();
                    defValue = '';
                    fieldType = 'radio';
                  }
                }
              }
              }
              break;
            case 'figure':
              if (selObj.category === constants.gojs.C_OBJECT || selObj.category === constants.gojs.C_OBJECTTYPE) {
                values = uit.getFigureNames();
                defValue = '';
                fieldType = 'radio';
              }
              break;
            case 'figure2':
              if (selObj.category === constants.gojs.C_OBJECT || selObj.category === constants.gojs.C_OBJECTTYPE) {
                values = uit.getFigure2Names();
                defValue = '';
                fieldType = 'radio';
              }
              break;
            case 'routing':
              values = ['Normal', 'Orthogonal', 'AvoidsNodes'];
              defValue = 'None';
              fieldType = 'radio';
              break;
            case 'curve':
              values = ['None', 'Bezier', 'JumpOver', 'JumpGap'];
              defValue = 'None';
              fieldType = 'radio';
              break;
            case 'fromArrow':
              values = arrowheads;
              defValue = 'None';
              fieldType = 'select';
              break;
            case 'toArrow':
              values = arrowheads;
              defValue = 'OpenTriangle';
              fieldType = 'select';
              break;
            case 'fillcolor':
            case 'fillcolor2':
              if (!useFillColor) {
                values = colornames;
                defValue = 'white';
                fieldType = 'select';
              }
              break;
            case 'strokecolor':
            case 'strokecolor2':
              if (!useStrokeColor) {
                values = colornames;
                defValue = 'black';
                fieldType = 'select';
              }
              break;
            case 'strokewidth':
              values = strokewidths;
              defValue = '1';
              fieldType = 'select';
              break;
            case 'textcolor':
            case 'textcolor2':
            case 'fromArrowColor':
            case 'toArrowColor':
              values = colornames;
              defValue = 'black';
              fieldType = 'select';
              break;
            default:
              if (!fieldType)
                fieldType = 'textarea';
              break;
          }
        }
        // Handle fieldtypes
        {
          if (fieldType === 'checkbox') {
            checked = val;
          }
          if (fieldType === 'radio') {
            fieldType = 'select';
            const p1 = "^(";
            const p2 = ")$";
            let p = "";
            let cnt = 0;
            for (let i = 0; i < values?.length; i++) {
              const value = values[i];
              if (p === "") {
                p = value;
              } else {
                p += "|" + value;
              }
            }
            pattern = p1 + p + p2;
          }
          if (fieldType === 'select') {
            if (val === "")
              val = defValue;
          }
          if (fieldType === 'date') {
            if (debug) console.log('771 prop', prop);
            pattern = "";
            if (val === "") {
              const d = new Date();
              val = d.toISOString().slice(0, 10);
            }
            if (readonly) {
              disabled = true;
            }
          }
          if (fieldType === 'time') {
            pattern = "";
            if (val === "") {
              const d = new Date();
              val = d.getTime();
            }
            if (readonly) {
              disabled = true;
            }
          }
          // Handle viewFormat
          if (k === 'name') {
            fieldType = 'text';
          }
          if (viewFormat) {
            if (utils.isNumeric(val) && fieldType !== 'time') {
              val = printf(viewFormat, Number(val));
            }
          }
        }
        if (readonly) {
          disabled = true;
        } else {
          disabled = false;
        }
        if (namelist.length > 1) {
          if (activeTab > 0) {
            if (k === 'name' || k === 'description' || k === 'id')
               continue;
          }
          if (namelist[activeTab] === 'Type') {
            if (k !== 'typename' && k !== 'typedescription' && k !== 'typeid') {
              continue;
            }
          }
          if (namelist[activeTab] !== 'Type') {
            if (k === 'typename' || k === 'typedescription' || k === 'typeid') {
              continue;
            }
          }
          if (k === 'id' || k === 'typeid' || k === 'typename' || k === 'typedescription') {
            disabled = true;
          }
        }
        // Pools and lanes are named model objects, even though their GoJS category
        // is their template key rather than the standard Object category.
        if (isSwimlane && k === 'name') {
          readonly = false;
          disabled = false;
        }

        row = <InspectorRow
        key={k}
        id={k}
        type={fieldType}
        value={val}
        values={values}
        description={description}
        default={defValue}
        readonly={readonly}
        disabled={disabled}
        required={required}
        checked={checked}
        pattern={pattern}
        obj={selObj}
        context={context1}
        onInputChange={this.props.onInputChange}
        />
      }
      if (k === 'key') {
        dets.unshift(row); // key always at start
      } else {
        dets.push(row);
      }
    }
    return dets;
  }

  private renderObjectDetails2(dets) { // Handle object and relationship views
    const activeTab = this.props.activeTab;
    if (debug) console.log('62 SelectionInspector: myMetis', this.props);
    // remove recursive references from myMetis
    const context1 = this.props.context;
    const what = context1.what;
    const myMetis = this.props.myMetis as any;
    const modalContext = context1.myContext;
    const readOnly = context1.readOnly;
    const myMetamodel: any = modalContext.metamodel;
    const myModel: any = modalContext.model;
    let myObject: any = modalContext.object;
    let myObjectView: any = modalContext.objectview;
    let myObjectType: any = modalContext.objecttype;
    let myObjectTypeView: any = modalContext.objecttypeview;
    let myRelationship: any = modalContext.relship;
    let myRelationshipView: any = modalContext.relshipview;
    let myRelationshipType: any = modalContext.relshiptype;
    let myRelationshipTypeView: any = modalContext.relshiptypeview;

    const allowsMetamodeling = myModel?.includeSystemtypes;
    let k =0;
    myMetis.submodels = [];
    myMetis.submetamodels = [];
    if (debug) console.log('64 SelectionInspector: myMetis', myMetis);
    if (debug) console.log('66 activeTab', activeTab);
    let selObj = this.props.selectedData; // node
    let category = selObj?.category;
    // Rendered nodes use template keys (e.g. groupNoPorts) as categories.
    // Resolve object-view editing from its model context, including custom templates.
    if (category === constants.gojs.C_OBJECTVIEW ||
        (myObjectView && (what === 'editObjectview' || what === 'editTypeview')) ||
        category === constants.gojs.C_CONTAINER ||
        category === 'Pool' || category === 'Lane' || category === 'Lane_w_handles') {
      category = constants.gojs.C_OBJECT;
    } else if (category === constants.gojs.C_RELSHIPVIEW) {
      category = constants.gojs.C_RELATIONSHIP;
    } else if (category === constants.gojs.C_OBJECTTYPEVIEW) {
      category = constants.gojs.C_OBJECTTYPE;
    } else if (category === constants.gojs.C_RELSHIPTYPEVIEW) {
      category = constants.gojs.C_RELSHIPTYPE;
    }
    if (
      myMetis?.modelType === 'Metamodelling' &&
      (!!selObj?.objecttype || !!selObj?.objtypeRef) &&
      (what === 'editObjectType' || what === 'editTypeview')
    ) {
      category = constants.gojs.C_OBJECTTYPE;
    }
    if (selObj?.type === 'GraphLinksModel') {
      return;
    }
    if (!myObjectType) {
      myObjectType = myMetis.findObjectType(selObj?.objecttype?.id || selObj?.objtypeRef) as any;
      if (!myObjectType) {
        myObjectType = selObj?.objecttype as any;
      }
      myObjectTypeView = myObjectType?.typeview;
    }
    if (myObjectTypeView)
      myObjectTypeView.viewkind = myObjectTypeView.data.viewkind;
    if (!myRelationshipType) {
      myRelationshipType =
        myMetis.findRelationshipType(
          selObj?.reltypeRef || selObj?.relshiptype?.id || selObj?.reltype?.id
        ) as any;
      if (!myRelationshipType) {
        myRelationshipType = (selObj?.relshiptype || selObj?.reltype) as any;
      }
      myRelationshipTypeView =
        myMetis.findRelationshipTypeView(
          selObj?.typeviewRef || myRelationshipType?.typeview?.id || selObj?.typeview?.id
        ) as any;
      if (!myRelationshipTypeView) {
        myRelationshipTypeView =
          (myRelationshipType?.typeview || selObj?.typeview) as any;
      }
    }
    let inst: any | any;
    let instview: any | any;
    let inst1: any | any;
    let instview1: any | any;
    let type: any | any;
    let type1: any | any;
    let typeview: any | any;
    let objtypeview: any;
    let reltypeview: any;
    let chosenInst: any | any;
    let item, description;
    switch (category) {
      case constants.gojs.C_OBJECT:
        instview1 = myObjectView;
        if (!myObject) myObject = myObjectView?.object;
        inst1 = myObject;
        if (instview1)
          instview = instview1;
        inst = inst1;
        type = myObjectType;
        objtypeview = myObjectTypeView;
        typeview = objtypeview;
        if (inst1?.template === 'Pool') {
          instview.viewkind = 'Container';
          objtypeview.template = 'Pool';
          objtypeview.viewkind = 'Container';
        }
        break;
      case constants.gojs.C_OBJECTTYPE:
        type = myObjectType;
        objtypeview = myObjectTypeView;
        typeview = objtypeview;
        break;
      case constants.gojs.C_RELATIONSHIP:
        let relship = myRelationship;
        let relview = myRelationshipView;
        let reltype = myRelationshipType;
        instview = relview as any;
        inst = relship;
        inst1 = inst;
        type = reltype;
        type1 = type;
        typeview = myRelationshipTypeView;
        break;
      case constants.gojs.C_RELSHIPTYPE:
        type = myRelationshipType;
        typeview = myRelationshipTypeView;
        break;
    }
    // Set chosenType
    let includeConnected = false;
    let tabIndex = 0;
    if (typeof (type) !== 'object')
      return;

    let useFillColor = false;
    let useStrokeColor = false;
    let useItem = false;
    let isLabel = false;
    let test = null;
    // For each 'what' set correct item
    switch (what) {
      case "editObjectType":
        item = type;
        test = type;
        break;
      case "editRelationshipType":
        item = type;
        test = type;
        break;
      case "editModelview":
        item = modelview;
        test = item;
        break;
      case "editObjectview":
      case "editRelshipview":
      case "editTypeview":
        if (category === constants.gojs.C_RELATIONSHIP) {
          item = instview;
          if (what === "editTypeview") {
            item = reltypeview;
          }
        } else if (category === constants.gojs.C_RELSHIPTYPE) {
          item = reltypeview?.data;
          item = reltypeview;
        } else if (category === constants.gojs.C_OBJECT) {
          item = instview;
          if (what === "editTypeview") {
            item = objtypeview;
          }
        } else if (category === constants.gojs.C_OBJECTTYPE) {
          item = objtypeview?.data;
          item = objtypeview;
        }
        if (!item) item = inst;
        let hideNameAndDescr = true;
        if (what === "editObjectview") {
          if (type?.name !== constants.types.AKM_PORT)
            useFillColor = false;
        } else if (what === "editRelshipview" || what === "editTypeview") {
          useStrokeColor = false;
        }
        test = typeview?.data;
        break;
      default:
        item = inst;
        break;
    }
    for (let k in test) {
      let row;
      // Filter some system attributes
      {
        if (!uic.isPropIncluded(k, type))
          continue;
        if (k === 'grabIsAllowed') {
          if (what !== 'editObjectview' && what !== 'editTypeview') continue;
          if (item['viewkind'] !== 'Container') continue;
        }
        if (k === 'abstract') {
          if (what !== 'editObjectType')
            continue;
          if (item.category === constants.gojs.C_OBJECTTYPE) {
            switch (item.name) {
              case 'Property':
              case 'Datatype':
              case 'Method':
              case 'MethodType':
              case 'Value':
              case 'FieldType':
              case 'ViewFormat':
              case 'InputPattern':
              case 'undefined':
                continue;
            }
          }
        }
        if (k === 'viewkind') {
          if (what !== 'editObjectview' && what !== 'editTypeview' && what !== 'editObjectType')
            continue;
          if (isLabel)
            continue;
        }
      }
      if (k === 'text') {
        if (!isLabel)
          continue;
      }
      if (k === 'copiedFromId') {
        continue;
      }
      if (k === 'markedAsDeleted') {
        continue;
      }

      description = "";
      if (k) {
        let fieldType = 'text';
        let viewFormat = "";
        let readonly = readOnly;
        let disabled = readOnly ? true : false;
        let checked = false;
        let pattern = ".";
        let required = false;
        let defValue = "";
        let values = [];
        let val:any = selObj[k];
        if (val === undefined || val === null) val = "";
        // Handle attributes not to be included in modal
        {
          if (k === 'dash') {
            if (typeof (val) === 'object') {
              val = val.valueOf();
            }
          }
        }
        // Get field value (val)
        {
          switch (what) {
            case 'editTypeview':
              if (objtypeview) {
                val = selObj[k];
                break;
              } else if (reltypeview) {
                // Use selObj to show updated values as user types
                val = selObj[k] !== undefined ? selObj[k] : item[k];
              }
              break;
            case 'editObjectview':
              if (k === 'grabIsAllowed') {
                val = instview[k];
              }
              if (k === 'groupLayout') {
                val = instview[k];
              }
              if (k === 'memberscale' || k === 'arrowscale' || k === 'textscale') {
                const selectedValue = selObj?.[k];
                val = selectedValue !== undefined && selectedValue !== null && selectedValue !== ""
                  ? selectedValue
                  : instview?.[k];
              }
              break;
            case 'editRelshipview':
              // val = selObj[k]; // instview[k];
              break;
          }
        }
        // Handle color values
        {
          if (
            (useFillColor && k === 'fillcolor') ||
            (useFillColor && k === 'fillcolor2') ||
            (useStrokeColor && k === 'strokecolor') ||
            (useStrokeColor && k === 'strokecolor2')
          ) {
            if (val === "" && what === "editObjectview") {
              val = typeview.fillcolor;
            }

            fieldType = 'color';
            if (val?.substring(0, 3) === 'rgb(') {
              let color = '#' + val.match(/\d+/g).map(function (x) {
                x = parseInt(x).toString(16);
                return (x.length == 1) ? "0" + x : x;
              }).join("");
              val = color.toUpperCase();
            }
            if ((val) && val[0] !== '#') {
              // Convert colorname to hex
              val = toHex(val);
            }
          }
        }
        // Handle datatypes and fieldtypes
        {
          let dtype;
          switch (k) {
            case 'description':
            case 'typedescription':
            case 'geometry':
              fieldType = 'textarea';
              break;
            case 'cardinalityFrom':
            case 'cardinalityTo':
              dtype = myMetamodel.findDatatypeByName('cardinality');
              if (dtype) {
                fieldType = 'select' // dtype.fieldType;
                viewFormat = dtype.viewFormat
                pattern = dtype.inputPattern;
                defValue = dtype.defaultValue;
                values = dtype.allowedValues;
              }
              if (!allowsMetamodeling) disabled = true;
              break;
            case 'fieldType':
            case 'viewkind':
              dtype = myMetamodel.findDatatypeByName(k);
              if (dtype) {
                fieldType = dtype.fieldType;
                pattern = dtype.inputPattern;
                defValue = dtype.defaultValue;
                values = dtype.allowedValues;
              }
              if (!allowsMetamodeling) disabled = true;
              break;
            case 'relshipkind':
              fieldType = 'select';
              defValue = 'Association';
              values = ['Association', 'Generalization', 'Composition', 'Aggregation'];
              break;
            // case 'isLayoutPositioned':
            case 'abstract':
              dtype = myMetis.findDatatypeByName('boolean');
              if (booleanAsCheckbox)
                fieldType = 'checkbox';
              else {
                fieldType = 'radio';
                defValue = 'false';
                values = ['false', 'true'];
              }
              if (!allowsMetamodeling) disabled = true;
              break;
            case 'grabIsAllowed':
              fieldType = 'checkbox';
              break;
            case 'methodtype':
              const methodTypes = myMetamodel.methodtypes;
              if (methodTypes) {
                values = methodTypes.map(mm => mm && mm.name);
                fieldType = 'radio';
              }
              break;
            case 'dash':
              values = ['None', 'Dashed', 'Dotted'];
              defValue = 'None';
              fieldType = 'radio';
            break;
            case 'groupLayout':
              // values = ['None', 'Circular','Grid', 'Tree', 'LayeredDigraph', 'ForceDirected', 'LaneLayout', 'PoolLayout'];
              values = ['None', 'Circular','Grid', 'Tree', 'ForceDirected', 'LaneLayout', 'PoolLayout'];
              defValue = 'None';
              fieldType = 'radio';
              break;
            case 'template':
            case 'template2':
              {
                const effectiveViewkind =
                  selObj?.viewkind ||
                  item?.viewkind ||
                  instview?.viewkind ||
                  typeview?.viewkind ||
                  (selObj?.isGroup ? 'Container' : 'Object');
                const effectiveCategory = selObj?.category || category;
                const effectiveIsGroup =
                  selObj?.isGroup === true ||
                  effectiveViewkind === 'Container';
              if (effectiveIsGroup) {
                if (effectiveViewkind === 'Container') {
                  values = uit.getGroupTemplateNames();
                  defValue = '';
                  fieldType = 'radio';
                }
              } else {
                if (effectiveCategory === constants.gojs.C_RELATIONSHIP) {
                  values = uit.getLinkTemplateNames();
                  defValue = '';
                  fieldType = 'radio';
                } else if (effectiveCategory === constants.gojs.C_RELSHIPTYPE) {
                  values = uit.getLinkTemplateNames();
                  defValue = '';
                  fieldType = 'radio';
                } else if (effectiveCategory === constants.gojs.C_OBJECT || effectiveCategory === constants.gojs.C_OBJECTTYPE) {
                  if (effectiveViewkind === 'Object' || !effectiveViewkind) {
                    values = uit.getNodeTemplateNames();
                    defValue = '';
                    fieldType = 'radio';
                  } else if (effectiveViewkind === 'Container') {
                    values = uit.getGroupTemplateNames();
                    defValue = '';
                    fieldType = 'radio';
                  }
                }
              }
              }
              break;
            case 'figure':
              if (selObj.category === constants.gojs.C_OBJECT || selObj.category === constants.gojs.C_OBJECTTYPE) {
                values = uit.getFigureNames();
                defValue = '';
                fieldType = 'radio';
              }
              break;
            case 'figure2':
              if (selObj.category === constants.gojs.C_OBJECT || selObj.category === constants.gojs.C_OBJECTTYPE) {
                values = uit.getFigureNames();
                defValue = '';
                fieldType = 'radio';
              }
              break;
            case 'routing':
              values = ['Normal', 'Orthogonal', 'AvoidsNodes'];
              defValue = 'None';
              fieldType = 'radio';
              break;
            case 'curve':
              values = ['None', 'Bezier', 'JumpOver', 'JumpGap'];
              defValue = 'None';
              fieldType = 'radio';
              break;
            case 'fromArrow':
              values = arrowheads;
              defValue = 'None';
              fieldType = 'select';
              break;
            case 'toArrow':
              values = arrowheads;
              defValue = 'OpenTriangle';
              fieldType = 'select';
              break;
            case 'fillcolor':
            case 'fillcolor2':
              if (!useFillColor) {
                values = colornames;
                defValue = 'white';
                fieldType = 'select';
              }
              break;
            case 'strokecolor':
            case 'strokecolor2':
              if (!useStrokeColor) {
                values = colornames;
                defValue = 'black';
                fieldType = 'select';
              }
              break;
            case 'strokewidth':
              values = strokewidths;
              defValue = '1';
              fieldType = 'select';
              break;
            case 'textcolor':
            case 'textcolor2':
            case 'fromArrowColor':
            case 'toArrowColor':
              values = colornames;
              defValue = 'black';
              fieldType = 'select';
              break;
            case 'memberscale':
            case 'arrowscale':
            case 'textscale':
              fieldType = 'number';
              break;
            default:
              if (!fieldType)
                fieldType = 'textarea';
              break;
          }
        }
        // Handle fieldtypes
        {
          if (fieldType === 'checkbox') {
            checked = val === true || val === 'true';
          }
          if (fieldType === 'radio') {
            fieldType = 'select';
            const p1 = "^(";
            const p2 = ")$";
            let p = "";
            let cnt = 0;
            for (let i = 0; i < values?.length; i++) {
              const value = values[i];
              if (p === "") {
                p = value;
              } else {
                p += "|" + value;
              }
            }
            pattern = p1 + p + p2;
          }
          if (fieldType === 'select') {
            if (val === "")
              val = defValue;
          }
          if (fieldType === 'date') {
            if (debug) console.log('771 prop', prop);
            pattern = "";
            if (val === "") {
              const d = new Date();
              val = d.toISOString().slice(0, 10);
            }
            if (readonly) {
              disabled = true;
            }
          }
          if (fieldType === 'time') {
            pattern = "";
            if (val === "") {
              const d = new Date();
              val = d.getTime();
            }
            if (readonly) {
              disabled = true;
            }
          }

          // Handle viewFormat
          if (k === 'name') {
            fieldType = 'text';
          }
          if (viewFormat) {
            if (utils.isNumeric(val) && fieldType !== 'time') {
              val = printf(viewFormat, Number(val));
            }
          }
        }

        // Handle disabled
        {
          if (includeConnected) {
            if (tabIndex > 0)
              disabled = true;
          }
          switch (k) {
            case 'id':
              description = 'Unique identifier';
            case "typename":
            case "typeName":
            case "typedescription":
            case "typeDescription":
            case "loc":
            case "size":
            case "markedAsDeleted":
            case "modelId":
            case "metamodelId":
            case "modelviewId":
              disabled = true;
              break;
          }
          if (isLabel) {
            if (k !== 'text')
              disabled = true;
          }
        }
        if (debug) console.log('918 k, val, readonly, disabled', k, val, readonly, disabled);
        if (what === 'editObjectview' && (k === 'memberscale' || k === 'arrowscale' || k === 'textscale')) {
          readonly = false;
          disabled = false;
          fieldType = 'number';
        }
        if (readonly) {
          disabled = true;
          if (fieldType !== "textarea")
            fieldType = "text";
        }

        // Empty arrow overrides are displayed as the inspector's None option.
        if ((what === 'editObjectview' || what === 'editRelshipview') && instview?.appearanceMode && isAppearanceField(instview, k)) {
          val = instview[k];
          if ((k === 'fromArrow' || k === 'toArrow') && val === '') val = 'None';
        }
        // Determine if value is inherited from typeview
        let isInherited = false;
        if (what === 'editObjectview' && instview && typeview) {
          const objviewValue = instview[k];
          const typeviewValue = typeview[k];
          // Value is inherited if objectview has no explicit value and typeview has one
          isInherited = (objviewValue === undefined || objviewValue === null || objviewValue === "") &&
                        (typeviewValue !== undefined && typeviewValue !== null && typeviewValue !== "");
        } else if (what === 'editRelshipview' && instview && typeview) {
          const relviewValue = instview[k];
          const typeviewValue = typeview[k];
          // Value is inherited if relshipview has no explicit value and typeview has one
          isInherited = (relviewValue === undefined || relviewValue === null || relviewValue === "") &&
                        (typeviewValue !== undefined && typeviewValue !== null && typeviewValue !== "");
        }

        if ((what === 'editObjectview' || what === 'editRelshipview') && instview?.appearanceMode && isAppearanceField(instview, k)) {
          isInherited = instview.appearanceMode === 'inherit' && !Object.prototype.hasOwnProperty.call(instview.appearanceOverrides, k);
        }
        row = <InspectorRow
          key={k}
          id={k}
          type={fieldType}
          value={val}
          values={values}
          description={description}
          default={defValue}
          readonly={readonly}
          disabled={disabled}
          required={required}
          checked={checked}
          pattern={pattern}
          obj={selObj}
          context={context1}
          isInherited={isInherited}
          onInputChange={this.props.onInputChange}
        />
      }
      if (k === 'key') {
        dets.unshift(row); // key always at start
      } else {
        dets.push(row);
      }

    }
    if (what === 'editObjectType' && type) {
      dets.push(
        <tr key="__properties-editor">
          <td colSpan={3} style={{ padding: 0 }}>
            <ObjectTypePropertiesEditor
              objecttype={type}
              metamodel={modalContext?.metamodel || myMetis?.currentMetamodel}
              myMetis={myMetis}
            />
          </td>
        </tr>
      );
    }
    return dets;
  }

  public render() {
    const modalContext = this.props.context;
    if (debug) console.log('950 SelectionInspector: modalContext', modalContext);
    if (!modalContext)
      return null;
    return (
      <div id='myInspectorDiv' className='inspector w-100'>
        <table className="w-100">
          <tbody className="table-body">
            {this.renderObjectDetails()}
          </tbody>
        </table>
      </div>
    )
  }
}

return SelectionInspector;
}
