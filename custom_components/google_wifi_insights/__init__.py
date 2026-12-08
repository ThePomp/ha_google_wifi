"""Google WiFi Insights custom integration."""

from homeassistant.core import callback
from homeassistant.helpers import config_validation as cv
from homeassistant.helpers import device_registry as dr
from homeassistant.helpers import entity_registry as er
from homeassistant.helpers.storage import Store

from .const import CONF_LITE, DEFAULT_LITE, DOMAIN, PLATFORMS
from .coordinator import WifiCoordinator
from .services import register_services

CONFIG_SCHEMA = cv.config_entry_only_config_schema(DOMAIN)


async def async_setup(hass, config):
    register_services(hass)
    return True


async def async_setup_entry(hass, entry):
    coordinator = WifiCoordinator(hass, entry)
    await coordinator.async_config_entry_first_refresh()
    entry.runtime_data = coordinator
    await hass.config_entries.async_forward_entry_setups(entry, PLATFORMS)
    entry.async_on_unload(entry.add_update_listener(async_reload_entry))
    if entry.options.get(CONF_LITE, DEFAULT_LITE):
        _remove_stale_client_entities(hass, entry)
    coordinator.async_start_lag_monitor()
    coordinator.async_start_deferred_refresh()
    coordinator.async_start_name_sync()
    return True


async def async_reload_entry(hass, entry):
    await hass.config_entries.async_reload(entry.entry_id)


async def async_unload_entry(hass, entry):
    return await hass.config_entries.async_unload_platforms(entry, PLATFORMS)


async def async_remove_config_entry_device(hass, entry, device_entry):
    """Let the user delete stale devices from the UI."""
    return True


@callback
def _remove_stale_client_entities(hass, entry):
    """Lite mode keeps no per-device entities: drop those left by earlier versions."""
    ent_reg = er.async_get(hass)
    dev_reg = dr.async_get(hass)
    for ent in list(er.async_entries_for_config_entry(ent_reg, entry.entry_id)):
        if ":client:" in (ent.unique_id or ""):
            ent_reg.async_remove(ent.entity_id)
    for dev in list(dr.async_entries_for_config_entry(dev_reg, entry.entry_id)):
        if not er.async_entries_for_device(ent_reg, dev.id, include_disabled_entities=True):
            dev_reg.async_remove_device(dev.id)


async def async_remove_entry(hass, entry):
    """Remove only this entry's private mappings, locations and naming history."""
    await Store(hass, 1, f"{DOMAIN}.{entry.entry_id}.areas").async_remove()
    await Store(hass, 1, f"{DOMAIN}.{entry.entry_id}.names").async_remove()
    await Store(hass, 1, f"{DOMAIN}.{entry.entry_id}.locations").async_remove()
    await Store(hass, 1, f"{DOMAIN}.{entry.entry_id}.client_areas").async_remove()


async def async_remove_config_entry_device(hass, entry, device):
    """Allow manual removal only after a successful, complete discovery omits it."""
    coordinator = getattr(entry, "runtime_data", None)
    if not coordinator or not coordinator.last_update_success or (coordinator.data or {}).get("network_errors"):
        return False
    prefix = f"{entry.entry_id}:"
    owned = {identifier for domain, identifier in device.identifiers if domain == entry.domain and identifier.startswith(prefix)}
    if not owned:
        return False
    current = set()
    for nid, network in (coordinator.data or {}).get("networks", {}).items():
        current.add(prefix + nid)
        for kind in ("point", "client"):
            for item_id in network["points" if kind == "point" else "clients"]:
                current.add(f"{prefix}{nid}:{kind}:{item_id}")
    return owned.isdisjoint(current)
