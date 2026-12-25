import json
import os
import shutil
import subprocess
from pathlib import Path

import pytest

SCRIPT = Path(__file__).parent.parent / "scripts" / "set-passcode.sh"
OLD = "SPOTIFY_CLIENT_ID=abc\nSTRUM_PASSCODE=the-old-one\nBLOB_READ_WRITE_TOKEN=xyz\n"
FAKES = {  # each call is one line of calls.log
    "npx": 'echo "npx $*" >> "$LOG"\ncase "$*" in *" deploy "*) exit "${DEPLOY_EXIT:-0}" ;; *) cat > /dev/null; echo "Added" ;; esac\n',
    "curl": 'echo "curl $*" >> "$LOG"\nprintf %s "${CURL_CODE:-204}"\nexit "${CURL_EXIT:-0}"\n',
    "sleep": "exit 0\n",
}


@pytest.fixture
def run(tmp_path):
    """run(typed, *args, **fakes): the script in a copy of the project, with npx, curl and sleep replaced."""
    (tmp_path / "scripts").mkdir()
    (tmp_path / "bin").mkdir()
    shutil.copy(SCRIPT, tmp_path / "scripts")
    (tmp_path / ".env").write_text(OLD)
    for name, body in FAKES.items():
        (tmp_path / "bin" / name).write_text("#!/bin/bash\n" + body)
        (tmp_path / "bin" / name).chmod(0o755)

    def go(typed="", *args, **fakes):
        env = os.environ | {"PATH": f"{tmp_path / 'bin'}:{os.environ['PATH']}", "LOG": str(tmp_path / "calls.log")} | fakes
        r = subprocess.run(["bash", str(tmp_path / "scripts" / "set-passcode.sh"), *args], input=typed, env=env,
                           capture_output=True, text=True, timeout=60)
        r.said = (r.stdout + r.stderr).strip()
        r.env = (tmp_path / ".env").read_text()
        r.calls = (tmp_path / "calls.log").read_text().splitlines() if (tmp_path / "calls.log").exists() else []
        return r
    return go


NEW = "correct horse 42"
TWICE = f"{NEW}\n{NEW}\n"


def test_a_new_passcode_is_saved_deployed_and_checked(run):
    r = run(TWICE)
    assert r.returncode == 0, r.said
    assert sorted(r.env.splitlines()) == ["BLOB_READ_WRITE_TOKEN=xyz", "SPOTIFY_CLIENT_ID=abc", f"STRUM_PASSCODE={NEW}"]
    assert sum(" deploy " in c for c in r.calls) == 1
    assert json.dumps({"passcode": NEW}) in next(c for c in r.calls if c.startswith("curl"))
    assert NEW not in r.said


def test_the_passcode_already_in_env_can_be_used(run):
    r = run("", "--from-env")
    assert r.returncode == 0, r.said
    assert r.env == OLD
    assert '"the-old-one"' in next(c for c in r.calls if c.startswith("curl"))


@pytest.mark.parametrize("typed", ["short\nshort\n", "\n\n", f"{NEW}\nsomething else\n"])
def test_a_short_or_mistyped_passcode_changes_nothing(run, typed):
    r = run(typed)
    assert r.returncode == 1
    assert "Nothing changed" in r.said
    assert r.env == OLD and r.calls == []


@pytest.mark.parametrize("broken", [
    {"DEPLOY_EXIT": "1", "CURL_CODE": "401"},  # the live site still has the old passcode
    {"CURL_EXIT": "7", "CURL_CODE": "000"},  # no connection
    {"CURL_CODE": "401"},
], ids=["deploy fails", "site not reached", "site refuses"])
def test_a_deploy_or_check_that_fails_is_reported(run, broken):
    r = run(TWICE, **broken)
    assert r.returncode == 1
    last = r.said.splitlines()[-1]
    assert any(word in last.lower() for word in ("fail", "could not", "refuses")), last  # not just "Redeploying…", then silence
    assert "Done." not in r.said
