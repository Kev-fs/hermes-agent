"""SessionStore should not delete non-gateway sessions.json rows."""

import json
from datetime import datetime, timezone

from gateway.config import GatewayConfig, Platform
from gateway.session import SessionEntry, SessionStore


def test_session_store_preserves_companion_ui_rows_on_save(tmp_path):
    sessions_file = tmp_path / "sessions.json"
    companion_row = {
        "id": "mc-direct-1",
        "agentId": "wise-old-man",
        "label": "Direct chat",
        "createdAt": 1780530000000,
        "source": "mission-control",
        "messageCount": 2,
    }
    gateway_row = SessionEntry(
        session_key="agent:main:discord:dm:123",
        session_id="20260603_120000_abc123",
        created_at=datetime(2026, 6, 3, 12, 0, tzinfo=timezone.utc),
        updated_at=datetime(2026, 6, 3, 12, 1, tzinfo=timezone.utc),
        platform=Platform.DISCORD,
        chat_type="dm",
        display_name="Kev",
    ).to_dict()
    sessions_file.write_text(json.dumps({
        "mc-direct-1": companion_row,
        "agent:main:discord:dm:123": gateway_row,
    }), encoding="utf-8")

    store = SessionStore(sessions_dir=tmp_path, config=GatewayConfig())
    store._ensure_loaded()
    with store._lock:
        store._entries["agent:main:discord:dm:123"].total_tokens = 42
        store._save()

    saved = json.loads(sessions_file.read_text(encoding="utf-8"))
    assert saved["mc-direct-1"] == companion_row
    assert saved["agent:main:discord:dm:123"]["total_tokens"] == 42


def test_session_store_merges_companion_rows_added_after_start(tmp_path):
    sessions_file = tmp_path / "sessions.json"
    gateway_row = SessionEntry(
        session_key="agent:main:discord:dm:123",
        session_id="20260603_120000_abc123",
        created_at=datetime(2026, 6, 3, 12, 0, tzinfo=timezone.utc),
        updated_at=datetime(2026, 6, 3, 12, 1, tzinfo=timezone.utc),
        platform=Platform.DISCORD,
        chat_type="dm",
    ).to_dict()
    sessions_file.write_text(json.dumps({
        "agent:main:discord:dm:123": gateway_row,
    }), encoding="utf-8")

    store = SessionStore(sessions_dir=tmp_path, config=GatewayConfig())
    store._ensure_loaded()

    companion_row = {
        "id": "mc-direct-late",
        "agentId": "wise-old-man",
        "label": "Late direct chat",
        "createdAt": 1780530000000,
        "source": "mission-control",
        "messageCount": 1,
    }
    on_disk = json.loads(sessions_file.read_text(encoding="utf-8"))
    on_disk["mc-direct-late"] = companion_row
    sessions_file.write_text(json.dumps(on_disk), encoding="utf-8")

    with store._lock:
        store._entries["agent:main:discord:dm:123"].total_tokens = 7
        store._save()

    saved = json.loads(sessions_file.read_text(encoding="utf-8"))
    assert saved["mc-direct-late"] == companion_row
    assert saved["agent:main:discord:dm:123"]["total_tokens"] == 7


def test_gateway_entry_wins_over_passthrough_key(tmp_path):
    sessions_file = tmp_path / "sessions.json"
    sessions_file.write_text(json.dumps({
        "agent:main:discord:dm:123": {"id": "not-a-gateway-row", "label": "stale"},
    }), encoding="utf-8")

    store = SessionStore(sessions_dir=tmp_path, config=GatewayConfig())
    store._ensure_loaded()
    with store._lock:
        store._entries["agent:main:discord:dm:123"] = SessionEntry(
            session_key="agent:main:discord:dm:123",
            session_id="20260603_120000_def456",
            created_at=datetime(2026, 6, 3, 12, 0, tzinfo=timezone.utc),
            updated_at=datetime(2026, 6, 3, 12, 1, tzinfo=timezone.utc),
            platform=Platform.DISCORD,
            chat_type="dm",
        )
        store._save()

    saved = json.loads(sessions_file.read_text(encoding="utf-8"))
    assert saved["agent:main:discord:dm:123"]["session_id"] == "20260603_120000_def456"
    assert "label" not in saved["agent:main:discord:dm:123"]
