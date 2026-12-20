"""Every element of a full model in bpmn/ is in the project copy of every engine: same id, type and
name. Elements the copy adds (technical steps, error handling) are reported, not an error. Elements
which are missing or renamed are an error, except those named in INTENDED."""
import glob
import os
import sys
import xml.etree.ElementTree as ET

BPMN = "{http://www.omg.org/spec/BPMN/20100524/MODEL}"
SKIPPED = {"documentation", "extensionElements", "incoming", "outgoing", "laneSet", "lane", "flowNodeRef",
           "multiInstanceLoopCharacteristics", "standardLoopCharacteristics", "conditionExpression",
           "timerEventDefinition", "messageEventDefinition", "signalEventDefinition", "errorEventDefinition",
           "escalationEventDefinition", "terminateEventDefinition", "dataInputAssociation", "dataOutputAssociation",
           "ioSpecification", "property", "text", "textAnnotation", "association", "loopCardinality",
           "completionCondition", "script", "dataObjectReference", "dataObject", "dataStoreReference",
           "timeDuration", "timeCycle", "timeDate", "inputSet", "outputSet", "dataInput", "dataOutput"}

# (model, element id): why the copy differs from the full model on purpose.
INTENDED = {}


def elements(path):
    found = {}
    for node in ET.parse(path).getroot().iter():
        tag = node.tag.replace(BPMN, "")
        if not node.tag.startswith(BPMN) or tag in SKIPPED or "id" not in node.attrib:
            continue
        if tag in {"definitions", "process", "collaboration", "participant", "message", "signal", "error",
                   "escalation", "messageFlow"}:
            continue
        found[node.attrib["id"]] = (tag, node.attrib.get("name", ""))
    return found


def main():
    here = os.path.dirname(os.path.abspath(__file__))
    root = os.path.dirname(os.path.dirname(here))
    failed = False
    for full_path in sorted(glob.glob(os.path.join(root, "bpmn", "*.bpmn"))):
        name = os.path.basename(full_path)
        full = elements(full_path)
        copies = glob.glob(os.path.join(root, "*", "workflow-module", "src", "main", "resources", "*",
                                        "processes", "*", name))
        if not copies:
            print(f"bpmn-elements: no project copy of {name}")
            failed = True
        for copy_path in sorted(copies):
            engine = copy_path.split(os.sep)[-2]
            copy = elements(copy_path)
            missing = [i for i in full if i not in copy and (name, i) not in INTENDED]
            renamed = [i for i in full if i in copy and full[i] != copy[i] and (name, i) not in INTENDED]
            added = [i for i in copy if i not in full]
            for i in missing:
                print(f"bpmn-elements: {engine}/{name}: element {i} {full[i]} is missing")
            for i in renamed:
                print(f"bpmn-elements: {engine}/{name}: element {i} is {copy[i]} and not {full[i]}")
            if missing or renamed:
                failed = True
            if "-v" in sys.argv and added:
                print(f"{engine}/{name}: {len(added)} added: {', '.join(sorted(added))}")
            print(f"{engine}/{name}: {len(full)} of {len(full)} elements of the full model" if not (missing or renamed)
                  else f"{engine}/{name}: DIFFERS")
    sys.exit(1 if failed else 0)


main()
