"""Native device-page drafts and explicit, administrator-confirmed name actions."""

from homeassistant.components.button import ButtonEntity
from homeassistant.components.text import TextEntity, TextMode
from homeassistant.const import EntityCategory
from homeassistant.exceptions import HomeAssistantError

from .entity import WifiEntity
from .identity import normalize_mac
from .name_rules import GOOGLE_NAME_MAX_LENGTH


class GoogleNameDraft(WifiEntity, TextEntity):
    _attr_entity_category = EntityCategory.CONFIG
    _attr_translation_key = "google_name_draft"
    _attr_icon = "mdi:form-textbox"
    _attr_native_min = 1
    _attr_native_max = GOOGLE_NAME_MAX_LENGTH
    _attr_mode = TextMode.TEXT

    @property
    def available(self):
        return bool(self.item and normalize_mac(self.item.get("mac_address")))

    @property
    def native_value(self):
        draft = self.coordinator.names.draft(self.network_id, self.item_id)
        return draft["new_name"] if draft else self.item.get("google_name", self.item.get("name"))

    @property
    def extra_state_attributes(self):
        names = self.coordinator.names
        draft = names.draft(self.network_id, self.item_id)
        current = self.item.get("google_name", self.item.get("name"))
        latest = next((record for record in reversed(names.network(self.network_id).get("history", []))
                       if record["station_id"] == self.item_id), {})
        return {**super().extra_state_attributes, "current_google_name": current,
                "draft_pending": draft is not None,
                "name_change_status": latest.get("state", "idle"),
                "name_change_failure": latest.get("failure"),
                "review_accepted": names.is_accepted(self.network_id, self.item_id, current, self.item.get("mac_address")),
                "confirmation": "Saving edits only a local draft; press Apply reviewed Google name to confirm the displayed change"}

    async def async_set_value(self, value):
        await self.coordinator.names.async_require_manual_admin(self._context)
        await self.coordinator.names.async_stage_name(self.network_id, self.item_id, value)


class GoogleNameButton(WifiEntity, ButtonEntity):
    _attr_entity_category = EntityCategory.CONFIG
    _attr_icon = "mdi:rename-outline"

    def __init__(self, *args):
        super().__init__(*args)
        self._attr_translation_key = self.key

    @property
    def available(self):
        names = self.coordinator.names
        item = self.item
        if not item or not normalize_mac(item.get("mac_address")) or names._pending(self.network_id, self.item_id):
            return False
        current = item.get("google_name", item.get("name"))
        accepted = names.is_accepted(self.network_id, self.item_id, current, item.get("mac_address"))
        if self.key == "apply_google_name":
            draft = names.draft(self.network_id, self.item_id)
            return bool(super().available and item.get("connected") and draft
                        and draft["google_name"] == current and draft["mac_address"] == normalize_mac(item.get("mac_address")))
        return accepted if self.key == "review_google_name" else not accepted

    async def async_press(self):
        names = self.coordinator.names
        await names.async_require_manual_admin(self._context)
        if self.key == "apply_google_name":
            result = await names.async_apply_draft(self.network_id, self.item_id, self._context)
            if result.get("state") != "verified":
                failure = result.get("failure", {})
                status = f" (HTTP {failure['http_status']})" if failure.get("http_status") else ""
                reason = failure.get("reason", "details_unavailable")
                raise HomeAssistantError(f"Google did not confirm the name change{status}: {reason}. Review Google WiFi Management name history before sending another request")
        else:
            item = names._cached_identity(self.network_id, self.item_id)
            await names.async_set_review(self.network_id, self.item_id, item["google_name"], item["mac_address"], self.key == "accept_google_name")
