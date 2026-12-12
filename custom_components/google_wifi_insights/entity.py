"""Dynamic entities with stable IDs and device relationships."""

import asyncio
import logging
import time

from homeassistant.core import callback
from homeassistant.helpers import device_registry
from homeassistant.helpers.device_registry import DeviceInfo
from homeassistant.helpers.update_coordinator import CoordinatorEntity

from .const import CONF_LITE, DEFAULT_LITE, DOMAIN
from .operations import MONITORED_ACTIONS, latest, summary


BATCH_SIZE = 5
BATCH_PAUSE = 0.2
TELEMETRY_STATE_KEYS = (
    "usage_windows", "usage_hourly", "networkInformation",
    "firmwareInformation", "lanInformation", "hardwareSetupInformation",
)


async def _add_in_batches(entities, async_add_entities):
    for start in range(0, len(entities), BATCH_SIZE):
        await asyncio.sleep(BATCH_PAUSE)
        async_add_entities(entities[start:start + BATCH_SIZE])


@callback
def add_dynamic_entities(coordinator, entry, async_add_entities, factory):
    seen = set()

    @callback
    def discover():
        started = time.perf_counter()
        # Lite mode: one entity set per network and access point; the devices
        # connected to each point are listed in its `client_details` attribute.
        lite = entry.options.get(CONF_LITE, DEFAULT_LITE)
        entities = []
        for network_id, network in (coordinator.data or {}).get("networks", {}).items():
            for kind, items in (
                ("network", {network_id: network}),
                ("point", network["points"]),
                ("client", network["clients"]),
            ):
                if lite and kind == "client":
                    continue
                for item_id, item in items.items():
                    key = (network_id, kind, item_id)
                    if key in seen:
                        continue
                    discovered = factory(network_id, kind, item_id, item)
                    if discovered:
                        seen.add(key)
                        entities.extend(discovered)
        if len(entities) <= BATCH_SIZE:
            if entities:
                async_add_entities(entities)
        else:
            # Each new entity costs real time on the event loop: add them in small
            # groups with pauses so Home Assistant stays responsive.
            async_add_entities(entities[:BATCH_SIZE])
            entry.async_create_background_task(
                coordinator.hass, _add_in_batches(entities[BATCH_SIZE:], async_add_entities), f"{DOMAIN} add entities")
        elapsed = time.perf_counter() - started
        if elapsed > 0.25:
            logging.getLogger(__name__ + ".timing").warning(
                "GWI timing: discovering %d new entities took %.2f s (blocks the event loop)", len(entities), elapsed)

    discover()
    entry.async_on_unload(coordinator.async_add_listener(discover))


def _ensure_network_device(coordinator, entry, network_id, network_identifier):
    """Create the parent network device only when the registry does not have it yet."""
    registry = device_registry.async_get(coordinator.hass)
    if registry.async_get_device(identifiers={(DOMAIN, network_identifier)}):
        return
    network = coordinator.data["networks"][network_id]
    registry.async_get_or_create(
        config_entry_id=entry.entry_id,
        identifiers={(DOMAIN, network_identifier)},
        name=network["name"],
        manufacturer="Google",
        model="Google WiFi network",
    )


class WifiEntity(CoordinatorEntity):
    _attr_has_entity_name = True
    # Full diagnostics remain available live and through get_google_metrics. Recording
    # these payloads on every sample duplicates cached history and may exceed
    # Recorder's attribute size limit.
    _unrecorded_attributes = frozenset({
        "google_telemetry", "usage_windows", "usage_hourly", "usage_window",
        "firmware_information", "lan_information", "network_information",
        "local_status", "devices", "client_details", "operations", "capabilities",
    })

    def __init__(self, coordinator, entry, network_id, kind, item_id, item, key):
        super().__init__(coordinator)
        self.network_id, self.kind, self.item_id = network_id, kind, item_id
        self.key = key
        self._entry_id = entry.entry_id
        self._scope = f"{entry.entry_id}:{network_id}"
        self._attr_unique_id = f"{entry.entry_id}:{network_id}:{kind}:{item_id}:{key}"
        network_identifier = f"{entry.entry_id}:{network_id}"
        identifier = (
            network_identifier
            if kind == "network"
            else f"{network_identifier}:{kind}:{item_id}"
        )
        self._device_name = item["name"]
        # DeviceInfo is built in one go with keyword fields. Reading or setting it
        # like a dict ("name", "via_device_id", "sw_version") is deprecated since
        # HA 2026.12 and every such access makes HA walk the call stack: ~20 ms per
        # access, paid by all ~220 entities on each update (4-5 s event-loop stalls).
        device_fields = {
            "identifiers": {(DOMAIN, identifier)},
            "name": item["name"],
            "manufacturer": "Google" if kind != "client" else None,
            "model": "Google WiFi network"
            if kind == "network"
            else "Google WiFi point"
            if kind == "point"
            else "Network client",
        }
        if kind != "network":
            _ensure_network_device(coordinator, entry, network_id, network_identifier)
            device_fields["via_device"] = (DOMAIN, network_identifier)
        if kind == "point" and item.get("firmware"):
            device_fields["sw_version"] = item["firmware"]
        if kind == "client" and item.get("ha_device_id"):
            device_fields["configuration_url"] = f"homeassistant://config/devices/device/{item['ha_device_id']}"
        self._attr_device_info = DeviceInfo(**device_fields)

    async def async_added_to_hass(self):
        await super().async_added_to_hass()
        if self.kind == "point":
            self.coordinator.management.sync_point_device_area(
                self.network_id, self.item_id, self.item.get("mapped_area_id")
            )
        elif self.kind == "client" and self.coordinator.last_update_success:
            self.coordinator.client_areas.sync_new_client(self.coordinator.data, self.network_id, self.item_id)

    @property
    def item(self):
        network = (
            (self.coordinator.data or {}).get("networks", {}).get(self.network_id, {})
        )
        return (
            network
            if self.kind == "network"
            else network.get("points" if self.kind == "point" else "clients", {}).get(
                self.item_id, {}
            )
        )

    @property
    def capability_attributes(self):
        """Keep stable map/registry routing visible even while HA drops live attributes."""
        return {**(super().capability_attributes or {}),
                "gwi_kind": self.kind, "gwi_metric": self.key,
                "gwi_scope": self._scope, "gwi_network_id": self.network_id,
                "gwi_item_id": self.item_id,
                "data_source": self.item.get("source"),
                **({"gwi_entry_id": self._entry_id,
                    "network_location": self.coordinator.management.locations.get(self.network_id),
                    "network_location_id": (self.item.get("location") or {}).get("id")}
                   if self.kind == "network" and self.key == "diagnosis" else {}),
                "device_name": self.item.get("name", self._device_name)}

    @property
    def available(self):
        network = (self.coordinator.data or {}).get("networks", {}).get(self.network_id, {})
        return (
            super().available and network.get("reachable", True)
            and bool(self.item) and self.item.get("reachable", True)
        )

    @property
    def operation_feedback(self):
        network = (self.coordinator.data or {}).get("networks", {}).get(self.network_id, {})
        return summary(latest(network, self.kind, self.item_id, self.key if self.key in MONITORED_ACTIONS else None))

    @property
    def extra_state_attributes(self):
        item = self.item
        attributes = {
            "data_source": item.get("source"),
            "gwi_kind": self.kind,
            "gwi_metric": self.key,
            "device_name": item.get("name"),
            "gwi_scope": self._scope,
            "gwi_network_id": self.network_id,
            "gwi_item_id": self.item_id,
        }
        if self.kind == "network" and self.key == "diagnosis":
            attributes.update(gwi_entry_id=self._entry_id,
                              network_location=self.coordinator.management.locations.get(self.network_id),
                              network_location_id=(item.get("location") or {}).get("id"),
                              client_area_sync=self.coordinator.client_areas.response(self.network_id))
        if self.kind == "client":
            # The Connected point sensor is the map's canonical client carrier.
            # Do not duplicate changing traffic/radio fields on every identity
            # or control entity: a traffic sample would otherwise rewrite all
            # client entities, including unchanged IP and MAC sensors.
            client_keys = (
                "point", "ap_id", "ip_address", "ip_addresses", "mac_address",
                "google_name", "ha_device_id", "ha_device_name", "identity_match",
                "name_source", "connection_type", "roams_since_start", "last_roam",
                "connected", "rssi", "signal_quality", "quality_source",
                "google_rating", "google_rating_index", "wireless_band",
                "download_mbps", "upload_mbps", "traffic_source", "rssi_source",
                "rssi_observed_at", "wifi_bssid", "wifi_channel", "roaming_supported",
                "radio_available", "roam_rssi_threshold", "roam_interval", "gwi_device_id",
                "associated_area", "associated_area_id", "area_source",
            ) if self.key in {"point", "tracker", "connected"} else (
                "ip_address", "ip_addresses", "mac_address", "google_name",
                "ha_device_id", "ha_device_name", "identity_match", "name_source",
                "point", "ap_id", "connected", "connection_type", "wireless_band",
            )
            if self.key == "rssi":
                client_keys += (
                    "rssi_source", "rssi_observed_at", "quality_source",
                    "signal_quality", "connection_type", "wireless_band",
                )
            if self.key == "associated_area":
                client_keys += ("associated_area_id", "area_source")
            if self.key == "signal_quality":
                client_keys += ("quality_source", "google_rating", "google_rating_index")
            attributes.update(
                {
                    key: item.get(key)
                    for key in client_keys
                }
            )
            own = device_registry.async_get(self.hass).async_get_device_by_identifier(
                (DOMAIN, f"{self._scope}:client:{self.item_id}"), self._entry_id
            )
            attributes["gwi_device_id"] = own.id if own else None
        if self.kind == "point" and self.key == "clients":
            network = self.coordinator.data["networks"][self.network_id]
            attributes.update(
                {
                    "devices": item.get("client_list", []),
                    **({"client_details": item.get("client_details", [])}
                       if self.coordinator.config_entry.options.get(CONF_LITE, DEFAULT_LITE) else {}),
                    "mapped_area": item.get("mapped_area"),
                    "mapped_area_id": item.get("mapped_area_id"),
                    "unassigned_clients": network.get("unassigned_clients"),
                    "unknown_connection_clients": network.get(
                        "unknown_connection_clients"
                    ),
                    "online": item.get("online"),
                    **{key: item.get(key) for key in (
                        "is_root", "root_ap_id", "mesh_quality", "mesh_rating",
                        "mesh_rating_index", "mesh_quality_source",
                    )},
                }
            )
        if self.key == "mesh_quality":
            attributes.update({key: item.get(key) for key in (
                "root_ap_id", "is_root", "mesh_rating", "mesh_rating_index", "mesh_quality_source",
            )})
            attributes["measurement"] = "Google mesh connection rating relative to the primary point; intermediate hops and measurement timestamp are not supplied"
        if self.key in ("diagnosis", "saturation"):
            attributes["name_sync"] = item.get("name_sync", {})
            attributes["assessment_limit"] = (
                "Connection and mesh ratings do not establish radio saturation. Channel utilization and retry rates are not supplied."
            )
        if self.key in ("weak_clients", "clients_with_quality"):
            clients = list(item.get("clients", {}).values()) if self.kind == "network" else [
                client for client in self.coordinator.data["networks"][self.network_id]["clients"].values()
                if client.get("ap_id") == self.item_id
            ]
            active = [client for client in clients if client.get("connected") is True]
            attributes["rated_clients"] = sum(client.get("signal_quality") is not None for client in active)
            attributes["observed_clients"] = len(active)
        if self.key == "rssi":
            attributes["measurement"] = (
                "Negative dBm measured by the client radio. Shelly samples are read locally and MAC-verified; Google connection ratings are separate."
            )
        if self.key == "google_telemetry_at":
            # Only the fields the dashboard map reads. The full Google payload made
            # every state write (and every open frontend) carry hundreds of KB; it
            # stays available through the get_google_metrics service and diagnostics.
            telemetry = item.get("google_telemetry", {})
            attributes["google_telemetry"] = {key: telemetry[key] for key in TELEMETRY_STATE_KEYS if key in telemetry}
            attributes["measurement"] = "Read-only Google telemetry; absent fields are not supplied. The timestamp is the HA retrieval time."
        if self.key in ("firmware_notes_count", "update_status", "update_required", "update_progress_raw", "new_firmware_version"):
            attributes["firmware_information"] = item.get("firmware_information", {})
            if self.key == "update_progress_raw":
                attributes["measurement"] = "Raw progress reported by Google; its scale is not established, so no percentage is inferred."
        if self.key == "lan_status":
            attributes["lan_information"] = item.get("lan_information", {})
        if self.key == "network_information_status":
            attributes["network_information"] = item.get("network_information", {})
        if self.key in ("point", "clients", "google_telemetry_at", "mesh_test_mbps", "wifi_test_mbps"):
            attributes.update({key: item.get(key) for key in (
                "wifi_test_mbps", "wifi_test_at", "wifi_test_ap_id", "wifi_test_point",
                "mesh_test_mbps", "mesh_test_at", "backhaul_type", "internet_paused", "pause_until",
                "priority_active", "priority_until", "usage_windows", "usage_hourly") if key in item})
        if self.key in ("wifi_test_mbps", "mesh_test_mbps"):
            attributes["measurement"] = "Stored Google speed test, in Mbit/s. Use its timestamp and tested point; it is not current traffic or RSSI."
        if self.key.startswith("usage_"):
            window = {"24h": "hour", "7d": "day", "30d": "month"}.get(self.key.split("_")[1])
            attributes["usage_window"] = item.get("usage_windows", {}).get(window, {})
            attributes["measurement"] = "Bytes in a rolling requested UTC interval. Bucket timestamps are ends. Missing buckets leave the total unknown; observed partial totals are in usage_window."
        if self.key == "capability_count":
            attributes["capabilities"] = item.get("capabilities", {})
        if self.key == "last_operation":
            attributes["operations"] = item.get("operations", [])
        if self.key == "operation_status" or self.key in MONITORED_ACTIONS:
            attributes["operation_feedback"] = self.operation_feedback
            attributes["measurement"] = "Google operation state, not elapsed-time progress. Completed means Google reported DONE; a restarting point may still be reconnecting. Monitoring stops after ten minutes without claiming success."
        if self.kind == "point" and item.get("source") == "local_status":
            attributes["local_status"] = item.get("local_status", {})
            attributes["local_status_at"] = item.get("local_status_at")
        if self.key in ("client_download_mbps", "client_upload_mbps"):
            attributes["measurement"] = "Sum of current Google traffic measurements for clients explicitly associated with this point. This is not a backhaul or radio capacity measurement; incomplete samples remain unknown."
        if self.key == "uptime_seconds":
            attributes["measurement_source"] = item.get("uptime_source", item.get("source"))
        if self.kind == "client" and self.key in ("download_mbps", "upload_mbps"):
            attributes["measurement"] = "Current traffic in Mbit/s; omitted numeric rates in a present Google traffic message default to zero. Missing messages or stale associations remain unknown."
        return attributes
