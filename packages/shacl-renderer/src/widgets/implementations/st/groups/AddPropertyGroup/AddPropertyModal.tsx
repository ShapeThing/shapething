import { useEffect, useId, useMemo, useRef, useState } from "react";
import type { NamedNode, Term } from "@rdfjs/types";
import { Localized } from "@fluent/react";
import { factory } from "@/helpers/factory.ts";
import { localName } from "@/helpers/localName.ts";
import { sh, shui } from "@/helpers/namespaces.ts";
import Modal from "@/outputs/render/components/Modal/index.tsx";
import ModalActions from "@/outputs/render/components/Modal/ModalActions.tsx";
import FormElement from "@/outputs/render/components/FormElement/index.tsx";
import SelectListbox from "@/outputs/render/components/SelectListbox/index.tsx";
import { useContentLanguage } from "@/outputs/render/hooks/useContentLanguage.tsx";
import { useEnvironment } from "@/outputs/render/hooks/useEnvironment.tsx";
import { useInterfaceLanguage } from "@/outputs/render/hooks/useInterfaceLanguage.tsx";
import { useWidgets } from "@/outputs/render/hooks/useWidgets.tsx";
import { propertyLabel } from "@/resolution/label.ts";
import type { GroupUIElement } from "@/structure/GroupUIElement.ts";
import {
  syntheticPredicateShape,
  syntheticValueShape,
  type ValueType,
} from "@/structure/syntheticShapes.ts";
import { createDefaultTerm } from "@/widgets/defaultTerm.ts";
import IRIEditor from "@/widgets/implementations/shui/editors/IRIEditor/widget.tsx";
import { curatedDatatypes } from "@/widgets/implementations/st/editors/DatatypeEditor/datatypes.ts";

type Props = {
  group: GroupUIElement;
  onClose: () => void;
};

// The type options: an IRI, or one of the datatypes DatatypeEditor offers - the ones the rest of
// the renderer has a real cast for.
const IRI_TYPE = sh("IRI").value;
const typeOptions = [IRI_TYPE, ...curatedDatatypes.map((datatype) => datatype.term.value)];
const valueType = (option: string): ValueType =>
  option === IRI_TYPE
    ? { nodeKind: factory.namedNode(option) }
    : { datatype: factory.namedNode(option) };

/**
 * Adds a value of a predicate no shape declares to the group's focus node: the predicate (typed by
 * hand, IRIEditor's suggestions included), its type, and the value itself - filled in with an
 * editor for that type. The type goes on a synthetic property shape (sh:datatype or sh:nodeKind),
 * so the editors offered are the ones widget scoring finds for it, best first; the value is
 * written through that same shape. Mounted only while open, so every add starts empty.
 */
export default function AddPropertyModal({ group, onClose }: Props) {
  const { scoresGraph } = useEnvironment();
  const { activeInterfaceLanguage } = useInterfaceLanguage();
  const { activeLanguage } = useContentLanguage();
  const predicateLabelId = useId();
  const typeId = useId();
  const widgetId = useId();
  const valueLabelId = useId();
  const contentRef = useRef<HTMLDivElement>(null);

  const context = useMemo(
    () => ({ dataGraph: group.dataGraph, scoresGraph, widgetRegistry: group.widgetRegistry }),
    [group, scoresGraph],
  );
  const predicateShape = useMemo(() => syntheticPredicateShape(context), [context]);

  const [predicate, setPredicate] = useState<Term>(() => factory.namedNode(""));
  const [type, setType] = useState(curatedDatatypes[0].term.value);
  const [chosenWidget, setChosenWidget] = useState<string>();
  // The value is kept per type and editor: picking another one starts it from that editor's own
  // empty term again, as a value of one editor needn't fit the next.
  const [value, setValue] = useState<{ key: string; term: Term }>();

  // By its IRI: IRIEditor hands back a fresh term for every commit.
  const predicateIri =
    predicate.termType === "NamedNode" && predicate.value ? predicate.value : undefined;
  const valueShape = useMemo(
    () =>
      syntheticValueShape(
        context,
        group.focusNode,
        predicateIri ? factory.namedNode(predicateIri) : undefined,
        valueType(type),
      ),
    [context, group.focusNode, predicateIri, type],
  );

  // A widget that edits the property's whole value set itself (singleUnifiedWidget) has no single
  // term for this modal to hold until Save.
  const widgets = useWidgets(shui("editor"), valueShape).filter(
    ({ meta }) => !meta?.singleUnifiedWidget?.(valueShape),
  );
  const widget = widgets.find(({ iri }) => iri.value === chosenWidget) ?? widgets[0];
  const valueKey = `${type} ${widget?.iri.value}`;
  const term =
    value?.key === valueKey
      ? value.term
      : widget &&
        createDefaultTerm(widget.iri as NamedNode, valueShape, { contentLanguage: activeLanguage });

  // IRIEditor's own autoFocus runs before Modal's effect has called showModal(), while the dialog
  // is still hidden, so it can't take focus (see PredicateModal). This effect runs after Modal's.
  useEffect(() => {
    contentRef.current?.querySelector("input")?.focus();
  }, []);

  // IRIEditor (and text editors) commit typed text on blur, which a mousedown on this button
  // triggers before its click lands - so it can't be disabled while incomplete, or that mousedown
  // would never blur (see PredicateModal).
  const submit = () => {
    if (!predicateIri || !term || term.value === "") return;
    valueShape.addObject(term);
    onClose();
  };

  const widgetLabel = (iri: string) =>
    propertyLabel({
      term: factory.namedNode(iri),
      propertyShape: valueShape,
      languages: [activeInterfaceLanguage],
    });

  const typeLabel = (option: string) => {
    if (option === IRI_TYPE) {
      return <Localized id="add-property-group-type-iri">Link (IRI)</Localized>;
    }
    const curated = curatedDatatypes.find((datatype) => datatype.term.value === option);
    const name = localName(factory.namedNode(option)) ?? option;
    return curated ? <Localized id={curated.ftlId}>{name}</Localized> : name;
  };

  const Widget = widget?.Widget;

  return (
    <Modal
      open
      onClose={onClose}
      title={<Localized id="add-property-group-title">Add a property</Localized>}
    >
      <div ref={contentRef} className="st-add-property-modal">
        <FormElement
          labelId={predicateLabelId}
          label={<Localized id="add-property-group-predicate">Predicate</Localized>}
        >
          <IRIEditor
            shape={predicateShape}
            term={predicate}
            setTerm={setPredicate}
            labelledBy={predicateLabelId}
          />
        </FormElement>
        <FormElement
          htmlFor={typeId}
          label={<Localized id="add-property-group-type">Type</Localized>}
        >
          <SelectListbox
            triggerId={typeId}
            value={type}
            options={typeOptions}
            onChange={setType}
            renderTriggerContent={typeLabel}
            renderOption={typeLabel}
          />
        </FormElement>
        {widgets.length > 1 && widget && (
          <FormElement
            htmlFor={widgetId}
            label={<Localized id="add-property-group-widget">Widget</Localized>}
          >
            <SelectListbox
              triggerId={widgetId}
              value={widget.iri.value}
              options={widgets.map(({ iri }) => iri.value)}
              onChange={setChosenWidget}
              renderTriggerContent={widgetLabel}
              renderOption={widgetLabel}
            />
          </FormElement>
        )}
        {Widget && term && (
          <FormElement
            labelId={valueLabelId}
            label={<Localized id="add-property-group-value">Value</Localized>}
          >
            {/* The edit mode's own widget slot, so the editor is laid out as in the form. */}
            <div className="st-property-object__widget">
              <Widget
                // A fresh editor for every type and editor, as its own state belongs to its term.
                key={valueKey}
                shape={valueShape}
                term={term}
                setTerm={(next) => setValue({ key: valueKey, term: next })}
                labelledBy={valueLabelId}
              />
            </div>
          </FormElement>
        )}
        <ModalActions>
          <button type="button" className="st-button" onClick={onClose}>
            <Localized id="add-property-group-cancel">Cancel</Localized>
          </button>
          <button type="button" className="st-button st-button--primary" onClick={submit}>
            <Localized id="add-property-group-save">Save</Localized>
          </button>
        </ModalActions>
      </div>
    </Modal>
  );
}
