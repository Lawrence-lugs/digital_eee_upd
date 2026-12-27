"""Rebuild the Chapter 3 and 4 ASM pages with python -B build_chapters.py.

Chapter 4 uses the three downloadable JSON designs. The other charts are
defined below. The hand-authored hardware explorer stays in embeds/circuit.html.
Run node verify-embeds.cjs with Playwright and Chrome to check the examples.
"""
import json
from pathlib import Path

import build_embed

HERE = Path(__file__).resolve().parent
OUT = Path(build_embed.DEFAULT_OUTPUT)


def state(name, y, code="", x=0):
    return dict(id=name, type="state", name=name, code=code, x=x, y=y, w=140, h=70)


def decision(test, y, x=5):
    return dict(id="D0", type="decision", name="D0", code=test, x=x, y=y, w=130, h=84)


def conditional(code, y, x=0, w=140):
    return dict(id="C0", type="output", name="C0", code=code, x=x, y=y, w=w, h=52)


def wire(source, target, branch="", mx=None, my=None):
    return dict(**{"from": source, "to": target}, label=branch, mx=mx, my=my,
                loopOff=dict(dx=76, dy=-74) if source == target else None)


def chart(blocks, connections, inputs=None, registers=None, outputs=None, bits=()):
    inputs = inputs or {}
    registers = registers or {}
    outputs = outputs or {}
    return dict(version=6, blocks=blocks, startBlockId=blocks[0]["id"],
                connections=[dict(c, id=f"c{i}") for i, c in enumerate(connections)],
                userVars=inputs, regInitValues=registers, combDefaults=outputs,
                forcedRegisters=list(registers), forcedCombinational=list(outputs),
                varOrder=[*inputs, *registers, *outputs], signedVars=[],
                varBits=dict.fromkeys(bits, 1), varBitDefault=8, simDisplayBase="dec",
                idCounter=100)


def chapter_three():
    yield "declarations", "Variable declarations", chart(
        [state("S0", 0, "A = A + 1\noutBit = Flag"), state("S1", 128)],
        [wire("S0", "S1"), wire("S1", "S1")],
        {"Flag": 0}, {"A": 0}, {"outBit": 0}, ("Flag", "outBit"))
    yield "decision", "Reading a register", chart(
        [state("S0", 0, "B = B - 1"), decision("B == 1", 118),
         state("S1", 280, x=-135), state("S2", 280, x=135)],
        [wire("S0", "D0"), wire("D0", "S1", "true", -65, 160),
         wire("D0", "S2", "false", 205, 160), wire("S1", "S1"), wire("S2", "S2")],
        registers={"B": 1})
    yield "active-path", "Selecting a path", chart(
        [state("S0", 0), decision("Flag == 1", 112),
         conditional("outBit = 1\nB = 0", 128, 218),
         state("S1", 280), state("S2", 280, x=218)],
        [wire("S0", "D0"), wire("D0", "S1", "false", 70, 243),
         wire("D0", "C0", "true", 176, 154), wire("C0", "S2"),
         wire("S1", "S1"), wire("S2", "S2")],
        {"Flag": 0}, {"B": 5}, {"outBit": 0}, ("Flag", "outBit"))
    yield "hold", "Hold, default and reset", chart(
        [state("S0", 0), state("SET", 140, "A = 5\ndone = 1")],
        [wire("S0", "SET"), wire("SET", "S0", "", 141, 105)],
        registers={"A": 0}, outputs={"done": 0}, bits=("done",))
    for registered in (False, True):
        pair = {"grant": 0, "ready": 0}
        kind = "registered" if registered else "combinational"
        yield kind, kind.capitalize() + " outputs", chart(
            [state("WAIT", 0, "ready = 1"), decision("request == 1", 120, 55),
             conditional("grant = 1", 265, 50)],
            [wire("WAIT", "D0"), wire("D0", "WAIT", "false", 22, 132),
             wire("D0", "C0", "true", 120, 248), wire("C0", "WAIT", "", 274, 146)],
            {"request": 0}, pair if registered else {}, {} if registered else pair,
            ("request", "grant", "ready"))
    yield "enable", "Register enable", chart(
        [state("RUN", 0, x=60), decision("enable == 1", 120, 17),
         conditional("count = count + 1", 265, 0, 164)],
        [wire("RUN", "D0"), wire("D0", "RUN", "false", 180, 132),
         wire("D0", "C0", "true", 82, 248), wire("C0", "RUN", "", -58, 146)],
        {"enable": 0}, {"count": 0}, bits=("enable",))
    for slug, code in (("swap", "A = B\nB = A"), ("swap-reversed", "B = A\nA = B")):
        yield slug, "Concurrent swap", chart(
            [state("SWAP", 0, code), state("DONE", 132)],
            [wire("SWAP", "DONE"), wire("DONE", "DONE")], registers={"A": 3, "B": 9})


def chapter_four():
    for name, title in (("factorial", "Factorial"), ("request", "Request counter"),
                        ("multiplier", "Repeated addition")):
        design = json.loads((HERE / (name + ".json")).read_text(encoding="utf-8-sig"))
        yield name, title, design
        if name == "multiplier":
            yield "multiplier-eight", title + " (8-bit)", {
                **design, "varBits": {**design["varBits"], "a": 8, "result": 8}
            }

    yield "verilog", "Single-state request counter", chart(
        [state("WAIT", 0), decision("request == 1", 120, 55),
         conditional("accepted = 1\ncount = count + 1", 265, 38, 164)],
        [wire("WAIT", "D0"), wire("D0", "WAIT", "false", 22, 132),
         wire("D0", "C0", "true", 120, 248), wire("C0", "WAIT", "", 274, 146)],
        {"request": 0}, {"count": 0}, {"accepted": 0}, ("request", "accepted"))


if __name__ == "__main__":
    OUT.mkdir(exist_ok=True)
    template = Path(build_embed.find_template(None)).read_text(encoding="utf-8")
    for slug, title, design in (*chapter_three(), *chapter_four()):
        page = build_embed.build(design, template, title + " · Algorithmic State Machine Simulator")
        dest = OUT / (slug + ".html")
        dest.write_text(page, encoding="utf-8", newline="\n")
        print(dest.name)
