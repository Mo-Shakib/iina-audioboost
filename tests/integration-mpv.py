#!/usr/bin/env python3
"""Optional development check against IINA's actual libmpv, with null A/V output."""
import ctypes as C
import json
import math
import os
from pathlib import Path
import struct
import subprocess
import sys
import tempfile
import time
import wave

ROOT = Path(__file__).resolve().parent.parent
LIBRARY = os.environ.get("AUDIOBOOST_LIBMPV", "/Applications/IINA.app/Contents/Frameworks/libmpv.2.dylib")
if sys.platform == "darwin" and not os.environ.get("AUDIOBOOST_DYLD_READY"):
    # The framework uses @rpath references; configure dyld before Python starts.
    environment = dict(os.environ, AUDIOBOOST_DYLD_READY="1")
    environment["DYLD_LIBRARY_PATH"] = str(Path(LIBRARY).parent) + ":" + environment.get("DYLD_LIBRARY_PATH", "")
    os.execve(sys.executable, [sys.executable, *sys.argv], environment)
mpv = C.CDLL(LIBRARY)
mpv.mpv_create.restype = C.c_void_p
mpv.mpv_initialize.argtypes = [C.c_void_p]
mpv.mpv_initialize.restype = C.c_int
mpv.mpv_set_option_string.argtypes = [C.c_void_p, C.c_char_p, C.c_char_p]
mpv.mpv_set_option_string.restype = C.c_int
mpv.mpv_command.argtypes = [C.c_void_p, C.POINTER(C.c_char_p)]
mpv.mpv_command.restype = C.c_int
mpv.mpv_get_property.argtypes = [C.c_void_p, C.c_char_p, C.c_int, C.c_void_p]
mpv.mpv_get_property.restype = C.c_int
mpv.mpv_terminate_destroy.argtypes = [C.c_void_p]
mpv.mpv_free_node_contents.argtypes = [C.c_void_p]

class Node(C.Structure):
    pass

class NodeList(C.Structure):
    _fields_ = [("num", C.c_int), ("values", C.POINTER(Node)), ("keys", C.POINTER(C.c_char_p))]

class NodeUnion(C.Union):
    _fields_ = [("string", C.c_char_p), ("flag", C.c_int), ("int64", C.c_int64), ("double", C.c_double), ("list", C.POINTER(NodeList))]

Node._fields_ = [("u", NodeUnion), ("format", C.c_int)]

def convert(node):
    if node.format == 1:
        return node.u.string.decode()
    if node.format == 3:
        return bool(node.u.flag)
    if node.format == 4:
        return node.u.int64
    if node.format == 5:
        return node.u.double
    if node.format in (7, 8):
        values = node.u.list.contents
        result = [convert(values.values[i]) for i in range(values.num)]
        return result if node.format == 7 else {values.keys[i].decode(): result[i] for i in range(values.num)}
    return None

def check(code):
    if code < 0:
        raise AssertionError(f"libmpv returned error {code}")

handle = mpv.mpv_create()
assert handle

def get(name):
    node = Node()
    code = mpv.mpv_get_property(handle, name.encode(), 6, C.byref(node))
    if code < 0:
        return None
    try:
        return convert(node)
    finally:
        mpv.mpv_free_node_contents(C.byref(node))

def command(*args):
    strings = (C.c_char_p * (len(args) + 1))(*[s.encode() for s in args], None)
    return mpv.mpv_command(handle, strings)

generated = subprocess.check_output(["node", "-e", "const s=require('./src/settings.js'),f=require('./src/filters.js'); console.log(JSON.stringify({label:f.LABEL,presets:s.PRESETS.map(p=>({id:p.id,graph:f.buildGraph(s.selectPreset(s.DEFAULTS,p.id))}))}))"], cwd=ROOT)
data = json.loads(generated)
label = data["label"]
try:
    for key, value in {"config": "no", "ao": "null", "vo": "null", "idle": "yes", "pause": "yes", "keep-open": "yes"}.items():
        check(mpv.mpv_set_option_string(handle, key.encode(), value.encode()))
    check(mpv.mpv_initialize(handle))
    with tempfile.TemporaryDirectory(prefix="audioboost-mpv-") as directory:
        media = Path(directory) / "test.wav"
        with wave.open(str(media), "wb") as output:
            output.setparams((2, 2, 48000, 0, "NONE", "not compressed"))
            output.writeframes(b"".join(struct.pack("<hh", *([int(1000 * math.sin(2 * math.pi * 440 * i / 48000))] * 2)) for i in range(48000)))
        check(command("loadfile", str(media)))
        deadline = time.monotonic() + 5
        while not get("audio-out-params") and time.monotonic() < deadline:
            time.sleep(0.02)
        assert get("audio-out-params"), "Audio output not initialized"
        check(command("af", "add", "@third_party:lavfi=[volume=0.5]"))
        for preset in data["presets"]:
            graph = preset["graph"]
            if not graph:
                continue
            spec = f"@{label}:lavfi=[{graph}]"
            for _ in range(3):
                check(command("af", "add", spec))
                filters = get("af")
                owned = [f for f in filters if f.get("label") == label]
                assert len(owned) == 1, filters
                assert owned[0]["name"] == "lavfi" and owned[0]["params"]["graph"] == graph, owned
                assert owned[0].get("enabled", True), owned
                assert any(f.get("label") == "third_party" for f in filters), filters
            print(f"PASS libmpv preset: {preset['id']} (replace + native read-back)")
        # A missing libavfilter must fail without damaging someone else's filter.
        assert command("af", "add", f"@{label}:lavfi=[audioboost_nonexistent_filter]") < 0
        check(command("af", "remove", "@" + label))
        assert [f["label"] for f in get("af")] == ["third_party"]
        print("PASS rejected filter, labeled cleanup and unrelated filter preservation")
        check(command("stop"))
finally:
    mpv.mpv_terminate_destroy(handle)
