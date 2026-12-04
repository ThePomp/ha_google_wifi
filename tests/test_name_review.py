"""All divergent labels are reviewable; protected labels need explicit consent."""
import copy
from unittest.mock import AsyncMock

import pytest
from gwi_test.management import name_proposals
from homeassistant.core import Context
from homeassistant.exceptions import HomeAssistantError
from homeassistant.helpers import device_registry
from test_ha import real_hass as real_hass
from test_management import call, carrier
from test_naming import MAC, NAME, setup_names


def record(**values):
    return {"id": "fictional-shelly", "name": "Example relay", "macs": [MAC],
            "manufacturer": "Shelly", "model": "Shelly 1PM Gen4", **values}


@pytest.mark.parametrize("label,kind,automatic", [
    ("Unnamed Device", "generic", True),
    ("Shelly1PMG4-020000deadb*", "factory", True),
    ("shelly1pmg4-020000000001", "factory", True),
    ("Shelly1PMG4-010000deadb*", "personalized", False),
    ("Shelly2PMG4-020000deadb*", "personalized", False),
    ("Shelly-Example-020000000001", "personalized", False),
    ("Example-relay", "personalized", False),
    ("My custom Google name", "personalized", False),
    ("example relay", "personalized", False),
])
def test_all_valid_differences_are_proposed_with_their_review_boundary(label, kind, automatic):
    clients = {"station": {"google_name": label, "mac_address": MAC}}
    original = copy.deepcopy(clients)
    rows, skipped = name_proposals(clients, [record()])
    assert len(rows) == 1 and not skipped
    assert rows[0]["name_kind"] == kind
    assert rows[0]["automatic_eligible"] is automatic
    assert rows[0]["manual_review_required"] is not automatic
    assert clients == original


@pytest.mark.parametrize("values", [{"manufacturer": None}, {"manufacturer": "Other"}, {"model": "Shelly 2PM Gen4"}, {"model": None}])
def test_a_factory_looking_label_without_matching_manufacturer_and_model_stays_protected(values):
    rows, _ = name_proposals({"station": {"google_name": "Shelly1PMG4-020000deadb*", "mac_address": MAC}}, [record(**values)])
    assert rows[0]["name_kind"] == "personalized" and rows[0]["manual_review_required"]


@pytest.mark.parametrize("target", ["Unnamed Device", "shelly1pmg4-020000000001", "02:00:00:00:00:01"])
def test_a_default_ha_name_is_reviewable_but_never_an_automatic_target(target):
    rows, _ = name_proposals({"station": {"google_name": "My Google name", "mac_address": MAC}}, [record(name=target)])
    assert rows[0]["proposed_name"] == target and rows[0]["manual_review_required"]


def test_equal_labels_and_invalid_targets_do_not_create_actions():
    for target, reason in [("My Google name", "already_matches"), (" ", "unsuitable_ha_name"), ("Bad\x7fname", "unsuitable_ha_name")]:
        rows, skipped = name_proposals({"station": {"google_name": "My Google name", "mac_address": MAC}}, [record(name=target)])
        assert not rows and skipped == {reason: 1}


def test_long_ha_names_stay_reviewable_for_a_shorter_edited_google_label():
    target = "Fictional hallway entrance switch with a long HA name"
    rows, skipped = name_proposals({"station": {"google_name": "Unnamed Device", "mac_address": MAC}}, [record(name=target)])
    assert not skipped and rows[0]["proposed_name"] == target
    assert rows[0]["automatic_eligible"] is False
    assert rows[0]["manual_review_required"] is False


async def personalized_setup(hass, monkeypatch):
    entry, provider, identity, writer, device, snapshot = await setup_names(hass, monkeypatch)
    provider.update(name="My custom Google name", raw_name="My custom Google name", automatic_name="Unnamed Device")
    for network in snapshot["networks"].values():
        network["clients"]["client0"].update(google_name=provider["name"], name=provider["name"])
    await entry.runtime_data.async_refresh()
    return entry, provider, identity, writer, device


async def test_protected_name_needs_manual_service_consent_and_no_setting_is_enabled(real_hass, monkeypatch):
    from types import SimpleNamespace

    entry, provider, identity, writer, _ = await personalized_setup(real_hass, monkeypatch)
    real_hass.auth = SimpleNamespace(async_get_user=AsyncMock(return_value=SimpleNamespace(is_admin=True)))
    target = carrier(real_hass, "client", "point").entity_id
    payload = {"entity_id": target, "expected_google_name": provider["name"], "expected_mac": MAC, "expected_ha_name": NAME}
    with pytest.raises(HomeAssistantError, match="explicit manual approval"):
        await call(real_hass, "rename_client", payload, Context(user_id="admin"))
    writer.assert_not_awaited()
    identity.assert_not_awaited()
    with pytest.raises(HomeAssistantError, match="interactive"):
        await call(real_hass, "rename_client", {**payload, "allow_personalized": True})
    result = await call(real_hass, "rename_client", {**payload, "allow_personalized": True}, Context(user_id="admin"))
    assert result["name_result"]["state"] == "verified"
    assert result["name_result"]["manual_override"] is True
    assert result["rename"]["enabled"] is False
    assert writer.call_count == 1
    assert await real_hass.config_entries.async_unload(entry.entry_id)


async def test_automatic_work_and_direct_automatic_calls_cannot_override_a_personalized_label(real_hass, monkeypatch):
    entry, provider, identity, writer, _ = await personalized_setup(real_hass, monkeypatch)
    names = entry.runtime_data.names
    await names.async_set_enabled("home", True)
    await names.async_automatic()
    identity.assert_not_awaited()
    writer.assert_not_awaited()
    assert names.response("home")["history"] == []
    with pytest.raises(HomeAssistantError, match="explicit manual approval"):
        await names.async_rename("home", "client0", provider["name"], MAC, NAME, automatic=True, allow_personalized=True)
    writer.assert_not_awaited()
    assert await real_hass.config_entries.async_unload(entry.entry_id)


async def test_factory_shelly_proposal_uses_live_ha_model_evidence_without_enabling_naming(real_hass, monkeypatch):
    entry, provider, _, writer, device, snapshot = await setup_names(real_hass, monkeypatch)
    device_registry.async_get(real_hass).async_update_device(device.id, manufacturer="Shelly", model="Shelly 1PM Gen4")
    label = "Shelly1PMG4-020000deadb*"
    provider.update(name=label, raw_name=label, automatic_name=label)
    snapshot["networks"]["home"]["clients"]["client0"].update(name=label, google_name=label)
    await entry.runtime_data.async_refresh()
    view = await call(real_hass, "get_management", {"entity_id": carrier(real_hass, "network", "diagnosis").entity_id})
    assert view["name_candidates"][0]["name_kind"] == "factory"
    assert not view["name_candidates"][0]["manual_review_required"]
    assert not view["rename"]["enabled"]
    writer.assert_not_awaited()
    await entry.runtime_data.names.async_set_enabled("home", True)
    await entry.runtime_data.names.async_automatic()
    assert writer.call_count == 1
    assert entry.runtime_data.names.response("home")["history"][0]["automatic"] is True
    assert await real_hass.config_entries.async_unload(entry.entry_id)
