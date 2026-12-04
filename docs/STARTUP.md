# Startup and deferred diagnostics

During a Home Assistant startup, Google WiFi Insights first authenticates and
reads the account's network list, point status and client associations. This
first core read still validates the account and preserves HA's normal setup retry
and reauthentication behavior. An inaccessible network does not discard other
accessible networks.

The initial read does not wait for traffic metrics, usage histories, test results,
firmware release notes, hardware metadata, sensitive-MAC operations, extra LAN
endpoints or Shelly radio probes. Optional Google read capabilities are marked
`deferred` with `stale: true`. Measurements that have not arrived remain unknown;
the integration does not invent a zero traffic rate or RSSI.

After `EVENT_HOMEASSISTANT_STARTED`, an entry-owned background refresh retrieves
the additional information using the existing endpoint limits, cache lifetimes
and backoff. It updates the same devices and entities. Radio-dependent controls
can appear after a verified Shelly probe, as before. Automatic naming remains
opt-in and is not scheduled from the startup-only snapshot. An unsuccessful
background refresh keeps the ordinary coordinator retry/reauthentication path.

Unloading an entry removes its startup listener and cancels in-flight deferred
work. Loading or reloading this integration into an already running HA keeps the
normal full first refresh. This is a startup optimization, not a way to bypass
Google authentication or suppress genuine failures.

## Validation and deployment

Isolated tests hold optional diagnostics indefinitely while the real HA lifecycle
reaches `running`, then release the read and check registry identity preservation.
Other cases cover local status-only discovery, unloading before/after startup,
initial authentication/transport failures, background failure and recovery,
loading into running HA and automatic naming's startup gate. All external HTTP
is forbidden by the test fixture.

Replacing files alone does not activate this backend change. Plan a normal HA
integration update during a maintenance window, preserve a rollback copy, and
verify the map, device IDs, naming opt-ins and light availability afterwards.
Do not reload MQTT or alter light automations to activate this optimization.

This change does not establish a measured household boot-time improvement.
Other integrations can also hold HA startup. Retained MQTT discovery, state and
availability are a separate bridge concern; see the official
[MQTT discovery and availability documentation](https://www.home-assistant.io/integrations/mqtt/#discovery-messages-and-availability).
