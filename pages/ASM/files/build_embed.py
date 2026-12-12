#!/usr/bin/env python3
"""
build_embed.py -- bake an ASM or FSM design into a standalone simulator page.

Takes a design JSON (the same file the full editor's File > Save JSON writes) and
produces a self-contained HTML file: the chart is embedded as a JS constant, so
every visitor gets the authored design on every load. No server, no fetch, no
localStorage -- the page works from file://, an LMS upload, or an <iframe>.

The generator replaces one marked design assignment and keeps the application
code intact. FSM builds omit the optional remote font stylesheet for offline use.
The template decides what an embed shows via its `EMBED` constant.

    py build_embed.py designs/multiply.json
    py build_embed.py designs/*.json -o site/exercises
    py build_embed.py d.json --title "Exercise 3: Booth Multiplier"
    py build_embed.py d.json --no-synth        # drop the SYNTHESIZE panel
    py build_embed.py my_fsm.json             # detects FSM and its template

Run with --check to validate a design without writing anything.
"""

import argparse
import glob
import html
import json
import math
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
DEFAULT_OUTPUT = os.path.join(HERE, "embeds")

# Use the website's simulator for the chapter embeds. A standalone copy of
# this script can still use a local template, --template or ASM_TEMPLATE.
DEFAULT_TEMPLATES = [
    os.path.abspath(os.path.join(HERE, "..", "..", "..", "static_apps", "ASM_simulatEEE.html")),
    os.path.join(HERE, "ASM_simulatEEE.html"),
    os.path.expanduser(r"~\Downloads\ASM_simulatEEE.html"),
]

MARKER = "/*BUILD_EMBED_DESIGN*/"

# Keys carried into the embed. Anything else in the JSON is ignored, so a file
# saved by a newer editor still builds.
DESIGN_KEYS = [
    "blocks", "connections", "startBlockId", "userVars", "combDefaults",
    "regInitValues", "varBits", "varBitDefault", "varOrder", "simDisplayBase",
    "idCounter", "forcedRegisters", "forcedCombinational", "signedVars",
]
FSM_DESIGN_KEYS = [
    "version", "states", "transitions", "initialStateId", "inputBitsCount",
    "inputBits", "inputNames", "outputBitsCount", "outputNames",
    "simplifyOn", "flipFlopTypes", "excitationSortMode",
]


class DesignError(Exception):
    pass


def reject_constant(value):
    raise DesignError("non-finite JSON value: " + value)


def find_template(explicit, kind="asm"):
    if explicit:
        if not os.path.isfile(explicit):
            raise DesignError("template not found: %s" % explicit)
        return explicit
    env_name = kind.upper() + "_TEMPLATE"
    env = os.environ.get(env_name)
    if env and os.path.isfile(env):
        return env
    candidates = DEFAULT_TEMPLATES if kind == "asm" else [
        os.path.join(HERE, "FSM_simulatEEE.html"),
        os.path.join(os.path.expanduser("~"), "Downloads", "FSM_simulatEEE.html"),
    ]
    for path in candidates:
        if os.path.isfile(path):
            return path
    raise DesignError(
        "could not find %s_simulatEEE.html. Pass --template PATH, set "
        "%s, or put a copy next to build_embed.py.\nLooked in:\n  "
        % (kind.upper(), env_name) + "\n  ".join(candidates))


def validate_asm(design, name):
    """Catch authoring mistakes here rather than in a student's browser."""
    if not isinstance(design, dict):
        raise DesignError("%s: top level must be a JSON object" % name)

    blocks = design.get("blocks")
    conns = design.get("connections")
    if not isinstance(blocks, list) or not blocks:
        raise DesignError("%s: no 'blocks' array -- is this an ASM design file?" % name)
    if not isinstance(conns, list):
        raise DesignError("%s: 'connections' must be an array" % name)

    ids = set()
    for i, b in enumerate(blocks):
        if not isinstance(b, dict):
            raise DesignError("%s: block %d must be an object" % (name, i))
        bid = b.get("id")
        if not isinstance(bid, str) or not bid:
            raise DesignError("%s: block %d has no id" % (name, i))
        if bid in ids:
            raise DesignError("%s: duplicate block id %r" % (name, bid))
        if b.get("type") not in ("state", "decision", "output"):
            raise DesignError("%s: block %r has unknown type %r" % (name, bid, b.get("type")))
        ids.add(bid)

    for c in conns:
        if not isinstance(c, dict):
            raise DesignError("%s: connection must be an object" % name)
        for end in ("from", "to"):
            if not isinstance(c.get(end), str) or c.get(end) not in ids:
                raise DesignError("%s: connection %r points at missing block %r"
                                  % (name, c.get("id"), c.get(end)))

    states = [b for b in blocks if b.get("type") == "state"]
    if not states:
        raise DesignError("%s: design has no state box, so there is nothing to simulate" % name)

    start = design.get("startBlockId")
    if start and (not isinstance(start, str) or start not in ids):
        raise DesignError("%s: startBlockId %r is not a block in this design" % (name, start))
    if not start:
        print("  warning: no startBlockId; the simulator will start at the first state box")

    # Every state box should lead somewhere, or the run stops dead there.
    outgoing = set(c.get("from") for c in conns)
    stuck = [b.get("name") or b.get("id") for b in states if b.get("id") not in outgoing]
    if stuck:
        print("  warning: state box(es) with no outgoing connection: %s" % ", ".join(stuck))


def design_kind(design):
    if not isinstance(design, dict):
        raise DesignError("top level must be a JSON object")
    asm = "blocks" in design
    fsm = "states" in design
    if asm == fsm:
        raise DesignError("expected either an ASM 'blocks' or FSM 'states' design")
    return "asm" if asm else "fsm"


def validate_fsm(design, name):
    """Validate the authored fields carried into the FSM viewer.

    The template validates again at startup. Session/view/editor fields are
    intentionally excluded from the payload, so a saved mid-run view restarts.
    Limits and defaults mirror validateDesign() in FSM_simulatEEE.html.
    """
    def fail(message):
        raise DesignError("%s: %s" % (name, message))

    def number(value, default, low, high, label, integer=False):
        value = default if value is None else value
        if type(value) not in (int, float) or not low <= value <= high or not math.isfinite(value):
            fail("invalid " + label)
        if integer and int(value) != value:
            fail("invalid " + label)
        return int(value) if integer else value

    def bits(value, count, label, exact=False):
        if value is None:
            return
        if (not isinstance(value, list) or len(value) > count
                or (exact and len(value) != count)
                or any(type(v) not in (int, float) or v not in (0, 1) for v in value)):
            fail("invalid " + label)

    def label(value):
        if value is not None and (not isinstance(value, str)
                or len(value.encode("utf-16-le", errors="surrogatepass")) // 2 > 200):
            fail("names must be strings of at most 200 UTF-16 code units")

    if design.get("version") is not None and (type(design["version"]) not in (int, float) or design["version"] != 1):
        fail("unsupported FSM file version")
    inputs = number(design.get("inputBitsCount"), 1, 0, 6, "input count", True)
    outputs = number(design.get("outputBitsCount"), 1, 1, 16, "output count", True)
    states = design.get("states")
    transitions = design.get("transitions")
    if not isinstance(states, list) or not states:
        fail("design must contain at least one state")
    if len(states) > 64 or len(states) * 2**inputs > 1024:
        fail("design exceeds the state or transition limit")
    if not isinstance(transitions, dict):
        fail("transitions must be an object")
    ids = set()
    for state in states:
        if not isinstance(state, dict):
            fail("state must be an object")
        sid = state.get("id")
        if (not isinstance(sid, str) or not re.fullmatch(r"[A-Za-z][A-Za-z0-9_-]{0,63}", sid)
                or sid in ("constructor", "prototype") or sid in ids):
            fail("invalid or duplicate state ID")
        # The browser derives the next editing ID even in a viewer.
        if re.fullmatch(r"s[0-9]+", sid) and int(sid[1:]) + 1 > 9007199254740990:
            fail("state ID exceeds the generated state-counter limit")
        ids.add(sid)
        label(state.get("name"))
        if state.get("mode") not in (None, "moore", "mealy"):
            fail("invalid state mode")
        number(state.get("x"), 220, -1e6, 1e6, "state x")
        number(state.get("y"), 140, -1e6, 1e6, "state y")
        number(state.get("r"), 46, 1, 1000, "state radius")
        bits(state.get("outputs"), outputs, "state outputs")
    if any(sid not in ids for sid in transitions):
        fail("transitions reference an unknown source state")
    for sid in ids:
        entries = transitions.get(sid)
        if not isinstance(entries, list) or len(entries) != 2**inputs:
            fail("wrong transition count for " + sid)
        for entry in entries:
            if (not isinstance(entry, dict) or not isinstance(entry.get("to"), str)
                    or entry["to"] not in ids):
                fail("invalid transition target in " + sid)
            bits(entry.get("out"), outputs, "transition outputs")
            for key in ("startAngle", "endAngle", "cdx", "cdy", "cx", "cy", "loopDx", "loopDy"):
                number(entry.get(key), 0, -1e6, 1e6, key)
            for key in ("userStart", "userEnd", "userCurve", "userLoop"):
                if entry.get(key) is not None and type(entry[key]) is not bool:
                    fail("invalid " + key)
    initial = design.get("initialStateId")
    if initial is not None and (not isinstance(initial, str) or initial not in ids):
        fail("invalid initial state")
    bits(design.get("inputBits"), inputs, "input bits", exact=True)
    for key, count in (("inputNames", inputs), ("outputNames", outputs)):
        names = design.get(key)
        if names is not None:
            if not isinstance(names, list) or len(names) > count:
                fail("invalid " + key)
            for value in names:
                label(value)
    ff = design.get("flipFlopTypes")
    if ff is not None and (not isinstance(ff, list) or len(ff) > 6
                          or any(t not in ("D", "T", "SR", "JK") for t in ff)):
        fail("invalid flip-flop types")


def validate(design, name):
    kind = design_kind(design)
    (validate_fsm if kind == "fsm" else validate_asm)(design, name)
    return kind


def build(design, template_html, title=None, options=None):
    kind = validate(design, "design")
    template_kind = "fsm" if "/*BUILD_EMBED_KIND:fsm*/" in template_html else "asm"
    if kind != template_kind:
        raise DesignError("%s design requires a %s template" % (kind.upper(), kind.upper()))
    keys = FSM_DESIGN_KEYS if kind == "fsm" else DESIGN_KEYS
    payload = {k: design[k] for k in keys if k in design}
    # Per-build feature switches, read by the template's embedOpt(). Omitted
    # when empty so a default build stays byte-identical to previous ones.
    if options:
        payload["options"] = options
    # separators=(',',':') keeps the injected line compact; the design can be
    # large and this is the only line the generator writes.
    blob = json.dumps(payload, separators=(",", ":"), allow_nan=False)
    # </script> inside a string literal would end the script element early.
    # Escape all '<' characters too: '<!--<script>' can otherwise put the HTML
    # parser in double-escaped script state even without a literal closing tag.
    blob = blob.replace("<", "\\u003c").replace(">", "\\u003e").replace("&", "\\u0026")

    line = "const EMBED = %s; %s" % (blob, MARKER)
    pattern = re.compile(r"^const EMBED = [^\r\n]*?%s\r?$" % re.escape(MARKER), re.M)
    out, n = pattern.subn(lambda _m: line, template_html)
    if n != 1:
        raise DesignError(
            "expected exactly one %s marker in the template, found %d. "
            "Has the template's embed-mode block been removed?" % (MARKER, n))

    if kind == "fsm":
        # Use the template's fallback fonts so the generated FSM has no external
        # assets, including when opened offline or in a sandboxed iframe.
        out = re.sub(r'<link\b[^>]*href="https://fonts\.googleapis\.com/[^>]*>\s*', "", out)

    if title:
        out, tn = re.subn(r"<title>.*?</title>",
                          lambda _m: "<title>%s</title>" % html.escape(title),
                          out, count=1, flags=re.S)
        if not tn:
            print("  warning: template has no <title> to replace")
    return out


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__,
                                 formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("designs", nargs="+", help="design JSON file(s); globs allowed")
    ap.add_argument("-o", "--out", default=DEFAULT_OUTPUT,
                    help="output directory (default: embeds beside this script)")
    ap.add_argument("-t", "--template", help="path to the matching ASM or FSM simulator template")
    ap.add_argument("--title", help="<title> for the generated page (single design only)")
    ap.add_argument("--no-synth", action="store_true",
                    help="hide the SYNTHESIZE button and panel in the generated page")
    ap.add_argument("--check", action="store_true",
                    help="validate the design(s) and exit without writing")
    args = ap.parse_args(argv)

    paths = []
    for pattern in args.designs:
        hits = sorted(glob.glob(pattern))
        if not hits:
            print("error: no file matches %s" % pattern, file=sys.stderr)
            return 1
        paths.extend(hits)

    if args.title and len(paths) > 1:
        print("error: --title applies to a single design", file=sys.stderr)
        return 1

    if args.no_synth:
        print("options: SYNTHESIZE panel hidden")

    failures = 0
    templates = {}
    destinations = set()
    for path in paths:
        name = os.path.basename(path)
        print("\n%s" % name)
        try:
            with open(path, encoding="utf-8-sig") as fh:
                design = json.load(fh, parse_constant=reject_constant)
            kind = design_kind(design)
            template_path = find_template(args.template, kind)
            if template_path not in templates:
                with open(template_path, encoding="utf-8") as fh:
                    templates[template_path] = fh.read()
                print("template: %s" % template_path)
            options = {"synth": False} if args.no_synth else {}
            rendered = build(design, templates[template_path], args.title, options)
            dest = os.path.join(args.out, os.path.splitext(name)[0] + ".html")
            canonical = os.path.normcase(os.path.abspath(dest))
            if canonical in destinations:
                raise DesignError("duplicate output name: " + dest)
            if canonical in {os.path.normcase(os.path.abspath(p)) for p in paths + [template_path]}:
                raise DesignError("output would overwrite a source/template: " + dest)
            destinations.add(canonical)
            if args.check:
                if kind == "fsm":
                    print("  ok (%d states, %d transitions)" % (len(design["states"]),
                          sum(len(v) for v in design["transitions"].values())))
                else:
                    print("  ok (%d blocks, %d connections)"
                          % (len(design["blocks"]), len(design["connections"])))
                continue
            os.makedirs(args.out, exist_ok=True)
            with open(dest, "w", encoding="utf-8", newline="") as fh:
                fh.write(rendered)
            print("  -> %s (%.0f KB)" % (dest, len(rendered) / 1024))
        except json.JSONDecodeError as e:
            print("  error: not valid JSON -- %s" % e, file=sys.stderr)
            failures += 1
        except (DesignError, OSError, ValueError) as e:
            print("  error: %s" % e, file=sys.stderr)
            failures += 1

    if failures:
        print("\n%d of %d failed" % (failures, len(paths)), file=sys.stderr)
    return 1 if failures else 0


if __name__ == "__main__":
    sys.exit(main())
