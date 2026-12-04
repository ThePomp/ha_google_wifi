"""Keep optional network work outside HA startup without faking measurements."""

import asyncio
import copy
from types import MappingProxyType
from unittest.mock import AsyncMock

import pytest
from homeassistant import config_entries
from homeassistant.core import CoreState
from homeassistant.helpers import device_registry, entity_registry
from test_ha import real_hass as real_hass
from test_stabilization_ha import entry_for_test, network_fixture, setup_fixture


async def test_core_cloud_snapshot_never_waits_for_optional_reads(monkeypatch):
    from gwi_test.api import CloudClient

    client = CloudClient(None, None, "test@example.invalid", "fictional", "0" * 16)
    client.defer_optional = True
    requests = []

    async def get(path):
        requests.append(path)
        return {
            "groups?prettyPrint=false": {"groups": [{"id": "home", "accessPoints": [{"id": "p"}]}]},
            "groups/home/status?prettyPrint=false": {"apStatuses": [{"apId": "p", "apState": "AP_ONLINE"}]},
            "groups/home/stations?prettyPrint=false": {"stations": [
                {"id": "s", "apId": "p", "connected": True, "friendlyName": "Example phone"}]},
        }[path]

    monkeypatch.setattr(client, "_get", get)
    for method in ("_optional", "_poll_operations", "_station_macs"):
        monkeypatch.setattr(client, method, AsyncMock(side_effect=AssertionError("Optional read during startup")))
    network = (await client.snapshot())["networks"]["home"]
    assert len(requests) == 3
    assert network["clients"]["s"]["ap_id"] == "p"
    assert network["points"]["p"]["online"] is True
    assert network["download_mbps"] is None
    assert network["clients"]["s"]["download_mbps"] is None
    assert network["startup_deferred"] is True
    assert network["capabilities"]["reads"]["realtimeMetrics"] == {"state": "deferred", "stale": True}


async def test_local_core_snapshot_reads_status_without_diagnostic_probes(monkeypatch):
    from gwi_test import api

    lan = AsyncMock()
    lan.observe_status = lambda *args: None
    read = AsyncMock(return_value={"system": {"groupRole": "leaf"}, "wan": {}})
    monkeypatch.setattr(api, "json_get", read)
    client = api.LocalClient(None, [{"name": "Example point", "host": "10.20.0.2"}], lan)
    client.defer_optional = True
    before = await client.snapshot()
    lan.point.assert_not_awaited()
    client.defer_optional = False
    lan.point.return_value = {"stale": False}
    after = await client.snapshot()
    lan.point.assert_awaited_once_with("10.20.0.2")
    assert before["networks"]["local"]["points"].keys() == after["networks"]["local"]["points"].keys()


async def test_ha_start_finishes_while_diagnostics_wait_then_preserves_ids(real_hass, monkeypatch):
    from custom_components.google_wifi_insights.lan import LanDiagnostics
    from custom_components.google_wifi_insights.shelly_radio import ShellyRadio

    entered, release = asyncio.Event(), asyncio.Event()

    async def slow_lan(*args):
        entered.set()
        await release.wait()

    lan = AsyncMock(side_effect=slow_lan)
    radio = AsyncMock(side_effect=lambda snapshot: snapshot)
    monkeypatch.setattr(LanDiagnostics, "enrich_cloud", lan)
    monkeypatch.setattr(ShellyRadio, "enrich", radio)
    snapshot = {"networks": {"home": network_fixture()}}
    entry = await setup_fixture(real_hass, monkeypatch, snapshot)
    coordinator = entry.runtime_data
    lan.assert_not_awaited()
    radio.assert_not_awaited()
    devices = device_registry.async_get(real_hass)
    entities = entity_registry.async_get(real_hass)
    before_devices = {d.id for d in device_registry.async_entries_for_config_entry(devices, entry.entry_id)}
    before_entities = {e.entity_id for e in entity_registry.async_entries_for_config_entry(entities, entry.entry_id)}
    # A slow optional endpoint must not prevent the real HA lifecycle reaching running.
    await asyncio.wait_for(real_hass.async_start(), timeout=3)
    await asyncio.wait_for(entered.wait(), timeout=1)
    assert real_hass.state is CoreState.running
    assert coordinator._startup_task and not coordinator._startup_task.done()
    snapshot["networks"]["home"]["clients"]["client0"]["download_mbps"] = 1.25
    release.set()
    await asyncio.wait_for(coordinator._startup_task, timeout=3)
    radio.assert_awaited_once()
    assert {d.id for d in device_registry.async_entries_for_config_entry(devices, entry.entry_id)} == before_devices
    assert {e.entity_id for e in entity_registry.async_entries_for_config_entry(entities, entry.entry_id)} == before_entities
    # The fixture returns a copy at the start of the refresh; the next poll sees new traffic.
    await coordinator.async_refresh()
    metric = next(s for s in real_hass.states.async_all() if s.attributes.get("gwi_kind") == "client"
                  and s.attributes.get("gwi_metric") == "download_mbps")
    assert float(metric.state) == 1.25
    assert await real_hass.config_entries.async_unload(entry.entry_id)


async def test_unload_before_started_removes_deferred_listener(real_hass, monkeypatch):
    entry = await setup_fixture(real_hass, monkeypatch, {"networks": {"home": network_fixture()}})
    coordinator = entry.runtime_data
    calls = coordinator.client.snapshot.await_count
    assert await real_hass.config_entries.async_unload(entry.entry_id)
    await real_hass.async_start()
    await real_hass.async_block_till_done()
    assert coordinator.client.snapshot.await_count == calls
    assert coordinator._startup_task is None


async def test_mac_enrichment_after_start_preserves_own_and_foreign_devices(real_hass, monkeypatch):
    from custom_components.google_wifi_insights.const import DOMAIN

    # Register a fictional device from another integration without setting it up.
    foreign_entry = config_entries.ConfigEntry(
        data={}, domain="mqtt", discovery_keys=MappingProxyType({}), options={}, source="user",
        title="Fixture MQTT", unique_id="fixture-mqtt", version=1, minor_version=1, subentries_data=None)
    real_hass.config_entries._entries[foreign_entry.entry_id] = foreign_entry
    registry = device_registry.async_get(real_hass)
    foreign = registry.async_get_or_create(config_entry_id=foreign_entry.entry_id,
        identifiers={("mqtt", "fictional-phone")}, connections={("mac", "02:00:00:00:12:34")}, name="Example HA phone")
    snapshot = {"networks": {"home": network_fixture()}}
    entry = await setup_fixture(real_hass, monkeypatch, snapshot)
    own = registry.async_get_device_by_identifier((DOMAIN, f"{entry.entry_id}:home:client:client0"), entry.entry_id)
    own_id = own.id
    snapshot["networks"]["home"]["clients"]["client0"]["mac_address"] = "02:00:00:00:12:34"
    await real_hass.async_start()
    await entry.runtime_data._startup_task
    updated = registry.async_get(own_id)
    assert updated.name == "Example client 0 (Example HA phone)"
    assert updated.configuration_url == f"homeassistant://config/devices/device/{foreign.id}"
    assert registry.async_get(foreign.id).name == "Example HA phone"
    assert registry.async_get(foreign.id).area_id is None
    registry.async_update_device(own_id, name_by_user="My explicit label")
    await entry.runtime_data.async_refresh()
    assert registry.async_get(own_id).name_by_user == "My explicit label"
    assert entry.runtime_data.data["networks"]["home"]["clients"]["client0"]["name"] == "My explicit label"
    assert await real_hass.config_entries.async_unload(entry.entry_id)


async def test_unload_cancels_inflight_deferred_io(real_hass, monkeypatch):
    from custom_components.google_wifi_insights.lan import LanDiagnostics

    entered, cancelled = asyncio.Event(), asyncio.Event()

    async def slow_lan(*args):
        entered.set()
        try:
            await asyncio.Event().wait()
        finally:
            cancelled.set()

    monkeypatch.setattr(LanDiagnostics, "enrich_cloud", slow_lan)
    entry = await setup_fixture(real_hass, monkeypatch, {"networks": {"home": network_fixture()}})
    coordinator = entry.runtime_data
    await real_hass.async_start()
    await asyncio.wait_for(entered.wait(), timeout=1)
    assert await real_hass.config_entries.async_unload(entry.entry_id)
    await asyncio.wait_for(cancelled.wait(), timeout=1)
    assert coordinator._startup_task.cancelled()


async def test_loading_into_running_ha_keeps_normal_refresh(real_hass, monkeypatch):
    from custom_components.google_wifi_insights.lan import LanDiagnostics

    await real_hass.async_start()
    lan = AsyncMock()
    monkeypatch.setattr(LanDiagnostics, "enrich_cloud", lan)
    entry = await setup_fixture(real_hass, monkeypatch, {"networks": {"home": network_fixture()}})
    assert entry.runtime_data.client.defer_optional is False
    assert entry.runtime_data._startup_task is None
    lan.assert_awaited_once()
    assert await real_hass.config_entries.async_unload(entry.entry_id)


async def test_automatic_naming_waits_for_post_start_success(real_hass, monkeypatch):
    entry = await setup_fixture(real_hass, monkeypatch, {"networks": {"home": network_fixture()}})
    coordinator = entry.runtime_data
    writer = AsyncMock()
    monkeypatch.setattr(coordinator.names, "automatic_due", lambda: True)
    monkeypatch.setattr(coordinator.names, "async_automatic", writer)
    coordinator._schedule_name_sync()
    await real_hass.async_block_till_done()
    writer.assert_not_awaited()
    await real_hass.async_start()
    await coordinator._startup_task
    await coordinator._name_task
    writer.assert_awaited_once()
    assert await real_hass.config_entries.async_unload(entry.entry_id)


@pytest.mark.parametrize("auth", [False, True])
async def test_core_failures_keep_ha_retry_and_reauth_semantics(real_hass, monkeypatch, auth):
    from custom_components.google_wifi_insights.api import (
        ApiError,
        AuthError,
        CloudClient,
    )

    monkeypatch.setattr(CloudClient, "snapshot", AsyncMock(side_effect=AuthError() if auth else ApiError("Fixture outage")))
    entry = entry_for_test()
    await real_hass.config_entries.async_add(entry)
    await real_hass.async_block_till_done()
    assert entry.state is (config_entries.ConfigEntryState.SETUP_ERROR if auth else config_entries.ConfigEntryState.SETUP_RETRY)
    assert not getattr(entry, "runtime_data", None)


async def test_optional_failure_recovers_on_normal_poll_without_new_entities(real_hass, monkeypatch):
    from custom_components.google_wifi_insights.api import ApiError

    snapshot = {"networks": {"home": network_fixture()}}
    entry = await setup_fixture(real_hass, monkeypatch, snapshot)
    coordinator = entry.runtime_data
    before = {s.entity_id for s in real_hass.states.async_all()}
    coordinator.client.snapshot.side_effect = ApiError("Fixture diagnostic outage")
    await real_hass.async_start()
    await coordinator._startup_task
    assert not coordinator.last_update_success
    assert {s.entity_id for s in real_hass.states.async_all()} == before
    coordinator.client.snapshot.side_effect = lambda: copy.deepcopy(snapshot)
    await coordinator.async_refresh()
    assert coordinator.last_update_success
    assert {s.entity_id for s in real_hass.states.async_all()} == before
    assert await real_hass.config_entries.async_unload(entry.entry_id)
