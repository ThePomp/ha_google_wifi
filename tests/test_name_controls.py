"""Exercise custom targets, durable local acceptance and native device controls."""

from types import SimpleNamespace
from unittest.mock import AsyncMock

import pytest
from homeassistant.core import Context
from homeassistant.exceptions import HomeAssistantError
from homeassistant.helpers import device_registry
from test_ha import real_hass as real_hass
from test_management import call, carrier
from test_naming import MAC, NAME, OLD, setup_names


def user(is_admin=True):
    return SimpleNamespace(is_admin=is_admin, permissions=SimpleNamespace(check_entity=lambda *args: True))


def admin(hass):
    hass.auth = SimpleNamespace(async_get_user=AsyncMock(return_value=user()))
    return Context(user_id="admin")


def preview(hass, **values):
    return {"entity_id": carrier(hass, "client", "point").entity_id, "expected_google_name": OLD,
            "expected_mac": MAC, "expected_ha_name": NAME, **values}


async def test_custom_target_is_independent_of_ha_identity_and_is_accepted_after_verification(real_hass, monkeypatch):
    entry, provider, _, writer, _, _ = await setup_names(real_hass, monkeypatch)
    context = admin(real_hass)
    response = await call(real_hass, "rename_client", preview(real_hass, new_name="My preferred label"), context)
    assert response["name_result"]["state"] == "verified"
    assert response["name_candidates"] == []
    assert response["accepted_names"][0]["google_name"] == "My preferred label"
    assert response["rename"]["enabled"] is False
    assert provider["name"] == "My preferred label" and writer.call_count == 1
    assert entry.runtime_data.names.response("other")["history"] == []
    assert await real_hass.config_entries.async_unload(entry.entry_id)


@pytest.mark.parametrize("value", ["", "   ", "x" * 33, "\U0001f600" * 17, "Bad\nname", "\tname", "Bad\x7fname", "Bad\u200bname"])
async def test_invalid_custom_names_never_read_or_write_google(real_hass, monkeypatch, value):
    entry, _, identity, writer, _, _ = await setup_names(real_hass, monkeypatch)
    with pytest.raises(HomeAssistantError, match="printable"):
        await call(real_hass, "rename_client", preview(real_hass, new_name=value), admin(real_hass))
    identity.assert_not_awaited()
    writer.assert_not_awaited()
    assert not entry.runtime_data.names.network("home").get("accepted")
    assert await real_hass.config_entries.async_unload(entry.entry_id)


@pytest.mark.parametrize("value", ["x" * 32, "\U0001f600" * 16])
async def test_exact_google_length_boundary_is_accepted_without_changing_the_target(real_hass, monkeypatch, value):
    entry, provider, _, writer, _, _ = await setup_names(real_hass, monkeypatch)
    result = await call(real_hass, "rename_client", preview(real_hass, new_name=value), admin(real_hass))
    assert result["name_result"]["state"] == "verified"
    assert provider["name"] == value and writer.call_count == 1
    assert carrier(real_hass, "client", "google_name_draft").attributes["max"] == 32
    assert await real_hass.config_entries.async_unload(entry.entry_id)


async def test_custom_target_cannot_bypass_a_changed_ha_match(real_hass, monkeypatch):
    entry, _, identity, writer, device, _ = await setup_names(real_hass, monkeypatch)
    device_registry.async_get(real_hass).async_update_device(device.id, name_by_user="Changed HA match")
    with pytest.raises(HomeAssistantError, match="MAC match changed"):
        await call(real_hass, "rename_client", preview(real_hass, new_name="Custom"), admin(real_hass))
    identity.assert_not_awaited()
    writer.assert_not_awaited()
    assert await real_hass.config_entries.async_unload(entry.entry_id)


async def test_acceptance_is_local_network_scoped_persistent_and_blocks_automatic_work(real_hass, monkeypatch):
    from custom_components.google_wifi_insights.naming import NameSync

    entry, _, identity, writer, _, _ = await setup_names(real_hass, monkeypatch)
    context = admin(real_hass)
    payload = {key: value for key, value in preview(real_hass).items() if key != "expected_ha_name"}
    accepted = await call(real_hass, "set_name_review", {**payload, "accepted": True}, context)
    assert not accepted["name_candidates"] and len(accepted["accepted_names"]) == 1
    assert accepted["rename"]["enabled"] is False
    names = entry.runtime_data.names
    loaded = NameSync(entry.runtime_data)
    await loaded.async_load()
    assert loaded.is_accepted("home", "client0", OLD, MAC)
    assert not loaded.is_accepted("other", "client0", OLD, MAC)
    monkeypatch.setattr(entry.runtime_data, "_schedule_name_sync", lambda: None)
    await names.async_set_enabled("home", True)
    await names.async_automatic()
    with pytest.raises(HomeAssistantError, match="accepted"):
        await names.async_rename("home", "client0", OLD, MAC, NAME, automatic=True)
    identity.assert_not_awaited()
    writer.assert_not_awaited()
    restored = await call(real_hass, "set_name_review", {**payload, "accepted": False}, context)
    assert len(restored["name_candidates"]) == 1 and not restored["accepted_names"]
    assert await real_hass.config_entries.async_unload(entry.entry_id)


async def test_acceptance_expires_on_google_name_or_mac_changes_and_cannot_hide_pending_writes(real_hass, monkeypatch):
    entry, _, _, writer, _, _ = await setup_names(real_hass, monkeypatch)
    names = entry.runtime_data.names
    await names.async_set_review("home", "client0", OLD, MAC, True)
    assert not names.is_accepted("home", "client0", "Changed Google label", MAC)
    assert not names.is_accepted("home", "client0", OLD, "02:00:00:00:00:02")
    with pytest.raises(HomeAssistantError, match="changed"):
        await names.async_set_review("home", "client0", "Stale Google label", MAC, True)
    await names._record("home", {"request_id": "pending", "station_id": "client0", "state": "unconfirmed"})
    with pytest.raises(HomeAssistantError, match="unconfirmed"):
        await names.async_set_review("home", "client0", OLD, MAC, True)
    writer.assert_not_awaited()
    assert await real_hass.config_entries.async_unload(entry.entry_id)


async def test_native_device_draft_and_explicit_apply_work_without_an_external_ha_match(real_hass, monkeypatch):
    entry, provider, identity, writer, device, _ = await setup_names(real_hass, monkeypatch)
    context = admin(real_hass)
    device_registry.async_get(real_hass).async_update_device(device.id, new_connections=set())
    draft = carrier(real_hass, "client", "google_name_draft")
    apply = carrier(real_hass, "client", "apply_google_name")
    await real_hass.services.async_call("text", "set_value", {"entity_id": draft.entity_id, "value": "Reviewed device label"}, blocking=True, context=context)
    writer.assert_not_awaited()
    identity.assert_not_awaited()
    assert real_hass.states.get(draft.entity_id).state == "Reviewed device label"
    assert entry.runtime_data.names.draft("home", "client0")["google_name"] == OLD
    await real_hass.services.async_call("button", "press", {"entity_id": apply.entity_id}, blocking=True, context=context)
    assert provider["name"] == "Reviewed device label" and writer.call_count == 1
    assert entry.runtime_data.names.draft("home", "client0") is None
    assert entry.runtime_data.names.summary("home")["enabled"] is False
    assert await real_hass.config_entries.async_unload(entry.entry_id)


async def test_native_apply_rejects_stale_google_identity_and_unattended_or_nonadmin_actions(real_hass, monkeypatch):
    entry, provider, identity, writer, _, _ = await setup_names(real_hass, monkeypatch)
    context = admin(real_hass)
    draft = carrier(real_hass, "client", "google_name_draft").entity_id
    with pytest.raises(HomeAssistantError, match="interactive"):
        await real_hass.services.async_call("text", "set_value", {"entity_id": draft, "value": "Draft"}, blocking=True)
    real_hass.auth.async_get_user.return_value = user(False)
    with pytest.raises(HomeAssistantError, match="administrator"):
        await real_hass.services.async_call("text", "set_value", {"entity_id": draft, "value": "Draft"}, blocking=True, context=context)
    real_hass.auth.async_get_user.return_value = user()
    await real_hass.services.async_call("text", "set_value", {"entity_id": draft, "value": "Draft"}, blocking=True, context=context)
    provider["name"] = "Another manager changed it"
    with pytest.raises(HomeAssistantError, match="changed"):
        await entry.runtime_data.names.async_apply_draft("home", "client0", context)
    writer.assert_not_awaited()
    assert identity.call_count == 1
    assert await real_hass.config_entries.async_unload(entry.entry_id)


async def test_review_controls_work_locally_during_an_outage_but_cannot_apply_a_draft(real_hass, monkeypatch):
    entry, _, identity, writer, _, _ = await setup_names(real_hass, monkeypatch)
    context = admin(real_hass)
    entry.runtime_data.async_set_update_error(HomeAssistantError("Fixture outage"))
    payload = {key: value for key, value in preview(real_hass).items() if key != "expected_ha_name"}
    result = await call(real_hass, "set_name_review", {**payload, "accepted": True}, context)
    assert result["available"] is False and not result["name_candidates"]
    await entry.runtime_data.names.async_stage_name("home", "client0", "Offline draft")
    with pytest.raises(HomeAssistantError, match="unavailable"):
        await entry.runtime_data.names.async_apply_draft("home", "client0", context)
    identity.assert_not_awaited()
    writer.assert_not_awaited()
    assert await real_hass.config_entries.async_unload(entry.entry_id)


async def test_native_accept_and_review_buttons_do_not_read_google_or_enable_naming(real_hass, monkeypatch):
    entry, _, identity, writer, _, _ = await setup_names(real_hass, monkeypatch)
    context = admin(real_hass)
    accept = carrier(real_hass, "client", "accept_google_name").entity_id
    review = carrier(real_hass, "client", "review_google_name").entity_id
    assert real_hass.states.get(review).state == "unavailable"
    await real_hass.services.async_call("button", "press", {"entity_id": accept}, blocking=True, context=context)
    assert entry.runtime_data.names.is_accepted("home", "client0", OLD, MAC)
    assert real_hass.states.get(accept).state == "unavailable"
    assert real_hass.states.get(review).state != "unavailable"
    await real_hass.services.async_call("button", "press", {"entity_id": review}, blocking=True, context=context)
    assert not entry.runtime_data.names.is_accepted("home", "client0", OLD, MAC)
    assert entry.runtime_data.names.summary("home")["enabled"] is False
    identity.assert_not_awaited()
    writer.assert_not_awaited()
    assert await real_hass.config_entries.async_unload(entry.entry_id)


async def test_unconfirmed_custom_write_preserves_draft_without_accepting_or_replaying(real_hass, monkeypatch):
    entry, _, _, writer, _, _ = await setup_names(real_hass, monkeypatch)
    context = admin(real_hass)
    await entry.runtime_data.names.async_stage_name("home", "client0", "Reviewed custom name")
    writer.side_effect = None
    result = await entry.runtime_data.names.async_apply_draft("home", "client0", context)
    assert result["state"] == "unconfirmed"
    assert entry.runtime_data.names.accepted_names("home") == []
    assert entry.runtime_data.names.draft("home", "client0")["new_name"] == "Reviewed custom name"
    with pytest.raises(HomeAssistantError, match="unconfirmed"):
        await entry.runtime_data.names.async_apply_draft("home", "client0", context)
    assert writer.call_count == 1
    assert await real_hass.config_entries.async_unload(entry.entry_id)


async def test_native_apply_reports_an_uncertain_result_instead_of_a_successful_button_action(real_hass, monkeypatch):
    entry, _, _, writer, _, _ = await setup_names(real_hass, monkeypatch)
    context = admin(real_hass)
    await entry.runtime_data.names.async_stage_name("home", "client0", "Reviewed draft")
    writer.side_effect = None
    apply = carrier(real_hass, "client", "apply_google_name").entity_id
    with pytest.raises(HomeAssistantError, match="did not confirm"):
        await real_hass.services.async_call("button", "press", {"entity_id": apply}, blocking=True, context=context)
    state = carrier(real_hass, "client", "google_name_draft")
    assert state.attributes["name_change_status"] == "unconfirmed"
    assert state.attributes["current_google_name"] == OLD
    assert state.attributes["draft_pending"] is True
    assert writer.call_count == 1
    assert await real_hass.config_entries.async_unload(entry.entry_id)


@pytest.mark.parametrize("change", ["duplicate", "changed_mac", "changed_name"])
async def test_native_drafts_never_cross_changed_or_ambiguous_client_identity(real_hass, monkeypatch, change):
    entry, _, identity, writer, _, _ = await setup_names(real_hass, monkeypatch)
    context = admin(real_hass)
    names = entry.runtime_data.names
    await names.async_stage_name("home", "client0", "Stored draft")
    clients = entry.runtime_data.data["networks"]["home"]["clients"]
    if change == "duplicate":
        clients["duplicate"] = dict(clients["client0"])
    elif change == "changed_mac":
        clients["client0"]["mac_address"] = "02:00:00:00:00:02"
    else:
        clients["client0"]["google_name"] = "Changed cached label"
    with pytest.raises(HomeAssistantError, match="MAC"):
        await names.async_apply_draft("home", "client0", context)
    identity.assert_not_awaited()
    writer.assert_not_awaited()
    assert await real_hass.config_entries.async_unload(entry.entry_id)
