"""Editable Google-name drafts on each Google WiFi client device page."""

from .entity import add_dynamic_entities
from .name_controls import GoogleNameDraft

PARALLEL_UPDATES = 0


async def async_setup_entry(hass, entry, async_add_entities):
    def factory(nid, kind, sid, item):
        if kind != "client" or item.get("source") != "google_cloud":
            return []
        return [GoogleNameDraft(entry.runtime_data, entry, nid, kind, sid, item, "google_name_draft")]
    add_dynamic_entities(entry.runtime_data, entry, async_add_entities, factory)
