"""Constants for Google WiFi Insights."""

DOMAIN = "google_wifi_insights"
DEFAULT_INTERVAL = 300
MIN_INTERVAL = 60
CONF_MODE = "mode"
CONF_POINTS = "points"
CONF_EMAIL = "email"
CONF_OAUTH_TOKEN = "oauth_token"
CONF_MASTER_TOKEN = "master_token"
CONF_ANDROID_ID = "android_id"
CONF_INTERVAL = "scan_interval"
CONF_LITE = "lite_mode"
DEFAULT_LITE = True
# Hours between automatic full reads (traffic, history, MAC lookup); 0 = only
# after startup and when the Refresh Google metrics button is pressed.
CONF_FULL_HOURS = "full_refresh_hours"
DEFAULT_FULL_HOURS = 0
CONF_ADVANCED = "allow_advanced_actions"
CONF_DESTRUCTIVE = "allow_destructive_actions"
PLATFORMS = ["sensor", "binary_sensor", "device_tracker", "number", "switch", "button", "text"]
