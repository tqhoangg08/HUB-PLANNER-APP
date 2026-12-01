"""Build a deterministic, separately identified privacy derivative from the sealed v478 capsule."""

import io
import json
from pathlib import Path
import stat
import subprocess
import sys
from zipfile import ZipFile, ZipInfo, ZIP_STORED

from importlib.util import module_from_spec, spec_from_file_location

ROOT = Path(__file__).resolve().parents[1]
SPEC = spec_from_file_location("asset_gate", ROOT / "scripts/verify-and-package-v478-artifact.py")
gate = module_from_spec(SPEC)
SPEC.loader.exec_module(gate)


def canonical(value):
    return (json.dumps(value, sort_keys=True, ensure_ascii=True, separators=(",", ":")) + "\n").encode()


def derive(original, destination):
    parent = gate.decode_json((ROOT / "docs/public-release-assets-v478.json").read_bytes())
    source = gate.inspect_capsule(original.read_bytes(), parent)
    identity = parent["servingRelease"]
    old_manifest = gate.decode_json(source.pop("manifest.json"))
    module_inputs = {name: body.decode() if name.endswith((".js", ".mjs", ".css")) else None
                     for name, body in source.items()}
    result = subprocess.run(["node", str(ROOT / "scripts/derive-v478-privacy-modules.mjs")],
                            input=canonical(module_inputs), stdout=subprocess.PIPE, check=True)
    output = gate.decode_json(result.stdout)
    redirects = output["redirects"]
    if set(redirects) != gate.RETIRED_ASSETS:
        raise ValueError("DERIVATIVE_RETIRED_ASSET_MISMATCH")
    for retired in redirects:
        del source[retired]
    for path, body in output["revisions"].items():
        if path in source or path not in redirects.values():
            raise ValueError("DERIVATIVE_PATH_COLLISION")
        source[path] = body.encode()
    assets = {name: gate.digest(body) for name, body in source.items() if name not in parent["auxiliaryAssets"]}
    for name, expected in old_manifest["assets"].items():
        if name not in redirects and assets[name] != expected:
            raise ValueError("SAFE_ASSET_CHANGED")
    manifest = canonical({"schema": 2, **identity, "parentCapsuleSha256": parent["capsuleSha256"],
                          "redirects": redirects, "assets": assets})
    out = io.BytesIO()
    with ZipFile(out, "w") as archive:
        for path, body in sorted({**source, "manifest.json": manifest}.items()):
            entry = ZipInfo(path, (1980, 1, 1, 0, 0, 0))
            entry.create_system = 3
            entry.external_attr = (stat.S_IFREG | 0o644) << 16
            entry.compress_type = ZIP_STORED
            archive.writestr(entry, body)
    capsule = out.getvalue()
    pin = {"schema": 2, "servingRelease": identity, "parentCapsuleSha256": parent["capsuleSha256"],
           "manifestSha256": gate.digest(manifest), "assetCount": len(assets),
           "capsuleSha256": gate.digest(capsule), "auxiliaryAssets": parent["auxiliaryAssets"],
           "redirects": redirects, "dependencyGraphSha256": gate.digest(canonical(output["edges"]))}
    gate.inspect_capsule(capsule, pin)
    destination.mkdir(parents=False, exist_ok=False)
    (destination / gate.CAPSULE).write_bytes(capsule)
    (destination / "public-release-assets-v478-privacy.json").write_bytes(canonical(pin))
    (destination / "dependency-edges.json").write_bytes(canonical(output["edges"]))


if __name__ == "__main__":
    derive(Path(sys.argv[1]), Path(sys.argv[2]))
